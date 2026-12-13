// MU Online Season 6 x World of Warcraft — Loot, Rarities, Jewels, Wings, Chaos Machine & Auction House

export const RARITIES = {
  common:    { id: 'common',    name: 'Común',       color: '#e5e7eb', mult: 1.0,  excCount: 0, priceMult: 1 },
  uncommon:  { id: 'uncommon',  name: 'Poco Común',  color: '#22c55e', mult: 1.22, excCount: 1, priceMult: 2.2 },
  rare:      { id: 'rare',      name: 'Raro (Exc)',  color: '#3b9eff', mult: 1.48, excCount: 2, priceMult: 5.0 },
  epic:      { id: 'epic',      name: 'Épico (Ancient)', color: '#c066ff', mult: 1.85, excCount: 3, priceMult: 12.0 },
  legendary: { id: 'legendary', name: 'Legendario',  color: '#ff8c1a', mult: 2.35, excCount: 4, priceMult: 28.0 }
};

export const SLOTS = {
  weapon:  { id: 'weapon',  name: 'Arma',       icon: 'sword' },
  offhand: { id: 'offhand', name: 'Mano Izq',   icon: 'shield' },
  helm:    { id: 'helm',    name: 'Yelmo',      icon: 'helm' },
  armor:   { id: 'armor',   name: 'Pechera',    icon: 'armor' },
  pants:   { id: 'pants',   name: 'Pantalones', icon: 'pants' },
  gloves:  { id: 'gloves',  name: 'Guantes',    icon: 'gloves' },
  boots:   { id: 'boots',   name: 'Botas',      icon: 'boots' },
  ring:    { id: 'ring',    name: 'Anillo',     icon: 'ring' },
  trinket: { id: 'trinket', name: 'Abalorio',   icon: 'trinket' },
  pet:     { id: 'pet',     name: 'Mascota',    icon: 'pet' },
  wings:   { id: 'wings',   name: 'Alas S6',    icon: 'wings' }
};

export const ALL_CLASS_IDS = ['dk', 'dw', 'fe', 'mg', 'dl', 'sum', 'rf'];

export const CLASS_SHORT_LABELS = {
  dk: 'Dark Knight',
  dw: 'Dark Wizard',
  fe: 'Fairy Elf',
  mg: 'Magic Gladiator',
  dl: 'Dark Lord',
  sum: 'Summoner',
  rf: 'Rage Fighter'
};

export function canClassEquipItem(item, classId) {
  if (!item || typeof item !== 'object') return false;
  if (!Array.isArray(item.allowedClasses) || item.allowedClasses.length === 0) return true;
  return item.allowedClasses.includes(classId);
}

export function formatAllowedClasses(allowedClasses) {
  if (!Array.isArray(allowedClasses) || allowedClasses.length === 0 || allowedClasses.length >= ALL_CLASS_IDS.length) {
    return 'Todas las clases';
  }
  return allowedClasses.map(id => CLASS_SHORT_LABELS[id] || id.toUpperCase()).join(' / ');
}

export function rollOpenWorldDropClass(playerClassId = 'dk', rng = Math.random) {
  const safeClass = ALL_CLASS_IDS.includes(playerClassId) ? playerClassId : 'dk';
  if (rng() < 0.60) return safeClass;
  const others = ALL_CLASS_IDS.filter(c => c !== safeClass);
  return others[Math.floor(rng() * others.length)] || safeClass;
}

export const JEWEL_INFO = {
  bless:    { id: 'bless',    name: 'Jewel of Bless',    color: '#e879f9', short: 'Bless',    desc: 'Mejora equipo de +0 a +6 con 100% de éxito.' },
  soul:     { id: 'soul',     name: 'Jewel of Soul',     color: '#c084fc', short: 'Soul',     desc: 'Mejora equipo de +6 a +9 (75% éxito, +15% con Luck).' },
  life:     { id: 'life',     name: 'Jewel of Life',     color: '#60a5fa', short: 'Life',     desc: 'Añade opción Adicional (+4 a +16 Poder/Defensa) al objeto.' },
  chaos:    { id: 'chaos',    name: 'Jewel of Chaos',    color: '#facc15', short: 'Chaos',    desc: 'Piedra clave para la Chaos Machine (+10 a +15, Alas y Mascotas).' },
  harmony:  { id: 'harmony',  name: 'Jewel of Harmony',  color: '#34d399', short: 'Harmony',  desc: 'Protege contra destrucción en Chaos Machine y otorga bonos PvP.' },
  creation: { id: 'creation', name: 'Jewel of Creation', color: '#f472b6', short: 'Creation', desc: 'Esencia de creación S6 para forjar Dark Horse, Dark Raven y Frutas.' },
  guardian: { id: 'guardian', name: 'Jewel of Guardian', color: '#22d3ee', short: 'Guardian', desc: 'Joya del Castillo de Loren para desbloquear opciones moradas 380 PvP.' }
};

// Authentic MU Season 6 Weapon Progression (aligned with Louis Update 43 Item.txt class flags!)
export const WEAPON_CATALOG = {
  dk: [
    { name: 'Short Sword',          modelKey: 'wpn_short_sword',       kind: 'sword',   allowed: ['dk', 'mg', 'dl', 'rf'] },
    { name: 'Katana',               modelKey: 'wpn_katana',            kind: 'sword',   allowed: ['dk', 'mg', 'dl'] },
    { name: 'Gladius',              modelKey: 'wpn_gladius',           kind: 'sword',   allowed: ['dk', 'mg', 'dl'] },
    { name: 'Falchion',             modelKey: 'wpn_falchion',          kind: 'sword',   allowed: ['dk', 'mg', 'dl'] },
    { name: 'Blade',                modelKey: 'wpn_blade',             kind: 'sword',   allowed: ['dk', 'mg', 'dl'] },
    { name: 'Serpent Sword',        modelKey: 'wpn_serpent_sword',     kind: 'sword',   allowed: ['dk', 'mg'] },
    { name: 'Heliacal Sword',       modelKey: 'wpn_heliacal_sword',    kind: 'twohand', allowed: ['dk', 'mg'] },
    { name: 'Crystal Sword',        modelKey: 'wpn_crystal_sword',     kind: 'twohand', allowed: ['dk', 'mg'] },
    { name: 'Chaos Dragon Axe',     modelKey: 'wpn_chaos_dragon_axe',  kind: 'twohand', allowed: ['dk', 'mg'] },
    { name: 'Lightning Sword',      modelKey: 'wpn_lightning_sword',   kind: 'sword',   allowed: ['dk', 'mg'] },
    { name: 'Bill of Balrog',       modelKey: 'wpn_bill_balrog',       kind: 'twohand', allowed: ['dk', 'mg'] },
    { name: 'Sword of Destruction', modelKey: 'wpn_destruction_sword', kind: 'twohand', allowed: ['dk', 'mg'] },
    { name: 'Dark Breaker',         modelKey: 'wpn_dark_breaker',      kind: 'twohand', allowed: ['dk'] },
    { name: 'Dragon Spear',         modelKey: 'wpn_dragon_spear',      kind: 'twohand', allowed: ['dk', 'mg'] },
    { name: 'Knight Blade',         modelKey: 'wpn_knight_blade',      kind: 'sword',   allowed: ['dk'] },
    { name: 'Daybreak',             modelKey: 'wpn_daybreak',          kind: 'twohand', allowed: ['dk'] },
    { name: 'Bone Blade',           modelKey: 'wpn_bone_blade',        kind: 'sword',   allowed: ['dk'], item380: true },
    { name: 'Sword Breaker',        modelKey: 'wpn_sword_breaker',     kind: 'sword',   allowed: ['dk'], isSocket: true },
    { name: 'Flameberge',           modelKey: 'wpn_flameberge',        kind: 'sword',   allowed: ['dk'], isSocket: true },
    { name: 'Divine Sword of Archangel', modelKey: 'wpn_archangel_sword', kind: 'sword', allowed: ['dk', 'mg'] },
    { name: 'Archangelus Suprema',       modelKey: 'wpn_archangelus',     kind: 'twohand', allowed: ['dk', 'mg'], isSocket: true },
    { name: 'Espada de Ceniza Viva',     modelKey: 'wpn_ceniza_viva',     kind: 'sword', allowed: ['dk', 'mg'], isSocket: true }
  ],
  dw: [
    { name: 'Skull Staff',           modelKey: 'wpn_skull_staff',        kind: 'wand', allowed: ['dw', 'mg'] },
    { name: 'Angelic Staff',         modelKey: 'wpn_angelic_staff',      kind: 'wand', allowed: ['dw', 'mg'] },
    { name: 'Serpent Staff',         modelKey: 'wpn_serpent_staff',      kind: 'wand', allowed: ['dw', 'mg'] },
    { name: 'Thunder Staff',         modelKey: 'wpn_thunder_staff',      kind: 'wand', allowed: ['dw', 'mg'] },
    { name: 'Gorgon Staff',          modelKey: 'wpn_gorgon_staff',       kind: 'wand', allowed: ['dw', 'mg'] },
    { name: 'Legendary Staff',       modelKey: 'wpn_legendary_staff',    kind: 'wand', allowed: ['dw', 'mg'] },
    { name: 'Staff of Resurrection', modelKey: 'wpn_resurrection_staff', kind: 'wand', allowed: ['dw', 'mg'] },
    { name: 'Chaos Lighting Staff',  modelKey: 'wpn_chaos_staff',        kind: 'wand', allowed: ['dw', 'mg'] },
    { name: 'Staff of Destruction',  modelKey: 'wpn_destruction_staff',  kind: 'wand', allowed: ['dw'] },
    { name: 'Dragon Soul Staff',     modelKey: 'wpn_dragon_soul_staff',  kind: 'wand', allowed: ['dw'] },
    { name: 'Staff of Kundun',       modelKey: 'wpn_kundun_staff',       kind: 'wand', allowed: ['dw'] },
    { name: 'Platina Staff',         modelKey: 'wpn_platina_staff',      kind: 'wand', allowed: ['dw'] },
    { name: 'Grand Viper Staff',     modelKey: 'wpn_grand_viper_staff',  kind: 'wand', allowed: ['dw'], item380: true },
    { name: 'Deadly Staff',          modelKey: 'wpn_deadly_staff',       kind: 'wand', allowed: ['dw'], isSocket: true },
    { name: 'Divine Staff of Archangel', modelKey: 'wpn_archangel_staff', kind: 'wand', allowed: ['dw', 'mg'] }
  ],
  fe: [
    { name: 'Short Bow',             modelKey: 'wpn_short_bow',        kind: 'bow', allowed: ['fe'] },
    { name: 'Crossbow',              modelKey: 'wpn_crossbow',         kind: 'bow', allowed: ['fe'] },
    { name: 'Elven Bow',             modelKey: 'wpn_elven_bow',        kind: 'bow', allowed: ['fe'] },
    { name: 'Battle Bow',            modelKey: 'wpn_battle_bow',       kind: 'bow', allowed: ['fe'] },
    { name: 'Tiger Bow',             modelKey: 'wpn_tiger_bow',        kind: 'bow', allowed: ['fe'] },
    { name: 'Silver Bow',            modelKey: 'wpn_silver_bow',       kind: 'bow', allowed: ['fe'] },
    { name: 'Chaos Nature Bow',      modelKey: 'wpn_chaos_nature_bow', kind: 'bow', allowed: ['fe'] },
    { name: 'Saint Crossbow',        modelKey: 'wpn_saint_crossbow',   kind: 'bow', allowed: ['fe'] },
    { name: 'Celestial Bow',         modelKey: 'wpn_celestial_bow',    kind: 'bow', allowed: ['fe'] },
    { name: 'Great Reign Crossbow',  modelKey: 'wpn_great_reign_cbow', kind: 'bow', allowed: ['fe'] },
    { name: 'Arrow Viper Bow',       modelKey: 'wpn_viper_bow',        kind: 'bow', allowed: ['fe'] },
    { name: 'Albatross Bow',         modelKey: 'wpn_albatross_bow',    kind: 'bow', allowed: ['fe'] },
    { name: 'Sylph Wind Bow',        modelKey: 'wpn_sylph_bow',        kind: 'bow', allowed: ['fe'], item380: true },
    { name: 'Dark Stinger Bow',      modelKey: 'wpn_dark_stinger_bow', kind: 'bow', allowed: ['fe'], isSocket: true },
    { name: 'Divine Crossbow of Archangel', modelKey: 'wpn_archangel_bow', kind: 'bow', allowed: ['fe'] }
  ],
  mg: [
    { name: 'Rune Bastard Sword', modelKey: 'wpn_rune_bastard',      kind: 'twohand', allowed: ['mg'] },
    { name: 'Thunder Blade',      modelKey: 'wpn_lightning_sword',   kind: 'twohand', allowed: ['mg'] },
    { name: 'Rune Blade',         modelKey: 'wpn_rune_blade',        kind: 'twohand', allowed: ['mg'] },
    { name: 'Dark Reign Blade',   modelKey: 'wpn_dark_reign',        kind: 'twohand', allowed: ['mg'] },
    { name: 'Sword Dancer',       modelKey: 'wpn_sword_dancer',      kind: 'twohand', allowed: ['mg'] },
    { name: 'Explosion Blade',    modelKey: 'wpn_explosion_blade',   kind: 'twohand', allowed: ['mg'], item380: true },
    { name: 'Imperial Rune Blade',modelKey: 'wpn_flameberge',        kind: 'twohand', allowed: ['mg'], isSocket: true }
  ],
  dl: [
    { name: 'Battle Scepter',            modelKey: 'wpn_battle_scepter',    kind: 'sword', allowed: ['dl'] },
    { name: 'Master Scepter',            modelKey: 'wpn_master_scepter',    kind: 'sword', allowed: ['dl'] },
    { name: 'Great Scepter',             modelKey: 'wpn_great_scepter',     kind: 'sword', allowed: ['dl'] },
    { name: 'Lord Scepter',              modelKey: 'wpn_lord_scepter',      kind: 'sword', allowed: ['dl'] },
    { name: 'Great Lord Scepter',        modelKey: 'wpn_great_lord_scepter',kind: 'sword', allowed: ['dl'] },
    { name: 'Shining Scepter',           modelKey: 'wpn_shining_scepter',   kind: 'sword', allowed: ['dl'] },
    { name: 'Soleil Scepter',            modelKey: 'wpn_soleil_scepter',    kind: 'sword', allowed: ['dl'], item380: true },
    { name: 'Frost Mace',                modelKey: 'wpn_frost_mace',        kind: 'sword', allowed: ['dl'], isSocket: true },
    { name: 'Striker Scepter',           modelKey: 'wpn_striker_scepter',   kind: 'sword', allowed: ['dl'], isSocket: true },
    { name: 'Absolute Scepter',          modelKey: 'wpn_archangel_scepter', kind: 'sword', allowed: ['dl'], isSocket: true }
  ],
  sum: [
    { name: 'Mystery Stick',       modelKey: 'wpn_mystery_stick',      kind: 'wand', allowed: ['sum'] },
    { name: 'Violent Wind Stick',  modelKey: 'wpn_violent_wind_stick', kind: 'wand', allowed: ['sum'] },
    { name: 'Red Wing Stick',      modelKey: 'wpn_redwing_stick',      kind: 'wand', allowed: ['sum'] },
    { name: 'Ancient Stick',       modelKey: 'wpn_ancient_stick',      kind: 'wand', allowed: ['sum'] },
    { name: 'Demonic Stick',       modelKey: 'wpn_demonic_stick',      kind: 'wand', allowed: ['sum'] },
    { name: 'Lilium Stick',        modelKey: 'wpn_lilium_stick',       kind: 'wand', allowed: ['sum'] },
    { name: 'Storm Blitz Stick',   modelKey: 'wpn_storm_blitz_stick',  kind: 'wand', allowed: ['sum'], item380: true },
    { name: 'Eternal Wing Stick',  modelKey: 'wpn_lilium_stick',       kind: 'wand', allowed: ['sum'], isSocket: true }
  ],
  rf: [
    { name: 'Sacred Glove',        modelKey: 'wpn_sacred_glove',     kind: 'fist', allowed: ['rf'] },
    { name: 'Holly Storm Claws',   modelKey: 'wpn_holly_storm_claw', kind: 'fist', allowed: ['rf'] },
    { name: 'Piercing Glove',      modelKey: 'wpn_piercing_glove',     kind: 'fist', allowed: ['rf'] },
    { name: 'Phoenix Soul Star',   modelKey: 'wpn_phoenix_soul_star',  kind: 'fist', allowed: ['rf'], item380: true },
    { name: 'Garras de Kalrutan',  modelKey: 'wpn_piercing_glove',     kind: 'fist', allowed: ['rf'], isSocket: true },
    { name: 'Puños del Arcángel',  modelKey: 'wpn_phoenix_claw',       kind: 'fist', allowed: ['rf'] }
  ]
};

export const OFFHAND_CATALOG = {
  dk: [
    { name: 'Small Shield',         modelKey: 'shd_small',         allowed: ['dk', 'dw', 'fe', 'mg', 'dl'] },
    { name: 'Buckler',              modelKey: 'shd_buckler',       allowed: ['dk', 'dw', 'fe', 'mg', 'dl'] },
    { name: 'Horn Shield',          modelKey: 'shd_horn',          allowed: ['dk', 'mg', 'dl'] },
    { name: 'Kite Shield',          modelKey: 'shd_kite',          allowed: ['dk', 'fe', 'mg', 'dl'] },
    { name: 'Dragon Slayer Shield', modelKey: 'shd_dragon_slayer', allowed: ['dk', 'mg', 'dl'] },
    { name: 'Skull Shield',         modelKey: 'shd_skull',         allowed: ['dk', 'dw', 'mg', 'dl'] },
    { name: 'Plate Shield',         modelKey: 'shd_plate',         allowed: ['dk', 'mg', 'dl'] },
    { name: 'Dragon Shield',        modelKey: 'shd_dragon',        allowed: ['dk', 'mg'] },
    { name: 'Crimson Glory',        modelKey: 'shd_crimson_glory', allowed: ['dk', 'dl'], isSocket: true },
    { name: 'Escudo de Ceniza Viva', modelKey: 'shd_ceniza_viva',  allowed: ['dk', 'mg'], isSocket: true }
  ],
  dw: [
    { name: 'Skull Shield',      modelKey: 'shd_skull',           allowed: ['dw', 'dk', 'mg', 'dl'] },
    { name: 'Legendary Shield',  modelKey: 'shd_legendary',       allowed: ['dw', 'mg'] },
    { name: 'Grand Soul Shield', modelKey: 'shd_grandsoul',       allowed: ['dw'] },
    { name: 'Guardian Shield',   modelKey: 'shd_guardian_socket', allowed: ['dw'], isSocket: true }
  ],
  fe: [
    { name: 'Elven Shield',      modelKey: 'shd_elemental',     allowed: ['fe'] },
    { name: 'Elemental Shield',  modelKey: 'shd_elemental',     allowed: ['fe'] },
    { name: 'Carcaj Celestial',  modelKey: 'shd_elemental',     allowed: ['fe'] },
    { name: 'Frost Barrier',     modelKey: 'shd_frost_barrier', allowed: ['fe'], isSocket: true }
  ],
  mg: [
    { name: 'Bronze Shield',     modelKey: 'shd_bronze',     allowed: ['mg', 'dk', 'dl'] },
    { name: 'Plate Shield',      modelKey: 'shd_plate',      allowed: ['mg', 'dk', 'dl'] },
    { name: 'Dragon Shield',     modelKey: 'shd_dragon',     allowed: ['mg', 'dk'] },
    { name: 'Salamander Shield', modelKey: 'shd_salamander', allowed: ['mg'], isSocket: true }
  ],
  dl: [
    { name: 'Spiked Shield',     modelKey: 'shd_spiked',          allowed: ['dl', 'dk', 'mg'] },
    { name: 'Tower Shield',      modelKey: 'shd_tower',           allowed: ['dl', 'dk', 'mg'] },
    { name: 'Serpent Shield',    modelKey: 'shd_serpent',         allowed: ['dl', 'dk', 'mg'] },
    { name: 'Cross Shield',      modelKey: 'shd_guardian_socket', allowed: ['dl'], isSocket: true }
  ],
  sum: [
    { name: 'Book of Sahamutt',  modelKey: 'shd_sahamutt_book', allowed: ['sum'] },
    { name: 'Book of Neil',      modelKey: 'shd_neil_book',     allowed: ['sum'] },
    { name: 'Book of Lagle',     modelKey: 'shd_lagle_book',    allowed: ['sum'] },
    { name: 'Grimorio de Queen', modelKey: 'shd_lagle_book',    allowed: ['sum'], isSocket: true }
  ],
  rf: [
    { name: 'Brazal de Chi',      modelKey: 'wpn_sacred_glove',     allowed: ['rf'] },
    { name: 'Guantelete Sagrado', modelKey: 'wpn_holly_storm_claw', allowed: ['rf'] },
    { name: 'Garra Secundaria',   modelKey: 'wpn_piercing_glove',   allowed: ['rf'] },
    { name: 'Sello de Fénix',     modelKey: 'wpn_phoenix_claw',     allowed: ['rf'], isSocket: true }
  ]
};

// Authentic MU Season 6 Armor Progression + 49-Set Ancient Mapping (Louis Update 43 Item.txt + SetItemType.txt)
export const CLASS_ARMOR_TIERS = {
  dk: [
    { minLv: 1,  prefix: 'Leather',       setId: 'set_leather',       allowed: ['dk', 'mg', 'dl'],       ancient: ['Warrior'] },
    { minLv: 7,  prefix: 'Bronze',        setId: 'set_bronze',        allowed: ['dk', 'mg', 'dl'],       ancient: ['Hyperion'] },
    { minLv: 13, prefix: 'Scale',         setId: 'set_scale',         allowed: ['dk', 'mg', 'dl', 'rf'], ancient: ['Eplete', 'Berserker'] },
    { minLv: 19, prefix: 'Brass',         setId: 'set_brass',         allowed: ['dk', 'mg', 'rf'],       ancient: ['Garuda'] },
    { minLv: 25, prefix: 'Plate',         setId: 'set_plate',         allowed: ['dk', 'mg', 'rf'],       ancient: ['Kantata', 'Rave'] },
    { minLv: 31, prefix: 'Dragon',        setId: 'set_dragon',        allowed: ['dk', 'mg'],             ancient: ['Hyon', 'Vicious'] },
    { minLv: 37, prefix: 'Black Dragon',  setId: 'set_black_dragon',  allowed: ['dk'],                   ancient: ['Hyon'] },
    { minLv: 42, prefix: 'Dark Phoenix',  setId: 'set_dark_phoenix',  allowed: ['dk'],                   ancient: ['Vicious'] },
    { minLv: 46, prefix: 'Ashcrow',       setId: 'set_ashcrow',       allowed: ['dk'],                   ancient: null },
    { minLv: 50, prefix: 'Great Dragon',  setId: 'set_great_dragon',  allowed: ['dk'],                   ancient: ['Hyon'] },
    { minLv: 54, prefix: 'Dragon Knight', setId: 'set_dragon_knight', allowed: ['dk'],                   ancient: null, item380: true },
    { minLv: 56, prefix: 'Brave',         setId: 'set_brave',         allowed: ['dk'],                   ancient: null, isSocket: true },
    { minLv: 58, prefix: 'Titan',         setId: 'set_titan',         allowed: ['dk'],                   ancient: null, isSocket: true },
    { minLv: 59, prefix: 'Ceniza Viva',   setId: 'set_ceniza_viva',   allowed: ['dk', 'mg'],             ancient: null, isSocket: true }
  ],
  dw: [
    { minLv: 1,  prefix: 'Pad',        setId: 'set_pad',        allowed: ['dw', 'mg'], ancient: ['Apollo'] },
    { minLv: 9,  prefix: 'Bone',       setId: 'set_bone',       allowed: ['dw', 'mg'], ancient: ['Evis', 'Sylion'] },
    { minLv: 18, prefix: 'Sphinx',     setId: 'set_sphinx',     allowed: ['dw', 'mg'], ancient: ['Heras', 'Minet'] },
    { minLv: 27, prefix: 'Legendary',  setId: 'set_legendary',  allowed: ['dw', 'mg'], ancient: ['Anubis', 'Isis'] },
    { minLv: 36, prefix: 'Grand Soul', setId: 'set_grand_soul', allowed: ['dw'],       ancient: ['Anubis'] },
    { minLv: 43, prefix: 'Eclipse',    setId: 'set_eclipse',    allowed: ['dw'],       ancient: null },
    { minLv: 48, prefix: 'Dark Soul',  setId: 'set_dark_soul',  allowed: ['dw'],       ancient: ['Isis'] },
    { minLv: 53, prefix: 'Venom Mist', setId: 'set_venom_mist', allowed: ['dw'],       ancient: null, item380: true },
    { minLv: 58, prefix: 'Hades',      setId: 'set_hades',      allowed: ['dw'],       ancient: null, isSocket: true }
  ],
  fe: [
    { minLv: 1,  prefix: 'Vine',        setId: 'set_vine',        allowed: ['fe'], ancient: ['Drake', 'Ceto'] },
    { minLv: 9,  prefix: 'Silk',        setId: 'set_silk',        allowed: ['fe'], ancient: ['Gaia'] },
    { minLv: 17, prefix: 'Wind',        setId: 'set_wind',        allowed: ['fe'], ancient: ['Odin', 'Elvian'] },
    { minLv: 25, prefix: 'Spirit',      setId: 'set_spirit',      allowed: ['fe'], ancient: ['Argo', 'Karis'] },
    { minLv: 33, prefix: 'Guardian',    setId: 'set_guardian',    allowed: ['fe'], ancient: ['Gywen', 'Aruan'] },
    { minLv: 40, prefix: 'Divine',      setId: 'set_divine',      allowed: ['fe'], ancient: ['Gywen'] },
    { minLv: 45, prefix: 'Iris',        setId: 'set_iris',        allowed: ['fe'], ancient: null },
    { minLv: 49, prefix: 'Red Spirit',  setId: 'set_red_spirit',  allowed: ['fe'], ancient: ['Aruan'] },
    { minLv: 54, prefix: 'Sylphid Ray', setId: 'set_sylphid_ray', allowed: ['fe'], ancient: null, item380: true },
    { minLv: 56, prefix: 'Faith',       setId: 'set_faith',       allowed: ['fe'], ancient: null, isSocket: true },
    { minLv: 58, prefix: 'Seraphim',    setId: 'set_seraphim',    allowed: ['fe'], ancient: null, isSocket: true }
  ],
  mg: [
    { minLv: 1,  prefix: 'Leather',      setId: 'set_leather',      allowed: ['dk', 'mg', 'dl'],       ancient: ['Warrior'] },
    { minLv: 10, prefix: 'Scale',        setId: 'set_scale',        allowed: ['dk', 'mg', 'dl', 'rf'], ancient: ['Eplete'] },
    { minLv: 20, prefix: 'Plate',        setId: 'set_plate',        allowed: ['dk', 'mg', 'rf'],       ancient: ['Kantata'] },
    { minLv: 30, prefix: 'Storm Crow',   setId: 'set_storm_crow',   allowed: ['mg'],                   ancient: ['Gaion', 'Muren'] },
    { minLv: 38, prefix: 'Thunder Hawk', setId: 'set_thunder_hawk', allowed: ['mg'],                   ancient: ['Gaion'] },
    { minLv: 44, prefix: 'Valiant',      setId: 'set_valiant',      allowed: ['mg'],                   ancient: null },
    { minLv: 49, prefix: 'Hurricane',    setId: 'set_hurricane',    allowed: ['mg'],                   ancient: ['Muren'] },
    { minLv: 54, prefix: 'Volcano',      setId: 'set_volcano',      allowed: ['mg'],                   ancient: null, item380: true },
    { minLv: 56, prefix: 'Destroy',      setId: 'set_destroy',      allowed: ['mg'],                   ancient: null, isSocket: true },
    { minLv: 58, prefix: 'Phantom',      setId: 'set_phantom',      allowed: ['mg'],                   ancient: null, isSocket: true }
  ],
  dl: [
    { minLv: 1,  prefix: 'Leather',     setId: 'set_leather',     allowed: ['dk', 'mg', 'dl'],       ancient: ['Warrior'] },
    { minLv: 10, prefix: 'Bronze',      setId: 'set_bronze',      allowed: ['dk', 'mg', 'dl'],       ancient: ['Hyperion'] },
    { minLv: 19, prefix: 'Light Plate', setId: 'set_light_plate', allowed: ['dl'],                   ancient: ['Agnis'] },
    { minLv: 28, prefix: 'Adamantine',  setId: 'set_adamantine',  allowed: ['dl'],                   ancient: ['Agnis', 'Broy'] },
    { minLv: 37, prefix: 'Dark Steel',  setId: 'set_dark_steel',  allowed: ['dl'],                   ancient: ['Agnis'] },
    { minLv: 44, prefix: 'Glorious',    setId: 'set_glorious',    allowed: ['dl'],                   ancient: null },
    { minLv: 49, prefix: 'Dark Master', setId: 'set_dark_master', allowed: ['dl'],                   ancient: ['Broy'] },
    { minLv: 54, prefix: 'Sunlight',    setId: 'set_sunlight',    allowed: ['dl'],                   ancient: null, item380: true },
    { minLv: 58, prefix: 'Royal',       setId: 'set_royal',       allowed: ['dl'],                   ancient: null, isSocket: true }
  ],
  sum: [
    { minLv: 1,  prefix: 'Violent Wind', setId: 'set_mystery',     allowed: ['sum'], ancient: ['Ophion'] },
    { minLv: 14, prefix: 'Red Wing',     setId: 'set_red_wing',    allowed: ['sum'], ancient: ['Chrono', 'Semeden'] },
    { minLv: 26, prefix: 'Ancient',      setId: 'set_ancient',     allowed: ['sum'], ancient: ['Chrono'] },
    { minLv: 38, prefix: 'Demonic',      setId: 'set_demonic',     allowed: ['sum'], ancient: ['Semeden'] },
    { minLv: 48, prefix: 'Lilium',       setId: 'set_lilium',      allowed: ['sum'], ancient: ['Chrono'] },
    { minLv: 54, prefix: 'Storm Blitz',  setId: 'set_storm_blitz', allowed: ['sum'], ancient: null, item380: true },
    { minLv: 58, prefix: 'Queen',        setId: 'set_queen',       allowed: ['sum'], ancient: null, isSocket: true }
  ],
  rf: [
    { minLv: 1,  prefix: 'Scale',        setId: 'set_scale',        allowed: ['dk', 'mg', 'dl', 'rf'], ancient: ['Eplete'] },
    { minLv: 12, prefix: 'Brass',        setId: 'set_brass',        allowed: ['dk', 'mg', 'rf'],       ancient: ['Garuda'] },
    { minLv: 24, prefix: 'Sacred',       setId: 'set_sacred_fire',  allowed: ['rf'],                   ancient: ['Vega', 'Chamer'] },
    { minLv: 36, prefix: 'Storm Hard',   setId: 'set_storm_hard',   allowed: ['rf'],                   ancient: ['Vega'] },
    { minLv: 46, prefix: 'Piercing',     setId: 'set_piercing',     allowed: ['rf'],                   ancient: ['Chamer'] },
    { minLv: 54, prefix: 'Phoenix Soul', setId: 'set_phoenix_soul', allowed: ['rf'],                   ancient: null, item380: true }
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

// Authentic 7-Class MU Season 6 Wings & Capes (Item.txt Sec 12 & 13:30)
export const WINGS_BY_CLASS_TIER = {
  1: {
    dk:  { wingKey: 'wing_satan',   name: 'Wings of Satan (Lv.1)',    color: '#ff6b3b', allowed: ['dk', 'mg'] },
    dw:  { wingKey: 'wing_heaven',  name: 'Wings of Heaven (Lv.1)',   color: '#60a5fa', allowed: ['dw', 'mg'] },
    fe:  { wingKey: 'wing_fairy',   name: 'Wings of Elf (Lv.1)',      color: '#6ee7b7', allowed: ['fe'] },
    mg:  { wingKey: 'wing_satan',   name: 'Wings of Satan (Lv.1)',    color: '#c084fc', allowed: ['dk', 'mg'] },
    dl:  { wingKey: 'cape_lord',    name: 'Cape of Lord (Lv.1)',      color: '#f59e0b', allowed: ['dl'] },
    sum: { wingKey: 'wing_curse',   name: 'Wing of Curse (Lv.1)',     color: '#e879f9', allowed: ['sum'] },
    rf:  { wingKey: 'cape_warrior', name: 'Cloak of Warrior (Lv.1)',  color: '#fb923c', allowed: ['rf'] },
    def: { wingKey: 'wing_satan',   name: 'Wings of Satan (Lv.1)',    color: '#ff6b3b', allowed: ['dk', 'mg'] }
  },
  2: {
    dk:  { wingKey: 'wing_dragon',   name: 'Wings of Dragon (Lv.2)',    color: '#ff8a3d', allowed: ['dk'] },
    dw:  { wingKey: 'wing_soul',     name: 'Wings of Soul (Lv.2)',      color: '#63b3ff', allowed: ['dw'] },
    fe:  { wingKey: 'wing_spirit',   name: 'Wings of Spirits (Lv.2)',   color: '#5eead4', allowed: ['fe'] },
    mg:  { wingKey: 'wing_darkness', name: 'Wings of Darkness (Lv.2)',  color: '#a855f7', allowed: ['mg'] },
    dl:  { wingKey: 'cape_lord',     name: 'Cape of Lord Épica (Lv.2)', color: '#fbbf24', allowed: ['dl'] },
    sum: { wingKey: 'wing_despair',  name: 'Wing of Despair (Lv.2)',    color: '#d946ef', allowed: ['sum'] },
    rf:  { wingKey: 'cape_warrior',  name: 'Cloak of Warrior (Lv.2)',   color: '#f97316', allowed: ['rf'] },
    def: { wingKey: 'wing_dragon',   name: 'Wings of Dragon (Lv.2)',    color: '#ff8a3d', allowed: ['dk'] }
  },
  3: {
    dk:  { wingKey: 'wing_storm',     name: 'Wing of Storm (Lv.3)',      color: '#ffae2b', allowed: ['dk'] },
    dw:  { wingKey: 'wing_eternal',   name: 'Wing of Eternal (Lv.3)',    color: '#7dd3fc', allowed: ['dw'] },
    fe:  { wingKey: 'wing_illusion',  name: 'Wing of Illusion (Lv.3)',   color: '#a7f3d0', allowed: ['fe'] },
    mg:  { wingKey: 'wing_ruin',      name: 'Wing of Ruin (Lv.3)',       color: '#a855f7', allowed: ['mg'] },
    dl:  { wingKey: 'cape_emperor',   name: 'Cape of Emperor (Lv.3)',    color: '#fde047', allowed: ['dl'] },
    sum: { wingKey: 'wing_dimension', name: 'Wing of Dimension (Lv.3)',  color: '#f472b6', allowed: ['sum'] },
    rf:  { wingKey: 'cape_death',     name: 'Lord of the Cape (Lv.3)',   color: '#fb7185', allowed: ['rf'] },
    def: { wingKey: 'wing_storm',     name: 'Wing of Storm (Lv.3)',      color: '#ffae2b', allowed: ['dk'] }
  }
};

const WINGS_CATALOG = [
  { tier: 1, name: 'Alas / Capa Nivel 1', rarity: 'uncommon',  iLvl: 35, ap: 16, sp: 16, armor: 22, hp: 70,  moveSpd: 0.10, dmgRed: 0.08, color: '#ff7b3b', desc: 'Alas/Capa de Nivel 1 forjadas en la Chaos Machine. Permite VOLAR (+10% Velocidad, -8% Daño Recibido).' },
  { tier: 2, name: 'Alas / Capa Nivel 2', rarity: 'epic',      iLvl: 65, ap: 36, sp: 36, armor: 48, hp: 160, moveSpd: 0.18, dmgRed: 0.15, color: '#63b3ff', desc: 'Alas/Capa de Nivel 2 de Season 6. Vuelo elevado (+18% Velocidad, -15% Daño Recibido y aura luminosa).' },
  { tier: 3, name: 'Alas / Capa Nivel 3', rarity: 'legendary', iLvl: 95, ap: 68, sp: 68, armor: 85, hp: 320, moveSpd: 0.28, dmgRed: 0.24, color: '#ffae2b', desc: '¡Alas/Capa Legendarias Nivel 3! Vuelo imperial (+28% Velocidad, -24% Daño Recibido, +12% Excelente).' }
];

// Authentic MU Season 6 Pets & Mounts (calibrated from GameServerInfo - Character.txt!)
export const PET_CATALOG = [
  { id: 'guardian_angel',  name: 'Guardian Angel',          rarity: 'uncommon',  reqLv: 1,  iLvl: 18, icon: 'pet',      allowed: null,   value: 900,   stats: { hp: 55, armor: 18, dmgRed: 0.12 },                                      desc: 'Espíritu guardián clásico de MU: -12% Daño Recibido y +55 HP.' },
  { id: 'imp',             name: 'Imp (Satan)',             rarity: 'uncommon',  reqLv: 1,  iLvl: 18, icon: 'pet_dark', allowed: null,   value: 950,   stats: { ap: 14, sp: 14, dmgMult: 0.12 },                                        desc: 'Diablillo ofensivo de MU: +12% Daño Total en combate.' },
  { id: 'uniria',          name: 'Horn of Uniria',          rarity: 'uncommon',  reqLv: 5,  iLvl: 22, icon: 'pet',      allowed: null,   value: 1100,  stats: { armor: 14, moveSpd: 0.14 },                                             desc: 'Montura clásica de Lorencia: +14% Velocidad de Movimiento.' },
  { id: 'rudolf',          name: 'Pet Rudolf',              rarity: 'rare',      reqLv: 8,  iLvl: 28, icon: 'pet',      allowed: null,   value: 2200,  stats: { hp: 45, moveSpd: 0.08, zenBonus: 0.25 },                                desc: 'Reno recolector de Season 6: +25% Zen al cazar y +8% Velocidad.' },
  { id: 'unicorn',         name: 'Pet Unicorn',             rarity: 'rare',      reqLv: 14, iLvl: 36, icon: 'pet',      allowed: null,   value: 2900,  stats: { armor: 34, hp: 90, zenBonus: 0.22, dmgRed: 0.08 },                      desc: 'Unicornio protector S6: +22% Zen, +34 Armadura y -8% Daño Recibido.' },
  { id: 'dinorant',        name: 'Horn of Dinorant',        rarity: 'rare',      reqLv: 18, iLvl: 42, icon: 'pet',      allowed: null,   value: 3200,  stats: { ap: 18, sp: 18, armor: 24, moveSpd: 0.16, dmgMult: 0.08, dmgRed: 0.06 },desc: 'Montura alada forjada en Chaos Machine: +16% Vel., +8% Daño, -6% Daño recibido.' },
  { id: 'panda',           name: 'Pet Panda',               rarity: 'rare',      reqLv: 10, iLvl: 34, icon: 'pet',      modelKey: 'pet_panda',    allowed: null,   value: 2800,  stats: { armor: 26, hp: 70, xpBonus: 0.18, zenBonus: 0.18 },                     desc: 'Compañero afortunado de MU: +18% XP y +18% Zen al cazar.' },
  { id: 'skeleton_pet',    name: 'Pet Skeleton',            rarity: 'epic',      reqLv: 22, iLvl: 54, icon: 'pet_dark', modelKey: 'pet_skeleton', allowed: null,   value: 4600,  stats: { ap: 26, sp: 26, haste: 5, xpBonus: 0.22, dmgMult: 0.12 },               desc: 'Esqueleto veterano de Season 6: +22% XP, +12% Daño Total y +5% Celeridad.' },
  { id: 'dark_horse',      name: 'Dark Horse (DL)',         rarity: 'epic',      reqLv: 25, iLvl: 64, icon: 'pet_dark', allowed: ['dl'], value: 6800,  stats: { armor: 65, hp: 160, moveSpd: 0.20, dmgRed: 0.18 },                      desc: 'Corcel oscuro exclusivo de Dark Lord: +20% Vel. y -18% Daño Recibido.' },
  { id: 'dark_raven',      name: 'Dark Raven (DL)',         rarity: 'epic',      reqLv: 25, iLvl: 64, icon: 'pet_dark', allowed: ['dl'], value: 6800,  stats: { ap: 38, sp: 32, crit: 8, dmgMult: 0.14 },                               desc: 'Cuervo oscuro exclusivo de Dark Lord: +14% Daño Total y +8% Crítico.' },
  { id: 'spirit_guardian', name: 'Spirit of Guardian',      rarity: 'epic',      reqLv: 30, iLvl: 62, icon: 'pet',      allowed: null,   value: 5400,  stats: { armor: 46, hp: 140, dmgRed: 0.16, hpPct: 0.06 },                        desc: 'Espíritu ancestral de protección: -16% Daño Recibido y +6% Vida Máxima.' },
  { id: 'demon',           name: 'Demon',                   rarity: 'epic',      reqLv: 30, iLvl: 62, icon: 'pet_dark', allowed: null,   value: 5400,  stats: { ap: 32, sp: 32, haste: 6, dmgMult: 0.16 },                              desc: 'Familiar abisal de Season 6: +16% Daño Total y +6% Celeridad.' },
  { id: 'fenrir_red',      name: 'Horn of Fenrir (Rojo)',   rarity: 'epic',      reqLv: 40, iLvl: 82, icon: 'pet_dark', allowed: null,   value: 14000, stats: { ap: 36, sp: 36, armor: 48, moveSpd: 0.22, dmgMult: 0.10, dmgRed: 0.06 },desc: 'Bestia mítica de Crywolf: +22% Vel., +10% Daño y -6% Daño Recibido.' },
  { id: 'fenrir_black',    name: 'Horn of Fenrir (Negro)',  rarity: 'legendary', reqLv: 45, iLvl: 96, icon: 'pet_dark', allowed: null,   value: 22000, stats: { ap: 52, sp: 52, crit: 6, moveSpd: 0.22, dmgMult: 0.16 },                desc: 'Fenrir de Destrucción: +22% Vel., +16% Daño Total y +6% Crítico.' },
  { id: 'fenrir_blue',     name: 'Horn of Fenrir (Azul)',   rarity: 'legendary', reqLv: 45, iLvl: 96, icon: 'pet',      allowed: null,   value: 22000, stats: { armor: 78, hp: 220, moveSpd: 0.22, dmgRed: 0.14, dmgMult: 0.06 },       desc: 'Fenrir de Protección: +22% Vel., -14% Daño Recibido y +6% Daño.' },
  { id: 'fenrir_gold',     name: 'Horn of Fenrir (Dorado)', rarity: 'legendary', reqLv: 52, iLvl: 108,icon: 'pet',      allowed: null,   value: 34000, stats: { ap: 58, sp: 58, armor: 66, hp: 200, moveSpd: 0.24, dmgMult: 0.15, dmgRed: 0.10, excRate: 6 }, desc: '¡Fenrir Dorado Imperial! +24% Vel., +15% Daño, -10% Daño y +6% Excelente.' }
];

// WoW-Style Trinkets × MU Pendants with REAL Combat Procs!
export const TRINKET_CATALOG = [
  {
    id: 'pendant_lighting', name: 'Pendant of Lighting', rarity: 'uncommon', reqLv: 4, iLvl: 20, value: 900,
    stats: { ap: 10, sp: 10, crit: 3, haste: 3 },
    proc: { id: 'lightning_arc', trigger: 'hit', chance: 0.16, cd: 6, dmgScale: 0.40, color: '#38bdf8', label: 'Tormenta Eléctrica', desc: 'Al golpear (16%, CD 6s): descarga un rayo extra por +40% de tu poder.' }
  },
  {
    id: 'pendant_wind', name: 'Pendant of Wind', rarity: 'uncommon', reqLv: 8, iLvl: 26, value: 1200,
    stats: { ap: 12, sp: 12, haste: 5, moveSpd: 0.05 },
    proc: { id: 'wind_gust', trigger: 'hit', chance: 0.16, cd: 6, dmgScale: 0.38, color: '#86efac', label: 'Ráfaga de Noria', desc: 'Al golpear (16%, CD 6s): ráfaga cortante por +38% de tu poder.' }
  },
  {
    id: 'pendant_fire', name: 'Pendant of Fire', rarity: 'rare', reqLv: 12, iLvl: 34, value: 1850,
    stats: { ap: 16, sp: 16, crit: 4, excRate: 3 },
    proc: { id: 'flame_nova', trigger: 'hit', chance: 0.17, cd: 6, dmgScale: 0.44, color: '#fb923c', label: 'Estallido Ígneo', desc: 'Al golpear (17%, CD 6s): detona llamas por +44% de tu poder.' }
  },
  {
    id: 'pendant_water', name: 'Pendant of Water', rarity: 'rare', reqLv: 16, iLvl: 38, value: 2100,
    stats: { ap: 15, sp: 18, hp: 60, sdMax: 80 },
    proc: { id: 'water_surge', trigger: 'hit', chance: 0.16, cd: 7, dmgScale: 0.40, healPct: 0.05, color: '#22d3ee', label: 'Marea de Atlans', desc: 'Al golpear (16%, CD 7s): +40% daño de agua y regenera 5% HP.' }
  },
  {
    id: 'pendant_ice', name: 'Pendant of Ice', rarity: 'rare', reqLv: 18, iLvl: 42, value: 2400,
    stats: { ap: 18, sp: 18, armor: 24, hp: 70, haste: 4 },
    proc: { id: 'frost_bite', trigger: 'hit', chance: 0.18, cd: 7, dmgScale: 0.36, slow: 3.5, color: '#67e8f9', label: 'Escarcha Vengadora', desc: 'Al golpear (18%, CD 7s): inflige +36% daño glacial y ralentiza al enemigo.' }
  },
  {
    id: 'balrog_heart', name: 'Corazón de Balrog', rarity: 'epic', reqLv: 28, iLvl: 64, value: 5800,
    stats: { ap: 30, sp: 30, crit: 6, excRate: 4 },
    proc: { id: 'balrog_nova', trigger: 'hit', chance: 0.20, cd: 7, dmgScale: 0.56, color: '#ef4444', label: 'Furia de Balrog', desc: 'Al golpear (20%, CD 7s): desata una nova infernal por +56% de tu poder.' }
  },
  {
    id: 'hydra_scale', name: 'Escama de la Hidra', rarity: 'epic', reqLv: 34, iLvl: 72, value: 6800,
    stats: { armor: 48, hp: 165, dmgRed: 0.05, sdMax: 120 },
    proc: { id: 'hydra_barrier', trigger: 'low_hp', threshold: 0.38, cd: 26, sdRestorePct: 0.45, color: '#22d3ee', label: 'Barrera Abisal', desc: 'Al bajar de 38% HP (CD 26s): restaura 45% de tu Escudo SD al instante.' }
  },
  {
    id: 'hell_maine_heart', name: 'Corazón de Hell Maine', rarity: 'epic', reqLv: 38, iLvl: 78, value: 9200,
    stats: { ap: 36, sp: 34, hp: 140, crit: 6 },
    proc: { id: 'aida_roar', trigger: 'hit', chance: 0.18, cd: 7, dmgScale: 0.54, color: '#34d399', label: 'Rugido de Aida', desc: 'Al golpear (18%, CD 7s): descarga la ira salvaje de Hell Maine por +54% poder.' }
  },
  {
    id: 'balgass_emblem', name: 'Emblema de Balgass', rarity: 'epic', reqLv: 44, iLvl: 84, value: 11800,
    stats: { ap: 40, sp: 40, armor: 36, excRate: 5 },
    proc: { id: 'crywolf_cleave', trigger: 'hit', chance: 0.19, cd: 7, dmgScale: 0.58, color: '#f97316', label: 'Embestida de Crywolf', desc: 'Al golpear (19%, CD 7s): tajo bélico de Balgass por +58% de tu poder.' }
  },
  {
    id: 'kundun_eye', name: 'Ojo de Kundun', rarity: 'legendary', reqLv: 42, iLvl: 88, value: 14500,
    stats: { ap: 44, sp: 44, crit: 7, excRate: 6 },
    proc: { id: 'kundun_siphon', trigger: 'hit', chance: 0.20, cd: 8, dmgScale: 0.52, healPct: 0.08, color: '#c084fc', label: 'Sifón de Kalima', desc: 'Al golpear (20%, CD 8s): +52% daño arcano y drena 8% de tu HP máximo.' }
  },
  {
    id: 'phoenix_feather', name: 'Pluma del Fénix', rarity: 'legendary', reqLv: 48, iLvl: 96, value: 18000,
    stats: { ap: 48, sp: 48, haste: 7, crit: 6, moveSpd: 0.06 },
    proc: { id: 'phoenix_fury', trigger: 'hit', chance: 0.16, cd: 20, buffDur: 8, dmgMult: 1.18, hasteFlat: 15, color: '#facc15', label: 'Renacer Astral', desc: 'En combate (16%, CD 20s): +18% Daño y +15% Celeridad durante 8s.' }
  },
  {
    id: 'erohim_crown', name: 'Corona de Erohim', rarity: 'legendary', reqLv: 52, iLvl: 102, value: 21500,
    stats: { ap: 52, sp: 52, armor: 48, hp: 180, excRate: 6 },
    proc: { id: 'erohim_wrath', trigger: 'hit', chance: 0.20, cd: 7, dmgScale: 0.62, color: '#f59e0b', label: 'Sentencia de Loren', desc: 'Al golpear (20%, CD 7s): martillo de Land of Trials por +62% poder.' }
  },
  {
    id: 'medusa_gaze', name: 'Mirada de Medusa', rarity: 'legendary', reqLv: 54, iLvl: 106, value: 23000,
    stats: { ap: 55, sp: 56, crit: 8, haste: 6 },
    proc: { id: 'medusa_petrify', trigger: 'hit', chance: 0.20, cd: 8, dmgScale: 0.62, slow: 4.0, color: '#a855f7', label: 'Mirada del Pantano', desc: 'Al golpear (20%, CD 8s): +62% daño tóxico y petrifica/ralentiza al objetivo.' }
  },
  {
    id: 'selupan_seal', name: 'Sello de Selupan', rarity: 'legendary', reqLv: 54, iLvl: 108, value: 24000,
    stats: { ap: 58, sp: 58, armor: 42, crit: 8, excRate: 7 },
    proc: { id: 'selupan_lance', trigger: 'hit', chance: 0.22, cd: 7, dmgScale: 0.65, color: '#34d399', label: 'Juicio Master', desc: 'Al golpear (22%, CD 7s): lanza de hielo tóxico por +65% de tu poder.' }
  },
  {
    id: 'nightmare_core', name: 'Núcleo de Pesadilla (Maya)', rarity: 'legendary', reqLv: 52, iLvl: 104, value: 22500,
    stats: { ap: 54, sp: 54, sdMax: 160, excRate: 6 },
    proc: { id: 'maya_pulse', trigger: 'hit', chance: 0.20, cd: 7, dmgScale: 0.64, color: '#c084fc', label: 'Pulso de Refinería', desc: 'Al golpear (20%, CD 7s): descarga arcana de Kanturu Core por +64% poder.' }
  },
  {
    id: 'santa_gift', name: 'Regalo Maldito de Santa', rarity: 'epic', reqLv: 36, iLvl: 76, value: 11200,
    stats: { ap: 34, sp: 34, hp: 150, moveSpd: 0.06, xpBonus: 0.12 },
    proc: { id: 'santa_frost', trigger: 'hit', chance: 0.18, cd: 7, dmgScale: 0.54, slow: 3.5, color: '#38bdf8', label: 'Ventisca Festiva', desc: 'Al golpear (18%, CD 7s): regalo helado por +54% poder y ralentización.' }
  },
  {
    id: 'gaion_seal', name: 'Sello de Gaion Kharein', rarity: 'legendary', reqLv: 56, iLvl: 112, value: 26500,
    stats: { ap: 62, sp: 62, armor: 52, crit: 9, excRate: 7 },
    proc: { id: 'gaion_decree', trigger: 'hit', chance: 0.22, cd: 7, dmgScale: 0.68, color: '#f59e0b', label: 'Decreto de Gaion', desc: 'Al golpear (22%, CD 7s): estocada imperial por +68% de tu poder.' }
  },
  {
    id: 'anubisath_eye', name: 'Ojo de Anubisath', rarity: 'legendary', reqLv: 56, iLvl: 110, value: 25500,
    stats: { ap: 60, sp: 60, hp: 220, armor: 56, dmgRed: 0.06 },
    proc: { id: 'anubisath_quake', trigger: 'hit', chance: 0.21, cd: 7, dmgScale: 0.66, color: '#fbbf24', label: 'Trueno de Qiraj', desc: 'Al golpear (21%, CD 7s): onda sísmica de obsidiana por +66% poder.' }
  },
  {
    id: 'king_golem_heart', name: 'Corazón del Rey Gólem', rarity: 'legendary', reqLv: 58, iLvl: 114, value: 28000,
    stats: { ap: 64, sp: 64, hp: 260, sdMax: 200, excRate: 8 },
    proc: { id: 'golem_cataclysm', trigger: 'hit', chance: 0.22, cd: 7, dmgScale: 0.70, color: '#a855f7', label: 'Cataclismo de Acheron', desc: 'Al golpear (22%, CD 7s): detonación rúnica de Acheron por +70% poder.' }
  }
];

// Name-to-visual lookup tables so saved & multi-tier MU items display accurate 3D armor GLBs!
const ARMOR_NAME_TO_SET = [
  ['ceniza viva',   'set_ceniza_viva'],
  ['dragon knight', 'set_dragon_knight'],
  ['dark phoenix',  'set_dark_phoenix'],
  ['great dragon',  'set_great_dragon'],
  ['black dragon',  'set_black_dragon'],
  ['titan',         'set_titan'],
  ['brave',         'set_brave'],
  ['ashcrow',       'set_ashcrow'],
  ['dragon',        'set_dragon'],
  ['venom mist',    'set_venom_mist'],
  ['dark soul',     'set_dark_soul'],
  ['eclipse',       'set_eclipse'],
  ['hades',         'set_hades'],
  ['grand soul',    'set_grand_soul'],
  ['legendary',     'set_legendary'],
  ['sphinx',        'set_sphinx'],
  ['bone',          'set_bone'],
  ['pad',           'set_pad'],
  ['sylphid ray',   'set_sylphid_ray'],
  ['seraphim',      'set_seraphim'],
  ['faith',         'set_faith'],
  ['divine',        'set_divine'],
  ['iris',          'set_iris'],
  ['red spirit',    'set_red_spirit'],
  ['guardian',      'set_guardian'],
  ['spirit',        'set_spirit'],
  ['violent wind',  'set_mystery'],
  ['wind',          'set_wind'],
  ['silk',          'set_silk'],
  ['vine',          'set_vine'],
  ['thunder hawk',  'set_thunder_hawk'],
  ['hurricane',     'set_hurricane'],
  ['valiant',       'set_valiant'],
  ['volcano',       'set_volcano'],
  ['destroy',       'set_destroy'],
  ['phantom',       'set_phantom'],
  ['storm crow',    'set_storm_crow'],
  ['sunlight',      'set_sunlight'],
  ['glorious',      'set_glorious'],
  ['royal',         'set_royal'],
  ['dark master',   'set_dark_master'],
  ['adamantine',    'set_adamantine'],
  ['dark steel',    'set_dark_steel'],
  ['light plate',   'set_light_plate'],
  ['storm blitz',   'set_storm_blitz'],
  ['demonic',       'set_demonic'],
  ['lilium',        'set_lilium'],
  ['queen',         'set_queen'],
  ['red wing',      'set_red_wing'],
  ['mystery',       'set_mystery'],
  ['phoenix soul',  'set_phoenix_soul'],
  ['piercing',      'set_piercing'],
  ['storm hard',    'set_storm_hard'],
  ['sacred',        'set_sacred_fire'],
  ['plate',         'set_plate'],
  ['brass',         'set_brass'],
  ['scale',         'set_scale'],
  ['bronze',        'set_bronze'],
  ['leather',       'set_leather'],
  // Ancient MU S6 set prefixes (fallback when item name omits parenthesized base set)
  ['warrior',       'set_leather'],
  ['hyperion',      'set_bronze'],
  ['eplete',        'set_scale'],
  ['berserker',     'set_scale'],
  ['garuda',        'set_brass'],
  ['kantata',       'set_plate'],
  ['rave',          'set_plate'],
  ['hyon',          'set_dragon'],
  ['vicious',       'set_dragon'],
  ['apollo',        'set_pad'],
  ['evis',          'set_bone'],
  ['sylion',        'set_bone'],
  ['heras',         'set_sphinx'],
  ['minet',         'set_sphinx'],
  ['anubis',        'set_legendary'],
  ['isis',          'set_legendary'],
  ['drake',         'set_vine'],
  ['ceto',          'set_vine'],
  ['gaia',          'set_silk'],
  ['peize',         'set_silk'],
  ['odin',          'set_wind'],
  ['elvian',        'set_wind'],
  ['argo',          'set_spirit'],
  ['karis',         'set_spirit'],
  ['gywen',         'set_guardian'],
  ['aruan',         'set_guardian'],
  ['gaion',         'set_storm_crow'],
  ['muren',         'set_storm_crow'],
  ['agnis',         'set_adamantine'],
  ['broy',          'set_adamantine'],
  ['chrono',        'set_red_wing'],
  ['semeden',       'set_red_wing'],
  ['ophion',        'set_mystery'],
  ['vega',          'set_sacred_fire'],
  ['chamer',        'set_sacred_fire']
];

const SET_GLB_ALIASES = {
  set_violent_wind: 'set_mystery'
};

const ITEM_GLB_ALIASES = {
  sword_archangel:    'wpn_archangel_sword',
  sword_bone_blade:   'wpn_bone_blade',
  sword_knight_blade: 'wpn_knight_blade',
  sword_flameberge:   'wpn_flameberge',
  sword_destruction:  'wpn_destruction_sword',
  sword_lightning:    'wpn_lightning_sword',
  sword_crystal:      'wpn_crystal_sword',
  sword_short:        'wpn_short_sword',
  staff_kundun:       'wpn_kundun_staff',
  staff_archangel:    'wpn_archangel_staff',
  bow_archangel:      'wpn_archangel_bow',
  scepter_archangel:  'wpn_archangel_scepter',
  shield_dragon:      'shd_dragon',
  shield_plate:       'shd_plate',
  shield_buckler:     'shd_buckler'
};

/** Maps legacy / tier-alias set IDs (e.g. set_dragon_knight) to an existing GLB filename stem. */
export function normalizeSetGlbId(setId) {
  if (!setId || typeof setId !== 'string') return null;
  const k = setId.trim();
  return SET_GLB_ALIASES[k] || k;
}

/** Maps legacy weapon/shield model aliases (e.g. sword_archangel) to an existing GLB filename stem. */
export function normalizeItemGlbKey(itemKey) {
  if (!itemKey || typeof itemKey !== 'string') return null;
  const k = itemKey.trim();
  return ITEM_GLB_ALIASES[k] || k;
}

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

  if (slot === 'helm' || slot === 'armor' || slot === 'pants' || slot === 'gloves' || slot === 'boots') {
    let nameSet = null;
    if (lowName) {
      for (const [needle, setId] of ARMOR_NAME_TO_SET) {
        if (lowName.includes(needle)) { nameSet = setId; break; }
      }
      if (!nameSet && classId === 'sum' && /\bancient\b/.test(lowName)) nameSet = 'set_ancient';
    }
    if (item.setId) {
      // Preserve explicit setId (including aliases like set_dragon_knight) unless the item's own name clearly contradicts it!
      if (!nameSet || normalizeSetGlbId(item.setId) === nameSet) {
        return { setId: item.setId };
      }
      return { setId: nameSet };
    }
    if (nameSet) return { setId: nameSet };
    const tiers = CLASS_ARMOR_TIERS[classId] || CLASS_ARMOR_TIERS.dk;
    const estLv = Math.max(1, item.reqLv || Math.round((item.iLvl || 1) / 1.5));
    let best = tiers[0];
    for (const t of tiers) if (estLv >= t.minLv) best = t;
    return { setId: best.setId };
  }

  if (slot === 'weapon') {
    let nameHit = lowName ? WEAPON_NAME_MAP.get(lowName) || null : null;
    if (!nameHit && lowName) {
      for (const [k, v] of WEAPON_NAME_MAP.entries()) {
        if (lowName.includes(k)) { nameHit = v; break; }
      }
    }
    if (item.modelKey) {
      if (!nameHit || normalizeItemGlbKey(item.modelKey) === nameHit.modelKey) {
        return { modelKey: item.modelKey, weaponKind: item.weaponKind || nameHit?.kind || 'sword' };
      }
      return { modelKey: nameHit.modelKey, weaponKind: nameHit.kind };
    }
    if (nameHit) return { modelKey: nameHit.modelKey, weaponKind: nameHit.kind };
    const list = WEAPON_CATALOG[classId] || WEAPON_CATALOG.dk;
    const estLv = Math.max(1, item.reqLv || Math.round((item.iLvl || 1) / 1.5));
    const idx = Math.min(list.length - 1, Math.floor((estLv / 62) * list.length));
    return { modelKey: list[idx].modelKey, weaponKind: list[idx].kind };
  }

  if (slot === 'offhand') {
    let nameHit = lowName ? OFFHAND_NAME_MAP.get(lowName) || null : null;
    if (!nameHit && lowName) {
      for (const [k, v] of OFFHAND_NAME_MAP.entries()) {
        if (lowName.includes(k)) { nameHit = v; break; }
      }
    }
    if (item.modelKey) {
      if (!nameHit || normalizeItemGlbKey(item.modelKey) === nameHit.modelKey) {
        return { modelKey: item.modelKey };
      }
      return { modelKey: nameHit.modelKey };
    }
    if (nameHit) return { modelKey: nameHit.modelKey };
    const list = OFFHAND_CATALOG[classId] || OFFHAND_CATALOG.dk;
    const estLv = Math.max(1, item.reqLv || Math.round((item.iLvl || 1) / 1.5));
    const idx = Math.min(list.length - 1, Math.floor((estLv / 62) * list.length));
    return { modelKey: list[idx].modelKey };
  }

  if (slot === 'wings') {
    const tier = Math.max(1, Math.min(3, item.wingsTier || 1));
    // Always resolve iconic class-named wings/capes to their true 3D model (auto-migrates legacy saves!)
    if (lowName.includes('ceniza')) return { wingKey: 'wing_ceniza_viva', wingsTier: 3 };
    if (lowName.includes('emperor')) return { wingKey: 'cape_emperor', wingsTier: 3 };
    if (lowName.includes('lord of the cape') || lowName.includes('cloak of death')) return { wingKey: 'cape_death', wingsTier: 3 };
    if (lowName.includes('cape of lord')) return { wingKey: 'cape_lord', wingsTier: tier };
    if (lowName.includes('cloak of warrior')) return { wingKey: 'cape_warrior', wingsTier: tier };
    if (lowName.includes('dimension')) return { wingKey: 'wing_dimension', wingsTier: 3 };
    if (lowName.includes('despair')) return { wingKey: 'wing_despair', wingsTier: 2 };
    if (lowName.includes('curse')) return { wingKey: 'wing_curse', wingsTier: 1 };
    if (lowName.includes('ruin')) return { wingKey: 'wing_ruin', wingsTier: 3 };
    if (lowName.includes('darkness')) return { wingKey: 'wing_darkness', wingsTier: 2 };
    if (item.wingKey) return { wingKey: item.wingKey, wingsTier: tier };
    if (lowName.includes('storm')) return { wingKey: 'wing_storm', wingsTier: 3 };
    if (lowName.includes('eternal')) return { wingKey: 'wing_eternal', wingsTier: 3 };
    if (lowName.includes('illusion')) return { wingKey: 'wing_illusion', wingsTier: 3 };
    if (lowName.includes('dragon')) return { wingKey: 'wing_dragon', wingsTier: 2 };
    if (lowName.includes('soul')) return { wingKey: 'wing_soul', wingsTier: 2 };
    if (lowName.includes('spirit')) return { wingKey: 'wing_spirit', wingsTier: 2 };
    if (lowName.includes('fairy') || lowName.includes('elf')) return { wingKey: 'wing_fairy', wingsTier: 1 };
    if (lowName.includes('heaven')) return { wingKey: 'wing_heaven', wingsTier: 1 };
    if (lowName.includes('satan')) return { wingKey: 'wing_satan', wingsTier: 1 };
    const byT = WINGS_BY_CLASS_TIER[tier] || WINGS_BY_CLASS_TIER[1];
    const picked = byT[classId] || byT.def;
    return { wingKey: picked.wingKey, wingsTier: tier };
  }

  return null;
}

export function getActiveTransmogList(transmog = null) {
  const tm = transmog && typeof transmog === 'object' ? transmog : {};
  const list = [];
  if (tm.hideHelm) list.push({ slot: 'helm', key: null, label: 'Yelmo oculto' });
  const slots = [
    ['helm', 'Yelmo', 'set'],
    ['armor', 'Pechera', 'set'],
    ['pants', 'Pantalones', 'set'],
    ['gloves', 'Guantes', 'set'],
    ['boots', 'Botas', 'set'],
    ['weapon', 'Arma', 'weapon'],
    ['offhand', 'Mano Izq.', 'offhand'],
    ['wings', 'Alas/Capa', 'wings']
  ];
  for (const [slot, slotLabel, kind] of slots) {
    if (slot === 'helm' && tm.hideHelm) continue;
    if (tm[slot]) {
      list.push({ slot, key: tm[slot], label: `${slotLabel}: ${getWardrobeAppearanceLabel(kind, tm[slot])}` });
    }
  }
  return list;
}

export const MOUNT_KEY_BY_PET_ID = {
  fenrir_red:   'mount_fenrir_red',
  fenrir_black: 'mount_fenrir_black',
  fenrir_blue:  'mount_fenrir_blue',
  fenrir_gold:  'mount_fenrir_gold',
  dark_horse:   'mount_dark_horse',
  uniria:       'mount_uniria',
  dinorant:     'mount_dinorant'
};

export function getMountVisualForPet(petOrId) {
  const rawId = typeof petOrId === 'string'
    ? petOrId
    : (petOrId?.petId || petOrId?.id || '');
  let petId = String(rawId || '').trim().toLowerCase();
  if (!petId && petOrId && typeof petOrId === 'object' && petOrId.name) {
    const nm = String(petOrId.name).toLowerCase();
    if (nm.includes('fenrir')) {
      petId = nm.includes('dorado') || nm.includes('gold') ? 'fenrir_gold'
        : nm.includes('negro') || nm.includes('black') ? 'fenrir_black'
        : nm.includes('azul') || nm.includes('blue') ? 'fenrir_blue'
        : 'fenrir_red';
    } else if (nm.includes('dark horse') || nm.includes('corcel')) {
      petId = 'dark_horse';
    } else if (nm.includes('dinorant')) {
      petId = 'dinorant';
    } else if (nm.includes('uniria')) {
      petId = 'uniria';
    }
  }
  const mountKey = MOUNT_KEY_BY_PET_ID[petId] || null;
  const mountFamily = !mountKey ? null
    : petId.startsWith('fenrir_') ? 'fenrir'
    : petId === 'dark_horse' ? 'horse'
    : 'ride';
  return { petId: petId || null, mountKey, mountFamily };
}

export function getEquipmentVisuals(equipment, classId = 'dk', transmog = null) {
  const eq = equipment || {};
  const tm = transmog && typeof transmog === 'object' ? transmog : {};
  const baseSet = `base_${classId}`;
  const helmVis   = resolveItemVisual(eq.helm, classId);
  const armorVis  = resolveItemVisual(eq.armor, classId);
  const pantsVis  = resolveItemVisual(eq.pants, classId);
  const glovesVis = resolveItemVisual(eq.gloves, classId);
  const bootsVis  = resolveItemVisual(eq.boots, classId);
  const wpnVis    = resolveItemVisual(eq.weapon, classId);
  const offVis    = resolveItemVisual(eq.offhand, classId);
  const wingVis   = resolveItemVisual(eq.wings, classId);
  const mountVis  = getMountVisualForPet(eq.pet);

  // Transmog only applies to slots that actually have an item equipped (never renders ghost armor over empty slots!).
  // For pants: only inherit armorSet on true pre-Phase-1 legacy saves that lacked the `pants` property altogether.
  const hasPantsKey = Object.prototype.hasOwnProperty.call(eq, 'pants');
  const normArmorTm = normalizeSkinId(tm.armor);
  const isFullSkin = typeof normArmorTm === 'string' && normArmorTm.startsWith('skin_');
  const helmSet   = tm.hideHelm ? baseSet : (eq.helm ? (tm.helm || helmVis?.setId || baseSet) : baseSet);
  const armorSet  = isFullSkin ? normArmorTm : (eq.armor ? (normArmorTm || armorVis?.setId || baseSet) : baseSet);
  const pantsSet  = eq.pants
    ? (tm.pants || pantsVis?.setId || baseSet)
    : (!hasPantsKey && eq.armor ? armorSet : baseSet);
  const glovesSet = eq.gloves ? (tm.gloves || glovesVis?.setId || baseSet) : baseSet;
  const bootsSet  = eq.boots  ? (tm.boots  || bootsVis?.setId  || baseSet) : baseSet;
  const weaponKey = eq.weapon ? (tm.weapon || wpnVis?.modelKey || null) : null;
  const offhandKey = eq.offhand ? (tm.offhand || offVis?.modelKey || null) : null;
  const wingKey   = eq.wings ? (tm.wings || wingVis?.wingKey || null) : null;

  return {
    classId,
    baseSet,
    helmSet,
    armorSet,
    pantsSet,
    glovesSet,
    bootsSet,
    helmPlus:    tm.hideHelm || !eq.helm ? 0 : (eq.helm.plus || 0),
    armorPlus:   eq.armor?.plus   || 0,
    pantsPlus:   eq.pants ? (eq.pants.plus || 0) : (!hasPantsKey ? (eq.armor?.plus || 0) : 0),
    glovesPlus:  eq.gloves?.plus  || 0,
    bootsPlus:   eq.boots?.plus   || 0,
    helmRarity:   tm.hideHelm || !eq.helm ? 'common' : (eq.helm.rarity || 'common'),
    armorRarity:  eq.armor?.rarity  || 'common',
    pantsRarity:  eq.pants ? (eq.pants.rarity || 'common') : (!hasPantsKey ? (eq.armor?.rarity || 'common') : 'common'),
    glovesRarity: eq.gloves?.rarity || 'common',
    bootsRarity:  eq.boots?.rarity  || 'common',
    weaponKey,
    weaponKind:  eq.weapon ? (wpnVis?.weaponKind || 'sword') : 'unarmed',
    weaponPlus:  eq.weapon?.plus  || 0,
    weaponRarity: eq.weapon?.rarity || 'common',
    weaponColor: eq.weapon ? (RARITIES[eq.weapon.rarity]?.color || '#f8fafc') : '#f8fafc',
    offhandKey,
    offhandPlus: eq.offhand?.plus || 0,
    offhandRarity: eq.offhand?.rarity || 'common',
    wingKey,
    wingsTier:   eq.wings ? (wingVis?.wingsTier || 0) : 0,
    wingPlus:    eq.wings?.plus || 0,
    wingRarity:  eq.wings?.rarity || 'common',
    wingColor:   eq.wings?.wingColor || null,
    petId:       mountVis.petId,
    mountKey:    mountVis.mountKey,
    mountFamily: mountVis.mountFamily
  };
}

export function getEquipmentVisualSummary(equipment, classId = 'dk', transmog = null) {
  const v = getEquipmentVisuals(equipment, classId, transmog);
  return {
    h: v.helmSet, a: v.armorSet, p: v.pantsSet, g: v.glovesSet, b: v.bootsSet,
    hp: v.helmPlus, ap: v.armorPlus, pp: v.pantsPlus, gp: v.glovesPlus, bp: v.bootsPlus,
    w: v.weaponKey, wk: v.weaponKind, wp: v.weaponPlus,
    o: v.offhandKey, op: v.offhandPlus,
    wg: v.wingKey, wt: v.wingsTier, wc: v.wingColor,
    pt: v.petId || null, mt: v.mountKey || null
  };
}

let nextItemUid = 1000;

export function makeItemUid() {
  return 'itm_' + Date.now().toString(36) + '_' + (++nextItemUid).toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

export function createWingsItem(tier = 1, classId = 'dk') {
  const t = Math.max(1, Math.min(3, tier));
  const w = WINGS_CATALOG[t - 1];
  const clsWing = (WINGS_BY_CLASS_TIER[t] && (WINGS_BY_CLASS_TIER[t][classId] || WINGS_BY_CLASS_TIER[t].def)) || { wingKey: 'wing_dragon', name: w.name, color: w.color, allowed: null };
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
    allowedClasses: Array.isArray(clsWing.allowed) ? [...clsWing.allowed] : null,
    wingsTier: t,
    wingKey: clsWing.wingKey,
    wingColor: clsWing.color,
    stats: { ap: w.ap, sp: w.sp, armor: w.armor, hp: w.hp, crit: t * 3, haste: t * 3, moveSpd: w.moveSpd, dmgRed: w.dmgRed, excRate: t === 3 ? 12 : t * 3 },
    excOptions: t === 3 ? [EXC_OPTIONS[0], EXC_OPTIONS[3], EXC_OPTIONS[4]] : t === 2 ? [EXC_OPTIONS[3], EXC_OPTIONS[4]] : [],
    flavor: w.desc,
    value: t === 1 ? 2500 : t === 2 ? 12000 : 45000
  };
}

export function createPetItem(petId = 'guardian_angel', { bind = 'BoE', plus = 0 } = {}) {
  const def = PET_CATALOG.find(p => p.id === petId) || PET_CATALOG[0];
  return {
    uid: makeItemUid(),
    name: def.name,
    slot: 'pet',
    petId: def.id,
    icon: def.icon || 'pet',
    rarity: def.rarity,
    reqLv: def.reqLv,
    iLvl: def.iLvl,
    plus,
    luck: def.rarity === 'legendary' || def.rarity === 'epic',
    addOpt: 0,
    bind: bind || (def.rarity === 'legendary' ? 'BoP' : 'BoE'),
    allowedClasses: Array.isArray(def.allowed) ? [...def.allowed] : null,
    stats: { ...def.stats },
    excOptions: [],
    flavor: def.desc,
    value: def.value
  };
}

export function createTrinketItem(trinketId = 'pendant_lighting', { bind = null, plus = 0, rng = Math.random } = {}) {
  const def = TRINKET_CATALOG.find(t => t.id === trinketId) || TRINKET_CATALOG[0];
  const rar = RARITIES[def.rarity] || RARITIES.rare;
  const excOptions = [];
  if (def.rarity === 'epic' || def.rarity === 'legendary') {
    const pool = [...EXC_OPTIONS];
    const cnt = def.rarity === 'legendary' ? 2 : 1;
    for (let i = 0; i < cnt && pool.length > 0; i++) {
      excOptions.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    }
  }
  return {
    uid: makeItemUid(),
    name: def.name,
    slot: 'trinket',
    trinketId: def.id,
    rarity: def.rarity,
    reqLv: def.reqLv,
    iLvl: def.iLvl,
    plus,
    luck: rar.excCount >= 2,
    addOpt: def.rarity === 'legendary' ? 8 : 0,
    bind: bind || (def.rarity === 'legendary' ? 'BoP' : 'BoE'),
    allowedClasses: null,
    stats: { ...def.stats },
    proc: def.proc ? { ...def.proc } : null,
    excOptions,
    flavor: def.proc?.desc || 'Abalorio místico del Continente de MU.',
    value: def.value
  };
}

export function generateItem({ level = 1, classId = 'dk', slot = null, rarity = null, forcedName = null, forcedSetId = null, forcedModelKey = null, bind = null, plus = 0, origin = null, rng = Math.random } = {}) {
  const validOrigin = ['world', 'dungeon', 'mythic', 'raid'].includes(origin) ? origin : null;
  const slotKeys = ['weapon', 'offhand', 'helm', 'armor', 'pants', 'gloves', 'boots', 'ring'];
  const chosenSlot = slot || slotKeys[Math.floor(rng() * slotKeys.length)];

  if (chosenSlot === 'trinket') {
    const lv = Math.max(1, Math.min(60, Math.round(level)));
    const eligible = TRINKET_CATALOG.filter(t => t.reqLv <= lv + 6);
    const pool = eligible.length ? eligible : [TRINKET_CATALOG[0]];
    const picked = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
    const tr = createTrinketItem(picked.id, { bind: bind || 'BoE', plus, rng });
    if (validOrigin) tr.origin = validOrigin;
    return tr;
  }

  if (chosenSlot === 'pet') {
    const lv = Math.max(1, Math.min(60, Math.round(level)));
    const eligible = PET_CATALOG.filter(p => p.reqLv <= lv + 6 && (!p.allowed || p.allowed.includes(classId)));
    const pool = eligible.length ? eligible : [PET_CATALOG[0]];
    const picked = pool[Math.floor(rng() * pool.length)];
    const pt = createPetItem(picked.id, { bind: bind || 'BoE', plus });
    if (validOrigin) pt.origin = validOrigin;
    return pt;
  }

  let chosenRarity = rarity;
  if (!chosenRarity) {
    const r = rng();
    if (r < 0.03) chosenRarity = 'legendary';
    else if (r < 0.13) chosenRarity = 'epic';
    else if (r < 0.36) chosenRarity = 'rare';
    else if (r < 0.72) chosenRarity = 'uncommon';
    else chosenRarity = 'common';
  }

  const rar = RARITIES[chosenRarity] || RARITIES.common;
  const lv = Math.max(1, Math.min(60, Math.round(level)));
  const iLvl = Math.round(lv * 1.45 * rar.mult);

  let name = forcedName;
  let ancientSet = null;
  let setId = forcedSetId || null;
  let modelKey = forcedModelKey || null;
  let weaponKind = null;
  let allowedClasses = null;
  let item380 = false;
  let isSocket = false;

  if (chosenSlot === 'weapon') {
    const list = WEAPON_CATALOG[classId] || WEAPON_CATALOG.dk;
    const idx = Math.min(list.length - 1, Math.floor((lv / 62) * list.length) + (chosenRarity === 'legendary' ? 1 : 0));
    const entry = list[Math.min(list.length - 1, idx)];
    if (!name) name = entry.name;
    if (!modelKey) modelKey = entry.modelKey;
    weaponKind = entry.kind;
    allowedClasses = Array.isArray(entry.allowed) ? [...entry.allowed] : [classId];
    item380 = !!entry.item380;
    isSocket = !!entry.isSocket;
  } else if (chosenSlot === 'offhand') {
    const list = OFFHAND_CATALOG[classId] || OFFHAND_CATALOG.dk;
    const idx = Math.min(list.length - 1, Math.floor((lv / 62) * list.length));
    const entry = list[idx];
    if (!name) name = entry.name;
    if (!modelKey) modelKey = entry.modelKey;
    allowedClasses = Array.isArray(entry.allowed) ? [...entry.allowed] : [classId];
    item380 = !!entry.item380;
    isSocket = !!entry.isSocket;
  } else if (chosenSlot === 'ring') {
    const rings = ['Ring of Ice', 'Ring of Poison', 'Ring of Fire', 'Ring of Earth', 'Ring of Wind', 'Ring of Magic', 'Anillo de Kundun'];
    if (!name) name = rings[Math.min(rings.length - 1, Math.floor((lv / 62) * rings.length))];
    allowedClasses = null;
  } else {
    const tiers = CLASS_ARMOR_TIERS[classId] || CLASS_ARMOR_TIERS.dk;
    let tier = tiers[0];
    for (const t of tiers) if (lv >= t.minLv) tier = t;
    if (forcedSetId) {
      const match = tiers.find(t => t.setId === forcedSetId);
      if (match) tier = match;
    }
    setId = setId || tier.setId;
    allowedClasses = Array.isArray(tier.allowed) ? [...tier.allowed] : [classId];
    item380 = !!tier.item380;
    isSocket = !!tier.isSocket;
    const pieceName = (SLOTS[chosenSlot] || SLOTS.armor).name;
    if (!name) {
      const ancList = Array.isArray(tier.ancient) ? tier.ancient : (tier.ancient ? [tier.ancient] : []);
      if ((chosenRarity === 'epic' || chosenRarity === 'legendary') && ancList.length > 0) {
        ancientSet = ancList[Math.floor(rng() * ancList.length)];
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
  } else if (chosenSlot === 'pants') {
    stats.armor = Math.round(baseScale * 1.32);
    stats.hp = Math.round(baseScale * 2.85);
    stats.haste = Math.round(rar.mult * 1.3);
  } else {
    stats.armor = Math.round(baseScale * 1.35);
    stats.hp = Math.round(baseScale * 3.1);
    stats.haste = Math.round(rar.mult * 1.5);
  }

  const excOptions = [];
  const pool = [...EXC_OPTIONS];
  for (let i = 0; i < rar.excCount && pool.length > 0; i++) {
    const idx = Math.floor(rng() * pool.length);
    excOptions.push(pool.splice(idx, 1)[0]);
  }

  const itemBind = bind || (chosenRarity === 'epic' || chosenRarity === 'legendary' ? 'BoP' : 'BoE');
  const luck = rng() < (0.35 + rar.excCount * 0.15);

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
    allowedClasses,
    ...(validOrigin ? { origin: validOrigin } : {}),
    ...(item380 ? { item380: true } : {}),
    ...(isSocket ? { isSocket: true, sockets: Array(rng() < 0.35 ? 3 : 2).fill(null) } : {}),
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
    { id: 'exc_harm',  label: 'Harmony: Tasa Excelente +8%',      stat: 'excRate',  val: 8 },
    { id: 'pvp_atk',   label: 'Harmony: Tasa Ataque PvP (+24 AP/SP)', stat: 'ap',   val: 24, stat2: 'sp', val2: 24 }
  ],
  armor: [
    { id: 'dd_harm',     label: 'Harmony: Reducción de Daño +6%',    stat: 'dmgRed',  val: 0.06 },
    { id: 'sd_ratio',    label: 'Harmony: Escudo SD Máximo +160',    stat: 'sdMax',   val: 160 },
    { id: 'sd_regen',    label: 'Harmony: Regeneración SD +6%/s',    stat: 'sdRegen', val: 0.06 },
    { id: 'pvp_def',     label: 'Harmony: Defensa & Evasión +5%',    stat: 'dodge',   val: 5 },
    { id: 'max_hp_harm', label: 'Harmony: Vida Máxima +180 HP',      stat: 'hp',      val: 180 }
  ]
};

export function rollHarmonyOption(item) {
  const pool = item?.slot === 'weapon' ? HARMONY_OPTIONS.weapon : HARMONY_OPTIONS.armor;
  const curId = item?.harmonyOpt?.id;
  const filtered = pool.filter(o => o.id !== curId);
  const src = filtered.length ? filtered : pool;
  return { ...src[Math.floor(Math.random() * src.length)] };
}

// Authentic MU Season 6 Level 380 Purple PvP Options (ItemAddOption.txt)
export const PVP380_OPTIONS = {
  weapon: {
    id: 'pvp380_wpn',
    label: 'Opción 380 PvP: Daño de Habilidad +10%, Ignorar SD +12% & Crítico +4%',
    stats: { skillDmg: 0.10, sdBypass: 0.12, crit: 4 }
  },
  armor: {
    id: 'pvp380_arm',
    label: 'Opción 380 PvP: Auto-Regeneración SD +5%/s, Escudo SD +140 & Mitigación +5%',
    stats: { sdRegen: 0.05, sdMax: 140, dmgRed: 0.05 }
  }
};

export function rollPvp380Option(item) {
  const isWpn = item?.slot === 'weapon';
  const base = isWpn ? PVP380_OPTIONS.weapon : PVP380_OPTIONS.armor;
  return { id: base.id, label: base.label, stats: { ...base.stats } };
}

// Authentic MU Season 4-6 Socket System (6 Seed Sphere Elements + Socket Package Bonus)
export const SEED_SPHERES = {
  fire:      { id: 'fire',      name: 'Seed Sphere (Fuego)',   short: 'Fuego',   color: '#ef4444', target: 'weapon', desc: 'Arma: +28 AP/SP y +6% Daño de Habilidad',        weaponStats: { ap: 28, sp: 28, skillDmg: 0.06 }, armorStats: { ap: 12, sp: 12 } },
  lightning: { id: 'lightning', name: 'Seed Sphere (Rayo)',    short: 'Rayo',    color: '#facc15', target: 'weapon', desc: 'Arma: +6% Tasa Excelente y +5% Crítico',         weaponStats: { excRate: 6, crit: 5 },            armorStats: { crit: 3 } },
  ice:       { id: 'ice',       name: 'Seed Sphere (Hielo)',   short: 'Hielo',   color: '#38bdf8', target: 'weapon', desc: 'Arma: +12% Daño Crítico y +4% Celeridad',        weaponStats: { critDmg: 0.12, haste: 4 },        armorStats: { armor: 24 } },
  water:     { id: 'water',     name: 'Seed Sphere (Agua)',    short: 'Agua',    color: '#60a5fa', target: 'armor',  desc: 'Armadura: -5% Daño Recibido y +34 DEF',          armorStats: { dmgRed: 0.05, armor: 34 },        weaponStats: { dmgRed: 0.02 } },
  wind:      { id: 'wind',      name: 'Seed Sphere (Viento)',  short: 'Viento',  color: '#4ade80', target: 'armor',  desc: 'Armadura: +160 HP, +5% HP Máx y +3% Robo Vida',  armorStats: { hp: 160, hpPct: 0.05, leech: 0.03 }, weaponStats: { haste: 4 } },
  earth:     { id: 'earth',     name: 'Seed Sphere (Tierra)',  short: 'Tierra',  color: '#d97706', target: 'armor',  desc: 'Armadura: +180 Escudo SD y +4% Regeneración SD', armorStats: { sdMax: 180, sdRegen: 0.04 },      weaponStats: { hp: 90 } }
};

export const SEED_SPHERE_KEYS = Object.keys(SEED_SPHERES);

export function calcSocketBonus(item) {
  if (!item?.isSocket || !Array.isArray(item.sockets)) return null;
  const filled = item.sockets.filter(Boolean);
  if (filled.length < 3) return null;
  const set = new Set(filled);
  if (item.slot === 'weapon') {
    if (set.has('fire') && set.has('lightning') && set.has('ice')) {
      return {
        id: 'sock_wpn_trinity',
        label: 'Bono Socket (Fuego+Rayo+Hielo): +12% Daño Habilidad & +5% Crítico',
        stats: { skillDmg: 0.12, crit: 5 }
      };
    }
  } else {
    if (set.has('water') && set.has('wind') && set.has('earth')) {
      return {
        id: 'sock_arm_trinity',
        label: 'Bono Socket (Agua+Viento+Tierra): +10% Vida Máx & +42 DEF',
        stats: { hpPct: 0.10, armor: 42 }
      };
    }
  }
  // Generic 3-socket harmony bonus for mixed combinations
  return {
    id: 'sock_mixed_3',
    label: 'Bono Socket Triple (3/3): +5% Daño Total & +80 HP',
    stats: { dmgMult: 0.05, hp: 80 }
  };
}

// WoW Gathering & Crafting Materials + Profession Recipes
export const MATERIALS_INFO = {
  ore:     { id: 'ore',     name: 'Mineral de Mithril',   short: 'Mineral',  color: '#94a3b8', icon: 'shield', desc: 'Extraído de Vetas en Dungeon, Lost Tower, Tarkan y Kanturu.' },
  crystal: { id: 'crystal', name: 'Cristal Elemental',    short: 'Cristal',  color: '#38bdf8', icon: 'gem',    desc: 'Fragmento puro de vetas de alta pureza para forjar Seed Spheres.' },
  herb:    { id: 'herb',    name: 'Hierba Arcana',        short: 'Hierba',   color: '#4ade80', icon: 'sparkle',desc: 'Recolectada en Lorencia, Elbeland, Noria y Atlans.' },
  essence: { id: 'essence', name: 'Esencia de Flor Viva', short: 'Esencia',  color: '#c084fc', icon: 'orb',    desc: 'Néctar raro de hierbas mágicas para Frascos y Aceites de Banda.' }
};

export const PROFESSION_RECIPES = [
  // Alquimia (Herboristería -> Frascos y Aceites WoW)
  {
    id: 'alch_flask_war', prof: 'alchemy', name: 'Frasco de Furia (Alquimia)',
    desc: 'Aplica inmediatamente el buff Frasco de Furia (10 min: +16% Daño Total, +15% HP Máx).',
    cost: { herb: 3, essence: 1, zen: 150 },
    kind: 'buff', buffColor: '#fb923c',
    buff: { id: 'flask_war', name: 'Frasco de Furia (Alquimia)', dur: 600, dmgMult: 1.16, hpMult: 1.15 }
  },
  {
    id: 'alch_flask_def', prof: 'alchemy', name: 'Frasco de Titán (Alquimia)',
    desc: 'Aplica inmediatamente el buff Frasco de Titán (10 min: +25% Armadura, -12% Daño Recibido).',
    cost: { herb: 3, essence: 1, zen: 150 },
    kind: 'buff', buffColor: '#38bdf8',
    buff: { id: 'flask_def', name: 'Frasco de Titán (Alquimia)', dur: 600, armorMult: 1.25, dmgTakenMult: 0.88 }
  },
  {
    id: 'alch_weapon_oil', prof: 'alchemy', name: 'Aceite de Arma Afilado (Alquimia)',
    desc: 'Recubre tu arma durante 15 min: +12% Daño Total y +6% Golpe Crítico (compatible con Frascos).',
    cost: { herb: 4, essence: 2, zen: 300 },
    kind: 'buff', buffColor: '#facc15',
    buff: { id: 'weapon_oil', name: 'Aceite de Arma Afilado', dur: 900, dmgMult: 1.12, critFlat: 6 }
  },
  {
    id: 'alch_pots', prof: 'alchemy', name: 'Destilar Lote de Pociones (+6 HP / +6 MP / +4 SD)',
    desc: 'Transforma hierbas comunes en suministros completos para mazmorras y bandas.',
    cost: { herb: 2, zen: 60 },
    kind: 'pots', hp: 6, mp: 6, sd: 4
  },
  // Joyería / Ensamblaje (Minería -> Seed Spheres & Harmony)
  ...SEED_SPHERE_KEYS.map(el => ({
    id: `jc_seed_${el}`,
    prof: 'jewelcraft',
    name: `Ensamblar ${SEED_SPHERES[el].name}`,
    desc: `${SEED_SPHERES[el].desc} (Engarzable en armas/armaduras Socket).`,
    cost: { ore: 3, crystal: 1, chaos: 1, zen: 450 },
    kind: 'seed_sphere',
    element: el
  })),
  {
    id: 'jc_refine_harmony', prof: 'jewelcraft', name: 'Refinar Piedra de Armonía (+1 Jewel of Harmony)',
    desc: 'Sintetiza minerales y cristales de Kanturu en una Jewel of Harmony pura.',
    cost: { ore: 5, crystal: 2, zen: 600 },
    kind: 'jewel', jewel: 'harmony', qty: 1
  }
];

export const SET_LABELS = {
  set_leather: 'Leather', set_bronze: 'Bronze', set_scale: 'Scale', set_brass: 'Brass',
  set_plate: 'Plate', set_dragon: 'Dragon', set_black_dragon: 'Black Dragon',
  set_dark_phoenix: 'Dark Phoenix', set_ashcrow: 'Ashcrow', set_great_dragon: 'Great Dragon',
  set_dragon_knight: 'Dragon Knight', set_brave: 'Brave', set_titan: 'Titan',
  set_ceniza_viva: 'Dragon III — Ceniza Viva',
  set_pad: 'Pad', set_bone: 'Bone', set_sphinx: 'Sphinx', set_legendary: 'Legendary',
  set_grand_soul: 'Grand Soul', set_eclipse: 'Eclipse', set_dark_soul: 'Dark Soul',
  set_venom_mist: 'Venom Mist', set_hades: 'Hades',
  set_vine: 'Vine', set_silk: 'Silk', set_wind: 'Wind', set_spirit: 'Spirit',
  set_guardian: 'Guardian', set_divine: 'Divine', set_iris: 'Iris', set_red_spirit: 'Red Spirit',
  set_sylphid_ray: 'Sylphid Ray', set_faith: 'Faith', set_seraphim: 'Seraphim',
  set_storm_crow: 'Storm Crow', set_thunder_hawk: 'Thunder Hawk', set_valiant: 'Valiant',
  set_hurricane: 'Hurricane', set_volcano: 'Volcano', set_destroy: 'Destroy', set_phantom: 'Phantom',
  set_light_plate: 'Light Plate', set_adamantine: 'Adamantine', set_dark_steel: 'Dark Steel',
  set_glorious: 'Glorious', set_dark_master: 'Dark Master', set_sunlight: 'Sunlight', set_royal: 'Royal',
  set_mystery: 'Violent Wind', set_red_wing: 'Red Wing', set_ancient: 'Ancient',
  set_demonic: 'Demonic', set_lilium: 'Lilium', set_storm_blitz: 'Storm Blitz', set_queen: 'Queen',
  set_sacred_fire: 'Sacred Fire', set_storm_hard: 'Storm Hard', set_piercing: 'Piercing',
  set_phoenix_soul: 'Phoenix Soul',
  skin_shadow_shinobi: 'Skin Custom: Shinobi Sombrío',
  skin_crimson_nightmare: 'Skin Custom: Pesadilla Carmesí',
  skin_bann: 'Skin Custom: Inmortal Escarlata',
  skin_breeder: 'Skin Custom: Cazador Épico'
};

export const LEGACY_SKIN_ALIASES = Object.freeze({
  skin_sasuke: 'skin_shadow_shinobi',
  skin_freddy: 'skin_crimson_nightmare'
});

export function normalizeSkinId(skinId) {
  if (typeof skinId !== 'string') return skinId;
  return LEGACY_SKIN_ALIASES[skinId] || skinId;
}

export const LOUIS_CUSTOM_SKINS = [
  { id: 'skin_shadow_shinobi',    name: 'Shinobi Sombrío',   color: '#818cf8' },
  { id: 'skin_crimson_nightmare', name: 'Pesadilla Carmesí', color: '#ef4444' },
  { id: 'skin_bann',              name: 'Inmortal Escarlata', color: '#f43f5e' },
  { id: 'skin_breeder',           name: 'Cazador Épico',     color: '#38bdf8' }
];

export const LOUIS_CLIENT_WINGS = ['wing_rf_cape', 'wing_rf_master_cloak', 'wing_condor'];

export const WING_LABELS = {
  wing_satan: 'Wings of Satan',
  wing_heaven: 'Wings of Heaven',
  wing_fairy: 'Wings of Elf',
  wing_dragon: 'Wings of Dragon',
  wing_soul: 'Wings of Soul',
  wing_spirit: 'Wings of Spirits',
  wing_storm: 'Wing of Storm',
  wing_eternal: 'Wing of Eternal',
  wing_illusion: 'Wing of Illusion',
  wing_ceniza_viva: 'Alas de Ceniza Viva (Dragon III)',
  cape_lord: 'Cape of Lord',
  cape_emperor: 'Cape of Emperor',
  cape_warrior: 'Cloak of Warrior',
  cape_death: 'Lord of the Cape (Cloak of Death)',
  wing_curse: 'Wing of Curse',
  wing_despair: 'Wing of Despair',
  wing_dimension: 'Wing of Dimension',
  wing_darkness: 'Wings of Darkness',
  wing_ruin: 'Wing of Ruin',
  wing_rf_cape: 'Capa del Luchador (Cliente S6)',
  wing_rf_master_cloak: 'Manto Maestro RF (Cliente S6)',
  wing_condor: 'Alas del Cóndor S6'
};

export function createDefaultWardrobe() {
  return { sets: [], weapons: [], offhands: [], wings: [] };
}

export function extractWardrobeFromItems(items = [], classId = 'dk') {
  const sets = new Set();
  const weapons = new Set();
  const offhands = new Set();
  const wings = new Set();
  for (const itm of items) {
    if (!itm || typeof itm !== 'object' || itm.isBox || itm.slot === 'box') continue;
    const vis = resolveItemVisual(itm, classId);
    if (!vis) continue;
    if (['helm', 'armor', 'pants', 'gloves', 'boots'].includes(itm.slot) && vis.setId && !vis.setId.startsWith('base_')) {
      sets.add(vis.setId);
    } else if (itm.slot === 'weapon' && vis.modelKey) {
      weapons.add(vis.modelKey);
    } else if (itm.slot === 'offhand' && vis.modelKey) {
      offhands.add(vis.modelKey);
    } else if (itm.slot === 'wings' && vis.wingKey) {
      wings.add(vis.wingKey);
    }
  }
  return { sets: [...sets], weapons: [...weapons], offhands: [...offhands], wings: [...wings] };
}

export function mergeWardrobe(base, extra) {
  const b = base && typeof base === 'object' ? base : createDefaultWardrobe();
  const e = extra && typeof extra === 'object' ? extra : createDefaultWardrobe();
  const uniq = (a, c) => [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(c) ? c : [])])].slice(0, 120);
  return {
    sets: uniq(b.sets, e.sets),
    weapons: uniq(b.weapons, e.weapons),
    offhands: uniq(b.offhands, e.offhands),
    wings: uniq(b.wings, e.wings)
  };
}

export function getWardrobeAppearanceLabel(kind, key) {
  if (!key) return 'Original equipado';
  if (kind === 'set') return SET_LABELS[key] || key.replace(/^set_/, '').replace(/_/g, ' ');
  if (kind === 'wings') return WING_LABELS[key] || key.replace(/^wing_/, '').replace(/_/g, ' ');
  for (const list of Object.values(WEAPON_CATALOG)) {
    const m = list.find(w => w.modelKey === key);
    if (m) return m.name;
  }
  for (const list of Object.values(OFFHAND_CATALOG)) {
    const m = list.find(o => o.modelKey === key);
    if (m) return m.name;
  }
  return key.replace(/^(item_|wpn_|shd_)/, '').replace(/_/g, ' ');
}

export function getArmorSetBonuses(equipment) {
  const armorSlots = ['helm', 'armor', 'pants', 'gloves', 'boots'];
  const counts = {};
  const minPlusBySet = {};
  const ancientCounts = {};

  for (const sl of armorSlots) {
    const itm = equipment?.[sl];
    if (!itm) continue;
    const vis = resolveItemVisual(itm);
    const sid = itm.setId || vis?.setId;
    if (sid && !sid.startsWith('base_')) {
      counts[sid] = (counts[sid] || 0) + 1;
      const pl = itm.plus || 0;
      minPlusBySet[sid] = minPlusBySet[sid] === undefined ? pl : Math.min(minPlusBySet[sid], pl);
    }
  }

  for (const itm of Object.values(equipment || {})) {
    if (itm?.ancientSet) {
      ancientCounts[itm.ancientSet] = (ancientCounts[itm.ancientSet] || 0) + 1;
    }
  }

  const bonuses = { armorPct: 0, hpPct: 0, sdPct: 0, dmgMult: 1.0, critFlat: 0, excRate: 0, labels: [] };
  for (const [sid, cnt] of Object.entries(counts)) {
    const nice = SET_LABELS[sid] || sid.replace(/^set_/, '').replace(/_/g, ' ');
    if (cnt >= 2) {
      bonuses.armorPct += 0.08;
      bonuses.sdPct += 0.08;
      bonuses.labels.push(`Set ${nice} (${cnt}/5): +8% DEF, +8% SD`);
    }
    if (cnt >= 4) {
      bonuses.armorPct += 0.10;
      bonuses.hpPct += 0.08;
      bonuses.sdPct += 0.10;
      bonuses.labels.push(`✦ Set ${nice} (${cnt}/5): +10% DEF, +8% HP, +10% SD`);
    }
    if (cnt >= 5) {
      const mp = minPlusBySet[sid] || 0;
      if (mp >= 13) {
        bonuses.dmgMult *= 1.16;
        bonuses.armorPct += 0.14;
        bonuses.hpPct += 0.06;
        bonuses.labels.push(`★ Set ${nice} Completo (5/5 +13): +16% Daño, +14% DEF, +6% HP`);
      } else if (mp >= 9) {
        bonuses.dmgMult *= 1.10;
        bonuses.armorPct += 0.10;
        bonuses.hpPct += 0.04;
        bonuses.labels.push(`✦ Set ${nice} Completo (5/5 +9): +10% Daño, +10% DEF, +4% HP`);
      } else {
        bonuses.dmgMult *= 1.05;
        bonuses.armorPct += 0.06;
        bonuses.labels.push(`✦ Set ${nice} Completo (5/5): +5% Daño, +6% DEF`);
      }
    }
  }

  for (const [anc, cnt] of Object.entries(ancientCounts)) {
    if (cnt >= 2) {
      bonuses.critFlat += 5;
      bonuses.dmgMult *= 1.05;
      bonuses.labels.push(`❖ Ancient ${anc} (${cnt}/4): +5% Crítico, +5% Daño`);
    }
    if (cnt >= 4) {
      bonuses.excRate += 8;
      bonuses.dmgMult *= 1.08;
      bonuses.labels.push(`❖ Ancient ${anc} Completo (${cnt}): +8% Excelente, +8% Daño`);
    }
  }

  return bonuses;
}

export function getItemEffectiveStats(item) {
  if (!item) return { ap: 0, sp: 0, armor: 0, hp: 0, crit: 0, haste: 0, excRate: 0, dmgRed: 0, hpPct: 0, leech: 0, moveSpd: 0, dmgMult: 0, xpBonus: 0, zenBonus: 0, sdMax: 0, sdRegen: 0, sdBypass: 0, critDmg: 0, skillDmg: 0, dodge: 0 };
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
    hpPct: st.hpPct || 0,
    leech: st.leech || 0,
    moveSpd: st.moveSpd || 0,
    dmgMult: st.dmgMult || 0,
    xpBonus: st.xpBonus || 0,
    zenBonus: st.zenBonus || 0,
    sdMax: st.sdMax || 0,
    sdRegen: st.sdRegen || 0,
    sdBypass: st.sdBypass || 0,
    critDmg: st.critDmg || 0,
    skillDmg: st.skillDmg || 0,
    dodge: st.dodge || 0
  };
  for (const opt of (item.excOptions || [])) {
    out[opt.stat] = (out[opt.stat] || 0) + opt.val;
  }
  if (item.harmonyOpt && item.harmonyOpt.stat) {
    out[item.harmonyOpt.stat] = (out[item.harmonyOpt.stat] || 0) + (item.harmonyOpt.val || 0);
    if (item.harmonyOpt.stat2) {
      out[item.harmonyOpt.stat2] = (out[item.harmonyOpt.stat2] || 0) + (item.harmonyOpt.val2 || 0);
    }
  }
  if (item.pvp380Opt && item.pvp380Opt.stats) {
    for (const [k, v] of Object.entries(item.pvp380Opt.stats)) {
      out[k] = (out[k] || 0) + v;
    }
  }
  if (Array.isArray(item.sockets)) {
    const isWpn = item.slot === 'weapon';
    for (const el of item.sockets) {
      const sp = el ? SEED_SPHERES[el] : null;
      if (!sp) continue;
      const bonusMap = isWpn ? sp.weaponStats : sp.armorStats;
      for (const [k, v] of Object.entries(bonusMap || {})) {
        out[k] = (out[k] || 0) + v;
      }
    }
    const sb = item.socketBonus || calcSocketBonus(item);
    if (sb && sb.stats) {
      for (const [k, v] of Object.entries(sb.stats)) {
        out[k] = (out[k] || 0) + v;
      }
    }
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
  const equipSlots = ['weapon', 'offhand', 'helm', 'armor', 'pants', 'gloves', 'boots', 'ring'];
  const randSlot = equipSlots[Math.floor(Math.random() * equipSlots.length)];

  let item;
  const wingRoll = (t === 5 && Math.random() < 0.20) || (t === 4 && Math.random() < 0.12);
  const specialRoll = Math.random();
  if (wingRoll) {
    item = createWingsItem(t === 5 ? 2 : 1, classId);
  } else if (t >= 2 && specialRoll < 0.10) {
    item = generateItem({ level: dropLv, classId, slot: 'trinket', bind: 'BoE' });
  } else if (t >= 2 && specialRoll < 0.16) {
    item = generateItem({ level: dropLv, classId, slot: 'pet', bind: 'BoE' });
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
      rarity = Math.random() < 0.12 ? 'legendary' : 'epic';
      plus = 5 + Math.floor(Math.random() * 4); // +5..+8
    } else {
      rarity = Math.random() < 0.30 ? 'legendary' : 'epic';
      plus = 7 + Math.floor(Math.random() * 4); // +7..+10
    }
    item = generateItem({ level: dropLv, classId, slot: randSlot, rarity, plus, bind: 'BoE' });
  }

  const zen = Math.round((250 + t * 260) * (0.85 + Math.random() * 0.35));
  const jewelChance = t >= 4 ? 0.90 : t === 3 ? 0.68 : t === 2 ? 0.52 : 0.38;
  let jewel = null;
  let jewelQty = 0;
  if (Math.random() < jewelChance) {
    // Weighted so Jewel of Chaos stays genuinely scarce (~6% vs ~25% before)
    const rj = Math.random();
    if (t === 5) {
      jewel = rj < 0.28 ? 'bless' : rj < 0.56 ? 'soul' : rj < 0.72 ? 'harmony' : rj < 0.82 ? 'life' : rj < 0.89 ? 'creation' : rj < 0.94 ? 'guardian' : 'chaos';
      jewelQty = jewel === 'chaos' ? 1 : (Math.random() < 0.45 ? 2 : 1);
    } else if (t === 4) {
      jewel = rj < 0.32 ? 'bless' : rj < 0.64 ? 'soul' : rj < 0.80 ? 'life' : rj < 0.88 ? 'creation' : rj < 0.94 ? 'guardian' : 'chaos';
      jewelQty = 1;
    } else {
      jewel = rj < 0.36 ? 'bless' : rj < 0.72 ? 'soul' : rj < 0.95 ? 'life' : 'chaos';
      jewelQty = 1;
    }
  }

  return { item, zen, jewel, jewelQty };
}

export const SET_TOKEN_GROUPS = {
  vanguard: { id: 'vanguard', name: 'Ficha de Vanguardia', classes: ['dk', 'mg', 'rf'], color: '#f97316', label: 'Vanguardia (DK / MG / RF)' },
  arcane:   { id: 'arcane',   name: 'Ficha Arcana',        classes: ['dw', 'sum'],       color: '#a855f7', label: 'Arcana (DW / SUM)' },
  pact:     { id: 'pact',     name: 'Ficha del Pacto',     classes: ['fe', 'dl'],        color: '#38bdf8', label: 'Pacto (FE / DL)' }
};

// Fair slot distribution across MU bosses so no single boss monopolizes the best pieces
export const BOSS_TOKEN_SLOTS = {
  balrog_boss:     { slot: 'gloves', origin: 'dungeon' },
  balgass_boss:    { slot: 'gloves', origin: 'raid' },
  king_golem_boss: { slot: 'gloves', origin: 'raid' },
  hydra_boss:      { slot: 'boots',  origin: 'dungeon' },
  medusa_boss:     { slot: 'boots',  origin: 'raid' },
  zaikan_boss:     { slot: 'helm',   origin: 'dungeon' },
  phoenix_boss:    { slot: 'helm',   origin: 'raid' },
  ig_gaion:        { slot: 'helm',   origin: 'raid' },
  cursed_santa:    { slot: 'helm',   origin: 'dungeon' },
  hell_maine_boss: { slot: 'pants',  origin: 'dungeon' },
  maya_nightmare:  { slot: 'pants',  origin: 'raid' },
  maya_hand_boss:  { slot: 'pants',  origin: 'raid' },
  anubisath_boss:  { slot: 'pants',  origin: 'raid' },
  kundun_boss:     { slot: 'armor',  origin: 'raid' },
  selupan_boss:    { slot: 'armor',  origin: 'raid' },
  erohim_boss:     { slot: 'armor',  origin: 'raid' }
};

export function getTokenGroupForClass(classId = 'dk') {
  for (const grp of Object.values(SET_TOKEN_GROUPS)) {
    if (grp.classes.includes(classId)) return grp;
  }
  return SET_TOKEN_GROUPS.vanguard;
}

export function createSetTokenItem({ groupId = 'vanguard', slot = 'armor', level = 50, origin = 'raid', bossName = '' } = {}) {
  const grp = SET_TOKEN_GROUPS[groupId] || SET_TOKEN_GROUPS.vanguard;
  const safeSlot = ['helm', 'armor', 'pants', 'gloves', 'boots'].includes(slot) ? slot : 'armor';
  const slotName = SLOTS[safeSlot]?.name || safeSlot;
  const lv = Math.max(10, Math.min(60, Math.round(Number(level) || 50)));
  const safeOrigin = origin === 'dungeon' ? 'dungeon' : 'raid';
  const rarity = safeOrigin === 'raid' && lv >= 46 ? 'legendary' : 'epic';
  return {
    uid: makeItemUid(),
    name: `${grp.name} (${slotName})`,
    slot: 'box',
    isBox: true,
    isSetToken: true,
    tokenGroup: grp.id,
    tokenSlot: safeSlot,
    tokenOrigin: safeOrigin,
    tokenLevel: lv,
    boxTier: rarity === 'legendary' ? 5 : 4,
    rarity,
    reqLv: Math.max(1, lv - 6),
    iLvl: Math.round(lv * 1.5 + (rarity === 'legendary' ? 14 : 8)),
    plus: 0,
    luck: false,
    addOpt: 0,
    bind: 'BoE',
    allowedClasses: [...grp.classes],
    stats: {},
    excOptions: [],
    origin: safeOrigin,
    flavor: `Canjea esta Ficha en tu Mochila [B] para forjar ${slotName} de tu clase (${grp.label})${bossName ? ` · Botín de ${bossName}` : ''}. Compartible en Grupo o Baúl de Cuenta.`,
    value: rarity === 'legendary' ? 6800 : 4200
  };
}

export function redeemSetTokenItem(token, classId = 'dk', rng = Math.random) {
  if (!token?.isSetToken) return { ok: false, msg: 'Este objeto no es una Ficha de Set.' };
  const grp = SET_TOKEN_GROUPS[token.tokenGroup] || null;
  const allowed = Array.isArray(token.allowedClasses) && token.allowedClasses.length
    ? token.allowedClasses
    : (grp?.classes || null);
  if (allowed && !allowed.includes(classId)) {
    return {
      ok: false,
      msg: `Esta Ficha pertenece a ${grp?.label || formatAllowedClasses(allowed)}. Guárdala en tu Baúl Compartido [B] para un personaje secundario o véndela en la Subasta [H].`
    };
  }
  const slot = ['helm', 'armor', 'pants', 'gloves', 'boots'].includes(token.tokenSlot) ? token.tokenSlot : 'armor';
  const lv = Math.max(10, Math.min(60, Math.round(Number(token.tokenLevel) || 50)));
  const origin = token.tokenOrigin === 'dungeon' ? 'dungeon' : 'raid';
  const rarity = token.rarity === 'legendary' || (origin === 'raid' && rng() < 0.45) ? 'legendary' : 'epic';
  const plus = origin === 'raid' ? (7 + Math.floor(rng() * 3)) : (6 + Math.floor(rng() * 3)); // +7..+9 raid, +6..+8 dungeon
  const item = generateItem({
    level: lv,
    classId,
    slot,
    rarity,
    plus,
    bind: 'BoP',
    origin,
    rng
  });
  item.luck = true;
  return { ok: true, item, group: grp };
}

export function getSlotLabel(item) {
  if (!item) return 'Objeto';
  if (item.isSetToken) return `Ficha (${SLOTS[item.tokenSlot]?.name || 'Set'})`;
  if (item.isBox || item.slot === 'box') return 'Caja de Botín';
  return SLOTS[item.slot]?.name || item.slot || 'Objeto';
}

export function getItemDisplayName(item) {
  if (!item) return '';
  if (item.isBox || item.slot === 'box') return item.name;
  const prefix = item.rarity === 'rare' && item.slot !== 'pet' && item.slot !== 'trinket'
    ? 'Excellent '
    : item.rarity === 'epic' && !item.ancientSet && item.slot !== 'pet' && item.slot !== 'trinket'
      ? 'Ancient '
      : '';
  const plusStr = item.plus > 0 ? ` +${item.plus}` : '';
  return `${prefix}${item.name}${plusStr}`;
}

export const CHAOS_RECIPES = [
  {
    id: 'wings1',
    name: 'Forjar Alas / Capa Nivel 1 (7 Clases MU S6)',
    desc: 'Combina energía del Caos para crear tus Alas/Capa de clase Lv.1 (+10% Velocidad, -8% Daño, Vuelo).',
    cost: { chaos: 1, bless: 1, zen: 600 },
    chance: 90,
    make: (classId) => createWingsItem(1, classId)
  },
  {
    id: 'wings2',
    name: 'Forjar Alas / Capa Nivel 2 (Dragon / Soul / Darkness / Despair)',
    desc: 'Evoluciona tus alas al poder épico de Season 6 (+18% Velocidad, -15% Daño Recibido, Vuelo).',
    cost: { chaos: 2, soul: 2, bless: 2, zen: 2500 },
    chance: 82,
    make: (classId) => createWingsItem(2, classId)
  },
  {
    id: 'wings3',
    name: 'Forjar Alas / Capa Nivel 3 (Storm / Eternal / Emperor / Dimension)',
    desc: 'La joya de la corona de MU Season 6. Poder Legendario para Raids de Kalima y Selupan.',
    cost: { chaos: 4, soul: 3, bless: 3, harmony: 1, zen: 8000 },
    chance: 75,
    make: (classId) => createWingsItem(3, classId)
  },
  {
    id: 'dinorant',
    name: 'Forjar Horn of Dinorant (Montura MU)',
    desc: 'Funde el espíritu de Uniria con Chaos para invocar un Dinorant alado (+16% Vel., +8% Daño, -6% Daño recibido).',
    cost: { chaos: 1, bless: 1, zen: 1200 },
    chance: 88,
    make: () => createPetItem('dinorant', { bind: 'BoE' })
  },
  {
    id: 'dark_companion',
    name: 'Invocar Dark Horse / Spirit of Guardian (Compañero Épico)',
    desc: 'Dark Lord obtiene su mítico Dark Horse; las demás clases obtienen Spirit of Guardian (-16% Daño Recibido, +6% HP).',
    cost: { chaos: 2, soul: 2, life: 1, zen: 3200 },
    chance: 82,
    make: (classId) => createPetItem(classId === 'dl' ? 'dark_horse' : 'spirit_guardian', { bind: 'BoE' })
  },
  {
    id: 'fenrir',
    name: 'Forjar Horn of Fenrir (Bestia Legendaria de Crywolf)',
    desc: 'Forja un Fenrir Rojo, Negro, Azul o Dorado (+22%..24% Vel. y poder ofensivo/defensivo supremo).',
    cost: { chaos: 4, bless: 3, soul: 3, life: 2, zen: 9500 },
    chance: 74,
    make: () => {
      const r = Math.random();
      const id = r < 0.16 ? 'fenrir_gold' : r < 0.45 ? 'fenrir_black' : r < 0.74 ? 'fenrir_blue' : 'fenrir_red';
      return createPetItem(id, { bind: 'BoE' });
    }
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
    id: 'ceniza_viva_wings',
    name: 'Forjar Alas de Ceniza Viva (Dragon III +10)',
    desc: 'Alas dracónicas orgánicas con huesos carbonizados y membranas incandescentes (+28% Vel., -24% Daño). Evolución visual +0..+15.',
    cost: { chaos: 4, soul: 3, bless: 3, harmony: 2, zen: 10000 },
    chance: 75,
    make: () => {
      const w = createWingsItem(3, 'dk');
      w.name = 'Alas de Ceniza Viva';
      w.wingKey = 'wing_ceniza_viva';
      w.wingColor = '#ff6b1a';
      w.plus = 10;
      w.allowedClasses = ['dk', 'mg'];
      w.flavor = 'Alas dracónicas del Set Dragon III — Ceniza Viva. Huesos oscuros y membranas de lava vivas que evolucionan de +0 a +15.';
      return w;
    }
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
  { id: 'flask_war', name: 'Frasco de Furia de Lorencia', icon: 'fire', color: '#fb923c', cost: 450,  desc: 'Elixir de Banda (300s): +16% Daño Total y +15% Vida Máxima.', kind: 'buff', buff: { id: 'flask_war', name: 'Frasco de Furia', dur: 300, dmgMult: 1.16, hpMult: 1.15 } },
  { id: 'flask_def', name: 'Frasco de Titán de Kalima', icon: 'barrier', color: '#38bdf8', cost: 450, desc: 'Elixir Defensivo (300s): +25% Armadura y -12% Daño Recibido.', kind: 'buff', buff: { id: 'flask_def', name: 'Frasco de Titán', dur: 300, armorMult: 1.25, dmgTakenMult: 0.88 } },
  { id: 'box_k1',    name: 'Box of Kundun +1 (Mercader)',    icon: 'box',     color: '#fde047', cost: 1800, desc: 'Cofre sellado abrible en tu Mochila [B].', kind: 'box', tier: 1 }
];

// Tienda de Honor PvP (canjeable con Honor ganado en Valle de Loren, Chaos Castle, duelos y contratos JcJ)
export const HONOR_SHOP_CATALOG = [
  { id: 'hon_pot_sd',      name: 'Pack x10 Pociones SD de Guerra',       icon: 'shield',  color: '#facc15', cost: 120,  kind: 'sdPots',   qty: 10, desc: '10 Pociones de Escudo SD para combates JcJ y jefes.' },
  { id: 'hon_elixir_pvp',  name: 'Elixir de Gladiador de Loren (5m)',    icon: 'fire',    color: '#f97316', cost: 180,  kind: 'buff',     buff: { id: 'pvp_gladiator', name: 'Furia de Gladiador', dur: 300, dmgMult: 1.18, armorMult: 1.15 }, desc: '+18% Daño Total y +15% Armadura durante 5 minutos.' },
  { id: 'hon_harmony',     name: 'Jewel of Harmony (PvP)',               icon: 'gem',     color: '#34d399', cost: 260,  kind: 'jewel',    jewel: 'harmony', qty: 1, desc: 'Joya amarilla para proteger forjas +10..+15 o imbuir atributos Harmony.' },
  { id: 'hon_seal_dun',    name: '2x Sello del Guardián (Mazmorra)',     icon: 'sparkle', color: '#38bdf8', cost: 320,  kind: 'seal',     sealTier: 'dungeon', qty: 2, desc: 'Sube piezas de Mazmorra hasta +9 con 0% riesgo.' },
  { id: 'hon_seal_mythic', name: '1x Sello de la Piedra (Mítica+)',      icon: 'sparkle', color: '#c084fc', cost: 450,  kind: 'seal',     sealTier: 'mythic', qty: 1, desc: 'Sube piezas Míticas hasta +11 con 0% riesgo.' },
  { id: 'hon_ring_pvp',    name: 'Anillo de Gladiador (Épico +8)',       icon: 'ring',    color: '#a855f7', cost: 650,  kind: 'item',     slot: 'ring', rarity: 'epic', plus: 8, level: 50, origin: 'dungeon', desc: 'Anillo BoP de JcJ adaptado a tu clase con opciones Excelentes.' },
  { id: 'hon_weapon_pvp',  name: 'Arma de Campeón de Loren (Leg. +9)',   icon: 'sword',   color: '#ff8c1a', cost: 1400, kind: 'item',     slot: 'weapon', rarity: 'legendary', plus: 9, level: 58, origin: 'mythic', desc: 'Arma Legendaria BoP forjada para tu clase (Sello seguro hasta +11).' },
  { id: 'hon_wings_glad',  name: 'Prestigio: Título "Gladiador" + Alas', icon: 'wings',   color: '#fde047', cost: 1800, kind: 'cosmetic', title: 'Gladiador de Loren', wardrobe: { wings: ['wing_storm'] }, desc: 'Desbloquea el título «Gladiador de Loren» y Wing of Storm en el Guardarropa.' }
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
  { id: 'selupan_lord',   name: 'Leyenda de LaCleon',          desc: 'Derrota a Selupan en el Glaciar de Raklion (LaCleon).',       title: 'Leyenda Master S6',      rewardZen: 6500, rewardJewels: { harmony: 3, chaos: 3 }, check: s => (s.records?.bossIds?.selupan_boss || 0) >= 1 },
  { id: 'pvp_gladiator',  name: 'Gladiador de Loren',          desc: 'Consigue 3 victorias o bajas PvP en el Valle de Loren.',      title: 'Señor de la Guerra',     rewardZen: 2500, rewardJewels: { harmony: 2 }, check: s => (s.pvpKills || 0) >= 3 },
  { id: 'max_level',      name: 'Héroe Sin Resets',            desc: 'Alcanza el Nivel 60 y desbloquea el Master Tree S6.',         title: 'Gran Maestro Eterno',    rewardZen: 5000, rewardJewels: { bless: 3, soul: 3, harmony: 2 }, check: s => (s.level || 1) >= 60 }
];

export function generateAuctionListings(playerLevel, classId) {
  const sellers = ['AldricDK', 'LiraElf', 'KundunSlayer', 'LorenciaBank', 'GoblinTrade', 'BalgorRF', 'KaelDW', 'ElbelandSUM', 'LordEmperor'];
  const items = [];
  const slots = ['weapon', 'offhand', 'helm', 'armor', 'pants', 'gloves', 'boots', 'ring'];
  const rarities = ['uncommon', 'uncommon', 'rare', 'rare', 'rare', 'epic', 'epic', 'legendary'];

  for (let i = 0; i < 14; i++) {
    const lv = Math.max(2, Math.min(60, playerLevel + Math.floor(Math.random() * 14) - 4));
    const rar = rarities[Math.floor(Math.random() * rarities.length)];
    const plus = rar === 'legendary' ? 9 : rar === 'epic' ? Math.floor(Math.random() * 6) + 4 : Math.floor(Math.random() * 5);
    const listClass = i < 8 ? classId : ALL_CLASS_IDS[i % ALL_CLASS_IDS.length];
    const itm = generateItem({ level: lv, classId: listClass, slot: slots[i % slots.length], rarity: rar, bind: 'BoE', plus });
    items.push({
      id: 'ah_' + i + '_' + Math.floor(Math.random() * 9999),
      type: 'item',
      item: itm,
      seller: sellers[i % sellers.length],
      buyout: Math.round(itm.value * (1.15 + Math.random() * 0.45) + plus * 180)
    });
  }
  // Add Wings Lv1, MU Pet, WoW Trinket and Jewels on Auction House
  const w1 = createWingsItem(1, classId);
  items.push({ id: 'ah_wings1', type: 'item', item: w1, seller: 'GoblinMaster', buyout: 3200 });

  const petListing = createPetItem(playerLevel >= 12 ? 'panda' : 'guardian_angel', { bind: 'BoE' });
  items.push({ id: 'ah_pet1', type: 'item', item: petListing, seller: 'NoriaTamer', buyout: Math.round(petListing.value * 1.25) });

  const trkListing = createTrinketItem(playerLevel >= 14 ? 'pendant_fire' : 'pendant_lighting', { bind: 'BoE' });
  items.push({ id: 'ah_trinket1', type: 'item', item: trkListing, seller: 'ElbelandRelics', buyout: Math.round(trkListing.value * 1.25) });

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

// =========================================================================
// FASE 4: CATALIZADOR ANCIENT SEMANAL (WoW Catalyst × MU S6 Ancient Sets)
// =========================================================================
export const ANCIENT_SET_BY_CLASS = {
  dk:  { ancient: 'Hyon',    prefix: 'Great Dragon', setId: 'set_great_dragon' },
  dw:  { ancient: 'Anubis',  prefix: 'Grand Soul',   setId: 'set_grand_soul' },
  fe:  { ancient: 'Gywen',   prefix: 'Red Spirit',   setId: 'set_red_spirit' },
  mg:  { ancient: 'Gaion',   prefix: 'Storm Crow',   setId: 'set_storm_crow' },
  dl:  { ancient: 'Agnis',   prefix: 'Dark Master',  setId: 'set_dark_master' },
  sum: { ancient: 'Semeden', prefix: 'Red Wing',     setId: 'set_red_wing' },
  rf:  { ancient: 'Vega',    prefix: 'Phoenix Soul', setId: 'set_phoenix_soul' }
};

export function canCatalyzeToAncient(item) {
  if (!item || typeof item !== 'object' || item.isBox || item.slot === 'box') return false;
  const validSlots = ['helm', 'armor', 'pants', 'gloves', 'boots', 'weapon', 'offhand', 'ring'];
  if (!validSlots.includes(item.slot)) return false;
  if (item.ancientSet) return false;
  if (item.isSocket || item.item380) return false;
  if ((item.plus || 0) < 7) return false;
  return true;
}

export function catalyzeItemToAncient(item, classId = 'dk') {
  if (!canCatalyzeToAncient(item)) return null;
  const map = ANCIENT_SET_BY_CLASS[classId] || ANCIENT_SET_BY_CLASS.dk;
  const isArmor = ['helm', 'armor', 'pants', 'gloves', 'boots'].includes(item.slot);
  const pieceName = (SLOTS[item.slot] || SLOTS.armor).name;
  const st = { ...(item.stats || {}) };
  for (const k of ['ap', 'sp', 'armor', 'hp']) {
    if (st[k] > 0) st[k] = Math.round(st[k] * 1.12);
  }
  st.crit = (st.crit || 0) + 2;
  const exc = Array.isArray(item.excOptions) ? [...item.excOptions] : [];
  for (const opt of EXC_OPTIONS) {
    if (exc.length >= 2) break;
    if (!exc.some(e => e.id === opt.id)) exc.push({ ...opt });
  }
  return {
    ...item,
    name: isArmor ? `${map.ancient}'s ${pieceName} (${map.prefix})` : `${map.ancient}'s ${item.name}`,
    rarity: item.rarity === 'legendary' ? 'legendary' : 'epic',
    ancientSet: map.ancient,
    setId: isArmor ? map.setId : item.setId,
    iLvl: Math.min(165, (item.iLvl || 30) + 10),
    addOpt: Math.max(8, item.addOpt || 0),
    // MU S6 3-way exclusivity: Ancient items strip yellow Harmony / 380 / Socket flags
    harmonyOpt: null,
    pvp380Opt: null,
    bind: 'BoP',
    stats: st,
    excOptions: exc,
    value: Math.round((item.value || 1200) * 1.35)
  };
}

// =========================================================================
// FASE 4: PUESTO COMERCIAL COSMÉTICO (100% Cosmético, Cero P2W)
// =========================================================================
export const TRADING_POST_CATALOG = [
  { id: 'tp_winter_title',     name: 'Título: Caminante del Invierno',     cost: 35, kind: 'title',    title: 'Caminante del Invierno', color: '#38bdf8', desc: 'Título festivo de Devias visible bajo tu nombre (0 stats).' },
  { id: 'tp_prey_title',       name: 'Título: Cazador de Presas',          cost: 40, kind: 'title',    title: 'Cazador de Presas',      color: '#e879f9', desc: 'Distintivo de los Contratos de Presa del Reino (0 stats).' },
  { id: 'tp_eclipse_title',    name: 'Título: Viajero del Eclipse',        cost: 40, kind: 'title',    title: 'Viajero del Eclipse',    color: '#c084fc', desc: 'Título estacional de la Feria de Elbeland (0 stats).' },
  { id: 'tp_set_ceniza_viva',  name: 'Indumentaria: Set Dragon III — Ceniza Viva', cost: 75, kind: 'wardrobe', bucket: 'sets', appearanceKey: 'set_ceniza_viva', color: '#ff6b1a', desc: 'Desbloquea la armadura insignia Set Dragon III — Ceniza Viva en el Guardarropa (evolución +0..+15, 0 stats).' },
  { id: 'tp_wing_ceniza_viva', name: 'Alas Cosméticas: Alas de Ceniza Viva', cost: 90, kind: 'wardrobe', bucket: 'wings', appearanceKey: 'wing_ceniza_viva', color: '#ff8828', desc: 'Alas dracónicas orgánicas con membranas de magma vivas para el Guardarropa (0 stats).' },
  { id: 'tp_wpn_ceniza_viva',  name: 'Arma Cosmética: Espada de Ceniza Viva', cost: 80, kind: 'wardrobe', bucket: 'weapons', appearanceKey: 'wpn_ceniza_viva', color: '#ff7b24', desc: 'Espada dentada con grieta incandescente para el Guardarropa (0 stats).' },
  { id: 'tp_shd_ceniza_viva',  name: 'Escudo Cosmético: Escudo de Ceniza Viva', cost: 75, kind: 'wardrobe', bucket: 'offhands', appearanceKey: 'shd_ceniza_viva', color: '#ff6b1a', desc: 'Escudo con cabeza de dragón rugiente en relieve 3D para el Guardarropa (0 stats).' },
  { id: 'tp_set_great_dragon', name: 'Indumentaria: Set Great Dragon',     cost: 60, kind: 'wardrobe', bucket: 'sets',    appearanceKey: 'set_great_dragon',    color: '#ef4444', desc: 'Desbloquea la apariencia Great Dragon en el Guardarropa de Cuenta.' },
  { id: 'tp_set_grand_soul',   name: 'Indumentaria: Set Grand Soul',       cost: 60, kind: 'wardrobe', bucket: 'sets',    appearanceKey: 'set_grand_soul',      color: '#60a5fa', desc: 'Desbloquea la apariencia Grand Soul en el Guardarropa de Cuenta.' },
  { id: 'tp_set_red_spirit',   name: 'Indumentaria: Set Red Spirit',       cost: 60, kind: 'wardrobe', bucket: 'sets',    appearanceKey: 'set_red_spirit',      color: '#f472b6', desc: 'Desbloquea la apariencia Red Spirit en el Guardarropa de Cuenta.' },
  { id: 'tp_set_dark_master',  name: 'Indumentaria: Set Dark Master',      cost: 65, kind: 'wardrobe', bucket: 'sets',    appearanceKey: 'set_dark_master',     color: '#f59e0b', desc: 'Desbloquea la armadura imperial Dark Master para toda la cuenta.' },
  { id: 'tp_wing_eternal',     name: 'Alas Cosméticas: Wing of Eternal',   cost: 85, kind: 'wardrobe', bucket: 'wings',   appearanceKey: 'wing_eternal',        color: '#7dd3fc', desc: 'Apariencia de Alas Nivel 3 para transfigurar en Guardarropa (0 stats).' },
  { id: 'tp_wing_illusion',    name: 'Alas Cosméticas: Wing of Illusion',  cost: 85, kind: 'wardrobe', bucket: 'wings',   appearanceKey: 'wing_illusion',       color: '#4ade80', desc: 'Apariencia celestial de Noria para el Guardarropa de Cuenta (0 stats).' },
  { id: 'tp_wpn_archangel',    name: 'Arma Cosmética: Espada Arcángel',    cost: 80, kind: 'wardrobe', bucket: 'weapons', appearanceKey: 'wpn_archangel_sword', color: '#facc15', desc: 'Apariencia legendaria de Blood Castle para tu Guardarropa (0 stats).' }
];

