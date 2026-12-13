// All WoW x MU Season 6 Modal Panels & Character Creation Screen
import { CLASS_DATA, FACTION_DATA, MASTER_TREE, HEROIC_PATHS, APEX_TALENTS } from '../data/classes.js';
import {
  ZONES, QUESTS, REPUTATIONS, MOSS_CHESTS, MYTHIC_AFFIXES, MYTHIC_ZONES,
  getActiveMythicAffixes, getMythicAffixesForLevel, MYTHIC_RATING_MILESTONES,
  PREY_CONTRACTS, getActiveSeasonalEvent, getRepTier,
  getActiveLegacyReturnEvent, getLegacyReturnXpBonus, LEGACY_RETURN_COSMETIC,
  ABYSS_MAX_TIER, ABYSS_LOOT_MAX_PLUS, ABYSS_TIERS, COMPANION_ROLES
} from '../data/world.js';
import { LORE_CATEGORIES, LORE_ENTRIES, LORE_STONES, NPC_DIALOGUES } from '../data/lore.js';
import {
  RARITIES, SLOTS, JEWEL_INFO, CHAOS_RECIPES, SHOP_CATALOG, HONOR_SHOP_CATALOG, REP_REWARDS, ACHIEVEMENTS,
  SEED_SPHERES, SEED_SPHERE_KEYS, MATERIALS_INFO, PROFESSION_RECIPES, getWardrobeAppearanceLabel,
  ANCIENT_SET_BY_CLASS, canCatalyzeToAncient, catalyzeItemToAncient, TRADING_POST_CATALOG,
  canClassEquipItem, formatAllowedClasses, getItemEffectiveStats, getItemDisplayName, getSlotLabel,
  getEquipmentVisuals, getActiveTransmogList, LOUIS_CUSTOM_SKINS, LOUIS_CLIENT_WINGS
} from '../data/items.js';
import { getPvpRank } from '../game/state.js';
import {
  MAX_HERO_LEVEL,
  getActiveSeasonInfo,
  MAX_PRESTIGE_RESETS,
  RESET_BONUS_STAT_POINTS,
  calcPrestigeResetZenCost,
  getPrestigeResetTitle,
  getDailyCycleKey,
  calcUpgradeSuccessRate,
  calcChaosUpgradeCost,
  calcBoxFusionCost,
  compareItemStats,
  VAULT_TRACKS,
  VAULT_MAX_PLUS,
  MAX_MYTHIC_LEVEL,
  MAX_MYTHIC_LOOT_LEVEL,
  LEGACY_KILLS_PER_RUN,
  SEAL_TIERS,
  SEAL_ORDER,
  SEAL_EXCHANGE_RATIO,
  calcCumulativeSealCap,
  getSealUpgradeSpec,
  inferItemOrigin,
  MAX_ACCOUNT_SLOTS,
  MAX_STASH_SLOTS,
  MAX_GREMORY_SLOTS
} from '../../shared/rules.js';
import { svgIcon } from './icons.js';
import { askAboutSave, setUpCreation } from './creation.js';
import { itemArt, landscape, lineIcon, portrait, sectionButtons, sections, skillArt } from './art.js';
import { sound } from '../engine/audio.js';
import { escapeHtml } from '../../shared/escape.js';
import { filterBagItems, isSpecialBagItem } from './nduiFeatures.js';
import { DAILY_LOGIN_REWARDS, DAILY_CONTRACT_KINDS, msUntilDailyReset, getRestedCap, getDailyBonusReward, getContractReward } from '../../shared/daily.js';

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
  }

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
  }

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
  }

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
            <span>Zen Compartido <span class="stash-acc-pill">@${s.accountKey}</span></span>
            ${svgIcon('coins', 15, '#facc15')}
          </div>
          <div class="stash-zen-balances">
            <div class="szb-pill"><span>Mochila (${s.playerName})</span><b>${s.zen.toLocaleString()}</b></div>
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
                ? `<button class="btn-gold" id="actStashWithdrawBtn">← Retirar a la Mochila de ${s.playerName}</button>`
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
  }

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
  }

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
  }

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
  }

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

  renderWorldMap() {
    const s = this.state;
    const allZones = Object.values(ZONES);
    const visitedCount = allZones.filter(z => s.visitedZones?.[z.id]).length;
    const zones = this.mapFilter === 'all' ? allZones
                : this.mapFilter === 'open' ? allZones.filter(z => z.type === 'open')
                : this.mapFilter === 'inst' ? allZones.filter(z => z.type === 'dungeon' || z.type === 'raid')
                : allZones.filter(z => z.type === 'pvp');

    const altFreeMode = !!(s.warbandMentors?.freeMode || (Number(s.warbandMentors?.count) || 0) > 0);
    this.bodyEl.innerHTML = `
      <div class="lore-progress-bar">
        <div>Viaje rápido · <b>${ZONES[s.zoneId].name}</b>${altFreeMode ? ` <span class="cp-chip ok" style="margin-left:6px" title="Tienes un héroe Nv.60 en tu cuenta: todos los reinos de mundo abierto están desbloqueados sin restricción de nivel.">✦ Modo Libre Alts (Mentor Nv.60)</span>` : ''}</div>
        <div style="color:#fde68a;font-family:var(--font-mono)">Reinos explorados: <b>${visitedCount}/${allZones.length}</b></div>
      </div>
      <div class="ah-filters" style="margin-bottom:10px">
        <button class="pill-btn ${this.mapFilter === 'all' ? 'active' : ''}" data-mf="all">Todos (${allZones.length})</button>
        <button class="pill-btn ${this.mapFilter === 'open' ? 'active' : ''}" data-mf="open">Continente Abierto (${allZones.filter(z => z.type === 'open').length})</button>
        <button class="pill-btn ${this.mapFilter === 'inst' ? 'active' : ''}" data-mf="inst">Mazmorras & Bandas (${allZones.filter(z => z.type === 'dungeon' || z.type === 'raid').length})</button>
        <button class="pill-btn ${this.mapFilter === 'pvp' ? 'active' : ''}" data-mf="pvp">PvP & Asedio (${allZones.filter(z => z.type === 'pvp').length})</button>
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
              ${landscape(z.id)}
              <div class="mc-head-row">
                <span class="mc-type">${z.type === 'open' ? 'REINO ABIERTO' : z.type === 'dungeon' ? 'MAZMORRA' : z.type === 'raid' ? 'BANDA / RAID' : 'CAMPO PvP'}</span>
                <span class="mc-badge ${visited ? 'visited' : 'unvisited'}">${visited ? '✓ Explorado' : '★ Nuevo'}</span>
              </div>
              <h4>${z.name}</h4>
              <div class="muted">${z.subtitle}</div>
              ${z.loreBlurb ? `<div class="mc-blurb">${z.loreBlurb}</div>` : ''}
              ${Array.isArray(z.spotHints) && z.spotHints.length ? `
                <div class="spot-hints">
                  ${z.spotHints.map(sp => `<div class="spot-chip" style="border-left:3px solid ${sp.color || '#facc15'}"><b>${sp.name}</b><span>${sp.bonus}</span></div>`).join('')}
                </div>
              ` : ''}
              <div class="mc-meta-strip">
                <span>${npcCount} NPC${npcCount === 1 ? '' : 's'}</span>
                ${stones.length ? `<span>Códice ${stonesRead}/${stones.length}</span>` : ''}
                ${z.bossName ? `<span style="color:#fca5a5">☠ ${z.bossName}</span>` : ''}
              </div>
              <div class="mc-rep">Facción: ${REPUTATIONS[z.repId]?.name || '—'}</div>
              <button class="${isCur ? 'btn-sub' : 'btn-gold'}" data-travel="${z.id}" style="width:100%">
                ${isCur ? 'Volver al inicio de la zona' : `Viajar a ${z.name}`}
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
        <div><b>Crónicas del Continente de MU</b> — Descubre historia hablando con NPCs, explorando los 37 Reinos y leyendo Piedras de Lore [F].</div>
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
                <div class="li-title">${ok ? '◆ ' : '◇ '}${ok ? e.title : 'Crónica sin descubrir'}</div>
                <div class="li-sub">${ok ? e.subtitle : `Pista: ${e.source}`}</div>
              </button>
            `;
          }).join('')}
        </div>
        <div class="lore-reader">
          ${landscape(s.zoneId)}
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
            <div class="lr-title" style="color:#94a3b8">Capítulo sin descubrir</div>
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
    const roleIcon = npc.role === 'shop' ? 'orb' : npc.role === 'chaos' ? 'sparkle' : npc.role === 'auction' ? 'crown' : npc.role === 'lore' ? 'scroll' : npc.role === 'dungeon' ? 'skull' : npc.role === 'pvp' ? 'sword' : npc.role === 'phantom_buff' ? 'sparkle' : 'shield';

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
      else if (npc.role === 'map') svc = { panel: 'map', label: 'Abrir Atlas de los 37 Reinos [M]' };
      else if (npc.role === 'inventory') svc = { panel: 'inventory', label: 'Abrir Arsenal & Bóveda [B]' };
    }

    const renderMiniQuest = (qId, mode) => {
      const q = QUESTS[qId];
      if (!q) return '';
      const aq = s.activeQuests[qId];
      const accepting = this.pendingQuestIds.has(qId);
      const completing = this.pendingCompleteQuestIds.has(qId);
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
            ${mode === 'avail' ? `<button class="btn-gold" data-npca="${qId}" ${accepting ? 'disabled' : ''}>${accepting ? 'Aceptando...' : 'Aceptar Misión'}</button>` : ''}
            ${mode === 'ready' ? `<button class="btn-gold" data-npcc="${qId}" ${completing ? 'disabled' : ''}>${completing ? 'Entregando...' : '¡Entregar y Reclamar Recompensa!'}</button>` : ''}
            ${mode === 'active' ? `<span class="eq-tag" style="margin:0">✓ Misión en curso</span>` : ''}
            ${mode === 'active' && q.zone !== s.zoneId ? `<button class="btn-sub" data-npcgoto="${q.zone}">Viajar a ${ZONES[q.zone]?.name}</button>` : ''}
          </div>
        </div>
      `;
    };

    const isPhantom = npc.role === 'phantom_buff';
    const isMoss = npc.role === 'moss';
    const phantomEligible = s.level <= 25;
    const phantomActive = !!s.player?.buffs?.phantom_bless;
    const mossReveal = isMoss && this.lastBoxReveal && this.lastBoxReveal.item ? this.lastBoxReveal : null;

    this.bodyEl.innerHTML = `
      <div class="npc-dialog-head">
          ${landscape(s.zoneId)}
        <div class="npc-crest" style="border-color:${npc.color || '#d4af37'}">${svgIcon(roleIcon, 26, npc.color || '#f6d784')}</div>
        <div>
          <div class="npc-d-name">${npc.name}</div>
          <div class="npc-d-sub">${npc.title} • <b style="color:${npc.color || '#f6d784'}">${dlg.faction}</b> • ${ZONES[s.zoneId]?.name || ''}</div>
        </div>
      </div>

      ${this.feedbackMsg ? `<div class="feedback-bar">${this.feedbackMsg}</div>` : ''}

      <div class="npc-quote-box">“${greeting}”</div>

      ${mossReveal ? `
        <div class="inv-reveal-card" style="margin-bottom:12px">
          <div class="irc-head">
            <div class="irc-title">${svgIcon('sparkle', 16, '#facc15')} ¡${mossReveal.boxName || 'Tesoro de Moss'} Revelado!</div>
            <button class="irc-close" id="btnCloseMossReveal" title="Cerrar aviso">✕</button>
          </div>
          <div class="irc-drops">
            <span class="irc-chip item" style="border-color:${(RARITIES[mossReveal.item.rarity] || RARITIES.common).color};color:${(RARITIES[mossReveal.item.rarity] || RARITIES.common).color}">
              ${itemArt(this.getItemIcon(mossReveal.item), 22)} ${getItemDisplayName(mossReveal.item)}
            </span>
          </div>
        </div>
      ` : ''}

      ${this.activeNpcReply ? `
        <div class="npc-quote-box reply">
          <div class="npc-reply-q">Pregunta: ${this.activeNpcReply.q}</div>
          <div>“${this.activeNpcReply.a}”</div>
          ${this.activeNpcReply.loreTitle ? `<div style="margin-top:8px;font-size:11.5px;color:#fde047">📜 Capítulo disponible en Códice [J]: <b>${this.activeNpcReply.loreTitle}</b> <button class="btn-mini-link" data-openlore="${this.activeNpcReply.loreId}" style="margin-left:6px">Leer en Códice</button></div>` : ''}
        </div>
      ` : ''}

      ${isMoss ? `
        <div class="moss-shop-box">
          <div class="moss-head">
            <b style="color:#facc15">🎲 Cofres Misteriosos del Mercader Moss (Sumidero de Zen MU S6)</b>
            <span class="zen-pill gold-medallion">${svgIcon('coins', 14, '#facc15')} Tu Zen: <b>${s.zen.toLocaleString()}</b></span>
          </div>
          <div class="moss-grid">
            ${MOSS_CHESTS.map(ch => {
              const canAfford = s.zen >= ch.cost;
              const tagLbl = ch.tag || (ch.id === 'moss_weapon' ? 'ARMAS S6 · 380 / SOCKET' : ch.id === 'moss_trinket' ? 'ABALORIO · PROC ACTIVO' : 'MASCOTA / MONTURA MU');
              return `
                <div class="chaos-card moss-card" style="border-color:${ch.color}66">
                  <div class="df-tag" style="color:${ch.color}">${tagLbl}</div>
                  <h4 style="margin-top:2px">${ch.name}</h4>
                  <p class="muted">${ch.desc}</p>
                  <div class="cc-cost">Coste: <b style="color:#facc15">${ch.cost.toLocaleString()} Zen</b></div>
                  <button class="${canAfford ? 'btn-gold' : 'btn-sub'}" data-moss="${ch.id}" ${canAfford ? '' : 'disabled'}>
                    🎲 Probar Suerte (${ch.cost.toLocaleString()} Zen)
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      ${isPhantom ? `
        <div class="npc-service-bar">
          <button class="btn-gold" id="btnPhantomBuff" ${phantomEligible ? '' : 'disabled'}>
            ✨ ${phantomEligible ? (phantomActive ? 'Renovar Bendición del Fantasma (15m • Gratis)' : 'Recibir Bendición del Soldado Fantasma (Gratis • Nv. 1–25)') : 'Bendición solo disponible hasta Nivel 25'}
          </button>
          <button class="btn-sub" data-npcsvc="character">Ver Atributos [C]</button>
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

    this.bodyEl.querySelector('#btnCloseMossReveal')?.addEventListener('click', () => {
      this.lastBoxReveal = null;
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-moss]').forEach(b => b.addEventListener('click', () => {
      const res = s.gambleMossChest(b.dataset.moss);
      this.feedbackMsg = res.msg || '';
      this.render();
    }));
    this.bodyEl.querySelector('#btnPhantomBuff')?.addEventListener('click', () => {
      const res = s.requestPhantomBuff();
      this.feedbackMsg = res.msg || '';
      this.render();
    });
    this.bodyEl.querySelectorAll('[data-npcsvc]').forEach(b => b.addEventListener('click', () => {
      const target = b.dataset.npcsvc;
      this.activePanel = target;
      this.feedbackMsg = '';
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-npca]').forEach(b => b.addEventListener('click', () => {
      const qId = b.dataset.npca;
      if (!qId || this.pendingQuestIds.has(qId)) return;
      const title = QUESTS[qId]?.title || qId;
      if (s.acceptQuest(qId)) {
        if (s.onlineMode && s.net) {
          this.pendingQuestIds.add(qId);
          this.feedbackMsg = `Aceptando misión [${title}]...`;
        } else {
          this.feedbackMsg = `¡Aceptaste la misión [${title}]!`;
        }
      } else {
        this.feedbackMsg = s.onlineMode ? 'Sin conexión con el servidor para aceptar la misión.' : 'Esta misión ya no está disponible.';
      }
      this.render();
    }));
    this.bodyEl.querySelectorAll('[data-npcc]').forEach(b => b.addEventListener('click', () => {
      const qId = b.dataset.npcc;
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

    const lfgList = Array.isArray(s.lfgListings) ? s.lfgListings : [];
    const myLfg = lfgList.find(x => x.leaderId === s.myNetId) || null;
    const LFG_ACTIVITIES = [
      { id: 'bloodcastle', label: 'Blood Castle (Mazmorra / M+)' },
      { id: 'kalima', label: 'Kalima — Lord of Kundun (Raid / M+)' },
      { id: 'kanturu_core', label: 'Torre de Refinería — Maya y Nightmare (Raid / M+)' },
      { id: 'refuge', label: 'Refugio de Balgass — Dark Elf (3ª Clase / M+)' },
      { id: 'raklion_boss', label: 'Criadero de Selupan — Hatchery (Master / M+)' },
      { id: 'swamp', label: 'Swamp of Calmness — Medusa (Raid / M+)' },
      { id: 'landoftrials', label: 'Land of Trials — Erohim (Raid / M+)' },
      { id: 'devilsquare', label: 'Devil Square (4 Oleadas)' },
      { id: 'chaoscastle', label: 'Chaos Castle (Arena Ancient)' },
      { id: 'illusiontemple', label: 'Illusion Temple (3 Reliquias)' },
      { id: 'doppelganger', label: 'Doppelganger — Ice Walker (3 Oleadas)' },
      { id: 'imperialguardian', label: 'Fortaleza Imperial — Gaion Kharein (3 Sectores)' },
      { id: 'crywolf', label: 'Defensa de Crywolf (Fortaleza)' },
      { id: 'loren_pvp', label: 'Asedio de Loren (PvP)' },
      { id: 'duelarena', label: 'Arena de Duelo PvP (1v1)' },
      { id: 'santavillage', label: 'Aldea de Santa — Santa Maldito' },
      { id: 'silentmap', label: 'Mapa del Silencio — Anubisath (Custom / M+)' },
      { id: 'acheron', label: 'Ciudadela de Acheron — Rey Gólem (Custom / M+)' },
      { id: 'hunt', label: 'Caza Libre / Leveo Co-op' }
    ];
    const actLabel = id => LFG_ACTIVITIES.find(a => a.id === id)?.label || id;

    this.bodyEl.innerHTML = `
      <div class="tab-strip" style="justify-content:space-between;align-items:center">
        <div style="display:flex;gap:6px;flex-wrap:wrap">
          <button class="tab-btn ${this.onlineTab === 'roster' ? 'active' : ''}" data-ot="roster">Jugadores y grupo (${list.length})</button>
          <button class="tab-btn ${this.onlineTab === 'lfg' ? 'active' : ''}" data-ot="lfg">📣 Buscador LFG (${lfgList.length})</button>
          <button class="tab-btn ${this.onlineTab === 'guild' ? 'active' : ''}" data-ot="guild">Gremio ${guild ? `[${escapeHtml(guild.tag)}]` : ''}</button>
          <button class="tab-btn ${this.onlineTab === 'leaderboard' ? 'active' : ''}" data-ot="leaderboard">Salón de la Fama</button>
        </div>
        ${(s.isAdmin || !s.onlineMode) ? `<button class="mini-act-btn" id="btnTriggerInvasion" title="Invocar Invasión Dorada (Admin / Local)">★ Invocar Invasión Dorada</button>` : ''}
      </div>
      ${this.feedbackMsg ? `<div class="feedback-bar">${escapeHtml(this.feedbackMsg)}</div>` : ''}

      ${this.onlineTab === 'roster' ? `
        <div class="df-intro">
          Estado del Reino: <b style="color:${s.onlineMode ? '#4ade80' : '#f87171'}">${s.onlineMode ? 'CONECTADO EN TIEMPO REAL' : 'MODO LOCAL (OFFLINE)'}</b>
          • Cuenta: <b>${s.accountKey ? '@' + escapeHtml(s.accountKey) + ' (Nube)' : 'Invitado Online'}</b>
          ${s.isAdmin ? ' • <b style="color:#facc15">★ ADMIN</b>' : ''}
        </div>

        <div class="party-box">
          <div class="party-box-head">
            <div>
              <b style="color:#93c5fd">⚔ Grupo</b>
              <span class="muted"> • +25% XP Co-op, misiones compartidas, curas y auras • <b>Set Party +10% XP</b> con 3+ clases distintas</span>
            </div>
            <div style="display:flex;gap:6px;align-items:center">
              ${party
                ? `<button class="btn-sub" id="btnPanelReadyCheck" style="padding:4px 10px;font-size:11.5px">✓ Ready Check</button>
                   <button class="btn-danger" id="btnLeaveParty" style="padding:4px 10px;font-size:11.5px">Salir del Grupo</button>`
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
                      <b style="color:${mc.color}">${m.isLeader ? '👑 ' : ''}${escapeHtml(m.name)}</b>
                      <span class="muted"> • Niv.${m.level} ${mc.name} • ${ZONES[m.zoneId]?.name || escapeHtml(m.zoneId)} • HP ${m.hp}/${m.maxHp} • SD ${m.sd || 0}/${m.maxSd || 100}</span>
                    </div>
                    <div class="ah-buy">
                      ${isLeader && m.id !== s.myNetId ? `<button class="mini-act-btn danger" data-kick="${escapeHtml(m.id)}">Expulsar</button>` : ''}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `<div class="muted">Aún no estás en un grupo. Crea uno, busca en <b>Buscador LFG</b> o invita a cualquier jugador conectado debajo.</div>`}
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
                    ${p.guildTag ? `<span class="guild-tag-pill">[${escapeHtml(p.guildTag)}]</span> ` : ''}${escapeHtml(p.name)} ${p.heroTitle ? `<span style="color:#fde68a;font-size:11px">&lt;${escapeHtml(p.heroTitle)}&gt;</span>` : ''} ${isMe ? '<span style="color:#facc15">(Tú)</span>' : ''}
                    <span style="color:#efe5cf;font-weight:600">• Niv.${p.level}${p.masterLevel ? ' ML ' + p.masterLevel : ''} ${cls.name}</span>
                  </div>
                  <div class="muted"><span style="color:${fac.color}">${fac.name}</span> • Ubicación: <b>${z?.name || escapeHtml(p.zoneId)}</b></div>
                </div>
                <div class="ah-buy" style="gap:5px">
                  ${!isMe && !inMyParty && s.onlineMode ? `<button class="btn-sub" data-invite="${escapeHtml(p.id)}" style="padding:4px 8px;font-size:11.5px">+ Grupo</button>` : ''}
                  ${!isMe && s.onlineMode && s.accountKey && p.zoneId === s.zoneId ? `<button class="btn-sub" data-trade="${escapeHtml(p.id)}" style="padding:4px 8px;font-size:11.5px">🤝 Comerciar</button>` : ''}
                  ${!isMe && s.onlineMode && canManageGuild && !p.guildTag ? `<button class="btn-sub" data-ginvite="${escapeHtml(p.id)}" style="padding:4px 8px;font-size:11.5px">+ Gremio</button>` : ''}
                  ${!isMe && p.zoneId !== s.zoneId ? `<button class="btn-gold" data-joinzone="${escapeHtml(p.zoneId)}" style="padding:4px 8px;font-size:11.5px">Ir a ${z?.name || escapeHtml(p.zoneId)}</button>` : `<span class="muted">${isMe ? 'En línea' : inMyParty ? 'En Grupo' : ''}</span>`}
                </div>
              </div>
            `;
          }).join('') || '<div class="empty-tip">Conéctate al servidor multijugador para ver a los héroes del reino en vivo.</div>'}
        </div>

      ` : this.onlineTab === 'lfg' ? `
        <div class="party-box">
          <div class="party-box-head">
            <div>
              <b style="color:#f6d784">📣 Buscador de Party (LFG — MU S6)</b>
              <span class="muted"> • Publica tu grupo para Mazmorras M+, Devil Square, Chaos Castle o Caza Co-op. ¡Reúne 3+ clases distintas para <b>Set Party +10% XP extra</b>!</span>
            </div>
            <button class="mini-act-btn" id="btnRefreshLfg">↻ Actualizar</button>
          </div>
          <div class="lfg-form-row">
            <select id="selLfgAct" class="wow-input">
              ${LFG_ACTIVITIES.map(a => `<option value="${a.id}" ${this.lfgActivity === a.id ? 'selected' : ''}>${a.label}</option>`).join('')}
            </select>
            <input id="inpLfgMinLv" class="wow-input" type="number" min="1" max="60" value="${this.lfgMinLv}" style="width:92px" title="Nivel mínimo" placeholder="Nv. mín" />
            <input id="inpLfgNote" class="wow-input" maxlength="80" value="${escapeHtml(this.lfgNote || '')}" placeholder="Nota (ej. Buscamos Elf soporte o DW para M+3)" style="flex:1;min-width:160px" />
            <button class="btn-gold" id="btnPostLfg" ${s.onlineMode ? '' : 'disabled'}>${myLfg ? 'Actualizar Anuncio' : '📣 Publicar Grupo'}</button>
            ${myLfg ? `<button class="btn-danger" id="btnLeaveLfg" style="padding:6px 10px;font-size:12px">Retirar</button>` : ''}
          </div>
        </div>

        <div class="ah-table">
          ${lfgList.map(entry => {
            const isMine = entry.leaderId === s.myNetId;
            const inThisParty = !!(party && entry.partyId && party.id === entry.partyId);
            const full = (entry.members?.length || 1) >= 5;
            const meetsLv = s.level >= (entry.minLv || 1);
            const classPills = (entry.members || []).map(m => {
              const mc = CLASS_DATA[m.classId] || CLASS_DATA.dk;
              return `<span class="lfg-cls-pill" style="border-color:${mc.color}88;color:${mc.color}">${mc.short || escapeHtml(String(m.classId || '').toUpperCase())} Nv.${m.level}</span>`;
            }).join('');
            return `
              <div class="ah-row">
                <div>
                  <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                    <b style="color:#f6d784">${escapeHtml(actLabel(entry.activity))}</b>
                    <span class="cp-chip">${(entry.members?.length || 1)}/5 héroes</span>
                    <span class="cp-chip">Nv.${entry.minLv || 1}+</span>
                    ${entry.setPartyReady ? `<span class="cp-chip ok">✦ Set Party +10% XP</span>` : `<span class="cp-chip">${entry.distinctClasses || 1}/3 clases</span>`}
                  </div>
                  <div class="muted" style="margin-top:3px">Líder: <b>${escapeHtml(entry.leaderName)}</b>${entry.note ? ` — “${escapeHtml(entry.note)}”` : ''}</div>
                  <div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:5px">${classPills}</div>
                </div>
                <div class="ah-buy">
                  ${isMine
                    ? `<button class="mini-act-btn danger" id="btnLeaveLfgRow">Retirar</button>`
                    : inThisParty
                      ? `<span class="eq-tag" style="margin:0">✓ Tu Grupo</span>`
                      : `<button class="btn-gold" data-lfgjoin="${escapeHtml(entry.id)}" ${(!s.onlineMode || full || !meetsLv) ? 'disabled' : ''} style="padding:5px 12px;font-size:12px">${full ? 'Lleno 5/5' : !meetsLv ? `Req. Nv.${entry.minLv}` : 'Unirse'}</button>`}
                </div>
              </div>
            `;
          }).join('') || `<div class="empty-tip">No hay grupos publicados aún. ¡Sé el primero en publicar un anuncio arriba para formar Party Co-op!</div>`}
        </div>

      ` : this.onlineTab === 'guild' ? `
        ${!s.onlineMode || !s.accountKey ? `
          <div class="empty-tip">Los Gremios (chat, rangos y banco compartido en SQLite) requieren iniciar sesión con una cuenta registrada en línea.</div>
        ` : !guild ? `
          ${s.pendingGuildInvite ? `
            <div class="party-box" style="border-color:#d4af37">
              <div><b>Invitación pendiente:</b> ${escapeHtml(s.pendingGuildInvite.fromName)} te invitó a unirte a <b>[${escapeHtml(s.pendingGuildInvite.guildTag)}] ${escapeHtml(s.pendingGuildInvite.guildName)}</b></div>
              <div style="margin-top:8px;display:flex;gap:8px">
                <button class="btn-gold" id="btnAcceptGuildPanel">Aceptar Invitación</button>
                <button class="btn-sub" id="btnDeclineGuildPanel">Rechazar</button>
              </div>
            </div>
          ` : ''}
          <div class="party-box">
            <h4 style="margin:0 0 6px;color:#f6d784">Fundar un Nuevo Gremio (Costo: 500 Zen)</h4>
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
                <b style="color:#f6d784;font-size:15px">[${escapeHtml(guild.tag)}] ${escapeHtml(guild.name)}</b>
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
                  ${(guild.log || []).slice(-6).reverse().map(line => `<div>• ${escapeHtml(line)}</div>`).join('')}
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
                      <b style="color:${mc.color}">${escapeHtml(m.name)}</b>
                      <span class="muted"> (@${escapeHtml(m.account)}) • Niv.${m.level} ${mc.name} • <b>${rk}</b></span>
                    </div>
                    <div class="ah-buy" style="gap:5px">
                      ${myGuildRank === 'leader' && m.account !== s.accountKey ? `
                        <button class="mini-act-btn" data-grank="${escapeHtml(m.account)}" data-nextrank="${m.rank === 'officer' ? 'member' : 'officer'}">${m.rank === 'officer' ? 'Degradar' : 'Ascender'}</button>
                      ` : ''}
                      ${canManageGuild && m.account !== s.accountKey && m.rank !== 'leader' && !(myGuildRank === 'officer' && m.rank === 'officer') ? `
                        <button class="mini-act-btn danger" data-gkick="${escapeHtml(m.account)}">Expulsar</button>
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
                      <div style="font-weight:700;color:${cls.color}">${escapeHtml(row.playerName || row.name || 'Héroe')} <span style="color:#efe5cf;font-weight:600">• ${cls.name}</span></div>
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
      if (this.onlineTab === 'lfg' && s.onlineMode) s.refreshLfg();
      this.render();
    }));
    this.bodyEl.querySelector('#btnRefreshLfg')?.addEventListener('click', () => {
      s.refreshLfg();
      this.feedbackMsg = 'Actualizando lista de grupos LFG...';
      this.render();
    });
    this.bodyEl.querySelector('#selLfgAct')?.addEventListener('change', e => { this.lfgActivity = e.target.value; });
    this.bodyEl.querySelector('#inpLfgMinLv')?.addEventListener('input', e => { this.lfgMinLv = Math.max(1, Math.min(60, Number(e.target.value) || 1)); });
    this.bodyEl.querySelector('#inpLfgNote')?.addEventListener('input', e => { this.lfgNote = e.target.value; });
    this.bodyEl.querySelector('#btnPostLfg')?.addEventListener('click', () => {
      const act = this.bodyEl.querySelector('#selLfgAct')?.value || this.lfgActivity;
      const minLv = Math.max(1, Math.min(60, Number(this.bodyEl.querySelector('#inpLfgMinLv')?.value) || 1));
      const note = this.bodyEl.querySelector('#inpLfgNote')?.value?.trim() || '';
      this.lfgActivity = act; this.lfgMinLv = minLv; this.lfgNote = note;
      this.feedbackMsg = s.postLfg(act, note, minLv).msg;
      this.render();
    });
    const handleLeaveLfg = () => {
      this.feedbackMsg = s.leaveLfg().msg;
      this.render();
    };
    this.bodyEl.querySelector('#btnLeaveLfg')?.addEventListener('click', handleLeaveLfg);
    this.bodyEl.querySelector('#btnLeaveLfgRow')?.addEventListener('click', handleLeaveLfg);
    this.bodyEl.querySelectorAll('[data-lfgjoin]').forEach(b => b.addEventListener('click', () => {
      this.feedbackMsg = s.joinLfg(b.dataset.lfgjoin).msg;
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
    this.bodyEl.querySelector('#btnPanelReadyCheck')?.addEventListener('click', () => {
      const res = s.startReadyCheck('Mazmorra / Evento');
      this.feedbackMsg = res.msg;
      if (res.ok) this.close();
      else this.render();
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
        Intercambio seguro con <b style="color:#f6d784">${escapeHtml(tr.partnerName)}</b> — Cualquier modificación cancela ambos bloqueos automáticamente (seguridad estilo MU Online).
      </div>
      <div class="trade-grid">
        <div class="trade-col ${mine.locked ? 'locked' : ''}">
          <div class="trade-head">
            <b>Tu Oferta (${escapeHtml(s.playerName)})</b>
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
                <span>${escapeHtml(getItemDisplayName(it))}</span>
                <button class="mini-act-btn danger" data-trrem="${escapeHtml(it.uid)}">✕</button>
              </div>
            `).join('') || '<div class="muted">Sin objetos ofrecidos (selecciona debajo de tu mochila).</div>'}
          </div>
        </div>

        <div class="trade-col ${theirs.locked ? 'locked' : ''}">
          <div class="trade-head">
            <b>Oferta de ${escapeHtml(tr.partnerName)}</b>
            <span class="trade-status ${theirs.confirmed ? 'ok' : theirs.locked ? 'lock' : ''}">${theirs.confirmed ? '✓ CONFIRMADO' : theirs.locked ? '🔒 BLOQUEADO' : 'Editando'}</span>
          </div>
          <div class="trade-zen-show">💰 ${(theirs.zen || 0).toLocaleString()} Zen</div>
          <div class="trade-items">
            ${(theirs.items || []).map(it => `
              <div class="trade-item-chip" style="border-color:${RARITIES[it.rarity]?.color || '#94a3b8'}">
                <span>${escapeHtml(getItemDisplayName(it))} (iLvl ${it.iLvl || 1})</span>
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
