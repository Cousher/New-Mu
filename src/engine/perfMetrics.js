// Plan Gráfico D — Telemetry Percentiles (p50 / p95), Export Schema & Reversible Variant Resolver

/**
 * Computes exact median (p50), 95th percentile (p95), average and worst frame time (ms)
 * from a circular sample buffer without mutating the input array.
 */
export function computeFramePercentiles(samples, count = samples?.length || 0) {
  const n = Math.min(samples?.length || 0, Math.max(0, count | 0));
  if (n === 0) {
    return { p50Ms: 0, p95Ms: 0, maxMs: 0, avgMs: 0, sampleCount: 0 };
  }
  const sorted = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = samples[i];
    sorted[i] = v;
    sum += v;
  }
  sorted.sort();
  const idx = p => Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1));
  return {
    p50Ms: +sorted[idx(0.50)].toFixed(1),
    p95Ms: +sorted[idx(0.95)].toFixed(1),
    maxMs: +sorted[n - 1].toFixed(1),
    avgMs: +(sum / n).toFixed(1),
    sampleCount: n
  };
}

/**
 * Resolves an optional Plan D asset variant key with deterministic classic fallback
 * and single-occurrence logging per missing variant key (Plan §6.I.1).
 */
export function createVariantResolver({ isOptionD, hasAsset, onMissing = null }) {
  const missing = new Set();
  return {
    missing,
    resolve(zoneId, slot, key, fallbackKey = key) {
      if (!key) return fallbackKey;
      if (!isOptionD()) return fallbackKey;
      const dKey = `${key}_d`;
      if (hasAsset(dKey)) return dKey;
      const logKey = `${zoneId || 'global'}:${slot || 'asset'}:${dKey}`;
      if (!missing.has(logKey)) {
        missing.add(logKey);
        onMissing?.(logKey);
      }
      return fallbackKey;
    }
  };
}

/**
 * Formats a reproducible JSON performance snapshot for [F3] Export & QA comparisons (Plan §6.I.2).
 */
export function buildPerfReport(metrics, context = {}) {
  return {
    schema: 'new-mu-perf-v1',
    timestamp: new Date().toISOString(),
    visualStyle: metrics.visualStyle || 'classic',
    requestedQuality: metrics.requestedQuality || metrics.quality || 'ultra',
    effectiveQuality: metrics.quality || 'ultra',
    bloomEnabled: metrics.bloomEnabled !== false,
    reducedFlash: !!metrics.reducedFlash,
    autoScale: !!metrics.autoScale,
    ambientBudgetScale: metrics.ambientBudgetScale ?? 1.0,
    zone: metrics.zone || '',
    cameraMode: context.cameraMode ?? 0,
    isIndoors: !!metrics.isIndoors,
    viewport: context.viewport || { width: 0, height: 0, dpr: 1 },
    world: {
      fps: metrics.fps || 0,
      avgMs: metrics.frameMs || 0,
      p50Ms: metrics.p50Ms || 0,
      p95Ms: metrics.p95Ms || 0,
      maxMs: metrics.maxMs || 0,
      samples: metrics.sampleCount || 0,
      scalePct: metrics.scale ?? 100,
      resolution: Array.isArray(metrics.resolution) ? metrics.resolution : [0, 0],
      calls: metrics.calls || 0,
      triangles: metrics.triangles || 0,
      geometries: metrics.geometries || 0,
      textures: metrics.textures || 0,
      regionalHDR: metrics.regionalHDR ?? null,
      distantBatches: metrics.distantBatches ?? 0,
      cachedZones: metrics.cachedZones ?? 0,
      programs: metrics.programs || 0
    },
    viewer3d: metrics.viewerMetrics || { lastMs: 0, p95Ms: 0, calls: 0, triangles: 0, openCount: 0 },
    missingVariants: Array.isArray(metrics.missingVariants) ? metrics.missingVariants : []
  };
}
