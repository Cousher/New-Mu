// Chaos Machine, Shops & Auction House Panels
import { MOSS_CHESTS } from '../../data/world.js';
import {
  RARITIES,
  JEWEL_INFO,
  CHAOS_RECIPES,
  SHOP_CATALOG,
  HONOR_SHOP_CATALOG,
  SEED_SPHERES,
  SEED_SPHERE_KEYS,
  MATERIALS_INFO,
  PROFESSION_RECIPES,
  ANCIENT_SET_BY_CLASS,
  canCatalyzeToAncient,
  catalyzeItemToAncient,
  TRADING_POST_CATALOG,
  getItemDisplayName,
  getSlotLabel
} from '../../data/items.js';
import {
  calcUpgradeSuccessRate,
  calcChaosUpgradeCost,
  calcBoxFusionCost,
  SEAL_TIERS,
  SEAL_ORDER,
  SEAL_EXCHANGE_RATIO,
  calcCumulativeSealCap,
  getSealUpgradeSpec
} from '../../../shared/rules.js';
import { svgIcon } from '../icons.js';
import { itemArt } from '../art.js';
import { sound } from '../../engine/audio.js';
import { escapeHtml } from '../../../shared/escape.js';

export const commercePanelMethods = {
  renderChaosMachine() {
    const s = this.state;
    const allGear = [...Object.values(s.equipment).filter(Boolean), ...s.inventory].filter(i => i && !i.isBox && i.slot !== 'box');
    const harmonyGear = allGear.filter(i => !i.ancientSet && !i.isSocket && !['ring', 'wings', 'pet', 'trinket'].includes(i.slot));
    const pvp380Gear = allGear.filter(i => !!i.item380);
    const socketGear = allGear.filter(i => !!i.isSocket);
    const catalystGear = allGear.filter(i => canCatalyzeToAncient(i));
    const eligible = allGear.filter(i => i.plus >= 9 && i.plus < 15);
    let target = eligible.find(i => i.uid === this.chaosTargetUid) || eligible[0] || null;
    if (target) this.chaosTargetUid = target.uid;

    const sealGear = allGear.filter(i => !!getSealUpgradeSpec(i));
    let sealTarget = sealGear.find(i => i.uid === this.sealTargetUid) || sealGear.find(i => getSealUpgradeSpec(i)?.canUpgrade) || sealGear[0] || null;
    if (sealTarget) this.sealTargetUid = sealTarget.uid;
    const sealSpec = sealTarget ? getSealUpgradeSpec(sealTarget) : null;
    const seals = s.seals || { world: 0, dungeon: 0, mythic: 0, raid: 0 };
    const sealCapObj = s.sealCap || { startWeek: null, earned: {} };
    const cumSealCap = calcCumulativeSealCap(sealCapObj.startWeek);
    const totalSealsOwned = SEAL_ORDER.reduce((acc, k) => acc + (Number(seals[k]) || 0), 0);

    let harmTarget = harmonyGear.find(i => i.uid === this.harmonyTargetUid) || harmonyGear[0] || null;
    if (harmTarget) this.harmonyTargetUid = harmTarget.uid;

    let pvpTarget = pvp380Gear.find(i => i.uid === this.pvp380TargetUid) || pvp380Gear[0] || null;
    if (pvpTarget) this.pvp380TargetUid = pvpTarget.uid;

    let sockTarget = socketGear.find(i => i.uid === this.socketTargetUid) || socketGear[0] || null;
    if (sockTarget) {
      this.socketTargetUid = sockTarget.uid;
      if (!Array.isArray(sockTarget.sockets) || !sockTarget.sockets.length) sockTarget.sockets = [null, null];
      if (this.socketSlotIdx >= sockTarget.sockets.length) this.socketSlotIdx = 0;
    }

    let catTarget = catalystGear.find(i => i.uid === this.catalystTargetUid) || catalystGear[0] || null;
    if (catTarget) this.catalystTargetUid = catTarget.uid;
    const catCharges = Math.max(0, Number(s.catalyst?.charges ?? 1));
    const catMaxCharges = Math.max(6, Number(s.catalyst?.maxCharges ?? 6));
    const clsAnc = ANCIENT_SET_BY_CLASS[s.classId] || ANCIENT_SET_BY_CLASS.dk;
    const catPreview = catTarget ? catalyzeItemToAncient(catTarget, s.classId) : null;

    const crywolfBonus = s.isCrywolfBlessingActive && s.isCrywolfBlessingActive() ? 10 : 0;

    const boxCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const it of s.inventory) {
      if (it && (it.isBox || it.slot === 'box')) {
        const t = it.boxTier || 1;
        boxCounts[t] = (boxCounts[t] || 0) + 1;
      }
    }

    let upgradePreviewHtml = '';
    let canForgeUp = false;
    if (target) {
      const cost = calcChaosUpgradeCost(target.plus);
      const baseRate = calcUpgradeSuccessRate(target.plus, false, 'chaos', 0);
      const totalRate = calcUpgradeSuccessRate(target.plus, !!target.luck, 'chaos', crywolfBonus);
      const hasChaos = (s.jewels.chaos || 0) >= cost.chaos;
      const hasBless = (s.jewels.bless || 0) >= cost.bless;
      const hasSoul  = (s.jewels.soul || 0) >= cost.soul;
      const hasZen   = s.zen >= cost.zen;
      const hasHarm  = !this.chaosUseHarmony || (s.jewels.harmony || 0) >= 1;
      canForgeUp = hasChaos && hasBless && hasSoul && hasZen && hasHarm;
      const failPlus = Math.max(9, target.plus - 1);

      upgradePreviewHtml = `
        <div class="chaos-sel">
          <div class="chaos-sel-head">
            <div>Seleccionado: <b style="color:${RARITIES[target.rarity].color}">${getItemDisplayName(target)}</b> → <b style="color:#fde047">+${target.plus + 1}</b></div>
            <div class="chaos-rate-badge ${totalRate >= 80 ? 'high' : totalRate >= 65 ? 'mid' : 'low'}">Éxito Real: <b>${totalRate}%</b></div>
          </div>

          <div class="chaos-preview-box">
            <div class="cp-row">
              <span class="cp-lbl">Desglose de Probabilidad:</span>
              <div class="cp-chips">
                <span class="cp-chip">Base +${target.plus}→+${target.plus + 1}: <b>${baseRate}%</b></span>
                <span class="cp-chip ${target.luck ? 'ok' : ''}">${target.luck ? '✦ Luck: +12%' : 'Sin Luck (+0%)'}</span>
                ${crywolfBonus > 0 ? `<span class="cp-chip ok">Crywolf: +${crywolfBonus}%</span>` : ''}
              </div>
            </div>
            <div class="cp-row">
              <span class="cp-lbl">Materiales Requeridos:</span>
              <div class="cp-chips">
                <span class="cp-chip ${hasChaos ? 'mat-ok' : 'mat-miss'}">${hasChaos ? '✓' : '✕'} ${s.jewels.chaos || 0}/${cost.chaos} Chaos</span>
                <span class="cp-chip ${hasBless ? 'mat-ok' : 'mat-miss'}">${hasBless ? '✓' : '✕'} ${s.jewels.bless || 0}/${cost.bless} Bless</span>
                <span class="cp-chip ${hasSoul ? 'mat-ok' : 'mat-miss'}">${hasSoul ? '✓' : '✕'} ${s.jewels.soul || 0}/${cost.soul} Soul</span>
                <span class="cp-chip ${hasZen ? 'mat-ok' : 'mat-miss'}">${hasZen ? '✓' : '✕'} ${s.zen.toLocaleString()}/${cost.zen.toLocaleString()} Zen</span>
                ${this.chaosUseHarmony ? `<span class="cp-chip ${hasHarm ? 'mat-ok' : 'mat-miss'}">${hasHarm ? '✓' : '✕'} ${s.jewels.harmony || 0}/1 Harmony</span>` : ''}
              </div>
            </div>
            <div class="chaos-risk ${this.chaosUseHarmony ? 'safe' : 'warn'}">
              ${this.chaosUseHarmony
                ? `🛡 <b>Protección Harmony ACTIVA:</b> Si la mezcla falla, el objeto <b>CONSERVA su +${target.plus}</b> (solo se consumen los materiales).`
                : `⚠ <b>SIN protección Harmony:</b> Si falla, el objeto <b>desciende a +${failPlus}</b> (nunca se destruye ni baja de +9).`}
            </div>
          </div>

          <label class="harm-check"><input type="checkbox" id="chkHarmony" ${this.chaosUseHarmony ? 'checked' : ''}/> Usar 1x Jewel of Harmony (protege el nivel +${target.plus} si falla)</label>
          <button class="btn-gold" id="btnChaosUp" ${canForgeUp ? '' : 'disabled'}>${canForgeUp ? `¡FORJAR +${target.plus + 1} (${totalRate}% ÉXITO)!` : 'Faltan Materiales para Forjar'}</button>
        </div>
      `;
    }

    const totalSpheres = SEED_SPHERE_KEYS.reduce((acc, k) => acc + (s.seedSpheres?.[k] || 0), 0);
    const pvpRate = 68 + crywolfBonus;
    const canPvp380 = !!(pvpTarget && !pvpTarget.pvp380Opt && (s.jewels.harmony || 0) >= 1 && (s.jewels.chaos || 0) >= 1 && s.zen >= 2000);
    const canSocketInsert = !!(
      sockTarget &&
      Array.isArray(sockTarget.sockets) &&
      !sockTarget.sockets[this.socketSlotIdx] &&
      (s.seedSpheres?.[this.socketSphereKey] || 0) >= 1 &&
      (s.jewels.chaos || 0) >= 1 &&
      s.zen >= 800
    );

    const profs = s.professions || { mining: 1, herbalism: 1, alchemy: 1, jewelcraft: 1 };
    const mats = s.materials || { ore: 0, crystal: 0, herb: 0, essence: 0 };

    this.bodyEl.innerHTML = `
      <div class="jewel-strip">
        <div class="zen-pill">${svgIcon('coins', 15, '#facc15')} <b>${s.zen.toLocaleString()} Zen</b></div>
        ${Object.values(JEWEL_INFO).map(j => `<div class="jewel-pill" style="border-color:${j.color}">${itemArt(j.id, 19)} ${j.short}: <b>${s.jewels[j.id] || 0}</b></div>`).join('')}
      </div>
      ${crywolfBonus > 0 ? `<div class="crywolf-chaos-note"><b>Bendición de Crywolf Activa:</b> +10% de éxito en Chaos Machine & Opción 380, +10% drop de Joyas y -15% HP enemigos en mundo abierto.</div>` : ''}
      <div class="tab-strip">
        <button class="tab-btn ${this.chaosTab === 'recipes' ? 'active' : ''}" data-ct="recipes">Recetas</button>
        <button class="tab-btn ${this.chaosTab === 'seals' ? 'active' : ''}" data-ct="seals">🛡 Sellos Seguros (${totalSealsOwned})</button>
        <button class="tab-btn ${this.chaosTab === 'upgrade' ? 'active' : ''}" data-ct="upgrade">Subir +9 → +15</button>
        <button class="tab-btn ${this.chaosTab === 'harmony' ? 'active' : ''}" data-ct="harmony">Harmony y Cajas</button>
        <button class="tab-btn ${this.chaosTab === 'sockets380' ? 'active' : ''}" data-ct="sockets380">❖ 380 y Sockets (${totalSpheres})</button>
        <button class="tab-btn ${this.chaosTab === 'catalyst' ? 'active' : ''}" data-ct="catalyst">⚗️ Catalizador Ancient (${catCharges})</button>
        <button class="tab-btn ${this.chaosTab === 'professions' ? 'active' : ''}" data-ct="professions">🌿 Oficios</button>
      </div>
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      ${this.chaosTab === 'recipes' ? `
        <div class="chaos-grid">
          ${CHAOS_RECIPES.map(r => `
            <div class="chaos-card">
              <h4>${itemArt(r.id.startsWith('wings') ? 'wings' : r.id === 'archangel' ? 'sword' : 'chaos', 38)} ${r.name}</h4>
              <p class="muted">${r.desc}</p>
              <div class="cc-cost">Coste: ${Object.entries(r.cost).map(([k, v]) => `<b>${v} ${k === 'zen' ? 'Zen' : JEWEL_INFO[k].short}</b>`).join(' + ')} • Éxito: <b style="color:#4ade80">${r.chance}%</b></div>
              <button class="btn-gold" data-craft="${r.id}">Combinar</button>
            </div>
          `).join('')}
        </div>
      ` : this.chaosTab === 'seals' ? `
        <div class="chaos-up-box">
          <div class="seasonal-banner-box" style="border-color:rgba(56, 189, 248, 0.55);margin-bottom:10px">
            <div>
              <b style="color:#38bdf8">🛡 Mejora Segura por Sellos de Dificultad (100% Éxito · 0% Rotura)</b>
              <div class="muted">Cada pieza puede reforzarse de forma garantizada hasta el tope de su origen: <b>Mundo (+6)</b>, <b>Mazmorra (+9)</b>, <b>Mítica+ (+11)</b> y <b>Banda (+13)</b>. Para superar su tope seguro hasta el brillo dorado <b>+15</b>, continúa en la pestaña <b>Chaos Machine</b>. Tope semanal acumulable: <b>${cumSealCap}</b> por rango (catch-up automático).</div>
            </div>
          </div>
          <div class="harmony-split">
            <div>
              <div class="sec-label">Tus Sellos e Intercambio Ascendente (${SEAL_EXCHANGE_RATIO}→1)</div>
              <div class="fusion-list">
                ${SEAL_ORDER.map(tierKey => {
                  const tDef = SEAL_TIERS[tierKey];
                  const owned = Number(seals[tierKey]) || 0;
                  const earned = Number(sealCapObj.earned?.[tierKey]) || 0;
                  const nextDef = tDef.nextTier ? SEAL_TIERS[tDef.nextTier] : null;
                  const canExch = !!(nextDef && owned >= SEAL_EXCHANGE_RATIO);
                  return `
                    <div class="fusion-card ${canExch ? 'ready' : ''}" style="border-color:${tDef.color}55">
                      <div>
                        <b style="color:${tDef.color}">🛡 ${tDef.name}: ${owned}</b>
                        <div class="muted">Tope seguro: <b>+${tDef.maxPlus}</b> • Acumulado temporada: <b>${earned}/${cumSealCap}</b></div>
                        <div class="muted" style="font-size:11px">${tDef.desc}</div>
                      </div>
                      ${nextDef
                        ? `<button class="${canExch ? 'btn-gold' : 'btn-sub'}" data-sealexch="${tierKey}" ${canExch ? '' : 'disabled'} title="Convierte ${SEAL_EXCHANGE_RATIO}× ${tDef.name} en 1× ${nextDef.name}">${SEAL_EXCHANGE_RATIO}→1 ${nextDef.short}</button>`
                        : `<span class="cp-chip" style="border-color:${tDef.color}88;color:${tDef.color}">Rango Máximo</span>`}
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="sec-label">Selecciona una Pieza de tu Equipo o Mochila</div>
              ${sealGear.length ? `
                <div class="bag-grid small-grid">
                  ${sealGear.slice(0, 20).map(itm => {
                    const rar = RARITIES[itm.rarity] || RARITIES.common;
                    const sp = getSealUpgradeSpec(itm);
                    return `<button class="bag-cell ${sealTarget?.uid === itm.uid ? 'selected' : ''}" data-sealtgt="${itm.uid}" style="border-color:${sp?.tier?.color || rar.color}">
                      <span class="bc-star" style="color:${sp?.tier?.color || '#94a3b8'};font-size:10px">${sp?.tier?.short || 'Mundo'}</span>
                      <span class="bc-plus">+${itm.plus || 0}/${sp?.maxSafePlus || 6}</span>
                      ${itemArt(this.getItemIcon(itm), 30)}
                      <span class="bc-lbl">${itm.name}</span>
                    </button>`;
                  }).join('')}
                </div>
                ${sealTarget && sealSpec ? (() => {
                  const haveS = Number(seals[sealSpec.origin]) || 0;
                  const hasSeals = haveS >= sealSpec.costSeals;
                  const hasZen = s.zen >= sealSpec.costZen;
                  const canDoSeal = sealSpec.canUpgrade && hasSeals && hasZen;
                  return `
                    <div class="chaos-sel" style="margin-top:10px">
                      <div class="chaos-sel-head">
                        <div>Pieza: <b style="color:${(RARITIES[sealTarget.rarity] || RARITIES.common).color}">${getItemDisplayName(sealTarget)}</b> <span class="cp-chip" style="border-color:${sealSpec.tier.color}88;color:${sealSpec.tier.color}">Origen: ${sealSpec.tier.short} (tope +${sealSpec.maxSafePlus})</span></div>
                        ${sealSpec.canUpgrade ? `<div class="chaos-rate-badge high">Éxito: <b>100%</b></div>` : `<div class="chaos-rate-badge mid">Tope +${sealSpec.maxSafePlus}</div>`}
                      </div>
                      ${sealSpec.canUpgrade ? `
                        <div class="chaos-preview-box">
                          <div class="cp-row">
                            <span class="cp-lbl">Resultado Garantizado:</span>
                            <div class="cp-chips">
                              <span class="cp-chip ok">+${sealSpec.curPlus} → <b>+${sealSpec.curPlus + 1}</b></span>
                              <span class="cp-chip ${hasSeals ? 'mat-ok' : 'mat-miss'}">${hasSeals ? '✓' : '✕'} ${haveS}/${sealSpec.costSeals} ${sealSpec.tier.name}</span>
                              <span class="cp-chip ${hasZen ? 'mat-ok' : 'mat-miss'}">${hasZen ? '✓' : '✕'} ${s.zen.toLocaleString()}/${sealSpec.costZen.toLocaleString()} Zen</span>
                            </div>
                          </div>
                          <div class="chaos-risk safe">🛡 <b>0% riesgo de rotura ni retroceso:</b> Esta mejora es determinista gracias a los Sellos de Dificultad.</div>
                        </div>
                        <button class="btn-gold" id="btnSealUpgrade" ${canDoSeal ? '' : 'disabled'}>
                          ${canDoSeal ? `🛡 Reforzar Seguro a +${sealSpec.curPlus + 1} (${sealSpec.costSeals}× ${sealSpec.tier.short})` : 'Faltan Sellos o Zen'}
                        </button>
                      ` : `
                        <div class="chaos-risk safe">✓ Esta pieza ya alcanzó su tope seguro <b>+${sealSpec.maxSafePlus}</b> (${sealSpec.tier.short}). Para seguir subiéndola hasta <b>+15</b>, usa Joyas Bless/Soul y la pestaña <b>Subir +9 → +15</b> de la Chaos Machine.</div>
                      `}
                    </div>
                  `;
                })() : ''}
              ` : `<div class="empty-tip">No tienes piezas elegibles en tu equipo o mochila.</div>`}
            </div>
          </div>
        </div>
      ` : this.chaosTab === 'upgrade' ? `
        <div class="chaos-up-box">
          <p class="muted">Primero sube cualquier objeto a <b>+9</b> usando Bless (+0→+6) y Soul (+6→+9) desde tu Mochila [B]. Luego tráelo aquí para alcanzar el brillo dorado <b>+10 a +15</b> con desglose transparente de probabilidad y materiales.</p>
          ${eligible.length ? `
            <div class="bag-grid small-grid">
              ${eligible.map(itm => {
                const rar = RARITIES[itm.rarity];
                return `<button class="bag-cell ${target?.uid === itm.uid ? 'selected' : ''}" data-ctgt="${itm.uid}" style="border-color:${rar.color}">
                  ${itemArt(this.getItemIcon(itm), 30)}
                  <span class="bc-plus">+${itm.plus}</span>
                  <span class="bc-lbl">${itm.name}</span>
                </button>`;
              }).join('')}
            </div>
            ${upgradePreviewHtml}
          ` : `<div class="empty-tip">Aún no tienes objetos +9 a +14. ¡Usa Jewel of Bless y Soul en tu Mochila [B] para subir tu arma!</div>`}
        </div>
      ` : this.chaosTab === 'harmony' ? `
        <div class="harmony-split">
          <div>
            <div class="sec-label">★ Imbuir Opción Amarilla de Harmony (1x Harmony + 400 Zen)</div>
            <p class="muted" style="margin-bottom:8px">Selecciona cualquier arma, escudo o pieza de armadura estándar/Excelente para añadir o reforjar una <b>Opción Amarilla MU</b>. <span style="color:#c084fc">Regla MU S6: los objetos Ancient y Socket son exclusivos y no aceptan Harmony.</span></p>
            <div class="bag-grid small-grid">
              ${harmonyGear.slice(0, 16).map(itm => {
                const rar = RARITIES[itm.rarity] || RARITIES.common;
                return `<button class="bag-cell ${harmTarget?.uid === itm.uid ? 'selected' : ''}" data-htgt="${itm.uid}" style="border-color:${rar.color}">
                  ${itm.harmonyOpt ? `<span class="bc-star" title="Tiene Harmony">★</span>` : ''}
                  ${itm.plus > 0 ? `<span class="bc-plus">+${itm.plus}</span>` : ''}
                  ${itemArt(this.getItemIcon(itm), 30)}
                  <span class="bc-lbl">${itm.name}</span>
                </button>`;
              }).join('')}
            </div>
            ${harmTarget ? `
              <div class="chaos-sel">
                <div>Objetivo: <b style="color:${(RARITIES[harmTarget.rarity] || RARITIES.common).color}">${getItemDisplayName(harmTarget)}</b></div>
                <div style="font-size:12px;color:#fde047">${harmTarget.harmonyOpt ? `Actual: ★ ${harmTarget.harmonyOpt.label}` : 'Sin opción Harmony todavía'}</div>
                <button class="btn-gold" id="btnApplyHarmony" ${(s.jewels.harmony || 0) < 1 || s.zen < 400 ? 'disabled' : ''}>
                  ★ Imbuir / Reforjar Harmony (1x Harmony + 400 Zen)
                </button>
              </div>
            ` : `<div class="empty-tip">No tienes piezas elegibles para Harmony en tu equipo o mochila.</div>`}
          </div>
          <div>
            <div class="sec-label">✦ Fusión de Box of Kundun (3x → Tier Superior)</div>
            <p class="muted" style="margin-bottom:8px">Combina <b>3 Cajas de Kundun</b> del mismo nivel + 1x Chaos para forjar una caja superior con mejor rareza y opciones Ancient/Legendarias.</p>
            <div class="fusion-list">
              ${[1, 2, 3, 4].map(t => {
                const cnt = boxCounts[t] || 0;
                const fCost = calcBoxFusionCost(t);
                const ready = cnt >= fCost.boxes && (s.jewels.chaos || 0) >= fCost.chaos && s.zen >= fCost.zen;
                return `
                  <div class="fusion-card ${ready ? 'ready' : ''}">
                    <div>
                      <b style="color:#fde047">${fCost.boxes}x Box +${t} → Box of Kundun +${t + 1}</b>
                      <div class="muted">Tienes: <b style="color:${cnt >= fCost.boxes ? '#4ade80' : '#cbd5e1'}">${cnt}/${fCost.boxes}</b> • Coste: ${fCost.chaos} Chaos + ${fCost.zen.toLocaleString()} Zen</div>
                    </div>
                    <button class="${ready ? 'btn-gold' : 'btn-sub'}" data-fuse="${t}" ${ready ? '' : 'disabled'}>Fusionar</button>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      ` : this.chaosTab === 'sockets380' ? `
        <div class="harmony-split">
          <div>
            <div class="sec-label">❖ Refinación PvP Nivel 380 (Opción Morada)</div>
            <p class="muted" style="margin-bottom:8px">Activa la <b>Opción Morada PvP</b> en equipo Nivel 380 (Dragon Knight, Venom Mist, Sylphid Ray, Bone Blade, Grand Viper, etc.). Coste: <b>1x Harmony + 1x Chaos + 2,000 Zen</b> • Éxito: <b style="color:#c084fc">${pvpRate}%</b> (nunca destruye la pieza).</p>
            ${pvp380Gear.length ? `
              <div class="bag-grid small-grid">
                ${pvp380Gear.map(itm => {
                  const rar = RARITIES[itm.rarity] || RARITIES.common;
                  return `<button class="bag-cell ${pvpTarget?.uid === itm.uid ? 'selected' : ''}" data-p380tgt="${itm.uid}" style="border-color:${itm.pvp380Opt ? '#c084fc' : rar.color}">
                    ${itm.pvp380Opt ? `<span class="bc-star" style="color:#c084fc">❖</span>` : ''}
                    ${itm.plus > 0 ? `<span class="bc-plus">+${itm.plus}</span>` : ''}
                    ${itemArt(this.getItemIcon(itm), 30)}
                    <span class="bc-lbl">${itm.name}</span>
                  </button>`;
                }).join('')}
              </div>
              ${pvpTarget ? `
                <div class="chaos-sel">
                  <div>Objetivo 380: <b style="color:${(RARITIES[pvpTarget.rarity] || RARITIES.common).color}">${getItemDisplayName(pvpTarget)}</b></div>
                  <div style="font-size:12px;color:#c084fc">${pvpTarget.pvp380Opt ? `✓ Activada: ❖ ${pvpTarget.pvp380Opt.label}` : 'Sin Opción Morada PvP 380 aún'}</div>
                  <button class="btn-gold" id="btnApplyPvp380" ${canPvp380 ? '' : 'disabled'}>
                    ${pvpTarget.pvp380Opt ? '✓ Opción 380 Ya Activada' : `❖ Activar Opción Morada 380 (${pvpRate}% Éxito)`}
                  </button>
                </div>
              ` : ''}
            ` : `<div class="empty-tip">Aún no posees equipo Nivel 380. Caza en Tarkan, Icarus, Kanturu o prueba suerte con el Mercader Moss.</div>`}
          </div>

          <div>
            <div class="sec-label">✦ Engarzar Seed Spheres (Equipo Socket S6)</div>
            <div class="sphere-dock">
              ${SEED_SPHERE_KEYS.map(k => {
                const sp = SEED_SPHERES[k];
                const q = s.seedSpheres?.[k] || 0;
                const selSp = this.socketSphereKey === k;
                return `<button class="sphere-pill ${selSp ? 'selected' : ''} ${q > 0 ? 'has-stock' : ''}" data-spkey="${k}" style="border-color:${selSp ? '#fde047' : sp.color}" title="${sp.name}: ${sp.desc}">
                  <b style="color:${sp.color}">${sp.short}</b> <span>×${q}</span>
                </button>`;
              }).join('')}
            </div>
            <div class="muted" style="margin:6px 0 8px;font-size:11.5px">Seleccionada: <b style="color:${SEED_SPHERES[this.socketSphereKey]?.color}">${SEED_SPHERES[this.socketSphereKey]?.name}</b> — ${SEED_SPHERES[this.socketSphereKey]?.desc} • Coste: <b>1x Chaos + 800 Zen</b></div>
            ${socketGear.length ? `
              <div class="bag-grid small-grid">
                ${socketGear.map(itm => {
                  const rar = RARITIES[itm.rarity] || RARITIES.common;
                  return `<button class="bag-cell ${sockTarget?.uid === itm.uid ? 'selected' : ''}" data-socktgt="${itm.uid}" style="border-color:${rar.color}">
                    <span class="bc-star" style="color:#38bdf8">${(itm.sockets || []).filter(Boolean).length}/${(itm.sockets || []).length}</span>
                    ${itm.plus > 0 ? `<span class="bc-plus">+${itm.plus}</span>` : ''}
                    ${itemArt(this.getItemIcon(itm), 30)}
                    <span class="bc-lbl">${itm.name}</span>
                  </button>`;
                }).join('')}
              </div>
              ${sockTarget ? `
                <div class="chaos-sel">
                  <div>Pieza Socket: <b style="color:${(RARITIES[sockTarget.rarity] || RARITIES.common).color}">${getItemDisplayName(sockTarget)}</b></div>
                  <div class="socket-slot-row">
                    ${(sockTarget.sockets || [null, null]).map((sp, i) => {
                      const def = sp ? SEED_SPHERES[sp] : null;
                      return `<button class="mini-act-btn ${this.socketSlotIdx === i ? 'active' : ''}" data-sockidx="${i}" style="${def ? `border-color:${def.color};color:${def.color}` : ''}">
                        #${i + 1}: ${def ? def.short : 'Vacío'}
                      </button>`;
                    }).join('')}
                  </div>
                  ${sockTarget.socketBonus ? `<div style="font-size:12px;color:#38bdf8">★ ${sockTarget.socketBonus.label}</div>` : `<div class="muted" style="font-size:11px">Engarza 3 Seed Spheres para activar el Bono Socket Elemental.</div>`}
                  <button class="btn-gold" id="btnInsertSocket" ${canSocketInsert ? '' : 'disabled'}>
                    ✦ Engarzar ${SEED_SPHERES[this.socketSphereKey]?.short} en Socket #${this.socketSlotIdx + 1} (1x Chaos + 800 Zen)
                  </button>
                </div>
              ` : ''}
            ` : `<div class="empty-tip">Aún no tienes equipo Socket (Brave, Titan, Hades, Seraphim, Royal, Flameberge...). Se obtienen en Kanturu, Mítica+, Chaos Castle y Cajas +4/+5.</div>`}
          </div>
        </div>
      ` : this.chaosTab === 'catalyst' ? `
        <div class="chaos-up-box">
          <div class="seasonal-banner-box" style="border-color:rgba(52, 211, 153, 0.55);margin-bottom:10px">
            <div>
              <b style="color:#34d399">⚗️ Catalizador del Caos Semanal (MU S6 Ancient Sets)</b>
              <div class="muted">Transforma cualquier arma, armadura o anillo <b>+7 a +15</b> (no-Ancient, no-Socket y no-380) en una pieza del conjunto Ancient <b>${clsAnc.ancient}'s (${clsAnc.prefix})</b> de tu clase, <b>conservando su nivel +${catTarget ? catTarget.plus : '7..15'}, Luck y Opciones Excelentes</b>.</div>
            </div>
            <span class="coupon-pill" style="border-color:#34d399">⚗️ Cargas Semanales: <b style="color:#34d399">${catCharges}/${catMaxCharges}</b></span>
          </div>
          ${catalystGear.length ? `
            <div class="harmony-split">
              <div>
                <div class="sec-label">Piezas Elegibles (+7 o superior, No-Ancient / No-Socket / No-380)</div>
                <div class="bag-grid small-grid">
                  ${catalystGear.map(itm => {
                    const rar = RARITIES[itm.rarity] || RARITIES.common;
                    return `<button class="bag-cell ${catTarget?.uid === itm.uid ? 'selected' : ''}" data-cattgt="${itm.uid}" style="border-color:${rar.color}">
                      <span class="bc-plus">+${itm.plus}</span>
                      ${itemArt(this.getItemIcon(itm), 30)}
                      <span class="bc-lbl">${itm.name}</span>
                    </button>`;
                  }).join('')}
                </div>
                ${catTarget ? `
                  <div class="chaos-sel" style="margin-top:10px">
                    <div>Pieza Actual: <b style="color:${(RARITIES[catTarget.rarity] || RARITIES.common).color}">${getItemDisplayName(catTarget)}</b></div>
                    <div style="font-size:12px;color:#34d399;margin:4px 0">→ Resultado Garantizado (100%): <b>${getItemDisplayName(catPreview)}</b></div>
                    ${catTarget.harmonyOpt ? `<div class="muted" style="font-size:11px;color:#fbbf24">Nota MU S6: Al convertirse en Ancient, la opción amarilla Harmony se retira por exclusividad de rama.</div>` : ''}
                    <button class="btn-gold" id="btnCatalyzeAncient" ${catCharges > 0 ? '' : 'disabled'} style="margin-top:6px">
                      ${catCharges > 0 ? `⚗️ Catalizar a ${clsAnc.ancient}'s Ancient (-1 Carga Semanal)` : 'Sin Cargas del Catalizador esta semana'}
                    </button>
                  </div>
                ` : ''}
              </div>
              <div>
                <div class="sec-label">Vista Previa del Objeto Ancient Catalizado</div>
                ${catPreview ? this.renderItemTooltipHtml(catPreview, false) : ''}
              </div>
            </div>
          ` : `<div class="empty-tip">Sube cualquier pieza estándar o Excelente a <b>+7 o superior</b> con Jewel of Bless y Jewel of Soul en tu Mochila [B] para poder catalizarla a Conjunto Ancient.</div>`}
        </div>
      ` : `
        <div class="professions-wrap">
          <div class="prof-levels-bar">
            <span class="cp-chip">⛏ Minería: <b>Nv.${profs.mining || 1}</b></span>
            <span class="cp-chip">🌿 Herboristería: <b>Nv.${profs.herbalism || 1}</b></span>
            <span class="cp-chip">⚗️ Alquimia: <b>Nv.${profs.alchemy || 1}</b></span>
            <span class="cp-chip">💎 Joyería: <b>Nv.${profs.jewelcraft || 1}</b></span>
          </div>
          <div class="prof-mats-bar">
            ${Object.values(MATERIALS_INFO).map(m => `
              <div class="jewel-pill" style="border-color:${m.color}88">
                <span style="color:${m.color}">◆</span> ${m.short}: <b>${mats[m.id] || 0}</b>
              </div>
            `).join('')}
            <span class="muted" style="font-size:11.5px;margin-left:auto">Recolecta vetas y hierbas 3D en el mundo abierto con <b>[F]</b> (marcadas en el minimapa).</span>
          </div>
          <div class="chaos-grid" style="margin-top:10px">
            ${PROFESSION_RECIPES.map(rec => {
              let canCraft = true;
              const costParts = Object.entries(rec.cost || {}).map(([k, v]) => {
                let have = 0;
                let lbl = k;
                if (k === 'zen') { have = s.zen; lbl = 'Zen'; }
                else if (JEWEL_INFO[k]) { have = s.jewels[k] || 0; lbl = JEWEL_INFO[k].short; }
                else if (MATERIALS_INFO[k]) { have = mats[k] || 0; lbl = MATERIALS_INFO[k].short; }
                const ok = have >= v;
                if (!ok) canCraft = false;
                return `<span style="color:${ok ? '#4ade80' : '#f87171'}"><b>${have}/${v} ${lbl}</b></span>`;
              }).join(' + ');
              const profTag = rec.prof === 'alchemy' ? '⚗️ Alquimia' : '💎 Joyería';
              return `
                <div class="chaos-card">
                  <div class="df-tag" style="color:${rec.color || '#facc15'};margin-bottom:2px">${profTag}</div>
                  <h4 style="margin-top:0">${rec.name}</h4>
                  <p class="muted">${rec.desc}</p>
                  <div class="cc-cost">Coste: ${costParts}</div>
                  <button class="${canCraft ? 'btn-gold' : 'btn-sub'}" data-profcraft="${rec.id}" ${canCraft ? '' : 'disabled'}>Elaborar</button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `}
    `;

    this.bodyEl.querySelectorAll('[data-ct]').forEach(b => b.addEventListener('click', () => { this.chaosTab = b.dataset.ct; this.feedbackMsg = ''; this.render(); }));
    this.bodyEl.querySelectorAll('[data-craft]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.chaosCraftRecipe(b.dataset.craft).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-ctgt]').forEach(b => b.addEventListener('click', () => { this.chaosTargetUid = b.dataset.ctgt; this.render(); }));
    this.bodyEl.querySelectorAll('[data-sealtgt]').forEach(b => b.addEventListener('click', () => { this.sealTargetUid = b.dataset.sealtgt; this.render(); }));
    this.bodyEl.querySelector('#btnSealUpgrade')?.addEventListener('click', () => {
      if (!sealTarget) return;
      this.feedbackMsg = s.sealUpgrade(sealTarget.uid).msg;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-sealexch]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.sealExchange(b.dataset.sealexch).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-htgt]').forEach(b => b.addEventListener('click', () => { this.harmonyTargetUid = b.dataset.htgt; this.render(); }));
    this.bodyEl.querySelectorAll('[data-p380tgt]').forEach(b => b.addEventListener('click', () => { this.pvp380TargetUid = b.dataset.p380tgt; this.render(); }));
    this.bodyEl.querySelectorAll('[data-socktgt]').forEach(b => b.addEventListener('click', () => { this.socketTargetUid = b.dataset.socktgt; this.socketSlotIdx = 0; this.render(); }));
    this.bodyEl.querySelectorAll('[data-cattgt]').forEach(b => b.addEventListener('click', () => { this.catalystTargetUid = b.dataset.cattgt; this.render(); }));
    this.bodyEl.querySelectorAll('[data-sockidx]').forEach(b => b.addEventListener('click', () => { this.socketSlotIdx = Number(b.dataset.sockidx) || 0; this.render(); }));
    this.bodyEl.querySelectorAll('[data-spkey]').forEach(b => b.addEventListener('click', () => { this.socketSphereKey = b.dataset.spkey; this.render(); }));
    this.bodyEl.querySelector('#chkHarmony')?.addEventListener('change', e => {
      this.chaosUseHarmony = e.target.checked;
      this.render();
    });
    this.bodyEl.querySelector('#btnChaosUp')?.addEventListener('click', () => {
      this.feedbackMsg = s.chaosUpgradeHigh(target, this.chaosUseHarmony).msg;
      this.render();
    });
    this.bodyEl.querySelector('#btnApplyHarmony')?.addEventListener('click', () => {
      this.feedbackMsg = s.applyHarmonyOption(harmTarget).msg;
      this.render();
    });
    this.bodyEl.querySelector('#btnApplyPvp380')?.addEventListener('click', () => {
      this.feedbackMsg = s.applyPvp380Option(pvpTarget).msg;
      this.render();
    });
    this.bodyEl.querySelector('#btnInsertSocket')?.addEventListener('click', () => {
      this.feedbackMsg = s.insertSocketSphere(sockTarget, this.socketSlotIdx, this.socketSphereKey).msg;
      this.render();
    });
    this.bodyEl.querySelector('#btnCatalyzeAncient')?.addEventListener('click', () => {
      if (!catTarget) return;
      this.feedbackMsg = s.catalyzeItem(catTarget.uid).msg;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-profcraft]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.craftProfessionRecipe(b.dataset.profcraft).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-fuse]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.fuseKundunBoxes(Number(b.dataset.fuse)).msg;
      this.render();
    }));
  },

  renderShop() {
    const s = this.state;
    const coins = Math.max(0, Number(s.traderCoins) || 0);
    const honor = Math.max(0, Number(s.honor) || 0);
    const wardrobe = s.getUnlockedWardrobe ? s.getUnlockedWardrobe() : { sets: [], weapons: [], offhands: [], wings: [] };
    const extraTitles = Array.isArray(s.unlockedTitles) ? s.unlockedTitles : [];

    this.bodyEl.innerHTML = `
      <div class="jewel-strip">
        <div class="zen-pill gold-medallion">${svgIcon('coins', 15, '#facc15')} Tu Zen: <b>${s.zen.toLocaleString()} Zen</b></div>
        <div class="jewel-pill" style="border-color:#f87171;color:#fca5a5">⚔ Honor PvP: <b>${honor.toLocaleString()}</b></div>
        <div class="coupon-pill">🎪 Cupones del Viajero: <b>${coins}</b></div>
        <div class="jewel-pill" style="border-color:#f87171">HP [Q]: <b>${s.hpPots}</b></div>
        <div class="jewel-pill" style="border-color:#60a5fa">MP [E]: <b>${s.mpPots}</b></div>
        <div class="jewel-pill" style="border-color:#facc15">SD [R]: <b>${s.sdPots ?? 0}</b></div>
      </div>

      <div class="tab-strip">
        <button class="tab-btn ${this.shopTab === 'zen' ? 'active' : ''}" data-sht="zen">🧪 Suministros y Mercader Moss (Zen)</button>
        <button class="tab-btn ${this.shopTab === 'honor' ? 'active' : ''}" data-sht="honor">⚔ Tienda de Honor PvP (${honor.toLocaleString()})</button>
        <button class="tab-btn ${this.shopTab === 'trading_post' ? 'active' : ''}" data-sht="trading_post">🎪 Puesto Comercial Cosmético (${coins} Cupones)</button>
      </div>

      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      ${this.shopTab === 'zen' ? `
        <div class="shop-grid">
          ${SHOP_CATALOG.map(item => {
            const canBuy = s.zen >= item.cost;
            return `
              <div class="shop-card">
                <div class="sc-head">
                  <div class="sc-ico" style="border-color:${item.color}">${itemArt(item.id, 47)}</div>
                  <div>
                    <div style="font-weight:700;color:${item.color}">${item.name}</div>
                    <div class="muted">${item.desc}</div>
                  </div>
                </div>
                <div class="sc-foot">
                  <span class="ah-price">${item.cost.toLocaleString()} Zen</span>
                  <button class="${canBuy ? 'btn-gold' : 'btn-sub'}" data-buyshop="${item.id}" ${canBuy ? '' : 'disabled'}>Comprar</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="moss-shop-box">
          <div class="moss-head">
            <div>
              <b style="color:#f59e0b">🎲 Mercader Moss de Elbeland (Cofres Misteriosos MU Season 6)</b>
              <div class="muted">Invierte tu Zen sobrante en cofres sellados con probabilidad de Armas 380/Socket, Abalorios activos y Mascotas raras.</div>
            </div>
          </div>
          <div class="moss-grid">
            ${MOSS_CHESTS.map(ch => {
              const canGamble = s.zen >= ch.cost;
              return `
                <div class="shop-card moss-card">
                  <div>
                    <div style="font-weight:700;color:${ch.color}">${ch.name}</div>
                    <div class="muted" style="margin-top:4px">${ch.desc}</div>
                  </div>
                  <div class="sc-foot" style="margin-top:8px">
                    <span class="ah-price">${ch.cost.toLocaleString()} Zen</span>
                    <button class="${canGamble ? 'btn-gold' : 'btn-sub'}" data-moss="${ch.id}" ${canGamble ? '' : 'disabled'}>Abrir Cofre</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : this.shopTab === 'honor' ? `
        <div class="seasonal-banner-box" style="margin-bottom:12px;border-color:#f8717188">
          <div>
            <b style="color:#f87171">⚔ Tienda de Honor del Valle de Loren (JcJ)</b>
            <div class="muted">Canjea el <b>Honor PvP</b> ganado en duelos, Valle de Loren, Chaos Castle y eventos JcJ por Sellos seguros, Joyas de Harmony, equipo de Gladiador BoP y cosméticos exclusivos.</div>
          </div>
          <span class="cp-chip" style="color:#fca5a5">Tu Honor: <b>${honor.toLocaleString()}</b></span>
        </div>
        <div class="shop-grid">
          ${HONOR_SHOP_CATALOG.map(hItem => {
            const canBuy = honor >= hItem.cost;
            const icoName = hItem.kind === 'sdPots' ? 'pot_sd_5' : hItem.kind === 'buff' ? 'flask_war' : hItem.kind === 'jewel' ? 'harmony' : hItem.kind === 'item' ? (hItem.slot === 'weapon' ? 'sword' : 'ring') : hItem.kind === 'cosmetic' ? 'wings' : 'scroll';
            return `
              <div class="shop-card" style="border-color:${hItem.color}55">
                <div class="sc-head">
                  <div class="sc-ico" style="border-color:${hItem.color}">${itemArt(icoName, 44)}</div>
                  <div>
                    <div style="font-weight:700;color:${hItem.color}">${hItem.name}</div>
                    <div class="muted">${hItem.desc}</div>
                  </div>
                </div>
                <div class="sc-foot">
                  <span class="ah-price" style="color:#fca5a5">${hItem.cost.toLocaleString()} ⚔ Honor</span>
                  <button class="${canBuy ? 'btn-gold' : 'btn-sub'}" data-buyhonor="${hItem.id}" ${canBuy ? '' : 'disabled'}>Canjear</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="seasonal-banner-box" style="margin-bottom:12px">
          <div>
            <b style="color:#38bdf8">🎪 Puesto Comercial del Reino (100% Cosmético, Cero P2W)</b>
            <div class="muted">Canjea tus <b>Cupones del Viajero</b> (ganados en Misiones <b>+15</b>, Bóveda <b>+40</b>, Contratos de Presa <b>+20..45</b> y Eventos/Míticas+ <b>+20..35</b>) por títulos y apariencias de Guardarropa compartidas para toda tu cuenta.</div>
          </div>
          <button class="btn-sub" id="btnTpGoWardrobe">✨ Ir a Guardarropa [B]</button>
        </div>
        <div class="shop-grid">
          ${TRADING_POST_CATALOG.map(tp => {
            const owned = tp.kind === 'title'
              ? extraTitles.includes(tp.title)
              : Array.isArray(wardrobe[tp.bucket]) && wardrobe[tp.bucket].includes(tp.appearanceKey);
            const canAfford = !owned && coins >= tp.cost;
            const icoName = tp.kind === 'title' ? 'scroll' : tp.bucket === 'wings' ? 'wings' : tp.bucket === 'weapons' ? 'sword' : 'armor';
            return `
              <div class="shop-card" style="border-color:${owned ? '#4ade8066' : ''}">
                <div class="sc-head">
                  <div class="sc-ico" style="border-color:${tp.color}">${itemArt(icoName, 44)}</div>
                  <div>
                    <div style="font-weight:700;color:${tp.color}">${owned ? '✓ ' : ''}${tp.name}</div>
                    <div class="muted">${tp.desc}</div>
                  </div>
                </div>
                <div class="sc-foot">
                  <span class="ah-price" style="color:#38bdf8">${tp.cost} 🎪 Cupones</span>
                  <button class="${owned ? 'btn-sub' : canAfford ? 'btn-gold' : 'btn-sub'}" data-buytp="${tp.id}" ${(owned || !canAfford) ? 'disabled' : ''}>
                    ${owned ? '✓ En Colección' : 'Canjear'}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;
    this.bodyEl.querySelectorAll('[data-sht]').forEach(b => b.addEventListener('click', () => {
      this.shopTab = b.dataset.sht;
      this.feedbackMsg = '';
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-buyshop]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.buyShopItem(b.dataset.buyshop).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-buyhonor]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.buyHonorItem(b.dataset.buyhonor).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-moss]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.gambleMossChest(b.dataset.moss).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-buytp]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.buyTradingPostItem(b.dataset.buytp).msg;
      this.render();
    }));
    this.bodyEl.querySelector('#btnTpGoWardrobe')?.addEventListener('click', () => {
      this.invTab = 'wardrobe';
      this.activePanel = 'inventory';
      this.feedbackMsg = '';
      this.render();
    });
  },

  renderAuctionHouse() {
    const s = this.state;
    const escAttr = str => String(str || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const qLower = String(this.ahSearch || '').trim().toLowerCase();

    const matchesQuery = a => {
      if (!qLower) return true;
      const name = (a.type === 'item' && a.item ? getItemDisplayName(a.item) : (a.name || JEWEL_INFO[a.jewel]?.name || '')).toLowerCase();
      const seller = String(a.seller || '').toLowerCase();
      const slot = a.type === 'item' && a.item ? getSlotLabel(a.item).toLowerCase() : 'joya jewel';
      return name.includes(qLower) || seller.includes(qLower) || slot.includes(qLower);
    };

    const filtered = (s.auctionListings || []).filter(a => {
      if (this.ahFilter === 'jewels' && a.type !== 'jewel') return false;
      if (this.ahFilter === 'gear' && a.type !== 'item') return false;
      if (this.ahFilter === 'epic' && !(a.type === 'item' && a.item && (a.item.rarity === 'epic' || a.item.rarity === 'legendary'))) return false;
      return matchesQuery(a);
    });

    const list = [...filtered].sort((a, b) => {
      if (this.ahSort === 'price_asc') return (a.buyout || 0) - (b.buyout || 0);
      if (this.ahSort === 'price_desc') return (b.buyout || 0) - (a.buyout || 0);
      if (this.ahSort === 'ilvl_desc') return (b.item?.iLvl || 0) - (a.item?.iLvl || 0) || (b.buyout || 0) - (a.buyout || 0);
      return (b.createdAt || 0) - (a.createdAt || 0);
    });

    const boeBag = s.inventory.filter(i => i && !i.isBox && i.slot !== 'box' && i.bind !== 'BoP');
    const isOwnListing = a => !!(s.accountKey && a.sellerAccount && a.sellerAccount === s.accountKey);
    const serverOwn = (s.auctionListings || []).filter(isOwnListing);
    const ownActive = s.onlineMode ? serverOwn : (s.myListings || []);
    const history = s.auctionHistory || [];

    const jewelKeys = Object.keys(JEWEL_INFO);
    if (!JEWEL_INFO[this.ahSellJewel]) this.ahSellJewel = jewelKeys[0];
    const selJewelInfo = JEWEL_INFO[this.ahSellJewel];
    const selJewelStock = s.jewels[this.ahSellJewel] || 0;
    const maxQty = Math.max(1, Math.min(20, selJewelStock));
    const sellQty = Math.max(1, Math.min(maxQty, Number(this.ahSellQty) || 1));
    this.ahSellQty = sellQty;
    const unitSuggest = this.ahSellJewel === 'harmony' ? 520 : this.ahSellJewel === 'chaos' ? 320 : this.ahSellJewel === 'soul' ? 280 : 240;
    const suggestedJewelPrice = sellQty * unitSuggest;

    const fmtTime = ts => {
      if (!ts) return '—';
      const d = new Date(ts);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const renderBrowseRows = () => list.map(a => {
      const isItem = a.type === 'item' && a.item;
      const name = isItem ? getItemDisplayName(a.item) : `${a.qty && a.qty > 1 ? `${a.qty}x ` : ''}${a.name || JEWEL_INFO[a.jewel]?.name || 'Joya'}`;
      const col = isItem ? (RARITIES[a.item.rarity]?.color || '#e2e8f0') : (JEWEL_INFO[a.jewel]?.color || '#60a5fa');
      const badges = isItem
        ? [
            a.item.luck ? '<span class="ah-tag luck">Luck</span>' : '',
            a.item.excOptions?.length ? `<span class="ah-tag exc">${a.item.excOptions.length} Exc</span>` : '',
            a.item.harmonyOpt ? '<span class="ah-tag harm">★ Harmony</span>' : '',
            a.item.ancientSet ? `<span class="ah-tag anc">Ancient</span>` : ''
          ].filter(Boolean).join('')
        : `<span class="ah-tag jewel">Pack x${a.qty || 1}</span>`;
      const meta = isItem ? `iLvl ${a.item.iLvl} • ${getSlotLabel(a.item)}` : 'Joya de Mejora MU';
      const own = isOwnListing(a);
      const inspected = isItem && this.ahInspectId === a.id;
      const canAfford = s.zen >= (a.buyout || 0);

      return `
        <div class="ah-entry ${inspected ? 'expanded' : ''}">
          <div class="ah-row">
            <div class="ah-info">
              <div class="ah-title-line">
                <span style="color:${col};font-weight:700">${escapeHtml(name)}</span>
                ${badges}
                ${own ? '<span class="ah-tag own">Tu Oferta</span>' : ''}
              </div>
              <div class="muted">${meta} • Vendedor: ${escapeHtml(a.seller)}</div>
            </div>
            <div class="ah-buy">
              ${isItem ? `<button class="btn-sub ah-insp-btn ${inspected ? 'active' : ''}" data-inspect="${escapeHtml(a.id)}" title="Inspeccionar y comparar vs tu equipo">🔍 ${inspected ? 'Ocultar' : 'Comparar'}</button>` : ''}
              <span class="ah-price">${(a.buyout || 0).toLocaleString()} Zen</span>
              ${own
                ? `<button class="btn-sub ah-cancel-btn" data-cancel="${escapeHtml(a.id)}">Cancelar</button>`
                : `<button class="${canAfford ? 'btn-gold' : 'btn-sub'}" data-buy="${escapeHtml(a.id)}" ${canAfford ? '' : 'disabled'}>Comprar Ya</button>`}
            </div>
          </div>
          ${inspected ? `<div class="ah-inspect-box">${this.renderItemTooltipHtml(a.item, false)}</div>` : ''}
        </div>
      `;
    }).join('') || '<div class="empty-tip">No hay subastas que coincidan con tu búsqueda o filtro.</div>';

    this.bodyEl.innerHTML = `
      <div class="jewel-strip">
        <div class="zen-pill">${svgIcon('coins', 15, '#facc15')} Tu Zen: <b>${s.zen.toLocaleString()} Zen</b></div>
        <div class="tab-strip" style="margin:0">
          <button class="tab-btn ${this.ahTab === 'browse' ? 'active' : ''}" data-aht="browse">Comprar (${(s.auctionListings || []).length})</button>
          <button class="tab-btn ${this.ahTab === 'sell' ? 'active' : ''}" data-aht="sell">Vender BoE (${boeBag.length})</button>
          <button class="tab-btn ${this.ahTab === 'jewels' ? 'active' : ''}" data-aht="jewels">Vender Joyas</button>
          <button class="tab-btn ${this.ahTab === 'mine' ? 'active' : ''}" data-aht="mine">Mis ofertas (${ownActive.length})</button>
        </div>
      </div>
      ${this.feedbackMsg ? `<div class="feedback-bar">${escapeHtml(this.feedbackMsg)}</div>` : ''}
      ${this.ahTab === 'browse' ? `
        <div class="ah-toolbar">
          <input type="text" id="ahSearchInput" class="ah-search" value="${escAttr(this.ahSearch)}" placeholder="Buscar arma, set, joya o vendedor..." />
          <div class="ah-filters" style="margin:0">
            <button class="pill-btn ${this.ahFilter === 'all' ? 'active' : ''}" data-ahf="all">Todo</button>
            <button class="pill-btn ${this.ahFilter === 'gear' ? 'active' : ''}" data-ahf="gear">Equipo</button>
            <button class="pill-btn ${this.ahFilter === 'epic' ? 'active' : ''}" data-ahf="epic">Épico / Leg.</button>
            <button class="pill-btn ${this.ahFilter === 'jewels' ? 'active' : ''}" data-ahf="jewels">Joyas</button>
          </div>
          <select id="ahSortSelect" class="ah-sort" aria-label="Ordenar subastas">
            <option value="newest" ${this.ahSort === 'newest' ? 'selected' : ''}>Más recientes</option>
            <option value="price_asc" ${this.ahSort === 'price_asc' ? 'selected' : ''}>Precio: Menor → Mayor</option>
            <option value="price_desc" ${this.ahSort === 'price_desc' ? 'selected' : ''}>Precio: Mayor → Menor</option>
            <option value="ilvl_desc" ${this.ahSort === 'ilvl_desc' ? 'selected' : ''}>Mayor iLvl</option>
          </select>
        </div>
        <div class="ah-table" id="ahBrowseTable">
          ${renderBrowseRows()}
        </div>
      ` : this.ahTab === 'sell' ? `
        <div class="muted" style="margin-bottom:8px">Publica tus objetos <b>Ligados al Equipar (BoE)</b> fijando el precio libre de Compra Directa (50 – 5,000,000 Zen). Puedes cancelar en cualquier momento desde "Mis Ofertas".</div>
        <div class="ah-table">
          ${boeBag.map(itm => {
            const suggested = Math.max(50, Math.round((itm.value || 100) * 1.45));
            return `
              <div class="ah-row">
                <div>
                  <div style="color:${RARITIES[itm.rarity].color};font-weight:700">${escapeHtml(getItemDisplayName(itm))}</div>
                  <div class="muted">iLvl ${itm.iLvl} • ${getSlotLabel(itm)} • Valor base ${(itm.value || 50).toLocaleString()} Zen</div>
                </div>
                <div class="ah-buy">
                  <input type="number" class="ah-price-input" min="50" max="5000000" step="50" value="${suggested}" data-price-for="${escapeHtml(itm.uid)}" aria-label="Precio en Zen" />
                  <span class="muted" style="font-size:11px">Zen</span>
                  <button class="btn-gold" data-post="${escapeHtml(itm.uid)}">Subastar</button>
                </div>
              </div>
            `;
          }).join('') || '<div class="empty-tip">No tienes objetos BoE vendibles en tu mochila.</div>'}
        </div>
      ` : this.ahTab === 'jewels' ? `
        <div class="muted" style="margin-bottom:10px">Comercia packs de <b>Joyas de MU (1 a 20 unidades)</b> directamente con otros jugadores fijando tu propio precio en Zen.</div>
        <div class="ah-jewel-form">
          <div class="ah-jewel-picker">
            ${jewelKeys.map(k => {
              const j = JEWEL_INFO[k];
              const stk = s.jewels[k] || 0;
              return `
                <button class="ah-jbtn ${this.ahSellJewel === k ? 'active' : ''} ${stk <= 0 ? 'empty' : ''}" data-pickj="${k}" style="border-color:${this.ahSellJewel === k ? j.color : ''}">
                  ${itemArt(j.id, 22)}
                  <span style="color:${j.color};font-weight:700">${j.short}</span>
                  <span class="muted">Stock: <b>${stk}</b></span>
                </button>
              `;
            }).join('')}
          </div>
          <div class="ah-jewel-controls">
            <label>
              <span>Cantidad (1–${Math.min(20, Math.max(1, selJewelStock))}):</span>
              <input type="number" id="ahJewelQty" class="ah-price-input small" min="1" max="${maxQty}" value="${sellQty}" ${selJewelStock <= 0 ? 'disabled' : ''} />
            </label>
            <label>
              <span>Precio Total (Zen):</span>
              <input type="number" id="ahJewelPrice" class="ah-price-input" min="50" max="5000000" step="50" value="${suggestedJewelPrice}" ${selJewelStock <= 0 ? 'disabled' : ''} />
            </label>
            <button class="btn-gold" id="btnPostJewel" ${selJewelStock <= 0 ? 'disabled' : ''}>
              ${selJewelStock > 0 ? `Publicar ${sellQty}x ${selJewelInfo.short}` : `Sin Stock de ${selJewelInfo.short}`}
            </button>
          </div>
        </div>
      ` : `
        <div class="sec-label">Tus Subastas Activas (${ownActive.length}) — Cancela para recuperar tu objeto o joyas</div>
        <div class="ah-table" style="margin-bottom:14px">
          ${ownActive.map(m => {
            const isItem = m.type === 'item' && m.item;
            const label = isItem ? getItemDisplayName(m.item) : `${m.qty || 1}x ${m.name || JEWEL_INFO[m.jewel]?.name || m.jewel}`;
            const col = isItem ? (RARITIES[m.item.rarity]?.color || '#e2e8f0') : (JEWEL_INFO[m.jewel]?.color || '#60a5fa');
            return `
              <div class="ah-row">
                <div>
                  <div style="color:${col};font-weight:700">${escapeHtml(label)}</div>
                  <div class="muted">${isItem ? `iLvl ${m.item.iLvl} • ${getSlotLabel(m.item)}` : 'Pack de Joyas'} • En venta</div>
                </div>
                <div class="ah-buy">
                  <span class="ah-price">${(m.buyout || 0).toLocaleString()} Zen</span>
                  <button class="btn-sub ah-cancel-btn" data-cancel="${escapeHtml(m.id)}">Cancelar y Recuperar</button>
                </div>
              </div>
            `;
          }).join('') || '<div class="empty-tip">No tienes ofertas activas en este momento.</div>'}
        </div>

        <div class="sec-label">Historial Persistente de Ventas del Reino (${history.length})</div>
        <div class="ah-table">
          ${history.slice(0, 20).map(h => {
            const col = h.type === 'jewel' ? (JEWEL_INFO[h.jewel]?.color || '#60a5fa') : (RARITIES[h.rarity]?.color || '#fde68a');
            return `
              <div class="ah-row ah-hist-row">
                <div>
                  <div style="color:${col};font-weight:700">${escapeHtml(h.label)}</div>
                  <div class="muted">${escapeHtml(h.seller)} → <b>${escapeHtml(h.buyer)}</b> • ${fmtTime(h.soldAt)}</div>
                </div>
                <span class="ah-price">${(h.buyout || 0).toLocaleString()} Zen</span>
              </div>
            `;
          }).join('') || '<div class="empty-tip">Aún no se han registrado ventas recientes en el historial del reino.</div>'}
        </div>
      `}
    `;

    this.bodyEl.querySelectorAll('[data-aht]').forEach(b => b.addEventListener('click', () => {
      this.ahTab = b.dataset.aht;
      this.feedbackMsg = '';
      if (this.ahTab === 'mine' && s.onlineMode && s.net) s.net.send({ t: 'ah_history' });
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-ahf]').forEach(b => b.addEventListener('click', () => { this.ahFilter = b.dataset.ahf; this.render(); }));
    this.bodyEl.querySelector('#ahSortSelect')?.addEventListener('change', e => { this.ahSort = e.target.value; this.render(); });
    this.bodyEl.querySelector('#ahSearchInput')?.addEventListener('input', e => {
      const pos = e.target.selectionStart ?? e.target.value.length;
      this.ahSearch = e.target.value;
      this.render();
      const nextInp = this.bodyEl.querySelector('#ahSearchInput');
      if (nextInp) {
        nextInp.focus();
        nextInp.setSelectionRange(pos, pos);
      }
    });
    this.bodyEl.querySelectorAll('[data-inspect]').forEach(b => b.addEventListener('click', () => {
      this.ahInspectId = this.ahInspectId === b.dataset.inspect ? null : b.dataset.inspect;
      sound.playClick();
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.buyAuction(b.dataset.buy).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-cancel]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.cancelAuction(b.dataset.cancel).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-post]').forEach(b => b.addEventListener('click', () => {
      const uid = b.dataset.post;
      const inp = this.bodyEl.querySelector(`[data-price-for="${uid}"]`);
      const price = Number(inp?.value) || 150;
      this.feedbackMsg = s.postAuction(uid, price).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-pickj]').forEach(b => b.addEventListener('click', () => {
      this.ahSellJewel = b.dataset.pickj;
      this.ahSellQty = 1;
      sound.playClick();
      this.render();
    }));
    this.bodyEl.querySelector('#ahJewelQty')?.addEventListener('change', e => {
      this.ahSellQty = Math.max(1, Math.min(20, Number(e.target.value) || 1));
      this.render();
    });
    this.bodyEl.querySelector('#btnPostJewel')?.addEventListener('click', () => {
      const qty = Number(this.bodyEl.querySelector('#ahJewelQty')?.value) || 1;
      const price = Number(this.bodyEl.querySelector('#ahJewelPrice')?.value) || 250;
      this.feedbackMsg = s.postJewelAuction(this.ahSellJewel, qty, price).msg;
      this.render();
    });
  }
};
