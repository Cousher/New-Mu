#!/usr/bin/env node
// Plan Gráfico D — Línea IV: Bespoke High-Detail Option D Binary GLB Generator (assets/models/mu/d/*.glb)
// Uses @gltf-transform/core to craft true sculpted PBR GLB variants for the 6 physical world drops & Armería inspection:
//   drop_bless_d.glb, drop_soul_d.glb, drop_life_d.glb, drop_chaos_d.glb, drop_zen_d.glb, drop_box_d.glb
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'assets/models/mu/d');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Minimal pure-JS mesh builder producing clean flat/smooth normals & UVs
function createBuilder() {
  const pos = [], norm = [], uv = [], idx = [];
  let vOff = 0;

  function addTri(a, b, c, flat = true, uva = [0, 0], uvb = [1, 0], uvc = [0.5, 1]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const nA = flat ? [nx, ny, nz] : normalize(a);
    const nB = flat ? [nx, ny, nz] : normalize(b);
    const nC = flat ? [nx, ny, nz] : normalize(c);
    pos.push(...a, ...b, ...c);
    norm.push(...nA, ...nB, ...nC);
    uv.push(...uva, ...uvb, ...uvc);
    idx.push(vOff, vOff + 1, vOff + 2);
    vOff += 3;
  }

  function addQuad(a, b, c, d, flat = true) {
    addTri(a, b, c, flat, [0, 0], [1, 0], [1, 1]);
    addTri(a, c, d, flat, [0, 0], [1, 1], [0, 1]);
  }

  function addBox(cx, cy, cz, sx, sy, sz, rotY = 0, rotX = 0, rotZ = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const corners = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy,  hz], [hx, -hy,  hz], [hx, hy,  hz], [-hx, hy,  hz]
    ].map(p => translate(rotXYZ(p, rotX, rotY, rotZ), cx, cy, cz));
    const faces = [
      [4, 5, 6, 7], [1, 0, 3, 2], [0, 4, 7, 3],
      [5, 1, 2, 6], [3, 7, 6, 2], [0, 1, 5, 4]
    ];
    for (const [i0, i1, i2, i3] of faces) addQuad(corners[i0], corners[i1], corners[i2], corners[i3], true);
  }

  function addLathe(profile, segs = 12, { flat = true, twist = 0, offset = [0, 0, 0], rot = [0, 0, 0] } = {}) {
    const rings = [];
    for (let r = 0; r < profile.length; r++) {
      const [rad, y] = profile[r];
      const ring = [];
      for (let s = 0; s < segs; s++) {
        const ang = (s / segs) * Math.PI * 2 + twist * (r / Math.max(1, profile.length - 1));
        const p = translate(rotXYZ([Math.cos(ang) * rad, y, Math.sin(ang) * rad], rot[0], rot[1], rot[2]), offset[0], offset[1], offset[2]);
        ring.push(p);
      }
      rings.push(ring);
    }
    for (let r = 0; r < rings.length - 1; r++) {
      const aR = rings[r], bR = rings[r + 1];
      for (let s = 0; s < segs; s++) {
        const s2 = (s + 1) % segs;
        if (profile[r][0] < 1e-5) addTri(aR[s], bR[s2], bR[s], flat);
        else if (profile[r + 1][0] < 1e-5) addTri(aR[s], aR[s2], bR[s], flat);
        else addQuad(aR[s], aR[s2], bR[s2], bR[s], flat);
      }
    }
  }

  function addTorus(R, r, segU = 24, segV = 10, { offset = [0, 0, 0], rot = [0, 0, 0] } = {}) {
    const grid = [];
    for (let i = 0; i < segU; i++) {
      const u = (i / segU) * Math.PI * 2;
      const cu = Math.cos(u), su = Math.sin(u);
      const ring = [];
      for (let j = 0; j < segV; j++) {
        const v = (j / segV) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        const x = (R + r * cv) * cu;
        const y = r * sv;
        const z = (R + r * cv) * su;
        ring.push(translate(rotXYZ([x, y, z], rot[0], rot[1], rot[2]), offset[0], offset[1], offset[2]));
      }
      grid.push(ring);
    }
    for (let i = 0; i < segU; i++) {
      const i2 = (i + 1) % segU;
      for (let j = 0; j < segV; j++) {
        const j2 = (j + 1) % segV;
        addQuad(grid[i][j], grid[i2][j], grid[i2][j2], grid[i][j2], true);
      }
    }
  }

  return { pos, norm, uv, idx, addTri, addQuad, addBox, addLathe, addTorus };
}

function normalize(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function rotXYZ(p, rx, ry, rz) {
  let [x, y, z] = p;
  if (rx) { const c = Math.cos(rx), s = Math.sin(rx); [y, z] = [y * c - z * s, y * s + z * c]; }
  if (ry) { const c = Math.cos(ry), s = Math.sin(ry); [x, z] = [x * c + z * s, -x * s + z * c]; }
  if (rz) { const c = Math.cos(rz), s = Math.sin(rz); [x, y] = [x * c - y * s, x * s + y * c]; }
  return [x, y, z];
}
function translate(p, tx, ty, tz) { return [p[0] + tx, p[1] + ty, p[2] + tz]; }

async function writeGlb(filename, parts) {
  const doc = new Document();
  const buf = doc.createBuffer('main');
  const scene = doc.createScene('Scene');
  const root = doc.createNode(filename.replace(/\.glb$/, ''));
  scene.addChild(root);

  for (const part of parts) {
    const mat = doc.createMaterial(part.matName)
      .setBaseColorFactor(part.color)
      .setMetallicFactor(part.metal)
      .setRoughnessFactor(part.rough)
      .setDoubleSided(false);
    if (part.emissive) mat.setEmissiveFactor(part.emissive);

    const prim = doc.createPrimitive()
      .setMaterial(mat)
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(part.geo.idx)).setBuffer(buf))
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(part.geo.pos)).setBuffer(buf))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(part.geo.norm)).setBuffer(buf))
      .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(part.geo.uv)).setBuffer(buf));

    const mesh = doc.createMesh(part.name).addPrimitive(prim);
    const node = doc.createNode(part.name).setMesh(mesh);
    root.addChild(node);
  }

  const io = new NodeIO();
  const outPath = path.join(OUT_DIR, filename);
  await io.write(outPath, doc);
  return { file: filename, bytes: fs.statSync(outPath).size, tris: parts.reduce((s, p) => s + p.geo.idx.length / 3, 0) };
}

// 1. drop_bless_d.glb — Royal Sapphire Brilliant-Cut Jewel + Antique Gold Claw Crown
function buildBless() {
  const gem = createBuilder();
  gem.addLathe([[0, -0.46], [0.24, -0.22], [0.36, 0.0], [0.30, 0.22], [0.16, 0.38], [0, 0.44]], 10, { flat: true });
  const gold = createBuilder();
  gold.addTorus(0.37, 0.032, 20, 8, { offset: [0, 0.0, 0] });
  gold.addTorus(0.24, 0.024, 16, 8, { offset: [0, -0.23, 0] });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    gold.addBox(Math.cos(a) * 0.34, 0.04, Math.sin(a) * 0.34, 0.045, 0.32, 0.045, -a, 0, 0.14);
  }
  return [
    { name: 'Bless_Sapphire', matName: 'blue_jewel_d', color: [0.16, 0.48, 1.0, 1], metal: 0.18, rough: 0.12, emissive: [0.06, 0.18, 0.42], geo: gem },
    { name: 'Bless_GoldSetting', matName: 'gold_trim_d', color: [0.92, 0.72, 0.26, 1], metal: 0.92, rough: 0.24, geo: gold }
  ];
}

// 2. drop_soul_d.glb — Elongated Amethyst-Violet Crystal Spire + Dark Silver Filigree Collar
function buildSoul() {
  const gem = createBuilder();
  gem.addLathe([[0, -0.52], [0.20, -0.20], [0.30, 0.06], [0.22, 0.32], [0, 0.56]], 8, { flat: true });
  const silver = createBuilder();
  silver.addTorus(0.31, 0.030, 18, 8, { offset: [0, 0.04, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    silver.addBox(Math.cos(a) * 0.29, -0.02, Math.sin(a) * 0.29, 0.035, 0.28, 0.04, -a, 0, -0.18);
  }
  return [
    { name: 'Soul_Amethyst', matName: 'soul_jewel_d', color: [0.76, 0.22, 0.96, 1], metal: 0.20, rough: 0.12, emissive: [0.24, 0.06, 0.36], geo: gem },
    { name: 'Soul_SilverCollar', matName: 'silver_filigree_d', color: [0.76, 0.80, 0.88, 1], metal: 0.90, rough: 0.26, geo: silver }
  ];
}

// 3. drop_life_d.glb — Faceted Crimson Ruby Core + Ornate Gilded Cradle
function buildLife() {
  const gem = createBuilder();
  gem.addLathe([[0, -0.44], [0.28, -0.18], [0.35, 0.04], [0.28, 0.26], [0.14, 0.40], [0, 0.44]], 12, { flat: true });
  const gold = createBuilder();
  gold.addTorus(0.36, 0.028, 20, 8, { offset: [0, 0.02, 0], rot: [0.45, 0, 0] });
  gold.addTorus(0.36, 0.028, 20, 8, { offset: [0, 0.02, 0], rot: [-0.45, 0, 0] });
  return [
    { name: 'Life_Ruby', matName: 'life_jewel_d', color: [0.95, 0.14, 0.28, 1], metal: 0.18, rough: 0.14, emissive: [0.30, 0.04, 0.08], geo: gem },
    { name: 'Life_Cradle', matName: 'gold_trim_d', color: [0.94, 0.76, 0.30, 1], metal: 0.92, rough: 0.24, geo: gold }
  ];
}

// 4. drop_chaos_d.glb — Twisted Golden-Amber Star Crystal + Dual Runic Bronze Bands
function buildChaos() {
  const gem = createBuilder();
  gem.addLathe([[0, -0.50], [0.24, -0.16], [0.34, 0.02], [0.24, 0.22], [0, 0.52]], 6, { flat: true, twist: 0.55 });
  const bronze = createBuilder();
  bronze.addTorus(0.40, 0.026, 22, 8, { rot: [0.62, 0.3, 0] });
  bronze.addTorus(0.38, 0.022, 22, 8, { rot: [-0.68, -0.4, 0.3] });
  return [
    { name: 'Chaos_AmberGem', matName: 'chaos_jewel_d', color: [1.0, 0.72, 0.16, 1], metal: 0.26, rough: 0.12, emissive: [0.38, 0.20, 0.02], geo: gem },
    { name: 'Chaos_BronzeBands', matName: 'bronze_ring_d', color: [0.78, 0.56, 0.24, 1], metal: 0.88, rough: 0.30, geo: bronze }
  ];
}

// 5. drop_zen_d.glb — Sculpted Stack of 11 Beveled Sovereign Gold Coins
function buildZen() {
  const coins = createBuilder();
  const stack = [
    [0.00, 0.00, 0.00, 0.00, 0.00], [0.02, 0.055, -0.01, 0.02, 0.4], [-0.01, 0.11, 0.01, -0.02, 1.1],
    [0.01, 0.165, 0.00, 0.01, 2.0], [0.26, 0.00, 0.14, 0.00, 0.3], [0.25, 0.055, 0.15, 0.03, 1.5],
    [0.27, 0.11, 0.13, -0.02, 2.4], [-0.25, 0.00, 0.16, 0.00, 0.7], [-0.24, 0.055, 0.17, -0.02, 1.8],
    [0.02, 0.00, -0.26, 0.00, 0.9], [-0.14, 0.08, -0.14, 0.42, 0.5]
  ];
  const prof = [[0, -0.022], [0.14, -0.022], [0.165, -0.014], [0.165, 0.014], [0.14, 0.022], [0, 0.022]];
  for (const [x, y, z, rx, ry] of stack) {
    coins.addLathe(prof, 14, { flat: true, offset: [x, y + 0.025, z], rot: [rx, ry, 0] });
  }
  return [
    { name: 'Zen_GoldCoins', matName: 'gold_coins_d', color: [0.95, 0.76, 0.22, 1], metal: 0.94, rough: 0.22, geo: coins }
  ];
}

// 6. drop_box_d.glb — Ornate Arched Medieval Box of Kundun (Oak + Forged Iron Straps + Gold Clasp & Trim)
function buildBox() {
  const wood = createBuilder();
  // Lower chest body
  wood.addBox(0, 0.22, 0, 0.86, 0.44, 0.56);
  // Arched domed lid (3 stepped beveled tiers)
  wood.addBox(0, 0.49, 0, 0.88, 0.11, 0.58);
  wood.addBox(0, 0.58, 0, 0.86, 0.09, 0.46);
  wood.addBox(0, 0.65, 0, 0.84, 0.06, 0.28);

  const iron = createBuilder();
  // Forged dark-iron vertical bands & corner brackets
  for (const x of [-0.41, -0.18, 0.18, 0.41]) {
    iron.addBox(x, 0.22, 0, 0.055, 0.46, 0.59);
    iron.addBox(x, 0.50, 0, 0.055, 0.12, 0.60);
    iron.addBox(x, 0.59, 0, 0.055, 0.10, 0.48);
    iron.addBox(x, 0.66, 0, 0.055, 0.07, 0.30);
  }
  // Base plinth rim
  iron.addBox(0, 0.03, 0, 0.92, 0.06, 0.62);

  const gold = createBuilder();
  // Front ornate lock escutcheon + lid lip + side carry rings
  gold.addBox(0, 0.41, 0.305, 0.18, 0.19, 0.04);
  gold.addBox(0, 0.44, 0.0, 0.91, 0.045, 0.61);
  gold.addTorus(0.08, 0.018, 12, 6, { offset: [-0.46, 0.25, 0], rot: [0, 0, Math.PI / 2] });
  gold.addTorus(0.08, 0.018, 12, 6, { offset: [0.46, 0.25, 0], rot: [0, 0, Math.PI / 2] });

  return [
    { name: 'Box_AgedOak', matName: 'wood_chest_d', color: [0.36, 0.21, 0.12, 1], metal: 0.04, rough: 0.74, geo: wood },
    { name: 'Box_IronBands', matName: 'iron_bands_d', color: [0.22, 0.24, 0.28, 1], metal: 0.84, rough: 0.38, geo: iron },
    { name: 'Box_GoldLock', matName: 'gold_trim_d', color: [0.94, 0.74, 0.24, 1], metal: 0.94, rough: 0.22, emissive: [0.10, 0.07, 0.01], geo: gold }
  ];
}

const results = [];
results.push(await writeGlb('drop_bless_d.glb', buildBless()));
results.push(await writeGlb('drop_soul_d.glb', buildSoul()));
results.push(await writeGlb('drop_life_d.glb', buildLife()));
results.push(await writeGlb('drop_chaos_d.glb', buildChaos()));
results.push(await writeGlb('drop_zen_d.glb', buildZen()));
results.push(await writeGlb('drop_box_d.glb', buildBox()));

console.log(JSON.stringify({ ok: true, generated: results }, null, 2));
