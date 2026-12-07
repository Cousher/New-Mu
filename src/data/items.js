// MU Online Season 6 x World of Warcraft — Loot, Rarities, Jewels, Wings, Chaos Machine & Auction House

export const RARITIES = {
  common:    { id: 'common',    name: 'Común',       color: '#e5e7eb', mult: 1.0,  excCount: 0, priceMult: 1 },
  uncommon:  { id: 'uncommon',  name: 'Poco Común',  color: '#22c55e', mult: 1.22, excCount: 1, priceMult: 2.2 },
  rare:      { id: 'rare',      name: 'Raro (Exc)',  color: '#3b9eff', mult: 1.48, excCount: 2, priceMult: 5.0 },
  epic:      { id: 'epic',      name: 'Épico (Ancient)', color: '#c066ff', mult: 1.85, excCount: 3, priceMult: 12.0 },
  legendary: { id: 'legendary', name: 'Legendario',  color: '#ff8c1a', mult: 2.35, excCount: 4, priceMult: 28.0 }
};

export const SLOTS = {
  weapon:  { id: 'weapon',  name: 'Arma',     icon: 'sword' },
  offhand: { id: 'offhand', name: 'Mano Izq', icon: 'shield' },
  helm:    { id: 'helm',    name: 'Yelmo',    icon: 'helm' },
  armor:   { id: 'armor',   name: 'Pechera',  icon: 'armor' },
  gloves:  { id: 'gloves',  name: 'Guantes',  icon: 'gloves' },
  boots:   { id: 'boots',   name: 'Botas',    icon: 'boots' },
  ring:    { id: 'ring',    name: 'Anillo',   icon: 'ring' },
  wings:   { id: 'wings',   name: 'Alas S6',  icon: 'wings' }
};

export const JEWEL_INFO = {
  bless:   { id: 'bless',   name: 'Jewel of Bless',   color: '#e879f9', short: 'Bless',   desc: 'Mejora equipo de +0 a +6 con 100% de éxito.' },
  soul:    { id: 'soul',    name: 'Jewel of Soul',    color: '#c084fc', short: 'Soul',    desc: 'Mejora equipo de +6 a +9 (75% éxito, +15% con Luck).' },
  life:    { id: 'life',    name: 'Jewel of Life',    color: '#60a5fa', short: 'Life',    desc: 'Añade opción Adicional (+4 a +16 Poder/Defensa) al objeto.' },
  chaos:   { id: 'chaos',   name: 'Jewel of Chaos',   color: '#facc15', short: 'Chaos',   desc: 'Piedra clave para la Chaos Machine (+10 a +15 y Alas Lv1–Lv3).' },
  harmony: { id: 'harmony', name: 'Jewel of Harmony', color: '#34d399', short: 'Harmony', desc: 'Protege contra destrucción en Chaos Machine y otorga bonos PvP.' }
};

const WEAPON_CATALOG = {
  dk: [
    { name: 'Short Sword',          modelKey: 'wpn_short_sword',       kind: 'sword' },
    { name: 'Gladius',              modelKey: 'wpn_gladius',           kind: 'sword' },
    { name: 'Blade of Lorencia',    modelKey: 'wpn_blade',             kind: 'sword' },
    { name: 'Crystal Sword',        modelKey: 'wpn_crystal_sword',     kind: 'twohand' },
    { name: 'Lightning Sword',      modelKey: 'wpn_lightning_sword',   kind: 'sword' },
    { name: 'Sword of Destruction', modelKey: 'wpn_destruction_sword', kind: 'twohand' },
    { name: 'Knight Blade',         modelKey: 'wpn_knight_blade',      kind: 'sword' },
    { name: 'Bone Blade',           modelKey: 'wpn_bone_blade',        kind: 'sword' },
    { name: 'Espada del Arcángel',  modelKey: 'wpn_archangel_sword',   kind: 'sword' }
  ],
  dw: [
    { name: 'Skull Staff',           modelKey: 'wpn_skull_staff',        kind: 'wand' },
    { name: 'Angelic Staff',         modelKey: 'wpn_angelic_staff',      kind: 'wand' },
    { name: 'Serpent Staff',         modelKey: 'wpn_angelic_staff',      kind: 'wand' },
    { name: 'Thunder Staff',         modelKey: 'wpn_gorgon_staff',       kind: 'wand' },
    { name: 'Gorgon Staff',          modelKey: 'wpn_gorgon_staff',       kind: 'wand' },
    { name: 'Legendary Staff',       modelKey: 'wpn_legendary_staff',    kind: 'wand' },
    { name: 'Staff of Resurrection', modelKey: 'wpn_resurrection_staff', kind: 'wand' },
    { name: 'Staff of Kundun',       modelKey: 'wpn_kundun_staff',       kind: 'wand' },
    { name: 'Bastón del Arcángel',   modelKey: 'wpn_archangel_staff',    kind: 'wand' }
  ],
  fe: [
    { name: 'Short Bow',              modelKey: 'wpn_short_bow',     kind: 'bow' },
    { name: 'Elven Bow',              modelKey: 'wpn_elven_bow',     kind: 'bow' },
    { name: 'Battle Bow',             modelKey: 'wpn_elven_bow',     kind: 'bow' },
    { name: 'Tiger Bow',              modelKey: 'wpn_tiger_bow',     kind: 'bow' },
    { name: 'Silver Bow',             modelKey: 'wpn_silver_bow',    kind: 'bow' },
    { name: 'Celestial Bow',          modelKey: 'wpn_celestial_bow', kind: 'bow' },
    { name: 'Arrow Viper Bow',        modelKey: 'wpn_viper_bow',     kind: 'bow' },
    { name: 'Sylph Wind Bow',         modelKey: 'wpn_sylph_bow',     kind: 'bow' },
    { name: 'Ballesta del Arcángel',  modelKey: 'wpn_archangel_bow', kind: 'bow' }
  ],
  mg: [
    { name: 'Rune Bastard',           modelKey: 'wpn_gladius',           kind: 'twohand' },
    { name: 'Dark Reign Blade',       modelKey: 'wpn_dark_reign',        kind: 'twohand' },
    { name: 'Thunder Blade',          modelKey: 'wpn_lightning_sword',   kind: 'twohand' },
    { name: 'Rune Blade',             modelKey: 'wpn_rune_blade',        kind: 'twohand' },
    { name: 'Explosion Blade',        modelKey: 'wpn_explosion_blade',   kind: 'twohand' },
    { name: 'Dancer Sword',           modelKey: 'wpn_destruction_sword', kind: 'twohand' },
    { name: 'Hoja Rúnica de Kalima',  modelKey: 'wpn_archangel_sword',   kind: 'twohand' }
  ],
  dl: [
    { name: 'Battle Scepter',      modelKey: 'wpn_battle_scepter',    kind: 'sword' },
    { name: 'Master Scepter',      modelKey: 'wpn_battle_scepter',    kind: 'sword' },
    { name: 'Great Scepter',       modelKey: 'wpn_great_scepter',     kind: 'sword' },
    { name: 'Lord Scepter',        modelKey: 'wpn_lord_scepter',      kind: 'sword' },
    { name: 'Great Lord Scepter',  modelKey: 'wpn_lord_scepter',      kind: 'sword' },
    { name: 'Shining Scepter',     modelKey: 'wpn_shining_scepter',   kind: 'sword' },
    { name: 'Absolute Scepter',    modelKey: 'wpn_shining_scepter',   kind: 'sword' },
    { name: 'Cetro del Arcángel',  modelKey: 'wpn_archangel_scepter', kind: 'sword' }
  ],
  sum: [
    { name: 'Mystery Stick',       modelKey: 'wpn_mystery_stick',   kind: 'wand' },
    { name: 'Violent Wind Stick',  modelKey: 'wpn_mystery_stick',   kind: 'wand' },
    { name: 'Red Wing Stick',      modelKey: 'wpn_redwing_stick',   kind: 'wand' },
    { name: 'Ancient Stick',       modelKey: 'wpn_redwing_stick',   kind: 'wand' },
    { name: 'Demonic Stick',       modelKey: 'wpn_kundun_staff',    kind: 'wand' },
    { name: 'Storm Blitz Stick',   modelKey: 'wpn_redwing_stick',   kind: 'wand' },
    { name: 'Cetro de Sahamutt',   modelKey: 'wpn_archangel_staff', kind: 'wand' }
  ],
  rf: [
    { name: 'Sacred Glove',        modelKey: 'wpn_sacred_glove', kind: 'fist' },
    { name: 'Holly Storm Claws',   modelKey: 'wpn_sacred_glove', kind: 'fist' },
    { name: 'Piercing Glove',      modelKey: 'wpn_sacred_glove', kind: 'fist' },
    { name: 'Phoenix Soul Star',   modelKey: 'wpn_phoenix_claw', kind: 'fist' },
    { name: 'Garras de Kalrutan',  modelKey: 'wpn_phoenix_claw', kind: 'fist' },
    { name: 'Puños del Arcángel',  modelKey: 'wpn_phoenix_claw', kind: 'fist' }
  ]
};

const OFFHAND_CATALOG = {
  dk: [
    { name: 'Buckler',           modelKey: 'shd_buckler' },
    { name: 'Horn Shield',       modelKey: 'shd_horn' },
    { name: 'Kite Shield',       modelKey: 'shd_kite' },
    { name: 'Skull Shield',      modelKey: 'shd_skull' },
    { name: 'Plate Shield',      modelKey: 'shd_plate' },
    { name: 'Dragon Shield',     modelKey: 'shd_dragon' },
    { name: 'Grand Soul Shield', modelKey: 'shd_grandsoul' }
  ],
  dw: [
    { name: 'Orbe de Lorencia',  modelKey: 'shd_skull' },
    { name: 'Escudo Legendary',  modelKey: 'shd_legendary' },
    { name: 'Grand Soul Shield', modelKey: 'shd_grandsoul' },
    { name: 'Tomo de Kundun',    modelKey: 'shd_sahamutt_book' }
  ],
  fe: [
    { name: 'Carcaj de Noria',   modelKey: 'shd_elemental' },
    { name: 'Elemental Shield',  modelKey: 'shd_elemental' },
    { name: 'Carcaj Celestial',  modelKey: 'shd_elemental' },
    { name: 'Égida Élfica',      modelKey: 'shd_grandsoul' }
  ],
  mg: [
    { name: 'Guante Rúnico',        modelKey: 'shd_kite' },
    { name: 'Escudo de Tormenta',   modelKey: 'shd_plate' },
    { name: 'Sello de Fuego',       modelKey: 'shd_dragon' },
    { name: 'Reliquia del Duelista',modelKey: 'shd_grandsoul' }
  ],
  dl: [
    { name: 'Escudo de Plata',         modelKey: 'shd_kite' },
    { name: 'Spiked Shield',           modelKey: 'shd_plate' },
    { name: 'Serpent Shield',          modelKey: 'shd_dragon' },
    { name: 'Sello del Cuervo Oscuro', modelKey: 'shd_grandsoul' }
  ],
  sum: [
    { name: 'Book of Sahamutt',     modelKey: 'shd_sahamutt_book' },
    { name: 'Book of Neil',         modelKey: 'shd_sahamutt_book' },
    { name: 'Book of Lagle',        modelKey: 'shd_sahamutt_book' },
    { name: 'Grimorio Dimensional', modelKey: 'shd_sahamutt_book' }
  ],
  rf: [
    { name: 'Brazal de Chi',      modelKey: 'wpn_sacred_glove' },
    { name: 'Guantelete Sagrado', modelKey: 'wpn_sacred_glove' },
    { name: 'Garra Secundaria',   modelKey: 'wpn_phoenix_claw' },
    { name: 'Sello de Fénix',     modelKey: 'wpn_phoenix_claw' }
  ]
};

// Authentic MU Season 6 Class-Specific Armor Set Progression!
const CLASS_ARMOR_TIERS = {
  dk: [
    { minLv: 1,  prefix: 'Leather',      setId: 'set_leather',      ancient: null },
    { minLv: 8,  prefix: 'Bronze',       setId: 'set_bronze',       ancient: 'Hyperion' },
    { minLv: 16, prefix: 'Scale',        setId: 'set_scale',        ancient: 'Evis' },
    { minLv: 24, prefix: 'Brass',        setId: 'set_brass',        ancient: 'Garuda' },
    { minLv: 32, prefix: 'Plate',        setId: 'set_plate',        ancient: 'Kantata' },
    { minLv: 42, prefix: 'Dragon',       setId: 'set_dragon',       ancient: 'Hyon' },
    { minLv: 50, prefix: 'Black Dragon', setId: 'set_black_dragon', ancient: 'Vicious' },
    { minLv: 56, prefix: 'Great Dragon', setId: 'set_great_dragon', ancient: 'Rave' }
  ],
  dw: [
    { minLv: 1,  prefix: 'Pad',        setId: 'set_pad',        ancient: null },
    { minLv: 12, prefix: 'Bone',       setId: 'set_bone',       ancient: 'Evis' },
    { minLv: 24, prefix: 'Sphinx',     setId: 'set_sphinx',     ancient: 'Heras' },
    { minLv: 38, prefix: 'Legendary',  setId: 'set_legendary',  ancient: 'Anubis' },
    { minLv: 50, prefix: 'Grand Soul', setId: 'set_grand_soul', ancient: 'Enis' }
  ],
  fe: [
    { minLv: 1,  prefix: 'Vine',       setId: 'set_vine',       ancient: null },
    { minLv: 10, prefix: 'Silk',       setId: 'set_silk',       ancient: 'Ceto' },
    { minLv: 20, prefix: 'Wind',       setId: 'set_wind',       ancient: 'Odin' },
    { minLv: 32, prefix: 'Spirit',     setId: 'set_spirit',     ancient: 'Argo' },
    { minLv: 42, prefix: 'Guardian',   setId: 'set_guardian',   ancient: 'Gywen' },
    { minLv: 52, prefix: 'Red Spirit', setId: 'set_red_spirit', ancient: 'Aruan' }
  ],
  mg: [
    { minLv: 1,  prefix: 'Leather',      setId: 'set_leather',      ancient: null },
    { minLv: 14, prefix: 'Scale',        setId: 'set_scale',        ancient: 'Gaion' },
    { minLv: 28, prefix: 'Plate',        setId: 'set_plate',        ancient: 'Muren' },
    { minLv: 40, prefix: 'Storm Crow',   setId: 'set_storm_crow',   ancient: 'Gaion' },
    { minLv: 52, prefix: 'Black Dragon', setId: 'set_black_dragon', ancient: 'Vicious' }
  ],
  dl: [
    { minLv: 1,  prefix: 'Leather',     setId: 'set_leather',     ancient: null },
    { minLv: 14, prefix: 'Bronze',      setId: 'set_bronze',      ancient: 'Agnis' },
    { minLv: 28, prefix: 'Plate',       setId: 'set_plate',       ancient: 'Broy' },
    { minLv: 40, prefix: 'Dark Steel',  setId: 'set_dark_steel',  ancient: 'Agnis' },
    { minLv: 52, prefix: 'Dark Master', setId: 'set_dark_master', ancient: 'Broy' }
  ],
  sum: [
    { minLv: 1,  prefix: 'Vine',     setId: 'set_vine',     ancient: null },
    { minLv: 14, prefix: 'Silk',     setId: 'set_silk',     ancient: 'Semeden' },
    { minLv: 28, prefix: 'Mystery',  setId: 'set_mystery',  ancient: 'Chrono' },
    { minLv: 44, prefix: 'Red Wing', setId: 'set_red_wing', ancient: 'Semeden' }
  ],
  rf: [
    { minLv: 1,  prefix: 'Leather',      setId: 'set_leather',      ancient: null },
    { minLv: 14, prefix: 'Scale',        setId: 'set_scale',        ancient: 'Vega' },
    { minLv: 30, prefix: 'Sacred Fire',  setId: 'set_sacred_fire',  ancient: 'Chamer' },
    { minLv: 46, prefix: 'Phoenix Soul', setId: 'set_phoenix_soul', ancient: 'Vega' }
  ]
};

const EXC_OPTIONS = [
  { id: 'excDmg',  label: 'Tasa de Daño Excelente +10%', stat: 'excRate', val: 10 },
  { id: 'speed',   label: 'Velocidad de Ataque +7%',     stat: 'haste',   val: 7 },
  { id: 'crit',    label: 'Golpe Crítico +6%',           stat: 'crit',    val: 6 },
  { id: 'dmgDec',  label: 'Reducción de Daño +4%',       stat: 'dmgRed',  val: 0.04 },
  { id: 'hpUp',    label: 'Aumenta Vida Máxima +6%',     stat: 'hpPct',   val: 0.06 },
  { id: 'leech',   label: 'Recupera Vida al Golpear +3%', stat: 'leech',  val: 0.03 }
];

const WINGS_BY_CLASS_TIER = {
  1: {
    fe:  { wingKey: 'wing_fairy',  name: 'Wings of Elf (Lv.1)',    color: '#6ee7b7' },
    dw:  { wingKey: 'wing_heaven', name: 'Wings of Heaven (Lv.1)', color: '#60a5fa' },
    sum: { wingKey: 'wing_heaven', name: 'Wings of Heaven (Lv.1)', color: '#e879f9' },
    def: { wingKey: 'wing_satan',  name: 'Wings of Satan (Lv.1)',  color: '#ff6b3b' }
  },
  2: {
    fe:  { wingKey: 'wing_spirit', name: 'Wings of Spirit (Lv.2)', color: '#5eead4' },
    dw:  { wingKey: 'wing_soul',   name: 'Wings of Soul (Lv.2)',   color: '#63b3ff' },
    sum: { wingKey: 'wing_soul',   name: 'Wings of Soul (Lv.2)',   color: '#c084fc' },
    def: { wingKey: 'wing_dragon', name: 'Wings of Dragon (Lv.2)', color: '#ff8a3d' }
  },
  3: {
    fe:  { wingKey: 'wing_illusion', name: 'Wings of Illusion (Lv.3)', color: '#a7f3d0' },
    dw:  { wingKey: 'wing_eternal',  name: 'Wings of Eternal (Lv.3)',  color: '#7dd3fc' },
    sum: { wingKey: 'wing_eternal',  name: 'Wings of Eternal (Lv.3)',  color: '#f0abfc' },
    def: { wingKey: 'wing_storm',    name: 'Wings of Storm (Lv.3)',    color: '#ffae2b' }
  }
};

const WINGS_CATALOG = [
  { tier: 1, name: 'Wings of Satan / Heaven (Lv.1)', rarity: 'uncommon',  iLvl: 35, ap: 16, sp: 16, armor: 22, hp: 70,  moveSpd: 0.10, dmgRed: 0.08, color: '#ff7b3b', desc: 'Alas de Nivel 1 forjadas en la Chaos Machine. Permite VOLAR (+10% Velocidad, -8% Daño Recibido).' },
  { tier: 2, name: 'Wings of Dragon / Soul (Lv.2)',  rarity: 'epic',      iLvl: 65, ap: 36, sp: 36, armor: 48, hp: 160, moveSpd: 0.18, dmgRed: 0.15, color: '#63b3ff', desc: 'Alas de Nivel 2 de Season 6. Vuelo elevado (+18% Velocidad, -15% Daño Recibido y aura luminosa).' },
  { tier: 3, name: 'Wings of Storm / Eternal (Lv.3)',rarity: 'legendary', iLvl: 95, ap: 68, sp: 68, armor: 85, hp: 320, moveSpd: 0.28, dmgRed: 0.24, color: '#ffae2b', desc: '¡Alas Legendarias Nivel 3! Vuelo imperial (+28% Velocidad, -24% Daño Recibido, +12% Excelente).' }
];

// Name-to-visual lookup tables so legacy saved items ALSO display their exact MU 3D models!
const ARMOR_NAME_TO_SET = [
  ['great dragon', 'set_great_dragon'],
  ['black dragon', 'set_black_dragon'],
  ['dragon',       'set_dragon'],
  ['grand soul',   'set_grand_soul'],
  ['legendary',    'set_legendary'],
  ['sphinx',       'set_sphinx'],
  ['bone',         'set_bone'],
  ['pad',          'set_pad'],
  ['red spirit',   'set_red_spirit'],
  ['guardian',     'set_guardian'],
  ['spirit',       'set_spirit'],
  ['wind',         'set_wind'],
  ['silk',         'set_silk'],
  ['vine',         'set_vine'],
  ['storm crow',   'set_storm_crow'],
  ['dark master',  'set_dark_master'],
  ['dark steel',   'set_dark_steel'],
  ['red wing',     'set_red_wing'],
  ['mystery',      'set_mystery'],
  ['phoenix soul', 'set_phoenix_soul'],
  ['sacred fire',  'set_sacred_fire'],
  ['plate',        'set_plate'],
  ['brass',        'set_brass'],
  ['scale',        'set_scale'],
  ['bronze',       'set_bronze'],
  ['leather',      'set_leather']
];

const WEAPON_NAME_MAP = new Map();
for (const list of Object.values(WEAPON_CATALOG)) {
  for (const w of list) WEAPON_NAME_MAP.set(w.name.toLowerCase(), w);
}
const OFFHAND_NAME_MAP = new Map();
for (const list of Object.values(OFFHAND_CATALOG)) {
  for (const o of list) OFFHAND_NAME_MAP.set(o.name.toLowerCase(), o);
}

export function resolveItemVisual(item, classId = 'dk') {
  if (!item) return null;
  const slot = item.slot;
  const lowName = String(item.name || '').toLowerCase();

  if (slot === 'helm' || slot === 'armor' || slot === 'gloves' || slot === 'boots') {
    if (item.setId) return { setId: item.setId };
    for (const [needle, setId] of ARMOR_NAME_TO_SET) {
      if (lowName.includes(needle)) return { setId };
    }
    const tiers = CLASS_ARMOR_TIERS[classId] || CLASS_ARMOR_TIERS.dk;
    const estLv = Math.max(1, item.reqLv || Math.round((item.iLvl || 1) / 1.5));
    let best = tiers[0];
    for (const t of tiers) if (estLv >= t.minLv) best = t;
    return { setId: best.setId };
  }

  if (slot === 'weapon') {
    if (item.modelKey) return { modelKey: item.modelKey, weaponKind: item.weaponKind || 'sword' };
    const exact = WEAPON_NAME_MAP.get(lowName);
    if (exact) return { modelKey: exact.modelKey, weaponKind: exact.kind };
    for (const [k, v] of WEAPON_NAME_MAP.entries()) {
      if (lowName.includes(k)) return { modelKey: v.modelKey, weaponKind: v.kind };
    }
    const list = WEAPON_CATALOG[classId] || WEAPON_CATALOG.dk;
    const estLv = Math.max(1, item.reqLv || Math.round((item.iLvl || 1) / 1.5));
    const idx = Math.min(list.length - 1, Math.floor((estLv / 62) * list.length));
    return { modelKey: list[idx].modelKey, weaponKind: list[idx].kind };
  }

  if (slot === 'offhand') {
    if (item.modelKey) return { modelKey: item.modelKey };
    const exact = OFFHAND_NAME_MAP.get(lowName);
    if (exact) return { modelKey: exact.modelKey };
    for (const [k, v] of OFFHAND_NAME_MAP.entries()) {
      if (lowName.includes(k)) return { modelKey: v.modelKey };
    }
    const list = OFFHAND_CATALOG[classId] || OFFHAND_CATALOG.dk;
    const estLv = Math.max(1, item.reqLv || Math.round((item.iLvl || 1) / 1.5));
    const idx = Math.min(list.length - 1, Math.floor((estLv / 62) * list.length));
    return { modelKey: list[idx].modelKey };
  }

  if (slot === 'wings') {
    if (item.wingKey) return { wingKey: item.wingKey, wingsTier: item.wingsTier || 1 };
    const tier = Math.max(1, Math.min(3, item.wingsTier || 1));
    if (lowName.includes('storm'))    return { wingKey: 'wing_storm',    wingsTier: 3 };
    if (lowName.includes('eternal'))  return { wingKey: 'wing_eternal',  wingsTier: 3 };
    if (lowName.includes('illusion')) return { wingKey: 'wing_illusion', wingsTier: 3 };
    if (lowName.includes('dragon'))   return { wingKey: 'wing_dragon',   wingsTier: 2 };
    if (lowName.includes('soul'))     return { wingKey: 'wing_soul',     wingsTier: 2 };
    if (lowName.includes('spirit'))   return { wingKey: 'wing_spirit',   wingsTier: 2 };
    if (lowName.includes('fairy') || lowName.includes('elf')) return { wingKey: 'wing_fairy', wingsTier: 1 };
    if (lowName.includes('heaven'))   return { wingKey: 'wing_heaven',   wingsTier: 1 };
    if (lowName.includes('satan'))    return { wingKey: 'wing_satan',    wingsTier: 1 };
    const byT = WINGS_BY_CLASS_TIER[tier] || WINGS_BY_CLASS_TIER[1];
    const picked = byT[classId] || byT.def;
    return { wingKey: picked.wingKey, wingsTier: tier };
  }

  return null;
}

export function getEquipmentVisuals(equipment, classId = 'dk') {
  const eq = equipment || {};
  const baseSet = `base_${classId}`;
  const helmVis   = resolveItemVisual(eq.helm, classId);
  const armorVis  = resolveItemVisual(eq.armor, classId);
  const glovesVis = resolveItemVisual(eq.gloves, classId);
  const bootsVis  = resolveItemVisual(eq.boots, classId);
  const wpnVis    = resolveItemVisual(eq.weapon, classId);
  const offVis    = resolveItemVisual(eq.offhand, classId);
  const wingVis   = resolveItemVisual(eq.wings, classId);

  return {
    classId,
    baseSet,
    helmSet:     helmVis?.setId   || baseSet,
    armorSet:    armorVis?.setId  || baseSet,
    glovesSet:   glovesVis?.setId || baseSet,
    bootsSet:    bootsVis?.setId  || baseSet,
    helmPlus:    eq.helm?.plus    || 0,
    armorPlus:   eq.armor?.plus   || 0,
    glovesPlus:  eq.gloves?.plus  || 0,
    bootsPlus:   eq.boots?.plus   || 0,
    helmRarity:   eq.helm?.rarity   || 'common',
    armorRarity:  eq.armor?.rarity  || 'common',
    glovesRarity: eq.gloves?.rarity || 'common',
    bootsRarity:  eq.boots?.rarity  || 'common',
    weaponKey:   wpnVis?.modelKey || null,
    weaponKind:  wpnVis?.weaponKind || 'unarmed',
    weaponPlus:  eq.weapon?.plus  || 0,
    weaponRarity: eq.weapon?.rarity || 'common',
    weaponColor: eq.weapon ? (RARITIES[eq.weapon.rarity]?.color || '#f8fafc') : '#f8fafc',
    offhandKey:  offVis?.modelKey || null,
    offhandPlus: eq.offhand?.plus || 0,
    offhandRarity: eq.offhand?.rarity || 'common',
    wingKey:     wingVis?.wingKey || null,
    wingsTier:   wingVis?.wingsTier || 0,
    wingColor:   eq.wings?.wingColor || null
  };
}

let nextItemUid = 1000;

export function makeItemUid() {
  return 'itm_' + Date.now().toString(36) + '_' + (++nextItemUid).toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

export function createWingsItem(tier = 1, classId = 'dk') {
  const t = Math.max(1, Math.min(3, tier));
  const w = WINGS_CATALOG[t - 1];
  const clsWing = (WINGS_BY_CLASS_TIER[t] && (WINGS_BY_CLASS_TIER[t][classId] || WINGS_BY_CLASS_TIER[t].def)) || { wingKey: 'wing_dragon', name: w.name, color: w.color };
  return {
    uid: makeItemUid(),
    name: clsWing.name,
    slot: 'wings',
    rarity: w.rarity,
    reqLv: t === 1 ? 15 : t === 2 ? 35 : 55,
    iLvl: w.iLvl,
    plus: t === 3 ? 9 : t === 2 ? 6 : 0,
    luck: t >= 2,
    addOpt: t * 4,
    bind: t >= 2 ? 'BoP' : 'BoE',
    wingsTier: t,
    wingKey: clsWing.wingKey,
    wingColor: clsWing.color,
    stats: { ap: w.ap, sp: w.sp, armor: w.armor, hp: w.hp, crit: t * 3, haste: t * 3, moveSpd: w.moveSpd, dmgRed: w.dmgRed, excRate: t === 3 ? 12 : t * 3 },
    excOptions: t === 3 ? [EXC_OPTIONS[0], EXC_OPTIONS[3], EXC_OPTIONS[4]] : t === 2 ? [EXC_OPTIONS[3], EXC_OPTIONS[4]] : [],
    flavor: w.desc,
    value: t === 1 ? 2500 : t === 2 ? 12000 : 45000
  };
}

export function generateItem({ level = 1, classId = 'dk', slot = null, rarity = null, forcedName = null, forcedSetId = null, forcedModelKey = null, bind = null, plus = 0 } = {}) {
  const slotKeys = ['weapon', 'offhand', 'helm', 'armor', 'gloves', 'boots', 'ring'];
  const chosenSlot = slot || slotKeys[Math.floor(Math.random() * slotKeys.length)];

  let chosenRarity = rarity;
  if (!chosenRarity) {
    const r = Math.random();
    if (r < 0.03) chosenRarity = 'legendary';
    else if (r < 0.13) chosenRarity = 'epic';
    else if (r < 0.36) chosenRarity = 'rare';
    else if (r < 0.72) chosenRarity = 'uncommon';
    else chosenRarity = 'common';
  }

  const rar = RARITIES[chosenRarity];
  const lv = Math.max(1, Math.min(60, Math.round(level)));
  const iLvl = Math.round(lv * 1.45 * rar.mult);

  let name = forcedName;
  let ancientSet = null;
  let setId = forcedSetId || null;
  let modelKey = forcedModelKey || null;
  let weaponKind = null;

  if (chosenSlot === 'weapon') {
    const list = WEAPON_CATALOG[classId] || WEAPON_CATALOG.dk;
    const idx = Math.min(list.length - 1, Math.floor((lv / 62) * list.length) + (chosenRarity === 'legendary' ? 1 : 0));
    const entry = list[Math.min(list.length - 1, idx)];
    if (!name) name = entry.name;
    if (!modelKey) modelKey = entry.modelKey;
    weaponKind = entry.kind;
  } else if (chosenSlot === 'offhand') {
    const list = OFFHAND_CATALOG[classId] || OFFHAND_CATALOG.dk;
    const idx = Math.min(list.length - 1, Math.floor((lv / 62) * list.length));
    const entry = list[idx];
    if (!name) name = entry.name;
    if (!modelKey) modelKey = entry.modelKey;
  } else if (chosenSlot === 'ring') {
    const rings = ['Ring of Ice', 'Ring of Poison', 'Ring of Fire', 'Ring of Wind', 'Ring of Magic', 'Pendant of Lighting', 'Anillo de Kundun'];
    if (!name) name = rings[Math.min(rings.length - 1, Math.floor((lv / 62) * rings.length))];
  } else {
    const tiers = CLASS_ARMOR_TIERS[classId] || CLASS_ARMOR_TIERS.dk;
    let tier = tiers[0];
    for (const t of tiers) if (lv >= t.minLv) tier = t;
    if (forcedSetId) {
      const match = tiers.find(t => t.setId === forcedSetId);
      if (match) tier = match;
    }
    setId = setId || tier.setId;
    const pieceName = SLOTS[chosenSlot].name;
    if (!name) {
      if (chosenRarity === 'epic' || chosenRarity === 'legendary') {
        ancientSet = tier.ancient || 'Hyon';
        name = `${ancientSet}'s ${pieceName} (${tier.prefix})`;
      } else {
        name = `${pieceName} ${tier.prefix}`;
      }
    }
  }

  const baseScale = (4 + lv * 1.15) * rar.mult;
  const stats = { ap: 0, sp: 0, armor: 0, hp: 0, crit: 0, haste: 0 };

  if (chosenSlot === 'weapon') {
    stats.ap = Math.round(baseScale * 1.65);
    stats.sp = Math.round(baseScale * 1.65);
    stats.crit = Math.round(1 + rar.mult * 2.5);
  } else if (chosenSlot === 'offhand') {
    stats.ap = Math.round(baseScale * 0.7);
    stats.sp = Math.round(baseScale * 0.85);
    stats.armor = Math.round(baseScale * 1.25);
    stats.hp = Math.round(baseScale * 2.2);
  } else if (chosenSlot === 'ring') {
    stats.ap = Math.round(baseScale * 0.65);
    stats.sp = Math.round(baseScale * 0.65);
    stats.crit = Math.round(2 + rar.mult * 2.4);
    stats.haste = Math.round(2 + rar.mult * 2.2);
    stats.hp = Math.round(baseScale * 1.5);
  } else {
    stats.armor = Math.round(baseScale * 1.35);
    stats.hp = Math.round(baseScale * 3.1);
    stats.haste = Math.round(rar.mult * 1.5);
  }

  const excOptions = [];
  const pool = [...EXC_OPTIONS];
  for (let i = 0; i < rar.excCount && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    excOptions.push(pool.splice(idx, 1)[0]);
  }

  const itemBind = bind || (chosenRarity === 'epic' || chosenRarity === 'legendary' ? 'BoP' : 'BoE');
  const luck = Math.random() < (0.35 + rar.excCount * 0.15);

  return {
    uid: makeItemUid(),
    name,
    slot: chosenSlot,
    rarity: chosenRarity,
    reqLv: Math.max(1, lv - 2),
    iLvl,
    plus,
    luck,
    addOpt: chosenRarity === 'legendary' ? 12 : chosenRarity === 'epic' ? 8 : 0,
    ancientSet,
    setId,
    modelKey,
    weaponKind,
    bind: itemBind,
    stats,
    excOptions,
    value: Math.round((85 + lv * 38) * rar.priceMult)
  };
}

export const HARMONY_OPTIONS = {
  weapon: [
    { id: 'sd_bypass', label: 'Harmony: Ignorar SD Enemigo +15%', stat: 'sdBypass', val: 0.15 },
    { id: 'crit_dmg',  label: 'Harmony: Daño Crítico +18%',       stat: 'critDmg',  val: 0.18 },
    { id: 'skill_pwr', label: 'Harmony: Poder de Habilidad +10%', stat: 'skillDmg', val: 0.10 },
    { id: 'exc_harm',  label: 'Harmony: Tasa Excelente +8%',      stat: 'excRate',  val: 8 }
  ],
  armor: [
    { id: 'dd_harm',   label: 'Harmony: Reducción de Daño +6%',   stat: 'dmgRed',   val: 0.06 },
    { id: 'sd_ratio',  label: 'Harmony: Escudo SD Máximo +140',   stat: 'sdMax',    val: 140 },
    { id: 'sd_regen',  label: 'Harmony: Regeneración SD +6%/s',   stat: 'sdRegen',  val: 0.06 },
    { id: 'pvp_def',   label: 'Harmony: Defensa & Evasión +5%',   stat: 'dodge',    val: 5 }
  ]
};

export function rollHarmonyOption(item) {
  const pool = item?.slot === 'weapon' ? HARMONY_OPTIONS.weapon : HARMONY_OPTIONS.armor;
  const curId = item?.harmonyOpt?.id;
  const filtered = pool.filter(o => o.id !== curId);
  const src = filtered.length ? filtered : pool;
  return { ...src[Math.floor(Math.random() * src.length)] };
}

const SET_LABELS = {
  set_leather: 'Leather', set_bronze: 'Bronze', set_scale: 'Scale', set_brass: 'Brass',
  set_plate: 'Plate', set_dragon: 'Dragon', set_black_dragon: 'Black Dragon', set_great_dragon: 'Great Dragon',
  set_pad: 'Pad', set_bone: 'Bone', set_sphinx: 'Sphinx', set_legendary: 'Legendary', set_grand_soul: 'Grand Soul',
  set_vine: 'Vine', set_silk: 'Silk', set_wind: 'Wind', set_spirit: 'Spirit', set_guardian: 'Guardian', set_red_spirit: 'Red Spirit',
  set_storm_crow: 'Storm Crow', set_dark_steel: 'Dark Steel', set_dark_master: 'Dark Master',
  set_mystery: 'Mystery', set_red_wing: 'Red Wing', set_sacred_fire: 'Sacred Fire', set_phoenix_soul: 'Phoenix Soul'
};

export function getArmorSetBonuses(equipment) {
  const armorSlots = ['helm', 'armor', 'gloves', 'boots'];
  const counts = {};
  const minPlusBySet = {};
  for (const sl of armorSlots) {
    const itm = equipment?.[sl];
    if (!itm) continue;
    const vis = resolveItemVisual(itm);
    const sid = itm.setId || vis?.setId;
    if (!sid || sid.startsWith('base_')) continue;
    counts[sid] = (counts[sid] || 0) + 1;
    const pl = itm.plus || 0;
    minPlusBySet[sid] = minPlusBySet[sid] === undefined ? pl : Math.min(minPlusBySet[sid], pl);
  }
  const bonuses = { armorPct: 0, hpPct: 0, sdPct: 0, dmgMult: 1.0, labels: [] };
  for (const [sid, cnt] of Object.entries(counts)) {
    const nice = SET_LABELS[sid] || sid.replace(/^set_/, '').replace(/_/g, ' ');
    if (cnt >= 2) {
      bonuses.armorPct += 0.08;
      bonuses.sdPct += 0.08;
      bonuses.labels.push(`Set ${nice} (${cnt}/4): +8% DEF, +8% SD`);
    }
    if (cnt >= 4) {
      bonuses.armorPct += 0.12;
      bonuses.hpPct += 0.10;
      bonuses.sdPct += 0.12;
      const mp = minPlusBySet[sid] || 0;
      if (mp >= 13) {
        bonuses.dmgMult *= 1.15;
        bonuses.armorPct += 0.12;
        bonuses.labels.push(`★ Set ${nice} Completo +13: +15% Daño, +12% DEF, +10% HP`);
      } else if (mp >= 9) {
        bonuses.dmgMult *= 1.08;
        bonuses.armorPct += 0.08;
        bonuses.labels.push(`✦ Set ${nice} Completo +9: +8% Daño, +8% DEF, +10% HP`);
      } else {
        bonuses.labels.push(`✦ Set ${nice} Completo (4/4): +12% DEF, +10% HP, +12% SD`);
      }
    }
  }
  return bonuses;
}

export function getItemEffectiveStats(item) {
  if (!item) return { ap: 0, sp: 0, armor: 0, hp: 0, crit: 0, haste: 0, excRate: 0, dmgRed: 0, hpPct: 0, leech: 0, moveSpd: 0, sdMax: 0, sdRegen: 0, sdBypass: 0, critDmg: 0, skillDmg: 0, dodge: 0 };
  const st = item.stats || {};
  const plusMult = 1 + (item.plus || 0) * 0.085 + (item.plus >= 10 ? (item.plus - 9) * 0.04 : 0);
  const addBonus = item.addOpt || 0;
  const out = {
    ap: Math.round((st.ap || 0) * plusMult + (item.slot === 'weapon' ? addBonus : 0)),
    sp: Math.round((st.sp || 0) * plusMult + (item.slot === 'weapon' ? addBonus : 0)),
    armor: Math.round((st.armor || 0) * plusMult + (item.slot !== 'weapon' ? addBonus : 0)),
    hp: Math.round((st.hp || 0) * plusMult),
    crit: (st.crit || 0) + (item.luck ? 3 : 0),
    haste: st.haste || 0,
    excRate: st.excRate || 0,
    dmgRed: st.dmgRed || 0,
    hpPct: 0,
    leech: 0,
    moveSpd: st.moveSpd || 0,
    sdMax: 0,
    sdRegen: 0,
    sdBypass: 0,
    critDmg: 0,
    skillDmg: 0,
    dodge: 0
  };
  for (const opt of (item.excOptions || [])) {
    out[opt.stat] = (out[opt.stat] || 0) + opt.val;
  }
  if (item.harmonyOpt && item.harmonyOpt.stat) {
    out[item.harmonyOpt.stat] = (out[item.harmonyOpt.stat] || 0) + (item.harmonyOpt.val || 0);
  }
  return out;
}

export const BOX_CATALOG = [
  { tier: 1, name: 'Box of Kundun +1', rarity: 'uncommon',  iLvl: 15, value: 350,  color: '#facc15', desc: 'Cofre sellado de Lorencia. Ábrelo en tu Mochila para obtener equipo Poco Común/Excelente (+2..+4), Zen y posible Joya.' },
  { tier: 2, name: 'Box of Kundun +2', rarity: 'rare',      iLvl: 30, value: 850,  color: '#fbbf24', desc: 'Cofre sellado de Noria/Devias. Contiene equipo Excelente (+3..+6), abundante Zen y alta probabilidad de Joya.' },
  { tier: 3, name: 'Box of Kundun +3', rarity: 'rare',      iLvl: 48, value: 1800, color: '#f59e0b', desc: 'Cofre imperial de Kundun. Garantiza equipo Excelente o Ancient (+5..+7) y alta probabilidad de Joya.' },
  { tier: 4, name: 'Box of Kundun +4', rarity: 'epic',      iLvl: 68, value: 4200, color: '#c084fc', desc: 'Reliquia oscura de Kalima. Otorga equipo Ancient/Legendario (+6..+9), Joya garantizada y chance de Alas Lv.1.' },
  { tier: 5, name: 'Box of Kundun +5', rarity: 'legendary', iLvl: 92, value: 9500, color: '#ff8c1a', desc: '¡Tesoro Supremo de Kundun! Equipo Legendario/Ancient (+7..+11), Joyas dobles incl. Harmony y chance de Alas Lv.2.' }
];

export function createKundunBox(tier = 1) {
  const t = Math.max(1, Math.min(5, Math.round(Number(tier) || 1)));
  const def = BOX_CATALOG[t - 1];
  return {
    uid: makeItemUid(),
    name: def.name,
    slot: 'box',
    isBox: true,
    boxTier: t,
    rarity: def.rarity,
    reqLv: 1,
    iLvl: def.iLvl,
    plus: 0,
    luck: false,
    addOpt: 0,
    bind: 'BoP',
    stats: {},
    excOptions: [],
    flavor: def.desc,
    value: def.value
  };
}

export function rollKundunBoxReward(box, classId = 'dk', playerLevel = 1) {
  const t = Math.max(1, Math.min(5, Math.round(Number(box?.boxTier) || 1)));
  const tierBaseLv = [6, 18, 32, 45, 56][t - 1];
  const dropLv = Math.min(60, Math.max(Math.round(playerLevel || 1), tierBaseLv));
  const equipSlots = ['weapon', 'offhand', 'helm', 'armor', 'gloves', 'boots', 'ring'];
  const randSlot = equipSlots[Math.floor(Math.random() * equipSlots.length)];

  let item;
  const wingRoll = (t === 5 && Math.random() < 0.20) || (t === 4 && Math.random() < 0.12);
  if (wingRoll) {
    item = createWingsItem(t === 5 ? 2 : 1, classId);
  } else {
    let rarity = 'rare';
    let plus = 3;
    if (t === 1) {
      rarity = Math.random() < 0.35 ? 'rare' : 'uncommon';
      plus = 2 + Math.floor(Math.random() * 3); // +2..+4
    } else if (t === 2) {
      rarity = 'rare';
      plus = 3 + Math.floor(Math.random() * 4); // +3..+6
    } else if (t === 3) {
      rarity = Math.random() < 0.35 ? 'epic' : 'rare';
      plus = 5 + Math.floor(Math.random() * 3); // +5..+7
    } else if (t === 4) {
      rarity = Math.random() < 0.20 ? 'legendary' : 'epic';
      plus = 6 + Math.floor(Math.random() * 4); // +6..+9
    } else {
      rarity = Math.random() < 0.55 ? 'legendary' : 'epic';
      plus = 7 + Math.floor(Math.random() * 5); // +7..+11
    }
    item = generateItem({ level: dropLv, classId, slot: randSlot, rarity, plus, bind: 'BoE' });
  }

  const zen = Math.round((250 + t * 260) * (0.85 + Math.random() * 0.35));
  const jewelChance = t >= 4 ? 1.0 : t === 3 ? 0.78 : t === 2 ? 0.62 : 0.45;
  let jewel = null;
  let jewelQty = 0;
  if (Math.random() < jewelChance) {
    const pool = t === 5
      ? ['bless', 'soul', 'chaos', 'harmony', 'life']
      : ['bless', 'soul', 'chaos', 'life'];
    jewel = pool[Math.floor(Math.random() * pool.length)];
    jewelQty = t === 5 ? 2 : 1;
  }

  return { item, zen, jewel, jewelQty };
}

export function getSlotLabel(item) {
  if (!item) return 'Objeto';
  if (item.isBox || item.slot === 'box') return 'Caja de Botín';
  return SLOTS[item.slot]?.name || item.slot || 'Objeto';
}

export function getItemDisplayName(item) {
  if (!item) return '';
  if (item.isBox || item.slot === 'box') return item.name;
  const prefix = item.rarity === 'rare' ? 'Excellent ' : item.rarity === 'epic' && !item.ancientSet ? 'Ancient ' : '';
  const plusStr = item.plus > 0 ? ` +${item.plus}` : '';
  return `${prefix}${item.name}${plusStr}`;
}

export const CHAOS_RECIPES = [
  {
    id: 'wings1',
    name: 'Forjar Alas Nivel 1 (Satan / Heaven / Elf)',
    desc: 'Combina energía del Caos para crear tus primeras Alas de MU Season 6 (+10% Velocidad, -8% Daño, Vuelo).',
    cost: { chaos: 1, bless: 1, zen: 600 },
    chance: 90,
    make: (classId) => createWingsItem(1, classId)
  },
  {
    id: 'wings2',
    name: 'Forjar Alas Nivel 2 (Dragon / Soul / Spirit)',
    desc: 'Evoluciona tus alas al poder épico de Season 6 (+18% Velocidad, -15% Daño Recibido, Vuelo).',
    cost: { chaos: 2, soul: 2, bless: 2, zen: 2500 },
    chance: 82,
    make: (classId) => createWingsItem(2, classId)
  },
  {
    id: 'wings3',
    name: 'Forjar Alas Legendarias Nivel 3 (Storm / Eternal / Illusion)',
    desc: 'La joya de la corona de MU Season 6. Poder Legendario para Raids de Kalima y Selupan.',
    cost: { chaos: 4, soul: 3, bless: 3, harmony: 1, zen: 8000 },
    chance: 75,
    make: (classId) => createWingsItem(3, classId)
  },
  {
    id: 'archangel',
    name: 'Forjar Arma del Arcángel (Legendaria +9)',
    desc: 'Reliquia legendaria de Blood Castle imbuida en la Chaos Machine.',
    cost: { chaos: 3, bless: 3, soul: 2, harmony: 1, zen: 6500 },
    chance: 80,
    make: (classId) => generateItem({ level: 60, classId, slot: 'weapon', rarity: 'legendary', plus: 9, bind: 'BoP' })
  },
  {
    id: 'fruit_stats',
    name: 'Forjar Fruta del Caos (+5 Puntos de Atributo MU)',
    desc: 'Fruta mística de Noria: otorga +5 Puntos de Atributo permanentes para STR/AGI/VIT/ENE/CMD.',
    cost: { chaos: 1, life: 1, zen: 900 },
    chance: 92,
    special: 'stat_points',
    amount: 5
  }
];

export const SHOP_CATALOG = [
  { id: 'pot_hp_5',  name: 'Pack x5 Pociones de Vida [Q]',   icon: 'heart',   color: '#f87171', cost: 180,  desc: 'Restaura 42% de tu HP al instante.', kind: 'hpPots', qty: 5 },
  { id: 'pot_mp_5',  name: 'Pack x5 Pociones de Maná [E]',   icon: 'orb',     color: '#60a5fa', cost: 160,  desc: 'Restaura 55% de tu Maná/Energía.', kind: 'mpPots', qty: 5 },
  { id: 'pot_sd_5',  name: 'Pack x5 Pociones de Escudo SD [R]', icon: 'shield', color: '#facc15', cost: 260, desc: 'Restaura 60% de tu Barra SD (Escudo de Combate y PvP).', kind: 'sdPots', qty: 5 },
  { id: 'flask_war', name: 'Frasco de Furia de Lorencia (WoW)', icon: 'fire', color: '#fb923c', cost: 450,  desc: 'Elixir de Banda (300s): +16% Daño Total y +15% Vida Máxima.', kind: 'buff', buff: { id: 'flask_war', name: 'Frasco de Furia', dur: 300, dmgMult: 1.16, hpMult: 1.15 } },
  { id: 'flask_def', name: 'Frasco de Titán de Kalima (WoW)', icon: 'barrier', color: '#38bdf8', cost: 450, desc: 'Elixir Defensivo (300s): +25% Armadura y -12% Daño Recibido.', kind: 'buff', buff: { id: 'flask_def', name: 'Frasco de Titán', dur: 300, armorMult: 1.25, dmgTakenMult: 0.88 } },
  { id: 'box_k1',    name: 'Box of Kundun +1 (Mercader)',    icon: 'box',     color: '#fde047', cost: 1100, desc: 'Cofre sellado abrible en tu Mochila [B].', kind: 'box', tier: 1 }
];

export const REP_REWARDS = [
  { id: 'rep_lor_1', repId: 'lorencia', reqTier: 'Amistoso',  reqPts: 300,  cost: 650,  name: 'Box of Kundun +2 (Guardia)', desc: 'Cofre sellado Excelente de Lorencia.', kind: 'box', tier: 2 },
  { id: 'rep_lor_2', repId: 'lorencia', reqTier: 'Honorable', reqPts: 900,  cost: 1600, name: 'Anillo Real de Lorencia (Épico +7)', desc: 'Anillo BoP de la Guardia con opciones Excelentes.', kind: 'item', slot: 'ring', rarity: 'epic', plus: 7, level: 24 },
  { id: 'rep_elb_1', repId: 'elbeland', reqTier: 'Amistoso',  reqPts: 300,  cost: 800,  name: 'Grimorio de Joyas de Elbeland', desc: 'Recibe 2x Bless, 2x Soul y 1x Harmony.', kind: 'jewels', jewels: { bless: 2, soul: 2, harmony: 1 } },
  { id: 'rep_elb_2', repId: 'elbeland', reqTier: 'Honorable', reqPts: 900,  cost: 1900, name: 'Yelmo Crepuscular de Elbeland (Épico +8)', desc: 'Yelmo BoP imbuido con magia de invocación.', kind: 'item', slot: 'helm', rarity: 'epic', plus: 8, level: 28 },
  { id: 'rep_nor_1', repId: 'noria',    reqTier: 'Amistoso',  reqPts: 300,  cost: 900,  name: 'Cofre de Joyas del Cónclave', desc: 'Recibe 2x Bless, 2x Soul y 2x Chaos.', kind: 'jewels', jewels: { bless: 2, soul: 2, chaos: 2 } },
  { id: 'rep_nor_2', repId: 'noria',    reqTier: 'Venerado',  reqPts: 2000, cost: 3400, name: 'Alas Nivel 2 del Cónclave', desc: 'Alas épicas Lv.2 forjadas para tu clase.', kind: 'wings', tier: 2 },
  { id: 'rep_dev_1', repId: 'devias',   reqTier: 'Honorable', reqPts: 900,  cost: 2200, name: 'Box of Kundun +3 (Centinela)', desc: 'Cofre Excelente/Ancient de Devias.', kind: 'box', tier: 3 },
  { id: 'rep_dev_2', repId: 'devias',   reqTier: 'Exaltado',  reqPts: 3800, cost: 5200, name: 'Pechera Ancient de Devias (+9)', desc: 'Armadura Ancient +9 para tu clase.', kind: 'item', slot: 'armor', rarity: 'epic', plus: 9, level: 48 },
  { id: 'rep_atl_1', repId: 'atlans',   reqTier: 'Amistoso',  reqPts: 300,  cost: 1800, name: 'Perla de Joyas de Atlans', desc: 'Recibe 3x Soul, 2x Chaos y 1x Harmony.', kind: 'jewels', jewels: { soul: 3, chaos: 2, harmony: 1 } },
  { id: 'rep_atl_2', repId: 'atlans',   reqTier: 'Honorable', reqPts: 900,  cost: 3400, name: 'Escudo / Reliquia de Atlans (Épico +9)', desc: 'Mano izquierda BoP templada en coral abisal.', kind: 'item', slot: 'offhand', rarity: 'epic', plus: 9, level: 44 },
  { id: 'rep_tar_1', repId: 'tarkan',   reqTier: 'Honorable', reqPts: 900,  cost: 3600, name: 'Box of Kundun +4 (Nómada)', desc: 'Cofre de reliquias de las arenas de Tarkan.', kind: 'box', tier: 4 },
  { id: 'rep_tar_2', repId: 'tarkan',   reqTier: 'Venerado',  reqPts: 2000, cost: 5800, name: 'Botas Volcánicas de Tarkan (Legendarias +9)', desc: 'Botas Legendarias con velocidad y resistencia.', kind: 'item', slot: 'boots', rarity: 'legendary', plus: 9, level: 54 },
  { id: 'rep_arc_1', repId: 'archangel',reqTier: 'Honorable', reqPts: 900,  cost: 3200, name: 'Box of Kundun +4 (Arcángel)', desc: 'Reliquia oscura Ancient/Legendaria.', kind: 'box', tier: 4 },
  { id: 'rep_arc_2', repId: 'archangel',reqTier: 'Exaltado',  reqPts: 3800, cost: 8500, name: 'Box of Kundun +5 (Suprema)', desc: 'El tesoro supremo del continente de MU.', kind: 'box', tier: 5 },
  { id: 'rep_pvp_1', repId: 'pvp',      reqTier: 'Amistoso',  reqPts: 300,  cost: 1200, name: 'Pack x3 Jewel of Harmony (PvP)', desc: 'Imbuye opciones amarillas de PvP en la Chaos Machine.', kind: 'jewels', jewels: { harmony: 3 } },
  { id: 'rep_pvp_2', repId: 'pvp',      reqTier: 'Venerado',  reqPts: 2000, cost: 4800, name: 'Arma de Gladiador de Loren (Legendaria +9)', desc: 'Arma Legendaria BoP forjada en el Valle de Loren.', kind: 'item', slot: 'weapon', rarity: 'legendary', plus: 9, level: 55 }
];

export const ACHIEVEMENTS = [
  { id: 'first_blood',    name: 'Bautismo de Acero',           desc: 'Derrota tu primer monstruo en el Continente de MU.',          title: 'Explorador de Lorencia', rewardZen: 300,  rewardJewels: { bless: 1 }, check: s => (s.records?.kills || 0) >= 1 },
  { id: 'lore_seeker',    name: 'Cronista del Continente',     desc: 'Desbloquea 8 capítulos del Códice de Lore de MU [J].',        title: 'Cronista de MU',         rewardZen: 900,  rewardJewels: { bless: 2, soul: 1 }, check: s => Object.keys(s.discoveredLore || {}).length >= 8 },
  { id: 'lore_master',    name: 'Sabio de los 13 Reinos',      desc: 'Desbloquea 18 o más capítulos del Códice de Lore [J].',       title: 'Sabio del Continente',   rewardZen: 3500, rewardJewels: { chaos: 2, harmony: 2 }, check: s => Object.keys(s.discoveredLore || {}).length >= 18 },
  { id: 'world_traveler', name: 'Viajero de los 13 Reinos',    desc: 'Visita al menos 8 regiones diferentes del Continente de MU.', title: 'Trotamundos de MU',      rewardZen: 2200, rewardJewels: { bless: 2, chaos: 2 }, check: s => Object.keys(s.visitedZones || {}).length >= 8 },
  { id: 'combo_master',   name: 'Maestro del Combo MU',        desc: 'Ejecuta 3 Combos de 3 habilidades en combate.',               title: 'Maestro del Combo',      rewardZen: 600,  rewardJewels: { soul: 1 },  check: s => (s.records?.combos || 0) >= 3 },
  { id: 'interrupter',    name: 'Silenciador de Bandas',       desc: 'Interrumpe un hechizo de Jefe o Élite.',                      title: 'Rompehechizos',          rewardZen: 500,  rewardJewels: { chaos: 1 }, check: s => (s.records?.interrupts || 0) >= 1 },
  { id: 'box_opener',     name: 'Cazador de Kundun',           desc: 'Abre 3 Cajas de Kundun en tu Mochila [B].',                   title: 'Buscador de Tesoros',    rewardZen: 700,  rewardJewels: { bless: 2 }, check: s => (s.records?.boxesOpened || 0) >= 3 },
  { id: 'golden_hunter',  name: 'Cazador de Dragones Dorados', desc: 'Derrota un monstruo de Invasión Dorada.',                     title: 'Cazador Dorado',         rewardZen: 1500, rewardJewels: { chaos: 2, harmony: 1 }, check: s => (s.records?.goldenKills || 0) >= 1 },
  { id: 'forger_9',       name: 'Brillo de Lorencia +9',       desc: 'Equipa o forja un objeto hasta +9 o superior.',               title: 'Herrero del Caos',       rewardZen: 1000, rewardJewels: { soul: 2 },  check: s => (s.records?.maxPlus || 0) >= 9 },
  { id: 'wing_bearer',    name: 'Señor de los Cielos',         desc: 'Equipa unas Alas de MU Season 6.',                            title: 'Alado de Season 6',      rewardZen: 1200, rewardJewels: { life: 2 },  check: s => !!s.equipment?.wings },
  { id: 'gorgon_slayer',  name: 'Conquistador de Dungeon',     desc: 'Derrota a Gorgon en las Catacumbas de Dungeon.',              title: 'Cazador de Gorgon',      rewardZen: 1800, rewardJewels: { bless: 2, soul: 2 }, check: s => (s.records?.bossIds?.gorgon_boss || 0) >= 1 },
  { id: 'balrog_slayer',  name: 'Señor de la Torre Perdida',   desc: 'Derrota a Balrog en la Torre Perdida (Lost Tower).',          title: 'Vencedor de Balrog',     rewardZen: 2600, rewardJewels: { chaos: 2, soul: 2 }, check: s => (s.records?.bossIds?.balrog_boss || 0) >= 1 },
  { id: 'hydra_slayer',   name: 'Domador de Atlans',           desc: 'Derrota a la Hidra de las Profundidades en Atlans.',          title: 'Domador de la Hidra',    rewardZen: 3200, rewardJewels: { harmony: 2, soul: 2 }, check: s => (s.records?.bossIds?.hydra_boss || 0) >= 1 },
  { id: 'zaikan_slayer',  name: 'Conquistador de Tarkan',      desc: 'Derrota a Zaikan en el Desierto Maldito de Tarkan.',          title: 'Señor de las Dunas',     rewardZen: 3800, rewardJewels: { chaos: 2, harmony: 2 }, check: s => (s.records?.bossIds?.zaikan_boss || 0) >= 1 },
  { id: 'phoenix_slayer', name: 'Alas de Ícaro',               desc: 'Derrota al Fénix de la Oscuridad en los Cielos de Ícaro.',    title: 'Heraldo de Ícaro',       rewardZen: 4800, rewardJewels: { harmony: 3, chaos: 2 }, check: s => (s.records?.bossIds?.phoenix_boss || 0) >= 1 },
  { id: 'bc_hero',        name: 'Campeón de Blood Castle',     desc: 'Derrota al Guardián del Puente en Blood Castle.',             title: 'Campeón del Arcángel',   rewardZen: 2000, rewardJewels: { bless: 2, soul: 2 }, check: s => (s.records?.bossIds?.bc_boss || 0) >= 1 },
  { id: 'kundun_slayer',  name: 'Azote de Kalima',             desc: 'Derrota al Lord of Kundun en el Santuario de Kalima.',        title: 'Asesino de Kundun',      rewardZen: 4500, rewardJewels: { harmony: 2, chaos: 2 }, check: s => (s.records?.bossIds?.kundun_boss || 0) >= 1 },
  { id: 'selupan_lord',   name: 'Leyenda de LaCleon',          desc: 'Derrota a Selupan en las Ruinas de Kanturu.',                 title: 'Leyenda Master S6',      rewardZen: 6500, rewardJewels: { harmony: 3, chaos: 3 }, check: s => (s.records?.bossIds?.selupan_boss || 0) >= 1 },
  { id: 'pvp_gladiator',  name: 'Gladiador de Loren',          desc: 'Consigue 3 victorias o bajas PvP en el Valle de Loren.',      title: 'Señor de la Guerra',     rewardZen: 2500, rewardJewels: { harmony: 2 }, check: s => (s.pvpKills || 0) >= 3 },
  { id: 'max_level',      name: 'Héroe Sin Resets',            desc: 'Alcanza el Nivel 60 y desbloquea el Master Tree S6.',         title: 'Gran Maestro Eterno',    rewardZen: 5000, rewardJewels: { bless: 3, soul: 3, harmony: 2 }, check: s => (s.level || 1) >= 60 }
];

export function generateAuctionListings(playerLevel, classId) {
  const sellers = ['ArthasDK', 'SylvanasElf', 'KundunSlayer', 'LorenciaBank', 'GoblinTrade', 'ThrallRF', 'JainaDW', 'ElbelandSUM', 'LordEmperor'];
  const items = [];
  const slots = ['weapon', 'offhand', 'helm', 'armor', 'gloves', 'boots', 'ring'];
  const rarities = ['uncommon', 'uncommon', 'rare', 'rare', 'rare', 'epic', 'epic', 'legendary'];

  for (let i = 0; i < 14; i++) {
    const lv = Math.max(2, Math.min(60, playerLevel + Math.floor(Math.random() * 14) - 4));
    const rar = rarities[Math.floor(Math.random() * rarities.length)];
    const plus = rar === 'legendary' ? 9 : rar === 'epic' ? Math.floor(Math.random() * 6) + 4 : Math.floor(Math.random() * 5);
    const itm = generateItem({ level: lv, classId, slot: slots[i % slots.length], rarity: rar, bind: 'BoE', plus });
    items.push({
      id: 'ah_' + i + '_' + Math.floor(Math.random() * 9999),
      type: 'item',
      item: itm,
      seller: sellers[i % sellers.length],
      buyout: Math.round(itm.value * (1.15 + Math.random() * 0.45) + plus * 180)
    });
  }
  // Add Wings Lv1 and Jewels on Auction House
  const w1 = createWingsItem(1, classId);
  items.push({ id: 'ah_wings1', type: 'item', item: w1, seller: 'GoblinMaster', buyout: 3200 });

  for (const jKey of ['bless', 'soul', 'chaos', 'life', 'harmony']) {
    const basePrices = { bless: 450, soul: 520, chaos: 380, life: 420, harmony: 950 };
    items.push({
      id: 'ah_j_' + jKey,
      type: 'jewel',
      jewel: jKey,
      qty: 2,
      name: `${JEWEL_INFO[jKey].name} x2`,
      rarity: jKey === 'harmony' ? 'epic' : 'rare',
      seller: 'LorenciaMerchant',
      buyout: Math.round(basePrices[jKey] * 2 * (0.9 + Math.random() * 0.25))
    });
  }
  return items;
}
