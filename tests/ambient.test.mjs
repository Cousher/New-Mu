import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THREE } from '../vendor/three-engine.js';
import { MU_MAP_ORIGINS, getMuTerrainHeight, registerMuTerrainBuffer } from '../src/engine/muMapData.js';
import { buildMuMapAmbientFx } from '../src/engine/muEffects.js';
import { fadeAdditiveFog } from '../src/engine/muDetailMaps.js';

const texture = new THREE.Texture();
const bank = Object.fromEntries([
  'smoke', 'flare', 'spark01', 'spark03', 'shiny02', 'bubble', 'cloudLight',
  'leafLorencia', 'leafNoria', 'snowDevias', 'leafAtlans'
].map(name => [name, texture]));

test('Tarkan dust and dark smoke use soft coverage and do not occlude the scene', () => {
  for (const id of ['tarkan', 'dungeon', 'losttower', 'loren_pvp', 'bloodcastle']) {
    const fx = buildMuMapAmbientFx({ id }, new THREE.Group(), bank);
    const flag = id === 'tarkan' ? 'SAND' : 'SMOKE';
    const mesh = fx.root.children.find(o => o.material.defines?.[flag]);
    assert.ok(mesh?.geometry.isInstancedBufferGeometry, id);
    assert.equal(mesh.material.uniforms.uSprite.value, texture);
    assert.equal(mesh.material.blending, THREE.NormalBlending);
    assert.equal(mesh.material.depthWrite, false);
    assert.equal(mesh.material.depthTest, true);
    assert.equal(mesh.material.transparent, true);
    fx.dispose();
  }
});

test('Tarkan sand follows the actual height map and survives long teleports', () => {
  registerMuTerrainBuffer('tarkan', readFileSync(new URL('../assets/maps/tarkan/terrain.bin', import.meta.url)));
  const fx = buildMuMapAmbientFx({ id: 'tarkan' }, new THREE.Group(), bank);
  const geo = fx.root.children.find(m => m.material.defines.SAND).geometry;
  for (const [x, z] of [[0, -8.4], [-295, -280], [1, 0]]) {
    fx.update(0.016, 10, x, z, 'ultra');
    const center = geo.attributes.aCenter;
    assert.ok(geo.instanceCount > 0);
    for (let i = 0; i < geo.instanceCount; i++) {
      const px = center.getX(i), pz = center.getZ(i);
      const h = center.getY(i) - getMuTerrainHeight('tarkan', px, pz);
      assert.ok(Math.abs(px - x) <= 34 && Math.abs(pz - z) <= 34);
      assert.ok(h >= 0.179 && h <= 2.581);
      assert.ok(center.getW(i) >= 0 && center.getW(i) <= 1);
    }
  }
  fx.dispose();
});

test('Every zone scales its particle budget in place and releases only zone-owned resources', () => {
  const parent = new THREE.Group();
  let freed = false;
  texture.addEventListener('dispose', () => { freed = true; });
  for (const id of Object.keys(MU_MAP_ORIGINS)) {
    const fx = buildMuMapAmbientFx({ id }, parent, bank);
    const layers = fx.root.children.filter(o => o.geometry.isInstancedBufferGeometry);
    assert.ok(layers.length > 0, id);
    const buffers = layers.map(o => o.geometry.attributes.aCenter);
    let released = 0;
    for (const o of layers) o.geometry.addEventListener('dispose', () => released++);
    for (const [quality, fraction] of [['low', 0.45], ['medium', 0.75], ['ultra', 1], ['low', 0.45]]) {
      fx.update(0.016, 6, 3, -4, quality);
      layers.forEach(({ geometry, material }, i) => {
        assert.equal(material.uniforms.uSprite.value, texture);
        assert.equal(geometry.attributes.aCenter, buffers[i]);
        assert.equal(geometry.instanceCount, Math.round(buffers[i].count * fraction));
        assert.ok(buffers[i].array.every(Number.isFinite), id);
      });
    }
    fx.dispose();
    assert.equal(released, layers.length);
    assert.equal(parent.children.length, 0);
    assert.equal(freed, false);
  }
});

test('Additive lights fade to black through fog instead of revealing their billboard', () => {
  const shader = { fragmentShader: '#include <fog_fragment>' };
  fadeAdditiveFog(shader);
  assert.match(shader.fragmentShader, /fogFactor/);
  assert.doesNotMatch(shader.fragmentShader, /fogColor/);
  assert.match(shader.fragmentShader, /vec3\(0\.0\)/);
});
