import test from 'node:test';
import assert from 'node:assert/strict';
import {
  xpForLevel,
  calcUpgradeSuccessRate,
  calcChaosUpgradeCost,
  calcBoxFusionCost,
  compareItemStats,
  HELPER_RATES,
  VAULT_TRACKS,
  PARTY_SUPPORT_BY_CLASS,
  computeHeroStats,
  computeServerHit,
  getMaxSkillReach,
  validateMoveStep,
  sanitizeCharacterSave
} from '../shared/rules.js';
import { validateClientMessage } from '../shared/protocol.js';
import { resolveSafeStaticPath } from '../server/security.js';
import path from 'node:path';

test('XP curve & Chaos Machine probabilities are monotonic and bounded', () => {
  assert.ok(xpForLevel(1) > 0);
  assert.ok(xpForLevel(20) > xpForLevel(10));
  assert.ok(xpForLevel(60) > xpForLevel(30));
  assert.equal(calcUpgradeSuccessRate(0, false, 'bless'), 100);
  assert.equal(calcUpgradeSuccessRate(6, false, 'bless'), 0);
  assert.ok(calcUpgradeSuccessRate(10, true, 'chaos') > calcUpgradeSuccessRate(10, false, 'chaos'));
  assert.equal(calcUpgradeSuccessRate(15, true, 'chaos'), 0);

  // Crywolf +10% blessing adds cleanly and respects 98% cap
  assert.equal(calcUpgradeSuccessRate(10, false, 'chaos', 10), calcUpgradeSuccessRate(10, false, 'chaos', 0) + 10);
  assert.equal(calcUpgradeSuccessRate(9, true, 'chaos', 10), 98);
});

test('Chaos +9->+15 cost, Box Fusion cost, stat comparator, MU Helper & 7-class support rules', () => {
  assert.deepEqual(calcChaosUpgradeCost(9),  { chaos: 1, bless: 1, soul: 1, zen: 2500 });
  assert.deepEqual(calcChaosUpgradeCost(14), { chaos: 3, bless: 6, soul: 6, zen: 110000 });

  assert.deepEqual(calcBoxFusionCost(1), { boxes: 3, chaos: 1, zen: 2000 });
  assert.deepEqual(calcBoxFusionCost(4), { boxes: 3, chaos: 1, zen: 8000 });

  const weak = { slot: 'weapon', iLvl: 10, plus: 2, stats: { ap: 25, crit: 2 }, luck: false, excOptions: [] };
  const strong = { slot: 'weapon', iLvl: 22, plus: 6, stats: { ap: 50, crit: 5 }, luck: true, excOptions: [{ id: 'e1' }], harmonyOpt: { id: 'h1' } };
  const cmp = compareItemStats(strong, weak);
  assert.equal(cmp.hasEquipped, true);
  assert.equal(cmp.iLvl, 12);
  assert.ok(cmp.ap > 0);
  assert.equal(cmp.luckDelta, 1);
  assert.equal(cmp.excDelta, 1);
  assert.equal(cmp.harmonyDelta, 1);

  assert.equal(HELPER_RATES.xpMult, 0.75);
  assert.equal(HELPER_RATES.zenMult, 0.80);
  assert.equal(HELPER_RATES.boxChanceMult, 0.45);
  assert.ok(HELPER_RATES.zenCostPerMin(30) > HELPER_RATES.zenCostPerMin(1));

  assert.deepEqual(Object.keys(VAULT_TRACKS).sort(), ['boss', 'events', 'hunt']);
  for (const cls of ['dk', 'dw', 'fe', 'mg', 'dl', 'sum', 'rf']) {
    assert.ok(PARTY_SUPPORT_BY_CLASS[cls], `Missing party support definition for ${cls}`);
    assert.ok(Object.keys(PARTY_SUPPORT_BY_CLASS[cls].buffs).length >= 1, `Class ${cls} must have at least 1 party buff`);
  }
});

test('Server damage calculation scales by level/gear and ignores hacked client values', () => {
  const lv1 = computeHeroStats({ classId: 'dk', level: 1, masterLevel: 0 });
  const lv50 = computeHeroStats({ classId: 'dk', level: 50, masterLevel: 10 });
  assert.ok(lv50.ap > lv1.ap * 2);

  const hitLv1 = computeServerHit({ attackerStats: lv1, skillIdx: 0, rng: () => 0.99 });
  assert.ok(hitLv1.dmg >= 10 && hitLv1.dmg < 120, `Lv1 hit should be realistic, got ${hitLv1.dmg}`);

  const hitPvp = computeServerHit({ attackerStats: lv50, skillIdx: 2, targetArmor: 200, isPvp: true, rng: () => 0.99 });
  assert.ok(hitPvp.dmg > 0 && hitPvp.dmg < 1500);
  assert.ok(getMaxSkillReach('dw', 0) > getMaxSkillReach('dk', 0));
});

test('Movement validator allows normal walking and blink, blocks speed-hack teleport', () => {
  const okWalk = validateMoveStep({ x: 0, z: 0 }, { x: 1.5, z: 1.0 }, 0.1, { sprinting: false });
  assert.equal(okWalk.ok, true);

  const okBlink = validateMoveStep({ x: 0, z: 0 }, { x: 12, z: 0 }, 0.1, { teleportReason: 'blink' });
  assert.equal(okBlink.ok, true);

  const hackTp = validateMoveStep({ x: 0, z: 0 }, { x: 120, z: 80 }, 0.1, { sprinting: true });
  assert.equal(hackTp.ok, false);
});

test('Zero-trust save sanitizer blocks 20x repeated save_char exploit, item fabrication & fake starter gear', () => {
  // 1. Brand-new account ignores client Zen/level/items and builds authoritative Lv.1 starter!
  const prev = sanitizeCharacterSave(null, {
    playerName: 'Aldric', classId: 'dk', factionId: 'alliance',
    level: 60, zen: 99999999, statPoints: 999,
    jewels: { bless: 500, soul: 500, chaos: 500, life: 500, harmony: 500 },
    inventory: [{ uid: 'fake_sw', name: 'Espada Hack +15', slot: 'weapon', plus: 15, ap: 480, value: 500000 }]
  });
  assert.equal(prev.level, 1);
  assert.equal(prev.zen, 950);
  assert.equal(prev.jewels.bless, 3);
  assert.equal(prev.inventory.some(i => i.uid === 'fake_sw'), false, 'Fabricated starter item must be ignored');

  // 2. Simulate the Audit A exploit: 20 consecutive save_char attempts inflating Zen, XP, level, jewels & fabricating a +15 sword!
  let cur = prev;
  for (let i = 0; i < 20; i++) {
    cur = sanitizeCharacterSave(cur, {
      ...cur,
      level: 60,
      xp: 999999,
      zen: cur.zen + 35000,
      honor: cur.honor + 600,
      statPoints: 999,
      muStats: { str: 5000, agi: 5000, vit: 5000, ene: 5000, cmd: 0 },
      jewels: { bless: (cur.jewels.bless || 0) + 25, soul: 500, chaos: 500, life: 500, harmony: 500 },
      inventory: [
        ...cur.inventory,
        { uid: `hack_sw_${i}`, name: 'Archangel +15 Hack', slot: 'weapon', plus: 15, ap: 480, value: 500000 }
      ]
    });
  }
  assert.equal(cur.level, 1, '20 saves without playing must NOT grant levels');
  assert.equal(cur.zen, 950, '20 saves without playing must NOT grant Zen');
  assert.equal(cur.honor, 0, '20 saves without playing must NOT grant Honor');
  assert.equal(cur.jewels.bless, 3, '20 saves without playing must NOT grant Jewels');
  assert.equal(cur.muStats.str, 0, 'Inflated MU stats must be ignored');
  assert.equal(cur.inventory.some(i => String(i.uid).startsWith('hack_sw_')), false, 'Fabricated items must never enter inventory');
});

test('Protocol schema rejects spoofable pvp_killed/announce, strips guest character stats & validates eco_action + AH 2.0', () => {
  assert.equal(validateClientMessage({ t: 'pvp_killed', killerId: 'abc' }).ok, false);
  assert.equal(validateClientMessage({ t: 'announce', text: 'FAKE ADMIN' }).ok, false);
  const cleanHit = validateClientMessage({ t: 'mob_hit', mobUid: 'smob_1', dmg: 35000, skillIdx: 1, helperActive: true });
  assert.equal(cleanHit.ok, true);
  assert.equal(cleanHit.msg.dmg, undefined);
  assert.equal(cleanHit.msg.helperActive, true);

  const guestMsg = validateClientMessage({
    t: 'auth_guest', name: 'Hacker', classId: 'dk', factionId: 'legion',
    character: { level: 60, zen: 999999, equipment: { weapon: { plus: 15, ap: 480 } } }
  });
  assert.equal(guestMsg.ok, true);
  assert.equal(guestMsg.msg.character, undefined, 'Guest message must strip client character stats');

  assert.equal(validateClientMessage({ t: 'eco_action', action: 'apply_jewel', itemUid: 'abc', jewelKey: 'bless' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'claim_vault', slotIndex: 1 }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'helper_tick' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'give_infinite_zen' }).ok, false);

  assert.equal(validateClientMessage({ t: 'ah_post', type: 'jewel', jewelKey: 'bless', qty: 5, buyout: 1200 }).ok, true);
  assert.equal(validateClientMessage({ t: 'ah_post', type: 'jewel', jewelKey: 'hackjewel', qty: 5, buyout: 1200 }).ok, false);
  assert.equal(validateClientMessage({ t: 'ah_cancel', id: 'ah_101' }).ok, true);
  assert.equal(validateClientMessage({ t: 'ah_history' }).ok, true);
  assert.equal(validateClientMessage({ t: 'trigger_crywolf' }).ok, true);
});

test('Static path whitelist blocks secrets & requires version token for immutable caching', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const blocked = [
    '/.git/HEAD', '/.git/config', '/.env',
    '/server/index.js', '/server/data/realm.sqlite',
    '/scripts/mu-import-maps.mjs', '/deploy/ecosystem.config.cjs',
    '/package.json', '/Dockerfile', '/tests/rules.test.mjs',
    '/assets/../../server/db.js'
  ];
  for (const p of blocked) {
    assert.equal(resolveSafeStaticPath(root, p, { allowSourceFallback: false }), null, `Expected ${p} to be blocked`);
  }
  const unhashed = resolveSafeStaticPath(root, '/assets/maps/lorencia/terrain.bin', { allowSourceFallback: false });
  assert.ok(unhashed && unhashed.cacheableAsset === true && unhashed.immutable === false, 'Unhashed asset must NOT be immutable');

  const versioned = resolveSafeStaticPath(root, '/assets/maps/lorencia/terrain.bin?v=20261207', { allowSourceFallback: false });
  assert.ok(versioned && versioned.immutable === true, 'Versioned asset may be immutable');

  const manifest = resolveSafeStaticPath(root, '/assets/maps/manifest.json', { allowSourceFallback: false });
  assert.ok(manifest && manifest.isManifest === true && manifest.immutable === false, 'JSON manifests must revalidate');
});

test('Realistic world scale (+61.5%) and Lorencia Bar NPC/portal placement stay consistent', async () => {
  const { MU_BASE_TILE_SCALE, MU_TILE_SCALE, MU_WORLD_SCALE_RATIO, worldToMuTile } = await import('../src/engine/muMapData.js');
  const { ZONES } = await import('../src/data/world.js');

  assert.equal(MU_BASE_TILE_SCALE, 1.3);
  assert.equal(MU_TILE_SCALE, 2.1);
  assert.ok(MU_WORLD_SCALE_RATIO > 1.61 && MU_WORLD_SCALE_RATIO < 1.62);

  for (const [id, z] of Object.entries(ZONES)) {
    assert.ok(z.bounds >= 540, `Zone ${id} bounds (${z.bounds}) must cover 256 scaled tiles`);
  }

  // Lumen la Tabernera must stand behind the counter inside Bar de Lorencia (tiles X: 121..129, Y: 121..137)
  const lumen = ZONES.lorencia.npcs.find(n => n.id === 'npc_lumen');
  assert.ok(lumen, 'npc_lumen must exist in Lorencia');
  const lt = worldToMuTile('lorencia', lumen.x, lumen.z);
  assert.ok(lt.tx >= 121.5 && lt.tx <= 128.5 && lt.ty >= 134.5 && lt.ty <= 136.5, `Expected Lumen behind Bar counter, got tile (${lt.tx.toFixed(1)}, ${lt.ty.toFixed(1)})`);

  // Elbeland portal must sit outside the Bar interior
  const elbPortal = ZONES.lorencia.portals.find(pt => pt.id === 'to_elb');
  assert.ok(elbPortal, 'to_elb portal must exist in Lorencia');
  const ptTile = worldToMuTile('lorencia', elbPortal.x, elbPortal.z);
  const insideBar = ptTile.tx >= 121 && ptTile.tx <= 129.5 && ptTile.ty >= 121 && ptTile.ty <= 137.5;
  assert.equal(insideBar, false, `to_elb portal must be outside Bar de Lorencia, got tile (${ptTile.tx.toFixed(1)}, ${ptTile.ty.toFixed(1)})`);
});

test('Protocol schema validates multi-character and stash_action payloads strictly', () => {
  const loginRoster = validateClientMessage({ t: 'auth_login', username: 'player1', password: 'secret', chooseChar: true });
  assert.equal(loginRoster.ok, true);
  assert.equal(loginRoster.msg.chooseChar, true);

  const create = validateClientMessage({ t: 'char_create', name: '  Sylva  ', classId: 'fe', factionId: 'alliance', enter: true });
  assert.equal(create.ok, true);
  assert.equal(create.msg.name, 'Sylva');
  assert.equal(create.msg.classId, 'fe');

  const okStash = validateClientMessage({ t: 'stash_action', action: 'deposit_jewel', jewelKey: 'bless', qty: 2 });
  assert.equal(okStash.ok, true);
  assert.equal(okStash.msg.jewelKey, 'bless');

  const badStashAct = validateClientMessage({ t: 'stash_action', action: 'drop_table' });
  assert.equal(badStashAct.ok, false);

  const badStashJewel = validateClientMessage({ t: 'stash_action', action: 'deposit_jewel', jewelKey: 'diamond', qty: 1 });
  assert.equal(badStashJewel.ok, false);

  const okPhantom = validateClientMessage({ t: 'eco_action', action: 'phantom_buff' });
  assert.equal(okPhantom.ok, true);
  assert.equal(okPhantom.msg.action, 'phantom_buff');
});

test('Phase 1 MU S6 × WoW: 7-class allowedClasses, 5-piece + Ancient sets, Pet/Trinket stats & mount speed validation', async () => {
  const {
    SLOTS,
    canClassEquipItem,
    createWingsItem,
    createPetItem,
    createTrinketItem,
    generateItem,
    getArmorSetBonuses
  } = await import('../src/data/items.js');
  const { ZONES } = await import('../src/data/world.js');
  const { createAuthoritativeStarterCharacter } = await import('../shared/rules.js');

  // 11 Paperdoll slots including pants, trinket & pet
  assert.equal(Object.keys(SLOTS).length, 11);
  assert.ok(SLOTS.pants && SLOTS.trinket && SLOTS.pet);

  // Authentic 7-class wings & class restrictions
  const dlCape = createWingsItem(1, 'dl');
  assert.match(dlCape.name, /Cape of Lord/i);
  assert.equal(canClassEquipItem(dlCape, 'dl'), true);
  assert.equal(canClassEquipItem(dlCape, 'dk'), false);

  const sumWing = createWingsItem(1, 'sum');
  assert.match(sumWing.name, /Wing of Curse/i);
  assert.equal(canClassEquipItem(sumWing, 'sum'), true);
  assert.equal(canClassEquipItem(sumWing, 'dw'), false);

  // Dark Horse is DL-only; Guardian Angel & Trinkets & Legacy items (no allowedClasses) are universal
  const horse = createPetItem('dark_horse');
  assert.equal(canClassEquipItem(horse, 'dl'), true);
  assert.equal(canClassEquipItem(horse, 'dk'), false);
  const angel = createPetItem('guardian_angel');
  assert.equal(canClassEquipItem(angel, 'dk'), true);
  const trinket = createTrinketItem('balrog_heart');
  assert.equal(canClassEquipItem(trinket, 'fe'), true);
  assert.equal(canClassEquipItem({ name: 'Legacy Dragon Armor', slot: 'armor' }, 'dw'), true, 'Legacy items without allowedClasses remain equippable');

  // Summoner authentic armor prefix
  const sumArmor = generateItem({ level: 1, classId: 'sum', slot: 'armor', rarity: 'common' });
  assert.match(sumArmor.name, /Violent Wind/i);
  assert.equal(canClassEquipItem(sumArmor, 'sum'), true);
  assert.equal(canClassEquipItem(sumArmor, 'dk'), false);

  // 5-piece Armor Set (+pants) & Ancient Set bonuses
  const fullDragonEq = {
    helm:   { slot: 'helm',   setId: 'set_dragon', plus: 13, ancientSet: 'Hyon' },
    armor:  { slot: 'armor',  setId: 'set_dragon', plus: 13, ancientSet: 'Hyon' },
    pants:  { slot: 'pants',  setId: 'set_dragon', plus: 13, ancientSet: 'Hyon' },
    gloves: { slot: 'gloves', setId: 'set_dragon', plus: 13, ancientSet: 'Hyon' },
    boots:  { slot: 'boots',  setId: 'set_dragon', plus: 13 }
  };
  const setBonus = getArmorSetBonuses(fullDragonEq);
  assert.ok(setBonus.dmgMult > 1.25, `5/5 +13 + 4p Ancient should stack dmgMult > 1.25, got ${setBonus.dmgMult}`);
  assert.ok(setBonus.critFlat >= 5 && setBonus.excRate >= 8, 'Ancient 4p should add crit & excRate');
  assert.ok(setBonus.labels.some(l => l.includes('5/5 +13')), 'Labels should include 5/5 +13 set tier');

  // Pet Panda & Fenrir derived stats + mount speed validation
  const baseChar = createAuthoritativeStarterCharacter({ playerName: 'TestDK', classId: 'dk' });
  assert.ok(baseChar.equipment.pants, 'Starter character must start with pants equipped');
  const baseStats = computeHeroStats(baseChar);
  baseChar.equipment.pet = createPetItem('panda');
  baseChar.equipment.trinket = createTrinketItem('balrog_heart');
  const petStats = computeHeroStats(baseChar);
  assert.equal(petStats.xpBonus, 0.18);
  assert.equal(petStats.zenBonus, 0.18);
  assert.equal(petStats.trinketProc?.id, 'balrog_nova');
  assert.ok(petStats.ap > baseStats.ap);

  // Mount + Wings speed tolerance in validateMoveStep (Fenrir + Wings Lv3 ~ 1.52x)
  const fastMove = validateMoveStep({ x: 0, z: 0 }, { x: 35, z: 0 }, 1.0, { sprinting: true, moveSpdMult: 1.52 });
  assert.equal(fastMove.ok, true, 'Mounted + winged sprint must not trigger false speed-hack');
  const hackMove = validateMoveStep({ x: 0, z: 0 }, { x: 95, z: 0 }, 1.0, { sprinting: true, moveSpdMult: 1.52 });
  assert.equal(hackMove.ok, false, 'Extreme speed hack must still be blocked');

  // Shadow Phantom Soldier NPC placed in Lorencia, Elbeland & Noria
  for (const zId of ['lorencia', 'elbeland', 'noria']) {
    assert.ok(ZONES[zId].npcs.some(n => n.id === 'npc_phantom' && n.role === 'phantom_buff'), `npc_phantom must exist in ${zId}`);
  }
});

test('Phase 2 & 3 MU S6 × WoW: Protocol, PvP 380, Sockets, Transmog visuals, Mythic+ Affixes & Discord webhook', async () => {
  const {
    getEquipmentVisuals,
    getItemEffectiveStats,
    rollPvp380Option,
    calcSocketBonus,
    SEED_SPHERES
  } = await import('../src/data/items.js');
  const { ZONES, RESOURCE_NODES, MOSS_CHESTS, getActiveMythicAffixes } = await import('../src/data/world.js');
  const { isDiscordWebhookEnabled, notifyDiscord } = await import('../server/discord.js');

  // 1. New Protocol messages validate strictly
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'apply_pvp380', itemUid: 'u1' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'socket_insert', itemUid: 'u1', socketIdx: 1, sphereKey: 'fire' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'transmog_apply', transmog: { hideHelm: true, armor: 'set_dragon' } }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'gremory_claim', gremoryId: 'g1' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'gremory_claim_all' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'harvest_node', nodeId: 'res_lor_herb1' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'profession_craft', recipeId: 'alch_weapon_oil' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'moss_gamble', chestId: 'moss_weapon' }).ok, true);
  assert.equal(validateClientMessage({ t: 'trigger_devilsquare' }).ok, true);
  assert.equal(validateClientMessage({ t: 'trigger_chaoscastle' }).ok, true);
  assert.equal(validateClientMessage({ t: 'start_mythic', zoneId: 'bloodcastle', level: 4 }).ok, true);
  assert.equal(validateClientMessage({ t: 'lfg_post', activity: 'kalima', note: 'LF Elf', minLv: 20 }).ok, true);
  assert.equal(validateClientMessage({ t: 'lfg_join', listingId: 'lfg_1' }).ok, true);
  assert.equal(validateClientMessage({ t: 'lfg_leave' }).ok, true);
  assert.equal(validateClientMessage({ t: 'lfg_list' }).ok, true);

  // 2. PvP 380 & Socket Seed Spheres + Socket Bonus flow into getItemEffectiveStats
  const sockSword = {
    slot: 'weapon', name: 'Flameberge', rarity: 'epic', iLvl: 85, plus: 9,
    isSocket: true, sockets: ['fire', 'lightning', 'ice'], stats: { ap: 100 }
  };
  const sBonus = calcSocketBonus(sockSword);
  assert.ok(sBonus && sBonus.stats, '3 Seed Spheres should activate Socket Bonus');
  sockSword.socketBonus = sBonus;
  const effSock = getItemEffectiveStats(sockSword);
  assert.ok(effSock.ap > 140 && effSock.crit >= 10 && effSock.haste >= 4 && effSock.skillDmg >= 0.18, 'Socket spheres + bonus must boost effective stats');
  assert.equal(Object.keys(SEED_SPHERES).length, 6);

  const armor380 = { slot: 'armor', name: 'Dragon Knight Armor', rarity: 'epic', iLvl: 80, plus: 9, item380: true, stats: { armor: 100, hp: 100 } };
  const before380 = getItemEffectiveStats(armor380);
  armor380.pvp380Opt = rollPvp380Option(armor380);
  const after380 = getItemEffectiveStats(armor380);
  assert.ok(after380.sdMax > before380.sdMax || after380.hp > before380.hp || after380.armor > before380.armor, 'PvP 380 option must increase effective item stats');

  // 3. Transmog & Hide Helm in getEquipmentVisuals
  const eq = {
    helm: { slot: 'helm', setId: 'set_dragon', plus: 13, rarity: 'epic' },
    armor: { slot: 'armor', setId: 'set_dragon', plus: 13, rarity: 'epic' },
    weapon: { slot: 'weapon', modelKey: 'sword_bone_blade', plus: 11, rarity: 'epic' }
  };
  const visHidden = getEquipmentVisuals(eq, 'dk', { hideHelm: true, armor: 'set_plate', weapon: 'sword_archangel' });
  assert.equal(visHidden.helmSet, 'base_dk', 'hideHelm should render base class head');
  assert.equal(visHidden.helmPlus, 0);
  assert.equal(visHidden.armorSet, 'set_plate', 'transmog armor override should apply');
  assert.equal(visHidden.weaponKey, 'sword_archangel', 'transmog weapon override should apply');

  // 4. World placement & Mythic+ affixes
  assert.ok(RESOURCE_NODES.length >= 16, 'At least 16 3D gathering nodes placed');
  assert.equal(MOSS_CHESTS.length, 3);
  assert.ok(ZONES.lorencia.npcs.some(n => n.role === 'moss'));
  assert.ok(ZONES.elbeland.npcs.some(n => n.role === 'moss'));
  const aff = getActiveMythicAffixes(Date.UTC(2026, 11, 12));
  assert.equal(aff.length, 2, 'Mythic+ must rotate 2 active affixes');
  assert.ok(aff[0] === 'tyrannical' || aff[0] === 'fortified');
  assert.ok(aff[1] === 'volcanic' || aff[1] === 'sanguine');

  // 5. Discord webhook graceful no-op & mock dispatch
  assert.equal(isDiscordWebhookEnabled({}), false);
  const noop = await notifyDiscord('test', { title: 'Test', description: 'Hi' }, { env: {} });
  assert.equal(noop.sent, false);
  let capturedUrl = '';
  let capturedBody = null;
  const dispatched = await notifyDiscord('test', { title: 'Forja +15', description: 'Aldric forjó Bone Blade +15' }, {
    env: { DISCORD_WEBHOOK_URL: 'https://discord.com/api/webhooks/123/abc' },
    fetchImpl: async (url, init) => {
      capturedUrl = url;
      capturedBody = JSON.parse(init.body);
      return { ok: true, status: 204 };
    }
  });
  assert.equal(dispatched.sent, true);
  assert.match(capturedUrl, /discord\.com\/api\/webhooks/);
  assert.equal(capturedBody.embeds[0].title, 'Forja +15');
});

test('Phase 4 WoW: Midnight × MU S6: Tiered M+ Affixes, Mythic Score, Heroic Paths, Apex 1+2+1, Catalyst, Seasonal & Protocol', async () => {
  const { CLASS_DATA, HEROIC_PATHS, APEX_TALENTS } = await import('../src/data/classes.js');
  const { getMythicAffixesForLevel, MYTHIC_RATING_MILESTONES, PREY_CONTRACTS, getActiveSeasonalEvent } = await import('../src/data/world.js');
  const { generateItem, canCatalyzeToAncient, catalyzeItemToAncient, TRADING_POST_CATALOG } = await import('../src/data/items.js');
  const { calcMythicRunScore, refreshCatalystCharges } = await import('../shared/rules.js');

  // 1. Tiered Mythic+ Affixes (+2..+3 Lindormi, +4..+6 1 affix, +7..+9 2 affixes, +10 3 affixes)
  const ts = Date.UTC(2026, 11, 12);
  assert.deepEqual(getMythicAffixesForLevel(2, ts), ['lindormi']);
  assert.deepEqual(getMythicAffixesForLevel(3, ts), ['lindormi']);
  assert.equal(getMythicAffixesForLevel(5, ts).length, 1);
  assert.equal(getMythicAffixesForLevel(8, ts).length, 2);
  const m10 = getMythicAffixesForLevel(10, ts);
  assert.equal(m10.length, 3);
  assert.ok(m10.includes('tyrannical') && m10.includes('fortified'));
  assert.ok(MYTHIC_RATING_MILESTONES.length >= 12);

  // Mythic+ Run Score scaling
  const s2 = calcMythicRunScore(2, true, 60, 300);
  const s10Timed = calcMythicRunScore(10, true, 90, 300);
  const s10Untimed = calcMythicRunScore(10, false, 0, 300);
  assert.ok(s10Timed > s10Untimed && s10Untimed > s2 && s2 > 0);

  // 2. Every class has Raid Utility [X], 2 Heroic Paths, and 4-Rank Apex Talent (1+2+1)
  for (const clsId of Object.keys(CLASS_DATA)) {
    const cls = CLASS_DATA[clsId];
    assert.equal(cls.skills.length, 6, `${clsId} keeps 6 action bar skills`);
    assert.equal(cls.raidUtility?.key, 'X', `${clsId} has [X] raidUtility`);
    assert.equal(HEROIC_PATHS[clsId]?.length, 2, `${clsId} has 2 Heroic Paths`);
    assert.equal(APEX_TALENTS[clsId]?.steps?.length, 3, `${clsId} has 1+2+1 Apex steps`);
  }

  const baseHero = computeHeroStats({ classId: 'dk', level: 50, masterLevel: 5 });
  const boostedHero = computeHeroStats({
    classId: 'dk',
    level: 50,
    masterLevel: 5,
    heroicPath: 'slayer_crimson',
    apexPoints: 4
  });
  assert.ok(boostedHero.ap > baseHero.ap && boostedHero.maxHp > baseHero.maxHp && boostedHero.excRate > baseHero.excRate);

  // 3. Weekly Catalyst rules (+7..+15 non-Ancient/non-Socket/non-380 -> class Ancient, strips Harmony)
  const catState = refreshCatalystCharges(null, ts);
  assert.equal(catState.charges, 1);
  const lowItem = generateItem({ level: 30, classId: 'dk', slot: 'armor', rarity: 'rare', plus: 6 });
  assert.equal(canCatalyzeToAncient(lowItem), false, '+6 item should not be catalyzable');
  const sockItem = { ...lowItem, plus: 9, isSocket: true };
  assert.equal(canCatalyzeToAncient(sockItem), false, 'Socket item should not be catalyzable');
  const p380Item = { ...lowItem, plus: 9, item380: true };
  assert.equal(canCatalyzeToAncient(p380Item), false, '380 item should not be catalyzable');

  const plus9Harm = { ...lowItem, plus: 9, luck: true, harmonyOpt: { id: 'h_def', label: '+25 DEF' } };
  assert.equal(canCatalyzeToAncient(plus9Harm), true);
  const anc = catalyzeItemToAncient(plus9Harm, 'dk');
  assert.equal(anc.ancientSet, 'Hyon');
  assert.equal(anc.plus, 9);
  assert.equal(anc.luck, true);
  assert.equal(anc.harmonyOpt, null, 'MU S6 3-way exclusivity strips yellow Harmony option on Ancient conversion');
  assert.equal(canCatalyzeToAncient(anc), false, 'Already-Ancient item cannot be catalyzed again');

  // 4. Seasonal Calendar & Prey / Trading Post catalogs
  assert.equal(getActiveSeasonalEvent(Date.UTC(2026, 11, 12)).id, 'winter_devias');
  assert.equal(getActiveSeasonalEvent(Date.UTC(2026, 1, 10)).id, 'lunar_noria');
  assert.equal(getActiveSeasonalEvent(Date.UTC(2026, 6, 1)).id, 'solstice_tarkan');
  assert.equal(getActiveSeasonalEvent(Date.UTC(2026, 9, 25)).id, 'hallows_lorencia');
  assert.equal(getActiveSeasonalEvent(Date.UTC(2026, 4, 10)).id, 'darkmoon_elbeland');
  assert.equal(PREY_CONTRACTS.length, 3);
  assert.ok(TRADING_POST_CATALOG.length >= 10 && TRADING_POST_CATALOG.every(x => x.kind === 'title' || x.kind === 'wardrobe'));

  // 5. Protocol validation for Fase 4 messages
  assert.equal(validateClientMessage({ t: 'raid_utility', targetMobUid: 'mob_1' }).ok, true);
  assert.equal(validateClientMessage({ t: 'mythic_teleport', zoneId: 'bloodcastle' }).ok, true);
  assert.equal(validateClientMessage({ t: 'trigger_seasonal_boss' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'select_heroic_path', pathId: 'slayer_crimson' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'invest_apex' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'catalyst_convert', itemUid: 'itm_1' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'prey_start', contractId: 'prey_normal', zoneId: 'noria' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'prey_abandon' }).ok, true);
  assert.equal(validateClientMessage({ t: 'eco_action', action: 'buy_trading_post', shopId: 'tp_winter_title' }).ok, true);
});

