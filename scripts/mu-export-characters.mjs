// Authentic MU Online Season 6 Character, Modular Armor Set, Weapon, Wing & Monster Exporter
// Fixes:
// 1. lockPositions root-bone (X, Y) locking -> ZERO forward-slide snap-back on Walk / Run / Fly / Monster Walk!
// 2. Quaternion hemisphere continuity (dot < 0 -> negate) -> ZERO 350-deg bone flips!
// 3. Seamless cyclic loop closure on all looping Idle / Walk / Run / Fly clips!
// 4. Shared 60-bone Player.bmd master skeleton (38 authentic actions incl. Hover/Fly with Wings, Weapon stances, Skills, Hit, Die!)
// 5. 7 naked base class bodies + 26 iconic MU Season 6 modular 5-slot Armor Sets (Slot_Helm/Armor/Pants/Gloves/Boots)!
// 6. 36 authentic MU Weapons & Shields + 9 animated MU Tier 1/2/3 Wings!
// 7. All 17 MU Monsters & Raid Bosses re-baked with full action sets (Idle, Idle2, Walk, Attack, Attack2, Hit, Die, Appear, Attack3)!

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { execSync } from 'node:child_process';
import { Document, NodeIO } from '@gltf-transform/core';
import { dedup, prune } from '@gltf-transform/functions';

const RAW_BASE = 'https://raw.githubusercontent.com/Ignies/OpenMu-Client-Babylon/main/Data';
const CACHE_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/60817dfd-5d27-44c8-b653-96764dfd49f6/scratch/mu_data_cache';
const LOUIS_CLIENT_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/60817dfd-5d27-44c8-b653-96764dfd49f6/scratch/mu_client_louis/Data';
const OUT_ROOT = path.resolve(import.meta.dirname, '..', 'assets', 'models', 'mu');
const OUT_SETS = path.join(OUT_ROOT, 'sets');
const OUT_ITEMS = path.join(OUT_ROOT, 'items');
fs.mkdirSync(OUT_SETS, { recursive: true });
fs.mkdirSync(OUT_ITEMS, { recursive: true });

const XOR_KEY = [0xD1,0x73,0x52,0xF6,0xD2,0x9A,0xCB,0x27,0x3E,0xAF,0x59,0x31,0x37,0xB3,0xE7,0xA2];

function decryptBmd(buf) {
  if (buf[0] !== 0x42 || buf[1] !== 0x4D || buf[2] !== 0x44) throw new Error('Invalid BMD');
  const ver = buf[3];
  if (ver === 0x0A) return buf.subarray(4);
  if (ver === 0x0C) {
    const size = buf.readUInt32LE(4);
    const out = Buffer.alloc(size);
    let key = 0x5E;
    for (let i = 0; i < size; i++) {
      const b = buf[8 + i];
      out[i] = ((b ^ XOR_KEY[i % 16]) - key) & 0xFF;
      key = (b + 0x3D) & 0xFF;
    }
    return out;
  }
  throw new Error(`Unsupported BMD version ${ver}`);
}

function readCString(buf, off, len) {
  let end = off;
  while (end < off + len && buf[end] !== 0) end++;
  return buf.subarray(off, end).toString('latin1');
}

function parseBmd(rawBuf) {
  const d = decryptBmd(rawBuf);
  const name = readCString(d, 0, 32);
  const numMeshes = d.readUInt16LE(32);
  const numBones = d.readUInt16LE(34);
  const numActions = d.readUInt16LE(36);
  let off = 38;

  const meshes = [];
  for (let m = 0; m < numMeshes; m++) {
    const numVertices = d.readUInt16LE(off);
    const numNormals = d.readUInt16LE(off + 2);
    const numTexCoords = d.readUInt16LE(off + 4);
    const numTriangles = d.readUInt16LE(off + 6);
    const textureId = d.readUInt16LE(off + 8);
    off += 10;

    const vertices = [];
    for (let i = 0; i < numVertices; i++) {
      vertices.push({ node: d.readInt16LE(off), x: d.readFloatLE(off + 4), y: d.readFloatLE(off + 8), z: d.readFloatLE(off + 12) });
      off += 16;
    }
    const normals = [];
    for (let i = 0; i < numNormals; i++) {
      normals.push({ node: d.readInt16LE(off), x: d.readFloatLE(off + 4), y: d.readFloatLE(off + 8), z: d.readFloatLE(off + 12) });
      off += 20;
    }
    const texCoords = [];
    for (let i = 0; i < numTexCoords; i++) {
      texCoords.push({ u: d.readFloatLE(off), v: d.readFloatLE(off + 4) });
      off += 8;
    }
    const triangles = [];
    for (let i = 0; i < numTriangles; i++) {
      const poly = d[off];
      const vIdx = [d.readInt16LE(off + 2), d.readInt16LE(off + 4), d.readInt16LE(off + 6), d.readInt16LE(off + 8)];
      const nIdx = [d.readInt16LE(off + 10), d.readInt16LE(off + 12), d.readInt16LE(off + 14), d.readInt16LE(off + 16)];
      const tIdx = [d.readInt16LE(off + 18), d.readInt16LE(off + 20), d.readInt16LE(off + 22), d.readInt16LE(off + 24)];
      triangles.push({ poly, vIdx, nIdx, tIdx });
      off += 64;
    }
    const textureName = readCString(d, off, 32).trim();
    off += 32;
    meshes.push({ vertices, normals, texCoords, triangles, textureName, textureId });
  }

  const actions = [];
  for (let a = 0; a < numActions; a++) {
    const numKeys = d.readUInt16LE(off);
    const lockPositions = d[off + 2];
    off += 3;
    if (lockPositions) off += numKeys * 12;
    actions.push({ numKeys, lockPositions });
  }

  const bones = [];
  for (let b = 0; b < numBones; b++) {
    const dummy = d[off++];
    if (dummy) {
      bones.push({ dummy: true, name: `Dummy_${b}`, parent: -1, frames: [] });
    } else {
      const bName = readCString(d, off, 32) || `Bone_${b}`;
      const parent = d.readInt16LE(off + 32);
      off += 34;
      const frames = [];
      for (let a = 0; a < numActions; a++) {
        const nk = actions[a].numKeys;
        const pos = new Float32Array(nk * 3);
        const rot = new Float32Array(nk * 3);
        for (let k = 0; k < nk; k++) {
          pos[k * 3]     = d.readFloatLE(off);
          pos[k * 3 + 1] = d.readFloatLE(off + 4);
          pos[k * 3 + 2] = d.readFloatLE(off + 8);
          off += 12;
        }
        for (let k = 0; k < nk; k++) {
          rot[k * 3]     = d.readFloatLE(off);
          rot[k * 3 + 1] = d.readFloatLE(off + 4);
          rot[k * 3 + 2] = d.readFloatLE(off + 8);
          off += 12;
        }
        frames.push({ pos, rot });
      }
      bones.push({ dummy: false, name: bName, parent, frames });
    }
  }
  return { name, meshes, actions, bones };
}

function muEulerToQuat(rx, ry, rz) {
  const cx = Math.cos(rx * 0.5), sx = Math.sin(rx * 0.5);
  const cy = Math.cos(ry * 0.5), sy = Math.sin(ry * 0.5);
  const cz = Math.cos(rz * 0.5), sz = Math.sin(rz * 0.5);
  return [
    sx * cy * cz - cx * sy * sz,
    cx * sy * cz + sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz
  ];
}
function mat4FromTRS(t, q) {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return new Float32Array([
    1 - (yy + zz), xy + wz, xz - wy, 0,
    xy - wz, 1 - (xx + zz), yz + wx, 0,
    xz + wy, yz - wx, 1 - (xx + yy), 0,
    t[0], t[1], t[2], 1
  ]);
}
function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    out[c * 4]     = a[0] * b0 + a[4] * b1 + a[8]  * b2 + a[12] * b3;
    out[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9]  * b2 + a[13] * b3;
    out[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return out;
}
function mat4InvertRigid(m) {
  const r00 = m[0], r01 = m[4], r02 = m[8];
  const r10 = m[1], r11 = m[5], r12 = m[9];
  const r20 = m[2], r21 = m[6], r22 = m[10];
  const tx = m[12], ty = m[13], tz = m[14];
  return new Float32Array([
    r00, r01, r02, 0, r10, r11, r12, 0, r20, r21, r22, 0,
    -(r00 * tx + r10 * ty + r20 * tz),
    -(r01 * tx + r11 * ty + r21 * tz),
    -(r02 * tx + r12 * ty + r22 * tz),
    1
  ]);
}
function transformPt(m, x, y, z) {
  return [
    m[0] * x + m[4] * y + m[8]  * z + m[12],
    m[1] * x + m[5] * y + m[9]  * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14]
  ];
}
function transformDir(m, x, y, z) {
  const nx = m[0] * x + m[4] * y + m[8]  * z;
  const ny = m[1] * x + m[5] * y + m[9]  * z;
  const nz = m[2] * x + m[6] * y + m[10] * z;
  const l = Math.hypot(nx, ny, nz) || 1;
  return [nx / l, ny / l, nz / l];
}

function decodeTgaRaw(tgaBuf) {
  const idLen = tgaBuf[0], imgType = tgaBuf[2];
  const width = tgaBuf.readUInt16LE(12), height = tgaBuf.readUInt16LE(14);
  const bpp = tgaBuf[16], desc = tgaBuf[17];
  const topOrigin = (desc & 0x20) !== 0;
  const bytesPerPx = bpp >> 3;
  if (!width || !height || (bytesPerPx !== 3 && bytesPerPx !== 4)) return null;
  let off = 18 + idLen;
  const totalPx = width * height;
  const pixels = Buffer.alloc(totalPx * 4);
  let pxIdx = 0;
  if (imgType === 2) {
    for (let i = 0; i < totalPx && off + bytesPerPx <= tgaBuf.length; i++) {
      pixels[pxIdx++] = tgaBuf[off + 2]; pixels[pxIdx++] = tgaBuf[off + 1]; pixels[pxIdx++] = tgaBuf[off];
      pixels[pxIdx++] = bytesPerPx === 4 ? tgaBuf[off + 3] : 255;
      off += bytesPerPx;
    }
  } else if (imgType === 10) {
    while (pxIdx < totalPx * 4 && off < tgaBuf.length) {
      const hdr = tgaBuf[off++];
      const count = (hdr & 0x7F) + 1;
      if (hdr & 0x80) {
        const b = tgaBuf[off], g = tgaBuf[off + 1], r = tgaBuf[off + 2], a = bytesPerPx === 4 ? tgaBuf[off + 3] : 255;
        off += bytesPerPx;
        for (let i = 0; i < count && pxIdx < totalPx * 4; i++) {
          pixels[pxIdx++] = r; pixels[pxIdx++] = g; pixels[pxIdx++] = b; pixels[pxIdx++] = a;
        }
      } else {
        for (let i = 0; i < count && pxIdx < totalPx * 4; i++) {
          pixels[pxIdx++] = tgaBuf[off + 2]; pixels[pxIdx++] = tgaBuf[off + 1]; pixels[pxIdx++] = tgaBuf[off];
          pixels[pxIdx++] = bytesPerPx === 4 ? tgaBuf[off + 3] : 255;
          off += bytesPerPx;
        }
      }
    }
  } else return null;
  const flipped = Buffer.alloc(totalPx * 4);
  const stride = width * 4;
  for (let y = 0; y < height; y++) {
    const srcY = topOrigin ? y : (height - 1 - y);
    pixels.copy(flipped, y * stride, srcY * stride, (srcY + 1) * stride);
  }
  return { raw: flipped, width, height, hasAlpha: bytesPerPx === 4 };
}

// File cache
const folderIndexCache = new Map();
function getFolderIndex(folder) {
  if (folderIndexCache.has(folder)) return folderIndexCache.get(folder);
  const merged = new Map();
  const louisDir = path.join(LOUIS_CLIENT_DIR, folder);
  if (fs.existsSync(louisDir)) {
    for (const f of fs.readdirSync(louisDir)) merged.set(f.toLowerCase(), f);
  }
  const idxFile = path.join(CACHE_DIR, `_index_${folder.replace(/\//g, '_')}.json`);
  if (fs.existsSync(idxFile)) {
    for (const f of JSON.parse(fs.readFileSync(idxFile, 'utf8'))) {
      if (!merged.has(f.toLowerCase())) merged.set(f.toLowerCase(), f);
    }
  } else if (merged.size === 0) {
    const raw = execSync(`gh api "repos/Ignies/OpenMu-Client-Babylon/git/trees/main?recursive=1"`, { maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
    const tree = JSON.parse(raw).tree;
    const byFolder = {};
    for (const item of tree) {
      if (!item.path.startsWith('Data/')) continue;
      const parts = item.path.split('/');
      if (parts.length !== 3) continue;
      (byFolder[parts[1]] ||= []).push(parts[2]);
    }
    for (const [fld, files] of Object.entries(byFolder)) {
      fs.writeFileSync(path.join(CACHE_DIR, `_index_${fld}.json`), JSON.stringify(files));
      if (fld === folder) {
        for (const f of files) if (!merged.has(f.toLowerCase())) merged.set(f.toLowerCase(), f);
      }
    }
  }
  const list = Array.from(merged.values());
  folderIndexCache.set(folder, list);
  return list;
}

async function fetchDataFile(folder, filename) {
  const files = getFolderIndex(folder);
  const actual = files.find(f => f.toLowerCase() === filename.toLowerCase());
  if (!actual) return null;
  const louisPath = path.join(LOUIS_CLIENT_DIR, folder, actual);
  if (fs.existsSync(louisPath)) return fs.readFileSync(louisPath);
  const localDir = path.join(CACHE_DIR, folder);
  fs.mkdirSync(localDir, { recursive: true });
  const localPath = path.join(localDir, actual);
  if (fs.existsSync(localPath)) return fs.readFileSync(localPath);
  const res = await fetch(`${RAW_BASE}/${folder}/${encodeURIComponent(actual)}`);
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(localPath, buf);
  return buf;
}

const resolvedTexCache = new Map();
async function resolveTexture(folder, texNameRaw, maxDim = 256) {
  const base = path.basename(texNameRaw.replace(/\\/g, '/'));
  const stem = base.replace(/\.[^.]+$/, '').toLowerCase();
  const ext = (path.extname(base) || '').toLowerCase();
  const key = `${folder}/${stem}_${ext}_${maxDim}`;
  if (resolvedTexCache.has(key)) return resolvedTexCache.get(key);

  const files = getFolderIndex(folder);
  const lowerMap = new Map(files.map(f => [f.toLowerCase(), f]));
  const cands = ext === '.tga'
    ? [`${stem}.ozt`, `${stem}.tga`, `${stem}.png`, `${stem}.ozj`, `${stem}.jpg`]
    : [`${stem}.jpg`, `${stem}.ozj`, `${stem}.ozt`, `${stem}.tga`, `${stem}.png`];

  let out = null;
  for (const cand of cands) {
    const actual = lowerMap.get(cand);
    if (!actual) continue;
    const buf = await fetchDataFile(folder, actual);
    if (!buf) continue;
    const low = actual.toLowerCase();
    try {
      if (low.endsWith('.jpg') || low.endsWith('.jpeg')) {
        const meta = await sharp(buf).metadata();
        const bytes = (meta.width > maxDim || meta.height > maxDim)
          ? await sharp(buf).resize(maxDim, maxDim, { fit: 'inside' }).jpeg({ quality: 84 }).toBuffer()
          : await sharp(buf).jpeg({ quality: 86 }).toBuffer();
        out = { bytes, mime: 'image/jpeg', hasAlpha: false }; break;
      }
      if (low.endsWith('.ozj') && buf.length > 24) {
        const jpg = buf.subarray(24);
        const meta = await sharp(jpg).metadata();
        const bytes = (meta.width > maxDim || meta.height > maxDim)
          ? await sharp(jpg).resize(maxDim, maxDim, { fit: 'inside' }).jpeg({ quality: 84 }).toBuffer()
          : await sharp(jpg).jpeg({ quality: 86 }).toBuffer();
        out = { bytes, mime: 'image/jpeg', hasAlpha: false }; break;
      }
      if (low.endsWith('.png')) {
        const meta = await sharp(buf).metadata();
        const bytes = (meta.width > maxDim || meta.height > maxDim)
          ? await sharp(buf).resize(maxDim, maxDim, { fit: 'inside' }).png({ compressionLevel: 9 }).toBuffer()
          : await sharp(buf).png({ compressionLevel: 9 }).toBuffer();
        out = { bytes, mime: 'image/png', hasAlpha: true }; break;
      }
      if ((low.endsWith('.ozt') && buf.length > 22) || (low.endsWith('.tga') && buf.length > 18)) {
        const dec = decodeTgaRaw(low.endsWith('.ozt') ? buf.subarray(4) : buf);
        if (!dec) continue;
        let pipe = sharp(dec.raw, { raw: { width: dec.width, height: dec.height, channels: 4 } });
        if (dec.width > maxDim || dec.height > maxDim) pipe = pipe.resize(maxDim, maxDim, { fit: 'inside' });
        if (dec.hasAlpha) {
          out = { bytes: await pipe.png({ compressionLevel: 9 }).toBuffer(), mime: 'image/png', hasAlpha: true };
        } else {
          out = { bytes: await pipe.jpeg({ quality: 84 }).toBuffer(), mime: 'image/jpeg', hasAlpha: false };
        }
        break;
      }
    } catch { continue; }
  }
  if (!out && folder === 'Monster') {
    out = await resolveTexture('NPC', texNameRaw, maxDim);
  } else if (!out && folder === 'Skill') {
    out = await resolveTexture('Item', texNameRaw, maxDim);
  }
  resolvedTexCache.set(key, out);
  return out;
}

// =========================================================================
// BUILD SKELETON + FIXED ANIMATION EXPORTER (lockPositions + Quat Sign + Loop Closure!)
// =========================================================================
function buildSkeletonInDoc(doc, buffer, skelBmd, restAct = 0) {
  const scene = doc.createScene('Scene');
  const rootNode = doc.createNode('MU_Root');
  rootNode.setRotation([-Math.SQRT1_2, 0, 0, Math.SQRT1_2]); // RotX(-90 deg) Z-up -> Y-up
  rootNode.setScale([0.01, 0.01, 0.01]);
  scene.addChild(rootNode);

  const numBones = Math.max(1, skelBmd.bones.length);
  const boneNodes = [];
  const localBindMats = [];
  const worldBindMats = [];

  for (let b = 0; b < numBones; b++) {
    const bone = skelBmd.bones[b];
    const node = doc.createNode(bone ? bone.name : `Bone_${b}`);
    let t = [0, 0, 0], q = [0, 0, 0, 1];
    if (bone && !bone.dummy && bone.frames[restAct] && bone.frames[restAct].pos.length >= 3) {
      const fr = bone.frames[restAct];
      t = [fr.pos[0], fr.pos[1], fr.pos[2]];
      q = muEulerToQuat(fr.rot[0], fr.rot[1], fr.rot[2]);
    }
    node.setTranslation(t);
    node.setRotation(q);
    boneNodes.push(node);
    localBindMats.push(mat4FromTRS(t, q));
  }

  for (let b = 0; b < numBones; b++) {
    const pIdx = skelBmd.bones[b]?.parent ?? -1;
    if (pIdx >= 0 && pIdx < numBones && pIdx !== b) boneNodes[pIdx].addChild(boneNodes[b]);
    else rootNode.addChild(boneNodes[b]);
  }

  const computed = new Array(numBones).fill(false);
  function getWorldBind(b) {
    if (computed[b]) return worldBindMats[b];
    const pIdx = skelBmd.bones[b]?.parent ?? -1;
    worldBindMats[b] = (pIdx >= 0 && pIdx < numBones && pIdx !== b)
      ? mat4Mul(getWorldBind(pIdx), localBindMats[b])
      : localBindMats[b];
    computed[b] = true;
    return worldBindMats[b];
  }
  for (let b = 0; b < numBones; b++) getWorldBind(b);

  const skin = doc.createSkin('MU_Skin');
  const ibmArray = new Float32Array(numBones * 16);
  for (let b = 0; b < numBones; b++) {
    skin.addJoint(boneNodes[b]);
    ibmArray.set(mat4InvertRigid(worldBindMats[b]), b * 16);
  }
  skin.setInverseBindMatrices(doc.createAccessor('IBM').setType('MAT4').setArray(ibmArray).setBuffer(buffer));
  return { rootNode, boneNodes, worldBindMats, skin, numBones };
}

function exportAnimations(doc, buffer, skelBmd, boneNodes, clipSpecs) {
  const numBones = boneNodes.length;
  for (const spec of clipSpecs) {
    const { name, idx, fps = 10.0, loop = false, lockXY = null } = spec;
    const act = skelBmd.actions[idx];
    if (!act || act.numKeys <= 0) continue;
    const nk = act.numKeys;
    const doLoop = loop && nk > 1;
    const outKeys = doLoop ? nk + 1 : nk;
    const doLockRootXY = lockXY !== null ? lockXY : !!act.lockPositions;

    const times = new Float32Array(outKeys);
    for (let k = 0; k < outKeys; k++) times[k] = k / fps;
    const timeAcc = doc.createAccessor(`${name}_t`).setType('SCALAR').setArray(times).setBuffer(buffer);
    const anim = doc.createAnimation(name);

    for (let b = 0; b < numBones; b++) {
      const bone = skelBmd.bones[b];
      if (!bone || bone.dummy || !bone.frames[idx]) continue;
      const fr = bone.frames[idx];
      const posArr = new Float32Array(outKeys * 3);
      const rotArr = new Float32Array(outKeys * 4);

      let prevQ = null;
      const rootX0 = fr.pos[0];
      const rootY0 = fr.pos[1];

      for (let k = 0; k < outKeys; k++) {
        const srcK = k < nk ? k : 0;
        // FIX #1: On lockPositions (Walk/Run/Fly/Monster Walk), lock Bone 0 horizontal (X, Y) to frame 0 while preserving Z bounce/float!
        if (b === 0 && doLockRootXY) {
          posArr[k * 3]     = rootX0;
          posArr[k * 3 + 1] = rootY0;
          posArr[k * 3 + 2] = fr.pos[srcK * 3 + 2];
        } else {
          posArr[k * 3]     = fr.pos[srcK * 3];
          posArr[k * 3 + 1] = fr.pos[srcK * 3 + 1];
          posArr[k * 3 + 2] = fr.pos[srcK * 3 + 2];
        }
        // FIX #2: Enforce quaternion hemisphere continuity (dot >= 0) so SLERP never spins 350 degrees!
        let q = muEulerToQuat(fr.rot[srcK * 3], fr.rot[srcK * 3 + 1], fr.rot[srcK * 3 + 2]);
        if (prevQ) {
          const dot = prevQ[0]*q[0] + prevQ[1]*q[1] + prevQ[2]*q[2] + prevQ[3]*q[3];
          if (dot < 0) q = [-q[0], -q[1], -q[2], -q[3]];
        }
        prevQ = q;
        rotArr[k * 4]     = q[0];
        rotArr[k * 4 + 1] = q[1];
        rotArr[k * 4 + 2] = q[2];
        rotArr[k * 4 + 3] = q[3];
      }

      const pAcc = doc.createAccessor().setType('VEC3').setArray(posArr).setBuffer(buffer);
      const rAcc = doc.createAccessor().setType('VEC4').setArray(rotArr).setBuffer(buffer);
      const pSamp = doc.createAnimationSampler().setInput(timeAcc).setOutput(pAcc).setInterpolation('LINEAR');
      const rSamp = doc.createAnimationSampler().setInput(timeAcc).setOutput(rAcc).setInterpolation('LINEAR');
      anim.addSampler(pSamp).addChannel(doc.createAnimationChannel().setTargetNode(boneNodes[b]).setTargetPath('translation').setSampler(pSamp));
      anim.addSampler(rSamp).addChannel(doc.createAnimationChannel().setTargetNode(boneNodes[b]).setTargetPath('rotation').setSampler(rSamp));
    }
  }
}

async function addBmdMeshesToNode(doc, buffer, folder, bmd, worldBindMats, skin, meshName, texCache, opts = {}) {
  const { metallic = 0.35, roughness = 0.50, additiveGlow = false, maxTex = 256 } = opts;
  const numBones = worldBindMats.length;
  const gltfMesh = doc.createMesh(meshName);
  let prims = 0;

  for (const m of bmd.meshes) {
    const texBase = path.basename((m.textureName || '').replace(/\\/g, '/'));
    if (/^(hide(_m)?|.*_h)\./i.test(texBase)) continue;
    const positions = [], normals = [], uvs = [], joints = [], weights = [];
    const pushVert = (vi, ni, ti) => {
      const v = m.vertices[vi];
      if (!v) return;
      const n = m.normals[ni] || { node: v.node, x: 0, y: 0, z: 1 };
      const tc = m.texCoords[ti] || { u: 0, v: 0 };
      const bIdx = (v.node >= 0 && v.node < numBones) ? v.node : 0;
      const wm = worldBindMats[bIdx];
      const wp = transformPt(wm, v.x, v.y, v.z);
      const wn = transformDir(wm, n.x, n.y, n.z);
      positions.push(wp[0], wp[1], wp[2]);
      normals.push(wn[0], wn[1], wn[2]);
      uvs.push(tc.u, tc.v);
      joints.push(bIdx, 0, 0, 0);
      weights.push(1, 0, 0, 0);
    };
    for (const tri of m.triangles) {
      if (tri.poly >= 3) {
        pushVert(tri.vIdx[0], tri.nIdx[0], tri.tIdx[0]);
        pushVert(tri.vIdx[2], tri.nIdx[2], tri.tIdx[2]);
        pushVert(tri.vIdx[1], tri.nIdx[1], tri.tIdx[1]);
      }
      if (tri.poly === 4) {
        pushVert(tri.vIdx[0], tri.nIdx[0], tri.tIdx[0]);
        pushVert(tri.vIdx[3], tri.nIdx[3], tri.tIdx[3]);
        pushVert(tri.vIdx[2], tri.nIdx[2], tri.tIdx[2]);
      }
    }
    if (!positions.length) continue;
    const prim = doc.createPrimitive();
    prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(positions)).setBuffer(buffer));
    prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(normals)).setBuffer(buffer));
    prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uvs)).setBuffer(buffer));
    if (skin) {
      prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(new Uint16Array(joints)).setBuffer(buffer));
      prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(new Float32Array(weights)).setBuffer(buffer));
    }

    const matKey = `${texBase.toLowerCase()}_${additiveGlow ? 1 : 0}`;
    let mat = texCache.get(matKey);
    if (!mat) {
      const isBright = additiveGlow || /_r\.[^.]+$/i.test(texBase);
      mat = doc.createMaterial(texBase || `Mat_${prims}`)
        .setMetallicFactor(metallic)
        .setRoughnessFactor(roughness)
        .setDoubleSided(true);
      const texData = texBase ? await resolveTexture(folder, texBase, maxTex) : null;
      if (texData) {
        const gltfTex = doc.createTexture(texBase).setImage(new Uint8Array(texData.bytes)).setMimeType(texData.mime);
        mat.setBaseColorTexture(gltfTex);
        if (isBright) {
          mat.setEmissiveTexture(gltfTex).setEmissiveFactor([0.85, 0.85, 0.85]);
          if (texData.hasAlpha) mat.setAlphaMode('BLEND');
        } else if (texData.hasAlpha) {
          mat.setAlphaMode('MASK').setAlphaCutoff(0.38);
        }
      }
      texCache.set(matKey, mat);
    }
    prim.setMaterial(mat);
    gltfMesh.addPrimitive(prim);
    prims++;
  }
  if (!prims) return null;
  const node = doc.createNode(meshName).setMesh(gltfMesh);
  if (skin) node.setSkin(skin);
  return node;
}

const nodeIO = new NodeIO();

// =========================================================================
// 1. EXPORT MASTER PLAYER.BMD SKELETON + ALL 38 AUTHENTIC ANIMATIONS!
// =========================================================================
const PLAYER_CLIP_SPECS = [
  // Standing / Idle stances (by gender, weapon, and Wings Hover!)
  { name: 'IdleMale',      idx: 1,   fps: 6.5,  loop: true },
  { name: 'IdleFemale',    idx: 2,   fps: 6.5,  loop: true },
  { name: 'IdleSum',       idx: 3,   fps: 6.5,  loop: true },
  { name: 'IdleSword',     idx: 4,   fps: 7.0,  loop: true },
  { name: 'Idle2H',        idx: 5,   fps: 7.0,  loop: true },
  { name: 'IdleBow',       idx: 8,   fps: 7.0,  loop: true },
  { name: 'IdleWand',      idx: 10,  fps: 7.5,  loop: true },
  { name: 'IdleFly',       idx: 11,  fps: 7.5,  loop: true }, // Hovering in mid-air with Wings!
  { name: 'IdleFlyBow',    idx: 12,  fps: 7.5,  loop: true }, // Hovering with Bow + Wings!

  // Safe Zone Calm Walking (lockPositions = 1!)
  { name: 'WalkMale',      idx: 15,  fps: 11.0, loop: true },
  { name: 'WalkFemale',    idx: 16,  fps: 11.0, loop: true },
  { name: 'WalkSword',     idx: 17,  fps: 11.0, loop: true },
  { name: 'Walk2H',        idx: 18,  fps: 11.0, loop: true },
  { name: 'WalkBow',       idx: 21,  fps: 11.0, loop: true },

  // Combat Running & WING FLIGHT!
  { name: 'Run',           idx: 25,  fps: 13.0, loop: true },
  { name: 'RunSword',      idx: 26,  fps: 13.0, loop: true },
  { name: 'Run2H',         idx: 28,  fps: 13.0, loop: true },
  { name: 'RunBow',        idx: 30,  fps: 13.0, loop: true },
  { name: 'RunWand',       idx: 32,  fps: 13.0, loop: true },
  { name: 'Fly',           idx: 34,  fps: 10.5, loop: true }, // SOARING FLIGHT WITH WINGS!
  { name: 'FlyBow',        idx: 35,  fps: 10.5, loop: true }, // SOARING FLIGHT WITH BOW + WINGS!

  // Authentic MU Basic & Skill Attacks
  { name: 'AttackFist',    idx: 38,  fps: 13.0, loop: false },
  { name: 'AttackSword1',  idx: 39,  fps: 13.5, loop: false },
  { name: 'AttackSword2',  idx: 40,  fps: 13.5, loop: false },
  { name: 'Attack2H1',     idx: 43,  fps: 13.0, loop: false },
  { name: 'Attack2H2',     idx: 44,  fps: 13.0, loop: false },
  { name: 'AttackBow',     idx: 50,  fps: 13.0, loop: false },
  { name: 'AttackFlyBow',  idx: 52,  fps: 13.0, loop: false }, // Flying Bow Shot!
  { name: 'SkillWheel',    idx: 65,  fps: 16.0, loop: false }, // TRUE Twisting Slash 360!
  { name: 'SkillFury',     idx: 66,  fps: 14.0, loop: false }, // TRUE Rageful Blow jump slam!
  { name: 'SkillVitality', idx: 67,  fps: 12.0, loop: false }, // Swell of Life / Warcry!
  { name: 'SkillSpear',    idx: 70,  fps: 14.0, loop: false }, // Death Stab thrust!
  { name: 'SkillHand',     idx: 146, fps: 13.0, loop: false }, // Mage cast
  { name: 'SkillWeapon',   idx: 148, fps: 13.0, loop: false }, // Staff / Scepter cast
  { name: 'SkillElfBuff',  idx: 150, fps: 12.0, loop: false }, // Elf Buff / Heal
  { name: 'SkillFlash',    idx: 152, fps: 15.0, loop: false }, // Evil Spirit / Lightning
  { name: 'SkillInferno',  idx: 153, fps: 14.0, loop: false }, // Inferno / Meteor / Ice Storm
  { name: 'SkillBlow',     idx: 176, fps: 14.0, loop: false }, // Blow of Destruction
  { name: 'SkillMultiShot',idx: 178, fps: 13.0, loop: false }, // Elf Multi-Shot
  { name: 'SkillRfThrust', idx: 247, fps: 15.0, loop: false }, // RF Beast Uppercut / Dragon Roar
  { name: 'SkillRfKick',   idx: 252, fps: 14.0, loop: false }, // RF Dragon Kick
  { name: 'Defense',       idx: 186, fps: 12.0, loop: false }, // Shield Block
  { name: 'Hit',           idx: 230, fps: 13.0, loop: false }, // PLAYER_SHOCK
  { name: 'Die',           idx: 231, fps: 12.0, loop: false }, // PLAYER_DIE1

  // Authentic MU Season 6 Fenrir Riding Animations (Player.bmd 90..129, exact MuMain PlaySpeed * 25 FPS!)
  { name: 'FenrirStand',      idx: 122, fps: 10.0,  loop: true,  lockXY: false }, // PLAYER_FENRIR_STAND (11k)
  { name: 'FenrirStand2H',    idx: 123, fps: 10.0,  loop: true,  lockXY: false }, // PLAYER_FENRIR_STAND_TWO_SWORD
  { name: 'FenrirStandRight', idx: 124, fps: 10.0,  loop: true,  lockXY: false }, // PLAYER_FENRIR_STAND_ONE_RIGHT
  { name: 'FenrirStandLeft',  idx: 125, fps: 10.0,  loop: true,  lockXY: false }, // PLAYER_FENRIR_STAND_ONE_LEFT (Bow)
  { name: 'FenrirWalk',       idx: 126, fps: 11.25, loop: true,  lockXY: false }, // PLAYER_FENRIR_WALK (20k)
  { name: 'FenrirWalk2H',     idx: 127, fps: 11.25, loop: true,  lockXY: false }, // PLAYER_FENRIR_WALK_TWO_SWORD
  { name: 'FenrirWalkRight',  idx: 128, fps: 11.25, loop: true,  lockXY: false }, // PLAYER_FENRIR_WALK_ONE_RIGHT
  { name: 'FenrirWalkLeft',   idx: 129, fps: 11.25, loop: true,  lockXY: false }, // PLAYER_FENRIR_WALK_ONE_LEFT
  { name: 'FenrirRun',        idx: 110, fps: 17.75, loop: true,  lockXY: false }, // PLAYER_FENRIR_RUN (13k, 0.71*25)
  { name: 'FenrirRun2H',      idx: 111, fps: 17.75, loop: true,  lockXY: false }, // PLAYER_FENRIR_RUN_TWO_SWORD
  { name: 'FenrirRunRight',   idx: 112, fps: 17.75, loop: true,  lockXY: false }, // PLAYER_FENRIR_RUN_ONE_RIGHT
  { name: 'FenrirRunLeft',    idx: 113, fps: 17.75, loop: true,  lockXY: false }, // PLAYER_FENRIR_RUN_ONE_LEFT
  { name: 'FenrirRunElf',     idx: 118, fps: 17.75, loop: true,  lockXY: false }, // PLAYER_FENRIR_RUN_ELF
  { name: 'FenrirRunElfLeft', idx: 121, fps: 17.75, loop: true,  lockXY: false }, // PLAYER_FENRIR_RUN_ONE_LEFT_ELF
  { name: 'FenrirAttack',     idx: 90,  fps: 11.25, loop: false, lockXY: false }, // PLAYER_FENRIR_ATTACK (7k)
  { name: 'FenrirAttackDl',   idx: 93,  fps: 9.0,   loop: false, lockXY: false }, // PLAYER_FENRIR_ATTACK_DARKLORD_SWORD
  { name: 'FenrirAttack2H',   idx: 96,  fps: 11.25, loop: false, lockXY: false }, // PLAYER_FENRIR_ATTACK_TWO_SWORD
  { name: 'FenrirAttackMagic',idx: 97,  fps: 9.0,   loop: false, lockXY: false }, // PLAYER_FENRIR_ATTACK_MAGIC
  { name: 'FenrirAttackSword',idx: 100, fps: 11.25, loop: false, lockXY: false }, // PLAYER_FENRIR_ATTACK_ONE_SWORD
  { name: 'FenrirAttackBow',  idx: 101, fps: 11.25, loop: false, lockXY: false }, // PLAYER_FENRIR_ATTACK_BOW
  { name: 'FenrirSkill',      idx: 102, fps: 11.25, loop: false, lockXY: false }, // PLAYER_FENRIR_SKILL (13k)
  { name: 'FenrirHit',        idx: 106, fps: 11.25, loop: false, lockXY: false }, // PLAYER_FENRIR_DAMAGE (6k)

  // Authentic Rage Fighter Fenrir Riding Animations (Player.bmd 262..282)
  { name: 'RageFenrirStand',  idx: 274, fps: 5.5,   loop: true,  lockXY: false }, // PLAYER_RAGE_FENRIR_STAND (5k)
  { name: 'RageFenrirWalk',   idx: 266, fps: 11.25, loop: true,  lockXY: false }, // PLAYER_RAGE_FENRIR_WALK (10k)
  { name: 'RageFenrirRun',    idx: 270, fps: 8.9,   loop: true,  lockXY: false }, // PLAYER_RAGE_FENRIR_RUN (6k)
  { name: 'RageFenrirAttack', idx: 282, fps: 11.25, loop: false, lockXY: false }, // PLAYER_RAGE_FENRIR_ATTACK_RIGHT (4k)
  { name: 'RageFenrirSkill',  idx: 262, fps: 11.25, loop: false, lockXY: false }, // PLAYER_RAGE_FENRIR (7k)
  { name: 'RageFenrirHit',    idx: 278, fps: 11.25, loop: false, lockXY: false }, // PLAYER_RAGE_FENRIR_DAMAGE (3k)

  // Authentic Uniria / Dinorant & Dark Horse Riding Animations (Player.bmd 13..14, 36..37, 54..58, 78..87)
  { name: 'RideStand',        idx: 13,  fps: 7.0,   loop: true,  lockXY: false }, // PLAYER_STOP_RIDE
  { name: 'RideStandWeapon',  idx: 14,  fps: 7.0,   loop: true,  lockXY: false }, // PLAYER_STOP_RIDE_WEAPON
  { name: 'RideRun',          idx: 36,  fps: 10.5,  loop: true,  lockXY: true  }, // PLAYER_RUN_RIDE
  { name: 'RideRunWeapon',    idx: 37,  fps: 10.5,  loop: true,  lockXY: true  }, // PLAYER_RUN_RIDE_WEAPON
  { name: 'RideAttackSword',  idx: 54,  fps: 11.5,  loop: false, lockXY: false }, // PLAYER_ATTACK_RIDE_SWORD
  { name: 'RideAttackBow',    idx: 58,  fps: 11.5,  loop: false, lockXY: false }, // PLAYER_ATTACK_RIDE_BOW
  { name: 'HorseStand',       idx: 78,  fps: 7.5,   loop: true,  lockXY: false }, // PLAYER_STOP_RIDE_HORSE
  { name: 'HorseRun',         idx: 79,  fps: 8.5,   loop: true,  lockXY: false }, // PLAYER_RUN_RIDE_HORSE
  { name: 'HorseAttack',      idx: 84,  fps: 10.5,  loop: false, lockXY: false }, // PLAYER_ATTACK_RIDE_HORSE_SWORD
  { name: 'HorseSkill',       idx: 87,  fps: 11.0,  loop: false, lockXY: false }  // PLAYER_ATTACK_DARKHORSE
];

async function exportPlayerMasterSkeleton(playerBmd) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const { rootNode, boneNodes, skin } = buildSkeletonInDoc(doc, buffer, playerBmd, 1);

  // Tiny hidden anchor triangle bound to MU_Skin so glTF loaders always construct the full 60-bone THREE.Skeleton!
  const anchorMesh = doc.createMesh('SkeletonAnchor');
  const prim = doc.createPrimitive();
  prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array([0,0,0, 0.001,0,0, 0,0.001,0])).setBuffer(buffer));
  prim.setAttribute('NORMAL',   doc.createAccessor().setType('VEC3').setArray(new Float32Array([0,0,1, 0,0,1, 0,0,1])).setBuffer(buffer));
  prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(new Uint16Array([0,0,0,0, 0,0,0,0, 0,0,0,0])).setBuffer(buffer));
  prim.setAttribute('WEIGHTS_0',doc.createAccessor().setType('VEC4').setArray(new Float32Array([1,0,0,0, 1,0,0,0, 1,0,0,0])).setBuffer(buffer));
  anchorMesh.addPrimitive(prim);
  const anchorNode = doc.createNode('SkeletonAnchor').setMesh(anchorMesh).setSkin(skin);
  rootNode.addChild(anchorNode);

  exportAnimations(doc, buffer, playerBmd, boneNodes, PLAYER_CLIP_SPECS);
  const outPath = path.join(OUT_ROOT, 'player_skeleton.glb');
  await nodeIO.write(outPath, doc);
  console.log(`OK player_skeleton.glb (${(fs.statSync(outPath).size / 1024).toFixed(1)} KB, ${PLAYER_CLIP_SPECS.length} clips)`);
}

// =========================================================================
// 2. EXPORT MODULAR 5-SLOT ARMOR SETS (ZERO DUPLICATED ANIMATIONS!)
// =========================================================================
const ARMOR_SETS = [
  // Naked Base Class Bodies (used whenever an armor slot is unequipped!)
  { id: 'base_dw',       pre: 'Class', n: '01', metallic: 0.18, roughness: 0.65 },
  { id: 'base_dk',       pre: 'Class', n: '02', metallic: 0.22, roughness: 0.60 },
  { id: 'base_fe',       pre: 'Class', n: '03', metallic: 0.18, roughness: 0.62 },
  { id: 'base_mg',       pre: 'Class', n: '04', metallic: 0.25, roughness: 0.58 },
  { id: 'base_dl',       pre: 'Class', n: '05', metallic: 0.28, roughness: 0.55 },
  { id: 'base_sum',      pre: 'Class', n: '06', metallic: 0.18, roughness: 0.62 },
  { id: 'base_rf',       pre: 'Class', n: '07', metallic: 0.22, roughness: 0.60 },

  // Authentic MU Season 6 DK / Warrior Armor Tiers
  { id: 'set_leather',      pre: 'Male', n: '06', metallic: 0.22, roughness: 0.68 },
  { id: 'set_bronze',       pre: 'Male', n: '01', metallic: 0.45, roughness: 0.46 },
  { id: 'set_scale',        pre: 'Male', n: '07', metallic: 0.46, roughness: 0.46 },
  { id: 'set_brass',        pre: 'Male', n: '09', metallic: 0.52, roughness: 0.40 },
  { id: 'set_plate',        pre: 'Male', n: '10', metallic: 0.55, roughness: 0.38 },
  { id: 'set_dragon',       pre: 'Male', n: '02', metallic: 0.48, roughness: 0.42 },
  { id: 'set_black_dragon', pre: 'Male', n: '17', metallic: 0.52, roughness: 0.38 },
  { id: 'set_great_dragon', pre: 'Male', n: '22', metallic: 0.56, roughness: 0.36 },

  // Authentic MU Season 6 DW / Wizard Armor Tiers
  { id: 'set_pad',          pre: 'Male', n: '03', metallic: 0.26, roughness: 0.58 },
  { id: 'set_bone',         pre: 'Male', n: '05', metallic: 0.28, roughness: 0.56 },
  { id: 'set_sphinx',       pre: 'Male', n: '08', metallic: 0.38, roughness: 0.48 },
  { id: 'set_legendary',    pre: 'Male', n: '04', metallic: 0.42, roughness: 0.44 },
  { id: 'set_grand_soul',   pre: 'Male', n: '19', metallic: 0.48, roughness: 0.40 },

  // Authentic MU Season 6 Fairy Elf Armor Tiers
  { id: 'set_vine',         pre: 'Elf',  n: '01', metallic: 0.22, roughness: 0.62 },
  { id: 'set_silk',         pre: 'Elf',  n: '02', metallic: 0.25, roughness: 0.54 },
  { id: 'set_wind',         pre: 'Elf',  n: '03', metallic: 0.30, roughness: 0.50 },
  { id: 'set_spirit',       pre: 'Elf',  n: '04', metallic: 0.36, roughness: 0.46 },
  { id: 'set_guardian',     pre: 'Elf',  n: '05', metallic: 0.42, roughness: 0.42 },
  { id: 'set_red_spirit',   pre: 'Male', n: '25', metallic: 0.45, roughness: 0.40 },

  // Authentic MU Season 6 MG / DL / SUM / RF Signature Sets
  { id: 'set_storm_crow',   pre: 'Male', n: '16', metallic: 0.48, roughness: 0.40 },
  { id: 'set_dark_steel',   pre: 'Male', n: '28', metallic: 0.50, roughness: 0.40 },
  { id: 'set_dark_master',  pre: 'Male', n: '29', metallic: 0.54, roughness: 0.38 },
  { id: 'set_mystery',      pre: 'Male', n: '40', metallic: 0.32, roughness: 0.50 },
  { id: 'set_red_wing',     pre: 'Male', n: '41', metallic: 0.38, roughness: 0.46 },
  { id: 'set_sacred_fire',  pre: 'Male', n: '60', metallic: 0.44, roughness: 0.42 },
  { id: 'set_phoenix_soul', pre: 'Male', n: '74', metallic: 0.50, roughness: 0.38 }
];

async function exportModularArmorSet(playerBmd, setDef) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const { rootNode, worldBindMats, skin } = buildSkeletonInDoc(doc, buffer, playerBmd, 1);
  const texCache = new Map();

  const fp = setDef.filePrefix || '';
  const slots = [
    ['Slot_Helm',   `${fp}Helm${setDef.pre}${setDef.n}.bmd`],
    ['Slot_Armor',  `${fp}Armor${setDef.pre}${setDef.n}.bmd`],
    ['Slot_Pants',  `${fp}Pant${setDef.pre}${setDef.n}.bmd`],
    ['Slot_Gloves', `${fp}Glove${setDef.pre}${setDef.n}.bmd`],
    ['Slot_Boots',  `${fp}Boot${setDef.pre}${setDef.n}.bmd`]
  ];

  let exportedSlots = 0;
  for (const [slotName, bmdFile] of slots) {
    const raw = await fetchDataFile('Player', bmdFile);
    if (!raw) continue;
    const bmd = parseBmd(raw);
    const node = await addBmdMeshesToNode(doc, buffer, 'Player', bmd, worldBindMats, skin, slotName, texCache, {
      metallic: setDef.metallic,
      roughness: setDef.roughness,
      maxTex: 256
    });
    if (node) {
      rootNode.addChild(node);
      exportedSlots++;
    }
  }
  if (!exportedSlots) return 0;
  await doc.transform(dedup());
  const outPath = path.join(OUT_SETS, `${setDef.id}.glb`);
  await nodeIO.write(outPath, doc);
  const sz = fs.statSync(outPath).size;
  console.log(`OK sets/${setDef.id}.glb (${(sz / 1024).toFixed(1)} KB, ${exportedSlots} slots)`);
  return sz;
}

// =========================================================================
// 3. EXPORT 36 AUTHENTIC MU WEAPONS & SHIELDS + 9 ANIMATED MU WINGS!
// =========================================================================
const ITEM_MODELS = [
  // DK Swords
  { id: 'wpn_short_sword',       file: 'Sword02.bmd',  metallic: 0.62, roughness: 0.32 },
  { id: 'wpn_gladius',           file: 'Sword07.bmd',  metallic: 0.62, roughness: 0.32 },
  { id: 'wpn_blade',             file: 'Sword06.bmd',  metallic: 0.64, roughness: 0.30 },
  { id: 'wpn_crystal_sword',     file: 'Mace06.bmd',   metallic: 0.58, roughness: 0.25 },
  { id: 'wpn_lightning_sword',   file: 'Sword15.bmd',  metallic: 0.66, roughness: 0.26 },
  { id: 'wpn_destruction_sword', file: 'Sword17.bmd',  metallic: 0.66, roughness: 0.26 },
  { id: 'wpn_knight_blade',      file: 'sword21.bmd',  metallic: 0.68, roughness: 0.25 },
  { id: 'wpn_bone_blade',        file: 'HDK_Sword.bmd',metallic: 0.65, roughness: 0.28 },
  { id: 'wpn_archangel_sword',   file: 'Sword20.bmd',  metallic: 0.70, roughness: 0.24 },

  // DW Staffs
  { id: 'wpn_skull_staff',       file: 'Staff01.bmd',  metallic: 0.45, roughness: 0.42 },
  { id: 'wpn_angelic_staff',     file: 'Staff02.bmd',  metallic: 0.52, roughness: 0.34 },
  { id: 'wpn_gorgon_staff',      file: 'Staff05.bmd',  metallic: 0.52, roughness: 0.36 },
  { id: 'wpn_legendary_staff',   file: 'Staff06.bmd',  metallic: 0.56, roughness: 0.30 },
  { id: 'wpn_resurrection_staff',file: 'Staff07.bmd',  metallic: 0.56, roughness: 0.30 },
  { id: 'wpn_kundun_staff',      file: 'Staff12.bmd',  metallic: 0.60, roughness: 0.26 },
  { id: 'wpn_archangel_staff',   file: 'Staff11.bmd',  metallic: 0.62, roughness: 0.26 },

  // FE Bows & Crossbows
  { id: 'wpn_short_bow',         file: 'Bow01.bmd',    metallic: 0.35, roughness: 0.48 },
  { id: 'wpn_elven_bow',         file: 'Bow03.bmd',    metallic: 0.42, roughness: 0.40 },
  { id: 'wpn_tiger_bow',         file: 'Bow05.bmd',    metallic: 0.44, roughness: 0.38 },
  { id: 'wpn_silver_bow',        file: 'Bow06.bmd',    metallic: 0.56, roughness: 0.30 },
  { id: 'wpn_celestial_bow',     file: 'Bow18.bmd',    metallic: 0.56, roughness: 0.28 },
  { id: 'wpn_viper_bow',         file: 'Bow20.bmd',    metallic: 0.52, roughness: 0.32 },
  { id: 'wpn_sylph_bow',         file: 'HDK_Bow.bmd',  metallic: 0.55, roughness: 0.28 },
  { id: 'wpn_archangel_bow',     file: 'Bow19.bmd',    metallic: 0.62, roughness: 0.26 },

  // MG 2H Rune Blades
  { id: 'wpn_rune_blade',        file: 'Sword32.bmd',  metallic: 0.66, roughness: 0.26 },
  { id: 'wpn_dark_reign',        file: 'sword22.bmd',  metallic: 0.66, roughness: 0.26 },
  { id: 'wpn_explosion_blade',   file: 'HDK_Sword2.bmd',metallic: 0.66, roughness: 0.26 },

  // DL Scepters
  { id: 'wpn_battle_scepter',    file: 'Mace09.bmd',   metallic: 0.58, roughness: 0.32 },
  { id: 'wpn_great_scepter',     file: 'Mace11.bmd',   metallic: 0.62, roughness: 0.30 },
  { id: 'wpn_lord_scepter',      file: 'Mace12.bmd',   metallic: 0.64, roughness: 0.28 },
  { id: 'wpn_shining_scepter',   file: 'CW_Mace.bmd',  metallic: 0.66, roughness: 0.26 },
  { id: 'wpn_archangel_scepter', file: 'saint.bmd',    metallic: 0.68, roughness: 0.24 },

  // SUM Sticks & Books
  { id: 'wpn_mystery_stick',     file: 'Staff15.bmd',  metallic: 0.50, roughness: 0.36 },
  { id: 'wpn_redwing_stick',     file: 'Staff17.bmd',  metallic: 0.54, roughness: 0.32 },
  { id: 'shd_sahamutt_book',     file: 'Book_of_Sahamutt.bmd', metallic: 0.38, roughness: 0.45 },

  // RF Claws / Gloves
  { id: 'wpn_sacred_glove',      file: 'Sword33.bmd',  metallic: 0.58, roughness: 0.32 },
  { id: 'wpn_phoenix_claw',      file: 'Sword36.bmd',  metallic: 0.62, roughness: 0.28 },

  // Shields (9 iconic tiers!)
  { id: 'shd_buckler',           file: 'Shield05.bmd', metallic: 0.52, roughness: 0.42 },
  { id: 'shd_horn',              file: 'Shield02.bmd', metallic: 0.52, roughness: 0.40 },
  { id: 'shd_kite',              file: 'Shield03.bmd', metallic: 0.56, roughness: 0.36 },
  { id: 'shd_skull',             file: 'Shield07.bmd', metallic: 0.52, roughness: 0.38 },
  { id: 'shd_plate',             file: 'Shield10.bmd', metallic: 0.60, roughness: 0.32 },
  { id: 'shd_dragon',            file: 'Shield14.bmd', metallic: 0.60, roughness: 0.30 },
  { id: 'shd_legendary',         file: 'Shield15.bmd', metallic: 0.58, roughness: 0.30 },
  { id: 'shd_grandsoul',         file: 'shield16.bmd', metallic: 0.60, roughness: 0.28 },
  { id: 'shd_elemental',         file: 'shield17.bmd', metallic: 0.55, roughness: 0.30 },

  // Authentic MU Season 6 Animated Wings (Tier 1, Tier 2, Tier 3!)
  { id: 'wing_fairy',            file: 'Wing01.bmd',   wing: true, additiveGlow: true },
  { id: 'wing_heaven',           file: 'Wing02.bmd',   wing: true, additiveGlow: true },
  { id: 'wing_satan',            file: 'Wing03.bmd',   wing: true, additiveGlow: true },
  { id: 'wing_spirit',           file: 'Wing04.bmd',   wing: true, additiveGlow: true },
  { id: 'wing_soul',             file: 'Wing05.bmd',   wing: true, additiveGlow: true },
  { id: 'wing_dragon',           file: 'Wing06.bmd',   wing: true, additiveGlow: true },
  { id: 'wing_storm',            file: 'wing08.bmd',   wing: true, additiveGlow: true },
  { id: 'wing_eternal',          file: 'wing09.bmd',   wing: true, additiveGlow: true },
  { id: 'wing_illusion',         file: 'wing10.bmd',   wing: true, additiveGlow: true }
];

async function exportItemOrWing(item) {
  const folder = item.folder || 'Item';
  const raw = await fetchDataFile(folder, item.file);
  if (!raw) { console.log(`SKIP missing ${folder}/${item.file}`); return 0; }
  const bmd = parseBmd(raw);
  const doc = new Document();
  const buffer = doc.createBuffer();
  const hasAnim = bmd.bones.length > 1 && bmd.actions.some(a => a.numKeys > 1);
  const { rootNode, boneNodes, worldBindMats, skin } = buildSkeletonInDoc(doc, buffer, bmd, 0);
  const texCache = new Map();
  const node = await addBmdMeshesToNode(doc, buffer, folder, bmd, worldBindMats, hasAnim ? skin : null, item.id, texCache, {
    metallic: item.metallic ?? 0.35,
    roughness: item.roughness ?? 0.38,
    additiveGlow: !!item.additiveGlow,
    maxTex: 256
  });
  if (!node) return 0;
  rootNode.addChild(node);
  if (hasAnim) {
    exportAnimations(doc, buffer, bmd, boneNodes, [{ name: 'Flap', idx: 0, fps: 9.0, loop: true, lockXY: false }]);
  }
  await doc.transform(dedup(), prune());
  const outPath = path.join(OUT_ITEMS, `${item.id}.glb`);
  await nodeIO.write(outPath, doc);
  const sz = fs.statSync(outPath).size;
  console.log(`OK items/${item.id}.glb (${(sz / 1024).toFixed(1)} KB${hasAnim ? ', animated' : ''})`);
  return sz;
}

// =========================================================================
// 4. RE-EXPORT ALL 17 MU MONSTERS & BOSSES WITH FIXED LOCKPOS + FULL ACTIONS!
// =========================================================================
const MONSTERS = [
  { outName: 'mob_bull_fighter',    file: 'Monster01.bmd' },
  { outName: 'mob_budge_dragon',    file: 'Monster03.bmd' },
  { outName: 'mob_lich',            file: 'Monster05.bmd' },
  { outName: 'mob_yeti',            file: 'Monster14.bmd' },
  { outName: 'mob_assassin',        file: 'Monster15.bmd' },
  { outName: 'mob_ice_queen',       file: 'Monster19.bmd' },
  { outName: 'mob_goblin',          file: 'Monster20.bmd' },
  { outName: 'mob_agon',            file: 'Monster25.bmd' },
  { outName: 'mob_stone_golem',     file: 'Monster26.bmd' },
  { outName: 'mob_skeleton_knight', file: 'Monster58.bmd', metallic: 0.35, roughness: 0.55 },
  { outName: 'mob_magic_skeleton',  file: 'Monster63.bmd' },
  { outName: 'mob_blood_soldier',   file: 'Monster66.bmd', metallic: 0.38, roughness: 0.52 },
  { outName: 'mob_bc_statue',       file: 'Monster75.bmd', metallic: 0.40, roughness: 0.35 },
  { outName: 'boss_death_angel',    file: 'Monster64.bmd', metallic: 0.42, roughness: 0.45 },
  { outName: 'boss_kundun',         file: 'monster65.bmd', metallic: 0.45, roughness: 0.42 },
  { outName: 'boss_maya_hand',      file: 'monster119.bmd',metallic: 0.42, roughness: 0.45 },
  { outName: 'boss_selupan',        file: 'Monster151.bmd',metallic: 0.35, roughness: 0.45 }
];

const EXPANSION_MONSTERS = [
  // Dungeon (World2)
  { outName: 'mob_hound',          file: 'Monster02.bmd' },
  { outName: 'mob_dark_knight',    file: 'Monster04.bmd', metallic: 0.42, roughness: 0.48 },
  { outName: 'boss_gorgon',        file: 'Monster12.bmd', metallic: 0.38, roughness: 0.48 },
  // Elbeland (World52)
  { outName: 'mob_rabbit',         file: 'Monster129.bmd' },
  { outName: 'mob_butterfly',      file: 'Monster130.bmd' },
  { outName: 'mob_cursed_lich',    file: 'Monster133.bmd', metallic: 0.32, roughness: 0.52 },
  { outName: 'boss_totem_golem',   file: 'Monster134.bmd', metallic: 0.28, roughness: 0.62 },
  // Lost Tower (World5)
  { outName: 'mob_devil',          file: 'Monster27.bmd', metallic: 0.30, roughness: 0.52 },
  { outName: 'boss_balrog',        file: 'Monster28.bmd', metallic: 0.42, roughness: 0.44 },
  { outName: 'mob_shadow',         file: 'Monster29.bmd' },
  { outName: 'mob_death_knight',   file: 'Monster30.bmd', metallic: 0.48, roughness: 0.42 },
  // Atlans (World8)
  { outName: 'mob_bahamut',        file: 'Monster34.bmd', metallic: 0.32, roughness: 0.42 },
  { outName: 'mob_vepar',          file: 'Monster35.bmd', metallic: 0.25, roughness: 0.48 },
  { outName: 'mob_valkyrie',       file: 'Monster36.bmd', metallic: 0.46, roughness: 0.38 },
  { outName: 'mob_lizard_king',    file: 'Monster37.bmd', metallic: 0.34, roughness: 0.46 },
  { outName: 'boss_hydra',         file: 'Monster38.bmd', metallic: 0.30, roughness: 0.40 },
  // Tarkan (World9)
  { outName: 'mob_tantallos',      file: 'Monster43.bmd', metallic: 0.48, roughness: 0.42 },
  { outName: 'mob_bloody_wolf',    file: 'Monster44.bmd' },
  { outName: 'mob_beam_knight',    file: 'Monster45.bmd', metallic: 0.52, roughness: 0.38 },
  { outName: 'mob_mutant',         file: 'Monster46.bmd' },
  // Icarus (World11)
  { outName: 'mob_alquamos',       file: 'Monster51.bmd', metallic: 0.35, roughness: 0.40 },
  { outName: 'mob_queen_rainier',  file: 'Monster52.bmd', metallic: 0.38, roughness: 0.42 },
  { outName: 'mob_phantom_knight', file: 'Monster54.bmd', metallic: 0.50, roughness: 0.38 },
  { outName: 'mob_drakan',         file: 'Monster55.bmd', metallic: 0.44, roughness: 0.40 },
  { outName: 'boss_phoenix',       file: 'Monster57.bmd', metallic: 0.38, roughness: 0.36 }
];

const EXPANSION_NPCS = [
  { outName: 'npc_wizard',       file: 'Wizard01.bmd' },
  { outName: 'npc_barmaid',      file: 'Girl01.bmd' },
  { outName: 'npc_man',          file: 'Man01.bmd' },
  { outName: 'npc_vault',        file: 'Storage01.bmd' },
  { outName: 'npc_sevina',       file: 'Sevina01.bmd' },
  { outName: 'npc_snow_wizard',  file: 'SnowWizard01.bmd' },
  { outName: 'npc_snow_merchant',file: 'SnowMerchant01.bmd' },
  { outName: 'npc_elf_merchant', file: 'ElfMerchant01.bmd' },
  { outName: 'npc_charon',       file: 'DevilNpc01.bmd' },
  { outName: 'npc_lugard',       file: 'Lugard.bmd' },
  { outName: 'npc_elpis',        file: 'Elpis.bmd' },
  { outName: 'npc_marlon',       file: 'Master01.bmd', lockXY: true },
  { outName: 'npc_julia',        file: 'UnitedMarkedPlace_julia.bmd',     idleFps: 12.5, idle2Fps: 12.5 },
  { outName: 'npc_raul',         file: 'UnitedMarkedPlace_raul.bmd',      idleFps: 12.5, idle2Fps: 12.5 },
  { outName: 'npc_christine',    file: 'UnitedMarketPlace_christine.bmd', idleFps: 12.5, idle2Fps: 13.75 }
];

// All 22 active game NPCs (including the 7 classic NPCs previously exported with old mu-bmd-to-glb.mjs!)
const ALL_NPCS = [
  { outName: 'npc_chaos_goblin',  folder: 'NPC', file: 'MixNpc01.bmd',     idleFps: 6.25, idle2Fps: 6.25, lockXY: true },
  { outName: 'npc_archangel',     folder: 'NPC', file: 'BloodCastle02.bmd',idleFps: 6.25, metallic: 0.35, roughness: 0.45 },
  { outName: 'npc_commander',     folder: 'NPC', file: 'allied.bmd',       idleFps: 6.25, metallic: 0.35, roughness: 0.52 },
  { outName: 'npc_battlemaster',  folder: 'NPC', file: 'duprian.bmd',      idleFps: 13.5, idle2Fps: 13.5, lockXY: true, metallic: 0.35, roughness: 0.52 },
  { outName: 'npc_smith',         folder: 'NPC', file: 'Smith01.bmd',      idleFps: 6.25, idle2Fps: 6.25 },
  { outName: 'npc_elf',           folder: 'NPC', file: 'ElfWizard01.bmd',  idleFps: 6.25, idle2Fps: 6.25 },
  { outName: 'npc_zienna',        folder: 'NPC', file: 'SnowSmith01.bmd',  idleFps: 6.25, idle2Fps: 6.25 },
  { outName: 'npc_wizard',        folder: 'NPC', file: 'Wizard01.bmd',     idleFps: 6.25, idle2Fps: 6.25 },
  { outName: 'npc_vault',         folder: 'NPC', file: 'Storage01.bmd',    idleFps: 5.0,  idle2Fps: 6.0 },
  { outName: 'npc_sevina',        folder: 'NPC', file: 'Sevina01.bmd',     idleFps: 6.25 },
  { outName: 'npc_snow_wizard',   folder: 'NPC', file: 'SnowWizard01.bmd', idleFps: 6.25, idle2Fps: 6.25 },
  { outName: 'npc_snow_merchant', folder: 'NPC', file: 'SnowMerchant01.bmd', idleFps: 6.25, idle2Fps: 6.25 },
  { outName: 'npc_elf_merchant',  folder: 'NPC', file: 'ElfMerchant01.bmd',idleFps: 6.25, idle2Fps: 6.25 },
  { outName: 'npc_charon',        folder: 'NPC', file: 'DevilNpc01.bmd',   idleFps: 6.25 },
  { outName: 'npc_lugard',        folder: 'NPC', file: 'Lugard.bmd',       idleFps: 6.25 },
  { outName: 'npc_elpis',         folder: 'NPC', file: 'Elpis.bmd',        idleFps: 6.25 },
  { outName: 'npc_marlon',        folder: 'NPC', file: 'Master01.bmd',     idleFps: 6.25, idle2Fps: 6.25, lockXY: true },
  { outName: 'npc_julia',         folder: 'NPC', file: 'UnitedMarkedPlace_julia.bmd',     idleFps: 12.5, idle2Fps: 12.5 },
  { outName: 'npc_raul',          folder: 'NPC', file: 'UnitedMarkedPlace_raul.bmd',      idleFps: 12.5, idle2Fps: 12.5 },
  { outName: 'npc_christine',     folder: 'NPC', file: 'UnitedMarketPlace_christine.bmd', idleFps: 12.5, idle2Fps: 13.75 },
  { outName: 'npc_zanclair',      folder: 'Custom/Monster', file: 'CustomNpc01.bmd',      idleFps: 6.25, idle2Fps: 6.25, metallic: 0.36, roughness: 0.44 },
  { outName: 'npc_healer_custom', folder: 'Custom/Monster', file: 'CustomNpc02.bmd',      idleFps: 6.25, idle2Fps: 6.25, lockXY: true, metallic: 0.30, roughness: 0.48 }
];

// Official MU Online Season 6 Ridden Mounts (Data/Skill/*.bmd) with synchronized Player.bmd clips!
const FENRIR_CLIPS = [
  { name: 'Stand',  idx: 0, fps: 10.0,  loop: true,  lockXY: false }, // 11k <-> FenrirStand 11k @ 10.0fps
  { name: 'Walk',   idx: 1, fps: 11.25, loop: true,  lockXY: false }, // 20k <-> FenrirWalk 20k @ 11.25fps
  { name: 'Run',    idx: 2, fps: 16.4,  loop: true,  lockXY: true  }, // 12k <-> FenrirRun 13k @ 17.75fps (same 0.73s cycle!)
  { name: 'Attack', idx: 3, fps: 11.25, loop: false, lockXY: false }, // 7k
  { name: 'Skill',  idx: 4, fps: 11.25, loop: false, lockXY: false }, // 13k
  { name: 'Hit',    idx: 5, fps: 11.25, loop: false, lockXY: false }  // 6k
];

const MOUNT_MODELS = [
  { id: 'mount_fenrir_red',   folder: 'Skill', file: 'fenril_red.bmd',   clips: FENRIR_CLIPS, metallic: 0.34, roughness: 0.44 },
  { id: 'mount_fenrir_black', folder: 'Skill', file: 'fenril_black.bmd', clips: FENRIR_CLIPS, metallic: 0.38, roughness: 0.40 },
  { id: 'mount_fenrir_blue',  folder: 'Skill', file: 'fenril_blue.bmd',  clips: FENRIR_CLIPS, metallic: 0.36, roughness: 0.42 },
  { id: 'mount_fenrir_gold',  folder: 'Skill', file: 'fenril_gold.bmd',  clips: FENRIR_CLIPS, metallic: 0.52, roughness: 0.34 },
  {
    id: 'mount_dark_horse', folder: 'Skill', file: 'DarkHorse.bmd', metallic: 0.40, roughness: 0.42,
    clips: [
      { name: 'Stand',  idx: 0, fps: 7.5,  loop: true,  lockXY: false },
      { name: 'Run',    idx: 1, fps: 8.5,  loop: true,  lockXY: true  },
      { name: 'Attack', idx: 2, fps: 10.5, loop: false, lockXY: false },
      { name: 'Skill',  idx: 3, fps: 11.0, loop: false, lockXY: false }
    ]
  },
  {
    id: 'mount_uniria', folder: 'Skill', file: 'Rider01.bmd', metallic: 0.24, roughness: 0.50,
    clips: [
      { name: 'Stand',  idx: 0, fps: 7.0,  loop: true,  lockXY: false },
      { name: 'Run',    idx: 2, fps: 10.5, loop: true,  lockXY: true  },
      { name: 'Attack', idx: 3, fps: 11.5, loop: false, lockXY: false }
    ]
  },
  {
    id: 'mount_dinorant', folder: 'Skill', file: 'Rider02.bmd', metallic: 0.32, roughness: 0.44,
    clips: [
      { name: 'Stand',  idx: 0, fps: 7.0,  loop: true,  lockXY: false },
      { name: 'Run',    idx: 2, fps: 10.5, loop: true,  lockXY: true  },
      { name: 'Attack', idx: 3, fps: 11.5, loop: false, lockXY: false }
    ]
  }
];

async function exportMountModel(mount) {
  const folder = mount.folder || 'Skill';
  const raw = await fetchDataFile(folder, mount.file);
  if (!raw) { console.log(`SKIP missing ${folder}/${mount.file}`); return 0; }
  const bmd = parseBmd(raw);
  const doc = new Document();
  const buffer = doc.createBuffer();
  const { rootNode, boneNodes, worldBindMats, skin } = buildSkeletonInDoc(doc, buffer, bmd, 0);
  const texCache = new Map();
  const node = await addBmdMeshesToNode(doc, buffer, folder, bmd, worldBindMats, skin, mount.id, texCache, {
    metallic: mount.metallic ?? 0.34,
    roughness: mount.roughness ?? 0.44,
    maxTex: 256
  });
  if (!node) return 0;
  rootNode.addChild(node);
  exportAnimations(doc, buffer, bmd, boneNodes, mount.clips);
  await doc.transform(dedup(), prune());
  const outPath = path.join(OUT_ITEMS, `${mount.id}.glb`);
  await nodeIO.write(outPath, doc);
  const sz = fs.statSync(outPath).size;
  console.log(`OK items/${mount.id}.glb (${(sz / 1024).toFixed(1)} KB, ${mount.clips.length} clips)`);
  return sz;
}

async function exportMonster(mDef, folder = 'Monster') {
  const raw = await fetchDataFile(folder, mDef.file);
  if (!raw) { console.log(`SKIP ${mDef.outName} (${folder}/${mDef.file} missing)`); return 0; }
  const bmd = parseBmd(raw);
  const doc = new Document();
  const buffer = doc.createBuffer();
  const { rootNode, boneNodes, worldBindMats, skin } = buildSkeletonInDoc(doc, buffer, bmd, 0);
  const texCache = new Map();
  const node = await addBmdMeshesToNode(doc, buffer, folder, bmd, worldBindMats, skin, mDef.outName, texCache, {
    metallic: mDef.metallic ?? 0.25,
    roughness: mDef.roughness ?? 0.62,
    maxTex: 256
  });
  if (!node) return 0;
  rootNode.addChild(node);

  // Authentic MU MonsterActionType clips (0=Stop1, 1=Stop2, 2=Walk[L], 3=Attack1, 4=Attack2, 5=Shock, 6=Die, 7=Appear, 8=Attack3)
  const isNpc = folder === 'NPC' || String(mDef.outName || '').startsWith('npc_');
  const idleFps  = mDef.idleFps  ?? (isNpc ? 6.25 : 7.5);
  const idle2Fps = mDef.idle2Fps ?? (isNpc ? 5.8  : 7.5);
  const npcLock  = mDef.lockXY ? true : null;
  const specs = [];
  if (bmd.actions[0]?.numKeys > 0) specs.push({ name: 'Idle',    idx: 0, fps: idleFps,  loop: true, lockXY: npcLock });
  if (bmd.actions[1]?.numKeys > 0) specs.push({ name: 'Idle2',   idx: 1, fps: idle2Fps, loop: true, lockXY: npcLock });
  if (!isNpc && folder === 'Monster') {
    if (bmd.actions[2]?.numKeys > 0) specs.push({ name: 'Walk',    idx: 2, fps: 11.5, loop: true, lockXY: true });
    if (bmd.actions[3]?.numKeys > 0) specs.push({ name: 'Attack',  idx: 3, fps: 12.5, loop: false });
    if (bmd.actions[4]?.numKeys > 0) specs.push({ name: 'Attack2', idx: 4, fps: 12.5, loop: false });
    if (bmd.actions[5]?.numKeys > 0) specs.push({ name: 'Hit',     idx: 5, fps: 12.0, loop: false });
    if (bmd.actions[6]?.numKeys > 0) specs.push({ name: 'Die',     idx: 6, fps: 10.5, loop: false });
    if (bmd.actions[7]?.numKeys > 0) specs.push({ name: 'Appear',  idx: 7, fps: 11.0, loop: false });
    if (bmd.actions[8]?.numKeys > 0) specs.push({ name: 'Attack3', idx: 8, fps: 12.5, loop: false });
  }

  exportAnimations(doc, buffer, bmd, boneNodes, specs);
  await doc.transform(dedup(), prune());
  const outPath = path.join(OUT_ROOT, `${mDef.outName}.glb`);
  await nodeIO.write(outPath, doc);
  const sz = fs.statSync(outPath).size;
  console.log(`OK ${mDef.outName}.glb (${(sz / 1024).toFixed(1)} KB, ${specs.length} clips)`);
  return sz;
}

const LOUIS_ARMOR_SETS = [
  // Classic & High-Tier MU S6 Sets (Item.txt Sec 8 exact indices)
  { id: 'set_dark_phoenix',  pre: 'Male', n: '18', metallic: 0.54, roughness: 0.36 },
  { id: 'set_divine',        pre: 'Male', n: '20', metallic: 0.44, roughness: 0.40 },
  { id: 'set_thunder_hawk',  pre: 'Male', n: '21', metallic: 0.50, roughness: 0.38 },
  { id: 'set_dark_soul',     pre: 'Male', n: '23', metallic: 0.48, roughness: 0.40 },
  { id: 'set_hurricane',     pre: 'Male', n: '24', metallic: 0.52, roughness: 0.38 },
  { id: 'set_light_plate',   pre: 'Male', n: '26', metallic: 0.52, roughness: 0.38 },
  { id: 'set_adamantine',    pre: 'Male', n: '27', metallic: 0.52, roughness: 0.38 },
  // 380 PvP Sets (HDK_)
  { id: 'set_dragon_knight', filePrefix: 'HDK_', pre: 'Male', n: '01', metallic: 0.58, roughness: 0.34 },
  { id: 'set_venom_mist',    filePrefix: 'HDK_', pre: 'Male', n: '02', metallic: 0.50, roughness: 0.38 },
  { id: 'set_sylphid_ray',   filePrefix: 'HDK_', pre: 'Male', n: '03', metallic: 0.46, roughness: 0.38 },
  { id: 'set_volcano',       filePrefix: 'HDK_', pre: 'Male', n: '04', metallic: 0.54, roughness: 0.36 },
  { id: 'set_sunlight',      filePrefix: 'HDK_', pre: 'Male', n: '05', metallic: 0.56, roughness: 0.34 },
  // Crywolf Sets (CW_)
  { id: 'set_ashcrow',       filePrefix: 'CW_',  pre: 'Male', n: '01', metallic: 0.55, roughness: 0.36 },
  { id: 'set_eclipse',       filePrefix: 'CW_',  pre: 'Male', n: '02', metallic: 0.48, roughness: 0.40 },
  { id: 'set_iris',          filePrefix: 'CW_',  pre: 'Male', n: '03', metallic: 0.45, roughness: 0.40 },
  { id: 'set_valiant',       filePrefix: 'CW_',  pre: 'Male', n: '04', metallic: 0.52, roughness: 0.38 },
  { id: 'set_glorious',      filePrefix: 'CW_',  pre: 'Male', n: '05', metallic: 0.54, roughness: 0.36 },
  // Summoner S6 Sets
  { id: 'set_ancient',       pre: 'Male', n: '42', metallic: 0.40, roughness: 0.44 },
  { id: 'set_demonic',       pre: 'Male', n: '43', metallic: 0.44, roughness: 0.42 },
  { id: 'set_storm_blitz',   pre: 'Male', n: '44', metallic: 0.48, roughness: 0.38 },
  { id: 'set_lilium',        pre: 'Male', n: '45', metallic: 0.46, roughness: 0.40 },
  // Season 4/6 Socket Sets (Raklion / Swamp)
  { id: 'set_titan',         pre: 'Male', n: '46', metallic: 0.58, roughness: 0.34 },
  { id: 'set_brave',         pre: 'Male', n: '47', metallic: 0.56, roughness: 0.36 },
  { id: 'set_phantom',       pre: 'Male', n: '48', metallic: 0.54, roughness: 0.36 },
  { id: 'set_destroy',       pre: 'Male', n: '49', metallic: 0.56, roughness: 0.36 },
  { id: 'set_seraphim',      pre: 'Male', n: '50', metallic: 0.46, roughness: 0.38 },
  { id: 'set_faith',         pre: 'Male', n: '51', metallic: 0.46, roughness: 0.38 },
  { id: 'set_royal',         pre: 'Male', n: '52', metallic: 0.56, roughness: 0.34 },
  { id: 'set_hades',         pre: 'Male', n: '53', metallic: 0.50, roughness: 0.38 },
  { id: 'set_queen',         pre: 'Male', n: '54', metallic: 0.46, roughness: 0.40 },
  // Rage Fighter S6 Sets
  { id: 'set_storm_hard',    pre: 'Male', n: '61', metallic: 0.46, roughness: 0.40 },
  { id: 'set_piercing',      pre: 'Male', n: '62', metallic: 0.48, roughness: 0.38 }
];

const LOUIS_ITEMS = [
  // Missing Swords, Axes, Spears, Maces
  { id: 'wpn_katana',            file: 'Sword04.bmd',   metallic: 0.64, roughness: 0.30 },
  { id: 'wpn_falchion',          file: 'Sword08.bmd',   metallic: 0.62, roughness: 0.32 },
  { id: 'wpn_serpent_sword',     file: 'Sword09.bmd',   metallic: 0.64, roughness: 0.30 },
  { id: 'wpn_heliacal_sword',    file: 'Sword13.bmd',   metallic: 0.66, roughness: 0.28 },
  { id: 'wpn_dark_breaker',      file: 'Sword18.bmd',   metallic: 0.66, roughness: 0.26 },
  { id: 'wpn_daybreak',          file: 'CW_Sword.bmd',  metallic: 0.68, roughness: 0.24 },
  { id: 'wpn_sword_dancer',      file: 'CW_Sword2.bmd', metallic: 0.66, roughness: 0.26 },
  { id: 'wpn_flameberge',        file: 'Sword_27.bmd',  metallic: 0.68, roughness: 0.24 },
  { id: 'wpn_sword_breaker',     file: 'Sword_28.bmd',  metallic: 0.68, roughness: 0.25 },
  { id: 'wpn_rune_bastard',      file: 'Sword_29.bmd',  metallic: 0.66, roughness: 0.26 },
  { id: 'wpn_chaos_dragon_axe',  file: 'Mace07.bmd',    metallic: 0.65, roughness: 0.28 },
  { id: 'wpn_bill_balrog',       file: 'Spear10.bmd',   metallic: 0.64, roughness: 0.28 },
  { id: 'wpn_dragon_spear',      file: 'spear11.bmd',   metallic: 0.66, roughness: 0.26 },
  // Missing Staffs & Sticks
  { id: 'wpn_serpent_staff',     file: 'Staff03.bmd',   metallic: 0.52, roughness: 0.36 },
  { id: 'wpn_thunder_staff',     file: 'Staff04.bmd',   metallic: 0.54, roughness: 0.34 },
  { id: 'wpn_chaos_staff',       file: 'Staff08.bmd',   metallic: 0.60, roughness: 0.28 },
  { id: 'wpn_destruction_staff', file: 'Staff09.bmd',   metallic: 0.58, roughness: 0.30 },
  { id: 'wpn_dragon_soul_staff', file: 'Staff10.bmd',   metallic: 0.62, roughness: 0.26 },
  { id: 'wpn_grand_viper_staff', file: 'HDK_Staff.bmd', metallic: 0.64, roughness: 0.26 },
  { id: 'wpn_platina_staff',     file: 'CW_Staff.bmd',  metallic: 0.62, roughness: 0.26 },
  { id: 'wpn_deadly_staff',      file: 'Staff_31.bmd',  metallic: 0.64, roughness: 0.26 },
  { id: 'wpn_violent_wind_stick',file: 'Staff16.bmd',   metallic: 0.52, roughness: 0.34 },
  { id: 'wpn_ancient_stick',     file: 'Staff18.bmd',   metallic: 0.56, roughness: 0.32 },
  { id: 'wpn_demonic_stick',     file: 'Staff19.bmd',   metallic: 0.58, roughness: 0.30 },
  { id: 'wpn_storm_blitz_stick', file: 'Staff20.bmd',   metallic: 0.60, roughness: 0.28 },
  { id: 'wpn_lilium_stick',      file: 'Staff21.bmd',   metallic: 0.58, roughness: 0.30 },
  // Missing Bows & Crossbows
  { id: 'wpn_battle_bow',        file: 'Bow04.bmd',     metallic: 0.44, roughness: 0.38 },
  { id: 'wpn_chaos_nature_bow',  file: 'Bow07.bmd',     metallic: 0.56, roughness: 0.30 },
  { id: 'wpn_crossbow',          file: 'CrossBow01.bmd',metallic: 0.46, roughness: 0.38 },
  { id: 'wpn_saint_crossbow',    file: 'CrossBow07.bmd',metallic: 0.56, roughness: 0.30 },
  { id: 'wpn_great_reign_cbow',  file: 'CrossBow17.bmd',metallic: 0.60, roughness: 0.28 },
  { id: 'wpn_albatross_bow',     file: 'CW_Bow.bmd',    metallic: 0.60, roughness: 0.28 },
  { id: 'wpn_dark_stinger_bow',  file: 'Bow_24.bmd',    metallic: 0.62, roughness: 0.26 },
  // Missing Scepters & RF Claws
  { id: 'wpn_master_scepter',    file: 'Mace10.bmd',    metallic: 0.60, roughness: 0.30 },
  { id: 'wpn_great_lord_scepter',file: 'Mace13.bmd',    metallic: 0.66, roughness: 0.26 },
  { id: 'wpn_soleil_scepter',    file: 'HDK_Mace.bmd',  metallic: 0.68, roughness: 0.24 },
  { id: 'wpn_frost_mace',        file: 'Mace_17.bmd',   metallic: 0.66, roughness: 0.26 },
  { id: 'wpn_striker_scepter',   file: 'Mace_18.bmd',   metallic: 0.68, roughness: 0.24 },
  { id: 'wpn_holly_storm_claw',  file: 'Sword34.bmd',   metallic: 0.60, roughness: 0.30 },
  { id: 'wpn_piercing_glove',    file: 'Sword35.bmd',   metallic: 0.62, roughness: 0.28 },
  // Missing Shields & Summoner Books
  { id: 'shd_small',             file: 'Shield01.bmd',  metallic: 0.50, roughness: 0.44 },
  { id: 'shd_dragon_slayer',     file: 'Shield06.bmd',  metallic: 0.56, roughness: 0.34 },
  { id: 'shd_spiked',            file: 'Shield08.bmd',  metallic: 0.56, roughness: 0.36 },
  { id: 'shd_tower',             file: 'Shield09.bmd',  metallic: 0.58, roughness: 0.34 },
  { id: 'shd_serpent',           file: 'Shield12.bmd',  metallic: 0.58, roughness: 0.34 },
  { id: 'shd_bronze',            file: 'Shield13.bmd',  metallic: 0.56, roughness: 0.36 },
  { id: 'shd_crimson_glory',     file: 'Shield_18.bmd', metallic: 0.64, roughness: 0.28 },
  { id: 'shd_salamander',        file: 'Shield_19.bmd', metallic: 0.62, roughness: 0.28 },
  { id: 'shd_frost_barrier',     file: 'Shield_20.bmd', metallic: 0.60, roughness: 0.28 },
  { id: 'shd_guardian_socket',   file: 'Shield_21.bmd', metallic: 0.64, roughness: 0.28 },
  { id: 'shd_neil_book',         file: 'Book_of_Neil.bmd',   metallic: 0.40, roughness: 0.44 },
  { id: 'shd_lagle_book',        file: 'Book_of_Rargle.bmd', metallic: 0.42, roughness: 0.42 },
  // Missing Authentic Class Wings (MG / SUM / RF)
  { id: 'wing_darkness',         file: 'Wing07.bmd',    wing: true, additiveGlow: true },
  { id: 'wing_ruin',             file: 'wing11.bmd',    wing: true, additiveGlow: true },
  { id: 'wing_curse',            file: 'Wing42.bmd',    wing: true, additiveGlow: true },
  { id: 'wing_despair',          file: 'Wing43.bmd',    wing: true, additiveGlow: true },
  { id: 'wing_dimension',        file: 'Wing44.bmd',    wing: true, additiveGlow: true }
];

const LOUIS_MONSTERS = [
  // Existing map missing mobs (Louis MonsterSetBase)
  { outName: 'mob_spider',           file: 'Monster10.bmd' },
  { outName: 'mob_giant',            file: 'Monster06.bmd' },
  { outName: 'mob_chain_scorpion',   file: 'Monster21.bmd' },
  { outName: 'mob_forest_monster',   file: 'Monster24.bmd' },
  { outName: 'mob_captain_grizzly',  file: 'Monster136.bmd' },
  { outName: 'mob_cyclops',          file: 'Monster11.bmd' },
  { outName: 'mob_ghost',            file: 'Monster08.bmd' },
  { outName: 'mob_worm',             file: 'Monster18.bmd' },
  { outName: 'mob_hommerd',          file: 'Monster17.bmd' },
  { outName: 'mob_death_cow',        file: 'Monster31.bmd' },
  { outName: 'mob_iron_wheel',       file: 'Monster42.bmd', metallic: 0.50, roughness: 0.40 },
  { outName: 'mob_mega_crust',       file: 'Monster53.bmd', metallic: 0.36, roughness: 0.44 },
  { outName: 'mob_aegis',            file: 'Monster67.bmd', metallic: 0.42, roughness: 0.46 },
  { outName: 'mob_necron',           file: 'Monster69.bmd', metallic: 0.38, roughness: 0.48 },
  { outName: 'mob_schriker',         file: 'Monster70.bmd', metallic: 0.36, roughness: 0.48 },
  // Kanturu authentic mobs & Nightmare
  { outName: 'mob_splinter_wolf',    file: 'Monster108.bmd' },
  { outName: 'mob_satyros',          file: 'Monster110.bmd', metallic: 0.36, roughness: 0.48 },
  { outName: 'mob_kentauros',        file: 'Monster112.bmd', metallic: 0.38, roughness: 0.46 },
  { outName: 'mob_berserker',        file: 'Monster107.bmd', metallic: 0.40, roughness: 0.44 },
  { outName: 'mob_genocider',        file: 'Monster114.bmd', metallic: 0.44, roughness: 0.42 },
  { outName: 'mob_twin_tale',        file: 'Monster116.bmd', metallic: 0.36, roughness: 0.46 },
  { outName: 'boss_nightmare',       file: 'Monster122.bmd', metallic: 0.48, roughness: 0.38 },
  // Aida (World34)
  { outName: 'mob_death_tree',       file: 'Monster105.bmd' },
  { outName: 'mob_forest_orc',       file: 'Monster104.bmd' },
  { outName: 'mob_death_rider',      file: 'Monster103.bmd', metallic: 0.40, roughness: 0.46 },
  { outName: 'mob_blue_golem',       file: 'Monster102.bmd', metallic: 0.32, roughness: 0.54 },
  { outName: 'mob_witch_queen',      file: 'Monster101.bmd', metallic: 0.32, roughness: 0.46 },
  { outName: 'boss_hell_maine',      file: 'Monster106.bmd', metallic: 0.42, roughness: 0.42 },
  // Crywolf (World35) & Barracks (World42)
  { outName: 'mob_balram',           file: 'Monster92.bmd',  metallic: 0.42, roughness: 0.46 },
  { outName: 'mob_lance_scout',      file: 'Monster98.bmd',  metallic: 0.40, roughness: 0.46 },
  { outName: 'mob_bow_scout',        file: 'Monster97.bmd',  metallic: 0.36, roughness: 0.48 },
  { outName: 'mob_death_spirit',     file: 'Monster94.bmd',  metallic: 0.34, roughness: 0.46 },
  { outName: 'mob_soram',            file: 'Monster95.bmd',  metallic: 0.44, roughness: 0.44 },
  { outName: 'boss_dark_elf',        file: 'Monster93.bmd',  metallic: 0.40, roughness: 0.42 },
  { outName: 'boss_balgass',         file: 'Monster90.bmd',  metallic: 0.48, roughness: 0.38 },
  // Land of Trials (World32)
  { outName: 'mob_axe_warrior',      file: 'Monster86.bmd',  metallic: 0.42, roughness: 0.46 },
  { outName: 'mob_lizard_warrior',   file: 'Monster82.bmd',  metallic: 0.34, roughness: 0.48 },
  { outName: 'mob_poison_golem',     file: 'Monster85.bmd',  metallic: 0.30, roughness: 0.56 },
  { outName: 'mob_queen_bee',        file: 'Monster84.bmd',  metallic: 0.32, roughness: 0.44 },
  { outName: 'mob_fire_golem',       file: 'Monster83.bmd',  metallic: 0.36, roughness: 0.50 },
  { outName: 'boss_erohim',          file: 'Monster88.bmd',  metallic: 0.46, roughness: 0.38 },
  // Swamp of Calmness (World57)
  { outName: 'mob_sapi_tres',        file: 'Monster139.bmd', metallic: 0.32, roughness: 0.48 },
  { outName: 'mob_shadow_knight',    file: 'Monster141.bmd', metallic: 0.44, roughness: 0.42 },
  { outName: 'mob_shadow_master',    file: 'Monster204.bmd', metallic: 0.46, roughness: 0.40 },
  { outName: 'mob_blaze_napin',      file: 'Monster145.bmd', metallic: 0.34, roughness: 0.46 },
  { outName: 'mob_sapi_queen',       file: 'Monster202.bmd', metallic: 0.38, roughness: 0.44 },
  { outName: 'boss_medusa',          file: 'Monster193.bmd', metallic: 0.38, roughness: 0.42 },
  // Raklion (World58)
  { outName: 'mob_ice_walker',       file: 'Monster146.bmd', metallic: 0.34, roughness: 0.44 },
  { outName: 'mob_giant_mammoth',    file: 'Monster147.bmd', metallic: 0.24, roughness: 0.62 },
  { outName: 'mob_ice_giant',        file: 'Monster148.bmd', metallic: 0.36, roughness: 0.40 },
  { outName: 'mob_coolutin',         file: 'Monster149.bmd', metallic: 0.30, roughness: 0.50 },
  { outName: 'mob_iron_knight',      file: 'Monster150.bmd', metallic: 0.52, roughness: 0.36 },
  // Vulcanus (World64)
  { outName: 'mob_ash_slaughterer',  file: 'Monster160.bmd', metallic: 0.42, roughness: 0.44 },
  { outName: 'mob_blood_assassin',   file: 'Monster161.bmd', metallic: 0.38, roughness: 0.46 },
  { outName: 'mob_lava_giant',       file: 'Monster164.bmd', metallic: 0.36, roughness: 0.48 },
  // Karutan (World81)
  { outName: 'mob_venom_scorpion',   file: 'Monster210.bmd', metallic: 0.32, roughness: 0.48 },
  { outName: 'mob_bone_scorpion',    file: 'Monster211.bmd', metallic: 0.34, roughness: 0.50 },
  { outName: 'mob_orcus',            file: 'Monster212.bmd', metallic: 0.36, roughness: 0.50 },
  { outName: 'mob_gollock',          file: 'Monster213.bmd', metallic: 0.34, roughness: 0.52 },
  { outName: 'mob_crypta',           file: 'Monster214.bmd', metallic: 0.36, roughness: 0.48 },
  { outName: 'mob_crypos',           file: 'Monster215.bmd', metallic: 0.42, roughness: 0.42 },
  { outName: 'mob_condra',           file: 'Monster216.bmd', metallic: 0.38, roughness: 0.46 },
  { outName: 'mob_narcondra',        file: 'Monster217.bmd', metallic: 0.44, roughness: 0.42 },
  // Events (Illusion Temple, Chaos Castle, Golden Dragon)
  { outName: 'mob_illusion_spirit',  file: 'Monster124.bmd', metallic: 0.36, roughness: 0.44 },
  { outName: 'mob_chaos_guard',      file: 'Monster71.bmd',  metallic: 0.46, roughness: 0.42 },
  { outName: 'mob_golden_dragon',    file: 'Monster32.bmd',  metallic: 0.58, roughness: 0.32 }
];

const LOUIS_CLIENT_MONSTERS = [
  // Official S6 bosses upgraded & missing (Kanturu Core, Santa Village, Imperial Guardian, Doppelganger)
  { outName: 'boss_nightmare',       folder: 'Monster', file: 'monster118.bmd', metallic: 0.50, roughness: 0.36 },
  { outName: 'boss_maya_hand',       folder: 'Monster', file: 'monster120.bmd', metallic: 0.44, roughness: 0.42 },
  { outName: 'boss_cursed_santa',    folder: 'Monster', file: 'Monster156.bmd', metallic: 0.30, roughness: 0.50 },
  { outName: 'mob_cursed_goblin',    folder: 'Monster', file: 'Monster157.bmd', metallic: 0.28, roughness: 0.52 },
  { outName: 'boss_gaion',           folder: 'Monster', file: 'Monster165.bmd', metallic: 0.54, roughness: 0.34 },
  { outName: 'boss_jerint',          folder: 'Monster', file: 'Monster166.bmd', metallic: 0.48, roughness: 0.38 },
  { outName: 'mob_ig_raymond',       folder: 'Monster', file: 'Monster167.bmd', metallic: 0.46, roughness: 0.40 },
  { outName: 'mob_ig_ercanne',       folder: 'Monster', file: 'Monster168.bmd', metallic: 0.44, roughness: 0.42 },
  { outName: 'boss_destler',         folder: 'Monster', file: 'monster169.bmd', metallic: 0.50, roughness: 0.38 },
  { outName: 'mob_ig_vermont',       folder: 'Monster', file: 'Monster170.bmd', metallic: 0.46, roughness: 0.40 },
  { outName: 'mob_ig_kato',          folder: 'Monster', file: 'Monster171.bmd', metallic: 0.48, roughness: 0.38 },
  { outName: 'mob_ig_galia',         folder: 'Monster', file: 'monster172.bmd', metallic: 0.46, roughness: 0.40 },
  { outName: 'mob_ig_captain',       folder: 'Monster', file: 'Monster175.bmd', metallic: 0.48, roughness: 0.40 },
  { outName: 'mob_ig_wizard',        folder: 'Monster', file: 'Monster176.bmd', metallic: 0.36, roughness: 0.44 },
  { outName: 'mob_ig_assassin',      folder: 'Monster', file: 'Monster177.bmd', metallic: 0.42, roughness: 0.44 },
  { outName: 'mob_dg_slaughterer',   folder: 'Monster', file: 'monster190.bmd', metallic: 0.40, roughness: 0.46 },
  { outName: 'boss_dg_furious',      folder: 'Monster', file: 'monster191.bmd', metallic: 0.46, roughness: 0.40 },
  { outName: 'mob_dg_larva',         folder: 'Monster', file: 'monster192.bmd', metallic: 0.28, roughness: 0.42 },
  { outName: 'boss_dg_icewalker',    folder: 'Monster', file: 'Monster209.bmd', metallic: 0.48, roughness: 0.34 },
  // Custom Louis Client Bosses & NPCs (Data/Custom/Monster)
  { outName: 'boss_anubisath',       folder: 'Custom/Monster', file: 'Monster_Anubis.bmd', metallic: 0.46, roughness: 0.38 },
  { outName: 'boss_king_golem',      folder: 'Custom/Monster', file: 'CustomNpc03.bmd',    metallic: 0.44, roughness: 0.42 },
  { outName: 'mob_dinofols',         folder: 'Custom/Monster', file: 'Dinofols Mob.bmd',   metallic: 0.34, roughness: 0.48 },
  { outName: 'boss_balog_custom',    folder: 'Custom/Monster', file: 'Monster171.bmd',     metallic: 0.48, roughness: 0.38 },
  { outName: 'mob_crimson_assassin', folder: 'Custom/Monster', file: 'assassin_dier.bmd',  metallic: 0.44, roughness: 0.42 },
  { outName: 'mob_relic_sentinel',   folder: 'Custom/Monster', file: 'Monster27.bmd',      metallic: 0.42, roughness: 0.44 },
  { outName: 'npc_zanclair',         folder: 'Custom/Monster', file: 'CustomNpc01.bmd',    metallic: 0.36, roughness: 0.44 },
  { outName: 'npc_healer_custom',    folder: 'Custom/Monster', file: 'CustomNpc02.bmd',    metallic: 0.30, roughness: 0.48 }
];

const LOUIS_CLIENT_ITEMS = [
  // Fix Piercing Glove missing texture using authentic Louis Custom RF Gauntlet!
  { id: 'wpn_piercing_glove',    folder: 'Custom/Item', file: 'Sword34.bmd',      metallic: 0.64, roughness: 0.28 },
  { id: 'wpn_phoenix_soul_star', folder: 'Item',        file: 'sword36wing.bmd',  metallic: 0.66, roughness: 0.26 },
  { id: 'wpn_archangelus',       folder: 'Item',        file: 'Archangelus.bmd',  metallic: 0.72, roughness: 0.22 },
  { id: 'wing_rf_cape',          folder: 'Item',        file: 'Wing50.bmd',       wing: true, additiveGlow: false },
  { id: 'wing_rf_master_cloak',  folder: 'Item',        file: 'Wing51.bmd',       wing: true, additiveGlow: false },
  { id: 'wing_condor',           folder: 'Item',        file: 'condolwing.bmd',   wing: true, additiveGlow: true },
  { id: 'pet_panda',             folder: 'Item',        file: 'PandaPet.bmd',     metallic: 0.16, roughness: 0.65 },
  { id: 'pet_skeleton',          folder: 'Item',        file: 'skeletonpet.bmd',  metallic: 0.32, roughness: 0.50 }
];

const LOUIS_CLIENT_SKINS = [
  { id: 'skin_breeder', file: 'Breeder.bmd',       metallic: 0.34, roughness: 0.48 },
  { id: 'skin_crimson_nightmare', file: 'FreddyKrueger.bmd', metallic: 0.32, roughness: 0.52 },
  { id: 'skin_shadow_shinobi',    file: 'sasuke.bmd',        metallic: 0.26, roughness: 0.54 },
  { id: 'skin_bann',    file: 'bann.bmd',          metallic: 0.30, roughness: 0.50 }
];

async function exportCustomSkinSet(playerBmd, skinDef) {
  const raw = await fetchDataFile('Custom/Skin', skinDef.file);
  if (!raw) { console.log(`SKIP missing Custom/Skin/${skinDef.file}`); return 0; }
  const doc = new Document();
  const buffer = doc.createBuffer();
  const { rootNode, worldBindMats, skin } = buildSkeletonInDoc(doc, buffer, playerBmd, 1);
  const texCache = new Map();
  const bmd = parseBmd(raw);
  const node = await addBmdMeshesToNode(doc, buffer, 'Custom/Skin', bmd, worldBindMats, skin, 'Slot_FullBody', texCache, {
    metallic: skinDef.metallic,
    roughness: skinDef.roughness,
    maxTex: 256
  });
  if (!node) return 0;
  rootNode.addChild(node);
  await doc.transform(dedup());
  const outPath = path.join(OUT_SETS, `${skinDef.id}.glb`);
  await nodeIO.write(outPath, doc);
  const sz = fs.statSync(outPath).size;
  console.log(`OK sets/${skinDef.id}.glb (${(sz / 1024).toFixed(1)} KB, fullbody 60-bone skin)`);
  return sz;
}

async function main() {
  if (process.argv.includes('--mounts-npcs')) {
    const playerRaw = await fetchDataFile('Player', 'player.bmd');
    if (!playerRaw) throw new Error('Missing Player/player.bmd');
    const playerBmd = parseBmd(playerRaw);

    console.log(`=== 1. Re-exporting Master Player.bmd Skeleton (${PLAYER_CLIP_SPECS.length} clips incl. Fenrir, DarkHorse & Ride!) ===`);
    await exportPlayerMasterSkeleton(playerBmd);

    console.log('\n=== 2. Exporting 7 Official MU Mounts (4x Fenrir, Dark Horse, Uniria, Dinorant) ===');
    let mountBytes = 0;
    for (const mt of MOUNT_MODELS) {
      try { mountBytes += await exportMountModel(mt); } catch (e) { console.error(`FAIL mount ${mt.id}:`, e.message); }
    }

    console.log('\n=== 3. Re-exporting ALL 22 MU NPCs (Zero Quat Flips + Seamless Loops + MuMain Speeds) ===');
    let npcBytes = 0;
    for (const n of ALL_NPCS) {
      try { npcBytes += await exportMonster(n, n.folder || 'NPC'); } catch (e) { console.error(`FAIL npc ${n.outName}:`, e.message); }
    }
    console.log(`\nMOUNTS+NPCS DONE! Mounts=${(mountBytes/1024/1024).toFixed(2)}MB, NPCs=${(npcBytes/1024/1024).toFixed(2)}MB`);
    return;
  }

  if (process.argv.includes('--louis-client')) {
    const playerRaw = await fetchDataFile('Player', 'player.bmd');
    if (!playerRaw) throw new Error('Missing Player/player.bmd');
    const playerBmd = parseBmd(playerRaw);

    console.log('=== LOUIS CLIENT: Exporting 27 Official + Custom Monsters/Bosses/NPCs ===');
    let mobBytes = 0;
    for (const m of LOUIS_CLIENT_MONSTERS) {
      try { mobBytes += await exportMonster(m, m.folder || 'Monster'); } catch (e) { console.error(`FAIL mob ${m.outName}:`, e.message); }
    }
    console.log('\n=== LOUIS CLIENT: Exporting 8 RF Gloves, Pets & S6 Capes/Wings ===');
    let itemBytes = 0;
    for (const it of LOUIS_CLIENT_ITEMS) {
      try { itemBytes += await exportItemOrWing(it); } catch (e) { console.error(`FAIL item ${it.id}:`, e.message); }
    }
    console.log('\n=== LOUIS CLIENT: Exporting 4 Rigged 60-Bone Custom Skins ===');
    let skinBytes = 0;
    for (const sk of LOUIS_CLIENT_SKINS) {
      try { skinBytes += await exportCustomSkinSet(playerBmd, sk); } catch (e) { console.error(`FAIL skin ${sk.id}:`, e.message); }
    }
    console.log(`\nLOUIS CLIENT DONE! Mobs=${(mobBytes/1024/1024).toFixed(2)}MB, Items=${(itemBytes/1024/1024).toFixed(2)}MB, Skins=${(skinBytes/1024/1024).toFixed(2)}MB`);
    return;
  }

  if (process.argv.includes('--louis')) {
    const playerRaw = await fetchDataFile('Player', 'player.bmd');
    if (!playerRaw) throw new Error('Missing Player/player.bmd');
    const playerBmd = parseBmd(playerRaw);

    console.log('=== LOUIS S6: Exporting 32 Missing Modular Armor Sets ===');
    let setBytes = 0;
    for (const s of LOUIS_ARMOR_SETS) {
      try { setBytes += await exportModularArmorSet(playerBmd, s); } catch (e) { console.error(`FAIL set ${s.id}:`, e.message); }
    }
    console.log('\n=== LOUIS S6: Exporting 57 Missing Weapons, Shields, Books & Wings ===');
    let itemBytes = 0;
    for (const it of LOUIS_ITEMS) {
      try { itemBytes += await exportItemOrWing(it); } catch (e) { console.error(`FAIL item ${it.id}:`, e.message); }
    }
    console.log('\n=== LOUIS S6: Exporting 66 Missing Monsters & Bosses ===');
    let mobBytes = 0;
    for (const m of LOUIS_MONSTERS) {
      try { mobBytes += await exportMonster(m, 'Monster'); } catch (e) { console.error(`FAIL mob ${m.outName}:`, e.message); }
    }
    console.log(`\nLOUIS S6 DONE! Sets=${(setBytes/1024/1024).toFixed(2)}MB, Items=${(itemBytes/1024/1024).toFixed(2)}MB, Mobs=${(mobBytes/1024/1024).toFixed(2)}MB`);
    return;
  }

  if (process.argv.includes('--expansion')) {
    console.log('=== EXPANSION: Exporting 25 Authentic MU Monsters & Bosses ===');
    let mobBytes = 0;
    for (const m of EXPANSION_MONSTERS) {
      try { mobBytes += await exportMonster(m, 'Monster'); } catch (e) { console.error(`FAIL ${m.outName}:`, e.message); }
    }
    console.log('\n=== EXPANSION: Exporting 15 Authentic MU NPCs ===');
    let npcBytes = 0;
    for (const n of EXPANSION_NPCS) {
      try { npcBytes += await exportMonster(n, 'NPC'); } catch (e) { console.error(`FAIL ${n.outName}:`, e.message); }
    }
    console.log(`\nEXPANSION DONE! Monsters=${(mobBytes/1024/1024).toFixed(2)}MB, NPCs=${(npcBytes/1024/1024).toFixed(2)}MB`);
    return;
  }

  const playerRaw = await fetchDataFile('Player', 'player.bmd');
  if (!playerRaw) throw new Error('Missing Player/player.bmd');
  const playerBmd = parseBmd(playerRaw);

  console.log('=== 1. Exporting Master Player.bmd Skeleton (38 actions) ===');
  await exportPlayerMasterSkeleton(playerBmd);

  console.log('\n=== 2. Exporting 7 Base Bodies + 26 Modular MU Armor Sets ===');
  let setBytes = 0;
  for (const s of ARMOR_SETS) setBytes += await exportModularArmorSet(playerBmd, s);

  console.log('\n=== 3. Exporting 37 Weapons/Shields + 9 Animated MU Wings ===');
  let itemBytes = 0;
  for (const it of ITEM_MODELS) itemBytes += await exportItemOrWing(it);

  console.log('\n=== 4. Re-exporting 17 MU Monsters & Bosses (Full Actions + Fixed Root Lock) ===');
  let mobBytes = 0;
  for (const m of MONSTERS) mobBytes += await exportMonster(m);

  console.log(`\nALL DONE! Sets=${(setBytes/1024/1024).toFixed(2)}MB, Items/Wings=${(itemBytes/1024/1024).toFixed(2)}MB, Monsters=${(mobBytes/1024/1024).toFixed(2)}MB`);
}

main().catch(err => { console.error(err); process.exit(1); });
