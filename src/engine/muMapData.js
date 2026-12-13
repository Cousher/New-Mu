// Shared Real 1:1 MU Online Season 6 Terrain Data (Heightmap + Splatmap + Walkability/SafeZone Attributes)
// Works seamlessly in both Browser (async fetch) and Node.js Server (sync fs read).

export const MU_BASE_TILE_SCALE = 1.3; // Baked coordinate scale inside assets/maps/*/objects.json
export const MU_TILE_SCALE = 2.1;      // Realistic +61.5% world & building scale vs ~1.88m humanoid heroes
export const MU_WORLD_SCALE_RATIO = MU_TILE_SCALE / MU_BASE_TILE_SCALE;
export const MU_TERRAIN_SIZE = 256;
export const MU_HEIGHT_SCALE = 0.015 * MU_TILE_SCALE; // OZB byte * 1.5cm / 100cm * TILE_SCALE

export const MU_TW_SAFEZONE = 0x01;
export const MU_TW_NOMOVE   = 0x04;
export const MU_TW_NOGROUND = 0x08;
export const MU_TW_WATER    = 0x10;

// Authentic MU Season 6 map spawn tile origins (from Louis Update 43 Move/Gate.txt & OpenMU)
export const MU_MAP_ORIGINS = {
  lorencia:       [135, 131],
  elbeland:       [61, 201],
  dungeon:        [232, 126],
  noria:          [174, 123],
  devias:         [219, 24],
  losttower:      [208, 81],
  atlans:         [20, 20],
  tarkan:         [200, 58],
  icarus:         [14, 12],
  bloodcastle:    [14, 12],
  kalima:         [13, 19],
  loren_pvp:      [95, 38],
  kanturu:        [20, 218],
  // Louis S6 Update 43 expansion (13 authentic maps)
  arena:          [62, 115],
  devilsquare:    [137, 95],
  chaoscastle:    [34, 92],
  landoftrials:   [64, 15],
  aida:           [85, 11],
  crywolf:        [234, 42],
  barracks:       [30, 80],
  illusiontemple: [103, 132],
  swamp:          [138, 108],
  raklion:        [223, 211],
  vulcanus:         [123, 131],
  lorenmarket:      [127, 145],
  karutan:          [125, 124],
  // Louis S6 Client expansion (11 additional authentic worlds -> 37 total)
  kanturu_relics:   [71, 105],
  kanturu_core:     [198, 56],
  silentmap:        [228, 24],
  refuge:           [105, 179],
  raklion_boss:     [160, 25],
  santavillage:     [217, 29],
  duelarena:        [101, 69],
  doppelganger:     [196, 29],
  imperialguardian: [232, 16],
  karutan2:         [163, 13],
  acheron:          [89, 199]
};

const terrainCache = new Map();     // zoneId -> { height, layer1, layer2, alpha, att, raw }
const terrainPromises = new Map();  // zoneId -> Promise
const readyListeners = new Set();

export function onMuTerrainReady(fn) {
  readyListeners.add(fn);
  return () => readyListeners.delete(fn);
}

export function muTileToWorld(zoneId, tx, ty) {
  const [ox, oy] = MU_MAP_ORIGINS[zoneId] || [128, 128];
  return {
    x: (tx - ox) * MU_TILE_SCALE,
    z: -(ty - oy) * MU_TILE_SCALE
  };
}

export function worldToMuTile(zoneId, wx, wz) {
  const [ox, oy] = MU_MAP_ORIGINS[zoneId] || [128, 128];
  return {
    tx: wx / MU_TILE_SCALE + ox,
    ty: -wz / MU_TILE_SCALE + oy
  };
}

function unpackTerrainBuffer(buf) {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const n = MU_TERRAIN_SIZE * MU_TERRAIN_SIZE;
  if (bytes.byteLength < n * 5) return null;
  return {
    height: bytes.subarray(0, n),
    layer1: bytes.subarray(n, n * 2),
    layer2: bytes.subarray(n * 2, n * 3),
    alpha:  bytes.subarray(n * 3, n * 4),
    att:    bytes.subarray(n * 4, n * 5),
    raw:    bytes
  };
}

export function getMuTerrainSync(zoneId) {
  return terrainCache.get(zoneId) || null;
}

function getBasePath() {
  if (typeof location === 'undefined') return '';
  return (location.pathname.endsWith('/')
    ? location.pathname
    : location.pathname.replace(/\/[^/]*$/, '/')).replace(/\/dist\/$/, '/');
}

export async function loadMuTerrain(zoneId) {
  if (terrainCache.has(zoneId)) return terrainCache.get(zoneId);
  if (terrainPromises.has(zoneId)) return terrainPromises.get(zoneId);

  const p = (async () => {
    try {
      const url = `${getBasePath()}assets/maps/${zoneId}/terrain.bin`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const ab = await res.arrayBuffer();
      const parsed = unpackTerrainBuffer(ab);
      if (parsed) {
        terrainCache.set(zoneId, parsed);
        for (const fn of readyListeners) {
          try { fn(zoneId, parsed); } catch {}
        }
      }
      return parsed;
    } catch {
      return null;
    } finally {
      terrainPromises.delete(zoneId);
    }
  })();

  terrainPromises.set(zoneId, p);
  return p;
}

// Register a pre-loaded terrain.bin Uint8Array (used by Node.js server startup)
export function registerMuTerrainBuffer(zoneId, bytes) {
  const parsed = unpackTerrainBuffer(bytes);
  if (parsed) terrainCache.set(zoneId, parsed);
  return parsed;
}

export function getMuTerrainHeight(zoneId, wx, wz) {
  const data = terrainCache.get(zoneId);
  if (!data) return null;
  const { tx, ty } = worldToMuTile(zoneId, wx, wz);
  const cx = Math.max(0, Math.min(254.999, tx));
  const cy = Math.max(0, Math.min(254.999, ty));
  const x0 = cx | 0;
  const y0 = cy | 0;
  const fx = cx - x0;
  const fy = cy - y0;
  const h = data.height;
  const row0 = y0 * 256;
  const row1 = (y0 + 1) * 256;
  const h00 = h[row0 + x0];
  const h10 = h[row0 + x0 + 1];
  const h01 = h[row1 + x0];
  const h11 = h[row1 + x0 + 1];
  const top = h00 + (h10 - h00) * fx;
  const bot = h01 + (h11 - h01) * fx;
  return (top + (bot - top) * fy) * MU_HEIGHT_SCALE;
}

export function getMuTerrainFlags(zoneId, wx, wz) {
  const data = terrainCache.get(zoneId);
  if (!data) return 0;
  const { tx, ty } = worldToMuTile(zoneId, wx, wz);
  const ix = Math.floor(tx);
  const iy = Math.floor(ty);
  if (ix < 1 || ix >= 255 || iy < 1 || iy >= 255) return MU_TW_NOMOVE | MU_TW_NOGROUND;
  return data.att[iy * 256 + ix];
}

export function isMuWalkableTile(data, ix, iy, avoidSafe = false) {
  if (!data || ix < 2 || ix >= 254 || iy < 2 || iy >= 254) return false;
  const fl = data.att[iy * 256 + ix];
  if ((fl & (MU_TW_NOMOVE | MU_TW_NOGROUND)) !== 0) return false;
  if (avoidSafe && (fl & MU_TW_SAFEZONE) !== 0) return false;
  return true;
}

export function isMuWalkable(zoneId, wx, wz) {
  const data = terrainCache.get(zoneId);
  if (!data) return true;
  const { tx, ty } = worldToMuTile(zoneId, wx, wz);
  return isMuWalkableTile(data, Math.floor(tx), Math.floor(ty), false);
}

export function isMuSafeZone(zoneId, wx, wz) {
  if (zoneId === 'chaoscastle' || zoneId === 'devilsquare') return false;
  const data = terrainCache.get(zoneId);
  if (!data) return false;
  const { tx, ty } = worldToMuTile(zoneId, wx, wz);
  const ix = Math.floor(tx), iy = Math.floor(ty);
  if (ix < 0 || ix >= 256 || iy < 0 || iy >= 256) return false;
  return (data.att[iy * 256 + ix] & MU_TW_SAFEZONE) !== 0;
}

// Snap any world coordinate to the nearest genuine walkable MU tile (optionally outside safe zones!)
export function findNearestMuWalkable(zoneId, wx, wz, { avoidSafe = false, maxRadiusTiles = 22 } = {}) {
  const data = terrainCache.get(zoneId);
  if (!data) return { x: wx, z: wz };
  const { tx, ty } = worldToMuTile(zoneId, wx, wz);
  const sx = Math.max(2, Math.min(253, Math.floor(tx)));
  const sy = Math.max(2, Math.min(253, Math.floor(ty)));

  if (isMuWalkableTile(data, sx, sy, avoidSafe)) {
    return { x: wx, z: wz };
  }

  for (let r = 1; r <= maxRadiusTiles; r++) {
    let bestX = -1, bestY = -1, bestD2 = Infinity;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const ix = sx + dx, iy = sy + dy;
        if (!isMuWalkableTile(data, ix, iy, avoidSafe)) continue;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; bestX = ix; bestY = iy; }
      }
    }
    if (bestX >= 0) {
      return muTileToWorld(zoneId, bestX + 0.5, bestY + 0.5);
    }
  }
  return { x: wx, z: wz };
}
