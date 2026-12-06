// MU Online Season 6 x World of Warcraft — 7 3D Zones, NPCs, Quests, Reputations, Boss Mechanics & PvP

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
    skyTop: [0.09, 0.14, 0.24],
    skyHorizon: [0.36, 0.30, 0.22],
    fogColor: [0.22, 0.20, 0.17],
    fogDensity: 0.0085,
    sunDir: [0.45, 0.72, 0.52],
    sunColor: [1.0, 0.90, 0.72],
    ambient: [0.30, 0.29, 0.27],
    weather: 'embers',
    bounds: 92,
    spawn: { x: 0, z: 12, yaw: Math.PI },
    safeRadius: 21,
    architecture: 'lorencia',
    portals: [
      { id: 'to_noria', target: 'noria', label: 'Portal a Noria (Niv. 15+)', x: 20, z: -12, color: '#4ade80' },
      { id: 'to_devias', target: 'devias', label: 'Portal a Devias (Niv. 28+)', x: -20, z: -12, color: '#60a5fa' },
      { id: 'to_bc', target: 'bloodcastle', label: 'Mazmorra: Blood Castle', x: 0, z: -23, color: '#ff4d4d' }
    ],
    npcs: [
      { id: 'npc_commander', name: 'Comandante Liam', title: 'Guardia de Lorencia', x: 0, z: 2.5, role: 'quest', color: '#d4af37', quests: ['q_lor_1', 'q_lor_2', 'q_lor_3', 'q_bc_1'] },
      { id: 'npc_goblin',    name: 'Chaos Goblin', title: 'Maestro de la Chaos Machine', x: -11, z: 3, role: 'chaos', color: '#fbbf24', quests: ['q_chaos_1'] },
      { id: 'npc_auction',   name: 'Subastador Hans', title: 'Casa de Subastas', x: 11, z: 3, role: 'auction', color: '#60a5fa', quests: [] },
      { id: 'npc_archangel', name: 'Mensajero del Arcángel', title: 'Buscador de Bandas & Mazmorras', x: 7.5, z: -13, role: 'dungeon', color: '#fde047', quests: ['q_kalima_1', 'q_kanturu_1'] },
      { id: 'npc_battlemaster', name: 'Mariscal de Loren', title: 'Campo de Batalla PvP', x: -7.5, z: -13, role: 'pvp', color: '#f87171', quests: ['q_pvp_1'] }
    ],
    spawns: [
      // Puerta Este & Pradera Sureste (Spots clásicos de inicio)
      { tpl: 'budge_dragon', count: 7, cx: 31,  cz: 14,  r: 10 },
      { tpl: 'budge_dragon', count: 7, cx: 34,  cz: 38,  r: 11 },
      // Camino Sur (Puente de Lorencia) & Puerta Oeste
      { tpl: 'bull_fighter', count: 6, cx: 0,   cz: 40,  r: 11 },
      { tpl: 'bull_fighter', count: 7, cx: -32, cz: 16,  r: 10 },
      { tpl: 'bull_fighter', count: 6, cx: -36, cz: 42,  r: 11 },
      // Cementerio Noreste & Ruinas del Norte
      { tpl: 'skeleton_war', count: 6, cx: 38,  cz: -28, r: 11 },
      { tpl: 'skeleton_war', count: 5, cx: 16,  cz: -48, r: 11 },
      // Altar del Lich (Noroeste — Escolta + Élites)
      { tpl: 'skeleton_war', count: 4, cx: -34, cz: -24, r: 10 },
      { tpl: 'lich_elite',   count: 2, cx: -40, cz: -34, r: 9 }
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
    skyTop: [0.04, 0.16, 0.18],
    skyHorizon: [0.16, 0.38, 0.30],
    fogColor: [0.10, 0.24, 0.20],
    fogDensity: 0.0095,
    sunDir: [0.3, 0.8, 0.45],
    sunColor: [0.78, 1.0, 0.85],
    ambient: [0.24, 0.36, 0.30],
    weather: 'pollen',
    bounds: 92,
    spawn: { x: 0, z: 10, yaw: Math.PI },
    safeRadius: 18,
    architecture: 'noria',
    portals: [
      { id: 'to_lor', target: 'lorencia', label: 'Regresar a Lorencia', x: 0, z: 18, color: '#f5b041' },
      { id: 'to_dev', target: 'devias', label: 'Portal a Devias', x: -16, z: -12, color: '#60a5fa' }
    ],
    npcs: [
      { id: 'npc_eo', name: 'Centinela Eo', title: 'Cónclave de Noria', x: 0, z: 0, role: 'quest', color: '#4ade80', quests: ['q_nor_1', 'q_nor_2'] },
      { id: 'npc_goblin_noria', name: 'Chaos Goblin Ancestral', title: 'Forja de Alas S6', x: 11, z: 2, role: 'chaos', color: '#fbbf24', quests: [] }
    ],
    spawns: [
      // Claro Este & Sendero Sureste
      { tpl: 'noria_goblin', count: 7, cx: 30,  cz: 12,  r: 10 },
      { tpl: 'noria_goblin', count: 6, cx: 28,  cz: 38,  r: 11 },
      // Bosque Oeste & Lago Suroeste
      { tpl: 'beetle_mon',   count: 7, cx: -30, cz: 14,  r: 10 },
      { tpl: 'beetle_mon',   count: 6, cx: -28, cz: 38,  r: 11 },
      // Ruinas de Piedra (Noreste) & Cañón Norte
      { tpl: 'stone_golem',  count: 6, cx: 32,  cz: -32, r: 11 },
      { tpl: 'stone_golem',  count: 5, cx: 0,   cz: -44, r: 11 },
      // Santuario de Agon (Noroeste)
      { tpl: 'noria_goblin', count: 4, cx: -28, cz: -24, r: 9 },
      { tpl: 'agon_elite',   count: 3, cx: -34, cz: -36, r: 10 }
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
    skyTop: [0.06, 0.12, 0.26],
    skyHorizon: [0.42, 0.56, 0.72],
    fogColor: [0.30, 0.42, 0.56],
    fogDensity: 0.0105,
    sunDir: [-0.4, 0.65, 0.5],
    sunColor: [0.85, 0.94, 1.0],
    ambient: [0.34, 0.40, 0.48],
    weather: 'snow',
    bounds: 92,
    spawn: { x: 0, z: 10, yaw: Math.PI },
    safeRadius: 18,
    architecture: 'devias',
    portals: [
      { id: 'to_lor', target: 'lorencia', label: 'Regresar a Lorencia', x: 0, z: 18, color: '#f5b041' },
      { id: 'to_kal', target: 'kalima', label: 'Banda: Santuario de Kalima', x: 0, z: -18, color: '#a855f7' }
    ],
    npcs: [
      { id: 'npc_zienna', name: 'Capitana Zienna', title: 'Centinelas de Devias', x: 0, z: 0, role: 'quest', color: '#60a5fa', quests: ['q_dev_1', 'q_dev_2'] }
    ],
    spawns: [
      // Puerta Helada Este & Glaciar Sureste
      { tpl: 'ice_monster',  count: 7, cx: 31,  cz: 12,  r: 10 },
      { tpl: 'ice_monster',  count: 6, cx: 28,  cz: 38,  r: 11 },
      // Campamento Oeste & Páramo Suroeste
      { tpl: 'assassin_dev', count: 7, cx: -31, cz: 12,  r: 10 },
      { tpl: 'assassin_dev', count: 6, cx: -28, cz: 38,  r: 11 },
      // Barranco de Yetis (Noreste) & Devias 2 (Paso Norte)
      { tpl: 'yeti_dev',     count: 7, cx: 34,  cz: -34, r: 11 },
      { tpl: 'yeti_dev',     count: 6, cx: 6,   cz: -46, r: 11 },
      // Trono de la Ice Queen (Devias 3 Noroeste)
      { tpl: 'assassin_dev', count: 4, cx: -28, cz: -26, r: 9 },
      { tpl: 'ice_queen',    count: 3, cx: -36, cz: -38, r: 10 }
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
    skyTop: [0.16, 0.03, 0.04],
    skyHorizon: [0.44, 0.10, 0.06],
    fogColor: [0.28, 0.07, 0.06],
    fogDensity: 0.011,
    sunDir: [0.2, 0.6, -0.5],
    sunColor: [1.0, 0.48, 0.30],
    ambient: [0.34, 0.16, 0.14],
    weather: 'embers',
    bounds: 88,
    spawn: { x: 0, z: 56, yaw: Math.PI },
    safeRadius: 10,
    architecture: 'bloodcastle',
    portals: [
      { id: 'exit_bc', target: 'lorencia', label: 'Salir a Lorencia', x: 0, z: 66, color: '#f5b041' }
    ],
    npcs: [
      { id: 'npc_bc_angel', name: 'Arcángel Herido', title: 'Misión de Mazmorra', x: 0, z: 60, role: 'quest', color: '#fde047', quests: ['q_bc_1'] }
    ],
    spawns: [
      { tpl: 'bc_skeleton',  count: 6, cx: 0, cz: 34,  r: 6.5 },
      { tpl: 'bc_sorcerer',  count: 6, cx: 0, cz: 14,  r: 6.5 },
      { tpl: 'bc_skeleton',  count: 5, cx: 0, cz: -4,  r: 6.0 },
      { tpl: 'bc_sorcerer',  count: 4, cx: 0, cz: -12, r: 5.5 },
      { tpl: 'crystal_gate', count: 1, cx: 0, cz: -20, r: 0.1 },
      { tpl: 'bc_skeleton',  count: 2, cx: 0, cz: -34, r: 5.5 },
      { tpl: 'bc_boss',      count: 1, cx: 0, cz: -44, r: 0.5 }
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
    skyTop: [0.05, 0.03, 0.14],
    skyHorizon: [0.22, 0.10, 0.34],
    fogColor: [0.12, 0.07, 0.20],
    fogDensity: 0.010,
    sunDir: [0.1, 0.75, -0.4],
    sunColor: [0.76, 0.56, 1.0],
    ambient: [0.24, 0.18, 0.32],
    weather: 'arcane',
    bounds: 78,
    spawn: { x: 0, z: 42, yaw: Math.PI },
    safeRadius: 12,
    architecture: 'kalima',
    portals: [
      { id: 'exit_kal', target: 'lorencia', label: 'Portal a Lorencia', x: 0, z: 50, color: '#f5b041' }
    ],
    npcs: [],
    spawns: [
      { tpl: 'kalima_guard', count: 5, cx: 0,   cz: 14,  r: 9 },
      { tpl: 'kalima_guard', count: 4, cx: -18, cz: -2,  r: 8 },
      { tpl: 'kalima_guard', count: 4, cx: 18,  cz: -2,  r: 8 },
      { tpl: 'kalima_guard', count: 3, cx: 0,   cz: -15, r: 7 },
      { tpl: 'kundun_boss',  count: 1, cx: 0,   cz: -28, r: 0.5 }
    ]
  },

  kanturu: {
    id: 'kanturu',
    name: 'Kanturu & LaCleon',
    subtitle: 'Banda Endgame — Maya y Selupan (Master)',
    type: 'raid',
    reqLv: 48,
    repId: 'archangel',
    groundTex: 'darkstone',
    roadTex: 'ice',
    skyTop: [0.03, 0.07, 0.12],
    skyHorizon: [0.14, 0.26, 0.32],
    fogColor: [0.09, 0.16, 0.21],
    fogDensity: 0.010,
    sunDir: [-0.3, 0.7, 0.4],
    sunColor: [0.65, 0.92, 1.0],
    ambient: [0.22, 0.28, 0.34],
    weather: 'snow',
    bounds: 82,
    spawn: { x: 0, z: 44, yaw: Math.PI },
    safeRadius: 12,
    architecture: 'kanturu',
    portals: [
      { id: 'exit_kan', target: 'lorencia', label: 'Portal a Lorencia', x: 0, z: 52, color: '#f5b041' }
    ],
    npcs: [],
    spawns: [
      { tpl: 'kanturu_twin',   count: 5, cx: 0,   cz: 22,  r: 10 },
      { tpl: 'kanturu_twin',   count: 5, cx: -20, cz: 2,   r: 9 },
      { tpl: 'kanturu_twin',   count: 5, cx: 20,  cz: 6,   r: 9 },
      { tpl: 'kanturu_twin',   count: 3, cx: 2,   cz: -22, r: 8 },
      { tpl: 'maya_nightmare', count: 1, cx: 20,  cz: -14, r: 0.5 },
      { tpl: 'selupan_boss',   count: 1, cx: -14, cz: -34, r: 0.5 }
    ]
  },

  loren_pvp: {
    id: 'loren_pvp',
    name: 'Valle de Loren (PvP)',
    subtitle: 'Campo de Batalla de Facciones & Arena',
    type: 'pvp',
    reqLv: 1,
    repId: 'pvp',
    groundTex: 'cobble',
    roadTex: 'darkstone',
    skyTop: [0.14, 0.08, 0.08],
    skyHorizon: [0.42, 0.24, 0.16],
    fogColor: [0.24, 0.16, 0.13],
    fogDensity: 0.008,
    sunDir: [0.5, 0.6, 0.4],
    sunColor: [1.0, 0.78, 0.56],
    ambient: [0.30, 0.25, 0.22],
    weather: 'embers',
    bounds: 84,
    spawn: { x: 0, z: 48, yaw: Math.PI },
    safeRadius: 11,
    architecture: 'loren_pvp',
    portals: [
      { id: 'exit_pvp', target: 'lorencia', label: 'Abandonar Campo de Batalla', x: 0, z: 56, color: '#f5b041' }
    ],
    capturePoints: [
      { id: 'cp_north', name: 'Puente Norte', x: 0, z: -32, owner: 'enemy', progress: 0 },
      { id: 'cp_center', name: 'Trono de Loren', x: 0, z: 0, owner: 'neutral', progress: 0 },
      { id: 'cp_east', name: 'Bastión del Este', x: 30, z: -6, owner: 'ally', progress: 100 }
    ],
    npcs: [],
    spawns: [
      { tpl: 'pvp_dk',  count: 3, cx: -12, cz: -4,  r: 8 },
      { tpl: 'pvp_dw',  count: 3, cx: 14,  cz: -14, r: 8 },
      { tpl: 'pvp_elf', count: 2, cx: 0,   cz: -28, r: 7 },
      { tpl: 'pvp_rf',  count: 2, cx: 26,  cz: -12, r: 7 }
    ]
  }
};

export const MOB_TEMPLATES = {
  // Lorencia
  budge_dragon: { id: 'budge_dragon', name: 'Budge Dragon', level: 3,  rank: 'normal', hp: 165,  dmg: 14, xp: 68,  zen: 55,  speed: 4.2, range: 3.6, scale: 0.95, bodyColor: '#b53b2a', accentColor: '#ffaa33', shape: 'dragon' },
  bull_fighter: { id: 'bull_fighter', name: 'Bull Fighter', level: 6,  rank: 'normal', hp: 255,  dmg: 20, xp: 105, zen: 85,  speed: 4.5, range: 4.0, scale: 1.15, bodyColor: '#7c3f2c', accentColor: '#d9c6a5', shape: 'brute' },
  skeleton_war: { id: 'skeleton_war', name: 'Skeleton Warrior', level: 10, rank: 'normal', hp: 380, dmg: 28, xp: 160, zen: 130, speed: 4.8, range: 4.0, scale: 1.05, bodyColor: '#d8d4c5', accentColor: '#8899aa', shape: 'humanoid' },
  lich_elite:   { id: 'lich_elite',   name: 'Lich de Lorencia', level: 14, rank: 'elite', hp: 920, dmg: 44, xp: 420, zen: 340, speed: 4.0, range: 14, scale: 1.35, bodyColor: '#4a2c6b', accentColor: '#58e1ff', shape: 'caster',
    mechanics: [{ name: 'Rayo Necrótico', type: 'cast_interrupt', cd: 9, cast: 2.5, dmgMult: 2.1, color: '#a855f7' }] },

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
    mechanics: [
      { name: 'Pilares de Sangre', type: 'aoe_ground', cd: 7.5, cast: 2.0, radius: 8.5, dmgMult: 2.4, color: '#ef4444' },
      { name: 'Ritual del Arcángel Caído', type: 'heal_interrupt', cd: 14, cast: 3.0, healPct: 0.16, color: '#facc15' }
    ] },

  // Kalima Raid
  kalima_guard: { id: 'kalima_guard', name: 'Centinela de Kalima', level: 48, rank: 'elite', hp: 3200, dmg: 130, xp: 1400, zen: 1050, speed: 4.8, range: 5.0, scale: 1.4, bodyColor: '#3b0764', accentColor: '#c084fc', shape: 'humanoid' },
  kundun_boss:  { id: 'kundun_boss',  name: 'Lord of Kundun (Jefe de Banda)', level: 58, rank: 'boss', hp: 14500, dmg: 185, xp: 6800, zen: 6500, speed: 4.5, range: 15, scale: 2.45, bodyColor: '#2e1065', accentColor: '#f59e0b', shape: 'boss', wings: true,
    mechanics: [
      { name: 'Meteoro del Abismo', type: 'aoe_ground', cd: 6.5, cast: 1.9, radius: 9.5, dmgMult: 2.6, color: '#f97316' },
      { name: 'Regeneración de Kundun', type: 'heal_interrupt', cd: 13, cast: 3.2, healPct: 0.15, color: '#c084fc' },
      { name: 'Nova de Sombras', type: 'aoe_ground', cd: 11, cast: 2.2, radius: 11.5, dmgMult: 2.3, color: '#a855f7' }
    ] },

  // Kanturu / Selupan Endgame Raid
  kanturu_twin:   { id: 'kanturu_twin', name: 'Twin Tale de Kanturu', level: 54, rank: 'elite', hp: 4100, dmg: 155, xp: 1800, zen: 1400, speed: 5.0, range: 5.2, scale: 1.45, bodyColor: '#1e3a5f', accentColor: '#38bdf8', shape: 'brute' },
  maya_nightmare: { id: 'maya_nightmare', name: 'Nightmare (Mano de Maya)', level: 58, rank: 'boss', hp: 13800, dmg: 195, xp: 6500, zen: 6200, speed: 4.8, range: 10, scale: 2.25, bodyColor: '#1e293b', accentColor: '#22d3ee', shape: 'boss', wings: true,
    mechanics: [
      { name: 'Láser de Refinería', type: 'aoe_ground', cd: 7.0, cast: 1.9, radius: 9.0, dmgMult: 2.5, color: '#22d3ee' },
      { name: 'Pulso de Maya', type: 'cast_interrupt', cd: 12, cast: 2.6, dmgMult: 2.8, color: '#818cf8' }
    ] },
  selupan_boss:   { id: 'selupan_boss', name: 'Selupan de LaCleon (Jefe Master)', level: 60, rank: 'boss', hp: 18500, dmg: 220, xp: 9200, zen: 8800, speed: 5.1, range: 12, scale: 2.55, bodyColor: '#0f172a', accentColor: '#34d399', shape: 'dragon', wings: true,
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
