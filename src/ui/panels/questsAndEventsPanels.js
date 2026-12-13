// Quests, Daily Ritual & Dungeon/Event/Mythic+/Abyss Finder Panels
import {
  ZONES,
  QUESTS,
  REPUTATIONS,
  MYTHIC_AFFIXES,
  getMythicAffixesForLevel,
  MYTHIC_RATING_MILESTONES,
  PREY_CONTRACTS,
  getActiveSeasonalEvent,
  getRepTier,
  getActiveLegacyReturnEvent,
  getLegacyReturnXpBonus,
  LEGACY_RETURN_COSMETIC,
  ABYSS_MAX_TIER,
  ABYSS_LOOT_MAX_PLUS,
  ABYSS_TIERS,
  COMPANION_ROLES
} from '../../data/world.js';
import { LORE_ENTRIES } from '../../data/lore.js';
import { RARITIES, JEWEL_INFO, REP_REWARDS, ACHIEVEMENTS } from '../../data/items.js';
import {
  getActiveSeasonInfo,
  MAX_PRESTIGE_RESETS,
  getDailyCycleKey,
  VAULT_TRACKS,
  VAULT_MAX_PLUS,
  MAX_MYTHIC_LEVEL,
  MAX_MYTHIC_LOOT_LEVEL,
  LEGACY_KILLS_PER_RUN,
  SEAL_TIERS
} from '../../../shared/rules.js';
import { svgIcon } from '../icons.js';
import { landscape } from '../art.js';
import { escapeHtml } from '../../../shared/escape.js';
import {
  DAILY_LOGIN_REWARDS,
  DAILY_CONTRACT_KINDS,
  msUntilDailyReset,
  getRestedCap,
  getDailyBonusReward,
  getContractReward
} from '../../../shared/daily.js';

export const questsAndEventsPanelMethods = {
  renderQuests() {
    const s = this.state;
    const allActive = Object.keys(s.activeQuests).filter(id => QUESTS[id]);
    const allAvail = Object.keys(QUESTS).filter(id => s.isQuestAvailable(id));
    const completed = Object.keys(s.completedQuests).filter(id => QUESTS[id]);
    const unlockedCount = ACHIEVEMENTS.filter(a => s.achievements?.[a.id]).length;
    const loreCount = Object.keys(s.discoveredLore || {}).length;
    const totalLore = Object.keys(LORE_ENTRIES).length;

    const vault = s.ensureLocalVault ? s.ensureLocalVault() : (s.vault || { cycleKey: '', progress: { hunt: 0, boss: 0, events: 0 }, claimed: false, options: [] });
    const vaultUnlocked = (vault.options || []).filter(Boolean).length;
    const vaultBadge = !vault.claimed && vaultUnlocked > 0 ? ` (${vaultUnlocked} lista${vaultUnlocked === 1 ? '' : 's'})` : (vault.claimed ? ' ✓' : '');
    const dailyClaimables = s.getDailyClaimableCount ? s.getDailyClaimableCount() : 0;

    const filterFn = id => {
      const q = QUESTS[id];
      if (!q) return false;
      if (this.questFilter === 'campaign') return !!q.campaign;
      if (this.questFilter === 'zone') return q.zone === s.zoneId;
      return true;
    };
    const active = allActive.filter(filterFn);
    const available = allAvail.filter(filterFn).sort((a, b) => (QUESTS[b].campaign ? 1 : 0) - (QUESTS[a].campaign ? 1 : 0) || (QUESTS[a].reqLv - QUESTS[b].reqLv));

    const findNpcName = giverId => {
      for (const z of Object.values(ZONES)) {
        const hit = (z.npcs || []).find(n => n.id === giverId);
        if (hit) return hit.name;
      }
      return 'Guía del Reino';
    };

    const questCard = (qId, status) => {
      const q = QUESTS[qId];
      const aq = s.activeQuests[qId];
      const ready = status === 'active' && s.isQuestReady(qId);
      const accepting = this.pendingQuestIds.has(qId);
      const completing = this.pendingCompleteQuestIds.has(qId);
      const r = q.rewards;
      const actTag = q.campaign ? `<span class="q-act-pill">${q.act || 'CAMPAÑA'}</span>` : '';
      return `
        <div class="q-card ${ready ? 'ready' : ''} ${q.campaign ? 'campaign' : ''}">
          <div class="qc-top">
            <b>${actTag}${ready ? '✓ ' : status === 'available' ? '! ' : ''}${q.title}</b>
            <span class="qc-zone">${ZONES[q.zone]?.name || q.zone} (Niv.${q.reqLv}+) • ${findNpcName(q.giver)}</span>
          </div>
          <p class="qc-desc">${q.desc}</p>
          <div class="qc-obj">${q.objective.label} ${aq ? `— <b>${aq.progress}/${q.objective.count}</b>` : ''}</div>
          <div class="qc-rew">Recompensa: <b>${r.xp.toLocaleString()} XP</b> • <b>${r.zen.toLocaleString()} Zen</b> ${r.rep ? `• +${r.rep} Rep` : ''} ${r.item ? `• Objeto ${r.item.slot === 'wings' ? 'ALAS S6' : r.item.rarity.toUpperCase()}` : ''}</div>
          <div class="qc-act">
            ${status === 'available' ? `<button class="btn-gold" data-accept="${qId}" ${accepting ? 'disabled' : ''}>${accepting ? 'Aceptando...' : 'Aceptar Misión'}</button>` : ''}
            ${ready ? `<button class="btn-gold" data-complete="${qId}" ${completing ? 'disabled' : ''}>${completing ? 'Entregando...' : '¡Entregar y Reclamar Recompensa!'}</button>` : ''}
            ${status === 'active' && !ready ? `<button class="btn-sub" data-goto="${q.zone}">Viajar a ${ZONES[q.zone]?.name}</button>` : ''}
          </div>
        </div>
      `;
    };

    const vaultTracksOrder = ['hunt', 'boss', 'events'];
    const vaultTrackColors = { hunt: '#4ade80', boss: '#c084fc', events: '#facc15' };
    const vaultSlotMeta = [
      { idx: 0, trackId: 'hunt', icon: 'sword', label: 'Ranura 1 · Equipo de Caza Activa' },
      { idx: 1, trackId: 'boss', icon: 'gem', label: 'Ranura 2 · Cofre de Joyas de Jefes' },
      { idx: 2, trackId: 'events', icon: 'box', label: 'Ranura 3 · Box of Kundun de Eventos' }
    ];

    const renderVaultHtml = () => `
      <div class="vault-banner">
        <div>
          <div class="vb-title">Bóveda Semanal del Reino (${vault.cycleKey || 'Semana Actual'})</div>
          <div class="vb-sub">Progresa en <b>Caza Activa</b> (sin MU Helper), <b>Mazmorras/Mítica+/Jefes</b> y <b>Misiones/Eventos</b> para desbloquear hasta 3 opciones escaladas a tu <b>dificultad real</b> (tope +${VAULT_MAX_PLUS}) y elegir <b>1 cada semana</b>.</div>
        </div>
        <div class="vb-status ${vault.claimed ? 'claimed' : vaultUnlocked > 0 ? 'ready' : ''}">
          ${vault.claimed ? '✓ Reclamada esta Semana' : vaultUnlocked > 0 ? `★ ${vaultUnlocked}/3 Desbloqueadas` : '0/3 Desbloqueadas'}
        </div>
      </div>

      <div class="vault-tracks">
        ${vaultTracksOrder.map(tId => {
          const tr = VAULT_TRACKS[tId];
          const cur = vault.progress?.[tId] || 0;
          const maxM = tr.milestones[tr.milestones.length - 1];
          const pct = Math.min(100, Math.round((cur / maxM) * 100));
          const col = vaultTrackColors[tId];
          return `
            <div class="vault-track">
              <div class="vt-head">
                <b style="color:${col}">${tr.name}</b>
                <span class="vt-prog">${cur} / ${maxM}</span>
              </div>
              <div class="muted" style="font-size:11.5px">${tr.desc}</div>
              <div class="rep-bar"><div style="width:${pct}%;background:${col}"></div></div>
              <div class="vt-pips">
                ${tr.milestones.map((m, i) => `
                  <span class="vt-pip ${cur >= m ? 'done' : ''}">Rango ${i + 1}: <b>${m}</b></span>
                `).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="sec-label" style="margin-top:12px">Recompensas Semanales — Escaladas a la dificultad completada (elige 1)</div>
      <div class="vault-grid">
        ${vaultSlotMeta.map(meta => {
          const opt = (vault.options || []).find(o => o && o.slotIndex === meta.idx);
          const tr = VAULT_TRACKS[meta.trackId];
          const isClaimedSlot = vault.claimed && vault.claimedSlot === meta.idx;
          if (!opt) {
            return `
              <div class="vault-card locked">
                <div class="vc-head">${svgIcon(meta.icon, 18, '#64748b')} <span>${meta.label}</span></div>
                <div class="vc-title" style="color:#94a3b8">🔒 Ranura Bloqueada</div>
                <div class="muted" style="font-size:11.5px">Alcanza <b>${tr.milestones[0]}</b> en <b>${tr.name}</b> para revelar esta recompensa.</div>
                <div class="vc-foot"><span class="muted">Progreso: ${vault.progress?.[meta.trackId] || 0}/${tr.milestones[0]}</span></div>
              </div>
            `;
          }
          const col = vaultTrackColors[meta.trackId];
          const rarCol = opt.item ? (RARITIES[opt.item.rarity]?.color || col) : col;
          const jList = opt.jewels ? Object.entries(opt.jewels).filter(([, q]) => q > 0).map(([k, q]) => `${q}x ${JEWEL_INFO[k]?.short || k}`).join(' · ') : '';
          const sealList = opt.seals ? Object.entries(opt.seals).filter(([, q]) => q > 0).map(([k, q]) => `${q}× ${SEAL_TIERS[k]?.short || k}`).join(' · ') : '';
          return `
            <div class="vault-card unlocked ${isClaimedSlot ? 'claimed' : ''}" style="border-color:${rarCol}">
              <div class="vc-head">${svgIcon(meta.icon, 18, rarCol)} <span>${meta.label}</span> <span class="vc-tier">Rango ${opt.tier}/3${opt.difficultyLv ? ` · Dif. Nv.${opt.difficultyLv}` : ''}</span></div>
              <div class="vc-title" style="color:${rarCol}">${opt.title}</div>
              <div class="vc-sub">${opt.subtitle || ''}</div>
              ${jList ? `<div class="vc-meta">✦ Joyas: <b>${jList}</b></div>` : ''}
              ${sealList ? `<div class="vc-meta">🛡 Sellos: <b>${sealList}</b></div>` : ''}
              ${opt.zen ? `<div class="vc-meta">🪙 Bonus: <b>+${opt.zen.toLocaleString()} Zen</b></div>` : ''}
              <div class="vc-foot">
                ${vault.claimed
                  ? `<button class="btn-sub" disabled>${isClaimedSlot ? '✓ Reclamada esta Semana' : 'Bóveda ya reclamada'}</button>`
                  : `<button class="btn-gold" data-claimvault="${meta.idx}">Reclamar Esta Recompensa</button>`}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    this.bodyEl.innerHTML = `
      <div class="tab-strip">
        <button class="tab-btn ${this.questTab === 'quests' ? 'active' : ''}" data-qt="quests">Misiones (${allActive.length} activas / ${allAvail.length} disp.)</button>
        <button class="tab-btn ${this.questTab === 'daily' ? 'active' : ''} ${dailyClaimables > 0 ? 'vault-ready-tab' : ''}" data-qt="daily">📅 Diario${dailyClaimables > 0 ? ` (${dailyClaimables})` : ''}</button>
        <button class="tab-btn ${this.questTab === 'vault' ? 'active' : ''} ${!vault.claimed && vaultUnlocked > 0 ? 'vault-ready-tab' : ''}" data-qt="vault">Bóveda Semanal${vaultBadge}</button>
        <button class="tab-btn ${this.questTab === 'rep' ? 'active' : ''}" data-qt="rep">Reputaciones</button>
        <button class="tab-btn ${this.questTab === 'achievements' ? 'active' : ''}" data-qt="achievements">Logros (${unlockedCount}/${ACHIEVEMENTS.length})</button>
        <button class="tab-btn" id="btnJumpLoreTab">📜 Códice de Lore (${loreCount}/${totalLore}) [J]</button>
      </div>
      ${this.feedbackMsg ? `<div class="feedback-bar">${escapeHtml(this.feedbackMsg)}</div>` : ''}
      ${this.questTab === 'daily' ? this.renderDailyHtml() : this.questTab === 'quests' ? `
        <div class="ah-filters" style="margin-bottom:10px">
          <button class="pill-btn ${this.questFilter === 'all' ? 'active' : ''}" data-qf="all">Todas (${allActive.length + allAvail.length})</button>
          <button class="pill-btn ${this.questFilter === 'campaign' ? 'active' : ''}" data-qf="campaign">★ Campaña Principal (Actos I–VII)</button>
          <button class="pill-btn ${this.questFilter === 'zone' ? 'active' : ''}" data-qf="zone">Zona Actual (${ZONES[s.zoneId]?.name || ''})</button>
        </div>
        <div class="q-list">
          ${active.length ? `<div class="sec-label">Activas (${active.length})</div>${active.map(id => questCard(id, 'active')).join('')}` : ''}
          ${available.length ? `<div class="sec-label" ${active.length ? 'style="margin-top:8px"' : ''}>Disponibles (${available.length})</div>${available.map(id => questCard(id, 'available')).join('')}` : ''}
          ${(!active.length && !available.length) ? '<div class="empty-tip">No hay misiones en este filtro. Cambia a "Todas" o viaja a otro reino en el Atlas [M].</div>' : ''}
          ${completed.length ? `<div class="sec-label" style="margin-top:8px">Completadas (${completed.length}/${Object.keys(QUESTS).length})</div><div class="muted">${completed.map(id => QUESTS[id]?.title).join(' • ')}</div>` : ''}
        </div>
      ` : this.questTab === 'vault' ? renderVaultHtml() : this.questTab === 'rep' ? `
        <div class="rep-list">
          ${Object.values(REPUTATIONS).map(rep => {
            const pts = s.reputations[rep.id] || 0;
            const { current, next } = getRepTier(pts);
            const pct = next ? Math.min(100, ((pts - current.min) / (next.min - current.min)) * 100) : 100;
            return `
              <div class="rep-card">
                <div class="rc-top"><b style="color:${rep.color}">${rep.name}</b><span class="rep-tier">${current.name} (${pts}${next ? '/' + next.min : ' MAX'})</span></div>
                <div class="muted">${rep.desc}</div>
                <div class="rep-bar"><div style="width:${pct}%;background:${rep.color}"></div></div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="sec-label" style="margin-top:14px">Intendente de Reputación — Recompensas Exclusivas (Tu Zen: ${s.zen.toLocaleString()})</div>
        <div class="qm-grid">
          ${REP_REWARDS.map(rew => {
            const rep = REPUTATIONS[rew.repId];
            const pts = s.reputations[rew.repId] || 0;
            const unlocked = pts >= rew.reqPts;
            const canBuy = unlocked && s.zen >= rew.cost;
            return `
              <div class="qm-card ${unlocked ? 'unlocked' : 'locked'}">
                <div>
                  <div class="rc-top">
                    <b style="color:${unlocked ? '#fde68a' : '#94a3b8'}">${rew.name}</b>
                    <span class="rep-tier" style="color:${rep?.color || '#cbd5e1'}">${rew.reqTier}</span>
                  </div>
                  <div class="muted">${rep?.name || rew.repId} (${pts}/${rew.reqPts} pts)</div>
                  <div style="font-size:12px;color:#dfd5c2;margin-top:4px">${rew.desc}</div>
                </div>
                <div class="sc-foot">
                  <span class="ah-price">${rew.cost.toLocaleString()} Zen</span>
                  <button class="${canBuy ? 'btn-gold' : 'btn-sub'}" data-buyrep="${rew.id}" ${unlocked ? '' : 'disabled'}>
                    ${unlocked ? 'Comprar' : `Req. ${rew.reqTier}`}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="df-intro">Completa hazañas del continente de <b>MU Online Season 6</b> para ganar Zen, Joyas y <b>Títulos Equipables</b> visibles sobre tu héroe y en el chat del reino.</div>
        <div class="ach-grid">
          ${ACHIEVEMENTS.map(a => {
            const done = !!s.achievements?.[a.id];
            const equipped = s.heroTitle === a.title;
            const jTxt = a.rewardJewels ? Object.entries(a.rewardJewels).map(([k, v]) => `${v}x ${JEWEL_INFO[k]?.short || k}`).join(', ') : '';
            return `
              <div class="ach-card ${done ? 'done' : ''}">
                <div>
                  <div class="ach-head">
                    <b style="color:${done ? '#fde047' : '#cbd5e1'}">${done ? '' : '🔒 '}${a.name}</b>
                    <span class="ach-title-pill">&lt;${a.title}&gt;</span>
                  </div>
                  <div class="muted" style="margin-top:4px">${a.desc}</div>
                </div>
                <div class="sc-foot">
                  <span style="font-size:11.5px;color:#93c5fd">+${a.rewardZen} Zen${jTxt ? ` • ${jTxt}` : ''}</span>
                  ${done
                    ? `<button class="${equipped ? 'btn-sub' : 'btn-gold'}" data-equiptitle="${equipped ? '' : a.title}">${equipped ? '✓ Título Activo' : 'Equipar Título'}</button>`
                    : `<span class="muted">Bloqueado</span>`}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;

    this.bodyEl.querySelectorAll('[data-qt]').forEach(b => b.addEventListener('click', () => { this.questTab = b.dataset.qt; this.feedbackMsg = ''; this.render(); }));
    this.bodyEl.querySelectorAll('[data-qf]').forEach(b => b.addEventListener('click', () => { this.questFilter = b.dataset.qf; this.render(); }));
    this.bodyEl.querySelector('#btnJumpLoreTab')?.addEventListener('click', () => { this.activePanel = 'lore'; this.render(); });
    this.bodyEl.querySelectorAll('[data-accept]').forEach(b => b.addEventListener('click', () => {
      const qId = b.dataset.accept;
      if (!qId || this.pendingQuestIds.has(qId)) return;
      const title = QUESTS[qId]?.title || qId;
      if (s.acceptQuest(qId)) {
        if (s.onlineMode && s.net) {
          this.pendingQuestIds.add(qId);
          this.feedbackMsg = `Aceptando misión [${title}]...`;
        } else {
          this.feedbackMsg = `Misión aceptada: [${title}]`;
        }
      } else {
        this.feedbackMsg = s.onlineMode ? 'Sin conexión con el servidor para aceptar la misión.' : 'Esta misión ya no está disponible.';
      }
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-complete]').forEach(b => b.addEventListener('click', () => {
      const qId = b.dataset.complete;
      if (!qId || this.pendingCompleteQuestIds.has(qId)) return;
      const title = QUESTS[qId]?.title || qId;
      if (s.completeQuest(qId)) {
        if (s.onlineMode && s.net) {
          this.pendingCompleteQuestIds.add(qId);
          this.feedbackMsg = `Entregando misión [${title}]...`;
        } else {
          this.feedbackMsg = `¡Completaste [${title}] y reclamaste tus recompensas!`;
        }
      }
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => { s.enterZone(b.dataset.goto); this.close(); }));
    this.bodyEl.querySelectorAll('[data-claimvault]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.claimVaultReward(Number(b.dataset.claimvault)).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-buyrep]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.buyRepReward(b.dataset.buyrep).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-equiptitle]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.equipTitle(b.dataset.equiptitle).msg;
      this.render();
    }));
    this.bodyEl.querySelector('#btnClaimDailyLogin')?.addEventListener('click', () => {
      this.feedbackMsg = s.claimDailyLogin().msg;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-claimdaily]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.claimDailyContract(Number(b.dataset.claimdaily)).msg;
      this.render();
    }));
    this.bodyEl.querySelector('#btnClaimDailyBonus')?.addEventListener('click', () => {
      this.feedbackMsg = s.claimDailyBonus().msg;
      this.render();
    });
  },

  renderDailyHtml() {
    const s = this.state;
    const daily = s.ensureDaily();
    const st = s.getDailyLoginStatus();
    const login = daily.login;
    const list = daily.contracts.list || [];
    const resetMs = msUntilDailyReset();
    const hh = Math.floor(resetMs / 3600000);
    const mm = Math.floor((resetMs % 3600000) / 60000);
    const restedCap = getRestedCap(s.level);
    const restedPct = restedCap > 0 ? Math.min(100, (daily.rested.pool / restedCap) * 100) : 0;
    const jewelTxt = j => j ? Object.entries(j).map(([k, v]) => `${v}× ${JEWEL_INFO[k]?.short || k}`).join(', ') : '';
    const rewardTxt = r => [
      r.zen ? `🪙 ${r.zen.toLocaleString()} Zen` : '',
      r.xp ? `✦ ${r.xp.toLocaleString()} XP` : '',
      r.traderCoins ? `🎟 ${r.traderCoins} Cupones` : '',
      r.pots ? `🧪 ${r.pots} Pociones` : '',
      r.jewels ? `💎 ${jewelTxt(r.jewels)}` : '',
      r.boxTier ? `📦 Caja Kundun +${r.boxTier}` : ''
    ].filter(Boolean).join(' · ');

    // Highlighted day in the calendar = day already claimed today, or the next claimable day.
    const curDay = st.claimedToday ? login.day : st.nextDay;
    const calendar = DAILY_LOGIN_REWARDS.map(rw => {
      let cls = 'future';
      if (st.claimedToday ? rw.day <= curDay : rw.day < curDay) cls = 'done';
      else if (rw.day === curDay && st.canClaim) cls = 'today';
      return `
        <div class="dl-day ${cls} ${rw.big ? 'big' : ''}" title="${escapeHtml(rw.label)}">
          <div class="dl-num">Día ${rw.day}</div>
          <div class="dl-ico">${rw.icon}</div>
          <div class="dl-lbl">${escapeHtml(rw.label)}</div>
          ${cls === 'done' ? '<div class="dl-check">✓</div>' : ''}
        </div>`;
    }).join('');

    const allClaimed = list.length === 3 && list.every(c => c.claimed);
    const doneCount = list.filter(c => c.claimed).length;
    const bonus = getDailyBonusReward(s.level);
    const cards = list.map((c, i) => {
      const kind = DAILY_CONTRACT_KINDS[c.kind] || { icon: '📜', name: 'Contrato' };
      const pct = Math.min(100, (c.progress / Math.max(1, c.goal)) * 100);
      const ready = !c.claimed && c.progress >= c.goal;
      return `
        <div class="dc-card ${c.claimed ? 'claimed' : ready ? 'ready' : ''}">
          <div class="dc-head"><span class="dc-ico">${kind.icon}</span><b>${escapeHtml(kind.name)}</b></div>
          <div class="dc-label">${escapeHtml(c.label || '')}</div>
          <div class="dc-bar"><div style="width:${pct}%"></div><span>${c.progress}/${c.goal}</span></div>
          <div class="dc-reward">${rewardTxt(getContractReward(c, s.level))}</div>
          ${c.claimed
            ? '<button class="btn-sub" disabled>✓ Entregado</button>'
            : `<button class="${ready ? 'btn-gold' : 'btn-sub'}" data-claimdaily="${i}" ${ready ? '' : 'disabled'}>${ready ? '📜 Entregar Contrato' : 'En progreso…'}</button>`}
        </div>`;
    }).join('');

    return `
      <div class="daily-wrap">
        <div class="daily-head">
          <div>
            <div class="daily-title">📅 Calendario de Conexión</div>
            <div class="muted">Conéctate cada día: el <b>Día 7</b> abre el <b style="color:#facc15">Cofre Semanal</b>. Si faltas un día la racha vuelve al Día 1.</div>
          </div>
          <div class="daily-stats">
            <span>🔥 Racha: <b>${login.streakLen || 0}</b></span>
            <span>🏅 Mejor: <b>${login.best || 0}</b></span>
            <span>📆 Total: <b>${login.total || 0}</b></span>
            <span>⏳ Reinicio: <b>${hh}h ${String(mm).padStart(2, '0')}m</b></span>
          </div>
        </div>
        ${st.streakBroken ? '<div class="daily-warn">Tu racha se interrumpió: vuelves a empezar en el Día 1. ¡No faltes mañana!</div>' : ''}
        <div class="dl-grid">${calendar}</div>
        <div class="daily-cta">
          ${st.canClaim
            ? `<button class="btn-gold" id="btnClaimDailyLogin">🎁 Reclamar Día ${st.nextDay}/7</button>`
            : '<button class="btn-sub" disabled>✓ Recompensa de hoy reclamada — vuelve mañana</button>'}
        </div>

        <div class="sec-label" style="margin-top:14px">📜 Contratos Diarios del Reino (${doneCount}/3) — se renuevan cada día</div>
        <div class="dc-grid">${cards}</div>
        <div class="dc-bonus ${allClaimed && !daily.contracts.bonusClaimed ? 'ready' : ''}">
          <div>
            <b>🏆 Cofre Diario</b> <span class="muted">— entrega los 3 contratos</span>
            <div class="dc-reward">${rewardTxt(bonus)}</div>
          </div>
          ${daily.contracts.bonusClaimed
            ? '<button class="btn-sub" disabled>✓ Abierto hoy</button>'
            : `<button class="${allClaimed ? 'btn-gold' : 'btn-sub'}" id="btnClaimDailyBonus" ${allClaimed ? '' : 'disabled'}>${allClaimed ? '🏆 Abrir Cofre Diario' : `${doneCount}/3 contratos`}</button>`}
        </div>

        <div class="sec-label" style="margin-top:14px">💤 XP Descansada</div>
        <div class="rested-box">
          ${restedCap > 0 ? `
            <div class="rested-bar"><div style="width:${restedPct}%"></div><span>${daily.rested.pool.toLocaleString()} / ${restedCap.toLocaleString()} XP</span></div>
            <div class="muted">Mientras estás desconectado acumulas <b>+4% del nivel por hora</b> (máx. 150%). La caza activa da <b>XP doble</b> hasta agotarla. El MU Helper no la consume.</div>
          ` : '<div class="muted">Nivel máximo alcanzado: la XP Descansada ya no aplica. ¡Sigue con Master Level!</div>'}
        </div>
      </div>`;
  },

  renderDungeonFinder() {
    const s = this.state;
    const seasonal = s.seasonalEvent || getActiveSeasonalEvent();
    const cw = s.crywolfEvent;
    const cwBlessed = s.isCrywolfBlessingActive ? s.isCrywolfBlessingActive() : false;
    const cwStatus = cw?.active
      ? `🔥 EN CURSO en Crywolf — Oleada ${cw.wave || 1}/3 (${cw.remain || 0}s) • Altares vivos: ${(cw.altars || []).filter(a => a.hp > 0).length}/2`
      : cwBlessed
        ? `✦ Bendición de Crywolf ACTIVA (+10% Chaos Machine, +10% Drop Joyas, -15% HP enemigos mundo abierto)`
        : 'Evento cooperativo en la Fortaleza de Crywolf (escala de 1 a 5+ defensores).';

    const ds = s.devilSquareEvent;
    const dsStatus = ds?.active
      ? `🔥 ACTIVO en Devil Square — Oleada ${ds.wave}/${ds.maxWaves || 4} • ${ds.score || 0} pts (${ds.remain || 0}s rest.)`
      : ds?.lastResult
        ? `Último resultado: Rango ${ds.lastResult.rank} (${(ds.lastResult.score || 0).toLocaleString()} pts) • Listo para iniciar`
        : '4 oleadas cronometradas en la Plaza Oficial de Devil Square con puntuación y Rango S/A/B/C.';

    const cc = s.chaosCastleEvent;
    const ccStatus = cc?.active
      ? `🔥 ACTIVO en Chaos Castle — Fase ${cc.phase}/${cc.maxPhases || 3} • Radio seguro: ${cc.safeRadius || 28}m (${cc.remain || 0}s)`
      : cc?.lastResult
        ? `Último Chaos Castle: ${cc.lastResult.victory ? '¡VICTORIA!' : 'Finalizado'} (Fase ${cc.lastResult.phase}/3)`
        : 'Fortaleza flotante con suelo colapsante (28m → 20m → 13m). ¡Ancient + Seed Sphere garantizados!';

    const it = s.illusionTempleEvent;
    const itStatus = it?.active
      ? `🔥 ACTIVO en Illusion Temple — Fase ${it.phase}/${it.maxPhases || 3} • Reliquias: ${it.relicsSecured || 0}/3 (${it.remain || 0}s)`
      : it?.lastResult
        ? `Último Illusion Temple: ${it.lastResult.victory ? '¡VICTORIA!' : 'Finalizado'} (${it.lastResult.relicsSecured || 0}/3 Reliquias)`
        : 'Templo Sagrado de Miragen: recupera las 3 Reliquias y derrota al Guardián de la Reliquia.';

    const dg = s.doppelgangerEvent;
    const dgStatus = dg?.active
      ? `🔥 ACTIVO en Doppelganger — Oleada ${dg.wave}/${dg.maxWaves || 3} • ${dg.score || 0} pts (${dg.remain || 0}s)`
      : dg?.lastResult
        ? `Último Doppelganger: ${dg.lastResult.victory ? '¡VICTORIA!' : 'Finalizado'} (Oleada ${dg.lastResult.wave}/3 · ${(dg.lastResult.score || 0).toLocaleString()} pts)`
        : 'Defiende la brecha dimensional contra 3 oleadas de Slaughterers y derrota a Ice Walker.';

    const ig = s.imperialGuardianEvent;
    const igStatus = ig?.active
      ? `🔥 ACTIVO en Fortaleza Imperial — Sector ${ig.stage}/${ig.maxStages || 3} • ${ig.score || 0} pts (${ig.remain || 0}s)`
      : ig?.lastResult
        ? `Última Fortaleza Imperial: ${ig.lastResult.victory ? '¡VICTORIA!' : 'Finalizado'} (Sector ${ig.lastResult.stage}/3 · ${(ig.lastResult.score || 0).toLocaleString()} pts)`
        : 'Asalta los 3 bastiones de Gaion Kharein (Destler → Jerint → Emperador Gaion).';

    const sg = s.siegeState;
    const sealAl = sg?.sealProgress?.alliance ?? 0;
    const sealLg = sg?.sealProgress?.legion ?? 0;
    const siegeLine = sg
      ? `Switches req.: ${sg.requiredSwitches || 1} • Sello Real: Luz ${sealAl}% / Legión ${sealLg}%${sg.sealUnlockedBy ? ` (Desbloq. ${sg.sealUnlockedBy === 'alliance' ? 'Alianza' : 'Legión'})` : ''}`
      : 'Escala automáticamente: 1 Switch si hay < 4 jugadores, 2 Switches en asedio completo.';

    const maxKeyLv = s.isAdmin ? MAX_MYTHIC_LEVEL : Math.max(2, Math.min(MAX_MYTHIC_LEVEL, Number(s.keystone?.level) || 2));
    if (this.mythicLevelSel > maxKeyLv) this.mythicLevelSel = maxKeyLv;
    const previewLv = this.mythicLevelSel >= 2 ? this.mythicLevelSel : (s.keystone?.level || 2);
    const tieredAffixes = getMythicAffixesForLevel(previewLv);
    const tierDesc = previewLv <= 3
      ? `+${previewLv} Iniciación (Bendición del Iniciado · -5s/muerte)`
      : previewLv <= 6
        ? `+${previewLv} Intermedio (1 Afijo semanal · -5s/muerte)`
        : previewLv <= 9
          ? `+${previewLv} Avanzado (2 Afijos semanales · -15s/muerte)`
          : previewLv === MAX_MYTHIC_LOOT_LEVEL
            ? `+10 Maestría (3 Afijos + Portal · tope de botín · -15s/muerte)`
            : `+${previewLv} Prestigio (Escalera infinita · botín tope +${MAX_MYTHIC_LOOT_LEVEL} · -15s/muerte)`;
    const mRating = Math.max(0, Number(s.keystone?.rating) || 0);
    const mScores = s.keystone?.scores || {};
    const mPortals = s.keystone?.portals || {};
    const mMilestones = s.keystone?.claimedMilestones || {};
    const activeRuns = s.mythicState?.activeRuns || {};

    const instances = [
      {
        id: 'devilsquare', tag: 'EVENTO CLÁSICO MU · 4 OLEADAS', color: '#f97316',
        title: 'Devil Square (Mapa Oficial)',
        boss: '4 Oleadas de Hordas Oscuras + Señor de Devil Square',
        mech: 'Supera 4 oleadas en la arena dedicada de Devil Square antes de que se agote el tiempo. Cada baja suma puntos para Rango S.',
        loot: 'XP masiva, Joyas Bless/Soul/Chaos, Box of Kundun +2/+3, Seed Spheres, Cupones y Bóveda.',
        status: dsStatus,
        btnLabel: ds?.active ? 'Unirse a Devil Square' : 'Entrar e Iniciar Devil Square',
        specialAction: 'devilsquare'
      },
      {
        id: 'chaoscastle', tag: 'ARENA COLAPSANTE MU · ANCIENT', color: '#c084fc',
        title: 'Chaos Castle (Fortaleza del Caos)',
        boss: '3 Fases de Guardias y Campeones del Caos',
        mech: 'El radio seguro se reduce en 3 fases (28m → 20m → 13m) sobre la plataforma flotante oficial. ¡Sobrevive dentro del anillo!',
        loot: 'Pieza de Conjunto Ancient GARANTIZADA + Seed Sphere elemental + Joyas + Cupones.',
        status: ccStatus,
        btnLabel: cc?.active ? 'Entrar al Chaos Castle' : 'Entrar e Iniciar Chaos Castle',
        specialAction: 'chaoscastle'
      },
      {
        id: 'illusiontemple', tag: 'EVENTO CLÁSICO MU · 3 RELIQUIAS', color: '#38bdf8',
        title: 'Illusion Temple (Reliquias Sagradas)',
        boss: 'Espíritus de la Ilusión + Guardián de la Reliquia (3 Fases)',
        mech: 'Purga 3 oleadas arcanas en el mapa oficial de Illusion Temple para asegurar las Reliquias de Miragen y vencer al Guardián.',
        loot: 'Box of Kundun +4, Joyas Bless/Soul/Chaos/Harmony, Seed Sphere, Cupones y Bóveda.',
        status: itStatus,
        btnLabel: it?.active ? 'Unirse a Illusion Temple' : 'Entrar e Iniciar Illusion Temple',
        specialAction: 'illusiontemple'
      },
      {
        id: 'doppelganger', tag: 'EVENTO S6 · BRECHA DIMENSIONAL', color: '#38bdf8',
        title: 'Doppelganger (Double Goer)',
        boss: '3 Oleadas (Slaughterers, Furious) + Ice Walker',
        mech: 'Defiende el portal dimensional contra 3 oleadas cada vez más feroces hasta abatir a Ice Walker antes de que venza el reloj.',
        loot: 'Box of Kundun +4, Joyas Creation/Guardian/Bless/Soul, Cupones y Bóveda.',
        status: dgStatus,
        btnLabel: dg?.active ? 'Unirse a Doppelganger' : 'Entrar e Iniciar Doppelganger',
        specialAction: 'doppelganger'
      },
      {
        id: 'imperialguardian', tag: 'EVENTO S6 · FORTALEZA DE GAION', color: '#f59e0b',
        title: 'Imperial Guardian (Fortaleza Imperial)',
        boss: '3 Sectores: Destler → Jerint → Emperador Gaion Kharein',
        mech: 'Asalta la Fortaleza Imperial a través de sus tres bastiones custodiados por Raymond, Ercanne, Kato y Galia hasta el trono de Gaion.',
        loot: 'Box of Kundun +5, Seed Sphere, Sello de Gaion (Abalorio), Joyas Creation/Guardian/Harmony y +2 Bóveda.',
        status: igStatus,
        btnLabel: ig?.active ? 'Unirse a Fortaleza Imperial' : 'Entrar e Iniciar Fortaleza Imperial',
        specialAction: 'imperialguardian'
      },
      {
        id: 'crywolf', tag: 'DEFENSA COOPERATIVA · MAPA OFICIAL', color: '#38bdf8',
        title: 'Defensa de Crywolf (Fortaleza)',
        boss: '3 Oleadas (Balram, Dark Elf) + General Balgass',
        mech: 'Defiende los 2 Altares del Lobo en la Fortaleza de Crywolf. Victoria otorga 30 min de Bendición (+10% Chaos Machine, +10% Joyas y -15% HP enemigos).',
        loot: 'Joyas Bless/Soul/Chaos/Harmony, Box of Kundun +2/+3, Emblema de Balgass y Bendición Global.',
        status: cwStatus,
        btnLabel: 'Viajar a Crywolf (Altares)',
        isCrywolf: true
      },
      {
        id: 'loren_pvp', tag: 'ASEDIO · CASTLE SIEGE PvP', color: '#f59e0b',
        boss: 'Alianza de la Luz vs Legión de Kundun (Switch → Sello Real)',
        mech: 'Captura Switch Norte y Switch Sur (o solo 1 si hay < 4 jugadores) para desbloquear el Altar del Sello Real (0→100%). Recompensa Méritos por rol.',
        loot: 'Puntos de Honor, Zen por Mérito de Rol, Cupones y Equipo PvP Épico.',
        status: siegeLine
      },
      {
        id: 'duelarena', tag: 'ARENA PvP 1v1 · CLIENTE S6', color: '#f43f5e',
        title: 'Arena de Duelo PvP (Vulcanus)',
        boss: 'Combates 1v1 en el Coliseo Oficial de Duelos',
        mech: 'Arena oficial de MU Season 6 para poner a prueba builds, combos, escudos SD y reflejos en duelos directos.',
        loot: 'Honor PvP, gloria de duelo y entrenamiento de combate sin penalización.',
        btnLabel: 'Entrar a Arena de Duelo'
      },
      {
        id: 'bloodcastle', tag: 'MAZMORRA · MÍTICA+ COMPATIBLE', color: '#ef4444',
        boss: 'Puerta de Cristal & Guardián del Puente (2 Fases)',
        mech: '¡Destruye primero la Puerta de Cristal para romper el escudo -50% del Ángel Caído! Esquiva Pilares de Sangre e interrumpe con [4].',
        loot: 'Equipo Épico/380, Box of Kundun, Joyas, Seed Spheres, Puntuación M+ y Portal (+10).',
        mythicReady: true
      },
      {
        id: 'kalima', tag: 'BANDA / RAID · MÍTICA+ COMPATIBLE', color: '#a855f7',
        boss: 'Lord of Kundun (3 Fases + Regeneración Oscura)',
        mech: 'Esquiva Meteoro del Abismo y Nova de Sombras. ¡Aplica Aturdir o Debilitar para frenar su regeneración pasiva e interrumpe [4]!',
        loot: 'Conjuntos Ancient, Anillo Legendario, Joyas Harmony, Seed Spheres y Puntuación M+.',
        mythicReady: true
      },
      {
        id: 'kanturu_core', tag: 'BANDA OFICIAL MAYA · MÍTICA+ COMPATIBLE', color: '#22d3ee',
        title: 'Torre de Refinería (Núcleo de Maya)',
        boss: '2× Manos de Maya + Nightmare (Modelo 3D Oficial · 3 Fases)',
        mech: 'Arena oficial de Maya y Nightmare (World 40): derriba las Manos de Maya, esquiva Láseres de Refinería e interrumpe el Pulso de Maya [4].',
        loot: 'Núcleo de Pesadilla (Abalorio), Joyas de Armonía, Equipo 380, Seed Spheres y Puntuación M+.',
        mythicReady: true
      },
      {
        id: 'refuge', tag: 'SANTUARIO 3ª CLASE · MÍTICA+ COMPATIBLE', color: '#c084fc',
        title: 'Refugio de Balgass (3ª Evolución)',
        boss: 'Dark Elf del Refugio (Jefe Oficial · 3 Fases)',
        mech: 'Santuario tras Barracks of Balgass (World 43): esquiva las Lluvias de Sombras e interrumpe [4] el Pacto Oscuro.',
        loot: 'Equipo Master/380, Joyas Harmony/Guardian, Master XP masiva y Puntuación M+.',
        mythicReady: true
      },
      {
        id: 'landoftrials', tag: 'BANDA ENDGAME · MÍTICA+ COMPATIBLE', color: '#f59e0b',
        boss: 'Erohim, Señor de Land of Trials (3 Fases)',
        mech: 'Cámara secreta tras las murallas de Loren. Esquiva el Juicio de Erohim e interrumpe [4] su Escudo del Guardián.',
        loot: 'Conjuntos Ancient, Joyas de Guardian, Corona de Erohim (Abalorio) y Puntuación M+.',
        mythicReady: true
      },
      {
        id: 'swamp', tag: 'BANDA ENDGAME · MÍTICA+ COMPATIBLE', color: '#2dd4bf',
        boss: 'Medusa, Emperatriz del Pantano (3 Fases)',
        mech: 'Swamp of Calmness: evade la Ciénaga Venenosa e interrumpe [4] su Mirada Petrificante mortal.',
        loot: 'Equipo Socket & Ancient Endgame, Mirada de Medusa (Abalorio), Seed Spheres y Puntuación M+.',
        mythicReady: true
      },
      {
        id: 'raklion_boss', tag: 'CRIADERO DE SELUPAN · MÍTICA+ COMPATIBLE', color: '#38bdf8',
        title: 'Criadero de Selupan (Hatchery Oficial)',
        boss: 'Selupan de LaCleon — Guarida Oficial (3 Fases)',
        mech: 'Cámara glacial oficial de Selupan (World 59): evade la Tormenta Venenosa de LaCleon e interrumpe [4] su Regeneración Glacial.',
        loot: 'Equipo Socket 400 Endgame (Titan, Brave, Hades, Seraphim), Sello de Selupan, Alas Lv.3 y Puntuación M+.',
        mythicReady: true
      },
      {
        id: 'santavillage', tag: 'EVENTO ESTACIONAL · ALDEA DE SANTA', color: '#ef4444',
        title: 'Aldea de Santa (Santa Village)',
        boss: 'Santa Maldito + Duendes Malditos',
        mech: 'Aldea nevada oficial de MU S6 (World 63): derrota a Santa Maldito y sus Duendes para conseguir regalos navideños exclusivos.',
        loot: 'Regalo de Santa Maldito (Abalorio), Joyas Bless/Soul/Chaos y Cupones del Viajero.',
        btnLabel: 'Viajar a Aldea de Santa'
      },
      {
        id: 'silentmap', tag: 'ZONA CUSTOM LOUIS S6 · JEFE ÉPICO', color: '#a855f7',
        title: 'Mapa del Silencio (Silent Map)',
        boss: 'Anubisath, Coloso del Silencio + Dinofols y Asesinos Carmesí',
        mech: 'Planicie astral (World 41) poblada con los monstruos custom del Cliente Louis S6. ¡Anubisath desencadena tormentas arcanas!',
        loot: 'Ojo de Anubisath (Abalorio), Equipo Socket/380, Joyas Creation/Harmony y Master XP.',
        mythicReady: true
      },
      {
        id: 'acheron', tag: 'REINO CUSTOM ENDGAME · MÍTICA+ COMPATIBLE', color: '#facc15',
        title: 'Ciudadela de Acheron (Reino Elemental)',
        boss: 'Rey Gólem de Acheron + Balog del Abismo',
        mech: 'Reino custom World 155 del Cliente Louis S6: vence a los Centinelas de Reliquias, Balog del Abismo y al colosal Rey Gólem.',
        loot: 'Corazón del Rey Gólem (Abalorio), Archangelus Suprema, Seed Spheres, Joyas y Puntuación M+.',
        mythicReady: true
      }
    ];

    const legacyEv = getActiveLegacyReturnEvent();
    const lr = s.legacyReturn || {};
    const lrRuns = lr.weekKey === legacyEv.weekKey ? Math.min(4, Number(lr.runs) || 0) : 0;
    const lrKills = lr.weekKey === legacyEv.weekKey ? (Number(lr.kills) || 0) : 0;
    const lrXpPct = Math.round(getLegacyReturnXpBonus(lrRuns) * 100);
    const lrWeeks = Math.max(0, Number(lr.weeksCompleted) || 0);

    const abProg = s.abyss || { unlockedTier: 1, bestTier: 0, clears: 0, companionRole: 'healer' };
    const maxAbyssTier = s.isAdmin ? ABYSS_MAX_TIER : Math.max(1, Math.min(ABYSS_MAX_TIER, Number(abProg.unlockedTier) || 1));
    if (!this.abyssTierSel || this.abyssTierSel > maxAbyssTier) this.abyssTierSel = maxAbyssTier;
    const selAbyssDef = ABYSS_TIERS[this.abyssTierSel - 1] || ABYSS_TIERS[0];
    const selCompRole = COMPANION_ROLES[abProg.companionRole] ? abProg.companionRole : 'healer';
    const abActive = s.abyssRun?.active ? s.abyssRun : null;

    const seasonInfo = getActiveSeasonInfo();
    const todayKey = getDailyCycleKey();
    const dailyLockedIds = s.bossDailyLocks?.dayKey === todayKey ? Object.keys(s.bossDailyLocks.killed || {}) : [];

    this.bodyEl.innerHTML = `
      <div class="seasonal-banner-box" style="border-color:${seasonInfo.color}88;margin-bottom:8px">
        <div>
          <b style="color:${seasonInfo.color}">🏆 ${seasonInfo.name} (Semana ${seasonInfo.weekInSeason}/${seasonInfo.totalWeeks} · ${seasonInfo.daysRemaining}d restantes)</b>
          <div class="muted">Cada 12 semanas se reinicia la Puntuación Mítica+ y los Sellos con cosméticos nuevos (tu equipo, títulos, Resets y Guardarropa se conservan). • Botín personal de jefes: <b>1 vez/día</b> (00:00 UTC) · Box +5 exclusiva de Jefes de Banda y Bóveda.</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:5px">
            <span class="cp-chip" style="color:${seasonInfo.color}">Temporada: <b>${seasonInfo.seasonKey}</b></span>
            <span class="cp-chip">🔒 Jefes reclamados hoy: <b>${dailyLockedIds.length}</b></span>
            <span class="cp-chip">🔥 Resets Prestigio: <b>${s.prestige?.resets || 0}/${MAX_PRESTIGE_RESETS}</b></span>
          </div>
        </div>
      </div>

      ${seasonal ? `
        <div class="seasonal-banner-box" style="border-color:${seasonal.color}88">
          <div>
            <b style="color:${seasonal.color}">${seasonal.icon} Evento Estacional Activo: ${seasonal.name}</b>
            <div class="muted">${seasonal.desc} • Recompensa Jefe: <b>+${seasonal.traderCoins} Cupones del Viajero</b> + Título <b>«${seasonal.title}»</b>.</div>
          </div>
          <button class="btn-gold" id="btnSeasonalBoss">${seasonal.icon} Ir a ${ZONES[seasonal.zoneId]?.name || seasonal.zoneId} (${seasonal.bossName})</button>
        </div>
      ` : ''}

      <div class="seasonal-banner-box" style="border-color:${legacyEv.color}88;margin-top:8px">
        <div>
          <b style="color:${legacyEv.color}">${legacyEv.icon} Semana de Regreso — ${legacyEv.name}</b>
          <div class="muted">${legacyEv.desc} Cada ${LEGACY_KILLS_PER_RUN} enemigos (o 1 jefe) suma <b>+5% XP</b> (4/4 = <b style="color:#4ade80">+30% XP fijo semanal</b> + 25 Cupones).</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:5px">
            <span class="cp-chip ${lrRuns >= 4 ? 'ok' : ''}">Progreso semanal: <b>${lrRuns}/4</b>${lrRuns < 4 ? ` (${lrKills}/${LEGACY_KILLS_PER_RUN})` : ' ✓'}</span>
            <span class="cp-chip" style="color:#4ade80">Bono XP activo: <b>+${lrXpPct}%</b></span>
            <span class="cp-chip ${lr.cosmeticClaimed ? 'ok' : ''}">Constancia cosmético: <b>${Math.min(LEGACY_RETURN_COSMETIC.weeksRequired, lrWeeks)}/${LEGACY_RETURN_COSMETIC.weeksRequired} semanas</b>${lr.cosmeticClaimed ? ' ✓ Desbloqueado' : ` (${LEGACY_RETURN_COSMETIC.title})`}</span>
          </div>
        </div>
        <button class="btn-gold" id="btnLegacyReturnGo">${legacyEv.icon} Viajar a ${ZONES[legacyEv.zoneId]?.name || legacyEv.zoneId}</button>
      </div>

      <div class="mythic-banner-box">
        <div class="mb-top">
          <div>
            <b style="color:#c084fc">🔑 Piedras Angulares Míticas+ (Escalera +2 → +${MAX_MYTHIC_LEVEL} · Botín tope +${MAX_MYTHIC_LOOT_LEVEL})</b>
            <div class="muted">Tu Piedra: <b style="color:#fde047">+${s.keystone?.level || 2}</b> • Mejor completada: <b>+${s.keystone?.bestLevel ?? 0}</b> • Puntuación Total M+: <b style="color:#4ade80">${mRating} pts</b> • Afijos semanales (UTC)</div>
          </div>
          <div class="mb-sel-wrap">
            <label for="selMythicLv" class="muted" style="font-size:11px">Dificultad Mazmorras/Bandas:</label>
            <select id="selMythicLv" class="wow-input" style="min-width:190px">
              <option value="0" ${this.mythicLevelSel < 2 ? 'selected' : ''}>Normal (Estándar)</option>
              ${Array.from({ length: maxKeyLv - 1 }, (_, i) => i + 2).map(lv => `
                <option value="${lv}" ${this.mythicLevelSel === lv ? 'selected' : ''}>🔑 Mítica +${lv} (${lv <= 3 ? 'Iniciado' : lv <= 6 ? '1 Afijo' : lv <= 9 ? '2 Afijos' : lv === MAX_MYTHIC_LOOT_LEVEL ? '3 Afijos + Portal' : 'Prestigio'})</option>
              `).join('')}
            </select>
          </div>
        </div>
        <div class="mb-affixes">
          <span class="muted" style="font-size:11px">Escalón <b>${tierDesc}</b>:</span>
          ${tieredAffixes.map(aKey => {
            const af = MYTHIC_AFFIXES[aKey];
            if (!af) return '';
            return `<span class="cp-chip mythic-af-chip" style="border-color:${af.color}88;color:${af.color}" title="${af.desc}">✦ <b>${af.name}:</b> ${af.desc}</span>`;
          }).join('')}
        </div>
        <div class="mplus-rating-bar">
          <span class="muted" style="font-size:11px">Hitos de Temporada (${mRating} pts):</span>
          ${MYTHIC_RATING_MILESTONES.map(ms => {
            const unl = !!(mMilestones[ms.id] || mRating >= ms.rating);
            return `<span class="mplus-milestone-chip ${unl ? 'unlocked' : ''}">${unl ? '✓' : '🔒'} <b>${ms.rating} pts:</b> ${ms.rewardLabel}</span>`;
          }).join('')}
        </div>
      </div>

      <div class="mythic-banner-box" style="border-color:#38bdf866;margin-top:8px">
        <div class="mb-top">
          <div>
            <b style="color:#38bdf8">🌀 Abismos de Kalima (Solo por Niveles 1 → ${ABYSS_MAX_TIER} con Compañero IA)</b>
            <div class="muted">Instancia corta de 3 oleadas + Jefe diseñada para jugar solo junto a tu Guardián IA. <b>Techo de botín propio: +${ABYSS_LOOT_MAX_PLUS} (Sellos de Mazmorra)</b> — no compite con Mítica+ ni Bandas.</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:5px">
              <span class="cp-chip">Desbloqueado: <b>Nivel ${maxAbyssTier}/${ABYSS_MAX_TIER}</b></span>
              <span class="cp-chip">Mejor: <b>Nv.${abProg.bestTier || 0}</b> · Completados: <b>${abProg.clears || 0}</b></span>
              <span class="cp-chip" style="color:#fde047">Recompensa Nv.${selAbyssDef.tier}: <b>Equipo +${selAbyssDef.maxPlus} + ${selAbyssDef.dungeonSeals} Sello(s) + ${selAbyssDef.traderCoins} Cupones</b></span>
              ${abActive ? `<span class="cp-chip ok">🔥 EN CURSO: Nv.${abActive.tier} · Oleada ${abActive.wave}/${abActive.maxWaves} (${abActive.remainingMobs || 0} enemigos)</span>` : ''}
            </div>
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <select id="selAbyssTier" class="wow-input" style="min-width:155px">
              ${ABYSS_TIERS.slice(0, maxAbyssTier).map(t => `<option value="${t.tier}" ${this.abyssTierSel === t.tier ? 'selected' : ''}>🌀 Nivel ${t.tier} (Botín +${t.maxPlus})</option>`).join('')}
            </select>
            ${abActive
              ? `<button class="btn-danger" id="btnAbyssLeave">Abandonar Abismo</button>`
              : `<button class="btn-gold" id="btnAbyssStart">🌀 Entrar Nivel ${this.abyssTierSel}</button>`}
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:8px">
          <span class="muted" style="font-size:11.5px">Rol del Compañero IA:</span>
          ${Object.values(COMPANION_ROLES).map(r => `
            <button class="mini-act-btn ${selCompRole === r.id ? 'active' : ''}" data-abyss-role="${r.id}" style="${selCompRole === r.id ? `border-color:${r.color};color:${r.color}` : ''}" title="${r.desc}">
              ${selCompRole === r.id ? '✓ ' : ''}${r.roleLabel} — ${r.name}
            </button>
          `).join('')}
        </div>
      </div>

      <div class="prey-contracts-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div>
            <b style="color:#34d399">🎯 Contratos de Presa del Reino (Caza y Emboscadas en Mundo Abierto)</b>
            <div class="muted">Elige un contrato, caza 4 monstruos en la región objetivo para llenar el rastro y derrota al <b>Acechador de Presa</b> que te emboscará.</div>
          </div>
          ${s.prey?.active ? `
            <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
              <span class="cp-chip ok">Activo: <b>${s.prey.name}</b> (${s.prey.ambushed ? '¡ACECHADOR!' : `${s.prey.progress || 0}/${s.prey.goal || 4}`})</span>
              <button class="mini-act-btn" id="btnPreyGoZone">Viajar a ${ZONES[s.prey.zoneId]?.name || s.prey.zoneId}</button>
              <button class="mini-act-btn danger" id="btnPreyAbandon">Abandonar</button>
            </div>
          ` : ''}
        </div>
        <div class="prey-grid">
          ${PREY_CONTRACTS.map(pc => {
            const isAct = s.prey?.active && s.prey.contractId === pc.id;
            const unlocked = s.level >= pc.reqLv;
            const selZ = this.preyZoneSel[pc.id] || pc.defaultZone;
            return `
              <div class="prey-card ${isAct ? 'active' : ''}">
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                    <b style="color:${pc.color}">${pc.name}</b>
                    <span class="cp-chip">Nv.${pc.reqLv}+</span>
                  </div>
                  <div class="muted" style="font-size:11.5px;margin-top:4px">${pc.desc}</div>
                  <div style="font-size:11.5px;color:#fde68a;margin-top:5px">Recompensa: <b>Box of Kundun + Zen + ${pc.traderCoins} 🎪 Cupones</b></div>
                </div>
                <div style="display:flex;gap:6px;align-items:center;margin-top:4px">
                  <select class="wow-input" data-prey-zsel="${pc.id}" style="flex:1;padding:4px 6px;font-size:11.5px" ${isAct ? 'disabled' : ''}>
                    ${pc.zones.map(zId => `<option value="${zId}" ${selZ === zId ? 'selected' : ''}>${ZONES[zId]?.name || zId}</option>`).join('')}
                  </select>
                  <button class="${isAct ? 'btn-sub' : unlocked ? 'btn-gold' : 'btn-sub'}" data-prey-start="${pc.id}" ${(!unlocked || isAct) ? 'disabled' : ''} style="padding:5px 10px;font-size:11.5px">
                    ${isAct ? '✓ En Curso' : !unlocked ? `Nv.${pc.reqLv}` : 'Cazar'}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      <div class="df-grid">
        ${instances.map(inst => {
          const z = ZONES[inst.id];
          const mRun = inst.mythicReady ? activeRuns[inst.id] : null;
          const zScore = inst.mythicReady ? (mScores[inst.id] || 0) : 0;
          const hasPortal = inst.mythicReady && !!(mPortals[inst.id] || s.isAdmin);
          const mStatus = mRun?.active
            ? `🔑 MÍTICA +${mRun.level} EN CURSO (${mRun.remain}s restantes)`
            : inst.mythicReady && zScore > 0
              ? `🏆 Mejor Puntuación M+: ${zScore} pts${mPortals[inst.id] ? ' • ⚡ Portal +10 Desbloqueado' : ''}`
              : inst.status;
          const btnText = inst.mythicReady && this.mythicLevelSel >= 2
            ? `🔑 Activar Mítica +${this.mythicLevelSel} en ${z.name}`
            : (inst.btnLabel || 'Viajar al encuentro');
          return `
            <div class="df-card">
              ${landscape(inst.isCrywolf ? 'crywolf' : inst.id)}
              <div class="df-tag" style="color:${inst.color}">${inst.tag}</div>
              <h4>${inst.title || z.name}</h4>
              ${mStatus ? `<div class="df-status-pill">${mStatus}</div>` : ''}
              <div class="df-row"><b>Jefes / Encuentro:</b> ${inst.boss}</div>
              <div class="df-row"><b>Mecánicas:</b> ${inst.mech}</div>
              <div class="df-row"><b>Recompensas:</b> ${inst.loot}</div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px">
                ${inst.specialAction === 'devilsquare'
                  ? `<button class="btn-gold" id="btnStartDevilSquare">${btnText}</button>`
                  : inst.specialAction === 'chaoscastle'
                    ? `<button class="btn-gold" id="btnStartChaosCastle">${btnText}</button>`
                    : inst.specialAction === 'illusiontemple'
                      ? `<button class="btn-gold" id="btnStartIllusionTemple">${btnText}</button>`
                      : inst.specialAction === 'doppelganger'
                        ? `<button class="btn-gold" id="btnStartDoppelganger">${btnText}</button>`
                        : inst.specialAction === 'imperialguardian'
                          ? `<button class="btn-gold" id="btnStartImperialGuardian">${btnText}</button>`
                          : `<button class="btn-gold" data-enter="${inst.id}" data-mythic="${inst.mythicReady ? '1' : '0'}">${btnText}</button>`}
                ${hasPortal ? `<button class="btn-sub" data-mportal="${inst.id}" title="Teletransporte instantáneo desbloqueado por completar Mítica +10 en tiempo">⚡ Portal Mítico</button>` : ''}
                ${inst.isCrywolf && s.isAdmin && !cw?.active ? `<button class="btn-sub" id="btnTriggerCrywolf">Iniciar Crywolf (Admin)</button>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    this.bodyEl.querySelector('#btnSeasonalBoss')?.addEventListener('click', () => {
      s.triggerSeasonalBoss();
      this.close();
    });
    this.bodyEl.querySelector('#btnLegacyReturnGo')?.addEventListener('click', () => {
      s.travelLegacyReturnZone();
      this.close();
    });
    this.bodyEl.querySelector('#selAbyssTier')?.addEventListener('change', e => {
      this.abyssTierSel = Math.max(1, Math.min(ABYSS_MAX_TIER, Number(e.target.value) || 1));
      this.render();
    });
    this.bodyEl.querySelector('#btnAbyssStart')?.addEventListener('click', () => {
      const res = s.startAbyssRun(this.abyssTierSel, selCompRole);
      this.feedbackMsg = res.msg;
      if (res.ok) this.close();
      else this.render();
    });
    this.bodyEl.querySelector('#btnAbyssLeave')?.addEventListener('click', () => {
      this.feedbackMsg = s.leaveAbyssRun().msg;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-abyss-role]').forEach(b => {
      b.addEventListener('click', () => {
        this.feedbackMsg = s.setAbyssCompanionRole(b.dataset.abyssRole).msg;
        this.render();
      });
    });
    this.bodyEl.querySelector('#selMythicLv')?.addEventListener('change', e => {
      this.mythicLevelSel = Math.max(0, Math.min(MAX_MYTHIC_LEVEL, Number(e.target.value) || 0));
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-prey-zsel]').forEach(selEl => {
      selEl.addEventListener('change', () => {
        this.preyZoneSel[selEl.dataset.preyZsel] = selEl.value;
      });
    });
    this.bodyEl.querySelectorAll('[data-prey-start]').forEach(b => {
      b.addEventListener('click', () => {
        const cid = b.dataset.preyStart;
        const zId = this.preyZoneSel[cid] || '';
        this.feedbackMsg = s.startPreyContract(cid, zId).msg;
        this.render();
      });
    });
    this.bodyEl.querySelector('#btnPreyGoZone')?.addEventListener('click', () => {
      if (s.prey?.zoneId) {
        s.enterZone(s.prey.zoneId);
        this.close();
      }
    });
    this.bodyEl.querySelector('#btnPreyAbandon')?.addEventListener('click', () => {
      this.feedbackMsg = s.abandonPreyContract().msg;
      this.render();
    });
    this.bodyEl.querySelector('#btnStartDevilSquare')?.addEventListener('click', () => {
      s.triggerDevilSquare();
      this.close();
    });
    this.bodyEl.querySelector('#btnStartChaosCastle')?.addEventListener('click', () => {
      s.triggerChaosCastle();
      this.close();
    });
    this.bodyEl.querySelector('#btnStartIllusionTemple')?.addEventListener('click', () => {
      s.triggerIllusionTemple();
      this.close();
    });
    this.bodyEl.querySelector('#btnStartDoppelganger')?.addEventListener('click', () => {
      s.triggerDoppelganger();
      this.close();
    });
    this.bodyEl.querySelector('#btnStartImperialGuardian')?.addEventListener('click', () => {
      s.triggerImperialGuardian();
      this.close();
    });
    this.bodyEl.querySelectorAll('[data-mportal]').forEach(b => {
      b.addEventListener('click', () => {
        const res = s.useMythicTeleport(b.dataset.mportal);
        if (res.ok) this.close();
        else { this.feedbackMsg = res.msg; this.render(); }
      });
    });
    this.bodyEl.querySelectorAll('[data-enter]').forEach(b => b.addEventListener('click', () => {
      const zId = b.dataset.enter;
      if (b.dataset.mythic === '1' && this.mythicLevelSel >= 2) {
        s.startMythicRun(zId, this.mythicLevelSel);
      } else {
        s.enterZone(zId);
      }
      this.close();
    }));
    this.bodyEl.querySelector('#btnTriggerCrywolf')?.addEventListener('click', () => {
      s.triggerCrywolf();
      this.feedbackMsg = 'Señal de Defensa de Crywolf enviada al servidor.';
      this.render();
    });
  }
};
