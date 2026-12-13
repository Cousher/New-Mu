#!/usr/bin/env node
// Builds the flagship next-gen 3D reference asset suite:
//   Set Dragon III — Ceniza Viva (MU Online x Dark Fantasy x Medieval Realism)
// Outputs:
//   1. assets/models/mu/sets/set_ceniza_viva.glb   (60-joint rig, 5 slots, 3-tier dragonLOD, authored PBR+Emissive)
//   2. assets/models/mu/items/wpn_ceniza_viva.glb  (Serrated molten-core broadsword, 3-tier dragonLOD)
//   3. assets/models/mu/items/shd_ceniza_viva.glb  (Roaring 3D horned dragon-head heater shield, 3-tier dragonLOD)
//   4. assets/models/mu/items/wing_ceniza_viva.glb (13-bone organic skeletal fire-lit dragon wings + Flap clip)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';
import { THREE } from '../vendor/three-engine.js';
import { generateCenizaAtlasBuffers } from './gen-ceniza-textures.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;

// ============================================================================
// UV TILE MAP FOR ATLAS A (2 cols x 4 rows, padded 0.012 inset to prevent mip bleed)
// ============================================================================
const TILE = {
  IRON:    [0.015, 0.015, 0.485, 0.235], // (0,0) Forged blackened iron + gothic grooves + cracks
  SCALES:  [0.515, 0.015, 0.985, 0.235], // (1,0) Curved overlapping dark/crimson dragon scales + lava seams
  BRONZE:  [0.015, 0.265, 0.485, 0.485], // (0,1) Tarnished antique bronze filigree trim
  TABARD:  [0.515, 0.265, 0.985, 0.485], // (1,1) Tattered crimson woven wool + scorched bottom hem
  HORN:    [0.015, 0.515, 0.485, 0.735], // (0,2) Ribbed obsidian dragon horn & skull chitin
  MAGMA:   [0.515, 0.515, 0.985, 0.735], // (1,2) Incandescent volcanic core (eyes / visor / dragon maw / ruby)
  BLADE:   [0.015, 0.765, 0.485, 0.985], // (0,3) Forged Damascus steel edges + jagged molten lava center
  LEATHER: [0.515, 0.765, 0.985, 0.865], // (1,3 top) Aged stitched saddle leather
  MAIL:    [0.515, 0.885, 0.985, 0.985]  // (1,3 bot) Interlocking riveted dark steel chainmail
};
const WING_TILE = {
  BONE:     [0.015, 0.015, 0.985, 0.230],
  MEMBRANE: [0.015, 0.265, 0.985, 0.985]
};

function mapTile(tile, u, v) {
  return [lerp(tile[0], tile[2], clamp(u, 0, 1)), lerp(tile[1], tile[3], clamp(v, 0, 1))];
}

// ============================================================================
// SMOOTH / CREASED TANGENT-SPACE GEOMETRY ACCUMULATORS (QuarterMesh & StripMesh)
// ============================================================================
function computeNormalsAndTangents(pos, uv, idx) {
  const vCount = pos.length / 3;
  const norm = new Float32Array(vCount * 3);
  const tan1 = new Float32Array(vCount * 3);
  const tan2 = new Float32Array(vCount * 3);

  for (let i = 0; i < idx.length; i += 3) {
    const i0 = idx[i], i1 = idx[i + 1], i2 = idx[i + 2];
    const x0 = pos[i0 * 3], y0 = pos[i0 * 3 + 1], z0 = pos[i0 * 3 + 2];
    const x1 = pos[i1 * 3], y1 = pos[i1 * 3 + 1], z1 = pos[i1 * 3 + 2];
    const x2 = pos[i2 * 3], y2 = pos[i2 * 3 + 1], z2 = pos[i2 * 3 + 2];
    const e1x = x1 - x0, e1y = y1 - y0, e1z = z1 - z0;
    const e2x = x2 - x0, e2y = y2 - y0, e2z = z2 - z0;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    for (const vi of [i0, i1, i2]) {
      norm[vi * 3] += nx; norm[vi * 3 + 1] += ny; norm[vi * 3 + 2] += nz;
    }

    const s1 = uv[i1 * 2] - uv[i0 * 2], t1 = uv[i1 * 2 + 1] - uv[i0 * 2 + 1];
    const s2 = uv[i2 * 2] - uv[i0 * 2], t2 = uv[i2 * 2 + 1] - uv[i0 * 2 + 1];
    const denom = s1 * t2 - s2 * t1;
    const r = Math.abs(denom) > 1e-8 ? 1 / denom : 0;
    const tx = (t2 * e1x - t1 * e2x) * r;
    const ty = (t2 * e1y - t1 * e2y) * r;
    const tz = (t2 * e1z - t1 * e2z) * r;
    const bx = (s1 * e2x - s2 * e1x) * r;
    const by = (s1 * e2y - s2 * e1y) * r;
    const bz = (s1 * e2z - s2 * e1z) * r;
    for (const vi of [i0, i1, i2]) {
      tan1[vi * 3] += tx; tan1[vi * 3 + 1] += ty; tan1[vi * 3 + 2] += tz;
      tan2[vi * 3] += bx; tan2[vi * 3 + 1] += by; tan2[vi * 3 + 2] += bz;
    }
  }

  const tangent = new Float32Array(vCount * 4);
  for (let i = 0; i < vCount; i++) {
    let nx = norm[i * 3], ny = norm[i * 3 + 1], nz = norm[i * 3 + 2];
    const nl = Math.hypot(nx, ny, nz);
    if (nl > 1e-7) { nx /= nl; ny /= nl; nz /= nl; }
    else { nx = 0; ny = 0; nz = 1; }
    norm[i * 3] = nx; norm[i * 3 + 1] = ny; norm[i * 3 + 2] = nz;

    let tx = tan1[i * 3], ty = tan1[i * 3 + 1], tz = tan1[i * 3 + 2];
    const dot = nx * tx + ny * ty + nz * tz;
    tx -= nx * dot; ty -= ny * dot; tz -= nz * dot;
    const tl = Math.hypot(tx, ty, tz);
    if (tl > 1e-7) { tx /= tl; ty /= tl; tz /= tl; }
    else {
      // Fallback orthogonal tangent
      const ax = Math.abs(nx) < 0.9 ? 1 : 0;
      const ay = Math.abs(nx) < 0.9 ? 0 : 1;
      tx = ny * 0 - nz * ay; ty = nz * ax - nx * 0; tz = nx * ay - ny * ax;
      const fl = Math.hypot(tx, ty, tz) || 1;
      tx /= fl; ty /= fl; tz /= fl;
    }
    const cx = ny * tz - nz * ty, cy = nz * tx - nx * tz, cz = nx * ty - ny * tx;
    const handed = (cx * tan2[i * 3] + cy * tan2[i * 3 + 1] + cz * tan2[i * 3 + 2]) < 0 ? -1 : 1;
    tangent[i * 4] = tx; tangent[i * 4 + 1] = ty; tangent[i * 4 + 2] = tz; tangent[i * 4 + 3] = handed;
  }
  return { norm, tangent };
}

class MeshBuilder {
  constructor(skinned = true, mode = 'quarters') {
    this.skinned = skinned;
    this.mode = mode; // 'quarters' | 'strips' | 'plain'
    this.pos = [];
    this.uv = [];
    this.joints = [];
    this.weights = [];
    this.idx = [];
    this.strips = [];
  }

  addVert(p, uv, j = [0, 0, 0, 0], w = [1, 0, 0, 0]) {
    const id = this.pos.length / 3;
    this.pos.push(p[0], p[1], p[2]);
    this.uv.push(uv[0], uv[1]);
    if (this.skinned) {
      const sum = (w[0] + w[1] + w[2] + w[3]) || 1;
      this.joints.push(j[0], j[1], j[2], j[3]);
      this.weights.push(w[0] / sum, w[1] / sum, w[2] / sum, w[3] / sum);
    }
    return id;
  }

  // Subdivide base triangle into 4 dragonQuarters sub-triangles (12 indices: v0,m01,m20, v1,m12,m01, v2,m20,m12, m01,m12,m20)
  addQuarterTri(a, b, c) {
    if (this.mode !== 'quarters') {
      this.idx.push(a, b, c);
      return;
    }
    const mid = (i0, i1) => {
      const p = [
        0.5 * (this.pos[i0 * 3] + this.pos[i1 * 3]),
        0.5 * (this.pos[i0 * 3 + 1] + this.pos[i1 * 3 + 1]),
        0.5 * (this.pos[i0 * 3 + 2] + this.pos[i1 * 3 + 2])
      ];
      const u = [
        0.5 * (this.uv[i0 * 2] + this.uv[i1 * 2]),
        0.5 * (this.uv[i0 * 2 + 1] + this.uv[i1 * 2 + 1])
      ];
      if (!this.skinned) return this.addVert(p, u);
      // Merge top-4 joint weights cleanly
      const map = new Map();
      for (const vi of [i0, i1]) {
        for (let k = 0; k < 4; k++) {
          const jv = this.joints[vi * 4 + k], wv = this.weights[vi * 4 + k] * 0.5;
          if (wv > 1e-4) map.set(jv, (map.get(jv) || 0) + wv);
        }
      }
      const top = [...map.entries()].sort((x, y) => y[1] - x[1]).slice(0, 4);
      const jj = [0, 0, 0, 0], ww = [0, 0, 0, 0];
      for (let k = 0; k < top.length; k++) { jj[k] = top[k][0]; ww[k] = top[k][1]; }
      return this.addVert(p, u, jj, ww);
    };
    const m01 = mid(a, b);
    const m12 = mid(b, c);
    const m20 = mid(c, a);
    this.idx.push(
      a, m01, m20,
      b, m12, m01,
      c, m20, m12,
      m01, m12, m20
    );
  }

  // Add a smooth open/closed quad grid for QuarterMesh / PlainMesh
  addGrid(rings, closedU = false, flip = false) {
    const rows = rings.length;
    const cols = rings[0].length;
    const ids = [];
    for (let r = 0; r < rows; r++) {
      const rowIds = [];
      for (let c = 0; c < cols; c++) {
        const v = rings[r][c];
        rowIds.push(this.addVert(v.p, v.uv, v.j, v.w));
      }
      ids.push(rowIds);
    }
    const maxC = closedU ? cols : cols - 1;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < maxC; c++) {
        const c1 = (c + 1) % cols;
        const a = ids[r][c], b = ids[r][c1], d = ids[r + 1][c], e = ids[r + 1][c1];
        if (!flip) {
          this.addQuarterTri(a, b, d);
          this.addQuarterTri(d, b, e);
        } else {
          this.addQuarterTri(a, d, b);
          this.addQuarterTri(d, e, b);
        }
      }
    }
  }

  // Add a closed lofted tube/plate/horn/spine strip (compatible with dragonStrips 3-tier LOD!)
  // rings: array of `rows` (>=2) rings, each ring has `sides` (>=6 even) vertex specs {p, uv, j, w}
  addLoftStrip(rings, flip = false) {
    const rows = rings.length;
    const sides = rings[0].length;
    if (this.mode === 'strips') {
      if (rows < 2 || sides < 6 || (sides & 1) !== 0) {
        throw new Error(`dragonStrips requires rows>=2 and even sides>=6, got ${rows}x${sides}`);
      }
      const first = this.pos.length / 3;
      const start = this.idx.length;
      for (let r = 0; r < rows; r++) {
        for (let s = 0; s < sides; s++) {
          const v = rings[r][s];
          this.addVert(v.p, v.uv, v.j, v.w);
        }
      }
      for (let r = 0; r < rows - 1; r++) {
        const a = first + r * sides;
        const b = a + sides;
        for (let i = 0; i < sides; i++) {
          const j = (i + 1) % sides;
          if (!flip) this.idx.push(a + i, a + j, b + i, b + i, a + j, b + j);
          else       this.idx.push(a + i, b + i, a + j, b + i, b + j, a + j);
        }
      }
      // Start & end caps matching exact dragonLod.js winding!
      const last = first + (rows - 1) * sides;
      for (let j = 1; j + 1 < sides; j++) {
        if (!flip) {
          this.idx.push(first, first + j + 1, first + j);
          this.idx.push(last, last + j, last + j + 1);
        } else {
          this.idx.push(first, first + j, first + j + 1);
          this.idx.push(last, last + j + 1, last + j);
        }
      }
      this.strips.push([start, first, rows, sides]);
      return;
    }
    // QuarterMesh / Plain fallback with caps
    this.addGrid(rings, true, flip);
  }

  // Sweeps a shaped 2D cross-section profile along a 3D spine path!
  // pathPts: [{ p:[x,y,z], sx, sy, tile, v, j, w, twist? }]
  // profileFn: (angleIndex, sides, pt) -> [localN, localB]
  sweep(pathPts, sides, profileFn, tile, upHint = [0, 0, 1], uvScale = 1, flip = false) {
    const rows = pathPts.length;
    const rings = [];
    const T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
    const upV = new THREE.Vector3(...upHint).normalize();
    let prevN = null;

    for (let r = 0; r < rows; r++) {
      const pt = pathPts[r];
      const pCur = new THREE.Vector3(...pt.p);
      const pPrev = new THREE.Vector3(...pathPts[Math.max(0, r - 1)].p);
      const pNext = new THREE.Vector3(...pathPts[Math.min(rows - 1, r + 1)].p);
      T.subVectors(pNext, pPrev);
      if (T.lengthSq() < 1e-8) T.set(0, 0, 1);
      else T.normalize();

      if (!prevN) {
        const ref = Math.abs(T.dot(upV)) > 0.92 ? new THREE.Vector3(0, -1, 0) : upV;
        N.crossVectors(ref, T).normalize();
      } else {
        // Parallel transport frame (zero sudden twisting!)
        N.copy(prevN).addScaledVector(T, -prevN.dot(T));
        if (N.lengthSq() < 1e-6) N.crossVectors(upV, T);
        N.normalize();
      }
      prevN = N.clone();
      B.crossVectors(T, N).normalize();

      if (pt.twist) {
        const c = Math.cos(pt.twist), s = Math.sin(pt.twist);
        const n2 = N.clone().multiplyScalar(c).addScaledVector(B, s);
        const b2 = B.clone().multiplyScalar(c).addScaledVector(N, -s);
        N.copy(n2); B.copy(b2);
      }

      const ring = [];
      const tv = pt.v !== undefined ? pt.v : r / Math.max(1, rows - 1);
      for (let s = 0; s < sides; s++) {
        const ang = (s / sides) * Math.PI * 2;
        const [ln, lb] = profileFn(ang, s, sides, pt, tv);
        const px = pCur.x + N.x * ln + B.x * lb;
        const py = pCur.y + N.y * ln + B.y * lb;
        const pz = pCur.z + N.z * ln + B.z * lb;
        const tu = (s / sides) * uvScale;
        ring.push({
          p: [px, py, pz],
          uv: mapTile(pt.tile || tile, tu - Math.floor(tu), tv),
          j: pt.j || [0, 0, 0, 0],
          w: pt.w || [1, 0, 0, 0]
        });
      }
      rings.push(ring);
    }
    this.addLoftStrip(rings, flip);
  }

  // Curved beveled gothic armor plate (closed 6- or 8-sided beveled slab with real 3D thickness!)
  // rows: array of { center:[x,y,z], right:[x,y,z], out:[x,y,z], halfW, thick, bow?, ridge?, v, j, w }
  addBevelPlate(rows, tile, sides = 8) {
    const rings = [];
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const tv = row.v !== undefined ? row.v : r / Math.max(1, rows.length - 1);
      const hw = row.halfW;
      const th = row.thick;
      const bow = row.bow || 0;
      const ridge = row.ridge || 0;
      const C = row.center, R = row.right, O = row.out;
      // 8-point closed faceted beveled cross-section (CCW around +axis so normals face outward!)
      // Order goes around cross-section: outer-right -> outer-center-right -> outer-peak -> outer-center-left -> outer-left -> inner-left -> inner-center -> inner-right
      const prof8 = [
        [+hw,         th * 0.15 - bow * 0.8],
        [+hw * 0.55,  th * 0.85 - bow * 0.25],
        [0,           th + ridge],
        [-hw * 0.55,  th * 0.85 - bow * 0.25],
        [-hw,         th * 0.15 - bow * 0.8],
        [-hw * 0.65, -th * 0.35 - bow * 0.55],
        [0,          -th * 0.30],
        [+hw * 0.65, -th * 0.35 - bow * 0.55]
      ];
      const prof6 = [
        [+hw,        th * 0.1 - bow * 0.7],
        [+hw * 0.45, th * 0.9 - bow * 0.2],
        [-hw * 0.45, th * 0.9 - bow * 0.2],
        [-hw,        th * 0.1 - bow * 0.7],
        [-hw * 0.5, -th * 0.35 - bow * 0.35],
        [+hw * 0.5, -th * 0.35 - bow * 0.35]
      ];
      const prof = sides === 6 ? prof6 : prof8;
      const ring = [];
      for (let s = 0; s < prof.length; s++) {
        const [rx, ox] = prof[s];
        const px = C[0] + R[0] * rx + O[0] * ox;
        const py = C[1] + R[1] * rx + O[1] * ox;
        const pz = C[2] + R[2] * rx + O[2] * ox;
        const u = clamp(0.5 + rx / (2 * Math.max(hw, 0.1)), 0.02, 0.98);
        ring.push({ p: [px, py, pz], uv: mapTile(row.tile || tile, u, tv), j: row.j, w: row.w });
      }
      rings.push(ring);
    }
    this.addLoftStrip(rings, false);
  }

  toPrimitive(doc, buffer, material) {
    const vCount = this.pos.length / 3;
    if (vCount > 65535) throw new Error(`Primitive vertex overflow (${vCount} > 65535 UINT16 limit)`);
    const posArr = new Float32Array(this.pos);
    const uvArr = new Float32Array(this.uv);
    const idxArr = new Uint16Array(this.idx);
    const { norm, tangent } = computeNormalsAndTangents(posArr, uvArr, idxArr);

    const prim = doc.createPrimitive()
      .setMaterial(material)
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(posArr).setBuffer(buffer))
      .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(norm).setBuffer(buffer))
      .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uvArr).setBuffer(buffer))
      .setAttribute('TANGENT', doc.createAccessor().setType('VEC4').setArray(tangent).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(idxArr).setBuffer(buffer));

    if (this.skinned) {
      prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(new Uint8Array(this.joints)).setBuffer(buffer));
      prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(new Float32Array(this.weights)).setBuffer(buffer));
    }
    if (this.mode === 'quarters') prim.setExtras({ dragonQuarters: true });
    else if (this.mode === 'strips') prim.setExtras({ dragonStrips: this.strips });
    return { prim, verts: vCount, tris: idxArr.length / 3 };
  }
}

// ============================================================================
// ANATOMICAL 60-BONE COORDINATE HELPERS (Extracted 1:1 from set_dragon.glb)
// ============================================================================
function loadReferenceSkeletonFrames() {
  const b = fs.readFileSync(path.join(ROOT, 'assets/models/mu/sets/set_dragon.glb'));
  const jLen = b.readUInt32LE(12);
  const g = JSON.parse(b.subarray(20, 20 + jLen));
  const binStart = 20 + jLen + 8;
  const a = g.accessors[g.skins[0].inverseBindMatrices];
  const bv = g.bufferViews[a.bufferView];
  const ibms = new Float32Array(b.buffer, b.byteOffset + binStart + (bv.byteOffset || 0) + (a.byteOffset || 0), a.count * 16);

  const frames = [];
  for (let j = 0; j < 60; j++) {
    const m = new THREE.Matrix4().fromArray(ibms, j * 16).invert();
    const e = m.elements;
    frames.push({
      pos: new THREE.Vector3(e[12], e[13], e[14]),
      X: new THREE.Vector3(e[0], e[1], e[2]).normalize(),
      Y: new THREE.Vector3(e[4], e[5], e[6]).normalize(),
      Z: new THREE.Vector3(e[8], e[9], e[10]).normalize(),
      mat: m
    });
  }
  return frames;
}

// Build a clean right-handed anatomical limb frame: (down, fwd, out)
function makeLimbFrame(frames, jStart, jEnd, sideSign) {
  const p0 = frames[jStart].pos.clone();
  const p1 = frames[jEnd].pos.clone();
  const down = p1.clone().sub(p0);
  const len = down.length();
  down.normalize();
  // Use character forward -Y orthogonalized against bone axis
  const fwdRef = new THREE.Vector3(0, -1, 0);
  // Blend with bone's own forward orientation for legs/feet in stride!
  if ([3, 4, 5, 10, 11, 12].includes(jStart)) fwdRef.copy(frames[jStart].Y);
  const fwd = fwdRef.clone().addScaledVector(down, -fwdRef.dot(down));
  if (fwd.lengthSq() < 1e-4) fwd.set(0, -1, 0);
  fwd.normalize();
  const out = new THREE.Vector3().crossVectors(fwd, down).normalize();
  // Ensure `out` always points outward away from character spine (sideSign: +1 = Left/+X, -1 = Right/-X)
  if (out.x * sideSign < 0) out.negate();
  // Re-orthogonalize fwd = (out x down) * sign so (down, fwd, out) is exact!
  const rightHand = new THREE.Vector3().crossVectors(down, out).normalize();
  if (rightHand.dot(fwd) < 0) rightHand.negate();
  return {
    origin: p0,
    end: p1,
    len,
    down,
    fwd: rightHand,
    out,
    pt(d, f, o) {
      return [
        p0.x + down.x * d + rightHand.x * f + out.x * o,
        p0.y + down.y * d + rightHand.y * f + out.y * o,
        p0.z + down.z * d + rightHand.z * f + out.z * o
      ];
    },
    dir(d, f, o) {
      const v = new THREE.Vector3(
        down.x * d + rightHand.x * f + out.x * o,
        down.y * d + rightHand.y * f + out.y * o,
        down.z * d + rightHand.z * f + out.z * o
      ).normalize();
      return [v.x, v.y, v.z];
    }
  };
}

// Torso/Head upright anatomical frame at joint j: up=+X, fwd=+Y, left=+Z
function makeTorsoFrame(frames, j) {
  const f = frames[j];
  return {
    origin: f.pos.clone(),
    up: f.X.clone(),
    fwd: f.Y.clone(),
    left: f.Z.clone(),
    pt(u, fw, lf) {
      return [
        f.pos.x + f.X.x * u + f.Y.x * fw + f.Z.x * lf,
        f.pos.y + f.X.y * u + f.Y.y * fw + f.Z.y * lf,
        f.pos.z + f.X.z * u + f.Y.z * fw + f.Z.z * lf
      ];
    },
    dir(u, fw, lf) {
      const v = new THREE.Vector3(
        f.X.x * u + f.Y.x * fw + f.Z.x * lf,
        f.X.y * u + f.Y.y * fw + f.Z.y * lf,
        f.X.z * u + f.Y.z * fw + f.Z.z * lf
      ).normalize();
      return [v.x, v.y, v.z];
    }
  };
}

// Helper: add a curved tapering ribbed dragon horn / spine via StripMesh
function addHorn(stripMesh, ctrlPts, baseR, tipR, sides, tile, j, w, upHint = [0, 0, 1]) {
  const pts = ctrlPts.map((p, idx) => {
    const t = idx / Math.max(1, ctrlPts.length - 1);
    // Slight organic horn ridging along length!
    const rad = lerp(baseR, tipR, Math.pow(t, 0.78)) * (1 + 0.08 * Math.sin(t * Math.PI * 10));
    return { p, sx: rad, sy: rad * 0.88, v: t, j, w };
  });
  stripMesh.sweep(pts, sides, (ang, _s, _sides, pt) => {
    // Fluted diamond-oval cross-section catches dramatic specular highlights!
    const flute = 1 + 0.10 * Math.cos(ang * 4);
    return [Math.cos(ang) * pt.sx * flute, Math.sin(ang) * pt.sy * flute];
  }, tile, upHint, 1, false);
}

// ============================================================================
// SLOT 1: CASCO DE CENIZA VIVA (Slot_Helm — Gothic Visored Dragon-Horned Helm)
// ============================================================================
function buildHelm(frames) {
  const q = new MeshBuilder(true, 'quarters');
  const s = new MeshBuilder(true, 'strips');
  const H = makeTorsoFrame(frames, 20);
  const jH = [20, 19, 0, 0], wH = [1, 0, 0, 0];
  const jN = [19, 20, 0, 0], wN = [0.65, 0.35, 0, 0];

  // 1. Core Sculpted Gothic Helmet Dome + Tapered Face Visor + Neck Gorget (QuarterMesh)
  // Built cleanly as a sculpted multi-ring radial shell (ang=0 = FRONT center, pi/2 = LEFT, pi = BACK)
  const ringSpecs = [
    // [up, rx(left/right), rf(front), rb(back), v, tile, isNeck, browPinch, jawPinch]
    [-5.5, 9.8,  8.5, 9.2, 0.05, TILE.IRON,   true,  0,    0],
    [-1.5, 10.6, 11.4, 10.0, 0.16, TILE.IRON, false, 0,    0.22],
    [ 3.5, 11.4, 13.6, 10.8, 0.30, TILE.IRON, false, 0.08, 0.18],
    [ 8.5, 12.2, 14.4, 11.6, 0.46, TILE.IRON, false, 0.16, 0.05],
    [12.8, 12.4, 13.8, 12.0, 0.60, TILE.IRON, false, 0.12, 0],
    [17.5, 11.8, 12.4, 11.8, 0.74, TILE.IRON, false, 0.06, 0],
    [22.2,  9.2, 10.2,  9.6, 0.87, TILE.IRON, false, 0.04, 0],
    [25.6,  3.8,  5.6,  4.4, 0.96, TILE.IRON, false, 0.02, 0],
    [26.8,  0.6,  1.2,  0.8, 1.00, TILE.IRON, false, 0,    0]
  ];
  const segs = 16;
  const domeRings = ringSpecs.map(([up, rx, rf, rb, tv, tile, isNeck, browPinch, jawPinch]) => {
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a); // ca=+1 front, ca=-1 back, sa=+1 left
      // Gothic pointed sagittal keel along front/top centerline!
      const keel = Math.pow(Math.max(0, ca), 4) * (up > 0 ? 2.4 : 1.0);
      // Angular cheek-plate sweep forward
      const cheekFlare = ca > 0 ? Math.pow(Math.sin(Math.abs(a)), 2) * jawPinch * 3.0 : 0;
      const fw = (ca >= 0 ? rf * ca : rb * ca) + keel - (Math.abs(a) < 0.25 && up > 4 && up < 11 ? browPinch * 4.5 : 0);
      const lf = rx * sa + Math.sign(sa) * cheekFlare;
      // Deeply recess front T-visor eye band so fiery glowing eyes sit cleanly in shadow beneath the brow!
      const isVisorBand = (up >= 7.0 && up <= 13.5 && ca > 0.48);
      const p = H.pt(up, fw - (isVisorBand ? 2.6 : 0), lf);
      ring.push({
        p,
        uv: mapTile(tile, i / segs, tv),
        j: isNeck ? jN : jH,
        w: isNeck ? wN : wH
      });
    }
    return ring;
  });
  q.addGrid(domeRings, true, true);

  // 2. Recessed Glowing Molten T-Visor Eyes & Vertical Breathing Slit (QuarterMesh — Tile MAGMA!)
  // Left & Right fierce angled glowing eye slits gleaming forward inside the visor shadow!
  for (const side of [-1, 1]) {
    const eyeGrid = [];
    const eRows = 3, eCols = 4;
    for (let r = 0; r < eRows; r++) {
      const rv = r / (eRows - 1);
      const row = [];
      for (let c = 0; c < eCols; c++) {
        const cu = c / (eCols - 1);
        const lf = side * lerp(1.6, 7.8, cu);
        const up = lerp(8.8, 11.2, cu) + (rv - 0.5) * lerp(2.2, 0.9, cu);
        const fw = 15.5 - cu * 3.1 - Math.abs(rv - 0.5) * 0.35;
        row.push({ p: H.pt(up, fw, lf), uv: mapTile(TILE.MAGMA, 0.22 + 0.56 * cu, 0.25 + 0.50 * rv), j: jH, w: wH });
      }
      eyeGrid.push(row);
    }
    q.addGrid(eyeGrid, false, side < 0);
  }
  // Central dark shadowed vertical T-slit down the nose/mouth (ONLY eyes glow molten amber like Image #3!)
  const slitGrid = [];
  for (let r = 0; r < 4; r++) {
    const rv = r / 3;
    const row = [];
    for (let c = 0; c < 3; c++) {
      const cu = c / 2;
      const lf = (cu - 0.5) * lerp(1.3, 2.0, 1 - rv);
      const up = lerp(1.0, 10.6, rv);
      const fw = lerp(13.0, 14.0, rv);
      row.push({ p: H.pt(up, fw, lf), uv: mapTile(TILE.LEATHER, 0.2 + 0.6 * cu, 0.1 + 0.3 * rv), j: jH, w: wH });
    }
    slitGrid.push(row);
  }
  q.addGrid(slitGrid, false, false);

  // 3. HERO RELIEF STRIPS (StripMesh — dragonStrips LOD!)
  // 3a. Tall Gothic Sagittal Crown Crest Fin (fused cleanly into helmet dome — zero gap!)
  const crestCtrl = [
    H.pt(11.6, 14.4, 0),
    H.pt(16.6, 14.4, 0),
    H.pt(22.2, 10.8, 0),
    H.pt(27.0,  4.0, 0),
    H.pt(26.6, -4.2, 0),
    H.pt(21.4,-10.8, 0),
    H.pt(13.2,-12.2, 0)
  ];
  s.addBevelPlate(crestCtrl.map((p, idx) => {
    const t = idx / (crestCtrl.length - 1);
    const hW = lerp(1.5, 2.8, Math.sin(t * Math.PI)) * (idx === 3 ? 1.25 : 1.0);
    return {
      center: p,
      right: H.dir(0, 0, 1),
      out: H.dir(Math.cos((t - 0.45) * 2.2), Math.sin((0.55 - t) * 2.2), 0),
      halfW: hW * 0.58,
      thick: lerp(1.8, 4.2, Math.sin(t * Math.PI)),
      ridge: 2.2,
      v: t, j: jH, w: wH
    };
  }), TILE.IRON, 6);

  // 3b. Sharp Angled Gothic Cheek & Brow Visor Plates framing the glowing T-visor!
  for (const side of [-1, 1]) {
    // Upper angled brow wing
    const browPts = [
      H.pt(10.6, 15.3, side * 0.7),
      H.pt(12.2, 14.6, side * 4.5),
      H.pt(14.5, 11.4, side * 9.5),
      H.pt(15.6,  6.2, side * 12.5),
      H.pt(14.2,  0.5, side * 12.2)
    ];
    s.addBevelPlate(browPts.map((p, idx) => {
      const t = idx / (browPts.length - 1);
      return {
        center: p,
        right: H.dir(1, 0, 0),
        out: H.dir(0.15, 0.85 - t * 0.65, side * (0.35 + t * 0.65)),
        halfW: lerp(1.6, 2.3, Math.sin(t * Math.PI)),
        thick: 1.35,
        ridge: 0.75,
        v: t, j: jH, w: wH
      };
    }), TILE.IRON, 6);

    // Lower sharp angular cheek plate flaring down to chin point!
    const cheekPts = [
      H.pt(-1.8, 12.6, side * 1.4),
      H.pt( 2.8, 13.8, side * 4.6),
      H.pt( 6.8, 12.6, side * 8.6),
      H.pt( 8.6,  8.6, side * 11.6),
      H.pt( 7.6,  2.2, side * 12.2)
    ];
    s.addBevelPlate(cheekPts.map((p, idx) => {
      const t = idx / (cheekPts.length - 1);
      return {
        center: p,
        right: H.dir(1, 0.1, 0),
        out: H.dir(-0.1, 0.9 - t * 0.6, side * (0.35 + t * 0.6)),
        halfW: lerp(3.4, 4.4, Math.sin(t * Math.PI * 0.8 + 0.2)),
        thick: 1.4,
        ridge: 0.85,
        v: t, j: jH, w: wH
      };
    }), TILE.IRON, 6);

    // Twin Swept-Back Curved Ribbed Dragon Horns (exact silhouette from Image #3!)
    const hornPts = [
      H.pt(15.8,  4.8, side * 10.6),
      H.pt(17.5,  3.2, side * 15.8),
      H.pt(20.6,  0.2, side * 21.6),
      H.pt(25.2, -3.6, side * 25.4),
      H.pt(31.2, -7.8, side * 26.8),
      H.pt(37.4,-11.0, side * 25.6),
      H.pt(42.2,-12.2, side * 23.2)
    ];
    addHorn(s, hornPts, 3.2, 0.35, 8, TILE.HORN, jH, wH, H.dir(0, 1, 0));

    // Secondary smaller lower cheek horn spur
    const subHorn = [
      H.pt(11.8, -2.5, side * 11.2),
      H.pt(13.2, -6.2, side * 15.0),
      H.pt(16.0,-10.8, side * 17.4),
      H.pt(19.6,-15.2, side * 17.8),
      H.pt(22.6,-18.0, side * 16.8)
    ];
    addHorn(s, subHorn, 1.9, 0.28, 6, TILE.HORN, jH, wH, H.dir(0, 1, 0));

    // Antique-bronze fluted horn collar ring at horn root
    const colPts = [
      H.pt(15.3, 5.2, side * 9.8),
      H.pt(16.2, 4.4, side * 11.8),
      H.pt(16.9, 3.8, side * 13.4)
    ];
    addHorn(s, colPts, 3.65, 3.35, 8, TILE.BRONZE, jH, wH, H.dir(0, 1, 0));
  }

  return { q, s };
}

// ============================================================================
// SLOT 2: ARMADURA DE CENIZA VIVA (Slot_Armor — Cuirass, Bronze Chevron,
//         HERO ASYMMETRIC DRAGON-SKULL RIGHT PAULDRON + 3-Tier Left Pauldron!)
// ============================================================================
function buildArmor(frames) {
  const q = new MeshBuilder(true, 'quarters');
  const s = new MeshBuilder(true, 'strips');
  const S1 = makeTorsoFrame(frames, 18); // Upper chest (z~130..156)
  const S0 = makeTorsoFrame(frames, 17); // Waist (z~110..130)
  const RA = makeLimbFrame(frames, 26, 27, -1); // Right upper arm (Dragon Skull Pauldron!)
  const LA = makeLimbFrame(frames, 35, 36, +1); // Left upper arm (Layered Lamellar Pauldron!)

  const jUp = [18, 17, 0, 0], wUp = [0.95, 0.05, 0, 0];
  const jMid = [18, 17, 0, 0], wMid = [0.55, 0.45, 0, 0];
  const jLo = [17, 18, 2, 0], wLo = [0.75, 0.15, 0.10, 0];
  const jRA = [26, 18, 0, 0], wRA = [0.88, 0.12, 0, 0];
  const jLA = [35, 18, 0, 0], wLA = [0.88, 0.12, 0, 0];

  // 1. Sculpted V-Tapered Gothic Breastplate & Backplate (QuarterMesh)
  // Using Spine1 frame S1: u goes from -22 (waist) up to +29 (high armored gorget collar!)
  const torsoRows = [
    // [up, halfW, fwd, back, v, tile, j, w]
    [-22.0, 15.2, 12.2, 11.4, 0.04, TILE.LEATHER, jLo,  wLo],
    [-16.0, 15.8, 13.2, 11.8, 0.16, TILE.IRON,    jLo,  wLo],
    [ -9.0, 16.8, 14.4, 12.4, 0.30, TILE.IRON,    jMid, wMid],
    [ -1.0, 18.8, 16.4, 13.4, 0.46, TILE.IRON,    jMid, wMid],
    [  7.5, 21.8, 18.6, 14.4, 0.62, TILE.IRON,    jUp,  wUp],
    [ 16.0, 23.6, 18.2, 14.8, 0.78, TILE.IRON,    jUp,  wUp],
    [ 22.8, 20.4, 14.6, 13.2, 0.88, TILE.SCALES,  jUp,  wUp],
    [ 27.6, 13.8, 11.2, 10.6, 0.96, TILE.IRON,    jUp,  wUp],
    [ 30.2, 11.4, 10.2, 10.0, 1.00, TILE.BRONZE,  jUp,  wUp]
  ];
  const tSegs = 20;
  const torsoGrid = torsoRows.map(([up, hw, fw, bk, tv, tile, jj, ww]) => {
    const ring = [];
    for (let i = 0; i < tSegs; i++) {
      const a = (i / tSegs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // Prominent gothic V-keel down sternum & sculpted pectoral swell
      const sternum = up > -8 && up < 21 ? Math.pow(Math.max(0, ca), 3) * 2.6 : 0;
      const pec = up > 4 && up < 19 && ca > 0.2 ? Math.sin(Math.abs(a) * 2) * 1.4 : 0;
      const spine = ca < -0.3 ? Math.pow(Math.abs(ca), 4) * 1.4 : 0;
      const fVal = (ca >= 0 ? fw * ca : bk * ca) + sternum + pec - spine;
      const lVal = hw * sa;
      ring.push({ p: S1.pt(up, fVal, lVal), uv: mapTile(tile, i / tSegs, tv), j: jj, w: ww });
    }
    return ring;
  });
  q.addGrid(torsoGrid, true, true);

  // 2. Armored Upper-Arm Rerebrace Sleeves (QuarterMesh on both R & L upper arms so zero gap!)
  for (const [AF, jArm, wArm] of [[RA, jRA, wRA], [LA, jLA, wLA]]) {
    const aSegs = 12;
    const armRings = [];
    for (let r = 0; r <= 6; r++) {
      const t = r / 6;
      const d = lerp(-2.0, AF.len - 2.0, t);
      const rad = lerp(9.4, 7.2, t) + Math.sin(t * Math.PI) * 1.0;
      const tile = t < 0.35 ? TILE.SCALES : (t > 0.72 ? TILE.MAIL : TILE.IRON);
      const ring = [];
      for (let i = 0; i < aSegs; i++) {
        const a = (i / aSegs) * Math.PI * 2;
        ring.push({
          p: AF.pt(d, Math.cos(a) * rad, Math.sin(a) * rad),
          uv: mapTile(tile, i / aSegs, t),
          j: jArm, w: wArm
        });
      }
      armRings.push(ring);
    }
    q.addGrid(armRings, true, AF === RA);
  }

  // 3. HERO RELIEF STRIPS (StripMesh — dragonStrips LOD!)
  // 3a. Iconic Tarnished Antique-Bronze Inverted-V Chest Chevron Emblem + Magma Core Seam (Image #3!)
  for (const side of [-1, 1]) {
    const chev = [
      S1.pt(14.5, 21.8, 0),
      S1.pt(11.0, 21.6, side * 3.8),
      S1.pt( 6.8, 20.6, side * 7.8),
      S1.pt( 2.8, 19.2, side * 11.4),
      S1.pt( 0.5, 17.8, side * 13.6)
    ];
    s.addBevelPlate(chev.map((p, idx) => {
      const t = idx / (chev.length - 1);
      return {
        center: p,
        right: S1.dir(1, 0, 0),
        out: S1.dir(0.08, 0.92, side * 0.32),
        halfW: lerp(2.1, 1.0, t),
        thick: 1.5,
        ridge: 0.9,
        v: t, j: jUp, w: wUp
      };
    }), TILE.BRONZE, 6);
  }
  // Slender recessed glowing volcanic fissure right along the chest sternum under the bronze V-chevron
  const chestCore = [
    S1.pt(11.5, 20.6, 0),
    S1.pt( 7.2, 20.5, 0),
    S1.pt( 2.8, 19.6, 0),
    S1.pt(-2.5, 18.0, 0),
    S1.pt(-7.5, 16.4, 0)
  ];
  s.addBevelPlate(chestCore.map((p, idx) => {
    const t = idx / (chestCore.length - 1);
    return {
      center: p,
      right: S1.dir(0, 0, 1),
      out: S1.dir(0, 1, 0),
      halfW: lerp(0.85, 0.35, Math.abs(t - 0.35)),
      thick: 0.55,
      ridge: 0.2,
      v: t, j: jUp, w: wUp
    };
  }), TILE.MAGMA, 6);

  // 3b. 3 Layered Curved Gothic Abdominal Armor Lames (front + sides, catching dramatic speculars!)
  for (let tier = 0; tier < 3; tier++) {
    const uBase = -14.5 + tier * 5.8;
    const radF = 14.5 + tier * 1.4;
    const radW = 16.2 + tier * 1.1;
    const lamePts = [];
    const nSeg = 7;
    for (let k = 0; k < nSeg; k++) {
      const ang = lerp(-1.15, 1.15, k / (nSeg - 1));
      const vDip = -Math.cos(ang) * 2.6;
      lamePts.push({
        center: S1.pt(uBase + vDip, Math.cos(ang) * radF + 1.2, Math.sin(ang) * radW),
        right: S1.dir(1, 0, 0),
        out: S1.dir(-0.15, Math.cos(ang), Math.sin(ang)),
        halfW: 3.0,
        thick: 1.45,
        ridge: 0.75,
        v: k / (nSeg - 1),
        j: tier === 0 ? jLo : jMid,
        w: tier === 0 ? wLo : wMid
      });
    }
    s.addBevelPlate(lamePts, tier === 1 ? TILE.SCALES : TILE.IRON, 6);
  }

  // 3c. Sculpted Standing Gorget Rim Plates (left & right flanking neck!)
  for (const side of [-1, 1]) {
    const gPts = [];
    for (let k = 0; k < 5; k++) {
      const t = k / 4;
      const ang = lerp(0.25, 2.35, t);
      gPts.push({
        center: S1.pt(25.2 + Math.sin(t * Math.PI) * 3.2, Math.cos(ang) * 12.6, side * Math.sin(ang) * 14.8),
        right: S1.dir(1, 0.1, 0),
        out: S1.dir(0.2, Math.cos(ang), side * Math.sin(ang)),
        halfW: 3.4,
        thick: 1.5,
        ridge: 0.85,
        v: t, j: jUp, w: wUp
      });
    }
    s.addBevelPlate(gPts, TILE.IRON, 6);
  }

  // ==========================================================================
  // 3d. HERO PIECE: ASYMMETRIC SCULPTED DRAGON-SKULL RIGHT PAULDRON (j26!)
  //     Angular faceted dragon cranium, overhanging ferocious brow ridges,
  //     sunken blazing molten eyes, roaring fanged snout + parted lower jaw,
  //     and 5 bold curved scythe-like dorsal dragon horn spines (Image #3!)
  // ==========================================================================
  const jRSh = [26, 18, 0, 0], wRSh = [0.78, 0.22, 0, 0];
  // 2 Layered Crimson-Scale Lower Pauldron Skirts beneath the dragon skull
  for (let tier = 0; tier < 2; tier++) {
    const dOff = 12.0 + tier * 7.0;
    const radO = 12.8 - tier * 1.1;
    const pts = [];
    for (let k = 0; k < 7; k++) {
      const ang = lerp(-1.35, 1.35, k / 6);
      pts.push({
        center: RA.pt(dOff + Math.cos(ang) * 3.0, Math.sin(ang) * 11.4, Math.cos(ang) * radO),
        right: RA.dir(1, 0, 0.25),
        out: RA.dir(-0.2, Math.sin(ang), Math.cos(ang)),
        halfW: 4.6,
        thick: 1.65,
        ridge: 0.9,
        v: k / 6, j: jRSh, w: wRSh
      });
    }
    s.addBevelPlate(pts, TILE.SCALES, 6);
  }

  // Sculpted Faceted Dragon Cranium + Predatory Angled Snout (sharp flat jaw plane, tall dorsal nasal keel!)
  const skullCtrl = [
    { p: RA.pt(-10.0, -5.0,  2.5), sx: 8.4, sy: 5.8, v: 0.00 },
    { p: RA.pt( -6.8, -0.5,  9.8), sx: 11.6, sy: 7.4, v: 0.22 },
    { p: RA.pt( -1.2,  5.0, 16.2), sx: 9.8, sy: 6.4, v: 0.45 },
    { p: RA.pt(  4.8, 10.6, 20.6), sx: 6.6, sy: 4.8, v: 0.68 },
    { p: RA.pt( 10.4, 15.0, 23.8), sx: 4.2, sy: 3.2, v: 0.88 },
    { p: RA.pt( 13.8, 17.4, 25.4), sx: 1.8, sy: 1.4, v: 1.00 }
  ].map(o => ({ ...o, j: jRSh, w: wRSh }));
  s.sweep(skullCtrl, 8, (ang, _s, _sides, pt) => {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    // Sharp predatory snout ridge up top + flared angular cheek plates + flat snarling upper palate
    const crest = sa > 0 ? Math.pow(sa, 3) * pt.sy * 0.68 : 0;
    const flatPalate = sa < 0 ? sa * pt.sy * 0.48 : sa * pt.sy;
    const cheek = Math.abs(ca) > 0.45 ? 1.18 : 1.0;
    return [ca * pt.sx * cheek, flatPalate + crest];
  }, TILE.IRON, RA.dir(-1, 0.25, 0.35), 1, false);

  // Overhanging Angular Dragon Brow Ridge Plates (creates deep sinister eye sockets!)
  for (const side of [-1, 1]) {
    const brow = [
      RA.pt(-5.0, 2.2 + side * 6.8, 15.8),
      RA.pt(-0.6, 6.2 + side * 7.2, 20.4),
      RA.pt( 4.6, 10.2 + side * 5.6, 22.8)
    ];
    s.addBevelPlate(brow.map((p, idx) => ({
      center: p, right: RA.dir(0.2, 0.8, 0.5), out: RA.dir(-0.5, side * 0.65, 0.55),
      halfW: lerp(3.4, 1.8, idx / 2), thick: 1.8, ridge: 1.4, v: idx / 2, j: jRSh, w: wRSh
    })), TILE.HORN, 6);

    // Sculpted Upper Dragon Fang curving down from snout edge!
    addHorn(s, [
      RA.pt( 8.6, 12.8 + side * 3.0, 22.8),
      RA.pt(12.0, 14.0 + side * 2.8, 23.2),
      RA.pt(14.8, 14.4 + side * 2.3, 22.6)
    ], 1.5, 0.25, 6, TILE.BRONZE, jRSh, wRSh, RA.dir(0, 1, 0));

    // Fierce Blazing Molten Dragon Eye Slit clearly visible beneath the overhanging brow!
    const eyePts = [
      { p: RA.pt(-1.0, 4.8 + side * 6.4, 19.6), sx: 1.1, sy: 0.9, v: 0.0, j: jRSh, w: wRSh },
      { p: RA.pt( 2.0, 7.6 + side * 6.4, 21.8), sx: 2.3, sy: 1.5, v: 0.5, j: jRSh, w: wRSh },
      { p: RA.pt( 4.8, 9.8 + side * 5.0, 23.2), sx: 1.0, sy: 0.8, v: 1.0, j: jRSh, w: wRSh }
    ];
    s.sweep(eyePts, 6, (ang, _s, _sides, pt) => [Math.cos(ang) * pt.sx, Math.sin(ang) * pt.sy], TILE.MAGMA, RA.dir(-1, 0, 0), 1, false);
  }

  // Parted Lower Snarling Dragon Jaw (angled open with glowing molten throat visible from front 3/4!)
  const jawCtrl = [
    { p: RA.pt( 4.0,  4.0, 12.6), sx: 7.0, sy: 2.8, v: 0.0 },
    { p: RA.pt( 9.6,  8.6, 16.8), sx: 5.4, sy: 2.4, v: 0.4 },
    { p: RA.pt(15.2, 12.8, 20.2), sx: 3.4, sy: 1.9, v: 0.8 },
    { p: RA.pt(18.2, 14.8, 21.8), sx: 1.4, sy: 1.1, v: 1.0 }
  ].map(o => ({ ...o, j: jRSh, w: wRSh }));
  s.sweep(jawCtrl, 6, (ang, _s, _sides, pt) => [Math.cos(ang) * pt.sx, Math.sin(ang) * pt.sy], TILE.IRON, RA.dir(-1, 0, 0), 1, false);

  const mawPts = [
    { p: RA.pt( 5.0,  6.8, 16.6), sx: 5.2, sy: 2.2, v: 0.0, j: jRSh, w: wRSh },
    { p: RA.pt(10.0, 11.2, 20.4), sx: 4.0, sy: 1.9, v: 0.5, j: jRSh, w: wRSh },
    { p: RA.pt(14.2, 14.2, 22.8), sx: 2.1, sy: 1.2, v: 1.0, j: jRSh, w: wRSh }
  ];
  s.sweep(mawPts, 6, (ang, _s, _sides, pt) => [Math.cos(ang) * pt.sx, Math.sin(ang) * pt.sy], TILE.MAGMA, RA.dir(-1, 0, 0), 1, false);

  // 5 BOLD SWEPT-BACK SCYTHE-CURVED DORSAL DRAGON HORNS (sweeping back along the shoulder ridge like Image #3!)
  const spineConfigs = [
    // [baseD, baseF, baseO, midD, midF, midO, tipD, tipF, tipO, baseR]
    [-7.5,  2.2, 12.5, -16.5, -5.5, 19.5, -24.5,-19.5, 22.0, 4.2], // Massive swept-back crown horn!
    [-5.5, -1.5, 10.0, -13.5,-10.0, 16.0, -19.5,-22.5, 17.5, 3.6], // 2nd bold swept dorsal spine
    [-3.0, -5.0,  7.8,  -9.5,-13.5, 13.0, -14.0,-23.5, 14.5, 3.0], // 3rd dorsal spine
    [-1.2,  6.5, 14.8,  -7.8,  1.2, 23.0, -14.2, -9.8, 27.5, 3.3], // Sweeping outer brow scythe horn!
    [ 4.2, -2.5, 13.2,  -0.5,-10.5, 20.2,  -5.5,-20.5, 23.5, 2.7]  // Lower flared cheek horn!
  ];
  for (const [bd, bf, bo, md, mf, mo, td, tf, to, br] of spineConfigs) {
    const cpts = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const u = 1 - t;
      cpts.push(RA.pt(
        u * u * bd + 2 * u * t * md + t * t * td,
        u * u * bf + 2 * u * t * mf + t * t * tf,
        u * u * bo + 2 * u * t * mo + t * t * to
      ));
    }
    addHorn(s, cpts, br, 0.35, 8, TILE.HORN, jRSh, wRSh, RA.dir(0, 1, 0));
  }

  // ==========================================================================
  // 3e. 3-TIER LAYERED GOTHIC IRON & CRIMSON-SCALE LEFT PAULDRON (j35!)
  // ==========================================================================
  const jLSh = [35, 18, 0, 0], wLSh = [0.78, 0.22, 0, 0];
  for (let tier = 0; tier < 3; tier++) {
    const dPos = -4.5 + tier * 7.8;
    const radO = 14.8 - tier * 1.4;
    const radF = 13.4 - tier * 1.1;
    const pts = [];
    for (let k = 0; k < 7; k++) {
      const ang = lerp(-1.45, 1.45, k / 6);
      const flare = tier === 0 ? -Math.cos(ang) * 4.5 : Math.cos(ang) * 2.5;
      pts.push({
        center: LA.pt(dPos + flare, Math.sin(ang) * radF, Math.cos(ang) * radO),
        right: LA.dir(1, 0, 0.3),
        out: LA.dir(-0.35 + tier * 0.15, Math.sin(ang), Math.cos(ang)),
        halfW: 5.2 - tier * 0.4,
        thick: 1.85 - tier * 0.15,
        ridge: 1.1,
        v: k / 6, j: jLSh, w: wLSh
      });
    }
    s.addBevelPlate(pts, tier === 2 ? TILE.SCALES : TILE.IRON, 6);
  }
  // Bold curved dorsal shoulder ridge + antique bronze collar trim on Left Pauldron
  const lRidge = [
    LA.pt(-11.2, 0.5,  3.5),
    LA.pt( -7.8, 0.8, 12.2),
    LA.pt( -0.5, 0.8, 17.5),
    LA.pt(  9.5, 0.5, 15.8),
    LA.pt( 16.8, 0.2, 12.5)
  ];
  s.addBevelPlate(lRidge.map((p, idx) => {
    const t = idx / (lRidge.length - 1);
    return {
      center: p,
      right: LA.dir(0, 1, 0),
      out: LA.dir(-0.6 + t * 0.7, 0, 0.85),
      halfW: lerp(1.8, 1.2, t),
      thick: 2.0,
      ridge: 1.2,
      v: t, j: jLSh, w: wLSh
    };
  }), TILE.BRONZE, 6);

  return { q, s };
}

// ============================================================================
// SLOT 3: PANTALONES DE CENIZA VIVA (Slot_Pants — Armored Thigh Cuisses,
//         4-Tier Flared Hip Tassets, Diagonal Belt + Iron Ring,
//         AND ICONIC TATTERED CRIMSON WAR-TABARD!)
// ============================================================================
function buildPants(frames) {
  const q = new MeshBuilder(true, 'quarters');
  const s = new MeshBuilder(true, 'strips');
  const P = makeTorsoFrame(frames, 2); // Pelvis (z~107, -up goes DOWN to knees!)
  const LT = makeLimbFrame(frames, 3, 4, +1);  // L Thigh (len 49.4)
  const RT = makeLimbFrame(frames, 10, 11, -1); // R Thigh (len 49.4)

  const jP = [2, 17, 0, 0], wP = [0.92, 0.08, 0, 0];

  // 1. Armored Pelvic Waist Chassis (QuarterMesh)
  const pRows = [
    [ 5.5, 15.6, 12.6, 12.0, 0.05, TILE.LEATHER],
    [ 0.0, 16.4, 13.4, 12.8, 0.45, TILE.IRON],
    [-6.5, 16.0, 13.0, 13.0, 0.95, TILE.MAIL]
  ];
  const pSegs = 16;
  const pGrid = pRows.map(([up, hw, fw, bk, tv, tile]) => {
    const ring = [];
    for (let i = 0; i < pSegs; i++) {
      const a = (i / pSegs) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      ring.push({ p: P.pt(up, ca >= 0 ? fw * ca : bk * ca, hw * sa), uv: mapTile(tile, i / pSegs, tv), j: jP, w: wP });
    }
    return ring;
  });
  q.addGrid(pGrid, true, true);

  // 2. Armored Thigh Cuisses (QuarterMesh on both L & R thighs, wrapping cleanly to knees!)
  for (const [TF, jT] of [[LT, 3], [RT, 10]]) {
    const jArr = [jT, 2, 0, 0];
    const tSegs = 14;
    const rings = [];
    for (let r = 0; r <= 6; r++) {
      const t = r / 6;
      const d = lerp(-2.0, TF.len - 1.5, t);
      const radF = lerp(11.6, 8.6, t);
      const radO = lerp(11.2, 8.2, t);
      const wArr = t < 0.25 ? [0.70, 0.30, 0, 0] : [1, 0, 0, 0];
      const tile = t < 0.22 ? TILE.MAIL : TILE.IRON;
      const ring = [];
      for (let i = 0; i < tSegs; i++) {
        const a = (i / tSegs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const keel = ca > 0 ? Math.pow(ca, 3) * 1.4 : 0;
        ring.push({
          p: TF.pt(d, ca * radF + keel, sa * radO),
          uv: mapTile(tile, i / tSegs, t),
          j: jArr, w: wArr
        });
      }
      rings.push(ring);
    }
    q.addGrid(rings, true, TF === RT);
  }

  // 3. ICONIC DRAPED TATTERED CRIMSON WAR-TABARD (Front & Back multi-pleat cloth with jagged V-torn hem!)
  // Double-sided with real 3D thickness (front face + back face) so it NEVER disappears from any angle!
  for (const [dirSign, baseFwd, maxDrop] of [[+1, 14.4, -64.0], [-1, -13.6, -68.0]]) {
    const cols = 9;
    const rows = 8;
    // Jagged torn bottom hem heights matching Image #3 tattered battle-cloth!
    const hemMod = [0.74, 0.88, 0.68, 0.96, 1.00, 0.82, 0.94, 0.72, 0.64];
    for (const faceOut of [+1, -1]) {
      const grid = [];
      for (let r = 0; r < rows; r++) {
        const tv = r / (rows - 1);
        const row = [];
        for (let c = 0; c < cols; c++) {
          const cu = c / (cols - 1);
          const xNorm = (cu - 0.5) * 2; // -1..+1
          const drop = lerp(-1.5, maxDrop * hemMod[c], tv);
          const halfW = lerp(10.5, 13.2, tv);
          const lf = xNorm * halfW;
          // Natural vertical cloth pleats + slight outward flutter as cloth falls!
          const pleat = Math.sin(cu * Math.PI * 5 + dirSign) * (0.6 + tv * 1.6);
          const flare = tv * tv * 4.8 + Math.cos(xNorm * Math.PI * 0.5) * 1.8;
          const fw = baseFwd + dirSign * (flare + pleat + faceOut * 0.55);
          // Blend pelvis & thigh weights smoothly so tabard sways naturally during run/combat!
          const wPelv = clamp(1 - tv * 0.55, 0.45, 1);
          const wTh = 1 - wPelv;
          const jj = xNorm >= 0 ? [2, 3, 10, 0] : [2, 10, 3, 0];
          const ww = [wPelv, wTh * 0.75, wTh * 0.25, 0];
          row.push({ p: P.pt(drop, fw, lf), uv: mapTile(TILE.TABARD, cu, tv), j: jj, w: ww });
        }
        grid.push(row);
      }
      q.addGrid(grid, false, (dirSign * faceOut) < 0);
    }
  }

  // 4. HERO RELIEF STRIPS (StripMesh — dragonStrips LOD!)
  // 4a. Heavy Diagonal Leather Belt + Antique-Bronze Buckle + Hanging Iron Hip Ring (Image #3!)
  const beltPts = [];
  for (let k = 0; k < 11; k++) {
    const t = k / 10;
    const ang = lerp(-Math.PI, Math.PI, t);
    const diagTilt = Math.sin(ang - 0.6) * 2.8;
    beltPts.push({
      center: P.pt(2.6 + diagTilt, Math.cos(ang) * 14.4, Math.sin(ang) * 17.2),
      right: P.dir(1, 0, 0),
      out: P.dir(0, Math.cos(ang), Math.sin(ang)),
      halfW: 3.1,
      thick: 1.5,
      ridge: 0.4,
      v: t, j: jP, w: wP
    });
  }
  s.addBevelPlate(beltPts, TILE.LEATHER, 6);

  // Bronze Center Buckle
  const bucklePts = [
    P.pt(-0.8, 15.8, -3.4),
    P.pt( 1.2, 16.5,  0.0),
    P.pt( 3.2, 15.8,  3.4)
  ];
  s.addBevelPlate(bucklePts.map((p, idx) => ({
    center: p, right: P.dir(1, 0, 0), out: P.dir(0, 1, 0),
    halfW: 3.2, thick: 1.6, ridge: 0.7, v: idx / 2, j: jP, w: wP
  })), TILE.BRONZE, 6);

  // Hanging Iron Ring on front-right hip (exact visual signature of Image #3!)
  const ringPts = [];
  for (let k = 0; k <= 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    ringPts.push({ p: P.pt(-4.5 + Math.cos(a) * 3.2, 16.2, -5.2 + Math.sin(a) * 3.2), sx: 0.75, sy: 0.75, v: k / 8, j: jP, w: wP });
  }
  s.sweep(ringPts, 6, (ang, _s, _sides, pt) => [Math.cos(ang) * pt.sx, Math.sin(ang) * pt.sy], TILE.IRON, P.dir(0, 1, 0), 1, false);

  // 4b. 4-Tier Layered Overlapping Flared Gothic Hip Tassets (Left & Right Thighs!)
  for (const [TF, jT] of [[LT, 3], [RT, 10]]) {
    const jArr = [jT, 2, 0, 0];
    for (let tier = 0; tier < 4; tier++) {
      const dBase = 4.5 + tier * 8.4;
      const flareO = 12.6 + tier * 1.05;
      const flareF = 11.4 + tier * 0.75;
      const wArr = tier === 0 ? [0.65, 0.35, 0, 0] : [0.90, 0.10, 0, 0];
      const pts = [];
      for (let k = 0; k < 7; k++) {
        const ang = lerp(-1.25, 1.35, k / 6); // wraps front-outer-back thigh!
        const dip = Math.cos(ang) * 2.8;
        pts.push({
          center: TF.pt(dBase + dip, Math.sin(ang) * flareF, Math.cos(ang) * flareO),
          right: TF.dir(1, 0, 0.2),
          out: TF.dir(-0.18, Math.sin(ang), Math.cos(ang)),
          halfW: 4.5,
          thick: 1.6,
          ridge: 0.9,
          v: k / 6, j: jArr, w: wArr
        });
      }
      s.addBevelPlate(pts, tier % 2 === 1 ? TILE.SCALES : TILE.IRON, 6);
    }
  }

  return { q, s };
}

// ============================================================================
// SLOT 4: GUANTES DE CENIZA VIVA (Slot_Gloves — Fluted Gothic Vambraces,
//         Spiked Elbow Cops, Layered Cuffs & Articulated Armored Gauntlets)
// ============================================================================
function buildGloves(frames) {
  const q = new MeshBuilder(true, 'quarters');
  const s = new MeshBuilder(true, 'strips');
  const RF = makeLimbFrame(frames, 27, 28, -1); // R Forearm (len 27.5)
  const LF = makeLimbFrame(frames, 36, 37, +1); // L Forearm (len 27.5)
  const RH = makeLimbFrame(frames, 28, 33, -1); // R Hand
  const LH = makeLimbFrame(frames, 37, 42, +1); // L Hand

  for (const [FA, HA, jF, jH, isR] of [[RF, RH, 27, 28, true], [LF, LH, 36, 37, false]]) {
    const jFA = [jF, jH, 0, 0], wFA = [1, 0, 0, 0];
    const jHA = [jH, jF, 0, 0], wHA = [1, 0, 0, 0];

    // 1. Contoured Armored Forearm Vambrace Shell (QuarterMesh)
    const vSegs = 12;
    const vRings = [];
    for (let r = 0; r <= 6; r++) {
      const t = r / 6;
      const d = lerp(-3.5, FA.len + 1.5, t);
      const rad = lerp(7.8, 5.6, t) + (r === 0 ? 1.4 : 0);
      const ring = [];
      for (let i = 0; i < vSegs; i++) {
        const a = (i / vSegs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const ridge = sa > 0 ? Math.pow(sa, 3) * 1.4 : 0;
        ring.push({
          p: FA.pt(d, ca * rad, sa * rad + ridge),
          uv: mapTile(t > 0.78 ? TILE.SCALES : TILE.IRON, i / vSegs, t),
          j: jFA, w: t > 0.85 ? [0.65, 0.35, 0, 0] : wFA
        });
      }
      vRings.push(ring);
    }
    q.addGrid(vRings, true, isR);

    // 2. Armored Gauntlet Hand & Articulated Fingers Block (QuarterMesh)
    const hSegs = 10;
    const hRings = [];
    for (let r = 0; r <= 5; r++) {
      const t = r / 5;
      const d = lerp(-1.0, 14.5, t);
      const radF = lerp(5.8, 2.2, Math.pow(t, 1.3));
      const radO = lerp(4.8, 1.6, Math.pow(t, 1.4));
      const ring = [];
      for (let i = 0; i < hSegs; i++) {
        const a = (i / hSegs) * Math.PI * 2;
        ring.push({
          p: HA.pt(d, Math.cos(a) * radF, Math.sin(a) * radO),
          uv: mapTile(t < 0.55 ? TILE.IRON : TILE.LEATHER, i / hSegs, t),
          j: jHA, w: wHA
        });
      }
      hRings.push(ring);
    }
    q.addGrid(hRings, true, isR);

    // 3. HERO RELIEF STRIPS (StripMesh — dragonStrips LOD!)
    // 3a. Pointed Spiked Gothic Elbow Cop flaring sharply off elbow!
    const copPts = [
      FA.pt(-8.8, -5.2, 6.4),
      FA.pt(-4.5, -2.5, 9.8),
      FA.pt( 1.2,  0.2, 10.6),
      FA.pt( 6.8,  1.2,  9.2),
      FA.pt(11.5,  1.4,  7.4)
    ];
    s.addBevelPlate(copPts.map((p, idx) => {
      const t = idx / (copPts.length - 1);
      return {
        center: p,
        right: FA.dir(0, 1, 0),
        out: FA.dir(-0.35 + t * 0.4, -0.25 + t * 0.35, 0.92),
        halfW: lerp(2.2, 6.2, Math.sin(t * Math.PI * 0.8 + 0.15)),
        thick: 1.75,
        ridge: 1.4,
        v: t, j: jFA, w: wFA
      };
    }), TILE.IRON, 6);

    // 3b. Raised Gothic Vambrace Dorsal Fin & Magma Seam Guard
    const finPts = [
      FA.pt( 6.0, 0.5, 8.6),
      FA.pt(14.5, 0.8, 8.4),
      FA.pt(23.5, 0.6, 7.6),
      FA.pt(28.5, 0.4, 6.8)
    ];
    s.addBevelPlate(finPts.map((p, idx) => {
      const t = idx / (finPts.length - 1);
      return {
        center: p,
        right: FA.dir(0, 1, 0),
        out: FA.dir(0, 0.15, 1),
        halfW: lerp(4.4, 3.2, t),
        thick: 1.6,
        ridge: 1.15,
        v: t, j: jFA, w: wFA
      };
    }), TILE.SCALES, 6);

    // 3c. Fluted Antique-Bronze Wrist Cuff & Armored Knuckle Bar
    const cuffPts = [];
    for (let k = 0; k < 7; k++) {
      const a = lerp(-1.5, 1.5, k / 6);
      cuffPts.push({
        center: FA.pt(FA.len - 2.2, Math.sin(a) * 6.4, Math.cos(a) * 6.8),
        right: FA.dir(1, 0, 0),
        out: FA.dir(0, Math.sin(a), Math.cos(a)),
        halfW: 2.4, thick: 1.2, ridge: 0.65, v: k / 6, j: jFA, w: wFA
      });
    }
    s.addBevelPlate(cuffPts, TILE.BRONZE, 6);

    const knuckPts = [
      HA.pt(5.2, -4.6, 4.4),
      HA.pt(6.2,  0.0, 5.4),
      HA.pt(5.2,  4.6, 4.4)
    ];
    s.addBevelPlate(knuckPts.map((p, idx) => ({
      center: p, right: HA.dir(1, 0, 0), out: HA.dir(0, 0, 1),
      halfW: 2.3, thick: 1.3, ridge: 0.8, v: idx / 2, j: jHA, w: wHA
    })), TILE.IRON, 6);
  }

  return { q, s };
}

// ============================================================================
// SLOT 5: BOTAS DE CENIZA VIVA (Slot_Boots — Tall Gothic Diamond Knee Poleyns,
//         Contoured Angular Greaves & Pointed Medieval Sabatons)
// ============================================================================
function buildBoots(frames) {
  const q = new MeshBuilder(true, 'quarters');
  const s = new MeshBuilder(true, 'strips');
  const LC = makeLimbFrame(frames, 4, 5, +1);   // L Calf (len 49.4)
  const RC = makeLimbFrame(frames, 11, 12, -1); // R Calf (len 49.4)
  const LF = makeLimbFrame(frames, 5, 6, +1);   // L Foot
  const RF = makeLimbFrame(frames, 12, 13, -1); // R Foot

  for (const [CF, FF, jC, jF, isR] of [[LC, LF, 4, 5, false], [RC, RF, 11, 12, true]]) {
    const jCA = [jC, jF, 0, 0], wCA = [1, 0, 0, 0];
    const jFA = [jF, jC, 0, 0], wFA = [1, 0, 0, 0];

    // 1. Contoured Gothic Shin Greave (QuarterMesh — extends solidly over ankle so zero gap!)
    const gSegs = 14;
    const gRings = [];
    for (let r = 0; r <= 7; r++) {
      const t = r / 7;
      const d = lerp(-2.5, CF.len + 7.4, t);
      const radF = lerp(9.2, 7.6, t) + Math.sin(t * Math.PI) * 1.4;
      const radO = lerp(8.6, 6.8, t) + Math.sin(t * Math.PI) * 1.1;
      const ring = [];
      for (let i = 0; i < gSegs; i++) {
        const a = (i / gSegs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const shinKeel = ca > 0 ? Math.pow(ca, 3) * 2.2 : 0;
        ring.push({
          p: CF.pt(d, ca * radF + shinKeel, sa * radO),
          uv: mapTile(t > 0.72 ? TILE.SCALES : TILE.IRON, i / gSegs, t),
          j: jCA, w: t > 0.78 ? [0.55, 0.45, 0, 0] : wCA
        });
      }
      gRings.push(ring);
    }
    q.addGrid(gRings, true, isR);

    // 2. Pointed Medieval Gothic Sabaton + Raised Armored Ankle Cup (QuarterMesh — grounded flat at z >= 0.0!)
    const fSegs = 12;
    const fRings = [];
    const footAxis = frames[jF].Y.clone();
    const footUp = new THREE.Vector3(0, 0, 1);
    const footOut = new THREE.Vector3().crossVectors(footUp, footAxis).normalize();
    if (footOut.x * (isR ? -1 : 1) < 0) footOut.negate();
    const ankleP = frames[jF].pos.clone();
    const fPt = (fw, up, oo) => [
      ankleP.x + footAxis.x * fw + footOut.x * oo,
      ankleP.y + footAxis.y * fw + footOut.y * oo,
      Math.max(0.0, ankleP.z + up)
    ];
    const sabSpecs = [
      // [fw, zCenter, hUp, hDown, halfW, v]
      [-8.2, -2.0, 10.6, 8.2, 6.6, 0.00], // Raised ankle heel collar fusing seamlessly inside greave!
      [-1.0, -2.4, 10.2, 7.8, 7.0, 0.22],
      [ 6.2, -4.4,  7.6, 6.2, 6.8, 0.46],
      [13.8, -6.6,  5.0, 4.6, 5.9, 0.70],
      [21.2, -8.4,  3.2, 3.0, 4.1, 0.88],
      [25.8, -9.8,  1.4, 1.4, 1.4, 1.00]
    ];
    for (const [fw, zc, hu, hd, hw, tv] of sabSpecs) {
      const ring = [];
      for (let i = 0; i < fSegs; i++) {
        const a = (i / fSegs) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const dz = ca >= 0 ? ca * hu + Math.pow(ca, 3) * 0.9 : ca * hd;
        ring.push({
          p: fPt(fw, zc + dz, sa * hw),
          uv: mapTile(tv > 0.78 ? TILE.BRONZE : TILE.IRON, i / fSegs, tv),
          j: jFA, w: tv < 0.25 ? [0.65, 0.35, 0, 0] : wFA
        });
      }
      fRings.push(ring);
    }
    q.addGrid(fRings, true, isR);

    // 3. HERO RELIEF STRIPS (StripMesh — dragonStrips LOD!)
    // 3a. TALL POINTED GOTHIC DIAMOND KNEE POLEYN (exact iconic silhouette from Image #3!)
    const kneePts = [
      CF.pt(-9.5,  8.8, 0.0), // Tall upper diamond point guarding lower thigh!
      CF.pt(-3.5, 11.8, 0.0),
      CF.pt( 2.8, 13.0, 0.0), // Broad projecting knee apex!
      CF.pt( 9.2, 11.8, 0.0),
      CF.pt(14.8,  9.8, 0.0)
    ];
    s.addBevelPlate(kneePts.map((p, idx) => {
      const t = idx / (kneePts.length - 1);
      const diam = Math.sin(t * Math.PI);
      return {
        center: p,
        right: CF.dir(0, 0, 1),
        out: CF.dir(-0.2 + t * 0.35, 0.96, 0),
        halfW: lerp(1.6, 9.6, diam),
        thick: lerp(1.3, 2.5, diam),
        bow: 2.2 * diam,
        ridge: 1.8 * diam,
        v: t, j: jCA, w: wCA
      };
    }), TILE.IRON, 8);

    // 3b. Sharp Vertical Shin Crest Blade running from knee poleyn down to ankle!
    const shinPts = [
      CF.pt(12.0, 11.2, 0),
      CF.pt(23.5, 11.4, 0),
      CF.pt(35.0, 10.0, 0),
      CF.pt(45.5,  8.2, 0)
    ];
    s.addBevelPlate(shinPts.map((p, idx) => {
      const t = idx / (shinPts.length - 1);
      return {
        center: p,
        right: CF.dir(0, 0, 1),
        out: CF.dir(0, 1, 0),
        halfW: lerp(4.8, 2.6, t),
        thick: 1.6,
        bow: 1.2,
        ridge: 1.4,
        v: t, j: jCA, w: wCA
      };
    }), TILE.IRON, 6);

    // 3c. Outer Calf Wing Flanges + Sabaton Armored Toe Cap Plate
    const wingPts = [
      CF.pt( 3.0, -1.5,  9.4),
      CF.pt(16.0, -2.5, 10.0),
      CF.pt(32.0, -2.0,  8.6),
      CF.pt(44.0, -1.0,  7.0)
    ];
    s.addBevelPlate(wingPts.map((p, idx) => {
      const t = idx / (wingPts.length - 1);
      return {
        center: p,
        right: CF.dir(0, 1, 0),
        out: CF.dir(0, -0.15, 1),
        halfW: lerp(5.2, 2.8, t),
        thick: 1.4,
        ridge: 0.9,
        v: t, j: jCA, w: wCA
      };
    }), TILE.SCALES, 6);

    const toeCap = [
      fPt( 8.0, -1.8, 0),
      fPt(15.5, -3.8, 0),
      fPt(22.5, -6.2, 0),
      fPt(26.8, -8.5, 0)
    ];
    s.addBevelPlate(toeCap.map((p, idx) => {
      const t = idx / (toeCap.length - 1);
      return {
        center: p,
        right: [footOut.x, footOut.y, footOut.z],
        out: [footAxis.x * 0.45, footAxis.y * 0.45, 0.90],
        halfW: lerp(5.8, 1.4, t),
        thick: 1.3,
        ridge: 0.9,
        v: t, j: jFA, w: wFA
      };
    }), TILE.IRON, 6);
  }

  return { q, s };
}

// ============================================================================
// WEAPON: ESPADA DE CENIZA VIVA (wpn_ceniza_viva.glb)
// Aligned to knife_gdf: blade extends down -Y (-12..-174), WIDE along Z, THIN along X!
// ============================================================================
function buildSword() {
  const q = new MeshBuilder(false, 'quarters');
  const s = new MeshBuilder(false, 'strips');

  // 1. Sculpted Double-Beveled Forged Damascus Broadsword Blade (QuarterMesh)
  // Mapped to TILE.BLADE where u runs hilt->tip and v runs edge(-Z)->core(0)->edge(+Z)!
  const bladeStations = [
    // [y, halfZ(width), halfX(thick), u]
    [-12,  12.0, 4.6, 0.00],
    [-28,  14.8, 4.4, 0.12],
    [-52,  14.2, 4.1, 0.28],
    [-82,  13.2, 3.8, 0.48],
    [-114, 12.0, 3.4, 0.68],
    [-144, 10.0, 2.8, 0.85],
    [-162,  5.6, 1.8, 0.94],
    [-176,  0.3, 0.3, 1.00]
  ];
  // 8-point diamond-hex beveled broadsword cross-section (razor edges at ±Z, raised bevel ridges at ±0.55Z, recessed molten fuller at 0!)
  const secPts = [
    [ 0.00, +1.00, 1.00], // sharp +Z edge
    [+0.92, +0.46, 0.78], // +X upper bevel ridge
    [+0.68,  0.00, 0.50], // +X recessed molten lava fuller center!
    [+0.92, -0.46, 0.22], // +X lower bevel ridge
    [ 0.00, -1.00, 0.00], // sharp -Z edge
    [-0.92, -0.46, 0.22], // -X lower bevel ridge
    [-0.68,  0.00, 0.50], // -X recessed molten lava fuller center!
    [-0.92, +0.46, 0.78]  // -X upper bevel ridge
  ];
  const bladeRings = bladeStations.map(([y, hz, hx, u]) =>
    secPts.map(([fx, fz, v]) => ({
      p: [fx * hx, y, fz * hz],
      uv: mapTile(TILE.BLADE, u, v)
    }))
  );
  q.addGrid(bladeRings, true, false);

  // 2. Crimson Leather-Wrapped Grip (QuarterMesh, y = +2 .. +28)
  const gRings = [];
  for (let r = 0; r <= 6; r++) {
    const t = r / 6;
    const y = lerp(2.0, 28.0, t);
    const rx = lerp(3.4, 2.8, Math.sin(t * Math.PI) * 0.3);
    const rz = rx * 1.28;
    const ring = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ring.push({ p: [Math.cos(a) * rx, y, Math.sin(a) * rz], uv: mapTile(TILE.TABARD, i / 10, t * 0.7) });
    }
    gRings.push(ring);
  }
  q.addGrid(gRings, true, true);

  // 3. HERO RELIEF STRIPS (StripMesh — dragonStrips LOD!)
  // 3a. Winged Gothic Forged Crossguard (flaring sweeping wings ±31 cm along Z!)
  for (const side of [-1, 1]) {
    const guardPts = [
      { p: [0,  -4.0, side *  1.5], sx: 6.4, sy: 7.4, v: 0.0 },
      { p: [0,  -5.5, side *  9.5], sx: 5.8, sy: 6.8, v: 0.25 },
      { p: [0,  -9.5, side * 19.5], sx: 4.5, sy: 5.5, v: 0.55 },
      { p: [0, -14.8, side * 27.5], sx: 2.8, sy: 3.6, v: 0.82 },
      { p: [0, -19.5, side * 32.0], sx: 0.9, sy: 1.2, v: 1.0 }
    ];
    s.sweep(guardPts, 8, (ang, _s, _sides, pt) => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      return [ca * pt.sx * (1 + 0.14 * Math.cos(ang * 4)), sa * pt.sy];
    }, TILE.BRONZE, [1, 0, 0], 1, side < 0);

    // Secondary swept gothic crossguard spur curving back toward hilt
    const spurPts = [
      { p: [0, -2.5, side * 12.0], sx: 3.2, sy: 3.0, v: 0.0 },
      { p: [0,  1.8, side * 20.5], sx: 2.2, sy: 2.0, v: 0.5 },
      { p: [0,  4.8, side * 26.2], sx: 0.7, sy: 0.7, v: 1.0 }
    ];
    s.sweep(spurPts, 6, (ang, _s, _sides, pt) => [Math.cos(ang) * pt.sx, Math.sin(ang) * pt.sy], TILE.IRON, [1, 0, 0], 1, side < 0);

    // 3 PAIRS OF FORGED BROAD SAWTOOTH SERRATION FANGS fused deep into lower blade edges (Image #3!)
    for (let f = 0; f < 3; f++) {
      const yBase = -26 - f * 24;
      const zRoot = 13.0 - f * 0.4;
      const fangPts = [
        { p: [0, yBase + 10.5, side * (zRoot - 7.2)], sx: 3.6, sy: 8.6, v: 0.0 },
        { p: [0, yBase +  1.5, side * (zRoot + 0.8)], sx: 2.5, sy: 5.2, v: 0.5 },
        { p: [0, yBase -  8.5, side * (zRoot + 6.8 - f * 0.8)], sx: 0.55, sy: 0.90, v: 1.0 }
      ];
      s.sweep(fangPts, 6, (ang, _s, _sides, pt) => [Math.cos(ang) * pt.sx, Math.sin(ang) * pt.sy], TILE.IRON, [1, 0, 0], 1, side < 0);
    }
  }

  // 3b. Blazing Glowing Ruby-Ember Crossguard Heart Diamond (Tile MAGMA!)
  const heartPts = [
    { p: [0,  2.5, 0], sx: 1.2, sy: 1.2, v: 0.0 },
    { p: [0, -5.5, 0], sx: 7.4, sy: 7.6, v: 0.5 },
    { p: [0,-13.5, 0], sx: 1.2, sy: 1.2, v: 1.0 }
  ];
  s.sweep(heartPts, 6, (ang, _s, _sides, pt) => [Math.cos(ang) * pt.sx, Math.sin(ang) * pt.sy], TILE.MAGMA, [0, 0, 1], 1, false);

  // 3c. Faceted Gothic Pommel Cage + Glowing Ember Diamond Pommel Stone!
  const pomPts = [
    { p: [0, 26.5, 0], sx: 4.2, sy: 4.8, v: 0.0 },
    { p: [0, 32.5, 0], sx: 5.8, sy: 6.6, v: 0.45 },
    { p: [0, 39.5, 0], sx: 2.2, sy: 2.6, v: 0.85 },
    { p: [0, 42.5, 0], sx: 0.6, sy: 0.6, v: 1.0 }
  ];
  s.sweep(pomPts, 6, (ang, _s, _sides, pt) => [Math.cos(ang) * pt.sx, Math.sin(ang) * pt.sy], TILE.BRONZE, [0, 0, 1], 1, false);
  const pomGem = [
    { p: [0, 30.0, 0], sx: 1.0, sy: 1.0, v: 0.0 },
    { p: [0, 33.8, 0], sx: 6.1, sy: 4.2, v: 0.5 },
    { p: [0, 37.6, 0], sx: 1.0, sy: 1.0, v: 1.0 }
  ];
  s.sweep(pomGem, 6, (ang, _s, _sides, pt) => [Math.cos(ang) * pt.sx, Math.sin(ang) * pt.sy], TILE.MAGMA, [0, 0, 1], 1, false);

  return { q, s };
}

// ============================================================================
// SHIELD: ESCUDO DE CENIZA VIVA (shd_ceniza_viva.glb)
// Balanced heroic 0.78x scale in hand_bofdgne01 basis so it complements the
// chest bronze chevron and displays the roaring horned dragon head cleanly!
// ============================================================================
function buildShield() {
  const q = new MeshBuilder(false, 'quarters');
  const s = new MeshBuilder(false, 'strips');
  const R = [0.54, 0.84, 0];
  const F = [0.84, -0.54, 0];
  const U = [0, 0, 1];
  const SC = 0.78;
  const pt = (r, f, u) => [
    R[0] * r * SC + F[0] * (f * SC + 2.5) + U[0] * (u * SC + 4.0),
    R[1] * r * SC + F[1] * (f * SC + 2.5) + U[1] * (u * SC + 4.0),
    U[2] * (u * SC + 4.0)
  ];
  const dir = (r, f, u) => {
    const v = new THREE.Vector3(R[0] * r + F[0] * f + U[0] * u, R[1] * r + F[1] * f + U[1] * u, u).normalize();
    return [v.x, v.y, v.z];
  };

  // 1. Heavy Curved Gothic Heater Shield Body (QuarterMesh — crisp non-stretched dark iron plates!)
  const rows = 9, cols = 9;
  const uVals = [-48, -32, -16, 0, 16, 32, 46, 58, 68];
  const wVals = [  2,  16,  28, 37, 43, 45, 42, 34, 18];
  const bowVals = [0,   4,   7,  9, 10,  9,  7,  5,  2];

  for (const isFront of [true, false]) {
    const grid = [];
    for (let r = 0; r < rows; r++) {
      const tv = r / (rows - 1);
      const u = uVals[r], hw = wVals[r], bow = bowVals[r];
      const row = [];
      for (let c = 0; c < cols; c++) {
        const cu = c / (cols - 1);
        const rn = (cu - 0.5) * 2;
        const rr = rn * hw;
        const arch = (1 - rn * rn) * bow;
        const topDip = (r >= 7) ? -Math.abs(rn) * 6.0 : 0;
        const fPos = isFront ? (11.5 + arch + (1 - Math.abs(rn)) * 3.5) : (6.5 + arch * 0.7);
        // Planar UVs proportional to shield coords so iron/magma cracks NEVER stretch vertically!
        const uPlanar = clamp(0.5 + rr / 100, 0.04, 0.96);
        const vPlanar = clamp((u + 52) / 126, 0.04, 0.96);
        row.push({
          p: pt(rr, fPos, u + topDip),
          uv: mapTile(isFront ? TILE.IRON : TILE.LEATHER, uPlanar, vPlanar)
        });
      }
      grid.push(row);
    }
    q.addGrid(grid, false, !isFront);
  }

  // 2. HERO RELIEF STRIPS (StripMesh — dragonStrips LOD!)
  // 2a. Thick Forged Dark-Iron & Antique-Bronze Outer Shield Rim Frame
  for (const side of [-1, 1]) {
    const rimPts = uVals.map((u, idx) => {
      const t = idx / (uVals.length - 1);
      const hw = wVals[idx];
      const topDip = idx >= 7 ? -6.0 : 0;
      return {
        center: pt(side * hw, 11.2, u + topDip),
        right: dir(side * 0.85, 0.25, 0.35),
        out: dir(side * 0.3, 0.95, 0),
        halfW: 3.0, thick: 2.2, ridge: 1.1, v: t
      };
    });
    s.addBevelPlate(rimPts, TILE.BRONZE, 6);
  }

  // 2b. SCULPTED 3D ROARING HORNED DRAGON-HEAD BOSS ON SHIELD FACE (Image #3!)
  const bossRows = [
    [-24,  7.0, 21.0, 4.0],
    [ -8, 14.5, 22.0, 4.8],
    [ 10, 22.5, 28.5, 6.2],
    [ 26, 27.0, 29.8, 6.8],
    [ 42, 22.5, 25.5, 5.6],
    [ 56, 11.0, 19.5, 3.6],
    [ 64,  2.5, 15.5, 2.0]
  ];
  s.addBevelPlate(bossRows.map(([u, hw, fo, th], idx) => ({
    center: pt(0, fo, u),
    right: R,
    out: F,
    halfW: hw * SC,
    thick: th * SC,
    bow: hw * 0.22 * SC,
    ridge: 3.2 * SC,
    v: idx / (bossRows.length - 1)
  })), TILE.IRON, 8);

  // Sculpted Dragon Brow Ridges, Cheek Plates, Fangs, Blazing Eyes & 6 Radiating Horns
  for (const side of [-1, 1]) {
    const cheek = [
      pt(side *  4.5, 26.5,  2.0),
      pt(side * 14.5, 27.0, 12.0),
      pt(side * 24.5, 24.5, 24.0),
      pt(side * 28.0, 20.5, 36.0)
    ];
    s.addBevelPlate(cheek.map((p, idx) => ({
      center: p, right: U, out: dir(side * 0.35, 0.92, 0),
      halfW: 4.6, thick: 2.4, ridge: 1.5, v: idx / 3
    })), TILE.IRON, 6);

    // Sharp Jagged Dragon Fangs biting cleanly across the blazing roaring furnace maw!
    addHorn(s, [
      pt(side * 5.6, 30.8,  5.5),
      pt(side * 5.2, 31.8, -0.2),
      pt(side * 4.4, 31.2, -6.5)
    ], 2.1, 0.35, 6, TILE.HORN, [0, 0, 0, 0], [1, 0, 0, 0], F);
    addHorn(s, [
      pt(side * 11.4, 29.2,  8.0),
      pt(side * 10.6, 30.2,  2.8),
      pt(side *  9.6, 29.6, -2.5)
    ], 1.7, 0.30, 6, TILE.HORN, [0, 0, 0, 0], [1, 0, 0, 0], F);

    // BLAZING FIERCE ANGLED DRAGON EYE SLIT (Tile MAGMA!)
    const eye = [
      { p: pt(side *  4.6, 30.8, 22.0), sx: 1.2, sy: 0.9, v: 0.0 },
      { p: pt(side * 12.0, 29.8, 26.5), sx: 2.3, sy: 1.5, v: 0.5 },
      { p: pt(side * 18.8, 26.2, 31.0), sx: 0.9, sy: 0.7, v: 1.0 }
    ];
    s.sweep(eye, 6, (ang, _s, _sides, p) => [Math.cos(ang) * p.sx, Math.sin(ang) * p.sy], TILE.MAGMA, U, 1, side < 0);

    // 3 RADIATING CURVED HORNS PER SIDE (6 horns framing the roaring dragon head!)
    addHorn(s, [
      pt(side * 15.0, 24.0, 42.0),
      pt(side * 25.0, 24.5, 54.0),
      pt(side * 35.0, 23.0, 67.0),
      pt(side * 42.0, 20.5, 78.0),
      pt(side * 44.5, 18.0, 85.0)
    ], 4.2, 0.45, 8, TILE.HORN, [0, 0, 0, 0], [1, 0, 0, 0], F);

    addHorn(s, [
      pt(side * 24.0, 22.0, 27.0),
      pt(side * 35.5, 21.5, 33.5),
      pt(side * 45.5, 19.5, 41.0),
      pt(side * 52.0, 17.5, 47.0)
    ], 3.5, 0.40, 6, TILE.HORN, [0, 0, 0, 0], [1, 0, 0, 0], F);

    addHorn(s, [
      pt(side * 21.5, 20.5,  8.0),
      pt(side * 32.5, 19.0,  2.0),
      pt(side * 40.5, 16.5, -6.0),
      pt(side * 44.0, 14.5,-13.0)
    ], 2.9, 0.35, 6, TILE.HORN, [0, 0, 0, 0], [1, 0, 0, 0], F);
  }

  // ANGULAR SNARLING ROARING FURNACE MAW (sharp inverted-V snarling dragon jaws glowing with lava!)
  const maw = [
    { p: pt(-15.5, 25.0, -3.5), sx: 1.4, sy: 1.4, v: 0.0 },
    { p: pt( -8.5, 27.4,  2.2), sx: 2.8, sy: 3.4, v: 0.25 },
    { p: pt(  0.0, 28.4, -6.5), sx: 4.8, sy: 4.8, v: 0.50 },
    { p: pt(  8.5, 27.4,  2.2), sx: 2.8, sy: 3.4, v: 0.75 },
    { p: pt( 15.5, 25.0, -3.5), sx: 1.4, sy: 1.4, v: 1.0 }
  ];
  s.sweep(maw, 6, (ang, _s, _sides, p) => [Math.cos(ang) * p.sx, Math.sin(ang) * p.sy], TILE.MAGMA, U, 1, false);

  // Forearm grip handle on the back of shield
  const handle = [
    { p: pt(0, 4.5, -4), sx: 2.0, sy: 2.0, v: 0.0 },
    { p: pt(0, -1.5, 8), sx: 2.0, sy: 2.0, v: 0.5 },
    { p: pt(0, 4.5, 20), sx: 2.0, sy: 2.0, v: 1.0 }
  ];
  s.sweep(handle, 6, (ang, _s, _sides, p) => [Math.cos(ang) * p.sx, Math.sin(ang) * p.sy], TILE.LEATHER, R, 1, false);

  return { q, s };
}

// ============================================================================
// WINGS: ALAS DE CENIZA VIVA (wing_ceniza_viva.glb)
// 13-bone skinned organic skeletal draconic wings with smooth looping Flap clip!
// Attached to Bone05 (X=left/right span, +Y=back, +Z=up).
// ============================================================================
function buildWingsDocument(doc, buffer, wingMat) {
  const muRoot = doc.createNode('MU_Root')
    .setRotation([-Math.SQRT1_2, 0, 0, Math.SQRT1_2])
    .setScale([0.01, 0.01, 0.01]);
  doc.getRoot().getDefaultScene().addChild(muRoot);

  // 13-joint wing skeleton hierarchy
  // 0: WingRoot
  // Left (+X):  1:L_Shoulder -> 2:L_Elbow -> 3:L_Wrist -> (4:L_Tip1, 5:L_Tip2, 6:L_Tip3)
  // Right (-X): 7:R_Shoulder -> 8:R_Elbow -> 9:R_Wrist -> (10:R_Tip1, 11:R_Tip2, 12:R_Tip3)
  const jSpec = [
    ['WingRoot',   -1, [   0,  0,   0]],
    ['L_Shoulder',  0, [  10,  8,  16]],
    ['L_Elbow',     1, [  34, 12,  46]], // world [44, 20, 62]
    ['L_Wrist',     2, [  40, 10,  58]], // world [84, 30, 120] (high soaring apex!)
    ['L_TipOuter',  3, [  58, 12, -26]], // world [142, 42, 94]
    ['L_TipMid',    3, [  38,  8, -88]], // world [122, 38, 32]
    ['L_TipInner',  3, [  -6,  2,-142]], // world [78, 32, -22]
    ['R_Shoulder',  0, [ -10,  8,  16]],
    ['R_Elbow',     7, [ -34, 12,  46]],
    ['R_Wrist',     8, [ -40, 10,  58]],
    ['R_TipOuter',  9, [ -58, 12, -26]],
    ['R_TipMid',    9, [ -38,  8, -88]],
    ['R_TipInner',  9, [   6,  2,-142]]
  ];
  const jNodes = jSpec.map(([name, _p, tr]) => doc.createNode(name).setTranslation(tr));
  for (let i = 0; i < jSpec.length; i++) {
    const pIdx = jSpec[i][1];
    if (pIdx < 0) muRoot.addChild(jNodes[i]);
    else jNodes[pIdx].addChild(jNodes[i]);
  }
  // Compute bind-pose world positions & IBMs
  const worldPos = [];
  const ibms = new Float32Array(jNodes.length * 16);
  for (let i = 0; i < jSpec.length; i++) {
    const pIdx = jSpec[i][1];
    const tr = jSpec[i][2];
    const wp = pIdx < 0 ? [...tr] : [worldPos[pIdx][0] + tr[0], worldPos[pIdx][1] + tr[1], worldPos[pIdx][2] + tr[2]];
    worldPos.push(wp);
    const m = new THREE.Matrix4().makeTranslation(-wp[0], -wp[1], -wp[2]);
    ibms.set(m.elements, i * 16);
  }

  const boneMesh = new MeshBuilder(true, 'plain');
  const membMesh = new MeshBuilder(true, 'plain');

  const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const quadBezier = (a, b, c, t) => {
    const u = 1 - t;
    return [
      u * u * a[0] + 2 * u * t * b[0] + t * t * c[0],
      u * u * a[1] + 2 * u * t * b[1] + t * t * c[1],
      u * u * a[2] + 2 * u * t * b[2] + t * t * c[2]
    ];
  };

  for (const side of [+1, -1]) {
    const base = side > 0 ? 1 : 7;
    const jSh = base, jEl = base + 1, jWr = base + 2, jT1 = base + 3, jT2 = base + 4, jT3 = base + 5;
    const pSh = worldPos[jSh];
    const pEl = worldPos[jEl];
    const pWr = worldPos[jWr];

    // 1. Gnarled Organic S-Arched Skeletal Wing Arm: Root -> Shoulder -> Curved Elbow -> High Arched Wrist Apex!
    const armPts = [
      { p: [side * 4, 4, 8],                                          sx: 4.8, sy: 4.4, v: 0.00, j: [0, jSh, 0, 0], w: [0.5, 0.5, 0, 0] },
      { p: pSh,                                                       sx: 5.8, sy: 5.0, v: 0.14, j: [jSh, 0, 0, 0], w: [1, 0, 0, 0] },
      { p: [lerp(pSh[0], pEl[0], 0.52), pSh[1] + 8, pSh[2] + 30],     sx: 5.0, sy: 4.3, v: 0.34, j: [jSh, jEl, 0, 0], w: [0.5, 0.5, 0, 0] },
      { p: [pEl[0] - side * 4, pEl[1] + 2, pEl[2] + 8],               sx: 5.8, sy: 4.8, v: 0.52, j: [jEl, jSh, 0, 0], w: [0.85, 0.15, 0, 0] },
      { p: [lerp(pEl[0], pWr[0], 0.55) - side * 5, pEl[1] + 6, lerp(pEl[2], pWr[2], 0.55) + 12], sx: 4.5, sy: 3.9, v: 0.76, j: [jEl, jWr, 0, 0], w: [0.45, 0.55, 0, 0] },
      { p: pWr,                                                       sx: 5.2, sy: 4.5, v: 1.00, j: [jWr, jEl, 0, 0], w: [0.85, 0.15, 0, 0] }
    ];
    boneMesh.sweep(armPts, 8, (ang, _s, _sides, pt) => {
      const f = 1 + 0.12 * Math.cos(ang * 4);
      return [Math.cos(ang) * pt.sx * f, Math.sin(ang) * pt.sy * f];
    }, WING_TILE.BONE, [0, 1, 0], 1, side < 0);

    // 2. Curved Wrist Apex Talon Claw + 3 Jagged Dorsal Bone Spines along leading edge (Image #3!)
    const clawPts = [
      pWr,
      [pWr[0] + side * 6,  pWr[1] - 4, pWr[2] + 18],
      [pWr[0] - side * 2,  pWr[1] - 8, pWr[2] + 32],
      [pWr[0] - side * 12, pWr[1] - 10, pWr[2] + 40]
    ];
    addHorn(boneMesh, clawPts, 3.8, 0.4, 6, WING_TILE.BONE, [jWr, 0, 0, 0], [1, 0, 0, 0], [0, 1, 0]);

    // Leading-edge dorsal spikes
    const spikeAnchors = [
      [lerp3(pSh, pEl, 0.65), [side * -6, 2, 16], jSh],
      [pEl,                   [side * -4, 4, 22], jEl],
      [lerp3(pEl, pWr, 0.55), [side *  2, 4, 20], jEl]
    ];
    for (const [anc, off, jb] of spikeAnchors) {
      addHorn(boneMesh, [
        anc,
        [anc[0] + off[0] * 0.55, anc[1] + off[1] * 0.55, anc[2] + off[2] * 0.55],
        [anc[0] + off[0],        anc[1] + off[1],        anc[2] + off[2]]
      ], 2.4, 0.3, 6, WING_TILE.BONE, [jb, 0, 0, 0], [1, 0, 0, 0], [0, 1, 0]);
    }

    // 3. 4 Radiating Curved Skeletal Wing-Finger Ribs (Sweeping from Wrist to Dramatic Scalloped Tips!)
    const fingerSpecs = [
      {
        start: pWr,
        mid:   [side * 126, 36, 108],
        end:   [side * 144, 42, -52],
        r0: 3.8, r1: 0.45, jA: jWr, jB: jT1
      },
      {
        start: pWr,
        mid:   [side * 116, 34, 64],
        end:   [side * 120, 38, -42],
        r0: 3.1, r1: 0.40, jA: jWr, jB: jT2
      },
      {
        start: pWr,
        mid:   [side * 90, 30, 44],
        end:   [side * 78, 32, -32],
        r0: 2.7, r1: 0.38, jA: jWr, jB: jT3
      },
      {
        start: lerp3(pEl, pWr, 0.45),
        mid:   [side * 56, 24, 16],
        end:   [side * 38, 22, -46],
        r0: 2.5, r1: 0.35, jA: jEl, jB: jT3
      }
    ];

    const fingerCurves = fingerSpecs.map(fs => {
      const nS = 9;
      const curve = [];
      for (let k = 0; k < nS; k++) {
        const t = k / (nS - 1);
        const p = quadBezier(fs.start, fs.mid, fs.end, t);
        const wB = t * t;
        curve.push({ p, t, j: [fs.jA, fs.jB, 0, 0], w: [1 - wB, wB, 0, 0] });
      }
      const tubePts = curve.map(c => ({
        p: c.p,
        sx: lerp(fs.r0, fs.r1, Math.pow(c.t, 0.72)),
        sy: lerp(fs.r0, fs.r1, Math.pow(c.t, 0.72)) * 0.85,
        v: c.t, j: c.j, w: c.w
      }));
      boneMesh.sweep(tubePts, 6, (ang, _s, _sides, pt) => [Math.cos(ang) * pt.sx, Math.sin(ang) * pt.sy], WING_TILE.BONE, [0, 1, 0], 1, side < 0);
      return curve;
    });

    const rootCurve = [];
    for (let k = 0; k < 9; k++) {
      const t = k / 8;
      rootCurve.push({
        p: lerp3(pSh, [side * 12, 16, -24], t),
        t, j: [jSh, 0, 0, 0], w: [1 - t * 0.4, t * 0.4, 0, 0]
      });
    }

    // 4. ORGANIC VEINED FIRE-LIT WING MEMBRANES (4 curved scalloped bays per wing!)
    const bays = [
      [fingerCurves[0], fingerCurves[1], 0.24],
      [fingerCurves[1], fingerCurves[2], 0.26],
      [fingerCurves[2], fingerCurves[3], 0.28],
      [fingerCurves[3], rootCurve,       0.22]
    ];
    for (let bIdx = 0; bIdx < bays.length; bIdx++) {
      const [cA, cB, scallopDepth] = bays[bIdx];
      const rows = cA.length;
      const cols = 7;
      const grid = [];
      for (let r = 0; r < rows; r++) {
        const tv = r / (rows - 1);
        const row = [];
        for (let c = 0; c < cols; c++) {
          const cu = c / (cols - 1);
          const aP = cA[r].p, bP = cB[r].p;
          const arch = Math.sin(cu * Math.PI);
          const lift = arch * tv * tv * scallopDepth * 115.0;
          const billow = arch * Math.sin(tv * Math.PI) * 8.5;
          const p = [
            lerp(aP[0], bP[0], cu),
            lerp(aP[1], bP[1], cu) + billow,
            lerp(aP[2], bP[2], cu) + lift
          ];
          const jj = [cA[r].j[0], cA[r].j[1], cB[r].j[0], cB[r].j[1]];
          const ww = [cA[r].w[0] * (1 - cu), cA[r].w[1] * (1 - cu), cB[r].w[0] * cu, cB[r].w[1] * cu];
          const uTile = (bIdx + cu) / 4;
          row.push({ p, uv: mapTile(WING_TILE.MEMBRANE, uTile, tv), j: jj, w: ww });
        }
        grid.push(row);
      }
      membMesh.addGrid(grid, false, side < 0);
    }
  }

  const wingSkin = doc.createSkin('WingSkin')
    .setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibms).setBuffer(buffer));
  for (const jn of jNodes) wingSkin.addJoint(jn);

  const bRes = boneMesh.toPrimitive(doc, buffer, wingMat);
  const mRes = membMesh.toPrimitive(doc, buffer, wingMat);
  const mesh = doc.createMesh('wing_ceniza_viva').addPrimitive(bRes.prim).addPrimitive(mRes.prim);
  const meshNode = doc.createNode('wing_ceniza_viva').setMesh(mesh).setSkin(wingSkin);
  muRoot.addChild(meshNode);

  // 5. Smooth Heavy Draconic `Flap` Animation Clip (2.4s loop, 25 keyframes!)
  const nKeys = 25;
  const dur = 2.4;
  const times = new Float32Array(nKeys);
  for (let k = 0; k < nKeys; k++) times[k] = (k / (nKeys - 1)) * dur;
  const timeAcc = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer);
  const anim = doc.createAnimation('Flap');

  const addRotChannel = (jIdx, fn) => {
    const out = new Float32Array(nKeys * 4);
    const qTmp = new THREE.Quaternion();
    const eTmp = new THREE.Euler();
    for (let k = 0; k < nKeys; k++) {
      const ph = (k / (nKeys - 1)) * Math.PI * 2;
      const [rx, ry, rz] = fn(ph);
      eTmp.set(rx, ry, rz, 'XYZ');
      qTmp.setFromEuler(eTmp);
      out[k * 4] = qTmp.x; out[k * 4 + 1] = qTmp.y; out[k * 4 + 2] = qTmp.z; out[k * 4 + 3] = qTmp.w;
    }
    const valAcc = doc.createAccessor().setType('VEC4').setArray(out).setBuffer(buffer);
    const sampler = doc.createAnimationSampler().setInput(timeAcc).setOutput(valAcc).setInterpolation('LINEAR');
    const channel = doc.createAnimationChannel().setTargetNode(jNodes[jIdx]).setTargetPath('rotation').setSampler(sampler);
    anim.addSampler(sampler).addChannel(channel);
  };

  for (const side of [+1, -1]) {
    const base = side > 0 ? 1 : 7;
    addRotChannel(base,     ph => [0.04 * Math.sin(ph), side * 0.08 * Math.sin(ph), side * (-0.06 + 0.24 * Math.sin(ph))]);
    addRotChannel(base + 1, ph => [0.05 * Math.sin(ph - 0.55), side * 0.06 * Math.sin(ph - 0.55), side * (0.16 * Math.sin(ph - 0.55))]);
    addRotChannel(base + 2, ph => [0.06 * Math.sin(ph - 1.05), 0, side * (0.18 * Math.sin(ph - 1.05))]);
    addRotChannel(base + 3, ph => [0, 0, side * (0.12 * Math.sin(ph - 1.45))]);
    addRotChannel(base + 4, ph => [0, 0, side * (0.10 * Math.sin(ph - 1.65))]);
  }

  return { verts: bRes.verts + mRes.verts, tris: bRes.tris + mRes.tris };
}

// ============================================================================
// PBR MATERIAL FACTORY (dragonPBR: 2 + authored Albedo/Normal/ORM/Emissive!)
// ============================================================================
function createCenizaMaterial(doc, name, texBuffers, { doubleSided = false, prefix = 'armor' } = {}) {
  const mkTex = (key, imgName) => doc.createTexture(imgName)
    .setMimeType(texBuffers[`${key}Mime`] || 'image/png')
    .setImage(texBuffers[key]);
  const tAlb = mkTex(`${prefix}Albedo`,   `ceniza_${prefix}_albedo`);
  const tNrm = mkTex(`${prefix}Normal`,   `ceniza_${prefix}_normal`);
  const tOrm = mkTex(`${prefix}Orm`,      `ceniza_${prefix}_orm`);
  const tEmi = mkTex(`${prefix}Emissive`, `ceniza_${prefix}_emissive`);

  const mat = doc.createMaterial(name)
    .setBaseColorTexture(tAlb)
    .setNormalTexture(tNrm)
    .setNormalScale(1.15)
    .setMetallicRoughnessTexture(tOrm)
    .setOcclusionTexture(tOrm)
    .setOcclusionStrength(0.85)
    .setEmissiveTexture(tEmi)
    .setEmissiveFactor([1, 1, 1])
    .setMetallicFactor(1.0)
    .setRoughnessFactor(1.0)
    .setDoubleSided(doubleSided);
  mat.setExtras({ dragonPBR: 2, cenizaEvolution: 1 });
  return mat;
}

// ============================================================================
// MAIN BUILD PIPELINE — GENERATES ALL 4 GLBS & VALIDATES STATS
// ============================================================================
async function main() {
  const t0 = Date.now();
  const io = new NodeIO();
  const frames = loadReferenceSkeletonFrames();
  console.log('Baking 512x512 authored PBR atlases (Albedo JPEG + Normal RGB PNG + ORM+Relief PNG + Emissive JPEG)...');
  const texBuffers = generateCenizaAtlasBuffers(512);

  // --------------------------------------------------------------------------
  // 1. BUILD set_ceniza_viva.glb (Cloning exact 60-joint rig from set_dragon.glb)
  // --------------------------------------------------------------------------
  const refDoc = await io.read(path.join(ROOT, 'assets/models/mu/sets/set_dragon.glb'));
  const refRoot = refDoc.getRoot();
  for (const m of refRoot.listMeshes()) m.dispose();
  for (const mat of refRoot.listMaterials()) mat.dispose();
  for (const tex of refRoot.listTextures()) tex.dispose();

  const setBuf = refRoot.listBuffers()[0] || refDoc.createBuffer();
  const setMat = createCenizaMaterial(refDoc, 'ceniza_viva_armor', texBuffers, { doubleSided: false, prefix: 'armor' });
  const skin = refRoot.listSkins()[0];
  const muRoot = refRoot.listNodes().find(n => n.getName() === 'MU_Root');

  const slotBuilders = [
    ['Slot_Helm',   buildHelm],
    ['Slot_Armor',  buildArmor],
    ['Slot_Pants',  buildPants],
    ['Slot_Gloves', buildGloves],
    ['Slot_Boots',  buildBoots]
  ];

  let setTotalVerts = 0, setTotalTris = 0;
  for (const [slotName, fn] of slotBuilders) {
    const { q, s } = fn(frames);
    const qRes = q.toPrimitive(refDoc, setBuf, setMat);
    const sRes = s.toPrimitive(refDoc, setBuf, setMat);
    const mesh = refDoc.createMesh(slotName).addPrimitive(qRes.prim).addPrimitive(sRes.prim);
    let slotNode = refRoot.listNodes().find(n => n.getName() === slotName);
    if (!slotNode) {
      slotNode = refDoc.createNode(slotName);
      muRoot.addChild(slotNode);
    }
    slotNode.setMesh(mesh).setSkin(skin);
    setTotalVerts += qRes.verts + sRes.verts;
    setTotalTris += qRes.tris + sRes.tris;
    console.log(`  ${slotName.padEnd(12)} core=${qRes.tris} tris + relief=${sRes.tris} tris (${s.strips.length} LOD strips) = ${qRes.tris + sRes.tris} tris`);
  }
  // Prune all unused reference accessors/buffers while strictly keeping all 60 skeleton joints!
  await refDoc.transform(prune({ keepAttributes: true, keepLeaves: true }));

  const setPath = path.join(ROOT, 'assets/models/mu/sets/set_ceniza_viva.glb');
  await io.write(setPath, refDoc);
  const setKB = (fs.statSync(setPath).size / 1024).toFixed(1);
  console.log(`=> Wrote ${path.relative(ROOT, setPath)} (${setKB} KB, ${setTotalVerts} verts, ${setTotalTris} tris LOD0)`);

  // --------------------------------------------------------------------------
  // 2. BUILD wpn_ceniza_viva.glb (Serrated Molten-Core Broadsword)
  // --------------------------------------------------------------------------
  {
    const doc = new Document();
    const scene = doc.createScene('Scene');
    doc.getRoot().setDefaultScene(scene);
    const buf = doc.createBuffer();
    const mat = createCenizaMaterial(doc, 'ceniza_viva_weapon', texBuffers, { doubleSided: false, prefix: 'armor' });
    const { q, s } = buildSword();
    const qRes = q.toPrimitive(doc, buf, mat);
    const sRes = s.toPrimitive(doc, buf, mat);
    const mesh = doc.createMesh('wpn_ceniza_viva').addPrimitive(qRes.prim).addPrimitive(sRes.prim);
    const rootNode = doc.createNode('MU_Root').setRotation([-Math.SQRT1_2, 0, 0, Math.SQRT1_2]).setScale([0.01, 0.01, 0.01]);
    rootNode.addChild(doc.createNode('wpn_ceniza_viva').setMesh(mesh));
    scene.addChild(rootNode);
    const out = path.join(ROOT, 'assets/models/mu/items/wpn_ceniza_viva.glb');
    await io.write(out, doc);
    console.log(`=> Wrote ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1024).toFixed(1)} KB, ${qRes.tris + sRes.tris} tris)`);
  }

  // --------------------------------------------------------------------------
  // 3. BUILD shd_ceniza_viva.glb (Roaring Horned Dragon-Head Heater Shield)
  // --------------------------------------------------------------------------
  {
    const doc = new Document();
    const scene = doc.createScene('Scene');
    doc.getRoot().setDefaultScene(scene);
    const buf = doc.createBuffer();
    const mat = createCenizaMaterial(doc, 'ceniza_viva_shield', texBuffers, { doubleSided: false, prefix: 'armor' });
    const { q, s } = buildShield();
    const qRes = q.toPrimitive(doc, buf, mat);
    const sRes = s.toPrimitive(doc, buf, mat);
    const mesh = doc.createMesh('shd_ceniza_viva').addPrimitive(qRes.prim).addPrimitive(sRes.prim);
    const rootNode = doc.createNode('MU_Root').setRotation([-Math.SQRT1_2, 0, 0, Math.SQRT1_2]).setScale([0.01, 0.01, 0.01]);
    rootNode.addChild(doc.createNode('shd_ceniza_viva').setMesh(mesh));
    scene.addChild(rootNode);
    const out = path.join(ROOT, 'assets/models/mu/items/shd_ceniza_viva.glb');
    await io.write(out, doc);
    console.log(`=> Wrote ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1024).toFixed(1)} KB, ${qRes.tris + sRes.tris} tris)`);
  }

  // --------------------------------------------------------------------------
  // 4. BUILD wing_ceniza_viva.glb (13-Bone Organic Skeletal Fire-Lit Wings)
  // --------------------------------------------------------------------------
  {
    const doc = new Document();
    const scene = doc.createScene('Scene');
    doc.getRoot().setDefaultScene(scene);
    const buf = doc.createBuffer();
    const mat = createCenizaMaterial(doc, 'ceniza_viva_wing', texBuffers, { doubleSided: true, prefix: 'wing' });
    const wRes = buildWingsDocument(doc, buf, mat);
    const out = path.join(ROOT, 'assets/models/mu/items/wing_ceniza_viva.glb');
    await io.write(out, doc);
    console.log(`=> Wrote ${path.relative(ROOT, out)} (${(fs.statSync(out).size / 1024).toFixed(1)} KB, ${wRes.tris} tris, 13 joints + Flap)`);
  }

  console.log(`Done in ${Date.now() - t0}ms!`);
}

main().catch(err => { console.error(err); process.exit(1); });
