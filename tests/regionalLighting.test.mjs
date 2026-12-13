import test from 'node:test';
import assert from 'node:assert/strict';
import { ZONES } from '../src/data/world.js';
import { skyRadiance, selectRegion, terrainOcclusion, useFarMesh } from '../src/engine/regionLighting.js';
import { buildPerfReport } from '../src/engine/perfMetrics.js';

test('Los 37 cielos regionales generan radiancia HDR finita y diferenciada', () => {
  const skies = Object.values(ZONES).map(z => skyRadiance(z, 64));
  assert.equal(skies.length, 37);
  for (const pixels of skies) {
    assert.equal(pixels.length, 64*32*4);
    assert.ok(pixels.every(n => Number.isFinite(n) && n >= 0));
    assert.ok(pixels.some(n => n > 1));
  }
  assert.notDeepEqual(skyRadiance(ZONES.tarkan,64), skyRadiance(ZONES.devias,64));
});

test('Cambio de región libera el mapa previo y Clásico recupera el entorno original', () => {
  let generated = 0, released = 0;
  const make = (_, z) => ({texture: z.id + ++generated, dispose(){released++;}});
  const game = {scene:{}, viewScene:{}, envTexture:'room', visualStyle:'d',
    quality:'medium', threeRenderer:{extensions:{has:()=>true}}};
  selectRegion(game,ZONES.lorencia,make);
  selectRegion(game,ZONES.lorencia,make);
  assert.equal(generated,1);
  assert.equal(game.scene.environment,'lorencia1');
  selectRegion(game,ZONES.devias,make);
  assert.equal(released,1);
  assert.equal(game.viewScene.environment,'devias2');
  game.visualStyle='classic';
  selectRegion(game,ZONES.devias,make);
  assert.equal(released,2);
  assert.equal(game.scene.environment,'room');
  game.visualStyle='d';
  game.quality='low';
  selectRegion(game,ZONES.devias,make);
  game.quality='ultra';
  game.threeRenderer.extensions.has=()=>false;
  selectRegion(game,ZONES.devias,make);
  assert.equal(generated,2);
  assert.equal(game.viewScene.environment,'room');
});

test('La oclusión distingue hendiduras, pendientes y huecos de terreno', () => {
  const heights = Uint8Array.from({length:225}, (_,i)=>30+i%15);
  const mask = new Uint8Array(225);
  const calc = ()=>terrainOcclusion(heights,15,.015,mask,8);
  assert.ok(calc().every(v=>v===0));
  heights[112]=0;
  assert.ok(calc()[112]>0);
  mask[112]=8;
  assert.equal(calc()[112],0);
});

test('El detalle geométrico no oscila cerca del umbral', () => {
  assert.equal(useFarMesh(false,34,'medium'),false);
  assert.equal(useFarMesh(true,34,'medium'),true);
  assert.equal(useFarMesh(true,25,'medium'),false);
  assert.equal(useFarMesh(false,37,'medium'),true);
  assert.equal(useFarMesh(false,37,'ultra'),false);
  assert.equal(useFarMesh(false,24,'low'),true);
});

test('El informe de rendimiento identifica el entorno y las celdas distantes', () => {
  const {world}=buildPerfReport({regionalHDR:'lorencia',distantBatches:12,cachedZones:3});
  assert.equal(world.regionalHDR,'lorencia');
  assert.equal(world.distantBatches,12);
  assert.equal(world.cachedZones,3);
});

import { THREE } from '../vendor/three-engine.js';
import { shadowWindow } from '../src/engine/regionLighting.js';
import { MuWorldRenderer } from '../src/engine/muWorldRenderer.js';

test('Ventana de sombras respeta huecos y límites sin cambiar el terreno', () => {
  const geo = new THREE.BufferGeometry();
  const offsets = new Uint32Array(256*256);
  const indices = [];
  for (let y=0;y<255;y++) {
    for (let x=0;x<=255;x++) {
      offsets[y*256+x]=indices.length;
      if (x!==255 && x!==100) indices.push(x,y,x,y,x,y);
    }
  }
  geo.setIndex(indices);
  const w=shadowWindow(geo,offsets,[100,120],2.1);
  w.move({x:0,z:0});
  assert.equal(w.result.drawRange.count,55*54*6);
  const version=w.result.index.version;
  w.move({x:0.2,z:-.2});
  assert.equal(w.result.index.version,version);
  w.move({x:155*2.1,z:-135*2.1});
  assert.equal(w.result.drawRange.count,27*27*6);
  w.move({x:1000,z:0});
  assert.equal(w.result.drawRange.count,0);
  assert.equal(geo.index.count,indices.length);
});

test('Revisitar una zona actualiza el orden de caché sin cargar archivos', async () => {
  const mock={zoneCache:new Map([['lorencia',1],['devias',2],['tarkan',3]])};
  assert.equal(await MuWorldRenderer.prototype.loadZoneBundle.call(mock,'lorencia'),1);
  assert.deepEqual([...mock.zoneCache.keys()],['devias','tarkan','lorencia']);
});
