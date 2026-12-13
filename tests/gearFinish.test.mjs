import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { THREE } from '../vendor/three-engine.js';
import { gearSurface, installGearFinish } from '../src/engine/gearFinish.js';
import { classifyMuSurface, getVisualStyleDUniform, setVisualStyleD } from '../src/engine/muDetailMaps.js';
import { createItemDisplay } from '../src/engine/itemDisplay.js';
import { refineMuMesh } from '../src/engine/modelGeometry.js';

test('Every native set and item has textured equipment, excluding skin, hair, living mounts and scene actors', () => {
  for (const folder of ['sets','items']) {
    const dir = 'assets/models/mu/' + folder + '/';
    const files = readdirSync(dir).filter(f => f.endsWith('.glb') && (folder === 'items' ? !f.startsWith('mount_') : f.startsWith('set_')));
    assert.ok(files.length >= (folder === 'items' ? 119 : 58));
    for (const file of files) {
      const url = dir + file;
      const buf = readFileSync(url);
      const glb = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)));
      const profiles = glb.materials.map(m => {
        const s = classifyMuSurface(m.name, url);
        const tag = gearSurface(url, s);
        if (/hair|skinclass\d06head_N/i.test(m.name)) assert.equal(tag, null, m.name);
        if (/^skinclass\d06_/i.test(m.name)) assert.ok(tag, m.name);
        return tag && m.pbrMetallicRoughness?.baseColorTexture;
      });
      assert.ok(profiles.some(Boolean), file);
    }
  }
  assert.equal(gearSurface('assets/models/mu/npc_hero.glb', 'weapon'), null);
  assert.equal(gearSurface('assets/models/mu/sets/base_rf.glb', 'skin'), null);
  assert.equal(gearSurface('assets/models/mu/items/mount_fenrir_red.glb', 'chitin'), null);
  assert.equal(gearSurface('assets/models/mu/items/mount_dinorant.glb', 'scales'), null);
  assert.equal(gearSurface('assets/models/mu/items/mount_uniria.glb', 'fur'), null);
  assert.equal(gearSurface('assets/models/mu/items/mount_dark_horse.glb', 'armor'), 'armor');
});

test('Bevel signal stays on rigid lips, normalized and aligned with the vertex buffer', () => {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0,1,0,0,0,1,0,1,0,0,0,0,0,0,0,1],3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0,0,1,0,0,1,0,1,1,1,1,0],2));
  geo.computeVertexNormals();
  const {gearRim,position} = refineMuMesh(geo,'armor',false,true).attributes;
  assert.equal(gearRim.count,position.count);
  assert.ok(gearRim.normalized && gearRim.array.includes(255) && gearRim.array.includes(0));
  assert.equal(refineMuMesh(geo,'armor').attributes.gearRim,undefined);
});

test('Profiles compose once, follow the live setting and survive reinstallation on clones', () => {
  const base = new THREE.MeshStandardMaterial();
  const style = getVisualStyleDUniform();
  const initial = style.value;
  try {
    for (const mat of [base, base.clone()]) {
      const install = () => installGearFinish(mat,'armor',style);
      install();
      const key = mat.customProgramCacheKey();
      install();
      assert.equal(mat.customProgramCacheKey(),key);
      const shader = { uniforms:{}, fragmentShader: '#include <metalnessmap_fragment>\n#include <emissivemap_fragment>' };
      mat.onBeforeCompile(shader);
      assert.equal(shader.fragmentShader.match(/uniform float uGearD/g).length,1);
      setVisualStyleD(false);
      assert.equal(shader.uniforms.uGearD.value,0);
      setVisualStyleD(true);
      assert.equal(shader.uniforms.uGearD.value,1);
      mat.dispose();
    }
  } finally { setVisualStyleD(!!initial); }
});

test('Ring accents use one instanced draw and release per-instance data', () => {
  const display = createItemDisplay({}, {kind:'ring'});
  const accents = display.group.children[0].children.find(o=>o.isInstancedMesh);
  assert.equal(accents.count,8);
  let disposed = false;
  accents.addEventListener('dispose',()=>{ disposed = true; });
  display.dispose();
  assert.ok(disposed);
});
