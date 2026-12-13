import { svgIcon } from './icons.js';

const inventoryArt = [
  'sword', 'shield', 'helm', 'armor', 'gloves',
  'boots', 'ring', 'wings', 'bow', 'staff',
  'scroll', 'box', 'fist', 'alliance', 'legion',
  'pot_hp_5', 'pot_mp_5', 'pot_sd_5', 'flask_war', 'flask_def',
  'bless', 'soul', 'life', 'chaos', 'harmony'
];

function tile(kind, columns, index, size) {
  const step = 100 / (columns - 1);
  const x = (index % columns) * step;
  const y = Math.floor(index / columns) * step;
  const dimension = size ? `--art-size:${size}px;` : '';
  return `<span aria-hidden="true" class="${kind}-art" style="${dimension}--art-x:${x}%;--art-y:${y}%"></span>`;
}

const ITEM_ART_ALIASES = {
  box_k1: 'box',
  pants: 'armor',
  trinket: 'chaos',
  pet: 'alliance',
  pet_dark: 'legion',
  creation: 'chaos',
  guardian: 'harmony'
};

export function itemArt(icon, size) {
  const key = ITEM_ART_ALIASES[icon] || icon;
  const index = inventoryArt.indexOf(key);
  if (index < 0) return svgIcon(icon, size);
  return tile('item', 5, index, size);
}

const spellRows = ['dk', 'dw', 'fe', 'mg', 'dl', 'sum'];
const fighterSpells = [null, 7, 24, 3, 2, 4];

export function skillArt(classId, index) {
  if (classId === 'rf') {
    if (index === 0) return itemArt('fist');
    return tile('spell', 6, fighterSpells[index]);
  }
  return tile('spell', 6, spellRows.indexOf(classId) * 6 + index);
}

export function portrait(classId) {
  return `<img class="portrait" src="./assets/ui/portraits/${classId}.webp" alt="">`;
}

const PLACE_ART_ALIASES = {
  arena: 'loren_pvp',
  devilsquare: 'dungeon',
  chaoscastle: 'kalima',
  landoftrials: 'loren_pvp',
  aida: 'noria',
  barracks: 'losttower',
  illusiontemple: 'elbeland',
  swamp: 'atlans',
  raklion: 'devias',
  vulcanus: 'tarkan',
  lorenmarket: 'lorencia',
  karutan: 'tarkan',
  kanturu_relics: 'kanturu',
  kanturu_core: 'kanturu',
  silentmap: 'elbeland',
  refuge: 'losttower',
  raklion_boss: 'devias',
  santavillage: 'devias',
  duelarena: 'loren_pvp',
  doppelganger: 'atlans',
  imperialguardian: 'bloodcastle',
  karutan2: 'tarkan',
  acheron: 'icarus'
};

export function landscape(place) {
  const file = PLACE_ART_ALIASES[place] || place;
  return `<img class="landscape" src="./assets/ui/places/${file}.webp" loading="lazy" alt="">`;
}

const icons = {
  audio: 'M11 4 5.5 9H2v6h3.5l5.5 5z M15 8q4 4 0 8 M18 5q7 7 0 14',
  muted: 'M11 4 5.5 9H2v6h3.5l5.5 5z M16 9l6 6m0-6-6 6',
  user: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
  dice: 'M3 3h18v18H3z M7 7h.5m9 0h.5M12 12h.5M7 17h.5m9 0h.5',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
  cube: 'm12 2 9 5v10l-9 5-9-5V7z M12 22V12L3 7m9 5 9-5',
  image: 'M3 4h18v16H3z M3 16l5-5 5 5 3-3 5 5 M16 8h1v1h-1z',
  info: 'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0Z M12 11v6 M12 7v.5',
  settings: 'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10 M7 4h4v4H7zm6 6h4v4h-4zm-6 6h4v4H7z',
  chat: 'M3 4h18v13H9l-6 4z M7 9h10M7 13h6',
  anvil: 'M3 6h18l-3 5h-5v2l2 3h2v3H5v-3h2l2-3v-2H6zM7 16h8',
  coins: 'M20 7c0 4-16 4-16 0s16-4 16 0v10c0 4-16 4-16 0V7m0 5c0 4 16 4 16 0',
  book: 'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  group: 'M13 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM2 20a7.5 6 0 0 1 15 0 M16 5a3.5 3.5 0 0 1 0 7m1 2q5 1 5 6',
  crossed: 'M3 3l4 1 13 13-3 3L4 7z M14 19l5-5m-1 4 3 3 M14 7l3-3 4-1-1 4-4 4M8 13l-4 4 3 3 4-4M5 14l5 5m-4-1-3 3',
  path: 'M12 3l3 3-3 3-3-3z M5 15l3 3-3 3-3-3z M19 15l3 3-3 3-3-3z M12 9v3H5v3m7-3h7v3',
  shop: 'M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM5 12v8h14v-8m-9 8v-5h4v5',
  bag: 'M5 8h14l2 13H3zM8 11V7a4 4 0 0 1 8 0v4',
  scroll: 'M5 17V5a2 2 0 0 1 2-2h12l-2 3v12a3 3 0 0 1-3 3H6q-3 0-3-4h9q0 4 2 4 M8 8h6m-6 4h4',
  compass: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 16l2-6 6-2-2 6z'
};

export function lineIcon(name, size = 20) {
  if (!icons[name]) return svgIcon(name, size);
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
}

export const sections = [
  ['character', 'Personaje', 'C', 'user', 'badgeCharStats'],
  ['inventory', 'Mochila', 'B', 'bag', 'badgeBoxes'],
  ['talents', 'Talentos', 'N', 'path', 'badgeTalents'],
  ['quests', 'Misiones', 'L', 'scroll', 'badgeQuests'],
  ['dungeon', 'Eventos', 'I', 'crossed'],
  ['chaos', 'Forja', 'G', 'anvil'],
  ['auction', 'Subastas', 'H', 'coins'],
  ['shop', 'Tienda', 'K', 'shop'],
  ['online', 'Comunidad', 'O', 'group'],
  ['map', 'Mapa', 'M', 'compass'],
  ['lore', 'Códice', 'J', 'book']
];

export function sectionButtons(compact) {
  return sections.map(([key, label, hotkey, icon, badge]) => `
    <button class="mm-btn" data-panel="${key}" title="${label} [${hotkey}]" aria-label="${label}" aria-keyshortcuts="${hotkey}">
      ${lineIcon(icon, 18)}<span class="mm-label">${label}</span>
      <kbd class="mm-k">${hotkey}</kbd>
      ${compact && badge ? `<span class="mm-badge hidden" id="${badge}"></span>` : ''}
    </button>`).join('');
}
