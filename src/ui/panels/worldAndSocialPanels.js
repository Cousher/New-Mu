// World Map, Lore Codex, NPC Dialogue, Online Roster & Trade Panels
import { CLASS_DATA, FACTION_DATA } from '../../data/classes.js';
import { ZONES, QUESTS, REPUTATIONS, MOSS_CHESTS, getWarpsForZone } from '../../data/world.js';
import { LORE_CATEGORIES, LORE_ENTRIES, LORE_STONES, NPC_DIALOGUES } from '../../data/lore.js';
import { RARITIES, getItemDisplayName } from '../../data/items.js';
import { svgIcon } from '../icons.js';
import { itemArt, landscape } from '../art.js';
import { sound } from '../../engine/audio.js';
import { escapeHtml } from '../../../shared/escape.js';

export const worldAndSocialPanelMethods = {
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
          const warps = getWarpsForZone(z.id);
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
              ${warps.length > 1 ? `
                <div style="display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 8px">
                  ${warps.map(w => `<button class="pill-btn" style="padding:3px 7px;font-size:11px" data-warp-zone="${z.id}" data-warp-id="${w.id}" title="${w.label} (Niv. ${w.minLv}+)">${w.shortLabel}</button>`).join('')}
                </div>
              ` : ''}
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
    this.bodyEl.querySelectorAll('[data-warp-id]').forEach(b => b.addEventListener('click', () => {
      if (s.warpToSpot(b.dataset.warpZone, b.dataset.warpId)) this.close();
    }));
    this.bodyEl.querySelectorAll('[data-travel]').forEach(b => b.addEventListener('click', () => {
      if (s.enterZone(b.dataset.travel)) this.close();
    }));
  },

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
  },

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
  },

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
  },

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
  },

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
};
