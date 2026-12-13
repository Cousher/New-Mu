// All WoW x MU Season 6 Modal Panels & Character Creation Screen (Modular Core)
import { CLASS_DATA, FACTION_DATA } from '../data/classes.js';
import { ZONES } from '../data/world.js';
import { LORE_ENTRIES } from '../data/lore.js';
import {
  RARITIES,
  SLOTS,
  SEED_SPHERES,
  canClassEquipItem,
  formatAllowedClasses,
  getItemEffectiveStats,
  getItemDisplayName,
  getSlotLabel,
  getEquipmentVisuals
} from '../data/items.js';
import { compareItemStats, getSealUpgradeSpec, MAX_ACCOUNT_SLOTS, MAX_STASH_SLOTS } from '../../shared/rules.js';
import { svgIcon } from './icons.js';
import { askAboutSave, setUpCreation } from './creation.js';
import {
  itemArt,
  landscape,
  lineIcon,
  portrait,
  sectionButtons,
  sections
} from './art.js';
import { sound } from '../engine/audio.js';
import { escapeHtml } from '../../shared/escape.js';
import { characterPanelMethods } from './panels/characterPanels.js';
import { inventoryPanelMethods } from './panels/inventoryPanels.js';
import { questsAndEventsPanelMethods } from './panels/questsAndEventsPanels.js';
import { commercePanelMethods } from './panels/commercePanels.js';
import { worldAndSocialPanelMethods } from './panels/worldAndSocialPanels.js';

export class PanelManager {
  constructor(state, onGameStarted, onShowcaseChange = null) {
    this.state = state;
    this.onGameStarted = onGameStarted;
    this.onShowcaseChange = onShowcaseChange;
    this.activePanel = null;
    this.selectedItemUid = null;
    this.selectedItemLoc = 'bag'; // 'bag' | 'eq'
    this.selectedSlot = null;
    this.invTab = 'bag'; // 'bag' | 'stash' | 'wardrobe' | 'gremory'
    this.invFilter = 'all'; // 'all' | 'gear' | 'special' | 'boxes'
    this.invSearch = '';
    this.stashSelLoc = 'stash'; // 'stash' | 'bag'
    this.stashSelUid = null;
    this.stashZenDraft = '500';
    this.transmogDraft = null;
    this.lastBoxReveal = null;
    this.openingBoxUid = null;
    this.pendingQuestIds = new Set();
    this.pendingCompleteQuestIds = new Set();
    this.chaosTab = 'recipes'; // 'recipes' | 'seals' | 'upgrade' | 'harmony' | 'sockets380' | 'catalyst' | 'professions'
    this.chaosTargetUid = null;
    this.sealTargetUid = null;
    this.harmonyTargetUid = null;
    this.pvp380TargetUid = null;
    this.socketTargetUid = null;
    this.catalystTargetUid = null;
    this.socketSlotIdx = 0;
    this.socketSphereKey = 'fire';
    this.chaosUseHarmony = true;
    this.mythicLevelSel = 0;
    this.preyZoneSel = {};
    this.shopTab = 'zen'; // 'zen' | 'trading_post'
    this.ahTab = 'browse';
    this.ahFilter = 'all';
    this.ahSearch = '';
    this.ahSort = 'newest';
    this.ahInspectId = null;
    this.ahSellJewel = 'bless';
    this.ahSellQty = 1;
    this.questTab = 'quests';
    this.questFilter = 'all'; // 'all' | 'campaign' | 'zone'
    this.talentTab = 'class';
    this.onlineTab = 'roster'; // 'roster' | 'lfg' | 'guild' | 'leaderboard'
    this.lfgActivity = 'bloodcastle';
    this.lfgNote = '';
    this.lfgMinLv = 1;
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

    this.modalEl.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const controls = [...this.modalWinEl.querySelectorAll('button:enabled,input:enabled,select:enabled,textarea:enabled,[tabindex="0"]')]
        .filter(node => node.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey ? event.target === first : event.target === last) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    });
    this.nav = document.getElementById('panelNav');
    this.nav.innerHTML = sectionButtons(false);
    this.initStartScreen();
  }

  getItemIcon(item, fallbackSlot = null) {
    if (!item) return SLOTS[fallbackSlot]?.icon || 'orb';
    if (item.isBox || item.slot === 'box') return 'box';
    if (item.slot === 'pet') return item.icon || 'pet';
    if (item.slot === 'trinket') return 'trinket';
    if (item.slot === 'pants') return 'pants';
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
    const startBtn = document.getElementById('btnStartGame');
    const contBtn = document.getElementById('btnContinueGame');
    const statusBadge = document.getElementById('serverStatusBadge');
    const account = document.getElementById('accountDialog');
    const form = document.getElementById('accountForm');
    const user = document.getElementById('accUserInput');
    const pass = document.getElementById('accPassInput');
    const classRail = startEl.querySelector('.class-rail');
    const heroSheet = startEl.querySelector('.hero-sheet');
    const rosterRail = startEl.querySelector('.roster-rail');
    const rosterSheet = startEl.querySelector('.roster-sheet');
    const rosterHeading = document.getElementById('rosterHeading');
    const rosterSlotList = document.getElementById('rosterSlotList');
    const rosterHeroDetail = document.getElementById('rosterHeroDetail');
    const btnBackToRoster = document.getElementById('btnBackToRoster');
    const btnRosterPlay = document.getElementById('btnRosterPlay');
    const btnRosterCreate = document.getElementById('btnRosterCreate');
    const btnRosterDelete = document.getElementById('btnRosterDelete');
    const btnRosterLogout = document.getElementById('btnRosterLogout');
    const net = this.state.net;
    const choice = setUpCreation(this.onShowcaseChange);
    this.creation = choice;

    let rosterState = null; // { accountKey, maxSlots, activeCharId, characters, stash }
    let selectedRosterCharId = null;
    let creatingForAccount = false;
    let autoRosterSent = false;

    const selectedHero = () => ({
      name: document.getElementById('heroNameInput').value.trim() || 'Aldric',
      classId: choice.classId,
      factionId: choice.factionId
    });
    const refreshStartButtons = () => {
      const session = net?.getSavedSession();
      const saved = this.state.peekSave();
      const canContinue = !!(session || saved);
      const label = session ? `@${session.username}` : 'Mi cuenta';
      document.getElementById('accountLabel').textContent = label;
      document.getElementById('savedSessionBanner').classList.toggle('hidden', !session);
      document.getElementById('savedSessionText').textContent = label;
      if (creatingForAccount && rosterState) {
        contBtn.classList.add('hidden');
        startBtn.className = 'btn-gold';
        startBtn.textContent = 'Crear y entrar a Lorencia';
        return;
      }
      contBtn.classList.toggle('hidden', !canContinue);
      contBtn.textContent = session ? `Mis personajes · ${label}` : `Continuar local · ${saved?.playerName}`;
      contBtn.title = session ? 'Abrir tus 7 ranuras de personaje en el servidor' : 'Continuar en este dispositivo, en modo local';
      startBtn.className = canContinue ? 'btn-sub' : 'btn-gold';
      startBtn.textContent = canContinue ? 'Nuevo invitado' : 'Entrar a Lorencia';
    };
    refreshStartButtons();
    // If a local saved character exists (without an active account session), preview their real equipped gear instead of the +13 showcase preset!
    const initialSaved = !net?.getSavedSession() ? this.state.peekSave() : null;
    if (initialSaved?.equipment) {
      const savedCid = CLASS_DATA[initialSaved.classId] ? initialSaved.classId : 'dk';
      const savedVis = getEquipmentVisuals(initialSaved.equipment, savedCid, initialSaved.transmog);
      choice.previewHero?.(savedCid, initialSaved.factionId || 'alliance', savedVis);
    }

    const showAuthErr = msg => {
      const targetId = account.open
        ? 'authErrorMsg'
        : (startEl.classList.contains('roster-mode') ? 'rosterError' : 'entryError');
      for (const id of ['authErrorMsg', 'entryError', 'rosterError']) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (id === targetId && msg) {
          el.textContent = msg;
          el.classList.remove('hidden');
        } else {
          el.textContent = '';
          el.classList.add('hidden');
        }
      }
    };
    const setBusy = busy => {
      for (const button of startEl.querySelectorAll('.start-actions button, #accountForm button, #accountOpen, .roster-slot')) {
        button.disabled = busy;
      }
      startEl.setAttribute('aria-busy', String(busy));
    };
    const request = (method, data) => {
      if (!net?.connected || !net.authenticate(method, data)) {
        showAuthErr('Esperando conexión con el servidor. Volvé a intentarlo en unos segundos.');
        return;
      }
      setBusy(true);
    };
    const enterGameUi = () => {
      account.close();
      form.reset();
      startEl.classList.add('hidden');
      document.getElementById('gameHud').classList.remove('hidden');
      this.onGameStarted();
    };

    const setStartView = mode => {
      const isRoster = mode === 'roster' && !!rosterState;
      startEl.classList.toggle('roster-mode', isRoster);
      classRail?.classList.toggle('hidden', isRoster);
      heroSheet?.classList.toggle('hidden', isRoster);
      rosterRail?.classList.toggle('hidden', !isRoster);
      rosterSheet?.classList.toggle('hidden', !isRoster);
      btnBackToRoster?.classList.toggle('hidden', isRoster || !creatingForAccount || !(rosterState?.characters?.length > 0));
      if (isRoster) {
        // Show the character's REAL equipped 3D model automatically on Character Select!
        choice.set3D?.(true);
      } else {
        refreshStartButtons();
        choice.selectClass?.(choice.classId);
      }
    };

    const openCreateInAccount = () => {
      if (!rosterState) return;
      showAuthErr('');
      creatingForAccount = true;
      setStartView('create');
      const nameInput = document.getElementById('heroNameInput');
      if (nameInput) {
        const used = new Set((rosterState.characters || []).map(c => String(c.playerName || '').toLowerCase()));
        if (used.has(nameInput.value.trim().toLowerCase())) {
          document.getElementById('rollName')?.click();
        }
        nameInput.focus();
        nameInput.select();
      }
    };

    const renderRosterView = () => {
      if (!rosterState || !rosterSlotList || !rosterHeroDetail) return;
      const maxSlots = rosterState.maxSlots || MAX_ACCOUNT_SLOTS;
      const chars = rosterState.characters || [];
      const bySlot = new Map();
      for (const ch of chars) bySlot.set(ch.slot, ch);

      if (!chars.some(c => c.charId === selectedRosterCharId)) {
        selectedRosterCharId = chars.find(c => c.charId === rosterState.activeCharId)?.charId || chars[0]?.charId || null;
      }
      const sel = chars.find(c => c.charId === selectedRosterCharId) || chars[0] || null;
      if (rosterHeading) rosterHeading.textContent = `Tus héroes (${chars.length}/${maxSlots})`;

      const slotCards = [];
      for (let i = 0; i < maxSlots; i++) {
        const ch = bySlot.get(i);
        if (ch) {
          const cls = CLASS_DATA[ch.classId] || CLASS_DATA.dk;
          const isSel = sel && ch.charId === sel.charId;
          slotCards.push(`
            <button class="roster-slot" data-roster-id="${escapeHtml(ch.charId)}" aria-pressed="${isSel ? 'true' : 'false'}" title="${escapeHtml(ch.playerName)} — ${cls.name} Niv.${ch.level} (doble clic para entrar)">
              ${portrait(cls.id)}
              <span class="cc-meta">
                <strong>${escapeHtml(ch.playerName)}</strong>
                <span>Niv.${ch.level}${ch.masterLevel ? ` · ML ${ch.masterLevel}` : ''} · ${cls.name}</span>
              </span>
              <span class="selection-gem" aria-hidden="true"></span>
            </button>
          `);
        } else {
          slotCards.push(`
            <button class="roster-slot empty-slot" data-roster-empty="${i}" title="Crear un nuevo personaje en la ranura ${i + 1}">
              <span class="slot-plus-badge" aria-hidden="true">+</span>
              <span class="cc-meta">
                <strong>Ranura libre ${i + 1}</strong>
                <span>Crear nuevo héroe</span>
              </span>
            </button>
          `);
        }
      }
      rosterSlotList.innerHTML = slotCards.join('');

      if (sel) {
        const cls = CLASS_DATA[sel.classId] || CLASS_DATA.dk;
        const fac = FACTION_DATA[sel.factionId] || FACTION_DATA.alliance;
        const zName = ZONES[sel.zoneId]?.name || 'Lorencia';
        const st = rosterState.stash || this.state.accountStash || { zen: 0, jewels: {}, items: [] };
        const totalJewels = Object.values(st.jewels || {}).reduce((a, b) => a + (Number(b) || 0), 0);
        const stashItemCount = Array.isArray(st.items) ? st.items.length : 0;

        rosterHeroDetail.innerHTML = `
          <div class="roster-account-tag">Cuenta @${escapeHtml(rosterState.accountKey)} · ${chars.length}/${maxSlots} héroes</div>
          <div class="hero-title">${cls.title}</div>
          <h2 aria-live="polite" class="hero-class ${sel.playerName.length > 11 ? 'long' : ''}">${escapeHtml(sel.playerName)}</h2>
          <div class="hero-role">${lineIcon(cls.skills[0].icon, 17)} ${cls.name}<i></i>${fac.name}</div>
          <div class="roster-stats-grid">
            <div class="roster-stat-card"><span>Nivel</span><b>Niv. ${sel.level}${sel.masterLevel ? ` · ML ${sel.masterLevel}` : ''}</b></div>
            <div class="roster-stat-card"><span>Poder</span><b>iLvl ${sel.iLvl || 1}</b></div>
            <div class="roster-stat-card"><span>Ubicación</span><b>${zName}</b></div>
            <div class="roster-stat-card"><span>Zen personal</span><b>${(sel.zen || 0).toLocaleString()} Zen</b></div>
          </div>
          <div class="roster-stash-summary">
            <div class="rss-title">Baúl Compartido de Cuenta (Mochila [B])</div>
            <div class="rss-vals">
              <span><b>${(st.zen || 0).toLocaleString()}</b> Zen</span>
              <span><b>${stashItemCount}/${MAX_STASH_SLOTS}</b> objetos</span>
              <span><b>${totalJewels}</b> joyas</span>
            </div>
          </div>
        `;
        choice.previewHero?.(sel.classId, sel.factionId, sel.vis || null);
        if (btnRosterPlay) {
          btnRosterPlay.disabled = false;
          btnRosterPlay.textContent = `Entrar con ${sel.playerName}`;
        }
        if (btnRosterDelete) btnRosterDelete.disabled = false;
      } else {
        rosterHeroDetail.innerHTML = `<p class="hero-desc">No tienes personajes aún. Crea tu primer héroe para entrar a Lorencia.</p>`;
        if (btnRosterPlay) btnRosterPlay.disabled = true;
        if (btnRosterDelete) btnRosterDelete.disabled = true;
      }

      const remaining = Math.max(0, maxSlots - chars.length);
      if (btnRosterCreate) {
        btnRosterCreate.disabled = remaining <= 0;
        btnRosterCreate.textContent = remaining > 0
          ? `+ Crear nuevo héroe (${remaining} ${remaining === 1 ? 'ranura libre' : 'ranuras libres'})`
          : `Ranuras completas (${maxSlots}/${maxSlots})`;
      }
    };

    choice.onCycle = step => {
      if (!startEl.classList.contains('roster-mode') || !rosterState?.characters?.length) return false;
      const list = rosterState.characters;
      const curIdx = Math.max(0, list.findIndex(c => c.charId === selectedRosterCharId));
      const next = list[(curIdx + step + list.length) % list.length];
      if (next) {
        selectedRosterCharId = next.charId;
        renderRosterView();
        sound.playClick();
      }
      return true;
    };

    let lastRosterClickId = '';
    let lastRosterClickAt = 0;
    rosterSlotList?.addEventListener('click', e => {
      const filled = e.target.closest('[data-roster-id]');
      if (filled) {
        const cid = filled.dataset.rosterId;
        const now = performance.now();
        const isDouble = lastRosterClickId === cid && (now - lastRosterClickAt) < 480;
        lastRosterClickId = isDouble ? '' : cid;
        lastRosterClickAt = now;
        selectedRosterCharId = cid;
        showAuthErr('');
        renderRosterView();
        sound.playClick();
        if (isDouble) btnRosterPlay?.click();
        return;
      }
      if (e.target.closest('[data-roster-empty]')) {
        sound.playClick();
        openCreateInAccount();
      }
    });

    btnRosterPlay?.addEventListener('click', () => {
      if (!selectedRosterCharId || !net?.connected) return;
      showAuthErr('');
      setBusy(true);
      net.selectCharacter(selectedRosterCharId);
    });
    btnRosterCreate?.addEventListener('click', () => {
      sound.playClick();
      openCreateInAccount();
    });
    btnBackToRoster?.addEventListener('click', () => {
      showAuthErr('');
      creatingForAccount = false;
      setStartView('roster');
      renderRosterView();
      sound.playClick();
    });
    btnRosterDelete?.addEventListener('click', async () => {
      if (!rosterState || !selectedRosterCharId || !net?.connected) return;
      const target = (rosterState.characters || []).find(c => c.charId === selectedRosterCharId);
      if (!target) return;
      const decision = await askAboutSave(
        'Eliminar personaje',
        `¿Seguro que deseas eliminar a ${target.playerName} (nivel ${target.level})? Su inventario personal se perderá, pero todo lo que guardaste en el Baúl Compartido permanecerá en tu cuenta @${rosterState.accountKey}.`,
        `Eliminar a ${target.playerName}`
      );
      if (decision !== 'accept') return;
      showAuthErr('');
      setBusy(true);
      net.deleteCharacter(target.charId);
    });
    const logoutAccountLobby = () => {
      net?.clearSavedSession();
      rosterState = null;
      selectedRosterCharId = null;
      creatingForAccount = false;
      form.reset();
      showAuthErr('');
      setStartView('create');
      refreshStartButtons();
    };
    btnRosterLogout?.addEventListener('click', () => {
      logoutAccountLobby();
      account.showModal();
      user.focus();
    });

    document.getElementById('accountOpen').onclick = () => {
      if (rosterState && creatingForAccount) {
        creatingForAccount = false;
        setStartView('roster');
        renderRosterView();
        return;
      }
      account.showModal();
      showAuthErr('');
      user.focus();
    };
    document.getElementById('btnLogoutSession').onclick = () => {
      logoutAccountLobby();
      user.focus();
    };

    if (net) {
      net.onStatusChange = (online, count) => {
        statusBadge.className = online ? 'srv-badge online' : 'srv-badge offline';
        statusBadge.textContent = online ? 'Servidor en línea' : 'Modo local';
        statusBadge.title = online ? `${count} en línea` : 'Reconectando al servidor';
        if (!online && startEl.getAttribute('aria-busy') === 'true') {
          setBusy(false);
          showAuthErr('Se interrumpió la conexión. Intentá nuevamente.');
        }
        // Automatically reopen 7-slot Character Select when player clicked "Cambiar personaje" in-game
        if (online && !this.state.started && !autoRosterSent) {
          let wantRoster = false;
          try { wantRoster = sessionStorage.getItem('mu_open_roster') === '1'; } catch {}
          if (wantRoster) {
            autoRosterSent = true;
            try { sessionStorage.removeItem('mu_open_roster'); } catch {}
            const sess = net.getSavedSession();
            if (sess?.token) {
              request('auth_token', { token: sess.token, chooseChar: true });
            }
          }
        }
      };
      net.onAccountRoster = pkt => {
        setBusy(false);
        account.close();
        form.reset();
        rosterState = {
          accountKey: pkt.accountKey,
          maxSlots: pkt.maxSlots || MAX_ACCOUNT_SLOTS,
          activeCharId: pkt.activeCharId || null,
          characters: Array.isArray(pkt.characters) ? pkt.characters : [],
          stash: pkt.stash || this.state.accountStash
        };
        refreshStartButtons();
        if (rosterState.characters.length === 0) {
          creatingForAccount = true;
          setStartView('create');
        } else {
          if (!rosterState.characters.some(c => c.charId === selectedRosterCharId)) {
            selectedRosterCharId = rosterState.activeCharId || rosterState.characters[0].charId;
          }
          creatingForAccount = false;
          setStartView('roster');
          renderRosterView();
        }
      };

      net.onAuthResult = res => {
        setBusy(false);
        if (!res.ok) {
          if (res.tokenInvalid) refreshStartButtons();
          showAuthErr(res.error);
          return;
        }
        if (res.character) this.state.applyCharacterData(res.character);
        else this.state.newGame(selectedHero());
        enterGameUi();
      };
      net.onAhResponse = res => {
        if (res.t === 'ah_cancel_res') {
          this.feedbackMsg = res.ok ? 'Oferta cancelada y devuelta al inventario.' : (res.error || 'No se pudo cancelar la oferta.');
        } else {
          this.feedbackMsg = res.ok ? 'Operación confirmada por el servidor.' : (res.error || 'No se pudo completar la operación.');
        }
        if (this.activePanel === 'auction') this.render();
      };
      if (!net.ws) net.onStatusChange(false, 0);
      else if (net.connected) net.onStatusChange(true, net.onlineCount);
    }

    contBtn.onclick = () => {
      showAuthErr('');
      const session = net?.getSavedSession();
      if (session) {
        request('auth_token', { token: session.token, chooseChar: true });
      } else if (this.state.loadSave()) {
        // A new online guest always starts at level 1. Keep a resumed local save offline.
        net?.stayLocal();
        enterGameUi();
      } else {
        showAuthErr('No se pudo recuperar la partida de este dispositivo.');
      }
    };

    document.getElementById('heroNameInput').addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        startBtn.click();
      }
    });
    startBtn.onclick = async () => {
      showAuthErr('');
      const hero = selectedHero();
      if (creatingForAccount && rosterState) {
        if (!net?.connected) {
          showAuthErr('Sin conexión con el servidor.');
          return;
        }
        if (hero.name.trim().length < 2) {
          showAuthErr('El nombre del héroe debe tener al menos 2 caracteres.');
          return;
        }
        setBusy(true);
        net.createCharacter(hero, true);
        return;
      }
      const saved = this.state.peekSave();
      if (saved) {
        const decision = await askAboutSave('Crear personaje', `Se reemplazará la partida local de ${saved.playerName} (nivel ${saved.level}).`, 'Crear desde nivel 1');
        if (decision !== 'accept') return;
      }
      if (net?.connected) request('auth_guest', hero);
      else {
        net?.stayLocal();
        this.state.newGame(hero);
        enterGameUi();
      }
    };
    form.onsubmit = e => {
      e.preventDefault();
      showAuthErr('');
      request('auth_login', { username: user.value, password: pass.value, chooseChar: true });
    };
    document.getElementById('btnRegisterOnline').onclick = async () => {
      if (!form.reportValidity()) return;
      showAuthErr('');
      const hero = selectedHero();
      const saved = this.state.peekSave();
      if (saved) {
        const decision = await askAboutSave('Crear cuenta', `El servidor crea héroes de nivel 1. Tu partida local de ${saved.playerName} será reemplazada. Elegí qué nombre, clase y facción usar.`, `Usar a ${saved.playerName}`, `Usar la selección actual (${hero.name})`);
        if (decision === 'cancel') return;
        if (decision === 'accept') Object.assign(hero, { name: saved.playerName, classId: saved.classId, factionId: saved.factionId });
      }
      request('auth_register', {
        username: user.value, password: pass.value, ...hero,
        character: { playerName: hero.name, classId: hero.classId, factionId: hero.factionId }
      });
    };
  }

  open(panelName, opts = null) {
    if (!this.state.started) return;
    if (this.activePanel === panelName && !opts?.tab) { this.close(); return; }
    if (document.pointerLockElement) document.exitPointerLock?.();
    this.state.talkingNpcId = null;
    this.activeNpc = null;
    this.activePanel = panelName;
    if (panelName === 'quests' && opts?.tab) this.questTab = opts.tab;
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

  clearPendingActions(topic = '') {
    if (!topic || topic === 'inventory') {
      this.openingBoxUid = null;
    }
    if (!topic || topic === 'quests' || topic === 'npc_dialog') {
      this.pendingQuestIds.clear();
      this.pendingCompleteQuestIds.clear();
    }
  }

  close() {
    this.activePanel = null;
    this.activeNpc = null;
    this.activeNpcReply = null;
    this.state.talkingNpcId = null;
    this.lastBoxReveal = null;
    this.openingBoxUid = null;
    this.pendingQuestIds.clear();
    this.pendingCompleteQuestIds.clear();
    this.modalWinEl?.classList.remove('wide-inv');
    this.modalEl.classList.add('hidden');
    delete this.modalWinEl.dataset.section;
    document.getElementById('gameHud').inert = false;
    if (this.returnFocus?.isConnected) this.returnFocus.focus({ preventScroll: true });
    this.returnFocus = null;
  }

  isOpen() {
    return !!this.activePanel;
  }

  renderItemTooltipHtml(item, isEquipped = false) {
    if (!item) return '<div class="empty-tip">Selecciona una casilla del equipo o de tu mochila para inspeccionar, equipar, forjar o abrir cajas.</div>';
    const rar = RARITIES[item.rarity] || RARITIES.common;
    const ico = this.getItemIcon(item, item.slot);
    const isBox = !!(item.isBox || item.slot === 'box');

    if (item.isSetToken) {
      const canUseTok = canClassEquipItem(item, this.state.classId);
      const slotName = SLOTS[item.tokenSlot]?.name || 'Armadura';
      const origLbl = item.origin === 'raid' ? 'Banda / Jefe' : 'Mazmorra';
      const plusRng = item.origin === 'raid' ? '+7 a +9' : '+6 a +8';
      return `
        <div class="wow-tip is-box-tip" style="border-color:${rar.color}">
          <div class="tip-head">
            <div class="tip-icon is-box" style="border-color:${rar.color}">${itemArt(ico, 42)}</div>
            <div>
              <div class="wt-name" style="color:${rar.color}">${escapeHtml(item.name)}</div>
              <div class="wt-sub">${rar.name} • Ficha de Set (<b>${escapeHtml(item.tokenGroupName || 'Grupo')}</b>) • <b>${escapeHtml(item.bind || 'BoE')}</b></div>
              <div class="wt-cls ${canUseTok ? 'ok' : 'blocked'}">${canUseTok ? '✓' : '⛔'} Grupo: ${formatAllowedClasses(item.allowedClasses)}</div>
            </div>
          </div>
          <div class="box-preview-box">
            <div class="bp-title">${svgIcon('sparkle', 14, '#facc15')} Canje de Set Garantizado</div>
            <div class="bp-desc">Forja una pieza de <b>${escapeHtml(slotName)}</b> adaptada a tu clase actual (${plusRng}, origen ${origLbl}, ligada al personaje). Compartible en <b>Baúl Compartido</b> o <b>Subasta [H]</b> antes de canjear.</div>
          </div>
          ${item.desc ? `<div class="wt-flav">${escapeHtml(item.desc)}</div>` : ''}
          <div class="wt-val">Valor de venta si no deseas canjearla: <b>${(item.value || 1800).toLocaleString()} Zen</b></div>
        </div>
      `;
    }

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
            <div class="tip-icon is-box" style="border-color:${rar.color}">${itemArt(ico, 42)}</div>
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
    const canUseClass = canClassEquipItem(item, this.state.classId);
    const classBadgeHtml = Array.isArray(item.allowedClasses) && item.allowedClasses.length
      ? `<div class="wt-cls ${canUseClass ? 'ok' : 'blocked'}">${canUseClass ? '✓' : '⛔'} Clases: ${formatAllowedClasses(item.allowedClasses)}</div>`
      : '';
    let cmpHtml = '';
    if (!isEquipped && canUseClass) {
      if (!eq) {
        cmpHtml = `<div class="wt-cmp" style="color:#facc15">★ Ranura [${getSlotLabel(item)}] vacía — ¡equipar ahora!</div>`;
      } else {
        const cmp = compareItemStats(item, eq);
        const diff = cmp.iLvl;
        const col = diff > 0 ? '#4ade80' : diff < 0 ? '#f87171' : '#94a3b8';
        const sym = diff > 0 ? `▲ +${diff}` : diff < 0 ? `▼ ${diff}` : '= 0';
        const fmtChip = (val, label, suffix = '') => {
          if (!val) return '';
          const up = val > 0;
          return `<span class="cmp-chip ${up ? 'up' : 'down'}">${up ? '▲ +' : '▼ '}${val}${suffix} ${label}</span>`;
        };
        const deltaChips = [
          fmtChip(Math.round(cmp.ap), 'AP'),
          fmtChip(Math.round(cmp.sp), 'SP'),
          fmtChip(Math.round(cmp.armor), 'DEF'),
          fmtChip(Math.round(cmp.hp), 'HP'),
          fmtChip(Math.round(cmp.sd), 'SD'),
          fmtChip(Math.round(cmp.crit * 10) / 10, 'Crít', '%'),
          fmtChip(Math.round(cmp.haste), 'Cel', '%'),
          cmp.luckDelta ? `<span class="cmp-chip ${cmp.luckDelta > 0 ? 'up' : 'down'}">${cmp.luckDelta > 0 ? '✦ +Luck' : '✦ -Luck'}</span>` : '',
          cmp.excDelta ? `<span class="cmp-chip ${cmp.excDelta > 0 ? 'up' : 'down'}">◆ ${cmp.excDelta > 0 ? '+' : ''}${cmp.excDelta} Exc</span>` : '',
          cmp.harmonyDelta ? `<span class="cmp-chip ${cmp.harmonyDelta > 0 ? 'up' : 'down'}">★ ${cmp.harmonyDelta > 0 ? '+Harmony' : '-Harmony'}</span>` : ''
        ].filter(Boolean).join('');
        cmpHtml = `
          <div class="wt-cmp-box">
            <div class="wt-cmp" style="color:${col}">${sym} iLvl vs equipado: <b>${getItemDisplayName(eq)}</b> (iLvl ${eq.iLvl})</div>
            ${deltaChips ? `<div class="wt-cmp-chips">${deltaChips}</div>` : '<div class="muted" style="font-size:11px">Estadísticas base equivalentes</div>'}
          </div>
        `;
      }
    }

    const statCards = [
      es.ap ? `<div class="ts-pill"><span>Ataque</span><b style="color:#fca5a5">+${es.ap} AP</b></div>` : '',
      es.sp ? `<div class="ts-pill"><span>Magia</span><b style="color:#93c5fd">+${es.sp} SP</b></div>` : '',
      es.armor ? `<div class="ts-pill"><span>Defensa</span><b style="color:#cbd5e1">+${es.armor} DEF</b></div>` : '',
      es.hp ? `<div class="ts-pill"><span>Salud</span><b style="color:#86efac">+${es.hp} HP</b></div>` : '',
      es.sdMax ? `<div class="ts-pill"><span>Escudo SD</span><b style="color:#facc15">+${es.sdMax} SD</b></div>` : '',
      es.crit ? `<div class="ts-pill"><span>Crítico</span><b style="color:#fde047">+${es.crit}%</b></div>` : '',
      es.haste ? `<div class="ts-pill"><span>Celeridad</span><b style="color:#67e8f9">+${es.haste}%</b></div>` : '',
      es.dmgMult ? `<div class="ts-pill"><span>Daño Total</span><b style="color:#fb923c">+${Math.round(es.dmgMult * 100)}%</b></div>` : '',
      es.moveSpd ? `<div class="ts-pill"><span>Velocidad</span><b style="color:#fde047">+${Math.round(es.moveSpd * 100)}%</b></div>` : '',
      es.dmgRed ? `<div class="ts-pill"><span>Mitigación</span><b style="color:#60a5fa">-${Math.round(es.dmgRed * 100)}%</b></div>` : '',
      es.xpBonus ? `<div class="ts-pill"><span>Bonus XP</span><b style="color:#4ade80">+${Math.round(es.xpBonus * 100)}%</b></div>` : '',
      es.zenBonus ? `<div class="ts-pill"><span>Bonus Zen</span><b style="color:#facc15">+${Math.round(es.zenBonus * 100)}%</b></div>` : ''
    ].filter(Boolean).join('');

    const sealSpec = getSealUpgradeSpec(item);
    const originBadgeHtml = sealSpec
      ? `<div class="wt-bind" style="color:${sealSpec.tier.color}">🛡 Origen: <b>${sealSpec.tier.short}</b> · Sello seguro hasta <b>+${sealSpec.maxSafePlus}</b></div>`
      : '';

    return `
      <div class="wow-tip" style="border-color:${rar.color}">
        <div class="tip-head">
          <div class="tip-icon" style="border-color:${rar.color};box-shadow:inset 0 0 14px ${rar.color}33">${itemArt(ico, 42)}</div>
          <div>
            <div class="wt-name" style="color:${rar.color}">${getItemDisplayName(item)}</div>
            <div class="wt-sub">${rar.name} • ${getSlotLabel(item)} • <b>iLvl ${item.iLvl}</b></div>
            <div class="wt-bind">${item.bind === 'BoP' ? 'Se liga al recoger (BoP)' : 'Se liga al equipar (BoE — Subastable / Baúl)'}</div>
            ${originBadgeHtml}
            ${classBadgeHtml}
          </div>
        </div>
        ${statCards ? `<div class="tip-stat-grid">${statCards}</div>` : ''}
        ${item.proc ? `<div class="wt-proc">⚡ <b>Efecto Activo — ${item.proc.label}:</b> ${item.proc.desc}</div>` : ''}
        ${item.slot === 'pet' ? `<div class="wt-pet">🐾 Compañero / Montura de MU Season 6 — bonificaciones activas al equipar</div>` : ''}
        ${item.luck ? `<div class="wt-mu">✦ Luck (Crítico +3% & +15% éxito Soul/Chaos)</div>` : ''}
        ${item.addOpt ? `<div class="wt-mu">✦ Opción Adicional de Life: +${item.addOpt}</div>` : ''}
        ${item.harmonyOpt ? `<div class="wt-harm">★ ${item.harmonyOpt.label}</div>` : ''}
        ${item.pvp380Opt
          ? `<div class="wt-pvp380">❖ ${item.pvp380Opt.label}</div>`
          : (item.item380 ? `<div class="wt-pvp380-hint">❖ Equipo Nivel 380 — Activa su Opción Morada PvP en Forja [G]</div>` : '')}
        ${item.isSocket ? `
          <div class="wt-socket-box">
            <div class="wt-sock-title">✦ Ranuras Socket (${(item.sockets || []).filter(Boolean).length}/${(item.sockets || [null, null]).length})</div>
            ${(item.sockets || [null, null]).map((sp, i) => {
              const def = sp ? SEED_SPHERES[sp] : null;
              return `<div class="wt-sock-row" style="color:${def ? def.color : '#64748b'}">Socket #${i + 1}: ${def ? `<b>${def.name}</b> (${def.desc})` : 'Vacío — Engarzar en Forja [G]'}</div>`;
            }).join('')}
            ${item.socketBonus ? `<div class="wt-sock-bonus">★ ${item.socketBonus.label}</div>` : ''}
          </div>
        ` : ''}
        ${item.ancientSet ? `<div class="wt-anc">★ Conjunto Ancient [${item.ancientSet}] (2p: +5% Crít/+5% Daño, 4p: +8% Exc/+8% Daño)</div>` : ''}
        ${(item.ancientSet || item.isSocket) ? `<div class="wt-excl">Regla MU S6: Exclusivo (no acepta Jewel of Harmony)</div>` : ''}
        ${(item.excOptions || []).map(o => `<div class="wt-exc">◆ ${o.label}</div>`).join('')}
        ${item.flavor && !item.proc ? `<div class="wt-flav">"${item.flavor}"</div>` : ''}
        <div class="wt-val">Valor de venta: <b>${(item.value || 50).toLocaleString()} Zen</b>${cmpHtml}</div>
      </div>
    `;
  }

  render() {
    if (!this.activePanel) return;
    const changed = this.modalWinEl.dataset.section !== this.activePanel;
    const prevScroll = changed ? 0 : this.bodyEl.scrollTop;
    this.modalWinEl.dataset.section = this.activePanel;
    this.modalWinEl.classList.toggle('wide-inv', ['inventory', 'character', 'lore', 'map', 'quests', 'auction', 'dungeon', 'chaos', 'online', 'shop'].includes(this.activePanel));
    const section = sections.find(([id]) => this.activePanel === id);
    const titles = {
      quests: 'Diario de misiones', dungeon: 'Mazmorras y eventos', chaos: 'Forja del Caos',
      auction: 'Casa de subastas', map: 'Atlas del reino', lore: 'Códice de Lorencia',
      npc_dialog: this.activeNpc?.name || 'Diálogo', trade: 'Intercambio'
    };
    this.titleEl.textContent = titles[this.activePanel] || section?.[1] || 'Panel';
    if (changed) {
      if (!document.getElementById('gameHud').inert) {
        this.returnFocus = document.activeElement;
      }
      const scenes = {
        inventory: 'forge', chaos: 'forge', shop: 'elbeland', talents: 'icarus', online: 'lorencia',
        quests: 'noria', auction: 'devias', dungeon: 'bloodcastle', map: 'tarkan', lore: 'losttower'
      };
      this.modalWinEl.querySelector('.modal-head .landscape')?.remove();
      this.modalWinEl.querySelector('.modal-head').insertAdjacentHTML('afterbegin', landscape(scenes[this.activePanel] || this.state.zoneId));
      this.nav.hidden = !section;
      document.getElementById('modalSeal').innerHTML = lineIcon(section?.[3] || 'scroll', 24);
      for (const button of this.nav.children) {
        if (button.dataset.panel === this.activePanel) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
      this.nav.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      this.modalEl.querySelector('#modalClose').focus({ preventScroll: true });
    }
    document.getElementById('gameHud').inert = true;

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
}

Object.assign(
  PanelManager.prototype,
  characterPanelMethods,
  inventoryPanelMethods,
  questsAndEventsPanelMethods,
  commercePanelMethods,
  worldAndSocialPanelMethods
);
