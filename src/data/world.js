// MU Online Season 6 (Louis Update 43) x World of Warcraft — 26 Authentic 1:1 MU Zones, 50+ Iconic NPCs, 40 Campaign & Side Quests, 8 Factions & Multi-Phase Bosses
import { muTileToWorld, MU_TILE_SCALE, MU_WORLD_SCALE_RATIO } from '../engine/muMapData.js';
import { LOUIS_PHYSICAL_GATES_BY_ZONE } from './gates.js';
export {
  LOUIS_PHYSICAL_GATES,
  LOUIS_PHYSICAL_GATES_BY_ZONE,
  LOUIS_ZONE_WARPS,
  getPhysicalGatesForZone,
  findGateById,
  getWarpsForZone,
  findWarpById
} from './gates.js';

const WORLD_BOUNDS = Math.ceil(256 * MU_TILE_SCALE) + 12;

const P = (z, tx, ty) => {
  const p = muTileToWorld(z, tx, ty);
  return { x: +p.x.toFixed(1), z: +p.z.toFixed(1) };
};
const S = (z, tx, ty, r, tpl, count) => {
  const p = muTileToWorld(z, tx, ty);
  return { tpl, count, cx: +p.x.toFixed(1), cz: +p.z.toFixed(1), r: +(r * MU_WORLD_SCALE_RATIO).toFixed(1) };
};

export const REPUTATIONS = {
  lorencia:  { id: 'lorencia',  name: 'Guardia de Lorencia',     color: '#f5b041', desc: 'Defensores del reino humano, el puente sur y las catacumbas.' },
  elbeland:  { id: 'elbeland',  name: 'Hermandad de Elbeland',   color: '#c084fc', desc: 'Invocadoras y eruditos de los sellos crepusculares del oeste.' },
  noria:     { id: 'noria',     name: 'Cónclave de Noria',       color: '#4ade80', desc: 'Elfas ancestrales y forjadores de la Chaos Machine.' },
  devias:    { id: 'devias',    name: 'Centinelas de Devias',    color: '#60a5fa', desc: 'Caballeros del hielo que vigilan la fortaleza y la Torre Perdida.' },
  atlans:    { id: 'atlans',    name: 'Expedición de Atlans',    color: '#22d3ee', desc: 'Navegantes arcanos que custodian el reino sumergido bajo las olas.' },
  tarkan:    { id: 'tarkan',    name: 'Nómadas de Tarkan',       color: '#fb923c', desc: 'Guerreros del desierto rojo que contienen a los ejércitos mutantes.' },
  archangel: { id: 'archangel', name: 'Orden del Arcángel',      color: '#facc15', desc: 'Cruzados celestes de Ícaro, Blood Castle, Kalima y Kanturu.' },
  pvp:       { id: 'pvp',       name: 'Vanguardia de Loren',     color: '#f87171', desc: 'Campeones de facción del Campo de Batalla y Asedio de Loren.' }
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
    loreBlurb: 'Bastión amurallado de la humanidad y cuna de los Dark Knights y Dark Wizards. Su plaza resiste el avance de las bestias de Kundun.',
    bossName: 'Lich de Lorencia',
    loreEntryId: 'lore_reg_lorencia',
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
    bounds: WORLD_BOUNDS,
    spawn: { ...P('lorencia', 135, 131), yaw: Math.PI * 0.5 },
    safeRadius: 24,
    architecture: 'lorencia',
    portals: [
      { id: 'to_elb', target: 'elbeland',    label: 'Portal a Elbeland (Niv. 8+)',        ...P('lorencia', 117, 129), color: '#c084fc' },
      { id: 'to_dun', target: 'dungeon',     label: 'Catacumbas de Dungeon (Niv. 12+)',   ...P('lorencia', 128, 145), color: '#fb7185' },
      { id: 'to_noria', target: 'noria',     label: 'Portal a Noria (Niv. 14+)',          ...P('lorencia', 150, 129), color: '#4ade80' },
      { id: 'to_devias', target: 'devias',   label: 'Portal a Devias (Niv. 24+)',         ...P('lorencia', 134, 146), color: '#60a5fa' },
      { id: 'to_bc', target: 'bloodcastle',  label: 'Mazmorra: Blood Castle (Niv. 18+)',  ...P('lorencia', 146, 118), color: '#ff4d4d' },
      { id: 'to_market', target: 'lorenmarket', label: 'Loren Market (Comercio Seguro)',  ...P('lorencia', 139, 139), color: '#fbbf24' },
      { id: 'to_arena', target: 'arena',     label: 'Stadium / Arena (Niv. 15+)',         ...P('lorencia', 124, 123), color: '#f97316' },
      { id: 'to_crywolf', target: 'crywolf', label: 'Fortaleza de Crywolf (Niv. 35+)',    ...P('lorencia', 148, 139), color: '#38bdf8' }
    ],
    npcs: [
      { id: 'npc_commander',   name: 'Comandante Liam',       title: 'Guardia de Lorencia',                  ...P('lorencia', 138, 131), role: 'quest',   modelKey: 'npc_commander',    color: '#d4af37', quests: ['q_lor_1', 'q_lor_2', 'q_lor_3', 'q_main_2', 'q_bc_1'] },
      { id: 'npc_lumen',       name: 'Lumen la Tabernera',    title: 'Bar de Lorencia • Pociones y Frascos', ...P('lorencia', 123.55, 135.4), yaw: 0, yOffset: 1.05, role: 'shop', modelKey: 'npc_christine', color: '#38bdf8', quests: ['q_side_box'] },
      { id: 'npc_pasi',        name: 'Pasi el Mago',          title: 'Maestro Arcano de Lorencia',  ...P('lorencia', 130, 129), role: 'quest',   modelKey: 'npc_wizard',       color: '#818cf8', quests: ['q_main_3', 'q_side_pasi'] },
      { id: 'npc_hanzo',       name: 'Hanzo el Herrero',      title: 'Forja Real de Lorencia',      ...P('lorencia', 141, 131), role: 'quest',   modelKey: 'npc_smith',        color: '#f97316', quests: ['q_side_hanzo'] },
      { id: 'npc_goblin',      name: 'Chaos Goblin',          title: 'Maestro de la Chaos Machine', ...P('lorencia', 132, 134), role: 'chaos',   modelKey: 'npc_goblin',       color: '#fbbf24', quests: ['q_chaos_1'] },
      { id: 'npc_auction',     name: 'Subastador Hans',       title: 'Casa de Subastas',            ...P('lorencia', 142, 135), role: 'auction', modelKey: 'npc_auction',      color: '#60a5fa', quests: [] },
      { id: 'npc_lugard',      name: 'Archivista Lugard',     title: 'Cronista del Continente MU',  ...P('lorencia', 137, 137), role: 'lore',    modelKey: 'npc_lugard',       color: '#fde047', quests: ['q_lore_1', 'q_lore_2', 'q_lore_3'] },
      { id: 'npc_archangel',   name: 'Mensajero del Arcángel',title: 'Buscador de Bandas & Raids',  ...P('lorencia', 145, 123), role: 'dungeon', modelKey: 'npc_archangel',    color: '#fde047', quests: ['q_kalima_1', 'q_kanturu_1'] },
      { id: 'npc_battlemaster',name: 'Mariscal de Loren',     title: 'Campo de Batalla PvP',        ...P('lorencia', 130, 121), role: 'pvp',          modelKey: 'npc_battlemaster', color: '#f87171', quests: ['q_pvp_1'] },
      { id: 'npc_phantom',     name: 'Soldado Fantasma',      title: 'Bendición de Inicio (Nv. 1–25)', ...P('lorencia', 135, 126), role: 'phantom_buff', modelKey: 'npc_elf',          color: '#67e8f9', quests: [] },
      { id: 'npc_moss',        name: 'Mercader Moss',         title: 'Cofres Misteriosos S6 (Zen)', ...P('lorencia', 140, 127), role: 'moss',         modelKey: 'npc_raul',         color: '#f59e0b', quests: [] }
    ],
    spotHints: [
      { name: 'Pradera Este & Sur (Spider / Budge / Bull)', bonus: '+25% Zen y Pociones', color: '#facc15' },
      { name: 'Cementerio Norte (Giants & Skeletons)', bonus: '+16% Drop de Joyas', color: '#38bdf8' },
      { name: 'Santuario Noroeste (Lich Élite)', bonus: '+Equipo Raro y Box of Kundun', color: '#c084fc' }
    ],
    spawns: [
      S('lorencia', 172, 136, 10, 'spider',       5),
      S('lorencia', 181, 131, 11, 'budge_dragon', 6),
      S('lorencia', 176, 103, 12, 'budge_dragon', 6),
      S('lorencia', 135, 86,  12, 'bull_fighter', 6),
      S('lorencia', 150, 78,  12, 'bull_fighter', 5),
      S('lorencia', 92,  128, 11, 'bull_fighter', 6),
      S('lorencia', 86,  148, 12, 'giant_lor',    5),
      S('lorencia', 135, 175, 12, 'skeleton_war', 6),
      S('lorencia', 158, 172, 12, 'skeleton_war', 5),
      S('lorencia', 112, 168, 11, 'giant_lor',    4),
      S('lorencia', 98,  168, 10, 'lich_elite',   2)
    ]
  },

  elbeland: {
    id: 'elbeland',
    name: 'Elbeland',
    subtitle: 'Valle de las Invocadoras (Niv. 8–18)',
    loreBlurb: 'Aldea crepuscular de puentes tallados y brumas violetas donde las Invocadoras custodian los antiguos sellos de sangre.',
    bossName: 'Golem Tótem Ancestral',
    loreEntryId: 'lore_reg_elbeland',
    type: 'open',
    reqLv: 6,
    repId: 'elbeland',
    groundTex: 'grass',
    roadTex: 'cobble',
    skyTop: [0.09, 0.08, 0.24],
    skyHorizon: [0.44, 0.30, 0.50],
    fogColor: [0.18, 0.16, 0.28],
    fogDensity: 0.0070,
    sunDir: [0.46, 0.48, 0.52],
    sunColor: [0.96, 0.86, 1.0],
    ambient: [0.34, 0.31, 0.42],
    skyStyle: 'arcane_nebula',
    weather: 'pollen',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('elbeland', 61, 201), yaw: Math.PI },
    safeRadius: 22,
    architecture: 'elbeland',
    portals: [
      { id: 'elb_to_lor', target: 'lorencia',       label: 'Regresar a Lorencia',         ...P('elbeland', 58, 208), color: '#f5b041' },
      { id: 'elb_to_dun', target: 'dungeon',        label: 'Catacumbas de Dungeon',       ...P('elbeland', 64, 205), color: '#fb7185' },
      { id: 'elb_to_it',  target: 'illusiontemple', label: 'Evento: Illusion Temple (30+)', ...P('elbeland', 65, 198), color: '#38bdf8' }
    ],
    npcs: [
      { id: 'npc_rhea',      name: 'Sacerdotisa Rhea',    title: 'Hermandad de Elbeland',   ...P('elbeland', 58, 199), role: 'quest',     modelKey: 'npc_christine', color: '#c084fc', quests: ['q_elb_1', 'q_elb_2', 'q_main_elb'] },
      { id: 'npc_marce',     name: 'Erudito Marce',       title: 'Sellos Antiguos',         ...P('elbeland', 61, 205), role: 'quest',     modelKey: 'npc_wizard',    color: '#818cf8', quests: ['q_elb_3'] },
      { id: 'npc_silvia',    name: 'Silvia la Mercader',  title: 'Pociones de Elbeland',    ...P('elbeland', 58, 205), role: 'shop',      modelKey: 'npc_elf_merchant', color: '#38bdf8', quests: [] },
      { id: 'npc_vault_elb', name: 'Guardián del Baúl',   title: 'Bóveda de Elbeland',             ...P('elbeland', 56, 199), role: 'inventory',    modelKey: 'npc_vault', color: '#facc15', quests: [] },
      { id: 'npc_phantom',   name: 'Soldado Fantasma',    title: 'Bendición de Inicio (Nv. 1–25)', ...P('elbeland', 64, 200), role: 'phantom_buff', modelKey: 'npc_elf',   color: '#67e8f9', quests: [] },
      { id: 'npc_moss',      name: 'Mercader Moss',       title: 'Cofres Misteriosos S6 (Zen)',    ...P('elbeland', 61, 198), role: 'moss',         modelKey: 'npc_raul',  color: '#f59e0b', quests: [] }
    ],
    spawns: [
      S('elbeland', 52,  160, 11, 'strange_rabbit',     6),
      S('elbeland', 52,  151, 11, 'strange_rabbit',     5),
      S('elbeland', 106, 217, 12, 'polluted_butterfly', 6),
      S('elbeland', 106, 202, 12, 'polluted_butterfly', 5),
      S('elbeland', 100, 187, 11, 'cursed_lich',        5),
      S('elbeland', 91,  136, 11, 'captain_grizzly',    5),
      S('elbeland', 136, 142, 8,  'totem_golem',        1)
    ]
  },

  dungeon: {
    id: 'dungeon',
    name: 'Catacumbas de Dungeon',
    subtitle: 'Necrópolis Subterránea (Niv. 12–24)',
    loreBlurb: 'Laberinto de piedra bajo Lorencia iluminado por antorchas perpetuas. Aquí acecha Gorgon junto a sus legiones no-muertas.',
    bossName: 'Gorgon, Señor de las Catacumbas',
    loreEntryId: 'lore_reg_dungeon',
    type: 'open',
    reqLv: 10,
    repId: 'lorencia',
    groundTex: 'darkstone',
    roadTex: 'cobble',
    skyTop: [0.06, 0.04, 0.07],
    skyHorizon: [0.22, 0.11, 0.09],
    fogColor: [0.10, 0.07, 0.08],
    fogDensity: 0.0110,
    sunDir: [0.28, 0.72, 0.34],
    sunColor: [0.95, 0.72, 0.52],
    ambient: [0.34, 0.28, 0.26],
    skyStyle: 'infernal',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('dungeon', 232, 126), yaw: -Math.PI * 0.5 },
    safeRadius: 12,
    architecture: 'dungeon',
    portals: [
      { id: 'dun_to_lor', target: 'lorencia',    label: 'Subir a Lorencia',         ...P('dungeon', 238, 124), color: '#f5b041' },
      { id: 'dun_to_nor', target: 'noria',       label: 'Sendero hacia Noria',      ...P('dungeon', 226, 127), color: '#4ade80' },
      { id: 'dun_to_ds',  target: 'devilsquare', label: 'Evento: Devil Square (15+)',...P('dungeon', 229, 121), color: '#ef4444' }
    ],
    npcs: [
      { id: 'npc_derik',  name: 'Explorador Derik',  title: 'Superviviente de Lorencia', ...P('dungeon', 229, 124), role: 'quest',   modelKey: 'npc_commander', color: '#f59e0b', quests: ['q_dun_1', 'q_dun_2', 'q_main_4'] },
      { id: 'npc_charon', name: 'Caronte el Barquero',title: 'Guardián de Devil Square',  ...P('dungeon', 229, 122), role: 'dungeon', modelKey: 'npc_charon',    color: '#c084fc', quests: ['q_dun_3'] }
    ],
    spawns: [
      S('dungeon', 212, 115, 8,  'hell_hound',      5),
      S('dungeon', 217, 115, 9,  'cyclops',         5),
      S('dungeon', 214, 121, 9,  'ghost_dun',       5),
      S('dungeon', 205, 124, 9,  'dark_knight_mob', 6),
      S('dungeon', 187, 127, 9,  'dark_knight_mob', 5),
      S('dungeon', 166, 118, 9,  'cyclops',         4),
      S('dungeon', 157, 121, 6,  'gorgon_boss',     1)
    ]
  },

  noria: {
    id: 'noria',
    name: 'Bosque de Noria',
    subtitle: 'Santuario Élfico (Niv. 15–26)',
    loreBlurb: 'Santuario inmortal de las Fairy Elves bajo un velo de auroras esmeralda, donde late la Chaos Machine ancestral.',
    bossName: 'Agon, Guardián del Bosque',
    loreEntryId: 'lore_reg_noria',
    type: 'open',
    reqLv: 12,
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
    bounds: WORLD_BOUNDS,
    spawn: { ...P('noria', 174, 123), yaw: 0.25 },
    safeRadius: 20,
    architecture: 'noria',
    portals: [
      { id: 'to_lor',  target: 'lorencia', label: 'Regresar a Lorencia',         ...P('noria', 169, 118), color: '#f5b041' },
      { id: 'to_dev',  target: 'devias',   label: 'Portal a Devias (Niv. 24+)',  ...P('noria', 186, 118), color: '#60a5fa' },
      { id: 'to_aida', target: 'aida',     label: 'Bosque de Aida (Niv. 36+)',   ...P('noria', 184, 128), color: '#34d399' }
    ],
    npcs: [
      { id: 'npc_eo',          name: 'Centinela Eo',          title: 'Cónclave de Noria',       ...P('noria', 176, 119), role: 'quest', modelKey: 'npc_eo',           color: '#4ade80', quests: ['q_nor_1', 'q_nor_2', 'q_main_5'] },
      { id: 'npc_lumen_nor',   name: 'Mercader Élfica Lala',  title: 'Pociones y Botánica',     ...P('noria', 172, 117), role: 'shop',  modelKey: 'npc_elf_merchant', color: '#38bdf8', quests: [] },
      { id: 'npc_lyra',        name: 'Anciana Lyra',          title: 'Guardiana del Árbol',     ...P('noria', 178, 123), role: 'lore',  modelKey: 'npc_elf',          color: '#86efac', quests: ['q_nor_3'] },
      { id: 'npc_goblin_noria',name: 'Chaos Goblin Ancestral',title: 'Forja de Alas S6',               ...P('noria', 180, 102), role: 'chaos',        modelKey: 'npc_goblin_noria', color: '#fbbf24', quests: [] },
      { id: 'npc_phantom',     name: 'Soldado Fantasma',      title: 'Bendición de Inicio (Nv. 1–25)', ...P('noria', 171, 123), role: 'phantom_buff', modelKey: 'npc_elf',          color: '#67e8f9', quests: [] }
    ],
    spawns: [
      S('noria', 150, 121, 11, 'noria_goblin',   6),
      S('noria', 148, 98,  12, 'chain_scorpion', 6),
      S('noria', 174, 144, 12, 'beetle_mon',     6),
      S('noria', 156, 142, 12, 'forest_monster', 6),
      S('noria', 214, 122, 12, 'stone_golem',    6),
      S('noria', 212, 98,  12, 'stone_golem',    5),
      S('noria', 174, 68,  11, 'forest_monster', 4),
      S('noria', 168, 56,  11, 'agon_elite',     3)
    ]
  },

  devias: {
    id: 'devias',
    name: 'Ciudadela de Devias',
    subtitle: 'Tierras Heladas (Niv. 22–34)',
    loreBlurb: 'Fortaleza glacial bajo auroras boreales, sede de la Capilla de Sevina y punto de partida hacia la temida Torre Perdida.',
    bossName: 'Ice Queen',
    loreEntryId: 'lore_reg_devias',
    type: 'open',
    reqLv: 20,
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
    bounds: WORLD_BOUNDS,
    spawn: { ...P('devias', 219, 24), yaw: Math.PI },
    safeRadius: 22,
    architecture: 'devias',
    portals: [
      { id: 'to_lor', target: 'lorencia',  label: 'Regresar a Lorencia',             ...P('devias', 221, 31), color: '#f5b041' },
      { id: 'to_lt',  target: 'losttower', label: 'Portal a Torre Perdida (Niv. 26+)',...P('devias', 208, 29), color: '#f97316' },
      { id: 'to_kal', target: 'kalima',    label: 'Banda: Santuario de Kalima',      ...P('devias', 213, 31), color: '#a855f7' },
      { id: 'to_rak', target: 'raklion',   label: 'Glaciar de Raklion (Selupan 54+)',...P('devias', 225, 24), color: '#38bdf8' }
    ],
    npcs: [
      { id: 'npc_zienna',    name: 'Capitana Zienna',     title: 'Centinelas de Devias',      ...P('devias', 217, 27), role: 'quest', modelKey: 'npc_zienna',        color: '#60a5fa', quests: ['q_dev_1', 'q_dev_2', 'q_main_6'] },
      { id: 'npc_sevina',    name: 'Sacerdotisa Sevina',  title: 'Evolución y Honor MU',      ...P('devias', 210, 25), role: 'quest', modelKey: 'npc_sevina',        color: '#fde047', quests: ['q_dev_sevina'] },
      { id: 'npc_isabel',    name: 'Maga Isabel',         title: 'Círculo de Hielo',          ...P('devias', 215, 34), role: 'quest', modelKey: 'npc_snow_wizard',   color: '#93c5fd', quests: ['q_dev_isabel'] },
      { id: 'npc_marlon',    name: 'Maestro Marlon',      title: 'Maestro del Combo MU',      ...P('devias', 225, 31), role: 'quest', modelKey: 'npc_marlon',        color: '#f59e0b', quests: ['q_dev_marlon'] },
      { id: 'npc_lumen_dev', name: 'Intendente Caren',    title: 'Pociones y Frascos',        ...P('devias', 222, 27), role: 'shop',  modelKey: 'npc_snow_merchant', color: '#38bdf8', quests: [] }
    ],
    spawns: [
      S('devias', 221, 78,  12, 'ice_monster',    6),
      S('devias', 206, 82,  12, 'devias_worm',    6),
      S('devias', 167, 36,  12, 'assassin_dev',   6),
      S('devias', 164, 58,  12, 'devias_hommerd', 6),
      S('devias', 240, 104, 11, 'yeti_dev',       7),
      S('devias', 178, 72,  12, 'yeti_dev',       6),
      S('devias', 144, 26,  11, 'assassin_dev',   4),
      S('devias', 126, 26,  11, 'ice_queen',      3)
    ]
  },

  losttower: {
    id: 'losttower',
    name: 'Torre Perdida',
    subtitle: 'Bastión de Ceniza (Niv. 26–38)',
    loreBlurb: 'Observatorio arcano desgarrado por una fisura infernal. Entre sus braseros y sombras reina el colosal Balrog.',
    bossName: 'Balrog, Señor de la Torre',
    loreEntryId: 'lore_reg_losttower',
    type: 'open',
    reqLv: 25,
    repId: 'devias',
    groundTex: 'darkstone',
    roadTex: 'darkstone',
    skyTop: [0.09, 0.04, 0.11],
    skyHorizon: [0.36, 0.14, 0.12],
    fogColor: [0.16, 0.09, 0.10],
    fogDensity: 0.0088,
    sunDir: [0.32, 0.56, -0.45],
    sunColor: [1.0, 0.68, 0.46],
    ambient: [0.34, 0.25, 0.26],
    skyStyle: 'infernal',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('losttower', 208, 81), yaw: Math.PI },
    safeRadius: 15,
    architecture: 'losttower',
    portals: [
      { id: 'lt_to_dev', target: 'devias', label: 'Descender a Devias',           ...P('losttower', 205, 73), color: '#60a5fa' },
      { id: 'lt_to_atl', target: 'atlans', label: 'Portal a Atlans (Niv. 32+)',   ...P('losttower', 211, 73), color: '#22d3ee' }
    ],
    npcs: [
      { id: 'npc_vael',  name: 'Caballero Vael', title: 'Centinela de la Torre',  ...P('losttower', 208, 76), role: 'quest', modelKey: 'npc_commander', color: '#f97316', quests: ['q_lt_1', 'q_lt_2', 'q_main_7'] },
      { id: 'npc_julia', name: 'Mística Julia',  title: 'Cartógrafa de Portales', ...P('losttower', 211, 79), role: 'map',   modelKey: 'npc_julia',     color: '#38bdf8', quests: ['q_lt_3'] }
    ],
    spawns: [
      // Lost Tower 1
      S('losttower', 217, 76,  8,  'lt_shadow',    6),
      S('losttower', 208, 100, 9,  'death_cow',    6),
      S('losttower', 220, 94,  9,  'lt_devil',     6),
      S('losttower', 199, 52,  9,  'lt_devil',     5),
      S('losttower', 196, 124, 9,  'death_knight', 6),
      S('losttower', 226, 91,  9,  'death_knight', 5),
      S('losttower', 229, 43,  6,  'balrog_boss',  1),
      // Lost Tower 2–7 (multi-floor exploration via Louis Gate.txt portals!)
      S('losttower', 222, 225, 8,  'lt_shadow',    5),
      S('losttower', 190, 198, 8,  'death_cow',    5),
      S('losttower', 104, 195, 8,  'death_cow',    5),
      S('losttower', 122, 226, 8,  'lt_devil',     5),
      S('losttower', 108, 109, 8,  'lt_devil',     5),
      S('losttower', 127, 121, 8,  'death_knight', 5),
      S('losttower', 132, 34,  8,  'death_knight', 5),
      S('losttower', 30,  32,  8,  'death_knight', 5),
      S('losttower', 24,  140, 8,  'death_knight', 6),
      S('losttower', 32,  211, 7,  'balrog_boss',  1)
    ]
  },

  atlans: {
    id: 'atlans',
    name: 'Reino de Atlans',
    subtitle: 'Ciudad Sumergida (Niv. 32–44)',
    loreBlurb: 'Antigua urbe costera preservada bajo el océano por magia protectora, iluminada por corales vivos y custodiada por la Hidra.',
    bossName: 'Hidra de las Profundidades',
    loreEntryId: 'lore_reg_atlans',
    type: 'open',
    reqLv: 30,
    repId: 'atlans',
    groundTex: 'moss',
    roadTex: 'ice',
    skyTop: [0.02, 0.14, 0.28],
    skyHorizon: [0.10, 0.44, 0.56],
    fogColor: [0.07, 0.24, 0.34],
    fogDensity: 0.0085,
    sunDir: [0.22, 0.85, 0.32],
    sunColor: [0.68, 0.96, 1.0],
    ambient: [0.24, 0.40, 0.48],
    skyStyle: 'underwater',
    weather: 'bubbles',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('atlans', 20, 20), yaw: Math.PI * 0.25 },
    safeRadius: 16,
    architecture: 'atlans',
    portals: [
      { id: 'atl_to_lt',  target: 'losttower', label: 'Regresar a Torre Perdida',   ...P('atlans', 16, 13), color: '#f97316' },
      { id: 'atl_to_tar', target: 'tarkan',    label: 'Portal a Tarkan (Niv. 40+)', ...P('atlans', 28, 19), color: '#fb923c' }
    ],
    npcs: [
      { id: 'npc_thalassa', name: 'Navegante Thalassa', title: 'Expedición de Atlans', ...P('atlans', 22, 16), role: 'quest', modelKey: 'npc_julia',         color: '#22d3ee', quests: ['q_atl_1', 'q_atl_2', 'q_main_8'] },
      { id: 'npc_coral',    name: 'Comerciante Coral',  title: 'Suministros Abisales', ...P('atlans', 16, 19), role: 'shop',  modelKey: 'npc_snow_merchant', color: '#38bdf8', quests: [] }
    ],
    spawns: [
      S('atlans', 40, 25, 10, 'atlans_bahamut',  7),
      S('atlans', 34, 34, 10, 'atlans_bahamut',  6),
      S('atlans', 19, 46, 10, 'atlans_vepar',    6),
      S('atlans', 49, 13, 10, 'atlans_vepar',    6),
      S('atlans', 70, 37, 11, 'silver_valkyrie', 6),
      S('atlans', 37, 55, 11, 'silver_valkyrie', 5),
      S('atlans', 28, 73, 10, 'lizard_king',     5),
      S('atlans', 76, 49, 7,  'hydra_boss',      1)
    ]
  },

  tarkan: {
    id: 'tarkan',
    name: 'Desierto de Tarkan',
    subtitle: 'Cañones Malditos (Niv. 40–52)',
    loreBlurb: 'Valle abrasado por el fuego antiguo de la guerra contra Kundun. Sus arenas rojas pertenecen a Mutantes, Tantallos y al tirano Zaikan.',
    bossName: 'Zaikan, Tirano del Desierto',
    loreEntryId: 'lore_reg_tarkan_icarus',
    type: 'open',
    reqLv: 38,
    repId: 'tarkan',
    groundTex: 'grass',
    roadTex: 'cobble',
    skyTop: [0.27, 0.33, 0.46],
    skyHorizon: [0.93, 0.59, 0.31],
    fogColor: [0.82, 0.54, 0.32],
    fogDensity: 0.027,
    sunDir: [0.64, 0.56, 0.36],
    sunColor: [1.0, 0.84, 0.58],
    ambient: [0.42, 0.30, 0.22],
    skyStyle: 'desert',
    weather: 'sand',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('tarkan', 200, 58), yaw: -Math.PI * 0.5 },
    safeRadius: 18,
    architecture: 'tarkan',
    portals: [
      { id: 'tar_to_atl', target: 'atlans',  label: 'Regresar a Atlans',              ...P('tarkan', 205, 55), color: '#22d3ee' },
      { id: 'tar_to_ica', target: 'icarus',  label: 'Ascender a Ícaro (Niv. 48+)',    ...P('tarkan', 199, 52), color: '#93c5fd' },
      { id: 'tar_to_kar', target: 'karutan', label: 'Cañón de Karutan (Niv. 42+)',    ...P('tarkan', 193, 62), color: '#f59e0b' }
    ],
    npcs: [
      { id: 'npc_kaelen', name: 'Vigía Kaelen',       title: 'Nómadas de Tarkan',   ...P('tarkan', 196, 55), role: 'quest', modelKey: 'npc_battlemaster', color: '#fb923c', quests: ['q_tar_1', 'q_tar_2', 'q_main_9'] },
      { id: 'npc_oasis',  name: 'Mercader del Oasis', title: 'Caravana de Tarkan',  ...P('tarkan', 202, 61), role: 'shop',  modelKey: 'npc_raul',         color: '#facc15', quests: [] }
    ],
    spawns: [
      S('tarkan', 151, 55,  11, 'tarkan_mutant',    6),
      S('tarkan', 145, 43,  11, 'iron_wheel',       6),
      S('tarkan', 142, 70,  11, 'bloody_wolf',      6),
      S('tarkan', 190, 109, 11, 'bloody_wolf',      5),
      S('tarkan', 112, 37,  11, 'tarkan_tantallos', 6),
      S('tarkan', 106, 67,  11, 'beam_knight',      5),
      S('tarkan', 88,  94,  7,  'zaikan_boss',      1)
    ]
  },

  icarus: {
    id: 'icarus',
    name: 'Cielos de Ícaro',
    subtitle: 'Fortaleza Celestial (Niv. 48–60)',
    loreBlurb: 'Pasarelas etéreas suspendidas sobre el mar de nubes bajo constelaciones vivas. Hogar del legendario Fénix de la Oscuridad.',
    bossName: 'Fénix de la Oscuridad',
    loreEntryId: 'lore_boss_zaikan_phoenix',
    type: 'open',
    reqLv: 46,
    repId: 'archangel',
    groundTex: 'rune',
    roadTex: 'ice',
    skyTop: [0.02, 0.06, 0.18],
    skyHorizon: [0.14, 0.34, 0.56],
    fogColor: [0.06, 0.14, 0.28],
    fogDensity: 0.0056,
    sunDir: [0.34, 0.68, 0.44],
    sunColor: [0.84, 0.94, 1.0],
    ambient: [0.34, 0.40, 0.52],
    skyStyle: 'arctic_aurora',
    weather: 'arcane',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('icarus', 14, 12), yaw: Math.PI * 0.92 },
    safeRadius: 12,
    architecture: 'icarus',
    portals: [
      { id: 'ica_to_tar', target: 'tarkan',  label: 'Descender a Tarkan',                ...P('icarus', 13, 19), color: '#fb923c' },
      { id: 'ica_to_kan', target: 'kanturu', label: 'Banda Master: Kanturu',             ...P('icarus', 19, 16), color: '#22d3ee' },
      { id: 'ica_to_swp', target: 'swamp',   label: 'Swamp of Calmness (Medusa 52+)',    ...P('icarus', 16, 10), color: '#a855f7' }
    ],
    npcs: [
      { id: 'npc_aethel', name: 'Serafín Aethel',     title: 'Custodio Celestial',    ...P('icarus', 19, 13), role: 'quest', modelKey: 'npc_archangel', color: '#fde047', quests: ['q_ica_1', 'q_ica_2', 'q_lor_10'] },
      { id: 'npc_orin',   name: 'Sabio Orin',         title: 'Alquimista de Alas Lv3',...P('icarus', 13, 16), role: 'chaos', modelKey: 'npc_marlon',    color: '#93c5fd', quests: [] }
    ],
    spawns: [
      S('icarus', 28, 25, 7,  'icarus_alquamos', 5),
      S('icarus', 19, 34, 7,  'mega_crust',      5),
      S('icarus', 34, 28, 7,  'queen_rainier',   5),
      S('icarus', 40, 28, 7,  'queen_rainier',   5),
      S('icarus', 61, 31, 8,  'great_drakan',    5),
      S('icarus', 82, 34, 8,  'phantom_knight',  5),
      S('icarus', 82, 46, 8,  'phantom_knight',  4),
      S('icarus', 70, 76, 6,  'phoenix_boss',    1)
    ]
  },

  bloodcastle: {
    id: 'bloodcastle',
    name: 'Blood Castle',
    subtitle: 'Mazmorra Instanciada (Niv. 18+)',
    loreBlurb: 'El legendario Puente de Sangre donde los Arcángeles sellaron su Espada Divina tras la Puerta de Cristal.',
    bossName: 'Guardián del Puente',
    loreEntryId: 'lore_archangel_oath',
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
    bounds: WORLD_BOUNDS,
    spawn: { ...P('bloodcastle', 14, 12), yaw: Math.PI },
    safeRadius: 8,
    architecture: 'bloodcastle',
    portals: [
      { id: 'exit_bc', target: 'lorencia', label: 'Salir a Lorencia', ...P('bloodcastle', 11, 8), color: '#f5b041' }
    ],
    npcs: [
      { id: 'npc_bc_angel', name: 'Arcángel Herido', title: 'Misión de Blood Castle', ...P('bloodcastle', 14, 8), role: 'quest', modelKey: 'npc_bc_angel', color: '#fde047', quests: ['q_bc_1'] }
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
    subtitle: 'Banda / Raid — Trono de Kundun (Niv. 38+)',
    loreBlurb: 'El octavo abismo dimensional donde Lord of Kundun concentra las sombras robadas del Imperio de MU.',
    bossName: 'Lord of Kundun',
    loreEntryId: 'lore_boss_kundun_selupan',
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
    bounds: WORLD_BOUNDS,
    spawn: { ...P('kalima', 13, 19), yaw: Math.PI * 0.5 },
    safeRadius: 8,
    architecture: 'kalima',
    portals: [
      { id: 'exit_kal', target: 'lorencia',    label: 'Portal a Lorencia',          ...P('kalima', 13, 14), color: '#f5b041' },
      { id: 'kal_to_cc',target: 'chaoscastle', label: 'Evento: Chaos Castle (20+)', ...P('kalima', 17, 14), color: '#c084fc' }
    ],
    npcs: [
      { id: 'npc_lemuria_echo', name: 'Eco de Lemuria', title: 'Testigo del Octavo Sello', ...P('kalima', 17, 19), role: 'quest', modelKey: 'npc_sevina', color: '#c084fc', quests: ['q_kalima_1', 'q_lor_11'] }
    ],
    spawns: [
      S('kalima', 34,  16, 6.5, 'kalima_aegis',    4),
      S('kalima', 66,  14, 6.5, 'kalima_guard',    4),
      S('kalima', 104, 18, 6.5, 'kalima_necron',   4),
      S('kalima', 116, 46, 5.5, 'kalima_schriker', 4),
      S('kalima', 112, 86, 1.0, 'kundun_boss',     1)
    ]
  },

  kanturu: {
    id: 'kanturu',
    name: 'Ruinas de Kanturu',
    subtitle: 'Banda Endgame — Torre de Maya y Nightmare (Niv. 50+)',
    loreBlurb: 'Antigua torre de refinación donde nacen las Joyas de Armonía, custodiada por Kentauros, Genociders y el temible Nightmare de Maya.',
    bossName: 'Nightmare (Mano de Maya)',
    loreEntryId: 'lore_boss_kundun_selupan',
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
    bounds: WORLD_BOUNDS,
    spawn: { ...P('kanturu', 28, 218), yaw: Math.PI * 0.5 },
    safeRadius: 12,
    architecture: 'kanturu',
    portals: [
      { id: 'exit_kan',   target: 'lorencia',       label: 'Portal a Lorencia',                  ...P('kanturu', 19, 214), color: '#f5b041' },
      { id: 'kan_to_rel', target: 'kanturu_relics', label: 'Kanturu Relics (Niv. 44+)',          ...P('kanturu', 24, 212), color: '#38bdf8' },
      { id: 'kan_to_rak', target: 'raklion',        label: 'Glaciar de Raklion (Niv. 54+)',      ...P('kanturu', 29, 212), color: '#7dd3fc' },
      { id: 'kan_to_vul', target: 'vulcanus',       label: 'Vulcanus Gens PvP (Niv. 46+)',       ...P('kanturu', 32, 214), color: '#f97316' }
    ],
    npcs: [
      { id: 'npc_elpis', name: 'Elpis de la Refinería', title: 'Guardiana de la Armonía', ...P('kanturu', 27, 220), role: 'chaos', modelKey: 'npc_elpis', color: '#22d3ee', quests: ['q_kanturu_1', 'q_lor_12'] }
    ],
    spawns: [
      S('kanturu', 44,  222, 7.5, 'kanturu_wolf',      4),
      S('kanturu', 66,  228, 8.0, 'kanturu_satyros',   4),
      S('kanturu', 90,  231, 8.0, 'kanturu_kentauros', 4),
      S('kanturu', 110, 228, 7.5, 'kanturu_berserker', 4),
      S('kanturu', 123, 224, 7.5, 'kanturu_twin',      4),
      S('kanturu', 132, 210, 7.0, 'kanturu_genocider', 4)
    ]
  },

  loren_pvp: {
    id: 'loren_pvp',
    name: 'Valle de Loren (PvP)',
    subtitle: 'Campo de Batalla de Facciones & Asedio (Castle Siege)',
    loreBlurb: 'Fortaleza real disputada cada día entre la Alianza de la Luz y la Legión de Kundun por la corona del continente.',
    bossName: 'Campeones Rivales PvP',
    loreEntryId: 'lore_loren_war',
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
    bounds: WORLD_BOUNDS,
    spawn: { ...P('loren_pvp', 95, 38), yaw: Math.PI },
    safeRadius: 10,
    architecture: 'loren_pvp',
    portals: [
      { id: 'exit_pvp',   target: 'lorencia',     label: 'Abandonar Campo de Batalla',       ...P('loren_pvp', 95, 26), color: '#f5b041' },
      { id: 'pvp_to_lot', target: 'landoftrials', label: 'Land of Trials (Erohim 50+)',      ...P('loren_pvp', 102, 34), color: '#f59e0b' },
      { id: 'pvp_to_cw',  target: 'crywolf',      label: 'Fortaleza de Crywolf (Niv. 35+)',  ...P('loren_pvp', 88, 34), color: '#38bdf8' }
    ],
    capturePoints: [
      { id: 'cp_south',  role: 'switch', name: 'Switch Sur (Puente de Loren)', ...P('loren_pvp', 95, 62),  owner: 'neutral', progress: 0 },
      { id: 'cp_center', role: 'seal',   name: 'Altar del Sello Real',         ...P('loren_pvp', 95, 98),  owner: 'neutral', progress: 0 },
      { id: 'cp_north',  role: 'switch', name: 'Switch Norte (Puerta Dragón)', ...P('loren_pvp', 95, 146), owner: 'neutral', progress: 0 }
    ],
    npcs: [
      { id: 'npc_loren_herald', name: 'Heraldo del Asedio', title: 'Cronista de Loren', ...P('loren_pvp', 91, 35), role: 'shop', modelKey: 'npc_battlemaster', color: '#f87171', quests: ['q_pvp_1', 'q_pvp_2'] }
    ],
    spawns: [
      S('loren_pvp', 88,  56,  7.0, 'pvp_dk',  3),
      S('loren_pvp', 104, 84,  7.5, 'pvp_dw',  3),
      S('loren_pvp', 95,  108, 7.0, 'pvp_elf', 2),
      S('loren_pvp', 95,  142, 7.0, 'pvp_rf',  2)
    ]
  },

  // =========================================================================
  // LOUIS S6 UPDATE 43 — 13 MAPAS AUTÉNTICOS FALTANTES + MAPAS DE EVENTOS
  // =========================================================================
  arena: {
    id: 'arena',
    name: 'Stadium / Arena',
    subtitle: 'Coliseo de Entrenamiento S6 (Niv. 15+)',
    loreBlurb: 'El legendario estadio de MU Online con corrales cerrados para entrenamiento intensivo y combates de exhibición.',
    bossName: 'Campeón del Stadium',
    loreEntryId: 'lore_loren_war',
    type: 'open',
    reqLv: 15,
    repId: 'pvp',
    groundTex: 'grass',
    roadTex: 'cobble',
    skyTop: [0.10, 0.22, 0.40],
    skyHorizon: [0.56, 0.46, 0.32],
    fogColor: [0.22, 0.24, 0.26],
    fogDensity: 0.0055,
    sunDir: [0.55, 0.62, 0.40],
    sunColor: [1.0, 0.94, 0.80],
    ambient: [0.38, 0.36, 0.34],
    skyStyle: 'twilight',
    weather: 'pollen',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('arena', 62, 115), yaw: -Math.PI * 0.5 },
    safeRadius: 10,
    architecture: 'arena',
    portals: [
      { id: 'ar_to_lor', target: 'lorencia',    label: 'Regresar a Lorencia',          ...P('arena', 66, 115), color: '#f5b041' },
      { id: 'ar_to_mkt', target: 'lorenmarket', label: 'Loren Market (Comercio)',      ...P('arena', 62, 121), color: '#fbbf24' }
    ],
    npcs: [
      { id: 'npc_arena_guard', name: 'Instructor del Stadium', title: 'Entrenamiento MU S6', ...P('arena', 64, 112), role: 'shop', modelKey: 'npc_commander', color: '#f97316', quests: [] }
    ],
    spawns: [
      S('arena', 44, 115, 7, 'bull_fighter',     6),
      S('arena', 34, 115, 7, 'dark_knight_mob',  6),
      S('arena', 62, 85,  7, 'tarkan_tantallos', 5),
      S('arena', 62, 145, 7, 'beam_knight',      4)
    ]
  },

  devilsquare: {
    id: 'devilsquare',
    name: 'Devil Square',
    subtitle: 'Evento Clásico MU S6 — 4 Oleadas Contrarreloj (Niv. 15+)',
    loreBlurb: 'La plaza infernal sellada por Caronte donde oleadas crecientes de demonios ponen a prueba el temple y la puntuación de cada grupo.',
    bossName: 'Señor de Devil Square',
    loreEntryId: 'lore_reg_dungeon',
    type: 'dungeon',
    reqLv: 15,
    repId: 'archangel',
    groundTex: 'darkstone',
    roadTex: 'lava',
    skyTop: [0.16, 0.02, 0.04],
    skyHorizon: [0.54, 0.12, 0.08],
    fogColor: [0.22, 0.06, 0.06],
    fogDensity: 0.0082,
    sunDir: [0.25, 0.60, -0.45],
    sunColor: [1.0, 0.56, 0.34],
    ambient: [0.36, 0.18, 0.18],
    skyStyle: 'infernal',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('devilsquare', 137, 95), yaw: Math.PI },
    safeRadius: 0,
    architecture: 'devilsquare',
    portals: [
      { id: 'ds_to_lor', target: 'lorencia', label: 'Salir a Lorencia', ...P('devilsquare', 124, 95), color: '#f5b041' }
    ],
    npcs: [
      { id: 'npc_ds_charon', name: 'Caronte (Devil Square)', title: 'Inicia Oleadas del Evento', ...P('devilsquare', 128, 95), role: 'dungeon', modelKey: 'npc_charon', color: '#ef4444', quests: [] }
    ],
    spawns: [
      S('devilsquare', 144, 95,  8, 'ds_hound',  4),
      S('devilsquare', 137, 85,  8, 'ds_hound',  4),
      S('devilsquare', 137, 105, 8, 'ds_knight', 3),
      S('devilsquare', 146, 104, 5, 'ds_boss',   1)
    ]
  },

  chaoscastle: {
    id: 'chaoscastle',
    name: 'Chaos Castle',
    subtitle: 'Evento Clásico MU S6 — Arena Colapsante Ancient (Niv. 20+)',
    loreBlurb: 'Fortaleza flotante sobre el abismo cuyos bordes se derrumban en 3 fases. Solo el último campeón en pie reclama el botín Ancient.',
    bossName: 'Campeón del Caos',
    loreEntryId: 'lore_boss_kundun_selupan',
    type: 'dungeon',
    reqLv: 20,
    repId: 'archangel',
    groundTex: 'rune',
    roadTex: 'darkstone',
    skyTop: [0.06, 0.02, 0.16],
    skyHorizon: [0.26, 0.10, 0.42],
    fogColor: [0.12, 0.06, 0.22],
    fogDensity: 0.0080,
    sunDir: [0.20, 0.65, -0.40],
    sunColor: [0.85, 0.72, 1.0],
    ambient: [0.30, 0.22, 0.40],
    skyStyle: 'arcane_nebula',
    weather: 'arcane',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('chaoscastle', 34, 92), yaw: 0 },
    safeRadius: 0,
    architecture: 'chaoscastle',
    portals: [
      { id: 'cc_to_lor', target: 'lorencia', label: 'Salir a Lorencia', ...P('chaoscastle', 24, 92), color: '#f5b041' }
    ],
    npcs: [
      { id: 'npc_cc_herald', name: 'Guardián del Caos', title: 'Inicia Chaos Castle (Ancient)', ...P('chaoscastle', 27, 92), role: 'dungeon', modelKey: 'npc_archangel', color: '#c084fc', quests: [] }
    ],
    spawns: [
      S('chaoscastle', 39, 92, 6, 'cc_guard',    4),
      S('chaoscastle', 36, 85, 6, 'cc_guard',    4),
      S('chaoscastle', 36, 96, 5, 'cc_champion', 1)
    ]
  },

  aida: {
    id: 'aida',
    name: 'Bosque de Aida',
    subtitle: 'Selva Maldita de Noria (Niv. 36–46)',
    loreBlurb: 'Más allá del límite sur de Noria yacen las ruinas selváticas donde Witch Queens y el bestial Hell Maine dominan el claro maldito.',
    bossName: 'Hell Maine (Jefe de Aida)',
    loreEntryId: 'lore_reg_noria',
    type: 'open',
    reqLv: 34,
    repId: 'noria',
    groundTex: 'moss',
    roadTex: 'cobble',
    skyTop: [0.04, 0.15, 0.18],
    skyHorizon: [0.18, 0.44, 0.36],
    fogColor: [0.10, 0.22, 0.20],
    fogDensity: 0.0078,
    sunDir: [0.40, 0.58, 0.48],
    sunColor: [0.84, 1.0, 0.88],
    ambient: [0.28, 0.38, 0.34],
    skyStyle: 'fairy_aurora',
    weather: 'pollen',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('aida', 85, 11), yaw: Math.PI },
    safeRadius: 14,
    architecture: 'aida',
    portals: [
      { id: 'aida_to_nor', target: 'noria',   label: 'Regresar a Noria',         ...P('aida', 82, 9), color: '#4ade80' },
      { id: 'aida_to_cw',  target: 'crywolf', label: 'Fortaleza de Crywolf (35+)',...P('aida', 88, 12), color: '#38bdf8' }
    ],
    npcs: [
      { id: 'npc_aida_goblin', name: 'Alquimista de Aida', title: 'Forja & Suministros', ...P('aida', 85, 13), role: 'shop', modelKey: 'npc_elf_merchant', color: '#34d399', quests: [] }
    ],
    spawns: [
      S('aida', 103, 16,  10, 'aida_death_tree',  6),
      S('aida', 106, 49,  10, 'aida_forest_orc',  6),
      S('aida', 81,  80,  11, 'aida_blue_golem',  6),
      S('aida', 85,  145, 10, 'aida_death_rider', 6),
      S('aida', 128, 190, 10, 'aida_witch_queen', 5),
      S('aida', 108, 147, 7,  'hell_maine_boss',  1)
    ]
  },

  crywolf: {
    id: 'crywolf',
    name: 'Fortaleza de Crywolf',
    subtitle: 'Evento Cooperativo MU S6 — Altares del Lobo & Balgass (Niv. 35–55)',
    loreBlurb: 'Último bastión fronterizo del sur. Cuando las legiones de Balgass asaltan los Altares del Lobo, toda la alianza acude a defender la Bendición del Reino.',
    bossName: 'General Balgass de Crywolf',
    loreEntryId: 'lore_loren_war',
    type: 'open',
    reqLv: 35,
    repId: 'pvp',
    groundTex: 'grass',
    roadTex: 'cobble',
    skyTop: [0.10, 0.14, 0.24],
    skyHorizon: [0.46, 0.34, 0.26],
    fogColor: [0.20, 0.19, 0.22],
    fogDensity: 0.0070,
    sunDir: [0.50, 0.48, 0.42],
    sunColor: [0.98, 0.86, 0.72],
    ambient: [0.34, 0.32, 0.34],
    skyStyle: 'twilight',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('crywolf', 234, 42), yaw: -Math.PI * 0.5 },
    safeRadius: 18,
    architecture: 'crywolf',
    portals: [
      { id: 'cw_to_lor', target: 'lorencia',  label: 'Regresar a Lorencia',             ...P('crywolf', 238, 42), color: '#f5b041' },
      { id: 'cw_to_pvp', target: 'loren_pvp', label: 'Valle de Loren (Castle Siege)',   ...P('crywolf', 234, 48), color: '#f87171' },
      { id: 'cw_to_bar', target: 'barracks',  label: 'Barracks de Balgass (3ra Ev. 48+)',...P('crywolf', 230, 38), color: '#f97316' }
    ],
    npcs: [
      { id: 'npc_cw_cmd',   name: 'Comandante de Crywolf', title: 'Defensa de los Altares del Lobo', ...P('crywolf', 232, 44), role: 'dungeon', modelKey: 'npc_commander', color: '#38bdf8', quests: [] },
      { id: 'npc_cw_devin', name: 'Apóstol Devin',         title: 'Misión 3.ª Evolución (Barracks)', ...P('crywolf', 236, 39), role: 'shop',    modelKey: 'npc_marlon',    color: '#fde047', quests: [] }
    ],
    spawns: [
      S('crywolf', 170, 42,  11, 'crywolf_scout',   6),
      S('crywolf', 140, 65,  11, 'crywolf_archer',  6),
      S('crywolf', 95,  85,  11, 'crywolf_balram',  6),
      S('crywolf', 58,  47,  11, 'crywolf_soram',   5),
      S('crywolf', 47,  184, 10, 'crywolf_darkelf', 4)
    ]
  },

  barracks: {
    id: 'barracks',
    name: 'Barracks de Balgass',
    subtitle: 'Cámara de 3.ª Evolución & Refuge (Niv. 48–56)',
    loreBlurb: 'Cuartel oscuro subterráneo donde se entrenan las tropas de élite de Balgass y aguarda la Dark Elf de Refuge para la prueba de Maestría.',
    bossName: 'Dark Elf (Refuge de Balgass)',
    loreEntryId: 'lore_loren_war',
    type: 'open',
    reqLv: 48,
    repId: 'pvp',
    groundTex: 'darkstone',
    roadTex: 'lava',
    skyTop: [0.12, 0.04, 0.08],
    skyHorizon: [0.40, 0.14, 0.12],
    fogColor: [0.18, 0.08, 0.10],
    fogDensity: 0.0085,
    sunDir: [0.30, 0.56, -0.44],
    sunColor: [1.0, 0.68, 0.48],
    ambient: [0.32, 0.22, 0.24],
    skyStyle: 'infernal',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('barracks', 30, 80), yaw: Math.PI * 0.5 },
    safeRadius: 10,
    architecture: 'barracks',
    portals: [
      { id: 'bar_to_cw',  target: 'crywolf', label: 'Salir a Fortaleza de Crywolf',      ...P('barracks', 27, 78), color: '#38bdf8' },
      { id: 'bar_to_ref', target: 'refuge',  label: 'Refuge de Balgass (Dark Elf 52+)',  ...P('barracks', 33, 78), color: '#f43f5e' }
    ],
    npcs: [
      { id: 'npc_bar_gate', name: 'Guardián de Refuge', title: 'Cámara de la 3.ª Clase', ...P('barracks', 32, 82), role: 'shop', modelKey: 'npc_battlemaster', color: '#f97316', quests: [] }
    ],
    spawns: [
      S('barracks', 39,  101, 9, 'crywolf_balram',  6),
      S('barracks', 65,  105, 9, 'barracks_spirit', 6),
      S('barracks', 98,  96,  9, 'crywolf_soram',   6),
      S('barracks', 127, 127, 8, 'barracks_spirit', 5)
    ]
  },

  illusiontemple: {
    id: 'illusiontemple',
    name: 'Illusion Temple',
    subtitle: 'Evento Clásico MU S6 — Reliquias Sagradas (Niv. 30+)',
    loreBlurb: 'Templo suspendido en el tiempo donde espíritus ilusorios protegen las Reliquias Sagradas de Miragen.',
    bossName: 'Guardián de la Ilusión',
    loreEntryId: 'lore_reg_elbeland',
    type: 'dungeon',
    reqLv: 30,
    repId: 'elbeland',
    groundTex: 'rune',
    roadTex: 'ice',
    skyTop: [0.04, 0.08, 0.24],
    skyHorizon: [0.20, 0.36, 0.62],
    fogColor: [0.10, 0.18, 0.34],
    fogDensity: 0.0074,
    sunDir: [0.32, 0.66, 0.42],
    sunColor: [0.80, 0.94, 1.0],
    ambient: [0.30, 0.36, 0.50],
    skyStyle: 'arcane_nebula',
    weather: 'arcane',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('illusiontemple', 103, 132), yaw: Math.PI * 0.5 },
    safeRadius: 10,
    architecture: 'illusiontemple',
    portals: [
      { id: 'it_to_elb', target: 'elbeland', label: 'Regresar a Elbeland', ...P('illusiontemple', 99, 132), color: '#c084fc' }
    ],
    npcs: [
      { id: 'npc_miragen', name: 'Miragen del Templo', title: 'Inicia Illusion Temple', ...P('illusiontemple', 105, 130), role: 'dungeon', modelKey: 'npc_sevina', color: '#38bdf8', quests: [] }
    ],
    spawns: [
      S('illusiontemple', 130, 125, 8, 'it_sorcerer', 5),
      S('illusiontemple', 144, 123, 8, 'it_sorcerer', 5),
      S('illusiontemple', 156, 123, 8, 'it_sorcerer', 4),
      S('illusiontemple', 170, 118, 5, 'it_guardian', 1)
    ]
  },

  landoftrials: {
    id: 'landoftrials',
    name: 'Land of Trials',
    subtitle: 'Santuario Endgame de Loren — Erohim (Niv. 50–60)',
    loreBlurb: 'Cámara oculta tras las murallas de Loren rica en Joyas de Guardian y piezas Ancient, custodiada por Golems de Fuego y el señor Erohim.',
    bossName: 'Erohim, Señor de Land of Trials',
    loreEntryId: 'lore_loren_war',
    type: 'raid',
    reqLv: 50,
    repId: 'pvp',
    groundTex: 'darkstone',
    roadTex: 'cobble',
    skyTop: [0.12, 0.08, 0.14],
    skyHorizon: [0.46, 0.28, 0.18],
    fogColor: [0.22, 0.15, 0.14],
    fogDensity: 0.0074,
    sunDir: [0.44, 0.54, 0.36],
    sunColor: [1.0, 0.82, 0.62],
    ambient: [0.34, 0.28, 0.26],
    skyStyle: 'twilight',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('landoftrials', 63, 14), yaw: Math.PI },
    safeRadius: 8,
    architecture: 'landoftrials',
    portals: [
      { id: 'lot_to_pvp', target: 'loren_pvp', label: 'Salir al Valle de Loren', ...P('landoftrials', 60, 14), color: '#f87171' }
    ],
    npcs: [
      { id: 'npc_lot_guard', name: 'Guardián de Loren Deep', title: 'Santuario Ancient & Guardian', ...P('landoftrials', 65, 16), role: 'shop', modelKey: 'npc_commander', color: '#f59e0b', quests: [] }
    ],
    spawns: [
      S('landoftrials', 58,  38,  10, 'lot_ax_warrior',   6),
      S('landoftrials', 63,  56,  10, 'lot_lizard',       6),
      S('landoftrials', 91,  103, 10, 'lot_poison_golem', 5),
      S('landoftrials', 98,  175, 10, 'lot_queen_bee',    5),
      S('landoftrials', 105, 190, 10, 'lot_fire_golem',   5),
      S('landoftrials', 145, 190, 6,  'erohim_boss',      1)
    ]
  },

  swamp: {
    id: 'swamp',
    name: 'Swamp of Calmness',
    subtitle: 'Banda Endgame — Pantano de Medusa (Niv. 52–60)',
    loreBlurb: 'Ciénaga bioluminiscente habitada por Napins elementales, Sapi Queens y la temible Medusa, fuente de armaduras Socket y Ancient.',
    bossName: 'Medusa, Emperatriz del Pantano',
    loreEntryId: 'lore_boss_kundun_selupan',
    type: 'raid',
    reqLv: 52,
    repId: 'archangel',
    groundTex: 'moss',
    roadTex: 'rune',
    skyTop: [0.05, 0.12, 0.22],
    skyHorizon: [0.22, 0.34, 0.44],
    fogColor: [0.12, 0.20, 0.26],
    fogDensity: 0.0080,
    sunDir: [0.28, 0.62, 0.44],
    sunColor: [0.80, 0.94, 1.0],
    ambient: [0.28, 0.34, 0.40],
    skyStyle: 'arcane_nebula',
    weather: 'arcane',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('swamp', 138, 108), yaw: Math.PI * 0.5 },
    safeRadius: 12,
    architecture: 'swamp',
    portals: [
      { id: 'swp_to_ica', target: 'icarus',  label: 'Regresar a Ícaro',              ...P('swamp', 135, 106), color: '#93c5fd' },
      { id: 'swp_to_rak', target: 'raklion', label: 'Glaciar de Raklion (Selupan)',  ...P('swamp', 142, 106), color: '#38bdf8' }
    ],
    npcs: [
      { id: 'npc_swamp_sage', name: 'Oráculo de Calmness', title: 'Suministros Endgame', ...P('swamp', 140, 110), role: 'shop', modelKey: 'npc_wizard', color: '#c084fc', quests: [] }
    ],
    spawns: [
      S('swamp', 185, 120, 10, 'swamp_sapi_tres',  5),
      S('swamp', 202, 113, 10, 'swamp_knight',     5),
      S('swamp', 215, 150, 10, 'swamp_napin',      5),
      S('swamp', 198, 198, 10, 'swamp_master',     4),
      S('swamp', 206, 182, 8,  'swamp_sapi_queen', 3),
      S('swamp', 210, 196, 5,  'medusa_boss',      1)
    ]
  },

  raklion: {
    id: 'raklion',
    name: 'Glaciar de Raklion (LaCleon)',
    subtitle: 'Banda Endgame Master — Incubadora de Selupan (Niv. 54–60+)',
    loreBlurb: 'Páramo ártico más allá de Devias y Kanturu. Entre Mamuts Gigantes y Caballeros de Hierro aguarda el colosal Selupan en su nido glacial.',
    bossName: 'Selupan de LaCleon (Jefe Master)',
    loreEntryId: 'lore_boss_kundun_selupan',
    type: 'raid',
    reqLv: 54,
    repId: 'archangel',
    groundTex: 'snow',
    roadTex: 'ice',
    skyTop: [0.03, 0.10, 0.24],
    skyHorizon: [0.34, 0.56, 0.78],
    fogColor: [0.18, 0.32, 0.48],
    fogDensity: 0.0074,
    sunDir: [-0.42, 0.54, 0.50],
    sunColor: [0.88, 0.96, 1.0],
    ambient: [0.34, 0.42, 0.54],
    skyStyle: 'arctic_aurora',
    weather: 'snow',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('raklion', 223, 211), yaw: -Math.PI * 0.5 },
    safeRadius: 12,
    architecture: 'raklion',
    portals: [
      { id: 'rak_to_dev',  target: 'devias',       label: 'Regresar a Devias',                  ...P('raklion', 225, 213), color: '#60a5fa' },
      { id: 'rak_to_kan',  target: 'kanturu',      label: 'Ruinas de Kanturu',                  ...P('raklion', 220, 213), color: '#22d3ee' },
      { id: 'rak_to_boss', target: 'raklion_boss', label: 'Criadero de Selupan (Jefe 58+)',     ...P('raklion', 216, 208), color: '#34d399' }
    ],
    npcs: [
      { id: 'npc_rak_scout', name: 'Explorador de LaCleon', title: 'Banda de Selupan (Socket)', ...P('raklion', 221, 209), role: 'shop', modelKey: 'npc_snow_merchant', color: '#34d399', quests: [] }
    ],
    spawns: [
      S('raklion', 203, 204, 10, 'raklion_walker',   5),
      S('raklion', 171, 207, 10, 'raklion_mammoth',  5),
      S('raklion', 149, 197, 10, 'raklion_coolutin', 5),
      S('raklion', 120, 181, 10, 'raklion_giant',    5),
      S('raklion', 114, 101, 10, 'raklion_knight',   6)
    ]
  },

  vulcanus: {
    id: 'vulcanus',
    name: 'Vulcanus',
    subtitle: 'Territorio Volcánico Gens PvP (Niv. 46–56)',
    loreBlurb: 'Caldera ardiente de lava y basalto disputada por los clanes Gens. Otorga bonificación de XP y alberga a los Gigantes de Lava.',
    bossName: 'Gigante de Lava Implacable',
    loreEntryId: 'lore_reg_tarkan_icarus',
    type: 'open',
    reqLv: 46,
    repId: 'tarkan',
    groundTex: 'lava',
    roadTex: 'darkstone',
    skyTop: [0.18, 0.04, 0.04],
    skyHorizon: [0.68, 0.24, 0.10],
    fogColor: [0.30, 0.12, 0.08],
    fogDensity: 0.0076,
    sunDir: [0.46, 0.50, -0.38],
    sunColor: [1.0, 0.66, 0.40],
    ambient: [0.38, 0.22, 0.18],
    skyStyle: 'infernal',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('vulcanus', 123, 131), yaw: 0 },
    safeRadius: 16,
    architecture: 'vulcanus',
    portals: [
      { id: 'vul_to_kan',  target: 'kanturu',   label: 'Regresar a Kanturu',      ...P('vulcanus', 120, 133), color: '#22d3ee' },
      { id: 'vul_to_duel', target: 'duelarena', label: 'Arena de Duelo 1v1 PvP',  ...P('vulcanus', 123, 135), color: '#ef4444' },
      { id: 'vul_to_lor',  target: 'lorencia',  label: 'Portal a Lorencia',       ...P('vulcanus', 126, 133), color: '#f5b041' }
    ],
    npcs: [
      { id: 'npc_vulc_gens', name: 'Comandante Gens', title: 'Suministros de Vulcanus', ...P('vulcanus', 123, 129), role: 'shop', modelKey: 'npc_battlemaster', color: '#f97316', quests: [] }
    ],
    spawns: [
      S('vulcanus', 106, 100, 10, 'vulc_slaughterer', 6),
      S('vulcanus', 79,  78,  10, 'vulc_assassin',    6),
      S('vulcanus', 64,  54,  10, 'vulc_slaughterer', 5),
      S('vulcanus', 137, 202, 10, 'vulc_assassin',    6),
      S('vulcanus', 178, 115, 10, 'vulc_lava_giant',  4),
      S('vulcanus', 178, 73,  6,  'vulc_lava_boss',   1)
    ]
  },

  lorenmarket: {
    id: 'lorenmarket',
    name: 'Loren Market',
    subtitle: 'Capital Comercial Segura — Non-PK (Todos los Niveles)',
    loreBlurb: 'Gran bazar neutral del continente MU donde aventureros de todas las razas comercian, subastan, abren cofres de Moss y custodian su Bóveda.',
    bossName: 'Zona Comercial Segura',
    loreEntryId: 'lore_reg_lorencia',
    type: 'open',
    reqLv: 1,
    repId: 'lorencia',
    groundTex: 'cobble',
    roadTex: 'cobble',
    skyTop: [0.10, 0.22, 0.42],
    skyHorizon: [0.60, 0.48, 0.34],
    fogColor: [0.24, 0.24, 0.26],
    fogDensity: 0.0052,
    sunDir: [0.56, 0.56, 0.42],
    sunColor: [1.0, 0.94, 0.80],
    ambient: [0.40, 0.38, 0.36],
    skyStyle: 'twilight',
    weather: 'pollen',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('lorenmarket', 127, 145), yaw: Math.PI },
    safeRadius: 48,
    architecture: 'lorenmarket',
    portals: [
      { id: 'mkt_to_lor',   target: 'lorencia',     label: 'Regresar a Lorencia',         ...P('lorenmarket', 124, 148), color: '#f5b041' },
      { id: 'mkt_to_ar',    target: 'arena',        label: 'Stadium / Arena',             ...P('lorenmarket', 130, 148), color: '#f97316' },
      { id: 'mkt_to_santa', target: 'santavillage', label: 'Aldea de Santa (Invernal)',   ...P('lorenmarket', 121, 148), color: '#38bdf8' },
      { id: 'mkt_to_ach',   target: 'acheron',      label: 'Ciudadela de Acheron (58+)',  ...P('lorenmarket', 133, 148), color: '#a855f7' }
    ],
    npcs: [
      { id: 'npc_mkt_julia',   name: 'Julia de Loren Market', title: 'Portales del Continente',       ...P('lorenmarket', 127, 142), role: 'map',       modelKey: 'npc_julia',         color: '#38bdf8', quests: [] },
      { id: 'npc_mkt_auction', name: 'Subastador Real',       title: 'Casa de Subastas Global',       ...P('lorenmarket', 122, 144), role: 'auction',   modelKey: 'npc_auction',       color: '#60a5fa', quests: [] },
      { id: 'npc_mkt_vault',   name: 'Maestro de Bóveda',     title: 'Baúl Compartido de Cuenta',     ...P('lorenmarket', 132, 144), role: 'inventory', modelKey: 'npc_vault',         color: '#facc15', quests: [] },
      { id: 'npc_mkt_moss',    name: 'Mercader Moss',         title: 'Cofres Misteriosos S6 (Zen)',   ...P('lorenmarket', 125, 140), role: 'moss',      modelKey: 'npc_raul',          color: '#f59e0b', quests: [] },
      { id: 'npc_mkt_goblin',  name: 'Chaos Goblin Maestro',  title: 'Chaos Machine & Forja S6',      ...P('lorenmarket', 130, 140), role: 'chaos',     modelKey: 'npc_goblin',        color: '#fbbf24', quests: [] },
      { id: 'npc_mkt_chris',   name: 'Christine la Mercader', title: 'Pociones y Suministros',        ...P('lorenmarket', 127, 149), role: 'shop',      modelKey: 'npc_christine',     color: '#4ade80', quests: [] },
      { id: 'npc_mkt_zan',     name: 'Maestro Zanclair',      title: 'Skins Custom & Eventos Louis',  ...P('lorenmarket', 127, 138), role: 'inventory', modelKey: 'npc_zanclair',      color: '#c084fc', quests: [] }
    ],
    spawns: []
  },

  karutan: {
    id: 'karutan',
    name: 'Cañón de Karutan',
    subtitle: 'Meseta Árida S6 (Niv. 42–52)',
    loreBlurb: 'Cañones de arenisca y ruinas ancestrales donde Escorpiones Óseos, Cryptas y la temible Condra acechan a los viajeros de Tarkan.',
    bossName: 'Narcondra, Soberana de Karutan',
    loreEntryId: 'lore_reg_tarkan_icarus',
    type: 'open',
    reqLv: 42,
    repId: 'tarkan',
    groundTex: 'grass',
    roadTex: 'cobble',
    skyTop: [0.24, 0.30, 0.44],
    skyHorizon: [0.88, 0.56, 0.32],
    fogColor: [0.68, 0.46, 0.30],
    fogDensity: 0.0085,
    sunDir: [0.60, 0.56, 0.38],
    sunColor: [1.0, 0.86, 0.62],
    ambient: [0.40, 0.32, 0.24],
    skyStyle: 'desert',
    weather: 'sand',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('karutan', 125, 124), yaw: Math.PI },
    safeRadius: 16,
    architecture: 'karutan',
    portals: [
      { id: 'kar_to_tar', target: 'tarkan',   label: 'Regresar a Tarkan',          ...P('karutan', 122, 126), color: '#fb923c' },
      { id: 'kar_to_aid', target: 'aida',     label: 'Bosque de Aida (36+)',       ...P('karutan', 128, 126), color: '#34d399' },
      { id: 'kar_to_k2',  target: 'karutan2', label: 'Karutan 2 — Abismo (50+)',   ...P('karutan', 125, 128), color: '#f59e0b' }
    ],
    npcs: [
      { id: 'npc_kar_merch', name: 'Mercader de Karutan', title: 'Suministros del Cañón', ...P('karutan', 125, 121), role: 'shop', modelKey: 'npc_raul', color: '#f59e0b', quests: [] }
    ],
    spawns: [
      S('karutan', 133, 84,  10, 'karu_scorpion',   6),
      S('karutan', 129, 59,  10, 'karu_bone_scorp', 6),
      S('karutan', 132, 67,  10, 'karu_orcus',      5),
      S('karutan', 85,  124, 10, 'karu_gollock',    5),
      S('karutan', 40,  74,  10, 'karu_crypta',     5),
      S('karutan', 181, 189, 10, 'karu_condra',     5),
      S('karutan', 39,  186, 6,  'karu_narcondra',  1)
    ]
  },

  // === LOUIS S6 CLIENT EXPANSION: 11 ADDITIONAL OFFICIAL & CUSTOM REALMS (TOTAL 37) ===

  kanturu_relics: {
    id: 'kanturu_relics',
    name: 'Kanturu Relics',
    subtitle: 'Ruinas Internas & Camino a la Torre (Niv. 44–54)',
    loreBlurb: 'Corredor industrial antiguo que conecta las ruinas exteriores de Kanturu con la Torre de Refinación de Maya y Pesadilla.',
    bossName: 'Genocider de Relics',
    loreEntryId: 'lore_kanturu_maya',
    type: 'open',
    reqLv: 44,
    repId: 'kanturu',
    groundTex: 'darkstone',
    roadTex: 'cobble',
    skyTop: [0.06, 0.14, 0.24],
    skyHorizon: [0.22, 0.44, 0.56],
    fogColor: [0.12, 0.22, 0.30],
    fogDensity: 0.0072,
    sunDir: [0.44, 0.54, 0.46],
    sunColor: [0.76, 0.94, 1.0],
    ambient: [0.30, 0.38, 0.46],
    skyStyle: 'arcane_nebula',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('kanturu_relics', 71, 105), yaw: Math.PI * 0.5 },
    safeRadius: 12,
    architecture: 'kanturu_relics',
    portals: [
      { id: 'krel_to_kan',  target: 'kanturu',      label: 'Volver a Kanturu Ruins',                  ...P('kanturu_relics', 71, 100), color: '#22d3ee' },
      { id: 'krel_to_core', target: 'kanturu_core', label: 'Torre de Refinación (Maya & Nightmare)',  ...P('kanturu_relics', 73, 100), color: '#c084fc' }
    ],
    npcs: [
      { id: 'npc_krel_elpis', name: 'Centinela de Relics', title: 'Acceso a la Torre de Maya', ...P('kanturu_relics', 72, 100), role: 'dungeon', modelKey: 'npc_elpis', color: '#38bdf8', quests: [] }
    ],
    spawns: [
      S('kanturu_relics', 85,  106, 5, 'kanturu_kentauros', 5),
      S('kanturu_relics', 90,  106, 9, 'kanturu_berserker', 5),
      S('kanturu_relics', 96,  92,  9, 'kanturu_twin',      5),
      S('kanturu_relics', 100, 78,  9, 'kanturu_genocider', 5),
      S('kanturu_relics', 118, 78,  9, 'kanturu_berserker', 5),
      S('kanturu_relics', 136, 78,  9, 'kanturu_genocider', 5)
    ]
  },

  kanturu_core: {
    id: 'kanturu_core',
    name: 'Torre de Refinación (Kanturu Core)',
    subtitle: 'Banda Oficial S6 — Manos de Maya & Nightmare (Niv. 48–58)',
    loreBlurb: 'Núcleo arcano de la Torre de Refinación de Kanturu donde las dos Manos de Maya protegen el santuario de Nightmare y la Armonía.',
    bossName: 'Nightmare & Manos de Maya',
    loreEntryId: 'lore_kanturu_maya',
    type: 'raid',
    reqLv: 48,
    repId: 'kanturu',
    groundTex: 'darkstone',
    roadTex: 'darkstone',
    skyTop: [0.08, 0.04, 0.16],
    skyHorizon: [0.28, 0.14, 0.44],
    fogColor: [0.14, 0.08, 0.22],
    fogDensity: 0.0074,
    sunDir: [0.42, 0.56, 0.40],
    sunColor: [0.84, 0.72, 1.0],
    ambient: [0.30, 0.24, 0.40],
    skyStyle: 'arcane_nebula',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('kanturu_core', 198, 56), yaw: -Math.PI * 0.5 },
    safeRadius: 10,
    architecture: 'kanturu_core',
    portals: [
      { id: 'kcore_to_rel', target: 'kanturu_relics', label: 'Salir a Kanturu Relics', ...P('kanturu_core', 195, 54), color: '#22d3ee' }
    ],
    npcs: [
      { id: 'npc_kcore_elpis', name: 'Elpis del Núcleo', title: 'Refinería de Harmony', ...P('kanturu_core', 194, 54), role: 'chaos', modelKey: 'npc_elpis', color: '#c084fc', quests: [] }
    ],
    spawns: [
      S('kanturu_core', 184, 56,  5, 'kanturu_genocider', 4),
      S('kanturu_core', 182, 64,  6, 'maya_hand_boss',    1),
      S('kanturu_core', 176, 74,  6, 'maya_hand_boss',    1),
      S('kanturu_core', 190, 82,  5, 'maya_nightmare',    1)
    ]
  },

  refuge: {
    id: 'refuge',
    name: 'Refuge de Balgass',
    subtitle: 'Cámara Oficial de 3.ª Evolución — Dark Elf (Niv. 52–58)',
    loreBlurb: 'Santuario interior oculto al fondo de Barracks de Balgass donde la Dark Elf de Refuge custodia el sello final de la 3.ª Clase.',
    bossName: 'Dark Elf de Refuge',
    loreEntryId: 'lore_crywolf_war',
    type: 'dungeon',
    reqLv: 52,
    repId: 'crywolf',
    groundTex: 'darkstone',
    roadTex: 'darkstone',
    skyTop: [0.16, 0.04, 0.06],
    skyHorizon: [0.54, 0.16, 0.14],
    fogColor: [0.26, 0.09, 0.09],
    fogDensity: 0.0080,
    sunDir: [0.46, 0.48, -0.36],
    sunColor: [1.0, 0.62, 0.46],
    ambient: [0.34, 0.20, 0.20],
    skyStyle: 'infernal',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('refuge', 105, 179), yaw: Math.PI },
    safeRadius: 9,
    architecture: 'refuge',
    portals: [
      { id: 'ref_to_bar', target: 'barracks', label: 'Salir a Barracks de Balgass', ...P('refuge', 104, 174), color: '#f97316' }
    ],
    npcs: [
      { id: 'npc_ref_priest', name: 'Sacerdotisa de Refuge', title: 'Prueba de 3.ª Evolución', ...P('refuge', 102, 175), role: 'shop', modelKey: 'npc_healer_custom', color: '#f43f5e', quests: [] }
    ],
    spawns: [
      S('refuge', 92,  174, 5, 'crywolf_soram',   4),
      S('refuge', 88,  172, 7, 'barracks_spirit', 4),
      S('refuge', 82,  188, 7, 'crywolf_balram',  4),
      S('refuge', 94,  202, 5, 'refuge_darkelf',  1)
    ]
  },

  raklion_boss: {
    id: 'raklion_boss',
    name: 'Criadero de Selupan (Raklion Hatchery)',
    subtitle: 'Banda Oficial S6 — Guarida de Selupan (Niv. 56–60)',
    loreBlurb: 'Cámara glacial sellada en las profundidades de LaCleon donde nacen los huevos de araña y aguarda Selupan con botín Socket de nivel 400.',
    bossName: 'Selupan de LaCleon',
    loreEntryId: 'lore_kanturu_maya',
    type: 'raid',
    reqLv: 56,
    repId: 'devias',
    groundTex: 'snow',
    roadTex: 'ice',
    skyTop: [0.06, 0.14, 0.26],
    skyHorizon: [0.24, 0.46, 0.64],
    fogColor: [0.16, 0.28, 0.42],
    fogDensity: 0.0074,
    sunDir: [0.46, 0.56, 0.42],
    sunColor: [0.82, 0.94, 1.0],
    ambient: [0.34, 0.42, 0.54],
    skyStyle: 'arctic_aurora',
    weather: 'snow',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('raklion_boss', 160, 25), yaw: -Math.PI * 0.5 },
    safeRadius: 10,
    architecture: 'raklion_boss',
    portals: [
      { id: 'rboss_to_rak', target: 'raklion', label: 'Salir al Glaciar de Raklion', ...P('raklion_boss', 160, 20), color: '#7dd3fc' }
    ],
    npcs: [
      { id: 'npc_rboss_scout', name: 'Vigía del Criadero', title: 'Suministros de Banda Socket', ...P('raklion_boss', 158, 20), role: 'shop', modelKey: 'npc_snow_merchant', color: '#34d399', quests: [] }
    ],
    spawns: [
      S('raklion_boss', 148, 18, 5, 'raklion_coolutin', 4),
      S('raklion_boss', 144, 16, 7, 'raklion_knight',   4),
      S('raklion_boss', 132, 22, 7, 'raklion_giant',    3),
      S('raklion_boss', 138, 34, 5, 'selupan_boss',     1)
    ]
  },

  santavillage: {
    id: 'santavillage',
    name: 'Aldea de Santa (Santa Village)',
    subtitle: 'Villa Invernal Festiva S6 — Cursed Santa (Niv. 20–55)',
    loreBlurb: 'Pueblo nevado iluminado por guirnaldas y pinos donde los Goblins Malditos y Cursed Santa asaltan los trineos cargados de joyas.',
    bossName: 'Cursed Santa',
    loreEntryId: 'lore_reg_devias',
    type: 'open',
    reqLv: 15,
    repId: 'devias',
    groundTex: 'snow',
    roadTex: 'cobble',
    skyTop: [0.08, 0.18, 0.38],
    skyHorizon: [0.46, 0.66, 0.86],
    fogColor: [0.36, 0.48, 0.66],
    fogDensity: 0.0062,
    sunDir: [0.50, 0.58, 0.44],
    sunColor: [0.96, 0.98, 1.0],
    ambient: [0.42, 0.48, 0.58],
    skyStyle: 'arctic_aurora',
    weather: 'snow',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('santavillage', 217, 29), yaw: 0 },
    safeRadius: 16,
    architecture: 'santavillage',
    portals: [
      { id: 'sv_to_dev', target: 'devias',      label: 'Regresar a Devias',   ...P('santavillage', 217, 24), color: '#60a5fa' },
      { id: 'sv_to_mkt', target: 'lorenmarket', label: 'Loren Market',        ...P('santavillage', 215, 24), color: '#fbbf24' }
    ],
    npcs: [
      { id: 'npc_sv_healer', name: 'Ayudante Invernal', title: 'Bendición de Santa (+HP/MP)', ...P('santavillage', 216, 24), role: 'shop', modelKey: 'npc_healer_custom', color: '#38bdf8', quests: [] }
    ],
    spawns: [
      S('santavillage', 224, 17, 5, 'cursed_goblin', 6),
      S('santavillage', 210, 12, 8, 'cursed_goblin', 5),
      S('santavillage', 222, 8,  8, 'cursed_goblin', 5),
      S('santavillage', 192, 24, 6, 'cursed_santa',  1)
    ]
  },

  duelarena: {
    id: 'duelarena',
    name: 'Arena de Duelo (Duel Arena)',
    subtitle: 'Coliseo Oficial PvP 1v1 de Vulcanus (Todos los Niveles)',
    loreBlurb: 'Cuadriláteros cerrados de combate honorífico donde duelistas de todas las clases prueban sus builds y ganan puntos PvP.',
    bossName: 'Campeones de Duelo PvP',
    loreEntryId: 'lore_loren_war',
    type: 'pvp',
    reqLv: 10,
    repId: 'pvp',
    groundTex: 'darkstone',
    roadTex: 'cobble',
    skyTop: [0.16, 0.05, 0.06],
    skyHorizon: [0.62, 0.24, 0.14],
    fogColor: [0.28, 0.14, 0.12],
    fogDensity: 0.0066,
    sunDir: [0.48, 0.54, -0.36],
    sunColor: [1.0, 0.72, 0.48],
    ambient: [0.36, 0.26, 0.22],
    skyStyle: 'infernal',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('duelarena', 101, 69), yaw: 0 },
    safeRadius: 10,
    architecture: 'duelarena',
    portals: [
      { id: 'duel_to_vul', target: 'vulcanus', label: 'Regresar a Vulcanus', ...P('duelarena', 101, 64), color: '#f97316' },
      { id: 'duel_to_lor', target: 'lorencia', label: 'Portal a Lorencia',   ...P('duelarena', 99,  64), color: '#f5b041' }
    ],
    npcs: [
      { id: 'npc_duel_master', name: 'Maestro de Duelos Titus', title: 'Inscripción 1v1 & Rango PvP', ...P('duelarena', 100, 64), role: 'dungeon', modelKey: 'npc_battlemaster', color: '#ef4444', quests: [] }
    ],
    spawns: [
      S('duelarena', 90,  78,  5, 'pvp_dk',  2),
      S('duelarena', 88,  80,  7, 'pvp_dw',  2),
      S('duelarena', 138, 72,  8, 'pvp_elf', 2),
      S('duelarena', 96,  110, 8, 'pvp_rf',  2)
    ]
  },

  doppelganger: {
    id: 'doppelganger',
    name: 'Doppelganger (Double Goer)',
    subtitle: 'Evento Oficial MU S6 — Defensa del Portal Dimensional (Niv. 32–58)',
    loreBlurb: 'Dimensión espejo congelada invadida por Larvas, Slaughterers furiosos y el Ice Walker de Doppelganger. ¡Defiende el portal!',
    bossName: 'Ice Walker de Doppelganger',
    loreEntryId: 'lore_reg_devias',
    type: 'dungeon',
    reqLv: 32,
    repId: 'devias',
    groundTex: 'snow',
    roadTex: 'ice',
    skyTop: [0.06, 0.14, 0.28],
    skyHorizon: [0.34, 0.56, 0.78],
    fogColor: [0.22, 0.34, 0.50],
    fogDensity: 0.0070,
    sunDir: [0.46, 0.58, 0.44],
    sunColor: [0.86, 0.96, 1.0],
    ambient: [0.36, 0.44, 0.56],
    skyStyle: 'arctic_aurora',
    weather: 'snow',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('doppelganger', 196, 29), yaw: 0 },
    safeRadius: 12,
    architecture: 'doppelganger',
    portals: [
      { id: 'dg_to_el',  target: 'elbeland', label: 'Regresar a Elbeland', ...P('doppelganger', 195, 25), color: '#c084fc' },
      { id: 'dg_to_lor', target: 'lorencia', label: 'Portal a Lorencia',   ...P('doppelganger', 197, 25), color: '#f5b041' }
    ],
    npcs: [
      { id: 'npc_dg_lugard', name: 'Lugard de Doppelganger', title: 'Inicia Evento Doppelganger', ...P('doppelganger', 196, 25), role: 'dungeon', modelKey: 'npc_lugard', color: '#38bdf8', quests: [] }
    ],
    spawns: [
      S('doppelganger', 196, 43, 5, 'dg_larva',       5),
      S('doppelganger', 196, 48, 8, 'dg_slaughterer', 5),
      S('doppelganger', 202, 56, 8, 'dg_furious',     2),
      S('doppelganger', 212, 66, 6, 'dg_icewalker',   1)
    ]
  },

  imperialguardian: {
    id: 'imperialguardian',
    name: 'Fortaleza Imperial (Imperial Guardian)',
    subtitle: 'Evento Oficial MU S6 — Asalto a Gaion Kharein (Niv. 44–60)',
    loreBlurb: 'Bastión blindado de la Orden de Gaion. Abre paso entre Destler, Raymond, Vermont, Jerint y enfrenta al Emperador Gaion Kharein.',
    bossName: 'Gaion Kharein',
    loreEntryId: 'lore_loren_war',
    type: 'raid',
    reqLv: 44,
    repId: 'lorencia',
    groundTex: 'darkstone',
    roadTex: 'cobble',
    skyTop: [0.12, 0.08, 0.18],
    skyHorizon: [0.42, 0.28, 0.20],
    fogColor: [0.22, 0.16, 0.18],
    fogDensity: 0.0074,
    sunDir: [0.50, 0.52, 0.36],
    sunColor: [1.0, 0.82, 0.56],
    ambient: [0.34, 0.28, 0.30],
    skyStyle: 'twilight',
    weather: 'embers',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('imperialguardian', 232, 16), yaw: Math.PI },
    safeRadius: 10,
    architecture: 'imperialguardian',
    portals: [
      { id: 'ig_to_dev', target: 'devias',   label: 'Regresar a Devias',  ...P('imperialguardian', 235, 15), color: '#60a5fa' },
      { id: 'ig_to_lor', target: 'lorencia', label: 'Portal a Lorencia',  ...P('imperialguardian', 237, 15), color: '#f5b041' }
    ],
    npcs: [
      { id: 'npc_ig_jerint', name: 'Jerint el Asistente', title: 'Inicia Imperial Guardian', ...P('imperialguardian', 236, 15), role: 'dungeon', modelKey: 'npc_battlemaster', color: '#f59e0b', quests: [] }
    ],
    spawns: [
      S('imperialguardian', 236, 34, 5, 'ig_captain',  4),
      S('imperialguardian', 228, 34, 7, 'ig_wizard',   4),
      S('imperialguardian', 222, 42, 7, 'ig_assassin', 4),
      S('imperialguardian', 232, 56, 6, 'ig_destler',  1),
      S('imperialguardian', 178, 18, 6, 'ig_jerint',   1),
      S('imperialguardian', 210, 82, 5, 'ig_gaion',    1)
    ]
  },

  karutan2: {
    id: 'karutan2',
    name: 'Karutan 2 (Abismo Árido)',
    subtitle: 'Zona Endgame S6 — Crypos, Condra & Narcondra (Niv. 50–58)',
    loreBlurb: 'Sector más profundo y hostil del desierto de Karutan donde las legiones de Crypos y Condras resguardan las reliquias antiguas.',
    bossName: 'Narcondra del Abismo',
    loreEntryId: 'lore_reg_tarkan_icarus',
    type: 'open',
    reqLv: 50,
    repId: 'tarkan',
    groundTex: 'grass',
    roadTex: 'cobble',
    skyTop: [0.22, 0.24, 0.36],
    skyHorizon: [0.84, 0.48, 0.26],
    fogColor: [0.60, 0.38, 0.24],
    fogDensity: 0.0082,
    sunDir: [0.58, 0.52, 0.36],
    sunColor: [1.0, 0.82, 0.56],
    ambient: [0.38, 0.30, 0.22],
    skyStyle: 'desert',
    weather: 'sand',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('karutan2', 163, 13), yaw: 0 },
    safeRadius: 12,
    architecture: 'karutan2',
    portals: [
      { id: 'k2_to_k1', target: 'karutan', label: 'Regresar a Karutan 1', ...P('karutan2', 163, 8), color: '#f59e0b' }
    ],
    npcs: [
      { id: 'npc_k2_merch', name: 'Explorador de Karutan II', title: 'Suministros Endgame', ...P('karutan2', 161, 8), role: 'shop', modelKey: 'npc_raul', color: '#fb923c', quests: [] }
    ],
    spawns: [
      S('karutan2', 159, 26, 5, 'karu_gollock',   6),
      S('karutan2', 168, 30, 9, 'karu_crypta',    6),
      S('karutan2', 182, 34, 9, 'karu_crypos',    6),
      S('karutan2', 198, 32, 9, 'karu_condra',    5),
      S('karutan2', 116, 40, 9, 'karu_crypos',    5),
      S('karutan2', 98,  38, 6, 'karu_narcondra', 1)
    ]
  },

  silentmap: {
    id: 'silentmap',
    name: 'Silent Map (Santuario Custom)',
    subtitle: 'Mapa de Jefes Custom Louis S6 — Anubisath & Dinofols (Niv. 48–60)',
    loreBlurb: 'Santuario silencioso del cliente Louis S6 repleto de criaturas custom exclusivas: Dinofols, Asesinos Carmesí y el colosal Anubisath.',
    bossName: 'Anubisath, Guardián de Qiraj',
    loreEntryId: 'lore_empire_mu',
    type: 'open',
    reqLv: 48,
    repId: 'lorencia',
    groundTex: 'grass',
    roadTex: 'cobble',
    skyTop: [0.08, 0.14, 0.28],
    skyHorizon: [0.34, 0.46, 0.62],
    fogColor: [0.18, 0.24, 0.34],
    fogDensity: 0.0068,
    sunDir: [0.52, 0.56, 0.40],
    sunColor: [0.92, 0.94, 1.0],
    ambient: [0.36, 0.38, 0.44],
    skyStyle: 'fairy_aurora',
    weather: 'pollen',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('silentmap', 228, 24), yaw: 0 },
    safeRadius: 12,
    architecture: 'silentmap',
    portals: [
      { id: 'sm_to_lor', target: 'lorencia', label: 'Portal a Lorencia',         ...P('silentmap', 228, 19), color: '#f5b041' },
      { id: 'sm_to_ach', target: 'acheron',  label: 'Ciudadela de Acheron (56+)',...P('silentmap', 226, 19), color: '#a855f7' }
    ],
    npcs: [
      { id: 'npc_sm_zan', name: 'Maestro Zanclair', title: 'Guardián de Skins Custom', ...P('silentmap', 227, 19), role: 'inventory', modelKey: 'npc_zanclair', color: '#c084fc', quests: [] }
    ],
    spawns: [
      S('silentmap', 236, 13, 5, 'dinofols_mob',     5),
      S('silentmap', 238, 10, 8, 'crimson_assassin', 5),
      S('silentmap', 242, 20, 8, 'dinofols_mob',     5),
      S('silentmap', 238, 34, 8, 'crimson_assassin', 5),
      S('silentmap', 220, 36, 5, 'anubisath_boss',   1)
    ]
  },

  acheron: {
    id: 'acheron',
    name: 'Ciudadela de Acheron (Custom)',
    subtitle: 'Reino Elemental Endgame Louis — Rey Gólem & Balog (Niv. 55–60)',
    loreBlurb: 'Fortaleza elemental ancestral portada al cliente Louis S6 (World155), custodiada por Centinelas de Reliquias, Balog del Abismo y el Rey Gólem.',
    bossName: 'Rey Gólem Rúnico & Balog del Abismo',
    loreEntryId: 'lore_empire_mu',
    type: 'raid',
    reqLv: 55,
    repId: 'kanturu',
    groundTex: 'darkstone',
    roadTex: 'cobble',
    skyTop: [0.10, 0.06, 0.24],
    skyHorizon: [0.42, 0.26, 0.62],
    fogColor: [0.22, 0.16, 0.34],
    fogDensity: 0.0068,
    sunDir: [0.48, 0.56, 0.42],
    sunColor: [0.94, 0.86, 1.0],
    ambient: [0.36, 0.30, 0.46],
    skyStyle: 'arcane_nebula',
    weather: 'pollen',
    bounds: WORLD_BOUNDS,
    spawn: { ...P('acheron', 89, 199), yaw: 0 },
    safeRadius: 14,
    architecture: 'acheron',
    portals: [
      { id: 'ach_to_sm',  target: 'silentmap',   label: 'Silent Map (Custom)',   ...P('acheron', 87, 194), color: '#38bdf8' },
      { id: 'ach_to_mkt', target: 'lorenmarket', label: 'Volver a Loren Market', ...P('acheron', 89, 194), color: '#fbbf24' }
    ],
    npcs: [
      { id: 'npc_ach_heal', name: 'Sacerdotisa Elemental', title: 'Suministros de Acheron', ...P('acheron', 88, 194), role: 'shop', modelKey: 'npc_healer_custom', color: '#c084fc', quests: [] }
    ],
    spawns: [
      S('acheron', 102, 195, 5, 'relic_sentinel',   5),
      S('acheron', 106, 194, 8, 'dinofols_mob',     5),
      S('acheron', 80,  172, 8, 'crimson_assassin', 5),
      S('acheron', 80,  160, 6, 'balog_custom',     1),
      S('acheron', 98,  146, 5, 'king_golem_boss',  1)
    ]
  }
};

// Merge all authentic Louis S6 Update 43 Gate.txt physical border & multi-floor portals onto each zone
for (const [zId, gates] of Object.entries(LOUIS_PHYSICAL_GATES_BY_ZONE)) {
  if (ZONES[zId]) {
    ZONES[zId].portals = [...(ZONES[zId].portals || []), ...gates];
  }
}

// Authentic Louis S6 Update 43 Golden Invasion Spots (InvasionSetBase.txt across all open continents!)
export const GOLDEN_INVASION_SPOTS = [
  { zoneId: 'lorencia',  tplId: 'golden_budge',     ...P('lorencia', 175, 128),  label: 'Pradera Este de Lorencia' },
  { zoneId: 'lorencia',  tplId: 'golden_dragon',    ...P('lorencia', 135, 92),   label: 'Puente Sur de Lorencia' },
  { zoneId: 'elbeland',  tplId: 'golden_budge',     ...P('elbeland', 106, 202),  label: 'Puente Crepuscular de Elbeland' },
  { zoneId: 'dungeon',   tplId: 'golden_titan',     ...P('dungeon', 205, 124),   label: 'Catacumbas de Dungeon' },
  { zoneId: 'noria',     tplId: 'golden_goblin',    ...P('noria', 162, 134),     label: 'Claro Sagrado de Noria' },
  { zoneId: 'devias',    tplId: 'golden_titan',     ...P('devias', 214, 72),     label: 'Llanura Helada de Devias' },
  { zoneId: 'losttower', tplId: 'golden_devil',     ...P('losttower', 220, 94),  label: 'Salón de Ceniza de Lost Tower' },
  { zoneId: 'atlans',    tplId: 'golden_lizard',    ...P('atlans', 40, 25),      label: 'Arrecife Luminoso de Atlans' },
  { zoneId: 'tarkan',    tplId: 'golden_tantallos', ...P('tarkan', 151, 55),     label: 'Dunas Ardientes de Tarkan' },
  { zoneId: 'aida',      tplId: 'golden_tantallos', ...P('aida', 106, 49),       label: 'Claro Dorado de Aida' },
  { zoneId: 'icarus',    tplId: 'golden_crust',     ...P('icarus', 34, 28),      label: 'Pasarelas de Ícaro' },
  { zoneId: 'kanturu',   tplId: 'golden_dragon',    ...P('kanturu', 66, 228),    label: 'Ruinas de Kanturu' },
  { zoneId: 'raklion',   tplId: 'golden_iron_knight',...P('raklion', 171, 207),  label: 'Glaciar de Raklion' }
];

// Authentic Crywolf Fortress Wolf Altars (dedicated crywolf map!)
export const CRYWOLF_ALTARS = [
  { id: 'altar_north', name: 'Altar del Lobo Norte', zoneId: 'crywolf', ...P('crywolf', 208, 48), spawnX: P('crywolf', 186, 42).x, spawnZ: P('crywolf', 186, 42).z },
  { id: 'altar_south', name: 'Altar del Lobo Sur',   zoneId: 'crywolf', ...P('crywolf', 207, 37), spawnX: P('crywolf', 186, 42).x, spawnZ: P('crywolf', 186, 42).z }
];

// Fase 2: Nodos 3D Recolectables de Profesiones WoW (Herboristería + Minería)
export const RESOURCE_NODES = [
  // Herboristería (Hierba Arcana + Esencia de Flor Viva)
  { id: 'res_lor_herb1', zoneId: 'lorencia',  kind: 'herb', name: 'Hierba de Lorencia',    color: '#4ade80', tier: 1, ...P('lorencia', 174, 124) },
  { id: 'res_lor_herb2', zoneId: 'lorencia',  kind: 'herb', name: 'Flor de la Pradera',    color: '#86efac', tier: 1, ...P('lorencia', 129, 92) },
  { id: 'res_elb_herb1', zoneId: 'elbeland',  kind: 'herb', name: 'Loto Crepuscular',      color: '#c084fc', tier: 2, ...P('elbeland', 54, 166) },
  { id: 'res_elb_herb2', zoneId: 'elbeland',  kind: 'herb', name: 'Salvia de Invocadora',  color: '#a855f7', tier: 2, ...P('elbeland', 102, 210) },
  { id: 'res_nor_herb1', zoneId: 'noria',     kind: 'herb', name: 'Hoja de Noria',         color: '#22c55e', tier: 2, ...P('noria', 156, 120) },
  { id: 'res_nor_herb2', zoneId: 'noria',     kind: 'herb', name: 'Orquídea Feérica',      color: '#34d399', tier: 3, ...P('noria', 176, 138) },
  { id: 'res_atl_herb1', zoneId: 'atlans',    kind: 'herb', name: 'Alga Bioluminiscente',  color: '#22d3ee', tier: 3, ...P('atlans', 36, 28) },
  { id: 'res_atl_herb2', zoneId: 'atlans',    kind: 'herb', name: 'Coral de Esencia Viva', color: '#38bdf8', tier: 3, ...P('atlans', 22, 42) },
  { id: 'res_aid_herb1', zoneId: 'aida',      kind: 'herb', name: 'Lirio Maldito de Aida', color: '#34d399', tier: 3, ...P('aida', 98, 28) },
  { id: 'res_swp_herb1', zoneId: 'swamp',     kind: 'herb', name: 'Loto del Pantano',      color: '#c084fc', tier: 4, ...P('swamp', 182, 122) },
  // Minería (Mineral de Mithril + Cristal Elemental)
  { id: 'res_dun_ore1',  zoneId: 'dungeon',   kind: 'ore',  name: 'Veta de Mithril Oscuro',color: '#94a3b8', tier: 1, ...P('dungeon', 216, 118) },
  { id: 'res_dun_ore2',  zoneId: 'dungeon',   kind: 'ore',  name: 'Cristal de la Cripta',  color: '#60a5fa', tier: 2, ...P('dungeon', 202, 123) },
  { id: 'res_lt_ore1',   zoneId: 'losttower', kind: 'ore',  name: 'Veta de Obsidiana',     color: '#f97316', tier: 2, ...P('losttower', 214, 79) },
  { id: 'res_lt_ore2',   zoneId: 'losttower', kind: 'ore',  name: 'Geoda de Ceniza',       color: '#fb923c', tier: 3, ...P('losttower', 208, 96) },
  { id: 'res_tar_ore1',  zoneId: 'tarkan',    kind: 'ore',  name: 'Veta de Fuego Tarkan',  color: '#f59e0b', tier: 3, ...P('tarkan', 154, 52) },
  { id: 'res_tar_ore2',  zoneId: 'tarkan',    kind: 'ore',  name: 'Cristal del Cañón',     color: '#facc15', tier: 3, ...P('tarkan', 142, 66) },
  { id: 'res_kan_ore1',  zoneId: 'kanturu',   kind: 'ore',  name: 'Núcleo de Refinería',   color: '#38bdf8', tier: 4, ...P('kanturu', 42, 220) },
  { id: 'res_kan_ore2',  zoneId: 'kanturu',   kind: 'ore',  name: 'Cristal Puro de Maya',  color: '#22d3ee', tier: 4, ...P('kanturu', 64, 226) },
  { id: 'res_rak_ore1',  zoneId: 'raklion',   kind: 'ore',  name: 'Cristal Glacial Raklion',color: '#7dd3fc', tier: 4, ...P('raklion', 196, 206) },
  { id: 'res_vul_ore1',  zoneId: 'vulcanus',  kind: 'ore',  name: 'Veta Magmática Gens',   color: '#ef4444', tier: 4, ...P('vulcanus', 102, 98) }
];

// Fase 3: Mercader Moss (Sumidero de Zen Clásico de MU Season 6)
export const MOSS_CHESTS = [
  { id: 'moss_weapon',  name: 'Cofre Misterioso de Armas',     cost: 1800, color: '#f59e0b', desc: 'Arma para tu clase (Rara/Épica/Legendaria + probabilidad de Arma 380 o Socket).' },
  { id: 'moss_trinket', name: 'Cofre Misterioso de Abalorios', cost: 2400, color: '#c084fc', desc: 'Abalorio/Colgante con efecto activo (proc) en combate.' },
  { id: 'moss_pet',     name: 'Cofre Misterioso de Mascotas',  cost: 3000, color: '#38bdf8', desc: 'Invoca una Mascota o Montura MU (Angel, Imp, Panda, Rudolf, Dinorant o raro Fenrir).' }
];

// Arenas Dedicadas MU S6 (Louis Update 43 — cada evento en su mapa oficial!)
export const DEVIL_SQUARE_ARENA = {
  zoneId: 'devilsquare',
  name: 'Devil Square (Mapa Oficial)',
  ...P('devilsquare', 137, 95),
  radius: 28,
  durationSec: 180,
  maxWaves: 4
};

export const CHAOS_CASTLE_ARENA = {
  zoneId: 'chaoscastle',
  name: 'Chaos Castle (Fortaleza del Caos)',
  ...P('chaoscastle', 34, 92),
  phaseRadii: [28, 20, 13],
  durationSec: 150,
  maxPhases: 3
};

export const ILLUSION_TEMPLE_ARENA = {
  zoneId: 'illusiontemple',
  name: 'Illusion Temple (Templo Sagrado)',
  ...P('illusiontemple', 144, 123),
  radius: 28,
  durationSec: 165,
  maxPhases: 3
};

export const DOPPELGANGER_ARENA = {
  zoneId: 'doppelganger',
  name: 'Doppelganger (Double Goer)',
  ...P('doppelganger', 196, 48),
  radius: 26,
  durationSec: 180,
  maxWaves: 3
};

export const IMPERIAL_GUARDIAN_ARENA = {
  zoneId: 'imperialguardian',
  name: 'Fortaleza Imperial (Gaion Kharein)',
  ...P('imperialguardian', 228, 34),
  radius: 28,
  durationSec: 195,
  maxStages: 3
};

// Piedras Angulares Míticas+ (WoW Mythic+ Keystones) — Todas las Mazmorras y Bandas S6!
export const MYTHIC_ZONES = new Set([
  'bloodcastle', 'kalima', 'kanturu', 'kanturu_core', 'raklion', 'raklion_boss',
  'swamp', 'landoftrials', 'refuge', 'imperialguardian', 'acheron'
]);

export const MYTHIC_AFFIXES = {
  tyrannical: {
    id: 'tyrannical',
    name: 'Furia del Señor',
    color: '#ef4444',
    desc: 'Los Jefes de la instancia tienen +30% HP y +15% daño.'
  },
  fortified: {
    id: 'fortified',
    name: 'Horda Endurecida',
    color: '#f97316',
    desc: 'Los monstruos no-jefe tienen +25% HP y +15% daño.'
  },
  volcanic: {
    id: 'volcanic',
    name: 'Suelo Ígneo',
    color: '#fbbf24',
    desc: 'Plumas ígneas erupcionan periódicamente bajo los pies de los héroes en combate.'
  },
  sanguine: {
    id: 'sanguine',
    name: 'Sangre Maldita',
    color: '#e11d48',
    desc: 'Al morir, los enemigos liberan icor maldito que cura a los monstruos cercanos y hiere a los héroes.'
  },
  lindormi: {
    id: 'lindormi',
    name: 'Bendición del Iniciado',
    color: '#38bdf8',
    desc: 'Iniciación Mítica (+2..+3): +12% Velocidad de movimiento y 0 pérdida de Zen al caer.'
  }
};

export function getActiveMythicAffixes(nowMs = Date.now()) {
  const weekNum = Math.floor((nowMs + 3 * 86400000) / 604800000); // Weekly ISO Monday UTC rotation
  const primary = (weekNum % 2 === 0) ? 'tyrannical' : 'fortified';
  const secondary = (Math.floor(weekNum / 2) % 2 === 0) ? 'volcanic' : 'sanguine';
  return [primary, secondary];
}

// Escalera gradual de Afijos Míticos (+2..+20; el botín escala hasta +10 y +11..+20 es Prestigio/Puntuación)
export function getMythicAffixesForLevel(level = 2, nowMs = Date.now()) {
  const lv = Math.max(2, Math.min(20, Math.round(Number(level) || 2)));
  const [primary, secondary] = getActiveMythicAffixes(nowMs);
  if (lv <= 3) return ['lindormi'];
  if (lv <= 6) return [secondary];
  if (lv <= 9) return [primary, secondary];
  return ['tyrannical', 'fortified', secondary];
}

export const MYTHIC_RATING_MILESTONES = [
  { rating: 500,  id: 'mplus_500',  title: 'Campeón Mítico',         bonusCatalyst: 1, rewardLabel: 'Título "Campeón Mítico" + 1 Carga de Catalizador' },
  { rating: 750,  id: 'mplus_750',  rewardZen: 15000, rewardSeals: { mythic: 2 }, rewardCoins: 30, rewardLabel: '15.000 Zen + 2 Sellos Míticos + 30 Cupones' },
  { rating: 1000, id: 'mplus_1000', wardrobe: { sets: ['set_phoenix_soul'], wings: ['wing_illusion'] }, rewardLabel: 'Guardarropa: Set Phoenix Soul + Wing of Illusion' },
  { rating: 1250, id: 'mplus_1250', rewardZen: 25000, rewardSeals: { mythic: 3 }, rewardJewels: { chaos: 1 }, rewardLabel: '25.000 Zen + 3 Sellos Míticos + 1 Jewel of Chaos' },
  { rating: 1500, id: 'mplus_1500', title: 'Señor de las Piedras',   wardrobe: { wings: ['wing_storm'], weapons: ['wpn_archangel_sword'] }, rewardLabel: 'Título "Señor de las Piedras" + Wing of Storm' },
  { rating: 1750, id: 'mplus_1750', rewardZen: 35000, rewardSeals: { raid: 2 }, rewardCoins: 40, rewardLabel: '35.000 Zen + 2 Sellos de Banda + 40 Cupones' },
  { rating: 2000, id: 'mplus_2000', title: 'Conquistador Mítico',    bonusCatalyst: 1, wardrobe: { wings: ['wing_eternal'] }, rewardLabel: 'Título "Conquistador Mítico" + 1 Catalizador + Wing of Eternal' },
  { rating: 2250, id: 'mplus_2250', rewardZen: 50000, rewardSeals: { raid: 3 }, rewardJewels: { harmony: 2 }, rewardLabel: '50.000 Zen + 3 Sellos de Banda + 2x Harmony' },
  { rating: 2500, id: 'mplus_2500', title: 'Heraldo del Abismo',     rewardCoins: 60, wardrobe: { sets: ['set_titan', 'set_brave', 'set_hades'] }, rewardLabel: 'Título "Heraldo del Abismo" + Guardarropa Tier 380 + 60 Cupones' },
  { rating: 2750, id: 'mplus_2750', rewardZen: 75000, rewardSeals: { raid: 4 }, rewardJewels: { chaos: 2 }, rewardLabel: '75.000 Zen + 4 Sellos de Banda + 2x Chaos' },
  { rating: 3000, id: 'mplus_3000', title: 'Leyenda Mítica +20',     rewardCoins: 100, wardrobe: { wings: ['wing_spacetime'] }, rewardLabel: 'Título "Leyenda Mítica +20" + Wing of Space-Time + 100 Cupones' },
  { rating: 3500, id: 'mplus_3500', title: 'Soberano de Temporada',  rewardZen: 150000, rewardJewels: { chaos: 3 }, rewardCoins: 150, rewardLabel: 'Título "Soberano de Temporada" + 150k Zen + 3x Chaos + 150 Cupones' }
];

// Contratos de Presa en Mundo Abierto
export const PREY_CONTRACTS = [
  {
    id: 'prey_normal', tier: 'normal', name: 'Contrato Normal: Rastro del Bosque', reqLv: 8,
    zones: ['elbeland', 'noria', 'devias'], defaultZone: 'noria', goal: 4,
    stalkerTpl: 'prey_stalker_normal', color: '#4ade80', rewardMult: 1.0, traderCoins: 20,
    desc: 'Caza 4 criaturas en Elbeland, Noria o Devias para atraer al Acechador de Presa.'
  },
  {
    id: 'prey_hard', tier: 'hard', name: 'Contrato Difícil: Sombra Glacial', reqLv: 24,
    zones: ['devias', 'losttower', 'atlans', 'aida', 'crywolf'], defaultZone: 'devias', goal: 4,
    stalkerTpl: 'prey_stalker_hard', color: '#f59e0b', rewardMult: 1.6, traderCoins: 30,
    desc: 'Caza 4 monstruos en Devias, Torre Perdida, Atlans, Aida o Crywolf y sobrevive a la emboscada élite.'
  },
  {
    id: 'prey_nightmare', tier: 'nightmare', name: 'Contrato Pesadilla: Cazador del Vacío', reqLv: 40,
    zones: ['tarkan', 'karutan', 'icarus', 'vulcanus', 'barracks'], defaultZone: 'tarkan', goal: 4,
    stalkerTpl: 'prey_stalker_nightmare', color: '#e879f9', rewardMult: 2.3, traderCoins: 45,
    desc: 'Caza 4 bestias en Tarkan, Karutan, Ícaro, Vulcanus o Barracks para invocar al Acechador Abisal.'
  }
];

// Calendario Automático de Eventos Estacionales de MU S6
export const SEASONAL_EVENTS = [
  {
    id: 'winter_devias', name: 'Festival de Invierno en Devias', icon: '❄️', color: '#38bdf8',
    zoneId: 'devias', xpBonus: 0.15, bossTpl: 'winter_grinch', bossName: 'Yeti Robaregalos',
    traderCoins: 35, title: 'Caminante del Invierno',
    desc: '+15% XP Estacional en todo el reino y Jefe Festivo "Yeti Robaregalos" en Devias.'
  },
  {
    id: 'lunar_noria', name: 'Festival Lunar de Noria', icon: '🏮', color: '#facc15',
    zoneId: 'noria', xpBonus: 0.15, bossTpl: 'winter_grinch', bossName: 'Guardián del Farol Lunar',
    traderCoins: 35, title: 'Heraldo Lunar',
    desc: '+15% XP Estacional y encuentro festivo del Cónclave en los claros de Noria.'
  },
  {
    id: 'solstice_tarkan', name: 'Solsticio de Fuego en Tarkan', icon: '🔥', color: '#fb923c',
    zoneId: 'tarkan', xpBonus: 0.15, bossTpl: 'winter_grinch', bossName: 'Coloso del Solsticio',
    traderCoins: 35, title: 'Señor del Solsticio',
    desc: '+15% XP Estacional y desafío ardiente en las arenas rojas de Tarkan.'
  },
  {
    id: 'hallows_lorencia', name: 'Noche de las Sombras en Lorencia', icon: '🎃', color: '#c084fc',
    zoneId: 'lorencia', xpBonus: 0.15, bossTpl: 'winter_grinch', bossName: 'Espectro de la Cosecha',
    traderCoins: 35, title: 'Cazador de Sombras',
    desc: '+15% XP Estacional y aparición espectral a las afueras de Lorencia.'
  },
  {
    id: 'darkmoon_elbeland', name: 'Feria de la Luna Oscura en Elbeland', icon: '🌙', color: '#e879f9',
    zoneId: 'elbeland', xpBonus: 0.10, bossTpl: 'winter_grinch', bossName: 'Ilusionista del Eclipse',
    traderCoins: 30, title: 'Viajero del Eclipse',
    desc: '+10% XP Estacional y desafíos místicos por Cupones del Viajero en Elbeland.'
  }
];

export function getActiveSeasonalEvent(nowMs = Date.now()) {
  const d = new Date(nowMs);
  const m = d.getUTCMonth() + 1; // 1..12
  const day = d.getUTCDate();
  if (m === 12 || (m === 1 && day <= 15)) return SEASONAL_EVENTS[0];
  if ((m === 1 && day >= 16) || m === 2) return SEASONAL_EVENTS[1];
  if ((m === 6 && day >= 15) || (m === 7 && day <= 15)) return SEASONAL_EVENTS[2];
  if ((m === 10 && day >= 15) || (m === 11 && day <= 5)) return SEASONAL_EVENTS[3];
  return SEASONAL_EVENTS[4];
}

// =========================================================================
// PUNTO 9: SEMANA DE REGRESO A ZONAS CLÁSICAS ("ECOS DEL PASADO" SEMANAL)
// =========================================================================
export const LEGACY_RETURN_ROTATION = [
  { id: 'echo_lorencia',  zoneId: 'lorencia',  name: 'Ecos de las Catacumbas de Lorencia', icon: '🏰', color: '#f59e0b', desc: 'Revive la campiña clásica de Lorencia escalada a tu nivel real.' },
  { id: 'echo_noria',     zoneId: 'noria',     name: 'Ecos del Bosque Ancestral de Noria', icon: '🌿', color: '#4ade80', desc: 'Los claros místicos de Noria despiertan con criaturas escaladas a tu nivel.' },
  { id: 'echo_devias',    zoneId: 'devias',    name: 'Ecos de la Ciudadela Helada de Devias', icon: '❄️', color: '#38bdf8', desc: 'La tormenta glacial de Devias escala a tu nivel con botín renovado.' },
  { id: 'echo_losttower', zoneId: 'losttower', name: 'Ecos de la Torre Perdida', icon: '🗼', color: '#c084fc', desc: 'Asciende la Torre Perdida con Balrog y sus legiones ajustados a tu poder.' },
  { id: 'echo_atlans',    zoneId: 'atlans',    name: 'Ecos de las Profundidades de Atlans', icon: '🔱', color: '#22d3ee', desc: 'Sumerge tu arma en las aguas ancestrales de Atlans escaladas a tu nivel.' },
  { id: 'echo_tarkan',    zoneId: 'tarkan',    name: 'Ecos de las Arenas Rojas de Tarkan', icon: '🔥', color: '#fb923c', desc: 'Enfrenta a Zaikan y los mutantes del desierto al nivel de tu héroe.' }
];

export const LEGACY_RETURN_COSMETIC = {
  weeksRequired: 4,
  title: 'Cronista del Pasado',
  wardrobe: { wings: ['wing_eternal'], weapons: ['wpn_archangel_sword'] },
  label: 'Título «Cronista del Pasado» + Wing of Eternal + Archangel Sword (Guardarropa)'
};

export function getActiveLegacyReturnEvent(nowMs = Date.now()) {
  const weekNum = Math.floor((nowMs + 3 * 86400000) / 604800000);
  const idx = ((weekNum % LEGACY_RETURN_ROTATION.length) + LEGACY_RETURN_ROTATION.length) % LEGACY_RETURN_ROTATION.length;
  return { ...LEGACY_RETURN_ROTATION[idx], weekKey: 'W' + weekNum };
}

// +5% XP por cada completado (1..3); al llegar a 4 completados semanales salta a +30% XP fijo!
export function getLegacyReturnXpBonus(runs = 0) {
  const r = Math.max(0, Math.floor(Number(runs) || 0));
  if (r >= 4) return 0.30;
  return +(r * 0.05).toFixed(2);
}

// =========================================================================
// PUNTO 11: ABISMOS DE KALIMA (CONTENIDO SOLO POR NIVELES 1..11 + COMPAÑERO IA)
// =========================================================================
export const ABYSS_MAX_TIER = 11;
export const ABYSS_LOOT_MAX_PLUS = 9; // Techo estricto por debajo de Mítica+ (+11) y Bandas (+13)

export const COMPANION_ROLES = {
  tank: {
    id: 'tank',
    name: 'Guardián Vanguardia',
    roleLabel: 'Tanque',
    modelKey: 'npc_commander',
    color: '#f59e0b',
    dmgTakenMult: 0.65,
    tickSec: 3.0,
    desc: 'Reduce el daño que recibes un 35%, provoca a los enemigos del Abismo y aplica golpes de escudo.'
  },
  healer: {
    id: 'healer',
    name: 'Centinela de Noria',
    roleLabel: 'Sanador',
    modelKey: 'npc_elf',
    color: '#4ade80',
    healHpPct: 0.14,
    healSdPct: 0.12,
    tickSec: 3.4,
    desc: 'Restaura 14% HP y 12% Escudo SD cada 3.4s y disipa aturdimientos o silencios.'
  },
  dps: {
    id: 'dps',
    name: 'Arcanista del Cónclave',
    roleLabel: 'DPS',
    modelKey: 'npc_wizard',
    color: '#38bdf8',
    dmgRatio: 0.85,
    tickSec: 2.4,
    desc: 'Lanza descargas arcanas cada 2.4s contra el enemigo más cercano del Abismo.'
  }
};

export const ABYSS_TIERS = Array.from({ length: ABYSS_MAX_TIER }, (_, i) => {
  const tier = i + 1;
  const reqLv = Math.min(60, 8 + (tier - 1) * 5);
  const maxPlus = Math.min(ABYSS_LOOT_MAX_PLUS, 3 + Math.floor((tier + 1) / 2));
  const vaultDiffLv = Math.min(48, 12 + tier * 3); // Por debajo del techo de Mítica+/Bandas (Nv.60)
  return {
    tier,
    name: `Abismo Nivel ${tier}`,
    reqLv,
    hpMult: +(0.85 + (tier - 1) * 0.24).toFixed(2),
    dmgMult: +(0.80 + (tier - 1) * 0.16).toFixed(2),
    waves: 3,
    maxPlus,
    dungeonSeals: tier >= 8 ? 2 : 1,
    traderCoins: 8 + tier * 2,
    zenReward: 1200 + tier * 650,
    vaultDiffLv,
    bossName: tier >= 9 ? 'Soberano Sombrío del Abismo' : tier >= 5 ? 'Centinela Abisal de Kalima' : 'Acechador de las Profundidades'
  };
});

export const MOB_TEMPLATES = {
  // === LORENCIA ===
  spider:       { id: 'spider',       name: 'Araña de Lorencia', level: 2,  rank: 'normal', hp: 130,  dmg: 11, xp: 52,  zen: 44,  speed: 4.5, range: 3.2, scale: 0.85, bodyColor: '#5b3a29', accentColor: '#ef4444', shape: 'brute' },
  budge_dragon: { id: 'budge_dragon', name: 'Budge Dragon',      level: 3,  rank: 'normal', hp: 165,  dmg: 14, xp: 68,  zen: 55,  speed: 4.2, range: 3.6, scale: 0.95, bodyColor: '#b53b2a', accentColor: '#ffaa33', shape: 'dragon', flying: true, flyHeight: 0.42 },
  bull_fighter: { id: 'bull_fighter', name: 'Bull Fighter',      level: 6,  rank: 'normal', hp: 255,  dmg: 20, xp: 105, zen: 85,  speed: 4.5, range: 4.0, scale: 1.15, bodyColor: '#7c3f2c', accentColor: '#d9c6a5', shape: 'brute' },
  giant_lor:    { id: 'giant_lor',    name: 'Gigante de Lorencia', level: 8, rank: 'normal', hp: 330, dmg: 25, xp: 138, zen: 112, speed: 3.8, range: 4.4, scale: 1.38, bodyColor: '#6b5344', accentColor: '#f59e0b', shape: 'brute' },
  skeleton_war: { id: 'skeleton_war', name: 'Skeleton Warrior',  level: 10, rank: 'normal', hp: 380,  dmg: 28, xp: 160, zen: 130, speed: 4.8, range: 4.0, scale: 1.05, bodyColor: '#d8d4c5', accentColor: '#8899aa', shape: 'humanoid' },
  lich_elite:   { id: 'lich_elite',   name: 'Lich de Lorencia',  level: 14, rank: 'elite',  hp: 920,  dmg: 44, xp: 420, zen: 340, speed: 4.0, range: 14,  scale: 1.35, bodyColor: '#4a2c6b', accentColor: '#58e1ff', shape: 'caster',
    mechanics: [{ name: 'Rayo Necrótico', type: 'cast_interrupt', cd: 9, cast: 2.5, dmgMult: 2.1, color: '#a855f7' }] },

  // === ELBELAND ===
  strange_rabbit:     { id: 'strange_rabbit',     name: 'Conejo Corrompido', level: 9,  rank: 'normal', hp: 310,  dmg: 23, xp: 135, zen: 115, speed: 5.0, range: 3.8, scale: 0.96, bodyColor: '#a855f7', accentColor: '#e9d5ff', shape: 'brute' },
  polluted_butterfly: { id: 'polluted_butterfly', name: 'Mariposa Maldita',  level: 12, rank: 'normal', hp: 410,  dmg: 30, xp: 185, zen: 155, speed: 5.2, range: 5.5, scale: 1.05, bodyColor: '#c084fc', accentColor: '#86efac', shape: 'caster', flying: true, flyHeight: 0.48 },
  cursed_lich:        { id: 'cursed_lich',        name: 'Lich de Elbeland',  level: 15, rank: 'normal', hp: 540,  dmg: 38, xp: 245, zen: 205, speed: 4.3, range: 13,  scale: 1.18, bodyColor: '#581c87', accentColor: '#38bdf8', shape: 'caster',
    mechanics: [{ name: 'Sello Maldito', type: 'cast_interrupt', cd: 10, cast: 2.4, dmgMult: 2.0, color: '#c084fc' }] },
  captain_grizzly:    { id: 'captain_grizzly',    name: 'Capitán Grizzly',   level: 16, rank: 'normal', hp: 620,  dmg: 42, xp: 270, zen: 230, speed: 4.4, range: 4.5, scale: 1.35, bodyColor: '#5b4636', accentColor: '#c084fc', shape: 'brute' },
  totem_golem:        { id: 'totem_golem',        name: 'Golem Tótem Ancestral (Jefe)', level: 18, rank: 'boss', hp: 2800, dmg: 64, xp: 1350, zen: 1200, speed: 3.9, range: 5.2, scale: 1.85, bodyColor: '#6b21a8', accentColor: '#fde047', shape: 'brute',
    phases: [{ hpPct: 0.50, yell: '¡FASE 2: Las runas de Elbeland resuenan con furia!', dmgMult: 1.22, color: '#c084fc' }],
    mechanics: [{ name: 'Temblor del Tótem', type: 'aoe_ground', cd: 7.5, cast: 2.0, radius: 8.0, dmgMult: 2.2, color: '#c084fc' }] },

  // === DUNGEON ===
  hell_hound:      { id: 'hell_hound',      name: 'Sabueso Infernal',       level: 13, rank: 'normal', hp: 450,  dmg: 34, xp: 200, zen: 165, speed: 5.4, range: 3.8, scale: 1.02, bodyColor: '#7f1d1d', accentColor: '#fb923c', shape: 'brute' },
  cyclops:         { id: 'cyclops',         name: 'Cíclope de Dungeon',     level: 15, rank: 'normal', hp: 560,  dmg: 40, xp: 245, zen: 205, speed: 4.3, range: 4.5, scale: 1.30, bodyColor: '#57534e', accentColor: '#f87171', shape: 'brute' },
  ghost_dun:       { id: 'ghost_dun',       name: 'Espectro de la Cripta',  level: 16, rank: 'normal', hp: 590,  dmg: 43, xp: 265, zen: 220, speed: 4.9, range: 5.0, scale: 1.12, bodyColor: '#64748b', accentColor: '#a5f3fc', shape: 'caster', flying: true, flyHeight: 0.42 },
  dark_knight_mob: { id: 'dark_knight_mob', name: 'Caballero de la Cripta', level: 18, rank: 'normal', hp: 690,  dmg: 46, xp: 295, zen: 245, speed: 4.7, range: 4.4, scale: 1.18, bodyColor: '#334155', accentColor: '#f87171', shape: 'humanoid' },
  gorgon_boss:     { id: 'gorgon_boss',     name: 'Gorgon, Señor de las Catacumbas (Jefe)', level: 24, rank: 'boss', hp: 4400, dmg: 88, xp: 2200, zen: 1950, speed: 4.4, range: 5.8, scale: 2.05, bodyColor: '#991b1b', accentColor: '#fbbf24', shape: 'boss',
    phases: [
      { hpPct: 0.60, yell: '¡FASE 2: Las antorchas de Dungeon arderán con vuestros huesos!', dmgMult: 1.18, color: '#ef4444' },
      { hpPct: 0.25, yell: '¡FASE 3 (IRA DE GORGON): Nadie abandona mi cripta con vida!', dmgMult: 1.32, color: '#f97316' }
    ],
    mechanics: [
      { name: 'Onda Infernal de Gorgon', type: 'aoe_ground', cd: 7.5, cast: 1.9, radius: 8.5, dmgMult: 2.3, color: '#ef4444' },
      { name: 'Maldición de Huesos',     type: 'cast_interrupt', cd: 12, cast: 2.6, dmgMult: 2.5, color: '#f59e0b' }
    ] },

  // === GOLDEN INVASION MONSTERS (Authentic Louis S6 InvasionSetBase.txt) ===
  golden_budge:       { id: 'golden_budge',       modelTpl: 'budge_dragon',    name: 'Golden Budge Dragon',            level: 10, rank: 'golden', golden: true, boxTier: 1, hp: 780,  dmg: 32,  xp: 520,  zen: 850,  speed: 4.8, range: 4.2, scale: 1.35, bodyColor: '#facc15', accentColor: '#fef08a', shape: 'dragon', flying: true, flyHeight: 0.48,
    mechanics: [{ name: 'Aliento Dorado', type: 'aoe_ground', cd: 8, cast: 1.9, radius: 6.5, dmgMult: 1.9, color: '#facc15' }] },
  golden_goblin:      { id: 'golden_goblin',      modelTpl: 'noria_goblin',    name: 'Golden Goblin de Noria',         level: 16, rank: 'golden', golden: true, boxTier: 1, hp: 1180, dmg: 44,  xp: 820,  zen: 1250, speed: 5.1, range: 4.4, scale: 1.40, bodyColor: '#facc15', accentColor: '#fef08a', shape: 'humanoid',
    mechanics: [{ name: 'Furia Dorada', type: 'aoe_ground', cd: 8, cast: 1.9, radius: 7.0, dmgMult: 2.0, color: '#facc15' }] },
  golden_dragon:      { id: 'golden_dragon',                                   name: 'Golden Dragon (Invasión)',       level: 22, rank: 'golden', golden: true, boxTier: 3, hp: 2200, dmg: 68,  xp: 1450, zen: 2200, speed: 5.0, range: 5.5, scale: 1.95, bodyColor: '#eab308', accentColor: '#fef08a', shape: 'dragon', flying: true, flyHeight: 0.85,
    mechanics: [{ name: 'Llamarada Imperial Dorada', type: 'aoe_ground', cd: 7.5, cast: 1.9, radius: 8.5, dmgMult: 2.2, color: '#f59e0b' }] },
  golden_devil:       { id: 'golden_devil',       modelTpl: 'lt_devil',        name: 'Golden Devil de Lost Tower',     level: 32, rank: 'golden', golden: true, boxTier: 3, hp: 3300, dmg: 90,  xp: 2150, zen: 3000, speed: 5.0, range: 5.4, scale: 1.65, bodyColor: '#facc15', accentColor: '#fde047', shape: 'humanoid', flying: true, flyHeight: 0.58,
    mechanics: [{ name: 'Rayo Áureo Infernal', type: 'aoe_ground', cd: 7.8, cast: 1.9, radius: 8.0, dmgMult: 2.3, color: '#facc15' }] },
  golden_tantallos:   { id: 'golden_tantallos',   modelTpl: 'tarkan_tantallos',name: 'Golden Tantallos (Invasión)',    level: 28, rank: 'golden', golden: true, boxTier: 3, hp: 2900, dmg: 82,  xp: 1850, zen: 2700, speed: 4.3, range: 5.0, scale: 1.75, bodyColor: '#facc15', accentColor: '#fde047', shape: 'brute',
    mechanics: [{ name: 'Terremoto Áureo', type: 'aoe_ground', cd: 8, cast: 2.0, radius: 8.0, dmgMult: 2.3, color: '#facc15' }] },
  golden_lizard:      { id: 'golden_lizard',      modelTpl: 'lizard_king',     name: 'Golden Lizard King (Invasión)',  level: 36, rank: 'golden', golden: true, boxTier: 4, hp: 4100, dmg: 102, xp: 2750, zen: 3600, speed: 4.8, range: 5.4, scale: 1.80, bodyColor: '#facc15', accentColor: '#7dd3fc', shape: 'brute',
    mechanics: [{ name: 'Marejada Dorada', type: 'aoe_ground', cd: 7.5, cast: 1.9, radius: 8.5, dmgMult: 2.4, color: '#facc15' }] },
  golden_titan:       { id: 'golden_titan',       modelTpl: 'yeti_dev',        name: 'Golden Titan de Devias',         level: 36, rank: 'golden', golden: true, boxTier: 4, hp: 4200, dmg: 105, xp: 2800, zen: 3800, speed: 4.6, range: 5.2, scale: 1.85, bodyColor: '#facc15', accentColor: '#fef9c3', shape: 'brute',
    mechanics: [{ name: 'Martillo Dorado', type: 'aoe_ground', cd: 7.5, cast: 1.9, radius: 8.5, dmgMult: 2.4, color: '#eab308' }] },
  golden_crust:       { id: 'golden_crust',       modelTpl: 'mega_crust',      name: 'Golden Mega Crust de Ícaro',     level: 48, rank: 'golden', golden: true, boxTier: 5, hp: 5600, dmg: 145, xp: 3800, zen: 4800, speed: 5.1, range: 6.0, scale: 1.85, bodyColor: '#facc15', accentColor: '#fef08a', shape: 'brute', flying: true, flyHeight: 0.68,
    mechanics: [{ name: 'Torbellino Celestial Dorado', type: 'aoe_ground', cd: 7.2, cast: 1.9, radius: 8.8, dmgMult: 2.5, color: '#facc15' }] },
  golden_iron_knight: { id: 'golden_iron_knight', modelTpl: 'raklion_knight',  name: 'Golden Iron Knight de Raklion',  level: 56, rank: 'golden', golden: true, boxTier: 5, hp: 7400, dmg: 178, xp: 5200, zen: 6400, speed: 4.9, range: 5.8, scale: 1.95, bodyColor: '#facc15', accentColor: '#7dd3fc', shape: 'humanoid',
    mechanics: [{ name: 'Tajo Imperial de Raklion', type: 'aoe_ground', cd: 7.0, cast: 1.8, radius: 9.0, dmgMult: 2.6, color: '#facc15' }] },

  // === NORIA ===
  noria_goblin:   { id: 'noria_goblin',   name: 'Goblin de Noria',           level: 17, rank: 'normal', hp: 560,  dmg: 38, xp: 240, zen: 200, speed: 5.0, range: 4.0, scale: 0.92, bodyColor: '#3f7d3a', accentColor: '#d9a441', shape: 'humanoid' },
  chain_scorpion: { id: 'chain_scorpion', name: 'Escorpión de Cadena',       level: 19, rank: 'normal', hp: 640,  dmg: 42, xp: 275, zen: 225, speed: 4.8, range: 4.0, scale: 1.05, bodyColor: '#166534', accentColor: '#facc15', shape: 'brute' },
  beetle_mon:     { id: 'beetle_mon',     name: 'Beetle Monster',            level: 21, rank: 'normal', hp: 720,  dmg: 46, xp: 310, zen: 250, speed: 4.6, range: 4.2, scale: 1.15, bodyColor: '#256c58', accentColor: '#86efac', shape: 'brute' },
  forest_monster: { id: 'forest_monster', name: 'Bestia del Bosque',         level: 23, rank: 'normal', hp: 860,  dmg: 52, xp: 365, zen: 295, speed: 4.3, range: 4.4, scale: 1.30, bodyColor: '#15803d', accentColor: '#bef264', shape: 'brute' },
  stone_golem:    { id: 'stone_golem',    name: 'Stone Golem',               level: 25, rank: 'normal', hp: 1020, dmg: 58, xp: 420, zen: 340, speed: 3.6, range: 4.6, scale: 1.45, bodyColor: '#69727c', accentColor: '#4ade80', shape: 'brute' },
  agon_elite:     { id: 'agon_elite',     name: 'Agon, Guardián del Bosque', level: 28, rank: 'elite',  hp: 2100, dmg: 76, xp: 880, zen: 680, speed: 4.4, range: 5.0, scale: 1.55, bodyColor: '#1f5e42', accentColor: '#facc15', shape: 'brute',
    mechanics: [{ name: 'Pisotón Esmeralda', type: 'aoe_ground', cd: 8, cast: 2.0, radius: 7.5, dmgMult: 2.2, color: '#22c55e' }] },

  // === DEVIAS ===
  devias_worm:    { id: 'devias_worm',    name: 'Gusano Glacial',      level: 24, rank: 'normal', hp: 980,  dmg: 58,  xp: 430,  zen: 350,  speed: 4.3, range: 4.2, scale: 1.10, bodyColor: '#94a3b8', accentColor: '#38bdf8', shape: 'brute' },
  ice_monster:    { id: 'ice_monster',    name: 'Ice Monster',         level: 26, rank: 'normal', hp: 1120, dmg: 64,  xp: 490,  zen: 390,  speed: 4.2, range: 4.5, scale: 1.25, bodyColor: '#7dd3fc', accentColor: '#e0f2fe', shape: 'brute' },
  devias_hommerd: { id: 'devias_hommerd', name: 'Hommerd de Devias',   level: 28, rank: 'normal', hp: 1220, dmg: 70,  xp: 545,  zen: 435,  speed: 4.6, range: 4.4, scale: 1.24, bodyColor: '#475569', accentColor: '#7dd3fc', shape: 'humanoid' },
  assassin_dev:   { id: 'assassin_dev',   name: 'Assassin de Devias',  level: 30, rank: 'normal', hp: 1320, dmg: 78,  xp: 610,  zen: 480,  speed: 5.6, range: 4.2, scale: 1.05, bodyColor: '#334155', accentColor: '#38bdf8', shape: 'humanoid' },
  yeti_dev:       { id: 'yeti_dev',       name: 'Elite Yeti',          level: 33, rank: 'normal', hp: 1680, dmg: 90,  xp: 740,  zen: 590,  speed: 4.4, range: 4.8, scale: 1.5,  bodyColor: '#cbd5e1', accentColor: '#60a5fa', shape: 'brute' },
  ice_queen:      { id: 'ice_queen',      name: 'Ice Queen',           level: 36, rank: 'elite',  hp: 3400, dmg: 114, xp: 1520, zen: 1080, speed: 4.5, range: 16,  scale: 1.45, bodyColor: '#38bdf8', accentColor: '#ffffff', shape: 'caster',
    mechanics: [
      { name: 'Ventisca de Devias', type: 'aoe_ground', cd: 8, cast: 2.1, radius: 8.5, dmgMult: 2.3, color: '#38bdf8' },
      { name: 'Helada Mortal', type: 'cast_interrupt', cd: 12, cast: 2.6, dmgMult: 2.5, color: '#93c5fd' }
    ] },

  // === LOST TOWER ===
  lt_shadow:    { id: 'lt_shadow',    name: 'Sombra de la Torre',     level: 29, rank: 'normal', hp: 1420, dmg: 76,  xp: 630,  zen: 500,  speed: 5.0, range: 4.4, scale: 1.15, bodyColor: '#312e81', accentColor: '#a855f7', shape: 'caster', flying: true, flyHeight: 0.42 },
  death_cow:    { id: 'death_cow',    name: 'Death Cow de la Torre',  level: 31, rank: 'normal', hp: 1560, dmg: 82,  xp: 690,  zen: 545,  speed: 4.5, range: 4.6, scale: 1.36, bodyColor: '#5c2d23', accentColor: '#fb923c', shape: 'brute' },
  lt_devil:     { id: 'lt_devil',     name: 'Demonio de Lost Tower',  level: 32, rank: 'normal', hp: 1680, dmg: 88,  xp: 740,  zen: 590,  speed: 4.9, range: 5.2, scale: 1.25, bodyColor: '#7f1d1d', accentColor: '#fb923c', shape: 'humanoid', flying: true, flyHeight: 0.58 },
  death_knight: { id: 'death_knight', name: 'Caballero de la Muerte', level: 35, rank: 'normal', hp: 2050, dmg: 102, xp: 880,  zen: 710,  speed: 4.8, range: 4.8, scale: 1.32, bodyColor: '#1e293b', accentColor: '#ef4444', shape: 'humanoid' },
  balrog_boss:  { id: 'balrog_boss',  name: 'Balrog, Señor de la Torre (Jefe)', level: 38, rank: 'boss', hp: 7200, dmg: 132, xp: 3600, zen: 3100, speed: 4.7, range: 6.0, scale: 2.15, bodyColor: '#991b1b', accentColor: '#f97316', shape: 'boss',
    phases: [
      { hpPct: 0.60, yell: '¡FASE 2: La Torre Perdida arde con mi guadaña infernal!', dmgMult: 1.18, color: '#f97316' },
      { hpPct: 0.28, yell: '¡FASE 3 (FURIA DE BALROG): Cenizas seréis bajo mis pies!', dmgMult: 1.34, color: '#ef4444' }
    ],
    mechanics: [
      { name: 'Guadaña de Fuego', type: 'aoe_ground', cd: 7.0, cast: 1.9, radius: 9.0, dmgMult: 2.4, color: '#f97316' },
      { name: 'Pacto Infernal',   type: 'heal_interrupt', cd: 14, cast: 3.0, healPct: 0.14, color: '#ef4444' }
    ] },

  // === ATLANS ===
  atlans_bahamut:  { id: 'atlans_bahamut',  name: 'Bahamut de Atlans',  level: 34, rank: 'normal', hp: 1850, dmg: 94,  xp: 810,  zen: 650,  speed: 5.0, range: 4.5, scale: 1.18, bodyColor: '#0e7490', accentColor: '#67e8f9', shape: 'brute', flying: true, flyHeight: 0.45 },
  atlans_vepar:    { id: 'atlans_vepar',    name: 'Vepar Abisal',       level: 37, rank: 'normal', hp: 2050, dmg: 106, xp: 920,  zen: 740,  speed: 4.8, range: 14,  scale: 1.15, bodyColor: '#155e75', accentColor: '#a5f3fc', shape: 'caster', flying: true, flyHeight: 0.42 },
  silver_valkyrie: { id: 'silver_valkyrie', name: 'Valquiria de Plata', level: 40, rank: 'normal', hp: 2380, dmg: 118, xp: 1060, zen: 850,  speed: 5.2, range: 15,  scale: 1.24, bodyColor: '#64748b', accentColor: '#38bdf8', shape: 'humanoid', flying: true, flyHeight: 0.48 },
  lizard_king:     { id: 'lizard_king',     name: 'Rey Lagarto',        level: 42, rank: 'elite',  hp: 3900, dmg: 132, xp: 1720, zen: 1300, speed: 4.6, range: 5.2, scale: 1.52, bodyColor: '#0f766e', accentColor: '#22d3ee', shape: 'brute',
    mechanics: [{ name: 'Chorro Abisal', type: 'aoe_ground', cd: 8.0, cast: 1.9, radius: 7.5, dmgMult: 2.2, color: '#22d3ee' }] },
  hydra_boss:      { id: 'hydra_boss',      name: 'Hidra de las Profundidades (Jefe)', level: 44, rank: 'boss', hp: 9200, dmg: 148, xp: 4500, zen: 4000, speed: 4.4, range: 12, scale: 2.25, bodyColor: '#0e7490', accentColor: '#38bdf8', shape: 'dragon',
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: Las corrientes abisales de Atlans os arrastrarán!', dmgMult: 1.18, color: '#22d3ee' },
      { hpPct: 0.30, yell: '¡FASE 3: Las tres cabezas de la Hidra despiertan!', dmgMult: 1.35, color: '#38bdf8' }
    ],
    mechanics: [
      { name: 'Tsunami de Atlans',    type: 'aoe_ground',     cd: 7.0, cast: 1.9, radius: 9.5, dmgMult: 2.5, color: '#22d3ee' },
      { name: 'Regeneración Abisal',  type: 'heal_interrupt', cd: 13,  cast: 2.9, healPct: 0.15, color: '#38bdf8' }
    ] },

  // === TARKAN ===
  tarkan_mutant:    { id: 'tarkan_mutant',    name: 'Mutante de Tarkan',   level: 42, rank: 'normal', hp: 2650, dmg: 126, xp: 1180, zen: 940,  speed: 4.8, range: 4.6, scale: 1.25, bodyColor: '#7c2d12', accentColor: '#fb923c', shape: 'brute' },
  iron_wheel:       { id: 'iron_wheel',       name: 'Iron Wheel',          level: 44, rank: 'normal', hp: 2800, dmg: 132, xp: 1250, zen: 1000, speed: 5.2, range: 4.8, scale: 1.32, bodyColor: '#92400e', accentColor: '#fbbf24', shape: 'brute' },
  bloody_wolf:      { id: 'bloody_wolf',      name: 'Lobo Sangriento',     level: 45, rank: 'normal', hp: 2950, dmg: 138, xp: 1320, zen: 1060, speed: 5.6, range: 4.5, scale: 1.24, bodyColor: '#991b1b', accentColor: '#fca5a5', shape: 'brute' },
  tarkan_tantallos: { id: 'tarkan_tantallos', name: 'Tantallos de Hierro', level: 48, rank: 'normal', hp: 3450, dmg: 150, xp: 1520, zen: 1220, speed: 4.5, range: 5.2, scale: 1.48, bodyColor: '#78350f', accentColor: '#f59e0b', shape: 'brute' },
  beam_knight:      { id: 'beam_knight',      name: 'Caballero del Rayo',  level: 50, rank: 'elite',  hp: 4600, dmg: 162, xp: 2050, zen: 1650, speed: 5.0, range: 6.0, scale: 1.42, bodyColor: '#92400e', accentColor: '#fde047', shape: 'humanoid',
    mechanics: [{ name: 'Lanza Solar', type: 'cast_interrupt', cd: 10, cast: 2.4, dmgMult: 2.4, color: '#fbbf24' }] },
  zaikan_boss:      { id: 'zaikan_boss',      name: 'Zaikan, Tirano del Desierto (Jefe)', level: 52, rank: 'boss', hp: 11800, dmg: 172, xp: 5600, zen: 5100, speed: 4.7, range: 11, scale: 2.35, bodyColor: '#b45309', accentColor: '#fde047', shape: 'boss',
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: Las arenas de Tarkan se funden en magma!', dmgMult: 1.18, color: '#f97316' },
      { hpPct: 0.30, yell: '¡FASE 3 (LLAMA DE ZAIKAN): ¡Nadie cruza mi desierto!', dmgMult: 1.36, color: '#ef4444' }
    ],
    mechanics: [
      { name: 'Tormenta de Arena Ardiente', type: 'aoe_ground',     cd: 6.8, cast: 1.9, radius: 9.5, dmgMult: 2.5, color: '#f97316' },
      { name: 'Lanza de Magma',             type: 'cast_interrupt', cd: 11,  cast: 2.5, dmgMult: 2.6, color: '#facc15' }
    ] },

  // === ICARUS (Native airborne sky creatures — NO Dark Knight wings attached!) ===
  icarus_alquamos: { id: 'icarus_alquamos', name: 'Alquamos Celestial',  level: 50, rank: 'normal', hp: 3550, dmg: 158, xp: 1620, zen: 1320, speed: 5.1, range: 6.0, scale: 1.28, bodyColor: '#1d4ed8', accentColor: '#93c5fd', shape: 'caster', flying: true, flyHeight: 0.75 },
  mega_crust:      { id: 'mega_crust',      name: 'Mega Crust Celestial',level: 52, rank: 'normal', hp: 3750, dmg: 164, xp: 1720, zen: 1400, speed: 4.8, range: 5.5, scale: 1.34, bodyColor: '#2563eb', accentColor: '#67e8f9', shape: 'brute', flying: true, flyHeight: 0.65 },
  queen_rainier:   { id: 'queen_rainier',   name: 'Reina Rainier',       level: 53, rank: 'normal', hp: 3950, dmg: 170, xp: 1820, zen: 1480, speed: 5.0, range: 14,  scale: 1.32, bodyColor: '#4338ca', accentColor: '#c4b5fd', shape: 'caster', flying: true, flyHeight: 0.70 },
  great_drakan:    { id: 'great_drakan',    name: 'Gran Drakan',         level: 55, rank: 'normal', hp: 4450, dmg: 182, xp: 2050, zen: 1680, speed: 4.9, range: 6.5, scale: 1.48, bodyColor: '#1e3a8a', accentColor: '#38bdf8', shape: 'dragon', flying: true, flyHeight: 0.90 },
  phantom_knight:  { id: 'phantom_knight',  name: 'Caballero Fantasma',  level: 57, rank: 'elite',  hp: 5800, dmg: 194, xp: 2650, zen: 2150, speed: 5.3, range: 5.5, scale: 1.45, bodyColor: '#312e81', accentColor: '#e0e7ff', shape: 'humanoid', flying: true, flyHeight: 0.65,
    mechanics: [{ name: 'Tajo Astral', type: 'aoe_ground', cd: 8, cast: 1.8, radius: 7.5, dmgMult: 2.3, color: '#818cf8' }] },
  phoenix_boss:    { id: 'phoenix_boss',    name: 'Fénix de la Oscuridad (Jefe)', level: 59, rank: 'boss', hp: 15200, dmg: 202, xp: 7600, zen: 7000, speed: 5.1, range: 14, scale: 2.45, bodyColor: '#3b0764', accentColor: '#f59e0b', shape: 'dragon', flying: true, flyHeight: 1.05,
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: Los cielos de Ícaro arden en fuego astral!', dmgMult: 1.18, color: '#818cf8' },
      { hpPct: 0.30, yell: '¡FASE 3 (RENACER DEL FÉNIX): ¡Caed al vacío eterno!', dmgMult: 1.38, color: '#f59e0b' }
    ],
    mechanics: [
      { name: 'Lluvia de Plumas Ardientes', type: 'aoe_ground',     cd: 6.5, cast: 1.9, radius: 10.0, dmgMult: 2.6, color: '#f59e0b' },
      { name: 'Renacer Astral',             type: 'heal_interrupt', cd: 13,  cast: 2.9, healPct: 0.14, color: '#c084fc' }
    ] },

  // === BLOOD CASTLE DUNGEON ===
  bc_skeleton:  { id: 'bc_skeleton',  name: 'Caballero de Sangre', level: 24, rank: 'elite', hp: 1350, dmg: 64, xp: 550, zen: 480, speed: 4.9, range: 4.5, scale: 1.2, bodyColor: '#7f1d1d', accentColor: '#fca5a5', shape: 'humanoid' },
  bc_sorcerer:  { id: 'bc_sorcerer',  name: 'Mago de Espíritus',   level: 26, rank: 'elite', hp: 1250, dmg: 76, xp: 620, zen: 520, speed: 4.2, range: 16,  scale: 1.2, bodyColor: '#581c87', accentColor: '#f87171', shape: 'caster' },
  crystal_gate: { id: 'crystal_gate', name: 'Puerta de Cristal',   level: 28, rank: 'elite', hp: 2600, dmg: 22, xp: 900, zen: 750, speed: 0,   range: 8,   scale: 2.4, bodyColor: '#67e8f9', accentColor: '#ffffff', shape: 'crystal' },
  bc_boss:      { id: 'bc_boss',      name: 'Guardián del Puente (Jefe)', level: 30, rank: 'boss', hp: 5800, dmg: 112, xp: 2800, zen: 2400, speed: 4.6, range: 5.5, scale: 2.0, bodyColor: '#991b1b', accentColor: '#facc15', shape: 'boss', flying: true, flyHeight: 0.55,
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: La sangre del puente arde bajo vuestros pies!', dmgMult: 1.15, color: '#ef4444' },
      { hpPct: 0.30, yell: '¡FASE 3 (ENFURECIDO): Nadie reclamará la Espada del Arcángel!', dmgMult: 1.32, color: '#dc2626' }
    ],
    mechanics: [
      { name: 'Pilares de Sangre', type: 'aoe_ground', cd: 7.5, cast: 2.0, radius: 8.5, dmgMult: 2.4, color: '#ef4444' },
      { name: 'Ritual del Arcángel Caído', type: 'heal_interrupt', cd: 14, cast: 3.0, healPct: 0.16, color: '#facc15' }
    ] },

  // === KALIMA RAID ===
  kalima_aegis:    { id: 'kalima_aegis',    name: 'Aegis de Kalima',      level: 44, rank: 'elite', hp: 2700, dmg: 118, xp: 1180, zen: 900,  speed: 4.6, range: 4.8, scale: 1.36, bodyColor: '#312e81', accentColor: '#818cf8', shape: 'humanoid' },
  kalima_guard:    { id: 'kalima_guard',    name: 'Centinela de Kalima',  level: 48, rank: 'elite', hp: 3200, dmg: 130, xp: 1400, zen: 1050, speed: 4.8, range: 5.0, scale: 1.4,  bodyColor: '#3b0764', accentColor: '#c084fc', shape: 'humanoid' },
  kalima_necron:   { id: 'kalima_necron',   name: 'Necron del Abismo',    level: 51, rank: 'elite', hp: 3650, dmg: 144, xp: 1620, zen: 1220, speed: 4.9, range: 5.2, scale: 1.42, bodyColor: '#4c1d95', accentColor: '#e879f9', shape: 'humanoid' },
  kalima_schriker: { id: 'kalima_schriker', name: 'Schriker de Kalima',   level: 54, rank: 'elite', hp: 4100, dmg: 158, xp: 1850, zen: 1400, speed: 5.1, range: 13,  scale: 1.46, bodyColor: '#581c87', accentColor: '#38bdf8', shape: 'caster' },
  kundun_boss:     { id: 'kundun_boss',     name: 'Lord of Kundun (Jefe de Banda)', level: 58, rank: 'boss', hp: 14500, dmg: 185, xp: 6800, zen: 6500, speed: 4.5, range: 15, scale: 2.45, bodyColor: '#2e1065', accentColor: '#f59e0b', shape: 'boss', flying: true, flyHeight: 0.38,
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: Contemplad el Abismo de Kalima!', dmgMult: 1.18, color: '#c084fc' },
      { hpPct: 0.30, yell: '¡FASE 3 (IRA DE KUNDUN): Vuestras almas me pertenecen!', dmgMult: 1.36, color: '#f97316' }
    ],
    mechanics: [
      { name: 'Meteoro del Abismo', type: 'aoe_ground', cd: 6.5, cast: 1.9, radius: 9.5, dmgMult: 2.6, color: '#f97316' },
      { name: 'Regeneración de Kundun', type: 'heal_interrupt', cd: 13, cast: 3.2, healPct: 0.15, color: '#c084fc' },
      { name: 'Nova de Sombras', type: 'aoe_ground', cd: 11, cast: 2.2, radius: 11.5, dmgMult: 2.3, color: '#a855f7' }
    ] },

  // === KANTURU ENDGAME RAID (Maya / Nightmare) ===
  kanturu_wolf:      { id: 'kanturu_wolf',      name: 'Splinter Wolf',          level: 50, rank: 'normal', hp: 3250, dmg: 138, xp: 1450, zen: 1120, speed: 5.4, range: 4.5, scale: 1.20, bodyColor: '#334155', accentColor: '#38bdf8', shape: 'brute' },
  kanturu_satyros:   { id: 'kanturu_satyros',   name: 'Satyros de Kanturu',     level: 52, rank: 'normal', hp: 3650, dmg: 146, xp: 1620, zen: 1260, speed: 4.9, range: 4.8, scale: 1.38, bodyColor: '#1e3a5f', accentColor: '#60a5fa', shape: 'brute' },
  kanturu_kentauros: { id: 'kanturu_kentauros', name: 'Kentauros Blindado',     level: 54, rank: 'elite',  hp: 4050, dmg: 154, xp: 1780, zen: 1380, speed: 5.2, range: 5.2, scale: 1.48, bodyColor: '#1e293b', accentColor: '#22d3ee', shape: 'brute' },
  kanturu_berserker: { id: 'kanturu_berserker', name: 'Berserker de Refinería', level: 55, rank: 'elite',  hp: 4250, dmg: 162, xp: 1900, zen: 1480, speed: 5.1, range: 5.0, scale: 1.42, bodyColor: '#3f3f46', accentColor: '#f87171', shape: 'humanoid' },
  kanturu_twin:      { id: 'kanturu_twin',      name: 'Twin Tale de Kanturu',   level: 54, rank: 'elite',  hp: 4100, dmg: 155, xp: 1800, zen: 1400, speed: 5.0, range: 5.2, scale: 1.45, bodyColor: '#1e3a5f', accentColor: '#38bdf8', shape: 'brute' },
  kanturu_genocider: { id: 'kanturu_genocider', name: 'Genocider de Kanturu',   level: 56, rank: 'elite',  hp: 4650, dmg: 172, xp: 2120, zen: 1650, speed: 4.9, range: 5.4, scale: 1.52, bodyColor: '#0f172a', accentColor: '#38bdf8', shape: 'brute',
    mechanics: [{ name: 'Descarga de Kanturu', type: 'aoe_ground', cd: 8.5, cast: 1.9, radius: 7.5, dmgMult: 2.2, color: '#22d3ee' }] },
  maya_nightmare:    { id: 'maya_nightmare',    name: 'Nightmare (Mano de Maya)', level: 58, rank: 'boss', hp: 13800, dmg: 195, xp: 6500, zen: 6200, speed: 4.8, range: 10, scale: 2.25, bodyColor: '#1e293b', accentColor: '#22d3ee', shape: 'boss', flying: true, flyHeight: 0.65,
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: Refinería de Kanturu en sobrecarga!', dmgMult: 1.18, color: '#22d3ee' },
      { hpPct: 0.30, yell: '¡FASE 3: Colapso del Núcleo de Maya!', dmgMult: 1.35, color: '#818cf8' }
    ],
    mechanics: [
      { name: 'Láser de Refinería', type: 'aoe_ground', cd: 7.0, cast: 1.9, radius: 9.0, dmgMult: 2.5, color: '#22d3ee' },
      { name: 'Pulso de Maya', type: 'cast_interrupt', cd: 12, cast: 2.6, dmgMult: 2.8, color: '#818cf8' }
    ] },

  // === RAKLION (LACLEON) ENDGAME RAID — SELUPAN ===
  raklion_walker:   { id: 'raklion_walker',   name: 'Ice Walker de Raklion',   level: 54, rank: 'normal', hp: 4100, dmg: 160, xp: 1850, zen: 1460, speed: 4.8, range: 4.8, scale: 1.32, bodyColor: '#0284c7', accentColor: '#bae6fd', shape: 'humanoid' },
  raklion_mammoth:  { id: 'raklion_mammoth',  name: 'Mamut Gigante Glacial',   level: 55, rank: 'normal', hp: 4600, dmg: 170, xp: 2050, zen: 1620, speed: 4.2, range: 5.5, scale: 1.62, bodyColor: '#475569', accentColor: '#7dd3fc', shape: 'brute' },
  raklion_coolutin: { id: 'raklion_coolutin', name: 'Coolutin de LaCleon',     level: 56, rank: 'normal', hp: 4350, dmg: 174, xp: 2000, zen: 1580, speed: 5.2, range: 5.2, scale: 1.30, bodyColor: '#1e3a8a', accentColor: '#67e8f9', shape: 'humanoid' },
  raklion_giant:    { id: 'raklion_giant',    name: 'Ice Giant de Raklion',    level: 57, rank: 'elite',  hp: 5300, dmg: 184, xp: 2450, zen: 1920, speed: 4.4, range: 5.6, scale: 1.60, bodyColor: '#0369a1', accentColor: '#e0f2fe', shape: 'brute' },
  raklion_knight:   { id: 'raklion_knight',   name: 'Iron Knight de Raklion',  level: 58, rank: 'elite',  hp: 5800, dmg: 194, xp: 2700, zen: 2150, speed: 4.9, range: 5.4, scale: 1.54, bodyColor: '#1e293b', accentColor: '#38bdf8', shape: 'humanoid',
    mechanics: [{ name: 'Escarcha de Hierro', type: 'aoe_ground', cd: 8.0, cast: 1.9, radius: 7.5, dmgMult: 2.3, color: '#38bdf8' }] },
  selupan_boss:     { id: 'selupan_boss',     name: 'Selupan de LaCleon (Jefe Master)', level: 60, rank: 'boss', hp: 18500, dmg: 220, xp: 9200, zen: 8800, speed: 5.1, range: 12, scale: 2.55, bodyColor: '#0f172a', accentColor: '#34d399', shape: 'dragon', flying: true, flyHeight: 0.55,
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: El hielo tóxico de LaCleon os consumirá!', dmgMult: 1.20, color: '#10b981' },
      { hpPct: 0.30, yell: '¡FASE 3 (FURIA MASTER): Selupan desata el invierno eterno!', dmgMult: 1.40, color: '#38bdf8' }
    ],
    mechanics: [
      { name: 'Tormenta Venenosa de LaCleon', type: 'aoe_ground', cd: 6.5, cast: 1.8, radius: 10.5, dmgMult: 2.7, color: '#10b981' },
      { name: 'Regeneración Glacial', type: 'heal_interrupt', cd: 13, cast: 3.0, healPct: 0.14, color: '#38bdf8' }
    ] },

  // === BOSQUE DE AIDA (HELL MAINE) ===
  aida_death_tree:  { id: 'aida_death_tree',  name: 'Death Tree de Aida',  level: 36, rank: 'normal', hp: 2050, dmg: 102, xp: 900,  zen: 720,  speed: 4.1, range: 4.6, scale: 1.42, bodyColor: '#14532d', accentColor: '#4ade80', shape: 'brute' },
  aida_forest_orc:  { id: 'aida_forest_orc',  name: 'Forest Orc de Aida',  level: 38, rank: 'normal', hp: 2250, dmg: 110, xp: 990,  zen: 790,  speed: 4.7, range: 4.5, scale: 1.28, bodyColor: '#166534', accentColor: '#a3e635', shape: 'humanoid' },
  aida_blue_golem:  { id: 'aida_blue_golem',  name: 'Blue Golem de Aida',  level: 40, rank: 'normal', hp: 2650, dmg: 118, xp: 1140, zen: 910,  speed: 4.0, range: 5.0, scale: 1.52, bodyColor: '#1d4ed8', accentColor: '#38bdf8', shape: 'brute' },
  aida_death_rider: { id: 'aida_death_rider', name: 'Death Rider de Aida', level: 42, rank: 'normal', hp: 2850, dmg: 128, xp: 1260, zen: 1010, speed: 5.4, range: 5.0, scale: 1.38, bodyColor: '#334155', accentColor: '#34d399', shape: 'humanoid' },
  aida_witch_queen: { id: 'aida_witch_queen', name: 'Witch Queen de Aida', level: 44, rank: 'elite',  hp: 3600, dmg: 140, xp: 1620, zen: 1300, speed: 4.7, range: 14,  scale: 1.40, bodyColor: '#4c1d95', accentColor: '#34d399', shape: 'caster',
    mechanics: [{ name: 'Maldición de la Selva', type: 'cast_interrupt', cd: 10, cast: 2.4, dmgMult: 2.2, color: '#34d399' }] },
  hell_maine_boss:  { id: 'hell_maine_boss',  name: 'Hell Maine, Bestia de Aida (Jefe)', level: 46, rank: 'boss', hp: 10800, dmg: 160, xp: 5200, zen: 4600, speed: 4.6, range: 6.2, scale: 2.35, bodyColor: '#7f1d1d', accentColor: '#34d399', shape: 'boss',
    phases: [
      { hpPct: 0.60, yell: '¡FASE 2: Las raíces sangrientas de Aida os atrapan!', dmgMult: 1.18, color: '#34d399' },
      { hpPct: 0.28, yell: '¡FASE 3 (FURIA DE HELL MAINE): ¡Nadie sobrevivirá al bosque maldito!', dmgMult: 1.34, color: '#ef4444' }
    ],
    mechanics: [
      { name: 'Rugido de Hell Maine', type: 'aoe_ground', cd: 7.0, cast: 1.9, radius: 9.2, dmgMult: 2.4, color: '#ef4444' },
      { name: 'Savia Maldita',        type: 'heal_interrupt', cd: 13, cast: 2.9, healPct: 0.14, color: '#34d399' }
    ] },

  // === FORTALEZA DE CRYWOLF & BARRACKS DE BALGASS ===
  crywolf_scout:   { id: 'crywolf_scout',   name: 'Explorador de Balgass',        level: 36, rank: 'normal', hp: 2150, dmg: 104, xp: 940,  zen: 760,  speed: 5.0, range: 4.6, scale: 1.24, bodyColor: '#7f1d1d', accentColor: '#fb923c', shape: 'humanoid' },
  crywolf_archer:  { id: 'crywolf_archer',  name: 'Ballestero de Crywolf',        level: 38, rank: 'normal', hp: 2250, dmg: 112, xp: 1020, zen: 820,  speed: 4.8, range: 15,  scale: 1.22, bodyColor: '#581c87', accentColor: '#f87171', shape: 'humanoid' },
  crywolf_soram:   { id: 'crywolf_soram',   name: 'Soram (Guerrero de Balgass)',  level: 46, rank: 'elite',  hp: 3450, dmg: 140, xp: 1580, zen: 1260, speed: 4.9, range: 5.0, scale: 1.40, bodyColor: '#7f1d1d', accentColor: '#f59e0b', shape: 'humanoid' },
  barracks_spirit: { id: 'barracks_spirit', name: 'Death Spirit de Barracks',     level: 50, rank: 'elite',  hp: 4050, dmg: 156, xp: 1850, zen: 1480, speed: 5.0, range: 14,  scale: 1.38, bodyColor: '#312e81', accentColor: '#f97316', shape: 'caster', flying: true, flyHeight: 0.50 },
  refuge_darkelf:  { id: 'refuge_darkelf',  name: 'Dark Elf de Refuge (Jefe 3.ª Clase)', level: 55, rank: 'boss', hp: 12400, dmg: 182, xp: 6100, zen: 5600, speed: 5.2, range: 8.5, scale: 2.25, bodyColor: '#4c1d95', accentColor: '#f43f5e', shape: 'boss',
    phases: [
      { hpPct: 0.60, yell: '¡FASE 2: Demuestra que eres digno de la 3.ª Evolución!', dmgMult: 1.20, color: '#f43f5e' },
      { hpPct: 0.25, yell: '¡FASE 3 (REFUGE): Las sombras de Balgass te pondrán a prueba!', dmgMult: 1.36, color: '#fbbf24' }
    ],
    mechanics: [
      { name: 'Lluvia de Flechas Oscuras', type: 'aoe_ground', cd: 6.8, cast: 1.8, radius: 9.0, dmgMult: 2.5, color: '#f43f5e' },
      { name: 'Lanza de Refuge',           type: 'cast_interrupt', cd: 11, cast: 2.5, dmgMult: 2.6, color: '#c084fc' }
    ] },

  // === LAND OF TRIALS (EROHIM) ===
  lot_ax_warrior:   { id: 'lot_ax_warrior',   name: 'Axe Warrior de Loren',   level: 50, rank: 'normal', hp: 3600, dmg: 150, xp: 1650, zen: 1320, speed: 4.8, range: 4.6, scale: 1.28, bodyColor: '#78350f', accentColor: '#f59e0b', shape: 'humanoid' },
  lot_lizard:       { id: 'lot_lizard',       name: 'Lizard Warrior',         level: 52, rank: 'normal', hp: 3900, dmg: 158, xp: 1780, zen: 1420, speed: 5.0, range: 4.8, scale: 1.34, bodyColor: '#14532d', accentColor: '#facc15', shape: 'brute' },
  lot_poison_golem: { id: 'lot_poison_golem', name: 'Poison Golem',           level: 54, rank: 'normal', hp: 4450, dmg: 166, xp: 1980, zen: 1580, speed: 4.1, range: 5.2, scale: 1.54, bodyColor: '#15803d', accentColor: '#a3e635', shape: 'brute' },
  lot_queen_bee:    { id: 'lot_queen_bee',    name: 'Queen Bee de Trials',    level: 55, rank: 'elite',  hp: 4650, dmg: 174, xp: 2150, zen: 1720, speed: 5.3, range: 13,  scale: 1.38, bodyColor: '#a16207', accentColor: '#fde047', shape: 'caster', flying: true, flyHeight: 0.55 },
  lot_fire_golem:   { id: 'lot_fire_golem',   name: 'Fire Golem Ancestral',   level: 57, rank: 'elite',  hp: 5400, dmg: 186, xp: 2520, zen: 2000, speed: 4.3, range: 5.4, scale: 1.62, bodyColor: '#991b1b', accentColor: '#f97316', shape: 'brute' },
  erohim_boss:      { id: 'erohim_boss',      name: 'Erohim, Señor de Land of Trials (Jefe)', level: 59, rank: 'boss', hp: 15800, dmg: 205, xp: 7800, zen: 7400, speed: 4.8, range: 10, scale: 2.45, bodyColor: '#78350f', accentColor: '#fbbf24', shape: 'boss',
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: Las pruebas de Loren forjan héroes o cenizas!', dmgMult: 1.18, color: '#f59e0b' },
      { hpPct: 0.30, yell: '¡FASE 3 (IRA DE EROHIM): El tesoro Ancient no será vuestro!', dmgMult: 1.36, color: '#ef4444' }
    ],
    mechanics: [
      { name: 'Juicio de Erohim',    type: 'aoe_ground',     cd: 6.8, cast: 1.9, radius: 9.8, dmgMult: 2.6, color: '#f59e0b' },
      { name: 'Escudo del Guardián', type: 'heal_interrupt', cd: 13,  cast: 2.9, healPct: 0.14, color: '#fbbf24' }
    ] },

  // === SWAMP OF CALMNESS (MEDUSA) ===
  swamp_sapi_tres:  { id: 'swamp_sapi_tres',  name: 'Sapi Tres del Pantano',  level: 52, rank: 'normal', hp: 3950, dmg: 162, xp: 1820, zen: 1450, speed: 4.9, range: 4.8, scale: 1.32, bodyColor: '#0f766e', accentColor: '#2dd4bf', shape: 'brute' },
  swamp_knight:     { id: 'swamp_knight',     name: 'Shadow Knight',          level: 54, rank: 'normal', hp: 4300, dmg: 170, xp: 1980, zen: 1580, speed: 5.0, range: 5.0, scale: 1.38, bodyColor: '#1e1b4b', accentColor: '#818cf8', shape: 'humanoid' },
  swamp_napin:      { id: 'swamp_napin',      name: 'Blaze Napin',            level: 55, rank: 'normal', hp: 4450, dmg: 176, xp: 2080, zen: 1660, speed: 5.2, range: 13,  scale: 1.28, bodyColor: '#7c2d12', accentColor: '#fb923c', shape: 'caster', flying: true, flyHeight: 0.48 },
  swamp_master:     { id: 'swamp_master',     name: 'Shadow Master',          level: 57, rank: 'elite',  hp: 5300, dmg: 188, xp: 2500, zen: 1980, speed: 5.0, range: 5.4, scale: 1.48, bodyColor: '#312e81', accentColor: '#c084fc', shape: 'humanoid' },
  swamp_sapi_queen: { id: 'swamp_sapi_queen', name: 'Sapi Queen de Calmness', level: 58, rank: 'elite',  hp: 5700, dmg: 196, xp: 2700, zen: 2150, speed: 4.9, range: 14,  scale: 1.46, bodyColor: '#115e59', accentColor: '#5eead4', shape: 'caster' },
  medusa_boss:      { id: 'medusa_boss',      name: 'Medusa, Emperatriz del Pantano (Jefe)', level: 60, rank: 'boss', hp: 16800, dmg: 212, xp: 8400, zen: 8000, speed: 4.9, range: 14, scale: 2.45, bodyColor: '#3b0764', accentColor: '#2dd4bf', shape: 'boss',
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: Contemplad mi mirada y convertíos en piedra!', dmgMult: 1.20, color: '#c084fc' },
      { hpPct: 0.30, yell: '¡FASE 3 (VENENO DE MEDUSA): El pantano os tragará enteros!', dmgMult: 1.38, color: '#2dd4bf' }
    ],
    mechanics: [
      { name: 'Mirada Petrificante', type: 'cast_interrupt', cd: 11,  cast: 2.5, dmgMult: 2.7, color: '#c084fc' },
      { name: 'Ciénaga Venenosa',    type: 'aoe_ground',     cd: 6.8, cast: 1.9, radius: 10.0, dmgMult: 2.6, color: '#2dd4bf' }
    ] },

  // === VULCANUS (GENS PvP) ===
  vulc_slaughterer: { id: 'vulc_slaughterer', name: 'Ash Slaughterer',        level: 47, rank: 'normal', hp: 3350, dmg: 146, xp: 1520, zen: 1220, speed: 4.9, range: 4.8, scale: 1.34, bodyColor: '#7f1d1d', accentColor: '#f97316', shape: 'humanoid' },
  vulc_assassin:    { id: 'vulc_assassin',    name: 'Blood Assassin',         level: 49, rank: 'normal', hp: 3600, dmg: 156, xp: 1660, zen: 1320, speed: 5.5, range: 4.6, scale: 1.28, bodyColor: '#991b1b', accentColor: '#fca5a5', shape: 'humanoid' },
  vulc_lava_giant:  { id: 'vulc_lava_giant',  name: 'Lava Giant de Vulcanus', level: 52, rank: 'elite',  hp: 4750, dmg: 172, xp: 2200, zen: 1760, speed: 4.3, range: 5.4, scale: 1.62, bodyColor: '#7c2d12', accentColor: '#fb923c', shape: 'brute' },
  vulc_lava_boss:   { id: 'vulc_lava_boss',   modelTpl: 'vulc_lava_giant', name: 'Gigante de Lava Implacable (Jefe)', level: 55, rank: 'boss', hp: 12800, dmg: 190, xp: 6200, zen: 5800, speed: 4.4, range: 6.2, scale: 2.30, bodyColor: '#991b1b', accentColor: '#facc15', shape: 'boss',
    phases: [{ hpPct: 0.45, yell: '¡FASE 2: La caldera de Vulcanus entra en erupción!', dmgMult: 1.24, color: '#f97316' }],
    mechanics: [{ name: 'Erupción Volcánica', type: 'aoe_ground', cd: 6.8, cast: 1.9, radius: 9.5, dmgMult: 2.5, color: '#f97316' }] },

  // === CAÑÓN DE KARUTAN ===
  karu_scorpion:   { id: 'karu_scorpion',   name: 'Venom Scorpion',          level: 42, rank: 'normal', hp: 2600, dmg: 122, xp: 1160, zen: 920,  speed: 5.0, range: 4.4, scale: 1.15, bodyColor: '#78350f', accentColor: '#a3e635', shape: 'brute' },
  karu_bone_scorp: { id: 'karu_bone_scorp', name: 'Bone Scorpion',           level: 44, rank: 'normal', hp: 2850, dmg: 130, xp: 1280, zen: 1020, speed: 5.1, range: 4.5, scale: 1.22, bodyColor: '#d6d3d1', accentColor: '#f59e0b', shape: 'brute' },
  karu_orcus:      { id: 'karu_orcus',      name: 'Orcus del Cañón',         level: 46, rank: 'normal', hp: 3150, dmg: 140, xp: 1420, zen: 1140, speed: 4.8, range: 4.8, scale: 1.32, bodyColor: '#92400e', accentColor: '#fb923c', shape: 'humanoid' },
  karu_gollock:    { id: 'karu_gollock',    name: 'Gollock de Karutan',      level: 47, rank: 'normal', hp: 3400, dmg: 146, xp: 1520, zen: 1220, speed: 4.4, range: 5.0, scale: 1.44, bodyColor: '#713f12', accentColor: '#facc15', shape: 'brute' },
  karu_crypta:     { id: 'karu_crypta',     name: 'Crypta de Arenisca',      level: 48, rank: 'normal', hp: 3550, dmg: 152, xp: 1600, zen: 1280, speed: 4.7, range: 5.0, scale: 1.38, bodyColor: '#57534e', accentColor: '#fb923c', shape: 'humanoid' },
  karu_crypos:     { id: 'karu_crypos',     name: 'Crypos Blindado',         level: 49, rank: 'elite',  hp: 4100, dmg: 160, xp: 1850, zen: 1480, speed: 4.6, range: 5.2, scale: 1.46, bodyColor: '#44403c', accentColor: '#f59e0b', shape: 'humanoid' },
  karu_condra:     { id: 'karu_condra',     name: 'Condra de Karutan',       level: 50, rank: 'elite',  hp: 4400, dmg: 168, xp: 2020, zen: 1620, speed: 5.0, range: 5.4, scale: 1.50, bodyColor: '#7c2d12', accentColor: '#fde047', shape: 'brute' },
  karu_narcondra:  { id: 'karu_narcondra',  name: 'Narcondra, Soberana de Karutan (Jefe)', level: 53, rank: 'boss', hp: 11600, dmg: 178, xp: 5700, zen: 5200, speed: 4.9, range: 6.2, scale: 2.30, bodyColor: '#9a3412', accentColor: '#facc15', shape: 'boss',
    phases: [{ hpPct: 0.45, yell: '¡FASE 2: Las arenas de Karutan devorarán a los intrusos!', dmgMult: 1.24, color: '#f59e0b' }],
    mechanics: [{ name: 'Furia del Cañón', type: 'aoe_ground', cd: 7.0, cast: 1.9, radius: 9.0, dmgMult: 2.5, color: '#f59e0b' }] },

  // === ILLUSION TEMPLE (EVENTO CLÁSICO MU S6) ===
  it_sorcerer: { id: 'it_sorcerer', name: 'Espíritu de la Ilusión',        level: 34, rank: 'elite', hp: 1850, dmg: 78,  xp: 980,  zen: 820,  speed: 5.0, range: 12,  scale: 1.28, bodyColor: '#1d4ed8', accentColor: '#67e8f9', shape: 'caster', flying: true, flyHeight: 0.50 },
  it_guardian: { id: 'it_guardian', name: 'Guardián de la Reliquia (Jefe)', level: 40, rank: 'boss',  hp: 4900, dmg: 112, xp: 3400, zen: 3000, speed: 4.9, range: 11,  scale: 2.05, bodyColor: '#0e7490', accentColor: '#38bdf8', shape: 'boss', flying: true, flyHeight: 0.55,
    mechanics: [
      { name: 'Espejismo Arcano',   type: 'aoe_ground',     cd: 7.2, cast: 1.9, radius: 8.5, dmgMult: 2.3, color: '#38bdf8' },
      { name: 'Sello de Reliquia',  type: 'cast_interrupt', cd: 11,  cast: 2.5, dmgMult: 2.4, color: '#67e8f9' }
    ] },

  // === TORRE DE REFINACIÓN DE KANTURU (MAYA HAND) ===
  maya_hand_boss: { id: 'maya_hand_boss', name: 'Mano de Maya (Guardián de la Torre)', level: 54, rank: 'boss', hp: 11800, dmg: 184, xp: 5600, zen: 5200, speed: 4.4, range: 7.5, scale: 2.25, bodyColor: '#3b0764', accentColor: '#c084fc', shape: 'boss',
    phases: [{ hpPct: 0.45, yell: '¡FASE 2: La Mano de Maya aplasta el suelo de la Refinería!', dmgMult: 1.24, color: '#c084fc' }],
    mechanics: [
      { name: 'Puño Sísmico de Maya', type: 'aoe_ground', cd: 6.5, cast: 1.8, radius: 9.0, dmgMult: 2.5, color: '#a855f7' }
    ] },

  // === ALDEA DE SANTA (SANTA VILLAGE) ===
  cursed_goblin: { id: 'cursed_goblin', name: 'Goblin Maldito de Santa', level: 26, rank: 'normal', hp: 1120, dmg: 62, xp: 540, zen: 520, speed: 5.4, range: 4.0, scale: 1.02, bodyColor: '#991b1b', accentColor: '#fde047', shape: 'humanoid' },
  cursed_santa:  { id: 'cursed_santa',  name: 'Cursed Santa (Jefe Invernal)', level: 48, rank: 'boss', hp: 11200, dmg: 162, xp: 5400, zen: 6200, speed: 4.7, range: 8.0, scale: 2.20, bodyColor: '#b91c1c', accentColor: '#ffffff', shape: 'boss',
    phases: [{ hpPct: 0.50, yell: '¡JO JO JO! ¡Mis regalos malditos congelarán la aldea!', dmgMult: 1.22, color: '#38bdf8' }],
    mechanics: [
      { name: 'Saco Explosivo de Regalos', type: 'aoe_ground', cd: 6.8, cast: 1.8, radius: 8.8, dmgMult: 2.4, color: '#ef4444' }
    ] },

  // === DOPPELGANGER (DOUBLE GOER EVENT) ===
  dg_larva:       { id: 'dg_larva',       name: 'Larva de Doppelganger',           level: 36, rank: 'normal', hp: 1950, dmg: 92,  xp: 920,  zen: 760,  speed: 4.8, range: 4.2, scale: 1.10, bodyColor: '#155e75', accentColor: '#67e8f9', shape: 'brute' },
  dg_slaughterer: { id: 'dg_slaughterer', name: 'Slaughterer Dimensional',         level: 42, rank: 'normal', hp: 2750, dmg: 122, xp: 1320, zen: 1080, speed: 5.0, range: 4.6, scale: 1.32, bodyColor: '#4c1d95', accentColor: '#38bdf8', shape: 'humanoid' },
  dg_furious:     { id: 'dg_furious',     name: 'Furious Slaughterer (Subjefe)',   level: 48, rank: 'elite',  hp: 5800, dmg: 158, xp: 2950, zen: 2500, speed: 5.2, range: 5.2, scale: 1.68, bodyColor: '#7f1d1d', accentColor: '#f43f5e', shape: 'brute',
    mechanics: [{ name: 'Tajo Frenético', type: 'aoe_ground', cd: 7.5, cast: 1.7, radius: 7.5, dmgMult: 2.2, color: '#f43f5e' }] },
  dg_icewalker:   { id: 'dg_icewalker',   name: 'Ice Walker de Doppelganger (Jefe)', level: 54, rank: 'boss', hp: 12600, dmg: 186, xp: 6400, zen: 6000, speed: 5.0, range: 10, scale: 2.35, bodyColor: '#0c4a6e', accentColor: '#7dd3fc', shape: 'boss',
    phases: [{ hpPct: 0.45, yell: '¡FASE 2: La brecha de Doppelganger se congela por completo!', dmgMult: 1.25, color: '#38bdf8' }],
    mechanics: [
      { name: 'Ventisca del Espejo', type: 'aoe_ground',     cd: 6.8, cast: 1.8, radius: 9.2, dmgMult: 2.5, color: '#38bdf8' },
      { name: 'Escarcha Anuladora',  type: 'cast_interrupt', cd: 11,  cast: 2.4, dmgMult: 2.4, color: '#7dd3fc' }
    ] },

  // === IMPERIAL GUARDIAN (FORTALEZA DE GAION KHAREIN) ===
  ig_captain:  { id: 'ig_captain',  name: 'Capitán de la Guardia Imperial', level: 46, rank: 'normal', hp: 3250, dmg: 138, xp: 1480, zen: 1180, speed: 4.9, range: 4.6, scale: 1.28, bodyColor: '#78350f', accentColor: '#fbbf24', shape: 'humanoid' },
  ig_wizard:   { id: 'ig_wizard',   name: 'Gran Mago Imperial',             level: 48, rank: 'normal', hp: 3100, dmg: 152, xp: 1580, zen: 1260, speed: 4.5, range: 14,  scale: 1.26, bodyColor: '#1e3a8a', accentColor: '#93c5fd', shape: 'caster' },
  ig_assassin: { id: 'ig_assassin', name: 'Asesino Maestro Imperial',       level: 49, rank: 'normal', hp: 3400, dmg: 156, xp: 1640, zen: 1320, speed: 5.5, range: 4.4, scale: 1.24, bodyColor: '#3f3f46', accentColor: '#f43f5e', shape: 'humanoid' },
  ig_raymond:  { id: 'ig_raymond',  name: 'Comandante Raymond (Élite)',     level: 52, rank: 'elite',  hp: 5400, dmg: 172, xp: 2650, zen: 2200, speed: 5.0, range: 5.2, scale: 1.56, bodyColor: '#991b1b', accentColor: '#fbbf24', shape: 'humanoid', flying: true, flyHeight: 0.40 },
  ig_ercanne:  { id: 'ig_ercanne',  name: 'Subcomandante Ercanne (Élite)',  level: 52, rank: 'elite',  hp: 5200, dmg: 176, xp: 2650, zen: 2200, speed: 5.1, range: 12,  scale: 1.52, bodyColor: '#581c87', accentColor: '#e879f9', shape: 'caster', flying: true, flyHeight: 0.44 },
  ig_vermont:  { id: 'ig_vermont',  name: 'General Vermont (Élite)',        level: 53, rank: 'elite',  hp: 5600, dmg: 178, xp: 2800, zen: 2350, speed: 4.9, range: 5.4, scale: 1.58, bodyColor: '#7c2d12', accentColor: '#f59e0b', shape: 'brute' },
  ig_kato:     { id: 'ig_kato',     name: 'General Kato (Élite)',           level: 54, rank: 'elite',  hp: 5800, dmg: 182, xp: 2950, zen: 2450, speed: 5.1, range: 5.4, scale: 1.60, bodyColor: '#1e293b', accentColor: '#38bdf8', shape: 'humanoid', flying: true, flyHeight: 0.42 },
  ig_galia:    { id: 'ig_galia',    name: 'General Galia (Élite)',          level: 55, rank: 'elite',  hp: 6100, dmg: 188, xp: 3150, zen: 2600, speed: 5.2, range: 5.6, scale: 1.64, bodyColor: '#7f1d1d', accentColor: '#fb923c', shape: 'humanoid', flying: true, flyHeight: 0.45 },
  ig_destler:  { id: 'ig_destler',  name: 'Destler, Caballero de Gaion (Subjefe)', level: 55, rank: 'boss', hp: 10800, dmg: 185, xp: 5200, zen: 4800, speed: 5.0, range: 6.0, scale: 2.10, bodyColor: '#451a03', accentColor: '#f59e0b', shape: 'boss',
    mechanics: [{ name: 'Asalto Imperial', type: 'aoe_ground', cd: 7.0, cast: 1.8, radius: 8.5, dmgMult: 2.4, color: '#f59e0b' }] },
  ig_jerint:   { id: 'ig_jerint',   name: 'Jerint, Guardia de la Corona (Subjefe)', level: 57, rank: 'boss', hp: 12400, dmg: 196, xp: 6200, zen: 5800, speed: 5.1, range: 7.5, scale: 2.20, bodyColor: '#1e3a8a', accentColor: '#fbbf24', shape: 'boss',
    mechanics: [{ name: 'Lanza de la Fortaleza', type: 'aoe_ground', cd: 6.6, cast: 1.8, radius: 9.0, dmgMult: 2.5, color: '#60a5fa' }] },
  ig_gaion:    { id: 'ig_gaion',    name: 'Gaion Kharein, Emperador Imperial (Jefe)', level: 60, rank: 'boss', hp: 19200, dmg: 225, xp: 9600, zen: 9200, speed: 5.1, range: 9.5, scale: 2.55, bodyColor: '#7f1d1d', accentColor: '#fde047', shape: 'boss',
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: La Orden Imperial aplastará a los rebeldes!', dmgMult: 1.22, color: '#f59e0b' },
      { hpPct: 0.30, yell: '¡FASE 3 (DECRETO DE GAION): Nadie sobrevive a mi espada!', dmgMult: 1.40, color: '#ef4444' }
    ],
    mechanics: [
      { name: 'Decreto Imperial',      type: 'aoe_ground',     cd: 6.4, cast: 1.8, radius: 10.2, dmgMult: 2.7, color: '#f59e0b' },
      { name: 'Resurgir del Emperador',type: 'heal_interrupt', cd: 13,  cast: 2.8, healPct: 0.14, color: '#fde047' }
    ] },

  // === CONTENIDO CUSTOM DEL CLIENTE LOUIS S6 (SILENT MAP & ACHERON) ===
  dinofols_mob:     { id: 'dinofols_mob',     name: 'Dinofols Guerrero',                 level: 50, rank: 'normal', hp: 3850, dmg: 158, xp: 1780, zen: 1480, speed: 5.2, range: 4.8, scale: 1.34, bodyColor: '#14532d', accentColor: '#facc15', shape: 'brute' },
  crimson_assassin: { id: 'crimson_assassin', name: 'Asesino Carmesí (PK Hunter)',       level: 52, rank: 'elite',  hp: 4500, dmg: 174, xp: 2150, zen: 1800, speed: 5.6, range: 4.6, scale: 1.32, bodyColor: '#7f1d1d', accentColor: '#f43f5e', shape: 'humanoid' },
  relic_sentinel:   { id: 'relic_sentinel',   name: 'Centinela de Reliquias',            level: 55, rank: 'elite',  hp: 5100, dmg: 184, xp: 2450, zen: 2050, speed: 4.8, range: 5.2, scale: 1.44, bodyColor: '#312e81', accentColor: '#a855f7', shape: 'humanoid' },
  anubisath_boss:   { id: 'anubisath_boss',   name: 'Anubisath, Guardián de Qiraj (Jefe Custom)', level: 58, rank: 'boss', hp: 16200, dmg: 210, xp: 8200, zen: 7800, speed: 4.7, range: 8.0, scale: 2.50, bodyColor: '#78350f', accentColor: '#fbbf24', shape: 'boss',
    phases: [
      { hpPct: 0.60, yell: '¡FASE 2: Las arenas de Qiraj reclaman vuestras almas!', dmgMult: 1.22, color: '#f59e0b' },
      { hpPct: 0.25, yell: '¡FASE 3 (PLAGA DE ANUBISATH): Temblad ante el coloso!', dmgMult: 1.38, color: '#ef4444' }
    ],
    mechanics: [
      { name: 'Trueno de Obsidiana', type: 'aoe_ground',     cd: 6.5, cast: 1.8, radius: 9.8, dmgMult: 2.6, color: '#f59e0b' },
      { name: 'Piel de Piedra',      type: 'heal_interrupt', cd: 13,  cast: 2.8, healPct: 0.14, color: '#fbbf24' }
    ] },
  balog_custom:     { id: 'balog_custom',     name: 'Balog del Abismo (Jefe Custom)',    level: 58, rank: 'boss', hp: 15400, dmg: 206, xp: 7800, zen: 7400, speed: 5.0, range: 7.5, scale: 2.40, bodyColor: '#7f1d1d', accentColor: '#f97316', shape: 'boss',
    phases: [{ hpPct: 0.45, yell: '¡FASE 2: Mi guadaña abisal parte Acheron en dos!', dmgMult: 1.26, color: '#ef4444' }],
    mechanics: [{ name: 'Segadora Infernal', type: 'aoe_ground', cd: 6.4, cast: 1.7, radius: 9.4, dmgMult: 2.6, color: '#f97316' }] },
  king_golem_boss:  { id: 'king_golem_boss',  name: 'Rey Gólem Rúnico (Jefe Custom)',    level: 60, rank: 'boss', hp: 18800, dmg: 222, xp: 9400, zen: 9000, speed: 4.4, range: 8.5, scale: 2.55, bodyColor: '#1e1b4b', accentColor: '#c084fc', shape: 'boss',
    phases: [
      { hpPct: 0.65, yell: '¡FASE 2: El núcleo elemental de Acheron sobrecarga mi coraza!', dmgMult: 1.22, color: '#c084fc' },
      { hpPct: 0.30, yell: '¡FASE 3 (CATACLISMO RÚNICO): Polvo y cenizas!', dmgMult: 1.40, color: '#38bdf8' }
    ],
    mechanics: [
      { name: 'Cataclismo Rúnico', type: 'aoe_ground',     cd: 6.5, cast: 1.9, radius: 10.5, dmgMult: 2.7, color: '#c084fc' },
      { name: 'Recarga Elemental', type: 'heal_interrupt', cd: 13,  cast: 2.8, healPct: 0.14, color: '#38bdf8' }
    ] },

  // === VALLE DE LOREN PvP (Class-authentic wings & capes!) ===
  pvp_dk:  { id: 'pvp_dk',  name: 'Campeón Rival [Blade Master]', level: 10, pvp: true, rank: 'pvp', hp: 1200, dmg: 55, xp: 450, zen: 500, speed: 5.6, range: 4.8, scale: 1.15, bodyColor: '#b91c1c', accentColor: '#fbbf24', shape: 'humanoid', wingKey: 'wing_storm',    flying: true, flyHeight: 0.45,
    mechanics: [{ name: 'Twisting Slash PvP', type: 'aoe_ground', cd: 8, cast: 1.6, radius: 6.5, dmgMult: 1.8, color: '#ef4444' }] },
  pvp_dw:  { id: 'pvp_dw',  name: 'Archimago Rival [Grand Master]', level: 10, pvp: true, rank: 'pvp', hp: 960, dmg: 64, xp: 450, zen: 500, speed: 5.2, range: 17, scale: 1.12, bodyColor: '#1d4ed8', accentColor: '#93c5fd', shape: 'caster', wingKey: 'wing_eternal',  flying: true, flyHeight: 0.45,
    mechanics: [{ name: 'Ice Storm PvP', type: 'aoe_ground', cd: 8, cast: 1.7, radius: 7.0, dmgMult: 1.9, color: '#60a5fa' }] },
  pvp_elf: { id: 'pvp_elf', name: 'Centinela Rival [High Elf]', level: 10, pvp: true, rank: 'pvp', hp: 1050, dmg: 50, xp: 450, zen: 500, speed: 5.8, range: 19, scale: 1.1, bodyColor: '#15803d', accentColor: '#86efac', shape: 'caster', wingKey: 'wing_illusion', flying: true, flyHeight: 0.45,
    mechanics: [{ name: 'Greater Heal PvP', type: 'heal_interrupt', cd: 11, cast: 2.4, healPct: 0.25, color: '#4ade80' }] },
  pvp_rf:  { id: 'pvp_rf',  name: 'Luchador Rival [Fist Master]', level: 10, pvp: true, rank: 'pvp', hp: 1320, dmg: 68, xp: 480, zen: 540, speed: 6.0, range: 5.0, scale: 1.2, bodyColor: '#c2410c', accentColor: '#fde047', shape: 'humanoid', wingKey: 'cape_death',    flying: true, flyHeight: 0.45,
    mechanics: [{ name: 'Dragon Roar PvP', type: 'aoe_ground', cd: 8.5, cast: 1.5, radius: 7.0, dmgMult: 2.0, color: '#f97316' }] },

  // === DEFENSA COOPERATIVA DE CRYWOLF (Dedicated authentic 3D GLBs!) ===
  crywolf_balram:  { id: 'crywolf_balram',  name: 'Balram Asaltante de Crywolf',      level: 12, rank: 'normal', hp: 560,  dmg: 28, xp: 240,  zen: 240,  speed: 5.0, range: 4.2, scale: 1.12, bodyColor: '#7f1d1d', accentColor: '#f59e0b', shape: 'humanoid' },
  crywolf_darkelf: { id: 'crywolf_darkelf', name: 'Dark Elf de Crywolf (Élite)',      level: 18, rank: 'elite',  hp: 1180, dmg: 46, xp: 580,  zen: 520,  speed: 4.8, range: 6.5, scale: 1.28, bodyColor: '#4c1d95', accentColor: '#f43f5e', shape: 'humanoid',
    mechanics: [{ name: 'Lluvia Oscura de Crywolf', type: 'aoe_ground', cd: 8.5, cast: 2.0, radius: 6.8, dmgMult: 1.9, color: '#f43f5e' }] },
  balgass_boss:    { id: 'balgass_boss',    name: 'Balgass, General de Crywolf (Jefe)', level: 24, rank: 'boss', hp: 2900, dmg: 66, xp: 1800, zen: 1650, speed: 4.6, range: 5.6, scale: 1.95, bodyColor: '#991b1b', accentColor: '#facc15', shape: 'boss',
    phases: [{ hpPct: 0.45, yell: '¡FASE 2: Los Altares del Lobo caerán ante la Legión de Balgass!', dmgMult: 1.20, color: '#ef4444' }],
    mechanics: [
      { name: 'Mandoble de Balgass', type: 'aoe_ground', cd: 7.5, cast: 2.0, radius: 8.5, dmgMult: 2.1, color: '#ef4444' },
      { name: 'Grito de Guerra de Crywolf', type: 'cast_interrupt', cd: 12, cast: 2.6, dmgMult: 2.2, color: '#facc15' }
    ] },

  // === DEVIL SQUARE (MU SEASON 6 TIMED SURVIVAL) ===
  ds_hound:  { id: 'ds_hound',  modelTpl: 'hell_hound',      name: 'Sabueso de Devil Square',     level: 16, rank: 'normal', hp: 620,  dmg: 36, xp: 340,  zen: 280,  speed: 5.3, range: 4.0, scale: 1.08, bodyColor: '#991b1b', accentColor: '#f97316', shape: 'brute' },
  ds_knight: { id: 'ds_knight', modelTpl: 'dark_knight_mob', name: 'Verdugo de Devil Square',     level: 22, rank: 'elite',  hp: 1180, dmg: 52, xp: 640,  zen: 520,  speed: 4.9, range: 4.6, scale: 1.26, bodyColor: '#450a0a', accentColor: '#ef4444', shape: 'humanoid' },
  ds_boss:   { id: 'ds_boss',   modelTpl: 'balrog_boss',     name: 'Señor de Devil Square (Jefe)',level: 28, rank: 'boss',   hp: 3400, dmg: 78, xp: 2400, zen: 2200, speed: 4.7, range: 5.6, scale: 2.05, bodyColor: '#7f1d1d', accentColor: '#fbbf24', shape: 'boss',
    mechanics: [{ name: 'Fuego del Cuadrado', type: 'aoe_ground', cd: 7.2, cast: 1.9, radius: 8.0, dmgMult: 2.2, color: '#f97316' }] },

  // === CHAOS CASTLE (MU SEASON 6 COLLAPSING RING ARENA — Dedicated authentic 3D GLBs!) ===
  cc_guard:    { id: 'cc_guard',    name: 'Centinela de Chaos Castle',     level: 26, rank: 'elite', hp: 1120, dmg: 54, xp: 680,  zen: 560,  speed: 5.1, range: 4.5, scale: 1.22, bodyColor: '#1e1b4b', accentColor: '#c084fc', shape: 'humanoid' },
  cc_champion: { id: 'cc_champion', name: 'Campeón del Caos (Jefe Arena)', level: 34, rank: 'boss',  hp: 3600, dmg: 84, xp: 2800, zen: 2500, speed: 5.0, range: 5.4, scale: 1.95, bodyColor: '#3b0764', accentColor: '#e879f9', shape: 'boss',
    mechanics: [{ name: 'Explosión del Abismo', type: 'aoe_ground', cd: 7.0, cast: 1.8, radius: 7.5, dmgMult: 2.2, color: '#a855f7' }] },

  // === FASE 4: ACECHADORES DE CONTRATO DE PRESA (PREY) & JEFE ESTACIONAL ===
  prey_stalker_normal: {
    id: 'prey_stalker_normal', modelTpl: 'assassin_dev', name: 'Acechador de Presa [Normal]', level: 16, rank: 'elite', isPreyStalker: true, preyTier: 'normal',
    hp: 1550, dmg: 52, xp: 950, zen: 900, speed: 5.3, range: 4.6, scale: 1.38, bodyColor: '#065f46', accentColor: '#4ade80', shape: 'humanoid',
    mechanics: [{ name: 'Trampa de Caza', type: 'aoe_ground', cd: 7.5, cast: 1.9, radius: 7.0, dmgMult: 2.0, color: '#4ade80' }]
  },
  prey_stalker_hard: {
    id: 'prey_stalker_hard', modelTpl: 'death_knight', name: 'Acechador Glacial [Difícil]', level: 32, rank: 'elite', isPreyStalker: true, preyTier: 'hard',
    hp: 3900, dmg: 108, xp: 2400, zen: 2100, speed: 5.4, range: 5.0, scale: 1.52, bodyColor: '#78350f', accentColor: '#f59e0b', shape: 'humanoid',
    mechanics: [
      { name: 'Emboscada Sombría', type: 'aoe_ground', cd: 7.0, cast: 1.8, radius: 8.0, dmgMult: 2.2, color: '#f59e0b' },
      { name: 'Marca de Ejecución', type: 'cast_interrupt', cd: 11, cast: 2.5, dmgMult: 2.4, color: '#fbbf24' }
    ]
  },
  prey_stalker_nightmare: {
    id: 'prey_stalker_nightmare', modelTpl: 'phantom_knight', name: 'Acechador del Vacío [Pesadilla]', level: 50, rank: 'boss', isPreyStalker: true, preyTier: 'nightmare',
    hp: 8600, dmg: 168, xp: 5200, zen: 4600, speed: 5.5, range: 5.6, scale: 1.82, bodyColor: '#3b0764', accentColor: '#e879f9', shape: 'humanoid', flying: true, flyHeight: 0.60,
    mechanics: [
      { name: 'Fisura de Medianoche', type: 'aoe_ground', cd: 6.5, cast: 1.8, radius: 9.0, dmgMult: 2.5, color: '#e879f9' },
      { name: 'Drenaje del Vacío', type: 'heal_interrupt', cd: 12, cast: 2.8, healPct: 0.14, color: '#c084fc' }
    ]
  },
  winter_grinch: {
    id: 'winter_grinch', modelTpl: 'yeti_dev', name: 'Yeti Robaregalos (Jefe Estacional)', level: 26, rank: 'boss', isSeasonalBoss: true,
    hp: 4800, dmg: 86, xp: 3100, zen: 2800, speed: 4.7, range: 5.5, scale: 2.05, bodyColor: '#0e7490', accentColor: '#38bdf8', shape: 'brute',
    phases: [{ hpPct: 0.45, yell: '¡El invierno eterno congelará vuestros regalos de Lorencia!', dmgMult: 1.20, color: '#38bdf8' }],
    mechanics: [
      { name: 'Alud Festivo', type: 'aoe_ground', cd: 7.0, cast: 1.9, radius: 8.5, dmgMult: 2.2, color: '#38bdf8' },
      { name: 'Robo de Espíritu Invernal', type: 'heal_interrupt', cd: 13, cast: 2.8, healPct: 0.14, color: '#7dd3fc' }
    ]
  }
};

// =========================================================================
// 40 MISIONES: CAMPAÑA PRINCIPAL (ACTOS I–VII) + SECUNDARIAS + LORE + JEFES
// =========================================================================
export const QUESTS = {
  // === ACTO I: SOMBRAS SOBRE LORENCIA ===
  q_lor_1: {
    id: 'q_lor_1', campaign: true, act: 'Acto I', title: 'Bautismo en Lorencia', giver: 'npc_commander', zone: 'lorencia', reqLv: 1,
    desc: 'Sal por la puerta Este o Sur hacia la Pradera (+25% Zen y pociones). Derrota 4 Budge Dragons o Bull Fighters, luego regresa con Liam y prueba la Chaos Machine [G].',
    objective: { type: 'kill_any', targets: ['budge_dragon', 'bull_fighter'], count: 4, label: 'Derrota Budge Dragons o Bull Fighters (Pradera Este/Sur)' },
    rewards: { xp: 420, zen: 450, repId: 'lorencia', rep: 180, jewels: { bless: 2, chaos: 1 }, item: { slot: 'weapon', rarity: 'uncommon', plus: 3 } }
  },
  q_lor_2: {
    id: 'q_lor_2', title: 'Los Huesos del Puente Norte', giver: 'npc_commander', zone: 'lorencia', reqLv: 3, pre: 'q_lor_1',
    desc: 'Guerreros Esqueleto rondan el Cementerio Norte (+16% probabilidad de Joyas Bless/Soul/Chaos). Purga el sector y equipa tus mejoras.',
    objective: { type: 'kill_any', targets: ['skeleton_war'], count: 4, label: 'Derrota Skeleton Warriors (Cementerio Norte)' },
    rewards: { xp: 780, zen: 750, repId: 'lorencia', rep: 260, jewels: { bless: 2, soul: 1 }, item: { slot: 'armor', rarity: 'rare', plus: 4 } }
  },
  q_lor_3: {
    id: 'q_lor_3', title: '¡Se Busca: Lich de Lorencia!', giver: 'npc_commander', zone: 'lorencia', reqLv: 6, pre: 'q_lor_2',
    desc: 'Un Lich Élite domina el Santuario Noroeste (+Equipo Raro y Box of Kundun). Usa tu habilidad [4] para INTERRUMPIR su Rayo Necrótico y derrota al jefe local.',
    objective: { type: 'kill_any', targets: ['lich_elite'], count: 1, label: 'Derrota al Lich de Lorencia (Santuario Noroeste)' },
    rewards: { xp: 1450, zen: 1300, repId: 'lorencia', rep: 420, jewels: { bless: 2, soul: 2, chaos: 1 }, item: { slot: 'offhand', rarity: 'rare', plus: 6 } }
  },
  q_side_hanzo: {
    id: 'q_side_hanzo', title: 'Acero Templado de Hanzo', giver: 'npc_hanzo', zone: 'lorencia', reqLv: 2,
    desc: 'Hanzo necesita recuperar hierro robado por los Bull Fighters al oeste de Lorencia para reforzar a la Guardia.',
    objective: { type: 'kill_any', targets: ['bull_fighter'], count: 5, label: 'Derrota Bull Fighters en Lorencia' },
    rewards: { xp: 520, zen: 580, repId: 'lorencia', rep: 200, jewels: { bless: 2, life: 1 }, item: { slot: 'gloves', rarity: 'uncommon', plus: 4 } }
  },
  q_side_pasi: {
    id: 'q_side_pasi', title: 'Runas de Pasi el Mago', giver: 'npc_pasi', zone: 'lorencia', reqLv: 4,
    desc: 'Pasi ha detectado ecos arcanos en el Monolito de la Plaza. Investiga la historia de Lorencia leyendo 1 Piedra de Lore.',
    objective: { type: 'discover_lore', count: 1, label: 'Descubre y lee 1 Piedra de Lore luminosa [F]' },
    rewards: { xp: 620, zen: 650, repId: 'lorencia', rep: 220, jewels: { soul: 1, bless: 1 } }
  },
  q_side_box: {
    id: 'q_side_box', title: 'El Secreto de Kundun', giver: 'npc_lumen', zone: 'lorencia', reqLv: 2,
    desc: 'Lumen te anima a abrir una Box of Kundun en tu Mochila [B] (¡ya llevas una de bienvenida o consigue más venciendo Jefes e Invasores!).',
    objective: { type: 'open_box', count: 1, label: 'Abre 1 Box of Kundun en tu Mochila [B]' },
    rewards: { xp: 480, zen: 500, repId: 'lorencia', rep: 180, jewels: { bless: 1, chaos: 1 } }
  },
  q_chaos_1: {
    id: 'q_chaos_1', title: 'El Arte de la Chaos Machine', giver: 'npc_goblin', zone: 'lorencia', reqLv: 2,
    desc: '¡Jejeje! Ningún héroe de MU sobrevive sin brillo +7 o Alas. Abre la Chaos Machine [G] y realiza 1 mejora o combinación.',
    objective: { type: 'chaos_craft', count: 1, label: 'Realiza una mejora o forja en la Chaos Machine' },
    rewards: { xp: 560, zen: 650, repId: 'noria', rep: 220, jewels: { chaos: 2, bless: 2, soul: 1, life: 1 } }
  },

  // === CRÓNICAS DEL ARCHIVISTA LUGARD (EXPLORACIÓN Y LORE) ===
  q_lore_1: {
    id: 'q_lore_1', title: 'Crónica I: Guardián de la Memoria', giver: 'npc_lugard', zone: 'lorencia', reqLv: 1,
    desc: 'Archivista Lugard busca recuperar las crónicas perdidas del Imperio de MU. Lee 3 Piedras de Lore o desbloquea 6 capítulos en tu Códice [J].',
    objective: { type: 'discover_lore', count: 3, label: 'Descubre 3 Piedras de Lore en el mundo' },
    rewards: { xp: 1200, zen: 1100, repId: 'lorencia', rep: 320, jewels: { bless: 2, soul: 2 }, item: { slot: 'ring', rarity: 'rare', plus: 5 } }
  },
  q_lore_2: {
    id: 'q_lore_2', title: 'Crónica II: El Sabio Errante', giver: 'npc_lugard', zone: 'elbeland', reqLv: 12, pre: 'q_lore_1',
    desc: 'Continúa tu investigación por Elbeland, Dungeon, Noria y Devias leyendo un total de 7 Piedras de Lore antiguas.',
    objective: { type: 'discover_lore', count: 7, label: 'Descubre 7 Piedras de Lore en los reinos' },
    rewards: { xp: 3400, zen: 2800, repId: 'elbeland', rep: 500, jewels: { chaos: 2, soul: 2, harmony: 1 } }
  },
  q_lore_3: {
    id: 'q_lore_3', title: 'Crónica III: Leyenda de los 13 Reinos', giver: 'npc_lugard', zone: 'icarus', reqLv: 30, pre: 'q_lore_2',
    desc: 'Alcanza los confines más remotos del continente —desde Atlans y Tarkan hasta Ícaro y Kalima— leyendo 12 Piedras de Lore.',
    objective: { type: 'discover_lore', count: 12, label: 'Descubre 12 Piedras de Lore en el continente' },
    rewards: { xp: 9500, zen: 7500, repId: 'archangel', rep: 900, jewels: { chaos: 3, harmony: 3, bless: 3 }, item: { slot: 'ring', rarity: 'legendary', plus: 9 } }
  },

  // === ACTO II: BRUMAS DE ELBELAND & CATACUMBAS DE DUNGEON ===
  q_main_2: {
    id: 'q_main_2', campaign: true, act: 'Acto II', title: 'Llamado de Elbeland', giver: 'npc_commander', zone: 'elbeland', reqLv: 6, pre: 'q_lor_1',
    desc: 'La Hermandad de Invocadoras en Elbeland ha enviado un mensaje urgente. Cruza el portal violeta al oeste de Lorencia y habla con la Sacerdotisa Rhea.',
    objective: { type: 'talk_npc', targetNpc: 'npc_rhea', count: 1, label: 'Viaja a Elbeland y habla con Sacerdotisa Rhea' },
    rewards: { xp: 900, zen: 850, repId: 'elbeland', rep: 260, jewels: { bless: 2 } }
  },
  q_elb_1: {
    id: 'q_elb_1', title: 'Plaga en el Valle Crepuscular', giver: 'npc_rhea', zone: 'elbeland', reqLv: 8,
    desc: 'La sombra de Kundun ha enloquecido a los Conejos Corrompidos y Mariposas Malditas que rodean Elbeland. Protege el valle.',
    objective: { type: 'kill_any', targets: ['strange_rabbit', 'polluted_butterfly'], count: 6, label: 'Derrota Conejos o Mariposas en Elbeland' },
    rewards: { xp: 1550, zen: 1350, repId: 'elbeland', rep: 320, jewels: { bless: 2, soul: 1 }, item: { slot: 'boots', rarity: 'rare', plus: 5 } }
  },
  q_elb_2: {
    id: 'q_elb_2', title: 'Los Liches del Crepúsculo', giver: 'npc_rhea', zone: 'elbeland', reqLv: 11, pre: 'q_elb_1',
    desc: 'Hechiceros no-muertos canalizan sellos prohibidos al sur de Elbeland. Interrumpe sus hechizos y destrúyelos.',
    objective: { type: 'kill_any', targets: ['cursed_lich'], count: 4, label: 'Derrota Liches de Elbeland' },
    rewards: { xp: 2100, zen: 1750, repId: 'elbeland', rep: 380, jewels: { soul: 2, chaos: 1 } }
  },
  q_elb_3: {
    id: 'q_elb_3', title: 'El Despertar del Golem Tótem', giver: 'npc_marce', zone: 'elbeland', reqLv: 14,
    desc: 'Marce te ruega detener al Golem Tótem Ancestral antes de que derrumbe los puentes sagrados de Elbeland.',
    objective: { type: 'kill_any', targets: ['totem_golem'], count: 1, label: 'Derrota al Golem Tótem Ancestral (Jefe)' },
    rewards: { xp: 3400, zen: 2600, repId: 'elbeland', rep: 560, jewels: { bless: 2, soul: 2, chaos: 1 }, item: { slot: 'helm', rarity: 'rare', plus: 6 } }
  },
  q_main_elb: {
    id: 'q_main_elb', campaign: true, act: 'Acto II', title: 'Rastro hacia las Catacumbas', giver: 'npc_rhea', zone: 'dungeon', reqLv: 10, pre: 'q_main_2',
    desc: 'Los sellos de Rhea revelan que el foco de corrupción viene de las Catacumbas de Dungeon bajo Lorencia. Desciende y busca al Explorador Derik.',
    objective: { type: 'talk_npc', targetNpc: 'npc_derik', count: 1, label: 'Entra a Catacumbas de Dungeon y habla con Derik' },
    rewards: { xp: 1400, zen: 1200, repId: 'lorencia', rep: 280, jewels: { soul: 2 } }
  },
  q_main_3: {
    id: 'q_main_3', title: 'Ecos bajo la Plaza', giver: 'npc_pasi', zone: 'dungeon', reqLv: 10,
    desc: 'Pasi te pide explorar las profundidades de las Catacumbas de Dungeon para medir el poder oscuro que emana desde abajo.',
    objective: { type: 'visit_zone', targetZone: 'dungeon', count: 1, label: 'Explora las Catacumbas de Dungeon' },
    rewards: { xp: 1100, zen: 950, repId: 'lorencia', rep: 240, jewels: { bless: 2 } }
  },
  q_dun_1: {
    id: 'q_dun_1', title: 'Perros de la Cripta', giver: 'npc_derik', zone: 'dungeon', reqLv: 12,
    desc: 'Sabuesos Infernales y Caballeros de la Cripta bloquean la retirada del escuadrón de Derik. Abre paso con tu arma.',
    objective: { type: 'kill_any', targets: ['hell_hound', 'dark_knight_mob'], count: 6, label: 'Derrota Sabuesos o Caballeros en Dungeon' },
    rewards: { xp: 2450, zen: 1950, repId: 'lorencia', rep: 380, jewels: { bless: 2, soul: 2 } }
  },
  q_dun_2: {
    id: 'q_dun_2', title: 'La Corona de Gorgon', giver: 'npc_derik', zone: 'dungeon', reqLv: 18, pre: 'q_dun_1',
    desc: 'En el corazón de Dungeon aguarda Gorgon, Señor de las Catacumbas. Esquiva su Onda Infernal e interrumpe su Maldición de Huesos.',
    objective: { type: 'kill_any', targets: ['gorgon_boss'], count: 1, label: 'Derrota a Gorgon en Catacumbas de Dungeon' },
    rewards: { xp: 5200, zen: 3800, repId: 'lorencia', rep: 680, jewels: { bless: 3, soul: 2, chaos: 2 }, item: { slot: 'weapon', rarity: 'epic', plus: 7 } }
  },
  q_dun_3: {
    id: 'q_dun_3', title: 'Tributo a Caronte', giver: 'npc_charon', zone: 'dungeon', reqLv: 15,
    desc: 'Caronte vigila a los Caballeros de la Cripta que rompieron su descanso eterno. Devuelve 5 de ellos al silencio.',
    objective: { type: 'kill_any', targets: ['dark_knight_mob'], count: 5, label: 'Derrota Caballeros de la Cripta' },
    rewards: { xp: 2800, zen: 2200, repId: 'archangel', rep: 340, jewels: { chaos: 2, life: 1 } }
  },

  // === ACTO III: EL SANTUARIO DE NORIA ===
  q_main_4: {
    id: 'q_main_4', campaign: true, act: 'Acto III', title: 'Alianza con el Cónclave', giver: 'npc_derik', zone: 'noria', reqLv: 14, pre: 'q_main_elb',
    desc: 'Tras investigar las catacumbas, viaja al Bosque de Noria y advierte a la Centinela Eo sobre el avance demoníaco.',
    objective: { type: 'talk_npc', targetNpc: 'npc_eo', count: 1, label: 'Viaja al Bosque de Noria y habla con Centinela Eo' },
    rewards: { xp: 1800, zen: 1500, repId: 'noria', rep: 320, jewels: { bless: 2, chaos: 1 } }
  },
  q_nor_1: {
    id: 'q_nor_1', title: 'Sombras en el Bosque de Noria', giver: 'npc_eo', zone: 'noria', reqLv: 14,
    desc: 'Goblins y escarabajos corrompidos amenazan los árboles sagrados de Noria. Ayuda al Cónclave a purgar los claros.',
    objective: { type: 'kill_any', targets: ['noria_goblin', 'beetle_mon'], count: 5, label: 'Derrota Goblins o Beetles en Noria' },
    rewards: { xp: 2600, zen: 1950, repId: 'noria', rep: 380, jewels: { soul: 2, chaos: 1 }, item: { slot: 'helm', rarity: 'rare', plus: 6 } }
  },
  q_nor_2: {
    id: 'q_nor_2', campaign: true, act: 'Acto III', title: 'La Caída de Agon', giver: 'npc_eo', zone: 'noria', reqLv: 18, pre: 'q_nor_1',
    desc: 'Agon, Guardián corrupto, sacude la tierra con pisotones esmeralda. Esquiva el círculo verde en el suelo y libéralo de su locura.',
    objective: { type: 'kill_any', targets: ['agon_elite'], count: 1, label: 'Derrota a Agon (Élite de Noria)' },
    rewards: { xp: 4500, zen: 3100, repId: 'noria', rep: 580, jewels: { bless: 3, soul: 2, harmony: 1 }, item: { slot: 'wings', tier: 1 } }
  },
  q_nor_3: {
    id: 'q_nor_3', title: 'Roca Viva de Noria', giver: 'npc_lyra', zone: 'noria', reqLv: 20,
    desc: 'La Anciana Lyra teme que los Stone Golems destruyan los cristales cantores del este. Destruye 5 Golems de Piedra.',
    objective: { type: 'kill_any', targets: ['stone_golem'], count: 5, label: 'Derrota Stone Golems en Noria' },
    rewards: { xp: 3800, zen: 2700, repId: 'noria', rep: 420, jewels: { life: 2, soul: 2 } }
  },

  // === ACTO IV: HIELOS DE DEVIAS Y LA TORRE PERDIDA ===
  q_main_5: {
    id: 'q_main_5', campaign: true, act: 'Acto IV', title: 'Marcha hacia el Norte Helado', giver: 'npc_eo', zone: 'devias', reqLv: 20, pre: 'q_nor_2',
    desc: 'Con tus primeras Alas forjadas, parte hacia la Ciudadela de Devias y preséntate ante la Capitana Zienna.',
    objective: { type: 'talk_npc', targetNpc: 'npc_zienna', count: 1, label: 'Viaja a Ciudadela de Devias y habla con Zienna' },
    rewards: { xp: 2800, zen: 2200, repId: 'devias', rep: 360, jewels: { soul: 2, life: 1 } }
  },
  q_dev_1: {
    id: 'q_dev_1', title: 'Patrulla Helada de Devias', giver: 'npc_zienna', zone: 'devias', reqLv: 22,
    desc: 'Los monstruos del hielo, asesinos y yetis rodean la Ciudadela de Devias. Limpia los caminos congelados.',
    objective: { type: 'kill_any', targets: ['ice_monster', 'assassin_dev', 'yeti_dev'], count: 6, label: 'Derrota criaturas en Devias' },
    rewards: { xp: 5600, zen: 3400, repId: 'devias', rep: 420, jewels: { soul: 2, life: 2 }, item: { slot: 'gloves', rarity: 'epic', plus: 7 } }
  },
  q_dev_2: {
    id: 'q_dev_2', campaign: true, act: 'Acto IV', title: 'Corona de la Reina de Hielo', giver: 'npc_zienna', zone: 'devias', reqLv: 28, pre: 'q_dev_1',
    desc: 'La Ice Queen comanda las ventiscas del norte. Evade su Ventisca azul e interrumpe su Helada Mortal con [4].',
    objective: { type: 'kill_any', targets: ['ice_queen'], count: 1, label: 'Derrota a la Ice Queen' },
    rewards: { xp: 9200, zen: 5500, repId: 'devias', rep: 680, jewels: { chaos: 2, soul: 3, harmony: 1 }, item: { slot: 'boots', rarity: 'epic', plus: 8 } }
  },
  q_dev_sevina: {
    id: 'q_dev_sevina', title: 'Prueba de la Sacerdotisa Sevina', giver: 'npc_sevina', zone: 'devias', reqLv: 24,
    desc: 'La legendaria prueba de evolución de MU: demuestra tu disciplina venciendo 5 Asesinos de Devias en el páramo glacial.',
    objective: { type: 'kill_any', targets: ['assassin_dev'], count: 5, label: 'Derrota 5 Assassins de Devias' },
    rewards: { xp: 6800, zen: 4200, repId: 'devias', rep: 520, jewels: { bless: 3, soul: 2, chaos: 1 }, item: { slot: 'armor', rarity: 'epic', plus: 8 } }
  },
  q_dev_marlon: {
    id: 'q_dev_marlon', title: 'El Anillo de Honor de Marlon', giver: 'npc_marlon', zone: 'devias', reqLv: 26,
    desc: 'El Maestro Marlon te reta a poner a prueba el Combo MU de 3 habilidades contra 5 Elite Yetis de las tierras nevadas.',
    objective: { type: 'kill_any', targets: ['yeti_dev'], count: 5, label: 'Derrota 5 Elite Yetis en Devias' },
    rewards: { xp: 7400, zen: 4500, repId: 'devias', rep: 540, jewels: { harmony: 1, soul: 3 }, item: { slot: 'ring', rarity: 'epic', plus: 7 } }
  },
  q_dev_isabel: {
    id: 'q_dev_isabel', title: 'Cenizas sobre la Nieve', giver: 'npc_isabel', zone: 'losttower', reqLv: 25,
    desc: 'La Maga Isabel siente fuego infernal emanando desde la Torre Perdida. Cruza el portal y explora sus pasillos.',
    objective: { type: 'visit_zone', targetZone: 'losttower', count: 1, label: 'Explora la Torre Perdida (Lost Tower)' },
    rewards: { xp: 4200, zen: 3000, repId: 'devias', rep: 380, jewels: { bless: 2, chaos: 1 } }
  },
  q_main_6: {
    id: 'q_main_6', campaign: true, act: 'Acto IV', title: 'Ascenso a la Torre Perdida', giver: 'npc_zienna', zone: 'losttower', reqLv: 26, pre: 'q_dev_2',
    desc: 'La fisura de Lost Tower alimenta el frío antinatural del norte. Asciende a la Torre Perdida y coordina el asalto con el Caballero Vael.',
    objective: { type: 'talk_npc', targetNpc: 'npc_vael', count: 1, label: 'Viaja a Torre Perdida y habla con Caballero Vael' },
    rewards: { xp: 4500, zen: 3200, repId: 'devias', rep: 420, jewels: { soul: 2, chaos: 2 } }
  },
  q_lt_1: {
    id: 'q_lt_1', title: 'Legiones de Obsidiana', giver: 'npc_vael', zone: 'losttower', reqLv: 28,
    desc: 'Sombras, Demonios y Caballeros de la Muerte patrullan los corredores de Lost Tower. Quiebra sus líneas.',
    objective: { type: 'kill_any', targets: ['lt_shadow', 'lt_devil', 'death_knight'], count: 7, label: 'Derrota monstruos en Torre Perdida' },
    rewards: { xp: 8800, zen: 5600, repId: 'devias', rep: 520, jewels: { soul: 3, bless: 2 } }
  },
  q_lt_2: {
    id: 'q_lt_2', campaign: true, act: 'Acto V', title: 'El Trono de Balrog', giver: 'npc_vael', zone: 'losttower', reqLv: 33, pre: 'q_lt_1',
    desc: 'El señor demoníaco Balrog empuña su guadaña ardiente en el corazón de la torre. Derrótalo e interrumpe su Pacto Infernal.',
    objective: { type: 'kill_any', targets: ['balrog_boss'], count: 1, label: 'Derrota a Balrog en Torre Perdida (Jefe)' },
    rewards: { xp: 14500, zen: 9200, repId: 'devias', rep: 820, jewels: { chaos: 3, soul: 3, harmony: 2 }, item: { slot: 'weapon', rarity: 'epic', plus: 9 } }
  },
  q_lt_3: {
    id: 'q_lt_3', title: 'Ruta hacia las Olas', giver: 'npc_julia', zone: 'atlans', reqLv: 30,
    desc: 'Mística Julia ha reabierto el portal abisal. Viaja al Reino Sumergido de Atlans y verifica el estado de la expedición.',
    objective: { type: 'visit_zone', targetZone: 'atlans', count: 1, label: 'Explora el Reino de Atlans' },
    rewards: { xp: 5200, zen: 3800, repId: 'atlans', rep: 400, jewels: { bless: 2, life: 2 } }
  },

  // === ACTO V: REINO SUMERGIDO DE ATLANS ===
  q_main_7: {
    id: 'q_main_7', campaign: true, act: 'Acto V', title: 'Misterios bajo el Mar', giver: 'npc_vael', zone: 'atlans', reqLv: 32, pre: 'q_lt_2',
    desc: 'Con Balrog vencido, los ecos del sello apuntan al Reino Sumergido de Atlans. Reúnete allí con la Navegante Thalassa.',
    objective: { type: 'talk_npc', targetNpc: 'npc_thalassa', count: 1, label: 'Viaja a Atlans y habla con Navegante Thalassa' },
    rewards: { xp: 6200, zen: 4400, repId: 'atlans', rep: 450, jewels: { soul: 2, harmony: 1 } }
  },
  q_atl_1: {
    id: 'q_atl_1', title: 'Cacería en el Arrecife', giver: 'npc_thalassa', zone: 'atlans', reqLv: 34,
    desc: 'Bahamuts, Vepars y Valquirias de Plata bloquean los canales de coral de Atlans. Asegura las rutas submarinas.',
    objective: { type: 'kill_any', targets: ['atlans_bahamut', 'atlans_vepar', 'silver_valkyrie', 'lizard_king'], count: 7, label: 'Derrota criaturas abisales en Atlans' },
    rewards: { xp: 11200, zen: 7200, repId: 'atlans', rep: 560, jewels: { bless: 3, soul: 2 }, item: { slot: 'offhand', rarity: 'epic', plus: 8 } }
  },
  q_atl_2: {
    id: 'q_atl_2', campaign: true, act: 'Acto V', title: 'El Leviatán de Atlans', giver: 'npc_thalassa', zone: 'atlans', reqLv: 40, pre: 'q_atl_1',
    desc: 'La Hidra de las Profundidades regenera sus escamas con agua abisal. ¡Interrumpe [4] su Regeneración Abisal y acaba con ella!',
    objective: { type: 'kill_any', targets: ['hydra_boss'], count: 1, label: 'Derrota a la Hidra de las Profundidades (Jefe)' },
    rewards: { xp: 18500, zen: 11800, repId: 'atlans', rep: 920, jewels: { chaos: 3, harmony: 2, soul: 3 }, item: { slot: 'wings', tier: 2 } }
  },

  // === ACTO VI: DESIERTO DE TARKAN Y CIELOS DE ÍCARO ===
  q_main_8: {
    id: 'q_main_8', campaign: true, act: 'Acto VI', title: 'Del Abismo a las Dunas Rojas', giver: 'npc_thalassa', zone: 'tarkan', reqLv: 40, pre: 'q_atl_2',
    desc: 'La energía oscura huye hacia las arenas abrasadoras de Tarkan. Cruza el portal del arrecife y preséntate ante el Vigía Kaelen.',
    objective: { type: 'talk_npc', targetNpc: 'npc_kaelen', count: 1, label: 'Viaja a Tarkan y habla con Vigía Kaelen' },
    rewards: { xp: 8500, zen: 6200, repId: 'tarkan', rep: 480, jewels: { bless: 2, harmony: 1 } }
  },
  q_tar_1: {
    id: 'q_tar_1', title: 'Furia en las Dunas', giver: 'npc_kaelen', zone: 'tarkan', reqLv: 42,
    desc: 'Mutantes, Lobos Sangrientos, Tantallos y Caballeros del Rayo asolan los cañones de Tarkan. Demuestra tu temple.',
    objective: { type: 'kill_any', targets: ['tarkan_mutant', 'bloody_wolf', 'tarkan_tantallos', 'beam_knight'], count: 8, label: 'Derrota monstruos en el Desierto de Tarkan' },
    rewards: { xp: 15200, zen: 9800, repId: 'tarkan', rep: 620, jewels: { soul: 3, chaos: 2 }, item: { slot: 'armor', rarity: 'epic', plus: 9 } }
  },
  q_tar_2: {
    id: 'q_tar_2', campaign: true, act: 'Acto VI', title: 'Caída del Tirano Zaikan', giver: 'npc_kaelen', zone: 'tarkan', reqLv: 47, pre: 'q_tar_1',
    desc: 'Zaikan comanda las huestes del fuego en lo profundo de Tarkan. Esquiva su Tormenta de Arena y derrótalo para abrir la ruta a Ícaro.',
    objective: { type: 'kill_any', targets: ['zaikan_boss'], count: 1, label: 'Derrota a Zaikan en Tarkan (Jefe)' },
    rewards: { xp: 24000, zen: 15500, repId: 'tarkan', rep: 1050, jewels: { chaos: 3, harmony: 2, bless: 3 }, item: { slot: 'helm', rarity: 'legendary', plus: 9 } }
  },
  q_main_9: {
    id: 'q_main_9', campaign: true, act: 'Acto VII', title: 'Ascensión a los Cielos de Ícaro', giver: 'npc_kaelen', zone: 'icarus', reqLv: 48, pre: 'q_tar_2',
    desc: 'Solo los portadores de Alas caminan las pasarelas estelares de Ícaro. Asciende desde Tarkan y busca al Serafín Aethel.',
    objective: { type: 'talk_npc', targetNpc: 'npc_aethel', count: 1, label: 'Asciende a Ícaro y habla con Serafín Aethel' },
    rewards: { xp: 12000, zen: 8500, repId: 'archangel', rep: 600, jewels: { harmony: 2, chaos: 2 } }
  },
  q_ica_1: {
    id: 'q_ica_1', title: 'Centinelas de las Nubes', giver: 'npc_aethel', zone: 'icarus', reqLv: 50,
    desc: 'Alquamos, Reinas Rainier, Grandes Drakans y Caballeros Fantasma infestan los puentes celestiales de Ícaro.',
    objective: { type: 'kill_any', targets: ['icarus_alquamos', 'queen_rainier', 'great_drakan', 'phantom_knight'], count: 8, label: 'Derrota criaturas astrales en Ícaro' },
    rewards: { xp: 21000, zen: 13500, repId: 'archangel', rep: 720, jewels: { soul: 4, bless: 3 } }
  },
  q_ica_2: {
    id: 'q_ica_2', campaign: true, act: 'Acto VII', title: 'Plumas del Fénix de la Oscuridad', giver: 'npc_aethel', zone: 'icarus', reqLv: 54, pre: 'q_ica_1',
    desc: 'El Fénix de la Oscuridad desgarra los cielos de Ícaro. ¡Interrumpe su Renacer Astral [4] y reclama la pluma sagrada!',
    objective: { type: 'kill_any', targets: ['phoenix_boss'], count: 1, label: 'Derrota al Fénix de la Oscuridad en Ícaro' },
    rewards: { xp: 32000, zen: 21000, repId: 'archangel', rep: 1200, jewels: { chaos: 4, harmony: 3, soul: 4 }, item: { slot: 'weapon', rarity: 'legendary', plus: 10 } }
  },

  // === MAZMORRAS, BANDAS ENDGAME Y PvP ===
  q_bc_1: {
    id: 'q_bc_1', title: 'Mazmorra: Asalto a Blood Castle', giver: 'npc_commander', zone: 'bloodcastle', reqLv: 15,
    desc: 'Entra a Blood Castle desde el portal o el Buscador [I], destruye la Puerta de Cristal y vence al Guardián del Puente.',
    objective: { type: 'kill_any', targets: ['bc_boss'], count: 1, label: 'Derrota al Guardián del Puente en Blood Castle' },
    rewards: { xp: 7500, zen: 4800, repId: 'archangel', rep: 650, jewels: { bless: 3, soul: 3, chaos: 2 }, item: { slot: 'weapon', rarity: 'epic', plus: 9 } }
  },
  q_lor_10: {
    id: 'q_lor_10', campaign: true, act: 'Acto VII', title: 'El Eco del Octavo Sello', giver: 'npc_aethel', zone: 'kalima', reqLv: 50, pre: 'q_ica_2',
    desc: 'Ha llegado la hora de enfrentar el origen de la oscuridad. Cruza al Santuario de Kalima y escucha la confesión del Eco de Lemuria.',
    objective: { type: 'talk_npc', targetNpc: 'npc_lemuria_echo', count: 1, label: 'Entra a Kalima y habla con el Eco de Lemuria' },
    rewards: { xp: 14000, zen: 10000, repId: 'archangel', rep: 680, jewels: { harmony: 2, bless: 3 } }
  },
  q_kalima_1: {
    id: 'q_kalima_1', title: 'Banda: El Fin de Kundun', giver: 'npc_archangel', zone: 'kalima', reqLv: 35,
    desc: 'Cruza a Kalima y enfrenta al Lord of Kundun. ¡Esquiva los meteoros e interrumpe su Regeneración!',
    objective: { type: 'kill_any', targets: ['kundun_boss'], count: 1, label: 'Derrota a Lord of Kundun en Kalima' },
    rewards: { xp: 22000, zen: 14000, repId: 'archangel', rep: 1100, jewels: { chaos: 3, soul: 4, harmony: 2 }, item: { slot: 'ring', rarity: 'legendary', plus: 9 } }
  },
  q_lor_11: {
    id: 'q_lor_11', campaign: true, act: 'Acto VII', title: 'Redención de Lemuria', giver: 'npc_lemuria_echo', zone: 'kalima', reqLv: 52, pre: 'q_lor_10',
    desc: 'Cumple la última súplica de Lemuria: derrota al Señor de las Tinieblas Lord of Kundun y luego acude a Elpis en Kanturu.',
    objective: { type: 'kill_any', targets: ['kundun_boss'], count: 1, label: 'Derrota a Lord of Kundun en Kalima' },
    rewards: { xp: 34000, zen: 22000, repId: 'archangel', rep: 1300, jewels: { chaos: 4, harmony: 3, soul: 4 } }
  },
  q_kanturu_1: {
    id: 'q_kanturu_1', title: 'Banda Master: Maya y Selupan', giver: 'npc_archangel', zone: 'kanturu', reqLv: 48,
    desc: 'Adéntrate en las Ruinas de Kanturu para derrotar a Nightmare (Mano de Maya) o viaja al Glaciar de Raklion para enfrentar al colosal Selupan.',
    objective: { type: 'kill_any', targets: ['maya_nightmare', 'selupan_boss'], count: 1, label: 'Derrota a Nightmare (Kanturu) o Selupan (Raklion)' },
    rewards: { xp: 30000, zen: 19000, repId: 'archangel', rep: 1400, jewels: { chaos: 4, bless: 4, harmony: 3 }, item: { slot: 'wings', tier: 3 } }
  },
  q_lor_12: {
    id: 'q_lor_12', campaign: true, act: 'Epílogo', title: 'Corazón de LaCleon', giver: 'npc_elpis', zone: 'raklion', reqLv: 55, pre: 'q_lor_11',
    desc: 'Elpis te confía la prueba definitiva del Continente de MU: cruzar al Glaciar de Raklion y vencer al colosal Selupan de LaCleon.',
    objective: { type: 'kill_any', targets: ['selupan_boss'], count: 1, label: 'Derrota a Selupan de LaCleon en Raklion (Jefe Master)' },
    rewards: { xp: 45000, zen: 30000, repId: 'archangel', rep: 1800, jewels: { chaos: 5, bless: 5, soul: 5, harmony: 4 }, item: { slot: 'wings', tier: 3 } }
  },
  q_pvp_1: {
    id: 'q_pvp_1', title: 'Honor en el Valle de Loren', giver: 'npc_battlemaster', zone: 'loren_pvp', reqLv: 1,
    desc: 'Entra al Valle de Loren [I], derrota campeones enemigos o captura altares para gloria de tu facción.',
    objective: { type: 'kill_any', targets: ['pvp_dk', 'pvp_dw', 'pvp_elf', 'pvp_rf'], count: 2, label: 'Derrota 2 Campeones Rivales en PvP' },
    rewards: { xp: 1600, zen: 1500, repId: 'pvp', rep: 450, honor: 350, jewels: { soul: 2, chaos: 1 }, item: { slot: 'armor', rarity: 'epic', plus: 7 } }
  },
  q_pvp_2: {
    id: 'q_pvp_2', title: 'Conquistador del Puente de Loren', giver: 'npc_loren_herald', zone: 'loren_pvp', reqLv: 10, pre: 'q_pvp_1',
    desc: 'El Heraldo del Asedio busca campeones imparables. Derrota 5 rivales en el Valle de Loren para ascender en el rango PvP.',
    objective: { type: 'kill_any', targets: ['pvp_dk', 'pvp_dw', 'pvp_elf', 'pvp_rf'], count: 5, label: 'Derrota 5 Campeones Rivales en Loren' },
    rewards: { xp: 5200, zen: 4200, repId: 'pvp', rep: 750, honor: 800, jewels: { harmony: 2, soul: 3 } }
  }
};
