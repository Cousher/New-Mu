// Modular NDui × MU Arcade UI Suite (Tactical Infobar, MU Kill Combo Streak, Rare/Golden Scanner, Ready Check Toast & Bag Filters)
// Built 100% from scratch in MIT JS using safe HTML escaping (escapeHtml) to keep HUD & Panels modular and XSS-proof.

import { escapeHtml } from '../../shared/escape.js';
import { calcKillStreakTier } from '../../shared/auras.js';
import { ZONES } from '../data/world.js';
import { sound } from '../engine/audio.js';

export const BAG_FILTERS = [
  { id: 'all',     label: 'Todo' },
  { id: 'gear',    label: 'Equipo' },
  { id: 'special', label: 'Exc / Ancient' },
  { id: 'boxes',   label: 'Cajas' }
];

export function isSpecialBagItem(itm) {
  if (!itm || itm.isBox || itm.slot === 'box') return false;
  return (Array.isArray(itm.excOptions) && itm.excOptions.length > 0) ||
    (Array.isArray(itm.excOpts) && itm.excOpts.length > 0) ||
    Boolean(itm.ancientSet) || Boolean(itm.isSocket) || Boolean(itm.harmonyOpt) ||
    Boolean(itm.pvp380Opt) || itm.rarity === 'epic' || itm.rarity === 'legendary';
}

export function filterBagItems(items, filterId = 'all', searchRaw = '') {
  if (!Array.isArray(items)) return [];
  const q = String(searchRaw || '').trim().toLowerCase();
  return items.filter(itm => {
    if (!itm) return false;
    const isBox = !!(itm.isBox || itm.slot === 'box');
    if (filterId === 'gear' && isBox) return false;
    if (filterId === 'special' && !isSpecialBagItem(itm)) return false;
    if (filterId === 'boxes' && !isBox) return false;
    if (q) {
      const exc = (itm.excOptions || []).map(o => o?.label || '').join(' ');
      const hay = `${itm.name || ''} ${itm.ancientSet || ''} ${itm.slot || ''} ${itm.rarity || ''} ${exc} ${itm.ancientSet ? 'ancient' : ''} ${itm.excOptions?.length ? 'exc excellent' : ''} ${itm.isSocket ? 'socket' : ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export class NduiHudController {
  constructor(state) {
    this.state = state;
    this.root = null;
    this.infobarEl = null;
    this.streakEl = null;
    this.scannerEl = null;
    this.readyEl = null;
    this.seenRareUids = new Set();
    this.dismissedRareUid = null;
    this._lastInfobarSig = '';
    this._lastStreakSig = '';
    this._lastScannerSig = '';
    this._lastReadySig = '';
  }

  ensureMounted() {
    if (this.root) return;
    const hud = document.getElementById('gameHud');
    if (!hud) return;

    const wrap = document.createElement('div');
    wrap.id = 'nduiOverlaySuite';
    wrap.className = 'ndui-suite';
    wrap.innerHTML = `
      <div id="nduiInfobar" class="ndui-infobar" aria-label="Telemetría del Reino"></div>
      <div id="nduiStreakBox" class="ndui-streak hidden" aria-live="polite"></div>
      <button type="button" id="nduiRareScanner" class="ndui-rare-scanner hidden" title="Clic para fijar objetivo raro"></button>
      <div id="nduiReadyToast" class="ndui-ready-toast hidden"></div>
    `;
    hud.appendChild(wrap);

    this.root = wrap;
    this.infobarEl = wrap.querySelector('#nduiInfobar');
    this.streakEl = wrap.querySelector('#nduiStreakBox');
    this.scannerEl = wrap.querySelector('#nduiRareScanner');
    this.readyEl = wrap.querySelector('#nduiReadyToast');

    this.scannerEl?.addEventListener('click', (e) => {
      const uid = this.scannerEl.dataset.mobUid || '';
      if (e.target.closest('[data-dismiss-rare]')) {
        e.stopPropagation();
        this.dismissedRareUid = uid;
        this.scannerEl.classList.add('hidden');
        return;
      }
      if (!uid) return;
      const mob = this.state.mobs.find(m => m.uid === uid && !m.dead);
      if (mob) {
        this.state.targetId = mob.uid;
        sound.playClick();
      }
    });

    this.readyEl?.addEventListener('click', (e) => {
      const yes = e.target.closest('[data-rc-yes]');
      const no = e.target.closest('[data-rc-no]');
      if (yes) {
        this.state.replyReadyCheck(true);
        sound.playClick();
      } else if (no) {
        this.state.replyReadyCheck(false);
        sound.playClick();
      }
    });
  }

  update(fps = 60) {
    const s = this.state;
    if (!s.started) return;
    this.ensureMounted();
    if (!this.root) return;

    this.updateInfobar(s, fps);
    this.updateKillStreak(s);
    this.updateRareScanner(s);
    this.updateReadyCheck(s);
  }

  updateInfobar(s, fps) {
    if (!this.infobarEl) return;
    const elapsedHr = Math.max(1 / 120, (Date.now() - (s.sessionStartedAt || Date.now())) / 3600000);
    const zenPerHr = Math.round((s.zenSessionEarned || 0) / elapsedHr);
    const clock = new Date().toTimeString().slice(0, 5);
    const netTag = s.onlineMode && s.net?.connected ? `🟢 Online (${s.net.onlineCount || 1})` : '⚪ Local';
    const fpsClean = Math.max(15, Math.min(240, Math.round(fps || 60)));
    const zName = ZONES[s.zoneId]?.name || s.zoneId;
    const sig = `${netTag}|${fpsClean}|${zenPerHr}|${clock}|${zName}`;
    if (sig !== this._lastInfobarSig) {
      this._lastInfobarSig = sig;
      this.infobarEl.innerHTML =
        `<span>${escapeHtml(netTag)}</span>` +
        `<span class="nd-sep">•</span>` +
        `<span><b>${fpsClean}</b> FPS</span>` +
        `<span class="nd-sep">•</span>` +
        `<span class="nd-gold"><b>${zenPerHr.toLocaleString()}</b> Zen/h</span>` +
        `<span class="nd-sep">•</span>` +
        `<span>${escapeHtml(zName)} <b>${clock}</b></span>`;
    }
  }

  updateKillStreak(s) {
    if (!this.streakEl) return;
    const count = s.killStreak || 0;
    const rem = Math.max(0, s.killStreakRemain || 0);
    if (count < 2 || rem <= 0.1) {
      if (this._lastStreakSig !== 'off') {
        this._lastStreakSig = 'off';
        this.streakEl.classList.add('hidden');
      }
      return;
    }
    const tier = calcKillStreakTier(count);
    const pct = Math.max(4, Math.min(100, Math.round((rem / 15) * 100)));
    const bonusTxt = tier.tier > 0
      ? `${tier.label} (+${Math.round(tier.xpBonus * 100)}% XP / +${Math.round(tier.zenBonus * 100)}% Zen)`
      : 'Encadena bajas en <15s para bonus de XP y Zen';
    const sig = `${count}|${tier.tier}|${Math.ceil(rem * 2)}|${pct}`;
    if (sig !== this._lastStreakSig) {
      this._lastStreakSig = sig;
      this.streakEl.classList.remove('hidden');
      this.streakEl.classList.toggle('fever', !!tier.fever);
      this.streakEl.style.setProperty('--st-col', tier.color);
      this.streakEl.innerHTML = `
        <div class="nd-st-top">
          <span class="nd-st-cnt">🔥 RACHA ×${count}</span>
          <span class="nd-st-rem">${rem.toFixed(1)}s</span>
        </div>
        <div class="nd-st-sub">${escapeHtml(bonusTxt)}</div>
        <div class="nd-st-bar"><div class="nd-st-fill" style="width:${pct}%"></div></div>
      `;
    }
  }

  updateRareScanner(s) {
    if (!this.scannerEl) return;
    const p = s.player;
    let best = null;
    let bestPrio = -1;
    let bestDist = 75;
    for (const m of s.mobs) {
      if (m.dead) continue;
      const prio = m.golden ? 4 : m.isPreyStalker ? 3 : m.isSeasonalBoss ? 3 : m.rank === 'boss' ? 2 : 0;
      if (prio <= 0) continue;
      const d = Math.hypot(m.x - p.x, m.z - p.z);
      if (d <= 75 && (prio > bestPrio || (prio === bestPrio && d < bestDist))) {
        best = m;
        bestPrio = prio;
        bestDist = d;
      }
    }

    if (!best || best.uid === this.dismissedRareUid) {
      if (this._lastScannerSig !== 'off') {
        this._lastScannerSig = 'off';
        this.scannerEl.classList.add('hidden');
      }
      return;
    }

    if (!this.seenRareUids.has(best.uid)) {
      this.seenRareUids.add(best.uid);
      sound.playJewelDrop();
    }

    const icon = best.golden ? '🐉' : best.isPreyStalker ? '🎯' : best.isSeasonalBoss ? '❄️' : '♛';
    const tag = best.golden ? 'INVASOR DORADO' : best.isPreyStalker ? 'ACECHADOR DE PRESA' : best.isSeasonalBoss ? 'JEFE ESTACIONAL' : 'JEFE DE ENCUENTRO';
    const distM = Math.round(bestDist);
    const isTargeted = s.targetId === best.uid;
    const sig = `${best.uid}|${distM}|${isTargeted}`;
    if (sig !== this._lastScannerSig) {
      this._lastScannerSig = sig;
      this.scannerEl.dataset.mobUid = best.uid;
      this.scannerEl.classList.remove('hidden');
      this.scannerEl.innerHTML = `
        <span class="nd-rs-ico">${icon}</span>
        <span class="nd-rs-body">
          <b>${tag} (${distM}m)</b>
          <span>[${best.level}] ${escapeHtml(best.name)} — ${isTargeted ? '✓ Objetivo fijado' : 'Toca para fijar'}</span>
        </span>
        <span class="nd-rs-close" data-dismiss-rare="1" title="Ocultar aviso">✕</span>
      `;
    }
  }

  updateReadyCheck(s) {
    if (!this.readyEl) return;
    const rc = s.activeReadyCheck;
    if (!rc || Date.now() > (rc.expiresAt || 0)) {
      if (s.activeReadyCheck && Date.now() > (rc.expiresAt || 0)) s.activeReadyCheck = null;
      if (this._lastReadySig !== 'off') {
        this._lastReadySig = 'off';
        this.readyEl.classList.add('hidden');
      }
      return;
    }

    const entries = Object.entries(rc.states || {});
    const myEntry = rc.states?.[s.myNetId];
    const needReply = !rc.done && myEntry && myEntry.status === 'pending';
    const remSec = Math.max(0, Math.ceil((rc.expiresAt - Date.now()) / 1000));
    const sig = JSON.stringify([rc.id, rc.done, remSec, entries]);
    if (sig !== this._lastReadySig) {
      this._lastReadySig = sig;
      this.readyEl.classList.remove('hidden');
      const pills = entries.map(([, v]) => {
        const sym = v.status === 'ready' ? '✓' : v.status === 'not_ready' ? '✗' : '⏳';
        return `<span class="nd-rc-pill ${v.status}">${sym} ${escapeHtml(v.name)}</span>`;
      }).join('');
      this.readyEl.innerHTML = `
        <div class="nd-rc-head">⚔ ¿LISTOS PARA ${escapeHtml((rc.label || 'EL ENCUENTRO').toUpperCase())}? (${remSec}s)</div>
        <div class="nd-rc-sub">Iniciado por <b>${escapeHtml(rc.initiatorName || 'Líder')}</b></div>
        <div class="nd-rc-list">${pills}</div>
        ${needReply ? `
          <div class="nd-rc-btns">
            <button type="button" class="btn-gold" data-rc-yes="1">✓ ¡Listo!</button>
            <button type="button" class="btn-sub" data-rc-no="1">✗ Esperen</button>
          </div>
        ` : ''}
      `;
    }
  }
}
