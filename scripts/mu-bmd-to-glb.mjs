// Clean-Room MU Online Season 6 (.bmd + .ozj/.ozt) -> glTF Binary (.glb) Converter
// Uses public MU BMD v10/v12 format spec + @gltf-transform/core to output rigged, animated, textured .glb models.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execSync } from 'node:child_process';
import { Document, NodeIO } from '@gltf-transform/core';
import { dedup, prune, resample } from '@gltf-transform/functions';

const RAW_BASE = 'https://raw.githubusercontent.com/Ignies/OpenMu-Client-Babylon/main/Data';
const CACHE_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/60817dfd-5d27-44c8-b653-96764dfd49f6/scratch/mu_data_cache';
const OUT_DIR = path.resolve(import.meta.dirname, '..', 'assets', 'models', 'mu');
fs.mkdirSync(CACHE_DIR, { recursive: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// =========================================================================
// 1. MU ONLINE BMD v10/v12 DECRYPTION & BINARY PARSER
// =========================================================================
const MAP_XOR_KEY = [0xD1,0x73,0x52,0xF6,0xD2,0x9A,0xCB,0x27,0x3E,0xAF,0x59,0x31,0x37,0xB3,0xE7,0xA2];

function decryptBmd(buf) {
  if (buf[0] !== 0x42 || buf[1] !== 0x4D || buf[2] !== 0x44) {
    throw new Error('Invalid BMD magic header');
  }
  const ver = buf[3];
  if (ver === 0x0A) return buf.subarray(4);
  if (ver === 0x0C) {
    const size = buf.readUInt32LE(4);
    const out = Buffer.alloc(size);
    let key = 0x5E;
    for (let i = 0; i < size; i++) {
      const b = buf[8 + i];
      out[i] = ((b ^ MAP_XOR_KEY[i % 16]) - key) & 0xFF;
      key = (b + 0x3D) & 0xFF;
    }
    return out;
  }
  throw new Error(`Unsupported BMD version: ${ver}`);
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
      vertices.push({
        node: d.readInt16LE(off),
        x: d.readFloatLE(off + 4),
        y: d.readFloatLE(off + 8),
        z: d.readFloatLE(off + 12)
      });
      off += 16;
    }
    const normals = [];
    for (let i = 0; i < numNormals; i++) {
      normals.push({
        node: d.readInt16LE(off),
        x: d.readFloatLE(off + 4),
        y: d.readFloatLE(off + 8),
        z: d.readFloatLE(off + 12)
      });
      off += 20;
    }
    const texCoords = [];
    for (let i = 0; i < numTexCoords; i++) {
      texCoords.push({
        u: d.readFloatLE(off),
        v: d.readFloatLE(off + 4)
      });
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

// =========================================================================
// 2. PURE JS TGA/OZT -> PNG DECODER & OZJ -> JPEG EXTRACTOR
// =========================================================================
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function encodeRgbaToPng(rgba, width, height) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 6 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function decodeTgaToPng(tgaBuf) {
  const idLen = tgaBuf[0];
  const imgType = tgaBuf[2];
  const width = tgaBuf.readUInt16LE(12);
  const height = tgaBuf.readUInt16LE(14);
  const bpp = tgaBuf[16];
  const desc = tgaBuf[17];
  const topOrigin = (desc & 0x20) !== 0;
  const bytesPerPx = bpp >> 3;
  if (!width || !height || (bytesPerPx !== 3 && bytesPerPx !== 4)) return null;

  let off = 18 + idLen;
  const totalPx = width * height;
  const pixels = Buffer.alloc(totalPx * 4);
  let pxIdx = 0;

  if (imgType === 2) {
    for (let i = 0; i < totalPx && off + bytesPerPx <= tgaBuf.length; i++) {
      pixels[pxIdx++] = tgaBuf[off + 2];
      pixels[pxIdx++] = tgaBuf[off + 1];
      pixels[pxIdx++] = tgaBuf[off];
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
          pixels[pxIdx++] = tgaBuf[off + 2];
          pixels[pxIdx++] = tgaBuf[off + 1];
          pixels[pxIdx++] = tgaBuf[off];
          pixels[pxIdx++] = bytesPerPx === 4 ? tgaBuf[off + 3] : 255;
          off += bytesPerPx;
        }
      }
    }
  } else {
    return null;
  }

  // MU TGA textures are normally stored bottom-up -> flip vertically so row 0 is top (glTF standard)
  const flipped = Buffer.alloc(totalPx * 4);
  const stride = width * 4;
  for (let y = 0; y < height; y++) {
    const srcY = topOrigin ? y : (height - 1 - y);
    pixels.copy(flipped, y * stride, srcY * stride, (srcY + 1) * stride);
  }
  return { png: encodeRgbaToPng(flipped, width, height), hasAlpha: bytesPerPx === 4 };
}

// =========================================================================
// 3. MATH HELPERS (Quake/MU AngleQuaternion + 4x4 Matrix Inverse)
// =========================================================================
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
  // Inverse of rigid transform [R t; 0 1] = [R^T  -R^T*t; 0 1]
  const r00 = m[0], r01 = m[4], r02 = m[8];
  const r10 = m[1], r11 = m[5], r12 = m[9];
  const r20 = m[2], r21 = m[6], r22 = m[10];
  const tx = m[12], ty = m[13], tz = m[14];
  return new Float32Array([
    r00, r01, r02, 0,
    r10, r11, r12, 0,
    r20, r21, r22, 0,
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

// =========================================================================
// 4. GITHUB FILE CACHE & CASE-INSENSITIVE TEXTURE RESOLVER
// =========================================================================
const folderIndexCache = new Map();

function getFolderIndex(folder) {
  if (folderIndexCache.has(folder)) return folderIndexCache.get(folder);
  const idxFile = path.join(CACHE_DIR, `_index_${folder.replace(/\//g, '_')}.json`);
  let list = null;
  if (fs.existsSync(idxFile)) {
    list = JSON.parse(fs.readFileSync(idxFile, 'utf8'));
  } else {
    // Use git tree API so even folders > 1000 files (like Player/ or Monster/) return 100% of files!
    const raw = execSync(`gh api "repos/Ignies/OpenMu-Client-Babylon/git/trees/main?recursive=1"`, { maxBuffer: 64 * 1024 * 1024 }).toString('utf8');
    const tree = JSON.parse(raw).tree;
    const byFolder = {};
    for (const item of tree) {
      if (!item.path.startsWith('Data/')) continue;
      const parts = item.path.split('/');
      if (parts.length !== 3) continue;
      const fld = parts[1];
      (byFolder[fld] ||= []).push(parts[2]);
    }
    for (const [fld, files] of Object.entries(byFolder)) {
      fs.writeFileSync(path.join(CACHE_DIR, `_index_${fld}.json`), JSON.stringify(files));
      folderIndexCache.set(fld, files);
    }
    list = byFolder[folder] || [];
  }
  folderIndexCache.set(folder, list);
  return list;
}

async function fetchDataFile(folder, filename) {
  const localDir = path.join(CACHE_DIR, folder);
  fs.mkdirSync(localDir, { recursive: true });
  const localPath = path.join(localDir, filename);
  if (fs.existsSync(localPath)) return fs.readFileSync(localPath);
  const url = `${RAW_BASE}/${folder}/${encodeURIComponent(filename)}`;
  const res = await fetch(url);
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(localPath, buf);
  return buf;
}

async function resolveTexture(folder, texNameRaw) {
  const base = path.basename(texNameRaw.replace(/\\/g, '/'));
  const stem = base.replace(/\.[^.]+$/, '').toLowerCase();
  const ext = (path.extname(base) || '').toLowerCase();
  const files = getFolderIndex(folder);
  const lowerMap = new Map(files.map(f => [f.toLowerCase(), f]));

  // Preferred candidates: exact jpg/tga or OZJ/OZT equivalents
  const candidates = ext === '.tga'
    ? [`${stem}.ozt`, `${stem}.tga`, `${stem}.png`, `${stem}.ozj`, `${stem}.jpg`]
    : [`${stem}.jpg`, `${stem}.ozj`, `${stem}.ozt`, `${stem}.tga`, `${stem}.png`];

  for (const cand of candidates) {
    const actual = lowerMap.get(cand);
    if (!actual) continue;
    const buf = await fetchDataFile(folder, actual);
    if (!buf) continue;
    const low = actual.toLowerCase();
    if (low.endsWith('.jpg') || low.endsWith('.jpeg')) {
      return { bytes: buf, mime: 'image/jpeg', hasAlpha: false };
    }
    if (low.endsWith('.ozj') && buf.length > 24) {
      return { bytes: buf.subarray(24), mime: 'image/jpeg', hasAlpha: false };
    }
    if (low.endsWith('.png')) {
      return { bytes: buf, mime: 'image/png', hasAlpha: true };
    }
    if (low.endsWith('.ozt') && buf.length > 22) {
      const dec = decodeTgaToPng(buf.subarray(4));
      if (dec) return { bytes: dec.png, mime: 'image/png', hasAlpha: dec.hasAlpha };
    }
    if (low.endsWith('.tga') && buf.length > 18) {
      const dec = decodeTgaToPng(buf);
      if (dec) return { bytes: dec.png, mime: 'image/png', hasAlpha: dec.hasAlpha };
    }
  }
  return null;
}

// =========================================================================
// 5. BMD -> GLB CONVERTER (SINGLE MODEL OR MULTI-PART MERGED PLAYER SET)
// =========================================================================
async function convertToGlb(job) {
  const { outName, folder, bmdFiles, skeletonFile, actionMap, yawDeg = 0, additiveGlow = false, metallic = 0.25, roughness = 0.68 } = job;

  // Load skeleton BMD (either dedicated player.bmd or primary bmdFile[0])
  const skelFolder = skeletonFile ? skeletonFile.folder : folder;
  const skelName = skeletonFile ? skeletonFile.file : bmdFiles[0];
  const skelRaw = await fetchDataFile(skelFolder, skelName);
  if (!skelRaw) throw new Error(`Missing skeleton BMD: ${skelFolder}/${skelName}`);
  const skelBmd = parseBmd(skelRaw);

  // Load mesh BMDs (single file or multi-part Player set)
  const meshBmds = [];
  for (const f of bmdFiles) {
    if (f === skelName && folder === skelFolder) {
      meshBmds.push(skelBmd);
    } else {
      const raw = await fetchDataFile(folder, f);
      if (!raw) throw new Error(`Missing mesh BMD: ${folder}/${f}`);
      meshBmds.push(parseBmd(raw));
    }
  }

  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('Scene');

  // Root node converting MU Z-Up (cm scale) -> glTF Y-Up (meter scale)
  const rootNode = doc.createNode('MU_Root');
  const qZtoY = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]; // RotX(-90 deg)
  if (yawDeg !== 0) {
    const r = (yawDeg * Math.PI) / 180;
    const cy = Math.cos(r * 0.5), sy = Math.sin(r * 0.5);
    // Multiply RotY(r) * RotX(-90deg)
    const qY = [0, sy, 0, cy];
    rootNode.setRotation([
      qY[3]*qZtoY[0] + qY[0]*qZtoY[3] + qY[1]*qZtoY[2] - qY[2]*qZtoY[1],
      qY[3]*qZtoY[1] - qY[0]*qZtoY[2] + qY[1]*qZtoY[3] + qY[2]*qZtoY[0],
      qY[3]*qZtoY[2] + qY[0]*qZtoY[1] - qY[1]*qZtoY[0] + qY[2]*qZtoY[3],
      qY[3]*qZtoY[3] - qY[0]*qZtoY[0] - qY[1]*qZtoY[1] - qY[2]*qZtoY[2]
    ]);
  } else {
    rootNode.setRotation(qZtoY);
  }
  rootNode.setScale([0.01, 0.01, 0.01]);
  scene.addChild(rootNode);

  // Pick rest-pose action index (action 0 or actionMap.Idle)
  const restAct = (actionMap && actionMap.Idle !== undefined && skelBmd.actions[actionMap.Idle]?.numKeys > 0)
    ? actionMap.Idle : 0;

  // Build Bone Hierarchy & Compute Bind-Pose World Matrices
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
    const bone = skelBmd.bones[b];
    const pIdx = bone ? bone.parent : -1;
    if (pIdx >= 0 && pIdx < numBones && pIdx !== b) {
      boneNodes[pIdx].addChild(boneNodes[b]);
    } else {
      rootNode.addChild(boneNodes[b]);
    }
  }

  // Recursive world bind matrix computation
  const computed = new Array(numBones).fill(false);
  function getWorldBind(b) {
    if (computed[b]) return worldBindMats[b];
    const bone = skelBmd.bones[b];
    const pIdx = bone ? bone.parent : -1;
    worldBindMats[b] = (pIdx >= 0 && pIdx < numBones && pIdx !== b)
      ? mat4Mul(getWorldBind(pIdx), localBindMats[b])
      : localBindMats[b];
    computed[b] = true;
    return worldBindMats[b];
  }
  for (let b = 0; b < numBones; b++) getWorldBind(b);

  // Create glTF Skin with exact Inverse Bind Matrices
  const hasMultipleBones = numBones > 1 && skelBmd.actions.some(a => a.numKeys > 1);
  let skin = null;
  if (hasMultipleBones) {
    skin = doc.createSkin('MU_Skin');
    const ibmArray = new Float32Array(numBones * 16);
    for (let b = 0; b < numBones; b++) {
      skin.addJoint(boneNodes[b]);
      ibmArray.set(mat4InvertRigid(worldBindMats[b]), b * 16);
    }
    const ibmAcc = doc.createAccessor('IBM').setType('MAT4').setArray(ibmArray).setBuffer(buffer);
    skin.setInverseBindMatrices(ibmAcc);
  }

  // Convert All Meshes + Resolve & Embed MU Textures
  const texCache = new Map();
  const gltfMesh = doc.createMesh(outName);
  let primCount = 0;

  for (const mb of meshBmds) {
    for (const m of mb.meshes) {
      // MU Online skips dummy/hidden inner placeholder geometry marked with hide.jpg / hide_m.jpg
      if (/^hide(_m)?\./i.test(m.textureName || '')) continue;
      const positions = [];
      const normals = [];
      const uvs = [];
      const joints = [];
      const weights = [];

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
          // MU winding -> glTF CCW winding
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
      if (positions.length === 0) continue;

      const prim = doc.createPrimitive();
      prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(positions)).setBuffer(buffer));
      prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(normals)).setBuffer(buffer));
      prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uvs)).setBuffer(buffer));
      if (skin) {
        prim.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(new Uint16Array(joints)).setBuffer(buffer));
        prim.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(new Float32Array(weights)).setBuffer(buffer));
      }

      // Material + Embedded Texture
      const matKey = m.textureName.toLowerCase();
      let mat = texCache.get(matKey);
      if (!mat) {
        mat = doc.createMaterial(m.textureName || `Mat_${primCount}`)
          .setMetallicFactor(metallic)
          .setRoughnessFactor(roughness)
          .setDoubleSided(true);
        const texData = await resolveTexture(folder, m.textureName);
        if (texData) {
          const gltfTex = doc.createTexture(m.textureName).setImage(texData.bytes).setMimeType(texData.mime);
          mat.setBaseColorTexture(gltfTex);
          if (additiveGlow) {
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
      primCount++;
    }
  }

  const meshNode = doc.createNode(`${outName}_Mesh`).setMesh(gltfMesh);
  if (skin) meshNode.setSkin(skin);
  rootNode.addChild(meshNode);

  // Export Skeletal Animation Clips!
  if (skin) {
    const chosenActs = actionMap || (() => {
      const m = {};
      if (skelBmd.actions.length >= 1) m.Idle = 0;
      if (skelBmd.actions.length >= 3) m.Walk = 2;
      else if (skelBmd.actions.length >= 2) m.Walk = 1;
      if (skelBmd.actions.length >= 4) m.Attack = 3;
      else if (skelBmd.actions.length >= 2) m.Attack = 1;
      if (skelBmd.actions.length >= 6) m.Hit = 5;
      return m;
    })();

    const fps = 10.0; // MU Online classic keyframe rate (~8-12 Hz interpolated smoothly by Three.js!)
    for (const [clipName, actIdx] of Object.entries(chosenActs)) {
      const act = skelBmd.actions[actIdx];
      if (!act || act.numKeys <= 0) continue;
      const nk = act.numKeys;
      const times = new Float32Array(nk);
      for (let k = 0; k < nk; k++) times[k] = k / fps;
      const timeAcc = doc.createAccessor(`${clipName}_t`).setType('SCALAR').setArray(times).setBuffer(buffer);
      const anim = doc.createAnimation(clipName);

      for (let b = 0; b < numBones; b++) {
        const bone = skelBmd.bones[b];
        if (!bone || bone.dummy || !bone.frames[actIdx]) continue;
        const fr = bone.frames[actIdx];
        const posArr = new Float32Array(nk * 3);
        const rotArr = new Float32Array(nk * 4);
        for (let k = 0; k < nk; k++) {
          posArr[k * 3]     = fr.pos[k * 3];
          posArr[k * 3 + 1] = fr.pos[k * 3 + 1];
          posArr[k * 3 + 2] = fr.pos[k * 3 + 2];
          const q = muEulerToQuat(fr.rot[k * 3], fr.rot[k * 3 + 1], fr.rot[k * 3 + 2]);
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

  await doc.transform(resample(), dedup(), prune());
  const outPath = path.join(OUT_DIR, `${outName}.glb`);
  await new NodeIO().write(outPath, doc);
  const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`OK ${outName}.glb (${kb} KB, ${primCount} meshes, ${doc.getRoot().listAnimations().length} anims)`);
}

// =========================================================================
// 6. FULL MU ONLINE SEASON 6 CONVERSION BATCH
// =========================================================================
const PLAYER_ACTS = {
  Idle: 1,      // MU Heroic Idle
  Walk: 25,     // MU Heroic Run stride
  Attack: 39,   // MU One-Handed Sword Slash 1
  Attack2: 40,  // MU Reverse Sword Slash 2 (combo)
  Spin: 63,     // MU 360° Twisting Slash whirlwind
  Slam: 64,     // MU Jumping Rageful Blow overhead slam
  Stab: 65,     // MU Death Stab forward thrust
  Spell: 146,   // MU Magic Spell cast
  Bow: 51       // MU Elven Bow shot
};

const JOBS = [
  // --- HERO ARMOR SETS (Merged onto authentic MU Player.bmd skeleton!) ---
  { outName: 'dk_dragon', folder: 'Player', skeletonFile: { folder: 'Player', file: 'player.bmd' }, bmdFiles: ['HelmMale02.bmd', 'ArmorMale02.bmd', 'PantMale02.bmd', 'GloveMale02.bmd', 'BootMale02.bmd'], actionMap: PLAYER_ACTS, metallic: 0.42, roughness: 0.48 },
  { outName: 'dw_legendary', folder: 'Player', skeletonFile: { folder: 'Player', file: 'player.bmd' }, bmdFiles: ['HelmMale04.bmd', 'ArmorMale04.bmd', 'PantMale04.bmd', 'GloveMale04.bmd', 'BootMale04.bmd'], actionMap: PLAYER_ACTS, metallic: 0.35, roughness: 0.52 },
  { outName: 'fe_guardian', folder: 'Player', skeletonFile: { folder: 'Player', file: 'player.bmd' }, bmdFiles: ['HelmElf04.bmd', 'ArmorElf04.bmd', 'PantElf04.bmd', 'GloveElf04.bmd', 'BootElf04.bmd'], actionMap: PLAYER_ACTS, metallic: 0.32, roughness: 0.50 },
  { outName: 'mg_blackdragon', folder: 'Player', skeletonFile: { folder: 'Player', file: 'player.bmd' }, bmdFiles: ['HelmMale07.bmd', 'ArmorMale07.bmd', 'PantMale07.bmd', 'GloveMale07.bmd', 'BootMale07.bmd'], actionMap: PLAYER_ACTS, metallic: 0.45, roughness: 0.45 },

  // --- ICONIC MU ONLINE NPCs ---
  { outName: 'npc_chaos_goblin', folder: 'NPC', bmdFiles: ['MixNpc01.bmd'] },
  { outName: 'npc_archangel', folder: 'NPC', bmdFiles: ['BloodCastle02.bmd'], additiveGlow: false, metallic: 0.35, roughness: 0.45 },
  { outName: 'npc_commander', folder: 'NPC', bmdFiles: ['allied.bmd'], metallic: 0.35, roughness: 0.52 },
  { outName: 'npc_battlemaster', folder: 'NPC', bmdFiles: ['duprian.bmd'], metallic: 0.35, roughness: 0.52 },
  { outName: 'npc_smith', folder: 'NPC', bmdFiles: ['Smith01.bmd'] },
  { outName: 'npc_elf', folder: 'NPC', bmdFiles: ['ElfWizard01.bmd'] },
  { outName: 'npc_zienna', folder: 'NPC', bmdFiles: ['SnowSmith01.bmd'] },

  // --- ICONIC MU ONLINE SEASON 6 MONSTERS & RAID BOSSES ---
  { outName: 'mob_bull_fighter', folder: 'Monster', bmdFiles: ['Monster01.bmd'] },
  { outName: 'mob_budge_dragon', folder: 'Monster', bmdFiles: ['Monster03.bmd'] },
  { outName: 'mob_lich', folder: 'Monster', bmdFiles: ['Monster05.bmd'] },
  { outName: 'mob_yeti', folder: 'Monster', bmdFiles: ['Monster14.bmd'] },
  { outName: 'mob_assassin', folder: 'Monster', bmdFiles: ['Monster15.bmd'] },
  { outName: 'mob_ice_queen', folder: 'Monster', bmdFiles: ['Monster19.bmd'] },
  { outName: 'mob_goblin', folder: 'Monster', bmdFiles: ['Monster20.bmd'] },
  { outName: 'mob_agon', folder: 'Monster', bmdFiles: ['Monster25.bmd'] },
  { outName: 'mob_stone_golem', folder: 'Monster', bmdFiles: ['Monster26.bmd'] },
  { outName: 'mob_skeleton_knight', folder: 'Monster', bmdFiles: ['Monster58.bmd'], metallic: 0.35, roughness: 0.55 },
  { outName: 'mob_magic_skeleton', folder: 'Monster', bmdFiles: ['Monster63.bmd'] },
  { outName: 'mob_blood_soldier', folder: 'Monster', bmdFiles: ['Monster66.bmd'], metallic: 0.38, roughness: 0.52 },
  { outName: 'mob_bc_statue', folder: 'Monster', bmdFiles: ['Monster75.bmd'], metallic: 0.40, roughness: 0.35 },
  { outName: 'boss_death_angel', folder: 'Monster', bmdFiles: ['Monster64.bmd'], metallic: 0.42, roughness: 0.45 },
  { outName: 'boss_kundun', folder: 'Monster', bmdFiles: ['monster65.bmd'], metallic: 0.45, roughness: 0.42 },
  { outName: 'boss_maya_hand', folder: 'Monster', bmdFiles: ['monster119.bmd'], metallic: 0.42, roughness: 0.45 },
  { outName: 'boss_selupan', folder: 'Monster', bmdFiles: ['Monster151.bmd'], metallic: 0.35, roughness: 0.45 },

  // --- REAL MU ONLINE SEASON 6 WEAPONS & WINGS ---
  { outName: 'item_sword_archangel', folder: 'Item', bmdFiles: ['Sword19.bmd'], metallic: 0.65, roughness: 0.28 },
  { outName: 'item_shield_dragon', folder: 'Item', bmdFiles: ['Shield_18.bmd'], metallic: 0.55, roughness: 0.34 },
  { outName: 'item_staff_archangel', folder: 'Item', bmdFiles: ['Staff10.bmd'], metallic: 0.55, roughness: 0.32 },
  { outName: 'item_bow_elf', folder: 'Item', bmdFiles: ['Bow06.bmd'], metallic: 0.42, roughness: 0.38 },
  { outName: 'item_wing_dragon', folder: 'Item', bmdFiles: ['Wing03.bmd'], additiveGlow: true, metallic: 0.25, roughness: 0.35 },
  { outName: 'item_wing_storm', folder: 'Item', bmdFiles: ['Wing42.bmd'], additiveGlow: true, metallic: 0.25, roughness: 0.35 },

  // --- REAL LORENCIA, NORIA & DEVIAS WORLD ARCHITECTURE & NATURE ---
  { outName: 'prop_lorencia_tree1', folder: 'Object1', bmdFiles: ['Tree01.bmd'], metallic: 0.05, roughness: 0.85 },
  { outName: 'prop_lorencia_tree2', folder: 'Object1', bmdFiles: ['Tree02.bmd'], metallic: 0.05, roughness: 0.85 },
  { outName: 'prop_lorencia_house', folder: 'Object1', bmdFiles: ['House01.bmd'], metallic: 0.08, roughness: 0.82 },
  { outName: 'prop_lorencia_gate', folder: 'Object1', bmdFiles: ['DoungeonGate01.bmd'], metallic: 0.12, roughness: 0.78 },
  { outName: 'prop_lorencia_lamp', folder: 'Object1', bmdFiles: ['StreetLight01.bmd'], metallic: 0.45, roughness: 0.55 },
  { outName: 'prop_noria_tree', folder: 'Object4', bmdFiles: ['Object18.bmd'], metallic: 0.05, roughness: 0.82 },
  { outName: 'prop_noria_flower', folder: 'Object4', bmdFiles: ['Object03.bmd'], metallic: 0.05, roughness: 0.72 },
  { outName: 'prop_devias_tree', folder: 'Object3', bmdFiles: ['Object01.bmd'], metallic: 0.05, roughness: 0.84 },
  { outName: 'prop_devias_ice', folder: 'Object3', bmdFiles: ['Object05.bmd'], metallic: 0.18, roughness: 0.26 }
];

for (const job of JOBS) {
  try {
    await convertToGlb(job);
  } catch (err) {
    console.error(`FAIL ${job.outName}:`, err.message);
  }
}
