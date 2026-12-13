#!/usr/bin/env node
// Generates high-craft 1024x1024 PBR texture atlases (Albedo, Normal, ORM+Relief, Emissive)
// for Set Dragon III — Ceniza Viva (Armor/Weapon/Shield + Organic Dragon Wings).
// Zero external dependencies (pure Node.js + node:zlib PNG encoder).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

// Fast deterministic integer hash -> [0, 1]
function hash2(ix, iy, seed = 0) {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function vnoise(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

function fbm(x, y, oct = 4, seed = 0) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * vnoise(x * freq, y * freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

// Worley / Voronoi F2 - F1 crack distance (0 along sharp volcanic fissures!)
function voronoiCrack(x, y, seed = 17) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let d1 = 9e9, d2 = 9e9;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cy = iy + dy;
      const px = cx + 0.15 + 0.70 * hash2(cx, cy, seed);
      const py = cy + 0.15 + 0.70 * hash2(cx, cy, seed + 101);
      const dist = Math.hypot(x - px, y - py);
      if (dist < d1) { d2 = d1; d1 = dist; }
      else if (dist < d2) { d2 = dist; }
    }
  }
  return { d1, edge: d2 - d1 };
}

// Minimal fast CRC32 + PNG encoder (RGB / RGBA)
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = data.length;
  const out = Buffer.allocUnsafe(12 + len);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, 'ascii');
  data.copy(out, 8);
  const crc = crc32(out.subarray(4, 8 + len));
  out.writeUInt32BE(crc, 8 + len);
  return out;
}
export function encodePngRGBA(rgba, width, height) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const stride = width * 4;
  const rowBytes = stride + 1;
  const raw = Buffer.allocUnsafe(rowBytes * height);
  for (let y = 0; y < height; y++) {
    const dstOff = y * rowBytes;
    const srcOff = y * stride;
    raw[dstOff] = 1; // PNG Sub filter (lossless, compresses smooth gradients/normals ~40% smaller!)
    for (let x = 0; x < stride; x++) {
      const a = x >= 4 ? rgba[srcOff + x - 4] : 0;
      raw[dstOff + 1 + x] = (rgba[srcOff + x] - a) & 0xff;
    }
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

// Convert scalar heightfield [0..1] into tangent-space Normal RGBA + two-scale Relief byte
function bakeNormalAndRelief(heightBuf, w, h, strengthBuf, ormRgba) {
  const normalRgba = new Uint8Array(w * h * 4);
  const atH = (x, y) => heightBuf[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const idx = i * 4;
      const str = strengthBuf[i];
      const dx = (
        atH(x + 1, y - 1) + 2 * atH(x + 1, y) + atH(x + 1, y + 1) -
        (atH(x - 1, y - 1) + 2 * atH(x - 1, y) + atH(x - 1, y + 1))
      ) / 8;
      const dy = (
        atH(x - 1, y + 1) + 2 * atH(x, y + 1) + atH(x + 1, y + 1) -
        (atH(x - 1, y - 1) + 2 * atH(x, y - 1) + atH(x + 1, y - 1))
      ) / 8;
      let nx = -dx * str;
      let ny = -dy * str;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      normalRgba[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      normalRgba[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalRgba[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalRgba[idx + 3] = 255;

      // Signed two-scale relief packed into ORM alpha channel for gearFinish.js!
      const c = heightBuf[i];
      const near = (c - atH(x - 1, y)) + (c - atH(x + 1, y)) + (c - atH(x, y - 1)) + (c - atH(x, y + 1));
      const far  = (c - atH(x - 3, y - 3)) + (c - atH(x + 3, y - 3)) + (c - atH(x - 3, y + 3)) + (c - atH(x + 3, y + 3));
      const relief = clamp(0.45 * near + 0.25 * far, -1, 1);
      ormRgba[idx + 3] = Math.round(128 + 127 * relief);
    }
  }
  return normalRgba;
}

// Fiery volcanic color ramp: t in [0..1] -> [r,g,b] in 0..1 (deep molten crimson -> blazing volcanic orange -> tangerine core)
// Designed specifically for ACESFilmicToneMapping so HDR gain blooms fiery orange-amber, NEVER pale cream-white!
function magmaColor(t) {
  const x = clamp(t, 0, 1);
  if (x <= 0.001) return [0, 0, 0];
  const r = smoothstep(0.0, 0.28, x);
  const g = Math.pow(smoothstep(0.24, 0.96, x), 1.45) * 0.44;
  const b = Math.pow(smoothstep(0.74, 1.0, x), 2.2) * 0.08;
  return [r, g, b];
}

// ============================================================================
// ATLAS A: CENIZA VIVA ARMOR / WEAPON / SHIELD (1024x1024, 2 cols x 4 rows)
// ============================================================================
export function generateArmorAtlas(size = 1024) {
  const w = size, h = size;
  const halfW = w >> 1;
  const qH = h >> 2;
  const albedo = new Uint8Array(w * h * 4);
  const orm = new Uint8Array(w * h * 4);
  const emissive = new Uint8Array(w * h * 4);
  const height = new Float32Array(w * h);
  const nStr = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const row = Math.min(3, Math.floor(y / qH));
    const lv = (y - row * qH) / qH;
    for (let x = 0; x < w; x++) {
      const col = x < halfW ? 0 : 1;
      const lu = (x - col * halfW) / halfW;
      const i = y * w + x;
      const idx = i * 4;

      let r = 0.14, g = 0.13, b = 0.14;
      let ao = 0.9, rough = 0.50, metal = 0.80;
      let er = 0, eg = 0, eb = 0;
      let hh = 0.5, ns = 4.2;

      if (col === 0 && row === 0) {
        // TILE (0,0): Forged Blackened Dark-Iron Plate (hammered dimples, edge wear, selective dramatic volcanic fissures!)
        const dimple = fbm(lu * 24, lv * 12, 4, 11);
        const micro = fbm(lu * 72, lv * 36, 3, 29);
        const brush = vnoise(lu * 140, lv * 16, 43);
        const edgeDist = Math.min(lv, 1 - lv);
        const bevel = smoothstep(0.0, 0.075, edgeDist);
        const rimHighlight = smoothstep(0.055, 0.088, edgeDist) * (1 - smoothstep(0.088, 0.13, edgeDist));
        const groove = Math.exp(-Math.pow((edgeDist - 0.14) / 0.014, 2));
        // Selective, dramatic structural heat fissures (leaves 85% of forged iron plates crisp and dark!)
        const warpX = lu * 3.8 + (fbm(lu * 7, lv * 4, 3, 71) - 0.5) * 1.4;
        const warpY = lv * 2.2 + (fbm(lu * 7, lv * 4, 3, 83) - 0.5) * 1.2;
        const vc = voronoiCrack(warpX, warpY, 19);
        const crackZone = smoothstep(0.56, 0.84, fbm(lu * 3.4, lv * 2.2, 2, 97));
        const crack = (1 - smoothstep(0.008, 0.036, vc.edge)) * crackZone * smoothstep(0.14, 0.24, edgeDist);

        // Deep forged charcoal-iron (rich Diablo IV weight, not washed silver!)
        const steelLum = 0.12 + dimple * 0.072 + (micro - 0.5) * 0.028 + (brush - 0.5) * 0.020
          + rimHighlight * 0.11 - groove * 0.06 - crack * 0.08;
        r = steelLum * 1.05 + rimHighlight * 0.015;
        g = steelLum * 0.98;
        b = steelLum * 1.01;
        if (groove > 0.18) {
          r = lerp(r, 0.36, groove * 0.45);
          g = lerp(g, 0.25, groove * 0.45);
          b = lerp(b, 0.13, groove * 0.45);
        }
        ao = clamp(0.72 + bevel * 0.26 - groove * 0.35 - crack * 0.45, 0.22, 1.0);
        rough = clamp(0.48 + (1 - dimple) * 0.14 - rimHighlight * 0.16 + groove * 0.16 + crack * 0.22, 0.24, 0.86);
        metal = clamp(0.82 + rimHighlight * 0.10 - groove * 0.22 - crack * 0.52, 0.2, 0.94);
        hh = clamp(0.50 + dimple * 0.16 + micro * 0.05 + rimHighlight * 0.16 - groove * 0.22 - crack * 0.30, 0, 1);
        ns = 5.0;

        const [mr, mg, mb] = magmaColor(crack * 1.05);
        er = mr; eg = mg; eb = mb;

      } else if (col === 1 && row === 0) {
        // TILE (1,0): Curved Overlapping Gothic Dragon Scales + Selective Glowing Crevice Seams
        const sx = lu * 10;
        const sy = lv * 6;
        const rowIdx = Math.floor(sy);
        const fx = ((sx + (rowIdx & 1) * 0.5) % 1 + 1) % 1;
        const fy = ((sy % 1) + 1) % 1;
        const dx = (fx - 0.5) * 2.0;
        const arch = fy + dx * dx * 0.52 + Math.abs(dx) * 0.14;
        const scaleBody = smoothstep(1.06, 0.90, arch);
        const ridge = Math.exp(-Math.pow(dx / 0.20, 2)) * 0.18 * scaleBody * smoothstep(0.1, 0.8, fy);
        const rimWear = smoothstep(0.68, 0.91, arch) * scaleBody;
        const seamLine = Math.exp(-Math.pow((arch - 0.96) / 0.065, 2));
        const hammered = fbm(lu * 38, lv * 20, 3, 131);
        const wX = lu * 4.5 + (fbm(lu * 8, lv * 4, 3, 141) - 0.5) * 1.3;
        const wY = lv * 2.8 + (fbm(lu * 8, lv * 4, 3, 151) - 0.5) * 1.3;
        const vc = voronoiCrack(wX, wY, 149);
        const fissure = (1 - smoothstep(0.008, 0.036, vc.edge)) * smoothstep(0.56, 0.86, fbm(lu * 4, lv * 2.5, 2, 157));
        const seamGlow = clamp(seamLine * 0.48 * smoothstep(0.50, 0.82, fbm(lu * 6, lv * 3.5, 3, 163)) + fissure * 0.95, 0, 1);

        const baseL = 0.11 + hammered * 0.068 + ridge * 0.22 + rimWear * 0.11;
        r = baseL * 1.28 + rimWear * 0.08;
        g = baseL * 0.88;
        b = baseL * 0.90;
        ao = clamp(0.34 + scaleBody * 0.64 - fissure * 0.28, 0.20, 1.0);
        rough = clamp(0.48 + (1 - scaleBody) * 0.28 - rimWear * 0.16 + (1 - hammered) * 0.12, 0.26, 0.88);
        metal = clamp(0.78 * scaleBody + rimWear * 0.12 - fissure * 0.55, 0.15, 0.92);
        hh = clamp(0.20 + scaleBody * 0.48 + ridge * 0.24 + hammered * 0.08 - fissure * 0.26, 0, 1);
        ns = 6.2;

        const [mr, mg, mb] = magmaColor(seamGlow * 1.05);
        er = mr; eg = mg; eb = mb;

      } else if (col === 0 && row === 1) {
        // TILE (0,1): Tarnished Antique Forged Bronze & Etched Filigree
        const patina = fbm(lu * 18, lv * 10, 4, 211);
        const micro = fbm(lu * 64, lv * 32, 3, 223);
        const brush = vnoise(lu * 120, lv * 18, 229);
        const edgeD = Math.min(lv, 1 - lv);
        const bevel = smoothstep(0.02, 0.10, edgeD);
        const spine = Math.exp(-Math.pow((lv - 0.5) / 0.15, 2)) * 0.20;
        const groove = Math.exp(-Math.pow((edgeD - 0.16) / 0.018, 2));
        const tarnish = smoothstep(0.28, 0.76, patina);

        const lum = 0.34 + spine + (micro - 0.5) * 0.055 + (brush - 0.5) * 0.028 - groove * 0.14 - (1 - bevel) * 0.10;
        r = lerp(lum * 1.18, lum * 0.58, tarnish * 0.54);
        g = lerp(lum * 0.84, lum * 0.42, tarnish * 0.54);
        b = lerp(lum * 0.42, lum * 0.24, tarnish * 0.54);
        ao = clamp(0.50 + bevel * 0.38 + spine * 0.35 - groove * 0.35, 0.28, 1.0);
        rough = clamp(0.32 + tarnish * 0.28 + groove * 0.20 - spine * 0.10, 0.20, 0.76);
        metal = clamp(0.90 - tarnish * 0.16 - groove * 0.18, 0.62, 0.95);
        hh = clamp(0.42 + bevel * 0.22 + spine * 0.80 + micro * 0.08 - groove * 0.26, 0, 1);
        ns = 5.2;

        const runeGlow = groove * 0.32;
        const [mr, mg, mb] = magmaColor(runeGlow);
        er = mr * 0.45; eg = mg * 0.34; eb = mb * 0.14;

      } else if (col === 1 && row === 1) {
        // TILE (1,1): Tattered Crimson-Burgundy Woven War-Tabard Cloth (matte heavy wool + scorched ash hem!)
        const warp = Math.sin(lu * Math.PI * 190) * 0.5 + 0.5;
        const weft = Math.sin(lv * Math.PI * 95 + lu * Math.PI * 48) * 0.5 + 0.5;
        const weave = (warp * 0.55 + weft * 0.45);
        const fold = fbm(lu * 9, lv * 3.5, 4, 307);
        const grime = fbm(lu * 16, lv * 8, 3, 313);
        const trimBand = Math.exp(-Math.pow((Math.abs(lu - 0.5) - 0.38) / 0.024, 2));
        const charFactor = smoothstep(0.66, 0.98, lv + (grime - 0.5) * 0.22);
        const hemEmber = smoothstep(0.90, 0.97, lv + (grime - 0.5) * 0.14) * (1 - smoothstep(0.975, 1.0, lv)) * 0.42;

        const baseR = 0.34 + fold * 0.13 + (weave - 0.5) * 0.045;
        const baseG = 0.060 + fold * 0.024 + (weave - 0.5) * 0.012;
        const baseB = 0.075 + fold * 0.028 + (weave - 0.5) * 0.012;
        r = lerp(baseR, 0.07, charFactor * 0.88) + trimBand * 0.10;
        g = lerp(baseG, 0.045, charFactor * 0.88) + trimBand * 0.065;
        b = lerp(baseB, 0.045, charFactor * 0.88) + trimBand * 0.025;
        ao = clamp(0.58 + fold * 0.36 - charFactor * 0.26, 0.26, 1.0);
        rough = clamp(0.90 + (1 - weave) * 0.06 - trimBand * 0.10, 0.74, 0.97);
        metal = clamp(0.01 + trimBand * 0.22, 0.0, 0.28);
        hh = clamp(0.40 + fold * 0.32 + weave * 0.14 + trimBand * 0.08, 0, 1);
        ns = 3.8;

        const [mr, mg, mb] = magmaColor(hemEmber);
        er = mr; eg = mg; eb = mb;

      } else if (col === 0 && row === 2) {
        // TILE (0,2): Dark Volcanic Dragon Skull Iron-Chitin & Subtle Ribbed Horns (clean dark volcanic bone!)
        const rings = Math.sin(lv * Math.PI * 20 + fbm(lu * 8, lv * 6, 3, 401) * 2.6) * 0.5 + 0.5;
        const flutes = Math.sin(lu * Math.PI * 12) * 0.5 + 0.5;
        const stone = fbm(lu * 24, lv * 14, 4, 419);
        const micro = fbm(lu * 64, lv * 32, 3, 427);
        const wX = lu * 4.8 + (fbm(lu * 8, lv * 4, 3, 421) - 0.5) * 1.3;
        const wY = lv * 3.0 + (fbm(lu * 8, lv * 4, 3, 439) - 0.5) * 1.3;
        const vc = voronoiCrack(wX, wY, 431);
        const crack = (1 - smoothstep(0.008, 0.032, vc.edge)) * smoothstep(0.64, 0.90, fbm(lu * 4, lv * 2.5, 2, 443));

        const tipWear = smoothstep(0.35, 0.98, lv) * 0.09;
        const lum = 0.115 + rings * 0.036 + flutes * 0.028 + stone * 0.055 + (micro - 0.5) * 0.025 + tipWear - crack * 0.07;
        r = lum * 1.10;
        g = lum * 0.97;
        b = lum * 0.99;
        ao = clamp(0.48 + rings * 0.22 + stone * 0.28 - crack * 0.35, 0.22, 1.0);
        rough = clamp(0.54 - tipWear * 0.35 + (1 - rings) * 0.12 + crack * 0.22, 0.34, 0.88);
        metal = clamp(0.56 + tipWear * 0.5 - crack * 0.4, 0.18, 0.78);
        hh = clamp(0.34 + rings * 0.22 + flutes * 0.14 + stone * 0.20 - crack * 0.28, 0, 1);
        ns = 6.0;

        const [mr, mg, mb] = magmaColor(crack * 0.95);
        er = mr; eg = mg; eb = mb;

      } else if (col === 1 && row === 2) {
        // TILE (1,2): Incandescent Volcanic Core (Helm Visor Eyes, Dragon Skull Eyes, Shield Roaring Maw, Ruby Gem)
        const turb = fbm(lu * 14, lv * 8, 4, 503);
        const dx = (lu - 0.5) * 2.0;
        const dy = (lv - 0.5) * 2.0;
        const rad = Math.hypot(dx * 0.85, dy * 1.05);
        const heat = clamp(1.16 - rad * 0.88 + (turb - 0.5) * 0.34, 0, 1);
        // Dark volcanic shadow at +0..+6 Basalto -> blazing molten orange-amber core at +10..+15!
        r = 0.08 + heat * 0.18;
        g = 0.03 + heat * 0.05;
        b = 0.025 + heat * 0.02;
        ao = 0.85;
        rough = 0.35;
        metal = 0.18;
        hh = clamp(0.35 + turb * 0.35 + heat * 0.25, 0, 1);
        ns = 3.0;
        const [mr, mg, mb] = magmaColor(Math.pow(heat, 0.90) * 1.05);
        er = mr; eg = mg; eb = mb;

      } else if (col === 0 && row === 3) {
        // TILE (0,3): Forged Damascus Steel Sword Blade + Fiery Jagged Molten Core Fissure
        const distCenter = Math.abs(lv - 0.5) * 2.0;
        const edgeBevel = smoothstep(0.40, 0.86, distCenter);
        const damascus = Math.sin(lu * 44 + fbm(lu * 18, lv * 10, 4, 601) * 8.5) * 0.5 + 0.5;
        const scratch = vnoise(lu * 180, lv * 22, 613);
        const j1 = (fbm(lu * 9.5, 1.7, 4, 631) - 0.5) * 0.20;
        const j2 = (fbm(lu * 28.0, 5.3, 3, 641) - 0.5) * 0.08;
        const spineDist = Math.abs((lv - 0.5) - (j1 + j2));
        const wX = lu * 14 + (fbm(lu * 16, lv * 8, 3, 647) - 0.5) * 1.5;
        const wY = lv * 7.5 + (fbm(lu * 16, lv * 8, 3, 659) - 0.5) * 1.5;
        const vc = voronoiCrack(wX, wY, 653);
        const branchCrack = (1 - smoothstep(0.010, 0.054, vc.edge)) * (1 - smoothstep(0.14, 0.64, distCenter));
        const lengthMask = smoothstep(0.04, 0.14, lu) * (1 - smoothstep(0.89, 0.98, lu));
        const coreFissure = clamp(
          (1 - smoothstep(0.010, 0.068, spineDist)) * lengthMask + branchCrack * 0.88 * lengthMask,
          0, 1
        );

        const steelLum = lerp(0.11, 0.52, edgeBevel) + (damascus - 0.5) * 0.065 + (scratch - 0.5) * 0.040;
        r = steelLum * 0.98;
        g = steelLum * 1.00;
        b = steelLum * 1.06;
        ao = clamp(0.62 + edgeBevel * 0.38 - coreFissure * 0.32, 0.22, 1.0);
        rough = clamp(lerp(0.54, 0.22, edgeBevel) + coreFissure * 0.26, 0.18, 0.86);
        metal = clamp(lerp(0.76, 0.95, edgeBevel) - coreFissure * 0.68, 0.15, 0.97);
        hh = clamp(0.52 + edgeBevel * 0.24 + damascus * 0.06 - coreFissure * 0.38, 0, 1);
        ns = 5.6;

        const [mr, mg, mb] = magmaColor(coreFissure * 1.14);
        er = mr; eg = mg; eb = mb;

      } else {
        // TILE (1,3): Dark Aged Riveted Leather / Dark Visor Recess (top) + Interlocking Chainmail (bottom)
        if (lv < 0.5) {
          const grain = fbm(lu * 44, lv * 22, 4, 701);
          const crease = fbm(lu * 12, lv * 8, 3, 719);
          const stitch = Math.exp(-Math.pow((Math.abs(lv - 0.25) - 0.16) / 0.012, 2)) * (Math.sin(lu * 120) > 0.2 ? 1 : 0);
          r = 0.14 + grain * 0.06 + crease * 0.03 + stitch * 0.14;
          g = 0.09 + grain * 0.04 + crease * 0.02 + stitch * 0.11;
          b = 0.07 + grain * 0.03 + crease * 0.015 + stitch * 0.06;
          ao = clamp(0.64 + crease * 0.30, 0.38, 1.0);
          rough = clamp(0.72 + (1 - grain) * 0.16, 0.55, 0.90);
          metal = 0.04;
          hh = clamp(0.45 + grain * 0.22 + crease * 0.16 + stitch * 0.14, 0, 1);
          ns = 4.4;
        } else {
          const cx = lu * 36;
          const cy = (lv - 0.5) * 36;
          const rRow = Math.floor(cy);
          const rx = ((cx + (rRow & 1) * 0.5) % 1 + 1) % 1 - 0.5;
          const ry = ((cy % 1) + 1) % 1 - 0.5;
          const rad = Math.hypot(rx, ry);
          const ring = Math.exp(-Math.pow((rad - 0.34) / 0.10, 2));
          const wear = fbm(lu * 24, lv * 24, 3, 743);
          const lum = 0.05 + ring * (0.24 + wear * 0.10);
          r = lum * 1.02;
          g = lum * 1.00;
          b = lum * 1.05;
          ao = clamp(0.28 + ring * 0.68, 0.22, 1.0);
          rough = clamp(0.78 - ring * 0.34, 0.34, 0.88);
          metal = clamp(0.18 + ring * 0.70, 0.12, 0.88);
          hh = clamp(0.18 + ring * 0.72, 0, 1);
          ns = 6.5;
        }
      }

      albedo[idx]     = Math.round(clamp(r, 0, 1) * 255);
      albedo[idx + 1] = Math.round(clamp(g, 0, 1) * 255);
      albedo[idx + 2] = Math.round(clamp(b, 0, 1) * 255);
      albedo[idx + 3] = 255;

      orm[idx]     = Math.round(clamp(ao, 0, 1) * 255);
      orm[idx + 1] = Math.round(clamp(rough, 0, 1) * 255);
      orm[idx + 2] = Math.round(clamp(metal, 0, 1) * 255);
      orm[idx + 3] = 128;

      emissive[idx]     = Math.round(clamp(er, 0, 1) * 255);
      emissive[idx + 1] = Math.round(clamp(eg, 0, 1) * 255);
      emissive[idx + 2] = Math.round(clamp(eb, 0, 1) * 255);
      emissive[idx + 3] = 255;

      height[i] = hh;
      nStr[i] = ns;
    }
  }

  const normal = bakeNormalAndRelief(height, w, h, nStr, orm);
  return { albedo, normal, orm, emissive, width: w, height: h };
}

// ============================================================================
// ATLAS B: CENIZA VIVA ORGANIC SKELETAL DRAGON WINGS (1024x1024)
//   v in [0.00..0.24]: Matte-satin dark charred obsidian dragon wing-bones (NO chrome pipes!)
//   v in [0.26..1.00]: Veined organic charred-charcoal to glowing fiery orange-amber membrane!
// ============================================================================
export function generateWingAtlas(size = 1024) {
  const w = size, h = size;
  const albedo = new Uint8Array(w * h * 4);
  const orm = new Uint8Array(w * h * 4);
  const emissive = new Uint8Array(w * h * 4);
  const height = new Float32Array(w * h);
  const nStr = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x++) {
      const u = x / (w - 1);
      const i = y * w + x;
      const idx = i * 4;

      let r = 0.11, g = 0.095, b = 0.10, a = 1.0;
      let ao = 0.85, rough = 0.68, metal = 0.22;
      let er = 0, eg = 0, eb = 0;
      let hh = 0.5, ns = 5.0;

      if (v < 0.25) {
        // Matte-satin dark charred obsidian dragon wing-bones (organic gnarled bone, NOT shiny steel!)
        const lv = v / 0.25;
        const flute = Math.sin(u * Math.PI * 14 + fbm(u * 10, lv * 6, 3, 811) * 2.8) * 0.5 + 0.5;
        const ring = Math.sin(lv * Math.PI * 10) * 0.5 + 0.5;
        const grain = fbm(u * 28, lv * 14, 4, 823);
        const wX = u * 8.5 + (fbm(u * 14, lv * 6, 3, 827) - 0.5) * 1.6;
        const wY = lv * 3.5 + (fbm(u * 14, lv * 6, 3, 839) - 0.5) * 1.4;
        const vc = voronoiCrack(wX, wY, 829);
        const crack = (1 - smoothstep(0.008, 0.040, vc.edge)) * smoothstep(0.50, 0.84, fbm(u * 6, lv * 3, 2, 853));

        const lum = 0.095 + flute * 0.042 + ring * 0.022 + grain * 0.055;
        r = lum * 1.12;
        g = lum * 0.94;
        b = lum * 0.96;
        ao = clamp(0.48 + flute * 0.30 + grain * 0.22 - crack * 0.35, 0.24, 1.0);
        rough = clamp(0.66 - flute * 0.10 + crack * 0.20, 0.44, 0.90);
        metal = clamp(0.24 + flute * 0.10 - crack * 0.20, 0.06, 0.38);
        hh = clamp(0.36 + flute * 0.26 + ring * 0.12 + grain * 0.18 - crack * 0.25, 0, 1);
        ns = 5.6;

        const [mr, mg, mb] = magmaColor(crack * 0.78);
        er = mr; eg = mg; eb = mb;
      } else {
        // Organic veined leathery dragon membrane: smoky dark charcoal root -> glowing fiery burnt-orange trailing edge!
        const mv = clamp((v - 0.25) / 0.75, 0, 1);
        const warpU = u * 8.5 + (fbm(u * 6, mv * 6, 3, 907) - 0.5) * 1.3;
        const warpV = mv * 6.5 + (fbm(u * 6, mv * 6, 3, 919) - 0.5) * 1.1;
        const v1 = voronoiCrack(warpU, warpV, 937);
        const v2 = voronoiCrack(warpU * 2.3 + 4.1, warpV * 2.3, 947);
        const veinMain = 1 - smoothstep(0.02, 0.115, v1.edge);
        const veinFine = 1 - smoothstep(0.015, 0.09, v2.edge);
        const leather = fbm(u * 28, mv * 28, 4, 953);

        const thinCell = clamp(1.0 - veinMain * 0.90 - veinFine * 0.44, 0.05, 1.0);
        const heatGrad = smoothstep(0.28, 0.95, mv + (leather - 0.5) * 0.22);
        // Deep backlit molten crimson-orange (stays fiery volcanic orange, never clips pale cream!)
        const fireAmt = clamp(heatGrad * thinCell * 0.72 + smoothstep(0.82, 0.99, mv) * thinCell * 0.14, 0, 0.78);

        const darkR = 0.09 + leather * 0.045 + heatGrad * 0.28 * thinCell;
        const darkG = 0.045 + leather * 0.018 + Math.pow(heatGrad, 2.1) * 0.085 * thinCell;
        const darkB = 0.045 + leather * 0.018 + Math.pow(heatGrad, 3.0) * 0.020 * thinCell;
        r = lerp(darkR, 0.065, veinMain * 0.85);
        g = lerp(darkG, 0.040, veinMain * 0.88);
        b = lerp(darkB, 0.040, veinMain * 0.88);

        ao = clamp(0.60 + (1 - veinMain) * 0.34, 0.32, 1.0);
        rough = clamp(0.82 - heatGrad * 0.12 + veinMain * 0.10 + (1 - leather) * 0.06, 0.56, 0.94);
        metal = 0.04;
        hh = clamp(0.38 + veinMain * 0.38 + veinFine * 0.15 + leather * 0.10, 0, 1);
        ns = 5.4;

        const [mr, mg, mb] = magmaColor(fireAmt);
        er = mr; eg = mg; eb = mb;
      }

      albedo[idx]     = Math.round(clamp(r, 0, 1) * 255);
      albedo[idx + 1] = Math.round(clamp(g, 0, 1) * 255);
      albedo[idx + 2] = Math.round(clamp(b, 0, 1) * 255);
      albedo[idx + 3] = Math.round(clamp(a, 0, 1) * 255);

      orm[idx]     = Math.round(clamp(ao, 0, 1) * 255);
      orm[idx + 1] = Math.round(clamp(rough, 0, 1) * 255);
      orm[idx + 2] = Math.round(clamp(metal, 0, 1) * 255);
      orm[idx + 3] = 128;

      emissive[idx]     = Math.round(clamp(er, 0, 1) * 255);
      emissive[idx + 1] = Math.round(clamp(eg, 0, 1) * 255);
      emissive[idx + 2] = Math.round(clamp(eb, 0, 1) * 255);
      emissive[idx + 3] = 255;

      height[i] = hh;
      nStr[i] = ns;
    }
  }

  const normal = bakeNormalAndRelief(height, w, h, nStr, orm);
  return { albedo, normal, orm, emissive, width: w, height: h };
}

export function encodePngRGB(rgba, width, height) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB (no alpha channel)
  const stride = width * 3;
  const rowBytes = stride + 1;
  const raw = Buffer.allocUnsafe(rowBytes * height);
  for (let y = 0; y < height; y++) {
    const dstOff = y * rowBytes;
    const srcOff = y * width * 4;
    raw[dstOff] = 1; // PNG Sub filter
    for (let x = 0; x < width; x++) {
      for (let c = 0; c < 3; c++) {
        const cur = rgba[srcOff + x * 4 + c];
        const prev = x > 0 ? rgba[srcOff + (x - 1) * 4 + c] : 0;
        raw[dstOff + 1 + x * 3 + c] = (cur - prev) & 0xff;
      }
    }
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

import { execFileSync } from 'node:child_process';

function encodeJpegOrPng(rgba, width, height, quality = 90) {
  const pngBuf = encodePngRGB(rgba, width, height);
  try {
    const py = 'import sys,io; from PIL import Image; im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB"); out=io.BytesIO(); im.save(out,"JPEG",quality=int(sys.argv[1]),optimize=True); sys.stdout.buffer.write(out.getvalue())';
    const jpg = execFileSync('python3', ['-c', py, String(quality)], { input: pngBuf, maxBuffer: 8 * 1024 * 1024 });
    if (jpg.length > 100 && jpg.length < pngBuf.length) return { buf: jpg, mime: 'image/jpeg' };
  } catch {
    // Fallback cleanly to lossless RGB PNG if Pillow is absent
  }
  return { buf: pngBuf, mime: 'image/png' };
}

export function generateCenizaAtlasBuffers(size = 512) {
  const armor = generateArmorAtlas(size);
  const wing = generateWingAtlas(size);
  const aAlb = encodeJpegOrPng(armor.albedo, armor.width, armor.height, 90);
  const aEmi = encodeJpegOrPng(armor.emissive, armor.width, armor.height, 90);
  const wAlb = encodeJpegOrPng(wing.albedo, wing.width, wing.height, 90);
  const wEmi = encodeJpegOrPng(wing.emissive, wing.width, wing.height, 90);
  return {
    armorAlbedo:   aAlb.buf, armorAlbedoMime:   aAlb.mime,
    armorNormal:   encodePngRGB(armor.normal, armor.width, armor.height), armorNormalMime: 'image/png',
    armorOrm:      encodePngRGBA(armor.orm, armor.width, armor.height),   armorOrmMime:    'image/png',
    armorEmissive: aEmi.buf, armorEmissiveMime: aEmi.mime,
    wingAlbedo:    wAlb.buf, wingAlbedoMime:    wAlb.mime,
    wingNormal:    encodePngRGB(wing.normal, wing.width, wing.height),    wingNormalMime:  'image/png',
    wingOrm:       encodePngRGBA(wing.orm, wing.width, wing.height),      wingOrmMime:     'image/png',
    wingEmissive:  wEmi.buf, wingEmissiveMime:  wEmi.mime
  };
}

export function writeCenizaTextures(outDir, size = 1024) {
  fs.mkdirSync(outDir, { recursive: true });
  const t0 = Date.now();
  const files = generateCenizaAtlasBuffers(size);
  for (const k of ['armorAlbedo', 'armorNormal', 'armorOrm', 'armorEmissive', 'wingAlbedo', 'wingNormal', 'wingOrm', 'wingEmissive']) {
    const ext = files[`${k}Mime`] === 'image/jpeg' ? 'jpg' : 'png';
    fs.writeFileSync(path.join(outDir, `ceniza_${k}.${ext}`), files[k]);
  }
  const ms = Date.now() - t0;
  return { files, ms };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const outDir = process.argv[2] || path.join(os.tmpdir(), 'ceniza_tex');
  const sz = Number(process.argv[3]) || 512;
  const { files, ms } = writeCenizaTextures(outDir, sz);
  console.log(`Generated 8 Ceniza Viva ${sz}x${sz} PBR maps in ${ms}ms:`);
  for (const k of ['armorAlbedo', 'armorNormal', 'armorOrm', 'armorEmissive', 'wingAlbedo', 'wingNormal', 'wingOrm', 'wingEmissive']) {
    console.log(`  ceniza_${k} [${files[`${k}Mime`]}] (${(files[k].length / 1024).toFixed(1)} KB)`);
  }
}
