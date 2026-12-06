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

const WEAPON_NAMES = {
  dk:  ['Short Sword', 'Gladius', 'Blade of Lorencia', 'Crystal Sword', 'Lightning Sword', 'Sword of Destruction', 'Knight Blade', 'Bone Blade', 'Espada del Arcángel'],
  dw:  ['Skull Staff', 'Angelic Staff', 'Serpent Staff', 'Thunder Staff', 'Gorgon Staff', 'Legendary Staff', 'Staff of Resurrection', 'Staff of Kundun', 'Bastón del Arcángel'],
  fe:  ['Short Bow', 'Elven Bow', 'Battle Bow', 'Tiger Bow', 'Silver Bow', 'Celestial Bow', 'Arrow Viper Bow', 'Sylph Wind Bow', 'Ballesta del Arcángel'],
  mg:  ['Rune Bastard', 'Dark Reign Blade', 'Thunder Blade', 'Rune Blade', 'Explosion Blade', 'Dancer Sword', 'Hoja Rúnica de Kalima'],
  dl:  ['Battle Scepter', 'Master Scepter', 'Great Scepter', 'Lord Scepter', 'Great Lord Scepter', 'Shining Scepter', 'Absolute Scepter', 'Cetro del Arcángel'],
  sum: ['Mystery Stick', 'Violent Wind Stick', 'Red Wing Stick', 'Ancient Stick', 'Demonic Stick', 'Storm Blitz Stick', 'Cetro de Sahamutt'],
  rf:  ['Sacred Glove', 'Holly Storm Claws', 'Piercing Glove', 'Phoenix Soul Star', 'Garras de Kalrutan', 'Puños del Arcángel']
};

const OFFHAND_NAMES = {
  dk:  ['Buckler', 'Horn Shield', 'Kite Shield', 'Skull Shield', 'Plate Shield', 'Dragon Shield', 'Grand Soul Shield'],
  dw:  ['Orbe de Lorencia', 'Escudo Legendary', 'Grand Soul Shield', 'Tomo de Kundun'],
  fe:  ['Carcaj de Noria', 'Elemental Shield', 'Carcaj Celestial', 'Égida Élfica'],
  mg:  ['Guante Rúnico', 'Escudo de Tormenta', 'Sello de Fuego', 'Reliquia del Duelista'],
  dl:  ['Escudo de Plata', 'Spiked Shield', 'Serpent Shield', 'Sello del Cuervo Oscuro'],
  sum: ['Book of Sahamutt', 'Book of Neil', 'Book of Lagle', 'Grimorio Dimensional'],
  rf:  ['Brazal de Chi', 'Guantelete Sagrado', 'Garra Secundaria', 'Sello de Fénix']
};

const ARMOR_TIERS = [
  { minLv: 1,  prefix: 'Leather',      ancient: null },
  { minLv: 10, prefix: 'Bronze / Pad', ancient: 'Hyperion' },
  { minLv: 20, prefix: 'Scale / Silk', ancient: 'Evis' },
  { minLv: 30, prefix: 'Brass / Sphinx', ancient: 'Kantata' },
  { minLv: 40, prefix: 'Plate / Guardian', ancient: 'Hyon' },
  { minLv: 50, prefix: 'Dragon / Grand Soul', ancient: 'Anubis' },
  { minLv: 58, prefix: 'Black Dragon / Venom', ancient: 'Vicious' }
];

const EXC_OPTIONS = [
  { id: 'excDmg',  label: 'Tasa de Daño Excelente +10%', stat: 'excRate', val: 10 },
  { id: 'speed',   label: 'Velocidad de Ataque +7%',     stat: 'haste',   val: 7 },
  { id: 'crit',    label: 'Golpe Crítico +6%',           stat: 'crit',    val: 6 },
  { id: 'dmgDec',  label: 'Reducción de Daño +4%',       stat: 'dmgRed',  val: 0.04 },
  { id: 'hpUp',    label: 'Aumenta Vida Máxima +6%',     stat: 'hpPct',   val: 0.06 },
  { id: 'leech',   label: 'Recupera Vida al Golpear +3%', stat: 'leech',  val: 0.03 }
];

const WINGS_CATALOG = [
  { tier: 1, name: 'Wings of Satan / Heaven (Lv.1)', rarity: 'uncommon', iLvl: 35, ap: 16, sp: 16, armor: 22, hp: 70, moveSpd: 0.10, dmgRed: 0.08, color: '#ff7b3b', desc: 'Alas de Nivel 1 forjadas en la Chaos Machine. +10% Velocidad y -8% Daño Recibido.' },
  { tier: 2, name: 'Wings of Dragon / Soul (Lv.2)',  rarity: 'epic',     iLvl: 65, ap: 36, sp: 36, armor: 48, hp: 160, moveSpd: 0.18, dmgRed: 0.15, color: '#63b3ff', desc: 'Alas de Nivel 2 de Season 6. +18% Velocidad, -15% Daño Recibido y aura luminosa.' },
  { tier: 3, name: 'Wings of Storm / Eternal (Lv.3)', rarity: 'legendary', iLvl: 95, ap: 68, sp: 68, armor: 85, hp: 320, moveSpd: 0.28, dmgRed: 0.24, color: '#ffae2b', desc: '¡Alas Legendarias Nivel 3! +28% Velocidad, -24% Daño Recibido, +12% Excelente.' }
];

let nextItemUid = 1000;

export function makeItemUid() {
  return 'itm_' + Date.now().toString(36) + '_' + (++nextItemUid).toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

export function createWingsItem(tier = 1) {
  const w = WINGS_CATALOG[Math.max(0, Math.min(2, tier - 1))];
  return {
    uid: makeItemUid(),
    name: w.name,
    slot: 'wings',
    rarity: w.rarity,
    reqLv: tier === 1 ? 15 : tier === 2 ? 35 : 55,
    iLvl: w.iLvl,
    plus: tier === 3 ? 9 : tier === 2 ? 6 : 0,
    luck: tier >= 2,
    addOpt: tier * 4,
    bind: tier >= 2 ? 'BoP' : 'BoE',
    wingsTier: tier,
    wingColor: w.color,
    stats: { ap: w.ap, sp: w.sp, armor: w.armor, hp: w.hp, crit: tier * 3, haste: tier * 3, moveSpd: w.moveSpd, dmgRed: w.dmgRed, excRate: tier === 3 ? 12 : tier * 3 },
    excOptions: tier === 3 ? [EXC_OPTIONS[0], EXC_OPTIONS[3], EXC_OPTIONS[4]] : tier === 2 ? [EXC_OPTIONS[3], EXC_OPTIONS[4]] : [],
    flavor: w.desc,
    value: tier === 1 ? 2500 : tier === 2 ? 12000 : 45000
  };
}

export function generateItem({ level = 1, classId = 'dk', slot = null, rarity = null, forcedName = null, bind = null, plus = 0 } = {}) {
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
  if (!name) {
    if (chosenSlot === 'weapon') {
      const list = WEAPON_NAMES[classId] || WEAPON_NAMES.dk;
      const idx = Math.min(list.length - 1, Math.floor((lv / 62) * list.length) + (chosenRarity === 'legendary' ? 1 : 0));
      name = list[Math.min(list.length - 1, idx)];
    } else if (chosenSlot === 'offhand') {
      const list = OFFHAND_NAMES[classId] || OFFHAND_NAMES.dk;
      const idx = Math.min(list.length - 1, Math.floor((lv / 62) * list.length));
      name = list[idx];
    } else if (chosenSlot === 'ring') {
      const rings = ['Ring of Ice', 'Ring of Poison', 'Ring of Fire', 'Ring of Wind', 'Ring of Magic', 'Pendant of Lighting', 'Anillo de Kundun'];
      name = rings[Math.min(rings.length - 1, Math.floor((lv / 62) * rings.length))];
    } else {
      let tier = ARMOR_TIERS[0];
      for (const t of ARMOR_TIERS) if (lv >= t.minLv) tier = t;
      const pieceName = SLOTS[chosenSlot].name;
      if (chosenRarity === 'epic' || chosenRarity === 'legendary') {
        ancientSet = tier.ancient || 'Hyon';
        name = `${ancientSet}'s ${pieceName} (${tier.prefix.split(' / ')[0]})`;
      } else {
        name = `${pieceName} ${tier.prefix.split(' / ')[0]}`;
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
    bind: itemBind,
    stats,
    excOptions,
    value: Math.round((85 + lv * 38) * rar.priceMult)
  };
}

export function getItemEffectiveStats(item) {
  if (!item) return { ap: 0, sp: 0, armor: 0, hp: 0, crit: 0, haste: 0, excRate: 0, dmgRed: 0, hpPct: 0, leech: 0, moveSpd: 0 };
  const plusMult = 1 + (item.plus || 0) * 0.085 + (item.plus >= 10 ? (item.plus - 9) * 0.04 : 0);
  const addBonus = item.addOpt || 0;
  const out = {
    ap: Math.round((item.stats.ap || 0) * plusMult + (item.slot === 'weapon' ? addBonus : 0)),
    sp: Math.round((item.stats.sp || 0) * plusMult + (item.slot === 'weapon' ? addBonus : 0)),
    armor: Math.round((item.stats.armor || 0) * plusMult + (item.slot !== 'weapon' ? addBonus : 0)),
    hp: Math.round((item.stats.hp || 0) * plusMult),
    crit: (item.stats.crit || 0) + (item.luck ? 3 : 0),
    haste: item.stats.haste || 0,
    excRate: item.stats.excRate || 0,
    dmgRed: item.stats.dmgRed || 0,
    hpPct: 0,
    leech: 0,
    moveSpd: item.stats.moveSpd || 0
  };
  for (const opt of (item.excOptions || [])) {
    out[opt.stat] = (out[opt.stat] || 0) + opt.val;
  }
  return out;
}

export function getItemDisplayName(item) {
  if (!item) return '';
  const prefix = item.rarity === 'rare' ? 'Excellent ' : item.rarity === 'epic' && !item.ancientSet ? 'Ancient ' : '';
  const plusStr = item.plus > 0 ? ` +${item.plus}` : '';
  return `${prefix}${item.name}${plusStr}`;
}

export const CHAOS_RECIPES = [
  {
    id: 'wings1',
    name: 'Forjar Alas Nivel 1 (Satan / Heaven / Elf)',
    desc: 'Combina energía del Caos para crear tus primeras Alas de MU Season 6 (+10% Velocidad, -8% Daño).',
    cost: { chaos: 1, bless: 1, zen: 600 },
    chance: 90,
    make: () => createWingsItem(1)
  },
  {
    id: 'wings2',
    name: 'Forjar Alas Nivel 2 (Dragon / Soul / Cape)',
    desc: 'Evoluciona tus alas al poder épico de Season 6 (+18% Velocidad, -15% Daño Recibido).',
    cost: { chaos: 2, soul: 2, bless: 2, zen: 2500 },
    chance: 82,
    make: () => createWingsItem(2)
  },
  {
    id: 'wings3',
    name: 'Forjar Alas Legendarias Nivel 3 (Storm / Eternal)',
    desc: 'La joya de la corona de MU Season 6. Poder Legendario para Raids de Kalima y Selupan.',
    cost: { chaos: 4, soul: 3, bless: 3, harmony: 1, zen: 8000 },
    chance: 75,
    make: () => createWingsItem(3)
  },
  {
    id: 'archangel',
    name: 'Forjar Arma del Arcángel (Legendaria +9)',
    desc: 'Reliquia legendaria de Blood Castle imbuida en la Chaos Machine.',
    cost: { chaos: 3, bless: 3, soul: 2, harmony: 1, zen: 6500 },
    chance: 80,
    make: (classId, lv) => generateItem({ level: Math.max(45, lv), classId, slot: 'weapon', rarity: 'legendary', plus: 9, bind: 'BoP' })
  }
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
  const w1 = createWingsItem(1);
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
