#!/usr/bin/env node
// Generates seamless 1024x1024 4x4 PBR Surface & Normal Atlases for Plan Gráfico D (Líneas II–V: all 1,018 GLBs)
// Output:
//   assets/textures/world/arch-surfaces-v1.webp (R=microHeight/albedo, G=roughnessDelta, B=cavityAO)
//   assets/textures/world/arch-normals-v1.webp  (RGB=tangent-space normal map, seamless per 256x256 tile)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'assets/textures/world');
fs.mkdirSync(OUT_DIR, { recursive: true });

const TILE = 256;
const GRID = 4;
const SIZE = TILE * GRID;

function clamp(v, lo = 0, hi = 1) { return v < lo ? lo : v > hi ? hi : v; }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Fast deterministic tileable integer hash
function hash2(ix, iy, seed = 0) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// Periodic value noise with exact wrapping at period (px, py)
function pNoise(u, v, px, py, seed = 0) {
  const x = u * px, y = v * py;
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ax = ((x0 % px) + px) % px, bx = (ax + 1) % px;
  const ay = ((y0 % py) + py) % py, by = (ay + 1) % py;
  const n00 = hash2(ax, ay, seed), n10 = hash2(bx, ay, seed);
  const n01 = hash2(ax, by, seed), n11 = hash2(bx, by, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function pFbm(u, v, px, py, octaves = 4, seed = 0) {
  let sum = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += pNoise(u, v, px << o, py << o, seed + o * 31) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

// Periodic Worley cellular distance (f1, f2-f1 edge distance)
function pWorley(u, v, px, py, seed = 0) {
  const x = u * px, y = v * py;
  const cx = Math.floor(x), cy = Math.floor(y);
  let f1 = 99, f2 = 99, cellId = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const gx = cx + dx, gy = cy + dy;
      const wx = ((gx % px) + px) % px;
      const wy = ((gy % py) + py) % py;
      const ox = gx + 0.15 + 0.70 * hash2(wx, wy, seed);
      const oy = gy + 0.15 + 0.70 * hash2(wx, wy, seed + 17);
      const d = Math.hypot(x - ox, y - oy);
      if (d < f1) { f2 = f1; f1 = d; cellId = hash2(wx, wy, seed + 53); }
      else if (d < f2) { f2 = d; }
    }
  }
  return { f1, edge: f2 - f1, cellId };
}

// 16 seamless PBR tile generators: returns { h (0..1), roughDelta (0..1, 0.5=neutral), ao (0..1) }
const TILES = [
  // Row 0: Core Medieval Architecture (Lorencia Plaza, Tavern, Forge, Fountain)
  // (0,0) stone — Medieval dressed ashlar stone blocks & mortar
  (u, v) => {
    const rows = 4, cols = 2;
    const ry = Math.floor(v * rows);
    const shift = (ry & 1) * 0.5;
    const bu = (u * cols + shift) % 1;
    const bv = (v * rows) % 1;
    const warp = (pFbm(u, v, 8, 8, 3, 11) - 0.5) * 0.045;
    const edgeU = Math.min(bu, 1 - bu) + warp;
    const edgeV = Math.min(bv, 1 - bv) + warp;
    const mortar = smoothstep(0.015, 0.065, Math.min(edgeU * 1.4, edgeV));
    const grain = pFbm(u, v, 16, 16, 4, 23);
    const pits = pWorley(u, v, 14, 14, 37).f1;
    const blockVar = hash2(Math.floor(u * cols + shift) % cols, ry, 7) * 0.14;
    const h = clamp(mortar * (0.58 + (grain - 0.5) * 0.34 - smoothstep(0.18, 0.02, pits) * 0.18 + blockVar) + (1 - mortar) * 0.14);
    const ao = clamp(0.32 + 0.68 * mortar * (0.82 + 0.18 * grain));
    const rough = clamp(0.54 + (1 - mortar) * 0.25 + (0.5 - grain) * 0.24);
    return { h, rough, ao, nStr: 2.8 };
  },
  // (1,0) wood — Aged oak planks, knots & longitudinal fibers
  (u, v) => {
    const planks = 4;
    const pid = Math.floor(u * planks);
    const pu = (u * planks) % 1;
    const seam = smoothstep(0.012, 0.048, Math.min(pu, 1 - pu));
    const fiber = pFbm(u, v, 32, 6, 4, 101);
    const fine = pNoise(u, v, 64, 10, 107);
    const ring = 0.5 + 0.5 * Math.sin((u * 26 + pFbm(u, v, 6, 4, 3, 113) * 4.2) * Math.PI * 2);
    const h = clamp(seam * (0.46 + fiber * 0.28 + fine * 0.14 + ring * 0.10 + hash2(pid, 1, 9) * 0.08) + (1 - seam) * 0.10);
    const ao = clamp(0.35 + 0.65 * seam * (0.84 + 0.16 * fiber));
    const rough = clamp(0.48 + (1 - seam) * 0.28 + (0.5 - ring) * 0.20);
    return { h, rough, ao, nStr: 2.3 };
  },
  // (2,0) iron — Hand-forged hammered iron & brushed dark steel
  (u, v) => {
    const w = pWorley(u, v, 10, 10, 201);
    const dimple = smoothstep(0.0, 0.65, w.f1);
    const brush = pFbm(u, v, 8, 40, 3, 211);
    const micro = pNoise(u, v, 48, 48, 223);
    const h = clamp(0.42 + dimple * 0.34 + (brush - 0.5) * 0.18 + (micro - 0.5) * 0.10);
    const ao = clamp(0.65 + 0.35 * dimple);
    const rough = clamp(0.42 + (1 - dimple) * 0.24 + (0.5 - brush) * 0.22);
    return { h, rough, ao, nStr: 2.4 };
  },
  // (3,0) bronze — Cast antique bronze & sculpted dragon monument patina (brushed metallic grain, no stone grid)
  (u, v) => {
    const pat = pFbm(u, v, 8, 8, 4, 307);
    const cast = pFbm(u, v, 24, 24, 3, 311);
    const brush = pFbm(u, v, 6, 36, 3, 317);
    const pit = smoothstep(0.14, 0.03, pWorley(u, v, 18, 18, 331).f1);
    const h = clamp(0.48 + (pat - 0.5) * 0.28 + (brush - 0.5) * 0.16 + (cast - 0.5) * 0.12 - pit * 0.14);
    const ao = clamp(0.68 + 0.32 * pat - pit * 0.20);
    const rough = clamp(0.36 + (0.5 - pat) * 0.28 + pit * 0.24);
    return { h, rough, ao, nStr: 2.0 };
  },

  // Row 1: Biomes (Tarkan, Devias, Noria/Elbeland, Dungeon/Kalima/Blood Castle)
  // (0,1) sandstone — Tarkan stratified desert rock (dominant horizontal sedimentary strata)
  (u, v) => {
    const warp = pFbm(u, v, 4, 6, 3, 401) * 1.9;
    const strata = 0.5 + 0.5 * Math.sin((v * 11 + warp) * Math.PI * 2);
    const subStrata = 0.5 + 0.5 * Math.sin((v * 27 - warp * 1.4) * Math.PI * 2);
    const erosion = pFbm(u, v, 10, 26, 4, 409);
    const crack = smoothstep(0.012, 0.055, pWorley(u, v, 4, 8, 419).edge);
    const h = clamp((0.35 + 0.65 * crack) * (0.28 + strata * 0.36 + subStrata * 0.14 + erosion * 0.24));
    const ao = clamp(0.48 + 0.52 * crack * (0.72 + 0.28 * strata));
    const rough = clamp(0.56 + (1 - crack) * 0.20 + (0.5 - strata) * 0.20);
    return { h, rough, ao, nStr: 2.9 };
  },
  // (1,1) ice — Devias faceted glacier ice & frost fractures
  (u, v) => {
    const w = pWorley(u, v, 7, 7, 503);
    const facet = clamp(0.28 + w.cellId * 0.48 + (1 - w.f1) * 0.24);
    const fracture = smoothstep(0.012, 0.065, w.edge);
    const frost = pFbm(u, v, 24, 24, 3, 509);
    const h = clamp(fracture * facet + (1 - fracture) * 0.18 + (frost - 0.5) * 0.10);
    const ao = clamp(0.58 + 0.42 * fracture);
    const rough = clamp(0.30 + (1 - fracture) * 0.44 + (frost - 0.5) * 0.24);
    return { h, rough, ao, nStr: 2.9 };
  },
  // (2,1) bark — Ancient mossy tree bark with deep vertical ridges
  (u, v) => {
    const ridge = pFbm(u, v, 22, 5, 4, 601);
    const crack = smoothstep(0.02, 0.16, pWorley(u, v, 14, 4, 607).edge);
    const moss = pFbm(u, v, 12, 12, 3, 613);
    const h = clamp(crack * (0.32 + ridge * 0.52 + moss * 0.14) + (1 - crack) * 0.08);
    const ao = clamp(0.28 + 0.72 * crack * (0.7 + 0.3 * ridge));
    const rough = clamp(0.58 + (1 - crack) * 0.26 + (0.5 - ridge) * 0.16);
    return { h, rough, ao, nStr: 3.3 };
  },
  // (3,1) brick — Damp crypt / dungeon / Blood Castle stone bricks
  (u, v) => {
    const rows = 8, cols = 4;
    const ry = Math.floor(v * rows);
    const shift = (ry & 1) * 0.5;
    const bu = (u * cols + shift) % 1;
    const bv = (v * rows) % 1;
    const warp = (pFbm(u, v, 10, 10, 3, 701) - 0.5) * 0.06;
    const mortar = smoothstep(0.02, 0.09, Math.min(Math.min(bu, 1 - bu) * 1.6 + warp, Math.min(bv, 1 - bv) + warp));
    const grit = pFbm(u, v, 20, 20, 4, 709);
    const damp = pFbm(u, v, 6, 6, 2, 719);
    const h = clamp(mortar * (0.52 + (grit - 0.5) * 0.36 + hash2(Math.floor(u * cols + shift) % cols, ry, 727) * 0.16) + (1 - mortar) * 0.12);
    const ao = clamp(0.30 + 0.70 * mortar);
    const rough = clamp(0.52 + (1 - mortar) * 0.24 - smoothstep(0.55, 0.85, damp) * 0.28);
    return { h, rough, ao, nStr: 3.0 };
  },

  // Row 2: Exotic Biomes & Props (Lost Tower, Atlans/Icarus, Foliage, Tavern Ceramics/Glass)
  // (0,2) volcanic — Lost Tower fractured basalt crust
  (u, v) => {
    const w = pWorley(u, v, 8, 8, 809);
    const plate = smoothstep(0.03, 0.14, w.edge);
    const roughRock = pFbm(u, v, 24, 24, 4, 811);
    const pores = smoothstep(0.18, 0.04, pWorley(u, v, 22, 22, 821).f1);
    const h = clamp(plate * (0.48 + roughRock * 0.38 - pores * 0.22) + (1 - plate) * 0.10);
    const ao = clamp(0.28 + 0.72 * plate * (1 - pores * 0.35));
    const rough = clamp(0.58 + (1 - plate) * 0.20 + pores * 0.18);
    return { h, rough, ao, nStr: 3.2 };
  },
  // (1,2) marble — Atlans / Icarus carved ancient marble & coral relief
  (u, v) => {
    const vein = Math.abs(Math.sin((u * 5 + v * 3 + pFbm(u, v, 6, 6, 4, 907) * 2.6) * Math.PI));
    const veinMask = smoothstep(0.06, 0.24, vein);
    const chisel = pFbm(u, v, 28, 28, 3, 911);
    const h = clamp(0.44 + veinMask * 0.32 + (chisel - 0.5) * 0.18);
    const ao = clamp(0.62 + 0.38 * veinMask);
    const rough = clamp(0.38 + (1 - veinMask) * 0.26 + (0.5 - chisel) * 0.16);
    return { h, rough, ao, nStr: 2.0 };
  },
  // (2,2) foliage — Botanical leaf veins & organic micro-texture
  (u, v) => {
    const spine = Math.abs((u * 2) % 1 - 0.5);
    const ribs = 0.5 + 0.5 * Math.sin((v * 14 + spine * 12) * Math.PI * 2);
    const org = pFbm(u, v, 16, 16, 3, 1009);
    const h = clamp(0.38 + (1 - smoothstep(0.0, 0.08, spine)) * 0.26 + ribs * 0.18 + (org - 0.5) * 0.22);
    const ao = clamp(0.65 + 0.35 * (0.5 + 0.5 * ribs));
    const rough = clamp(0.46 + (0.5 - ribs) * 0.18 + (0.5 - org) * 0.16);
    return { h, rough, ao, nStr: 1.9 };
  },
  // (3,2) ceramic — Tavern mugs, bottles, jars & glazed tiles
  (u, v) => {
    const wheel = 0.5 + 0.5 * Math.sin(v * 38 * Math.PI * 2);
    const glaze = pFbm(u, v, 12, 12, 3, 1103);
    const speck = pNoise(u, v, 48, 48, 1109);
    const h = clamp(0.46 + wheel * 0.18 + (glaze - 0.5) * 0.20 + (speck - 0.5) * 0.10);
    const ao = clamp(0.78 + 0.22 * wheel);
    const rough = clamp(0.34 + (0.5 - glaze) * 0.26 + (0.5 - wheel) * 0.10);
    return { h, rough, ao, nStr: 1.5 };
  },

  // Row 3: Creatures, Bosses & NPC Organic Surfaces (Líneas III & V)
  // (0,3) scales — Overlapping dragon / reptile diamond scales
  (u, v) => {
    const nx = 8, ny = 8;
    const row = Math.floor(v * ny);
    const su = (u * nx + (row & 1) * 0.5) % 1;
    const sv = (v * ny) % 1;
    const dx = (su - 0.5) * 2;
    const dy = sv;
    const d = Math.hypot(dx * 0.92, dy * 1.05);
    const scaleBody = 1 - smoothstep(0.68, 0.98, d);
    const keel = Math.exp(-dx * dx * 18) * (1 - dy * 0.65) * 0.24;
    const bump = pFbm(u, v, 24, 24, 3, 1201);
    const h = clamp(scaleBody * (0.48 + (1 - d * 0.55) * 0.30 + keel + (bump - 0.5) * 0.14) + (1 - scaleBody) * 0.12);
    const ao = clamp(0.34 + 0.66 * scaleBody);
    const rough = clamp(0.44 + (1 - scaleBody) * 0.30 + (0.5 - bump) * 0.16);
    return { h, rough, ao, nStr: 3.1 };
  },
  // (1,3) bone — Weathered skeleton bone & carved skulls (longitudinal fibrous osteons + fine marrow pores)
  (u, v) => {
    const stria = pFbm(u, v, 36, 6, 4, 1301);
    const fine = pNoise(u, v, 64, 12, 1303);
    const crack = smoothstep(0.008, 0.032, pWorley(u, v, 5, 9, 1307).edge);
    const pore = smoothstep(0.14, 0.03, pWorley(u, v, 26, 26, 1319).f1);
    const h = clamp((0.55 + 0.45 * crack) * (0.46 + (stria - 0.5) * 0.34 + (fine - 0.5) * 0.14 - pore * 0.16));
    const ao = clamp(0.56 + 0.44 * crack * (1 - pore * 0.24));
    const rough = clamp(0.50 + (1 - crack) * 0.22 + pore * 0.18);
    return { h, rough, ao, nStr: 2.3 };
  },
  // (2,3) chitin — Demon carapace & boss heavy dark plate
  (u, v) => {
    const w = pWorley(u, v, 9, 6, 1409);
    const ridge = smoothstep(0.025, 0.15, w.edge);
    const grain = pFbm(u, v, 28, 28, 3, 1423);
    const seg = 0.5 + 0.5 * Math.sin(v * 6 * Math.PI * 2);
    const h = clamp(ridge * (0.42 + (1 - w.f1) * 0.28 + seg * 0.18 + (grain - 0.5) * 0.16) + (1 - ridge) * 0.12);
    const ao = clamp(0.36 + 0.64 * ridge);
    const rough = clamp(0.38 + (1 - ridge) * 0.30 + (0.5 - seg) * 0.18);
    return { h, rough, ao, nStr: 2.9 };
  },
  // (3,3) fur — Beast fur strands & heavy woven NPC/banner cloth
  (u, v) => {
    const strand1 = pFbm(u, v, 44, 8, 3, 1511);
    const strand2 = pFbm(u + 0.015 * Math.sin(v * 18), v, 28, 6, 3, 1523);
    const tuft = pFbm(u, v, 10, 10, 3, 1531);
    const h = clamp(0.28 + strand1 * 0.34 + strand2 * 0.24 + tuft * 0.16);
    const ao = clamp(0.44 + 0.56 * (0.5 * strand1 + 0.5 * tuft));
    const rough = clamp(0.58 + (0.5 - strand1) * 0.24);
    return { h, rough, ao, nStr: 2.6 };
  }
];

const surfRgba = Buffer.alloc(SIZE * SIZE * 4);
const normRgba = Buffer.alloc(SIZE * SIZE * 4);
const tileH = new Float32Array(TILE * TILE);

for (let t = 0; t < TILES.length; t++) {
  const gx = t % GRID;
  const gy = Math.floor(t / GRID);
  const fn = TILES[t];
  let nStr = 2.4;

  for (let y = 0; y < TILE; y++) {
    const v = y / TILE;
    for (let x = 0; x < TILE; x++) {
      const u = x / TILE;
      const sample = fn(u, v);
      nStr = sample.nStr;
      tileH[y * TILE + x] = sample.h;

      const ox = gx * TILE + x;
      const oy = gy * TILE + y;
      const idx = (oy * SIZE + ox) * 4;
      surfRgba[idx]     = Math.round(clamp(sample.h) * 255);
      surfRgba[idx + 1] = Math.round(clamp(sample.rough) * 255);
      surfRgba[idx + 2] = Math.round(clamp(sample.ao) * 255);
      surfRgba[idx + 3] = 255;
    }
  }

  // Compute seamless per-tile tangent-space Sobel normal map (periodic within the 256x256 tile!)
  const at = (x, y) => tileH[(((y % TILE) + TILE) % TILE) * TILE + (((x % TILE) + TILE) % TILE)];
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) -
                 (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) -
                 (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      let nx = -dx * 0.125 * nStr;
      let ny = -dy * 0.125 * nStr;
      let nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const ox = gx * TILE + x;
      const oy = gy * TILE + y;
      const idx = (oy * SIZE + ox) * 4;
      normRgba[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      normRgba[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normRgba[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normRgba[idx + 3] = 255;
    }
  }
}

const tmpSurf = path.join(OUT_DIR, '.tmp_surf.raw');
const tmpNorm = path.join(OUT_DIR, '.tmp_norm.raw');
fs.writeFileSync(tmpSurf, surfRgba);
fs.writeFileSync(tmpNorm, normRgba);

const outSurf = path.join(OUT_DIR, 'arch-surfaces-v1.webp');
const outNorm = path.join(OUT_DIR, 'arch-normals-v1.webp');

execFileSync('python3', ['-c', `
from PIL import Image
import sys
sz = ${SIZE}
for raw_path, out_path, q in [
    (${JSON.stringify(tmpSurf)}, ${JSON.stringify(outSurf)}, 86),
    (${JSON.stringify(tmpNorm)}, ${JSON.stringify(outNorm)}, 88),
]:
    with open(raw_path, 'rb') as f:
        data = f.read()
    im = Image.frombytes('RGBA', (sz, sz), data).convert('RGB')
    im.save(out_path, 'WEBP', quality=q, method=6)
`], { stdio: 'inherit' });

fs.unlinkSync(tmpSurf);
fs.unlinkSync(tmpNorm);
console.log('Generated:', path.relative(ROOT, outSurf), (fs.statSync(outSurf).size / 1024).toFixed(1), 'KB');
console.log('Generated:', path.relative(ROOT, outNorm), (fs.statSync(outNorm).size / 1024).toFixed(1), 'KB');
