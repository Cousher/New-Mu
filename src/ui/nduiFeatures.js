// Modular NDui × MU Arcade UI Suite (Tactical Infobar, MU Kill Combo Streak, Rare/Golden Scanner, Ready Check Toast & Bag Filters)
// Built 100% from scratch in MIT JS using safe HTML escaping (escapeHtml) to keep HUD & Panels modular and XSS-proof.

import { escapeHtml } from '../../shared/escape.js';
import { calcKillStreakTier } from '../../shared/auras.js';
import { ZONES } from '../data/world.js';
import { sound } from '../engine/audio.js';
import { DAILY_LOGIN_REWARDS } from '../../shared/daily.js';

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
  constructor(state, opts = {}) {
    this.state = state;
    this.openPanel = typeof opts.openPanel === 'function' ? opts.openPanel : null;
    this.root = null;
    this.infobarEl = null;
    this.streakEl = null;
    this.scannerEl = null;
    this.readyEl = null;
    this.dailyEl = null;
    this.seenRareUids = new Set();
    this.dismissedRareUid = null;
    this._lastInfobarSig = '';
    this._lastStreakSig = '';
    this._lastScannerSig = '';
    this._lastReadySig = '';
    this._lastDailySig = '';
    this.dailyDismissed = false;
    this.dailyClaimedAt = 0;
    this.dailyShownAt = 0;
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
      <div id="nduiDailyCard" class="ndui-daily-card hidden" role="dialog" aria-label="Calendario de Conexión"></div>
    `;
    hud.appendChild(wrap);

    this.root = wrap;
    this.infobarEl = wrap.querySelector('#nduiInfobar');
    this.streakEl = wrap.querySelector('#nduiStreakBox');
    this.scannerEl = wrap.querySelector('#nduiRareScanner');
    this.readyEl = wrap.querySelector('#nduiReadyToast');
    this.dailyEl = wrap.querySelector('#nduiDailyCard');

    this.dailyEl?.addEventListener('click', (e) => {
      if (e.target.closest('[data-daily-close]')) {
        this.dailyDismissed = true;
        this.dailyEl.classList.add('hidden');
        this._lastDailySig = 'off';
        sound.playClick();
      } else if (e.target.closest('[data-daily-claim]')) {
        const res = this.state.claimDailyLogin();
        if (res?.ok) this.dailyClaimedAt = Date.now();
        else if (res?.msg) this.state.addChat?.('system', res.msg);
        this._lastDailySig = '';
      } else if (e.target.closest('[data-daily-open]')) {
        this.dailyDismissed = true;
        this.dailyEl.classList.add('hidden');
        this._lastDailySig = 'off';
        this.openPanel?.('quests', { tab: 'daily' });
      }
    });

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
    this.updateDailyCard(s);
  }

  updateDailyCard(s) {
    if (!this.dailyEl || !s.getDailyLoginStatus) return;
    if (this.dailyDismissed) return;
    // Give the world (and the online auth sync) a moment to settle before greeting the player.
    if (!this.dailyShownAt) this.dailyShownAt = Date.now();
    if (Date.now() - this.dailyShownAt < 1800) return;
    const st = s.getDailyLoginStatus();
    const claimedRecently = this.dailyClaimedAt && st.claimedToday;
    if (claimedRecently && Date.now() - this.dailyClaimedAt > 5000) {
      this.dailyDismissed = true;
      this.dailyEl.classList.add('hidden');
      return;
    }
    if (!st.canClaim && !claimedRecently) {
      if (this._lastDailySig !== 'off') {
        this._lastDailySig = 'off';
        this.dailyEl.classList.add('hidden');
      }
      return;
    }
    const daily = s.daily || {};
    const curDay = st.claimedToday ? (daily.login?.day || 1) : st.nextDay;
    const pending = !!this.dailyClaimedAt && !st.claimedToday && Date.now() - this.dailyClaimedAt < 6000;
    const sig = `${st.canClaim}|${curDay}|${pending}|${st.streakBroken}`;
    if (sig === this._lastDailySig) return;
    this._lastDailySig = sig;
    this.dailyEl.classList.remove('hidden');
    const pills = DAILY_LOGIN_REWARDS.map(rw => {
      const cls = (st.claimedToday ? rw.day <= curDay : rw.day < curDay) ? 'done' : rw.day === curDay ? 'today' : '';
      return `<span class="nd-dl-pill ${cls} ${rw.big ? 'big' : ''}" title="${escapeHtml(rw.label)}"><i>${rw.icon}</i><b>${rw.day}</b></span>`;
    }).join('');
    const reward = DAILY_LOGIN_REWARDS[curDay - 1] || DAILY_LOGIN_REWARDS[0];
    this.dailyEl.innerHTML = `
      <button type="button" class="nd-dl-close" data-daily-close="1" title="Cerrar" aria-label="Cerrar">✕</button>
      <div class="nd-dl-head">📅 ${st.claimedToday ? '¡RECOMPENSA RECLAMADA!' : 'CALENDARIO DE CONEXIÓN'}</div>
      <div class="nd-dl-sub">${st.streakBroken ? 'Tu racha se reinició. ¡Vuelve cada día para llegar al Cofre Semanal!' : 'Conéctate 7 días seguidos: el Día 7 abre el <b>Cofre Semanal</b>.'}</div>
      <div class="nd-dl-pills">${pills}</div>
      <div class="nd-dl-reward"><span>${reward.icon}</span> <b>Día ${curDay}:</b> ${escapeHtml(reward.label)}</div>
      <div class="nd-dl-btns">
        ${st.claimedToday
          ? '<button type="button" class="btn-sub" data-daily-open="1">📜 Ver contratos diarios</button>'
          : `<button type="button" class="btn-gold" data-daily-claim="1" ${pending ? 'disabled' : ''}>${pending ? 'Reclamando…' : `🎁 Reclamar Día ${curDay}`}</button>
             <button type="button" class="btn-sub" data-daily-open="1">📜 Contratos</button>`}
      </div>
    `;
  }

  updateInfobar(s, fps) {
    if (!this.infobarEl) return;
    const elapsedHr = Math.max(1 / 120, (Date.now() - (s.sessionStartedAt || Date.now())) / 3600000);
    const zenPerHr = Math.round((s.zenSessionEarned || 0) / elapsedHr);
    const clock = new Date().toTimeString().slice(0, 5);
    const online = !!(s.onlineMode && s.net?.connected);
    const netTag = online ? `🟢 Online (${s.net.onlineCount || 1})` : '⚪ Local';
    const ping = online && s.pingMs > 0 ? Math.round(s.pingMs) : 0;
    const pingCls = ping > 250 ? 'nd-bad' : ping > 120 ? 'nd-warn' : 'nd-good';
    const fpsClean = Math.max(15, Math.min(240, Math.round(fps || 60)));
    const zName = ZONES[s.zoneId]?.name || s.zoneId;
    const sig = `${netTag}|${ping}|${fpsClean}|${zenPerHr}|${clock}|${zName}`;
    if (sig !== this._lastInfobarSig) {
      this._lastInfobarSig = sig;
      this.infobarEl.innerHTML =
        `<span>${escapeHtml(netTag)}</span>` +
        (ping ? `<span class="nd-sep">•</span><span class="${pingCls}">📶 <b>${ping}</b>ms</span>` : '') +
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
