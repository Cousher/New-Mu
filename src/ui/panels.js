// All WoW x MU Season 6 Modal Panels & Character Creation Screen
import { CLASS_DATA, FACTION_DATA, MASTER_TREE } from '../data/classes.js';
import { ZONES, QUESTS, REPUTATIONS, getRepTier } from '../data/world.js';
import { LORE_CATEGORIES, LORE_ENTRIES, LORE_STONES, NPC_DIALOGUES } from '../data/lore.js';
import { RARITIES, SLOTS, JEWEL_INFO, CHAOS_RECIPES, SHOP_CATALOG, REP_REWARDS, ACHIEVEMENTS, getItemEffectiveStats, getItemDisplayName, getSlotLabel } from '../data/items.js';
import { getPvpRank } from '../game/state.js';
import { svgIcon } from './icons.js';
import { sound } from '../engine/audio.js';

export class PanelManager {
  constructor(state, onGameStarted, onShowcaseChange = null) {
    this.state = state;
    this.onGameStarted = onGameStarted;
    this.onShowcaseChange = onShowcaseChange;
    this.activePanel = null;
    this.selectedItemUid = null;
    this.selectedItemLoc = 'bag'; // 'bag' | 'eq'
    this.selectedSlot = null;
    this.invFilter = 'all'; // 'all' | 'gear' | 'boxes'
    this.lastBoxReveal = null;
    this.chaosTab = 'recipes';
    this.chaosTargetUid = null;
    this.harmonyTargetUid = null;
    this.chaosUseHarmony = true;
    this.ahTab = 'browse';
    this.ahFilter = 'all';
    this.questTab = 'quests';
    this.questFilter = 'all'; // 'all' | 'campaign' | 'zone'
    this.talentTab = 'class';
    this.onlineTab = 'roster';
    this.mapFilter = 'all';
    this.loreCat = 'all';
    this.selectedLoreId = 'lore_empire_mu';
    this.activeNpc = null;
    this.activeNpcReply = null;
    this.leaderboardData = null;
    this.leaderboardLoading = false;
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
        startBtn.textContent = 'Entrar a Lorencia';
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
        <div class="cs-trees">
          Ramas WoW: <b>${c.trees.map(t => t.name).join(' • ')}</b>
          ${c.combo ? ` &nbsp;|&nbsp; Combo MU: <b style="color:#38bdf8">${c.combo.name}</b>` : ''}
          ${c.proc ? ` &nbsp;|&nbsp; Proc WoW: <b style="color:#fde047">${c.proc.name}</b>` : ''}
        </div>
      `;
    };

    const renderGrid = () => {
      classGrid.innerHTML = Object.values(CLASS_DATA).map(c => `
        <button class="cls-card ${c.id === chosenClass ? 'selected' : ''}" data-cls="${c.id}" style="--cls-col:${c.color}">
          <span class="cc-ico">${svgIcon(c.skills[0].icon, 20, c.color)}</span>
          <span class="cc-meta"><span class="cc-name">${c.name}</span><span class="cc-role">${c.role.split('/')[0].trim()}</span></span>
        </button>
      `).join('');
      classGrid.querySelectorAll('.cls-card').forEach(btn => {
        btn.addEventListener('click', () => {
          chosenClass = btn.dataset.cls;
          sound.playClick();
          renderGrid();
          renderClassDetail();
          this.onShowcaseChange?.(chosenClass, chosenFaction);
        });
      });
    };

    document.querySelectorAll('.faction-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        chosenFaction = btn.dataset.faction;
        document.querySelectorAll('.faction-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        sound.playClick();
        this.onShowcaseChange?.(chosenClass, chosenFaction);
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
    this.state.talkingNpcId = null;
    this.activeNpc = null;
    this.activePanel = panelName;
    this.feedbackMsg = '';
    this.modalEl.classList.remove('hidden');
    sound.playClick();
    this.render();
  }

  openNpcDialogue(npc) {
    if (!this.state.started || !npc) return;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.state.notifyNpcTalked(npc.id);
    this.state.advanceTutorial('npc');
    this.state.talkingNpcId = npc.id;
    this.activeNpc = npc;
    this.activeNpcReply = null;
    this.activePanel = 'npc_dialog';
    this.feedbackMsg = '';
    this.modalEl.classList.remove('hidden');
    sound.playClick();
    this.render();
  }

  openLoreEntry(loreId) {
    if (!this.state.started) return;
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.state.advanceTutorial('lore');
    this.state.talkingNpcId = null;
    this.activeNpc = null;
    if (loreId && LORE_ENTRIES[loreId]) {
      this.selectedLoreId = loreId;
      this.loreCat = 'all';
    }
    this.activePanel = 'lore';
    this.feedbackMsg = '';
    this.modalEl.classList.remove('hidden');
    sound.playClick();
    this.render();
  }

  close() {
    this.activePanel = null;
    this.activeNpc = null;
    this.activeNpcReply = null;
    this.state.talkingNpcId = null;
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
              <div class="wt-bind" style="color:#fde68a">Consumible — Abre o fusiona 3x en Chaos Machine [G]</div>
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
      es.sd ? `<div class="ts-pill"><span>Escudo SD</span><b style="color:#facc15">+${es.sd} SD</b></div>` : '',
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
        ${item.harmonyOpt ? `<div class="wt-harm">★ ${item.harmonyOpt.label}</div>` : ''}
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
    this.modalWinEl?.classList.toggle('wide-inv', ['inventory', 'character', 'lore', 'map'].includes(this.activePanel));
    const titles = {
      character:  'Personaje, Atributos MU & Bonos de Set (S6 × WoW)',
      inventory:  'Arsenal & Bóveda de MU (Equipo, Cajas de Kundun y Joyas)',
      talents:    'Árbol de Talentos WoW & Master Skill Tree S6',
      quests:     'Campaña, Misiones, Reputaciones (8 Facciones) y Logros',
      dungeon:    'Buscador de Mazmorras, Bandas y PvP',
      chaos:      'Chaos Machine — Forja, Harmony y Fusión',
      auction:    'Casa de Subastas del Reino',
      shop:       'Tienda del Reino — Pociones HP/MP/SD y Frascos WoW',
      map:        'Atlas del Continente de MU — 13 Reinos (Viaje Rápido)',
      lore:       'Códice de Lore — Crónicas del Continente de MU',
      npc_dialog: this.activeNpc ? `${this.activeNpc.name} — ${this.activeNpc.title}` : 'Diálogo',
      online:     'Reino Multijugador — Grupo, Gremio y Ranking',
      trade:      'Comercio Directo entre Jugadores (Doble Confirmación MU)'
    };
    this.titleEl.textContent = titles[this.activePanel] || 'Panel';

    switch (this.activePanel) {
      case 'character':  this.renderCharacter(); break;
      case 'inventory':  this.renderInventory(); break;
      case 'talents':    this.renderTalents(); break;
      case 'quests':     this.renderQuests(); break;
      case 'dungeon':    this.renderDungeonFinder(); break;
      case 'chaos':      this.renderChaosMachine(); break;
      case 'auction':    this.renderAuctionHouse(); break;
      case 'shop':       this.renderShop(); break;
      case 'map':        this.renderWorldMap(); break;
      case 'lore':       this.renderLoreCodex(); break;
      case 'npc_dialog': this.renderNpcDialogue(); break;
      case 'online':     this.renderOnlineRoster(); break;
      case 'trade':      this.renderTrade(); break;
    }
    this.bodyEl.scrollTop = prevScroll;
  }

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
    const unlockedTitles = ACHIEVEMENTS.filter(a => s.achievements?.[a.id]).map(a => a.title);

    const slotCards = Object.values(SLOTS).map(sl => {
      const itm = s.equipment[sl.id];
      const rar = itm ? (RARITIES[itm.rarity] || RARITIES.common) : null;
      return `
        <div class="eq-slot ${itm ? 'clickable' : ''}" style="${rar ? `border-color:${rar.color}` : ''}" data-eq-slot="${sl.id}" title="${itm ? 'Clic para inspeccionar, mejorar o desequipar en Mochila [B]' : 'Ranura vacía'}">
          <div class="eq-ico">${svgIcon(sl.icon, 20, rar ? rar.color : '#64748b')}</div>
          <div class="eq-info">
            <div class="eq-label">${sl.name}</div>
            <div class="eq-name" style="color:${rar ? rar.color : '#64748b'}">${itm ? getItemDisplayName(itm) : 'Vacío'}</div>
            ${itm ? `<div class="eq-ilvl">iLvl ${itm.iLvl}${itm.harmonyOpt ? ' • <span style="color:#facc15">★H</span>' : ''}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');

    this.bodyEl.innerHTML = `
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      <div class="char-layout">
        <div class="char-left">
          <div class="char-banner" style="border-color:${cls.color}">
            <div>
              <h3 style="color:${cls.color}">${s.playerName} ${s.heroTitle ? `<span class="char-title-tag">&lt;${s.heroTitle}&gt;</span>` : ''}</h3>
              <div class="muted">${cls.name} (${cls.title}) • Niv.${s.level}/60 ${s.masterLevel > 0 ? `• ML ${s.masterLevel}/40` : ''} • ${s.factionData.name}</div>
            </div>
            <div class="ilvl-badge">iLvl <b>${c.iLvl}</b></div>
          </div>

          <!-- Classic MU Online Distributable Attributes -->
          <div class="mu-stats-panel">
            <div class="msp-head">
              <div>
                <b>Atributos MU Online</b>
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
            <div><span>Rango PvP (${s.honor} Honor)</span><b style="color:#f87171">${rank.name}</b></div>
            <div><span>DPS Pico / Combos MU</span><b style="color:#fde047">${s.records?.dpsPeak || 0} DPS • ${s.records?.combos || 0}</b></div>
          </div>

          <div class="title-picker">
            <label class="field-label" for="selHeroTitle">Título de Héroe (Desbloqueados: ${unlockedTitles.length}/${ACHIEVEMENTS.length})</label>
            <select id="selHeroTitle" class="title-select">
              <option value="">— Sin título —</option>
              ${unlockedTitles.map(t => `<option value="${t}" ${s.heroTitle === t ? 'selected' : ''}>&lt;${t}&gt;</option>`).join('')}
            </select>
          </div>

          <div class="char-actions">
            <button class="btn-sub" id="btnOpenAch">🏆 Ver Logros & Títulos</button>
            <button class="btn-gold" id="btnSwitchChar">Cambiar Clase / Nuevo Héroe</button>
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
      const tagClass = itm.harmonyOpt ? 'harm' : itm.ancientSet ? 'anc' : (itm.excOptions?.length ? 'exc' : '');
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
            <div class="ihb-sub">Nivel ${s.level}${s.masterLevel > 0 ? ` • Master ${s.masterLevel}` : ''} • ${c.activeSetBonus.length ? `<b style="color:#c084fc">Ancient Activo</b>` : c.muSetBonus?.length ? `<b style="color:#facc15">Set MU Activo</b>` : 'Arsenal de MU'}</div>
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

      <div class="inv-vault-bar">
        <div class="zen-pill gold-medallion">${svgIcon('coins', 16, '#facc15')} <b>${s.zen.toLocaleString()}</b> <span>Zen</span></div>
        <div class="jewel-dock">${jewelDock}</div>
        <button class="mini-act-btn" id="actOpenShopFromInv" title="Comprar Pociones HP/MP/SD y Frascos WoW">🧪 Tienda</button>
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
                <button class="btn-sub" id="actGoFusion">Fusionar 3x Cajas en Chaos Machine [G]</button>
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
                ${(s.jewels.harmony || 0) > 0 ? `<button class="btn-sub" id="actGoHarmony">★ Imbuir Opción Harmony Amarilla [G]</button>` : ''}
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
    const comboSeqTxt = cls.combo ? cls.combo.seq.map(i => `[${cls.skills[i]?.key}] ${cls.skills[i]?.name}`).join(' → ') : '';
    const respecCost = s.level < 10 ? 'Gratis (Nv.1-9)' : `${s.level * 40} Zen`;

    this.bodyEl.innerHTML = `
      <div class="tab-strip" style="justify-content:space-between;align-items:center">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="tab-btn ${this.talentTab === 'class' ? 'active' : ''}" data-tt="class">Árboles de ${cls.name} (Pts: ${s.talentPoints})</button>
          <button class="tab-btn ${this.talentTab === 'master' ? 'active' : ''}" data-tt="master">Master Skill Tree S6 (Pts: ${s.masterPoints})</button>
        </div>
        <button class="mini-act-btn" id="btnRespecTalents" title="Devuelve todos los puntos de talento invertidos">↺ Reiniciar Talentos (${respecCost})</button>
      </div>
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      ${cls.combo || cls.proc ? `
        <div class="class-mech-banner">
          ${cls.combo ? `<div><b style="color:#38bdf8">★ COMBO MU (${cls.combo.name}):</b> ${comboSeqTxt} → <span style="color:#fde047">Explosión AoE (+115% daño + 16% MP)</span></div>` : ''}
          ${cls.proc ? `<div><b style="color:#fde047">✦ PROC REACTIVO WoW (${cls.proc.name}):</b> ${cls.proc.desc} (${cls.proc.dur}s)</div>` : ''}
        </div>
      ` : ''}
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
      this.talentTab = b.dataset.tt; this.feedbackMsg = ''; this.render();
    }));
    this.bodyEl.querySelector('#btnRespecTalents')?.addEventListener('click', () => {
      this.feedbackMsg = s.respecTalents().msg;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-node]').forEach(b => b.addEventListener('click', () => {
      if (s.investTalent(b.dataset.node)) { this.feedbackMsg = ''; this.render(); }
    }));
    this.bodyEl.querySelectorAll('[data-mnode]').forEach(b => b.addEventListener('click', () => {
      if (s.investMaster(b.dataset.mnode)) { this.feedbackMsg = ''; this.render(); }
    }));
  }

  renderQuests() {
    const s = this.state;
    const allActive = Object.keys(s.activeQuests).filter(id => QUESTS[id]);
    const allAvail = Object.keys(QUESTS).filter(id => s.isQuestAvailable(id));
    const completed = Object.keys(s.completedQuests).filter(id => QUESTS[id]);
    const unlockedCount = ACHIEVEMENTS.filter(a => s.achievements?.[a.id]).length;
    const loreCount = Object.keys(s.discoveredLore || {}).length;
    const totalLore = Object.keys(LORE_ENTRIES).length;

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
            ${status === 'available' ? `<button class="btn-gold" data-accept="${qId}">Aceptar Misión</button>` : ''}
            ${ready ? `<button class="btn-gold" data-complete="${qId}">¡Entregar y Reclamar Recompensa!</button>` : ''}
            ${status === 'active' && !ready ? `<button class="btn-sub" data-goto="${q.zone}">Viajar a ${ZONES[q.zone]?.name}</button>` : ''}
          </div>
        </div>
      `;
    };

    this.bodyEl.innerHTML = `
      <div class="tab-strip">
        <button class="tab-btn ${this.questTab === 'quests' ? 'active' : ''}" data-qt="quests">Misiones (${allActive.length} activas / ${allAvail.length} disp.)</button>
        <button class="tab-btn ${this.questTab === 'rep' ? 'active' : ''}" data-qt="rep">Reputaciones & Intendente (8)</button>
        <button class="tab-btn ${this.questTab === 'achievements' ? 'active' : ''}" data-qt="achievements">🏆 Logros & Títulos (${unlockedCount}/${ACHIEVEMENTS.length})</button>
        <button class="tab-btn" id="btnJumpLoreTab">📜 Códice de Lore (${loreCount}/${totalLore}) [J]</button>
      </div>
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      ${this.questTab === 'quests' ? `
        <div class="ah-filters" style="margin-bottom:10px">
          <button class="pill-btn ${this.questFilter === 'all' ? 'active' : ''}" data-qf="all">Todas (${allActive.length + allAvail.length})</button>
          <button class="pill-btn ${this.questFilter === 'campaign' ? 'active' : ''}" data-qf="campaign">★ Campaña Principal (Actos I–VII)</button>
          <button class="pill-btn ${this.questFilter === 'zone' ? 'active' : ''}" data-qf="zone">Zona Actual (${ZONES[s.zoneId]?.name || ''})</button>
        </div>
        <div class="q-list">
          ${active.map(id => questCard(id, 'active')).join('')}
          ${available.map(id => questCard(id, 'available')).join('')}
          ${(!active.length && !available.length) ? '<div class="empty-tip">No hay misiones en este filtro. Cambia a "Todas" o viaja a otro reino en el Atlas [M].</div>' : ''}
          ${completed.length ? `<div class="sec-label" style="margin-top:8px">Completadas (${completed.length}/${Object.keys(QUESTS).length})</div><div class="muted">${completed.map(id => QUESTS[id]?.title).join(' • ')}</div>` : ''}
        </div>
      ` : this.questTab === 'rep' ? `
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
        <div class="df-intro">Completa hazañas de <b>MU Online Season 6</b> y <b>World of Warcraft</b> para ganar Zen, Joyas y <b>Títulos Equipables</b> visibles sobre tu héroe y en el chat del reino.</div>
        <div class="ach-grid">
          ${ACHIEVEMENTS.map(a => {
            const done = !!s.achievements?.[a.id];
            const equipped = s.heroTitle === a.title;
            const jTxt = a.rewardJewels ? Object.entries(a.rewardJewels).map(([k, v]) => `${v}x ${JEWEL_INFO[k]?.short || k}`).join(', ') : '';
            return `
              <div class="ach-card ${done ? 'done' : ''}">
                <div>
                  <div class="ach-head">
                    <b style="color:${done ? '#fde047' : '#cbd5e1'}">${done ? '🏆 ' : '🔒 '}${a.name}</b>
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
    this.bodyEl.querySelectorAll('[data-accept]').forEach(b => b.addEventListener('click', () => { s.acceptQuest(b.dataset.accept); this.render(); }));
    this.bodyEl.querySelectorAll('[data-complete]').forEach(b => b.addEventListener('click', () => { s.completeQuest(b.dataset.complete); this.render(); }));
    this.bodyEl.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => { s.enterZone(b.dataset.goto); this.close(); }));
    this.bodyEl.querySelectorAll('[data-buyrep]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.buyRepReward(b.dataset.buyrep).msg;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-equiptitle]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.equipTitle(b.dataset.equiptitle).msg;
      this.render();
    }));
  }

  renderDungeonFinder() {
    const s = this.state;
    const instances = [
      {
        id: 'bloodcastle', tag: 'MAZMORRA (5-MAN REIMAGINADA)', color: '#ef4444',
        boss: 'Puerta de Cristal & Guardián del Puente (2 Fases)',
        mech: '¡Destruye primero la Puerta de Cristal para romper el escudo -50% del Ángel Caído! Esquiva Pilares de Sangre e interrumpe con [4].',
        loot: 'Equipo Épico +7, Box of Kundun, Joyas Bless/Soul/Chaos, Rep Orden del Arcángel.'
      },
      {
        id: 'kalima', tag: 'BANDA / RAID (NIV. 35–60)', color: '#a855f7',
        boss: 'Lord of Kundun (3 Fases: 65% & 30% HP)',
        mech: 'Esquiva Meteoro del Abismo y Nova de Sombras en 1ª persona. ¡INTERRUMPE [4] la Regeneración de Kundun o se curará!',
        loot: 'Conjuntos Ancient, Anillo Legendario, Joyas de Harmony & Chaos.'
      },
      {
        id: 'kanturu', tag: 'BANDA ENDGAME MASTER (NIV. 48–60)', color: '#22d3ee',
        boss: 'Nightmare (Maya) & Selupan de LaCleon (3 Fases)',
        mech: 'Refinería helada con láseres AoE de Maya, tormenta venenosa de Selupan y regeneración glacial interrumpible.',
        loot: 'Botín Legendario Endgame, Master XP masiva y Materiales de Alas Nivel 3.'
      },
      {
        id: 'loren_pvp', tag: 'CAMPO DE BATALLA PvP & ARENA', color: '#f59e0b',
        boss: 'Alianza de la Luz vs Legión de Kundun (Escala a tu nivel)',
        mech: 'Captura los 3 altares (Puente Norte, Trono, Bastión) y vence Campeones PvP (Escudo SD absorbe 70% daño PvP).',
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

    let harmTarget = allGear.find(i => i.uid === this.harmonyTargetUid) || allGear[0] || null;
    if (harmTarget) this.harmonyTargetUid = harmTarget.uid;

    const boxCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const it of s.inventory) {
      if (it && (it.isBox || it.slot === 'box')) {
        const t = it.boxTier || 1;
        boxCounts[t] = (boxCounts[t] || 0) + 1;
      }
    }

    this.bodyEl.innerHTML = `
      <div class="jewel-strip">
        <div class="zen-pill">${svgIcon('coins', 15, '#facc15')} <b>${s.zen.toLocaleString()} Zen</b></div>
        ${Object.values(JEWEL_INFO).map(j => `<div class="jewel-pill" style="border-color:${j.color}">${svgIcon('gem', 13, j.color)} ${j.short}: <b>${s.jewels[j.id] || 0}</b></div>`).join('')}
      </div>
      <div class="tab-strip">
        <button class="tab-btn ${this.chaosTab === 'recipes' ? 'active' : ''}" data-ct="recipes">Alas Lv.1–Lv.3, Arcángel & Fruta</button>
        <button class="tab-btn ${this.chaosTab === 'upgrade' ? 'active' : ''}" data-ct="upgrade">Subir Equipo +9 → +15</button>
        <button class="tab-btn ${this.chaosTab === 'harmony' ? 'active' : ''}" data-ct="harmony">★ Harmony Amarilla & Fusión de Cajas</button>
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
      ` : this.chaosTab === 'upgrade' ? `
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
      ` : `
        <div class="harmony-split">
          <div>
            <div class="sec-label">★ Imbuir Opción Amarilla de Harmony (1x Harmony + 400 Zen)</div>
            <p class="muted" style="margin-bottom:8px">Selecciona cualquier arma, armadura o alas para añadir o reforjar una <b>Opción Amarilla MU</b> (Ignorar SD, Daño Crítico, Reducción de Daño, SD Máx...).</p>
            <div class="bag-grid small-grid">
              ${allGear.slice(0, 16).map(itm => {
                const rar = RARITIES[itm.rarity] || RARITIES.common;
                return `<button class="bag-cell ${harmTarget?.uid === itm.uid ? 'selected' : ''}" data-htgt="${itm.uid}" style="border-color:${rar.color}">
                  ${itm.harmonyOpt ? `<span class="bc-star" title="Tiene Harmony">★</span>` : ''}
                  ${itm.plus > 0 ? `<span class="bc-plus">+${itm.plus}</span>` : ''}
                  ${svgIcon(this.getItemIcon(itm, itm.slot), 18, rar.color)}
                  <span class="bc-lbl">${itm.name.slice(0, 10)}</span>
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
            ` : ''}
          </div>
          <div>
            <div class="sec-label">✦ Fusión de Box of Kundun (3x → Tier Superior)</div>
            <p class="muted" style="margin-bottom:8px">Combina <b>3 Cajas de Kundun</b> del mismo nivel + 1x Chaos para forjar una caja superior con mejor rareza y opciones Ancient/Legendarias.</p>
            <div class="fusion-list">
              ${[1, 2, 3, 4].map(t => {
                const cnt = boxCounts[t] || 0;
                const costZen = t * 350;
                const ready = cnt >= 3 && (s.jewels.chaos || 0) >= 1 && s.zen >= costZen;
                return `
                  <div class="fusion-card ${ready ? 'ready' : ''}">
                    <div>
                      <b style="color:#fde047">3x Box +${t} → Box of Kundun +${t + 1}</b>
                      <div class="muted">Tienes: <b style="color:${cnt >= 3 ? '#4ade80' : '#cbd5e1'}">${cnt}/3</b> • Coste: 1 Chaos + ${costZen} Zen</div>
                    </div>
                    <button class="${ready ? 'btn-gold' : 'btn-sub'}" data-fuse="${t}" ${ready ? '' : 'disabled'}>Fusionar</button>
                  </div>
                `;
              }).join('')}
            </div>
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
    this.bodyEl.querySelectorAll('[data-htgt]').forEach(b => b.addEventListener('click', () => { this.harmonyTargetUid = b.dataset.htgt; this.render(); }));
    this.bodyEl.querySelector('#chkHarmony')?.addEventListener('change', e => { this.chaosUseHarmony = e.target.checked; });
    this.bodyEl.querySelector('#btnChaosUp')?.addEventListener('click', () => {
      this.feedbackMsg = s.chaosUpgradeHigh(target, this.chaosUseHarmony).msg;
      this.render();
    });
    this.bodyEl.querySelector('#btnApplyHarmony')?.addEventListener('click', () => {
      this.feedbackMsg = s.applyHarmonyOption(harmTarget).msg;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-fuse]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.fuseKundunBoxes(Number(b.dataset.fuse)).msg;
      this.render();
    }));
  }

  renderShop() {
    const s = this.state;
    this.bodyEl.innerHTML = `
      <div class="jewel-strip">
        <div class="zen-pill gold-medallion">${svgIcon('coins', 15, '#facc15')} Tu Zen: <b>${s.zen.toLocaleString()} Zen</b></div>
        <div class="jewel-pill" style="border-color:#f87171">Pociones HP [Q]: <b>${s.hpPots}</b></div>
        <div class="jewel-pill" style="border-color:#60a5fa">Pociones MP [E]: <b>${s.mpPots}</b></div>
        <div class="jewel-pill" style="border-color:#facc15">Pociones SD [R]: <b>${s.sdPots ?? 0}</b></div>
      </div>
      <div class="df-intro">Lumen la Mercader de Lorencia te abastece de <b>Pociones HP/MP/SD</b> y <b>Frascos de Banda de 5 minutos estilo World of Warcraft</b>.</div>
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}
      <div class="shop-grid">
        ${SHOP_CATALOG.map(item => {
          const canBuy = s.zen >= item.cost;
          return `
            <div class="shop-card">
              <div class="sc-head">
                <div class="sc-ico" style="border-color:${item.color}">${svgIcon(item.icon, 20, item.color)}</div>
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
    `;
    this.bodyEl.querySelectorAll('[data-buyshop]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.buyShopItem(b.dataset.buyshop).msg;
      this.render();
    }));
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
    const allZones = Object.values(ZONES);
    const visitedCount = allZones.filter(z => s.visitedZones?.[z.id]).length;
    const zones = this.mapFilter === 'all' ? allZones
                : this.mapFilter === 'open' ? allZones.filter(z => z.type === 'open')
                : this.mapFilter === 'inst' ? allZones.filter(z => z.type === 'dungeon' || z.type === 'raid')
                : allZones.filter(z => z.type === 'pvp');

    this.bodyEl.innerHTML = `
      <div class="lore-progress-bar">
        <div><b>Atlas del Continente de MU</b> — Viaje rápido tipo Grifo / Portal entre los <b>13 Reinos 3D</b></div>
        <div style="color:#fde68a;font-family:var(--font-mono)">Reinos explorados: <b>${visitedCount}/${allZones.length}</b></div>
      </div>
      <div class="ah-filters" style="margin-bottom:10px">
        <button class="pill-btn ${this.mapFilter === 'all' ? 'active' : ''}" data-mf="all">Todos (${allZones.length})</button>
        <button class="pill-btn ${this.mapFilter === 'open' ? 'active' : ''}" data-mf="open">Continente Abierto (${allZones.filter(z => z.type === 'open').length})</button>
        <button class="pill-btn ${this.mapFilter === 'inst' ? 'active' : ''}" data-mf="inst">Mazmorras & Bandas (${allZones.filter(z => z.type === 'dungeon' || z.type === 'raid').length})</button>
        <button class="pill-btn ${this.mapFilter === 'pvp' ? 'active' : ''}" data-mf="pvp">PvP & Asedio (1)</button>
      </div>
      <div class="map-grid">
        ${zones.map(z => {
          const isCur = s.zoneId === z.id;
          const visited = !!s.visitedZones?.[z.id];
          const stones = LORE_STONES.filter(st => st.zoneId === z.id);
          const stonesRead = stones.filter(st => s.discoveredStones?.[st.id]).length;
          const npcCount = (z.npcs || []).length;
          return `
            <div class="map-card ${isCur ? 'current' : ''}">
              <div class="mc-head-row">
                <span class="mc-type">${z.type === 'open' ? 'REINO ABIERTO' : z.type === 'dungeon' ? 'MAZMORRA' : z.type === 'raid' ? 'BANDA / RAID' : 'CAMPO PvP'}</span>
                <span class="mc-badge ${visited ? 'visited' : 'unvisited'}">${visited ? '✓ Explorado' : '★ Nuevo'}</span>
              </div>
              <h4>${z.name}</h4>
              <div class="muted">${z.subtitle}</div>
              ${z.loreBlurb ? `<div class="mc-blurb">${z.loreBlurb}</div>` : ''}
              <div class="mc-meta-strip">
                <span>👤 ${npcCount} NPC${npcCount === 1 ? '' : 's'}</span>
                ${stones.length ? `<span>📜 Lore ${stonesRead}/${stones.length}</span>` : ''}
                ${z.bossName ? `<span style="color:#fca5a5">☠ ${z.bossName}</span>` : ''}
              </div>
              <div class="mc-rep">Facción: ${REPUTATIONS[z.repId]?.name || '—'}</div>
              <button class="${isCur ? 'btn-sub' : 'btn-gold'}" data-travel="${z.id}" style="margin-top:8px;width:100%">
                ${isCur ? 'Ubicación Actual (Reiniciar)' : `Viajar a ${z.name}`}
              </button>
            </div>
          `;
        }).join('')}
      </div>
    `;
    this.bodyEl.querySelectorAll('[data-mf]').forEach(b => b.addEventListener('click', () => {
      this.mapFilter = b.dataset.mf;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-travel]').forEach(b => b.addEventListener('click', () => {
      s.enterZone(b.dataset.travel);
      this.close();
    }));
  }

  renderLoreCodex() {
    const s = this.state;
    const allEntries = Object.values(LORE_ENTRIES);
    const unlockedCount = allEntries.filter(e => s.discoveredLore?.[e.id]).length;
    const stonesFound = LORE_STONES.filter(st => s.discoveredStones?.[st.id]).length;
    const filtered = this.loreCat === 'all' ? allEntries : allEntries.filter(e => e.cat === this.loreCat);
    let sel = LORE_ENTRIES[this.selectedLoreId];
    if (!sel || (this.loreCat !== 'all' && sel.cat !== this.loreCat)) {
      sel = filtered.find(e => s.discoveredLore?.[e.id]) || filtered[0] || allEntries[0];
      this.selectedLoreId = sel.id;
    }
    const selUnlocked = !!s.discoveredLore?.[sel.id];
    const selCat = LORE_CATEGORIES.find(c => c.id === sel.cat);

    this.bodyEl.innerHTML = `
      <div class="lore-progress-bar">
        <div><b>Crónicas del Continente de MU</b> — Descubre historia hablando con NPCs, explorando los 13 Reinos y leyendo Piedras de Lore [F].</div>
        <div style="color:#fde68a;font-family:var(--font-mono)">
          Códice: <b>${unlockedCount}/${allEntries.length}</b> • Piedras 3D: <b>${stonesFound}/${LORE_STONES.length}</b>
        </div>
      </div>
      <div class="tab-strip">
        <button class="tab-btn ${this.loreCat === 'all' ? 'active' : ''}" data-lc="all">Todo (${unlockedCount}/${allEntries.length})</button>
        ${LORE_CATEGORIES.map(c => {
          const catEntries = allEntries.filter(e => e.cat === c.id);
          const catDone = catEntries.filter(e => s.discoveredLore?.[e.id]).length;
          return `<button class="tab-btn ${this.loreCat === c.id ? 'active' : ''}" data-lc="${c.id}">${c.name} (${catDone}/${catEntries.length})</button>`;
        }).join('')}
      </div>
      <div class="lore-layout">
        <div class="lore-index">
          ${filtered.map(e => {
            const ok = !!s.discoveredLore?.[e.id];
            return `
              <button class="lore-item ${sel.id === e.id ? 'active' : ''} ${ok ? '' : 'locked'}" data-le="${e.id}">
                <div class="li-title">${ok ? '📜 ' : '🔒 '}${ok ? e.title : 'Crónica sin descubrir'}</div>
                <div class="li-sub">${ok ? e.subtitle : `Pista: ${e.source}`}</div>
              </button>
            `;
          }).join('')}
        </div>
        <div class="lore-reader">
          ${selUnlocked ? `
            <div class="lr-cat" style="color:${selCat?.color || '#f6d784'}">${selCat?.name || 'Crónica de MU'}</div>
            <div class="lr-title">${sel.title}</div>
            <div class="lr-sub">${sel.subtitle}</div>
            <div class="lr-body">
              ${sel.body.map(p => `<p>${p}</p>`).join('')}
            </div>
            <div class="lr-source">✦ Fuente registrada: <b>${sel.source}</b></div>
          ` : `
            <div class="lr-cat" style="color:#94a3b8">${selCat?.name || 'Crónica Sellada'}</div>
            <div class="lr-title" style="color:#94a3b8">🔒 Capítulo Aún No Descubierto</div>
            <div class="lr-sub">Las páginas de esta crónica siguen perdidas en el Continente de MU.</div>
            <div class="lr-body">
              <p>Explora los 13 reinos, conversa con sus habitantes o busca las <b>Piedras de Lore luminosas</b> marcadas con un rombo dorado en tu minimapa para descifrar este capítulo.</p>
            </div>
            <div class="lr-source">✦ Pista de hallazgo: <b>${sel.source}</b></div>
          `}
        </div>
      </div>
    `;

    this.bodyEl.querySelectorAll('[data-lc]').forEach(b => b.addEventListener('click', () => {
      this.loreCat = b.dataset.lc;
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-le]').forEach(b => b.addEventListener('click', () => {
      this.selectedLoreId = b.dataset.le;
      this.render();
    }));
  }

  renderNpcDialogue() {
    const s = this.state;
    const npc = this.activeNpc;
    if (!npc) { this.close(); return; }
    const dlg = NPC_DIALOGUES[npc.id] || {
      faction: npc.title || 'Habitante de MU',
      greeting: `¡Saludos, {name}! Que la luz te guíe en ${ZONES[s.zoneId]?.name || 'el continente'}.`,
      topics: []
    };
    const greeting = dlg.greeting.replaceAll('{name}', s.playerName || 'Héroe');
    const roleIcon = npc.role === 'shop' ? 'orb' : npc.role === 'chaos' ? 'sparkle' : npc.role === 'auction' ? 'crown' : npc.role === 'lore' ? 'scroll' : npc.role === 'dungeon' ? 'skull' : npc.role === 'pvp' ? 'sword' : 'shield';

    // Gather quests given by this NPC OR active talk_npc quests targeting this NPC!
    const npcQuestIds = new Set(npc.quests || []);
    for (const [qId] of Object.entries(s.activeQuests)) {
      const q = QUESTS[qId];
      if (q && q.objective.type === 'talk_npc' && q.objective.targetNpc === npc.id) npcQuestIds.add(qId);
    }
    const readyQuests = [...npcQuestIds].filter(id => s.isQuestReady(id));
    const availQuests = [...npcQuestIds].filter(id => s.isQuestAvailable(id));
    const activeQuests = [...npcQuestIds].filter(id => s.activeQuests[id] && !s.isQuestReady(id));

    // Determine optional direct service CTA
    let svc = dlg.service || null;
    if (!svc) {
      if (npc.role === 'shop') svc = { panel: 'shop', label: 'Abrir Tienda de Pociones [K]' };
      else if (npc.role === 'chaos') svc = { panel: 'chaos', label: 'Abrir Chaos Machine [G]' };
      else if (npc.role === 'auction') svc = { panel: 'auction', label: 'Abrir Casa de Subastas [H]' };
      else if (npc.role === 'dungeon' || npc.role === 'pvp') svc = { panel: 'dungeon', label: 'Buscador de Mazmorras y PvP [I]' };
      else if (npc.role === 'lore') svc = { panel: 'lore', label: 'Abrir Códice de Lore [J]' };
      else if (npc.role === 'map') svc = { panel: 'map', label: 'Abrir Atlas de los 13 Reinos [M]' };
      else if (npc.role === 'inventory') svc = { panel: 'inventory', label: 'Abrir Arsenal & Bóveda [B]' };
    }

    const renderMiniQuest = (qId, mode) => {
      const q = QUESTS[qId];
      if (!q) return '';
      const aq = s.activeQuests[qId];
      const r = q.rewards;
      const actTag = q.campaign ? `<span class="q-act-pill">${q.act || 'CAMPAÑA'}</span>` : '';
      return `
        <div class="q-card ${mode === 'ready' ? 'ready' : ''} ${q.campaign ? 'campaign' : ''}">
          <div class="qc-top">
            <b>${actTag}${mode === 'ready' ? '? ' : mode === 'avail' ? '! ' : '… '}${q.title}</b>
            <span class="qc-zone">${ZONES[q.zone]?.name || q.zone} (Niv.${q.reqLv}+)</span>
          </div>
          <p class="qc-desc">${q.desc}</p>
          <div class="qc-obj">${q.objective.label} ${aq ? `— <b>${aq.progress}/${q.objective.count}</b>` : ''}</div>
          <div class="qc-rew">Recompensa: <b>${r.xp.toLocaleString()} XP</b> • <b>${r.zen.toLocaleString()} Zen</b> ${r.rep ? `• +${r.rep} Rep` : ''} ${r.item ? `• ${r.item.slot === 'wings' ? 'ALAS S6' : r.item.rarity.toUpperCase()}` : ''}</div>
          <div class="qc-act">
            ${mode === 'avail' ? `<button class="btn-gold" data-npca="${qId}">Aceptar Misión</button>` : ''}
            ${mode === 'ready' ? `<button class="btn-gold" data-npcc="${qId}">¡Entregar y Reclamar Recompensa!</button>` : ''}
            ${mode === 'active' && q.zone !== s.zoneId ? `<button class="btn-sub" data-npcgoto="${q.zone}">Viajar a ${ZONES[q.zone]?.name}</button>` : ''}
          </div>
        </div>
      `;
    };

    this.bodyEl.innerHTML = `
      <div class="npc-dialog-head">
        <div class="npc-crest" style="border-color:${npc.color || '#d4af37'}">${svgIcon(roleIcon, 26, npc.color || '#f6d784')}</div>
        <div>
          <div class="npc-d-name">${npc.name}</div>
          <div class="npc-d-sub">${npc.title} • <b style="color:${npc.color || '#f6d784'}">${dlg.faction}</b> • ${ZONES[s.zoneId]?.name || ''}</div>
        </div>
      </div>

      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}

      <div class="npc-quote-box">“${greeting}”</div>

      ${this.activeNpcReply ? `
        <div class="npc-quote-box reply">
          <div class="npc-reply-q">Pregunta: ${this.activeNpcReply.q}</div>
          <div>“${this.activeNpcReply.a}”</div>
          ${this.activeNpcReply.loreTitle ? `<div style="margin-top:8px;font-size:11.5px;color:#fde047">📜 Capítulo disponible en Códice [J]: <b>${this.activeNpcReply.loreTitle}</b> <button class="btn-mini-link" data-openlore="${this.activeNpcReply.loreId}" style="margin-left:6px">Leer en Códice</button></div>` : ''}
        </div>
      ` : ''}

      ${svc ? `
        <div class="npc-service-bar">
          <button class="btn-gold" data-npcsvc="${svc.panel}">${svc.label}</button>
          <button class="btn-sub" data-npcsvc="quests">Ver Diario de Campaña [L]</button>
          <button class="btn-sub" data-npcsvc="lore">Códice de Lore [J]</button>
        </div>
      ` : ''}

      ${(readyQuests.length || availQuests.length || activeQuests.length) ? `
        <div class="sec-label">Misiones de ${npc.name}</div>
        <div class="q-list" style="margin-bottom:12px">
          ${readyQuests.map(id => renderMiniQuest(id, 'ready')).join('')}
          ${availQuests.map(id => renderMiniQuest(id, 'avail')).join('')}
          ${activeQuests.map(id => renderMiniQuest(id, 'active')).join('')}
        </div>
      ` : ''}

      ${(dlg.topics || []).length ? `
        <div class="sec-label">Conversación y Lore del Continente</div>
        <div class="npc-topics">
          ${dlg.topics.map((t, idx) => {
            const known = t.unlockLoreId ? !!s.discoveredLore?.[t.unlockLoreId] : false;
            return `
              <button class="npc-topic-btn" data-npctopic="${idx}">
                <span>💬 ${t.q}</span>
                ${t.unlockLoreId ? `<span class="npc-lore-tag ${known ? 'known' : ''}">${known ? '✓ En Códice' : '✦ Nuevo Lore'}</span>` : ''}
              </button>
            `;
          }).join('')}
        </div>
      ` : ''}
    `;

    this.bodyEl.querySelectorAll('[data-npcsvc]').forEach(b => b.addEventListener('click', () => {
      const target = b.dataset.npcsvc;
      this.activePanel = target;
      this.feedbackMsg = '';
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-npca]').forEach(b => b.addEventListener('click', () => {
      if (s.acceptQuest(b.dataset.npca)) {
        this.feedbackMsg = `¡Aceptaste la misión [${QUESTS[b.dataset.npca]?.title}]!`;
        this.render();
      }
    }));
    this.bodyEl.querySelectorAll('[data-npcc]').forEach(b => b.addEventListener('click', () => {
      const title = QUESTS[b.dataset.npcc]?.title || '';
      if (s.completeQuest(b.dataset.npcc)) {
        this.feedbackMsg = `¡Completaste [${title}] y reclamaste tus recompensas!`;
        this.render();
      }
    }));
    this.bodyEl.querySelectorAll('[data-npcgoto]').forEach(b => b.addEventListener('click', () => {
      s.enterZone(b.dataset.npcgoto);
      this.close();
    }));
    this.bodyEl.querySelectorAll('[data-npctopic]').forEach(b => b.addEventListener('click', () => {
      const t = (dlg.topics || [])[Number(b.dataset.npctopic)];
      if (!t) return;
      let loreTitle = '';
      if (t.unlockLoreId) {
        s.unlockLore(t.unlockLoreId, false);
        loreTitle = LORE_ENTRIES[t.unlockLoreId]?.title || '';
      }
      this.activeNpcReply = { q: t.q, a: t.a, loreId: t.unlockLoreId || null, loreTitle };
      sound.playClick();
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-openlore]').forEach(b => b.addEventListener('click', () => {
      this.openLoreEntry(b.dataset.openlore);
    }));
  }

  async loadLeaderboard() {
    if (this.leaderboardLoading) return;
    this.leaderboardLoading = true;
    try {
      const base = this.state.net?.getApiBase?.() || './';
      const resp = await fetch(`${base}api/leaderboard`);
      if (resp.ok) {
        const data = await resp.json();
        this.leaderboardData = Array.isArray(data.top) ? data.top : [];
      } else {
        this.leaderboardData = [];
      }
    } catch {
      this.leaderboardData = [];
    }
    this.leaderboardLoading = false;
    if (this.activePanel === 'online' && this.onlineTab === 'leaderboard') this.render();
  }

  renderOnlineRoster() {
    const s = this.state;
    const list = s.roster || [];
    const party = s.party;
    const guild = s.guild;
    const isLeader = party && party.leaderId === s.myNetId;
    const myGuildMember = guild?.members?.find(m => m.account === s.accountKey);
    const myGuildRank = myGuildMember?.rank || 'member';
    const canManageGuild = myGuildRank === 'leader' || myGuildRank === 'officer';

    if (this.onlineTab === 'leaderboard' && this.leaderboardData === null && !this.leaderboardLoading) {
      this.loadLeaderboard();
    }

    const lbRows = (this.leaderboardData || []).length
      ? this.leaderboardData
      : [{ playerName: s.playerName, classId: s.classId, level: s.level, masterLevel: s.masterLevel, iLvl: s.computed.iLvl, honor: s.honor, factionId: s.factionId }];

    this.bodyEl.innerHTML = `
      <div class="tab-strip" style="justify-content:space-between;align-items:center">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="tab-btn ${this.onlineTab === 'roster' ? 'active' : ''}" data-ot="roster">Jugadores & Grupo (${list.length})</button>
          <button class="tab-btn ${this.onlineTab === 'guild' ? 'active' : ''}" data-ot="guild">🏰 Gremio ${guild ? `[${guild.tag}]` : ''}</button>
          <button class="tab-btn ${this.onlineTab === 'leaderboard' ? 'active' : ''}" data-ot="leaderboard">🏆 Salón de la Fama</button>
        </div>
        ${(s.isAdmin || !s.onlineMode) ? `<button class="mini-act-btn" id="btnTriggerInvasion" title="Invocar Invasión Dorada (Admin / Local)">★ Invocar Invasión Dorada</button>` : ''}
      </div>
      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}

      ${this.onlineTab === 'roster' ? `
        <div class="df-intro">
          Estado del Reino: <b style="color:${s.onlineMode ? '#4ade80' : '#f87171'}">${s.onlineMode ? 'CONECTADO EN TIEMPO REAL' : 'MODO LOCAL (OFFLINE)'}</b>
          • Cuenta: <b>${s.accountKey ? '@' + s.accountKey + ' (Nube)' : 'Invitado Online'}</b>
          ${s.isAdmin ? ' • <b style="color:#facc15">★ ADMIN</b>' : ''}
        </div>

        <div class="party-box">
          <div class="party-box-head">
            <div>
              <b style="color:#93c5fd">⚔ Grupo Cooperativo (Party WoW)</b>
              <span class="muted"> • +25% XP Co-op, misiones compartidas, curas y auras en grupo</span>
            </div>
            <div>
              ${party
                ? `<button class="btn-danger" id="btnLeaveParty" style="padding:4px 10px;font-size:11.5px">Salir del Grupo</button>`
                : `<button class="btn-gold" id="btnCreateParty" style="padding:5px 12px;font-size:12px" ${s.onlineMode ? '' : 'disabled'}>+ Crear Grupo (Party)</button>`}
            </div>
          </div>
          ${party ? `
            <div class="ah-table">
              ${party.members.map(m => {
                const mc = CLASS_DATA[m.classId] || CLASS_DATA.dk;
                return `
                  <div class="ah-row">
                    <div>
                      <b style="color:${mc.color}">${m.isLeader ? '👑 ' : ''}${m.name}</b>
                      <span class="muted"> • Niv.${m.level} ${mc.name} • ${ZONES[m.zoneId]?.name || m.zoneId} • HP ${m.hp}/${m.maxHp} • SD ${m.sd || 0}/${m.maxSd || 100}</span>
                    </div>
                    <div class="ah-buy">
                      ${isLeader && m.id !== s.myNetId ? `<button class="mini-act-btn danger" data-kick="${m.id}">Expulsar</button>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `<div class="muted">Aún no estás en un grupo. Crea uno o invita a cualquier jugador conectado debajo.</div>`}
        </div>

        <div class="ah-table">
          ${list.map(p => {
            const cls = CLASS_DATA[p.classId] || CLASS_DATA.dk;
            const fac = FACTION_DATA[p.factionId] || FACTION_DATA.alliance;
            const z = ZONES[p.zoneId];
            const isMe = p.id === s.myNetId;
            const inMyParty = !!(party && party.members.some(m => m.id === p.id));
            return `
              <div class="ah-row">
                <div>
                  <div style="font-weight:700;color:${cls.color}">
                    ${p.guildTag ? `<span class="guild-tag-pill">[${p.guildTag}]</span> ` : ''}${p.name} ${p.heroTitle ? `<span style="color:#fde68a;font-size:11px">&lt;${p.heroTitle}&gt;</span>` : ''} ${isMe ? '<span style="color:#facc15">(Tú)</span>' : ''}
                    <span style="color:#efe5cf;font-weight:600">• Niv.${p.level}${p.masterLevel ? ' ML ' + p.masterLevel : ''} ${cls.name}</span>
                  </div>
                  <div class="muted"><span style="color:${fac.color}">${fac.name}</span> • Ubicación: <b>${z?.name || p.zoneId}</b></div>
                </div>
                <div class="ah-buy" style="gap:5px">
                  ${!isMe && !inMyParty && s.onlineMode ? `<button class="btn-sub" data-invite="${p.id}" style="padding:4px 8px;font-size:11.5px">+ Grupo</button>` : ''}
                  ${!isMe && s.onlineMode && s.accountKey && p.zoneId === s.zoneId ? `<button class="btn-sub" data-trade="${p.id}" style="padding:4px 8px;font-size:11.5px">🤝 Comerciar</button>` : ''}
                  ${!isMe && s.onlineMode && canManageGuild && !p.guildTag ? `<button class="btn-sub" data-ginvite="${p.id}" style="padding:4px 8px;font-size:11.5px">+ Gremio</button>` : ''}
                  ${!isMe && p.zoneId !== s.zoneId ? `<button class="btn-gold" data-joinzone="${p.zoneId}" style="padding:4px 8px;font-size:11.5px">Ir a ${z?.name || p.zoneId}</button>` : `<span class="muted">${isMe ? 'En línea' : inMyParty ? 'En Grupo' : ''}</span>`}
                </div>
              </div>
            `;
          }).join('') || '<div class="empty-tip">Conéctate al servidor multijugador para ver a los héroes del reino en vivo.</div>'}
        </div>

      ` : this.onlineTab === 'guild' ? `
        ${!s.onlineMode || !s.accountKey ? `
          <div class="empty-tip">Los Gremios (chat, rangos y banco compartido en SQLite) requieren iniciar sesión con una cuenta registrada en línea.</div>
        ` : !guild ? `
          ${s.pendingGuildInvite ? `
            <div class="party-box" style="border-color:#d4af37">
              <div><b>🏰 Invitación pendiente:</b> ${s.pendingGuildInvite.fromName} te invitó a unirte a <b>[${s.pendingGuildInvite.guildTag}] ${s.pendingGuildInvite.guildName}</b></div>
              <div style="margin-top:8px;display:flex;gap:8px">
                <button class="btn-gold" id="btnAcceptGuildPanel">Aceptar Invitación</button>
                <button class="btn-sub" id="btnDeclineGuildPanel">Rechazar</button>
              </div>
            </div>
          ` : ''}
          <div class="party-box">
            <h4 style="margin:0 0 6px;color:#f6d784">🏰 Fundar un Nuevo Gremio (Costo: 500 Zen)</h4>
            <p class="muted" style="margin:0 0 10px">Un Gremio otorga etiqueta <b>[TAG]</b> compartida, Chat de Gremio (<code>/g mensaje</code>), Rangos (Maestro / Oficial / Miembro) y un <b>Banco de Zen Compartido</b> persistido en el servidor.</p>
            <div class="guild-form-row">
              <input id="inpGuildName" class="wow-input" maxlength="26" placeholder="Nombre del Gremio (ej. Orden de Lorencia)" />
              <input id="inpGuildTag" class="wow-input" maxlength="5" style="width:110px;text-transform:uppercase" placeholder="TAG (ej. MU)" />
              <button class="btn-gold" id="btnCreateGuild">Fundar Gremio (500 Zen)</button>
            </div>
          </div>
        ` : `
          <div class="party-box">
            <div class="party-box-head">
              <div>
                <b style="color:#f6d784;font-size:15px">🏰 [${guild.tag}] ${guild.name}</b>
                <span class="muted"> • ${guild.members.length}/30 miembros • Tu rango: <b>${myGuildRank === 'leader' ? '★ Maestro' : myGuildRank === 'officer' ? '◆ Oficial' : 'Miembro'}</b></span>
              </div>
              <button class="btn-danger" id="btnLeaveGuild" style="padding:4px 10px;font-size:11.5px">Salir del Gremio</button>
            </div>

            <div class="guild-grid">
              <div class="guild-card">
                <div class="sec-label" style="margin-top:0">💰 Banco del Gremio</div>
                <div class="guild-bank-val">${(guild.bankZen || 0).toLocaleString()} Zen</div>
                <div class="guild-form-row" style="margin-top:8px">
                  <input id="inpGuildBankAmt" class="wow-input" type="number" min="1" max="5000000" value="250" style="width:115px" />
                  <button class="btn-gold" id="btnGuildDeposit" style="padding:5px 10px;font-size:11.5px">Depositar</button>
                  ${canManageGuild ? `<button class="btn-sub" id="btnGuildWithdraw" style="padding:5px 10px;font-size:11.5px">Retirar</button>` : ''}
                </div>
                <div class="guild-log">
                  ${(guild.log || []).slice(-6).reverse().map(line => `<div>• ${line}</div>`).join('')}
                </div>
              </div>

              <div class="guild-card">
                <div class="sec-label" style="margin-top:0">💬 Chat y Reclutamiento</div>
                <div class="guild-form-row">
                  <input id="inpGuildChat" class="wow-input" maxlength="160" placeholder="Mensaje al gremio (/g)..." />
                  <button class="btn-gold" id="btnSendGuildChat" style="padding:5px 10px;font-size:11.5px">Enviar</button>
                </div>
                ${canManageGuild ? `
                  <div class="guild-form-row" style="margin-top:8px">
                    <input id="inpGuildInvite" class="wow-input" maxlength="20" placeholder="Invitar jugador online..." />
                    <button class="btn-sub" id="btnSendGuildInvite" style="padding:5px 10px;font-size:11.5px">Invitar</button>
                  </div>
                ` : `<div class="muted" style="margin-top:8px">Usa <code>/g mensaje</code> en el chat principal en cualquier momento.</div>`}
              </div>
            </div>

            <div class="sec-label">Miembros del Gremio (${guild.members.length})</div>
            <div class="ah-table">
              ${guild.members.map(m => {
                const mc = CLASS_DATA[m.classId] || CLASS_DATA.dk;
                const rk = m.rank === 'leader' ? '★ Maestro' : m.rank === 'officer' ? '◆ Oficial' : 'Miembro';
                return `
                  <div class="ah-row">
                    <div>
                      <span style="color:${m.online ? '#4ade80' : '#64748b'}">●</span>
                      <b style="color:${mc.color}">${m.name}</b>
                      <span class="muted"> (@${m.account}) • Niv.${m.level} ${mc.name} • <b>${rk}</b></span>
                    </div>
                    <div class="ah-buy" style="gap:5px">
                      ${myGuildRank === 'leader' && m.account !== s.accountKey ? `
                        <button class="mini-act-btn" data-grank="${m.account}" data-nextrank="${m.rank === 'officer' ? 'member' : 'officer'}">${m.rank === 'officer' ? 'Degradar' : 'Ascender'}</button>
                      ` : ''}
                      ${canManageGuild && m.account !== s.accountKey && m.rank !== 'leader' && !(myGuildRank === 'officer' && m.rank === 'officer') ? `
                        <button class="mini-act-btn danger" data-gkick="${m.account}">Expulsar</button>
                      ` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `}

      ` : `
        <div class="df-intro" style="display:flex;justify-content:space-between;align-items:center">
          <span>Top 20 Héroes del Reino ordenados por Nivel, Master Level y Honor PvP.</span>
          <button class="mini-act-btn" id="btnRefreshLb">↻ Actualizar</button>
        </div>
        ${this.leaderboardLoading ? `<div class="empty-tip">Cargando Salón de la Fama...</div>` : `
          <div class="ah-table">
            ${lbRows.map((row, idx) => {
              const cls = CLASS_DATA[row.classId] || CLASS_DATA.dk;
              const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`;
              return `
                <div class="ah-row">
                  <div style="display:flex;align-items:center;gap:10px">
                    <span class="lb-rank">${medal}</span>
                    <div>
                      <div style="font-weight:700;color:${cls.color}">${row.playerName || row.name || 'Héroe'} <span style="color:#efe5cf;font-weight:600">• ${cls.name}</span></div>
                      <div class="muted">Niv.${row.level || 1}${row.masterLevel ? ` • Master Lv.${row.masterLevel}` : ''} • PvP Kills: ${row.pvpKills || 0}</div>
                    </div>
                  </div>
                  <div class="ah-buy">
                    <span class="ah-price">${(row.zen || 0).toLocaleString()} Zen</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      `}
    `;

    this.bodyEl.querySelectorAll('[data-ot]').forEach(b => b.addEventListener('click', () => {
      this.onlineTab = b.dataset.ot;
      this.feedbackMsg = '';
      if (this.onlineTab === 'leaderboard') this.leaderboardData = null;
      if (this.onlineTab === 'guild' && s.onlineMode) s.net?.send({ t: 'guild_info' });
      this.render();
    }));
    this.bodyEl.querySelector('#btnTriggerInvasion')?.addEventListener('click', () => {
      s.triggerGoldenInvasion(true);
      this.close();
    });
    this.bodyEl.querySelector('#btnCreateParty')?.addEventListener('click', () => {
      s.net?.send({ t: 'party_create' });
      this.feedbackMsg = 'Creando Grupo de Banda...';
      this.render();
    });
    this.bodyEl.querySelector('#btnLeaveParty')?.addEventListener('click', () => {
      s.net?.send({ t: 'party_leave' });
      this.feedbackMsg = 'Has salido del grupo.';
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-invite]').forEach(b => b.addEventListener('click', () => {
      s.net?.send({ t: 'party_invite', targetId: b.dataset.invite });
      this.feedbackMsg = 'Invitación de grupo enviada.';
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-trade]').forEach(b => b.addEventListener('click', () => {
      s.save(true);
      s.net?.send({ t: 'trade_request', targetId: b.dataset.trade });
      this.feedbackMsg = 'Solicitud de comercio directo enviada.';
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-ginvite]').forEach(b => b.addEventListener('click', () => {
      s.net?.send({ t: 'guild_invite', targetId: b.dataset.ginvite });
      this.feedbackMsg = 'Invitación al gremio enviada.';
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-kick]').forEach(b => b.addEventListener('click', () => {
      s.net?.send({ t: 'party_kick', targetId: b.dataset.kick });
      this.render();
    }));
    // Guild actions
    this.bodyEl.querySelector('#btnCreateGuild')?.addEventListener('click', () => {
      const name = this.bodyEl.querySelector('#inpGuildName')?.value?.trim() || '';
      const tag = this.bodyEl.querySelector('#inpGuildTag')?.value?.trim() || '';
      s.save(true);
      s.net?.send({ t: 'guild_create', name, tag });
    });
    this.bodyEl.querySelector('#btnAcceptGuildPanel')?.addEventListener('click', () => {
      if (s.pendingGuildInvite) s.net?.send({ t: 'guild_accept', guildId: s.pendingGuildInvite.guildId });
    });
    this.bodyEl.querySelector('#btnDeclineGuildPanel')?.addEventListener('click', () => {
      s.pendingGuildInvite = null;
      this.render();
    });
    this.bodyEl.querySelector('#btnLeaveGuild')?.addEventListener('click', () => {
      s.net?.send({ t: 'guild_leave' });
    });
    this.bodyEl.querySelector('#btnGuildDeposit')?.addEventListener('click', () => {
      const amt = Number(this.bodyEl.querySelector('#inpGuildBankAmt')?.value) || 0;
      if (amt > 0) { s.save(true); s.net?.send({ t: 'guild_bank_deposit', amount: amt }); }
    });
    this.bodyEl.querySelector('#btnGuildWithdraw')?.addEventListener('click', () => {
      const amt = Number(this.bodyEl.querySelector('#inpGuildBankAmt')?.value) || 0;
      if (amt > 0) s.net?.send({ t: 'guild_bank_withdraw', amount: amt });
    });
    this.bodyEl.querySelector('#btnSendGuildChat')?.addEventListener('click', () => {
      const inp = this.bodyEl.querySelector('#inpGuildChat');
      const txt = inp?.value?.trim() || '';
      if (txt) { s.net?.send({ t: 'guild_chat', text: txt }); inp.value = ''; }
    });
    this.bodyEl.querySelector('#btnSendGuildInvite')?.addEventListener('click', () => {
      const inp = this.bodyEl.querySelector('#inpGuildInvite');
      const targetName = inp?.value?.trim() || '';
      if (targetName) { s.net?.send({ t: 'guild_invite', targetName }); inp.value = ''; }
    });
    this.bodyEl.querySelectorAll('[data-grank]').forEach(b => b.addEventListener('click', () => {
      s.net?.send({ t: 'guild_rank', targetAccount: b.dataset.grank, rank: b.dataset.nextrank });
    }));
    this.bodyEl.querySelectorAll('[data-gkick]').forEach(b => b.addEventListener('click', () => {
      s.net?.send({ t: 'guild_kick', targetAccount: b.dataset.gkick });
    }));
    this.bodyEl.querySelector('#btnRefreshLb')?.addEventListener('click', () => {
      this.leaderboardData = null;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-joinzone]').forEach(b => b.addEventListener('click', () => {
      s.enterZone(b.dataset.joinzone);
      this.close();
    }));
  }

  // MU-Style Direct Player-to-Player Trade Modal with Double Confirmation
  renderTrade() {
    const s = this.state;
    const tr = s.activeTrade;
    if (!tr) {
      this.bodyEl.innerHTML = `<div class="empty-tip">No hay ningún intercambio activo. Usa <code>/trade &lt;nombre&gt;</code> o el botón Comerciar en [O].</div>`;
      return;
    }
    const mine = tr.mine || { zen: 0, items: [], locked: false, confirmed: false };
    const theirs = tr.theirs || { zen: 0, items: [], locked: false, confirmed: false };
    const selectedSet = new Set((mine.items || []).map(i => i.uid));
    const tradeableBag = (s.inventory || []).filter(i => i && i.bind !== 'BoP' && !i.bound);
    const bothLocked = !!(mine.locked && theirs.locked);

    this.bodyEl.innerHTML = `
      <div class="df-intro">
        Intercambio seguro con <b style="color:#f6d784">${tr.partnerName}</b> — Cualquier modificación cancela ambos bloqueos automáticamente (seguridad estilo MU Online).
      </div>
      <div class="trade-grid">
        <div class="trade-col ${mine.locked ? 'locked' : ''}">
          <div class="trade-head">
            <b>Tu Oferta (${s.playerName})</b>
            <span class="trade-status ${mine.confirmed ? 'ok' : mine.locked ? 'lock' : ''}">${mine.confirmed ? '✓ CONFIRMADO' : mine.locked ? '🔒 BLOQUEADO' : 'Editando'}</span>
          </div>
          <div class="trade-zen-row">
            <span>Zen a ofrecer (Tienes ${s.zen.toLocaleString()}):</span>
            <input id="inpTradeZen" class="wow-input" type="number" min="0" max="${s.zen}" value="${mine.zen}" style="width:110px" />
            <button class="btn-sub" id="btnSetTradeZen" style="padding:4px 8px;font-size:11px">Fijar</button>
          </div>
          <div class="trade-items">
            ${(mine.items || []).map(it => `
              <div class="trade-item-chip" style="border-color:${RARITIES[it.rarity]?.color || '#94a3b8'}">
                <span>${getItemDisplayName(it)}</span>
                <button class="mini-act-btn danger" data-trrem="${it.uid}">✕</button>
              </div>
            `).join('') || '<div class="muted">Sin objetos ofrecidos (selecciona debajo de tu mochila).</div>'}
          </div>
        </div>

        <div class="trade-col ${theirs.locked ? 'locked' : ''}">
          <div class="trade-head">
            <b>Oferta de ${tr.partnerName}</b>
            <span class="trade-status ${theirs.confirmed ? 'ok' : theirs.locked ? 'lock' : ''}">${theirs.confirmed ? '✓ CONFIRMADO' : theirs.locked ? '🔒 BLOQUEADO' : 'Editando'}</span>
          </div>
          <div class="trade-zen-show">💰 ${(theirs.zen || 0).toLocaleString()} Zen</div>
          <div class="trade-items">
            ${(theirs.items || []).map(it => `
              <div class="trade-item-chip" style="border-color:${RARITIES[it.rarity]?.color || '#94a3b8'}">
                <span>${getItemDisplayName(it)} (iLvl ${it.iLvl || 1})</span>
              </div>
            `).join('') || '<div class="muted">Sin objetos ofrecidos todavía.</div>'}
          </div>
        </div>
      </div>

      <div class="trade-actions">
        <button class="btn-sub" id="btnTradeLock" ${mine.locked ? 'disabled' : ''}>1. Bloquear Oferta</button>
        <button class="btn-gold" id="btnTradeConfirm" ${(!bothLocked || mine.confirmed) ? 'disabled' : ''}>2. Confirmar Intercambio</button>
        <button class="btn-danger" id="btnTradeCancel">Cancelar</button>
      </div>

      <div class="sec-label">Tu Mochila Comerciable (clic para añadir — máx. 6 objetos, BoP excluidos)</div>
      <div class="trade-bag-list">
        ${tradeableBag.map(it => {
          const added = selectedSet.has(it.uid);
          return `<button class="trade-bag-btn ${added ? 'added' : ''}" data-tradd="${it.uid}" style="border-color:${RARITIES[it.rarity]?.color || '#64748b'}">${added ? '✓ ' : '+ '}${getItemDisplayName(it)}</button>`;
        }).join('') || '<div class="muted">No tienes objetos comerciables (BoE) en tu mochila.</div>'}
      </div>
    `;

    const sendUpdate = (nextZen, nextUids) => {
      s.save(true);
      s.net?.send({ t: 'trade_update', zen: nextZen, itemUids: nextUids });
    };

    this.bodyEl.querySelector('#btnSetTradeZen')?.addEventListener('click', () => {
      const z = Math.max(0, Math.min(s.zen, Math.floor(Number(this.bodyEl.querySelector('#inpTradeZen')?.value) || 0)));
      sendUpdate(z, [...selectedSet]);
    });
    this.bodyEl.querySelectorAll('[data-tradd]').forEach(b => b.addEventListener('click', () => {
      const uid = b.dataset.tradd;
      const next = new Set(selectedSet);
      if (next.has(uid)) next.delete(uid);
      else if (next.size < 6) next.add(uid);
      sendUpdate(mine.zen || 0, [...next]);
    }));
    this.bodyEl.querySelectorAll('[data-trrem]').forEach(b => b.addEventListener('click', () => {
      const next = new Set(selectedSet);
      next.delete(b.dataset.trrem);
      sendUpdate(mine.zen || 0, [...next]);
    }));
    this.bodyEl.querySelector('#btnTradeLock')?.addEventListener('click', () => s.net?.send({ t: 'trade_lock' }));
    this.bodyEl.querySelector('#btnTradeConfirm')?.addEventListener('click', () => s.net?.send({ t: 'trade_confirm' }));
    this.bodyEl.querySelector('#btnTradeCancel')?.addEventListener('click', () => {
      s.net?.send({ t: 'trade_cancel' });
      this.close();
    });
  }
}
