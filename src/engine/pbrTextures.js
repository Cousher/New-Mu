// High-Resolution 512x512 Procedural PBR Texture Sets (Albedo + Sobel NormalMap + RoughnessMap) for Three.js
import { THREE } from '../../vendor/three-engine.js';

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function generatePbrSet(maxAniso, size, normalStrength, drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);

  const img = ctx.getImageData(0, 0, size, size);
  const src = img.data;
  const lum = new Float32Array(size * size);
  const roughData = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const l = (src[i * 4] * 0.299 + src[i * 4 + 1] * 0.587 + src[i * 4 + 2] * 0.114) / 255;
    lum[i] = l;
    // Darker crevices = rougher, brighter raised stone/grain = slightly smoother
    const rVal = Math.max(40, Math.min(250, Math.round((0.92 - l * 0.36) * 255)));
    roughData[i * 4] = rVal;
    roughData[i * 4 + 1] = rVal;
    roughData[i * 4 + 2] = rVal;
    roughData[i * 4 + 3] = 255;
  }

  // Tileable 3x3 Sobel Height-to-Tangent Normal Map
  const normData = new Uint8Array(size * size * 4);
  const sample = (x, y) => lum[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1), t = sample(x, y - 1), tr = sample(x + 1, y - 1);
      const l  = sample(x - 1, y),                           r  = sample(x + 1, y);
      const bl = sample(x - 1, y + 1), b = sample(x, y + 1), br = sample(x + 1, y + 1);
      const dx = ((tr + 2 * r + br) - (tl + 2 * l + bl)) * normalStrength;
      const dy = ((bl + 2 * b + br) - (tl + 2 * t + tr)) * normalStrength;
      let nx = -dx, ny = -dy, nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      const idx = (y * size + x) * 4;
      normData[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      normData[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normData[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normData[idx + 3] = 255;
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const normalMap = new THREE.DataTexture(normData, size, size, THREE.RGBAFormat);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(repeatX, repeatY);
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.anisotropy = maxAniso;
  normalMap.needsUpdate = true;

  const roughnessMap = new THREE.DataTexture(roughData, size, size, THREE.RGBAFormat);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.anisotropy = maxAniso;
  roughnessMap.needsUpdate = true;

  return { map, normalMap, roughnessMap };
}

export function buildPbrTextures(threeRenderer) {
  const maxAniso = Math.min(8, threeRenderer.capabilities.getMaxAnisotropy());
  const S = 512;
  const sets = {};

  // 1. Lorencia Lush Fantasy Grass
  sets.grass = generatePbrSet(maxAniso, S, 2.5, (ctx, s) => {
    ctx.fillStyle = '#36582c';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 480; i++) {
      const x = hash2(i, 1) * s, y = hash2(i, 2) * s, rad = 10 + hash2(i, 3) * 28;
      const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
      const dark = hash2(i, 4) > 0.5;
      g.addColorStop(0, dark ? 'rgba(34,58,24,0.34)' : 'rgba(92,138,56,0.28)');
      g.addColorStop(1, 'rgba(54,88,44,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 6500; i++) {
      const x = hash2(i, 11) * s, y = hash2(i, 12) * s;
      const h = 5 + hash2(i, 13) * 14, lean = (hash2(i, 14) - 0.5) * 6;
      const shade = 74 + Math.floor(hash2(i, 15) * 72);
      ctx.strokeStyle = `rgb(${Math.floor(shade * 0.62)}, ${shade}, ${Math.floor(shade * 0.40)})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + lean, y - h); ctx.stroke();
    }
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#facc15' : '#fef08a';
      ctx.beginPath(); ctx.arc(hash2(i, 21) * s, hash2(i, 22) * s, 1.9, 0, Math.PI * 2); ctx.fill();
    }
  });

  // 2. Noria Bioluminescent Elven Moss
  sets.moss = generatePbrSet(maxAniso, S, 2.4, (ctx, s) => {
    ctx.fillStyle = '#1b4739';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 550; i++) {
      const x = hash2(i, 5) * s, y = hash2(i, 6) * s, rad = 12 + hash2(i, 7) * 28;
      const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
      g.addColorStop(0, hash2(i, 8) > 0.45 ? 'rgba(52,162,108,0.34)' : 'rgba(14,48,38,0.44)');
      g.addColorStop(1, 'rgba(27,71,57,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 5200; i++) {
      const x = hash2(i, 31) * s, y = hash2(i, 32) * s;
      const gVal = 96 + Math.floor(hash2(i, 33) * 86);
      ctx.fillStyle = `rgb(${Math.floor(gVal * 0.34)}, ${gVal}, ${Math.floor(gVal * 0.66)})`;
      ctx.fillRect(x, y, 2.2, 5.5);
    }
    for (let i = 0; i < 120; i++) {
      const x = hash2(i, 41) * s, y = hash2(i, 42) * s;
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, 7);
      g.addColorStop(0, 'rgba(110,255,195,0.92)');
      g.addColorStop(1, 'rgba(74,222,128,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    }
  });

  // 3. Devias Crisp Alpine Snow
  sets.snow = generatePbrSet(maxAniso, S, 1.5, (ctx, s) => {
    ctx.fillStyle = '#dce7f5';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) {
      const y = hash2(i, 51) * s;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(182,208,238,0.38)' : 'rgba(255,255,255,0.52)';
      ctx.lineWidth = 7 + hash2(i, 52) * 16;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.33, y + 18, s * 0.66, y - 18, s, y);
      ctx.stroke();
    }
    for (let i = 0; i < 3800; i++) {
      const x = hash2(i, 53) * s, y = hash2(i, 54) * s;
      ctx.fillStyle = hash2(i, 55) > 0.72 ? '#ffffff' : 'rgba(176,204,234,0.5)';
      ctx.fillRect(x, y, 2, 2);
    }
  });

  // 4. Lorencia Hand-Carved Royal Cobblestone
  sets.cobble = generatePbrSet(maxAniso, S, 4.4, (ctx, s) => {
    ctx.fillStyle = '#2d2823';
    ctx.fillRect(0, 0, s, s);
    const rows = 8, cols = 8;
    const rh = s / rows, cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * cw + off + 3.5;
        const by = r * rh + 3.5;
        const bw = cw - 7;
        const bh = rh - 7;
        const n = hash2(c + 13, r + 27);
        const base = 114 + Math.floor(n * 42);
        const warm = Math.floor(hash2(c + 3, r + 9) * 18);
        const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
        grad.addColorStop(0, `rgb(${base + 24 + warm},${base + 18 + warm},${base + 10})`);
        grad.addColorStop(0.55, `rgb(${base + warm},${base - 4 + warm},${base - 11})`);
        grad.addColorStop(1, `rgb(${base - 24},${base - 26},${base - 30})`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 9);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,246,225,0.22)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Weathering grain
        for (let g = 0; g < 16; g++) {
          ctx.fillStyle = g % 2 === 0 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)';
          ctx.fillRect(bx + hash2(c * 19 + g, r) * bw, by + hash2(r * 17 + g, c) * bh, 2.5, 2.5);
        }
      }
    }
  });

  // 5. Castle Ashlar Masonry Wall
  sets.wall = generatePbrSet(maxAniso, S, 4.6, (ctx, s) => {
    ctx.fillStyle = '#25211c';
    ctx.fillRect(0, 0, s, s);
    const rows = 10, cols = 5;
    const rh = s / rows, cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * cw + off + 3;
        const by = r * rh + 3;
        const bw = cw - 6;
        const bh = rh - 6;
        const base = 92 + Math.floor(hash2(c + 5, r + 11) * 44);
        const grad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
        grad.addColorStop(0, `rgb(${base + 20},${base + 14},${base + 6})`);
        grad.addColorStop(1, `rgb(${base - 18},${base - 22},${base - 26})`);
        ctx.fillStyle = grad;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(255,244,218,0.16)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      }
    }
  });

  // 6. Blood Castle / Obsidian Dark Stone
  sets.darkstone = generatePbrSet(maxAniso, S, 4.5, (ctx, s) => {
    ctx.fillStyle = '#17141c';
    ctx.fillRect(0, 0, s, s);
    const rows = 8, cols = 6;
    const rh = s / rows, cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * cw + off + 3;
        const by = r * rh + 3;
        const bw = cw - 6;
        const bh = rh - 6;
        const base = 56 + Math.floor(hash2(c + 7, r + 3) * 32);
        const grad = ctx.createLinearGradient(bx, by, bx, by + bh);
        grad.addColorStop(0, `rgb(${base + 18},${base + 12},${base + 24})`);
        grad.addColorStop(1, `rgb(${base - 14},${base - 16},${base - 10})`);
        ctx.fillStyle = grad;
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(200,180,220,0.12)';
        ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      }
    }
  });

  // 7. Molten Lava Crust
  sets.lava = generatePbrSet(maxAniso, S, 3.4, (ctx, s) => {
    ctx.fillStyle = '#240805';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 65; i++) {
      const x0 = hash2(i, 61) * s, y0 = hash2(i, 62) * s;
      const g = ctx.createRadialGradient(x0, y0, 3, x0, y0, 48 + hash2(i, 63) * 52);
      g.addColorStop(0, 'rgba(255,220,90,0.95)');
      g.addColorStop(0.35, 'rgba(255,95,18,0.75)');
      g.addColorStop(0.75, 'rgba(135,16,8,0.35)');
      g.addColorStop(1, 'rgba(36,8,5,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x0, y0, 90, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = 0; i < 42; i++) {
      ctx.strokeStyle = i % 2 === 0 ? '#ffe066' : '#ff6b1a';
      ctx.lineWidth = 2.5 + hash2(i, 64) * 5;
      ctx.beginPath();
      let x = hash2(i, 65) * s, y = hash2(i, 66) * s;
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (hash2(i * 7 + k, 67) - 0.5) * 110;
        y += (hash2(i * 7 + k, 68) - 0.5) * 110;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  });

  // 8. Kalima Illuminated Arcane Rune Floor
  sets.rune = generatePbrSet(maxAniso, S, 3.6, (ctx, s) => {
    ctx.fillStyle = '#1b112c';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        ctx.strokeStyle = 'rgba(130,86,210,0.22)';
        ctx.lineWidth = 2;
        ctx.strokeRect(i * (s / 4) + 2, j * (s / 4) + 2, s / 4 - 4, s / 4 - 4);
      }
    }
    const cx = s / 2, cy = s / 2;
    for (const [rad, lw, col] of [[226, 4.5, '#a855f7'], [190, 2.5, '#d8b4fe'], [134, 3.5, '#c084fc'], [72, 2.5, '#f0abfc']]) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(216,180,254,0.68)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 72, cy + Math.sin(a) * 72);
      ctx.lineTo(cx + Math.cos(a) * 226, cy + Math.sin(a) * 226);
      ctx.stroke();
    }
  });

  // 9. Devias Glacial Crystal Ice
  sets.ice = generatePbrSet(maxAniso, S, 2.2, (ctx, s) => {
    const grad = ctx.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#72c2f0');
    grad.addColorStop(0.5, '#a4defc');
    grad.addColorStop(1, '#58a6db');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 55; i++) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.62)' : 'rgba(24,84,132,0.34)';
      ctx.lineWidth = 1.4 + hash2(i, 71) * 2.4;
      const x1 = hash2(i, 72) * s, y1 = hash2(i, 73) * s;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 + (hash2(i, 74) - 0.5) * 170, y1 + (hash2(i, 75) - 0.5) * 170);
      ctx.stroke();
    }
  });

  // 10. Timber & Tree Bark
  sets.wood = generatePbrSet(maxAniso, S, 3.8, (ctx, s) => {
    ctx.fillStyle = '#53351d';
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 4) {
      const shade = 52 + Math.floor(Math.sin(x * 0.14) * 18 + hash2(x, 81) * 24);
      ctx.fillStyle = `rgb(${shade + 24},${Math.floor(shade * 0.72)},${Math.floor(shade * 0.40)})`;
      ctx.fillRect(x, 0, 4, s);
    }
    for (let i = 0; i < 36; i++) {
      ctx.strokeStyle = 'rgba(22,12,5,0.48)';
      ctx.lineWidth = 1.8;
      const x = hash2(i, 82) * s;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + (hash2(i, 83) - 0.5) * 18, s); ctx.stroke();
    }
  });

  // 11. Medieval Crimson Roof Shingles
  sets.roof = generatePbrSet(maxAniso, S, 4.0, (ctx, s) => {
    ctx.fillStyle = '#4e1818';
    ctx.fillRect(0, 0, s, s);
    const rows = 14, cols = 10;
    const rh = s / rows, cw = s / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * cw + off, by = r * rh;
        const v = 98 + Math.floor(hash2(c + 2, r + 9) * 34);
        const g = ctx.createLinearGradient(bx, by, bx, by + rh);
        g.addColorStop(0, `rgb(${v + 28}, ${Math.floor(v * 0.28)}, ${Math.floor(v * 0.25)})`);
        g.addColorStop(1, `rgb(${v - 24}, ${Math.floor(v * 0.16)}, ${Math.floor(v * 0.16)})`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(bx + 1.5, by + 1.5, cw - 3, rh - 2, [0, 0, 12, 12]);
        ctx.fill();
      }
    }
  });

  // 12. Forged Brushed Steel / Dragon Armor Metal
  sets.metal = generatePbrSet(maxAniso, S, 2.2, (ctx, s) => {
    const grad = ctx.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#c8d2de');
    grad.addColorStop(0.5, '#eef3f9');
    grad.addColorStop(1, '#9ca8ba');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const y = hash2(i, 91) * s;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.20)' : 'rgba(55,68,85,0.16)';
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y + (hash2(i, 92) - 0.5) * 14); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 5;
    ctx.strokeRect(14, 14, s - 28, s - 28);
  });

  return sets;
}
