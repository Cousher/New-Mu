// Character Sheet & Talents/Master/Heroic/Apex Panels
import { MASTER_TREE, HEROIC_PATHS, APEX_TALENTS } from '../../data/classes.js';
import { RARITIES, SLOTS, ACHIEVEMENTS, getItemDisplayName } from '../../data/items.js';
import { getPvpRank } from '../../game/state.js';
import {
  MAX_HERO_LEVEL,
  MAX_PRESTIGE_RESETS,
  RESET_BONUS_STAT_POINTS,
  calcPrestigeResetZenCost,
  getPrestigeResetTitle
} from '../../../shared/rules.js';
import { svgIcon } from '../icons.js';
import { itemArt, portrait, skillArt } from '../art.js';
import { sound } from '../../engine/audio.js';
import { escapeHtml } from '../../../shared/escape.js';

export const characterPanelMethods = {
  renderCharacter() {
    const s = this.state;
    const c = s.computed;
    const cls = s.classData;
    const rank = getPvpRank(s.honor);
    const totStats = s.getTotalMuStats();
    const hasCmd = cls.id === 'dl';
    const statDefs = [
      { key: 'str', name: 'Fuerza (STR)', col: '#fca5a5', hint: 'Aumenta Poder de Ataque (AP) y daño cuerpo a cuerpo' },
      { key: 'agi', name: 'Agilidad (AGI)', col: '#67e8f9', hint: 'Aumenta Defensa, Crítico, Celeridad y Evasión' },
      { key: 'vit', name: 'Vitalidad (VIT)', col: '#86efac', hint: 'Aumenta Vida Máxima (HP) y Escudo SD' },
      { key: 'ene', name: 'Energía (ENE)', col: '#93c5fd', hint: 'Aumenta Poder Mágico (SP), Maná, Curación y SD' },
      ...(hasCmd ? [{ key: 'cmd', name: 'Comando (CMD)', col: '#facc15', hint: 'Aumenta Daño, Crítico y Escudo SD del Dark Lord' }] : [])
    ];
    const unlockedTitles = [...new Set([
      ...ACHIEVEMENTS.filter(a => s.achievements?.[a.id]).map(a => a.title),
      ...(Array.isArray(s.unlockedTitles) ? s.unlockedTitles.filter(Boolean) : [])
    ])];
    const activeHeroic = s.heroicPath ? (HEROIC_PATHS[cls.id] || []).find(hp => hp.id === s.heroicPath) : null;
    const mentorBonusPct = Math.round((s.warbandMentors?.xpBonus || 0) * 100);
    const mentorCount = s.warbandMentors?.count || 0;

    const slotCards = Object.values(SLOTS).map(sl => {
      const itm = s.equipment[sl.id];
      const rar = itm ? (RARITIES[itm.rarity] || RARITIES.common) : null;
      return `
        <button ${itm ? '' : 'disabled'} class="eq-slot ${itm ? 'clickable' : ''}" style="${rar ? `border-color:${rar.color}` : ''}" data-eq-slot="${sl.id}" title="${itm ? 'Clic para inspeccionar, mejorar o desequipar en Mochila [B]' : 'Ranura vacía'}">
          <div class="eq-ico">${itm ? itemArt(this.getItemIcon(itm, sl.id), 32) : svgIcon(sl.icon, 20, '#64748b')}</div>
          <div class="eq-info">
            <div class="eq-label">${sl.name}</div>
            <div class="eq-name" style="color:${rar ? rar.color : '#64748b'}">${itm ? getItemDisplayName(itm) : 'Vacío'}</div>
            ${itm ? `<div class="eq-ilvl">iLvl ${itm.iLvl}${itm.harmonyOpt ? ' • <span style="color:#facc15">★H</span>' : ''}</div>` : ''}
          </div>
        </button>
      `;
    }).join('');

    this.bodyEl.innerHTML = `
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      <div class="char-layout">
        <div class="char-left">
          <div class="char-banner">
            ${portrait(cls.id)}
            <div>
              <h3>${escapeHtml(s.playerName)} ${s.heroTitle ? `<span class="char-title-tag">&lt;${escapeHtml(s.heroTitle)}&gt;</span>` : ''}</h3>
              <div class="muted">${cls.name} (${cls.title}) • Niv.${s.level}/60 ${s.masterLevel > 0 ? `• ML ${s.masterLevel}/40` : ''} • ${s.factionData.name}</div>
              ${activeHeroic ? `<div style="font-size:11.5px;color:${activeHeroic.color};margin-top:2px">⚔ Senda Heroica: <b>${activeHeroic.name}</b>${s.apexPoints ? ` • ★ Ápice ${s.apexPoints}/4` : ''}</div>` : ''}
            </div>
            <div class="ilvl-badge">iLvl <b>${c.iLvl}</b></div>
          </div>

          <!-- Classic MU Online Distributable Attributes -->
          <div class="mu-stats-panel">
            <div class="msp-head">
              <div>
                <b>Atributos</b>
                <span class="msp-pts ${s.statPoints > 0 ? 'has-pts' : ''}">Puntos disponibles: <b>${s.statPoints || 0}</b></span>
              </div>
              <div class="msp-tools">
                <button class="mini-act-btn" id="btnAutoStats" ${(s.statPoints || 0) <= 0 ? 'disabled' : ''} title="Reparte todos los puntos automáticamente según el perfil óptimo de ${cls.name}">Auto-Asignar</button>
                <button class="mini-act-btn" id="btnRespecStats" title="Devuelve todos los puntos invertidos">Reiniciar</button>
              </div>
            </div>
            <div class="msp-rows">
              ${statDefs.map(st => `
                <div class="msp-row" title="${st.hint}">
                  <div class="msp-info">
                    <span class="msp-name" style="color:${st.col}">${st.name}</span>
                    <span class="msp-hint">${st.hint}</span>
                  </div>
                  <div class="msp-ctrl">
                    <b class="msp-val">${totStats[st.key]}</b>
                    <button class="stat-plus-btn" data-addstat="${st.key}" data-amt="1" ${(s.statPoints || 0) < 1 ? 'disabled' : ''}>+1</button>
                    <button class="stat-plus-btn" data-addstat="${st.key}" data-amt="5" ${(s.statPoints || 0) < 1 ? 'disabled' : ''}>+5</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="eq-grid" style="margin-top:10px">${slotCards}</div>
          ${c.muSetBonus?.length ? `<div class="set-box set-box-mu"><b>★ Bonos de Armadura Completa MU:</b><br>${c.muSetBonus.join('<br>')}</div>` : ''}
          ${c.activeSetBonus?.length ? `<div class="set-box"><b>★ Bonos de Conjunto Ancient Activos:</b><br>${c.activeSetBonus.join('<br>')}</div>` : ''}
        </div>
        <div class="char-right">
          <h4>Atributos de Combate</h4>
          <div class="stat-list">
            <div><span>Vida Máxima (HP)</span><b>${c.maxHp}</b></div>
            <div><span>${cls.resource}</span><b>${c.maxMp}</b></div>
            <div><span>Escudo SD Máx (MU)</span><b style="color:#facc15">${c.maxSd}</b></div>
            <div><span>Poder de Ataque (AP)</span><b>${c.ap}</b></div>
            <div><span>Poder con Hechizos (SP)</span><b>${c.sp}</b></div>
            <div><span>Armadura (DEF)</span><b>${c.armor}</b></div>
            <div><span>Golpe Crítico / Daño</span><b>${c.crit}% (x${(c.critDmg || 1.55).toFixed(2)})</b></div>
            <div><span>Evasión (AGI)</span><b style="color:#67e8f9">${c.dodge || 0}%</b></div>
            <div><span>Celeridad (Haste)</span><b>${c.haste}%</b></div>
            <div><span>Daño Excelente (MU)</span><b style="color:#4ade80">${c.excRate}%</b></div>
            <div><span>Doble Daño (Ancient)</span><b style="color:#38bdf8">${c.doubleRate}%</b></div>
            <div><span>Reducción de Daño</span><b>${Math.round(c.dmgRed * 100)}%</b></div>
            <div><span>Robo de Vida</span><b>${Math.round(c.leech * 100)}%</b></div>
            <div><span>Velocidad Movimiento</span><b>${Math.round(c.moveSpd * 100)}%</b></div>
            <div><span>Mentores Banda Guerrera</span><b style="color:#34d399">+${mentorBonusPct}% XP (${mentorCount}/3 Nv.60)</b></div>
            <div><span>Puntuación Mítica+ / Cupones</span><b style="color:#c084fc">${s.keystone?.rating || 0} M+ • ${s.traderCoins ?? 0} 🎪</b></div>
            <div><span>Rango PvP (${s.honor} Honor)</span><b style="color:#f87171">${rank.name}</b></div>
            <div><span>DPS Pico / Combos MU</span><b style="color:#fde047">${s.records?.dpsPeak || 0} DPS • ${s.records?.combos || 0}</b></div>
          </div>

          <div class="title-picker">
            <label class="field-label" for="selHeroTitle">Título de Héroe (Desbloqueados: ${unlockedTitles.length})</label>
            <select id="selHeroTitle" class="title-select">
              <option value="">— Sin título —</option>
              ${unlockedTitles.map(t => `<option value="${t}" ${s.heroTitle === t ? 'selected' : ''}>&lt;${t}&gt;</option>`).join('')}
            </select>
          </div>

          ${(() => {
            const curRes = Math.max(0, Math.floor(Number(s.prestige?.resets) || 0));
            const bonusPts = curRes * RESET_BONUS_STAT_POINTS;
            const nextCost = calcPrestigeResetZenCost(curRes);
            const nextTitle = getPrestigeResetTitle(curRes + 1);
            const canReset = s.level >= MAX_HERO_LEVEL && curRes < MAX_PRESTIGE_RESETS && s.zen >= nextCost;
            return `
              <div class="seasonal-banner-box" style="margin-top:10px;border-color:#f9731688;flex-direction:column;align-items:stretch;gap:6px">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                  <b style="color:#f97316">🔥 Prestigio MU (Resets: ${curRes}/${MAX_PRESTIGE_RESETS})</b>
                  <span class="cp-chip" style="color:#fde047">+${bonusPts} pts permanentes</span>
                </div>
                <div class="muted" style="font-size:11.5px">
                  ${curRes >= MAX_PRESTIGE_RESETS
                    ? '¡Alcanzaste el rango máximo de Prestigio MU (Señor Eterno de MU)!'
                    : `Opcional al Nv.${MAX_HERO_LEVEL}: reinicia a Nv.1 conservando <b>todo tu equipo, Maestría, Bóveda y colecciones</b> para ganar <b>+${RESET_BONUS_STAT_POINTS} pts permanentes</b> y el título <b>«${nextTitle}»</b> (Costo: ${nextCost.toLocaleString()} Zen).`}
                </div>
                ${curRes < MAX_PRESTIGE_RESETS ? `
                  <button class="${canReset ? 'btn-gold' : 'btn-sub'}" id="btnPrestigeReset" ${canReset ? '' : 'disabled'}>
                    🔥 Ejecutar Reset #${curRes + 1} (${nextCost.toLocaleString()} Zen)
                  </button>
                ` : ''}
              </div>
            `;
          })()}

          <div class="char-actions">
            <button class="btn-sub" id="btnOpenAch">Ver Logros</button>
            <button class="btn-gold" id="btnSwitchChar">Cambiar personaje</button>
          </div>
        </div>
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-addstat]').forEach(b => {
      b.addEventListener('click', () => {
        const res = s.investStat(b.dataset.addstat, Number(b.dataset.amt) || 1);
        this.feedbackMsg = res.ok ? '' : res.msg;
        this.render();
      });
    });
    this.bodyEl.querySelector('#btnAutoStats')?.addEventListener('click', () => {
      this.feedbackMsg = s.autoAssignStats().msg;
      this.render();
    });
    this.bodyEl.querySelector('#btnRespecStats')?.addEventListener('click', () => {
      this.feedbackMsg = s.respecStats().msg;
      this.render();
    });
    this.bodyEl.querySelector('#selHeroTitle')?.addEventListener('change', e => {
      this.feedbackMsg = s.equipTitle(e.target.value).msg;
      this.render();
    });
    this.bodyEl.querySelector('#btnPrestigeReset')?.addEventListener('click', () => {
      this.feedbackMsg = s.performPrestigeReset().msg;
      this.render();
    });
    this.bodyEl.querySelector('#btnOpenAch')?.addEventListener('click', () => {
      this.questTab = 'achievements';
      this.activePanel = 'quests';
      this.feedbackMsg = '';
      this.render();
    });

    this.bodyEl.querySelectorAll('[data-eq-slot]').forEach(el => {
      el.addEventListener('click', () => {
        const sl = el.dataset.eqSlot;
        const itm = s.equipment[sl];
        if (!itm) return;
        this.selectedItemLoc = 'eq';
        this.selectedSlot = sl;
        this.selectedItemUid = itm.uid;
        this.activePanel = 'inventory';
        this.feedbackMsg = '';
        sound.playClick();
        this.render();
      });
    });

    this.bodyEl.querySelector('#btnSwitchChar')?.addEventListener('click', () => {
      s.save(true);
      if (s.accountKey) {
        s.net?.sendSaveBeacon(s.serializeClientPrefs());
        try { sessionStorage.setItem('mu_open_roster', '1'); } catch {}
      }
      this.close();
      // Release the active multiplayer session and open the 7-slot character select screen cleanly.
      location.reload();
    });
  },

  renderTalents() {
    const s = this.state;
    const cls = s.classData;
    const comboSeqTxt = cls.combo ? cls.combo.seq.map(i => `[${cls.skills[i]?.key}] ${cls.skills[i]?.name}`).join(' → ') : '';
    const respecCost = s.level < 10 ? 'Gratis (Nv.1-9)' : `${s.level * 45} Zen`;
    const hPaths = HEROIC_PATHS[cls.id] || [];
    const apexDef = APEX_TALENTS[cls.id] || null;
    const apexCur = Math.max(0, Math.min(4, s.apexPoints || 0));
    const apexUnlocked = s.level >= 45 || (s.masterLevel || 0) >= 1;
    const canBuyApex = apexUnlocked && apexCur < 4 && ((s.masterPoints || 0) > 0 || (s.talentPoints || 0) > 0);

    const renderApexCard = () => !apexDef ? '' : `
      <div class="apex-talent-box" style="border-color:${apexDef.color || '#facc15'}88">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div>
            <b style="color:${apexDef.color || '#facc15'}">★ ${apexDef.name}</b>
            <span class="cp-chip" style="margin-left:6px">Estructura 1+2+1: <b>${apexCur}/4</b></span>
            <div class="muted" style="font-size:11.5px">${apexUnlocked ? 'Invierte Puntos Master o de Talento para desbloquear Despertar (1), Dominio (2–3) y Cúspide (4).' : '🔒 Se desbloquea en Nivel 45 o Nivel Master 1.'}</div>
          </div>
          <button class="${canBuyApex ? 'btn-gold' : 'btn-sub'}" id="btnInvestApex" ${canBuyApex ? '' : 'disabled'}>
            ${apexCur >= 4 ? '✓ Cúspide Ápice (4/4)' : !apexUnlocked ? 'Req. Nivel 45+' : `★ Mejorar Ápice (${apexCur + 1}/4)`}
          </button>
        </div>
        ${apexDef.capstoneMechanic?.label ? `
          <div style="margin-top:6px;padding:5px 8px;border-radius:6px;background:rgba(250,204,21,0.10);border:1px solid ${apexDef.color || '#facc15'}55;font-size:11.5px;color:#fde68a">
            ⚡ <b>Mecánica Cúspide (R4):</b> ${apexDef.capstoneMechanic.label}
          </div>
        ` : ''}
        <div class="apex-steps">
          ${(apexDef.steps || []).map((st, idx) => {
            const unlocked = (idx === 0 && apexCur >= 1) || (idx === 1 && apexCur >= 2) || (idx === 2 && apexCur >= 4);
            return `<div class="apex-step ${unlocked ? 'unlocked' : ''}">${unlocked ? '✓ ' : '• '}${st}</div>`;
          }).join('')}
        </div>
      </div>
    `;

    this.bodyEl.innerHTML = `
      <div class="tab-strip" style="justify-content:space-between;align-items:center">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="tab-btn ${this.talentTab === 'class' ? 'active' : ''}" data-tt="class">Árboles de ${cls.name} (Pts: ${s.talentPoints})</button>
          <button class="tab-btn ${this.talentTab === 'master' ? 'active' : ''}" data-tt="master">Maestría y Ápice (Pts Master: ${s.masterPoints})</button>
        </div>
        <button class="mini-act-btn" id="btnRespecTalents" title="Devuelve todos los puntos de talento y Ápice invertidos">↺ Reiniciar Talentos (${respecCost})</button>
      </div>
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      ${cls.combo || cls.proc || cls.raidUtility ? `
        <div class="class-mech-banner">
          ${cls.combo ? `<div><b style="color:#38bdf8">★ COMBO (${cls.combo.name}):</b> ${comboSeqTxt} → <span style="color:#fde047">Explosión AoE (+115% daño + 16% MP)</span></div>` : ''}
          ${cls.proc ? `<div><b style="color:#fde047">✦ EFECTO (${cls.proc.name}):</b> ${cls.proc.desc} (${cls.proc.dur}s)</div>` : ''}
          ${cls.raidUtility ? `<div><b style="color:${cls.raidUtility.color || '#4ade80'}">⚡ UTILIDAD DE BANDA [${cls.raidUtility.key || 'X'}] (${cls.raidUtility.name}):</b> ${cls.raidUtility.desc}</div>` : ''}
        </div>
      ` : ''}
      ${this.talentTab === 'class' ? `
        <div class="heroic-paths-box">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <div>
              <b style="color:#fde68a">⚔ Sendas Heroicas de ${cls.name}</b>
              <span class="muted" style="margin-left:6px;font-size:11.5px">${s.level >= 20 ? 'Elige 1 de 2 especializaciones heroicas con mecánica activa (cambio libre sin coste).' : '🔒 Se desbloquea en Nivel 20.'}</span>
            </div>
          </div>
          <div class="heroic-path-grid">
            ${hPaths.map(hp => {
              const isSel = s.heroicPath === hp.id;
              const canPick = s.level >= 20 && !isSel;
              return `
                <div class="heroic-path-card ${isSel ? 'selected' : ''}">
                  <div>
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                      <b style="color:${hp.color || '#facc15'}">${isSel ? '✓ ' : ''}${hp.name}</b>
                      <span class="cp-chip">${hp.role}</span>
                    </div>
                    <div class="muted" style="margin-top:4px;font-size:12px">${hp.desc}</div>
                    ${hp.mechanic?.label ? `<div style="margin-top:6px;padding:4px 7px;border-radius:5px;background:rgba(56,189,248,0.10);border:1px solid ${hp.color || '#38bdf8'}55;font-size:11.5px;color:#e0f2fe">⚡ <b>Mecánica:</b> ${hp.mechanic.label}</div>` : ''}
                  </div>
                  <button class="${isSel ? 'btn-sub' : canPick ? 'btn-gold' : 'btn-sub'}" data-hpath="${hp.id}" ${canPick ? '' : 'disabled'}>
                    ${isSel ? '✓ Senda Heroica Activa' : s.level < 20 ? 'Requiere Nivel 20' : 'Activar Senda Heroica'}
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
        ${renderApexCard()}
        <div class="talent-grid">
          ${cls.trees.map((tree, index) => {
            const total = tree.nodes.reduce((a, n) => a + (s.talents[n.id] || 0), 0);
            return `
              <div class="talent-col">
                <div class="tc-head">${skillArt(cls.id, index * 2)}<b>${tree.name}</b> <span>${total} pts</span></div>
                ${tree.nodes.map(n => {
                  const cur = s.talents[n.id] || 0;
                  const locked = n.req && total < n.req;
                  const canBuy = !locked && cur < n.max && s.talentPoints > 0;
                  return `
                    <button class="tal-node ${cur >= n.max ? 'maxed' : locked ? 'locked' : canBuy ? 'ready' : ''}" data-node="${n.id}">
                      <div class="tn-top"><b>${n.name}</b><span>${cur}/${n.max}</span></div>
                      <div class="tn-desc">${n.desc}</div>
                      ${locked ? `<div class="tn-req">Requiere ${n.req} pts en esta rama</div>` : ''}
                    </button>
                  `;
                }).join('')}
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        ${renderApexCard()}
        <div class="master-info">Se desbloquea al llegar a <b>Nivel 60</b> (Progresión Master Level 1–40 sin Resets). Puntos disponibles: <b>${s.masterPoints}</b></div>
        <div class="master-grid">
          ${MASTER_TREE.map(m => {
            const cur = s.masterTalents[m.id] || 0;
            return `
              <button class="tal-node ${cur >= m.max ? 'maxed' : s.masterPoints > 0 ? 'ready' : ''}" data-mnode="${m.id}">
                <div class="tn-top"><b>${m.name}</b><span>${cur}/${m.max}</span></div>
                <div class="tn-desc">[${m.branch}] ${m.desc}</div>
              </button>
            `;
          }).join('')}
        </div>
      `}
    `;

    this.bodyEl.querySelectorAll('[data-tt]').forEach(b => b.addEventListener('click', () => {
      this.talentTab = b.dataset.tt; this.feedbackMsg = ''; this.render();
    }));
    this.bodyEl.querySelector('#btnRespecTalents')?.addEventListener('click', () => {
      this.feedbackMsg = s.respecTalents().msg;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-hpath]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.selectHeroicPath(b.dataset.hpath).msg;
      this.render();
    }));
    this.bodyEl.querySelector('#btnInvestApex')?.addEventListener('click', () => {
      this.feedbackMsg = s.investApex().msg;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-node]').forEach(b => b.addEventListener('click', () => {
      if (s.investTalent(b.dataset.node)) { this.feedbackMsg = ''; this.render(); }
    }));
    this.bodyEl.querySelectorAll('[data-mnode]').forEach(b => b.addEventListener('click', () => {
      if (s.investMaster(b.dataset.mnode)) { this.feedbackMsg = ''; this.render(); }
    }));
  }
};
