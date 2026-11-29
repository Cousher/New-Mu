// Pure 3D Matrix4 & Vector Math built from scratch

export function mat4Identity(out = new Float32Array(16)) {
  out.fill(0);
  out[0] = out[5] = out[10] = out[15] = 1;
  return out;
}

export function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = (2 * far * near) * nf;
  return out;
}

export function mat4Ortho(l, r, b, t, n, f) {
  const out = new Float32Array(16);
  out[0] = 2 / (r - l);
  out[5] = 2 / (t - b);
  out[10] = -2 / (f - n);
  out[12] = -(r + l) / (r - l);
  out[13] = -(t + b) / (t - b);
  out[14] = -(f + n) / (f - n);
  out[15] = 1;
  return out;
}

export function mat4Multiply(a, b, out = new Float32Array(16)) {
  const r = out === a || out === b ? new Float32Array(16) : out;
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    r[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    r[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    r[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    r[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  if (r !== out) out.set(r);
  return out;
}

export function mat4LookAt(eye, target, up = [0, 1, 0]) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  const out = new Float32Array(16);
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

export function mat4TRS(tx, ty, tz, rx, ry, rz, sx, sy, sz) {
  const cx = Math.cos(rx), sinx = Math.sin(rx);
  const cy = Math.cos(ry), siny = Math.sin(ry);
  const cz = Math.cos(rz), sinz = Math.sin(rz);

  // Order: T * Ry * Rx * Rz * S
  const r00 = cy * cz + siny * sinx * sinz;
  const r01 = -cy * sinz + siny * sinx * cz;
  const r02 = siny * cx;

  const r10 = cx * sinz;
  const r11 = cx * cz;
  const r12 = -sinx;

  const r20 = -siny * cz + cy * sinx * sinz;
  const r21 = siny * sinz + cy * sinx * cz;
  const r22 = cy * cx;

  const out = new Float32Array(16);
  out[0] = r00 * sx; out[1] = r10 * sx; out[2] = r20 * sx; out[3] = 0;
  out[4] = r01 * sy; out[5] = r11 * sy; out[6] = r21 * sy; out[7] = 0;
  out[8] = r02 * sz; out[9] = r12 * sz; out[10] = r22 * sz; out[11] = 0;
  out[12] = tx;      out[13] = ty;      out[14] = tz;      out[15] = 1;
  return out;
}

export function projectToScreen(x, y, z, viewProj, width, height) {
  const cx = viewProj[0] * x + viewProj[4] * y + viewProj[8]  * z + viewProj[12];
  const cy = viewProj[1] * x + viewProj[5] * y + viewProj[9]  * z + viewProj[13];
  const cz = viewProj[2] * x + viewProj[6] * y + viewProj[10] * z + viewProj[14];
  const cw = viewProj[3] * x + viewProj[7] * y + viewProj[11] * z + viewProj[15];
  if (cw <= 0.1) return null;
  const nx = cx / cw;
  const ny = cy / cw;
  const nz = cz / cw;
  if (nz < -1 || nz > 1) return null;
  return {
    x: (nx * 0.5 + 0.5) * width,
    y: (-ny * 0.5 + 0.5) * height,
    depth: cw,
    visible: nx >= -1.25 && nx <= 1.25 && ny >= -1.25 && ny <= 1.25
  };
}

export function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function terrainHeight(zoneId, x, z) {
  if (zoneId === 'bloodcastle') {
    // Narrow elevated bridge along x in [-9, 9], lava pit below outside
    if (Math.abs(x) <= 9.5 || z > 46 || z < -34) return 0;
    return -5.5;
  }
  if (zoneId === 'kalima' || zoneId === 'kanturu' || zoneId === 'loren_pvp') {
    const r = Math.hypot(x, z);
    return r > 35 ? Math.sin(x * 0.08) * Math.cos(z * 0.08) * 1.4 : 0;
  }
  const distCenter = Math.hypot(x, z);
  if (distCenter < 22) return 0;
  const blend = Math.min(1, (distCenter - 22) / 14);
  const h = (Math.sin(x * 0.065) * Math.cos(z * 0.065) * 2.2 + Math.sin(x * 0.14 + z * 0.11) * 0.75) * blend;
  return h;
}
