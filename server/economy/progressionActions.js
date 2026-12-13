// Economy Domain Actions: progressionActions
import {
  CLASS_DATA,
  MASTER_TREE,
  HEROIC_PATHS,
  APEX_TALENTS
} from '../../src/data/classes.js';
import {
  ACHIEVEMENTS,
  createKundunBox,
  createWingsItem,
  generateItem,
  makeItemUid
} from '../../src/data/items.js';
import {
  ZONES,
  QUESTS,
  REPUTATIONS,
  getActiveSeasonalEvent
} from '../../src/data/world.js';
import {
  LORE_ENTRIES,
  LORE_STONES
} from '../../src/data/lore.js';
import {
  HELPER_RATES,
  SEAL_TIERS
} from '../../shared/rules.js';
import {
  claimDailyLogin,
  claimDailyContract,
  claimDailyBonus
} from '../../shared/daily.js';

export const PROGRESSIONACTIONS_SET = new Set(["invest_stat","auto_stats","respec_stats","invest_talent","invest_master","respec_talents","select_heroic_path","invest_apex","quest_accept","quest_complete","npc_talk","discover_stone","tutorial_step","tutorial_dismiss","equip_title","helper_tick","claim_daily_login","claim_daily_contract","claim_daily_bonus","claim_vault","phantom_buff"]);

export function handleProgressionActions(env) {
  const { session, msg, db, char, fail, ok, helpers } = env;
  const { ensureVaultCurrent, advanceVaultProgress, addItemToCharBag, applyXpToChar, advanceQuestType, applyDailyRewardSpec, TUTORIAL_STEP_IDS } = helpers;
  switch (msg.action) {
    case 'invest_stat': {
      const valid = ['str', 'agi', 'vit', 'ene', 'cmd'];
      if (!valid.includes(msg.statKey)) return fail('Atributo inválido.', 'character');
      if (msg.statKey === 'cmd' && char.classId !== 'dl') return fail('Solo Dark Lord utiliza Comando (CMD).', 'character');
      const spend = Math.min(Math.max(1, msg.amount || 1), char.statPoints || 0);
      if (spend <= 0) return fail('No tienes Puntos de Atributo disponibles.', 'character');
      char.muStats[msg.statKey] = (char.muStats[msg.statKey] || 0) + spend;
      char.statPoints -= spend;
      return ok(`+${spend} ${msg.statKey.toUpperCase()} asignado.`, { topic: 'character', sound: 'click' });
    }


    case 'auto_stats': {
      const avail = char.statPoints || 0;
      if (avail <= 0) return fail('No tienes puntos libres.', 'character');
      const cls = CLASS_DATA[char.classId] || CLASS_DATA.dk;
      const plan = cls.autoStatPlan || { str: 0.35, agi: 0.25, vit: 0.25, ene: 0.15 };
      let rem = avail;
      const keys = Object.keys(plan);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const add = i === keys.length - 1 ? rem : Math.floor(avail * plan[k]);
        if (add > 0) {
          char.muStats[k] = (char.muStats[k] || 0) + add;
          rem -= add;
        }
      }
      char.statPoints = 0;
      return ok(`¡${avail} puntos MU distribuidos óptimamente para ${cls.name}!`, { topic: 'character', sound: 'forge_ok' });
    }


    case 'respec_stats': {
      const totalSpent = Object.values(char.muStats || {}).reduce((a, b) => a + (b || 0), 0);
      if (totalSpent <= 0) return fail('Aún no has invertido puntos de atributo.', 'character');
      const cost = char.level < 10 ? 0 : char.level * 35;
      if (char.zen < cost) return fail(`Necesitas ${cost.toLocaleString()} Zen para reiniciar atributos.`, 'character');
      char.zen -= cost;
      char.statPoints += totalSpent;
      char.muStats = { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
      return ok(`¡Atributos MU reiniciados (+${totalSpent} pts devueltos${cost ? `, -${cost} Zen` : ', gratis Nv.1-9'})!`, { topic: 'character', sound: 'click' });
    }


    case 'invest_talent': {
      if ((char.talentPoints || 0) <= 0) return fail('No tienes puntos de talento.', 'talents');
      const cls = CLASS_DATA[char.classId] || CLASS_DATA.dk;
      for (const tree of cls.trees) {
        const treeTotal = tree.nodes.reduce((s, n) => s + (char.talents[n.id] || 0), 0);
        const node = tree.nodes.find(n => n.id === msg.nodeId);
        if (node) {
          const cur = char.talents[node.id] || 0;
          if (cur >= node.max) return fail('Talento al máximo.', 'talents');
          if (node.req && treeTotal < node.req) return fail(`Requiere ${node.req} pts en esta rama.`, 'talents');
          char.talents[node.id] = cur + 1;
          char.talentPoints--;
          return ok(`Talento mejorado: ${node.name} (${cur + 1}/${node.max}).`, { topic: 'talents', sound: 'click' });
        }
      }
      return fail('Talento no encontrado.', 'talents');
    }


    case 'invest_master': {
      if ((char.masterPoints || 0) <= 0) return fail('No tienes puntos Master.', 'talents');
      const node = MASTER_TREE.find(m => m.id === msg.nodeId);
      if (!node) return fail('Nodo Master inválido.', 'talents');
      const cur = char.masterTalents[node.id] || 0;
      if (cur >= node.max) return fail('Nodo Master al máximo.', 'talents');
      char.masterTalents[node.id] = cur + 1;
      char.masterPoints--;
      return ok(`Master mejorado: ${node.name} (${cur + 1}/${node.max}).`, { topic: 'talents', sound: 'click' });
    }


    case 'respec_talents': {
      const spent = Object.values(char.talents || {}).reduce((a, b) => a + (b || 0), 0);
      const apexPts = Math.max(0, char.apexPoints || 0);
      if (spent <= 0 && apexPts <= 0) return fail('No tienes talentos invertidos.', 'talents');
      const cost = char.level < 10 ? 0 : char.level * 45;
      if (char.zen < cost) return fail(`Necesitas ${cost.toLocaleString()} Zen para reiniciar talentos.`, 'talents');
      char.zen -= cost;
      char.talentPoints += spent + (char.apexSpentTalent || 0);
      char.masterPoints += (char.apexSpentMaster || 0);
      char.talents = {};
      char.apexPoints = 0;
      char.apexSpentTalent = 0;
      char.apexSpentMaster = 0;
      return ok(`¡Talentos reiniciados (+${spent + apexPts} pts devueltos${cost ? `, -${cost} Zen` : ', gratis Nv.1-9'})!`, { topic: 'talents', sound: 'click' });
    }


    case 'select_heroic_path': {
      if ((char.level || 1) < 20) return fail('Las Sendas Heroicas se desbloquean en Nivel 20.', 'talents');
      const list = HEROIC_PATHS[char.classId] || [];
      const chosen = list.find(p => p.id === msg.pathId);
      if (!chosen) return fail('Senda Heroica inválida para tu clase.', 'talents');
      char.heroicPath = chosen.id;
      return ok(`⚔ ¡Senda Heroica activada: ${chosen.name} (${chosen.desc})!`, {
        topic: 'talents',
        sound: 'forge_ok',
        banner: { title: `⚔ SENDA HEROICA: ${chosen.name.toUpperCase()}`, sub: chosen.desc, color: chosen.color || '#facc15' }
      });
    }


    case 'invest_apex': {
      if ((char.level || 1) < 45 && (char.masterLevel || 0) < 1) {
        return fail('El Talento Ápice se desbloquea a partir de Nivel 45 o Nivel Master 1.', 'talents');
      }
      const apexDef = APEX_TALENTS[char.classId];
      if (!apexDef) return fail('Talento Ápice no disponible.', 'talents');
      const cur = Math.max(0, Math.min(4, char.apexPoints || 0));
      if (cur >= 4) return fail('Tu Talento Ápice ya está en Rango 4/4 (Cúspide).', 'talents');
      if ((char.masterPoints || 0) > 0) {
        char.masterPoints--;
        char.apexSpentMaster = (char.apexSpentMaster || 0) + 1;
      } else if ((char.talentPoints || 0) > 0) {
        char.talentPoints--;
        char.apexSpentTalent = (char.apexSpentTalent || 0) + 1;
      } else {
        return fail('Necesitas 1 Punto Master o 1 Punto de Talento para mejorar tu Talento Ápice.', 'talents');
      }
      char.apexPoints = cur + 1;
      return ok(`★ ¡${apexDef.name} ascendió a Rango ${char.apexPoints}/4!`, {
        topic: 'talents',
        sound: char.apexPoints === 4 ? 'levelup' : 'forge_ok',
        banner: char.apexPoints === 4 ? { title: `★ CÚSPIDE ÁPICE (4/4)`, sub: apexDef.name, color: apexDef.color || '#facc15' } : null
      });
    }


    case 'quest_accept': {
      const q = QUESTS[msg.questId];
      if (!q || char.activeQuests[msg.questId] || char.completedQuests[msg.questId]) return fail('Misión no disponible.', 'quests');
      if (q.pre && !char.completedQuests[q.pre]) return fail('Completa la misión previa primero.', 'quests');
      let initProg = 0;
      if (q.objective.type === 'discover_lore') initProg = Math.min(q.objective.count, Object.keys(char.discoveredStones || {}).length);
      else if (q.objective.type === 'visit_zone' && char.visitedZones?.[q.objective.targetZone]) initProg = 1;
      else if (q.objective.type === 'talk_npc' && char.talkedNpcs?.[q.objective.targetNpc]) initProg = 1;
      else if (q.objective.type === 'open_box' && (char.records?.boxesOpened || 0) > 0) initProg = Math.min(q.objective.count, char.records.boxesOpened);
      char.activeQuests[msg.questId] = { progress: initProg };
      return ok(`Misión aceptada: [${q.title}]`, { topic: 'quests', sound: initProg >= q.objective.count ? 'quest' : 'click' });
    }


    case 'quest_complete': {
      const q = QUESTS[msg.questId];
      const aq = char.activeQuests[msg.questId];
      if (!q || !aq || aq.progress < q.objective.count) return fail('Aún no cumples los objetivos de esta misión.', 'quests');
      delete char.activeQuests[msg.questId];
      char.completedQuests[msg.questId] = true;

      const r = q.rewards || {};
      const mentorBonus = session.accountKey && db ? db.getWarbandMentorInfo(session.accountKey).xpBonus : 0;
      const seasonalBonus = getActiveSeasonalEvent()?.xpBonus || 0;
      const finalXp = r.xp ? Math.round(r.xp * (1 + mentorBonus + seasonalBonus)) : 0;
      const lvlInfo = finalXp ? applyXpToChar(char, finalXp) : null;
      if (r.zen) char.zen += r.zen;
      if (r.honor) char.honor += r.honor;
      char.traderCoins = (char.traderCoins || 0) + 15;
      if (r.repId && r.rep && REPUTATIONS[r.repId]) {
        char.reputations[r.repId] = (char.reputations[r.repId] || 0) + r.rep;
      }
      if (r.jewels) {
        for (const [jk, qty] of Object.entries(r.jewels)) char.jewels[jk] = (char.jewels[jk] || 0) + qty;
      }
      let gremNote = '';
      if (r.item) {
        const rewardItem = r.item.slot === 'wings'
          ? createWingsItem(r.item.tier || 1, char.classId)
          : generateItem({ level: Math.max(char.level, (q.reqLv || 1) + 2), classId: char.classId, slot: r.item.slot, rarity: r.item.rarity, plus: r.item.plus || 0, bind: 'BoP' });
        rewardItem.uid = 'srv_' + makeItemUid();
        const dest = addItemToCharBag(char, rewardItem, `Misión: ${q.title}`);
        if (dest === 'gremory') gremNote = ' (equipo enviado al Buzón Gremory)';
      }
      advanceVaultProgress(char, 'events', 1);
      return ok(`¡Misión Completada: ${q.title}! (+${finalXp || 0} XP, +${r.zen || 0} Zen, +15 Cupones)${gremNote}`, {
        topic: 'quests',
        sound: lvlInfo?.leveledUp ? 'levelup' : 'quest',
        banner: { title: '¡Misión Completada!', sub: `${q.title} (+${finalXp || 0} XP, +${r.zen || 0} Zen)`, color: '#4ade80' }
      });
    }


    case 'npc_talk': {
      if (!msg.npcId) return fail('NPC inválido.');
      const curZone = session.zoneId ? ZONES[session.zoneId] : null;
      if (curZone) {
        const npc = (curZone.npcs || []).find(n => n.id === msg.npcId);
        if (!npc) return fail('Ese personaje no se encuentra en esta zona.');
        if (Number.isFinite(session.x) && Number.isFinite(session.z) && Math.hypot(npc.x - session.x, npc.z - session.z) > 32) {
          return fail('Acércate al personaje para conversar con él.');
        }
      }
      char.talkedNpcs[msg.npcId] = true;
      const ready = advanceQuestType(char, 'talk_npc', (q) => (q.objective.targetNpc === msg.npcId ? q.objective.count : 0));
      return ok(ready.length ? `¡Misión lista para entregar: ${ready[0].title}!` : '', {
        silent: !ready.length,
        sound: ready.length ? 'quest' : null,
        banner: ready.length ? { title: '¡Misión Lista para Entregar!', sub: ready[0].title, color: '#fde047' } : null
      });
    }


    case 'discover_stone': {
      const st = LORE_STONES.find(x => x.id === msg.stoneId);
      if (!st) return fail('Piedra de Lore inválida.');
      if (st.zoneId !== session.zoneId || Math.hypot(st.x - session.x, st.z - session.z) > 28) {
        return fail('Acércate a la Piedra de Lore para leerla.');
      }
      const firstTime = !char.discoveredStones[st.id];
      if (!firstTime) return ok('', { silent: true });

      char.discoveredStones[st.id] = Date.now();
      if (LORE_ENTRIES[st.loreId]) char.discoveredLore[st.loreId] = Date.now();
      if (st.xp) applyXpToChar(char, st.xp);
      if (st.zen) char.zen += st.zen;
      if (st.repId && st.rep && REPUTATIONS[st.repId]) {
        char.reputations[st.repId] = (char.reputations[st.repId] || 0) + st.rep;
      }
      const stoneCount = Object.keys(char.discoveredStones).length;
      advanceQuestType(char, 'discover_lore', () => stoneCount);
      return ok(`📜 Descubriste [${st.label}]: +${st.xp || 0} XP, +${st.zen || 0} Zen y capítulo desbloqueado en el Códice [J].`, {
        topic: 'lore',
        sound: 'quest',
        banner: { title: '¡Piedra de Lore Descubierta!', sub: `${st.label} (+${st.xp || 0} XP, +${st.zen || 0} Zen)`, color: '#f6d784' }
      });
    }


    case 'tutorial_step': {
      if (char.tutorial.done) return ok('', { silent: true });
      const expected = TUTORIAL_STEP_IDS[char.tutorial.step];
      if (!expected || expected !== msg.eventId) return ok('', { silent: true });
      char.tutorial.step++;
      if (char.tutorial.step >= TUTORIAL_STEP_IDS.length) {
        char.tutorial.done = true;
        char.zen += 600;
        char.hpPots += 5;
        char.mpPots += 5;
        char.jewels.bless = (char.jewels.bless || 0) + 1;
        return ok('✦ [Tutorial] ¡Completaste la guía de bienvenida! Recibiste +600 Zen, +1 Jewel of Bless y Pociones.', {
          sound: 'quest',
          banner: { title: '¡ENTRENAMIENTO COMPLETADO!', sub: '+600 Zen, +1 Jewel of Bless y +5 Pociones', color: '#4ade80' }
        });
      }
      return ok('', { silent: true, sound: 'quest' });
    }


    case 'tutorial_dismiss': {
      char.tutorial = { step: TUTORIAL_STEP_IDS.length, done: true };
      return ok('', { silent: true });
    }


    case 'equip_title': {
      if (!msg.title) {
        char.heroTitle = '';
        return ok('Título ocultado.', { topic: 'achievements', sound: 'click' });
      }
      const matchAch = ACHIEVEMENTS.find(a => a.title === msg.title && char.achievements?.[a.id]);
      const matchExtra = Array.isArray(char.unlockedTitles) && char.unlockedTitles.includes(msg.title) ? msg.title : null;
      const resolved = matchAch?.title || matchExtra;
      if (!resolved) return fail('Aún no has desbloqueado ese título.', 'achievements');
      char.heroTitle = resolved;
      return ok(`Título equipado: «${resolved}».`, { topic: 'achievements', sound: 'click' });
    }


    case 'helper_tick': {
      const now = Date.now();
      if (session.lastHelperTickAt && (now - session.lastHelperTickAt) < 40000) {
        return ok('', { silent: true });
      }
      session.lastHelperTickAt = now;
      const cost = HELPER_RATES.zenCostPerMin(char.level);
      if (char.zen < cost) {
        return {
          ok: false,
          action: 'helper_tick',
          stopHelper: true,
          msg: `Sin Zen suficiente (${cost.toLocaleString()} Zen/min) para mantener MU Helper. Desactivado automáticamente.`,
          character: char
        };
      }
      char.zen -= cost;
      return ok('', { silent: true, helperCost: cost });
    }


    case 'claim_daily_login': {
      const r = claimDailyLogin(char.daily);
      if (!r.ok) return fail(r.msg, 'daily');
      const txt = applyDailyRewardSpec(char, r.reward, 'Calendario de Conexión');
      return ok(`🎁 Día ${r.day}/7 del Calendario de Conexión: ${txt}${r.streakBroken ? ' (tu racha anterior se reinició)' : ''}`, {
        topic: 'daily',
        sound: r.reward.big ? 'levelup' : 'jewel',
        banner: { title: r.reward.big ? '👑 ¡COFRE SEMANAL!' : `🎁 DÍA ${r.day} RECLAMADO`, sub: r.reward.label, color: r.reward.big ? '#facc15' : '#4ade80' }
      });
    }


    case 'claim_daily_contract': {
      const r = claimDailyContract(char.daily, msg.slotIndex, char.level);
      if (!r.ok) return fail(r.msg, 'daily');
      const txt = applyDailyRewardSpec(char, r.reward, 'Contrato Diario');
      advanceVaultProgress(char, 'events', 1);
      return ok(`📜 Contrato cumplido — ${r.contract.label}: ${txt}`, { topic: 'daily', sound: 'quest' });
    }


    case 'claim_daily_bonus': {
      const r = claimDailyBonus(char.daily, char.level);
      if (!r.ok) return fail(r.msg, 'daily');
      const txt = applyDailyRewardSpec(char, r.reward, 'Cofre Diario');
      return ok(`🏆 ¡Cofre Diario del Reino abierto! ${txt}`, {
        topic: 'daily',
        sound: 'levelup',
        banner: { title: '🏆 ¡COFRE DIARIO!', sub: '3/3 contratos cumplidos', color: '#facc15' }
      });
    }


    case 'claim_vault': {
      const v = ensureVaultCurrent(char);
      if (v.claimed) return fail('Ya reclamaste tu recompensa de la Bóveda del Reino en este ciclo semanal.', 'quests');
      const idx = Math.max(0, Math.min(2, Math.floor(Number(msg.slotIndex) || 0)));
      const opt = v.options.find(o => o && o.slotIndex === idx);
      if (!opt) return fail('Aún no has desbloqueado esa ranura de la Bóveda. Completa su objetivo primero.', 'quests');

      if (opt.zen) char.zen += opt.zen;
      char.traderCoins = (char.traderCoins || 0) + 40;
      if (opt.jewels) {
        for (const [jk, qty] of Object.entries(opt.jewels)) {
          char.jewels[jk] = (char.jewels[jk] || 0) + qty;
        }
      }
      if (opt.seals && typeof opt.seals === 'object') {
        for (const [sk, qty] of Object.entries(opt.seals)) {
          if (SEAL_TIERS[sk] && qty > 0) {
            char.seals[sk] = (char.seals[sk] || 0) + qty;
          }
        }
      }
      let gremNote = '';
      if (opt.kind === 'item' && opt.item) {
        const grant = { ...opt.item, uid: 'srv_vclaim_' + makeItemUid() };
        const dest = addItemToCharBag(char, grant, 'Bóveda del Reino');
        if (dest === 'gremory') gremNote = ' (enviado al Buzón Gremory)';
        if ((grant.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = grant.plus;
      } else if (opt.kind === 'box') {
        const box = createKundunBox(opt.boxTier || 2);
        box.uid = 'srv_vbox_' + makeItemUid();
        const dest = addItemToCharBag(char, box, 'Bóveda del Reino');
        if (dest === 'gremory') gremNote = ' (enviado al Buzón Gremory)';
      }

      v.claimed = true;
      v.claimedSlot = idx;
      return ok(`🏛 ¡Bóveda Semanal reclamada: ${opt.title} (+40 Cupones del Viajero)!${gremNote}`, {
        topic: 'quests',
        sound: 'levelup',
        banner: { title: '🏛 ¡BÓVEDA SEMANAL DEL REINO!', sub: `${opt.title} (+40 Cupones)`, color: '#facc15' }
      });
    }


    case 'phantom_buff': {
      const zDef = session.zoneId ? ZONES[session.zoneId] : null;
      if (zDef && !(zDef.npcs || []).some(n => n.role === 'phantom_buff')) {
        return fail('Habla con el Soldado Fantasma en Lorencia, Elbeland o Noria para recibir su bendición.', 'npc_dialog');
      }
      if ((char.level || 1) > 25) {
        return fail('La Bendición del Soldado Fantasma es solo para aventureros de Nivel 1 a 25. ¡Ya eres un héroe veterano!', 'npc_dialog');
      }
      const dur = 900; // 15 min
      session.phantomBuffUntil = Date.now() + dur * 1000;
      const buff = {
        id: 'phantom_bless',
        name: 'Bendición del Soldado Fantasma',
        dur,
        dmgMult: 1.14,
        armorMult: 1.18,
        dmgTakenMult: 0.92
      };
      return ok('✨ ¡Recibiste la Bendición del Soldado Fantasma (+14% Daño, +18% DEF, -8% Daño Recibido durante 15m)!', {
        topic: 'npc_dialog',
        sound: 'quest',
        buff,
        buffColor: '#67e8f9',
        banner: { title: '✨ BENDICIÓN DEL FANTASMA', sub: '+14% Daño • +18% DEF • 15 minutos', color: '#67e8f9' }
      });
    }

    default:
      return null;
  }
}
