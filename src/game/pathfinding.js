// Shared Real 1:1 MU EncTerrain*.att Walkability Collision & Grid A* Pathfinding
// Used by both Node.js Authoritative Server (WorldSim) and Browser Client!
import {
  MU_TILE_SCALE,
  getMuTerrainSync,
  isMuWalkableTile,
  worldToMuTile,
  muTileToWorld,
  findNearestMuWalkable
} from '../engine/muMapData.js';

export const ZONE_OBSTACLES = {};

function canStandMu(data, zoneId, wx, wz, pad) {
  const check = (x, z) => {
    const { tx, ty } = worldToMuTile(zoneId, x, z);
    return isMuWalkableTile(data, Math.floor(tx), Math.floor(ty), false);
  };
  if (!check(wx, wz)) return false;
  if (pad > 0.05) {
    if (!check(wx + pad, wz)) return false;
    if (!check(wx - pad, wz)) return false;
    if (!check(wx, wz + pad)) return false;
    if (!check(wx, wz - pad)) return false;
  }
  return true;
}

export function resolveObstacleCollision(zoneId, x, z, radius = 0.65, prevX = null, prevZ = null) {
  const data = getMuTerrainSync(zoneId);
  if (!data) return { x, z };

  // Keep player/mob collision footprint sleek enough to glide comfortably through Lorencia Bar doorways & Blood Castle bridge!
  const pad = Math.min(0.58, Math.max(0.22, radius * 0.55));
  if (canStandMu(data, zoneId, x, z, pad)) {
    return { x, z };
  }

  // Smooth axis-separated wall sliding when moving from a previous valid position
  if (prevX !== null && prevZ !== null) {
    if (canStandMu(data, zoneId, x, prevZ, pad)) return { x, z: prevZ };
    if (canStandMu(data, zoneId, prevX, z, pad)) return { x: prevX, z };
    if (canStandMu(data, zoneId, prevX, prevZ, pad * 0.5)) return { x: prevX, z: prevZ };
  }

  // Fallback: snap cleanly to the nearest walkable MU tile
  return findNearestMuWalkable(zoneId, x, z, { avoidSafe: false, maxRadiusTiles: 18 });
}

function hasDirectLineMu(data, zoneId, sx, sz, tx, tz) {
  const dx = tx - sx, dz = tz - sz;
  const dist = Math.hypot(dx, dz);
  if (dist < MU_TILE_SCALE * 0.6) return true;
  const steps = Math.min(64, Math.ceil(dist / (MU_TILE_SCALE * 0.55)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const { tx: mx, ty: my } = worldToMuTile(zoneId, sx + dx * t, sz + dz * t);
    if (!isMuWalkableTile(data, Math.floor(mx), Math.floor(my), false)) return false;
  }
  return true;
}

const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
];

// Fast bounded A* directly on MU Online's 256x256 EncTerrain*.att tile grid!
export function findNextWaypoint(zoneId, sx, sz, tx, tz) {
  const data = getMuTerrainSync(zoneId);
  if (!data) return { x: tx, z: tz };
  if (hasDirectLineMu(data, zoneId, sx, sz, tx, tz)) return { x: tx, z: tz };

  const st = worldToMuTile(zoneId, sx, sz);
  const ed = worldToMuTile(zoneId, tx, tz);
  const sgx = Math.floor(st.tx), sgy = Math.floor(st.ty);
  const tgx = Math.floor(ed.tx), tgy = Math.floor(ed.ty);
  if (sgx === tgx && sgy === tgy) return { x: tx, z: tz };

  const key = (x, y) => (y << 8) | x;
  const startK = key(sgx, sgy);
  const open = [{ x: sgx, y: sgy, g: 0, f: Math.hypot(tgx - sgx, tgy - sgy) }];
  const gScore = new Map([[startK, 0]]);
  const cameFrom = new Map();
  const closed = new Set();

  let bestNode = open[0];
  let bestH = bestNode.f;
  let steps = 0;

  while (open.length > 0 && steps++ < 180) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const ck = key(cur.x, cur.y);
    if (closed.has(ck)) continue;
    closed.add(ck);

    const hCur = Math.hypot(tgx - cur.x, tgy - cur.y);
    if (hCur < bestH) { bestH = hCur; bestNode = cur; }
    if (cur.x === tgx && cur.y === tgy) { bestNode = cur; break; }

    for (const [dx, dy, cost] of DIRS) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 2 || nx >= 254 || ny < 2 || ny >= 254) continue;
      const nk = key(nx, ny);
      if (closed.has(nk)) continue;
      if ((nx !== tgx || ny !== tgy) && !isMuWalkableTile(data, nx, ny, false)) continue;
      // Avoid diagonal corner-cutting through walls
      if (dx !== 0 && dy !== 0) {
        if (!isMuWalkableTile(data, cur.x + dx, cur.y, false) || !isMuWalkableTile(data, cur.x, cur.y + dy, false)) continue;
      }
      const ng = cur.g + cost;
      if (ng < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, ng);
        cameFrom.set(nk, cur);
        open.push({ x: nx, y: ny, g: ng, f: ng + Math.hypot(tgx - nx, tgy - ny) });
      }
    }
  }

  let node = bestNode;
  let prev = cameFrom.get(key(node.x, node.y));
  while (prev && (prev.x !== sgx || prev.y !== sgy)) {
    node = prev;
    prev = cameFrom.get(key(node.x, node.y));
  }
  return muTileToWorld(zoneId, node.x + 0.5, node.y + 0.5);
}

export { MU_TILE_SCALE };
