import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { THREE } from '../vendor/three-engine.js';
import { dragonLevels } from '../src/engine/dragonLod.js';
import {
  applyMuDetailToMaterial,
  resolveMuChromeProfile,
  MU_FX_CENIZA
} from '../src/engine/muDetailMaps.js';
import {
  WEAPON_CATALOG,
  OFFHAND_CATALOG,
  CLASS_ARMOR_TIERS,
  SET_LABELS,
  WING_LABELS,
  CHAOS_RECIPES,
  TRADING_POST_CATALOG,
  resolveItemVisual
} from '../src/data/items.js';

function readGlb(relPath) {
  const full = 'assets/models/mu/' + relPath;
  const buf = readFileSync(full);
  assert.equal(buf.subarray(0, 4).toString('ascii'), 'glTF', relPath + ' header');
  const jsonLen = buf.readUInt32LE(12);
  const end = 20 + jsonLen;
  const glb = JSON.parse(buf.subarray(20, end).toString('utf8'));
  return { buf, end, glb, sizeKB: statSync(full).size / 1024 };
}

function getLodCounts(buf, end, glb) {
  const counts = [0, 0, 0];
  for (const mesh of glb.meshes || []) {
    for (const p of mesh.primitives || []) {
      if (!p.extras?.dragonQuarters && !p.extras?.dragonStrips) continue;
      const geo = new THREE.BufferGeometry();
      geo.userData = p.extras;
      const acc = glb.accessors[p.indices];
      assert.equal(acc.componentType, 5123, mesh.name + ' UINT16 indices');
      const start = end + 8 + glb.bufferViews[acc.bufferView].byteOffset + (acc.byteOffset || 0);
      geo.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.buffer, buf.byteOffset + start, acc.count), 1));
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(glb.accessors[p.attributes.POSITION].count * 3), 3));
      const levels = dragonLevels(geo);
      assert.ok(levels, mesh.name + ' LOD levels');
      levels.forEach((lvl, i) => {
        if (!lvl) return;
        assert.equal(lvl.index.count % 3, 0);
        assert.ok(lvl.index.array.every((v) => v < geo.attributes.position.count));
        counts[i] += lvl.index.count / 3;
      });
    }
  }
  return counts;
}

test('Set Dragon III — Ceniza Viva GLB has 60 joints, 5 slots, authored PBR+Emissive, 3-tier LOD and lean web size', () => {
  const { buf, end, glb, sizeKB } = readGlb('sets/set_ceniza_viva.glb');
  assert.ok(sizeKB < 2100, `set_ceniza_viva.glb too heavy (${sizeKB.toFixed(1)} KB)`);
  assert.equal(glb.skins?.[0]?.joints?.length, 60);

  const meshNames = (glb.meshes || []).map((m) => m.name).sort();
  assert.deepEqual(meshNames, ['Slot_Armor', 'Slot_Boots', 'Slot_Gloves', 'Slot_Helm', 'Slot_Pants']);

  for (const mesh of glb.meshes) {
    assert.equal(mesh.primitives.length, 2, mesh.name + ' quarter+strip primitives');
    for (const p of mesh.primitives) {
      const mat = glb.materials[p.material];
      assert.equal(mat.extras?.dragonPBR, 2, mesh.name + ' dragonPBR=2');
      assert.ok(mat.pbrMetallicRoughness?.baseColorTexture, mesh.name + ' baseColorTexture');
      assert.ok(mat.normalTexture, mesh.name + ' normalTexture');
      assert.ok(mat.pbrMetallicRoughness?.metallicRoughnessTexture, mesh.name + ' metallicRoughnessTexture');
      assert.ok(mat.emissiveTexture, mesh.name + ' emissiveTexture');
      for (const attr of ['POSITION', 'NORMAL', 'TEXCOORD_0', 'TANGENT', 'JOINTS_0', 'WEIGHTS_0']) {
        assert.ok(p.attributes[attr] !== undefined, `${mesh.name} ${attr}`);
      }
    }
  }

  const [lod0, lod1, lod2] = getLodCounts(buf, end, glb);
  assert.ok(lod0 >= 12000 && lod0 <= 28000, `LOD0 budget (${lod0} tris)`);
  assert.ok(lod0 > lod1 && lod1 > lod2 && lod2 > 1000, `strict LOD drop (${lod0} > ${lod1} > ${lod2})`);
});

test('Ceniza Viva sword, shield and animated skeletal wings pass PBR, LOD, rig and size budgets', () => {
  for (const rel of ['items/wpn_ceniza_viva.glb', 'items/shd_ceniza_viva.glb']) {
    const { buf, end, glb, sizeKB } = readGlb(rel);
    assert.ok(sizeKB < 1100, `${rel} too heavy (${sizeKB.toFixed(1)} KB)`);
    const mat = glb.materials[0];
    assert.equal(mat.extras?.dragonPBR, 2, rel + ' dragonPBR=2');
    assert.ok(mat.normalTexture && mat.emissiveTexture, rel + ' normal + emissive');
    const [lod0, lod1, lod2] = getLodCounts(buf, end, glb);
    assert.ok(lod0 > lod1 && lod1 > lod2 && lod2 > 200, `${rel} LOD drop (${lod0} > ${lod1} > ${lod2})`);
  }

  const wing = readGlb('items/wing_ceniza_viva.glb');
  assert.ok(wing.sizeKB < 1100, `wing_ceniza_viva.glb too heavy (${wing.sizeKB.toFixed(1)} KB)`);
  assert.equal(wing.glb.skins?.[0]?.joints?.length, 13, '13 skeletal wing joints');
  assert.ok((wing.glb.animations || []).some((a) => a.name === 'Flap'), 'Flap clip present');
  const wMat = wing.glb.materials[0];
  assert.equal(wMat.extras?.dragonPBR, 2);
  assert.ok(wMat.emissiveTexture && wMat.normalTexture);
});

test('Ceniza Viva 5-stage evolution shader preserves authored emissiveMap and resolves MU_FX_CENIZA across +0..+15', () => {
  const map = new THREE.Texture();
  const normal = new THREE.Texture();
  const orm = new THREE.Texture();
  const emissive = new THREE.Texture();
  const mat = new THREE.MeshStandardMaterial({
    map,
    normalMap: normal,
    metalnessMap: orm,
    roughnessMap: orm,
    emissiveMap: emissive
  });
  mat.userData.dragonPBR = 2;
  applyMuDetailToMaterial(mat, 'assets/models/mu/sets/set_ceniza_viva.glb', 4);
  assert.equal(mat.emissiveMap, emissive, 'authored emissiveMap retained');
  assert.equal(mat.userData.cenizaEvolution, true, 'cenizaEvolution flag enabled');

  for (const plus of [0, 6, 8, 11, 13, 15]) {
    const prof = resolveMuChromeProfile('wpn_ceniza_viva', 'set_ceniza_viva', plus, 'legendary');
    assert.ok((prof.flags & MU_FX_CENIZA) !== 0, `MU_FX_CENIZA set at +${plus}`);
  }
});

test('Catalog, Chaos Machine, Trading Post and resolveItemVisual cover all 8 Ceniza Viva pieces', () => {
  assert.ok(WEAPON_CATALOG.dk.some((w) => w.modelKey === 'wpn_ceniza_viva'));
  assert.ok(OFFHAND_CATALOG.dk.some((s) => s.modelKey === 'shd_ceniza_viva'));
  assert.ok(CLASS_ARMOR_TIERS.dk.some((t) => t.setId === 'set_ceniza_viva'));
  assert.ok(SET_LABELS.set_ceniza_viva);
  assert.ok(WING_LABELS.wing_ceniza_viva);
  assert.ok(CHAOS_RECIPES.some((r) => r.id === 'ceniza_viva_wings'));
  for (const tpId of ['tp_set_ceniza_viva', 'tp_wing_ceniza_viva', 'tp_wpn_ceniza_viva', 'tp_shd_ceniza_viva']) {
    assert.ok(TRADING_POST_CATALOG.some((e) => e.id === tpId), tpId + ' in Trading Post');
  }

  for (const slot of ['helm', 'armor', 'pants', 'gloves', 'boots']) {
    const vis = resolveItemVisual({ slot, name: 'Ceniza Viva ' + slot, plus: 15 }, 'dk');
    assert.equal(vis.setId, 'set_ceniza_viva');
  }
  assert.equal(resolveItemVisual({ slot: 'weapon', name: 'Espada de Ceniza Viva', plus: 15 }, 'dk').modelKey, 'wpn_ceniza_viva');
  assert.equal(resolveItemVisual({ slot: 'offhand', name: 'Escudo de Ceniza Viva', plus: 15 }, 'dk').modelKey, 'shd_ceniza_viva');
  assert.equal(resolveItemVisual({ slot: 'wings', name: 'Alas de Ceniza Viva', plus: 15 }, 'dk').wingKey, 'wing_ceniza_viva');
});
