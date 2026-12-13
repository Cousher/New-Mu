// Inventory, Wardrobe, Gremory Case & Shared Account Stash Panels
import {
  RARITIES,
  SLOTS,
  JEWEL_INFO,
  getWardrobeAppearanceLabel,
  canClassEquipItem,
  formatAllowedClasses,
  getItemDisplayName,
  getSlotLabel,
  getActiveTransmogList,
  LOUIS_CUSTOM_SKINS,
  LOUIS_CLIENT_WINGS
} from '../../data/items.js';
import { MAX_ACCOUNT_SLOTS, MAX_STASH_SLOTS, MAX_GREMORY_SLOTS } from '../../../shared/rules.js';
import { svgIcon } from '../icons.js';
import { itemArt, portrait } from '../art.js';
import { sound } from '../../engine/audio.js';
import { escapeHtml } from '../../../shared/escape.js';
import { filterBagItems, isSpecialBagItem } from '../nduiFeatures.js';

export const inventoryPanelMethods = {
  renderInventory() {
    const s = this.state;
    const c = s.computed;
    const cls = s.classData;

    // Resolve exact selection by explicit location ('eq' vs 'bag') so duplicate/old UIDs can never collide!
    let sel = null;
    let isEquipped = false;
    let selSlot = null;

    if (this.selectedItemLoc === 'eq') {
      if (this.selectedSlot && s.equipment[this.selectedSlot]) {
        sel = s.equipment[this.selectedSlot];
        selSlot = this.selectedSlot;
        isEquipped = true;
      } else {
        for (const [sl, itm] of Object.entries(s.equipment)) {
          if (itm && itm.uid === this.selectedItemUid) {
            sel = itm; selSlot = sl; isEquipped = true; break;
          }
        }
      }
    } else if (this.selectedItemUid) {
      const found = s.inventory.find(i => i && i.uid === this.selectedItemUid);
      if (found) { sel = found; isEquipped = false; }
    }

    if (!sel) {
      if (s.inventory.length > 0 && s.inventory[0]) {
        sel = s.inventory[0];
        isEquipped = false;
        this.selectedItemLoc = 'bag';
        this.selectedSlot = null;
      } else {
        for (const [sl, itm] of Object.entries(s.equipment)) {
          if (itm) {
            sel = itm; isEquipped = true; selSlot = sl;
            this.selectedItemLoc = 'eq'; this.selectedSlot = sl;
            break;
          }
        }
      }
    }
    if (sel) this.selectedItemUid = sel.uid;

    const bagItems = s.inventory.filter(Boolean);
    const boxCount = bagItems.filter(i => i.isBox || i.slot === 'box').length;
    const gearCount = bagItems.length - boxCount;
    const specialCount = bagItems.filter(isSpecialBagItem).length;
    const commonCount = bagItems.filter(i => !i.isBox && i.slot !== 'box' && i.rarity === 'common').length;

    const shownBag = filterBagItems(bagItems, this.invFilter, this.invSearch);
    const gridSlotsTotal = (this.invFilter === 'all' && !this.invSearch) ? 32 : Math.max(8, Math.ceil(Math.max(1, shownBag.length) / 8) * 8);
    const emptyCellsCount = Math.max(0, gridSlotsTotal - shownBag.length);

    const jewelDock = Object.values(JEWEL_INFO).map(j => {
      const qty = s.jewels[j.id] || 0;
      return `
        <div class="jewel-dock-cell ${qty > 0 ? 'has-stock' : ''}" title="${j.name}: ${j.desc}" style="border-color:${qty > 0 ? j.color : '#323746'}">
          ${itemArt(j.id, 18)}
          <span class="jd-name" style="color:${qty > 0 ? j.color : '#94a3b8'}">${j.short}</span>
          <b class="jd-qty">${qty}</b>
        </div>
      `;
    }).join('');

    const activeTransmogs = getActiveTransmogList(s.transmog);
    const activeTmBySlot = new Map(activeTransmogs.map(t => [t.slot, t]));

    const paperdollOrder = ['wings', 'helm', 'pet', 'weapon', 'armor', 'offhand', 'gloves', 'pants', 'boots', 'ring', '_crest', 'trinket'];
    const paperdollHtml = paperdollOrder.map(slotKey => {
      if (slotKey === '_crest') {
        return `
          <div class="pd-crest" title="Nivel de Objeto Promedio & Poder">
            ${svgIcon('crown', 18, cls.color)}
            <div class="pdc-ilvl">iLvl <b>${c.iLvl}</b></div>
            <div class="pdc-sub">${cls.name} • Nv.${s.level}</div>
          </div>
        `;
      }
      const sl = SLOTS[slotKey];
      const itm = s.equipment[slotKey];
      if (!itm) {
        return `
          <div class="pd-slot empty" title="${sl.name} (Vacío)">
            ${svgIcon(sl.icon, 16, '#475569')}
            <span class="pd-tag">${sl.name}</span>
          </div>
        `;
      }
      const rar = RARITIES[itm.rarity] || RARITIES.common;
      const isSel = isEquipped && selSlot === sl.id;
      const ico = this.getItemIcon(itm, sl.id);
      const tagClass = itm.harmonyOpt ? 'harm' : itm.ancientSet ? 'anc' : (itm.excOptions?.length ? 'exc' : '');
      const tmSlot = activeTmBySlot.get(sl.id);
      const tmTitle = tmSlot ? ` • ✨ Transmog activo (${tmSlot.label})` : '';
      return `
        <button class="pd-slot equipped ${isSel ? 'selected' : ''}" data-loc="eq" data-slot="${sl.id}" data-uid="${escapeHtml(itm.uid)}" style="border-color:${rar.color};box-shadow:inset 0 0 12px ${rar.color}22" title="${escapeHtml(getItemDisplayName(itm) + tmTitle)} (doble clic para desequipar)">
          <span class="pd-top-lbl">${sl.name}${tmSlot ? ' ✨' : ''}</span>
          ${tagClass ? `<span class="pd-dot ${tagClass}"></span>` : ''}
          ${itm.plus > 0 ? `<span class="bc-plus">+${itm.plus}</span>` : ''}
          ${itemArt(ico, 35)}
          <span class="bc-lbl">${escapeHtml(itm.name)}</span>
        </button>
      `;
    }).join('');

    const selIsBox = !!(sel && (sel.isBox || sel.slot === 'box'));
    const selCanClass = !sel || selIsBox || canClassEquipItem(sel, s.classId);
    const selCanHarmony = !!(sel && !selIsBox && !sel.ancientSet && !sel.isSocket && !['ring', 'wings', 'pet', 'trinket'].includes(sel.slot));
    const canBless = sel && !selIsBox && sel.plus < 6 && (s.jewels.bless || 0) > 0;
    const canSoul  = sel && !selIsBox && sel.plus >= 6 && sel.plus < 9 && (s.jewels.soul || 0) > 0;
    const canLife  = sel && !selIsBox && (sel.addOpt || 0) < 16 && (s.jewels.life || 0) > 0;
    const blessHint = !sel || selIsBox ? '' : sel.plus >= 6 ? 'Máx +6' : `+${sel.plus}→+${sel.plus + 1} [${s.jewels.bless || 0}]`;
    const soulHint  = !sel || selIsBox ? '' : sel.plus < 6 ? 'Req. +6' : sel.plus >= 9 ? 'Máx +9' : `+${sel.plus}→+${sel.plus + 1} [${s.jewels.soul || 0}]`;
    const lifeHint  = !sel || selIsBox ? '' : (sel.addOpt || 0) >= 16 ? 'Máx +16' : `+${sel.addOpt || 0}→+${(sel.addOpt || 0) + 4} [${s.jewels.life || 0}]`;

    const r = this.lastBoxReveal;
    const revealBoxName = r ? (r.boxName || r.box?.name || 'Box of Kundun') : '';
    const revealHtml = (r && (r.item || r.zen || r.jewel)) ? `
      <div class="inv-reveal-card">
        <div class="irc-head">
          <div class="irc-title">${svgIcon('sparkle', 16, '#facc15')} ¡${escapeHtml(revealBoxName)} Abierta!</div>
          <button class="irc-close" id="btnCloseReveal" title="Cerrar aviso">✕</button>
        </div>
        <div class="irc-drops">
          ${r.item ? `<span class="irc-chip item" style="border-color:${(RARITIES[r.item.rarity] || RARITIES.common).color};color:${(RARITIES[r.item.rarity] || RARITIES.common).color}">${itemArt(this.getItemIcon(r.item), 22)} ${escapeHtml(getItemDisplayName(r.item))}</span>` : ''}
          ${r.zen ? `<span class="irc-chip zen">${svgIcon('coins', 13, '#facc15')} +${r.zen.toLocaleString()} Zen</span>` : ''}
          ${r.jewel ? `<span class="irc-chip jewel" style="border-color:${JEWEL_INFO[r.jewel]?.color || '#c084fc'};color:${JEWEL_INFO[r.jewel]?.color || '#c084fc'}">${itemArt(r.jewel, 18)} +${r.jewelQty || 1}x ${JEWEL_INFO[r.jewel]?.name || escapeHtml(r.jewel)}</span>` : ''}
        </div>
      </div>
    ` : '';

    const stashCount = Array.isArray(s.accountStash?.items) ? s.accountStash.items.length : 0;
    const gremoryCount = Array.isArray(s.gremory) ? s.gremory.length : 0;
    const heroHeaderHtml = `
      <div class="inv-hero-bar" style="border-color:${cls.color}66">
        <div class="ihb-id">
          <span class="ihb-crest" style="border-color:${cls.color};color:${cls.color}">${portrait(cls.id)}</span>
          <div>
            <div class="ihb-name" style="color:${cls.color}">${escapeHtml(s.playerName)} <span class="ihb-class">— ${cls.name}</span></div>
            <div class="ihb-sub">Nivel ${s.level}${s.masterLevel > 0 ? ` • Master ${s.masterLevel}` : ''} • ${c.activeSetBonus.length ? `<b style="color:#facc15">Set Activo (${c.activeSetBonus.length})</b>` : 'Arsenal de MU'}</div>
          </div>
        </div>
        <div class="ihb-stats">
          <div class="ihs-pill"><span>iLvl</span><b>${c.iLvl}</b></div>
          <div class="ihs-pill"><span>ATK</span><b style="color:#fca5a5">${Math.max(c.ap, c.sp)}</b></div>
          <div class="ihs-pill"><span>DEF</span><b style="color:#cbd5e1">${c.armor}</b></div>
          <div class="ihs-pill"><span>SD</span><b style="color:#facc15">${c.maxSd}</b></div>
          <div class="ihs-pill"><span>CRIT</span><b style="color:#fde047">${c.crit}%</b></div>
        </div>
      </div>

      <div class="inv-mode-tabs" role="tablist" aria-label="Inventario, Baúl, Guardarropa y Buzón">
        <button class="inv-mode-tab ${this.invTab === 'bag' ? 'active' : ''}" data-inv-mode="bag" role="tab" aria-selected="${this.invTab === 'bag'}">
          Mochila y Equipo <span class="inv-mode-badge">${bagItems.length}/32</span>
        </button>
        <button class="inv-mode-tab ${this.invTab === 'stash' ? 'active' : ''}" data-inv-mode="stash" role="tab" aria-selected="${this.invTab === 'stash'}">
          Baúl Compartido <span class="inv-mode-badge">${stashCount}/${MAX_STASH_SLOTS}</span>
        </button>
        <button class="inv-mode-tab ${this.invTab === 'wardrobe' ? 'active' : ''}" data-inv-mode="wardrobe" role="tab" aria-selected="${this.invTab === 'wardrobe'}">
          ✨ Guardarropa (Transmog)${activeTransmogs.length ? ` <span class="inv-mode-badge">${activeTransmogs.length}</span>` : ''}
        </button>
        <button class="inv-mode-tab ${this.invTab === 'gremory' ? 'active' : ''} ${gremoryCount > 0 ? 'has-alert' : ''}" data-inv-mode="gremory" role="tab" aria-selected="${this.invTab === 'gremory'}">
          📬 Buzón Gremory <span class="inv-mode-badge">${gremoryCount}/${MAX_GREMORY_SLOTS}</span>
        </button>
      </div>
    `;

    if (this.invTab === 'stash') {
      this.renderAccountStash(heroHeaderHtml);
      return;
    }
    if (this.invTab === 'wardrobe') {
      this.renderWardrobe(heroHeaderHtml);
      return;
    }
    if (this.invTab === 'gremory') {
      this.renderGremory(heroHeaderHtml);
      return;
    }

    const canStashSelected = !!(s.onlineMode && s.accountKey && sel && !isEquipped && (selIsBox || (sel.bind !== 'BoP' && !sel.bound)));
    const transmogBannerHtml = activeTransmogs.length ? `
      <div class="feedback-bar" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;border-color:#c084fc88;background:rgba(88,28,135,0.22)">
        <span>✨ <b>Transfiguración 3D activa</b> (${escapeHtml(activeTransmogs.map(t => t.label).join(' · '))}) — el aspecto 3D difiere del equipo real.</span>
        <button class="mini-act-btn" id="actClearTransmogQuick" title="Mostrar el aspecto real de tus ítems equipados (Gratis)">Restaurar aspecto real (Gratis)</button>
      </div>
    ` : '';

    this.bodyEl.innerHTML = `
      ${heroHeaderHtml}

      <div class="inv-vault-bar">
        <div class="zen-pill gold-medallion">${svgIcon('coins', 16, '#facc15')} <b>${s.zen.toLocaleString()}</b> <span>Zen</span></div>
        <div class="jewel-dock">${jewelDock}</div>
        <button class="mini-act-btn" id="actOpenShopFromInv" title="Comprar Pociones HP/MP/SD y Frascos de Banda">Tienda</button>
      </div>

      ${revealHtml}
      ${transmogBannerHtml}
      ${this.feedbackMsg ? `<div class="feedback-bar">${escapeHtml(this.feedbackMsg)}</div>` : ''}

      <div class="inv-layout">
        <div class="inv-left">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px">
            <div class="sec-label" style="margin:0">Equipo del héroe (11 ranuras)</div>
            ${this.onInspectItem ? `<button class="mini-act-btn" id="inspectHero3D" title="Ver tu personaje 3D con el equipo actual">${svgIcon('cube', 13, '#f2d6a1')} Ver mi PJ en 3D</button>` : ''}
          </div>
          <div class="mu-paperdoll">${paperdollHtml}</div>

          <div class="bag-head-row">
            <div class="inv-filter-tabs">
              <button class="inv-ftab ${this.invFilter === 'all' ? 'active' : ''}" data-invf="all">Todo (${bagItems.length}/32)</button>
              <button class="inv-ftab ${this.invFilter === 'gear' ? 'active' : ''}" data-invf="gear">Equipo (${gearCount})</button>
              <button class="inv-ftab ${this.invFilter === 'special' ? 'active' : ''}" data-invf="special">★ Exc / Anc (${specialCount})</button>
              <button class="inv-ftab ${this.invFilter === 'boxes' ? 'active' : ''} ${boxCount > 0 ? 'has-boxes' : ''}" data-invf="boxes">${svgIcon('box', 12, '#facc15')} Cajas (${boxCount})</button>
            </div>
            <div class="bag-tools">
              <input type="search" id="inpBagSearch" class="bag-search-input" value="${escapeHtml(this.invSearch)}" placeholder="🔍 Buscar ítem, Exc, set..." aria-label="Buscar en mochila" />
              ${bagItems.length > 1 ? `<button class="mini-act-btn" id="actSortBag" title="Ordenar cajas, rareza e iLvl">Ordenar</button>` : ''}
              ${commonCount > 0 ? `<button class="mini-act-btn danger" id="actSellCommons" title="Vender todos los objetos Comunes de la mochila">Vender Comunes (${commonCount})</button>` : ''}
            </div>
          </div>

          <div class="mu-bag-grid">
            ${shownBag.map(itm => {
              const isBox = !!(itm.isBox || itm.slot === 'box');
              const isToken = !!itm.isSetToken;
              const rar = RARITIES[itm.rarity] || RARITIES.common;
              const isSel = !isEquipped && sel?.uid === itm.uid;
              const canUse = isToken ? canClassEquipItem(itm, s.classId) : (isBox || canClassEquipItem(itm, s.classId));
              const eqMatch = !isBox && itm.slot ? s.equipment[itm.slot] : null;
              const isUpgrade = !isBox && canUse && (!eqMatch || (itm.iLvl || 0) > (eqMatch.iLvl || 0));
              const ico = this.getItemIcon(itm, itm.slot);
              const plusTxt = isToken ? 'SET' : isBox ? `+${itm.boxTier || 1}` : (itm.plus > 0 ? `+${itm.plus}` : '');
              const shortLbl = isToken ? (SLOTS[itm.tokenSlot]?.name || 'Ficha') : isBox ? `Kundun +${itm.boxTier || 1}` : itm.name;
              return `<button class="bag-cell mu-slot ${isBox ? 'is-box' : ''} ${!canUse ? 'wrong-class' : ''} ${isSel ? 'selected' : ''}" data-loc="bag" data-uid="${escapeHtml(itm.uid)}" style="border-color:${!canUse ? '#991b1b' : rar.color}" title="${escapeHtml(getItemDisplayName(itm))} (${isToken ? (canUse ? 'doble clic para canjear por pieza de tu clase' : `Grupo: ${formatAllowedClasses(itm.allowedClasses)}`) : isBox ? 'doble clic para abrir' : canUse ? 'doble clic para equipar' : `Requiere: ${formatAllowedClasses(itm.allowedClasses)}`})">
                ${isToken ? `<span class="bc-star" title="Ficha de Set compartida (${formatAllowedClasses(itm.allowedClasses)})">${canUse ? '🎖' : '✕'}</span>` : isBox ? `<span class="bc-star" title="Caja de Kundun abrible">✦</span>` : !canUse ? `<span class="bc-lock" title="Otra clase (${formatAllowedClasses(itm.allowedClasses)})">✕</span>` : (isUpgrade ? `<span class="bc-up" title="Mejora vs equipado">▲</span>` : '')}
                ${plusTxt ? `<span class="bc-plus">${plusTxt}</span>` : ''}
                ${itemArt(ico, 33)}
                <span class="bc-lbl">${escapeHtml(shortLbl)}</span>
              </button>`;
            }).join('')}
            ${Array.from({ length: emptyCellsCount }, () => `<div class="bag-cell mu-slot empty-vault"></div>`).join('')}
          </div>
          ${shownBag.length === 0 ? `<div class="empty-tip" style="margin-top:8px">${this.invSearch ? `Sin resultados para “${escapeHtml(this.invSearch)}”.` : this.invFilter === 'boxes' ? 'No tienes Cajas de Kundun aún. ¡Derrota mobs o jefes en el campo!' : this.invFilter === 'special' ? 'Aún no tienes piezas Excellent, Ancient, Socket o Épicas en tu mochila.' : 'Tu mochila está vacía. ¡Recoge botín en el mapa [F] o [Z]!'}</div>` : ''}
        </div>

        <div class="inv-right">
          <button class="btn-sub" id="backToBag">Volver al equipo y la mochila</button>
          ${sel && this.onInspectItem ? `<button class="btn-sub inspect-gear" id="inspectGear">${svgIcon('cube', 16, '#f2d6a1')} Inspeccionar en 3D</button>` : ''}
          ${this.renderItemTooltipHtml(sel, isEquipped)}
          ${sel ? `
            <div class="inv-actions">
              ${selIsBox ? `
                ${sel.isSetToken ? `
                  <button class="btn-gold btn-open-box" id="actOpenBox" ${this.openingBoxUid === sel.uid || !canClassEquipItem(sel, s.classId) ? 'disabled' : ''}>${svgIcon('sparkle', 16, '#1c1104')} ${!canClassEquipItem(sel, s.classId) ? `⛔ GRUPO ${formatAllowedClasses(sel.allowedClasses)}` : this.openingBoxUid === sel.uid ? 'CANJEANDO FICHA...' : `CANJEAR POR ${escapeHtml((SLOTS[sel.tokenSlot]?.name || 'SET').toUpperCase())} DE TU CLASE`}</button>
                  ${!canClassEquipItem(sel, s.classId) ? `<div class="class-lock-tip">Esta Ficha pertenece a ${formatAllowedClasses(sel.allowedClasses)}. Guárdala en el <b>Baúl Compartido</b> para un personaje secundario o véndela en la <b>Subasta [H]</b>.</div>` : ''}
                ` : `
                  <button class="btn-gold btn-open-box" id="actOpenBox" ${this.openingBoxUid === sel.uid ? 'disabled' : ''}>${svgIcon('sparkle', 16, '#1c1104')} ${this.openingBoxUid === sel.uid ? 'ABRIENDO CAJA...' : `ABRIR ${escapeHtml((sel.name || 'CAJA').toUpperCase())}`}</button>
                  <button class="btn-sub" id="actGoFusion">Fusionar 3x Cajas en Chaos Machine [G]</button>
                `}
                ${canStashSelected ? `<button class="btn-sub btn-stash-quick" id="actStashDeposit">Guardar en Baúl Compartido</button>` : ''}
                <button class="btn-danger" id="actSell">Vender (${(sel.value || 350).toLocaleString()} Zen)</button>
              ` : `
                ${!isEquipped
                  ? (selCanClass
                    ? `<button class="btn-gold" id="actEquip">Equipar en ${getSlotLabel(sel)}</button>`
                    : `<button class="btn-gold" id="actEquip" disabled>⛔ Requiere ${formatAllowedClasses(sel.allowedClasses)}</button>
                       <div class="class-lock-tip">Este objeto pertenece a otra clase (${formatAllowedClasses(sel.allowedClasses)}). Guárdalo en el <b>Baúl Compartido</b> para tus otros personajes o véndelo en la <b>Subasta [H]</b>.</div>`)
                  : `<div class="eq-tag">✓ Equipado en ${SLOTS[selSlot]?.name || getSlotLabel(sel)}</div>
                     <button class="btn-sub" id="actUnequip">Desequipar a Mochila</button>`}
                <div class="forge-strip">
                  <button class="forge-btn" id="actBless" ${canBless ? '' : 'disabled'} title="Subir +0 → +6">
                    ${svgIcon('gem', 13, '#f472b6')}
                    <span class="fb-name">Bless</span>
                    <span class="fb-hint">${blessHint}</span>
                  </button>
                  <button class="forge-btn" id="actSoul" ${canSoul ? '' : 'disabled'} title="Subir +6 → +9">
                    ${svgIcon('gem', 13, '#c084fc')}
                    <span class="fb-name">Soul</span>
                    <span class="fb-hint">${soulHint}</span>
                  </button>
                  <button class="forge-btn" id="actLife" ${canLife ? '' : 'disabled'} title="Añadir Opción +4..+16">
                    ${svgIcon('gem', 13, '#38bdf8')}
                    <span class="fb-name">Life</span>
                    <span class="fb-hint">${lifeHint}</span>
                  </button>
                </div>
                ${(s.jewels.harmony || 0) > 0 && selCanHarmony ? `<button class="btn-sub" id="actGoHarmony">★ Imbuir Opción Harmony Amarilla [G]</button>` : ''}
                ${sel.item380 && !sel.pvp380Opt ? `<button class="btn-sub" id="actGoPvp380">❖ Activar Opción Morada PvP 380 [G]</button>` : ''}
                ${sel.isSocket ? `<button class="btn-sub" id="actGoSocket">✦ Engarzar Seed Spheres Socket [G]</button>` : ''}
                ${sel.plus >= 9 && sel.plus < 15 ? `<button class="btn-gold" id="actGoChaos">Subir +${sel.plus}→+${sel.plus + 1} en Chaos Machine [G]</button>` : ''}
                ${canStashSelected ? `<button class="btn-sub btn-stash-quick" id="actStashDeposit">Guardar en Baúl Compartido</button>` : ''}
                ${!isEquipped ? `<button class="btn-danger" id="actSell">Vender (${(sel.value || 50).toLocaleString()} Zen)</button>` : ''}
              `}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    this.bodyEl.querySelector('#inspectGear')?.addEventListener('click', () => this.onInspectItem(sel, 'item'));
    this.bodyEl.querySelector('#inspectHero3D')?.addEventListener('click', () => this.onInspectItem(sel || null, 'hero'));
    this.bodyEl.querySelector('#actClearTransmogQuick')?.addEventListener('click', () => {
      const clearPatch = { hideHelm: false, helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null };
      this.transmogDraft = null;
      this.feedbackMsg = s.applyTransmog(clearPatch).msg;
      sound.playClick();
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-inv-mode]').forEach(b => {
      b.addEventListener('click', () => {
        this.invTab = b.dataset.invMode;
        this.feedbackMsg = '';
        sound.playClick();
        this.render();
      });
    });

    this.bodyEl.querySelector('#btnCloseReveal')?.addEventListener('click', () => {
      this.lastBoxReveal = null;
      this.render();
    });
    this.bodyEl.querySelector('#actOpenShopFromInv')?.addEventListener('click', () => {
      this.activePanel = 'shop';
      this.feedbackMsg = '';
      sound.playClick();
      this.render();
    });

    this.bodyEl.querySelectorAll('[data-invf]').forEach(b => {
      b.addEventListener('click', () => {
        this.invFilter = b.dataset.invf;
        sound.playClick();
        this.render();
      });
    });

    this.bodyEl.querySelector('#inpBagSearch')?.addEventListener('input', e => {
      const pos = e.target.selectionStart ?? e.target.value.length;
      this.invSearch = e.target.value;
      this.render();
      const nextInp = this.bodyEl.querySelector('#inpBagSearch');
      if (nextInp) {
        nextInp.focus({ preventScroll: true });
        try { nextInp.setSelectionRange(pos, pos); } catch {}
      }
    });

    this.bodyEl.querySelector('#backToBag').onclick = () => {
      const selected = this.bodyEl.querySelector('[data-loc].selected');
      if (selected) {
        selected.focus({ preventScroll: true });
        selected.scrollIntoView({ block: 'center' });
      } else {
        this.bodyEl.querySelector('.inv-left').scrollIntoView({ block: 'start' });
      }
    };

    const handleOpenBox = uid => {
      if (!uid || this.openingBoxUid === uid) return;
      const res = s.openBox(uid);
      if (!res.ok) {
        this.openingBoxUid = null;
        this.feedbackMsg = res.msg;
        this.render();
        return;
      }
      if (res.pending) {
        this.openingBoxUid = uid;
        this.feedbackMsg = res.msg;
        this.render();
        return;
      }
      this.openingBoxUid = null;
      this.feedbackMsg = '';
      this.lastBoxReveal = res;
      this.invFilter = 'all';
      if (res.item) {
        this.selectedItemLoc = 'bag';
        this.selectedSlot = null;
        this.selectedItemUid = res.item.uid;
      } else {
        this.selectedItemUid = null;
      }
      this.render();
    };

    this.bodyEl.querySelectorAll('[data-loc]').forEach(b => {
      b.addEventListener('click', () => {
        const key = `${b.dataset.loc}:${b.dataset.slot || ''}:${b.dataset.uid}`;
        const now = performance.now();
        const isDouble = this.lastBagClickKey === key && (now - this.lastBagClickAt) < 520;
        this.lastBagClickKey = isDouble ? '' : key;
        this.lastBagClickAt = now;

        if (isDouble) {
          if (b.dataset.loc === 'bag') {
            const clickedItm = s.inventory.find(i => i && i.uid === b.dataset.uid);
            if (clickedItm && (clickedItm.isBox || clickedItm.slot === 'box')) {
              handleOpenBox(clickedItm.uid);
              return;
            }
            const res = s.equipItem(b.dataset.uid);
            this.feedbackMsg = res.msg;
            if (res.ok && res.item) {
              this.selectedItemLoc = 'eq';
              this.selectedSlot = res.slot;
              this.selectedItemUid = res.item.uid;
            }
          } else if (b.dataset.loc === 'eq' && b.dataset.slot) {
            const res = s.unequipItem(b.dataset.slot);
            this.feedbackMsg = res.msg;
            if (res.ok) {
              this.selectedItemLoc = 'bag';
              this.selectedSlot = null;
              this.selectedItemUid = res.item?.uid || null;
            }
          }
          this.render();
          return;
        }

        this.selectedItemLoc = b.dataset.loc;
        this.selectedSlot = b.dataset.slot || null;
        this.selectedItemUid = b.dataset.uid;
        this.feedbackMsg = '';
        sound.playClick();
        this.render();
        if (window.matchMedia('(max-width: 880px)').matches) {
          this.bodyEl.querySelector('.inv-right').scrollIntoView({ block: 'start' });
          this.bodyEl.querySelector('#backToBag').focus({ preventScroll: true });
        }
      });
    });

    this.bodyEl.querySelector('#actOpenBox')?.addEventListener('click', () => {
      if (sel) handleOpenBox(sel.uid);
    });
    this.bodyEl.querySelector('#actGoFusion')?.addEventListener('click', () => {
      this.chaosTab = 'harmony';
      this.activePanel = 'chaos';
      this.feedbackMsg = '';
      sound.playClick();
      this.render();
    });
    this.bodyEl.querySelector('#actGoHarmony')?.addEventListener('click', () => {
      this.chaosTab = 'harmony';
      this.harmonyTargetUid = sel.uid;
      this.activePanel = 'chaos';
      this.feedbackMsg = '';
      sound.playClick();
      this.render();
    });
    this.bodyEl.querySelector('#actSortBag')?.addEventListener('click', () => {
      this.feedbackMsg = s.sortInventory().msg;
      this.render();
    });
    this.bodyEl.querySelector('#actSellCommons')?.addEventListener('click', () => {
      const res = s.sellCommonItems();
      this.feedbackMsg = res.msg;
      if (!isEquipped && !s.inventory.some(i => i && i.uid === this.selectedItemUid)) {
        this.selectedItemUid = null;
      }
      this.render();
    });
    this.bodyEl.querySelector('#actEquip')?.addEventListener('click', () => {
      if (!sel) return;
      const res = s.equipItem(sel.uid);
      this.feedbackMsg = res.msg;
      if (res.ok && res.item) {
        this.selectedItemLoc = 'eq';
        this.selectedSlot = res.slot;
        this.selectedItemUid = res.item.uid;
      }
      this.render();
    });
    this.bodyEl.querySelector('#actUnequip')?.addEventListener('click', () => {
      const res = s.unequipItem(selSlot);
      this.feedbackMsg = res.msg;
      if (res.ok) {
        this.selectedItemLoc = 'bag';
        this.selectedSlot = null;
        this.selectedItemUid = res.item?.uid || null;
      }
      this.render();
    });
    this.bodyEl.querySelector('#actBless')?.addEventListener('click', () => {
      this.feedbackMsg = s.applyJewel(sel, 'bless').msg;
      this.render();
    });
    this.bodyEl.querySelector('#actSoul')?.addEventListener('click', () => {
      this.feedbackMsg = s.applyJewel(sel, 'soul').msg;
      this.render();
    });
    this.bodyEl.querySelector('#actLife')?.addEventListener('click', () => {
      this.feedbackMsg = s.applyJewel(sel, 'life').msg;
      this.render();
    });
    this.bodyEl.querySelector('#actGoChaos')?.addEventListener('click', () => {
      this.chaosTab = 'upgrade';
      this.chaosTargetUid = sel.uid;
      this.activePanel = 'chaos';
      this.feedbackMsg = '';
      sound.playClick();
      this.render();
    });
    this.bodyEl.querySelector('#actGoPvp380')?.addEventListener('click', () => {
      this.chaosTab = 'sockets380';
      this.pvp380TargetUid = sel.uid;
      this.activePanel = 'chaos';
      this.feedbackMsg = '';
      sound.playClick();
      this.render();
    });
    this.bodyEl.querySelector('#actGoSocket')?.addEventListener('click', () => {
      this.chaosTab = 'sockets380';
      this.socketTargetUid = sel.uid;
      this.activePanel = 'chaos';
      this.feedbackMsg = '';
      sound.playClick();
      this.render();
    });
    this.bodyEl.querySelector('#actStashDeposit')?.addEventListener('click', () => {
      if (!sel) return;
      const res = s.stashDepositItem(sel.uid);
      this.selectedItemUid = null;
      this.feedbackMsg = res.msg;
      this.render();
    });
    this.bodyEl.querySelector('#actSell')?.addEventListener('click', () => {
      const res = s.sellItem(sel.uid);
      this.selectedItemUid = null;
      this.selectedItemLoc = 'bag';
      this.feedbackMsg = res.msg;
      this.render();
    });
  },

  renderWardrobe(heroHeaderHtml) {
    const s = this.state;
    const wardrobe = s.getUnlockedWardrobe();
    const cur = s.transmog || { hideHelm: false, helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null };
    if (!this.transmogDraft) this.transmogDraft = { ...cur };
    const draft = this.transmogDraft;

    const slotMeta = [
      { id: 'helm', label: 'Yelmo', bucket: 'sets' },
      { id: 'armor', label: 'Pecho', bucket: 'sets' },
      { id: 'pants', label: 'Pantalones', bucket: 'sets' },
      { id: 'gloves', label: 'Guantes', bucket: 'sets' },
      { id: 'boots', label: 'Botas', bucket: 'sets' },
      { id: 'weapon', label: 'Arma Principal', bucket: 'weapons' },
      { id: 'offhand', label: 'Escudo / Mano Izq.', bucket: 'offhands' },
      { id: 'wings', label: 'Alas / Capa', bucket: 'wings' }
    ];

    let paidChanges = 0;
    for (const sm of slotMeta) {
      const val = draft[sm.id] || null;
      if (val !== (cur[sm.id] || null) && val !== null) paidChanges++;
    }
    const costZen = paidChanges * 150;
    const hasDiff = !!draft.hideHelm !== !!cur.hideHelm || slotMeta.some(sm => (draft[sm.id] || null) !== (cur[sm.id] || null));

    const builtinSkinIds = LOUIS_CUSTOM_SKINS.map(x => x.id);
    const activeSkin = builtinSkinIds.includes(cur.armor) ? cur.armor : '';

    this.bodyEl.innerHTML = `
      ${heroHeaderHtml}
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      <div class="wardrobe-wrap">
        <div class="wardrobe-top-bar">
          <div>
            <b style="color:#f6d784">✨ Guardarropa de Cuenta (Transfiguración 3D)</b>
            <div class="muted">Cada set, arma, escudo o ala que obtengas se desbloquea permanentemente para todos tus personajes. <b>150 Zen</b> por ranura aplicada • <b>Ocultar Yelmo y Restaurar son gratis</b>.</div>
          </div>
          <div class="wardrobe-counts">
            <span class="cp-chip">Sets: <b>${wardrobe.sets.length}</b></span>
            <span class="cp-chip">Armas: <b>${wardrobe.weapons.length}</b></span>
            <span class="cp-chip">Escudos: <b>${wardrobe.offhands.length}</b></span>
            <span class="cp-chip">Alas: <b>${wardrobe.wings.length + LOUIS_CLIENT_WINGS.length}</b></span>
          </div>
        </div>

        <div class="wardrobe-slot-card" style="margin:10px 0 12px;border-color:rgba(129,140,248,0.45)">
          <div class="wsc-head" style="margin-bottom:8px">
            <b style="color:#c4b5fd">🎭 Skins Custom 3D (Cliente Louis S6 — Cuerpo Completo con 60 Huesos)</b>
            <span class="muted">${activeSkin ? `Activa: ${getWardrobeAppearanceLabel('set', activeSkin)}` : 'Conserva tu arma, alas y animaciones'}</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${LOUIS_CUSTOM_SKINS.map(sk => `
              <button type="button" class="${activeSkin === sk.id ? 'btn-gold' : 'btn-sub'}" data-louis-skin="${sk.id}" style="border-color:${sk.color}88">
                ${activeSkin === sk.id ? '✓ ' : '✦ '}${sk.name}
              </button>
            `).join('')}
            <button type="button" class="${!activeSkin ? 'btn-gold' : 'btn-sub'}" data-louis-skin="">
              Sin Skin (Gratis)
            </button>
          </div>
        </div>

        <label class="harm-check" style="margin:10px 0 12px">
          <input type="checkbox" id="chkHideHelm" ${draft.hideHelm ? 'checked' : ''} />
          <span>Ocultar Yelmo en el modelo 3D (<b>Gratis</b> — conserva todas las estadísticas de tu casco)</span>
        </label>

        <div class="wardrobe-grid">
          ${slotMeta.map(sm => {
            const baseOpts = wardrobe[sm.bucket] || [];
            const opts = sm.id === 'wings'
              ? [...new Set([...baseOpts, ...LOUIS_CLIENT_WINGS])]
              : sm.id === 'armor'
                ? [...new Set([...baseOpts, ...builtinSkinIds])]
                : baseOpts;
            const val = draft[sm.id] || '';
            const eqItm = s.equipment[sm.id];
            const disabledHelm = sm.id === 'helm' && draft.hideHelm;
            return `
              <div class="wardrobe-slot-card ${disabledHelm ? 'dimmed' : ''}">
                <div class="wsc-head">
                  <b>${sm.label}</b>
                  <span class="muted">${eqItm ? eqItm.name : 'Sin equipar'}</span>
                </div>
                <select class="wow-input" data-tm-slot="${sm.id}" ${disabledHelm ? 'disabled' : ''}>
                  <option value="">(Apariencia original del equipo)</option>
                  ${opts.map(k => `<option value="${k}" ${val === k ? 'selected' : ''}>${getWardrobeAppearanceLabel(sm.bucket === 'sets' ? 'set' : sm.id, k)}</option>`).join('')}
                </select>
              </div>
            `;
          }).join('')}
        </div>

        <div class="wardrobe-footer">
          <div class="zen-pill gold-medallion">${svgIcon('coins', 15, '#facc15')} Tu Zen: <b>${s.zen.toLocaleString()}</b> • Coste cambios: <b style="color:${costZen > s.zen ? '#f87171' : '#4ade80'}">${costZen.toLocaleString()} Zen</b></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn-sub" id="btnResetTransmog">Restaurar Original (Gratis)</button>
            <button class="btn-gold" id="btnApplyTransmog" ${(!hasDiff || costZen > s.zen) ? 'disabled' : ''}>
              ✨ Aplicar Transfiguración ${costZen > 0 ? `(-${costZen.toLocaleString()} Zen)` : '(Gratis)'}
            </button>
          </div>
        </div>
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-inv-mode]').forEach(b => {
      b.addEventListener('click', () => {
        this.invTab = b.dataset.invMode;
        this.transmogDraft = null;
        this.feedbackMsg = '';
        sound.playClick();
        this.render();
      });
    });
    this.bodyEl.querySelectorAll('[data-louis-skin]').forEach(b => {
      b.addEventListener('click', () => {
        const skinId = b.dataset.louisSkin || null;
        this.feedbackMsg = s.applyTransmog({ armor: skinId }).msg;
        this.transmogDraft = null;
        this.render();
      });
    });
    this.bodyEl.querySelector('#chkHideHelm')?.addEventListener('change', e => {
      this.transmogDraft.hideHelm = !!e.target.checked;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-tm-slot]').forEach(selEl => {
      selEl.addEventListener('change', () => {
        this.transmogDraft[selEl.dataset.tmSlot] = selEl.value || null;
        this.render();
      });
    });
    this.bodyEl.querySelector('#btnResetTransmog')?.addEventListener('click', () => {
      const clearPatch = { hideHelm: false, helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null };
      this.transmogDraft = { ...clearPatch };
      this.feedbackMsg = s.applyTransmog(clearPatch).msg;
      this.render();
    });
    this.bodyEl.querySelector('#btnApplyTransmog')?.addEventListener('click', () => {
      const patch = { ...this.transmogDraft };
      this.feedbackMsg = s.applyTransmog(patch).msg;
      this.transmogDraft = null;
      this.render();
    });
  },

  renderGremory(heroHeaderHtml) {
    const s = this.state;
    const entries = Array.isArray(s.gremory) ? s.gremory.filter(Boolean) : [];
    const bagFull = s.inventory.length >= 32;

    this.bodyEl.innerHTML = `
      ${heroHeaderHtml}
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      <div class="gremory-wrap">
        <div class="wardrobe-top-bar">
          <div>
            <b style="color:#facc15">📬 Buzón Gremory Case (MU Season 6)</b>
            <div class="muted">Cuando tu mochila está llena (32/32), tus premios de <b>Devil Square, Chaos Castle, Crywolf, Mítica+, Bóveda y Mercader Moss</b> se guardan aquí de forma segura (hasta ${MAX_GREMORY_SLOTS} envíos).</div>
          </div>
          ${entries.length > 0 ? `<button class="btn-gold" id="btnClaimAllGremory" ${bagFull ? 'disabled' : ''}>📬 Reclamar Todo (${entries.length})</button>` : ''}
        </div>

        ${entries.length === 0 ? `
          <div class="empty-tip" style="margin-top:12px">Tu Buzón Gremory Case está vacío. ¡Ningún objeto se perderá si tu mochila se llena durante un evento o mazmorra!</div>
        ` : `
          <div class="ah-table" style="margin-top:10px">
            ${entries.map(en => {
              const itm = en.item;
              const rar = RARITIES[itm?.rarity] || RARITIES.common;
              const ico = this.getItemIcon(itm, itm?.slot);
              return `
                <div class="ah-row">
                  <div style="display:flex;align-items:center;gap:10px">
                    <div class="tip-icon" style="width:40px;height:40px;border-color:${rar.color}">${itemArt(ico, 32)}</div>
                    <div>
                      <div style="font-weight:700;color:${rar.color}">${getItemDisplayName(itm)}</div>
                      <div class="muted">Origen: <b>${en.source || 'Evento del Reino'}</b> • iLvl ${itm?.iLvl || 1}</div>
                    </div>
                  </div>
                  <div class="ah-buy">
                    <button class="btn-gold" data-grm-claim="${en.id}" ${bagFull ? 'disabled' : ''} style="padding:5px 12px;font-size:12px">${bagFull ? 'Mochila 32/32' : 'Reclamar'}</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-inv-mode]').forEach(b => {
      b.addEventListener('click', () => {
        this.invTab = b.dataset.invMode;
        this.feedbackMsg = '';
        sound.playClick();
        this.render();
      });
    });
    this.bodyEl.querySelector('#btnClaimAllGremory')?.addEventListener('click', () => {
      this.feedbackMsg = s.claimAllGremory().msg;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-grm-claim]').forEach(b => {
      b.addEventListener('click', () => {
        this.feedbackMsg = s.claimGremoryItem(b.dataset.grmClaim).msg;
        this.render();
      });
    });
  },

  renderAccountStash(heroHeaderHtml) {
    const s = this.state;
    const isRegisteredOnline = !!(s.onlineMode && s.accountKey);
    const stash = s.accountStash || { zen: 0, jewels: { bless: 0, soul: 0, chaos: 0, life: 0, harmony: 0 }, items: [] };
    const stashItems = Array.isArray(stash.items) ? stash.items.filter(Boolean) : [];
    const bagItems = Array.isArray(s.inventory) ? s.inventory.filter(Boolean) : [];

    if (!isRegisteredOnline) {
      this.bodyEl.innerHTML = `
        ${heroHeaderHtml}
        <div class="stash-guest-callout">
          <h4>Baúl Compartido de Cuenta (hasta ${MAX_ACCOUNT_SLOTS} personajes)</h4>
          <p>El Baúl Compartido te permite transferir equipo BoE, Cajas de Kundun, todas tus Joyas (Bless, Soul, Chaos, Life y Harmony) y Zen entre los hasta <b>${MAX_ACCOUNT_SLOTS} personajes</b> de tu misma cuenta.</p>
          <p class="muted">Inicia sesión con una cuenta registrada para habilitar el Baúl Compartido y tus 7 ranuras de héroe en la nube.</p>
          <button class="btn-gold" id="btnStashGoLogin">Ir a iniciar sesión / Crear cuenta</button>
        </div>
      `;
      this.bodyEl.querySelectorAll('[data-inv-mode]').forEach(b => {
        b.addEventListener('click', () => {
          this.invTab = b.dataset.invMode;
          this.feedbackMsg = '';
          sound.playClick();
          this.render();
        });
      });
      this.bodyEl.querySelector('#btnStashGoLogin')?.addEventListener('click', () => {
        s.save(true);
        location.reload();
      });
      return;
    }

    let sel = null;
    let selFrom = this.stashSelLoc === 'bag' ? 'bag' : 'stash';
    if (this.stashSelUid) {
      if (selFrom === 'stash') sel = stashItems.find(i => i.uid === this.stashSelUid) || null;
      else sel = bagItems.find(i => i.uid === this.stashSelUid) || null;
    }
    if (!sel) {
      if (stashItems.length > 0) {
        sel = stashItems[0];
        selFrom = 'stash';
      } else if (bagItems.length > 0) {
        sel = bagItems[0];
        selFrom = 'bag';
      }
    }
    this.stashSelLoc = selFrom;
    this.stashSelUid = sel ? sel.uid : null;

    const selIsBox = !!(sel && (sel.isBox || sel.slot === 'box'));
    const selIsBop = !!(sel && !selIsBox && (sel.bind === 'BoP' || sel.bound));
    const emptyStashSlots = Math.max(0, MAX_STASH_SLOTS - stashItems.length);
    const bagEmptySlots = Math.max(0, Math.max(8, Math.ceil(Math.max(1, bagItems.length) / 8) * 8) - bagItems.length);

    const renderCell = (itm, loc) => {
      const isBox = !!(itm.isBox || itm.slot === 'box');
      const isBop = !isBox && (itm.bind === 'BoP' || itm.bound);
      const rar = RARITIES[itm.rarity] || RARITIES.common;
      const isSel = selFrom === loc && sel?.uid === itm.uid;
      const ico = this.getItemIcon(itm, itm.slot);
      const plusTxt = isBox ? `+${itm.boxTier || 1}` : (itm.plus > 0 ? `+${itm.plus}` : '');
      const shortLbl = isBox ? `Kundun +${itm.boxTier || 1}` : itm.name;
      const hint = loc === 'stash'
        ? `${getItemDisplayName(itm)} (doble clic para retirar a tu mochila)`
        : (isBop ? `${getItemDisplayName(itm)} (Ligado al personaje — BoP)` : `${getItemDisplayName(itm)} (doble clic para guardar en el Baúl)`);
      return `
        <button class="bag-cell mu-slot ${isBox ? 'is-box' : ''} ${isBop ? 'is-bop-locked' : ''} ${isSel ? 'selected' : ''}" data-stash-loc="${loc}" data-uid="${itm.uid}" style="border-color:${rar.color}" title="${hint}">
          ${isBop ? `<span class="bc-lock" title="Objeto ligado al personaje (BoP)">🔒</span>` : (isBox ? `<span class="bc-star">✦</span>` : '')}
          ${plusTxt ? `<span class="bc-plus">${plusTxt}</span>` : ''}
          ${itemArt(ico, 32)}
          <span class="bc-lbl">${shortLbl}</span>
        </button>
      `;
    };

    const jewelTilesHtml = Object.values(JEWEL_INFO).map(j => {
      const bagQty = s.jewels?.[j.id] || 0;
      const stashQty = stash.jewels?.[j.id] || 0;
      return `
        <div class="stash-jewel-tile" style="border-color:${stashQty > 0 ? j.color + '88' : 'rgba(88, 96, 118, 0.48)'}" title="${j.name}">
          ${itemArt(j.id, 22)}
          <span class="sjt-name" style="color:${j.color}">${j.short}</span>
          <div class="sjt-counts">Mochila: ${bagQty}<br>Baúl: <b>${stashQty}</b></div>
          <div class="sjt-btns">
            <button class="sjt-btn" data-stash-jact="withdraw" data-jkey="${j.id}" ${stashQty < 1 ? 'disabled' : ''} title="Retirar 1 ${j.name} a tu mochila">-1</button>
            <button class="sjt-btn" data-stash-jact="deposit" data-jkey="${j.id}" ${bagQty < 1 ? 'disabled' : ''} title="Guardar 1 ${j.name} en el Baúl">+1</button>
          </div>
        </div>
      `;
    }).join('');

    this.bodyEl.innerHTML = `
      ${heroHeaderHtml}
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}

      <div class="stash-currency-deck">
        <div class="stash-zen-card">
          <div class="stash-card-head">
            <span>Zen Compartido <span class="stash-acc-pill">@${escapeHtml(s.accountKey)}</span></span>
            ${svgIcon('coins', 15, '#facc15')}
          </div>
          <div class="stash-zen-balances">
            <div class="szb-pill"><span>Mochila (${escapeHtml(s.playerName)})</span><b>${s.zen.toLocaleString()}</b></div>
            <div class="szb-pill"><span>Baúl Compartido</span><b>${(stash.zen || 0).toLocaleString()}</b></div>
          </div>
          <div class="stash-zen-controls">
            <input id="stashZenInput" class="stash-zen-input" type="number" min="1" max="50000000" value="${this.stashZenDraft}" aria-label="Cantidad de Zen">
            <button class="mini-act-btn" id="btnStashZenDep" ${s.zen < 1 ? 'disabled' : ''}>Depositar</button>
            <button class="mini-act-btn" id="btnStashZenWdr" ${(stash.zen || 0) < 1 ? 'disabled' : ''}>Retirar</button>
          </div>
        </div>

        <div class="stash-jewels-card">
          <div class="stash-card-head">
            <span>Joyas Compartidas entre tus ${MAX_ACCOUNT_SLOTS} héroes</span>
            <span class="muted" style="font-size:11px;font-family:var(--font-ui)">-1 Retira · +1 Deposita</span>
          </div>
          <div class="stash-jewels-grid">${jewelTilesHtml}</div>
        </div>
      </div>

      <div class="stash-split">
        <div class="stash-grids-col">
          <div>
            <div class="sec-label">Baúl Compartido de Cuenta (${stashItems.length}/${MAX_STASH_SLOTS}) — Doble clic para retirar</div>
            <div class="mu-bag-grid">
              ${stashItems.map(itm => renderCell(itm, 'stash')).join('')}
              ${Array.from({ length: emptyStashSlots }, () => `<div class="bag-cell mu-slot empty-vault"></div>`).join('')}
            </div>
          </div>
          <div>
            <div class="sec-label">Tu Mochila (${bagItems.length}/32) — Doble clic en objetos BoE o Cajas para guardar</div>
            <div class="mu-bag-grid stash-bag-mini">
              ${bagItems.map(itm => renderCell(itm, 'bag')).join('')}
              ${Array.from({ length: bagEmptySlots }, () => `<div class="bag-cell mu-slot empty-vault"></div>`).join('')}
            </div>
          </div>
        </div>

        <div class="inv-right">
          ${this.renderItemTooltipHtml(sel, false)}
          ${sel ? `
            <div class="inv-actions">
              ${selFrom === 'stash'
                ? `<button class="btn-gold" id="actStashWithdrawBtn">← Retirar a la Mochila de ${escapeHtml(s.playerName)}</button>`
                : (selIsBop
                  ? `<div class="empty-tip" style="padding:10px;font-size:11.5px">🔒 Este objeto está Ligado al Recoger (BoP) y no puede transferirse entre personajes.</div>`
                  : `<button class="btn-gold" id="actStashDepositBtn">→ Guardar en el Baúl Compartido</button>`)}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-inv-mode]').forEach(b => {
      b.addEventListener('click', () => {
        this.invTab = b.dataset.invMode;
        this.feedbackMsg = '';
        sound.playClick();
        this.render();
      });
    });

    const zenInput = this.bodyEl.querySelector('#stashZenInput');
    zenInput?.addEventListener('input', () => { this.stashZenDraft = zenInput.value; });
    this.bodyEl.querySelector('#btnStashZenDep')?.addEventListener('click', () => {
      const amt = Math.floor(Number(zenInput?.value) || 0);
      this.stashZenDraft = String(amt || 500);
      const res = s.stashTransferZen('deposit', amt);
      if (!res.ok) { this.feedbackMsg = res.msg; this.render(); }
    });
    this.bodyEl.querySelector('#btnStashZenWdr')?.addEventListener('click', () => {
      const amt = Math.floor(Number(zenInput?.value) || 0);
      this.stashZenDraft = String(amt || 500);
      const res = s.stashTransferZen('withdraw', amt);
      if (!res.ok) { this.feedbackMsg = res.msg; this.render(); }
    });

    this.bodyEl.querySelectorAll('[data-stash-jact]').forEach(btn => {
      btn.addEventListener('click', () => {
        const res = s.stashTransferJewel(btn.dataset.stashJact, btn.dataset.jkey, 1);
        if (!res.ok) { this.feedbackMsg = res.msg; this.render(); }
      });
    });

    this.bodyEl.querySelectorAll('[data-stash-loc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const loc = btn.dataset.stashLoc;
        const uid = btn.dataset.uid;
        const key = `st:${loc}:${uid}`;
        const now = performance.now();
        const isDouble = this.lastBagClickKey === key && (now - this.lastBagClickAt) < 520;
        this.lastBagClickKey = isDouble ? '' : key;
        this.lastBagClickAt = now;

        this.stashSelLoc = loc;
        this.stashSelUid = uid;
        if (isDouble) {
          const res = loc === 'stash' ? s.stashWithdrawItem(uid) : s.stashDepositItem(uid);
          if (!res.ok) this.feedbackMsg = res.msg;
          this.render();
          return;
        }
        this.feedbackMsg = '';
        sound.playClick();
        this.render();
      });
    });

    this.bodyEl.querySelector('#actStashWithdrawBtn')?.addEventListener('click', () => {
      if (!sel) return;
      const res = s.stashWithdrawItem(sel.uid);
      if (!res.ok) { this.feedbackMsg = res.msg; this.render(); }
    });
    this.bodyEl.querySelector('#actStashDepositBtn')?.addEventListener('click', () => {
      if (!sel) return;
      const res = s.stashDepositItem(sel.uid);
      if (!res.ok) { this.feedbackMsg = res.msg; this.render(); }
    });
  }
};
