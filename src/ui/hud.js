// Live WoW x MU Season 6 HUD, 3D Nameplates Overlay, Real 1:1 MU Minimap & Action Bars
import { projectToScreen, terrainHeight } from '../engine/math.js';
import { worldToMuTile, MU_TILE_SCALE, MU_WORLD_SCALE_RATIO } from '../engine/muMapData.js';
import { ZONES, QUESTS, RESOURCE_NODES, MYTHIC_AFFIXES } from '../data/world.js';
import { LORE_STONES } from '../data/lore.js';
import { lineIcon, portrait, sectionButtons, skillArt } from './art.js';
import { sound } from '../engine/audio.js';
import { escapeHtml } from '../../shared/escape.js';
import { AURA_DEFS } from '../../shared/auras.js';
import { NduiHudController } from './nduiFeatures.js';

export class HudManager {
  constructor(state, renderer, callbacks) {
    this.state = state;
    this.renderer = renderer;
    this.cb = callbacks; // { openPanel, interactNpc, enterZone }
    this.ndui = new NduiHudController(state, { openPanel: (name, opts) => this.cb?.openPanel?.(name, opts) });

    this.overlay = document.getElementById('overlayCanvas');
    this.octx = this.overlay.getContext('2d');
    this.minimap = document.getElementById('minimapCanvas');
    this.mctx = this.minimap.getContext('2d');

    this.chatFilter = 'all';
    this.lastChatLen = -1;
    this.lastClassId = null;
    this.lastHudTick = 0;
    this.nearbyInteract = null;

    this.bindControls();
  }

  closeTrays() {
    const open = document.querySelectorAll('.hud-trigger[aria-expanded="true"]');
    for (const button of open) button.setAttribute('aria-expanded', 'false');
    return open.length > 0;
  }

  bindControls() {
    document.querySelector('.micro-menu').innerHTML = sectionButtons(true);
    const settings = document.getElementById('hudSettings');
    const chat = document.getElementById('hudChat');
    settings.innerHTML = lineIcon('settings');
    chat.innerHTML = lineIcon('chat');
    for (const button of [settings, chat]) {
      button.onclick = () => {
        const wasOpen = button.getAttribute('aria-expanded') === 'true';
        this.closeTrays();
        button.setAttribute('aria-expanded', String(!wasOpen));
        if (!wasOpen && button === chat) document.getElementById('chatInput').focus();
      };
    }
    document.addEventListener('pointerdown', e => {
      if (!e.target.closest('.hud-trigger, .sys-toolbar, .chat-box')) this.closeTrays();
    });

    // Chat filter tabs
    document.querySelectorAll('.chat-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.chat-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.chatFilter = btn.dataset.channel;
        this.lastChatLen = -1;
        this.renderChat();
      });
    });

    // Chat command input
    const chatInput = document.getElementById('chatInput');
    if (chatInput) {
      chatInput.addEventListener('keydown', e => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          const val = chatInput.value.trim();
          chatInput.value = '';
          chatInput.blur();
          if (!val) return;
          this.handleChatCommand(val);
        } else if (e.key === 'Escape') {
          chatInput.blur();
          this.closeTrays();
        }
      });
    }

    // Potions (HP [Q], MP [E], SD [R])
    document.getElementById('btnHpPot')?.addEventListener('click', () => this.state.usePotion('hp'));
    document.getElementById('btnMpPot')?.addEventListener('click', () => this.state.usePotion('mp'));
    document.getElementById('btnSdPot')?.addEventListener('click', () => this.state.usePotion('sd'));

    // MU Helper & Town Portal
    document.getElementById('btnMuHelper')?.addEventListener('click', () => this.state.toggleHelper());
    document.getElementById('btnTownPortal')?.addEventListener('click', () => this.state.useTownPortal());
    document.getElementById('goldenEventPill')?.addEventListener('click', () => {
      const ev = this.state.goldenEvent;
      if (ev?.active && ev.zoneId && ev.zoneId !== this.state.zoneId) {
        this.state.enterZone(ev.zoneId);
      } else {
        this.state.addChat('world', `★ [Invasión Dorada] Busca la estrella dorada en el minimapa de ${ev?.label || 'esta zona'}!`);
      }
    });
    document.getElementById('crywolfPill')?.addEventListener('click', () => {
      const cw = this.state.crywolfEvent;
      if (cw?.active && this.state.zoneId !== 'lorencia') {
        this.state.enterZone('lorencia');
      } else {
        this.cb.openPanel('dungeon');
      }
    });

    // Micro menu buttons
    document.querySelectorAll('[data-panel]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.closeTrays();
        if (btn.hasAttribute('aria-current')) return;
        this.cb.openPanel(btn.dataset.panel);
        if (btn.dataset.panel === 'inventory') this.state.advanceTutorial('bag');
        if (['map', 'lore'].includes(btn.dataset.panel)) this.state.advanceTutorial('lore');
      });
    });

    // Mute & Camera toggle (1ª Persona -> 3ª Persona -> MU Clásica)
    const syncMuteUi = () => {
      const action = sound.muted ? 'Activar audio' : 'Silenciar audio';
      for (const id of ['startSound', 'btnMute']) {
        const button = document.getElementById(id);
        button.title = action;
        button.setAttribute('aria-label', action);
        button.innerHTML = lineIcon(sound.muted ? 'muted' : 'audio', 18);
        if (id === 'btnMute') button.append(sound.muted ? ' Activar audio' : ' Silenciar audio');
      }
    };
    for (const id of ['startSound', 'btnMute']) {
      document.getElementById(id).onclick = () => {
        sound.muted = !sound.muted;
        syncMuteUi();
        sound.playClick();
      };
    }
    syncMuteUi();
    const cycleCam = () => {
      this.state.cycleCameraMode();
      sound.playClick();
    };
    document.getElementById('btnCamMode')?.addEventListener('click', cycleCam);
    const cycleQuality = () => {
      const q = this.renderer.toggleQuality();
      const qTxt = q === 'ultra' ? 'ULTRA' : q === 'medium' ? 'MEDIO' : 'BAJO';
      const btn = document.getElementById('btnGfxQuality');
      if (btn) btn.textContent = `Gráficos: ${qTxt}`;
      sound.playClick();
    };
    document.getElementById('btnGfxQuality')?.addEventListener('click', cycleQuality);
    const syncStyleBtns = () => {
      const styleBtn = document.getElementById('btnVisualStyle');
      const scaleBtn = document.getElementById('btnAutoScale');
      if (styleBtn && this.renderer) {
        const isD = this.renderer.visualStyle === 'd';
        styleBtn.textContent = isD ? 'Estilo · Opción D' : 'Estilo · Clásico';
        styleBtn.setAttribute('aria-pressed', String(isD));
      }
      if (scaleBtn && this.renderer) {
        const on = !!this.renderer.autoScale;
        scaleBtn.textContent = `Escala auto · ${on ? 'Sí' : 'No'}`;
        scaleBtn.setAttribute('aria-pressed', String(on));
      }
    };
    const toggleStyle = () => {
      const st = this.renderer.toggleVisualStyle();
      syncStyleBtns();
      this.state.addChat('system', `Estilo gráfico cambiado a: ${st === 'd' ? 'OPCIÓN D (PBR Medieval)' : 'CLÁSICO'}.`);
      this._lastPerfUi = 0;
      sound.playClick();
    };
    document.getElementById('btnVisualStyle')?.addEventListener('click', toggleStyle);
    document.getElementById('btnAutoScale')?.addEventListener('click', () => {
      const on = this.renderer.setAutoScale(!this.renderer.autoScale);
      syncStyleBtns();
      this.state.addChat('system', `Escala dinámica (Opción D Ultra): ${on ? 'ACTIVADA (80%–100%)' : 'DESACTIVADA (100%)'}.`);
      this._lastPerfUi = 0;
      sound.playClick();
    });
    syncStyleBtns();

    // Interactive [F3] telemetry actions (Style classic/d, Bloom ON/OFF, Reduced Flash, Export JSON)
    document.getElementById('perfOverlay')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-perf-act]');
      if (!btn || !this.renderer) return;
      e.preventDefault();
      e.stopPropagation();
      const act = btn.dataset.perfAct;
      if (act === 'style') toggleStyle();
      else if (act === 'bloom') {
        const on = this.renderer.toggleBloom();
        this.state.addChat('system', `Bloom de posproceso: ${on ? 'ACTIVADO' : 'DESACTIVADO'}.`);
        this._lastPerfUi = 0;
        sound.playClick();
      } else if (act === 'flash') {
        const on = this.renderer.toggleReducedFlash();
        this.state.addChat('system', `Modo destellos reducidos: ${on ? 'ACTIVADO' : 'NORMAL'}.`);
        this._lastPerfUi = 0;
        sound.playClick();
      } else if (act === 'export') {
        this.exportPerfJson();
        sound.playClick();
      }
    });

    // Interactive [F] / Touch Prompt Button (NPCs, Lore Obelisks, Portals, Drops!)
    document.getElementById('interactPrompt')?.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      this.cb.interact?.();
      sound.playClick();
    });
  }

  exportPerfJson() {
    if (!this.renderer?.exportPerfReport) return null;
    const report = this.renderer.exportPerfReport(this.state);
    const json = JSON.stringify(report, null, 2);
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `new-mu-perf-${report.zone || 'world'}-${report.visualStyle}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {}
    try { navigator.clipboard?.writeText?.(json); } catch {}
    this.state.addChat('system', `Telemetría [F3] exportada (${report.visualStyle.toUpperCase()} · p50 ${report.world.p50Ms}ms · p95 ${report.world.p95Ms}ms · ${report.world.calls} calls).`);
    return report;
  }

  togglePerfOverlay() {
    this.showPerf = !this.showPerf;
    const el = document.getElementById('perfOverlay');
    if (el) el.classList.toggle('hidden', !this.showPerf);
    if (this.showPerf) this._lastPerfUi = 0;
    return this.showPerf;
  }

  handleChatCommand(val) {
    const s = this.state;
    const lower = val.toLowerCase();
    if (lower === '/help') {
      s.addChat('system', 'Comandos: /g <msg> (Gremio), /trade <nombre> (Comercio), /invite <nombre> (Grupo), /party, /helper, /portal, /stats, /respec, /perf [F3], /style [classic|d], /bloom, /unstuck, /clear.');
      if (s.isAdmin) s.addChat('system', '[Admin] /kick <nombre>, /ban <cuenta> <motivo>, /unban <cuenta>, /announce <msg>, /invasion, /crywolf, /metrics.');
    } else if (lower === '/unstuck') {
      s.enterZone('lorencia');
    } else if (lower === '/clear') {
      s.chatLog = [];
      this.lastChatLen = -1;
    } else if (lower === '/perf') {
      const on = this.togglePerfOverlay();
      s.addChat('system', `Panel de rendimiento [F3]: ${on ? 'ACTIVADO' : 'OCULTO'}.`);
    } else if (lower === '/perf export') {
      this.exportPerfJson();
    } else if (lower === '/style' || lower === '/estilo') {
      const st = this.renderer?.toggleVisualStyle?.();
      s.addChat('system', `Estilo visual: ${st === 'd' ? 'OPCIÓN D (PBR Medieval)' : 'CLÁSICO'}.`);
    } else if (lower === '/style d' || lower === '/estilo d') {
      this.renderer?.setVisualStyle?.('d');
      s.addChat('system', 'Estilo visual: OPCIÓN D (PBR Medieval).');
    } else if (lower === '/style classic' || lower === '/estilo clasico') {
      this.renderer?.setVisualStyle?.('classic');
      s.addChat('system', 'Estilo visual: CLÁSICO.');
    } else if (lower === '/bloom') {
      const on = this.renderer?.toggleBloom?.();
      s.addChat('system', `Bloom de posproceso: ${on ? 'ACTIVADO' : 'DESACTIVADO'}.`);
    } else if (lower === '/invasion') {
      s.triggerGoldenInvasion(true);
    } else if (lower === '/crywolf') {
      s.triggerCrywolf();
    } else if (lower === '/devilsquare' || lower === '/ds') {
      s.triggerDevilSquare();
    } else if (lower === '/chaoscastle' || lower === '/cc') {
      s.triggerChaosCastle();
    } else if (lower === '/illusiontemple' || lower === '/it') {
      s.triggerIllusionTemple();
    } else if (lower === '/doppelganger' || lower === '/dg') {
      s.triggerDoppelganger();
    } else if (lower === '/imperial' || lower === '/ig' || lower === '/imperialguardian') {
      s.triggerImperialGuardian();
    } else if (lower === '/helper') {
      s.toggleHelper();
    } else if (lower === '/portal') {
      s.useTownPortal();
    } else if (lower === '/stats') {
      this.cb.openPanel('character');
    } else if (lower === '/respec') {
      const r = s.respecTalents();
      s.addChat('system', r.msg);
    } else if (lower === '/party') {
      if (s.onlineMode && s.net) s.net.send({ t: 'party_create' });
      else s.addChat('system', '[Grupo] Los grupos cooperativos requieren conexión multijugador.');
    } else if (lower.startsWith('/invite ')) {
      const targetName = val.slice(8).trim();
      if (targetName && s.onlineMode && s.net) s.net.send({ t: 'party_invite', targetName });
      else s.addChat('system', '[Grupo] Uso: /invite <NombreDelJugador>');
    } else if (lower.startsWith('/g ')) {
      const msgText = val.slice(3).trim();
      if (msgText && s.onlineMode && s.net) s.net.send({ t: 'guild_chat', text: msgText });
      else s.addChat('system', '[Gremio] Debes estar en un gremio online. Uso: /g <mensaje>');
    } else if (lower.startsWith('/trade ')) {
      const targetName = val.slice(7).trim();
      if (targetName && s.onlineMode && s.net) s.net.send({ t: 'trade_request', targetName });
      else s.addChat('system', '[Comercio] Uso: /trade <NombreDelJugador>');
    } else if (lower.startsWith('/announce ')) {
      if (s.onlineMode && s.net) s.net.send({ t: 'admin_cmd', cmd: 'announce', arg: val.slice(10).trim() });
    } else if (lower.startsWith('/kick ')) {
      const parts = val.slice(6).trim().split(/\s+/);
      if (s.onlineMode && s.net) s.net.send({ t: 'admin_cmd', cmd: 'kick', target: parts[0] || '', arg: parts.slice(1).join(' ') });
    } else if (lower.startsWith('/ban ')) {
      const parts = val.slice(5).trim().split(/\s+/);
      if (s.onlineMode && s.net) s.net.send({ t: 'admin_cmd', cmd: 'ban', target: parts[0] || '', arg: parts.slice(1).join(' ') });
    } else if (lower.startsWith('/unban ')) {
      if (s.onlineMode && s.net) s.net.send({ t: 'admin_cmd', cmd: 'unban', target: val.slice(7).trim() });
    } else if (lower === '/metrics') {
      if (s.onlineMode && s.net) s.net.send({ t: 'admin_cmd', cmd: 'metrics' });
    } else if (s.onlineMode && s.net) {
      s.net.send({ t: 'chat', text: val });
    } else {
      const titleTag = s.heroTitle ? ` <${s.heroTitle}>` : '';
      s.addChat('world', `[${s.factionData.short}] ${s.playerName}${titleTag}: ${val}`);
    }
    this.renderChat();
  }

  rebuildSkillBar() {
    const cls = this.state.classData;
    this.lastClassId = cls.id;
    document.getElementById('ufCrest').innerHTML = portrait(cls.id);
    const bar = document.getElementById('skillSlots');
    bar.innerHTML = cls.skills.map((sk, i) => `
      <button class="skill-btn" id="skBtn_${i}" data-skill="${i}" aria-label="${sk.name}" style="--sk-col:${sk.color}" title="${sk.name} — ${sk.desc} (${sk.mp} MP, CD ${sk.cd}s)">
        <span class="sk-key">${sk.key}</span>
        <span class="sk-ico">${skillArt(cls.id, i)}</span>
        <span class="sk-mp">${sk.mp}</span>
        <span class="sk-cd" id="skCd_${i}"></span>
        <span class="sk-name">${sk.name.split(' ')[0]}</span>
      </button>
    `).join('');
    bar.querySelectorAll('.skill-btn').forEach(btn => {
      btn.addEventListener('click', () => this.state.useSkill(Number(btn.dataset.skill)));
    });
  }

  resize(w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.overlay.width = Math.floor(w * dpr);
    this.overlay.height = Math.floor(h * dpr);
    this.octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  findNearbyInteractable() {
    const s = this.state;
    const z = ZONES[s.zoneId];
    const p = s.player;
    const isTouchUi = (typeof window !== 'undefined') &&
      (window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 880);
    let best = null, bestD = 8.8;
    for (const npc of (z.npcs || [])) {
      const d = Math.hypot(npc.x - p.x, npc.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = {
          type: 'npc',
          obj: npc,
          label: isTouchUi ? `✦ Hablar: ${npc.name}` : `[F] Hablar con ${npc.name} (${npc.title})`
        };
      }
    }
    for (const pt of (z.portals || [])) {
      const d = Math.hypot(pt.x - p.x, pt.z - p.z);
      if (d < bestD) {
        bestD = d;
        best = {
          type: 'portal',
          obj: pt,
          label: isTouchUi ? `✦ Entrar: ${pt.label}` : `[F] Entrar: ${pt.label}`
        };
      }
    }
    for (const st of LORE_STONES) {
      if (st.zoneId !== s.zoneId) continue;
      const d = Math.hypot(st.x - p.x, st.z - p.z);
      if (d < bestD) {
        bestD = d;
        const read = !!s.discoveredStones?.[st.id];
        best = {
          type: 'lore_stone',
          obj: st,
          label: isTouchUi
            ? `✦ ${read ? 'Releer' : 'Leer'}: ${st.label}`
            : `[F] ${read ? 'Releer' : 'Leer Crónica'}: ${st.label}`
        };
      }
    }
    const nowMs = Date.now();
    for (const rn of (RESOURCE_NODES || [])) {
      if (rn.zoneId !== s.zoneId) continue;
      if ((s.nodeCooldowns?.[rn.id] || 0) > nowMs) continue;
      const d = Math.hypot(rn.x - p.x, rn.z - p.z);
      if (d < bestD) {
        bestD = d;
        const ico = rn.kind === 'ore' ? '⛏' : '🌿';
        best = {
          type: 'resource_node',
          obj: rn,
          label: isTouchUi ? `${ico} Recolectar: ${rn.name}` : `[F] ${ico} Recolectar: ${rn.name}`
        };
      }
    }
    let bestDrop = null, bestDropD = 12.0;
    for (const dr of (s.drops || [])) {
      const d = Math.hypot(dr.x - p.x, dr.z - p.z);
      if (d < bestDropD) { bestDropD = d; bestDrop = dr; }
    }
    if (bestDrop && (!best || bestDropD < Math.min(10.0, bestD))) {
      best = {
        type: 'drop',
        obj: bestDrop,
        label: isTouchUi ? `✦ Recoger: ${bestDrop.label}` : `[F] Recoger: ${bestDrop.label}`
      };
    }
    this.nearbyInteract = best;
    return best;
  }

  draw3DOverlay() {
    const ctx = this.octx;
    const w = this.renderer.width;
    const h = this.renderer.height;
    const vp = this.renderer.viewProj;
    const s = this.state;
    const z = ZONES[s.zoneId];
    const p = s.player;

    ctx.clearRect(0, 0, w, h);

    // Subtle First-Person Reticle in center
    if (!p.thirdPerson) {
      const cx = w * 0.5, cy = h * 0.5;
      ctx.strokeStyle = 'rgba(245, 214, 138, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy); ctx.lineTo(cx - 3, cy);
      ctx.moveTo(cx + 3, cy); ctx.lineTo(cx + 8, cy);
      ctx.moveTo(cx, cy - 8); ctx.lineTo(cx, cy - 3);
      ctx.moveTo(cx, cy + 3); ctx.lineTo(cx, cy + 8);
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath(); ctx.arc(cx, cy, 1.5, 0, Math.PI * 2); ctx.fill();
    }

    ctx.textAlign = 'center';

    // NPC Nameplates + Iconic WoW Floating ! / ? Quest Markers!
    const npcScreenRects = [];
    for (const npc of (z.npcs || [])) {
      const ny = terrainHeight(s.zoneId, npc.x, npc.z) + (npc.yOffset || 0) + 2.35;
      const sc = projectToScreen(npc.x, ny, npc.z, vp, w, h);
      if (!sc || !sc.visible || sc.depth > 56) continue;
      npcScreenRects.push(sc);

      const marker = s.getNpcMarker(npc);
      if (marker) {
        const bob = Math.sin(performance.now() * 0.006) * 4;
        ctx.font = '900 28px Georgia, serif';
        ctx.fillStyle = '#000';
        ctx.fillText(marker === '?_grey' ? '?' : marker, sc.x + 1.5, sc.y - 25 + bob);
        ctx.fillStyle = marker === '?_grey' ? '#9ca3af' : '#facc15';
        ctx.fillText(marker === '?_grey' ? '?' : marker, sc.x, sc.y - 26 + bob);
      }

      // Plan Gráfico D §3 Interfaz: high-contrast nameplate pill readable on Devias snow, Tarkan sky & dark raids
      ctx.font = '700 12px Georgia, serif';
      const nameW = ctx.measureText(npc.name).width;
      ctx.font = '600 11px system-ui, sans-serif';
      const titleTxt = `<${npc.title}>`;
      const titleW = ctx.measureText(titleTxt).width;
      const pillW = Math.max(nameW, titleW) + 14;
      ctx.fillStyle = 'rgba(7, 10, 16, 0.64)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(sc.x - pillW / 2, sc.y - 12, pillW, 30, 5);
      else ctx.rect(sc.x - pillW / 2, sc.y - 12, pillW, 30);
      ctx.fill();

      ctx.font = '700 12px Georgia, serif';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = 'rgba(4, 6, 10, 0.94)';
      ctx.strokeText(npc.name, sc.x, sc.y);
      ctx.fillStyle = npc.role === 'shop' ? '#fde047' : npc.role === 'lore' ? '#f6d784' : '#7dffb3';
      ctx.fillText(npc.name, sc.x, sc.y);
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.lineWidth = 2.4;
      ctx.strokeText(titleTxt, sc.x, sc.y + 13);
      ctx.fillStyle = '#e7dcc4';
      ctx.fillText(titleTxt, sc.x, sc.y + 13);
    }

    // Ancient 3D Lore Obelisks Floating Chronicle Labels
    for (const st of LORE_STONES) {
      if (st.zoneId !== s.zoneId) continue;
      const sy = terrainHeight(s.zoneId, st.x, st.z) + 2.95;
      const sc = projectToScreen(st.x, sy, st.z, vp, w, h);
      if (!sc || !sc.visible || sc.depth > 54) continue;
      const isRead = !!s.discoveredStones?.[st.id];
      const lbl = `${isRead ? '✓' : '✦'} ${st.label}`;
      ctx.font = '700 11.5px Georgia, serif';
      const tw = ctx.measureText(lbl).width + 14;
      ctx.fillStyle = 'rgba(10, 12, 18, 0.80)';
      ctx.fillRect(sc.x - tw / 2, sc.y - 13, tw, 19);
      ctx.strokeStyle = isRead ? '#38bdf8' : '#facc15';
      ctx.lineWidth = 1;
      ctx.strokeRect(sc.x - tw / 2, sc.y - 13, tw, 19);
      ctx.fillStyle = isRead ? '#93c5fd' : '#fde047';
      ctx.fillText(lbl, sc.x, sc.y);
    }

    // Portals 3D Labels (elevated & hidden when occluded behind a closer NPC nameplate)
    for (const pt of (z.portals || [])) {
      const py = terrainHeight(s.zoneId, pt.x, pt.z) + 5.6;
      const sc = projectToScreen(pt.x, py, pt.z, vp, w, h);
      if (!sc || !sc.visible || sc.depth > 52) continue;
      const blockedByNpc = npcScreenRects.some(n => n.depth < sc.depth && Math.abs(n.x - sc.x) < 120 && Math.abs(n.y - sc.y) < 46);
      if (blockedByNpc) continue;
      ctx.font = '700 12px Georgia, serif';
      ctx.fillStyle = 'rgba(12, 14, 20, 0.78)';
      const tw = ctx.measureText(pt.label).width + 14;
      ctx.fillRect(sc.x - tw / 2, sc.y - 14, tw, 20);
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 1;
      ctx.strokeRect(sc.x - tw / 2, sc.y - 14, tw, 20);
      ctx.fillStyle = pt.color;
      ctx.fillText(pt.label, sc.x, sc.y);
    }

    // PvP Capture Point Labels
    for (const cp of (s.capturePoints || [])) {
      const cy = terrainHeight(s.zoneId, cp.x, cp.z) + 8.2;
      const sc = projectToScreen(cp.x, cy, cp.z, vp, w, h);
      if (!sc || !sc.visible) continue;
      const col = cp.owner === 'ally' ? '#60a5fa' : cp.owner === 'enemy' ? '#f87171' : '#fde047';
      ctx.font = '700 12px Georgia, serif';
      const lbl = `${cp.name} (${Math.round(cp.progress || 0)}%)`;
      const tw = ctx.measureText(lbl).width + 16;
      ctx.fillStyle = 'rgba(12,14,20,0.84)';
      ctx.fillRect(sc.x - tw / 2, sc.y - 15, tw, 22);
      ctx.fillStyle = col;
      ctx.fillText(lbl, sc.x, sc.y);
    }

    // Crywolf Wolf Altar 3D Labels (Dedicated crywolf fortress map)
    const cwZoneId = s.crywolfEvent?.zoneId || 'crywolf';
    if (s.zoneId === cwZoneId && s.crywolfEvent?.active && Array.isArray(s.crywolfEvent.altars)) {
      for (const a of s.crywolfEvent.altars) {
        const ay = terrainHeight(cwZoneId, a.x, a.z) + 6.8;
        const sc = projectToScreen(a.x, ay, a.z, vp, w, h);
        if (!sc || !sc.visible) continue;
        const hpPct = a.maxHp > 0 ? Math.max(0, Math.round((a.hp / a.maxHp) * 100)) : 0;
        const lbl = `🐺 ${a.name} (${hpPct}%)`;
        ctx.font = '700 12px Georgia, serif';
        const tw = ctx.measureText(lbl).width + 16;
        ctx.fillStyle = 'rgba(12,14,20,0.85)';
        ctx.fillRect(sc.x - tw / 2, sc.y - 15, tw, 22);
        ctx.strokeStyle = hpPct > 0 ? '#38bdf8' : '#ef4444';
        ctx.lineWidth = 1;
        ctx.strokeRect(sc.x - tw / 2, sc.y - 15, tw, 22);
        ctx.fillStyle = hpPct > 45 ? '#fde047' : hpPct > 0 ? '#fb923c' : '#f87171';
        ctx.fillText(lbl, sc.x, sc.y);
      }
    }

    // Helper for crisp rounded nameplate frames
    const roundBox = (rx, ry, rw, rh, rad) => {
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(rx, ry, rw, rh, rad);
      else ctx.rect(rx, ry, rw, rh);
    };

    // Mob, Golden Invasion & Raid Boss AAA Nameplates in 3D space
    for (const m of s.mobs) {
      if (m.dead) continue;
      const my = m.y + 2.85 * m.scale;
      const sc = projectToScreen(m.x, my, m.z, vp, w, h);
      const maxD = (m.rank === 'boss' || m.golden) ? 64 : 32;
      if (!sc || !sc.visible || sc.depth > maxD) continue;

      const isTarget = s.targetId === m.uid;
      const isHeroic = m.rank === 'boss' || m.golden;
      const hasMyAggro = !!(s.myNetId ? m.aggroId === s.myNetId : m.aggro);
      const hasOtherAggro = !hasMyAggro && !!m.aggroId;
      const bw = m.rank === 'boss' ? 136 : m.golden ? 122 : (m.rank === 'elite' || m.pvp) ? 102 : 80;
      const bh = isHeroic ? 8 : 6;

      // Active Aura / DoT stack badges right above the nameplate title!
      if (Array.isArray(m.auras) && m.auras.length > 0) {
        const auraLabels = m.auras.slice(0, 4).map(a => {
          const def = AURA_DEFS[a.id];
          if (!def) return '';
          return `${def.badge}${a.s > 1 ? `×${a.s}` : ''} ${Math.ceil(a.r)}s`;
        }).filter(Boolean);
        if (auraLabels.length) {
          ctx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif';
          const auraStr = auraLabels.join('  ');
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = 'rgba(4, 6, 10, 0.92)';
          ctx.strokeText(auraStr, sc.x, sc.y - 21);
          ctx.fillStyle = '#38bdf8';
          ctx.fillText(auraStr, sc.x, sc.y - 21);
        }
      }

      ctx.font = isHeroic
        ? '700 12.5px Cinzel, Georgia, serif'
        : (isTarget ? '700 11.5px' : '600 10.5px') + ' "Plus Jakarta Sans", system-ui, sans-serif';
      const tag = m.evading ? '↺ EVADE ' : m.golden ? '★ ' : m.rank === 'boss' ? '♛ ' : m.rank === 'elite' ? '◆ ' : m.pvp ? '⚔ ' : hasMyAggro ? '🔥 ' : '';
      const title = `${tag}[${m.level}] ${m.name}`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(4, 6, 10, 0.90)';
      ctx.strokeText(title, sc.x, sc.y - 8);
      ctx.fillStyle = m.evading ? '#38bdf8' : m.golden ? '#fde047' : m.rank === 'boss' ? '#fbbf24' : hasMyAggro ? '#fca5a5' : hasOtherAggro ? '#fdba74' : m.pvp ? '#ff7b7b' : isTarget ? '#fff3c4' : '#ede2cd';
      ctx.fillText(title, sc.x, sc.y - 8);

      // Sleek beveled HP bar with NDui Threat-Colored Border
      roundBox(sc.x - bw / 2 - 1.5, sc.y - 1.5, bw + 3, bh + 3, 3);
      ctx.fillStyle = 'rgba(8, 10, 15, 0.88)';
      ctx.fill();
      const pct = Math.max(0, Math.min(1, m.hp / m.maxHp));
      if (pct > 0) {
        const g = ctx.createLinearGradient(0, sc.y, 0, sc.y + bh);
        if (m.evading) { g.addColorStop(0, '#38bdf8'); g.addColorStop(1, '#0369a1'); }
        else if (m.golden) { g.addColorStop(0, '#fde047'); g.addColorStop(1, '#b45309'); }
        else if (m.rank === 'boss') { g.addColorStop(0, '#ef4444'); g.addColorStop(1, '#7f1d1d'); }
        else { g.addColorStop(0, '#dc2626'); g.addColorStop(1, '#881313'); }
        roundBox(sc.x - bw / 2, sc.y, Math.max(2, bw * pct), bh, 2);
        ctx.fillStyle = g;
        ctx.fill();
      }
      roundBox(sc.x - bw / 2 - 1.5, sc.y - 1.5, bw + 3, bh + 3, 3);
      ctx.strokeStyle = m.evading ? '#38bdf8' : hasMyAggro ? '#ef4444' : hasOtherAggro ? '#f97316' : isTarget ? '#fde047' : m.golden ? '#d97706' : 'rgba(180, 150, 92, 0.42)';
      ctx.lineWidth = (isTarget || hasMyAggro) ? 1.7 : 1;
      ctx.stroke();

      // Enemy Cast Bar right below nameplate!
      if (m.casting) {
        const cp = Math.min(1, m.casting.elapsed / m.casting.duration);
        roundBox(sc.x - bw / 2, sc.y + bh + 4, bw, 7, 2);
        ctx.fillStyle = 'rgba(8, 10, 15, 0.90)';
        ctx.fill();
        roundBox(sc.x - bw / 2, sc.y + bh + 4, Math.max(2, bw * cp), 7, 2);
        ctx.fillStyle = m.casting.interruptible ? '#f59e0b' : '#ef4444';
        ctx.fill();
        ctx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.strokeStyle = 'rgba(0,0,0,0.9)';
        ctx.lineWidth = 2.5;
        ctx.strokeText(m.casting.name, sc.x, sc.y + bh + 20);
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(m.casting.name, sc.x, sc.y + bh + 20);
      }
    }

    // Remote Multiplayer Player WoW Nameplates in 3D space!
    for (const rp of (s.remotePlayers?.values() || [])) {
      const sc = projectToScreen(rp.x, rp.y + 2.45, rp.z, vp, w, h);
      if (!sc || !sc.visible || sc.depth > 62) continue;
      const isEnemyPvp = s.zoneId === 'loren_pvp' && rp.factionId !== s.factionId;
      const isTarget = s.targetId === 'player:' + rp.id;
      const inMyParty = !!(s.party && rp.partyId && s.party.id === rp.partyId);
      const facTag = rp.factionId === 'alliance' ? 'Luz' : 'Legión';
      const title = `[${rp.masterLevel ? 'M' + rp.masterLevel : rp.level}] ${rp.name} <${facTag}>`;
      ctx.font = '700 12px Cinzel, Georgia, serif';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(4, 6, 10, 0.92)';
      ctx.strokeText(title, sc.x, sc.y - 8);
      ctx.fillStyle = isEnemyPvp ? '#ff6b6b' : inMyParty ? '#93c5fd' : '#5eead4';
      ctx.fillText(title, sc.x, sc.y - 8);
      if (rp.heroTitle) {
        ctx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif';
        ctx.strokeText(`<${rp.heroTitle}>`, sc.x, sc.y - 22);
        ctx.fillStyle = '#fde68a';
        ctx.fillText(`<${rp.heroTitle}>`, sc.x, sc.y - 22);
      }

      const bw = 88, bh = 6;
      roundBox(sc.x - bw / 2 - 1, sc.y - 1, bw + 2, bh + 2, 2.5);
      ctx.fillStyle = 'rgba(10,12,18,0.88)';
      ctx.fill();
      roundBox(sc.x - bw / 2, sc.y, bw * Math.max(0, Math.min(1, rp.hp / (rp.maxHp || 1))), bh, 2);
      ctx.fillStyle = isEnemyPvp ? '#ef4444' : inMyParty ? '#38bdf8' : '#22c55e';
      ctx.fill();
      if (isTarget) {
        roundBox(sc.x - bw / 2 - 1.5, sc.y - 1.5, bw + 3, bh + 3, 3);
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    // 3D Dropped Loot Labels (Crisp Rounded MU Season 6 Loot Pills!)
    for (const dr of s.drops) {
      const dy = terrainHeight(s.zoneId, dr.x, dr.z) + 1.9;
      const sc = projectToScreen(dr.x, dy, dr.z, vp, w, h);
      if (!sc || !sc.visible || sc.depth > 58) continue;
      const isBox = dr.kind === 'box';
      const isJewel = dr.kind === 'jewel';
      const dist = Math.hypot(dr.x - p.x, dr.z - p.z);
      const prefix = isBox ? '✦ ' : isJewel ? '◆ ' : '';
      const suffix = dist < 10.0 ? ' [F]' : '';
      const txt = `${prefix}${dr.label}${suffix}`;
      ctx.font = (isBox || isJewel ? '800 11.5px' : '700 11px') + ' "Plus Jakarta Sans", system-ui, sans-serif';
      const tw = ctx.measureText(txt).width + 16;
      roundBox(sc.x - tw / 2, sc.y - 13, tw, 20, 4);
      ctx.fillStyle = isBox ? 'rgba(34, 22, 6, 0.92)' : 'rgba(9, 11, 16, 0.88)';
      ctx.fill();
      ctx.strokeStyle = dr.color;
      ctx.lineWidth = isBox ? 1.5 : 1;
      ctx.stroke();
      ctx.fillStyle = dr.color;
      ctx.fillText(txt, sc.x, sc.y + 1);
    }

    // Staggered Fountain-Arc Floating Combat Numbers (Elastic Pop-In + Crisp Dark Outline!)
    for (const ft of s.floatingTexts) {
      const sc = projectToScreen(ft.x, ft.y, ft.z, vp, w, h);
      if (!sc || !sc.visible) continue;
      const age = ft.maxLife - ft.life;
      const pop = age < 0.14 ? (0.72 + 0.42 * Math.sin((age / 0.14) * Math.PI * 0.65)) : 1.0;
      const alpha = Math.min(1, ft.life / (ft.maxLife * 0.36));
      const fx = sc.x + (ft.ox || 0);
      const fy = sc.y + (ft.oy || 0);
      const sz = Math.round((ft.big ? 21 : 14.5) * pop);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = ft.big
        ? `800 ${sz}px Cinzel, Georgia, serif`
        : `800 ${sz}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = ft.big ? 4.2 : 3.2;
      ctx.strokeStyle = 'rgba(4, 6, 10, 0.94)';
      ctx.strokeText(ft.text, fx, fy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, fx, fy);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawMinimap() {
    const ctx = this.mctx;
    const size = this.minimap.width;
    const r = size / 2;
    const s = this.state;
    const z = ZONES[s.zoneId];
    const p = s.player;
    const scale = r / (68 * MU_WORLD_SCALE_RATIO);

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(r, r, r - 2, 0, Math.PI * 2);
    ctx.clip();

    // Zone backdrop tint (all 13 authentic MU maps)
    const bgMap = {
      lorencia: '#1a2216', elbeland: '#1c1628', dungeon: '#161214',
      noria: '#12261d', devias: '#1c2b3a', losttower: '#1d1216',
      atlans: '#0c2330', tarkan: '#2a1a10', icarus: '#0b162a',
      bloodcastle: '#2c0e0e', kalima: '#101b22', kanturu: '#111e28', loren_pvp: '#261b15'
    };
    ctx.fillStyle = bgMap[s.zoneId] || '#1e242b';
    ctx.fillRect(0, 0, size, size);

    const toMini = (wx, wz) => [r + (wx - p.x) * scale, r + (wz - p.z) * scale];

    // Draw Authentic 1:1 MU Terrain Minimap (roads, rivers, safe plazas, bridges, walls, chasms!)
    const muMini = this.renderer?.muWorld?.getMinimapCanvas(s.zoneId);
    if (muMini) {
      const pTile = worldToMuTile(s.zoneId, p.x, p.z);
      const pxPerTile = MU_TILE_SCALE * scale;
      const drawW = 256 * pxPerTile;
      const drawH = 256 * pxPerTile;
      const pMiniX = pTile.tx * pxPerTile;
      const pMiniY = (255 - pTile.ty) * pxPerTile;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(muMini, r - pMiniX, r - pMiniY, drawW, drawH);
    }

    // Subtle radar rings over authentic MU minimap
    ctx.strokeStyle = 'rgba(218,180,96,0.20)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(r, r, r * 0.45, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(r, r, r * 0.80, 0, Math.PI * 2); ctx.stroke();

    // Portals
    for (const pt of (z.portals || [])) {
      const [mx, my] = toMini(pt.x, pt.z);
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(mx, my, 4.5, 0, Math.PI * 2); ctx.stroke();
    }

    // Ancient Lore Stones (gold diamond if unread, sky blue if already discovered!)
    for (const st of LORE_STONES) {
      if (st.zoneId !== s.zoneId) continue;
      const [mx, my] = toMini(st.x, st.z);
      const isRead = !!s.discoveredStones?.[st.id];
      ctx.fillStyle = isRead ? '#38bdf8' : '#fde047';
      ctx.strokeStyle = '#090b10';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mx, my - 4.2); ctx.lineTo(mx + 3.6, my); ctx.lineTo(mx, my + 4.2); ctx.lineTo(mx - 3.6, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Gathering Resource Nodes (WoW Professions: Ore Veins & Arcane Herbs)
    const nowMini = Date.now();
    for (const rn of (RESOURCE_NODES || [])) {
      if (rn.zoneId !== s.zoneId) continue;
      if ((s.nodeCooldowns?.[rn.id] || 0) > nowMini) continue;
      const [mx, my] = toMini(rn.x, rn.z);
      ctx.fillStyle = rn.color || (rn.kind === 'ore' ? '#38bdf8' : '#34d399');
      ctx.strokeStyle = '#090b10';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mx, my - 3.6); ctx.lineTo(mx + 3.3, my + 2.8); ctx.lineTo(mx - 3.3, my + 2.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // PvP Capture Points
    for (const cp of (s.capturePoints || [])) {
      const [mx, my] = toMini(cp.x, cp.z);
      ctx.fillStyle = cp.owner === 'ally' ? '#3b82f6' : cp.owner === 'enemy' ? '#ef4444' : '#facc15';
      ctx.fillRect(mx - 4, my - 4, 8, 8);
    }

    // NPCs
    for (const npc of (z.npcs || [])) {
      const [mx, my] = toMini(npc.x, npc.z);
      const marker = s.getNpcMarker(npc);
      ctx.fillStyle = npc.role === 'shop' ? '#fde047' : (marker && marker !== '?_grey') ? '#facc15' : '#4ade80';
      ctx.beginPath(); ctx.arc(mx, my, marker ? 4.2 : 3.2, 0, Math.PI * 2); ctx.fill();
    }

    // Mobs, Golden Invasions, Elites & Raid Bosses
    for (const m of s.mobs) {
      if (m.dead) continue;
      const [mx, my] = toMini(m.x, m.z);
      if (m.golden) {
        // Golden Invasion Pulsing Star!
        const pulse = 5.5 + Math.sin(performance.now() * 0.01) * 1.4;
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(mx, my - pulse); ctx.lineTo(mx + pulse * 0.85, my); ctx.lineTo(mx, my + pulse); ctx.lineTo(mx - pulse * 0.85, my);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (m.rank === 'boss' || m.rank === 'elite') {
        const d = m.rank === 'boss' ? 5.4 : 4.0;
        ctx.fillStyle = m.rank === 'boss' ? '#fbbf24' : '#c084fc';
        ctx.beginPath();
        ctx.moveTo(mx, my - d); ctx.lineTo(mx + d, my); ctx.lineTo(mx, my + d); ctx.lineTo(mx - d, my);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = '#f87171';
        ctx.beginPath(); ctx.arc(mx, my, 2.3, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Remote Multiplayer Players on Minimap!
    for (const rp of (s.remotePlayers?.values() || [])) {
      const [mx, my] = toMini(rp.x, rp.z);
      const isEnemy = s.zoneId === 'loren_pvp' && rp.factionId !== s.factionId;
      const inParty = !!(s.party && rp.partyId && s.party.id === rp.partyId);
      ctx.fillStyle = isEnemy ? '#ff3b3b' : inParty ? '#60a5fa' : '#2dd4bf';
      ctx.beginPath();
      ctx.moveTo(mx, my - 4.5); ctx.lineTo(mx + 4, my); ctx.lineTo(mx, my + 4.5); ctx.lineTo(mx - 4, my);
      ctx.closePath();
      ctx.fill();
    }

    // Player Directional Arrow in Center (fixed north-up WoW minimap)
    ctx.translate(r, r);
    ctx.rotate(Math.PI - p.yaw);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  renderChat() {
    const s = this.state;
    if (this.lastChatLen === s.chatLog.length) return;
    this.lastChatLen = s.chatLog.length;
    const box = document.getElementById('chatMessages');
    if (!box) return;
    const filtered = this.chatFilter === 'all'
      ? s.chatLog
      : s.chatLog.filter(m => m.channel === this.chatFilter || m.channel === 'system');
    const esc = (str) => String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    box.innerHTML = filtered.slice(-26).map(m =>
      `<div class="chat-line ch-${m.channel}"><span class="ch-ts">[${esc(m.ts)}]</span> ${esc(m.text)}</div>`
    ).join('');
    box.scrollTop = box.scrollHeight;
  }

  update(nowMs) {
    const s = this.state;
    if (!s.started) return;

    if (this.lastClassId !== s.classId) this.rebuildSkillBar();
    this.draw3DOverlay();

    // Update DOM HUD at ~15Hz to stay silky smooth
    if (nowMs - this.lastHudTick < 65) return;
    this.lastHudTick = nowMs;

    this.drawMinimap();
    this.renderChat();

    const p = s.player;
    const cls = s.classData;
    const z = ZONES[s.zoneId];

    // Player Unit Frame + Hero Title + MU SD Shield Bar
    document.getElementById('ufName').textContent = s.playerName;
    const titleEl = document.getElementById('ufTitle');
    if (titleEl) {
      titleEl.textContent = s.heroTitle ? `<${s.heroTitle}>` : '';
      titleEl.classList.toggle('hidden', !s.heroTitle);
    }
    document.getElementById('ufClass').textContent = `${cls.name} • ${s.factionData.short}`;
    document.getElementById('ufLevel').textContent = s.masterLevel > 0 ? `M${s.masterLevel}` : s.level;
    const hpPct = Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100));
    const mpPct = Math.max(0, Math.min(100, (p.mp / Math.max(1, p.maxMp)) * 100));
    document.getElementById('ufHpBar').style.width = `${hpPct}%`;
    document.getElementById('ufHpText').textContent = `${Math.round(p.hp)} / ${p.maxHp}`;
    document.getElementById('ufMpBar').style.width = `${mpPct}%`;
    document.getElementById('ufMpBar').style.background = `linear-gradient(180deg, ${cls.resourceColor}, #0f172a 148%)`;
    document.getElementById('ufMpText').textContent = `${Math.round(p.mp)} / ${p.maxMp}`;

    const maxSd = Math.max(1, p.maxSd || 100);
    const curSd = Math.max(0, Math.round(p.sd ?? maxSd));
    const sdPct = Math.min(100, (curSd / maxSd) * 100);
    const sdBar = document.getElementById('ufSdBar');
    const sdTxt = document.getElementById('ufSdText');
    if (sdBar && sdTxt) {
      sdBar.style.width = `${sdPct}%`;
      sdTxt.textContent = `SD ${curSd} / ${maxSd}`;
    }

    // Sync Sculpted Liquid Health/Resource Orbs & SD Vial in Bottom Action Dock!
    const orbHpFill = document.getElementById('orbHpFill');
    const orbHpVal = document.getElementById('orbHpVal');
    if (orbHpFill) orbHpFill.style.height = `${hpPct}%`;
    if (orbHpVal) orbHpVal.textContent = Math.round(p.hp);
    const orbMpFill = document.getElementById('orbMpFill');
    const orbMpVal = document.getElementById('orbMpVal');
    if (orbMpFill) {
      orbMpFill.style.height = `${mpPct}%`;
      orbMpFill.style.background = `linear-gradient(180deg, ${cls.resourceColor}, #0f172a 135%)`;
    }
    if (orbMpVal) orbMpVal.textContent = Math.round(p.mp);
    const orbMpTag = document.querySelector('#btnMpPot .orb-tag');
    if (orbMpTag) {
      orbMpTag.textContent = cls.id === 'dk' ? 'FURIA' : cls.id === 'dl' ? 'CMD' : cls.id === 'rf' ? 'CHI' : cls.id === 'fe' ? 'ENE' : 'MP';
    }
    const orbSdFill = document.getElementById('orbSdFill');
    if (orbSdFill) orbSdFill.style.height = `${sdPct}%`;

    document.getElementById('ufZen').textContent = `${s.zen.toLocaleString()} Zen`;
    document.getElementById('ufIlvl').textContent = `iLvl ${s.computed.iLvl}`;
    const dpsEl = document.getElementById('dpsMeterPill');
    if (dpsEl) {
      dpsEl.textContent = `DPS ${s.liveDps || 0}`;
      dpsEl.classList.toggle('active', (s.liveDps || 0) > 0);
    }

    const onlineBtn = document.getElementById('btnOnlineRoster');
    if (onlineBtn) {
      onlineBtn.textContent = s.onlineMode ? `En línea · ${Math.max(1, s.roster.length)}` : '○ Local';
      onlineBtn.style.borderColor = s.onlineMode ? '#22c55e' : '#64748b';
    }
    const helperBtn = document.getElementById('btnMuHelper');
    if (helperBtn) {
      helperBtn.textContent = s.helper?.enabled ? 'Helper · 75%' : 'Helper inactivo';
      helperBtn.classList.toggle('helper-on', !!s.helper?.enabled);
    }
    const portalBtn = document.getElementById('btnTownPortal');
    if (portalBtn) {
      const cd = Math.ceil(p.townPortalCd || 0);
      portalBtn.textContent = cd > 0 ? `✦ Portal (${cd}s)` : '✦ Portal [T]';
    }
    const camIdx = p.cameraMode || (p.thirdPerson ? 1 : 0);
    const camLabels = ['Primera persona', 'Tercera persona', 'MU clásica'];
    const camBtn = document.getElementById('btnCamMode');
    if (camBtn) camBtn.textContent = 'Cámara · ' + camLabels[camIdx];
    const gfxBtn = document.getElementById('btnGfxQuality');
    const styleBtn = document.getElementById('btnVisualStyle');
    const scaleBtn = document.getElementById('btnAutoScale');
    if (this.renderer) {
      const qLabel = this.renderer.quality === 'ultra' ? 'ULTRA' : this.renderer.quality === 'medium' ? 'MEDIO' : 'BAJO';
      if (gfxBtn) gfxBtn.textContent = `Gráficos · ${qLabel}${this.renderer.fps ? " · " + this.renderer.fps + " FPS" : ""}`;
      if (styleBtn) {
        const isD = this.renderer.visualStyle === 'd';
        styleBtn.textContent = isD ? 'Estilo · Opción D' : 'Estilo · Clásico';
        styleBtn.setAttribute('aria-pressed', String(isD));
      }
      if (scaleBtn) {
        const on = !!this.renderer.autoScale;
        scaleBtn.textContent = `Escala auto · ${on ? 'Sí' : 'No'}`;
        scaleBtn.setAttribute('aria-pressed', String(on));
      }
    }

    // Live GPU Performance Telemetry [F3] (Plan Gráfico D §6.I.2: p50/p95, resolution/scale, programs, requested vs effective, Armería 3D & JSON export)
    if (this.showPerf && this.renderer?.getPerfMetrics) {
      const perfEl = document.getElementById('perfOverlay');
      const perfNow = performance.now();
      if (perfEl && (!this._lastPerfUi || (perfNow - this._lastPerfUi) > 280)) {
        this._lastPerfUi = perfNow;
        const m = this.renderer.getPerfMetrics();
        const qStr = m.requestedQuality !== m.quality
          ? `${m.requestedQuality.toUpperCase()}→${m.quality.toUpperCase()}`
          : m.quality.toUpperCase();
        const resStr = Array.isArray(m.resolution) && m.resolution[0]
          ? `${m.resolution[0]}×${m.resolution[1]} · ${m.scale ?? 100}%`
          : `${m.scale ?? 100}%`;
        const vm = m.viewerMetrics || {};
        const vmRow = vm.openCount > 0
          ? `<div class="po-row"><span>Armería 3D:</span><b>${vm.lastMs}ms (p95 ${vm.p95Ms}) · ${vm.calls}dc</b></div>`
          : '';
        perfEl.innerHTML = `
          <div class="po-title">TELEMETRÍA 3D [F3] · ${m.visualStyle === 'd' ? 'OPCIÓN D' : 'CLÁSICO'}</div>
          <div class="po-row"><span>FPS / Med / p95:</span><b>${m.fps} · ${m.p50Ms} / ${m.p95Ms} ms</b></div>
          <div class="po-row"><span>Resolución:</span><b>${resStr}</b></div>
          <div class="po-row"><span>Draw Calls / Tris:</span><b>${m.calls} · ${m.triangles.toLocaleString()}</b></div>
          <div class="po-row"><span>Geo / Tex / Prog:</span><b>${m.geometries} / ${m.textures} / ${m.programs}</b></div>
          <div class="po-row"><span>Calidad / Zona:</span><b>${qStr} • ${m.zone}${m.isIndoors ? ' (Int.)' : ''}</b></div>
          ${m.visualStyle === 'd' ? `<div class="po-row"><span>Entorno / LOD / Mapas</span><b>${m.regionalHDR ? 'HDR' : 'Base'} · ${m.distantBatches} · ${m.cachedZones}</b></div>` : ''}
          ${vmRow}
          <div class="po-actions">
            <button type="button" class="po-btn ${m.visualStyle === 'd' ? 'active' : ''}" data-perf-act="style">${m.visualStyle === 'd' ? 'Opción D ✓' : 'Clásico → D'}</button>
            <button type="button" class="po-btn ${m.bloomEnabled ? 'active' : ''}" data-perf-act="bloom">Bloom: ${m.bloomEnabled ? 'ON' : 'OFF'}</button>
            <button type="button" class="po-btn ${m.reducedFlash ? 'active' : ''}" data-perf-act="flash">Destello: ${m.reducedFlash ? 'Bajo' : 'Normal'}</button>
            <button type="button" class="po-btn" data-perf-act="export">Exportar JSON</button>
          </div>
        `;
      }
    }

    // Guided Beginner Tutorial Card (WoW Style)
    const tutEl = document.getElementById('tutorialCard');
    if (tutEl) {
      if (s.started && s.tutorial && !s.tutorial.done) {
        const steps = s.getTutorialSteps();
        const cur = steps[s.tutorial.step];
        if (cur) {
          tutEl.classList.remove('hidden');
          const touch = window.matchMedia('(pointer: coarse)').matches;
          const sig = [s.tutorial.step, touch].join('-');
          if (tutEl.dataset.step !== sig) {
            const hints = {
              move: 'Usa el control izquierdo para moverte y arrastra a la derecha para girar la cámara.',
              npc: 'Acércate al Comandante Liam o a Lumen y toca el botón Hablar.',
              kill: 'Sal por la puerta este. Toca las habilidades de la barra inferior para derrotar a un Budge Dragon.',
              bag: 'Abre Mochila en la barra inferior. Toca un objeto para ver qué puedes hacer con él.',
              lore: 'Toca una Piedra de Lore cercana o desliza el menú inferior hasta Mapa.'
            };
            tutEl.dataset.step = sig;
            tutEl.innerHTML = `
              <div class="tut-head">
                <span class="tut-badge">GUÍA DE HÉROE</span>
                <button id="btnDismissTut" class="tut-skip" title="Omitir tutorial">Omitir ✕</button>
              </div>
              <div class="tut-title">${cur.title}</div>
              <div class="tut-hint">${touch ? hints[cur.id] || cur.hint : cur.hint}</div>
              <div class="tut-pips">${steps.map((_, i) => `<span class="${i < s.tutorial.step ? 'done' : i === s.tutorial.step ? 'cur' : ''}"></span>`).join('')}</div>
            `;
            tutEl.querySelector('#btnDismissTut')?.addEventListener('click', () => {
              s.dismissTutorial();
              tutEl.classList.add('hidden');
            });
          }
        } else {
          tutEl.classList.add('hidden');
        }
      } else {
        tutEl.classList.add('hidden');
      }
    }

    // Buffs strip
    const buffEl = document.getElementById('ufBuffs');
    const buffs = Object.values(p.buffs);
    buffEl.innerHTML = buffs.map(b => `<span class="buff-pill">${escapeHtml(b.name)} ${Math.ceil(b.remain)}s</span>`).join('');

    // WoW Party Unit Frames & Pending Party/Guild/Trade Invite Toast (XSS-safe + Ready Check button!)
    const pfEl = document.getElementById('partyFrames');
    if (pfEl) {
      if (!pfEl.dataset.rcBound) {
        pfEl.dataset.rcBound = '1';
        pfEl.addEventListener('click', e => {
          if (e.target.closest('[data-party-rc]')) {
            e.preventDefault();
            s.startReadyCheck('Encuentro de Grupo');
          }
        });
      }
      if (s.party && Array.isArray(s.party.members) && s.party.members.length > 0) {
        pfEl.classList.remove('hidden');
        const maxPartyDps = Math.max(1, ...s.party.members.map(m => Number(m.dps) || 0));
        pfEl.innerHTML = `<div class="pf-head"><span>Grupo (${s.party.members.length}/5) • DPS</span><button type="button" class="pf-rc-btn" data-party-rc="1" title="Lanzar Ready Check de Grupo">✓ Listos</button></div>` +
          s.party.members.map(m => {
            const hpPct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
            const sdPct = Math.max(0, Math.min(100, ((m.sd || 0) / Math.max(1, m.maxSd || 100)) * 100));
            const dpsVal = Math.max(0, Math.round(Number(m.dps) || 0));
            const dpsPct = dpsVal > 0 ? Math.max(4, Math.min(100, (dpsVal / maxPartyDps) * 100)) : 0;
            const zn = ZONES[m.zoneId]?.name || m.zoneId;
            return `
              <div class="pf-card ${m.id === s.myNetId ? 'pf-me' : ''}">
                <div class="pf-row">
                  <span class="pf-name">${m.isLeader ? '👑 ' : ''}${escapeHtml(m.name)}</span>
                  <span class="pf-lv">Nv.${Number(m.level) || 1}</span>
                </div>
                <div class="pf-bar"><div class="pf-hp" style="width:${hpPct}%"></div></div>
                <div class="pf-bar pf-bar-sd"><div class="pf-sd" style="width:${sdPct}%"></div></div>
                <div class="pf-dps-row">
                  <span class="pf-zone">${escapeHtml(zn)}</span>
                  <span class="pf-dps-val">⚡ ${dpsVal.toLocaleString()} DPS</span>
                </div>
                ${dpsVal > 0 ? `<div class="pf-bar pf-bar-dps"><div class="pf-dps-fill" style="width:${dpsPct}%"></div></div>` : ''}
              </div>
            `;
          }).join('');
      } else {
        pfEl.classList.add('hidden');
      }
    }

    const invEl = document.getElementById('partyInviteToast');
    if (invEl) {
      if (s.pendingTradeInvite) {
        const tr = s.pendingTradeInvite;
        const key = 'tr:' + tr.tradeId;
        if (invEl.dataset.pid !== key) {
          invEl.dataset.pid = key;
          invEl.innerHTML = `
            <div class="pi-text">🤝 <b>${escapeHtml(tr.fromName)}</b> (Niv.${Number(tr.fromLevel) || 1}) quiere comerciar contigo</div>
            <div class="pi-btns">
              <button id="btnAcceptTrade" class="btn-mini btn-gold">Comerciar</button>
              <button id="btnDeclineTrade" class="btn-mini">Rechazar</button>
            </div>
          `;
          invEl.querySelector('#btnAcceptTrade')?.addEventListener('click', () => {
            s.net?.send({ t: 'trade_accept', tradeId: tr.tradeId });
            s.pendingTradeInvite = null;
          });
          invEl.querySelector('#btnDeclineTrade')?.addEventListener('click', () => {
            s.pendingTradeInvite = null;
          });
        }
        invEl.classList.remove('hidden');
      } else if (s.pendingGuildInvite) {
        const gi = s.pendingGuildInvite;
        const key = 'g:' + gi.guildId;
        if (invEl.dataset.pid !== key) {
          invEl.dataset.pid = key;
          invEl.innerHTML = `
            <div class="pi-text">🏰 <b>${escapeHtml(gi.fromName)}</b> te invita al Gremio <b>[${escapeHtml(gi.guildTag)}] ${escapeHtml(gi.guildName)}</b></div>
            <div class="pi-btns">
              <button id="btnAcceptGuild" class="btn-mini btn-gold">Unirme</button>
              <button id="btnDeclineGuild" class="btn-mini">Rechazar</button>
            </div>
          `;
          invEl.querySelector('#btnAcceptGuild')?.addEventListener('click', () => {
            s.net?.send({ t: 'guild_accept', guildId: gi.guildId });
            s.pendingGuildInvite = null;
          });
          invEl.querySelector('#btnDeclineGuild')?.addEventListener('click', () => {
            s.pendingGuildInvite = null;
          });
        }
        invEl.classList.remove('hidden');
      } else if (s.pendingPartyInvite) {
        const inv = s.pendingPartyInvite;
        if (invEl.dataset.pid !== inv.partyId) {
          invEl.dataset.pid = inv.partyId;
          invEl.innerHTML = `
            <div class="pi-text">✦ <b>${escapeHtml(inv.fromName)}</b> (Niv.${Number(inv.fromLevel) || 1}) te invita a su Grupo (+25% XP)</div>
            <div class="pi-btns">
              <button id="btnAcceptParty" class="btn-mini btn-gold">Aceptar</button>
              <button id="btnDeclineParty" class="btn-mini">Rechazar</button>
            </div>
          `;
          invEl.querySelector('#btnAcceptParty')?.addEventListener('click', () => {
            s.net?.send({ t: 'party_accept', partyId: inv.partyId });
            s.pendingPartyInvite = null;
          });
          invEl.querySelector('#btnDeclineParty')?.addEventListener('click', () => {
            s.pendingPartyInvite = null;
          });
        }
        invEl.classList.remove('hidden');
      } else {
        invEl.dataset.pid = '';
        invEl.classList.add('hidden');
      }
    }

    // Golden Invasion & Crywolf Cooperative Defense HUD Pills
    const goldPill = document.getElementById('goldenEventPill');
    if (goldPill) {
      if (s.goldenEvent?.active) {
        const sec = Math.max(0, Math.ceil(s.goldenEvent.remain || 0));
        const mm = Math.floor(sec / 60), ss = String(sec % 60).padStart(2, '0');
        goldPill.innerHTML = `★ INVASIÓN DORADA: <b>${s.goldenEvent.mobName}</b> en ${s.goldenEvent.label} (${mm}:${ss})`;
        goldPill.classList.remove('hidden');
      } else {
        goldPill.classList.add('hidden');
      }
    }

    const cwPill = document.getElementById('crywolfPill');
    if (cwPill) {
      const cw = s.crywolfEvent;
      if (cw?.active) {
        const aliveAlt = (cw.altars || []).filter(a => a.hp > 0).length;
        const sec = Math.max(0, Math.ceil(cw.remain || 0));
        const mm = Math.floor(sec / 60), ss = String(sec % 60).padStart(2, '0');
        cwPill.className = 'crywolf-pill active';
        cwPill.innerHTML = `🐺 CRYWOLF Oleada <b>${cw.wave}/${cw.maxWaves || 3}</b> · Altares ${aliveAlt}/2 (${mm}:${ss})`;
      } else if (s.isCrywolfBlessingActive?.()) {
        const rem = Math.max(0, Math.ceil(((cw.blessingUntil || 0) - Date.now()) / 1000) || (cw.blessingRemainSec || 0));
        const mm = Math.floor(rem / 60), ss = String(rem % 60).padStart(2, '0');
        cwPill.className = 'crywolf-pill blessed';
        cwPill.innerHTML = `★ Bendición Crywolf: <b>+10% Chaos & Joyas</b> (${mm}:${ss})`;
      } else {
        cwPill.className = 'crywolf-pill hidden';
      }
    }

    // Target Unit Frame (with Boss Phase markers, Debuffs & Threat Aggro Target!)
    const target = s.getTarget();
    const tf = document.getElementById('targetFrame');
    if (target) {
      tf.classList.remove('hidden');
      tf.classList.toggle('rank-boss', target.rank === 'boss');
      tf.classList.toggle('rank-elite', target.rank === 'elite' || target.pvp || target.golden);
      tf.classList.toggle('rank-golden', !!target.golden);
      document.getElementById('tfName').textContent = (target.golden ? '★ ' : '') + target.name;
      const phaseTxt = (target.phases?.length && (target.phaseIdx || 0) > 0) ? ` • Fase ${(target.phaseIdx || 0) + 1}` : '';
      const rankLabel = target.golden ? 'INVASOR DORADO' : target.rank === 'boss' ? 'JEFE DE BANDA' : target.rank === 'elite' ? 'ÉLITE' : (target.pvp || target.rank === 'pvp') ? 'CAMPEÓN PvP' : 'Normal';
      document.getElementById('tfMeta').textContent = `Niv. ${target.level} • ${rankLabel}${phaseTxt}`;
      document.getElementById('tfHpBar').style.width = `${Math.max(0, (target.hp / target.maxHp) * 100)}%`;
      document.getElementById('tfHpText').textContent = `${Math.max(0, Math.round(target.hp))} / ${target.maxHp}`;

      const ticksEl = document.getElementById('tfPhaseTicks');
      if (ticksEl) ticksEl.classList.toggle('hidden', !(target.phases && target.phases.length));

      const debEl = document.getElementById('tfDebuffs');
      if (debEl) {
        const dbBadges = [];
        if (target.stunTimer > 0) dbBadges.push('<span class="tf-db db-stun">ATURDIDO</span>');
        if (target.slowTimer > 0) dbBadges.push('<span class="tf-db db-slow">LENTO</span>');
        if (target.sunderTimer > 0) dbBadges.push('<span class="tf-db db-sunder">ARMADURA ROTA</span>');
        if (target.weakTimer > 0) dbBadges.push('<span class="tf-db db-weak">DEBILITADO</span>');
        debEl.innerHTML = dbBadges.join('');
      }
      const aggEl = document.getElementById('tfAggro');
      if (aggEl) {
        if (target.aggroName) {
          const isMe = target.aggroName === s.playerName;
          aggEl.innerHTML = `<span class="${isMe ? 'aggro-me' : 'aggro-other'}">🎯 ${target.aggroName}</span>`;
        } else {
          aggEl.innerHTML = '';
        }
      }

      const tCast = document.getElementById('tfCastWrap');
      if (target.casting) {
        tCast.classList.remove('hidden');
        document.getElementById('tfCastName').textContent = target.casting.interruptible ? `${target.casting.name} [INTERRUMPIBLE: 4]` : target.casting.name;
        document.getElementById('tfCastBar').style.width = `${Math.min(100, (target.casting.elapsed / target.casting.duration) * 100)}%`;
      } else {
        tCast.classList.add('hidden');
      }
    } else {
      tf.classList.add('hidden');
    }

    // Player Cast Bar
    const pCast = document.getElementById('playerCastWrap');
    if (p.casting) {
      pCast.classList.remove('hidden');
      document.getElementById('playerCastName').textContent = p.casting.skill.name;
      document.getElementById('playerCastBar').style.width = `${Math.min(100, (p.casting.elapsed / p.casting.duration) * 100)}%`;
    } else {
      pCast.classList.add('hidden');
    }

    // MU 3-Skill COMBO Track + WoW Reactive Proc Pill + Raid Utility [X] Pill
    const comboEl = document.getElementById('comboTrack');
    if (comboEl && cls.combo) {
      if (!comboEl.dataset.raidBound) {
        comboEl.dataset.raidBound = '1';
        comboEl.addEventListener('click', e => {
          if (e.target.closest('[data-raid-util]')) {
            e.preventDefault();
            this.state.useRaidUtility();
          }
        });
      }
      const seq = cls.combo.seq || [0, 1, 2];
      const step = p.combo?.step || 0;
      const orbs = seq.map((skIdx, i) => {
        const key = cls.skills[skIdx]?.key || (skIdx + 1);
        const stateCls = i < step ? 'done' : i === step ? 'next' : '';
        return `<span class="combo-orb ${stateCls}" title="${cls.skills[skIdx]?.name || ''}">[${key}]</span>`;
      }).join('<span class="combo-arrow">→</span>');
      const procHtml = p.activeProc
        ? `<span class="proc-banner">✦ PROC: ${p.activeProc.name} [${cls.skills[p.activeProc.slot]?.key}] (${p.activeProc.remain.toFixed(1)}s)</span>`
        : '';
      let raidHtml = '';
      if (cls.raidUtility) {
        const ru = cls.raidUtility;
        const rCd = Math.ceil(p.raidUtilCd || 0);
        const sated = ru.kind === 'bloodlust' && (p.satedRemain || 0) > 0;
        const shortName = ru.name.replace(/\s*\(.*\)/, '');
        const statusTxt = rCd > 0 ? `${rCd}s` : sated ? `Saciado ${Math.ceil(p.satedRemain)}s` : '[X]';
        const stateCls = (rCd > 0 || sated) ? 'on-cd' : 'ready';
        raidHtml = `<button type="button" class="raid-util-pill ${stateCls}" data-raid-util="1" style="--ru-col:${ru.color}" title="${ru.name} — ${ru.desc}">★ ${shortName} <b>${statusTxt}</b></button>`;
      }
      const nextComboHtml = `<span class="combo-lbl">COMBO</span>${orbs}${procHtml}${raidHtml}`;
      if (this._lastComboHtml !== nextComboHtml) {
        comboEl.innerHTML = nextComboHtml;
        this._lastComboHtml = nextComboHtml;
      }
    }

    // Skill Cooldowns (radial clock-sweep!), WoW Proc Glow, Assisted Highlight & Potions
    const nextComboSlot = cls.combo?.seq?.[p.combo?.step || 0];
    cls.skills.forEach((sk, i) => {
      const cd = p.cooldowns[sk.id] || 0;
      const el = document.getElementById(`skCd_${i}`);
      const btn = document.getElementById(`skBtn_${i}`);
      const isProc = !!(p.activeProc && p.activeProc.slot === i && p.activeProc.remain > 0);
      const isComboNext = !isProc && nextComboSlot === i && cd <= 0.05;
      if (btn) {
        btn.classList.toggle('proc-ready', isProc);
        btn.classList.toggle('combo-next-glow', isComboNext);
      }
      if (!el) return;
      if (!isProc && cd > 0.05) {
        const deg = Math.min(360, Math.max(0, (cd / Math.max(0.2, sk.cd || 1)) * 360));
        el.style.setProperty('--cd-deg', `${deg.toFixed(1)}deg`);
        el.textContent = cd.toFixed(1);
        el.classList.add('active');
      } else {
        el.textContent = '';
        el.classList.remove('active');
      }
    });
    document.getElementById('hpPotQty').textContent = s.hpPots;
    document.getElementById('mpPotQty').textContent = s.mpPots;
    const sdQtyEl = document.getElementById('sdPotQty');
    if (sdQtyEl) sdQtyEl.textContent = s.sdPots ?? 0;

    // XP / Master XP Bar (Burnished Antique Gold / Celestial Sapphire — No Resets + Seasonal & Warband Mentors!)
    const isMaster = s.level >= 60;
    const xpCur = isMaster ? s.masterXp : s.xp;
    const xpMax = isMaster ? s.masterXpForNext(s.masterLevel) : s.xpForNextLevel(s.level);
    const xpPct = Math.min(100, (xpCur / xpMax) * 100);
    document.getElementById('xpBarFill').style.width = `${xpPct}%`;
    document.getElementById('xpBarFill').style.background = isMaster
      ? 'linear-gradient(90deg, #0369a1, #38bdf8 55%, #fde047)'
      : 'linear-gradient(90deg, #78480e, #c89128 55%, #f5cf6b)';
    const restedPool = !isMaster ? Math.max(0, s.daily?.rested?.pool || 0) : 0;
    const restedEl = document.getElementById('xpRestedFill');
    if (restedEl) {
      const rPct = restedPool > 0 ? Math.min(100 - xpPct, (restedPool / xpMax) * 100) : 0;
      restedEl.style.left = `${xpPct}%`;
      restedEl.style.width = `${Math.max(0, rPct)}%`;
    }
    const xpBonuses = [];
    if (restedPool > 0) xpBonuses.push(`💤 Descansado ×2 (${restedPool.toLocaleString()})`);
    if (s.seasonalEvent?.xpBonus > 0) xpBonuses.push(`${s.seasonalEvent.icon || '❄️'} +${Math.round(s.seasonalEvent.xpBonus * 100)}% Estacional`);
    if (s.warbandMentors?.xpBonus > 0) xpBonuses.push(`⚔ +${Math.round(s.warbandMentors.xpBonus * 100)}% Mentores`);
    const bonusSuffix = xpBonuses.length ? `  •  ${xpBonuses.join(' · ')}` : '';
    document.getElementById('xpBarText').textContent = (isMaster
      ? `MASTER LEVEL ${s.masterLevel}/40 — ${xpCur} / ${xpMax} Master XP`
      : `NIVEL ${s.level}/60 — ${xpCur} / ${xpMax} XP`) + bonusSuffix;

    // Minimap Header (authentic MU Online tile coordinates!)
    const muCoord = worldToMuTile(s.zoneId, p.x, p.z);
    document.getElementById('miniZoneName').textContent = z.name;
    document.getElementById('miniCoords').textContent = `${Math.round(muCoord.tx)}, ${Math.round(muCoord.ty)}`;

    // Micro-menu badges (Stat Points, Unopened Boxes, Talent Points & Ready Quests / Kingdom Vault)
    const statBadge = document.getElementById('badgeCharStats');
    if (statBadge) {
      const sp = s.statPoints || 0;
      statBadge.textContent = sp > 0 ? `+${sp}` : '';
      statBadge.classList.toggle('hidden', sp <= 0);
    }

    const boxBadge = document.getElementById('badgeBoxes');
    if (boxBadge) {
      const boxCount = s.inventory.filter(i => i && (i.isBox || i.slot === 'box')).length;
      boxBadge.textContent = boxCount > 0 ? boxCount : '';
      boxBadge.classList.toggle('hidden', boxCount <= 0);
    }

    const talBadge = document.getElementById('badgeTalents');
    const totalTP = s.talentPoints + s.masterPoints;
    talBadge.textContent = totalTP > 0 ? totalTP : '';
    talBadge.classList.toggle('hidden', totalTP <= 0);

    const readyQuests = Object.keys(s.activeQuests).filter(id => s.isQuestReady(id)).length;
    const vaultReady = !!(s.vault && !s.vault.claimed && Array.isArray(s.vault.options) && s.vault.options.length > 0);
    const dailyReady = s.getDailyClaimableCount ? s.getDailyClaimableCount() : 0;
    const qBadge = document.getElementById('badgeQuests');
    const anyQ = readyQuests > 0 || vaultReady || dailyReady > 0;
    qBadge.textContent = anyQ ? '!' : '';
    qBadge.classList.toggle('hidden', !anyQ);

    // Quest Tracker, Prey Contract, Crywolf Altars & Compact Loren Siege Scoreboard
    const tracker = document.getElementById('questTracker');
    let html = '';
    if (s.prey?.active) {
      const pr = s.prey;
      const pZone = ZONES[pr.zoneId]?.name || pr.zoneId;
      html += `
        <div class="tracker-pvp tracker-prey">
          <div class="tp-title">🎯 ${pr.name || 'Contrato de Presa'}</div>
          <div class="tp-row"><span>Zona:</span> <b>${pZone}</b></div>
          <div class="tp-row"><span>Rastro:</span> <b style="color:${pr.ambushed ? '#f43f5e' : '#4ade80'}">${pr.ambushed ? '¡ACECHADOR EN CAMPO!' : `${pr.progress || 0}/${pr.goal || 4}`}</b></div>
          <div class="tp-sub">${pr.ambushed ? '¡Abate al Acechador de Presa para cobrar!' : 'Derrota criaturas en la zona para atraer a tu presa'}</div>
        </div>
      `;
    }
    if (s.zoneId === (s.crywolfEvent?.zoneId || 'crywolf') && s.crywolfEvent?.active && Array.isArray(s.crywolfEvent.altars)) {
      const cw = s.crywolfEvent;
      html += `
        <div class="tracker-pvp tracker-crywolf">
          <div class="tp-title">🐺 Crywolf · Oleada ${cw.wave}/${cw.maxWaves || 3}</div>
          ${cw.altars.map(a => {
            const pct = a.maxHp > 0 ? Math.max(0, Math.round((a.hp / a.maxHp) * 100)) : 0;
            return `<div class="tp-row"><span>${a.name.replace('Altar del Lobo ', 'Altar ')}:</span> <b style="color:${pct > 40 ? '#4ade80' : pct > 0 ? '#fb923c' : '#f87171'}">${pct}%</b></div>`;
          }).join('')}
          <div class="tp-sub">Defiende al menos 1 altar → +10% Chaos Machine & -15% HP enemigos</div>
        </div>
      `;
    }
    if (s.zoneId === (s.devilSquareEvent?.zoneId || 'devilsquare') && s.devilSquareEvent?.active) {
      const ds = s.devilSquareEvent;
      const mm = Math.floor((ds.remain || 0) / 60);
      const ss = String(Math.floor((ds.remain || 0) % 60)).padStart(2, '0');
      html += `
        <div class="tracker-pvp tracker-ds">
          <div class="tp-title">😈 Devil Square · Oleada ${ds.wave}/${ds.maxWaves || 4}</div>
          <div class="tp-row"><span>Puntos:</span> <b style="color:#facc15">${(ds.score || 0).toLocaleString()}</b></div>
          <div class="tp-row"><span>Enemigos / Tiempo:</span> <b>${ds.aliveMobs ?? ds.mobsAlive ?? 0} · ${mm}:${ss}</b></div>
          <div class="tp-sub">Limpia las 4 oleadas rápido para Rango S</div>
        </div>
      `;
    }
    if (s.zoneId === (s.chaosCastleEvent?.zoneId || 'chaoscastle') && s.chaosCastleEvent?.active) {
      const cc = s.chaosCastleEvent;
      const mm = Math.floor((cc.remain || 0) / 60);
      const ss = String(Math.floor((cc.remain || 0) % 60)).padStart(2, '0');
      const dist = Math.hypot((p.x || 0) - (cc.cx || 0), (p.z || 0) - (cc.cz || 0));
      const inSafe = dist <= (cc.safeRadius || 28);
      html += `
        <div class="tracker-pvp tracker-cc">
          <div class="tp-title">🏰 Chaos Castle · Fase ${cc.phase}/${cc.maxPhases || 3}</div>
          <div class="tp-row"><span>Radio Seguro:</span> <b style="color:${inSafe ? '#4ade80' : '#f43f5e'}">${cc.safeRadius || 28}m ${inSafe ? '(Seguro)' : '(¡VACÍO!)'}</b></div>
          <div class="tp-row"><span>Rivales / Tiempo:</span> <b>${cc.aliveMobs ?? cc.mobsAlive ?? 0} · ${mm}:${ss}</b></div>
          <div class="tp-sub">Victoria → Objeto Ancient + Seed Sphere garantizados</div>
        </div>
      `;
    }
    if (s.zoneId === (s.illusionTempleEvent?.zoneId || 'illusiontemple') && s.illusionTempleEvent?.active) {
      const it = s.illusionTempleEvent;
      const mm = Math.floor((it.remain || 0) / 60);
      const ss = String(Math.floor((it.remain || 0) % 60)).padStart(2, '0');
      html += `
        <div class="tracker-pvp tracker-cc" style="border-color:rgba(56,189,248,0.65)">
          <div class="tp-title">🔮 Illusion Temple · Fase ${it.phase}/${it.maxPhases || 3}</div>
          <div class="tp-row"><span>Reliquias:</span> <b style="color:#38bdf8">${it.relicsSecured || 0}/3</b></div>
          <div class="tp-row"><span>Espíritus / Tiempo:</span> <b>${it.aliveMobs ?? 0} · ${mm}:${ss}</b></div>
          <div class="tp-sub">Victoria → Box of Kundun +4 + Seed Sphere + Joyas</div>
        </div>
      `;
    }
    if (s.zoneId === (s.doppelgangerEvent?.zoneId || 'doppelganger') && s.doppelgangerEvent?.active) {
      const dg = s.doppelgangerEvent;
      const mm = Math.floor((dg.remain || 0) / 60);
      const ss = String(Math.floor((dg.remain || 0) % 60)).padStart(2, '0');
      html += `
        <div class="tracker-pvp tracker-cc" style="border-color:rgba(56,189,248,0.75)">
          <div class="tp-title">🪞 Doppelganger · Oleada ${dg.wave}/${dg.maxWaves || 3}</div>
          <div class="tp-row"><span>Puntos:</span> <b style="color:#38bdf8">${(dg.score || 0).toLocaleString()}</b></div>
          <div class="tp-row"><span>Invasores / Tiempo:</span> <b>${dg.aliveMobs ?? 0} · ${mm}:${ss}</b></div>
          <div class="tp-sub">Defiende el portal y vence a Ice Walker → Box +4 &amp; Creation</div>
        </div>
      `;
    }
    if (s.zoneId === (s.imperialGuardianEvent?.zoneId || 'imperialguardian') && s.imperialGuardianEvent?.active) {
      const ig = s.imperialGuardianEvent;
      const mm = Math.floor((ig.remain || 0) / 60);
      const ss = String(Math.floor((ig.remain || 0) % 60)).padStart(2, '0');
      html += `
        <div class="tracker-pvp tracker-ds" style="border-color:rgba(245,158,11,0.75)">
          <div class="tp-title">👑 Fortaleza Imperial · Sector ${ig.stage}/${ig.maxStages || 3}</div>
          <div class="tp-row"><span>Puntos:</span> <b style="color:#f59e0b">${(ig.score || 0).toLocaleString()}</b></div>
          <div class="tp-row"><span>Guardias / Tiempo:</span> <b>${ig.aliveMobs ?? 0} · ${mm}:${ss}</b></div>
          <div class="tp-sub">Vence a Destler, Jerint y Gaion Kharein → Box +5 &amp; Seed Sphere</div>
        </div>
      `;
    }
    const activeMythic = s.mythicState?.activeRuns?.[s.zoneId];
    if (activeMythic?.active) {
      const mm = Math.floor((activeMythic.remain || 0) / 60);
      const ss = String(Math.floor((activeMythic.remain || 0) % 60)).padStart(2, '0');
      const afNames = (activeMythic.affixes || []).map(a => MYTHIC_AFFIXES[a]?.name || a).join(' · ');
      html += `
        <div class="tracker-pvp tracker-mythic">
          <div class="tp-title">🔑 Piedra Angular Mítica +${activeMythic.level}</div>
          <div class="tp-row"><span>Temporizador:</span> <b style="color:${activeMythic.remain > 60 ? '#c084fc' : '#f87171'}">${mm}:${ss}</b></div>
          <div class="tp-sub">Afijos: ${afNames || 'Estándar'}</div>
        </div>
      `;
    }
    if (s.zoneId === 'loren_pvp') {
      const sg = s.siegeState;
      const sealAlly = sg ? (s.factionId === 'alliance' ? sg.sealProgress?.alliance || 0 : sg.sealProgress?.legion || 0) : 0;
      const sealEnemy = sg ? (s.factionId === 'alliance' ? sg.sealProgress?.legion || 0 : sg.sealProgress?.alliance || 0) : 0;
      const swHtml = sg?.switches?.length
        ? sg.switches.map(sw => {
            const c = sw.owner === s.factionId ? '#60a5fa' : sw.owner === 'neutral' ? '#fde047' : '#f87171';
            return `<div class="tp-row"><span>${sw.name.split(' ')[0]} ${sw.name.split(' ')[1] || ''}:</span> <b style="color:${c}">${sw.owner === s.factionId ? s.factionData.short : sw.owner === 'neutral' ? 'Neutral' : 'Rival'}</b></div>`;
          }).join('')
        : '';
      const meritHtml = sg?.topMerits?.length
        ? `<div class="tp-sub">Méritos: ${sg.topMerits.slice(0, 2).map(m => `${m.name} (${m.score})`).join(' · ')}</div>`
        : '';
      html += `
        <div class="tracker-pvp">
          <div class="tp-title">⚔ Asedio de Loren (Sw req: ${sg?.requiredSwitches || 1})</div>
          ${swHtml}
          <div class="tp-row"><span style="color:#60a5fa">Sello ${s.factionData.short}:</span> <b>${sealAlly}% · ${Math.floor(s.pvpScore.ally)}/1000</b></div>
          <div class="tp-row"><span style="color:#f87171">Sello Rival:</span> <b>${sealEnemy}% · ${Math.floor(s.pvpScore.enemy)}/1000</b></div>
          ${meritHtml || '<div class="tp-sub">Asegura Switches y canaliza el Sello Real</div>'}
        </div>
      `;
    }
    const activeIds = Object.keys(s.activeQuests).filter(id => QUESTS[id]);
    if (activeIds.length) {
      const ranked = activeIds
        .map((id, idx) => {
          const q = QUESTS[id];
          const aq = s.activeQuests[id];
          const done = aq.progress >= q.objective.count;
          const inZone = q.zone === s.zoneId;
          return { id, idx, done, inZone };
        })
        .sort((a, b) => (b.done - a.done) || (b.inZone - a.inZone) || (b.idx - a.idx));
      const maxVisible = 4;
      html += `<div class="qt-head">Misiones Activas (${activeIds.length})</div>`;
      for (const entry of ranked.slice(0, maxVisible)) {
        const qId = entry.id;
        const q = QUESTS[qId];
        const aq = s.activeQuests[qId];
        const done = entry.done;
        html += `
          <button class="qt-item ${done ? 'done' : ''}" data-open-quest="${qId}">
            <div class="qt-title">${done ? '✓ ' : '• '}${q.title}</div>
            <div class="qt-obj">${q.objective.label}: <b>${aq.progress}/${q.objective.count}</b></div>
            ${done ? '<div class="qt-ready">¡Lista! Pulsa [L] para reclamar</div>' : ''}
          </button>
        `;
      }
      if (ranked.length > maxVisible) {
        const more = ranked.length - maxVisible;
        html += `<button class="qt-item" data-open-quest="quests"><div class="qt-obj" style="color:#f6d784">+${more} ${more === 1 ? 'misión más' : 'misiones más'} — Pulsa [L]</div></button>`;
      }
    } else {
      html += `<div class="qt-empty">Habla con NPCs con <b>!</b> o abre [L] Misiones</div>`;
    }
    if (vaultReady) {
      html += `<button class="qt-item done" data-open-quest="vault"><div class="qt-title">Bóveda del Reino lista</div><div class="qt-ready">Abre [L] → Bóveda para elegir recompensa</div></button>`;
    }
    if (this.lastQuestHtml !== html) {
      tracker.innerHTML = html;
      this.lastQuestHtml = html;
      tracker.querySelectorAll('[data-open-quest]').forEach(el => {
        el.addEventListener('click', () => this.cb.openPanel('quests', { tab: el.dataset.openQuest === 'vault' ? 'vault' : 'quests' }));
      });
    }

    // Nearby Interact Prompt
    const near = this.findNearbyInteractable();
    const promptEl = document.getElementById('interactPrompt');
    if (promptEl) {
      if (near) {
        promptEl.textContent = near.label;
        promptEl.dataset.interactType = near.type;
        promptEl.classList.remove('hidden');
      } else {
        delete promptEl.dataset.interactType;
        promptEl.classList.add('hidden');
      }
    }

    // High-Contrast Telegraph & Chaos Castle Void Alert (Accessible with Audio Muted & All 3 Cameras!)
    const dangerEl = document.getElementById('dangerAlert');
    if (dangerEl) {
      let threatTg = null;
      let minRemain = Infinity;
      for (const tg of (s.telegraphs || [])) {
        if (Math.hypot(p.x - tg.x, p.z - tg.z) <= (tg.radius || 5) + 0.5) {
          const rem = Math.max(0, (tg.duration || 1.8) - (tg.elapsed || 0));
          if (rem < minRemain) { minRemain = rem; threatTg = tg; }
        }
      }
      const ccEv = s.zoneId === (s.chaosCastleEvent?.zoneId || 'chaoscastle') && s.chaosCastleEvent?.active ? s.chaosCastleEvent : null;
      const ccDist = ccEv ? Math.hypot((p.x || 0) - (ccEv.cx || 0), (p.z || 0) - (ccEv.cz || 0)) : 0;
      const ccOutside = ccEv && ccDist > (ccEv.safeRadius || 28) && ccDist < 52;
      const intMiss = s.interruptMissFlash && Date.now() < s.interruptMissFlash.until ? s.interruptMissFlash : null;
      if (threatTg) {
        dangerEl.classList.remove('hidden');
        dangerEl.innerHTML = `⚠ ¡ESQUIVA! <b>${threatTg.name}</b> — <span>${minRemain.toFixed(1)}s</span>`;
      } else if (ccOutside) {
        dangerEl.classList.remove('hidden');
        dangerEl.innerHTML = `⚠ ¡SUELO COLAPSANDO! <b>Vuelve al centro de Chaos Castle</b> — <span>${Math.round(ccDist)}m / ${ccEv.safeRadius}m</span>`;
      } else if (intMiss) {
        dangerEl.classList.remove('hidden');
        dangerEl.innerHTML = intMiss.text;
      } else {
        dangerEl.classList.add('hidden');
      }
    }

    // Center Banners (Zone arrival, Level up, Boss warnings, Achievements, Golden Invasion)
    const bannerEl = document.getElementById('centerBanner');
    const activeBanner = s.banners[s.banners.length - 1];
    if (activeBanner) {
      bannerEl.classList.remove('hidden');
      bannerEl.style.borderColor = activeBanner.color;
      bannerEl.innerHTML = `<div class="cb-title"></div><div class="cb-sub"></div>`;
      const tEl = bannerEl.querySelector('.cb-title');
      const sEl = bannerEl.querySelector('.cb-sub');
      tEl.style.color = activeBanner.color;
      tEl.textContent = activeBanner.title;
      sEl.textContent = activeBanner.sub || '';
    } else {
      bannerEl.classList.add('hidden');
    }

    // NDui Suite (Tactical Infobar, MU Kill Combo Streak, Rare/Golden Scanner, Ready Check Toast)
    this.ndui.update(this.renderer?.fps || 60);
  }
}
