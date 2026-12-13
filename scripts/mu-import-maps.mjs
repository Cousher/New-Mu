// Clean-Room MU Online Season 6 Real 1:1 Map & World Object Importer
// Decodes World1/3/4/12/25/31/38 (EncTerrain*.{map,att,obj}, TerrainHeight.OZB, TerrainLight.jpg, Tile*.jpg)
// and converts every referenced ObjectN/*.bmd into GPU-instance-ready optimized .glb models + compact map binaries.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execSync } from 'node:child_process';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { dedup, prune } from '@gltf-transform/functions';

const RAW_BASE = 'https://raw.githubusercontent.com/Ignies/OpenMu-Client-Babylon/main/Data';
const CACHE_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/60817dfd-5d27-44c8-b653-96764dfd49f6/scratch/mu_data_cache';
const LOUIS_CLIENT_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/60817dfd-5d27-44c8-b653-96764dfd49f6/scratch/mu_client_louis/Data';
const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const MAPS_OUT = path.join(ROOT_DIR, 'assets', 'maps');
const MODELS_OUT = path.join(ROOT_DIR, 'assets', 'models', 'mu');
fs.mkdirSync(CACHE_DIR, { recursive: true });
fs.mkdirSync(MAPS_OUT, { recursive: true });
fs.mkdirSync(MODELS_OUT, { recursive: true });

const TILE_SCALE = 1.3; // 1 MU tile (100cm) = 1.3 Three.js units (matches our 2.15u hero height 1:1!)
const TERRAIN_SIZE = 256;

// =========================================================================
// 1. MU ONLINE BINARY DECRYPTION & PARSERS
// =========================================================================
const XOR_KEY = [0xD1,0x73,0x52,0xF6,0xD2,0x9A,0xCB,0x27,0x3E,0xAF,0x59,0x31,0x37,0xB3,0xE7,0xA2];
const BUX_CODE = [0xFC, 0xCF, 0xAB];

function decryptMapFile(src) {
  const out = Buffer.alloc(src.length);
  let key = 0x5E;
  for (let i = 0; i < src.length; i++) {
    const b = src[i];
    out[i] = ((b ^ XOR_KEY[i % 16]) - key) & 0xFF;
    key = (b + 0x3D) & 0xFF;
  }
  return out;
}

function convertBux(buf) {
  for (let i = 0; i < buf.length; i++) buf[i] ^= BUX_CODE[i % 3];
  return buf;
}

function parseTerrainHeight(buf) {
  const n = TERRAIN_SIZE * TERRAIN_SIZE;
  const out = new Uint8Array(n);
  // MU TerrainHeight.OZB = 4-byte header + standard Windows BMP ("BM" at offset 4)
  if (buf.length > 58 && buf[4] === 0x42 && buf[5] === 0x4D) {
    const dataOff = 4 + buf.readUInt32LE(4 + 10);
    const dibSize = buf.readUInt32LE(4 + 14);
    const bpp = buf.readUInt16LE(4 + 28);
    if (bpp === 24 && dataOff + n * 3 <= buf.length) {
      // Season 4+ 24-bit BGR heightmap (e.g. World64 Vulcanus): height = (G*256 + R) - 500
      for (let i = 0; i < n; i++) {
        const p = dataOff + i * 3;
        const raw = (buf[p + 1] << 8) | buf[p + 2];
        out[i] = Math.max(0, Math.min(255, raw - 500));
      }
      return out;
    }
    if (bpp === 8 && dataOff + n <= buf.length) {
      const palStart = 4 + 14 + dibSize;
      const clrUsed = buf.readUInt32LE(4 + 46) || 256;
      const hasPal = palStart + clrUsed * 4 <= dataOff;
      for (let i = 0; i < n; i++) {
        const idx = buf[dataOff + i] || 0;
        out[i] = (hasPal && idx < clrUsed) ? (buf[palStart + idx * 4] || 0) : idx;
      }
      return out;
    }
  }
  const off = 1084;
  for (let i = 0; i < n; i++) {
    out[i] = buf[off + i] || 0;
  }
  return out;
}

function parseTerrainMapping(enc) {
  const dec = decryptMapFile(enc);
  let p = 2; // version, mapNum
  const n = TERRAIN_SIZE * TERRAIN_SIZE;
  const layer1 = new Uint8Array(dec.subarray(p, p + n)); p += n;
  const layer2 = new Uint8Array(dec.subarray(p, p + n)); p += n;
  const alpha  = new Uint8Array(dec.subarray(p, p + n));
  return { layer1, layer2, alpha };
}

function parseTerrainAttribute(enc) {
  const dec = convertBux(decryptMapFile(enc));
  const n = TERRAIN_SIZE * TERRAIN_SIZE;
  const extAtt = enc.length === n * 2 + 4;
  const flags = new Uint8Array(n);
  if (!extAtt) {
    for (let i = 0; i < n; i++) flags[i] = dec[4 + i];
  } else {
    for (let i = 0; i < n; i++) flags[i] = dec.readUInt16LE(4 + i * 2) & 0xFF;
  }
  return flags;
}

function parseTerrainObjects(enc) {
  const dec = decryptMapFile(enc);
  const count = dec.readInt16LE(2);
  const objs = [];
  for (let j = 0; j < count; j++) {
    const off = 4 + j * 30;
    if (off + 30 > dec.length) break;
    const id = dec.readInt16LE(off);
    const x  = dec.readFloatLE(off + 2);
    const y  = dec.readFloatLE(off + 6);
    const z  = dec.readFloatLE(off + 10);
    const rx = dec.readFloatLE(off + 14);
    const ry = dec.readFloatLE(off + 18);
    const rz = dec.readFloatLE(off + 22);
    const sc = dec.readFloatLE(off + 26);
    const bx = Math.floor(x / 1600), by = Math.floor(y / 1600);
    if (!Number.isFinite(bx) || !Number.isFinite(by) || bx < 0 || bx >= 16 || by < 0 || by >= 16) continue;
    if (id < 0 || !Number.isFinite(sc) || sc <= 0.01 || sc > 20) continue;
    objs.push({ id, x, y, z, rx, ry, rz, sc });
  }
  return objs;
}

// =========================================================================
// 2. BMD PARSER & TGA DECODER
// =========================================================================
function decryptBmd(buf) {
  if (buf[0] !== 0x42 || buf[1] !== 0x4D || buf[2] !== 0x44) throw new Error('Bad BMD header');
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
  throw new Error(`Unsupported BMD ver ${ver}`);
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
      bones.push({ dummy: true, parent: -1, frames: [] });
    } else {
      const parent = d.readInt16LE(off + 32);
      off += 34;
      const frames = [];
      for (let a = 0; a < numActions; a++) {
        const nk = actions[a].numKeys;
        const pos = new Float32Array(nk * 3);
        const rot = new Float32Array(nk * 3);
        for (let k = 0; k < nk; k++) {
          pos[k * 3] = d.readFloatLE(off);
          pos[k * 3 + 1] = d.readFloatLE(off + 4);
          pos[k * 3 + 2] = d.readFloatLE(off + 8);
          off += 12;
        }
        for (let k = 0; k < nk; k++) {
          rot[k * 3] = d.readFloatLE(off);
          rot[k * 3 + 1] = d.readFloatLE(off + 4);
          rot[k * 3 + 2] = d.readFloatLE(off + 8);
          off += 12;
        }
        frames.push({ pos, rot });
      }
      bones.push({ dummy: false, parent, frames });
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
  } else return null;

  const flipped = Buffer.alloc(totalPx * 4);
  const stride = width * 4;
  for (let y = 0; y < height; y++) {
    const srcY = topOrigin ? y : (height - 1 - y);
    pixels.copy(flipped, y * stride, srcY * stride, (srcY + 1) * stride);
  }
  return { raw: flipped, width, height, hasAlpha: bytesPerPx === 4 };
}

// =========================================================================
// 3. GITHUB DATA CACHE & COMPACT TEXTURE RESOLVER (sharp-optimized <=256px)
// =========================================================================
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
  const louisPath = path.join(LOUIS_CLIENT_DIR, folder, filename);
  if (fs.existsSync(louisPath)) return fs.readFileSync(louisPath);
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

async function fetchCaseInsensitive(folder, wantedName) {
  const files = getFolderIndex(folder);
  const low = wantedName.toLowerCase();
  const actual = files.find(f => f.toLowerCase() === low);
  if (!actual) return null;
  return fetchDataFile(folder, actual);
}

const resolvedTexCache = new Map();
async function resolveTextureCompact(folder, texNameRaw, maxDim = 256) {
  const base = path.basename(texNameRaw.replace(/\\/g, '/'));
  const stem = base.replace(/\.[^.]+$/, '').toLowerCase();
  const ext = (path.extname(base) || '').toLowerCase();
  const cacheKey = `${folder}/${stem}_${ext}_${maxDim}`;
  if (resolvedTexCache.has(cacheKey)) return resolvedTexCache.get(cacheKey);

  const files = getFolderIndex(folder);
  const lowerMap = new Map(files.map(f => [f.toLowerCase(), f]));
  const candidates = ext === '.tga'
    ? [`${stem}.ozt`, `${stem}.tga`, `${stem}.png`, `${stem}.ozj`, `${stem}.jpg`]
    : [`${stem}.jpg`, `${stem}.ozj`, `${stem}.ozt`, `${stem}.tga`, `${stem}.png`];

  let out = null;
  for (const cand of candidates) {
    const actual = lowerMap.get(cand);
    if (!actual) continue;
    const buf = await fetchDataFile(folder, actual);
    if (!buf) continue;
    const low = actual.toLowerCase();
    try {
      if (low.endsWith('.jpg') || low.endsWith('.jpeg')) {
        const meta = await sharp(buf).metadata();
        const bytes = (meta.width > maxDim || meta.height > maxDim)
          ? await sharp(buf).resize(maxDim, maxDim, { fit: 'inside' }).jpeg({ quality: 80 }).toBuffer()
          : await sharp(buf).jpeg({ quality: 82 }).toBuffer();
        out = { bytes, mime: 'image/jpeg', hasAlpha: false };
        break;
      }
      if (low.endsWith('.ozj') && buf.length > 24) {
        const jpg = buf.subarray(24);
        const meta = await sharp(jpg).metadata();
        const bytes = (meta.width > maxDim || meta.height > maxDim)
          ? await sharp(jpg).resize(maxDim, maxDim, { fit: 'inside' }).jpeg({ quality: 80 }).toBuffer()
          : await sharp(jpg).jpeg({ quality: 82 }).toBuffer();
        out = { bytes, mime: 'image/jpeg', hasAlpha: false };
        break;
      }
      if (low.endsWith('.png')) {
        const meta = await sharp(buf).metadata();
        const bytes = (meta.width > maxDim || meta.height > maxDim)
          ? await sharp(buf).resize(maxDim, maxDim, { fit: 'inside' }).png({ compressionLevel: 9, palette: true }).toBuffer()
          : await sharp(buf).png({ compressionLevel: 9, palette: true }).toBuffer();
        out = { bytes, mime: 'image/png', hasAlpha: true };
        break;
      }
      if ((low.endsWith('.ozt') && buf.length > 22) || (low.endsWith('.tga') && buf.length > 18)) {
        const dec = decodeTgaRaw(low.endsWith('.ozt') ? buf.subarray(4) : buf);
        if (!dec) continue;
        let pipe = sharp(dec.raw, { raw: { width: dec.width, height: dec.height, channels: 4 } });
        if (dec.width > maxDim || dec.height > maxDim) {
          pipe = pipe.resize(maxDim, maxDim, { fit: 'inside' });
        }
        if (dec.hasAlpha) {
          const bytes = await pipe.png({ compressionLevel: 9, palette: true }).toBuffer();
          out = { bytes, mime: 'image/png', hasAlpha: true };
        } else {
          const bytes = await pipe.jpeg({ quality: 82 }).toBuffer();
          out = { bytes, mime: 'image/jpeg', hasAlpha: false };
        }
        break;
      }
    } catch {
      continue;
    }
  }
  if (!out && folder !== 'Object2' && folder !== 'Monster') {
    for (const fb of ['Object2', 'Monster']) {
      out = await resolveTextureCompact(fb, texNameRaw, maxDim);
      if (out) break;
    }
  }
  resolvedTexCache.set(cacheKey, out);
  return out;
}

// =========================================================================
// 4. LORENCIA NAMED OBJECT TABLE & PER-WORLD SPECS
// =========================================================================
function lorenciaBmdName(id) {
  const pad = n => String(n).padStart(2, '0');
  if (id >= 0 && id <= 12)   return `Tree${pad(id + 1)}.bmd`;
  if (id >= 20 && id <= 27)  return `Grass${pad(id - 19)}.bmd`;
  if (id >= 30 && id <= 34)  return `Stone${pad(id - 29)}.bmd`;
  if (id >= 40 && id <= 42)  return `StoneStatue${pad(id - 39)}.bmd`;
  if (id === 43)             return `SteelStatue01.bmd`;
  if (id >= 44 && id <= 46)  return `Tomb${pad(id - 43)}.bmd`;
  if (id >= 50 && id <= 51)  return `FireLight${pad(id - 49)}.bmd`;
  if (id === 52)             return `Bonfire01.bmd`;
  if (id === 55)             return `DoungeonGate01.bmd`;
  if (id >= 56 && id <= 57)  return `MerchantAnimal${pad(id - 55)}.bmd`;
  if (id === 58)             return `TreasureDrum01.bmd`;
  if (id === 59)             return `TreasureChest01.bmd`;
  if (id === 60)             return `Ship01.bmd`;
  if (id >= 65 && id <= 67)  return `SteelWall${pad(id - 64)}.bmd`;
  if (id === 68)             return `SteelDoor01.bmd`;
  if (id >= 69 && id <= 74)  return `StoneWall${pad(id - 68)}.bmd`;
  if (id >= 75 && id <= 78)  return `StoneMuWall${pad(id - 74)}.bmd`;
  if (id === 80)             return `Bridge01.bmd`;
  if (id >= 81 && id <= 84)  return `Fence${pad(id - 80)}.bmd`;
  if (id === 85)             return `BridgeStone01.bmd`;
  if (id === 90)             return `StreetLight01.bmd`;
  if (id >= 91 && id <= 93)  return `Cannon${pad(id - 90)}.bmd`;
  if (id === 95)             return `Curtain01.bmd`;
  if (id >= 96 && id <= 97)  return `Sign${pad(id - 95)}.bmd`;
  if (id >= 98 && id <= 101) return `Carriage${pad(id - 97)}.bmd`;
  if (id >= 102 && id <= 103) return `Straw${pad(id - 101)}.bmd`;
  if (id === 105)            return `Waterspout01.bmd`;
  if (id >= 106 && id <= 109) return `Well${pad(id - 105)}.bmd`;
  if (id === 110)            return `Hanging01.bmd`;
  if (id === 111)            return `Stair01.bmd`;
  if (id >= 115 && id <= 119) return `House${pad(id - 114)}.bmd`;
  if (id === 120)            return `Tent01.bmd`;
  if (id >= 121 && id <= 126) return `HouseWall${pad(id - 120)}.bmd`;
  if (id >= 127 && id <= 129) return `HouseEtc${pad(id - 126)}.bmd`;
  if (id >= 140 && id <= 146) return `Furniture${pad(id - 139)}.bmd`;
  if (id === 150)            return `Candle01.bmd`;
  if (id >= 151 && id <= 153) return `Beer${pad(id - 150)}.bmd`;
  return null;
}

const FULL_TILES = [
  'TileGrass01','TileGrass02','TileGround01','TileGround02','TileGround03',
  'TileWater01','TileWood01','TileRock01','TileRock02','TileRock03',
  'TileRock04','TileRock05','TileRock06','TileRock07'
];
const ROCK02_TILES = FULL_TILES.slice(0, 9);
const NORIA_TILES = [
  'TileGrass01','TileGrass01','TileGround01','TileGround01','TileGround03',
  'TileWater01','TileWood01','TileRock01','TileRock02','TileRock03','TileRock04'
];
const NO_GROUND01_TILES = [
  'TileGrass01','TileGrass02','TileGround02','TileGround02','TileGround03',
  'TileWater01','TileWood01','TileRock01','TileRock02','TileRock03','TileRock04'
];

const MAP_CONFIGS = [
  {
    zoneId: 'lorencia',
    worldNum: 1,
    origin: [135, 131],
    tiles: ROCK02_TILES,
    effectOnly: new Set([130, 131, 132, 133]), // smoke vents + pose box
    blendMeshes: { 117: 4, 118: 8, 119: 2, 122: 4, 105: 3, 52: 1, 98: 2, 90: 1, 150: 1 },
    lightTypes: {
      50: { hex: 0xff8a2b, range: 16, dy: 2.0 },
      51: { hex: 0xff8a2b, range: 14, dy: 0.9 },
      52: { hex: 0xff7722, range: 18, dy: 1.0 },
      90: { hex: 0xffc168, range: 20, dy: 3.6 }
    },
    windTypes: id => (id >= 0 && id <= 12) || (id >= 20 && id <= 27),
    bmdName: lorenciaBmdName
  },
  {
    zoneId: 'devias',
    worldNum: 3,
    origin: [219, 24],
    tiles: FULL_TILES,
    effectOnly: new Set([]),
    blendMeshes: { 19: 0, 92: 0, 93: 0, 54: 1, 56: 1, 78: 3 },
    lightTypes: {
      66: { hex: 0xff8830, range: 18, dy: 1.0 },
      19: { hex: 0xffb35c, range: 16, dy: 2.6 }
    },
    windTypes: id => (id >= 0 && id <= 6),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'noria',
    worldNum: 4,
    origin: [174, 123],
    tiles: NORIA_TILES,
    effectOnly: new Set([43]),
    blendMeshes: { 1: 1, 9: 3, 17: 0, 18: 2, 19: 0, 37: 0, 39: 1, 41: 0 },
    lightTypes: {
      39: { hex: 0x4ade80, range: 22, dy: 2.2 }, // Chaos Goblin forge!
      19: { hex: 0x60f7ff, range: 15, dy: 2.4 },
      17: { hex: 0x60f7ff, range: 14, dy: 1.8 }
    },
    windTypes: id => id === 0 || id === 1 || id === 2 || id === 3 || id === 4 || id === 5,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'bloodcastle',
    worldNum: 12,
    origin: [14, 12],
    tiles: NO_GROUND01_TILES,
    effectOnly: new Set([37]), // smoke vents; keep bridge deck 9 & 10 visible so player can cross to Archangel!
    blendMeshes: {},
    lightTypes: {
      11: { hex: 0xff6b2b, range: 18, dy: 2.4 },
      13: { hex: 0xffaa44, range: 20, dy: 2.8 }
    },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'kalima',
    worldNum: 25,
    origin: [13, 19],
    tiles: NO_GROUND01_TILES,
    effectOnly: new Set([35, 36, 37, 38, 39, 40]),
    blendMeshes: {},
    lightTypes: {
      12: { hex: 0x60a5fa, range: 16, dy: 1.8 },
      32: { hex: 0xa855f7, range: 16, dy: 1.8 }
    },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'loren_pvp',
    worldNum: 31,
    origin: [95, 38],
    tiles: FULL_TILES,
    effectOnly: new Set([39, 42, 52, 54]),
    blendMeshes: { 81: 1, 83: 1 },
    lightTypes: {
      25: { hex: 0xff8833, range: 18, dy: 2.2 }
    },
    windTypes: id => (id >= 0 && id <= 5),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'kanturu',
    worldNum: 38,
    origin: [20, 218],
    tiles: FULL_TILES,
    effectOnly: new Set([37, 59, 60, 61, 62, 81, 82, 83, 97, 107, 108]),
    blendMeshes: {},
    lightTypes: {
      60: { hex: 0xff4422, range: 18, dy: 1.4 },
      61: { hex: 0xff9933, range: 18, dy: 1.4 }
    },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  // --- EXPANSION: 6 NEW AUTHENTIC 1:1 MU ONLINE SEASON 6 WORLDS ---
  {
    zoneId: 'dungeon',
    worldNum: 2,
    origin: [232, 126],
    tiles: ROCK02_TILES,
    effectOnly: new Set([39, 40, 51, 52]),
    blendMeshes: {},
    lightTypes: {
      14: { hex: 0xff7a2a, range: 16, dy: 1.8 },
      39: { hex: 0xff5a1f, range: 18, dy: 1.4 },
      40: { hex: 0xff8833, range: 16, dy: 1.6 }
    },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'elbeland',
    worldNum: 52,
    origin: [61, 201],
    tiles: [
      'TileGrass01','TileGrass02','TileGround02','TileGround02','TileGround03',
      'TileWater01','TileWood01','TileRock01','TileRock02','TileRock03',
      'TileRock04','TileRock05','TileRock06','TileRock07'
    ],
    effectOnly: new Set([0, 54, 58, 59, 60, 61, 62, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 146, 147, 149, 150, 151, 152, 153, 154, 155, 165]),
    blendMeshes: { 56: 0 },
    lightTypes: {
      0:  { hex: 0xff9d47, range: 18, dy: 1.6 },
      61: { hex: 0x67e8f9, range: 16, dy: 2.2 }
    },
    windTypes: id => (id >= 1 && id <= 12),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'losttower',
    worldNum: 5,
    origin: [208, 81],
    tiles: FULL_TILES.slice(0, 11),
    effectOnly: new Set([24, 25]),
    blendMeshes: { 18: 1, 19: 4, 20: 4, 23: 1 },
    lightTypes: {
      18: { hex: 0xff9438, range: 16, dy: 2.0 },
      23: { hex: 0xff6224, range: 18, dy: 1.5 },
      24: { hex: 0xff5218, range: 16, dy: 1.2 }
    },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'atlans',
    worldNum: 8,
    origin: [20, 20],
    tiles: [
      'TileGrass01','TileGrass02','TileGround01','TileGround01','TileGround03',
      'TileGrass01','TileWood01','TileRock01','TileRock02','TileRock03','TileRock04'
    ],
    effectOnly: new Set([22]),
    blendMeshes: { 23: 0, 32: 1, 34: 1, 38: 0, 40: 0 },
    lightTypes: {
      32: { hex: 0x38bdf8, range: 18, dy: 2.2 },
      34: { hex: 0x22d3ee, range: 18, dy: 2.2 },
      38: { hex: 0x7dd3fc, range: 20, dy: 4.0 }
    },
    windTypes: id => (id === 5 || id === 6 || (id >= 24 && id <= 28) || id === 31 || id === 33),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'tarkan',
    worldNum: 9,
    origin: [200, 58],
    tiles: FULL_TILES.slice(0, 11),
    effectOnly: new Set([60, 70, 76, 83]),
    blendMeshes: { 2: 0, 7: 0, 61: 1, 65: 1, 82: 0 },
    lightTypes: {
      7:  { hex: 0xff5a2a, range: 16, dy: 1.8 },
      61: { hex: 0xff8a2b, range: 18, dy: 1.6 },
      65: { hex: 0xff8a2b, range: 18, dy: 1.6 }
    },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'icarus',
    worldNum: 11,
    origin: [14, 12],
    tiles: ['TileGrass01'],
    terrainHidden: true,
    effectOnly: new Set([0, 1, 2, 3, 4, 5]),
    blendMeshes: {},
    lightTypes: {
      8:  { hex: 0x93c5fd, range: 20, dy: 2.5 },
      10: { hex: 0xfde047, range: 20, dy: 2.5 }
    },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  // --- LOUIS S6 UPDATE 43 EXPANSION: 13 AUTHENTIC 1:1 MU SEASON 6 WORLDS ---
  {
    zoneId: 'arena',
    worldNum: 7,
    origin: [62, 115],
    tiles: FULL_TILES.slice(0, 12),
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 15: { hex: 0xffaa44, range: 18, dy: 2.2 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'devilsquare',
    worldNum: 10,
    origin: [137, 95],
    tiles: [
      'TileGrass01','TileGrass02','TileGround01','TileGround01','TileGround03',
      'TileRock01','TileWood01','TileRock01','TileRock02','TileRock03','TileRock04'
    ],
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 3: { hex: 0xff5a22, range: 20, dy: 2.2 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'chaoscastle',
    worldNum: 19,
    origin: [34, 92],
    tiles: FULL_TILES,
    effectOnly: new Set([6, 7, 8, 10, 11, 12]),
    blendMeshes: {},
    lightTypes: { 10: { hex: 0xa855f7, range: 20, dy: 2.4 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'landoftrials',
    worldNum: 32,
    origin: [64, 15],
    tiles: FULL_TILES,
    effectOnly: new Set([1, 3, 42, 44, 45, 53]),
    blendMeshes: {},
    lightTypes: { 20: { hex: 0xff9933, range: 18, dy: 2.2 } },
    windTypes: id => (id >= 0 && id <= 4),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'aida',
    worldNum: 34,
    origin: [85, 11],
    tiles: FULL_TILES,
    effectOnly: new Set([0, 56, 57, 58, 59, 60, 62, 63, 67]),
    blendMeshes: {},
    lightTypes: { 24: { hex: 0x34d399, range: 18, dy: 2.4 } },
    windTypes: id => (id >= 0 && id <= 8),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'crywolf',
    worldNum: 35,
    origin: [234, 42],
    tiles: FULL_TILES,
    effectOnly: new Set([51, 57, 71, 73, 74, 77, 78, 82, 84]),
    blendMeshes: {},
    lightTypes: { 22: { hex: 0xff7b29, range: 20, dy: 2.4 } },
    windTypes: id => (id >= 0 && id <= 6),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'barracks',
    worldNum: 42,
    origin: [30, 80],
    tiles: FULL_TILES.slice(0, 11),
    effectOnly: new Set([1, 2, 3, 85, 88, 89]),
    blendMeshes: {},
    lightTypes: { 14: { hex: 0xf97316, range: 18, dy: 2.0 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'illusiontemple',
    worldNum: 47,
    origin: [103, 132],
    tiles: [
      'TileGrass01','TileGrass02','TileGround01','TileGround02','TileGround03',
      'TileWater01','TileRock01','TileRock01','TileRock02','TileRock03',
      'TileRock04','TileRock05','TileRock06','TileRock07'
    ],
    effectOnly: new Set([70, 71, 72, 73, 74, 75, 76, 77, 78, 79]),
    blendMeshes: {},
    lightTypes: { 12: { hex: 0x38bdf8, range: 20, dy: 2.6 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'swamp',
    worldNum: 57,
    origin: [138, 108],
    tiles: FULL_TILES.slice(0, 11),
    effectOnly: new Set([51, 57, 71, 72, 73, 74, 77, 78, 84]),
    blendMeshes: {},
    lightTypes: { 18: { hex: 0xc084fc, range: 18, dy: 2.2 } },
    windTypes: id => (id >= 0 && id <= 6),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'raklion',
    worldNum: 58,
    origin: [223, 211],
    tiles: FULL_TILES,
    effectOnly: new Set([80]),
    blendMeshes: {},
    lightTypes: { 20: { hex: 0x7dd3fc, range: 18, dy: 2.2 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'vulcanus',
    worldNum: 64,
    origin: [123, 131],
    tiles: FULL_TILES.slice(0, 11),
    effectOnly: new Set([0, 1, 3, 5, 6]),
    blendMeshes: {},
    lightTypes: { 16: { hex: 0xff4d1a, range: 22, dy: 2.0 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'lorenmarket',
    worldNum: 80,
    origin: [127, 145],
    tiles: FULL_TILES,
    effectOnly: new Set([54, 55, 56, 57]),
    blendMeshes: {},
    lightTypes: { 12: { hex: 0xfbbf24, range: 20, dy: 2.6 } },
    windTypes: id => (id >= 0 && id <= 5),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'karutan',
    worldNum: 81,
    origin: [125, 124],
    tiles: FULL_TILES,
    effectOnly: new Set([113, 114, 116, 118]),
    blendMeshes: {},
    lightTypes: { 18: { hex: 0xf59e0b, range: 18, dy: 2.2 } },
    windTypes: id => (id >= 0 && id <= 6),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  // --- LOUIS S6 CLIENT EXPANSION: 11 ADDITIONAL AUTHENTIC 1:1 WORLDS (TOTAL 37) ---
  {
    zoneId: 'kanturu_relics',
    worldNum: 39,
    origin: [71, 105],
    tiles: FULL_TILES.slice(0, 11),
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 24: { hex: 0x38bdf8, range: 18, dy: 2.2 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'kanturu_core',
    worldNum: 40,
    origin: [198, 56],
    tiles: [
      'TileGrass01','TileGrass02','TileGround01','TileGround01','TileGround01',
      'TileGrass01','TileGround01','TileGrass02','TileGround01','TileGrass02',
      'TileGround01','TileGrass01'
    ],
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 20: { hex: 0xc084fc, range: 20, dy: 2.4 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'silentmap',
    worldNum: 41,
    origin: [228, 24],
    tiles: [
      'TileGrass01','TileGrass02','TileGround01','TileGround02','TileGround03',
      'TileWater01','TileRock01','TileRock01','TileRock02','TileRock03',
      'TileRock03','TileRock05','TileRock06','TileRock07'
    ],
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 18: { hex: 0x60a5fa, range: 18, dy: 2.2 } },
    windTypes: id => (id >= 0 && id <= 6),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'refuge',
    worldNum: 43,
    origin: [105, 179],
    tiles: FULL_TILES.slice(0, 11),
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 14: { hex: 0xf97316, range: 20, dy: 2.4 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'raklion_boss',
    worldNum: 59,
    origin: [160, 25],
    tiles: FULL_TILES,
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 10: { hex: 0x38bdf8, range: 22, dy: 2.6 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'santavillage',
    worldNum: 63,
    origin: [217, 29],
    tiles: FULL_TILES,
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 12: { hex: 0xfde047, range: 20, dy: 2.5 } },
    windTypes: id => (id >= 0 && id <= 5),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'duelarena',
    worldNum: 65,
    origin: [101, 69],
    tiles: FULL_TILES.slice(0, 12),
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 10: { hex: 0xff5a22, range: 22, dy: 2.4 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'doppelganger',
    worldNum: 66,
    origin: [196, 29],
    tiles: FULL_TILES,
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 14: { hex: 0x7dd3fc, range: 20, dy: 2.4 } },
    windTypes: id => (id >= 0 && id <= 5),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'imperialguardian',
    worldNum: 70,
    origin: [232, 16],
    tiles: FULL_TILES,
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 22: { hex: 0xf59e0b, range: 20, dy: 2.5 } },
    windTypes: () => false,
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'karutan2',
    worldNum: 82,
    origin: [163, 13],
    tiles: FULL_TILES,
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 18: { hex: 0xf59e0b, range: 18, dy: 2.2 } },
    windTypes: id => (id >= 0 && id <= 6),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  },
  {
    zoneId: 'acheron',
    worldNum: 155,
    origin: [89, 199],
    tiles: FULL_TILES,
    effectOnly: new Set([]),
    blendMeshes: {},
    lightTypes: { 16: { hex: 0xa855f7, range: 22, dy: 2.6 } },
    windTypes: id => (id >= 0 && id <= 6),
    bmdName: id => `Object${String(id + 1).padStart(2, '0')}.bmd`
  }
];

// =========================================================================
// 5. STATIC WORLD OBJECT BMD -> COMPACT INSTANCE-READY GLB
// =========================================================================
const nodeIO = new NodeIO();

async function convertWorldBmdToGlb(folder, bmdFile, outPath, blendMeshIdx = -1, maxTex = 256) {
  const raw = await fetchCaseInsensitive(folder, bmdFile);
  if (!raw) return null;
  let bmd;
  try {
    bmd = parseBmd(raw);
  } catch {
    return null;
  }
  if (!bmd.meshes.length) return null;
  // Auto-skip MU invisible particle/emitter marker boxes (12-triangle helper cubes)
  if (bmd.meshes.length === 1 && bmd.meshes[0].triangles.length <= 12) {
    const tBase = path.basename((bmd.meshes[0].textureName || '').replace(/\\/g, '/')).toLowerCase();
    if (/^(br001|runeword_r|bosbb|angeflo_r|treeange_r|wind_r|mcloud_r)\./.test(tBase)) return null;
  }

  // Compute rest-pose bone world matrices (action 0, key 0) and bake directly into mesh vertices!
  // This gives ZERO skinning overhead and allows 100% GPU InstancedMesh rendering!
  const numBones = Math.max(1, bmd.bones.length);
  const localMats = [];
  const worldMats = new Array(numBones);
  const done = new Array(numBones).fill(false);

  for (let b = 0; b < numBones; b++) {
    const bone = bmd.bones[b];
    let t = [0, 0, 0], q = [0, 0, 0, 1];
    if (bone && !bone.dummy && bone.frames[0] && bone.frames[0].pos.length >= 3) {
      const fr = bone.frames[0];
      t = [fr.pos[0], fr.pos[1], fr.pos[2]];
      q = muEulerToQuat(fr.rot[0], fr.rot[1], fr.rot[2]);
    }
    localMats.push(mat4FromTRS(t, q));
  }
  function getW(b) {
    if (done[b]) return worldMats[b];
    const p = bmd.bones[b]?.parent ?? -1;
    worldMats[b] = (p >= 0 && p < numBones && p !== b) ? mat4Mul(getW(p), localMats[b]) : localMats[b];
    done[b] = true;
    return worldMats[b];
  }
  for (let b = 0; b < numBones; b++) getW(b);

  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('Scene');
  const mesh = doc.createMesh(path.basename(bmdFile, '.bmd'));
  const node = doc.createNode('Obj');
  node.setMesh(mesh);
  scene.addChild(node);

  const texCache = new Map();
  let primCount = 0;

  for (let mIdx = 0; mIdx < bmd.meshes.length; mIdx++) {
    const m = bmd.meshes[mIdx];
    const texBase = path.basename((m.textureName || '').replace(/\\/g, '/'));
    const texLow = texBase.toLowerCase();
    // Skip MU hidden collision/emitter/pose helper meshes!
    if (/^(hide(_m)?|.*_h)\./i.test(texLow)) continue;
    if (!m.triangles.length) continue;

    const isBrightSuffix = /_r\.[^.]+$/i.test(texLow) || /^fire_|streetlight_brightness|flare|spark|light/i.test(texLow);
    const isAdditive = isBrightSuffix || (mIdx === blendMeshIdx);

    const posArr = [];
    const nrmArr = [];
    const uvArr = [];
    const idxArr = [];

    for (const tri of m.triangles) {
      const corners = tri.poly === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
      for (const c of corners) {
        const vi = tri.vIdx[c], ni = tri.nIdx[c], ti = tri.tIdx[c];
        const v = m.vertices[vi] || { node: 0, x: 0, y: 0, z: 0 };
        const n = m.normals[ni] || { node: v.node, x: 0, y: 0, z: 1 };
        const tc = m.texCoords[ti] || { u: 0, v: 0 };
        const wmV = worldMats[Math.max(0, Math.min(numBones - 1, v.node))] || worldMats[0];
        const wmN = worldMats[Math.max(0, Math.min(numBones - 1, n.node))] || wmV;
        const [mx, my, mz] = transformPt(wmV, v.x, v.y, v.z);
        const [nx, ny, nz] = transformDir(wmN, n.x, n.y, n.z);

        // Apply P = RotX(-90°) and 0.01 cm->tiles directly into baked geometry:
        // (mx, my, mz) -> (mx * 0.01, mz * 0.01, -my * 0.01)
        posArr.push(mx * 0.01, mz * 0.01, -my * 0.01);
        nrmArr.push(nx, nz, -ny);
        uvArr.push(tc.u, tc.v);
        idxArr.push(idxArr.length);
      }
    }
    if (!posArr.length) continue;

    const prim = doc.createPrimitive();
    prim.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(posArr)).setBuffer(buffer));
    prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(nrmArr)).setBuffer(buffer));
    prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uvArr)).setBuffer(buffer));
    const use32 = idxArr.length > 65535;
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(use32 ? new Uint32Array(idxArr) : new Uint16Array(idxArr)).setBuffer(buffer));

    const matName = isAdditive ? `${texBase || 'mat'}__MU_ADD__` : (texBase || `mat_${mIdx}`);
    const mat = doc.createMaterial(matName)
      .setRoughnessFactor(0.84)
      .setMetallicFactor(0.05)
      .setDoubleSided(true);

    if (texBase) {
      let tex = texCache.get(texLow);
      if (tex === undefined) {
        const resolved = await resolveTextureCompact(folder, texBase, maxTex);
        if (resolved) {
          tex = {
            gltfTex: doc.createTexture(texBase).setImage(new Uint8Array(resolved.bytes)).setMimeType(resolved.mime),
            hasAlpha: resolved.hasAlpha
          };
        } else {
          tex = null;
        }
        texCache.set(texLow, tex);
      }
      if (tex) {
        mat.setBaseColorTexture(tex.gltfTex);
        if (tex.hasAlpha && !isAdditive) {
          mat.setAlphaMode('MASK').setAlphaCutoff(0.42);
        }
      } else {
        // Untextured helper quad -> skip!
        if (isAdditive) continue;
      }
    }

    prim.setMaterial(mat);
    mesh.addPrimitive(prim);
    primCount++;
  }

  if (primCount === 0) return null;
  await doc.transform(dedup(), prune());
  const glb = await nodeIO.writeBinary(doc);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, glb);
  return { bytes: glb.length, prims: primCount };
}

// =========================================================================
// 6. PROCESS ALL 7 MAPS + 6 AUTHENTIC MU LOOT DROP MODELS
// =========================================================================
async function importMap(cfg) {
  const worldDir = `World${cfg.worldNum}`;
  const objDir = `Object${cfg.worldNum}`;
  const outMapDir = path.join(MAPS_OUT, cfg.zoneId);
  const outModelDir = path.join(MODELS_OUT, `w${cfg.worldNum}`);
  fs.mkdirSync(outMapDir, { recursive: true });
  fs.mkdirSync(outModelDir, { recursive: true });

  console.log(`\n=== Importing ${cfg.zoneId.toUpperCase()} (${worldDir} / ${objDir}) ===`);

  const [heightBuf, mapBuf, attBuf, objBuf, lightBuf] = await Promise.all([
    fetchCaseInsensitive(worldDir, 'TerrainHeight.OZB'),
    fetchCaseInsensitive(worldDir, `EncTerrain${cfg.worldNum}.map`),
    fetchCaseInsensitive(worldDir, `EncTerrain${cfg.worldNum}.att`),
    fetchCaseInsensitive(worldDir, `EncTerrain${cfg.worldNum}.obj`),
    fetchCaseInsensitive(worldDir, 'TerrainLight.jpg').then(b => b || fetchCaseInsensitive(worldDir, 'TerrainLight.OZJ'))
  ]);

  if (!heightBuf || !mapBuf || !attBuf || !objBuf || !lightBuf) {
    throw new Error(`Missing required terrain files in ${worldDir}`);
  }

  const height = parseTerrainHeight(heightBuf);
  const { layer1, layer2, alpha } = parseTerrainMapping(mapBuf);
  const att = parseTerrainAttribute(attBuf);
  const rawObjs = parseTerrainObjects(objBuf);

  // Blood Castle special rule: open entrance bridge (13..15, 15..23), drawbridge moat (13..15, 70..75),
  // and sanctum doorway behind Crystal Gate (13..15, 76..90) so players can fight across the full bridge!
  if (cfg.zoneId === 'bloodcastle') {
    for (let y = 15; y <= 23; y++) {
      for (let x = 13; x <= 15; x++) att[y * 256 + x] &= ~(0x04 | 0x08);
    }
    for (let y = 70; y <= 90; y++) {
      for (let x = 13; x <= 15; x++) att[y * 256 + x] &= ~(0x04 | 0x08);
    }
  }

  // Save compact 320 KB terrain.bin: [height, layer1, layer2, alpha, att]
  const terrainBin = Buffer.alloc(5 * TERRAIN_SIZE * TERRAIN_SIZE);
  terrainBin.set(height, 0);
  terrainBin.set(layer1, 65536);
  terrainBin.set(layer2, 65536 * 2);
  terrainBin.set(alpha,  65536 * 3);
  terrainBin.set(att,    65536 * 4);
  fs.writeFileSync(path.join(outMapDir, 'terrain.bin'), terrainBin);

  // Save TerrainLight.jpg (256x256 JPEG) + extract raw RGB for object lighting tint!
  const lightJpgRaw = (lightBuf.length > 26 && lightBuf[24] === 0xFF && lightBuf[25] === 0xD8)
    ? lightBuf.subarray(24)
    : ((lightBuf[0] === 0xFF && lightBuf[1] === 0xD8) ? lightBuf : lightBuf.subarray(24));
  const lightJpg = await sharp(lightJpgRaw).resize(256, 256).jpeg({ quality: 88 }).toBuffer();
  fs.writeFileSync(path.join(outMapDir, 'light.jpg'), lightJpg);

  // Pack all terrain tiles into a single 256 x (256 * N) vertical JPEG strip for WebGL2 DataArrayTexture!
  const tileComposites = [];
  const tileScales = [];
  const tilePx = 256;
  for (let i = 0; i < cfg.tiles.length; i++) {
    const tName = cfg.tiles[i];
    let tBuf = await fetchCaseInsensitive(worldDir, `${tName}.jpg`);
    if (!tBuf) {
      const ozj = await fetchCaseInsensitive(worldDir, `${tName}.ozj`);
      if (ozj && ozj.length > 24) tBuf = ozj.subarray(24);
    }
    if (!tBuf) {
      // Fallback solid neutral tile
      const blank = await sharp({ create: { width: tilePx, height: tilePx, channels: 3, background: { r: 64, g: 72, b: 64 } } }).png().toBuffer();
      tileComposites.push({ input: blank, top: i * tilePx, left: 0 });
      tileScales.push(64);
      continue;
    }
    const meta = await sharp(tBuf).metadata();
    const origH = meta.height || 256;
    tileScales.push(origH === 256 ? 64 : origH);
    const resized = await sharp(tBuf).resize(tilePx, tilePx).toBuffer();
    tileComposites.push({ input: resized, top: i * tilePx, left: 0 });
  }
  const atlasBuf = await sharp({
    create: { width: tilePx, height: tilePx * cfg.tiles.length, channels: 3, background: { r: 0, g: 0, b: 0 } }
  }).composite(tileComposites).jpeg({ quality: 86 }).toBuffer();
  fs.writeFileSync(path.join(outMapDir, 'tiles_atlas.jpg'), atlasBuf);

  // Sanity check origin tile
  const [ox, oy] = cfg.origin;
  const spIdx = oy * 256 + ox;
  let safeCount = 0, walkCount = 0;
  for (let i = 0; i < 65536; i++) {
    if ((att[i] & 0x01) !== 0) safeCount++;
    if ((att[i] & (0x04 | 0x08)) === 0) walkCount++;
  }
  console.log(`  Spawn (${ox},${oy}): h=${(height[spIdx] * 0.015 * TILE_SCALE).toFixed(2)}m, att=0x${att[spIdx].toString(16)}, walkableTiles=${walkCount}, safeTiles=${safeCount}`);

  // Group object instances by typeId & extract warm light emitters
  const byType = new Map();
  const lights = [];
  for (const o of rawObjs) {
    // Convert MU cm -> Three.js world space centered at origin (ox, oy):
    // X = (mx/100 - ox) * S, Y = (mz/100) * S, Z = -(my/100 - oy) * S
    const wx = +(((o.x / 100) - ox) * TILE_SCALE).toFixed(2);
    const wy = +((o.z / 100) * TILE_SCALE).toFixed(2);
    const wz = +(-((o.y / 100) - oy) * TILE_SCALE).toFixed(2);

    const lt = cfg.lightTypes[o.id];
    if (lt) {
      lights.push([wx, +(wy + lt.dy).toFixed(2), wz, lt.hex, lt.range]);
    }
    if (cfg.effectOnly.has(o.id)) continue;

    let arr = byType.get(o.id);
    if (!arr) { arr = []; byType.set(o.id, arr); }
    arr.push(
      wx, wy, wz,
      +(o.rx * Math.PI / 180).toFixed(4),
      +(o.ry * Math.PI / 180).toFixed(4),
      +(o.rz * Math.PI / 180).toFixed(4),
      +(o.sc * TILE_SCALE).toFixed(4)
    );
  }

  // Convert every referenced BMD to optimized static GLB
  const typesMeta = {};
  const instancesOut = {};
  let totalGlbBytes = 0;
  let convertedCount = 0;
  let totalInstCount = 0;

  // Clean stale effectOnly emitter-box GLBs if previously exported
  for (const effId of cfg.effectOnly) {
    const stale = path.join(outModelDir, `obj_${effId}.glb`);
    if (fs.existsSync(stale)) fs.unlinkSync(stale);
  }

  const sortedIds = Array.from(byType.keys()).sort((a, b) => a - b);
  for (const id of sortedIds) {
    const bmdFile = cfg.bmdName(id);
    if (!bmdFile) continue;
    const outPath = path.join(outModelDir, `obj_${id}.glb`);
    const blendIdx = cfg.blendMeshes[id] ?? -1;
    const res = await convertWorldBmdToGlb(objDir, bmdFile, outPath, blendIdx, 256);
    if (!res) continue;

    const inst = byType.get(id);
    const cnt = inst.length / 7;
    typesMeta[id] = {
      url: `assets/models/mu/w${cfg.worldNum}/obj_${id}.glb`,
      count: cnt,
      wind: cfg.windTypes(id) ? 1 : 0
    };
    instancesOut[id] = inst;
    totalGlbBytes += res.bytes;
    convertedCount++;
    totalInstCount += cnt;
  }

  const objectsJson = {
    zoneId: cfg.zoneId,
    worldNum: cfg.worldNum,
    origin: cfg.origin,
    tileScale: TILE_SCALE,
    tileCount: cfg.tiles.length,
    tileScales,
    waterLayer: 5,
    terrainHidden: !!cfg.terrainHidden,
    types: typesMeta,
    instances: instancesOut,
    lights
  };
  const jsonStr = JSON.stringify(objectsJson);
  fs.writeFileSync(path.join(outMapDir, 'objects.json'), jsonStr);

  console.log(`  Converted ${convertedCount}/${sortedIds.length} object types (${totalInstCount} instances, ${lights.length} lights)`);
  console.log(`  Footprint: GLBs=${(totalGlbBytes/1024/1024).toFixed(2)} MB, atlas=${(atlasBuf.length/1024).toFixed(0)} KB, objects.json=${(jsonStr.length/1024).toFixed(0)} KB`);
  return { totalGlbBytes, convertedCount, totalInstCount };
}

async function importDropModels() {
  console.log('\n=== Importing Authentic MU 3D Loot Drop Models ===');
  const drops = [
    { out: 'drop_bless.glb', file: 'Jewel01.bmd' },
    { out: 'drop_soul.glb',  file: 'Jewel02.bmd' },
    { out: 'drop_life.glb',  file: 'Jewel03.bmd' },
    { out: 'drop_chaos.glb', file: 'Gem01.bmd' },
    { out: 'drop_zen.glb',   file: 'Gold01.bmd' },
    { out: 'drop_box.glb',   file: 'MagicBox01.bmd' }
  ];
  for (const d of drops) {
    const res = await convertWorldBmdToGlb('Item', d.file, path.join(MODELS_OUT, d.out), -1, 128);
    console.log(`  ${d.out} (${d.file}): ${res ? (res.bytes / 1024).toFixed(1) + ' KB' : 'SKIPPED'}`);
  }
}

async function main() {
  const onlyZone = process.argv[2] || null;
  let grandTotal = 0;
  for (const cfg of MAP_CONFIGS) {
    if (onlyZone && cfg.zoneId !== onlyZone) continue;
    const r = await importMap(cfg);
    grandTotal += r.totalGlbBytes;
  }
  if (!onlyZone) await importDropModels();
  console.log(`\nALL DONE! Total world object GLBs: ${(grandTotal / 1024 / 1024).toFixed(2)} MB`);
}

main().catch(err => { console.error(err); process.exit(1); });
