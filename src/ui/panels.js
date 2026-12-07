// All WoW x MU Season 6 Modal Panels & Character Creation Screen
import { CLASS_DATA, FACTION_DATA, MASTER_TREE } from '../data/classes.js';
import { ZONES, QUESTS, REPUTATIONS, getRepTier } from '../data/world.js';
import { RARITIES, SLOTS, JEWEL_INFO, CHAOS_RECIPES, getItemEffectiveStats, getItemDisplayName, getSlotLabel } from '../data/items.js';
import { getPvpRank } from '../game/state.js';
import { svgIcon } from './icons.js';
import { sound } from '../engine/audio.js';

export class PanelManager {
  constructor(state, onGameStarted) {
    this.state = state;
    this.onGameStarted = onGameStarted;
    this.activePanel = null;
    this.selectedItemUid = null;
    this.selectedItemLoc = 'bag'; // 'bag' | 'eq'
    this.selectedSlot = null;
    this.invFilter = 'all'; // 'all' | 'gear' | 'boxes'
    this.lastBoxReveal = null;
    this.chaosTab = 'recipes';
    this.chaosTargetUid = null;
    this.chaosUseHarmony = true;
    this.ahTab = 'browse';
    this.ahFilter = 'all';
    this.questTab = 'quests';
    this.talentTab = 'class';
    this.feedbackMsg = '';

    this.modalEl = document.getElementById('modalBackdrop');
    this.modalWinEl = this.modalEl?.querySelector('.modal-window');
    this.titleEl = document.getElementById('modalTitle');
    this.bodyEl = document.getElementById('modalBody');

    document.getElementById('modalClose')?.addEventListener('click', () => this.close());
    this.modalEl?.addEventListener('click', e => {
      if (e.target === this.modalEl) this.close();
    });

    this.initStartScreen();
  }

  getItemIcon(item, fallbackSlot = null) {
    if (!item) return SLOTS[fallbackSlot]?.icon || 'orb';
    if (item.isBox || item.slot === 'box') return 'box';
    const wk = item.weaponKind || '';
    const n = String(item.name || '');
    if (wk === 'bow' || /bow|ballesta/i.test(n)) return 'bow';
    if (wk === 'wand' || /staff|bastón|stick|cetro|scepter/i.test(n)) return 'staff';
    if (wk === 'fist' || /glove|claw|garra|puño/i.test(n)) return 'fist';
    if (item.slot === 'offhand' && /book|libro|tomo|grimorio/i.test(n)) return 'scroll';
    return SLOTS[item.slot]?.icon || SLOTS[fallbackSlot]?.icon || 'orb';
  }

  initStartScreen() {
    const startEl = document.getElementById('startScreen');
    const classGrid = document.getElementById('classSelectGrid');
    const detailEl = document.getElementById('classSelectDetail');
    const startBtn = document.getElementById('btnStartGame');
    const contBtn = document.getElementById('btnContinueGame');
    const statusBadge = document.getElementById('serverStatusBadge');
    const authErrEl = document.getElementById('authErrorMsg');
    const sessBanner = document.getElementById('savedSessionBanner');
    const sessText = document.getElementById('savedSessionText');
    const logoutBtn = document.getElementById('btnLogoutSession');

    let chosenClass = 'dk';
    let chosenFaction = 'alliance';
    let pendingAuthIntent = null; // { mode, name, classId, factionId }

    const refreshStartButtons = () => {
      const savedSess = this.state.net?.getSavedSession?.() || null;
      const savedChar = this.state.peekSave();
      const charTag = savedChar
        ? `${savedChar.playerName} (${CLASS_DATA[savedChar.classId]?.name || 'Héroe'} Niv.${savedChar.level}${savedChar.masterLevel ? ' ML ' + savedChar.masterLevel : ''})`
        : '';

      if (savedSess) {
        sessBanner?.classList.remove('hidden');
        if (sessText) sessText.textContent = `☁ Cuenta recordada: @${savedSess.username} (guardado en la nube)`;
        contBtn.classList.remove('hidden');
        contBtn.className = 'btn-gold';
        contBtn.textContent = charTag
          ? `▶ Continuar: ${charTag} • @${savedSess.username}`
          : `▶ Continuar Cuenta @${savedSess.username} (Nube)`;
        startBtn.className = 'btn-sub';
        startBtn.textContent = 'Nuevo Personaje (Invitado)';
      } else if (savedChar) {
        sessBanner?.classList.add('hidden');
        contBtn.classList.remove('hidden');
        contBtn.className = 'btn-gold';
        contBtn.textContent = `▶ Continuar: ${charTag}`;
        startBtn.className = 'btn-sub';
        startBtn.textContent = 'Crear Nuevo Personaje';
      } else {
        sessBanner?.classList.add('hidden');
        contBtn.classList.add('hidden');
        startBtn.className = 'btn-gold';
        startBtn.textContent = 'Entrar Online Rápido (1ª Persona)';
      }
    };

    refreshStartButtons();

    const enterGameUi = () => {
      startEl.classList.add('hidden');
      document.getElementById('gameHud').classList.remove('hidden');
      this.onGameStarted();
    };

    const showAuthErr = msg => {
      if (!authErrEl) return;
      authErrEl.textContent = msg || '';
      authErrEl.classList.toggle('hidden', !msg);
    };

    logoutBtn?.addEventListener('click', () => {
      this.state.net?.clearSavedSession?.();
      showAuthErr('');
      refreshStartButtons();
      sound.playClick();
    });

    // Wire live server status & auth callback
    if (this.state.net) {
      this.state.net.onStatusChange = (online, count) => {
        if (!statusBadge) return;
        if (online) {
          statusBadge.className = 'srv-badge online';
          statusBadge.textContent = `● Servidor Multijugador Online — ${count} jugador${count === 1 ? '' : 'es'} conectado${count === 1 ? '' : 's'}`;
        } else {
          statusBadge.className = 'srv-badge offline';
          statusBadge.textContent = '○ Conectando al servidor... (puedes entrar en modo local)';
        }
      };

      this.state.net.onAuthResult = res => {
        if (!res.ok) {
          if (res.tokenInvalid) refreshStartButtons();
          showAuthErr(res.error);
          return;
        }
        showAuthErr('');
        if (res.character) {
          this.state.applyCharacterData(res.character);
        } else {
          const init = pendingAuthIntent || { name: 'Aldric', classId: chosenClass, factionId: chosenFaction };
          this.state.newGame(init);
        }
        enterGameUi();
      };

      this.state.net.onAhResponse = res => {
        this.feedbackMsg = res.ok ? '¡Compra confirmada por el servidor!' : (res.error || 'No se pudo completar la compra.');
        if (this.activePanel === 'auction') this.render();
      };
    }

    const renderClassDetail = () => {
      const c = CLASS_DATA[chosenClass];
      detailEl.innerHTML = `
        <div class="cs-head">
          <div class="cs-icon" style="border-color:${c.color}">${svgIcon(c.skills[0].icon, 28, c.color)}</div>
          <div>
            <h3 style="color:${c.color}">${c.name} <span class="cs-sub">(${c.title})</span></h3>
            <div class="cs-meta">${c.role} • ${c.armorType} • Recurso: ${c.resource}</div>
          </div>
        </div>
        <p class="cs-desc">${c.description}</p>
        <div class="cs-skills">
          ${c.skills.map(sk => `<span class="cs-sk-pill">${svgIcon(sk.icon, 14, sk.color)} ${sk.name}</span>`).join('')}
        </div>
        <div class="cs-trees">Ramas de Talentos WoW: <b>${c.trees.map(t => t.name).join(' • ')}</b></div>
      `;
    };

    const renderGrid = () => {
      classGrid.innerHTML = Object.values(CLASS_DATA).map(c => `
        <button class="cls-card ${c.id === chosenClass ? 'selected' : ''}" data-cls="${c.id}" style="--cls-col:${c.color}">
          <span class="cc-ico">${svgIcon(c.skills[0].icon, 20, c.color)}</span>
          <span class="cc-name">${c.name}</span>
          <span class="cc-role">${c.role.split('/')[0].trim()}</span>
        </button>
      `).join('');
      classGrid.querySelectorAll('.cls-card').forEach(btn => {
        btn.addEventListener('click', () => {
          chosenClass = btn.dataset.cls;
          sound.playClick();
          renderGrid();
          renderClassDetail();
        });
      });
    };

    document.querySelectorAll('.faction-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        chosenFaction = btn.dataset.faction;
        document.querySelectorAll('.faction-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        sound.playClick();
      });
    });

    // 1. Continue Saved Character (Cloud session token first, or local save synced online!)
    contBtn.addEventListener('click', () => {
      showAuthErr('');
      const savedSess = this.state.net?.getSavedSession?.() || null;
      if (savedSess && this.state.net?.connected) {
        this.state.net.authenticate('auth_token', { token: savedSess.token });
        return;
      }
      const savedChar = this.state.peekSave();
      if (savedChar) {
        if (this.state.net?.connected) {
          this.state.net.authenticate('auth_guest', { name: savedChar.playerName, classId: savedChar.classId, factionId: savedChar.factionId, character: savedChar });
        } else if (this.state.loadSave()) {
          enterGameUi();
        }
      } else if (savedSess) {
        showAuthErr('Esperando conexión con el servidor para cargar tu cuenta en la nube...');
      }
    });

    // 2. Create New Character (Guest) — confirms before replacing an existing local save!
    startBtn.addEventListener('click', () => {
      showAuthErr('');
      const savedChar = this.state.peekSave();
      if (savedChar) {
        const ok = window.confirm(`¿Crear un personaje nuevo desde Nivel 1?\nEsto reemplazará tu guardado local de ${savedChar.playerName} (Niv.${savedChar.level}).`);
        if (!ok) return;
      }
      const name = document.getElementById('heroNameInput').value || 'Aldric';
      pendingAuthIntent = { name, classId: chosenClass, factionId: chosenFaction };
      if (this.state.net?.connected) {
        this.state.net.authenticate('auth_guest', { name, classId: chosenClass, factionId: chosenFaction, character: null });
      } else {
        this.state.newGame(pendingAuthIntent);
        enterGameUi();
      }
    });

    // 3. Register Persistent Server Account (optionally migrates existing local hero progress!)
    document.getElementById('btnRegisterOnline')?.addEventListener('click', () => {
      showAuthErr('');
      const username = document.getElementById('accUserInput')?.value || '';
      const password = document.getElementById('accPassInput')?.value || '';
      const name = document.getElementById('heroNameInput').value || username || 'Aldric';
      pendingAuthIntent = { name, classId: chosenClass, factionId: chosenFaction };
      if (!this.state.net?.connected) { showAuthErr('El servidor online no está conectado.'); return; }
      let importChar = null;
      const savedChar = this.state.peekSave();
      const hasProgress = savedChar && (savedChar.level > 1 || savedChar.xp > 0 || Object.keys(savedChar.completedQuests || {}).length > 0);
      if (hasProgress && window.confirm(`¿Guardar tu héroe local (${savedChar.playerName} Niv.${savedChar.level}) en esta nueva cuenta online?\nPulsa Cancelar para empezar un héroe nuevo desde Nivel 1.`)) {
        importChar = savedChar;
      }
      this.state.net.authenticate('auth_register', { username, password, name, classId: chosenClass, factionId: chosenFaction, character: importChar });
    });

    // 4. Login Persistent Server Account
    document.getElementById('btnLoginOnline')?.addEventListener('click', () => {
      showAuthErr('');
      const username = document.getElementById('accUserInput')?.value || '';
      const password = document.getElementById('accPassInput')?.value || '';
      if (!this.state.net?.connected) { showAuthErr('El servidor online no está conectado.'); return; }
      this.state.net.authenticate('auth_login', { username, password });
    });

    renderGrid();
    renderClassDetail();
  }

  open(panelName) {
    if (!this.state.started) return;
    if (this.activePanel === panelName) { this.close(); return; }
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.activePanel = panelName;
    this.feedbackMsg = '';
    this.modalEl.classList.remove('hidden');
    sound.playClick();
    this.render();
  }

  close() {
    this.activePanel = null;
    this.lastBoxReveal = null;
    this.modalWinEl?.classList.remove('wide-inv');
    this.modalEl.classList.add('hidden');
  }

  isOpen() {
    return !!this.activePanel;
  }

  renderItemTooltipHtml(item, isEquipped = false) {
    if (!item) return '<div class="empty-tip">Selecciona una casilla del equipo o de tu mochila para inspeccionar, equipar, forjar o abrir cajas.</div>';
    const rar = RARITIES[item.rarity] || RARITIES.common;
    const ico = this.getItemIcon(item, item.slot);
    const isBox = !!(item.isBox || item.slot === 'box');

    if (isBox) {
      const t = item.boxTier || 1;
      const tierInfo = [
        'Equipo Poco Común / Excelente (+2 a +4) + Zen + Joya (45%)',
        'Equipo Excelente Garantizado (+3 a +6) + Zen + Joya (62%)',
        'Equipo Excelente / Ancient (+5 a +7) + Abundante Zen + Joya (78%)',
        'Equipo Ancient / Legendario (+6 a +9) + Joya Segura + Chance Alas Lv.1',
        'Equipo Legendario / Ancient (+7 a +11) + 2x Joyas + Chance Alas Lv.2'
      ][Math.max(0, Math.min(4, t - 1))];
      return `
        <div class="wow-tip is-box-tip" style="border-color:${rar.color}">
          <div class="tip-head">
            <div class="tip-icon is-box" style="border-color:${rar.color}">${svgIcon(ico, 28, '#facc15')}</div>
            <div>
              <div class="wt-name" style="color:${rar.color}">${item.name}</div>
              <div class="wt-sub">${rar.name} • Caja de Botín • <b>Tier +${t}</b></div>
              <div class="wt-bind" style="color:#fde68a">Consumible — Haz clic en "Abrir" o doble clic</div>
            </div>
          </div>
          <div class="box-preview-box">
            <div class="bp-title">${svgIcon('sparkle', 14, '#facc15')} Contenido Posible</div>
            <div class="bp-desc">${tierInfo}</div>
          </div>
          ${item.flavor ? `<div class="wt-flav">"${item.flavor}"</div>` : ''}
          <div class="wt-val">Valor de venta si no deseas abrirla: <b>${(item.value || 350).toLocaleString()} Zen</b></div>
        </div>
      `;
    }

    const es = getItemEffectiveStats(item);
    const eq = this.state.equipment[item.slot];
    let cmpHtml = '';
    if (!isEquipped) {
      if (!eq) {
        cmpHtml = `<div class="wt-cmp" style="color:#facc15">★ Ranura [${getSlotLabel(item)}] vacía — ¡equipar ahora!</div>`;
      } else {
        const diff = (item.iLvl || 0) - (eq.iLvl || 0);
        const col = diff > 0 ? '#4ade80' : diff < 0 ? '#f87171' : '#94a3b8';
        const sym = diff > 0 ? `▲ +${diff}` : diff < 0 ? `▼ ${diff}` : '= 0';
        cmpHtml = `<div class="wt-cmp" style="color:${col}">${sym} iLvl vs equipado (${getItemDisplayName(eq)}, iLvl ${eq.iLvl})</div>`;
      }
    }

    const statCards = [
      es.ap ? `<div class="ts-pill"><span>Ataque</span><b style="color:#fca5a5">+${es.ap} AP</b></div>` : '',
      es.sp ? `<div class="ts-pill"><span>Magia</span><b style="color:#93c5fd">+${es.sp} SP</b></div>` : '',
      es.armor ? `<div class="ts-pill"><span>Defensa</span><b style="color:#cbd5e1">+${es.armor} DEF</b></div>` : '',
      es.hp ? `<div class="ts-pill"><span>Salud</span><b style="color:#86efac">+${es.hp} HP</b></div>` : '',
      es.crit ? `<div class="ts-pill"><span>Crítico</span><b style="color:#fde047">+${es.crit}%</b></div>` : '',
      es.haste ? `<div class="ts-pill"><span>Celeridad</span><b style="color:#67e8f9">+${es.haste}%</b></div>` : '',
      es.moveSpd ? `<div class="ts-pill"><span>Velocidad</span><b style="color:#fde047">+${Math.round(es.moveSpd * 100)}%</b></div>` : '',
      es.dmgRed ? `<div class="ts-pill"><span>Mitigación</span><b style="color:#60a5fa">-${Math.round(es.dmgRed * 100)}%</b></div>` : ''
    ].filter(Boolean).join('');

    return `
      <div class="wow-tip" style="border-color:${rar.color}">
        <div class="tip-head">
          <div class="tip-icon" style="border-color:${rar.color};box-shadow:inset 0 0 14px ${rar.color}33">${svgIcon(ico, 28, rar.color)}</div>
          <div>
            <div class="wt-name" style="color:${rar.color}">${getItemDisplayName(item)}</div>
            <div class="wt-sub">${rar.name} • ${getSlotLabel(item)} • <b>iLvl ${item.iLvl}</b></div>
            <div class="wt-bind">${item.bind === 'BoP' ? 'Se liga al recoger (BoP)' : 'Se liga al equipar (BoE — Subastable)'}</div>
          </div>
        </div>
        ${statCards ? `<div class="tip-stat-grid">${statCards}</div>` : ''}
        ${item.luck ? `<div class="wt-mu">✦ Luck (Crítico +3% & +15% éxito Soul/Chaos)</div>` : ''}
        ${item.addOpt ? `<div class="wt-mu">✦ Opción Adicional de Life: +${item.addOpt}</div>` : ''}
        ${item.ancientSet ? `<div class="wt-anc">★ Conjunto Ancient [${item.ancientSet}] (2p: +10% Poder/Exc, 4p: +12% Doble Daño)</div>` : ''}
        ${(item.excOptions || []).map(o => `<div class="wt-exc">◆ ${o.label}</div>`).join('')}
        ${item.flavor ? `<div class="wt-flav">"${item.flavor}"</div>` : ''}
        <div class="wt-val">Valor de venta: <b>${(item.value || 50).toLocaleString()} Zen</b>${cmpHtml}</div>
      </div>
    `;
  }

  render() {
    if (!this.activePanel) return;
    const prevScroll = this.bodyEl.scrollTop;
    this.modalWinEl?.classList.toggle('wide-inv', this.activePanel === 'inventory');
    const titles = {
      character: 'Personaje y Equipo (MU Season 6 × WoW)',
      inventory: 'Arsenal & Bóveda de MU (Equipo, Cajas de Kundun y Joyas)',
      talents:   'Árbol de Talentos WoW & Master Skill Tree S6',
      quests:    'Registro de Misiones y Reputaciones',
      dungeon:   'Buscador de Mazmorras, Bandas y PvP',
      chaos:     'Chaos Machine — Forja del Goblin de Noria',
      auction:   'Casa de Subastas del Reino',
      map:       'Mapa del Continente de MU (Viaje Rápido)',
      online:    'Reino Multijugador — Jugadores Conectados'
    };
    this.titleEl.textContent = titles[this.activePanel] || 'Panel';

    switch (this.activePanel) {
      case 'character': this.renderCharacter(); break;
      case 'inventory': this.renderInventory(); break;
      case 'talents':   this.renderTalents(); break;
      case 'quests':    this.renderQuests(); break;
      case 'dungeon':   this.renderDungeonFinder(); break;
      case 'chaos':     this.renderChaosMachine(); break;
      case 'auction':   this.renderAuctionHouse(); break;
      case 'map':       this.renderWorldMap(); break;
      case 'online':    this.renderOnlineRoster(); break;
    }
    this.bodyEl.scrollTop = prevScroll;
  }

  renderCharacter() {
    const s = this.state;
    const c = s.computed;
    const cls = s.classData;
    const rank = getPvpRank(s.honor);

    const slotCards = Object.values(SLOTS).map(sl => {
      const itm = s.equipment[sl.id];
      const rar = itm ? (RARITIES[itm.rarity] || RARITIES.common) : null;
      return `
        <div class="eq-slot ${itm ? 'clickable' : ''}" style="${rar ? `border-color:${rar.color}` : ''}" data-eq-slot="${sl.id}" title="${itm ? 'Clic para inspeccionar, mejorar o desequipar en Mochila [B]' : 'Ranura vacía'}">
          <div class="eq-ico">${svgIcon(sl.icon, 20, rar ? rar.color : '#64748b')}</div>
          <div class="eq-info">
            <div class="eq-label">${sl.name}</div>
            <div class="eq-name" style="color:${rar ? rar.color : '#64748b'}">${itm ? getItemDisplayName(itm) : 'Vacío'}</div>
            ${itm ? `<div class="eq-ilvl">iLvl ${itm.iLvl}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');

    this.bodyEl.innerHTML = `
      <div class="char-layout">
        <div class="char-left">
          <div class="char-banner" style="border-color:${cls.color}">
            <div>
              <h3 style="color:${cls.color}">${s.playerName} — ${cls.name} (${cls.title})</h3>
              <div class="muted">Nivel ${s.level}/60 ${s.masterLevel > 0 ? `• Master Lv.${s.masterLevel}/40` : ''} • ${s.factionData.name} • <b>Sin Resets</b></div>
            </div>
            <div class="ilvl-badge">iLvl <b>${c.iLvl}</b></div>
          </div>
          <div class="eq-grid">${slotCards}</div>
          ${c.activeSetBonus.length ? `<div class="set-box"><b>Bonos de Conjunto Ancient Activos:</b><br>${c.activeSetBonus.join('<br>')}</div>` : ''}
        </div>
        <div class="char-right">
          <h4>Atributos de Combate</h4>
          <div class="stat-list">
            <div><span>Vida Máxima</span><b>${c.maxHp}</b></div>
            <div><span>${cls.resource}</span><b>${c.maxMp}</b></div>
            <div><span>Poder de Ataque (AP)</span><b>${c.ap}</b></div>
            <div><span>Poder con Hechizos (SP)</span><b>${c.sp}</b></div>
            <div><span>Armadura</span><b>${c.armor}</b></div>
            <div><span>Golpe Crítico</span><b>${c.crit}%</b></div>
            <div><span>Celeridad (Haste)</span><b>${c.haste}%</b></div>
            <div><span>Daño Excelente (MU)</span><b style="color:#4ade80">${c.excRate}%</b></div>
            <div><span>Doble Daño (Ancient)</span><b style="color:#38bdf8">${c.doubleRate}%</b></div>
            <div><span>Reducción de Daño</span><b>${Math.round(c.dmgRed * 100)}%</b></div>
            <div><span>Robo de Vida</span><b>${Math.round(c.leech * 100)}%</b></div>
            <div><span>Velocidad Movimiento</span><b>${Math.round(c.moveSpd * 100)}%</b></div>
            <div><span>Rango PvP (${s.honor} Honor)</span><b style="color:#f87171">${rank.name}</b></div>
          </div>
          <div class="char-actions">
            <button class="btn-gold" id="btnSwitchChar">Cambiar Clase / Nuevo Héroe</button>
          </div>
        </div>
      </div>
    `;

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
      this.close();
      document.getElementById('startScreen').classList.remove('hidden');
      document.getElementById('gameHud').classList.add('hidden');
    });
  }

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
    const commonCount = bagItems.filter(i => !i.isBox && i.slot !== 'box' && i.rarity === 'common').length;

    const shownBag = bagItems.filter(itm => {
      const isBox = !!(itm.isBox || itm.slot === 'box');
      if (this.invFilter === 'boxes') return isBox;
      if (this.invFilter === 'gear') return !isBox;
      return true;
    });
    const gridSlotsTotal = this.invFilter === 'all' ? 32 : Math.max(8, Math.ceil(Math.max(1, shownBag.length) / 8) * 8);
    const emptyCellsCount = Math.max(0, gridSlotsTotal - shownBag.length);

    const jewelDock = Object.values(JEWEL_INFO).map(j => {
      const qty = s.jewels[j.id] || 0;
      return `
        <div class="jewel-dock-cell ${qty > 0 ? 'has-stock' : ''}" title="${j.name}: ${j.desc}" style="border-color:${qty > 0 ? j.color : '#323746'}">
          ${svgIcon('gem', 14, qty > 0 ? j.color : '#64748b')}
          <span class="jd-name" style="color:${qty > 0 ? j.color : '#94a3b8'}">${j.short}</span>
          <b class="jd-qty">${qty}</b>
        </div>
      `;
    }).join('');

    const paperdollOrder = ['wings', 'helm', 'ring', 'weapon', 'armor', 'offhand', 'gloves', '_crest', 'boots'];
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
      const tagClass = itm.ancientSet ? 'anc' : (itm.excOptions?.length ? 'exc' : '');
      return `
        <button class="pd-slot equipped ${isSel ? 'selected' : ''}" data-loc="eq" data-slot="${sl.id}" data-uid="${itm.uid}" style="border-color:${rar.color};box-shadow:inset 0 0 12px ${rar.color}22" title="${getItemDisplayName(itm)} (doble clic para desequipar)">
          <span class="pd-top-lbl">${sl.name}</span>
          ${tagClass ? `<span class="pd-dot ${tagClass}"></span>` : ''}
          ${itm.plus > 0 ? `<span class="bc-plus">+${itm.plus}</span>` : ''}
          ${svgIcon(ico, 20, rar.color)}
          <span class="bc-lbl">${itm.name.slice(0, 12)}</span>
        </button>
      `;
    }).join('');

    const selIsBox = !!(sel && (sel.isBox || sel.slot === 'box'));
    const canBless = sel && !selIsBox && sel.plus < 6 && (s.jewels.bless || 0) > 0;
    const canSoul  = sel && !selIsBox && sel.plus >= 6 && sel.plus < 9 && (s.jewels.soul || 0) > 0;
    const canLife  = sel && !selIsBox && (sel.addOpt || 0) < 16 && (s.jewels.life || 0) > 0;
    const blessHint = !sel || selIsBox ? '' : sel.plus >= 6 ? 'Máx +6' : `+${sel.plus}→+${sel.plus + 1} [${s.jewels.bless || 0}]`;
    const soulHint  = !sel || selIsBox ? '' : sel.plus < 6 ? 'Req. +6' : sel.plus >= 9 ? 'Máx +9' : `+${sel.plus}→+${sel.plus + 1} [${s.jewels.soul || 0}]`;
    const lifeHint  = !sel || selIsBox ? '' : (sel.addOpt || 0) >= 16 ? 'Máx +16' : `+${sel.addOpt || 0}→+${(sel.addOpt || 0) + 4} [${s.jewels.life || 0}]`;

    const r = this.lastBoxReveal;
    const revealHtml = r ? `
      <div class="inv-reveal-card">
        <div class="irc-head">
          <div class="irc-title">${svgIcon('sparkle', 16, '#facc15')} ¡${r.box.name} Abierta!</div>
          <button class="irc-close" id="btnCloseReveal" title="Cerrar aviso">✕</button>
        </div>
        <div class="irc-drops">
          ${r.item ? `<span class="irc-chip item" style="border-color:${(RARITIES[r.item.rarity] || RARITIES.common).color};color:${(RARITIES[r.item.rarity] || RARITIES.common).color}">${svgIcon(this.getItemIcon(r.item), 13, (RARITIES[r.item.rarity] || RARITIES.common).color)} ${getItemDisplayName(r.item)}</span>` : ''}
          ${r.zen ? `<span class="irc-chip zen">${svgIcon('coins', 13, '#facc15')} +${r.zen.toLocaleString()} Zen</span>` : ''}
          ${r.jewel ? `<span class="irc-chip jewel" style="border-color:${JEWEL_INFO[r.jewel]?.color || '#c084fc'};color:${JEWEL_INFO[r.jewel]?.color || '#c084fc'}">${svgIcon('gem', 13, JEWEL_INFO[r.jewel]?.color || '#c084fc')} +${r.jewelQty || 1}x ${JEWEL_INFO[r.jewel]?.name || r.jewel}</span>` : ''}
        </div>
      </div>
    ` : '';

    this.bodyEl.innerHTML = `
      <div class="inv-hero-bar" style="border-color:${cls.color}66">
        <div class="ihb-id">
          <span class="ihb-crest" style="border-color:${cls.color};color:${cls.color}">${svgIcon(cls.skills?.[0]?.icon || 'sword', 16, cls.color)}</span>
          <div>
            <div class="ihb-name" style="color:${cls.color}">${s.playerName} <span class="ihb-class">— ${cls.name}</span></div>
            <div class="ihb-sub">Nivel ${s.level}${s.masterLevel > 0 ? ` • Master ${s.masterLevel}` : ''} • ${c.activeSetBonus.length ? `<b style="color:#c084fc">Ancient Activo</b>` : 'Arsenal de MU'}</div>
          </div>
        </div>
        <div class="ihb-stats">
          <div class="ihs-pill"><span>iLvl</span><b>${c.iLvl}</b></div>
          <div class="ihs-pill"><span>ATK</span><b style="color:#fca5a5">${Math.max(c.ap, c.sp)}</b></div>
          <div class="ihs-pill"><span>DEF</span><b style="color:#cbd5e1">${c.armor}</b></div>
          <div class="ihs-pill"><span>HP</span><b style="color:#86efac">${c.maxHp}</b></div>
          <div class="ihs-pill"><span>CRIT</span><b style="color:#fde047">${c.crit}%</b></div>
        </div>
      </div>

      <div class="inv-vault-bar">
        <div class="zen-pill gold-medallion">${svgIcon('coins', 16, '#facc15')} <b>${s.zen.toLocaleString()}</b> <span>Zen</span></div>
        <div class="jewel-dock">${jewelDock}</div>
      </div>

      ${revealHtml}
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}

      <div class="inv-layout">
        <div class="inv-left">
          <div class="sec-label">Armadura & Ranuras del Héroe (doble clic para desequipar)</div>
          <div class="mu-paperdoll">${paperdollHtml}</div>

          <div class="bag-head-row">
            <div class="inv-filter-tabs">
              <button class="inv-ftab ${this.invFilter === 'all' ? 'active' : ''}" data-invf="all">Todo (${bagItems.length}/32)</button>
              <button class="inv-ftab ${this.invFilter === 'gear' ? 'active' : ''}" data-invf="gear">Equipo (${gearCount})</button>
              <button class="inv-ftab ${this.invFilter === 'boxes' ? 'active' : ''} ${boxCount > 0 ? 'has-boxes' : ''}" data-invf="boxes">${svgIcon('box', 12, '#facc15')} Cajas (${boxCount})</button>
            </div>
            <div class="bag-tools">
              ${bagItems.length > 1 ? `<button class="mini-act-btn" id="actSortBag" title="Ordenar cajas, rareza e iLvl">Ordenar</button>` : ''}
              ${commonCount > 0 ? `<button class="mini-act-btn danger" id="actSellCommons" title="Vender todos los objetos Comunes de la mochila">Vender Comunes (${commonCount})</button>` : ''}
            </div>
          </div>

          <div class="mu-bag-grid">
            ${shownBag.map(itm => {
              const isBox = !!(itm.isBox || itm.slot === 'box');
              const rar = RARITIES[itm.rarity] || RARITIES.common;
              const isSel = !isEquipped && sel?.uid === itm.uid;
              const eqMatch = !isBox && itm.slot ? s.equipment[itm.slot] : null;
              const isUpgrade = !isBox && (!eqMatch || (itm.iLvl || 0) > (eqMatch.iLvl || 0));
              const ico = this.getItemIcon(itm, itm.slot);
              const plusTxt = isBox ? `+${itm.boxTier || 1}` : (itm.plus > 0 ? `+${itm.plus}` : '');
              const shortLbl = isBox ? `Kundun +${itm.boxTier || 1}` : itm.name.slice(0, 10);
              return `<button class="bag-cell mu-slot ${isBox ? 'is-box' : ''} ${isSel ? 'selected' : ''}" data-loc="bag" data-uid="${itm.uid}" style="border-color:${rar.color}" title="${getItemDisplayName(itm)} (${isBox ? 'doble clic para abrir' : 'doble clic para equipar'})">
                ${isBox ? `<span class="bc-star" title="Caja de Kundun abrible">✦</span>` : (isUpgrade ? `<span class="bc-up" title="Mejora vs equipado">▲</span>` : '')}
                ${plusTxt ? `<span class="bc-plus">${plusTxt}</span>` : ''}
                ${svgIcon(ico, 20, isBox ? '#fde047' : rar.color)}
                <span class="bc-lbl">${shortLbl}</span>
              </button>`;
            }).join('')}
            ${Array.from({ length: emptyCellsCount }, () => `<div class="bag-cell mu-slot empty-vault"></div>`).join('')}
          </div>
          ${shownBag.length === 0 ? `<div class="empty-tip" style="margin-top:8px">${this.invFilter === 'boxes' ? 'No tienes Cajas de Kundun aún. ¡Derrota mobs o jefes en el campo!' : 'Tu mochila está vacía. ¡Recoge botín en el mapa [F] o [Z]!'}</div>` : ''}
        </div>

        <div class="inv-right">
          ${this.renderItemTooltipHtml(sel, isEquipped)}
          ${sel ? `
            <div class="inv-actions">
              ${selIsBox ? `
                <button class="btn-gold btn-open-box" id="actOpenBox">${svgIcon('sparkle', 16, '#1c1104')} ABRIR ${(sel.name || 'CAJA').toUpperCase()}</button>
                <button class="btn-danger" id="actSell">Vender Caja (${(sel.value || 350).toLocaleString()} Zen)</button>
              ` : `
                ${!isEquipped
                  ? `<button class="btn-gold" id="actEquip">Equipar en ${getSlotLabel(sel)}</button>`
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
                ${sel.plus >= 9 && sel.plus < 15 ? `<button class="btn-gold" id="actGoChaos">Subir +${sel.plus}→+${sel.plus + 1} en Chaos Machine [G]</button>` : ''}
                ${!isEquipped ? `<button class="btn-danger" id="actSell">Vender (${(sel.value || 50).toLocaleString()} Zen)</button>` : ''}
              `}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    this.bodyEl.querySelector('#btnCloseReveal')?.addEventListener('click', () => {
      this.lastBoxReveal = null;
      this.render();
    });

    this.bodyEl.querySelectorAll('[data-invf]').forEach(b => {
      b.addEventListener('click', () => {
        this.invFilter = b.dataset.invf;
        sound.playClick();
        this.render();
      });
    });

    const handleOpenBox = uid => {
      const res = s.openBox(uid);
      this.feedbackMsg = res.ok ? '' : res.msg;
      if (res.ok) {
        this.lastBoxReveal = res;
        this.invFilter = 'all';
        if (res.item) {
          this.selectedItemLoc = 'bag';
          this.selectedSlot = null;
          this.selectedItemUid = res.item.uid;
        } else {
          this.selectedItemUid = null;
        }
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
            if (res.ok) {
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
              this.selectedItemUid = res.item.uid;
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
      });
    });

    this.bodyEl.querySelector('#actOpenBox')?.addEventListener('click', () => {
      if (sel) handleOpenBox(sel.uid);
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
      const res = s.equipItem(sel.uid);
      this.feedbackMsg = res.msg;
      if (res.ok) {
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
        this.selectedItemUid = res.item.uid;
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
    this.bodyEl.querySelector('#actSell')?.addEventListener('click', () => {
      const res = s.sellItem(sel.uid);
      this.selectedItemUid = null;
      this.selectedItemLoc = 'bag';
      this.feedbackMsg = res.msg;
      this.render();
    });
  }

  renderTalents() {
    const s = this.state;
    const cls = s.classData;

    this.bodyEl.innerHTML = `
      <div class="tab-strip">
        <button class="tab-btn ${this.talentTab === 'class' ? 'active' : ''}" data-tt="class">Árboles de ${cls.name} (Pts: ${s.talentPoints})</button>
        <button class="tab-btn ${this.talentTab === 'master' ? 'active' : ''}" data-tt="master">Master Skill Tree S6 (Pts: ${s.masterPoints})</button>
      </div>
      ${this.talentTab === 'class' ? `
        <div class="talent-grid">
          ${cls.trees.map(tree => {
            const total = tree.nodes.reduce((a, n) => a + (s.talents[n.id] || 0), 0);
            return `
              <div class="talent-col">
                <div class="tc-head"><b>${tree.name}</b> <span>${total} pts</span></div>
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
      this.talentTab = b.dataset.tt; this.render();
    }));
    this.bodyEl.querySelectorAll('[data-node]').forEach(b => b.addEventListener('click', () => {
      if (s.investTalent(b.dataset.node)) this.render();
    }));
    this.bodyEl.querySelectorAll('[data-mnode]').forEach(b => b.addEventListener('click', () => {
      if (s.investMaster(b.dataset.mnode)) this.render();
    }));
  }

  renderQuests() {
    const s = this.state;
    const active = Object.keys(s.activeQuests);
    const available = Object.keys(QUESTS).filter(id => s.isQuestAvailable(id));
    const completed = Object.keys(s.completedQuests);

    const questCard = (qId, status) => {
      const q = QUESTS[qId];
      const aq = s.activeQuests[qId];
      const ready = status === 'active' && s.isQuestReady(qId);
      const r = q.rewards;
      return `
        <div class="q-card ${ready ? 'ready' : ''}">
          <div class="qc-top">
            <b>${ready ? '✓ ' : status === 'available' ? '! ' : ''}${q.title}</b>
            <span class="qc-zone">${ZONES[q.zone]?.name || q.zone} (Niv.${q.reqLv}+)</span>
          </div>
          <p class="qc-desc">${q.desc}</p>
          <div class="qc-obj">${q.objective.label} ${aq ? `— <b>${aq.progress}/${q.objective.count}</b>` : ''}</div>
          <div class="qc-rew">Recompensa: <b>${r.xp} XP</b> • <b>${r.zen} Zen</b> ${r.rep ? `• +${r.rep} Rep` : ''} ${r.item ? `• Objeto ${r.item.slot === 'wings' ? 'ALAS S6' : r.item.rarity.toUpperCase()}` : ''}</div>
          <div class="qc-act">
            ${status === 'available' ? `<button class="btn-gold" data-accept="${qId}">Aceptar Misión</button>` : ''}
            ${ready ? `<button class="btn-gold" data-complete="${qId}">¡Entregar y Reclamar Recompensa!</button>` : ''}
            ${status === 'active' && !ready ? `<button class="btn-sub" data-goto="${q.zone}">Viajar a ${ZONES[q.zone]?.name}</button>` : ''}
          </div>
        </div>
      `;
    };

    this.bodyEl.innerHTML = `
      <div class="tab-strip">
        <button class="tab-btn ${this.questTab === 'quests' ? 'active' : ''}" data-qt="quests">Misiones (${active.length} activas / ${available.length} disponibles)</button>
        <button class="tab-btn ${this.questTab === 'rep' ? 'active' : ''}" data-qt="rep">Reputaciones del Continente</button>
      </div>
      ${this.questTab === 'quests' ? `
        <div class="q-list">
          ${active.map(id => questCard(id, 'active')).join('')}
          ${available.map(id => questCard(id, 'available')).join('')}
          ${completed.length ? `<div class="sec-label">Completadas (${completed.length})</div><div class="muted">${completed.map(id => QUESTS[id]?.title).join(' • ')}</div>` : ''}
        </div>
      ` : `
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
      `}
    `;

    this.bodyEl.querySelectorAll('[data-qt]').forEach(b => b.addEventListener('click', () => { this.questTab = b.dataset.qt; this.render(); }));
    this.bodyEl.querySelectorAll('[data-accept]').forEach(b => b.addEventListener('click', () => { s.acceptQuest(b.dataset.accept); this.render(); }));
    this.bodyEl.querySelectorAll('[data-complete]').forEach(b => b.addEventListener('click', () => { s.completeQuest(b.dataset.complete); this.render(); }));
    this.bodyEl.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => { s.enterZone(b.dataset.goto); this.close(); }));
  }

  renderDungeonFinder() {
    const s = this.state;
    const instances = [
      {
        id: 'bloodcastle', tag: 'MAZMORRA (5-MAN REIMAGINADA)', color: '#ef4444',
        boss: 'Puerta de Cristal & Guardián del Puente',
        mech: 'Cruza el Puente de Sangre sobre lava, esquiva Pilares de Sangre rojos e interrumpe con [4] el Ritual del Arcángel.',
        loot: 'Equipo Épico +7, Joyas Bless/Soul/Chaos, Rep Orden del Arcángel.'
      },
      {
        id: 'kalima', tag: 'BANDA / RAID (NIV. 35–60)', color: '#a855f7',
        boss: 'Lord of Kundun (3 Fases)',
        mech: 'Esquiva Meteoro del Abismo y Nova de Sombras en 1ª persona. ¡INTERRUMPE [4] la Regeneración de Kundun o se curará!',
        loot: 'Conjuntos Ancient, Anillo Legendario, Joyas de Harmony & Chaos.'
      },
      {
        id: 'kanturu', tag: 'BANDA ENDGAME MASTER (NIV. 48–60)', color: '#22d3ee',
        boss: 'Nightmare (Maya) & Selupan de LaCleon',
        mech: 'Refinería helada con láseres AoE de Maya, tormenta venenosa de Selupan y regeneración glacial interrumpible.',
        loot: 'Botín Legendario Endgame, Master XP masiva y Materiales de Alas Nivel 3.'
      },
      {
        id: 'loren_pvp', tag: 'CAMPO DE BATALLA PvP & ARENA', color: '#f59e0b',
        boss: 'Alianza de la Luz vs Legión de Kundun (Escala a tu nivel)',
        mech: 'Captura los 3 altares (Puente Norte, Trono, Bastión) y vence Campeones IA de clases MU S6 (DK, DW, Elf Healer, RF).',
        loot: 'Puntos de Honor, Rango PvP (hasta Gran Mariscal) y Equipo PvP Épico.'
      }
    ];

    this.bodyEl.innerHTML = `
      <div class="df-intro">Selecciona una Mazmorra, Banda de Raid o Campo de Batalla PvP para teletransportarte de inmediato.</div>
      <div class="df-grid">
        ${instances.map(inst => {
          const z = ZONES[inst.id];
          return `
            <div class="df-card" style="border-left:4px solid ${inst.color}">
              <div class="df-tag" style="color:${inst.color}">${inst.tag}</div>
              <h4>${z.name}</h4>
              <div class="df-row"><b>Jefes / Encuentro:</b> ${inst.boss}</div>
              <div class="df-row"><b>Mecánicas WoW:</b> ${inst.mech}</div>
              <div class="df-row"><b>Recompensas:</b> ${inst.loot}</div>
              <button class="btn-gold" data-enter="${inst.id}" style="margin-top:8px">Entrar Ahora (Teletransporte)</button>
            </div>
          `;
        }).join('')}
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-enter]').forEach(b => b.addEventListener('click', () => {
      s.enterZone(b.dataset.enter);
      this.close();
    }));
  }

  renderChaosMachine() {
    const s = this.state;
    const allGear = [...Object.values(s.equipment).filter(Boolean), ...s.inventory].filter(i => i && !i.isBox && i.slot !== 'box');
    const eligible = allGear.filter(i => i.plus >= 9 && i.plus < 15);
    let target = eligible.find(i => i.uid === this.chaosTargetUid) || eligible[0] || null;
    if (target) this.chaosTargetUid = target.uid;

    this.bodyEl.innerHTML = `
      <div class="jewel-strip">
        <div class="zen-pill">${svgIcon('coins', 15, '#facc15')} <b>${s.zen.toLocaleString()} Zen</b></div>
        ${Object.values(JEWEL_INFO).map(j => `<div class="jewel-pill" style="border-color:${j.color}">${svgIcon('gem', 13, j.color)} ${j.short}: <b>${s.jewels[j.id] || 0}</b></div>`).join('')}
      </div>
      <div class="tab-strip">
        <button class="tab-btn ${this.chaosTab === 'recipes' ? 'active' : ''}" data-ct="recipes">Forjar Alas Lv.1–Lv.3 & Arcángel</button>
        <button class="tab-btn ${this.chaosTab === 'upgrade' ? 'active' : ''}" data-ct="upgrade">Subir Equipo +9 → +15</button>
      </div>
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      ${this.chaosTab === 'recipes' ? `
        <div class="chaos-grid">
          ${CHAOS_RECIPES.map(r => `
            <div class="chaos-card">
              <h4>${r.name}</h4>
              <p class="muted">${r.desc}</p>
              <div class="cc-cost">Coste: ${Object.entries(r.cost).map(([k, v]) => `<b>${v} ${k === 'zen' ? 'Zen' : JEWEL_INFO[k].short}</b>`).join(' + ')} • Éxito: <b style="color:#4ade80">${r.chance}%</b></div>
              <button class="btn-gold" data-craft="${r.id}">Combinar en Chaos Machine</button>
            </div>
          `).join('')}
        </div>
      ` : `
        <div class="chaos-up-box">
          <p class="muted">Primero sube cualquier objeto a <b>+9</b> usando Bless (+0→+6) y Soul (+6→+9) desde tu Mochila [B]. Luego tráelo aquí para alcanzar el brillo dorado <b>+10 a +15</b> en 1ª Persona.</p>
          ${eligible.length ? `
            <div class="bag-grid small-grid">
              ${eligible.map(itm => {
                const rar = RARITIES[itm.rarity];
                return `<button class="bag-cell ${target?.uid === itm.uid ? 'selected' : ''}" data-ctgt="${itm.uid}" style="border-color:${rar.color}">
                  ${svgIcon(SLOTS[itm.slot]?.icon || 'orb', 18, rar.color)}
                  <span class="bc-plus">+${itm.plus}</span>
                  <span class="bc-lbl">${itm.name.slice(0, 11)}</span>
                </button>`;
              }).join('')}
            </div>
            ${target ? `
              <div class="chaos-sel">
                <div>Seleccionado: <b style="color:${RARITIES[target.rarity].color}">${getItemDisplayName(target)}</b> → <b>+${target.plus + 1}</b></div>
                <label class="harm-check"><input type="checkbox" id="chkHarmony" ${this.chaosUseHarmony ? 'checked' : ''}/> Usar 1x Jewel of Harmony (protege el objeto si falla)</label>
                <button class="btn-gold" id="btnChaosUp">¡FORJAR +${target.plus + 1}!</button>
              </div>
            ` : ''}
          ` : `<div class="empty-tip">Aún no tienes objetos +9 a +14. ¡Usa Jewel of Bless y Soul en tu Mochila [B] para subir tu arma!</div>`}
        </div>
      `}
    `;

    this.bodyEl.querySelectorAll('[data-ct]').forEach(b => b.addEventListener('click', () => { this.chaosTab = b.dataset.ct; this.feedbackMsg = ''; this.render(); }));
    this.bodyEl.querySelectorAll('[data-craft]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.chaosCraftRecipe(b.dataset.craft).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-ctgt]').forEach(b => b.addEventListener('click', () => { this.chaosTargetUid = b.dataset.ctgt; this.render(); }));
    this.bodyEl.querySelector('#chkHarmony')?.addEventListener('change', e => { this.chaosUseHarmony = e.target.checked; });
    this.bodyEl.querySelector('#btnChaosUp')?.addEventListener('click', () => {
      this.feedbackMsg = s.chaosUpgradeHigh(target, this.chaosUseHarmony).msg;
      this.render();
    });
  }

  renderAuctionHouse() {
    const s = this.state;
    const list = s.auctionListings.filter(a => {
      if (this.ahFilter === 'all') return true;
      if (this.ahFilter === 'jewels') return a.type === 'jewel';
      if (this.ahFilter === 'epic') return a.type === 'item' && (a.item.rarity === 'epic' || a.item.rarity === 'legendary');
      return true;
    });
    const boeBag = s.inventory.filter(i => i && !i.isBox && i.slot !== 'box' && i.bind !== 'BoP');

    this.bodyEl.innerHTML = `
      <div class="jewel-strip">
        <div class="zen-pill">${svgIcon('coins', 15, '#facc15')} Tu Zen: <b>${s.zen.toLocaleString()} Zen</b></div>
        <div class="tab-strip" style="margin:0">
          <button class="tab-btn ${this.ahTab === 'browse' ? 'active' : ''}" data-aht="browse">Comprar (${s.auctionListings.length})</button>
          <button class="tab-btn ${this.ahTab === 'sell' ? 'active' : ''}" data-aht="sell">Vender BoE (${boeBag.length})</button>
        </div>
      </div>
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      ${this.ahTab === 'browse' ? `
        <div class="ah-filters">
          <button class="pill-btn ${this.ahFilter === 'all' ? 'active' : ''}" data-ahf="all">Todo</button>
          <button class="pill-btn ${this.ahFilter === 'epic' ? 'active' : ''}" data-ahf="epic">Épico / Legendario</button>
          <button class="pill-btn ${this.ahFilter === 'jewels' ? 'active' : ''}" data-ahf="jewels">Joyas de MU</button>
        </div>
        <div class="ah-table">
          ${list.map(a => {
            const name = a.type === 'item' ? getItemDisplayName(a.item) : a.name;
            const col = a.type === 'item' ? RARITIES[a.item.rarity].color : JEWEL_INFO[a.jewel].color;
            const meta = a.type === 'item' ? `iLvl ${a.item.iLvl} • ${getSlotLabel(a.item)}` : 'Joya de Mejora';
            return `
              <div class="ah-row">
                <div>
                  <div style="color:${col};font-weight:700">${name}</div>
                  <div class="muted">${meta} • Vendedor: ${a.seller}</div>
                </div>
                <div class="ah-buy">
                  <span class="ah-price">${a.buyout.toLocaleString()} Zen</span>
                  <button class="btn-gold" data-buy="${a.id}">Comprar Ya</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="muted" style="margin-bottom:8px">Publica tus objetos Ligados al Equipar (BoE). Otros aventureros los comprarán en segundos y recibirás el Zen directo.</div>
        <div class="ah-table">
          ${boeBag.map(itm => {
            const suggested = Math.round(itm.value * 1.45);
            return `
              <div class="ah-row">
                <div>
                  <div style="color:${RARITIES[itm.rarity].color};font-weight:700">${getItemDisplayName(itm)}</div>
                  <div class="muted">iLvl ${itm.iLvl} • Valor base ${itm.value} Zen</div>
                </div>
                <div class="ah-buy">
                  <button class="btn-gold" data-post="${itm.uid}" data-price="${suggested}">Subastar por ${suggested} Zen</button>
                </div>
              </div>
            `;
          }).join('') || '<div class="empty-tip">No tienes objetos BoE vendibles en tu mochila.</div>'}
        </div>
        ${s.myListings.length ? `<div class="sec-label" style="margin-top:10px">Tus Subastas Activas (${s.myListings.length})</div>` + s.myListings.map(m => `<div class="muted">• ${getItemDisplayName(m.item)} — ${m.buyout} Zen (esperando comprador...)</div>`).join('') : ''}
      `}
    `;

    this.bodyEl.querySelectorAll('[data-aht]').forEach(b => b.addEventListener('click', () => { this.ahTab = b.dataset.aht; this.feedbackMsg = ''; this.render(); }));
    this.bodyEl.querySelectorAll('[data-ahf]').forEach(b => b.addEventListener('click', () => { this.ahFilter = b.dataset.ahf; this.render(); }));
    this.bodyEl.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.buyAuction(b.dataset.buy).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-post]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.postAuction(b.dataset.post, b.dataset.price).msg;
      this.render();
    }));
  }

  renderWorldMap() {
    const s = this.state;
    const zones = Object.values(ZONES);
    this.bodyEl.innerHTML = `
      <div class="df-intro">Mapa del Continente de MU — Viaje rápido tipo Grifo / Portal entre zonas abiertas, mazmorras, bandas y PvP.</div>
      <div class="map-grid">
        ${zones.map(z => `
          <div class="map-card ${s.zoneId === z.id ? 'current' : ''}">
            <div class="mc-type">${z.type === 'open' ? 'ZONA ABIERTA' : z.type === 'dungeon' ? 'MAZMORRA' : z.type === 'raid' ? 'BANDA / RAID' : 'CAMPO PvP'}</div>
            <h4>${z.name}</h4>
            <div class="muted">${z.subtitle}</div>
            <div class="mc-rep">Reputación: ${REPUTATIONS[z.repId]?.name || '—'}</div>
            <button class="${s.zoneId === z.id ? 'btn-sub' : 'btn-gold'}" data-travel="${z.id}" style="margin-top:8px">
              ${s.zoneId === z.id ? 'Ubicación Actual (Reiniciar)' : 'Viajar Aquí'}
            </button>
          </div>
        `).join('')}
      </div>
    `;
    this.bodyEl.querySelectorAll('[data-travel]').forEach(b => b.addEventListener('click', () => {
      s.enterZone(b.dataset.travel);
      this.close();
    }));
  }

  renderOnlineRoster() {
    const s = this.state;
    const list = s.roster || [];
    this.bodyEl.innerHTML = `
      <div class="df-intro">
        Estado del Reino: <b style="color:${s.onlineMode ? '#4ade80' : '#f87171'}">${s.onlineMode ? 'CONECTADO EN TIEMPO REAL' : 'MODO LOCAL (OFFLINE)'}</b>
        • Cuenta: <b>${s.accountKey ? s.accountKey + ' (Guardado en Servidor)' : 'Invitado Online'}</b>
        • Jugadores activos: <b>${list.length}</b>
      </div>
      <div class="muted" style="margin-bottom:10px">
        ✦ Botín Personal compartido al matar jefes/monstruos juntos (+15% XP Co-op por aliado). Curas de Fairy Elf y Auras de Dark Lord se comparten con aliados cercanos. En <b>Valle de Loren</b> hay PvP real entre facciones.
      </div>
      <div class="ah-table">
        ${list.map(p => {
          const cls = CLASS_DATA[p.classId] || CLASS_DATA.dk;
          const fac = FACTION_DATA[p.factionId] || FACTION_DATA.alliance;
          const z = ZONES[p.zoneId];
          const isMe = p.id === s.myNetId;
          return `
            <div class="ah-row">
              <div>
                <div style="font-weight:700;color:${cls.color}">
                  ${p.name} ${isMe ? '<span style="color:#facc15">(Tú)</span>' : ''}
                  <span style="color:#efe5cf;font-weight:600">• Niv.${p.level}${p.masterLevel ? ' ML ' + p.masterLevel : ''} ${cls.name}</span>
                </div>
                <div class="muted"><span style="color:${fac.color}">${fac.name}</span> • Ubicación: <b>${z?.name || p.zoneId}</b></div>
              </div>
              <div class="ah-buy">
                ${!isMe && p.zoneId !== s.zoneId ? `<button class="btn-gold" data-joinzone="${p.zoneId}">Ir a ${z?.name || p.zoneId}</button>` : `<span class="muted">${isMe ? 'En línea' : 'Misma zona'}</span>`}
              </div>
            </div>
          `;
        }).join('') || '<div class="empty-tip">Conéctate al servidor multijugador para ver a los héroes del reino en vivo.</div>'}
      </div>
    `;
    this.bodyEl.querySelectorAll('[data-joinzone]').forEach(b => b.addEventListener('click', () => {
      s.enterZone(b.dataset.joinzone);
      this.close();
    }));
  }
}
