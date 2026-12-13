import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { computeFramePercentiles, createVariantResolver, buildPerfReport } from '../src/engine/perfMetrics.js';
import { validateAssets } from '../scripts/validate-assets.mjs';
import { generateItemCoverageMatrix } from '../scripts/audit-item-coverage.mjs';

test('Plan Gráfico D §6.I.2: frame percentile math (p50, p95, max) and JSON export schema', () => {
  const buf = new Float32Array(20);
  for (let i = 0; i < 20; i++) buf[i] = (i + 1) * 2; // 2, 4, ..., 40 ms
  const stats = computeFramePercentiles(buf, 20);
  assert.equal(stats.sampleCount, 20);
  assert.equal(stats.p50Ms, 20);
  assert.equal(stats.p95Ms, 38);
  assert.equal(stats.maxMs, 40);
  assert.equal(stats.avgMs, 21);

  const report = buildPerfReport({
    fps: 60, frameMs: 16.4, p50Ms: 16.0, p95Ms: 21.2, maxMs: 28.5, sampleCount: 120,
    calls: 145, triangles: 84000, geometries: 120, textures: 54, programs: 18,
    requestedQuality: 'ultra', quality: 'ultra', visualStyle: 'd', bloomEnabled: false,
    reducedFlash: true, zone: 'lorencia', isIndoors: true,
    viewerMetrics: { lastMs: 3.2, p95Ms: 4.1, calls: 12, triangles: 6400, openCount: 2 },
    missingVariants: ['lorencia:set:set_dragon_d']
  }, { cameraMode: 1, viewport: { width: 1920, height: 1080, dpr: 1 } });

  assert.equal(report.schema, 'new-mu-perf-v1');
  assert.equal(report.visualStyle, 'd');
  assert.equal(report.bloomEnabled, false);
  assert.equal(report.reducedFlash, true);
  assert.equal(report.world.p95Ms, 21.2);
  assert.equal(report.world.programs, 18);
  assert.equal(report.viewer3d.calls, 12);
  assert.deepEqual(report.missingVariants, ['lorencia:set:set_dragon_d']);
});

test('Plan Gráfico D §6.I.1: reversible classic/d variant resolver falls back cleanly and logs missing keys once', () => {
  let isD = false;
  const logged = [];
  const resolver = createVariantResolver({
    isOptionD: () => isD,
    hasAsset: k => k === 'set_dragon_d',
    onMissing: k => logged.push(k)
  });

  // In classic mode, never switches to _d and never logs missing variants
  assert.equal(resolver.resolve('lorencia', 'set', 'set_dragon'), 'set_dragon');
  assert.equal(resolver.resolve('lorencia', 'weapon', 'wpn_knight_blade'), 'wpn_knight_blade');
  assert.equal(logged.length, 0);

  // In Option D mode, uses _d when present and falls back to classic (logging once!) when absent
  isD = true;
  assert.equal(resolver.resolve('lorencia', 'set', 'set_dragon'), 'set_dragon_d');
  assert.equal(resolver.resolve('lorencia', 'weapon', 'wpn_knight_blade'), 'wpn_knight_blade');
  assert.equal(resolver.resolve('lorencia', 'weapon', 'wpn_knight_blade'), 'wpn_knight_blade');
  assert.equal(logged.length, 1);
  assert.equal(logged[0], 'lorencia:weapon:wpn_knight_blade_d');
});

test('Plan Gráfico D §6.I.6 & §6.III: asset manifest, 44-clip player skeleton & 37 map manifests validate cleanly', () => {
  const res = validateAssets();
  assert.equal(res.ok, true, `Asset validation failed: ${res.errors.join('; ')}`);
  assert.ok(res.skeleton.clips >= 44, `Expected >=44 player clips, got ${res.skeleton.clips}`);
  assert.equal(res.skeleton.joints, 60, `Expected 60 skeleton joints, got ${res.skeleton.joints}`);
  assert.equal(res.mapsCount, 37, 'All 37 MU Season 6 + Louis Client map manifests must be present');
  assert.ok(res.totalPlacements > 85000, 'Map placements catalog intact across 37 maps');
});

test('Plan Gráfico D §6.IV.1, §6.IV.3 & §6.IV.6: 100% item-to-3D visual coverage matrix with explicit slot exceptions', () => {
  const matrix = generateItemCoverageMatrix();
  assert.equal(matrix.ok, true, `Missing item visuals: ${matrix.missing.join(', ')}`);
  assert.equal(matrix.coveredEntries, matrix.totalEntries);
  assert.ok(matrix.totalEntries >= 200, `Expected full catalog matrix, got ${matrix.totalEntries}`);
  const excKeys = new Set(matrix.exceptions.map(e => `${e.setId}:${e.slot}`));
  assert.ok(excKeys.has('set_storm_crow:helm'), 'Documents Storm Crow helm exception');
  assert.ok(excKeys.has('set_sacred_fire:gloves'), 'Documents Sacred Fire gloves exception');
  assert.ok(excKeys.has('set_phoenix_soul:gloves'), 'Documents Phoenix Soul gloves exception');
});

test('Plan Gráfico D §6.I.3 & §6.II: unified SKY_FS color conversion & Tarkan soft-alpha dust shader', () => {
  const rendererSrc = fs.readFileSync(new URL('../src/engine/renderer.js', import.meta.url), 'utf8');
  const ambientSrc = fs.readFileSync(new URL('../src/engine/ambientParticles.js', import.meta.url), 'utf8');
  const worldSrc = fs.readFileSync(new URL('../src/engine/muWorldRenderer.js', import.meta.url), 'utf8');

  // SKY_FS must apply tonemapping & colorspace conversion on ALL 13 zones (not just desertSky)
  const skyEnd = rendererSrc.indexOf('const CINEMATIC_GRADE_SHADER');
  const skySection = rendererSrc.slice(0, skyEnd);
  assert.ok((skySection.match(/#include <tonemapping_fragment>/g) || []).length >= 2, 'SKY_FS must tone-map both desertSky and standard zones');
  assert.ok((skySection.match(/#include <colorspace_fragment>/g) || []).length >= 2, 'SKY_FS must sRGB-encode both desertSky and standard zones');

  // Tarkan ambient dust must discard quad corners and use quadratic radial fade
  assert.ok(ambientSrc.includes('if (r2 >= 0.96) discard;'), 'ambientParticles discards outer quad corners');
  assert.ok(ambientSrc.includes('radial * radial'), 'ambientParticles uses quadratic radial falloff');

  // Terrain ShadowMaterial must respect baked TerrainLight to avoid double-darkening
  assert.ok(worldSrc.includes('MU_TerrainShadowReceiver_D'), 'Option D solar terrain shadow receiver present');
  assert.ok(worldSrc.includes('vBakedLight'), 'Terrain shadow receiver weights shadows by baked TerrainLight');
});
