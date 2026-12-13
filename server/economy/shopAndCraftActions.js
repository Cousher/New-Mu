// Economy Domain Actions: shopAndCraftActions
import {
  RARITIES,
  JEWEL_INFO,
  SHOP_CATALOG,
  HONOR_SHOP_CATALOG,
  REP_REWARDS,
  SEED_SPHERES,
  MATERIALS_INFO,
  PROFESSION_RECIPES,
  TRADING_POST_CATALOG,
  canCatalyzeToAncient,
  catalyzeItemToAncient,
  createKundunBox,
  createPetItem,
  createWingsItem,
  createDefaultWardrobe,
  mergeWardrobe,
  generateItem,
  getItemDisplayName,
  makeItemUid
} from '../../src/data/items.js';
import {
  ZONES,
  REPUTATIONS,
  RESOURCE_NODES,
  MOSS_CHESTS,
  PREY_CONTRACTS
} from '../../src/data/world.js';
import {
  MAX_HERO_LEVEL,
  MAX_INVENTORY_SLOTS,
  MAX_PRESTIGE_RESETS,
  RESET_BONUS_STAT_POINTS,
  calcPrestigeResetZenCost,
  getPrestigeResetTitle,
  calcBoxFusionCost,
  SEAL_TIERS,
  refreshCatalystCharges
} from '../../shared/rules.js';
import {
  advanceDailyContracts
} from '../../shared/daily.js';

export const SHOPANDCRAFTACTIONS_SET = new Set(["harvest_node","profession_craft","moss_gamble","fuse_boxes","buy_shop","honor_buy","prestige_reset","buy_rep","use_potion","catalyst_convert","prey_start","prey_abandon","buy_trading_post"]);

export function handleShopAndCraftActions(env) {
  const { session, msg, db, rng, char, fail, ok, helpers } = env;
  const { grantTitleToChar, grantSealWithCap, addItemToCharBag, findOwnedItem, applyXpToChar, advanceQuestType, POTION_COOLDOWN_MS } = helpers;
  switch (msg.action) {
    case 'harvest_node': {
      const node = RESOURCE_NODES.find(n => n.id === msg.nodeId);
      if (!node) return fail('Nodo de recolección inválido.');
      if (session.zoneId && node.zoneId !== session.zoneId) {
        return fail('Ese recurso está en otra zona.');
      }
      if (Number.isFinite(session.x) && Number.isFinite(session.z) && Math.hypot(node.x - session.x, node.z - session.z) > 26) {
        return fail('Acércate más al nodo para recolectarlo.');
      }
      const now = Date.now();
      session.nodeCooldowns = session.nodeCooldowns || {};
      char.nodeCooldowns = char.nodeCooldowns || {};
      for (const [nid, ts] of Object.entries(char.nodeCooldowns)) {
        if (!Number.isFinite(ts) || ts <= now) delete char.nodeCooldowns[nid];
      }
      const readyAt = Math.max(session.nodeCooldowns[node.id] || 0, char.nodeCooldowns[node.id] || 0);
      if (now < readyAt) {
        const sec = Math.ceil((readyAt - now) / 1000);
        return fail(`Este recurso se regenerará en ${sec}s.`);
      }
      const cooldownMs = 45000;
      session.nodeCooldowns[node.id] = now + cooldownMs;
      char.nodeCooldowns[node.id] = now + cooldownMs;

      const isOre = node.kind === 'ore';
      const profKey = isOre ? 'mining' : 'herbalism';
      const baseMat = isOre ? 'ore' : 'herb';
      const rareMat = isOre ? 'crystal' : 'essence';
      const profLv = char.professions[profKey] || 1;
      const baseQty = 1 + (rng() < (0.35 + node.tier * 0.14 + profLv * 0.01) ? 1 : 0);
      const rareGot = rng() < Math.min(0.85, 0.34 + node.tier * 0.14 + profLv * 0.015) ? 1 : 0;

      char.materials[baseMat] = (char.materials[baseMat] || 0) + baseQty;
      if (rareGot) char.materials[rareMat] = (char.materials[rareMat] || 0) + rareGot;
      if (char.professions[profKey] < 100) char.professions[profKey]++;
      const xpGain = 50 + node.tier * 35;
      applyXpToChar(char, xpGain);

      const rareTxt = rareGot ? ` + 1x ${MATERIALS_INFO[rareMat].short}` : '';
      const dailyDone = advanceDailyContracts(char.daily, { type: 'harvest' });
      const dailyTxt = dailyDone.length ? ` 📜 ¡Contrato diario completado: ${dailyDone[0].label}!` : '';
      return ok(
        `⛏ Recolectaste ${baseQty}x ${MATERIALS_INFO[baseMat].short}${rareTxt} (+${xpGain} XP · ${isOre ? 'Minería' : 'Herboristería'} Nv.${char.professions[profKey]}).${dailyTxt}`,
        { topic: 'chaos', sound: 'jewel', nodeId: node.id, cooldownMs }
      );
    }


    case 'profession_craft': {
      const rec = PROFESSION_RECIPES.find(r => r.id === msg.recipeId);
      if (!rec) return fail('Receta de oficio inválida.', 'chaos');
      for (const [k, qty] of Object.entries(rec.cost || {})) {
        if (k === 'zen') {
          if (char.zen < qty) return fail(`Necesitas ${qty.toLocaleString()} Zen.`, 'chaos');
        } else if (JEWEL_INFO[k]) {
          if ((char.jewels[k] || 0) < qty) return fail(`Necesitas ${qty}x ${JEWEL_INFO[k].name}.`, 'chaos');
        } else if (MATERIALS_INFO[k]) {
          if ((char.materials[k] || 0) < qty) return fail(`Necesitas ${qty}x ${MATERIALS_INFO[k].name} (recolecta nodos 3D con [F]).`, 'chaos');
        }
      }
      for (const [k, qty] of Object.entries(rec.cost || {})) {
        if (k === 'zen') char.zen -= qty;
        else if (JEWEL_INFO[k]) char.jewels[k] -= qty;
        else if (MATERIALS_INFO[k]) char.materials[k] -= qty;
      }

      if (rec.prof && char.professions[rec.prof] < 100) {
        char.professions[rec.prof]++;
      }
      applyXpToChar(char, 120);

      if (rec.kind === 'buff' && rec.buff) {
        if (rec.buff.id === 'weapon_oil') session.weaponOilUntil = Date.now() + (rec.buff.dur || 900) * 1000;
        return ok(`⚗️ ¡Elaboraste y aplicaste ${rec.name}!`, {
          topic: 'chaos',
          sound: 'forge_ok',
          buff: rec.buff,
          buffColor: rec.buffColor || '#4ade80'
        });
      }
      if (rec.kind === 'pots') {
        char.hpPots += rec.hp || 0;
        char.mpPots += rec.mp || 0;
        char.sdPots += rec.sd || 0;
        return ok(`⚗️ ¡Destilaste +${rec.hp || 0} HP / +${rec.mp || 0} MP / +${rec.sd || 0} SD Pociones!`, {
          topic: 'chaos',
          sound: 'forge_ok'
        });
      }
      if (rec.kind === 'seed_sphere' && SEED_SPHERES[rec.element]) {
        char.seedSpheres[rec.element] = (char.seedSpheres[rec.element] || 0) + 1;
        return ok(`💎 ¡Ensamblaste 1x ${SEED_SPHERES[rec.element].name}! Engárzala en la pestaña "380 & Sockets".`, {
          topic: 'chaos',
          sound: 'forge_ok'
        });
      }
      if (rec.kind === 'jewel' && JEWEL_INFO[rec.jewel]) {
        const q = rec.qty || 1;
        char.jewels[rec.jewel] = (char.jewels[rec.jewel] || 0) + q;
        return ok(`💎 ¡Refinaste ${q}x ${JEWEL_INFO[rec.jewel].name}!`, {
          topic: 'chaos',
          sound: 'forge_ok'
        });
      }
      return ok(`¡Receta completada: ${rec.name}!`, { topic: 'chaos', sound: 'forge_ok' });
    }


    case 'moss_gamble': {
      const zDef = session.zoneId ? ZONES[session.zoneId] : null;
      if (zDef && !(zDef.npcs || []).some(n => n.role === 'moss')) {
        return fail('Visita al Mercader Moss en Lorencia o Elbeland para abrir sus cofres misteriosos.', 'npc_dialog');
      }
      const chest = MOSS_CHESTS.find(c => c.id === msg.chestId);
      if (!chest) return fail('Cofre de Moss inválido.', 'npc_dialog');
      if (char.zen < chest.cost) return fail(`Necesitas ${chest.cost.toLocaleString()} Zen para abrir ${chest.name}.`, 'npc_dialog');
      char.zen -= chest.cost;

      let rolled = null;
      if (chest.id === 'moss_weapon') {
        const r = rng();
        const rarity = r < 0.12 ? 'legendary' : r < 0.48 ? 'epic' : 'rare';
        const lv = char.level >= 32 ? Math.max(52, char.level + 6) : Math.max(char.level + 4, 16);
        const plus = rarity === 'legendary' ? 8 : rarity === 'epic' ? 6 : 4;
        rolled = generateItem({ level: Math.min(60, lv), classId: char.classId, slot: 'weapon', rarity, plus, bind: 'BoE', rng });
      } else if (chest.id === 'moss_trinket') {
        rolled = generateItem({ level: Math.max(char.level + 4, 22), classId: char.classId, slot: 'trinket', bind: 'BoE', rng });
      } else {
        const r = rng();
        const petId = r < 0.06 ? 'fenrir_red' : r < 0.16 ? 'dinorant' : r < 0.30 ? 'spirit_guardian' : r < 0.55 ? 'panda' : r < 0.78 ? 'uniria' : 'guardian_angel';
        rolled = createPetItem(petId, { bind: 'BoE' });
      }
      rolled.uid = 'srv_moss_' + makeItemUid();
      const dest = addItemToCharBag(char, rolled, 'Mercader Moss');
      if (!dest) return fail('Tanto tu mochila como tu Buzón Gremory están llenos.', 'npc_dialog');
      if ((rolled.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = rolled.plus;
      const disp = getItemDisplayName(rolled);
      const isGrand = rolled.rarity === 'legendary' || rolled.rarity === 'epic' || rolled.isSocket || rolled.item380;
      return ok(
        `🎲 ¡Mercader Moss reveló [${disp}]${dest === 'gremory' ? ' (enviado a tu Buzón Gremory Case)' : ''}!`,
        {
          topic: 'npc_dialog',
          sound: isGrand ? 'levelup' : 'forge_ok',
          banner: isGrand ? { title: '🎲 ¡TESORO DE MOSS!', sub: disp, color: RARITIES[rolled.rarity]?.color || '#f59e0b' } : null,
          boxReveal: { boxName: chest.name, box: { name: chest.name, boxTier: 3 }, item: rolled, zen: 0, jewel: null, jewelQty: 0 }
        }
      );
    }


    case 'fuse_boxes': {
      const t = Math.max(1, Math.min(4, msg.tier || 1));
      const cost = calcBoxFusionCost(t);
      const matches = char.inventory.filter(i => i && (i.isBox || i.slot === 'box') && (i.boxTier || 1) === t);
      if (matches.length < cost.boxes) return fail(`Necesitas ${cost.boxes}x Box of Kundun +${t} para fusionar en +${t + 1}.`, 'chaos');
      if ((char.jewels.chaos || 0) < cost.chaos) return fail(`Necesitas ${cost.chaos}x Jewel of Chaos para fusionar cajas.`, 'chaos');
      if (char.zen < cost.zen) return fail(`Necesitas ${cost.zen.toLocaleString()} Zen.`, 'chaos');
      char.jewels.chaos -= cost.chaos;
      char.zen -= cost.zen;
      let removed = 0;
      char.inventory = char.inventory.filter(i => {
        if (removed < cost.boxes && i && (i.isBox || i.slot === 'box') && (i.boxTier || 1) === t) { removed++; return false; }
        return true;
      });
      const nextBox = createKundunBox(t + 1);
      nextBox.uid = 'srv_' + makeItemUid();
      addItemToCharBag(char, nextBox, 'Fusión Chaos Machine');
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      return ok(`¡Fusionaste ${cost.boxes}x Box +${t} en [${nextBox.name}]!`, {
        topic: 'chaos',
        sound: 'forge_ok',
        banner: { title: '¡FUSIÓN EXITOSA!', sub: nextBox.name, color: '#facc15' }
      });
    }


    case 'buy_shop': {
      const entry = SHOP_CATALOG.find(x => x.id === msg.shopId);
      if (!entry) return fail('Artículo no disponible.', 'shop');
      if (char.zen < entry.cost) return fail(`Necesitas ${entry.cost.toLocaleString()} Zen.`, 'shop');
      if (entry.kind === 'box' && char.inventory.length >= MAX_INVENTORY_SLOTS) return fail('Tu mochila está llena (32/32).', 'shop');
      char.zen -= entry.cost;
      if (entry.kind === 'hpPots') char.hpPots += entry.qty;
      else if (entry.kind === 'mpPots') char.mpPots += entry.qty;
      else if (entry.kind === 'sdPots') char.sdPots += entry.qty;
      else if (entry.kind === 'box') {
        const box = createKundunBox(entry.tier || 1);
        box.uid = 'srv_' + makeItemUid();
        addItemToCharBag(char, box);
      }
      return ok(`¡Compraste ${entry.name} (-${entry.cost.toLocaleString()} Zen)!`, {
        topic: 'shop',
        sound: 'click',
        buff: entry.kind === 'buff' ? entry.buff : null,
        buffColor: entry.color || '#fb923c'
      });
    }


    case 'honor_buy': {
      const entry = HONOR_SHOP_CATALOG.find(x => x.id === msg.honorId);
      if (!entry) return fail('Artículo de Honor no disponible.', 'shop');
      if ((char.honor || 0) < entry.cost) return fail(`Necesitas ${entry.cost.toLocaleString()} Honor PvP (tienes ${(char.honor || 0).toLocaleString()}).`, 'shop');
      if (entry.kind === 'item' && char.inventory.length >= MAX_INVENTORY_SLOTS) return fail('Tu mochila está llena (32/32).', 'shop');

      char.honor -= entry.cost;
      let extraMsg = '';
      if (entry.kind === 'sdPots') {
        char.sdPots = (char.sdPots || 0) + (entry.qty || 10);
      } else if (entry.kind === 'jewel' && entry.jewel) {
        char.jewels[entry.jewel] = (char.jewels[entry.jewel] || 0) + (entry.qty || 1);
      } else if (entry.kind === 'seal' && entry.sealTier && SEAL_TIERS[entry.sealTier]) {
        const sg = grantSealWithCap(char, entry.sealTier, entry.qty || 1);
        extraMsg = sg.capped ? ` (+${sg.granted} por tope semanal acumulado)` : ` (+${sg.granted} Sellos)`;
      } else if (entry.kind === 'item') {
        const itm = generateItem({
          level: entry.level || 55,
          classId: char.classId,
          slot: entry.slot || 'ring',
          rarity: entry.rarity || 'epic',
          plus: entry.plus || 8,
          bind: 'BoP',
          origin: entry.origin || 'dungeon',
          rng
        });
        itm.uid = 'srv_hon_' + makeItemUid();
        addItemToCharBag(char, itm, 'Tienda de Honor PvP');
        if ((itm.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = itm.plus;
        extraMsg = ` -> [${getItemDisplayName(itm)}]`;
      } else if (entry.kind === 'cosmetic') {
        if (entry.title) grantTitleToChar(char, entry.title);
        if (entry.wardrobe && session.accountKey && db?.getAccountWardrobe && db?.saveAccountWardrobe) {
          const prevW = db.getAccountWardrobe(session.accountKey);
          db.saveAccountWardrobe(session.accountKey, mergeWardrobe(prevW, entry.wardrobe));
        }
      }
      return ok(`⚔ ¡Canjeaste ${entry.name} (-${entry.cost.toLocaleString()} Honor)!${extraMsg}`, {
        topic: 'shop',
        sound: entry.kind === 'item' || entry.kind === 'cosmetic' ? 'levelup' : 'click',
        buff: entry.kind === 'buff' ? entry.buff : null,
        buffColor: entry.color || '#f97316'
      });
    }


    case 'prestige_reset': {
      if ((char.level || 1) < MAX_HERO_LEVEL) {
        return fail(`Debes alcanzar el Nivel ${MAX_HERO_LEVEL} para realizar un Reset de Prestigio.`, 'character');
      }
      const curResets = Math.max(0, Math.floor(Number(char.prestige?.resets) || 0));
      if (curResets >= MAX_PRESTIGE_RESETS) {
        return fail(`Ya alcanzaste el máximo de ${MAX_PRESTIGE_RESETS} Resets de Prestigio.`, 'character');
      }
      const costZen = calcPrestigeResetZenCost(curResets);
      if ((char.zen || 0) < costZen) {
        return fail(`Necesitas ${costZen.toLocaleString()} Zen para ejecutar el Reset #${curResets + 1}.`, 'character');
      }

      char.zen -= costZen;
      const nextResets = curResets + 1;
      char.prestige.resets = nextResets;
      char.prestige.bonusStatPoints = nextResets * RESET_BONUS_STAT_POINTS;
      char.prestige.totalLifetimeLevels = (char.prestige.totalLifetimeLevels || 0) + char.level;
      char.level = 1;
      char.xp = 0;
      char.muStats = { str: 0, agi: 0, vit: 0, ene: 0, cmd: 0 };
      char.statPoints = 15 + char.prestige.bonusStatPoints;

      const title = getPrestigeResetTitle(nextResets);
      if (title) {
        grantTitleToChar(char, title);
        if (!char.heroTitle) char.heroTitle = title;
      }

      return ok(`🔥 ¡RESET DE PRESTIGIO #${nextResets} COMPLETADO! Volviste a Nv.1 conservando tu equipo, Maestría y colecciones, con +${char.prestige.bonusStatPoints} pts permanentes y el título «${title}».`, {
        topic: 'character',
        sound: 'levelup',
        banner: { title: `🔥 ¡RESET DE PRESTIGIO #${nextResets}!`, sub: `+${char.prestige.bonusStatPoints} Puntos Permanentes • Título «${title}»`, color: '#f97316' }
      });
    }


    case 'buy_rep': {
      const rew = REP_REWARDS.find(r => r.id === msg.rewardId);
      if (!rew) return fail('Recompensa inválida.', 'quests');
      const curPts = char.reputations[rew.repId] || 0;
      if (curPts < rew.reqPts) return fail(`Requiere rango ${rew.reqTier} (${rew.reqPts} pts) con ${REPUTATIONS[rew.repId]?.name}.`, 'quests');
      if (char.zen < rew.cost) return fail(`Necesitas ${rew.cost.toLocaleString()} Zen.`, 'quests');
      if (rew.kind !== 'jewels' && char.inventory.length >= MAX_INVENTORY_SLOTS) return fail('Tu mochila está llena (32/32).', 'quests');

      char.zen -= rew.cost;
      if (rew.kind === 'jewels' && rew.jewels) {
        for (const [jk, qty] of Object.entries(rew.jewels)) char.jewels[jk] = (char.jewels[jk] || 0) + qty;
      } else if (rew.kind === 'box') {
        const b = createKundunBox(rew.tier || 2);
        b.uid = 'srv_' + makeItemUid();
        addItemToCharBag(char, b);
      } else if (rew.kind === 'wings') {
        const w = createWingsItem(rew.tier || 2, char.classId);
        w.uid = 'srv_' + makeItemUid();
        addItemToCharBag(char, w);
      } else if (rew.kind === 'item') {
        const itm = generateItem({ level: Math.max(char.level, rew.level || 20), classId: char.classId, slot: rew.slot, rarity: rew.rarity, plus: rew.plus || 7, bind: 'BoP' });
        itm.uid = 'srv_' + makeItemUid();
        addItemToCharBag(char, itm);
      }
      return ok(`¡Recompensa adquirida: ${rew.name}!`, { topic: 'quests', sound: 'quest' });
    }


    case 'use_potion': {
      const kind = msg.kind === 'hp' || msg.kind === 'sd' ? msg.kind : 'mp';
      const potNow = Date.now();
      session.potionCdAt = session.potionCdAt || {};
      if (session.potionCdAt[kind] && potNow - session.potionCdAt[kind] < POTION_COOLDOWN_MS) {
        return { ...fail(''), silent: true, reason: 'potion_cooldown' };
      }
      if (kind === 'hp') {
        if (char.hpPots <= 0) return fail('No tienes pociones de HP.');
        char.hpPots--;
        session.hp = Math.min(session.maxHp, (session.hp || 0) + Math.round(session.maxHp * 0.42));
      } else if (kind === 'sd') {
        if (char.sdPots <= 0) return fail('No tienes pociones de SD.');
        char.sdPots--;
        session.sd = Math.min(session.maxSd, (session.sd || 0) + Math.round(session.maxSd * 0.60));
      } else {
        if (char.mpPots <= 0) return fail('No tienes pociones de MP.');
        char.mpPots--;
        session.mp = Math.min(session.maxMp, (session.mp || 0) + Math.round(session.maxMp * 0.55));
      }
      session.potionCdAt[kind] = potNow;
      return ok('', {
        silent: true,
        potionKind: kind,
        vitals: {
          hp: Math.round(session.hp || 0),
          maxHp: Math.round(session.maxHp || 100),
          mp: Math.round(session.mp || 0),
          maxMp: Math.round(session.maxMp || 100),
          sd: Math.round(session.sd || 0),
          maxSd: Math.round(session.maxSd || 100)
        }
      });
    }


    case 'catalyst_convert': {
      char.catalyst = refreshCatalystCharges(char.catalyst);
      if ((char.catalyst.charges || 0) <= 0) {
        return fail('No te quedan Cargas del Catalizador esta semana (se recarga 1 cada semana o al llegar a 500 pts M+).', 'chaos');
      }
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona una pieza válida de tu equipo o mochila.', 'chaos');
      const item = found.item;
      if (!canCatalyzeToAncient(item)) {
        return fail('El Catalizador requiere un arma/armadura/anillo +7 o superior que no sea ya Ancient, Socket ni 380.', 'chaos');
      }
      const converted = catalyzeItemToAncient(item, char.classId);
      if (!converted) return fail('No se pudo catalizar este objeto.', 'chaos');
      converted.uid = item.uid;
      if (found.loc === 'inv') char.inventory[found.index] = converted;
      else if (found.loc === 'eq') char.equipment[found.slot] = converted;
      char.catalyst.charges = Math.max(0, char.catalyst.charges - 1);
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      const disp = getItemDisplayName(converted);
      return ok(`⚗️ ¡CATALIZADOR DEL CAOS! Transformaste tu pieza en [${disp}] conservando +${converted.plus}${converted.luck ? ' y Luck' : ''}!`, {
        topic: 'chaos',
        sound: 'levelup',
        banner: { title: '⚗️ ¡PIEZA ANCIENT CATALIZADA!', sub: `${disp} (Cargas restantes: ${char.catalyst.charges})`, color: '#34d399' }
      });
    }


    case 'prey_start': {
      const contract = PREY_CONTRACTS.find(c => c.id === msg.contractId);
      if (!contract) return fail('Contrato de Presa inválido.', 'events');
      if ((char.level || 1) < contract.reqLv) {
        return fail(`Este Contrato de Presa requiere Nivel ${contract.reqLv}+.`, 'events');
      }
      const zId = contract.zones.includes(msg.zoneId)
        ? msg.zoneId
        : (contract.zones.includes(session.zoneId) ? session.zoneId : contract.defaultZone);
      char.prey = {
        active: true,
        contractId: contract.id,
        tier: contract.tier,
        name: contract.name,
        stalkerTpl: contract.stalkerTpl,
        zoneId: zId,
        progress: 0,
        goal: contract.goal,
        ambushed: false
      };
      return ok(`🎯 Contrato aceptado: [${contract.name}] en ${ZONES[zId]?.name || zId} (0/${contract.goal}).`, {
        topic: 'events',
        sound: 'quest',
        banner: { title: '🎯 CONTRATO DE PRESA ACTIVO', sub: `${contract.name} • Caza en ${ZONES[zId]?.name || zId}`, color: contract.color || '#4ade80' }
      });
    }


    case 'prey_abandon': {
      if (!char.prey?.active) return fail('No tienes ningún Contrato de Presa activo.', 'events');
      char.prey = null;
      return ok('Contrato de Presa abandonado.', { topic: 'events', sound: 'click' });
    }


    case 'buy_trading_post': {
      const entry = TRADING_POST_CATALOG.find(e => e.id === msg.shopId);
      if (!entry) return fail('Artículo del Puesto Comercial no válido.', 'shop');
      if ((char.traderCoins || 0) < entry.cost) {
        return fail(`Necesitas ${entry.cost} Cupones del Viajero (tienes ${char.traderCoins || 0}). Gánalos en Misiones, Eventos, Míticas+ y Contratos de Presa.`, 'shop');
      }
      if (entry.kind === 'title') {
        if ((char.unlockedTitles || []).includes(entry.title)) {
          return fail(`Ya desbloqueaste el título «${entry.title}».`, 'shop');
        }
        char.traderCoins -= entry.cost;
        grantTitleToChar(char, entry.title);
        return ok(`🎪 ¡Puesto Comercial: desbloqueaste el título cosmético «${entry.title}»!`, {
          topic: 'shop',
          sound: 'quest',
          banner: { title: '🎪 PUESTO COMERCIAL', sub: `Título desbloqueado: «${entry.title}»`, color: entry.color || '#38bdf8' }
        });
      }
      if (entry.kind === 'wardrobe') {
        const curWardrobe = session.accountKey && db ? db.getAccountWardrobe(session.accountKey) : (char.localWardrobe || createDefaultWardrobe());
        if (Array.isArray(curWardrobe[entry.bucket]) && curWardrobe[entry.bucket].includes(entry.appearanceKey)) {
          return fail('Esa apariencia ya está desbloqueada en tu Guardarropa de Cuenta.', 'shop');
        }
        char.traderCoins -= entry.cost;
        const patch = { [entry.bucket]: [entry.appearanceKey] };
        if (session.accountKey && db) {
          db.unlockAccountWardrobe(session.accountKey, patch);
        } else {
          char.localWardrobe = mergeWardrobe(char.localWardrobe, patch);
        }
        return ok(`🎪 ¡Puesto Comercial: [${entry.name}] añadido a tu Guardarropa [B → Guardarropa]!`, {
          topic: 'shop',
          sound: 'levelup',
          banner: { title: '🎪 APARIENCIA DESBLOQUEADA', sub: entry.name, color: entry.color || '#facc15' }
        });
      }
      return fail('Tipo de cosmético desconocido.', 'shop');
    }

    default:
      return null;
  }
}
