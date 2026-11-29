// Sculpted Procedural 3D Mesh Library for AAA Fantasy Visuals (Zero External Assets)

export function uploadMesh(gl, positions, normals, uvs, indices) {
  const mesh = { count: indices.length };
  mesh.pos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

  mesh.norm = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.norm);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);

  mesh.uv = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uv);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);

  mesh.idx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
  const use32 = indices.length > 65000 && (gl instanceof WebGL2RenderingContext || gl.getExtension('OES_element_index_uint'));
  mesh.idxType = use32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, use32 ? new Uint32Array(indices) : new Uint16Array(indices), gl.STATIC_DRAW);
  return mesh;
}

function addTri(pos, norm, uv, idx, a, b, c, uva = [0,0], uvb = [1,0], uvc = [0.5,1]) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  const base = pos.length / 3;
  pos.push(...a, ...b, ...c);
  norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  uv.push(...uva, ...uvb, ...uvc);
  idx.push(base, base + 1, base + 2);
}

function addQuad(pos, norm, uv, idx, a, b, c, d) {
  addTri(pos, norm, uv, idx, a, b, c, [0,0], [1,0], [1,1]);
  addTri(pos, norm, uv, idx, a, c, d, [0,0], [1,1], [0,1]);
}

function buildBox(gl) {
  const faces = [
    { n: [0,0,1],  v: [[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]] },
    { n: [0,0,-1], v: [[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]] },
    { n: [0,1,0],  v: [[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5],[-.5,.5,-.5]] },
    { n: [0,-1,0], v: [[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]] },
    { n: [1,0,0],  v: [[.5,-.5,.5],[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5]] },
    { n: [-1,0,0], v: [[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5]] }
  ];
  const pos = [], norm = [], uv = [], idx = [];
  faces.forEach((f, fi) => {
    const base = fi * 4;
    f.v.forEach((p, vi) => {
      pos.push(...p); norm.push(...f.n);
      uv.push(vi === 1 || vi === 2 ? 1 : 0, vi >= 2 ? 1 : 0);
    });
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  return uploadMesh(gl, pos, norm, uv, idx);
}

function buildSphere(gl, lat = 14, lon = 20) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let y = 0; y <= lat; y++) {
    const v = y / lat;
    const phi = v * Math.PI;
    const sp = Math.sin(phi), cp = Math.cos(phi);
    for (let x = 0; x <= lon; x++) {
      const u = x / lon;
      const th = u * Math.PI * 2;
      const nx = Math.cos(th) * sp, ny = cp, nz = Math.sin(th) * sp;
      pos.push(nx * 0.5, ny * 0.5, nz * 0.5);
      norm.push(nx, ny, nz);
      uv.push(u, v);
    }
  }
  for (let y = 0; y < lat; y++) {
    for (let x = 0; x < lon; x++) {
      const a = y * (lon + 1) + x;
      const b = a + lon + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return uploadMesh(gl, pos, norm, uv, idx);
}

function buildCapsule(gl, segs = 16, rings = 6, radius = 0.36, halfLen = 0.34) {
  const pos = [], norm = [], uv = [], idx = [];
  const profile = [];
  for (let i = 0; i <= rings; i++) {
    const a = (i / rings) * (Math.PI / 2); // top cap
    profile.push([Math.sin(a) * radius, halfLen + Math.cos(a) * radius, Math.sin(a), Math.cos(a), i / (rings * 2 + 1)]);
  }
  for (let i = 0; i <= rings; i++) {
    const a = (i / rings) * (Math.PI / 2); // bottom cap
    profile.push([Math.cos(a) * radius, -halfLen - Math.sin(a) * radius, Math.cos(a), -Math.sin(a), (rings + 1 + i) / (rings * 2 + 1)]);
  }
  for (let p = 0; p < profile.length; p++) {
    const [r, py, nr, ny, vv] = profile[p];
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const th = u * Math.PI * 2;
      const c = Math.cos(th), sn = Math.sin(th);
      pos.push(c * r, py, sn * r);
      norm.push(c * nr, ny, sn * nr);
      uv.push(u, vv);
    }
  }
  for (let p = 0; p < profile.length - 1; p++) {
    for (let s = 0; s < segs; s++) {
      const a = p * (segs + 1) + s;
      const b = a + segs + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return uploadMesh(gl, pos, norm, uv, idx);
}

function buildCylinder(gl, segs = 18, topR = 0.5, botR = 0.5) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const nx = c, nz = s, ny = (botR - topR) * 0.5;
    const nl = Math.hypot(nx, ny, nz) || 1;
    pos.push(c * botR, -0.5, s * botR, c * topR, 0.5, s * topR);
    norm.push(nx / nl, ny / nl, nz / nl, nx / nl, ny / nl, nz / nl);
    uv.push(i / segs, 0, i / segs, 1);
  }
  for (let i = 0; i < segs; i++) {
    const b = i * 2;
    idx.push(b, b + 2, b + 3, b, b + 3, b + 1);
  }
  const topC = pos.length / 3;
  pos.push(0, 0.5, 0); norm.push(0, 1, 0); uv.push(0.5, 0.5);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pos.push(Math.cos(a) * topR, 0.5, Math.sin(a) * topR);
    norm.push(0, 1, 0);
    uv.push(Math.cos(a) * 0.5 + 0.5, Math.sin(a) * 0.5 + 0.5);
  }
  for (let i = 0; i < segs; i++) idx.push(topC, topC + 1 + i, topC + 2 + i);
  return uploadMesh(gl, pos, norm, uv, idx);
}

function buildOctahedron(gl) {
  const pts = [[0,0.68,0],[0,-0.68,0],[0.48,0,0],[-0.48,0,0],[0,0,0.48],[0,0,-0.48]];
  const tris = [[0,4,2],[0,2,5],[0,5,3],[0,3,4],[1,2,4],[1,5,2],[1,3,5],[1,4,3]];
  const pos = [], norm = [], uv = [], idx = [];
  tris.forEach(t => addTri(pos, norm, uv, idx, pts[t[0]], pts[t[1]], pts[t[2]]));
  return uploadMesh(gl, pos, norm, uv, idx);
}

function buildRing(gl, innerR = 0.78, outerR = 1.0, segs = 40) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    pos.push(c * innerR, 0, s * innerR, c * outerR, 0, s * outerR);
    norm.push(0, 1, 0, 0, 1, 0);
    uv.push(i / segs, 0, i / segs, 1);
  }
  for (let i = 0; i < segs; i++) {
    const b = i * 2;
    idx.push(b, b + 1, b + 3, b, b + 3, b + 2);
  }
  return uploadMesh(gl, pos, norm, uv, idx);
}

function buildDisc(gl, segs = 32) {
  const pos = [0, 0, 0], norm = [0, 1, 0], uv = [0.5, 0.5], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pos.push(Math.cos(a), 0, Math.sin(a));
    norm.push(0, 1, 0);
    uv.push(Math.cos(a) * 0.5 + 0.5, Math.sin(a) * 0.5 + 0.5);
  }
  for (let i = 0; i < segs; i++) idx.push(0, i + 1, i + 2);
  return uploadMesh(gl, pos, norm, uv, idx);
}

// Sculpted Double-Edged Diamond-Cross-Section Broadsword Blade (MU Knight Blade / Dragon Sword!)
function buildSwordBlade(gl) {
  const pos = [], norm = [], uv = [], idx = [];
  const levels = [
    { y: 0.00, w: 0.075, t: 0.026 },
    { y: 0.16, w: 0.088, t: 0.028 }, // flared ricasso
    { y: 0.58, w: 0.074, t: 0.024 },
    { y: 0.86, w: 0.056, t: 0.018 }
  ];
  const tip = [0, 1.08, 0];
  const ringPts = l => [[-l.w, l.y, 0], [0, l.y, l.t], [l.w, l.y, 0], [0, l.y, -l.t]];
  for (let i = 0; i < levels.length - 1; i++) {
    const r0 = ringPts(levels[i]);
    const r1 = ringPts(levels[i + 1]);
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      addQuad(pos, norm, uv, idx, r0[k], r0[kn], r1[kn], r1[k]);
    }
  }
  const topR = ringPts(levels[levels.length - 1]);
  for (let k = 0; k < 4; k++) {
    addTri(pos, norm, uv, idx, topR[k], topR[(k + 1) % 4], tip);
  }
  return uploadMesh(gl, pos, norm, uv, idx);
}

// Sculpted Heraldic Kite / Dragon Shield (curved tapered point + beveled face!)
function buildKiteShield(gl) {
  const pos = [], norm = [], uv = [], idx = [];
  const rim = [
    [-0.24,  0.30, 0.02],
    [ 0.00,  0.34, 0.04],
    [ 0.24,  0.30, 0.02],
    [ 0.22, -0.02, 0.02],
    [ 0.13, -0.24, 0.01],
    [ 0.00, -0.38, 0.00],
    [-0.13, -0.24, 0.01],
    [-0.22, -0.02, 0.02]
  ];
  const frontCenter = [0, 0.04, 0.095];
  const backCenter = [0, 0.04, -0.04];
  const backRim = rim.map(p => [p[0] * 0.96, p[1] * 0.96, -0.03]);
  for (let i = 0; i < rim.length; i++) {
    const n = (i + 1) % rim.length;
    addTri(pos, norm, uv, idx, frontCenter, rim[n], rim[i]);
    addTri(pos, norm, uv, idx, backCenter, backRim[i], backRim[n]);
    addQuad(pos, norm, uv, idx, rim[i], rim[n], backRim[n], backRim[i]);
  }
  return uploadMesh(gl, pos, norm, uv, idx);
}

// Sculpted Multi-Feather Swept MU Season 6 Wing (single side — mirrored for left/right!)
function buildWingMesh(gl) {
  const pos = [], norm = [], uv = [], idx = [];
  // 5 overlapping swept aerodynamic feathers radiating from shoulder joint (0,0,0)
  const feathers = [
    { x0: 0.05, y0:  0.18, x1: 1.55, y1:  0.76, z1: -0.26, w: 0.22 },
    { x0: 0.08, y0:  0.06, x1: 1.48, y1:  0.34, z1: -0.34, w: 0.21 },
    { x0: 0.08, y0: -0.05, x1: 1.28, y1: -0.04, z1: -0.36, w: 0.19 },
    { x0: 0.06, y0: -0.15, x1: 1.02, y1: -0.38, z1: -0.32, w: 0.17 },
    { x0: 0.04, y0: -0.24, x1: 0.72, y1: -0.66, z1: -0.26, w: 0.15 }
  ];
  for (const f of feathers) {
    const midX = (f.x0 + f.x1) * 0.56;
    const midY = (f.y0 + f.y1) * 0.58 + 0.08;
    const midZ = f.z1 * 0.45;
    const baseTop = [f.x0, f.y0 + f.w * 0.45, 0.02];
    const baseBot = [f.x0, f.y0 - f.w * 0.45, -0.02];
    const midTop  = [midX, midY + f.w * 0.65, midZ + 0.05];
    const midBot  = [midX, midY - f.w * 0.55, midZ - 0.04];
    const tip     = [f.x1, f.y1, f.z1];
    // Front & back faces of sculpted feathered blade
    addQuad(pos, norm, uv, idx, baseBot, midBot, midTop, baseTop);
    addTri(pos, norm, uv, idx, midBot, tip, midTop);
    addQuad(pos, norm, uv, idx, baseTop, midTop, midBot, baseBot);
    addTri(pos, norm, uv, idx, midTop, tip, midBot);
  }
  return uploadMesh(gl, pos, norm, uv, idx);
}

// Sculpted Curved Demon / Dragon Horn
function buildHorn(gl, segs = 10, steps = 8) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = (1 - t) * 0.22 + 0.015;
    const cx = Math.pow(t, 1.8) * 0.35;
    const cy = t * 1.0;
    const cz = -Math.sin(t * Math.PI * 0.8) * 0.24;
    for (let s = 0; s <= segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      const nx = Math.cos(a), nz = Math.sin(a);
      pos.push(cx + nx * r, cy, cz + nz * r);
      norm.push(nx, 0.25, nz);
      uv.push(s / segs, t);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let s = 0; s < segs; s++) {
      const a = i * (segs + 1) + s;
      const b = a + segs + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return uploadMesh(gl, pos, norm, uv, idx);
}

// Gothic Stone Archway (Curved pointed arch for Lorencia Gate, Blood Castle & Kalima!)
function buildGothicArch(gl, segs = 14) {
  const pos = [], norm = [], uv = [], idx = [];
  const thick = 0.18, depth = 0.28;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI;
    const a1 = ((i + 1) / segs) * Math.PI;
    // Slight Gothic pointed apex lift
    const lift0 = Math.sin(a0) * 0.14;
    const lift1 = Math.sin(a1) * 0.14;
    const in0  = [Math.cos(a0) * (1 - thick), Math.sin(a0) * (1 - thick) + lift0];
    const out0 = [Math.cos(a0),               Math.sin(a0) + lift0];
    const in1  = [Math.cos(a1) * (1 - thick), Math.sin(a1) * (1 - thick) + lift1];
    const out1 = [Math.cos(a1),               Math.sin(a1) + lift1];

    const fI0 = [in0[0], in0[1], depth],  fO0 = [out0[0], out0[1], depth];
    const fI1 = [in1[0], in1[1], depth],  fO1 = [out1[0], out1[1], depth];
    const bI0 = [in0[0], in0[1], -depth], bO0 = [out0[0], out0[1], -depth];
    const bI1 = [in1[0], in1[1], -depth], bO1 = [out1[0], out1[1], -depth];

    addQuad(pos, norm, uv, idx, fI0, fO0, fO1, fI1);
    addQuad(pos, norm, uv, idx, bO0, bI0, bI1, bO1);
    addQuad(pos, norm, uv, idx, fO0, bO0, bO1, fO1);
    addQuad(pos, norm, uv, idx, bI0, fI0, fI1, bI1);
  }
  return uploadMesh(gl, pos, norm, uv, idx);
}

// Multi-Shard RPG Crystal Cluster (Noria / Devias / Blood Castle Crystal Gate)
function buildCrystalCluster(gl) {
  const pos = [], norm = [], uv = [], idx = [];
  const shards = [
    { x: 0.0,  z: 0.0,  h: 1.5, r: 0.32, tx: 0.0,  tz: 0.0  },
    { x: -0.28,z: 0.16, h: 1.05,r: 0.22, tx: -0.45,tz: 0.28 },
    { x: 0.28, z: 0.12, h: 1.15,r: 0.24, tx: 0.48, tz: 0.22 },
    { x: 0.04, z: -0.26,h: 0.95,r: 0.20, tx: 0.08, tz: -0.44}
  ];
  for (const sh of shards) {
    const sides = 6;
    const midY = sh.h * 0.65;
    const tip = [sh.tx, sh.h, sh.tz];
    for (let s = 0; s < sides; s++) {
      const a0 = (s / sides) * Math.PI * 2;
      const a1 = ((s + 1) / sides) * Math.PI * 2;
      const b0 = [sh.x + Math.cos(a0) * sh.r * 0.85, 0, sh.z + Math.sin(a0) * sh.r * 0.85];
      const b1 = [sh.x + Math.cos(a1) * sh.r * 0.85, 0, sh.z + Math.sin(a1) * sh.r * 0.85];
      const m0 = [sh.x * 0.5 + sh.tx * 0.5 + Math.cos(a0) * sh.r, midY, sh.z * 0.5 + sh.tz * 0.5 + Math.sin(a0) * sh.r];
      const m1 = [sh.x * 0.5 + sh.tx * 0.5 + Math.cos(a1) * sh.r, midY, sh.z * 0.5 + sh.tz * 0.5 + Math.sin(a1) * sh.r];
      addQuad(pos, norm, uv, idx, b0, b1, m1, m0);
      addTri(pos, norm, uv, idx, m0, m1, tip);
    }
  }
  return uploadMesh(gl, pos, norm, uv, idx);
}

// Sculpted Recurve Elven Bow
function buildBowMesh(gl, segs = 16) {
  const pos = [], norm = [], uv = [], idx = [];
  const r = 0.026;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const y0 = (t0 - 0.5) * 1.15, y1 = (t1 - 0.5) * 1.15;
    const z0 = -Math.cos((t0 - 0.5) * Math.PI) * 0.28 + Math.sin(t0 * Math.PI * 2) * 0.03;
    const z1 = -Math.cos((t1 - 0.5) * Math.PI) * 0.28 + Math.sin(t1 * Math.PI * 2) * 0.03;
    const q = [[-r, y0, z0 - r], [r, y0, z0 - r], [r, y0, z0 + r], [-r, y0, z0 + r]];
    const p = [[-r, y1, z1 - r], [r, y1, z1 - r], [r, y1, z1 + r], [-r, y1, z1 + r]];
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      addQuad(pos, norm, uv, idx, q[k], q[kn], p[kn], p[k]);
    }
  }
  return uploadMesh(gl, pos, norm, uv, idx);
}

export function buildAllMeshes(gl) {
  return {
    box: buildBox(gl),
    sphere: buildSphere(gl, 14, 20),
    capsule: buildCapsule(gl, 14, 5, 0.36, 0.34),
    cyl: buildCylinder(gl, 18, 0.5, 0.5),
    taperCyl: buildCylinder(gl, 16, 0.34, 0.52),
    cone: buildCylinder(gl, 16, 0.02, 0.6),
    oct: buildOctahedron(gl),
    ring: buildRing(gl, 0.78, 1.0, 40),
    disc: buildDisc(gl, 32),
    swordBlade: buildSwordBlade(gl),
    kiteShield: buildKiteShield(gl),
    wing: buildWingMesh(gl),
    horn: buildHorn(gl),
    arch: buildGothicArch(gl),
    crystal: buildCrystalCluster(gl),
    bow: buildBowMesh(gl)
  };
}
