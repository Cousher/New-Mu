// Multipliers relative to the original per-zone settings. Fog is shared by
// the custom terrain shader and Three's standard materials.
const regions = {
  lorencia:   [1.18, .95, .87, 1.32, 1.28, .96],
  tarkan:     [1.12, .84, .72, 1.18, 1.24, .91],
  devias:     [1.10, .94, .80, 1.33, 1.18, .89],
  noria:      [1.12, .98, .83, 1.22, 1.32, .98],
  elbeland:   [1.09, .98, .87, 1.27, 1.19, .97],
  dungeon:    [1.04, 1.14, .78, 1.21, 1.03, 1.06],
  losttower:  [1.07, 1.10, .80, 1.18, 1.12, 1.03],
  bloodcastle:[1.08, 1.07, .83, 1.15, 1.05, 1.01],
  kalima:     [1.06, 1.15, .78, 1.32, 1.13, 1.06],
  atlans:     [1.08, 1.08, .84, 1.34, 1.12, 1.01],
  icarus:     [1.11, .92, .78, 1.28, 1.22, .92],
  kanturu:       [1.13, .97, .83, 1.36, 1.15, .97],
  loren_pvp:     [1.08, 1.05, .82, 1.15, .98, 1.00],
  arena:         [1.12, .98, .84, 1.24, 1.12, .96],
  devilsquare:   [1.05, 1.12, .79, 1.22, 1.05, 1.04],
  chaoscastle:   [1.06, 1.13, .80, 1.28, 1.08, 1.04],
  landoftrials:  [1.10, 1.04, .82, 1.24, 1.10, .99],
  aida:          [1.10, 1.00, .83, 1.26, 1.26, .97],
  crywolf:       [1.09, 1.02, .81, 1.22, 1.18, .98],
  barracks:      [1.05, 1.12, .79, 1.20, 1.06, 1.04],
  illusiontemple:[1.08, 1.08, .82, 1.30, 1.14, 1.02],
  swamp:         [1.08, 1.04, .82, 1.28, 1.28, .98],
  raklion:       [1.11, .94, .80, 1.36, 1.18, .90],
  vulcanus:         [1.09, 1.08, .78, 1.22, 1.12, .99],
  lorenmarket:      [1.14, .98, .85, 1.28, 1.20, .97],
  karutan:          [1.12, .88, .75, 1.20, 1.22, .93],
  kanturu_relics:   [1.12, .98, .83, 1.34, 1.14, .97],
  kanturu_core:     [1.06, 1.12, .80, 1.32, 1.08, 1.03],
  silentmap:        [1.10, 1.02, .82, 1.26, 1.20, .97],
  refuge:           [1.05, 1.12, .79, 1.22, 1.06, 1.04],
  raklion_boss:     [1.08, 1.04, .80, 1.36, 1.12, .96],
  santavillage:     [1.12, .96, .82, 1.32, 1.22, .91],
  duelarena:        [1.10, 1.04, .80, 1.22, 1.10, .98],
  doppelganger:     [1.10, .98, .81, 1.30, 1.16, .93],
  imperialguardian: [1.07, 1.10, .80, 1.26, 1.08, 1.02],
  karutan2:         [1.11, .90, .76, 1.22, 1.20, .94],
  acheron:          [1.09, 1.04, .82, 1.32, 1.18, .98]
};

export function profileFor(zone, enabled) {
  const active = enabled && Object.hasOwn(regions, zone);
  const [sun, fill, rim, reflections, mist, exposure] =
    active ? regions[zone] : [1, 1, 1, 1, 1, 1.02];
  return {
    sun, fill, rim, reflections, mist, exposure, active,
    strength: active ? .19 : .26,
    threshold: active ? 1.35 : 1.18
  };
}

// A fixed window avoids unbounded allocations. Sort only on inspection.
export class FrameWindow {
  data = new Float64Array(240);
  count = 0;
  record(ms) {
    if (ms > 0 && Number.isFinite(ms)) this.data[this.count++ % this.data.length] = ms;
  }
  report() {
    const samples = this.data.slice(0, Math.min(this.count, this.data.length)).sort();
    const percentile = p => samples.length ? +samples[Math.ceil(p * samples.length) - 1].toFixed(2) : null;
    return { samples: samples.length, medianMs: percentile(.5), p95Ms: percentile(.95) };
  }
}

// Feed half-second samples. Separate thresholds avoid oscillating around 40 FPS.
export class AdaptiveScale {
  step = 0;
  slow = 0;
  fast = 0;
  get ratio() { return 1 - this.step * .1; }
  update(fps, seconds) {
    this.slow = fps < 35 ? this.slow + seconds : 0;
    this.fast = fps > 54 ? this.fast + seconds : 0;
    const prev = this.step;
    if (this.slow >= 2 && prev < 2) this.step++;
    if (this.fast >= 8 && prev > 0) this.step--;
    if (prev === this.step) return false;
    this.slow = this.fast = 0;
    return true;
  }
}
