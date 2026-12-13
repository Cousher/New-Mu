// Economy Domain Actions: inventoryActions
import {
  SLOTS,
  RARITIES,
  JEWEL_INFO,
  CHAOS_RECIPES,
  SEED_SPHERES,
  canClassEquipItem,
  formatAllowedClasses,
  createDefaultWardrobe,
  extractWardrobeFromItems,
  mergeWardrobe,
  calcSocketBonus,
  getItemDisplayName,
  makeItemUid,
  rollHarmonyOption,
  rollPvp380Option,
  rollKundunBoxReward,
  redeemSetTokenItem,
  normalizeSkinId
} from '../../src/data/items.js';
import {
  MAX_PLUS_LEVEL,
  MAX_INVENTORY_SLOTS,
  calcUpgradeSuccessRate,
  calcChaosUpgradeCost,
  SEAL_TIERS,
  SEAL_EXCHANGE_RATIO,
  getSealUpgradeSpec
} from '../../shared/rules.js';
import {
  notifyDiscord
} from '../discord.js';

export const INVENTORYACTIONS_SET = new Set(["pickup_drop","open_box","equip_item","unequip_item","sell_item","sell_common","sort_inv","apply_jewel","chaos_upgrade","chaos_craft","apply_harmony","apply_pvp380","socket_insert","seal_upgrade","seal_exchange","transmog_apply","gremory_claim","gremory_claim_all"]);

export function handleInventoryActions(env) {
  const { session, msg, db, rng, ctx, char, fail, ok, helpers } = env;
  const { addItemToCharBag, findOwnedItem, advanceQuestType, persistChar, executeEconomyAction } = helpers;
  switch (msg.action) {
    case 'pickup_drop': {
      const dr = session.pendingDrops?.get(msg.dropUid);
      if (!dr) return fail('El botín ya fue recogido o expiró.', 'inventory');
      if (dr.zoneId && dr.zoneId !== session.zoneId) return fail('Botín fuera de zona.', 'inventory');
      if (Math.hypot((dr.x || 0) - session.x, (dr.z || 0) - session.z) > 22) {
        return fail('Acércate más para recoger ese botín.', 'inventory');
      }
      if (dr.kind === 'jewel') {
        const jk = dr.jewel || 'bless';
        char.jewels[jk] = (char.jewels[jk] || 0) + (dr.qty || 1);
        session.pendingDrops.delete(msg.dropUid);
        return ok(`Recogiste [${dr.label}].`, { topic: 'inventory', sound: 'jewel', dropUid: msg.dropUid, drop: dr });
      }
      if (dr.kind === 'seed_sphere') {
        const el = SEED_SPHERES[dr.sphere] ? dr.sphere : 'fire';
        char.seedSpheres[el] = (char.seedSpheres[el] || 0) + (dr.qty || 1);
        session.pendingDrops.delete(msg.dropUid);
        return ok(`Recogiste [${dr.label}] (Engarzable en Forja [G] → 380 & Sockets).`, { topic: 'inventory', sound: 'jewel', dropUid: msg.dropUid, drop: dr });
      }
      if (dr.kind === 'zen') {
        const amt = Math.max(1, Math.round(dr.amount || 100));
        char.zen += amt;
        session.pendingDrops.delete(msg.dropUid);
        return ok(`Recogiste ${amt.toLocaleString()} Zen.`, { topic: 'inventory', sound: 'click', dropUid: msg.dropUid, drop: dr });
      }
      if (dr.kind === 'box' || dr.kind === 'item') {
        if (!addItemToCharBag(char, dr.item)) {
          return fail('Tu mochila está llena (32/32). Vende o equipa un objeto primero.', 'inventory');
        }
        session.pendingDrops.delete(msg.dropUid);
        return ok(
          dr.kind === 'box'
            ? `Recogiste [${dr.label}] — ábrela en tu Mochila [B].`
            : `Recogiste [${dr.label}] (iLvl ${dr.item.iLvl}).`,
          { topic: 'inventory', sound: dr.kind === 'box' ? 'jewel' : 'click', dropUid: msg.dropUid, drop: dr }
        );
      }
      return fail('Tipo de botín inválido.');
    }


    case 'open_box': {
      const idx = char.inventory.findIndex(i => i?.uid === msg.itemUid);
      if (idx < 0) return fail('Caja no encontrada en tu mochila.', 'inventory');
      const box = char.inventory[idx];
      if (!box.isBox && box.slot !== 'box') return fail('Este objeto no es una caja de botín.', 'inventory');

      // Punto 5: Canje autoritativo de Ficha de Set compartida por grupo de clases
      if (box.isSetToken) {
        const res = redeemSetTokenItem(box, char.classId, rng);
        if (!res.ok) return fail(res.msg, 'inventory');
        res.item.uid = 'srv_set_' + makeItemUid();
        char.inventory.splice(idx, 1, res.item);
        if ((res.item.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = res.item.plus;
        const itemName = getItemDisplayName(res.item);
        return ok(`¡Canjeaste ${box.name}: forjaste [${itemName}] para tu clase!`, {
          topic: 'inventory',
          sound: 'levelup',
          banner: { title: '✦ ¡FICHA DE SET CANJEADA!', sub: itemName, color: RARITIES[res.item.rarity]?.color || '#ff8c1a' },
          boxReveal: { boxName: box.name, box: { name: box.name, boxTier: box.boxTier || 5, isSetToken: true }, item: res.item, zen: 0, jewel: null, jewelQty: 0 }
        });
      }

      const reward = rollKundunBoxReward(box, char.classId, char.level);
      reward.item.uid = 'srv_' + makeItemUid();
      char.inventory.splice(idx, 1, reward.item);
      char.zen += reward.zen;
      char.records.boxesOpened = (char.records.boxesOpened || 0) + 1;
      if ((reward.item.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = reward.item.plus;

      let jewelLabel = '';
      if (reward.jewel && reward.jewelQty > 0) {
        char.jewels[reward.jewel] = (char.jewels[reward.jewel] || 0) + reward.jewelQty;
        const jName = JEWEL_INFO[reward.jewel]?.name || reward.jewel;
        jewelLabel = reward.jewelQty > 1 ? ` y ${reward.jewelQty}x ${jName}` : ` y ${jName}`;
      }
      advanceQuestType(char, 'open_box', (_q, aq) => aq.progress + 1);
      const itemName = getItemDisplayName(reward.item);
      const isGrand = reward.item.slot === 'wings' || reward.item.rarity === 'epic' || reward.item.rarity === 'legendary';
      return ok(`¡Abriste ${box.name}: obtuviste [${itemName}] + ${reward.zen.toLocaleString()} Zen${jewelLabel}!`, {
        topic: 'inventory',
        sound: isGrand ? 'levelup' : 'forge_ok',
        banner: isGrand ? { title: `¡${box.name.toUpperCase()}!`, sub: itemName, color: RARITIES[reward.item.rarity]?.color || '#facc15' } : null,
        boxReveal: { boxName: box.name, box: { name: box.name, boxTier: box.boxTier || 1 }, item: reward.item, zen: reward.zen, jewel: reward.jewel, jewelQty: reward.jewelQty }
      });
    }


    case 'equip_item': {
      const idx = char.inventory.findIndex(i => i?.uid === msg.itemUid);
      if (idx < 0) return fail('Objeto no encontrado en tu mochila.', 'inventory');
      const itm = char.inventory[idx];
      if (itm.isBox || itm.slot === 'box') {
        return executeEconomyAction(session, { ...msg, action: 'open_box' }, db, rng);
      }
      const slot = SLOTS[itm.slot] ? itm.slot : null;
      if (!slot) return fail('Este objeto no se puede equipar.', 'inventory');
      if (!canClassEquipItem(itm, char.classId)) {
        return fail(`Tu clase no puede equipar [${itm.name}] (Requiere: ${formatAllowedClasses(itm.allowedClasses)}). Guárdalo en el Baúl Compartido [B] o véndelo en la Subasta [H].`, 'inventory');
      }
      const prev = char.equipment[slot] || null;
      char.inventory.splice(idx, 1);
      if (prev) char.inventory.splice(idx, 0, prev);
      char.equipment[slot] = itm;
      if ((itm.plus || 0) > (char.records.maxPlus || 0)) char.records.maxPlus = itm.plus;
      return ok(`¡Equipaste ${getItemDisplayName(itm)}!`, { topic: 'inventory', sound: 'click', slot });
    }


    case 'unequip_item': {
      const slot = msg.slot;
      if (!SLOTS[slot] || !char.equipment[slot]) return fail('No hay objeto equipado en esa ranura.', 'inventory');
      if (char.inventory.length >= MAX_INVENTORY_SLOTS) return fail('Tu mochila está llena (32/32). Vende un objeto primero.', 'inventory');
      const itm = char.equipment[slot];
      char.equipment[slot] = null;
      char.inventory.push(itm);
      return ok(`Desequipaste ${getItemDisplayName(itm)} a tu mochila.`, { topic: 'inventory', sound: 'click' });
    }


    case 'sell_item': {
      const idx = char.inventory.findIndex(i => i?.uid === msg.itemUid);
      if (idx < 0) return fail('Objeto no encontrado en tu mochila.', 'inventory');
      const itm = char.inventory.splice(idx, 1)[0];
      const val = Math.max(10, Math.min(500000, Math.round(Number(itm.value) || 50)));
      char.zen += val;
      return ok(`Vendiste [${getItemDisplayName(itm)}] por ${val.toLocaleString()} Zen.`, { topic: 'inventory', sound: 'click' });
    }


    case 'sell_common': {
      let count = 0;
      let totalZen = 0;
      const kept = [];
      for (const itm of char.inventory) {
        if (itm && itm.rarity === 'common' && !itm.isBox && itm.slot !== 'box') {
          count++;
          totalZen += Math.max(10, Math.min(500000, Math.round(Number(itm.value) || 50)));
        } else if (itm) {
          kept.push(itm);
        }
      }
      if (count === 0) return fail('No tienes objetos Comunes en tu mochila.', 'inventory');
      char.inventory = kept;
      char.zen += totalZen;
      return ok(`Vendiste ${count} objeto${count === 1 ? '' : 's'} Común${count === 1 ? '' : 'es'} por +${totalZen.toLocaleString()} Zen.`, { topic: 'inventory', sound: 'click' });
    }


    case 'sort_inv': {
      const rarRank = { legendary: 5, epic: 4, rare: 3, uncommon: 2, common: 1 };
      char.inventory.sort((a, b) =>
        ((b.isBox || b.slot === 'box' ? 1 : 0) - (a.isBox || a.slot === 'box' ? 1 : 0)) ||
        (rarRank[b.rarity] || 0) - (rarRank[a.rarity] || 0) ||
        (b.iLvl || 0) - (a.iLvl || 0) ||
        (b.plus || 0) - (a.plus || 0) ||
        String(a.name || '').localeCompare(String(b.name || ''))
      );
      return ok('Mochila ordenada por Cajas, rareza e iLvl.', { topic: 'inventory', sound: 'click' });
    }


    case 'apply_jewel': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Objeto no encontrado.', 'inventory');
      const item = found.item;
      const jk = msg.jewelKey;
      if (!['bless', 'soul', 'life'].includes(jk)) return fail('Usa la Chaos Machine para Chaos y Harmony.', 'inventory');
      if ((char.jewels[jk] || 0) <= 0) return fail('No tienes esa Joya.', 'inventory');
      if (item.isBox || item.slot === 'box') return fail('Las Box of Kundun no usan Joyas.', 'inventory');

      if (jk === 'bless') {
        if ((item.plus || 0) >= 6) return fail('Bless funciona hasta +6. Usa Jewel of Soul para +7 a +9.', 'inventory');
        char.jewels.bless--;
        item.plus = (item.plus || 0) + 1;
        if (item.plus > (char.records.maxPlus || 0)) char.records.maxPlus = item.plus;
        advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
        return ok(`¡Éxito 100%! ${item.name} ahora es +${item.plus}.`, { topic: 'inventory', sound: 'forge_ok' });
      }
      if (jk === 'soul') {
        if ((item.plus || 0) < 6 || (item.plus || 0) >= 9) return fail('Soul se usa en objetos +6 a +8 (hasta +9).', 'inventory');
        char.jewels.soul--;
        const chance = calcUpgradeSuccessRate(item.plus, !!item.luck, 'soul');
        if (rng() * 100 < chance) {
          item.plus++;
          if (item.plus > (char.records.maxPlus || 0)) char.records.maxPlus = item.plus;
          advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
          return ok(`¡Éxito! ${item.name} brilla en +${item.plus}.`, { topic: 'inventory', sound: 'forge_ok' });
        }
        item.plus = Math.max(0, item.plus - 1);
        persistChar(session, char, db);
        return { ok: false, action: msg.action, msg: `Falló Soul... ${item.name} bajó a +${item.plus}.`, topic: 'inventory', sound: 'forge_fail', character: char };
      }
      // Jewel of Life
      if ((item.addOpt || 0) >= 16) return fail('Opción Adicional ya está al máximo (+16).', 'inventory');
      char.jewels.life--;
      item.addOpt = (item.addOpt || 0) + 4;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      return ok(`¡Éxito! Opción Adicional aumentada a +${item.addOpt}.`, { topic: 'inventory', sound: 'forge_ok' });
    }


    case 'chaos_upgrade': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona un objeto válido.', 'chaos');
      const item = found.item;
      if (item.isBox || item.slot === 'box') return fail('Las cajas no se mejoran en Chaos Machine.', 'chaos');
      if ((item.plus || 0) < 9 || (item.plus || 0) >= MAX_PLUS_LEVEL) return fail('Requiere equipo entre +9 y +14.', 'chaos');

      const cost = calcChaosUpgradeCost(item.plus);
      if ((char.jewels.chaos || 0) < cost.chaos || (char.jewels.bless || 0) < cost.bless || (char.jewels.soul || 0) < cost.soul || char.zen < cost.zen) {
        return fail(`Faltan materiales: ${cost.chaos} Chaos, ${cost.bless} Bless, ${cost.soul} Soul y ${cost.zen.toLocaleString()} Zen.`, 'chaos');
      }
      if (msg.useHarmony && (char.jewels.harmony || 0) < 1) return fail('No tienes Jewel of Harmony.', 'chaos');

      char.jewels.chaos -= cost.chaos;
      char.jewels.bless -= cost.bless;
      char.jewels.soul -= cost.soul;
      char.zen -= cost.zen;
      if (msg.useHarmony) char.jewels.harmony--;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);

      const bonusPct = ctx?.crywolfBlessing ? 10 : 0;
      const rate = calcUpgradeSuccessRate(item.plus, !!item.luck, 'chaos', bonusPct);
      if (rng() * 100 < rate) {
        item.plus++;
        if (item.plus > (char.records.maxPlus || 0)) char.records.maxPlus = item.plus;
        const disp = getItemDisplayName(item);
        if (item.plus >= 13) {
          notifyDiscord('chaos_forge', {
            title: `🔥 ¡Forja Legendaria +${item.plus} en Chaos Machine!`,
            description: `**${char.playerName}** forjó **${disp}** con éxito (${rate}%).`,
            color: 'gold'
          });
        }
        return ok(`¡FORJA EXITOSA (${rate}%)! ${disp} ahora brilla con aura Season 6!`, {
          topic: 'chaos',
          sound: 'forge_ok',
          banner: { title: `¡CHAOS MACHINE +${item.plus}!`, sub: disp, color: '#facc15' }
        });
      }
      if (!msg.useHarmony) item.plus = Math.max(9, item.plus - 1);
      persistChar(session, char, db);
      return {
        ok: false,
        action: msg.action,
        msg: msg.useHarmony ? 'La mezcla falló, ¡pero Harmony protegió tu objeto sin perder nivel!' : `La mezcla falló (${rate}%). Bajó a +${item.plus}.`,
        topic: 'chaos',
        sound: 'forge_fail',
        character: char
      };
    }


    case 'chaos_craft': {
      const rec = CHAOS_RECIPES.find(r => r.id === msg.recipeId);
      if (!rec) return fail('Receta inválida.', 'chaos');
      if (!rec.special && char.inventory.length >= MAX_INVENTORY_SLOTS) {
        return fail('Tu mochila está llena (32/32). Libera un espacio antes de forjar.', 'chaos');
      }
      for (const [k, qty] of Object.entries(rec.cost)) {
        if (k === 'zen') { if (char.zen < qty) return fail(`Necesitas ${qty} Zen.`, 'chaos'); }
        else if ((char.jewels[k] || 0) < qty) return fail(`Necesitas ${qty}x ${JEWEL_INFO[k]?.name || k}.`, 'chaos');
      }
      for (const [k, qty] of Object.entries(rec.cost)) {
        if (k === 'zen') char.zen -= qty; else char.jewels[k] -= qty;
      }
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);

      if (rng() * 100 < rec.chance) {
        if (rec.special === 'stat_points') {
          char.statPoints = (char.statPoints || 0) + (rec.amount || 5);
          return ok(`¡Forjaste la Fruta del Caos! Ganaste +${rec.amount || 5} Puntos de Atributo MU [C].`, {
            topic: 'chaos',
            sound: 'forge_ok',
            banner: { title: '¡FRUTA DEL CAOS FORJADA!', sub: `+${rec.amount || 5} Puntos de Atributo MU [C]`, color: '#34d399' }
          });
        }
        const created = rec.make(char.classId, char.level);
        created.uid = 'srv_' + makeItemUid();
        addItemToCharBag(char, created, 'Chaos Machine');
        return ok(`¡Forjaste [${getItemDisplayName(created)}]! Revisa tu mochila [B].`, {
          topic: 'chaos',
          sound: 'forge_ok',
          banner: { title: '¡COMBINACIÓN ÉPICA EXITOSA!', sub: getItemDisplayName(created), color: RARITIES[created.rarity]?.color || '#facc15' }
        });
      }
      persistChar(session, char, db);
      return { ok: false, action: msg.action, msg: 'La Chaos Machine falló la combinación. ¡Inténtalo de nuevo!', topic: 'chaos', sound: 'forge_fail', character: char };
    }


    case 'apply_harmony': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona un arma o pieza de armadura.', 'chaos');
      const item = found.item;
      if (item.isBox || item.slot === 'box' || item.slot === 'ring' || item.slot === 'wings' || item.slot === 'pet' || item.slot === 'trinket') {
        return fail('Las opciones Harmony se imbuyen en armas, escudos y armaduras.', 'chaos');
      }
      // MU Season 6 Endgame 3-Way Exclusivity (SetItemAcceptHarmonySwitch = 0, SocketItemAcceptHarmonySwitch = 0)
      if (item.ancientSet) {
        return fail('Exclusividad MU S6: Los sets Ancient no aceptan Jewel of Harmony (elige rama Excellent+Harmony, Ancient o Socket).', 'chaos');
      }
      if (item.isSocket) {
        return fail('Exclusividad MU S6: El equipo Socket no acepta Jewel of Harmony. Engarza Seed Spheres en la pestaña "380 & Sockets".', 'chaos');
      }
      if ((char.jewels.harmony || 0) < 1) return fail('Necesitas 1x Jewel of Harmony.', 'chaos');
      if (char.zen < 400) return fail('Necesitas 400 Zen para refinar Harmony.', 'chaos');
      char.jewels.harmony--;
      char.zen -= 400;
      const opt = rollHarmonyOption(item);
      item.harmonyOpt = opt;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      return ok(`¡Opción Amarilla imbuida en ${item.name}: ${opt.label}!`, { topic: 'chaos', sound: 'forge_ok' });
    }


    case 'apply_pvp380': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona un arma o armadura Nivel 380.', 'chaos');
      const item = found.item;
      if (!item.item380) {
        return fail('Solo las piezas Nivel 380 (Dragon Knight, Venom Mist, Sylphid Ray, Volcano, Sunlight, Bone Blade, etc.) admiten Opción Morada PvP 380.', 'chaos');
      }
      if (item.pvp380Opt) {
        return fail('Esta pieza Nivel 380 ya tiene su Opción Morada PvP 380 activada.', 'chaos');
      }
      if ((char.jewels.harmony || 0) < 1 || (char.jewels.chaos || 0) < 1 || char.zen < 2000) {
        return fail('Necesitas 1x Jewel of Harmony, 1x Jewel of Chaos y 2,000 Zen.', 'chaos');
      }
      char.jewels.harmony--;
      char.jewels.chaos--;
      char.zen -= 2000;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      const rate = 68 + (ctx?.crywolfBlessing ? 10 : 0);
      if (rng() * 100 < rate) {
        item.pvp380Opt = rollPvp380Option(item);
        return ok(`¡OPCIÓN MORADA 380 ACTIVADA (${rate}%) en ${item.name}! ${item.pvp380Opt.label}`, {
          topic: 'chaos',
          sound: 'forge_ok',
          banner: { title: '❖ ¡OPCIÓN 380 PvP ACTIVADA!', sub: getItemDisplayName(item), color: '#c084fc' }
        });
      }
      persistChar(session, char, db);
      return {
        ok: false,
        action: msg.action,
        msg: `La refinación 380 falló (${rate}%), pero tu pieza ${item.name} permanece intacta.`,
        topic: 'chaos',
        sound: 'forge_fail',
        character: char
      };
    }


    case 'socket_insert': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona un objeto Socket válido.', 'chaos');
      const item = found.item;
      if (!item.isSocket) {
        return fail('Solo el equipo Socket (Brave, Titan, Hades, Seraphim, Royal, Eternal Wing, Flameberge, etc.) acepta Seed Spheres.', 'chaos');
      }
      if (!Array.isArray(item.sockets) || !item.sockets.length) item.sockets = [null, null, null];
      const idx = Math.max(0, Math.min(item.sockets.length - 1, Math.floor(Number(msg.socketIdx) || 0)));
      if (item.sockets[idx]) {
        return fail(`El ranurado Socket #${idx + 1} ya contiene una Seed Sphere (${SEED_SPHERES[item.sockets[idx]]?.short || item.sockets[idx]}).`, 'chaos');
      }
      const spKey = msg.sphereKey;
      const spDef = SEED_SPHERES[spKey];
      if (!spDef) return fail('Selecciona una Seed Sphere elemental válida.', 'chaos');
      if ((char.seedSpheres[spKey] || 0) < 1) return fail(`No tienes ${spDef.name}. Consíguela derrotando Jefes o con Joyería (Oficios).`, 'chaos');
      if ((char.jewels.chaos || 0) < 1) return fail('Necesitas 1x Jewel of Chaos para engarzar una Seed Sphere.', 'chaos');
      if (char.zen < 800) return fail('Necesitas 800 Zen para engarzar la Seed Sphere.', 'chaos');

      char.seedSpheres[spKey]--;
      char.jewels.chaos--;
      char.zen -= 800;
      item.sockets[idx] = spKey;
      const bonus = calcSocketBonus(item);
      if (bonus) item.socketBonus = bonus;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      const bonusMsg = bonus ? ` ¡ACTIVADO ${bonus.label}!` : '';
      return ok(`¡Engarzaste [${spDef.name}] en Socket #${idx + 1} de ${item.name}!${bonusMsg}`, {
        topic: 'chaos',
        sound: bonus ? 'levelup' : 'forge_ok',
        banner: bonus ? { title: '✦ ¡BONO SOCKET ACTIVADO!', sub: bonus.label, color: '#38bdf8' } : null
      });
    }


    case 'seal_upgrade': {
      const found = findOwnedItem(char, msg.itemUid);
      if (!found) return fail('Selecciona un objeto válido de tu equipo o mochila.', 'chaos');
      const item = found.item;
      const spec = getSealUpgradeSpec(item);
      if (!spec) return fail('Las cajas de botín no aceptan Sellos Seguros.', 'chaos');
      if (!spec.canUpgrade) {
        return fail(
          `Esta pieza (${spec.tier.short}) ya alcanzó su tope seguro con Sellos (+${spec.maxSafePlus}). Para subir más allá hasta +15 usa Joyas y Chaos Machine.`,
          'chaos'
        );
      }
      if ((char.seals[spec.origin] || 0) < spec.costSeals) {
        return fail(
          `Necesitas ${spec.costSeals}× ${spec.tier.name} (tienes ${char.seals[spec.origin] || 0}). Obtenlos en contenido de ${spec.tier.short} o intercambia 3→1.`,
          'chaos'
        );
      }
      if (char.zen < spec.costZen) {
        return fail(`Necesitas ${spec.costZen.toLocaleString()} Zen para reforzar con ${spec.tier.name}.`, 'chaos');
      }
      char.seals[spec.origin] -= spec.costSeals;
      char.zen -= spec.costZen;
      item.plus = spec.curPlus + 1;
      if (!item.origin) item.origin = spec.origin;
      if (item.plus > (char.records.maxPlus || 0)) char.records.maxPlus = item.plus;
      advanceQuestType(char, 'chaos_craft', (q) => q.objective.count);
      return ok(
        `🛡 ¡Refuerzo Seguro (100%)! ${getItemDisplayName(item)} subió a +${item.plus} usando ${spec.costSeals}× ${spec.tier.name} (-${spec.costZen.toLocaleString()} Zen).`,
        {
          topic: 'chaos',
          sound: 'forge_ok',
          banner: item.plus >= spec.maxSafePlus
            ? { title: `🛡 TOPE DE SELLO (+${item.plus})`, sub: `${item.name} • Continúa hasta +15 con Joyas/Caos`, color: spec.tier.color }
            : null
        }
      );
    }


    case 'seal_exchange': {
      const fromKey = msg.fromTier;
      const fromTier = SEAL_TIERS[fromKey];
      if (!fromTier || !fromTier.nextTier) {
        return fail('Selecciona un Sello intercambiable hacia un escalón superior (Mundo → Mazmorra → Mítica+ → Banda).', 'chaos');
      }
      const toKey = fromTier.nextTier;
      const toTier = SEAL_TIERS[toKey];
      if ((char.seals[fromKey] || 0) < SEAL_EXCHANGE_RATIO) {
        return fail(`Necesitas ${SEAL_EXCHANGE_RATIO}× ${fromTier.name} para convertirlos en 1× ${toTier.name} (tienes ${char.seals[fromKey] || 0}).`, 'chaos');
      }
      char.seals[fromKey] -= SEAL_EXCHANGE_RATIO;
      char.seals[toKey] = (char.seals[toKey] || 0) + 1;
      return ok(`🔄 Intercambio completado: ${SEAL_EXCHANGE_RATIO}× ${fromTier.name} → 1× ${toTier.name}.`, {
        topic: 'chaos',
        sound: 'jewel'
      });
    }


    case 'transmog_apply': {
      const patch = msg.transmog;
      if (!patch || typeof patch !== 'object') return fail('Configuración de Guardarropa inválida.', 'inventory');
      const wardrobe = session.accountKey && db
        ? db.getAccountWardrobe(session.accountKey)
        : mergeWardrobe(
            createDefaultWardrobe(),
            extractWardrobeFromItems([...Object.values(char.equipment || {}), ...(char.inventory || [])], char.classId)
          );
      const next = { ...char.transmog };
      let paidChanges = 0;

      if (typeof patch.hideHelm === 'boolean') {
        next.hideHelm = patch.hideHelm;
      }
      const BUILTIN_LOUIS_SKINS = new Set(['skin_shadow_shinobi', 'skin_crimson_nightmare', 'skin_bann', 'skin_breeder']);
      const BUILTIN_LOUIS_WINGS = new Set(['wing_rf_cape', 'wing_rf_master_cloak', 'wing_condor']);
      const armorSlots = ['helm', 'armor', 'pants', 'gloves', 'boots'];
      for (const sl of armorSlots) {
        if (patch[sl] === undefined) continue;
        const rawVal = patch[sl] || null;
        const val = sl === 'armor' && typeof rawVal === 'string' ? normalizeSkinId(rawVal) : rawVal;
        if (val !== null && !wardrobe.sets.includes(val) && !(sl === 'armor' && BUILTIN_LOUIS_SKINS.has(val))) {
          return fail(`Aún no has desbloqueado la apariencia "${val}" en tu Guardarropa de cuenta.`, 'inventory');
        }
        if (val !== (char.transmog[sl] || null)) {
          if (val !== null) paidChanges++;
          next[sl] = val;
        }
      }
      if (patch.weapon !== undefined) {
        const val = patch.weapon || null;
        if (val !== null && !wardrobe.weapons.includes(val)) {
          return fail('Aún no has desbloqueado esa apariencia de arma en tu Guardarropa.', 'inventory');
        }
        if (val !== (char.transmog.weapon || null)) {
          if (val !== null) paidChanges++;
          next.weapon = val;
        }
      }
      if (patch.offhand !== undefined) {
        const val = patch.offhand || null;
        if (val !== null && !wardrobe.offhands.includes(val)) {
          return fail('Aún no has desbloqueado esa apariencia de mano izquierda en tu Guardarropa.', 'inventory');
        }
        if (val !== (char.transmog.offhand || null)) {
          if (val !== null) paidChanges++;
          next.offhand = val;
        }
      }
      if (patch.wings !== undefined) {
        const val = patch.wings || null;
        if (val !== null && !wardrobe.wings.includes(val) && !BUILTIN_LOUIS_WINGS.has(val)) {
          return fail('Aún no has desbloqueado esa apariencia de Alas en tu Guardarropa.', 'inventory');
        }
        if (val !== (char.transmog.wings || null)) {
          if (val !== null) paidChanges++;
          next.wings = val;
        }
      }

      const cost = paidChanges * 150;
      if (char.zen < cost) return fail(`Necesitas ${cost.toLocaleString()} Zen para aplicar ${paidChanges} transfiguración(es) (150 Zen c/u).`, 'inventory');
      char.zen -= cost;
      char.transmog = next;
      return ok(
        cost > 0
          ? `✨ Transfiguración aplicada (-${cost.toLocaleString()} Zen). Tu apariencia 3D fue actualizada.`
          : '✨ Guardarropa actualizado (sin costo).',
        { topic: 'inventory', sound: 'forge_ok' }
      );
    }


    case 'gremory_claim': {
      const idx = char.gremory.findIndex(g => g && g.id === msg.gremoryId);
      if (idx < 0) return fail('Ese envío ya fue reclamado del Buzón Gremory.', 'inventory');
      if (char.inventory.length >= MAX_INVENTORY_SLOTS) {
        return fail('Tu mochila está llena (32/32). Libera un espacio antes de reclamar del Buzón Gremory.', 'inventory');
      }
      const [entry] = char.gremory.splice(idx, 1);
      addItemToCharBag(char, entry.item);
      return ok(`📬 Reclamaste [${getItemDisplayName(entry.item)}] desde tu Buzón Gremory Case.`, { topic: 'inventory', sound: 'jewel' });
    }


    case 'gremory_claim_all': {
      if (!char.gremory.length) return fail('Tu Buzón Gremory Case está vacío.', 'inventory');
      let claimed = 0;
      while (char.gremory.length > 0 && char.inventory.length < MAX_INVENTORY_SLOTS) {
        const entry = char.gremory.shift();
        if (entry?.item) {
          addItemToCharBag(char, entry.item);
          claimed++;
        }
      }
      if (claimed === 0) return fail('Tu mochila está llena (32/32). Libera espacio primero.', 'inventory');
      return ok(`📬 Reclamaste ${claimed} objeto${claimed === 1 ? '' : 's'} del Buzón Gremory Case.`, { topic: 'inventory', sound: 'jewel' });
    }

    default:
      return null;
  }
}
