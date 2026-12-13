// @ts-check
// Pure Skill VFX Tag Resolver (Zero DOM / Zero Three.js — Shared by muEffects.js & Automated Tests)
// Resolves specific skillId first, then recognized vfxTag family, then kind fallback so
// custom skillIds like 'runicsurge', 'vitality', or 'uppercut' never shadow their designed vfxTag!

export const KNOWN_VFX_TAGS = new Set([
  // A. Evil Spirit / Red Storm
  'evilspirit', 'redstorm',
  // B. Twisting / Slash / Flame / Power Slash
  'twisting', 'cyclone', 'flamestrike', 'powerslash', 'fireslash',
  // C. Death Stab / Pierce / Penetration
  'deathstab', 'stab', 'penetration', 'pierce',
  // D. Meteor / Fireburst / Chaotic / Darkfire
  'meteor', 'fireburst', 'chaotic', 'darkfire',
  // E. Ice Storm / Ice Arrow / Ice
  'icestorm', 'icearrow', 'ice',
  // F. Gigantic Storm / Chain Lightning / Dark Flash / Lightning
  'gigantic', 'chain', 'darkflash', 'lightning',
  // G. Rageful Blow / Earthshake / Dragon Roar / Quake
  'rageful', 'earthshake', 'dragonroar', 'quake',
  // H. Triple Shot / Multi Shot / Arrow
  'tripleshot', 'multishot', 'arrow',
  // I. Soul Barrier / Heal / Swell / Elven Buff / Crit Aura / Fortress / Teleport / Pillar
  'soulbarrier', 'heal', 'swell', 'elvenbuff', 'critaura', 'fortress', 'teleport', 'pillar'
]);

export function isRecognizedVfxTag(tag) {
  if (!tag) return false;
  return KNOWN_VFX_TAGS.has(tag) || tag.startsWith('aura');
}

export function resolveSkillVfxTag(v = {}) {
  const candidates = [v.skillId, v.vfxTag, v.kind];
  for (const raw of candidates) {
    const t = String(raw || '').trim().toLowerCase();
    if (!t) continue;
    if (isRecognizedVfxTag(t)) return t;
  }
  return String(v.vfxTag || v.skillId || v.kind || '').trim().toLowerCase();
}
