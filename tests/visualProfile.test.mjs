import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZONES } from '../src/data/world.js';
import { profileFor, FrameWindow, AdaptiveScale } from '../src/engine/visualProfile.js';
import { GameRenderer } from '../src/engine/renderer.js';

test('Fase 1A: profileFor cubre las 13 zonas y mantiene clásico en mapas desconocidos', () => {
  for (const id of Object.keys(ZONES)) assert.equal(profileFor(id, true).active, true, id);
  assert.deepEqual(profileFor('unknown', true), profileFor('lorencia', false));
  // Devias snow & Tarkan desert clamp exposure lower than dark dungeons
  assert.ok(profileFor('devias', true).exposure < profileFor('dungeon', true).exposure);
  assert.ok(profileFor('tarkan', true).exposure < profileFor('kalima', true).exposure);
});

test('Fase 1A: alternar Opción D es reversible incluso cuando el terreno carga tarde', () => {
  const r = {
    currentZoneId: 'lorencia',
    quality: 'ultra',
    bloomEnabled: true,
    _zoneLightBase: { sunIntensity: 1.82, hemiIntensity: 0.86, rimIntensity: 0.58, fogDensity: 0.008 },
    scene: { fog: { density: 0.008 }, environmentIntensity: 0.28 },
    viewScene: { environmentIntensity: 0.26 },
    sunLight: { intensity: 1.82 },
    hemiLight: { intensity: 0.86 },
    rimLight: { intensity: 0.58 },
    threeRenderer: { toneMappingExposure: 1.02 },
    muWorld: {},
    bloomPass: { strength: 0.26, threshold: 1.18, enabled: true },
    _styleDLights: [],
    _frameSampleCount: 10,
    _skipFrameSample: false
  };
  function apply(style) {
    r.visualStyle = style;
    GameRenderer.prototype.applyZoneLightingProfile.call(r);
    return [
      r.sunLight.intensity,
      r.scene.fog.density,
      r.bloomPass.threshold,
      r.threeRenderer.toneMappingExposure,
      r.scene.environmentIntensity,
      r.viewScene.environmentIntensity
    ];
  }
  const classic = apply('classic');
  const d = apply('d');
  assert.notDeepEqual(d, classic);
  const t = r.muWorld.activeTerrainUni = { uFogDensity: { value: 0 }, uStyleD: { value: 0 } };
  assert.deepEqual(apply('d'), d);
  assert.equal(t.uFogDensity.value, r.scene.fog.density);
  assert.equal(t.uStyleD.value, 1);
  assert.deepEqual(apply('classic'), classic);
  assert.equal(t.uStyleD.value, 0);
});

test('Fase 1A: FrameWindow limita mediana y p95 a los últimos 240 intervalos válidos', () => {
  const history = new FrameWindow();
  assert.equal(history.report().p95Ms, null);
  for (let i = 0; i < 300; i++) history.record(500);
  for (let i = 1; i <= 240; i++) history.record(i);
  history.record(NaN);
  assert.deepEqual(history.report(), { samples: 240, medianMs: 120, p95Ms: 228 });
});

test('Fase 1A: AdaptiveScale requiere carga sostenida y se recupera con margen sin oscilar', () => {
  const scale = new AdaptiveScale();
  for (let i = 0; i < 3; i++) scale.update(30, 0.5);
  assert.equal(scale.ratio, 1);
  scale.update(30, 0.5);
  assert.equal(scale.ratio, 0.9);
  for (let i = 0; i < 20; i++) scale.update(24, 0.5);
  assert.equal(scale.ratio, 0.8);
  for (let i = 0; i < 15; i++) scale.update(60, 0.5);
  assert.equal(scale.ratio, 0.8);
  scale.update(60, 0.5);
  assert.equal(scale.ratio, 0.9);
  for (let i = 0; i < 25; i++) scale.update(60, 0.5);
  assert.equal(scale.ratio, 1);
});
