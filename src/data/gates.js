// Authentic MU Online Season 6 (Louis Update 43) Physical Gates (Gate.txt) & Multi-Floor Warps (Move.txt)
// Pure shared module (Zero DOM / Zero Three.js) used by World Data, Client Walk-Through Portals, World Map & Authoritative Server.
import { muTileToWorld } from '../engine/muMapData.js';

function makeGate({
  gateId,
  targetGateId,
  zoneId,
  target,
  srcTile,
  dstTile,
  label,
  destLabel = '',
  color = '#38bdf8',
  minLv = 0
}) {
  const srcW = muTileToWorld(zoneId, srcTile[0], srcTile[1]);
  const dstW = muTileToWorld(target, dstTile[0], dstTile[1]);
  return {
    id: `gate_${gateId}`,
    gateId,
    targetGateId,
    zoneId,
    target,
    sameMap: zoneId === target,
    walkThrough: true,
    isLouisGate: true,
    label,
    destLabel: destLabel || label,
    srcTile,
    dstTile,
    x: +srcW.x.toFixed(1),
    z: +srcW.z.toFixed(1),
    destX: +dstW.x.toFixed(1),
    destZ: +dstW.z.toFixed(1),
    color,
    minLv
  };
}

function makeWarp({ id, zoneId, gateId, label, shortLabel, tile, minLv = 1 }) {
  const w = muTileToWorld(zoneId, tile[0], tile[1]);
  return {
    id,
    zoneId,
    gateId,
    label,
    shortLabel: shortLabel || label,
    tile,
    x: +w.x.toFixed(1),
    z: +w.z.toFixed(1),
    minLv
  };
}

// All authentic Flag=1 -> Flag=2 physical doorways & floor teleporters from Louis S6 Update 43 Move/Gate.txt
// (Entrance & landing tiles verified walkable against each zone's real TerrainATT / terrain.bin.)
export const LOUIS_PHYSICAL_GATES = [
  // ── Lorencia (Map 0) Continental Border Gates ──────────────────────────────
  makeGate({ gateId: 1,   targetGateId: 2,   zoneId: 'lorencia', target: 'dungeon',   srcTile: [122, 233], dstTile: [109, 247], label: 'Entrada a Dungeon (Piso 1)', destLabel: 'Dungeon — Piso 1', color: '#fb7185', minLv: 10 }),
  makeGate({ gateId: 18,  targetGateId: 19,  zoneId: 'lorencia', target: 'devias',    srcTile: [6, 40],    dstTile: [243, 36],  label: 'Paso Norte a Devias',        destLabel: 'Ciudadela de Devias', color: '#60a5fa', minLv: 15 }),
  makeGate({ gateId: 23,  targetGateId: 24,  zoneId: 'lorencia', target: 'noria',     srcTile: [215, 247], dstTile: [152, 6],   label: 'Puente Este hacia Noria',    destLabel: 'Bosque de Noria', color: '#4ade80', minLv: 10 }),
  makeGate({ gateId: 102, targetGateId: 103, zoneId: 'lorencia', target: 'loren_pvp', srcTile: [240, 15],  dstTile: [30, 40],   label: 'Puerta al Valle de Loren',   destLabel: 'Valle de Loren (Castle Siege)', color: '#f87171', minLv: 10 }),

  // ── Dungeon (Map 1) — 3 Pisos Conectados en Un Solo Mapa + Salida a Lorencia ──
  makeGate({ gateId: 3,  targetGateId: 4,  zoneId: 'dungeon', target: 'lorencia', srcTile: [109, 248], dstTile: [122, 231], label: 'Subir a Lorencia',                 destLabel: 'Lorencia — Salida Norte', color: '#f5b041', minLv: 0 }),
  makeGate({ gateId: 5,  targetGateId: 6,  zoneId: 'dungeon', target: 'dungeon',  srcTile: [239, 150], dstTile: [233, 127], label: 'Descender a Dungeon 2',            destLabel: 'Dungeon — Piso 2', color: '#fb7185', minLv: 10 }),
  makeGate({ gateId: 7,  targetGateId: 8,  zoneId: 'dungeon', target: 'dungeon',  srcTile: [233, 128], dstTile: [241, 150], label: 'Subir a Dungeon 1',                destLabel: 'Dungeon — Piso 1', color: '#fda4af', minLv: 10 }),
  makeGate({ gateId: 9,  targetGateId: 10, zoneId: 'dungeon', target: 'dungeon',  srcTile: [2, 18],    dstTile: [4, 85],    label: 'Descender a Dungeon 3',            destLabel: 'Dungeon — Piso 3', color: '#e11d48', minLv: 12 }),
  makeGate({ gateId: 11, targetGateId: 12, zoneId: 'dungeon', target: 'dungeon',  srcTile: [2, 85],    dstTile: [5, 17],    label: 'Subir a Dungeon 2',                destLabel: 'Dungeon — Piso 2', color: '#fda4af', minLv: 12 }),
  makeGate({ gateId: 13, targetGateId: 14, zoneId: 'dungeon', target: 'dungeon',  srcTile: [6, 34],    dstTile: [30, 126],  label: 'Pasadizo a Dungeon 3 (Cripta)',    destLabel: 'Dungeon — Piso 3 (Cripta)', color: '#f43f5e', minLv: 12 }),
  makeGate({ gateId: 15, targetGateId: 16, zoneId: 'dungeon', target: 'dungeon',  srcTile: [30, 127],  dstTile: [6, 33],    label: 'Regresar a Dungeon 2 (Pasadizo)',  destLabel: 'Dungeon — Piso 2 (Pasadizo)', color: '#fda4af', minLv: 12 }),

  // ── Devias (Map 2) Continental Border Gates ────────────────────────────────
  makeGate({ gateId: 20,  targetGateId: 21,  zoneId: 'devias', target: 'lorencia',  srcTile: [245, 36],  dstTile: [8, 40],    label: 'Regresar a Lorencia',         destLabel: 'Lorencia — Paso Oeste', color: '#f5b041', minLv: 0 }),
  makeGate({ gateId: 28,  targetGateId: 29,  zoneId: 'devias', target: 'losttower', srcTile: [3, 249],   dstTile: [164, 3],   label: 'Entrada a Lost Tower (Piso 1)', destLabel: 'Lost Tower — Piso 1', color: '#f97316', minLv: 20 }),
  makeGate({ gateId: 259, targetGateId: 260, zoneId: 'devias', target: 'elbeland',  srcTile: [163, 245], dstTile: [27, 30],   label: 'Sendero hacia Elbeland',      destLabel: 'Elbeland', color: '#c084fc', minLv: 10 }),
  makeGate({ gateId: 286, targetGateId: 287, zoneId: 'devias', target: 'raklion',   srcTile: [53, 92],   dstTile: [224, 212], label: 'Grieta Glacial a Raklion',    destLabel: 'Glaciar de Raklion', color: '#38bdf8', minLv: 48 }),

  // ── Noria (Map 3) Continental Border Gates ─────────────────────────────────
  makeGate({ gateId: 25,  targetGateId: 26,  zoneId: 'noria', target: 'lorencia', srcTile: [152, 4],   dstTile: [215, 245], label: 'Puente Oeste hacia Lorencia', destLabel: 'Lorencia — Puente Este', color: '#f5b041', minLv: 0 }),
  makeGate({ gateId: 45,  targetGateId: 46,  zoneId: 'noria', target: 'atlans',   srcTile: [244, 242], dstTile: [15, 13],   label: 'Portal Sumergido a Atlans',   destLabel: 'Reino de Atlans', color: '#22d3ee', minLv: 25 }),
  makeGate({ gateId: 120, targetGateId: 113, zoneId: 'noria', target: 'aida',     srcTile: [223, 30],  dstTile: [76, 12],   label: 'Senda Antigua a Aida',        destLabel: 'Bosque de Aida', color: '#34d399', minLv: 30 }),

  // ── Lost Tower (Map 4) — 7 Pisos Conectados en Un Solo Mapa + Devias & Icarus ──
  makeGate({ gateId: 43, targetGateId: 44, zoneId: 'losttower', target: 'devias',    srcTile: [164, 3],   dstTile: [3, 247],   label: 'Descender a Devias',           destLabel: 'Devias — Puerta de la Torre', color: '#60a5fa', minLv: 0 }),
  makeGate({ gateId: 30, targetGateId: 31, zoneId: 'losttower', target: 'losttower', srcTile: [191, 7],   dstTile: [243, 238], label: 'Portal a Lost Tower 2',        destLabel: 'Lost Tower — Piso 2', color: '#fb923c', minLv: 20 }),
  makeGate({ gateId: 32, targetGateId: 33, zoneId: 'losttower', target: 'losttower', srcTile: [167, 165], dstTile: [87, 167],  label: 'Portal a Lost Tower 3',        destLabel: 'Lost Tower — Piso 3', color: '#f97316', minLv: 22 }),
  makeGate({ gateId: 34, targetGateId: 35, zoneId: 'losttower', target: 'losttower', srcTile: [133, 245], dstTile: [88, 88],   label: 'Portal a Lost Tower 4',        destLabel: 'Lost Tower — Piso 4', color: '#ea580c', minLv: 24 }),
  makeGate({ gateId: 36, targetGateId: 37, zoneId: 'losttower', target: 'losttower', srcTile: [133, 135], dstTile: [130, 54],  label: 'Portal a Lost Tower 5',        destLabel: 'Lost Tower — Piso 5', color: '#dc2626', minLv: 26 }),
  makeGate({ gateId: 38, targetGateId: 39, zoneId: 'losttower', target: 'losttower', srcTile: [133, 17],  dstTile: [54, 54],   label: 'Portal a Lost Tower 6',        destLabel: 'Lost Tower — Piso 6', color: '#ef4444', minLv: 28 }),
  makeGate({ gateId: 40, targetGateId: 41, zoneId: 'losttower', target: 'losttower', srcTile: [8, 7],     dstTile: [9, 86],    label: 'Portal a Lost Tower 7 (Cima)', destLabel: 'Lost Tower — Piso 7 (Cima)', color: '#f43f5e', minLv: 30 }),
  makeGate({ gateId: 62, targetGateId: 63, zoneId: 'losttower', target: 'icarus',    srcTile: [18, 250],  dstTile: [15, 13],   label: 'Ascender a Ícaro (Cima LT7)',  destLabel: 'Cielos de Ícaro', color: '#93c5fd', minLv: 40 }),

  // ── Atlans (Map 7) ─────────────────────────────────────────────────────────
  makeGate({ gateId: 47,  targetGateId: 48,  zoneId: 'atlans', target: 'noria',    srcTile: [10, 11],  dstTile: [241, 242], label: 'Emerger hacia Noria',      destLabel: 'Bosque de Noria', color: '#4ade80', minLv: 0 }),
  makeGate({ gateId: 53,  targetGateId: 54,  zoneId: 'atlans', target: 'tarkan',   srcTile: [16, 228], dstTile: [250, 42],  label: 'Portal del Desierto: Tarkan', destLabel: 'Desierto de Tarkan', color: '#fb923c', minLv: 35 }),
  makeGate({ gateId: 263, targetGateId: 264, zoneId: 'atlans', target: 'elbeland', srcTile: [14, 20],  dstTile: [244, 150], label: 'Corriente hacia Elbeland', destLabel: 'Elbeland — Costa Este', color: '#c084fc', minLv: 10 }),

  // ── Elbeland (Map 51) ──────────────────────────────────────────────────────
  makeGate({ gateId: 261, targetGateId: 262, zoneId: 'elbeland', target: 'devias', srcTile: [25, 30],   dstTile: [162, 242], label: 'Paso Helado hacia Devias', destLabel: 'Devias', color: '#60a5fa', minLv: 15 }),
  makeGate({ gateId: 265, targetGateId: 266, zoneId: 'elbeland', target: 'atlans', srcTile: [248, 150], dstTile: [17, 20],   label: 'Portal Marino hacia Atlans', destLabel: 'Reino de Atlans', color: '#22d3ee', minLv: 25 }),

  // ── Tarkan (Map 8) ─────────────────────────────────────────────────────────
  makeGate({ gateId: 55,  targetGateId: 56,  zoneId: 'tarkan', target: 'atlans',  srcTile: [247, 42], dstTile: [17, 228], label: 'Regresar a Atlans',         destLabel: 'Atlans — Zona Profunda', color: '#22d3ee', minLv: 0 }),
  makeGate({ gateId: 125, targetGateId: 126, zoneId: 'tarkan', target: 'kanturu', srcTile: [6, 200],  dstTile: [19, 220], label: 'Puerta a Ruinas de Kanturu', destLabel: 'Ruinas de Kanturu', color: '#38bdf8', minLv: 42 }),

  // ── Icarus (Map 10) ────────────────────────────────────────────────────────
  makeGate({ gateId: 64, targetGateId: 65, zoneId: 'icarus', target: 'losttower', srcTile: [15, 12], dstTile: [18, 249], label: 'Descender a Lost Tower 7', destLabel: 'Lost Tower — Piso 7', color: '#f97316', minLv: 0 }),

  // ── Valley of Loren (Map 30) — Puente del Castillo + Conexiones ────────────
  makeGate({ gateId: 96,  targetGateId: 97,  zoneId: 'loren_pvp', target: 'loren_pvp', srcTile: [94, 243],  dstTile: [176, 204], label: 'Puerta a la Torre del Dragón', destLabel: 'Valle de Loren — Torre Interior', color: '#fbbf24', minLv: 0 }),
  makeGate({ gateId: 98,  targetGateId: 99,  zoneId: 'loren_pvp', target: 'loren_pvp', srcTile: [162, 204], dstTile: [95, 238],  label: 'Salir al Patio del Castillo',  destLabel: 'Valle de Loren — Patio Central', color: '#fbbf24', minLv: 0 }),
  makeGate({ gateId: 107, targetGateId: 108, zoneId: 'loren_pvp', target: 'lorencia',  srcTile: [28, 41],   dstTile: [237, 13],  label: 'Regresar a Lorencia',          destLabel: 'Lorencia — Puerta Sureste', color: '#f5b041', minLv: 0 }),
  makeGate({ gateId: 117, targetGateId: 114, zoneId: 'loren_pvp', target: 'crywolf',   srcTile: [163, 41],  dstTile: [233, 41],  label: 'Paso a Fortaleza de Crywolf',  destLabel: 'Fortaleza de Crywolf', color: '#38bdf8', minLv: 30 }),

  // ── Land of Trials (Map 31), Crywolf (Map 34) & Aida (Map 33) ──────────────
  makeGate({ gateId: 109, targetGateId: 110, zoneId: 'landoftrials', target: 'loren_pvp', srcTile: [61, 8],    dstTile: [135, 93],  label: 'Salir al Valle de Loren',   destLabel: 'Valle de Loren', color: '#f87171', minLv: 0 }),
  makeGate({ gateId: 123, targetGateId: 124, zoneId: 'crywolf',      target: 'loren_pvp', srcTile: [240, 42],  dstTile: [157, 40],  label: 'Salir al Valle de Loren',   destLabel: 'Valle de Loren', color: '#f87171', minLv: 0 }),
  makeGate({ gateId: 121, targetGateId: 122, zoneId: 'aida',         target: 'noria',     srcTile: [74, 11],   dstTile: [223, 33],  label: 'Regresar a Noria',          destLabel: 'Bosque de Noria', color: '#4ade80', minLv: 0 }),
  makeGate({ gateId: 336, targetGateId: 337, zoneId: 'aida',         target: 'karutan',   srcTile: [239, 168], dstTile: [119, 45],  label: 'Cañón de Karutan (Piso 1)', destLabel: 'Karutan 1', color: '#f59e0b', minLv: 38 }),

  // ── Kanturu Ruins (Map 37) & Kanturu Relics (Map 38) ───────────────────────
  makeGate({ gateId: 127, targetGateId: 128, zoneId: 'kanturu',        target: 'tarkan',         srcTile: [18, 221], dstTile: [7, 200],  label: 'Salir hacia Tarkan',         destLabel: 'Desierto de Tarkan', color: '#fb923c', minLv: 0 }),
  makeGate({ gateId: 129, targetGateId: 130, zoneId: 'kanturu',        target: 'kanturu_relics', srcTile: [89, 91],  dstTile: [70, 106], label: 'Entrar a Kanturu Relics',    destLabel: 'Kanturu Relics', color: '#38bdf8', minLv: 44 }),
  makeGate({ gateId: 131, targetGateId: 132, zoneId: 'kanturu_relics', target: 'kanturu',        srcTile: [69, 106], dstTile: [86, 91],  label: 'Volver a Ruinas de Kanturu', destLabel: 'Ruinas de Kanturu', color: '#22d3ee', minLv: 0 }),

  // ── Illusion Temple (Map 45) — Portales Tácticos Internos ──────────────────
  makeGate({ gateId: 160, targetGateId: 161, zoneId: 'illusiontemple', target: 'illusiontemple', srcTile: [137, 101], dstTile: [170, 102], label: 'Portal Táctico Este',  destLabel: 'Illusion Temple — Ala Este', color: '#38bdf8' }),
  makeGate({ gateId: 162, targetGateId: 163, zoneId: 'illusiontemple', target: 'illusiontemple', srcTile: [151, 118], dstTile: [151, 84],  label: 'Portal Táctico Norte', destLabel: 'Illusion Temple — Ala Norte', color: '#38bdf8' }),
  makeGate({ gateId: 164, targetGateId: 165, zoneId: 'illusiontemple', target: 'illusiontemple', srcTile: [150, 89],  dstTile: [150, 122], label: 'Portal Táctico Sur',   destLabel: 'Illusion Temple — Ala Sur', color: '#38bdf8' }),
  makeGate({ gateId: 166, targetGateId: 167, zoneId: 'illusiontemple', target: 'illusiontemple', srcTile: [166, 103], dstTile: [132, 101], label: 'Portal Táctico Oeste', destLabel: 'Illusion Temple — Ala Oeste', color: '#38bdf8' }),
  makeGate({ gateId: 168, targetGateId: 169, zoneId: 'illusiontemple', target: 'illusiontemple', srcTile: [174, 67],  dstTile: [207, 67],  label: 'Portal Santuario Este',  destLabel: 'Illusion Temple — Santuario Este', color: '#c084fc' }),
  makeGate({ gateId: 170, targetGateId: 171, zoneId: 'illusiontemple', target: 'illusiontemple', srcTile: [188, 80],  dstTile: [188, 47],  label: 'Portal Santuario Norte', destLabel: 'Illusion Temple — Santuario Norte', color: '#c084fc' }),
  makeGate({ gateId: 172, targetGateId: 173, zoneId: 'illusiontemple', target: 'illusiontemple', srcTile: [187, 52],  dstTile: [188, 84],  label: 'Portal Santuario Sur',   destLabel: 'Illusion Temple — Santuario Sur', color: '#c084fc' }),
  makeGate({ gateId: 174, targetGateId: 175, zoneId: 'illusiontemple', target: 'illusiontemple', srcTile: [203, 67],  dstTile: [169, 67],  label: 'Portal Santuario Oeste', destLabel: 'Illusion Temple — Santuario Oeste', color: '#c084fc' }),

  // ── Swamp of Calmness (Map 56) — Plaza Central ↔ 4 Alas Elementales ────────
  makeGate({ gateId: 274, targetGateId: 275, zoneId: 'swamp', target: 'swamp', srcTile: [139, 125], dstTile: [190, 192], label: 'Portal: Ala Sureste (Fuego)',   destLabel: 'Swamp — Ala Sureste', color: '#f97316' }),
  makeGate({ gateId: 276, targetGateId: 273, zoneId: 'swamp', target: 'swamp', srcTile: [186, 189], dstTile: [139, 108], label: 'Regresar a Plaza Central',      destLabel: 'Swamp — Plaza Central', color: '#a855f7' }),
  makeGate({ gateId: 277, targetGateId: 278, zoneId: 'swamp', target: 'swamp', srcTile: [150, 109], dstTile: [205, 12],  label: 'Portal: Ala Este (Relámpago)',  destLabel: 'Swamp — Ala Este', color: '#38bdf8' }),
  makeGate({ gateId: 279, targetGateId: 273, zoneId: 'swamp', target: 'swamp', srcTile: [197, 13],  dstTile: [139, 108], label: 'Regresar a Plaza Central',      destLabel: 'Swamp — Plaza Central', color: '#a855f7' }),
  makeGate({ gateId: 280, targetGateId: 281, zoneId: 'swamp', target: 'swamp', srcTile: [140, 95],  dstTile: [66, 48],   label: 'Portal: Ala Norte (Hielo)',     destLabel: 'Swamp — Ala Norte', color: '#67e8f9' }),
  makeGate({ gateId: 282, targetGateId: 273, zoneId: 'swamp', target: 'swamp', srcTile: [68, 52],   dstTile: [139, 108], label: 'Regresar a Plaza Central',      destLabel: 'Swamp — Plaza Central', color: '#a855f7' }),
  makeGate({ gateId: 283, targetGateId: 284, zoneId: 'swamp', target: 'swamp', srcTile: [124, 110], dstTile: [63, 177],  label: 'Portal: Ala Oeste (Tierra)',    destLabel: 'Swamp — Ala Oeste', color: '#4ade80' }),
  makeGate({ gateId: 285, targetGateId: 273, zoneId: 'swamp', target: 'swamp', srcTile: [57, 177],  dstTile: [139, 108], label: 'Regresar a Plaza Central',      destLabel: 'Swamp — Plaza Central', color: '#a855f7' }),

  // ── Raklion (Map 57) & Raklion Boss / Hatchery (Map 58) ────────────────────
  makeGate({ gateId: 288, targetGateId: 289, zoneId: 'raklion',      target: 'devias',       srcTile: [224, 215], dstTile: [53, 89],   label: 'Regresar a Devias',           destLabel: 'Devias — Grieta Glacial', color: '#60a5fa' }),
  makeGate({ gateId: 290, targetGateId: 291, zoneId: 'raklion',      target: 'raklion_boss', srcTile: [171, 24],  dstTile: [161, 26],  label: 'Criadero de Selupan (Jefe)',  destLabel: 'Criadero de Selupan', color: '#34d399', minLv: 52 }),
  makeGate({ gateId: 292, targetGateId: 293, zoneId: 'raklion_boss', target: 'raklion',      srcTile: [167, 25],  dstTile: [175, 24],  label: 'Salir al Glaciar de Raklion', destLabel: 'Glaciar de Raklion', color: '#7dd3fc' }),

  // ── Imperial Guardian (Map 69) — Salas Internas ────────────────────────────
  makeGate({ gateId: 308, targetGateId: 309, zoneId: 'imperialguardian', target: 'imperialguardian', srcTile: [210, 81], dstTile: [203, 26],  label: 'Avanzar a Sector 2', destLabel: 'Fortaleza Imperial — Sector 2', color: '#fbbf24' }),
  makeGate({ gateId: 310, targetGateId: 311, zoneId: 'imperialguardian', target: 'imperialguardian', srcTile: [154, 61], dstTile: [180, 66],  label: 'Avanzar a Sector 3', destLabel: 'Fortaleza Imperial — Sector 3', color: '#f97316' }),

  // ── Karutan 1 (Map 80) & Karutan 2 (Map 81) ────────────────────────────────
  makeGate({ gateId: 338, targetGateId: 339, zoneId: 'karutan',  target: 'aida',     srcTile: [117, 46],  dstTile: [239, 166], label: 'Regresar a Aida',          destLabel: 'Bosque de Aida', color: '#34d399' }),
  makeGate({ gateId: 340, targetGateId: 341, zoneId: 'karutan',  target: 'karutan2', srcTile: [188, 211], dstTile: [163, 13],  label: 'Avanzar a Karutan 2',      destLabel: 'Karutan 2 — Abismo', color: '#f59e0b', minLv: 44 }),
  makeGate({ gateId: 342, targetGateId: 343, zoneId: 'karutan2', target: 'karutan',  srcTile: [163, 9],   dstTile: [189, 208], label: 'Regresar a Karutan 1',     destLabel: 'Karutan 1', color: '#fbbf24' }),

  // ── Acheron (Map 86) — Portales Elementales Internos ───────────────────────
  makeGate({ gateId: 359, targetGateId: 360, zoneId: 'acheron', target: 'acheron', srcTile: [27, 170],  dstTile: [113, 164], label: 'Portal Elemental: Alkmar',   destLabel: 'Acheron — Alkmar', color: '#38bdf8' }),
  makeGate({ gateId: 361, targetGateId: 362, zoneId: 'acheron', target: 'acheron', srcTile: [116, 168], dstTile: [35, 169],  label: 'Portal Elemental: Nars',     destLabel: 'Acheron — Nars', color: '#c084fc' }),
  makeGate({ gateId: 363, targetGateId: 364, zoneId: 'acheron', target: 'acheron', srcTile: [86, 202],  dstTile: [144, 207], label: 'Portal Elemental: Ubaid',    destLabel: 'Acheron — Ubaid', color: '#4ade80' }),
  makeGate({ gateId: 365, targetGateId: 366, zoneId: 'acheron', target: 'acheron', srcTile: [144, 207], dstTile: [82, 198],  label: 'Regresar a Plaza Acheron',   destLabel: 'Acheron — Plaza', color: '#fbbf24' })
];

export const LOUIS_PHYSICAL_GATES_BY_ZONE = {};
for (const gate of LOUIS_PHYSICAL_GATES) {
  (LOUIS_PHYSICAL_GATES_BY_ZONE[gate.zoneId] ||= []).push(gate);
}

// Official Louis S6 Update 43 Move.txt multi-spot fast-travel destinations per map (for [M] World Map!)
export const LOUIS_ZONE_WARPS = {
  losttower: [
    makeWarp({ id: 'lt_1', zoneId: 'losttower', gateId: 42, label: 'Lost Tower 1 (Entrada)', shortLabel: 'LT 1', tile: [208, 76],  minLv: 20 }),
    makeWarp({ id: 'lt_2', zoneId: 'losttower', gateId: 31, label: 'Lost Tower 2',           shortLabel: 'LT 2', tile: [243, 238], minLv: 22 }),
    makeWarp({ id: 'lt_3', zoneId: 'losttower', gateId: 33, label: 'Lost Tower 3',           shortLabel: 'LT 3', tile: [87, 167],  minLv: 24 }),
    makeWarp({ id: 'lt_4', zoneId: 'losttower', gateId: 35, label: 'Lost Tower 4',           shortLabel: 'LT 4', tile: [88, 88],   minLv: 26 }),
    makeWarp({ id: 'lt_5', zoneId: 'losttower', gateId: 37, label: 'Lost Tower 5',           shortLabel: 'LT 5', tile: [130, 54],  minLv: 28 }),
    makeWarp({ id: 'lt_6', zoneId: 'losttower', gateId: 39, label: 'Lost Tower 6',           shortLabel: 'LT 6', tile: [54, 54],   minLv: 30 }),
    makeWarp({ id: 'lt_7', zoneId: 'losttower', gateId: 41, label: 'Lost Tower 7 (Cima)',    shortLabel: 'LT 7', tile: [9, 86],    minLv: 32 })
  ],
  dungeon: [
    makeWarp({ id: 'dun_1', zoneId: 'dungeon', gateId: 2,  label: 'Dungeon 1 (Entrada)', shortLabel: 'Piso 1', tile: [109, 247], minLv: 10 }),
    makeWarp({ id: 'dun_2', zoneId: 'dungeon', gateId: 6,  label: 'Dungeon 2',           shortLabel: 'Piso 2', tile: [233, 127], minLv: 12 }),
    makeWarp({ id: 'dun_3', zoneId: 'dungeon', gateId: 10, label: 'Dungeon 3 (Gorgon)',  shortLabel: 'Piso 3', tile: [4, 85],    minLv: 14 })
  ],
  devias: [
    makeWarp({ id: 'dev_1', zoneId: 'devias', gateId: 22, label: 'Devias 1 (Ciudad)',    shortLabel: 'Devias 1', tile: [208, 43],  minLv: 15 }),
    makeWarp({ id: 'dev_2', zoneId: 'devias', gateId: 72, label: 'Devias 2 (Oeste)',     shortLabel: 'Devias 2', tile: [25, 26],   minLv: 18 }),
    makeWarp({ id: 'dev_3', zoneId: 'devias', gateId: 73, label: 'Devias 3 (Castillo)',  shortLabel: 'Devias 3', tile: [226, 229], minLv: 20 }),
    makeWarp({ id: 'dev_4', zoneId: 'devias', gateId: 74, label: 'Devias 4 (Glaciar)',   shortLabel: 'Devias 4', tile: [71, 180],  minLv: 22 })
  ],
  elbeland: [
    makeWarp({ id: 'elb_1', zoneId: 'elbeland', gateId: 267, label: 'Elbeland 1 (Ciudad)', shortLabel: 'Elb 1', tile: [53, 226],  minLv: 5 }),
    makeWarp({ id: 'elb_2', zoneId: 'elbeland', gateId: 268, label: 'Elbeland 2 (Norte)',  shortLabel: 'Elb 2', tile: [100, 56],  minLv: 8 }),
    makeWarp({ id: 'elb_3', zoneId: 'elbeland', gateId: 269, label: 'Elbeland 3 (Este)',   shortLabel: 'Elb 3', tile: [192, 149], minLv: 10 })
  ],
  atlans: [
    makeWarp({ id: 'atl_1', zoneId: 'atlans', gateId: 49, label: 'Atlans 1 (Ciudad)',  shortLabel: 'Atlans 1', tile: [21, 17],   minLv: 25 }),
    makeWarp({ id: 'atl_2', zoneId: 'atlans', gateId: 75, label: 'Atlans 2 (Arrecife)', shortLabel: 'Atlans 2', tile: [227, 52], minLv: 30 }),
    makeWarp({ id: 'atl_3', zoneId: 'atlans', gateId: 76, label: 'Atlans 3 (Abismo)',  shortLabel: 'Atlans 3', tile: [65, 160],  minLv: 34 })
  ],
  tarkan: [
    makeWarp({ id: 'tar_1', zoneId: 'tarkan', gateId: 57, label: 'Tarkan 1 (Oasis)',    shortLabel: 'Tarkan 1', tile: [200, 58],  minLv: 35 }),
    makeWarp({ id: 'tar_2', zoneId: 'tarkan', gateId: 77, label: 'Tarkan 2 (Desierto)', shortLabel: 'Tarkan 2', tile: [98, 145],  minLv: 40 })
  ],
  aida: [
    makeWarp({ id: 'aid_1', zoneId: 'aida', gateId: 119, label: 'Aida 1 (Entrada)', shortLabel: 'Aida 1', tile: [85, 11],   minLv: 32 }),
    makeWarp({ id: 'aid_2', zoneId: 'aida', gateId: 140, label: 'Aida 2 (Bosque)',  shortLabel: 'Aida 2', tile: [188, 175], minLv: 38 })
  ],
  kanturu: [
    makeWarp({ id: 'kan_1', zoneId: 'kanturu', gateId: 138, label: 'Kanturu Ruins 1',  shortLabel: 'Ruins 1', tile: [20, 218],  minLv: 40 }),
    makeWarp({ id: 'kan_2', zoneId: 'kanturu', gateId: 141, label: 'Kanturu Ruins 2',  shortLabel: 'Ruins 2', tile: [207, 39],  minLv: 44 }),
    makeWarp({ id: 'kan_i', zoneId: 'kanturu', gateId: 334, label: 'Kanturu Island',   shortLabel: 'Island',  tile: [70, 187],  minLv: 46 })
  ],
  swamp: [
    makeWarp({ id: 'swp_c',  zoneId: 'swamp', gateId: 273, label: 'Swamp — Plaza Central', shortLabel: 'Plaza',   tile: [139, 108], minLv: 48 }),
    makeWarp({ id: 'swp_se', zoneId: 'swamp', gateId: 275, label: 'Swamp — Ala Sureste',   shortLabel: 'Sureste', tile: [190, 192], minLv: 48 }),
    makeWarp({ id: 'swp_e',  zoneId: 'swamp', gateId: 278, label: 'Swamp — Ala Este',      shortLabel: 'Este',    tile: [205, 12],  minLv: 48 }),
    makeWarp({ id: 'swp_n',  zoneId: 'swamp', gateId: 281, label: 'Swamp — Ala Norte',     shortLabel: 'Norte',   tile: [66, 48],   minLv: 48 }),
    makeWarp({ id: 'swp_w',  zoneId: 'swamp', gateId: 284, label: 'Swamp — Ala Oeste',     shortLabel: 'Oeste',   tile: [63, 177],  minLv: 48 })
  ]
};

export function getPhysicalGatesForZone(zoneId) {
  return LOUIS_PHYSICAL_GATES_BY_ZONE[zoneId] || [];
}

export function findGateById(zoneId, gateId) {
  if (!gateId) return null;
  const list = LOUIS_PHYSICAL_GATES_BY_ZONE[zoneId];
  if (!list) return null;
  return list.find(g => g.id === gateId || String(g.gateId) === String(gateId)) || null;
}

export function getWarpsForZone(zoneId) {
  return LOUIS_ZONE_WARPS[zoneId] || [];
}

export function findWarpById(zoneId, warpId) {
  if (!warpId) return null;
  const list = LOUIS_ZONE_WARPS[zoneId];
  if (!list) return null;
  return list.find(w => w.id === warpId || String(w.gateId) === String(warpId)) || null;
}
