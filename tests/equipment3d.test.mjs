import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { THREE } from '../vendor/three-engine.js';
import { createWingsItem, getEquipmentVisuals } from '../src/data/items.js';
import { detailDimensions, classifyMuSurface } from '../src/engine/muDetailMaps.js';
import { faceLayout } from '../src/engine/heroFaces.js';
import { refineMuMesh } from '../src/engine/modelGeometry.js';
import { itemDisplaySpec, createItemDisplay } from '../src/engine/itemDisplay.js';

test('Equipment textures preserve the original UV aspect and 256px faces', () => {
  assert.deepEqual(detailDimensions(256, 256, 'skin'), { width: 256, height: 256 });
  assert.deepEqual(detailDimensions(256, 64, 'weapon'), { width: 256, height: 64 });
  assert.deepEqual(detailDimensions(32, 128, 'weapon'), { width: 48, height: 192 });
  for (const size of [8, 16, 32, 64, 256, 512]) {
    const { width, height } = detailDimensions(size, size * 2, 'armor');
    assert.equal(width * 2, height);
    assert.ok(height <= 256);
  }
});

test('S6 albedo sheets distinguish skin, hair, cloth, armor, coins and jewels', () => {
  assert.equal(classifyMuSurface('RFighter_Hair.tga', '/sets/base_rf.glb'), 'hair');
  assert.equal(classifyMuSurface('LevelClass107.jpg', '/sets/base_rf.glb'), 'skin');
  assert.equal(classifyMuSurface('SkinClass106_headhelmet.jpg', '/sets/set_mystery.glb'), 'armor');
  assert.equal(classifyMuSurface('gloves_03.jpg', '/sets/set_dragon.glb'), 'armor');
  assert.equal(classifyMuSurface('boots.jpg', '/sets/set_leather.glb'), 'leather');
  assert.equal(classifyMuSurface('gold.jpg', '/mu/drop_zen.glb'), 'gold');
  assert.equal(classifyMuSurface('wolf02.jpg', '/mu/drop_life.glb'), 'gem');
  assert.equal(classifyMuSurface('book.jpg', '/items/shd_sahamutt_book.glb'), 'leather');
});

test('All seven base GLBs expose a matching face UV layout and a shared WebP atlas', () => {
  const atlas = readFileSync(new URL('../assets/textures/hero/faces-v1.webp', import.meta.url));
  assert.equal(atlas.toString('ascii', 8, 12), 'WEBP');
  const dir = new URL('../assets/models/mu/sets/', import.meta.url);
  const files = readdirSync(dir).filter(n => n.startsWith('base_') && n.endsWith('.glb'));
  assert.equal(files.length, 7);
  for (const file of files) {
    const glb = readFileSync(new URL(file, dir));
    const data = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    const head = data.meshes.find(m => m.name === 'Slot_Helm');
    assert.ok(head.primitives.some(p => faceLayout(data.materials[p.material].name)), file);
  }
  assert.equal(faceLayout('SkinClass106_headhelmet.jpg'), null);
});

function testMesh() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, 1,0,0, 0,1,0, 1,0,0, 0,0,0, 0,0,1], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0,0, 1,0, 0,1, 0,1, 1,1, 1,0], 2));
  geo.computeVertexNormals();
  return geo;
}

test('Polished strips preserve hard edges, original extent and UV splits', () => {
  const src = testMesh();
  const out = refineMuMesh(src, 'weapon');
  assert.equal(out.index.count, 18);
  assert.deepEqual(out.boundingBox.min.toArray(), [0, 0, 0]);
  assert.deepEqual(out.boundingBox.max.toArray(), [1, 1, 1]);
  assert.ok(out.attributes.normal.array.every(Number.isFinite));
  assert.equal(src.index, null);
  assert.equal(refineMuMesh(out, 'weapon'), out);
});

test('A curved head normalizes interpolated joint weights and keeps mirrored UVs apart', () => {
  const geo = testMesh();
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([2,0,0,0, 3,0,0,0, 2,0,0,0, 3,0,0,0, 2,0,0,0, 2,0,0,0], 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array(6).fill([1,0,0,0]).flat(), 4));
  const result = refineMuMesh(geo, 'skin', true);
  assert.equal(result.index.count, 24);
  const { skinWeight, position, uv } = result.attributes;
  const seam = new Set();
  for (let i = 0; i < position.count; i++) {
    const v = new THREE.Vector4().fromBufferAttribute(skinWeight, i);
    assert.equal(v.x + v.y + v.z + v.w, 1);
    if (position.getX(i) === 0.5 && position.getY(i) === 0 && position.getZ(i) === 0) {
      assert.equal(v.y, 0.5);
      seam.add(uv.getY(i));
    }
  }
  assert.equal(seam.size, 2);
});

test('Real armor slots, wings and accessories resolve without altering the inventory', () => {
  const wings = createWingsItem(3, 'dk');
  const original = structuredClone(wings);
  const vis = getEquipmentVisuals({ wings }, 'dk');
  assert.equal(vis.wingPlus, wings.plus);
  assert.equal(vis.wingRarity, wings.rarity);
  assert.equal(itemDisplaySpec({ kind: 'item', item: wings }, 'dk').key, wings.wingKey);
  assert.deepEqual(wings, original);
  const armor = itemDisplaySpec({ kind: 'item', item: { slot: 'armor', setId: 'set_dragon' } }, 'dk');
  assert.equal(armor.slot, 'Slot_Armor');
  assert.equal(armor.key, 'set_dragon');
  assert.equal(createItemDisplay({ ensureSet: () => null }, armor), null);
  for (const slot of ['ring', 'trinket', 'pet']) {
    const spec = itemDisplaySpec({ kind: 'item', item: { slot, rarity: 'epic' } });
    const model = createItemDisplay({}, spec, 0.72);
    const size = new THREE.Box3().setFromObject(model.group, true).getSize(new THREE.Vector3());
    assert.ok(Math.abs(Math.max(...size) - 0.72) < 0.001);
    model.dispose();
  }
});

test('All 7 classes use authentic MU Season 6 wings/capes and migrate legacy saves cleanly', async () => {
  const { CUSTOM_BACKPIECE_KEYS, isCapeBackpiece, createClassBackpiece } = await import('../src/engine/classBackpieces.js');
  const expected = {
    dk:  ['wing_satan', 'wing_dragon', 'wing_storm'],
    dw:  ['wing_heaven', 'wing_soul', 'wing_eternal'],
    fe:  ['wing_fairy', 'wing_spirit', 'wing_illusion'],
    mg:  ['wing_satan', 'wing_darkness', 'wing_ruin'],
    dl:  ['cape_lord', 'cape_lord', 'cape_emperor'],
    sum: ['wing_curse', 'wing_despair', 'wing_dimension'],
    rf:  ['cape_warrior', 'cape_warrior', 'cape_death']
  };
  for (const [cid, tiers] of Object.entries(expected)) {
    for (let t = 1; t <= 3; t++) {
      const w = createWingsItem(t, cid);
      assert.equal(w.wingKey, tiers[t - 1], `${cid} tier ${t} wingKey`);
      const vis = getEquipmentVisuals({ wings: w }, cid);
      assert.equal(vis.wingKey, tiers[t - 1], `${cid} tier ${t} resolved wingKey`);
    }
  }

  // Dark Lord & Rage Fighter wear Capes (never Elf/Wizard/DK wings); Summoner never wears Elf/Wizard wings.
  assert.equal(isCapeBackpiece('cape_lord'), true);
  assert.equal(isCapeBackpiece('cape_emperor'), true);
  assert.equal(isCapeBackpiece('cape_warrior'), true);
  assert.equal(isCapeBackpiece('cape_death'), true);
  assert.equal(isCapeBackpiece('wing_dimension'), false);

  // Auto-migration for legacy saved characters whose Cape of Emperor / Wing of Dimension still held old wingKey
  const legacyDl = { slot: 'wings', name: 'Cape of Emperor (Lv.3)', wingKey: 'wing_storm', wingsTier: 3 };
  assert.equal(getEquipmentVisuals({ wings: legacyDl }, 'dl').wingKey, 'cape_emperor');
  const legacySum = { slot: 'wings', name: 'Wing of Dimension (Lv.3)', wingKey: 'wing_eternal', wingsTier: 3 };
  assert.equal(getEquipmentVisuals({ wings: legacySum }, 'sum').wingKey, 'wing_dimension');
  const legacyRf = { slot: 'wings', name: 'Lord of the Cape (Lv.3)', wingKey: 'wing_storm', wingsTier: 3 };
  assert.equal(getEquipmentVisuals({ wings: legacyRf }, 'rf').wingKey, 'cape_death');
  const legacyMg = { slot: 'wings', name: 'Wing of Ruin (Lv.3)', wingKey: 'wing_storm', wingsTier: 3 };
  assert.equal(getEquipmentVisuals({ wings: legacyMg }, 'mg').wingKey, 'wing_ruin');

  // Every custom 3D backpiece builds, animates, normalizes in createItemDisplay, and disposes cleanly
  for (const key of CUSTOM_BACKPIECE_KEYS) {
    const bp = createClassBackpiece(key, { plus: 13 });
    assert.ok(bp && bp.group && bp.group.userData.fxBones.length >= 4, `${key} has FX anchors`);
    bp.update(1.25, true, true);
    bp.update(2.10, false, true);
    bp.dispose();

    const disp = createItemDisplay({}, { kind: 'item', key, plus: 13, rarity: 'legendary' }, 1.0);
    assert.ok(disp, `${key} displays in 3D viewer`);
    const sz = new THREE.Box3().setFromObject(disp.group, true).getSize(new THREE.Vector3());
    assert.ok(Math.abs(Math.max(...sz) - 1.0) < 0.01, `${key} normalized size`);
    disp.update(0.8);
    disp.dispose();
  }
});

test('DL/RF capes enable flight like DK wings, and flying mobs hover natively without attaching DK wings', async () => {
  const { MOB_TEMPLATES } = await import('../src/data/world.js');
  const fs = await import('node:fs');

  // Non-PvP mobs must NEVER carry legacy `wings: true` or player `wingKey` (no DK wings glued onto monsters!)
  for (const [id, tpl] of Object.entries(MOB_TEMPLATES)) {
    assert.equal(tpl.wings, undefined, `${id} should not use legacy wings flag`);
    if (!tpl.pvp) {
      assert.equal(tpl.wingKey, undefined, `non-PvP mob ${id} must not attach player/DK wingKey`);
    }
  }

  // Iconic MU airborne / floating creatures fly natively using their own model
  for (const id of [
    'budge_dragon', 'golden_budge', 'golden_dragon', 'polluted_butterfly',
    'lt_shadow', 'lt_devil', 'atlans_bahamut', 'atlans_vepar', 'silver_valkyrie',
    'icarus_alquamos', 'queen_rainier', 'great_drakan', 'phantom_knight', 'phoenix_boss',
    'bc_boss', 'kundun_boss', 'maya_nightmare', 'selupan_boss', 'prey_stalker_nightmare'
  ]) {
    assert.equal(MOB_TEMPLATES[id].flying, true, `${id} flies natively`);
    assert.ok(MOB_TEMPLATES[id].flyHeight > 0, `${id} has positive flyHeight`);
  }

  // PvP rival champions each wear their own authentic class wing/cape and fly
  assert.equal(MOB_TEMPLATES.pvp_dk.wingKey, 'wing_storm');
  assert.equal(MOB_TEMPLATES.pvp_dw.wingKey, 'wing_eternal');
  assert.equal(MOB_TEMPLATES.pvp_elf.wingKey, 'wing_illusion');
  assert.equal(MOB_TEMPLATES.pvp_rf.wingKey, 'cape_death');
  for (const id of ['pvp_dk', 'pvp_dw', 'pvp_elf', 'pvp_rf']) {
    assert.equal(MOB_TEMPLATES[id].flying, true, `${id} flies with class wings/cape`);
  }

  // Regression guard: DL/RF capes are never blocked from IdleFly/Fly in modelLoader or showcase renderer
  const modelLoaderSrc = fs.readFileSync(new URL('../src/engine/modelLoader.js', import.meta.url), 'utf8');
  const rendererSrc = fs.readFileSync(new URL('../src/engine/renderer.js', import.meta.url), 'utf8');
  assert.ok(!modelLoaderSrc.includes('!isCapeEquipped'), 'modelLoader must allow DL/RF capes to fly');
  assert.ok(!rendererSrc.includes("!sVis.wingKey.startsWith('cape_')"), 'showcase renderer must allow DL/RF capes to fly');
  assert.ok(!modelLoaderSrc.includes("if (opts.wings && !isBoss"), 'modelLoader must not glue DK wings onto mobs');
});

test('3D visuals strictly match equipped inventory items (empty slots, transmog, stale setId, Ancient names & server vis)', async () => {
  const {
    resolveItemVisual,
    normalizeSetGlbId,
    normalizeItemGlbKey,
    getActiveTransmogList,
    getEquipmentVisualSummary
  } = await import('../src/data/items.js');
  const { syncSessionFromChar } = await import('../server/economy.js');
  const fs = await import('node:fs');

  // 1. Empty pants slot (pants: null) MUST render base_dk, never copy armorSet (e.g. set_great_dragon)
  const visNoPants = getEquipmentVisuals({
    helm: { slot: 'helm', name: 'Yelmo Leather', setId: 'set_leather', plus: 0 },
    armor: { slot: 'armor', name: 'Pechera Great Dragon', setId: 'set_great_dragon', plus: 13, rarity: 'epic' },
    pants: null,
    gloves: null,
    boots: null
  }, 'dk');
  assert.equal(visNoPants.helmSet, 'set_leather');
  assert.equal(visNoPants.armorSet, 'set_great_dragon');
  assert.equal(visNoPants.pantsSet, 'base_dk', 'Empty pants slot must show base body legs, not armorSet');
  assert.equal(visNoPants.pantsPlus, 0);
  assert.equal(visNoPants.glovesSet, 'base_dk');
  assert.equal(visNoPants.bootsSet, 'base_dk');

  // 2. Transmog MUST NOT paint ghost armor (like Great Dragon) over unequipped/empty slots
  const visEmptyWithTm = getEquipmentVisuals({
    helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null
  }, 'dk', {
    helm: 'set_great_dragon', armor: 'set_great_dragon', pants: 'set_great_dragon',
    gloves: 'set_great_dragon', boots: 'set_great_dragon', weapon: 'wpn_archangel_sword', wings: 'wing_storm'
  });
  assert.equal(visEmptyWithTm.helmSet, 'base_dk');
  assert.equal(visEmptyWithTm.armorSet, 'base_dk');
  assert.equal(visEmptyWithTm.pantsSet, 'base_dk');
  assert.equal(visEmptyWithTm.glovesSet, 'base_dk');
  assert.equal(visEmptyWithTm.bootsSet, 'base_dk');
  assert.equal(visEmptyWithTm.weaponKey, null);
  assert.equal(visEmptyWithTm.wingKey, null);

  // 3. Stale/mismatched setId (e.g. Leather item corrupted with set_great_dragon) resolves by item name!
  const corruptedLeather = { slot: 'armor', name: 'Pechera Leather', setId: 'set_great_dragon', reqLv: 50, iLvl: 80 };
  assert.equal(resolveItemVisual(corruptedLeather, 'dk').setId, 'set_leather');
  const corruptedScale = { slot: 'helm', name: 'Yelmo Scale', setId: 'set_great_dragon' };
  assert.equal(resolveItemVisual(corruptedScale, 'dk').setId, 'set_scale');
  // Dedicated exported 380 armor GLBs resolve directly to themselves, while unexported legacy aliases still map to real GLBs on disk
  const dk380 = { slot: 'armor', name: 'Dragon Knight Armor', setId: 'set_dragon_knight' };
  assert.equal(resolveItemVisual(dk380, 'dk').setId, 'set_dragon_knight');
  assert.equal(normalizeSetGlbId('set_dragon_knight'), 'set_dragon_knight');
  assert.equal(normalizeSetGlbId('set_violent_wind'), 'set_mystery');
  assert.ok(fs.existsSync(new URL(`../assets/models/mu/sets/${normalizeSetGlbId('set_dragon_knight')}.glb`, import.meta.url)));
  assert.ok(fs.existsSync(new URL(`../assets/models/mu/sets/${normalizeSetGlbId('set_dark_phoenix')}.glb`, import.meta.url)));
  assert.ok(fs.existsSync(new URL(`../assets/models/mu/sets/${normalizeSetGlbId('set_titan')}.glb`, import.meta.url)));
  assert.ok(fs.existsSync(new URL(`../assets/models/mu/items/${normalizeItemGlbKey('sword_archangel')}.glb`, import.meta.url)));

  // 4. Ancient set names without parenthesized base name resolve accurately instead of defaulting to Great Dragon
  assert.equal(resolveItemVisual({ slot: 'armor', name: "Hyon's Pechera", reqLv: 55, iLvl: 95 }, 'dk').setId, 'set_dragon');
  assert.equal(resolveItemVisual({ slot: 'boots', name: "Warrior's Botas", reqLv: 55, iLvl: 95 }, 'dk').setId, 'set_leather');
  assert.equal(resolveItemVisual({ slot: 'helm', name: "Anubis's Yelmo", reqLv: 55, iLvl: 95 }, 'dw').setId, 'set_legendary');
  assert.equal(resolveItemVisual({ slot: 'armor', name: "Gaion's Pechera", reqLv: 55, iLvl: 95 }, 'mg').setId, 'set_storm_crow');

  // 5. getActiveTransmogList reports active overrides clearly for Mochila banner
  const tmList = getActiveTransmogList({ hideHelm: true, armor: 'set_great_dragon', wings: 'wing_storm' });
  assert.equal(tmList.length, 3);
  assert.ok(tmList.some(e => e.label.includes('Yelmo oculto')));
  assert.ok(tmList.some(e => e.label.includes('Great Dragon')));

  // 6. Server syncSessionFromChar keeps session.vis synchronized with live equipment
  const session = { classId: 'dk', vis: null };
  const char = {
    classId: 'dk', level: 12, masterLevel: 0,
    equipment: {
      helm: { slot: 'helm', name: 'Yelmo Bronze', setId: 'set_bronze', plus: 4 },
      armor: { slot: 'armor', name: 'Pechera Scale', setId: 'set_scale', plus: 6 },
      pants: null, gloves: null, boots: null,
      weapon: { slot: 'weapon', name: 'Gladius', modelKey: 'wpn_gladius', weaponKind: 'sword', plus: 3 }
    },
    transmog: { hideHelm: false, helm: null, armor: null, pants: null, gloves: null, boots: null, weapon: null, offhand: null, wings: null }
  };
  syncSessionFromChar(session, char);
  assert.deepEqual(session.vis, getEquipmentVisualSummary(char.equipment, 'dk', char.transmog));
  assert.equal(session.vis.h, 'set_bronze');
  assert.equal(session.vis.a, 'set_scale');
  assert.equal(session.vis.p, 'base_dk');
  assert.equal(session.vis.w, 'wpn_gladius');
});


