import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { THREE } from '../vendor/three-engine.js';
import { classifyWorldSurface, refineWorldMesh, WORLD_SURFACE_PROFILES } from '../src/engine/worldGeometry.js';
import { classifyMuSurface } from '../src/engine/muDetailMaps.js';
import { refineMuMesh } from '../src/engine/modelGeometry.js';
import { auditGlbCatalog } from '../scripts/audit-glb-catalog.mjs';

test('Líneas II–V: auditoría completa de los 2.384 GLBs + 6 variantes _d sin materiales huérfanos', () => {
  const report = auditGlbCatalog();
  assert.equal(report.ok, true, `GLB catalog errors: ${report.errors.join('; ')}`);
  assert.equal(report.classicGlbs, 2384, `Expected 2384 MU GLBs (2380 classic + 4 Ceniza Viva), got ${report.classicGlbs}`);
  assert.equal(report.bespokeDGlbs, 6, `Expected 6 bespoke Option D drop GLBs, got ${report.bespokeDGlbs}`);
  assert.ok(report.lines.II_world >= 2015, 'Covers all 2,015+ world GLBs across 37 maps');
  assert.ok(report.lines.III_heroes_npcs >= 30, 'Covers skeleton + 7 hero bases + 22 NPCs');
  assert.ok(report.lines.IV_equipment_drops >= 208, 'Covers all 70 armor sets/skins + weapons/shields/wings/7 mounts/pets/drops');
  assert.ok(report.lines.V_mobs_bosses >= 131, 'Covers all 131 animated mobs & bosses');
});

test('Línea II: classifyWorldSurface + refineWorldMesh suaviza normales, bisela aristas y hornea aWorldAO sin mover pivotes', () => {
  assert.equal(classifyWorldSurface('reagon_waterspout.jpg', 'assets/models/mu/w1/obj_55.glb'), 'bronze');
  assert.equal(classifyWorldSurface('steel_barred_a.tga', 'assets/models/mu/w1/obj_12.glb'), 'iron');
  assert.equal(classifyWorldSurface('tile_wood02.jpg', 'assets/models/mu/w1/obj_34.glb'), 'wood');
  assert.equal(classifyWorldSurface('bottle.tga', 'assets/models/mu/w1/obj_88.glb'), 'ceramic');
  assert.equal(classifyWorldSurface('ob01.jpg', 'assets/models/mu/w9/obj_10.glb'), 'sandstone');
  assert.equal(classifyWorldSurface('ob01.jpg', 'assets/models/mu/w3/obj_10.glb'), 'ice');
  for (const prof of Object.values(WORLD_SURFACE_PROFILES)) {
    assert.ok(prof.tile[0] >= 0 && prof.tile[0] < 4 && prof.tile[1] >= 0 && prof.tile[1] < 4);
  }

  // Indexed box representing a Lorencia stone pillar
  const box = new THREE.BoxGeometry(2, 4, 2);
  box.translate(0, 2, 0);
  const refined = refineWorldMesh(box, 'stone');
  assert.ok(refined.index, 'Refined world mesh stays indexed');
  assert.ok(refined.attributes.aWorldAO, 'Refined world mesh bakes aWorldAO attribute');
  assert.ok(refined.index.count > box.index.count, 'Architectural bevel adds chamfered edge strips');
  // Bounding box / pivot stays exact!
  assert.ok(Math.abs(refined.boundingBox.min.y - 0) < 1e-4);
  assert.ok(Math.abs(refined.boundingBox.max.y - 4) < 1e-4);
  // Bottom vertices receive darker ground-contact AO than top vertices
  let minYao = 1, maxYao = 0;
  for (let i = 0; i < refined.attributes.position.count; i++) {
    const y = refined.attributes.position.getY(i);
    const ao = refined.attributes.aWorldAO.getX(i);
    if (y < 0.05) minYao = Math.min(minYao, ao);
    if (y > 3.95) maxYao = Math.max(maxYao, ao);
  }
  assert.ok(minYao < maxYao, `Expected ground-contact AO darker at base (${minYao}) than top (${maxYao})`);
});

test('Líneas III–V: NPCs, Mobs y Jefes reciben clasificación PBR dedicada y refineMuMesh soporta mallas indexadas', () => {
  // Hanzo (npc_smith): iron anvil vs leather apron
  assert.equal(classifyMuSurface('tile_02.jpg', 'assets/models/mu/npc_smith.glb'), 'armor');
  assert.equal(classifyMuSurface('smith.jpg', 'assets/models/mu/npc_smith.glb'), 'leather');
  // Lumen (npc_christine): potion bottles vs scarf
  assert.equal(classifyMuSurface('medicine1.jpg', 'assets/models/mu/npc_christine.glb'), 'gem');
  assert.equal(classifyMuSurface('NPC_cristeen_scarf.tga', 'assets/models/mu/npc_christine.glb'), 'cloth');
  // Creatures & Bosses: scales, bone, chitin, fur
  assert.equal(classifyMuSurface('p_d.jpg', 'assets/models/mu/mob_budge_dragon.glb'), 'scales');
  assert.equal(classifyMuSurface('curse_rich.jpg', 'assets/models/mu/mob_cursed_lich.glb'), 'bone');
  assert.equal(classifyMuSurface('cundun1.jpg', 'assets/models/mu/boss_kundun.glb'), 'chitin');
  assert.equal(classifyMuSurface('bulldug.jpg', 'assets/models/mu/mob_bloody_wolf.glb'), 'fur');

  // Indexed creature geometry refines cleanly without crashing
  const sphere = new THREE.IcosahedronGeometry(1, 1);
  const refined = refineMuMesh(sphere, 'scales', false);
  assert.ok(refined.index && refined.attributes.normal.count > 0);

  // Shared 1024x1024 PBR atlases exist on disk
  assert.ok(fs.existsSync(path.resolve('assets/textures/world/arch-surfaces-v1.webp')));
  assert.ok(fs.existsSync(path.resolve('assets/textures/world/arch-normals-v1.webp')));
});
