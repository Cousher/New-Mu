// Real-Time Multiplayer WebSocket Client (Auto ws/wss for VPS + Graceful Offline Fallback)
import { ZONES, MOB_TEMPLATES } from '../data/world.js';
import { RARITIES, JEWEL_INFO, generateItem, getItemDisplayName } from '../data/items.js';
import { hexToRgb, terrainHeight } from '../engine/math.js';
import { sound } from '../engine/audio.js';

const SESSION_KEY = 'mu_s6_session_v1';

export class NetClient {
  constructor(state) {
    this.state = state;
    this.ws = null;
    this.connected = false;
    this.onlineCount = 0;
    this.myId = null;
    this.moveAccum = 0;
    this.onStatusChange = null;
    this.onAuthResult = null;
    this.onAhResponse = null;
    this.authenticatedAsAccount = false;

    if (location.protocol === 'http:' || location.protocol === 'https:') {
      this.connect();
    }
  }

  getSavedSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.token && parsed.username ? parsed : null;
    } catch { return null; }
  }

  setSavedSession(username, token) {
    if (!username || !token) return;
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({ username, token, savedAt: Date.now() })); } catch {}
  }

  clearSavedSession() {
    this.authenticatedAsAccount = false;
    try { localStorage.removeItem(SESSION_KEY); } catch {}
  }

  getApiBase() {
    return (location.pathname.endsWith('/')
      ? location.pathname
      : location.pathname.replace(/\/[^/]*$/, '/')).replace(/\/dist\/$/, '/');
  }

  getWsUrl() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    // Works both on root domain (mu.domain.com/ws) and subpath (domain.com/mu/ws)
    return `${proto}//${location.host}${this.getApiBase()}ws`;
  }

  sendSaveBeacon(character) {
    if (!this.authenticatedAsAccount && !this.state.accountKey) return false;
    const sess = this.getSavedSession();
    if (!sess || !sess.token || !character) return false;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return false;
    const url = `${this.getApiBase()}api/save`;
    const body = JSON.stringify({ token: sess.token, character });
    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([body], { type: 'application/json' });
        if (navigator.sendBeacon(url, blob)) return true;
      }
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
      return true;
    } catch { return false; }
  }

  connect() {
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        this.connected = true;
        this.onStatusChange?.(true, this.onlineCount);
        // Seamless auto-reauth if the player is already in-world (e.g. after server deploy or brief disconnect!)
        if (this.state.started) {
          const snap = this.state.serializeCharacter();
          const sess = this.getSavedSession();
          if (this.authenticatedAsAccount && sess && sess.token) {
            this.send({ t: 'auth_token', token: sess.token, resumeLive: true, character: snap });
          } else {
            this.send({
              t: 'auth_guest',
              name: this.state.playerName,
              classId: this.state.classId,
              factionId: this.state.factionId,
              resumeLive: true,
              character: snap
            });
          }
        }
      };

      ws.onmessage = e => {
        let msg;
        try { msg = JSON.parse(e.data); } catch { return; }
        this.handleMessage(msg);
      };

      ws.onclose = () => {
        const wasAuth = this.state.onlineMode;
        this.connected = false;
        this.state.onlineMode = false;
        this.onStatusChange?.(false, 0);
        if (wasAuth && this.state.started) {
          this.state.save(false); // Always preserve latest snapshot locally on drop
          this.state.addChat('system', 'Desconectado del servidor. Reconectando automáticamente...');
        }
        setTimeout(() => this.connect(), 3000);
      };

      ws.onerror = () => {};
    } catch {}
  }

  send(obj) {
    if (!this.connected || !this.ws || this.ws.readyState !== 1) return false;
    try {
      this.ws.send(JSON.stringify(obj));
      return true;
    } catch { return false; }
  }

  authenticate(mode, payload) {
    if (!this.connected) {
      this.onAuthResult?.({ ok: false, error: 'Servidor WebSocket no disponible. Jugando en modo local.' });
      return false;
    }
    return this.send({ t: mode, ...payload });
  }

  handleMessage(msg) {
    const s = this.state;

    if (msg.t === 'hello') {
      this.myId = msg.id;
      this.onlineCount = msg.online || 0;
      this.onStatusChange?.(true, this.onlineCount);
      return;
    }

    if (msg.t === 'auth_err') {
      if (msg.tokenInvalid) this.clearSavedSession();
      if (!s.started) {
        this.onAuthResult?.({ ok: false, error: msg.error, tokenInvalid: !!msg.tokenInvalid });
      }
      return;
    }

    if (msg.t === 'auth_ok') {
      this.myId = msg.id;
      s.onlineMode = true;
      s.myNetId = msg.id;
      s.accountKey = msg.accountKey || null;
      this.authenticatedAsAccount = !!msg.accountKey;
      if (msg.sessionToken && msg.accountKey) {
        this.setSavedSession(msg.accountKey, msg.sessionToken);
      }
      s.roster = msg.roster || [];
      if (Array.isArray(msg.auctions)) s.auctionListings = msg.auctions;
      if (msg.pendingZen > 0) {
        s.zen += msg.pendingZen;
        s.addChat('loot', `[Subasta] Recibiste ${msg.pendingZen} Zen por ventas mientras estabas desconectado.`);
      }
      for (const line of (msg.salesLog || [])) s.addChat('loot', line);

      // Live mid-session reconnect: preserve in-memory progress and sync immediately without resetting the player!
      if (msg.resumeLive && s.started) {
        s.save(true);
        s.addChat('system', s.accountKey
          ? `● Reconectado al servidor (@${s.accountKey}) — progreso sincronizado en la nube.`
          : '● Reconectado al servidor multijugador.');
        if (s.onUiNotify) s.onUiNotify('online');
        return;
      }

      this.onAuthResult?.({ ok: true, character: msg.character, accountKey: msg.accountKey || null });
      return;
    }

    if (msg.t === 'save_ack') {
      s.lastCloudSaveAt = msg.ts || Date.now();
      s.onSaveNotify?.(true);
      return;
    }

    if (msg.t === 'roster') {
      s.roster = msg.players || [];
      this.onlineCount = s.roster.length;
      this.onStatusChange?.(true, this.onlineCount);
      if (s.onUiNotify) s.onUiNotify('online');
      return;
    }

    if (msg.t === 'chat') {
      s.addChat(msg.channel || 'world', msg.text);
      return;
    }

    if (msg.t === 'banner') {
      s.pushBanner(msg.title, msg.sub || '', msg.color || '#f5b041');
      sound.playBossWarn();
      return;
    }

    if (msg.t === 'float_text') {
      s.spawnFloatingText(msg.x, msg.y, msg.z, msg.text, msg.color, msg.big);
      return;
    }

    if (msg.t === 'vfx') {
      s.spawnVfx(msg.kind, msg.x, msg.y, msg.z, msg.color, { radius: msg.radius, scale: msg.scale, life: msg.life });
      return;
    }

    if (msg.t === 'combat_event' && msg.kind === 'interrupt') {
      s.spawnFloatingText(msg.x, msg.y + 1.6, msg.z, `¡INTERRUMPIDO (${msg.actorName})!`, '#fde047', true);
      s.addChat('combat', `¡${msg.actorName} interrumpió [${msg.spellName}] de ${msg.mobName}!`);
      sound.playInterrupt();
      return;
    }

    if (msg.t === 'zone_snap' && msg.zoneId === s.zoneId) {
      this.applyZoneSnapshot(msg);
      return;
    }

    if (msg.t === 'mob_hit') {
      s.damagePlayer(msg.dmg, msg.source || 'Monstruo');
      if (msg.shake) s.player.camShake = Math.max(s.player.camShake, msg.shake);
      return;
    }

    if (msg.t === 'mob_reward') {
      this.applyMobReward(msg);
      return;
    }

    if (msg.t === 'pvp_incoming') {
      s.lastPvpAttackerId = msg.fromId;
      s.damagePlayer(msg.dmg, `${msg.fromName} (${msg.skillName})`);
      return;
    }

    if (msg.t === 'pvp_kill_credit') {
      s.honor += msg.honor || 120;
      s.pvpKills = (s.pvpKills || 0) + 1;
      s.gainReputation('pvp', 95);
      s.pushBanner(`¡VICTORIA PvP!`, `Derrotaste a ${msg.victimName} (+${msg.honor || 120} Honor)`, '#f87171');
      sound.playLevelUp();
      s.save(true);
      return;
    }

    if (msg.t === 'pvp_victory') {
      s.honor += 300;
      s.zen += 2000;
      s.gainReputation('pvp', 320);
      const reward = generateItem({ level: Math.max(10, s.level), classId: s.classId, rarity: 'epic', plus: 7, bind: 'BoP' });
      s.addItemToInventory(reward);
      s.pushBanner(`¡VICTORIA DE FACCIÓN EN LOREN!`, '+300 Honor, +2000 Zen y Botín PvP Épico', '#4ea8ff');
      sound.playLevelUp();
      s.save(true);
      if (s.onUiNotify) s.onUiNotify('inventory');
      return;
    }

    if (msg.t === 'ally_support_rx') {
      if (msg.healPct > 0) {
        const amt = Math.round(s.player.maxHp * msg.healPct);
        s.player.hp = Math.min(s.player.maxHp, s.player.hp + amt);
        s.spawnFloatingText(s.player.x, s.player.y, s.player.z, `+${amt} (${msg.fromName})`, '#4ade80', true);
        s.spawnVfx('pillar', s.player.x, s.player.y, s.player.z, '#4ade80', { radius: 2.0, life: 0.5 });
      }
      if (msg.buff) {
        s.player.buffs[msg.buff.id] = { ...msg.buff, remain: msg.buff.dur };
        s.recalcStats(false);
        s.addChat('combat', `✦ ${msg.fromName} te otorgó [${msg.buff.name}] (${msg.buff.dur}s).`);
      }
      return;
    }

    if (msg.t === 'ah_sync') {
      s.auctionListings = msg.auctions || [];
      if (s.onUiNotify) s.onUiNotify('auction');
      return;
    }

    if (msg.t === 'ah_buy_res') {
      if (Array.isArray(msg.auctions)) s.auctionListings = msg.auctions;
      if (msg.ok && msg.listing) {
        const l = msg.listing;
        s.zen = Math.max(0, s.zen - l.buyout);
        if (l.type === 'item') {
          s.addItemToInventory(l.item);
          s.addChat('loot', `[Subasta] Compraste [${getItemDisplayName(l.item)}] por ${l.buyout} Zen.`);
        } else {
          s.jewels[l.jewel] = (s.jewels[l.jewel] || 0) + (l.qty || 1);
          s.addChat('loot', `[Subasta] Compraste [${l.name}] por ${l.buyout} Zen.`);
        }
        sound.playForge(true);
        s.save(true);
      }
      this.onAhResponse?.(msg);
      if (s.onUiNotify) s.onUiNotify('auction');
      return;
    }

    if (msg.t === 'ah_sale_paid') {
      s.zen += msg.zen || 0;
      s.addChat('loot', msg.text);
      sound.playJewelDrop();
      s.save(true);
      if (s.onUiNotify) s.onUiNotify('auction');
    }
  }

  applyZoneSnapshot(snap) {
    const s = this.state;

    // 1. Update Remote Players with smooth interpolation targets
    const seenIds = new Set();
    for (const rp of (snap.players || [])) {
      if (rp.id === s.myNetId) continue;
      seenIds.add(rp.id);
      const existing = s.remotePlayers.get(rp.id);
      if (existing) {
        existing.tx = rp.x; existing.ty = rp.y; existing.tz = rp.z; existing.tyaw = rp.yaw;
        existing.hp = rp.hp; existing.maxHp = rp.maxHp;
        existing.level = rp.level; existing.masterLevel = rp.masterLevel;
        existing.isMoving = rp.isMoving;
        existing.sprinting = !!rp.sprinting;
        existing.attackAnim = Math.max(existing.attackAnim, rp.attackAnim || 0);
        if (rp.attackStyle) existing.attackStyle = rp.attackStyle;
        existing.wingsTier = rp.wingsTier;
        existing.wingColor = rp.wingColor;
        if (rp.vis) existing.vis = rp.vis;
      } else {
        s.remotePlayers.set(rp.id, {
          ...rp,
          tx: rp.x, ty: rp.y, tz: rp.z, tyaw: rp.yaw,
          walkPhase: 0
        });
      }
    }
    for (const id of s.remotePlayers.keys()) {
      if (!seenIds.has(id)) {
        s.remotePlayers.delete(id);
        if (s.targetId === 'player:' + id) s.targetId = null;
      }
    }

    // 2. Sync Authoritative Shared Mobs & Raid Bosses
    const mobMap = new Map(s.mobs.map(m => [m.uid, m]));
    const nextMobs = [];
    for (const sm of (snap.mobs || [])) {
      const tpl = MOB_TEMPLATES[sm.tplId];
      if (!tpl) continue;
      let m = mobMap.get(sm.uid);
      if (sm.dead) {
        if (s.targetId === sm.uid) s.targetId = null;
        if (m) {
          m.dead = true;
          m.hp = 0;
          m.casting = null;
          nextMobs.push(m);
        }
        continue;
      }
      if (!m) {
        m = {
          uid: sm.uid, tplId: sm.tplId,
          name: tpl.name, level: tpl.level, rank: tpl.rank, pvp: !!tpl.pvp,
          shape: tpl.shape, wings: !!tpl.wings, scale: tpl.scale,
          bodyRgb: hexToRgb(tpl.bodyColor), accentRgb: hexToRgb(tpl.accentColor),
          x: sm.x, y: sm.y, z: sm.z, yaw: sm.yaw,
          tx: sm.x, ty: sm.y, tz: sm.z, tyaw: sm.yaw,
          hp: sm.hp, maxHp: sm.maxHp,
          dead: false, walkPhase: Math.random() * 6,
          swingAnim: 0, hitFlash: 0, casting: null,
          sunderTimer: 0, weakTimer: 0, stunTimer: 0, slowTimer: 0
        };
      } else {
        const wasDead = m.dead;
        m.tx = sm.x; m.ty = sm.y; m.tz = sm.z; m.tyaw = sm.yaw;
        if (wasDead) {
          m.x = sm.x; m.y = sm.y; m.z = sm.z; m.yaw = sm.yaw;
        }
        m.hp = sm.hp; m.maxHp = sm.maxHp;
        m.dead = false;
        m.hitFlash = Math.max(m.hitFlash, sm.hitFlash || 0);
        m.swingAnim = Math.max(m.swingAnim, sm.swingAnim || 0);
        m.sunderTimer = sm.sunder ? 2 : 0;
        m.weakTimer = sm.weak ? 2 : 0;
        m.stunTimer = sm.stun ? 1 : 0;
        m.slowTimer = sm.slow ? 1 : 0;
      }
      m.casting = sm.casting;
      nextMobs.push(m);
    }
    s.mobs = nextMobs;

    // 3. Sync Shared Boss Telegraphs
    s.telegraphs = (snap.telegraphs || []).map(tg => ({
      ...tg,
      rgb: hexToRgb(tg.color || '#ef4444')
    }));

    // 4. Sync Valle de Loren PvP Altars & Faction Score
    if (snap.capturePoints?.length) {
      s.capturePoints = snap.capturePoints.map(cp => ({
        ...cp,
        owner: cp.owner === s.factionId ? 'ally' : cp.owner === 'neutral' ? 'neutral' : 'enemy'
      }));
    }
    if (snap.pvpScore) {
      s.pvpScore = {
        ally: s.factionId === 'alliance' ? snap.pvpScore.alliance : snap.pvpScore.legion,
        enemy: s.factionId === 'alliance' ? snap.pvpScore.legion : snap.pvpScore.alliance
      };
    }
  }

  applyMobReward(msg) {
    const s = this.state;
    const bonus = 1 + (msg.partyBonus || 0);
    const xpGain = Math.round(msg.xp * bonus);
    const zenGain = Math.round(msg.zen * (1 + (s.masterTalents.m_zen || 0) * 0.12));

    s.gainXp(xpGain);
    s.zen += zenGain;
    if (msg.repId) {
      const repAmt = msg.rank === 'boss' ? 180 : msg.rank === 'elite' ? 55 : msg.pvp ? 65 : 18;
      s.gainReputation(msg.repId, repAmt);
    }
    if (msg.pvp) s.honor += 95;

    const pTag = msg.partyBonus > 0 ? ` (+${Math.round(msg.partyBonus * 100)}% Co-op!)` : '';
    s.addChat('combat', `Derrotaste a ${msg.mobName} (+${xpGain} XP${pTag}, +${zenGain} Zen).`);

    // Personal Loot Drops (WoW Personal Loot in 3D!)
    const dropChance = msg.rank === 'boss' ? 1.0 : msg.rank === 'elite' || msg.pvp ? 0.78 : 0.44;
    if (Math.random() < dropChance) {
      const forcedRar = msg.rank === 'boss'
        ? (Math.random() < 0.45 ? 'legendary' : 'epic')
        : (msg.rank === 'elite' || msg.pvp)
          ? (Math.random() < 0.35 ? 'epic' : 'rare')
          : null;
      const itm = generateItem({
        level: msg.level,
        classId: s.classId,
        rarity: forcedRar,
        plus: msg.rank === 'boss' ? 7 : msg.rank === 'elite' ? 4 : 0
      });
      s.drops.push({
        uid: 'drp_' + (++s.uidCounter),
        kind: 'item', item: itm,
        label: getItemDisplayName(itm),
        color: RARITIES[itm.rarity].color,
        x: msg.x + (Math.random() - 0.5) * 1.4,
        z: msg.z + (Math.random() - 0.5) * 1.4,
        life: 60
      });
    }

    const jewelChance = (msg.rank === 'boss' ? 1.0 : msg.rank === 'elite' ? 0.65 : 0.28) + (s.masterTalents.m_zen || 0) * 0.04;
    if (Math.random() < jewelChance) {
      const pool = msg.rank === 'boss' ? ['bless', 'soul', 'chaos', 'harmony'] : ['bless', 'soul', 'chaos', 'life'];
      const jKey = pool[Math.floor(Math.random() * pool.length)];
      const j = JEWEL_INFO[jKey];
      sound.playJewelDrop();
      s.drops.push({
        uid: 'drp_' + (++s.uidCounter),
        kind: 'jewel', jewel: jKey,
        label: j.name, color: j.color,
        x: msg.x + (Math.random() - 0.5) * 1.8,
        z: msg.z + (Math.random() - 0.5) * 1.8,
        life: 60
      });
      s.addChat('loot', `✦ ¡Sonido cristalino! Cayó [${j.name}] (Botín Personal).`);
    }

    if (Math.random() < 0.45) { s.hpPots++; s.mpPots++; }
    s.notifyQuestKill(msg.tplId);
    if (msg.rank === 'boss') {
      s.pushBanner(`¡JEFE DERROTADO: ${msg.mobName}!`, 'Recoge tu Botín Personal Épico/Legendario y Joyas', '#ff9f1a');
      sound.playLevelUp();
    }
    s.save();
  }

  tick(dt) {
    const s = this.state;
    if (!s.started || !s.onlineMode || !this.connected) return;

    this.moveAccum += dt;
    if (this.moveAccum >= 0.075) { // ~13 Hz transform sync
      this.moveAccum = 0;
      const p = s.player;
      const wings = s.equipment.wings;
      this.send({
        t: 'move',
        zoneId: s.zoneId,
        x: +p.x.toFixed(2),
        y: +p.y.toFixed(2),
        z: +p.z.toFixed(2),
        yaw: +p.yaw.toFixed(3),
        isMoving: p.isMoving,
        sprinting: !!p.sprinting,
        attackAnim: +p.attackAnim.toFixed(2),
        attackStyle: p.attackStyle || 'slash',
        hp: Math.round(p.hp),
        maxHp: p.maxHp,
        level: s.level,
        masterLevel: s.masterLevel,
        wingsTier: wings ? wings.wingsTier : 0,
        wingColor: wings ? wings.wingColor : null,
        vis: s.getVisualSummary()
      });
    }
  }
}
