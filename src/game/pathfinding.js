// Shared Obstacle Collision & Fast Grid A* Pathfinding (used by both Node.js Server WorldSim and Browser Client)
// Inspired by tech-leads-club/nj-mmo authoritative terrain-aware navigation.

export const ZONE_OBSTACLES = {
  lorencia: [
    { x: 0, z: -6.5, r: 3.9 },     // Royal Marble Fountain
    { x: -6.8, z: -18, r: 3.1 },   // Castle Gatehouse Left Tower
    { x: 6.8, z: -18, r: 3.1 },    // Castle Gatehouse Right Tower
    { x: -11, z: 3, r: 3.6 },      // Chaos Machine Arcane Forge
    { x: 11, z: 3, r: 3.4 }        // Auction House Pavilion
  ],
  noria: [
    { x: 0, z: -10, r: 3.1 }, // Elven Moonwell Shrine
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return { x: Math.cos(a) * 16, z: Math.sin(a) * 16, r: 1.25 };
    })
  ],
  devias: [
    { x: -7.0, z: -15, r: 2.7 },
    { x: 7.0, z: -15, r: 2.7 },
    { x: 0, z: -53, r: 2.9 } // Devias 2 Frozen Watchtower Outpost
  ],
  bloodcastle: [
    // Archway buttresses along the blood bridge
    ...([38, 18, -2, -22, -42].flatMap(az => [
      { x: -9.5, z: az, r: 1.7 },
      { x: 9.5, z: az, r: 1.7 }
    ]))
  ],
  kalima: [
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return { x: Math.cos(a) * 28, z: -10 + Math.sin(a) * 28, r: 2.0 };
    })
  ],
  kanturu: [
    ...Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return { x: Math.cos(a) * 36, z: -10 + Math.sin(a) * 36, r: 2.0 };
    })
  ],
  loren_pvp: [
    { x: -24, z: 16, r: 2.9 },
    { x: 24, z: 16, r: 2.9 },
    { x: -24, z: -22, r: 2.9 },
    { x: 24, z: -22, r: 2.9 }
  ]
};

export function resolveObstacleCollision(zoneId, x, z, radius = 0.75) {
  let nx = x, nz = z;

  // Keep entities safely on the Blood Castle elevated bridge
  if (zoneId === 'bloodcastle') {
    const maxW = (nz > 46 || nz < -34) ? 16 : 8.5 - radius;
    if (nx > maxW) nx = maxW;
    if (nx < -maxW) nx = -maxW;
  }

  const obs = ZONE_OBSTACLES[zoneId];
  if (!obs) return { x: nx, z: nz };

  for (const o of obs) {
    const dx = nx - o.x;
    const dz = nz - o.z;
    const minDist = o.r + radius;
    const d2 = dx * dx + dz * dz;
    if (d2 < minDist * minDist) {
      if (d2 < 1e-6) {
        nx = o.x + minDist;
      } else {
        const d = Math.sqrt(d2);
        nx = o.x + (dx / d) * minDist;
        nz = o.z + (dz / d) * minDist;
      }
    }
  }
  return { x: nx, z: nz };
}

function isBlockedCell(zoneId, gx, gz, cellSize) {
  const wx = gx * cellSize;
  const wz = gz * cellSize;
  if (zoneId === 'bloodcastle' && Math.abs(wx) > 8.2 && wz <= 46 && wz >= -34) return true;
  const obs = ZONE_OBSTACLES[zoneId];
  if (!obs) return false;
  for (const o of obs) {
    const pad = o.r + 0.85;
    const dx = wx - o.x, dz = wz - o.z;
    if (dx * dx + dz * dz < pad * pad) return true;
  }
  return false;
}

function hasDirectLine(zoneId, sx, sz, tx, tz) {
  const obs = ZONE_OBSTACLES[zoneId];
  if (!obs || obs.length === 0) return true;
  const dx = tx - sx, dz = tz - sz;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1.0) return true;
  for (const o of obs) {
    const t = Math.max(0, Math.min(1, ((o.x - sx) * dx + (o.z - sz) * dz) / len2));
    const px = sx + dx * t, pz = sz + dz * t;
    const pad = o.r + 0.7;
    const ex = px - o.x, ez = pz - o.z;
    if (ex * ex + ez * ez < pad * pad) return false;
  }
  return true;
}

const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414]
];

// Fast bounded A* returning the next world-space waypoint (falls back cleanly to straight line when clear!)
export function findNextWaypoint(zoneId, sx, sz, tx, tz) {
  if (hasDirectLine(zoneId, sx, sz, tx, tz)) return { x: tx, z: tz };

  const cell = 2.0;
  const sgx = Math.round(sx / cell), sgz = Math.round(sz / cell);
  const tgx = Math.round(tx / cell), tgz = Math.round(tz / cell);
  if (sgx === tgx && sgz === tgz) return { x: tx, z: tz };

  const key = (x, z) => `${x},${z}`;
  const startK = key(sgx, sgz);
  const open = [{ x: sgx, z: sgz, g: 0, f: Math.hypot(tgx - sgx, tgz - sgz) }];
  const gScore = new Map([[startK, 0]]);
  const cameFrom = new Map();
  const closed = new Set();

  let bestNode = open[0];
  let bestH = bestNode.f;
  let steps = 0;

  while (open.length > 0 && steps++ < 140) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].f < open[bestIdx].f) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const ck = key(cur.x, cur.z);
    if (closed.has(ck)) continue;
    closed.add(ck);

    const hCur = Math.hypot(tgx - cur.x, tgz - cur.z);
    if (hCur < bestH) { bestH = hCur; bestNode = cur; }
    if (cur.x === tgx && cur.z === tgz) { bestNode = cur; break; }

    for (const [dx, dz, cost] of DIRS) {
      const nx = cur.x + dx, nz = cur.z + dz;
      const nk = key(nx, nz);
      if (closed.has(nk)) continue;
      if ((nx !== tgx || nz !== tgz) && isBlockedCell(zoneId, nx, nz, cell)) continue;
      const ng = cur.g + cost;
      if (ng < (gScore.get(nk) ?? Infinity)) {
        gScore.set(nk, ng);
        cameFrom.set(nk, cur);
        open.push({ x: nx, z: nz, g: ng, f: ng + Math.hypot(tgx - nx, tgz - nz) });
      }
    }
  }

  // Walk back to the first step after start
  let node = bestNode;
  let prev = cameFrom.get(key(node.x, node.z));
  while (prev && (prev.x !== sgx || prev.z !== sgz)) {
    node = prev;
    prev = cameFrom.get(key(node.x, node.z));
  }
  return { x: node.x * cell, z: node.z * cell };
}
