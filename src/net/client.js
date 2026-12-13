// Real-Time Multiplayer WebSocket Client (Authoritative Delta/AOI Sync + Guilds + Direct Trade + Admin + Graceful Offline Fallback)
import { ZONES, MOB_TEMPLATES } from '../data/world.js';
import { getItemDisplayName } from '../data/items.js';
import { hexToRgb } from '../engine/math.js';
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
    this.idleAccum = 0;
    this.lastMovePos = { x: NaN, y: NaN, z: NaN, yaw: NaN, moving: false, zone: '' };
    this.lastStaticSig = '';
    this.pendingTeleportReason = '';
    this.onStatusChange = null;
    this.onAuthResult = null;
    this.onAccountRoster = null;
    this.onAhResponse = null;
    this.authenticatedAsAccount = false;

    if (location.protocol === 'http:' || location.protocol === 'https:') {
      this.connect();
    }
  }

  markTeleport(reason) {
    this.pendingTeleportReason = reason || 'portal';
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
    return `${proto}//${location.host}${this.getApiBase()}ws`;
  }

  sendSaveBeacon(character) {
    if (!this.authenticatedAsAccount && !this.state.accountKey) return false;
    const sess = this.getSavedSession();
    if (!sess || !sess.token || !character) return false;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return false;
    const url = `${this.getApiBase()}api/save`;
    const body = JSON.stringify({ token: sess.token, charId: this.state.activeCharId || undefined, character });
    try {
      if (navigator.sendBeacon) {
        const blob = new Blob([body], { type: 'application/json' });
        if (navigator.sendBeacon(url, blob)) return true;
      }
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
      return true;
    } catch { return false; }
  }

  stayLocal() {
    this.localOnly = true;
    this.connected = false;
    this.ws?.close();
  }

  connect() {
    if (this.localOnly) return;
    if (this.ws && (this.ws.readyState === 0 || this.ws.readyState === 1)) return;
    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        if (this.localOnly) return;
        this.connected = true;
        this.lastStaticSig = '';
        if (this.pingTimer) clearInterval(this.pingTimer);
        this.pingTimer = setInterval(() => {
          if (this.localOnly || !this.connected) return;
          this.send({ t: 'ping', c: Date.now() });
        }, 5000);
        this.onStatusChange?.(true, this.onlineCount);
        if (this.state.started) {
          const prefs = this.state.serializeClientPrefs ? this.state.serializeClientPrefs() : this.state.serializeCharacter();
          const sess = this.getSavedSession();
          if (this.authenticatedAsAccount && sess && sess.token) {
            this.send({
              t: 'auth_token',
              token: sess.token,
              charId: this.state.activeCharId || undefined,
              resumeLive: true,
              character: prefs
            });
          } else {
            this.send({
              t: 'auth_guest',
              name: this.state.playerName,
              classId: this.state.classId,
              factionId: this.state.factionId,
              resumeLive: true
            });
          }
        }
      };

      ws.onmessage = e => {
        if (this.localOnly) return;
        let msg;
        try { msg = JSON.parse(e.data); } catch { return; }
        this.handleMessage(msg);
      };

      ws.onclose = () => {
        if (this.pingTimer) { clearInterval(this.pingTimer); this.pingTimer = null; }
        if (this.localOnly) return;
        const wasAuth = this.state.onlineMode;
        this.connected = false;
        this.state.onlineMode = false;
        this.onStatusChange?.(false, 0);
        if (wasAuth && this.state.started) {
          this.state.save(false);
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

  sendEcoAction(action, payload = {}) {
    return this.send({ t: 'eco_action', action, ...payload });
  }

  selectCharacter(charId) {
    return this.send({ t: 'char_select', charId });
  }

  createCharacter(hero, enter = true) {
    return this.send({
      t: 'char_create',
      name: hero?.name || 'Héroe',
      classId: hero?.classId || 'dk',
      factionId: hero?.factionId || 'alliance',
      enter: enter !== false
    });
  }

  deleteCharacter(charId) {
    return this.send({ t: 'char_delete', charId });
  }

  sendStashAction(payload = {}) {
    return this.send({ t: 'stash_action', ...payload });
  }

  triggerDevilSquare() {
    return this.send({ t: 'trigger_devilsquare' });
  }

  triggerChaosCastle() {
    return this.send({ t: 'trigger_chaoscastle' });
  }

  triggerIllusionTemple() {
    return this.send({ t: 'trigger_illusiontemple' });
  }

  triggerDoppelganger() {
    return this.send({ t: 'trigger_doppelganger' });
  }

  triggerImperialGuardian() {
    return this.send({ t: 'trigger_imperialguardian' });
  }

  startMythic(zoneId, level) {
    return this.send({ t: 'start_mythic', zoneId, level });
  }

  useRaidUtility(targetMobUid = '') {
    const pkt = { t: 'raid_utility' };
    if (targetMobUid) pkt.targetMobUid = targetMobUid;
    return this.send(pkt);
  }

  mythicTeleport(zoneId) {
    return this.send({ t: 'mythic_teleport', zoneId });
  }

  sendZoneTravel(zoneId, via = 'map', opts = null) {
    const pkt = { t: 'zone_travel', zoneId, via };
    if (opts?.gateId) pkt.gateId = opts.gateId;
    if (opts?.warpId) pkt.warpId = opts.warpId;
    return this.send(pkt);
  }

  sendReadyCheck(label = 'Encuentro de Grupo') {
    return this.send({ t: 'ready_check', label });
  }

  sendReadyReply(ready = true) {
    return this.send({ t: 'ready_reply', ready: !!ready });
  }

  triggerSeasonalBoss() {
    return this.send({ t: 'trigger_seasonal_boss' });
  }

  startAbyss(tier, role = 'healer') {
    return this.send({ t: 'start_abyss', tier, role });
  }

  setAbyssRole(role = 'healer') {
    return this.send({ t: 'abyss_role', role });
  }

  leaveAbyss() {
    return this.send({ t: 'abyss_leave' });
  }

  lfgList() {
    return this.send({ t: 'lfg_list' });
  }

  lfgPost(activity, note = '', minLv = 1) {
    return this.send({ t: 'lfg_post', activity, note, minLv });
  }

  lfgJoin(listingId) {
    return this.send({ t: 'lfg_join', listingId });
  }

  lfgLeave() {
    return this.send({ t: 'lfg_leave' });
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

    if (msg.t === 'account_roster') {
      s.accountKey = msg.accountKey || null;
      s.isAdmin = !!msg.isAdmin;
      s.activeCharId = msg.activeCharId || null;
      s.accountCharacters = Array.isArray(msg.characters) ? msg.characters : [];
      if (msg.warbandMentors) s.warbandMentors = msg.warbandMentors;
      if (msg.seasonalEvent) s.seasonalEvent = msg.seasonalEvent;
      if (msg.stash && s.applyStashSync) s.applyStashSync(msg.stash);
      this.authenticatedAsAccount = !!msg.accountKey;
      if (msg.sessionToken && msg.accountKey) {
        this.setSavedSession(msg.accountKey, msg.sessionToken);
      }
      this.onAccountRoster?.(msg);
      return;
    }

    if (msg.t === 'auth_ok') {
      this.myId = msg.id;
      s.onlineMode = true;
      s.myNetId = msg.id;
      s.accountKey = msg.accountKey || null;
      s.activeCharId = msg.activeCharId || msg.character?.charId || null;
      if (Array.isArray(msg.characters)) s.accountCharacters = msg.characters;
      if (msg.warbandMentors) s.warbandMentors = msg.warbandMentors;
      if (msg.seasonalEvent) s.seasonalEvent = msg.seasonalEvent;
      if (msg.stash && s.applyStashSync) s.applyStashSync(msg.stash);
      s.isAdmin = !!msg.isAdmin;
      if (msg.assignedName && !msg.accountKey) s.playerName = msg.assignedName;
      this.authenticatedAsAccount = !!msg.accountKey;
      if (msg.sessionToken && msg.accountKey) {
        this.setSavedSession(msg.accountKey, msg.sessionToken);
      }
      s.guild = msg.guild || null;
      s.roster = msg.roster || [];
      if (msg.goldenEvent) s.goldenEvent = { ...s.goldenEvent, ...msg.goldenEvent };
      if (msg.crywolfEvent) s.crywolfEvent = { ...s.crywolfEvent, ...msg.crywolfEvent };
      if (msg.devilSquareEvent) s.devilSquareEvent = { ...s.devilSquareEvent, ...msg.devilSquareEvent };
      if (msg.chaosCastleEvent) s.chaosCastleEvent = { ...s.chaosCastleEvent, ...msg.chaosCastleEvent };
      if (msg.illusionTempleEvent) s.illusionTempleEvent = { ...s.illusionTempleEvent, ...msg.illusionTempleEvent };
      if (msg.doppelgangerEvent) s.doppelgangerEvent = { ...s.doppelgangerEvent, ...msg.doppelgangerEvent };
      if (msg.imperialGuardianEvent) s.imperialGuardianEvent = { ...s.imperialGuardianEvent, ...msg.imperialGuardianEvent };
      if (msg.mythicState) s.mythicState = { affixes: msg.mythicState.affixes || [], activeRuns: { ...(msg.mythicState.activeRuns || {}) } };
      if (Array.isArray(msg.lfgListings)) s.lfgListings = msg.lfgListings;
      if (Array.isArray(msg.auctions)) s.auctionListings = msg.auctions;
      if (Array.isArray(msg.auctionHistory)) s.auctionHistory = msg.auctionHistory;
      if (msg.pendingZen > 0) {
        s.zen += msg.pendingZen;
        s.addChat('loot', `[Subasta] Recibiste ${msg.pendingZen} Zen por ventas mientras estabas desconectado.`);
      }
      for (const line of (msg.salesLog || [])) s.addChat('loot', line);
      if (msg.dailyWelcome && msg.dailyWelcome.restedGain > 0) {
        s.addChat('system', `💤 [Descanso] Mientras no estabas acumulaste +${msg.dailyWelcome.restedGain} XP Descansada: tu caza activa da XP doble hasta agotarla.`);
      }

      if (msg.resumeLive && s.started) {
        if (msg.character && s.applyAuthoritativeSync) s.applyAuthoritativeSync(msg.character);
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

    if (msg.t === 'stash_res') {
      if (msg.character && s.applyAuthoritativeSync) {
        s.applyAuthoritativeSync(msg.character);
      }
      if (msg.stash && s.applyStashSync) {
        s.applyStashSync(msg.stash);
      }
      if (msg.ok) {
        sound.playClick();
        if (msg.msg) s.addChat('loot', `🏛 [Baúl Compartido] ${msg.msg}`);
      } else if (msg.error) {
        s.addChat('system', `🏛 [Baúl Compartido] ${msg.error}`);
      }
      if (s.onUiNotify) s.onUiNotify('inventory', msg.ok ? (msg.msg || '') : (msg.error || ''));
      return;
    }

    if (msg.t === 'pong') {
      const c = Number(msg.c);
      if (Number.isFinite(c)) s.pingMs = Math.max(0, Math.min(9999, Date.now() - c));
      return;
    }

    if (msg.t === 'save_ack') {
      s.lastCloudSaveAt = msg.ts || Date.now();
      s.onSaveNotify?.(true);
      return;
    }

    if (msg.t === 'char_sync') {
      if (msg.wardrobe && s.accountStash) {
        s.accountStash.wardrobe = msg.wardrobe;
      }
      if (msg.character && s.applyAuthoritativeSync) {
        s.applyAuthoritativeSync(msg.character);
        if (s.onUiNotify) s.onUiNotify('');
      }
      return;
    }

    if (msg.t === 'eco_res') {
      if (msg.character && s.applyAuthoritativeSync) {
        s.applyAuthoritativeSync(msg.character);
      }
      if (msg.wardrobe && s.accountStash) {
        s.accountStash.wardrobe = msg.wardrobe;
      }
      if (msg.nodeId && msg.cooldownMs) {
        s.nodeCooldowns = s.nodeCooldowns || {};
        s.nodeCooldowns[msg.nodeId] = Date.now() + Number(msg.cooldownMs);
      }
      if (msg.stopHelper && s.helper) {
        s.helper.enabled = false;
      }
      if (msg.dropUid) {
        const dIdx = s.drops.findIndex(d => d && (d.uid === msg.dropUid || d.id === msg.dropUid));
        if (dIdx >= 0) {
          const dr = s.drops.splice(dIdx, 1)[0];
          const label = dr.kind === 'jewel' ? `+${dr.qty || 1} ${dr.label}` : (dr.kind === 'box' || dr.kind === 'seed_sphere') ? `+1 ${dr.label}` : dr.label;
          s.spawnFloatingText(dr.x, s.player.y + 0.3, dr.z, label, dr.color || '#facc15', dr.kind === 'jewel' || dr.kind === 'box' || dr.kind === 'seed_sphere');
        }
      }
      if (msg.buff) {
        s.player.buffs[msg.buff.id] = { ...msg.buff, remain: msg.buff.dur };
        s.recalcStats(false);
        s.broadcastVfx('ring', s.player.x, s.player.y, s.player.z, msg.buffColor || '#fb923c', { radius: 4.0, life: 0.6 });
      }
      if (msg.sound === 'click') sound.playClick();
      else if (msg.sound === 'jewel') sound.playJewelDrop();
      else if (msg.sound === 'forge_ok') sound.playForge(true);
      else if (msg.sound === 'forge_fail') sound.playForge(false);
      else if (msg.sound === 'levelup') sound.playLevelUp();
      else if (msg.sound === 'quest') sound.playQuestComplete();

      if (msg.banner) {
        s.pushBanner(msg.banner.title, msg.banner.sub || '', msg.banner.color || '#facc15');
      }
      if (msg.boxReveal) {
        s.onBoxReveal?.(msg.boxReveal);
        s.broadcastVfx('pillar', s.player.x, s.player.y, s.player.z, '#facc15', { radius: 2.2, life: 0.7 });
      }
      for (const ach of (msg.unlockedAch || [])) {
        sound.playQuestComplete();
        s.pushBanner(`🏆 ¡LOGRO: ${ach.name.toUpperCase()}!`, `Título <${ach.title}> • +${ach.rewardZen} Zen`, '#facc15');
        s.addChat('system', `🏆 ¡Logro desbloqueado: [${ach.name}]! Título <${ach.title}> y +${ach.rewardZen} Zen.`);
      }
      if (msg.vitals) {
        if (Number.isFinite(msg.vitals.hp)) s.player.hp = msg.vitals.hp;
        if (Number.isFinite(msg.vitals.mp)) s.player.mp = msg.vitals.mp;
        if (Number.isFinite(msg.vitals.sd)) s.player.sd = msg.vitals.sd;
      }
      if (msg.msg && !msg.silent) {
        const ch = (msg.topic === 'inventory' || msg.topic === 'shop' || msg.topic === 'chaos') ? 'loot' : 'system';
        s.addChat(ch, msg.msg);
      }
      if (s.onUiNotify) s.onUiNotify(msg.topic || '', msg.msg || '');
      return;
    }

    if (msg.t === 'pos_correct') {
      if (msg.zoneId && ZONES[msg.zoneId] && msg.zoneId !== s.zoneId) {
        s.zoneId = msg.zoneId;
        s.mobs = [];
        s.drops = [];
      }
      s.player.x = Number(msg.x) || s.player.x;
      s.player.y = Number(msg.y) || s.player.y;
      s.player.z = Number(msg.z) || s.player.z;
      return;
    }

    if (msg.t === 'vitals_sync') {
      if (Number.isFinite(msg.maxHp)) s.player.maxHp = msg.maxHp;
      if (Number.isFinite(msg.maxMp)) s.player.maxMp = msg.maxMp;
      if (Number.isFinite(msg.maxSd)) s.player.maxSd = msg.maxSd;
      if (Number.isFinite(msg.hp)) s.player.hp = Math.min(s.player.maxHp, msg.hp);
      if (Number.isFinite(msg.mp)) s.player.mp = Math.min(s.player.maxMp, msg.mp);
      if (Number.isFinite(msg.sd)) s.player.sd = Math.min(s.player.maxSd, msg.sd);
      return;
    }

    if (msg.t === 'ready_check_state') {
      s.activeReadyCheck = msg.rc || null;
      sound.playClick();
      if (s.onUiNotify) s.onUiNotify('online');
      return;
    }

    if (msg.t === 'zen_sync') {
      if (Number.isFinite(Number(msg.zen))) {
        s.zen = Math.max(0, Math.floor(Number(msg.zen)));
        if (s.onUiNotify) s.onUiNotify('inventory');
      }
      return;
    }

    if (msg.t === 'inv_sync') {
      if (Array.isArray(msg.inventory)) {
        s.inventory = msg.inventory;
        if (s.onUiNotify) s.onUiNotify('inventory');
      }
      return;
    }

    if (msg.t === 'roster') {
      s.roster = msg.players || [];
      this.onlineCount = s.roster.length;
      this.onStatusChange?.(true, this.onlineCount);
      if (s.onUiNotify) s.onUiNotify('online');
      return;
    }

    if (msg.t === 'golden_event') {
      s.goldenEvent = {
        ...s.goldenEvent,
        active: !!msg.active,
        zoneId: msg.zoneId || null,
        mobName: msg.mobName || '',
        label: msg.label || '',
        remain: msg.remain || 0
      };
      if (msg.active && msg.announce) sound.playGoldenHorn();
      return;
    }

    if (msg.t === 'crywolf_event') {
      s.crywolfEvent = { ...s.crywolfEvent, ...msg };
      if (msg.active && msg.announce) sound.playGoldenHorn();
      if (s.onUiNotify) s.onUiNotify('chaos');
      return;
    }

    if (msg.t === 'devilsquare_event') {
      s.devilSquareEvent = { ...s.devilSquareEvent, ...msg };
      if (msg.active && msg.announce) sound.playGoldenHorn();
      if (s.onUiNotify) s.onUiNotify('events');
      return;
    }

    if (msg.t === 'chaoscastle_event') {
      s.chaosCastleEvent = { ...s.chaosCastleEvent, ...msg };
      if (msg.active && msg.announce) sound.playGoldenHorn();
      if (s.onUiNotify) s.onUiNotify('events');
      return;
    }

    if (msg.t === 'illusiontemple_event') {
      s.illusionTempleEvent = { ...s.illusionTempleEvent, ...msg };
      if (msg.active && msg.announce) sound.playGoldenHorn();
      if (s.onUiNotify) s.onUiNotify('events');
      return;
    }

    if (msg.t === 'doppelganger_event') {
      s.doppelgangerEvent = { ...s.doppelgangerEvent, ...msg };
      if (msg.active && msg.announce) sound.playGoldenHorn();
      if (s.onUiNotify) s.onUiNotify('events');
      return;
    }

    if (msg.t === 'imperialguardian_event') {
      s.imperialGuardianEvent = { ...s.imperialGuardianEvent, ...msg };
      if (msg.active && msg.announce) sound.playGoldenHorn();
      if (s.onUiNotify) s.onUiNotify('events');
      return;
    }

    if (msg.t === 'mythic_event') {
      s.mythicState = s.mythicState || { affixes: [], activeRuns: {} };
      if (Array.isArray(msg.affixes)) s.mythicState.affixes = msg.affixes;
      if (msg.zoneId) {
        if (msg.active) s.mythicState.activeRuns[msg.zoneId] = { ...msg };
        else delete s.mythicState.activeRuns[msg.zoneId];
      }
      if (msg.active && msg.announce) sound.playGoldenHorn();
      if (s.onUiNotify) s.onUiNotify('events');
      return;
    }

    if (msg.t === 'lfg_sync') {
      s.lfgListings = Array.isArray(msg.listings) ? msg.listings : [];
      if (s.onUiNotify) s.onUiNotify('online');
      return;
    }

    // Party
    if (msg.t === 'party_invite') {
      s.pendingPartyInvite = {
        partyId: msg.partyId,
        fromId: msg.fromId,
        fromName: msg.fromName,
        fromClass: msg.fromClass,
        fromLevel: msg.fromLevel || 1
      };
      sound.playQuestComplete();
      s.addChat('system', `✦ [Grupo] ${msg.fromName} (Niv.${msg.fromLevel || 1}) te invitó a unirte a su grupo.`);
      if (s.onUiNotify) s.onUiNotify('online');
      return;
    }

    if (msg.t === 'party_sync') {
      s.party = msg.party || null;
      if (s.party) s.pendingPartyInvite = null;
      if (s.onUiNotify) s.onUiNotify('online');
      return;
    }

    // Guilds
    if (msg.t === 'guild_sync') {
      s.guild = msg.guild || null;
      if (s.guild) s.pendingGuildInvite = null;
      if (s.onUiNotify) s.onUiNotify('online');
      return;
    }

    if (msg.t === 'guild_invite') {
      s.pendingGuildInvite = {
        guildId: msg.guildId,
        guildName: msg.guildName,
        guildTag: msg.guildTag,
        fromName: msg.fromName
      };
      sound.playQuestComplete();
      s.addChat('system', `🏰 [Gremio] ${msg.fromName} te invitó al Gremio [${msg.guildTag}] ${msg.guildName}. Abre [O] -> Gremio para aceptar.`);
      if (s.onUiNotify) s.onUiNotify('online');
      return;
    }

    if (msg.t === 'guild_err') {
      s.addChat('system', `🏰 [Gremio] ${msg.error}`);
      if (s.onUiNotify) s.onUiNotify('online', msg.error);
      return;
    }

    // Direct Player-to-Player Trade
    if (msg.t === 'trade_invite') {
      s.pendingTradeInvite = {
        tradeId: msg.tradeId,
        fromId: msg.fromId,
        fromName: msg.fromName,
        fromLevel: msg.fromLevel || 1
      };
      sound.playQuestComplete();
      s.addChat('system', `🤝 [Comercio] ${msg.fromName} (Niv.${msg.fromLevel || 1}) quiere comerciar contigo. Abre [O] para aceptar.`);
      if (s.onUiNotify) s.onUiNotify('online');
      return;
    }

    if (msg.t === 'trade_state') {
      s.pendingTradeInvite = null;
      s.activeTrade = msg;
      if (s.onUiNotify) s.onUiNotify('trade');
      return;
    }

    if (msg.t === 'trade_complete') {
      s.activeTrade = null;
      if (Number.isFinite(Number(msg.zen))) s.zen = Math.max(0, Math.floor(Number(msg.zen)));
      if (Array.isArray(msg.inventory)) s.inventory = msg.inventory;
      sound.playQuestComplete();
      s.addChat('loot', `🤝 [Comercio] ¡Intercambio completado con ${msg.partner}!`);
      s.pushBanner('¡INTERCAMBIO COMPLETADO!', `Comercio confirmado con ${msg.partner}`, '#4ade80');
      if (s.onUiNotify) s.onUiNotify('trade_close');
      return;
    }

    if (msg.t === 'trade_cancel') {
      s.activeTrade = null;
      s.pendingTradeInvite = null;
      s.addChat('system', `🤝 [Comercio] ${msg.reason || 'Intercambio cancelado.'}`);
      if (s.onUiNotify) s.onUiNotify('trade_close');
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
      s.spawnVfx(msg.kind, msg.x, msg.y, msg.z, msg.color, {
        radius: msg.radius, scale: msg.scale, life: msg.life,
        skillId: msg.skillId || '', vfxTag: msg.vfxTag || '', yaw: msg.yaw || 0
      });
      return;
    }

    if (msg.t === 'combat_event' && msg.kind === 'interrupt') {
      s.spawnFloatingText(msg.x, msg.y + 1.6, msg.z, `¡INTERRUMPIDO (${msg.actorName})!`, '#fde047', true);
      s.addChat('combat', `¡${msg.actorName} interrumpió [${msg.spellName}] de ${msg.mobName}!`);
      if (msg.actorName === s.playerName) {
        s.records.interrupts = (s.records.interrupts || 0) + 1;
        s.checkAchievements();
      }
      sound.playInterrupt();
      return;
    }

    if (msg.t === 'combat_event' && msg.kind === 'interrupt_miss') {
      s.spawnFloatingText(msg.x ?? s.player.x, (msg.y ?? s.player.y) + 1.4, msg.z ?? s.player.z, '¡INTERRUPCIÓN FALLIDA!', '#f87171', true);
      s.interruptMissFlash = {
        text: `⚠ ¡INTERRUPCIÓN FALLIDA! <b>${msg.mobName || 'Objetivo'}</b> no estaba lanzando ningún hechizo`,
        until: Date.now() + 2100
      };
      s.addChat('combat', `⚠ [${msg.mobName || 'Objetivo'}] no estaba lanzando ningún hechizo interrumpible.`);
      sound.playInterruptMiss();
      return;
    }

    if (msg.t === 'abyss_state') {
      s.abyssRun = msg.active ? { ...msg } : null;
      s.onUiNotify?.('events');
      return;
    }

    if (msg.t === 'cd_reduce') {
      const sec = Math.max(0.5, Math.min(10, Number(msg.sec) || 3));
      if (Array.isArray(s.player?.cds)) {
        for (let i = 0; i < s.player.cds.length; i++) {
          if (s.player.cds[i] > 0) s.player.cds[i] = Math.max(0, s.player.cds[i] - sec);
        }
      }
      s.spawnFloatingText(s.player.x, s.player.y + 1.1, s.player.z, `⚡ -${sec}s CD (${msg.label || 'Senda'})`, '#fde047', true);
      sound.playInterrupt();
      return;
    }

    if (msg.t === 'raid_utility_rx') {
      const col = msg.color || '#38bdf8';
      if (msg.isCaster) {
        s.player.raidUtilCd = Number(msg.cd) || 90;
      }
      if (msg.satedDur > 0) {
        s.player.satedRemain = Math.max(s.player.satedRemain || 0, Number(msg.satedDur) || 120);
      }
      if (msg.battleRezDur > 0) {
        s.player.battleRezRemain = Math.max(s.player.battleRezRemain || 0, Number(msg.battleRezDur) || 60);
      }
      if (msg.healPct > 0) {
        const amt = Math.round(s.player.maxHp * msg.healPct);
        s.player.hp = Math.min(s.player.maxHp, s.player.hp + amt);
        s.spawnFloatingText(s.player.x, s.player.y + 0.3, s.player.z, `+${amt} HP (${msg.utilName})`, '#4ade80', true);
      }
      if (msg.sdRestorePct > 0) {
        const amt = Math.round(s.player.maxSd * msg.sdRestorePct);
        s.player.sd = Math.min(s.player.maxSd, (s.player.sd || 0) + amt);
        s.spawnFloatingText(s.player.x, s.player.y + 0.5, s.player.z, `+${amt} SD`, '#facc15', true);
      }
      if (msg.buff) {
        s.player.buffs[msg.buff.id] = { ...msg.buff, remain: msg.buff.dur };
        s.recalcStats(false);
      }
      s.spawnFloatingText(s.player.x, s.player.y + 0.85, s.player.z, `★ ${msg.utilName}!`, col, true);
      const tgtNote = msg.targetMobName ? ` sobre ${msg.targetMobName}` : '';
      s.addChat('combat', `★ [Utilidad de Banda] ¡${msg.fromName} activó [${msg.utilName}]${tgtNote}!`);
      if (msg.kind === 'bloodlust' || msg.kind === 'battlerez') sound.playLevelUp();
      else sound.playSkill('aura_gold');
      return;
    }

    if (msg.t === 'mythic_teleport_ok') {
      if (msg.character && s.applyAuthoritativeSync) {
        s.applyAuthoritativeSync(msg.character);
      }
      if (s.onServerZoneTeleport) {
        s.onServerZoneTeleport(msg.zoneId, msg.x, msg.z, msg.reason || 'mythic');
      }
      return;
    }

    if (msg.t === 'zone_snap' && msg.zoneId === s.zoneId) {
      this.applyZoneSnapshot(msg);
      return;
    }

    if (msg.t === 'zone_delta' && msg.zoneId === s.zoneId) {
      this.applyZoneDelta(msg);
      return;
    }

    if (msg.t === 'mob_hit') {
      if (msg.dodged) {
        s.spawnFloatingText(s.player.x, s.player.y, s.player.z, '¡ESQUIVADO!', '#38bdf8');
        return;
      }
      if (Number.isFinite(msg.newHp) && Number.isFinite(msg.newSd)) {
        const p = s.player;
        const sdLost = Math.max(0, Math.round((p.sd || 0) - msg.newSd));
        p.hp = msg.newHp;
        p.sd = msg.newSd;
        p.inCombat = 6;
        p.hitFlash = 0.85;
        p.camShake = Math.max(p.camShake, msg.shake || 0.35);
        if (sdLost > 0 && !msg.died && !msg.battleRezTriggered) {
          s.spawnFloatingText(p.x, p.y + 0.55, p.z, `-${sdLost} SD`, '#facc15');
        }
        s.spawnFloatingText(p.x, p.y, p.z, `-${msg.dmg}`, '#ff5252');
        if (msg.battleRezTriggered) {
          p.battleRezRemain = 0;
          if (p.buffs?.battlerez_pact) delete p.buffs.battlerez_pact;
          sound.playLevelUp();
          s.pushBanner('✚ ¡RENACIMIENTO EN COMBATE!', 'Tu Pacto de Resurrección evitó la muerte (55% HP y Escudo SD)', '#4ade80');
          s.addChat('combat', '✚ ¡Renacimiento en Combate activado! Resucitaste en el lugar con 55% HP y SD.');
        } else if (msg.died) {
          s.killStreak = 0;
          s.killStreakRemain = 0;
          p.stunTimer = 0;
          p.combo.step = 0;
          p.combo.timer = 0;
          p.activeProc = null;
          p.casting = null;
          if (msg.respawnPos) {
            p.x = msg.respawnPos.x;
            p.y = msg.respawnPos.y;
            p.z = msg.respawnPos.z;
          }
          s.telegraphs = [];
          s.pushBanner('Has Caído en Combate', 'El Ángel de la Resurrección te restauró en el punto seguro', '#f87171');
          s.addChat('combat', `Fuiste derrotado por ${msg.source || 'Monstruo'} y resucitado en la zona segura.`);
        }
      } else {
        s.damagePlayer(msg.dmg, msg.source || 'Monstruo', { pvp: false });
      }
      if (msg.shake) s.player.camShake = Math.max(s.player.camShake, msg.shake);
      // Damage Reflection is now resolved by the server when the mob hits you.
      return;
    }

    if (msg.t === 'mob_reward') {
      this.applyMobReward(msg);
      return;
    }

    if (msg.t === 'pvp_incoming') {
      s.lastPvpAttackerId = msg.fromId;
      if (msg.died) {
        s.player.hp = 0;
        s.damagePlayer(1, `${msg.fromName} (${msg.skillName})`, { pvp: true, bypassSd: true, serverAuthoritativeDeath: true });
      } else {
        if (Number.isFinite(Number(msg.newHp))) s.player.hp = Math.max(1, Number(msg.newHp));
        if (Number.isFinite(Number(msg.newSd))) s.player.sd = Math.max(0, Number(msg.newSd));
        s.player.camShake = Math.max(s.player.camShake, 0.35);
        s.spawnFloatingText(s.player.x, s.player.y + 0.4, s.player.z, `-${msg.dmg} PvP`, '#ff6b6b', true);
      }
      if (msg.stun > 0) {
        s.player.stunTimer = Math.max(s.player.stunTimer || 0, Number(msg.stun) || 0);
        s.spawnFloatingText(s.player.x, s.player.y + 0.9, s.player.z, `¡ATURDIDO (${Number(msg.stun).toFixed(1)}s)!`, '#f87171', true);
      }
      return;
    }

    if (msg.t === 'pvp_kill_credit') {
      if (msg.character && s.applyAuthoritativeSync) {
        s.applyAuthoritativeSync(msg.character);
      } else {
        s.honor += msg.honor || 120;
        s.pvpKills = (s.pvpKills || 0) + 1;
        s.gainReputation('pvp', 95);
      }
      s.pushBanner(`¡VICTORIA PvP!`, `Derrotaste a ${msg.victimName} (+${msg.honor || 120} Honor)`, '#f87171');
      sound.playLevelUp();
      return;
    }

    if (msg.t === 'pvp_victory') {
      if (msg.character && s.applyAuthoritativeSync) {
        s.applyAuthoritativeSync(msg.character);
      } else {
        s.honor += 300;
        s.zen += 2000;
        s.gainReputation('pvp', 320);
      }
      s.pushBanner(`¡VICTORIA DE FACCIÓN EN LOREN!`, '+300 Honor, +2000 Zen y Reputación de Loren', '#4ea8ff');
      sound.playLevelUp();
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

    if (msg.t === 'trinket_proc') {
      const col = msg.color || '#38bdf8';
      if (msg.healPct > 0) {
        const amt = Math.round(s.player.maxHp * msg.healPct);
        s.player.hp = Math.min(s.player.maxHp, s.player.hp + amt);
        s.spawnFloatingText(s.player.x, s.player.y + 0.3, s.player.z, `+${amt} HP (${msg.label || 'Abalorio'})`, '#4ade80', true);
      }
      if (msg.sdRestorePct > 0) {
        const amt = Math.round(s.player.maxSd * msg.sdRestorePct);
        s.player.sd = Math.min(s.player.maxSd, s.player.sd + amt);
        s.spawnFloatingText(s.player.x, s.player.y + 0.5, s.player.z, `+${amt} SD (${msg.label || 'Barrera'})`, col, true);
        s.addChat('combat', `✦ [Abalorio] ¡${msg.label || 'Barrera Abisal'} restauró +${amt} Escudo SD!`);
      }
      if (msg.buff) {
        s.player.buffs[msg.buff.id] = { ...msg.buff, remain: msg.buff.dur };
        s.recalcStats(false);
        s.spawnFloatingText(s.player.x, s.player.y + 0.6, s.player.z, `✦ ${msg.buff.name}!`, col, true);
        s.addChat('combat', `✦ [Abalorio] ¡Se activó [${msg.buff.name}] durante ${msg.buff.dur}s!`);
      }
      s.spawnVfx('ring', s.player.x, s.player.y, s.player.z, col, { radius: 3.4, life: 0.55 });
      return;
    }

    if (msg.t === 'ah_sync') {
      s.auctionListings = msg.auctions || [];
      if (Array.isArray(msg.history)) s.auctionHistory = msg.history;
      if (s.onUiNotify) s.onUiNotify('auction');
      return;
    }

    if (msg.t === 'ah_cancel_res') {
      if (Array.isArray(msg.auctions)) s.auctionListings = msg.auctions;
      if (Array.isArray(msg.history)) s.auctionHistory = msg.history;
      if (msg.character && s.applyAuthoritativeSync) {
        s.applyAuthoritativeSync(msg.character);
      }
      if (msg.ok && msg.listing) {
        const label = msg.listing.type === 'item' && msg.listing.item
          ? getItemDisplayName(msg.listing.item)
          : `${msg.listing.qty || 1}x ${msg.listing.name || msg.listing.jewel}`;
        s.addChat('loot', `[Subasta] Cancelaste [${label}]. Devuelto a tu inventario/joyas.`);
        sound.playClick();
      }
      this.onAhResponse?.(msg);
      if (s.onUiNotify) s.onUiNotify('auction');
      return;
    }

    if (msg.t === 'ah_buy_res') {
      if (Array.isArray(msg.auctions)) s.auctionListings = msg.auctions;
      if (Array.isArray(msg.history)) s.auctionHistory = msg.history;
      if (msg.ok && msg.listing) {
        const l = msg.listing;
        if (msg.character && s.applyAuthoritativeSync) {
          s.applyAuthoritativeSync(msg.character);
        } else {
          if (Number.isFinite(Number(msg.buyerZen))) s.zen = Math.max(0, Math.floor(Number(msg.buyerZen)));
          else s.zen = Math.max(0, s.zen - l.buyout);
          if (l.type === 'item') s.addItemToInventory(l.item);
          else s.jewels[l.jewel] = (s.jewels[l.jewel] || 0) + (l.qty || 1);
        }
        if (l.type === 'item') {
          s.addChat('loot', `[Subasta] Compraste [${getItemDisplayName(l.item)}] por ${l.buyout.toLocaleString()} Zen.`);
        } else {
          s.addChat('loot', `[Subasta] Compraste [${l.qty || 1}x ${l.name || l.jewel}] por ${l.buyout.toLocaleString()} Zen.`);
        }
        sound.playForge(true);
      }
      this.onAhResponse?.(msg);
      if (s.onUiNotify) s.onUiNotify('auction');
      return;
    }

    if (msg.t === 'ah_sale_paid') {
      s.zen += msg.zen || 0;
      s.addChat('loot', msg.text);
      sound.playJewelDrop();
      if (s.onUiNotify) s.onUiNotify('auction');
    }
  }

  upsertRemotePlayer(rp) {
    const s = this.state;
    if (rp.id === s.myNetId) return;
    const existing = s.remotePlayers.get(rp.id);
    if (existing) {
      existing.tx = rp.x; existing.ty = rp.y; existing.tz = rp.z; existing.tyaw = rp.yaw;
      existing.hp = rp.hp; existing.maxHp = rp.maxHp;
      existing.sd = rp.sd ?? existing.sd; existing.maxSd = rp.maxSd ?? existing.maxSd;
      existing.guildTag = rp.guildTag || '';
      existing.heroTitle = rp.heroTitle || '';
      existing.partyId = rp.partyId || null;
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

  upsertMobIntoMap(mobMap, sm) {
    const s = this.state;
    const tpl = MOB_TEMPLATES[sm.tplId];
    if (!tpl) return;
    let m = mobMap.get(sm.uid);
    if (sm.dead) {
      if (s.targetId === sm.uid) s.targetId = null;
      if (m) { m.dead = true; m.hp = 0; m.casting = null; }
      return;
    }
    if (!m) {
      m = {
        uid: sm.uid, tplId: sm.tplId,
        modelTpl: sm.modelTpl || tpl.modelTpl || sm.tplId,
        name: sm.name || tpl.name, level: tpl.level, rank: tpl.rank, pvp: !!tpl.pvp,
        golden: !!(sm.golden || tpl.golden),
        isSeasonalBoss: !!sm.isSeasonalBoss,
        isPreyStalker: !!sm.isPreyStalker,
        boxTier: sm.boxTier || tpl.boxTier || 1,
        phases: tpl.phases || [],
        phaseIdx: sm.phaseIdx || 0,
        aggroId: sm.aggroId || '',
        aggroName: sm.aggroName || '',
        evading: !!sm.evading,
        auras: Array.isArray(sm.auras) ? sm.auras : [],
        shape: tpl.shape, flying: !!tpl.flying, flyHeight: Number(tpl.flyHeight) || 0, wingKey: tpl.wingKey || null, scale: tpl.scale,
        bodyRgb: hexToRgb(tpl.bodyColor), accentRgb: hexToRgb(tpl.accentColor),
        x: sm.x, y: sm.y, z: sm.z, yaw: sm.yaw,
        tx: sm.x, ty: sm.y, tz: sm.z, tyaw: sm.yaw,
        hp: sm.hp, maxHp: sm.maxHp,
        dead: false, walkPhase: Math.random() * 6,
        swingAnim: 0, hitFlash: 0, casting: null,
        sunderTimer: 0, weakTimer: 0, stunTimer: 0, slowTimer: 0
      };
      mobMap.set(sm.uid, m);
    } else {
      const wasDead = m.dead;
      if (sm.name) m.name = sm.name;
      m.tx = sm.x; m.ty = sm.y; m.tz = sm.z; m.tyaw = sm.yaw;
      if (wasDead) { m.x = sm.x; m.y = sm.y; m.z = sm.z; m.yaw = sm.yaw; }
      m.hp = sm.hp; m.maxHp = sm.maxHp;
      m.dead = false;
      m.phaseIdx = sm.phaseIdx || 0;
      m.aggroId = sm.aggroId || '';
      m.aggroName = sm.aggroName || '';
      m.evading = !!sm.evading;
      m.auras = Array.isArray(sm.auras) ? sm.auras : [];
      m.hitFlash = Math.max(m.hitFlash, sm.hitFlash || 0);
      m.swingAnim = Math.max(m.swingAnim, sm.swingAnim || 0);
      m.sunderTimer = sm.sunder ? 2 : 0;
      m.weakTimer = sm.weak ? 2 : 0;
      m.stunTimer = sm.stun ? 1 : 0;
      m.slowTimer = sm.slow ? 1 : 0;
    }
    m.casting = sm.casting;
  }

  applyZoneSnapshot(snap) {
    const s = this.state;
    const seenIds = new Set();
    for (const rp of (snap.players || [])) {
      if (rp.id === s.myNetId) continue;
      seenIds.add(rp.id);
      this.upsertRemotePlayer(rp);
    }
    for (const id of s.remotePlayers.keys()) {
      if (!seenIds.has(id)) {
        s.remotePlayers.delete(id);
        if (s.targetId === 'player:' + id) s.targetId = null;
      }
    }

    const oldMap = new Map(s.mobs.map(m => [m.uid, m]));
    const nextMap = new Map();
    for (const sm of (snap.mobs || [])) {
      if (oldMap.has(sm.uid)) nextMap.set(sm.uid, oldMap.get(sm.uid));
      this.upsertMobIntoMap(nextMap, sm);
    }
    s.mobs = [...nextMap.values()];

    s.telegraphs = (snap.telegraphs || []).map(tg => ({ ...tg, rgb: hexToRgb(tg.color || '#ef4444') }));
    this.applyPvpState(snap);
  }

  applyZoneDelta(delta) {
    const s = this.state;
    for (const rp of (delta.playersUpsert || [])) this.upsertRemotePlayer(rp);
    for (const pid of (delta.playersRemove || [])) {
      s.remotePlayers.delete(pid);
      if (s.targetId === 'player:' + pid) s.targetId = null;
    }

    if (delta.mobsUpsert?.length || delta.mobsRemove?.length) {
      const mobMap = new Map(s.mobs.map(m => [m.uid, m]));
      for (const uid of (delta.mobsRemove || [])) {
        mobMap.delete(uid);
        if (s.targetId === uid) s.targetId = null;
      }
      for (const sm of (delta.mobsUpsert || [])) this.upsertMobIntoMap(mobMap, sm);
      s.mobs = [...mobMap.values()];
    }

    if (delta.telegraphs) {
      s.telegraphs = delta.telegraphs.map(tg => ({ ...tg, rgb: hexToRgb(tg.color || '#ef4444') }));
    }
    this.applyPvpState(delta);
  }

  applyPvpState(pkt) {
    const s = this.state;
    if (pkt.capturePoints?.length) {
      s.capturePoints = pkt.capturePoints.map(cp => ({
        ...cp,
        owner: cp.owner === s.factionId ? 'ally' : cp.owner === 'neutral' ? 'neutral' : 'enemy'
      }));
    }
    if (pkt.pvpScore) {
      s.pvpScore = {
        ally: s.factionId === 'alliance' ? pkt.pvpScore.alliance : pkt.pvpScore.legion,
        enemy: s.factionId === 'alliance' ? pkt.pvpScore.legion : pkt.pvpScore.alliance
      };
    }
    if (pkt.siege) {
      s.siegeState = pkt.siege;
    }
    if (pkt.crywolf) {
      s.crywolfEvent = { ...s.crywolfEvent, ...pkt.crywolf };
    }
    if (pkt.devilSquare) {
      s.devilSquareEvent = { ...s.devilSquareEvent, ...pkt.devilSquare };
    }
    if (pkt.chaosCastle) {
      s.chaosCastleEvent = { ...s.chaosCastleEvent, ...pkt.chaosCastle };
    }
    if (pkt.illusionTemple) {
      s.illusionTempleEvent = { ...s.illusionTempleEvent, ...pkt.illusionTemple };
    }
    if (pkt.doppelganger) {
      s.doppelgangerEvent = { ...s.doppelgangerEvent, ...pkt.doppelganger };
    }
    if (pkt.imperialGuardian) {
      s.imperialGuardianEvent = { ...s.imperialGuardianEvent, ...pkt.imperialGuardian };
    }
    if (pkt.mythicRun) {
      s.mythicState = s.mythicState || { affixes: [], activeRuns: {} };
      if (Array.isArray(pkt.mythicRun.affixes)) s.mythicState.affixes = pkt.mythicRun.affixes;
      if (pkt.mythicRun.zoneId) {
        if (pkt.mythicRun.active) s.mythicState.activeRuns[pkt.mythicRun.zoneId] = pkt.mythicRun;
        else delete s.mythicState.activeRuns[pkt.mythicRun.zoneId];
      }
    }
  }

  applyMobReward(msg) {
    const s = this.state;
    const pTag = msg.partyBonus > 0 ? ` (+${Math.round(msg.partyBonus * 100)}% Co-op!)` : '';
    const hTag = msg.helperActive ? ' [Helper 75%]' : '';
    s.zenSessionEarned = (s.zenSessionEarned || 0) + Math.max(0, Number(msg.zen) || 0);
    if (Number.isFinite(msg.killStreak) && msg.killStreak > 0) {
      s.killStreak = msg.killStreak;
      s.killStreakRemain = 15.0;
      if (msg.killStreak === 10 || msg.killStreak === 20 || msg.killStreak === 35) {
        s.pushBanner(`🔥 ¡RACHA DE CAZA ×${msg.killStreak}!`, msg.killStreak >= 20 ? '¡Fiebre de Kundun activa! (+XP y +Zen)' : '¡Sigue encadenando bajas para bonus!', '#facc15');
      }
    }

    if (msg.character && s.applyAuthoritativeSync) {
      const prevLv = s.level;
      const prevMaster = s.masterLevel;
      s.applyAuthoritativeSync(msg.character);
      const rTag = msg.restedBonus > 0 ? ` 💤+${msg.restedBonus}` : '';
      s.addChat('combat', `Derrotaste a ${msg.mobName} (+${msg.xp} XP${rTag}${pTag}${hTag}, +${msg.zen} Zen).`);
      if (msg.restedBonus > 0 && s.player) {
        s.spawnFloatingText?.(s.player.x, s.player.y + 2.6, s.player.z, `💤 +${msg.restedBonus} XP`, '#60a5fa', false);
      }
      if (Array.isArray(msg.dailyCompleted) && msg.dailyCompleted.length) {
        s.notifyDailyCompleted?.(msg.dailyCompleted);
      }

      if (msg.vaultUnlocked) {
        sound.playQuestComplete();
        s.addChat('system', '🏛 [Bóveda del Reino] ¡Desbloqueaste o mejoraste una recompensa diaria! Abre [L] → Bóveda.');
      }

      if (s.level > prevLv) {
        sound.playLevelUp();
        s.spawnVfx('pillar', s.player.x, s.player.y, s.player.z, '#facc15', { radius: 3.4, life: 1.2 });
        s.pushBanner(`¡SUBISTE A NIVEL ${s.level}!`, '+5 Puntos MU [C] • +1 Talento [N] • Sin Resets', '#facc15');
        s.addChat('system', `¡Has alcanzado el Nivel ${s.level}! Ganaste +5 Puntos de Atributo MU y +1 Punto de Talento.`);
      } else if (s.masterLevel > prevMaster) {
        sound.playLevelUp();
        s.pushBanner(`¡MASTER LEVEL ${s.masterLevel}!`, '+1 Punto de Árbol Master Season 6 [N]', '#c084fc');
        s.addChat('system', `¡Has subido a Master Level ${s.masterLevel}!`);
      }

      // Spawn authoritative server-rolled personal drops (preserving server drop UIDs!)
      for (const dr of (msg.drops || [])) {
        if (!dr || !dr.uid) continue;
        s.drops.push({ ...dr, age: 0, life: dr.life || 60 });
        if (dr.kind === 'box') {
          sound.playJewelDrop();
          s.addChat('loot', `★ ¡BOTÍN ÉPICO! Cayó [${dr.label}] de ${msg.mobName}.`);
        } else if (dr.kind === 'jewel') {
          sound.playJewelDrop();
          s.addChat('loot', `✦ ¡Sonido cristalino! Cayó [${dr.label}] de ${msg.mobName}.`);
        } else if (dr.kind === 'seed_sphere') {
          sound.playJewelDrop();
          s.addChat('loot', `❖ ¡Esfera Elemental! Cayó [${dr.label}] de ${msg.mobName}.`);
        }
      }

      for (const ach of (msg.unlockedAch || [])) {
        sound.playQuestComplete();
        s.pushBanner(`🏆 ¡LOGRO: ${ach.name.toUpperCase()}!`, `Título <${ach.title}> • +${ach.rewardZen} Zen`, '#facc15');
        s.addChat('system', `🏆 ¡Logro desbloqueado: [${ach.name}]! Título <${ach.title}> y +${ach.rewardZen} Zen.`);
      }

      s.advanceTutorial?.('kill');
      if (msg.rank === 'boss') {
        s.pushBanner(`¡JEFE DERROTADO: ${msg.mobName}!`, 'Recoge tu Botín Personal (Box of Kundun, Épicos y Joyas)', '#ff9f1a');
        sound.playLevelUp();
      } else if (msg.golden) {
        s.pushBanner(`★ ¡INVASOR DORADO ABATIDO!`, `${msg.mobName} soltó Box of Kundun +${msg.boxTier || 1} y Joyas`, '#facc15');
        sound.playLevelUp();
      }
      if (s.onUiNotify) s.onUiNotify('');
      return;
    }

    // Legacy fallback if server doesn't include authoritative character snapshot
    const bonus = 1 + (msg.partyBonus || 0);
    const xpGain = Math.round(msg.xp * bonus);
    const zenGain = Math.round(msg.zen * (1 + (s.masterTalents.m_zen || 0) * 0.12));
    s.gainXp(xpGain);
    s.zen += zenGain;
    s.addChat('combat', `Derrotaste a ${msg.mobName} (+${xpGain} XP${pTag}, +${zenGain} Zen).`);
    s.spawnLootDrops({
      x: msg.x, z: msg.z, level: msg.level, rank: msg.rank,
      golden: !!msg.golden, boxTier: msg.boxTier || 1, pvp: !!msg.pvp, mobName: msg.mobName
    });
    s.notifyQuestKill(msg.tplId);
    s.advanceTutorial?.('kill');
    s.checkAchievements();
    s.save();
  }

  tick(dt) {
    const s = this.state;
    if (!s.started || !s.onlineMode || !this.connected) return;

    this.moveAccum += dt;
    this.idleAccum += dt;
    if (this.moveAccum < 0.085) return; // ~12 Hz max while moving
    this.moveAccum = 0;

    const p = s.player;
    const visYaw = Number.isFinite(p.facingYaw) ? p.facingYaw : p.yaw;
    const x = +p.x.toFixed(2), y = +p.y.toFixed(2), z = +p.z.toFixed(2), yaw = +visYaw.toFixed(3);
    const wings = s.equipment.wings;
    const vis = s.getVisualSummary();
    const staticSig = JSON.stringify({
      t: s.heroTitle || '', lv: s.level, ml: s.masterLevel,
      wt: wings ? wings.wingsTier : 0, wc: wings ? wings.wingColor : null,
      hp: Math.round(p.hp), mp: Math.round(p.mp), sd: Math.round(p.sd || 0),
      vis
    });

    const moved =
      this.lastMovePos.zone !== s.zoneId ||
      Math.abs(this.lastMovePos.x - x) > 0.04 ||
      Math.abs(this.lastMovePos.z - z) > 0.04 ||
      Math.abs(this.lastMovePos.yaw - yaw) > 0.04 ||
      this.lastMovePos.moving !== p.isMoving ||
      p.attackAnim > 0.05 ||
      !!this.pendingTeleportReason;

    const staticChanged = staticSig !== this.lastStaticSig;
    if (!moved && !staticChanged && this.idleAccum < 1.0) return; // Skip redundant idle packets!
    this.idleAccum = 0;

    const pkt = {
      t: 'move',
      zoneId: s.zoneId,
      x, y, z, yaw,
      isMoving: p.isMoving,
      sprinting: !!p.sprinting,
      attackAnim: +p.attackAnim.toFixed(2),
      attackStyle: p.attackStyle || 'slash'
    };
    if (this.pendingTeleportReason) {
      pkt.teleportReason = this.pendingTeleportReason;
      this.pendingTeleportReason = '';
    }
    // Only send heavy metadata & visuals when they actually change!
    if (staticChanged) {
      this.lastStaticSig = staticSig;
      pkt.hp = Math.round(p.hp);
      pkt.maxHp = p.maxHp;
      pkt.mp = Math.round(p.mp);
      pkt.maxMp = p.maxMp;
      pkt.sd = Math.round(p.sd || 0);
      pkt.maxSd = p.maxSd || 100;
      pkt.heroTitle = s.heroTitle || '';
      pkt.level = s.level;
      pkt.masterLevel = s.masterLevel;
      pkt.wingsTier = wings ? wings.wingsTier : 0;
      pkt.wingColor = wings ? wings.wingColor : null;
      pkt.vis = vis;
    }

    this.lastMovePos = { x, y, z, yaw, moving: p.isMoving, zone: s.zoneId };
    this.send(pkt);
  }
}
