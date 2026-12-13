// Procedural Web Audio API Sound Engine (MU Jewel Ding, WoW Level-Up Fanfare, Combat & Forge FX)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  tone(freq, dur = 0.18, type = 'sine', vol = 0.14, endFreq = null, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(dur = 0.12, vol = 0.09, filterFreq = 1400, delay = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playSkill(vfx) {
    switch (vfx) {
      case 'slash':
      case 'stab':
      case 'punch':
        this.noise(0.14, 0.13, 1800);
        this.tone(240, 0.12, 'sawtooth', 0.09, 95);
        break;
      case 'twisting':
      case 'quake':
        this.noise(0.26, 0.15, 900);
        this.tone(160, 0.25, 'sawtooth', 0.12, 55);
        this.tone(310, 0.18, 'triangle', 0.08, 120, 0.05);
        break;
      case 'arcane':
      case 'evilspirit':
      case 'purple':
      case 'crimson':
        this.tone(540, 0.22, 'triangle', 0.11, 210);
        this.tone(820, 0.28, 'sine', 0.09, 320, 0.03);
        break;
      case 'ice':
        this.tone(1200, 0.18, 'sine', 0.1, 640);
        this.tone(1680, 0.22, 'triangle', 0.08, 920, 0.04);
        this.noise(0.16, 0.08, 3600);
        break;
      case 'fire':
      case 'darkfire':
        this.noise(0.28, 0.16, 600);
        this.tone(190, 0.28, 'sawtooth', 0.11, 65);
        break;
      case 'arrow':
      case 'pierce':
        this.noise(0.09, 0.1, 2800);
        this.tone(680, 0.11, 'triangle', 0.08, 280);
        break;
      case 'lightning':
        this.noise(0.22, 0.14, 2400);
        this.tone(950, 0.14, 'sawtooth', 0.1, 220);
        this.tone(1340, 0.14, 'square', 0.06, 400, 0.04);
        break;
      case 'heal':
      case 'aura_gold':
      case 'aura_blue':
      case 'aura_green':
      case 'aura_purple':
      case 'shield':
      case 'blink':
        this.tone(440, 0.28, 'sine', 0.10, 660);
        this.tone(660, 0.32, 'triangle', 0.08, 880, 0.07);
        break;
      default:
        this.tone(320, 0.14, 'triangle', 0.09, 140);
    }
  }

  // Iconic MU Online crystalline Jewel drop "DING!"
  playJewelDrop() {
    this.tone(1568, 0.55, 'sine', 0.16);
    this.tone(2349, 0.65, 'sine', 0.11, null, 0.05);
    this.tone(3136, 0.75, 'triangle', 0.08, null, 0.09);
  }

  // Classic WoW Level-Up majestic chord
  playLevelUp() {
    const notes = [261.6, 329.6, 392.0, 523.25, 659.25, 783.99];
    notes.forEach((f, i) => {
      this.tone(f, 0.65, 'triangle', 0.11, null, i * 0.065);
      this.tone(f * 0.5, 0.65, 'sine', 0.07, null, i * 0.065);
    });
  }

  playQuestComplete() {
    [392, 493.88, 587.33, 783.99].forEach((f, i) => this.tone(f, 0.36, 'triangle', 0.11, null, i * 0.08));
  }

  playInterrupt() {
    this.tone(920, 0.12, 'square', 0.1, 1380);
    this.tone(1380, 0.18, 'triangle', 0.12, 1760, 0.07);
  }

  playInterruptMiss() {
    this.tone(310, 0.13, 'sawtooth', 0.12, 175);
    this.tone(195, 0.24, 'square', 0.10, 110, 0.09);
  }

  playForge(success) {
    this.noise(0.16, 0.14, 1500);
    this.tone(360, 0.12, 'square', 0.09, 520);
    if (success) {
      [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'sine', 0.11, null, 0.12 + i * 0.06));
    } else {
      this.tone(210, 0.35, 'sawtooth', 0.11, 90, 0.12);
    }
  }

  playBossWarn() {
    this.tone(130, 0.45, 'sawtooth', 0.12, 95);
    this.tone(195, 0.45, 'triangle', 0.1, 145, 0.05);
  }

  playCombo() {
    this.noise(0.28, 0.16, 1200);
    this.tone(180, 0.22, 'sawtooth', 0.13, 70);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.28, 'triangle', 0.11, f * 1.05, 0.03 + i * 0.045);
    });
  }

  playProc() {
    this.tone(880, 0.14, 'sine', 0.11, 1320);
    this.tone(1320, 0.22, 'triangle', 0.10, 1760, 0.06);
  }

  playGoldenHorn() {
    this.tone(220, 0.55, 'sawtooth', 0.11, 246.9);
    this.tone(329.6, 0.65, 'triangle', 0.12, 392.0, 0.12);
    this.tone(440, 0.75, 'sine', 0.11, 523.25, 0.24);
  }

  playClick() {
    this.tone(620, 0.045, 'triangle', 0.06, 480);
  }
}

export const sound = new SoundEngine();
