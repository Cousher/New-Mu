// MU Online Season 6 x World of Warcraft — 7 Authentic 1:1 MU Zones, NPCs, Quests, Reputations, Boss Mechanics & PvP
import { muTileToWorld } from '../engine/muMapData.js';

const P = (z, tx, ty) => {
  const p = muTileToWorld(z, tx, ty);
  return { x: +p.x.toFixed(1), z: +p.z.toFixed(1) };
};
const S = (z, tx, ty, r, tpl, count) => {
  const p = muTileToWorld(z, tx, ty);
  return { tpl, count, cx: +p.x.toFixed(1), cz: +p.z.toFixed(1), r };
};

export const REPUTATIONS = {
  lorencia: { id: 'lorencia', name: 'Guardia de Lorencia', color: '#f5b041', desc: 'Defensores del reino humano y guardianes del puente sur.' },
  noria:    { id: 'noria',    name: 'Cónclave de Noria',   color: '#4ade80', desc: 'Elfas ancestrales y forjadores de la Chaos Machine.' },
  devias:   { id: 'devias',   name: 'Centinelas de Devias',color: '#60a5fa', desc: 'Caballeros del hielo que vigilan la fortaleza del norte.' },
  archangel:{ id: 'archangel',name: 'Orden del Arcángel',  color: '#facc15', desc: 'Cruzados que purgan Blood Castle, Kalima y Kanturu.' },
  pvp:      { id: 'pvp',      name: 'Vanguardia de Loren', color: '#f87171', desc: 'Campeones de facción del Campo de Batalla y la Arena.' }
};

export const REP_TIERS = [
  { name: 'Neutral',   min: 0 },
  { name: 'Amistoso',  min: 300 },
  { name: 'Honorable', min: 900 },
  { name: 'Venerado',  min: 2000 },
  { name: 'Exaltado',  min: 3800 }
];

export function getRepTier(points) {
  let current = REP_TIERS[0];
  let next = REP_TIERS[1];
  for (let i = 0; i < REP_TIERS.length; i++) {
    if (points >= REP_TIERS[i].min) {
      current = REP_TIERS[i];
      next = REP_TIERS[i + 1] || null;
    }
  }
  return { current, next };
}

export const ZONES = {
  lorencia: {
    id: 'lorencia',
    name: 'Lorencia',
    subtitle: 'Capital del Reino (Niv. 1–15)',
    type: 'open',
    reqLv: 1,
    repId: 'lorencia',
    groundTex: 'grass',
    roadTex: 'cobble',
    skyTop: [0.09, 0.18, 0.36],
    skyHorizon: [0.56, 0.41, 0.27],
    fogColor: [0.24, 0.22, 0.21],
    fogDensity: 0.0072,
    sunDir: [0.58, 0.46, 0.48],
    sunColor: [1.0, 0.90, 0.72],
    ambient: [0.34, 0.33, 0.32],
    skyStyle: 'twilight',
    weather: 'embers',
    bounds: 340,
    spawn: { ...P('lorencia', 135, 131), yaw: Math.PI * 0.5 }, // Facing East toward Lorencia Fountain & Plaza!
    safeRadius: 24,
    architecture: 'lorencia',
    portals: [
      { id: 'to_noria', target: 'noria', label: 'Portal a Noria (Niv. 15+)', ...P('lorencia', 150, 129), color: '#4ade80' },
      { id: 'to_devias', target: 'devias', label: 'Portal a Devias (Niv. 28+)', ...P('lorencia', 134, 146), color: '#60a5fa' },
      { id: 'to_bc', target: 'bloodcastle', label: 'Mazmorra: Blood Castle', ...P('lorencia', 146, 118), color: '#ff4d4d' }
    ],
    npcs: [
      { id: 'npc_commander', name: 'Comandante Liam', title: 'Guardia de Lorencia', ...P('lorencia', 138, 131), role: 'quest', color: '#d4af37', quests: ['q_lor_1', 'q_lor_2', 'q_lor_3', 'q_bc_1'] },
      { id: 'npc_lumen',     name: 'Lumen la Mercader', title: 'Pociones, Frascos y Tienda', ...P('lorencia', 136, 127), role: 'shop', modelKey: 'npc_smith', color: '#38bdf8', quests: [] },
      { id: 'npc_goblin',    name: 'Chaos Goblin', title: 'Maestro de la Chaos Machine', ...P('lorencia', 132, 134), role: 'chaos', color: '#fbbf24', quests: ['q_chaos_1'] },
      { id: 'npc_auction',   name: 'Subastador Hans', title: 'Casa de Subastas', ...P('lorencia', 142, 135), role: 'auction', color: '#60a5fa', quests: [] },
      { id: 'npc_archangel', name: 'Mensajero del Arcángel', title: 'Buscador de Bandas & Mazmorras', ...P('lorencia', 145, 123), role: 'dungeon', color: '#fde047', quests: ['q_kalima_1', 'q_kanturu_1'] },
      { id: 'npc_battlemaster', name: 'Mariscal de Loren', title: 'Campo de Batalla PvP', ...P('lorencia', 130, 121), role: 'pvp', color: '#f87171', quests: ['q_pvp_1'] }
    ],
    spawns: [
      // Puerta Este & Pradera Sureste (Spots clásicos de Lorencia)
      S('lorencia', 181, 131, 11, 'budge_dragon', 7),
      S('lorencia', 176, 103, 12, 'budge_dragon', 7),
      // Puente Sur & Puerta Oeste
      S('lorencia', 135, 86,  12, 'bull_fighter', 6),
      S('lorencia', 150, 78,  12, 'bull_fighter', 6),
      S('lorencia', 92,  128, 11, 'bull_fighter', 7),
      S('lorencia', 86,  148, 12, 'bull_fighter', 6),
      // Cementerio Norte & Ruinas Noreste
      S('lorencia', 135, 175, 12, 'skeleton_war', 6),
      S('lorencia', 158, 172, 12, 'skeleton_war', 5),
      // Altar del Lich (Noroeste — Escolta + Élites)
      S('lorencia', 112, 168, 11, 'skeleton_war', 4),
      S('lorencia', 98,  168, 10, 'lich_elite',   2)
    ]
  },

  noria: {
    id: 'noria',
    name: 'Bosque de Noria',
    subtitle: 'Santuario Élfico (Niv. 15–28)',
    type: 'open',
    reqLv: 10,
    repId: 'noria',
    groundTex: 'moss',
    roadTex: 'cobble',
    skyTop: [0.04, 0.19, 0.25],
    skyHorizon: [0.24, 0.50, 0.40],
    fogColor: [0.12, 0.24, 0.21],
    fogDensity: 0.0074,
    sunDir: [0.42, 0.62, 0.50],
    sunColor: [0.88, 1.0, 0.88],
    ambient: [0.28, 0.40, 0.34],
    skyStyle: 'fairy_aurora',
    weather: 'pollen',
    bounds: 340,
    spawn: { ...P('noria', 174, 123), yaw: 0.25 }, // Facing South-East toward Noria Plaza & Real MU Chaos Machine!
    safeRadius: 20,
    architecture: 'noria',
    portals: [
      { id: 'to_lor', target: 'lorencia', label: 'Regresar a Lorencia', ...P('noria', 167, 122), color: '#f5b041' },
      { id: 'to_dev', target: 'devias', label: 'Portal a Devias', ...P('noria', 186, 118), color: '#60a5fa' }
    ],
    npcs: [
      { id: 'npc_eo', name: 'Centinela Eo', title: 'Cónclave de Noria', ...P('noria', 176, 119), role: 'quest', color: '#4ade80', quests: ['q_nor_1', 'q_nor_2'] },
      { id: 'npc_lumen_nor', name: 'Mercader Élfica', title: 'Pociones y Frascos', ...P('noria', 172, 117), role: 'shop', modelKey: 'npc_elf', color: '#38bdf8', quests: [] },
      { id: 'npc_goblin_noria', name: 'Chaos Goblin Ancestral', title: 'Forja de Alas S6', ...P('noria', 180, 102), role: 'chaos', color: '#fbbf24', quests: [] }
    ],
    spawns: [
      S('noria', 150, 121, 11, 'noria_goblin', 7),
      S('noria', 148, 98,  12, 'noria_goblin', 6),
      S('noria', 174, 144, 12, 'beetle_mon',   7),
      S('noria', 156, 142, 12, 'beetle_mon',   6),
      S('noria', 214, 122, 12, 'stone_golem',  6),
      S('noria', 212, 98,  12, 'stone_golem',  5),
      S('noria', 174, 68,  11, 'noria_goblin', 4),
      S('noria', 168, 56,  11, 'agon_elite',   3)
    ]
  },

  devias: {
    id: 'devias',
    name: 'Ciudadela de Devias',
    subtitle: 'Tierras Heladas (Niv. 28–42)',
    type: 'open',
    reqLv: 22,
    repId: 'devias',
    groundTex: 'snow',
    roadTex: 'ice',
    skyTop: [0.05, 0.14, 0.32],
    skyHorizon: [0.46, 0.65, 0.85],
    fogColor: [0.28, 0.40, 0.56],
    fogDensity: 0.0074,
    sunDir: [-0.46, 0.52, 0.54],
    sunColor: [0.90, 0.96, 1.0],
    ambient: [0.38, 0.44, 0.54],
    skyStyle: 'arctic_aurora',
    weather: 'snow',
    bounds: 340,
    spawn: { ...P('devias', 219, 24), yaw: Math.PI }, // Facing North into Devias Castle Plaza!
    safeRadius: 22,
    architecture: 'devias',
    portals: [
      { id: 'to_lor', target: 'lorencia', label: 'Regresar a Lorencia', ...P('devias', 221, 31), color: '#f5b041' },
      { id: 'to_kal', target: 'kalima', label: 'Banda: Santuario de Kalima', ...P('devias', 213, 31), color: '#a855f7' }
    ],
    npcs: [
      { id: 'npc_zienna', name: 'Capitana Zienna', title: 'Centinelas de Devias', ...P('devias', 217, 27), role: 'quest', color: '#60a5fa', quests: ['q_dev_1', 'q_dev_2'] },
      { id: 'npc_lumen_dev', name: 'Intendente de Devias', title: 'Pociones y Frascos', ...P('devias', 222, 27), role: 'shop', modelKey: 'npc_smith', color: '#38bdf8', quests: [] }
    ],
    spawns: [
      S('devias', 221, 78,  12, 'ice_monster',  7),
      S('devias', 206, 82,  12, 'ice_monster',  6),
      S('devias', 167, 36,  12, 'assassin_dev', 7),
      S('devias', 164, 58,  12, 'assassin_dev', 6),
      S('devias', 240, 104, 11, 'yeti_dev',     7),
      S('devias', 178, 72,  12, 'yeti_dev',     6),
      S('devias', 144, 26,  11, 'assassin_dev', 4),
      S('devias', 126, 26,  11, 'ice_queen',    3)
    ]
  },

  bloodcastle: {
    id: 'bloodcastle',
    name: 'Blood Castle',
    subtitle: 'Mazmorra Instanciada (Puente de Sangre)',
    type: 'dungeon',
    reqLv: 15,
    repId: 'archangel',
    groundTex: 'lava',
    roadTex: 'darkstone',
    skyTop: [0.19, 0.03, 0.05],
    skyHorizon: [0.64, 0.16, 0.09],
    fogColor: [0.28, 0.07, 0.06],
    fogDensity: 0.0076,
    sunDir: [0.22, 0.48, -0.58],
    sunColor: [1.0, 0.58, 0.34],
    ambient: [0.38, 0.19, 0.16],
    skyStyle: 'infernal',
    weather: 'embers',
    bounds: 340,
    spawn: { ...P('bloodcastle', 14, 12), yaw: Math.PI }, // Facing North straight down the iconic Blood Castle Bridge!
    safeRadius: 8,
    architecture: 'bloodcastle',
    portals: [
      { id: 'exit_bc', target: 'lorencia', label: 'Salir a Lorencia', ...P('bloodcastle', 11, 8), color: '#f5b041' }
    ],
    npcs: [
      { id: 'npc_bc_angel', name: 'Arcángel Herido', title: 'Misión de Mazmorra', ...P('bloodcastle', 14, 8), role: 'quest', color: '#fde047', quests: ['q_bc_1'] }
    ],
    spawns: [
      S('bloodcastle', 14, 30, 2.2, 'bc_skeleton',  6),
      S('bloodcastle', 14, 44, 2.2, 'bc_sorcerer',  6),
      S('bloodcastle', 14, 56, 2.2, 'bc_skeleton',  5),
      S('bloodcastle', 14, 66, 2.0, 'bc_sorcerer',  4),
      S('bloodcastle', 14, 75, 0.1, 'crystal_gate', 1),
      S('bloodcastle', 14, 88, 1.4, 'bc_skeleton',  2),
      S('bloodcastle', 14, 93, 0.5, 'bc_boss',      1)
    ]
  },

  kalima: {
    id: 'kalima',
    name: 'Santuario de Kalima',
    subtitle: 'Banda / Raid — Trono de Kundun',
    type: 'raid',
    reqLv: 35,
    repId: 'archangel',
    groundTex: 'rune',
    roadTex: 'darkstone',
    skyTop: [0.03, 0.09, 0.19],
    skyHorizon: [0.16, 0.36, 0.46],
    fogColor: [0.09, 0.18, 0.25],
    fogDensity: 0.0080,
    sunDir: [0.18, 0.66, -0.45],
    sunColor: [0.76, 0.92, 1.0],
    ambient: [0.26, 0.32, 0.40],
    skyStyle: 'arcane_nebula',
    weather: 'arcane',
    bounds: 340,
    spawn: { ...P('kalima', 13, 19), yaw: Math.PI * 0.5 }, // Facing East down the Kalima cavern!
    safeRadius: 8,
    architecture: 'kalima',
    portals: [
      { id: 'exit_kal', target: 'lorencia', label: 'Portal a Lorencia', ...P('kalima', 13, 14), color: '#f5b041' }
    ],
    npcs: [],
    spawns: [
      S('kalima', 34,  16, 6.5, 'kalima_guard', 5),
      S('kalima', 66,  14, 6.5, 'kalima_guard', 4),
      S('kalima', 104, 18, 6.5, 'kalima_guard', 4),
      S('kalima', 116, 46, 5.5, 'kalima_guard', 3),
      S('kalima', 112, 86, 1.0, 'kundun_boss',  1)
    ]
  },

  kanturu: {
    id: 'kanturu',
    name: 'Ruinas de Kanturu',
    subtitle: 'Banda Endgame — Maya y Selupan (Master)',
    type: 'raid',
    reqLv: 48,
    repId: 'archangel',
    groundTex: 'darkstone',
    roadTex: 'ice',
    skyTop: [0.05, 0.11, 0.22],
    skyHorizon: [0.26, 0.42, 0.54],
    fogColor: [0.14, 0.22, 0.30],
    fogDensity: 0.0072,
    sunDir: [-0.36, 0.58, 0.46],
    sunColor: [0.84, 0.96, 1.0],
    ambient: [0.28, 0.34, 0.42],
    skyStyle: 'arctic_aurora',
    weather: 'snow',
    bounds: 340,
    spawn: { ...P('kanturu', 28, 218), yaw: Math.PI * 0.5 }, // Open safe clearing facing East into Kanturu Ruins!
    safeRadius: 12,
    architecture: 'kanturu',
    portals: [
      { id: 'exit_kan', target: 'lorencia', label: 'Portal a Lorencia', ...P('kanturu', 19, 214), color: '#f5b041' }
    ],
    npcs: [],
    spawns: [
      S('kanturu', 44,  222, 7.5, 'kanturu_twin',   5),
      S('kanturu', 66,  228, 8.0, 'kanturu_twin',   5),
      S('kanturu', 90,  231, 8.0, 'kanturu_twin',   5),
      S('kanturu', 123, 224, 7.5, 'kanturu_twin',   3),
      S('kanturu', 138, 218, 1.0, 'maya_nightmare', 1),
      S('kanturu', 150, 198, 1.0, 'selupan_boss',   1)
    ]
  },

  loren_pvp: {
    id: 'loren_pvp',
    name: 'Valle de Loren (PvP)',
    subtitle: 'Campo de Batalla de Facciones & Asedio',
    type: 'pvp',
    reqLv: 1,
    repId: 'pvp',
    groundTex: 'cobble',
    roadTex: 'darkstone',
    skyTop: [0.14, 0.11, 0.22],
    skyHorizon: [0.58, 0.30, 0.18],
    fogColor: [0.26, 0.18, 0.15],
    fogDensity: 0.0068,
    sunDir: [0.52, 0.44, 0.42],
    sunColor: [1.0, 0.80, 0.58],
    ambient: [0.34, 0.28, 0.25],
    skyStyle: 'twilight',
    weather: 'embers',
    bounds: 340,
    spawn: { ...P('loren_pvp', 95, 38), yaw: Math.PI }, // Facing North toward Castle Siege Bridge & Fortress!
    safeRadius: 10,
    architecture: 'loren_pvp',
    portals: [
      { id: 'exit_pvp', target: 'lorencia', label: 'Abandonar Campo de Batalla', ...P('loren_pvp', 95, 26), color: '#f5b041' }
    ],
    capturePoints: [
      { id: 'cp_south',  name: 'Puente de Loren',        ...P('loren_pvp', 95, 62),  owner: 'ally',    progress: 100 },
      { id: 'cp_center', name: 'Patio Real de Loren',    ...P('loren_pvp', 95, 98),  owner: 'neutral', progress: 0 },
      { id: 'cp_north',  name: 'Puerta del Dragón',      ...P('loren_pvp', 95, 146), owner: 'enemy',   progress: 0 }
    ],
    npcs: [],
    spawns: [
      S('loren_pvp', 88,  56,  7.0, 'pvp_dk',  3),
      S('loren_pvp', 104, 84,  7.5, 'pvp_dw',  3),
      S('loren_pvp', 95,  108, 7.0, 'pvp_elf', 2),
      S('loren_pvp', 95,  142, 7.0, 'pvp_rf',  2)
    ]
  }
};

export const GOLDEN_INVASION_SPOTS = [
  { zoneId: 'lorencia', tplId: 'golden_budge',    ...P('lorencia', 175, 128), label: 'Pradera Este de Lorencia' },
  { zoneId: 'lorencia', tplId: 'golden_dragon',   ...P('lorencia', 135, 92),  label: 'Puente Sur de Lorencia' },
  { zoneId: 'noria',    tplId: 'golden_tantallos',...P('noria', 162, 134),    label: 'Claro Sagrado de Noria' },
  { zoneId: 'devias',   tplId: 'golden_titan',    ...P('devias', 214, 72),    label: 'Llanura Helada de Devias' }
];

export const MOB_TEMPLATES = {
  // Lorencia
  budge_dragon: { id: 'budge_dragon', name: 'Budge Dragon', level: 3,  rank: 'normal', hp: 165,  dmg: 14, xp: 68,  zen: 55,  speed: 4.2, range: 3.6, scale: 0.95, bodyColor: '#b53b2a', accentColor: '#ffaa33', shape: 'dragon' },
  bull_fighter: { id: 'bull_fighter', name: 'Bull Fighter', level: 6,  rank: 'normal', hp: 255,  dmg: 20, xp: 105, zen: 85,  speed: 4.5, range: 4.0, scale: 1.15, bodyColor: '#7c3f2c', accentColor: '#d9c6a5', shape: 'brute' },
  skeleton_war: { id: 'skeleton_war', name: 'Skeleton Warrior', level: 10, rank: 'normal', hp: 380, dmg: 28, xp: 160, zen: 130, speed: 4.8, range: 4.0, scale: 1.05, bodyColor: '#d8d4c5', accentColor: '#8899aa', shape: 'humanoid' },
  lich_elite:   { id: 'lich_elite',   name: 'Lich de Lorencia', level: 14, rank: 'elite', hp: 920, dmg: 44, xp: 420, zen: 340, speed: 4.0, range: 14, scale: 1.35, bodyColor: '#4a2c6b', accentColor: '#58e1ff', shape: 'caster',
    mechanics: [{ name: 'Rayo Necrótico', type: 'cast_interrupt', cd: 9, cast: 2.5, dmgMult: 2.1, color: '#a855f7' }] },

  // Golden Invasion Monsters (MU Online Signature Event!)
  golden_budge:     { id: 'golden_budge',     modelTpl: 'budge_dragon', name: 'Golden Budge Dragon', level: 10, rank: 'golden', golden: true, boxTier: 1, hp: 780,  dmg: 32, xp: 520,  zen: 850,  speed: 4.8, range: 4.2, scale: 1.35, bodyColor: '#facc15', accentColor: '#fef08a', shape: 'dragon',
    mechanics: [{ name: 'Aliento Dorado', type: 'aoe_ground', cd: 8, cast: 1.9, radius: 6.5, dmgMult: 1.9, color: '#facc15' }] },
  golden_dragon:    { id: 'golden_dragon',    modelTpl: 'budge_dragon', name: 'Golden Dragon (Invasión)', level: 22, rank: 'golden', golden: true, boxTier: 3, hp: 2200, dmg: 68, xp: 1450, zen: 2200, speed: 5.0, range: 5.5, scale: 1.95, bodyColor: '#eab308', accentColor: '#fef08a', shape: 'dragon', wings: true,
    mechanics: [{ name: 'Llamarada Imperial Dorada', type: 'aoe_ground', cd: 7.5, cast: 1.9, radius: 8.5, dmgMult: 2.2, color: '#f59e0b' }] },
  golden_tantallos: { id: 'golden_tantallos', modelTpl: 'stone_golem',  name: 'Golden Tantallos (Invasión)', level: 26, rank: 'golden', golden: true, boxTier: 3, hp: 2600, dmg: 76, xp: 1700, zen: 2500, speed: 4.2, range: 5.0, scale: 1.75, bodyColor: '#facc15', accentColor: '#fde047', shape: 'brute',
    mechanics: [{ name: 'Terremoto Áureo', type: 'aoe_ground', cd: 8, cast: 2.0, radius: 8.0, dmgMult: 2.3, color: '#facc15' }] },
  golden_titan:     { id: 'golden_titan',     modelTpl: 'yeti_dev',     name: 'Golden Titan de Devias', level: 36, rank: 'golden', golden: true, boxTier: 4, hp: 4200, dmg: 105, xp: 2800, zen: 3800, speed: 4.6, range: 5.2, scale: 1.85, bodyColor: '#facc15', accentColor: '#fef9c3', shape: 'brute',
    mechanics: [{ name: 'Martillo Dorado', type: 'aoe_ground', cd: 7.5, cast: 1.9, radius: 8.5, dmgMult: 2.4, color: '#eab308' }] },

  // Noria
  noria_goblin: { id: 'noria_goblin', name: 'Goblin de Noria', level: 17, rank: 'normal', hp: 560, dmg: 38, xp: 240, zen: 200, speed: 5.0, range: 4.0, scale: 0.92, bodyColor: '#3f7d3a', accentColor: '#d9a441', shape: 'humanoid' },
  beetle_mon:   { id: 'beetle_mon',   name: 'Beetle Monster', level: 21, rank: 'normal', hp: 720, dmg: 46, xp: 310, zen: 250, speed: 4.6, range: 4.2, scale: 1.15, bodyColor: '#256c58', accentColor: '#86efac', shape: 'brute' },
  stone_golem:  { id: 'stone_golem',  name: 'Stone Golem', level: 25, rank: 'normal', hp: 1020, dmg: 58, xp: 420, zen: 340, speed: 3.6, range: 4.6, scale: 1.45, bodyColor: '#69727c', accentColor: '#4ade80', shape: 'brute' },
  agon_elite:   { id: 'agon_elite',   name: 'Agon, Guardián del Bosque', level: 28, rank: 'elite', hp: 2100, dmg: 76, xp: 880, zen: 680, speed: 4.4, range: 5.0, scale: 1.55, bodyColor: '#1f5e42', accentColor: '#facc15', shape: 'brute',
    mechanics: [{ name: 'Pisotón Esmeralda', type: 'aoe_ground', cd: 8, cast: 2.0, radius: 7.5, dmgMult: 2.2, color: '#22c55e' }] },

  // Devias
  ice_monster:  { id: 'ice_monster',  name: 'Ice Monster', level: 30, rank: 'normal', hp: 1220, dmg: 68, xp: 520, zen: 420, speed: 4.2, range: 4.5, scale: 1.25, bodyColor: '#7dd3fc', accentColor: '#e0f2fe', shape: 'brute' },
  assassin_dev: { id: 'assassin_dev', name: 'Assassin de Devias', level: 34, rank: 'normal', hp: 1380, dmg: 82, xp: 640, zen: 500, speed: 5.6, range: 4.2, scale: 1.05, bodyColor: '#334155', accentColor: '#38bdf8', shape: 'humanoid' },
  yeti_dev:     { id: 'yeti_dev',     name: 'Elite Yeti', level: 38, rank: 'normal', hp: 1850, dmg: 96, xp: 790, zen: 620, speed: 4.4, range: 4.8, scale: 1.5, bodyColor: '#cbd5e1', accentColor: '#60a5fa', shape: 'brute' },
  ice_queen:    { id: 'ice_queen',    name: 'Ice Queen', level: 42, rank: 'elite', hp: 3600, dmg: 120, xp: 1550, zen: 1100, speed: 4.5, range: 16, scale: 1.45, bodyColor: '#38bdf8', accentColor: '#ffffff', shape: 'caster',
    mechanics: [
      { name: 'Ventisca de Devias', type: 'aoe_ground', cd: 8, cast: 2.1, radius: 8.5, dmgMult: 2.3, color: '#38bdf8' },
      { name: 'Helada Mortal', type: 'cast_interrupt', cd: 12, cast: 2.6, dmgMult: 2.5, color: '#93c5fd' }
    ] },

  // Blood Castle Dungeon
  bc_skeleton:  { id: 'bc_skeleton',  name: 'Caballero de Sangre', level: 24, rank: 'elite', hp: 1350, dmg: 64, xp: 550, zen: 480, speed: 4.9, range: 4.5, scale: 1.2, bodyColor: '#7f1d1d', accentColor: '#fca5a5', shape: 'humanoid' },
  bc_sorcerer:  { id: 'bc_sorcerer',  name: 'Mago de Espíritus', level: 26, rank: 'elite', hp: 1250, dmg: 76, xp: 620, zen: 520, speed: 4.2, range: 16, scale: 1.2, bodyColor: '#581c87', accentColor: '#f87171', shape: 'caster' },
  crystal_gate: { id: 'crystal_gate', name: 'Puerta de Cristal', level: 28, rank: 'elite', hp: 2600, dmg: 22, xp: 900, zen: 750, speed: 0, range: 8, scale: 2.4, bodyColor: '#67e8f9', accentColor: '#ffffff', shape: 'crystal' },
  bc_boss:      { id: 'bc_boss',      name: 'Guardián del Puente (Jefe)', level: 30, rank: 'boss', hp: 5800, dmg: 112, xp: 2800, zen: 2400, speed: 4.6, range: 5.5, scale: 2.0, bodyColor: '#991b1b', accentColor: '#facc15', shape: 'boss', wings: true,
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: La sangre del puente arde bajo vuestros pies!', dmgMult: 1.15, color: '#ef4444' },
      { hpPct: 0.30, yell: '¡FASE 3 (ENFURECIDO): Nadie reclamará la Espada del Arcángel!', dmgMult: 1.32, color: '#dc2626' }
    ],
    mechanics: [
      { name: 'Pilares de Sangre', type: 'aoe_ground', cd: 7.5, cast: 2.0, radius: 8.5, dmgMult: 2.4, color: '#ef4444' },
      { name: 'Ritual del Arcángel Caído', type: 'heal_interrupt', cd: 14, cast: 3.0, healPct: 0.16, color: '#facc15' }
    ] },

  // Kalima Raid
  kalima_guard: { id: 'kalima_guard', name: 'Centinela de Kalima', level: 48, rank: 'elite', hp: 3200, dmg: 130, xp: 1400, zen: 1050, speed: 4.8, range: 5.0, scale: 1.4, bodyColor: '#3b0764', accentColor: '#c084fc', shape: 'humanoid' },
  kundun_boss:  { id: 'kundun_boss',  name: 'Lord of Kundun (Jefe de Banda)', level: 58, rank: 'boss', hp: 14500, dmg: 185, xp: 6800, zen: 6500, speed: 4.5, range: 15, scale: 2.45, bodyColor: '#2e1065', accentColor: '#f59e0b', shape: 'boss', wings: true,
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: Contemplad el Abismo de Kalima!', dmgMult: 1.18, color: '#c084fc' },
      { hpPct: 0.30, yell: '¡FASE 3 (IRA DE KUNDUN): Vuestras almas me pertenecen!', dmgMult: 1.36, color: '#f97316' }
    ],
    mechanics: [
      { name: 'Meteoro del Abismo', type: 'aoe_ground', cd: 6.5, cast: 1.9, radius: 9.5, dmgMult: 2.6, color: '#f97316' },
      { name: 'Regeneración de Kundun', type: 'heal_interrupt', cd: 13, cast: 3.2, healPct: 0.15, color: '#c084fc' },
      { name: 'Nova de Sombras', type: 'aoe_ground', cd: 11, cast: 2.2, radius: 11.5, dmgMult: 2.3, color: '#a855f7' }
    ] },

  // Kanturu / Selupan Endgame Raid
  kanturu_twin:   { id: 'kanturu_twin', name: 'Twin Tale de Kanturu', level: 54, rank: 'elite', hp: 4100, dmg: 155, xp: 1800, zen: 1400, speed: 5.0, range: 5.2, scale: 1.45, bodyColor: '#1e3a5f', accentColor: '#38bdf8', shape: 'brute' },
  maya_nightmare: { id: 'maya_nightmare', name: 'Nightmare (Mano de Maya)', level: 58, rank: 'boss', hp: 13800, dmg: 195, xp: 6500, zen: 6200, speed: 4.8, range: 10, scale: 2.25, bodyColor: '#1e293b', accentColor: '#22d3ee', shape: 'boss', wings: true,
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: Refinería de Kanturu en sobrecarga!', dmgMult: 1.18, color: '#22d3ee' },
      { hpPct: 0.30, yell: '¡FASE 3: Colapso del Núcleo de Maya!', dmgMult: 1.35, color: '#818cf8' }
    ],
    mechanics: [
      { name: 'Láser de Refinería', type: 'aoe_ground', cd: 7.0, cast: 1.9, radius: 9.0, dmgMult: 2.5, color: '#22d3ee' },
      { name: 'Pulso de Maya', type: 'cast_interrupt', cd: 12, cast: 2.6, dmgMult: 2.8, color: '#818cf8' }
    ] },
  selupan_boss:   { id: 'selupan_boss', name: 'Selupan de LaCleon (Jefe Master)', level: 60, rank: 'boss', hp: 18500, dmg: 220, xp: 9200, zen: 8800, speed: 5.1, range: 12, scale: 2.55, bodyColor: '#0f172a', accentColor: '#34d399', shape: 'dragon', wings: true,
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: El hielo tóxico de LaCleon os consumirá!', dmgMult: 1.20, color: '#10b981' },
      { hpPct: 0.30, yell: '¡FASE 3 (FURIA MASTER): Selupan desata el invierno eterno!', dmgMult: 1.40, color: '#38bdf8' }
    ],
    mechanics: [
      { name: 'Tormenta Venenosa de LaCleon', type: 'aoe_ground', cd: 6.5, cast: 1.8, radius: 10.5, dmgMult: 2.7, color: '#10b981' },
      { name: 'Regeneración Glacial', type: 'heal_interrupt', cd: 13, cast: 3.0, healPct: 0.14, color: '#38bdf8' }
    ] },

  // Valle de Loren PvP Rival Champions (scale dynamically to player level!)
  pvp_dk:  { id: 'pvp_dk',  name: 'Campeón Rival [Blade Master]', level: 10, pvp: true, rank: 'pvp', hp: 1200, dmg: 55, xp: 450, zen: 500, speed: 5.6, range: 4.8, scale: 1.15, bodyColor: '#b91c1c', accentColor: '#fbbf24', shape: 'humanoid', wings: true,
    mechanics: [{ name: 'Twisting Slash PvP', type: 'aoe_ground', cd: 8, cast: 1.6, radius: 6.5, dmgMult: 1.8, color: '#ef4444' }] },
  pvp_dw:  { id: 'pvp_dw',  name: 'Archimago Rival [Grand Master]', level: 10, pvp: true, rank: 'pvp', hp: 960, dmg: 64, xp: 450, zen: 500, speed: 5.2, range: 17, scale: 1.12, bodyColor: '#1d4ed8', accentColor: '#93c5fd', shape: 'caster', wings: true,
    mechanics: [{ name: 'Ice Storm PvP', type: 'aoe_ground', cd: 8, cast: 1.7, radius: 7.0, dmgMult: 1.9, color: '#60a5fa' }] },
  pvp_elf: { id: 'pvp_elf', name: 'Centinela Rival [High Elf]', level: 10, pvp: true, rank: 'pvp', hp: 1050, dmg: 50, xp: 450, zen: 500, speed: 5.8, range: 19, scale: 1.1, bodyColor: '#15803d', accentColor: '#86efac', shape: 'caster', wings: true,
    mechanics: [{ name: 'Greater Heal PvP', type: 'heal_interrupt', cd: 11, cast: 2.4, healPct: 0.25, color: '#4ade80' }] },
  pvp_rf:  { id: 'pvp_rf',  name: 'Luchador Rival [Fist Master]', level: 10, pvp: true, rank: 'pvp', hp: 1320, dmg: 68, xp: 480, zen: 540, speed: 6.0, range: 5.0, scale: 1.2, bodyColor: '#c2410c', accentColor: '#fde047', shape: 'humanoid', wings: true,
    mechanics: [{ name: 'Dragon Roar PvP', type: 'aoe_ground', cd: 8.5, cast: 1.5, radius: 7.0, dmgMult: 2.0, color: '#f97316' }] }
};

export const QUESTS = {
  q_lor_1: {
    id: 'q_lor_1', title: 'Bautismo en Lorencia', giver: 'npc_commander', zone: 'lorencia', reqLv: 1,
    desc: 'Los Budge Dragons y Bull Fighters están invadiendo las puertas de Lorencia. Demuestra tu valía al estilo de los viejos héroes.',
    objective: { type: 'kill_any', targets: ['budge_dragon', 'bull_fighter'], count: 4, label: 'Derrota Budge Dragons o Bull Fighters' },
    rewards: { xp: 420, zen: 450, repId: 'lorencia', rep: 180, jewels: { bless: 2, chaos: 1 }, item: { slot: 'weapon', rarity: 'uncommon', plus: 3 } }
  },
  q_lor_2: {
    id: 'q_lor_2', title: 'Los Huesos del Puente Este', giver: 'npc_commander', zone: 'lorencia', reqLv: 3, pre: 'q_lor_1',
    desc: 'Guerreros Esqueleto se alzan al noreste de Lorencia bajo el mando de un Lich. Purga la zona.',
    objective: { type: 'kill_any', targets: ['skeleton_war'], count: 4, label: 'Derrota Skeleton Warriors' },
    rewards: { xp: 780, zen: 750, repId: 'lorencia', rep: 260, jewels: { bless: 2, soul: 1 }, item: { slot: 'armor', rarity: 'rare', plus: 4 } }
  },
  q_lor_3: {
    id: 'q_lor_3', title: '¡Se Busca: Lich de Lorencia!', giver: 'npc_commander', zone: 'lorencia', reqLv: 6, pre: 'q_lor_2',
    desc: 'Un Lich Élite canaliza magia oscura al noroeste. ¡Recuerda usar tu habilidad #4 para INTERRUMPIR su Rayo Necrótico!',
    objective: { type: 'kill_any', targets: ['lich_elite'], count: 1, label: 'Derrota al Lich de Lorencia (Élite)' },
    rewards: { xp: 1450, zen: 1300, repId: 'lorencia', rep: 420, jewels: { bless: 2, soul: 2, chaos: 1 }, item: { slot: 'offhand', rarity: 'rare', plus: 6 } }
  },
  q_chaos_1: {
    id: 'q_chaos_1', title: 'El Arte de la Chaos Machine', giver: 'npc_goblin', zone: 'lorencia', reqLv: 2,
    desc: '¡Jejeje! Ningún héroe de MU sobrevive sin brillo +7 o Alas. Abre la Chaos Machine [G] y realiza 1 mejora con Joya o combinación.',
    objective: { type: 'chaos_craft', count: 1, label: 'Realiza una mejora o forja en la Chaos Machine' },
    rewards: { xp: 520, zen: 600, repId: 'noria', rep: 200, jewels: { chaos: 2, bless: 2, soul: 1, life: 1 } }
  },
  q_nor_1: {
    id: 'q_nor_1', title: 'Sombras en el Bosque de Noria', giver: 'npc_eo', zone: 'noria', reqLv: 10,
    desc: 'Goblins y escarabajos corrompidos amenazan los árboles sagrados de Noria. Ayuda al Cónclave.',
    objective: { type: 'kill_any', targets: ['noria_goblin', 'beetle_mon'], count: 5, label: 'Derrota Goblins o Beetles en Noria' },
    rewards: { xp: 2400, zen: 1800, repId: 'noria', rep: 380, jewels: { soul: 2, chaos: 1 }, item: { slot: 'helm', rarity: 'rare', plus: 6 } }
  },
  q_nor_2: {
    id: 'q_nor_2', title: 'La Caída de Agon', giver: 'npc_eo', zone: 'noria', reqLv: 15, pre: 'q_nor_1',
    desc: 'Agon, Guardián corrupto, sacude la tierra con pisotones esmeralda. Esquiva el círculo verde en el suelo y derrótalo.',
    objective: { type: 'kill_any', targets: ['agon_elite'], count: 1, label: 'Derrota a Agon (Élite de Noria)' },
    rewards: { xp: 4200, zen: 2900, repId: 'noria', rep: 550, jewels: { bless: 3, soul: 2, harmony: 1 }, item: { slot: 'wings', tier: 1 } }
  },
  q_dev_1: {
    id: 'q_dev_1', title: 'Patrulla Helada de Devias', giver: 'npc_zienna', zone: 'devias', reqLv: 22,
    desc: 'Los monstruos del hielo y asesinos rodean la Ciudadela de Devias. Limpia los caminos congelados.',
    objective: { type: 'kill_any', targets: ['ice_monster', 'assassin_dev', 'yeti_dev'], count: 5, label: 'Derrota criaturas en Devias' },
    rewards: { xp: 5600, zen: 3400, repId: 'devias', rep: 420, jewels: { soul: 2, life: 2 }, item: { slot: 'gloves', rarity: 'epic', plus: 7 } }
  },
  q_dev_2: {
    id: 'q_dev_2', title: 'Corona de la Reina de Hielo', giver: 'npc_zienna', zone: 'devias', reqLv: 28, pre: 'q_dev_1',
    desc: 'La Ice Queen comanda las ventiscas del norte. Evade su Ventisca azul e interrumpe su Helada Mortal.',
    objective: { type: 'kill_any', targets: ['ice_queen'], count: 1, label: 'Derrota a la Ice Queen' },
    rewards: { xp: 9200, zen: 5500, repId: 'devias', rep: 680, jewels: { chaos: 2, soul: 3, harmony: 1 }, item: { slot: 'boots', rarity: 'epic', plus: 8 } }
  },
  q_bc_1: {
    id: 'q_bc_1', title: 'Mazmorra: Asalto a Blood Castle', giver: 'npc_commander', zone: 'bloodcastle', reqLv: 15,
    desc: 'Entra a Blood Castle desde el portal norte o el Buscador [I], rompe la Puerta de Cristal y vence al Guardián del Puente.',
    objective: { type: 'kill_any', targets: ['bc_boss'], count: 1, label: 'Derrota al Guardián del Puente en Blood Castle' },
    rewards: { xp: 7500, zen: 4800, repId: 'archangel', rep: 650, jewels: { bless: 3, soul: 3, chaos: 2 }, item: { slot: 'weapon', rarity: 'epic', plus: 9 } }
  },
  q_kalima_1: {
    id: 'q_kalima_1', title: 'Banda: El Fin de Kundun', giver: 'npc_archangel', zone: 'kalima', reqLv: 35,
    desc: 'Cruza a Kalima y enfrenta al Lord of Kundun. ¡Esquiva los meteoros e interrumpe su Regeneración!',
    objective: { type: 'kill_any', targets: ['kundun_boss'], count: 1, label: 'Derrota a Lord of Kundun en Kalima' },
    rewards: { xp: 18000, zen: 12000, repId: 'archangel', rep: 1100, jewels: { chaos: 3, soul: 4, harmony: 2 }, item: { slot: 'ring', rarity: 'legendary', plus: 9 } }
  },
  q_kanturu_1: {
    id: 'q_kanturu_1', title: 'Banda Master: Maya y Selupan', giver: 'npc_archangel', zone: 'kanturu', reqLv: 48,
    desc: 'Adéntrate en Kanturu & LaCleon y acaba con Nightmare o el colosal Selupan para forjar tu leyenda Master.',
    objective: { type: 'kill_any', targets: ['maya_nightmare', 'selupan_boss'], count: 1, label: 'Derrota a Nightmare o Selupan' },
    rewards: { xp: 28000, zen: 18000, repId: 'archangel', rep: 1400, jewels: { chaos: 4, bless: 4, harmony: 3 }, item: { slot: 'wings', tier: 3 } }
  },
  q_pvp_1: {
    id: 'q_pvp_1', title: 'Honor en el Valle de Loren', giver: 'npc_battlemaster', zone: 'loren_pvp', reqLv: 1,
    desc: 'Entra al Valle de Loren [I], derrota campeones enemigos o captura altares para tu facción.',
    objective: { type: 'kill_any', targets: ['pvp_dk', 'pvp_dw', 'pvp_elf', 'pvp_rf'], count: 2, label: 'Derrota 2 Campeones Rivales en PvP' },
    rewards: { xp: 1600, zen: 1500, repId: 'pvp', rep: 450, honor: 350, jewels: { soul: 2, chaos: 1 }, item: { slot: 'armor', rarity: 'epic', plus: 7 } }
  }
};
