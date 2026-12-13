// Authentic OpenMU Season 6 PBR Micro-Detail Derivation & Chrome/Metal/Enchant Shader Pipeline
// Ports OpenMu-Client-Babylon's pbrDerive.ts, itemMaterial.ts, itemLegacyEffects.ts & item_looks/*.ts to Three.js WebGL2:
// - Runtime high-frequency diffuse sharpening + forged metal / leather micro-grain for low-res 2003 MU textures
// - Normalized Sobel Normal Map + Roughness/Metalness/Selective-Emissive derivation (kills flat plastic paper look!)
// - Authentic MU Chrome01 / Chrome02 / Chrome07 / Shiny01 world-normal scrolling +7..+15 / Excellent / Ancient / Archangel shaders!
import { gearSurface } from './gearFinish.js';
import { applySurfaceFinish } from './surfaceFinish.js';
import { THREE } from '../../vendor/three-engine.js';

// With additive blending even a black texel adds the fog color, revealing the
// full quad at a distance. Fade emission to black at Three's usual fog rate.
const additiveFog = THREE.ShaderChunk.fog_fragment.replace(/\bfogColor\b/g, 'vec3(0.0)');
export function fadeAdditiveFog(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', additiveFog);
}

function getBasePath() {
  return (location.pathname.endsWith('/')
    ? location.pathname
    : location.pathname.replace(/\/[^/]*$/, '/')).replace(/\/dist\/$/, '/');
}

// =========================================================================
// 1. SHARED AUTHENTIC OPENMU EFFECT TEXTURE BANK (assets/textures/mu_fx/)
// =========================================================================
let _fxBank = null;

function createProceduralBubbleTexture() {
  // Exact 4-part backlit underwater bubble from OpenMu-Client-Babylon ambientParticles.ts
  // (rim + interior reflection sheen + hard upper-left gloss + inner counter-arc)
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size - 0.5) * 2;
      const t = (0.5 - (y + 0.5) / size) * 2;
      const r = Math.hypot(u, t);
      if (r >= 1) continue;
      const lit = (t - u) / Math.SQRT2;
      const rim = Math.exp(-((r - 0.88) ** 2) / 0.0022);
      const sheen = 0.42 * (0.5 + 0.5 * lit) ** 1.5 * (1 - r * r);
      const gloss = Math.exp(-((u + 0.36) ** 2 + (t - 0.36) ** 2) / 0.012);
      const counter = 0.72 * Math.exp(-((r - 0.72) ** 2) / 0.03) * Math.max(0, -lit) ** 2;
      const edge = Math.min(1, (1 - r) / 0.08);
      const a = Math.min(1, Math.max(0, (rim + sheen + gloss + counter) * edge));
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(215 + 40 * gloss);
      d[idx + 1] = Math.round(244 + 11 * gloss);
      d[idx + 2] = 255;
      d[idx + 3] = Math.round(a * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createProceduralFeatherTexture() {
  // Luminous tapered MU angel/fairy/dragon feather sprite with alpha
  const w = 64, h = 128;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  const g = ctx.createLinearGradient(0, -56, 0, 56);
  g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
  g.addColorStop(0.12, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.65, 'rgba(255,248,235,0.88)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -58);
  ctx.bezierCurveTo(22, -30, 24, 18, 6, 54);
  ctx.lineTo(0, 44);
  ctx.lineTo(-6, 54);
  ctx.bezierCurveTo(-24, 18, -22, -30, 0, -58);
  ctx.closePath();
  ctx.fill();
  // Crisp rachis quill spine + barb notches
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(0, 56);
  ctx.stroke();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getMuFxTextures(maxAnisotropy = 4) {
  if (_fxBank) return _fxBank;
  const loader = new THREE.TextureLoader();
  const base = `${getBasePath()}assets/textures/mu_fx/`;

  const load = (file, repeat = false, srgb = true) => {
    const tex = loader.load(`${base}${file}`);
    tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = Math.min(maxAnisotropy, 4);
    return tex;
  };

  _fxBank = {
    chrome01:      load('Chrome01.jpg', true, true),
    chrome02:      load('Chrome02.jpg', true, true),
    chrome07:      load('Chrome07.jpg', true, true),
    shiny01:       load('Shiny01.jpg', false, true),
    shiny02:       load('Shiny02.jpg', false, true),
    flare:         load('Flare.jpg', false, true),
    flame01:       load('Flame01.jpg', false, true),
    fire01:        load('Fire01.jpg', false, true),
    torchfire:     load('Torchfire.jpg', false, true),
    spark01:       load('Spark01.jpg', false, true),
    spark03:       load('Spark03.jpg', false, true),
    swordEff:      load('SwordEff.jpg', true, true),
    blur01:        load('blur01.jpg', false, true),
    jointSpirit:   load('JointSpirit01.jpg', true, true),
    jointThunder:  load('JointThunder01.jpg', true, true),
    thunder01:     load('Thunder01.jpg', false, true),
    jointEnergy:   load('JointEnergy01.jpg', true, true),
    magicCircle:   load('Magic_Circle1.jpg', false, true),
    magicGround:   load('Magic_Ground1.jpg', false, true),
    shockwave:     load('Shockwave.jpg', false, true),
    explosion:     load('Explotion01.jpg', false, true),
    kwave:         load('Kwave.jpg', false, true),
    piercing:      load('Piercing.jpg', false, true),
    impack03:      load('Impack03.jpg', false, true),
    cloudLight:    load('cloudLight.jpg', true, true),
    smoke:         load('MAP_SMOKE1.jpg', false, true),
    leafLorencia:  load('leaf_lorencia.png', false, true),
    leafNoria:     load('leaf_noria.png', false, true),
    snowDevias:    load('snow_devias.png', false, true),
    leafAtlans:    load('leaf_atlans.jpg', false, true),
    bubble:        createProceduralBubbleTexture(),
    feather:       createProceduralFeatherTexture()
  };
  return _fxBank;
}

// =========================================================================
// 2. RUNTIME MICRO-DETAIL & PBR MAP DERIVATION (Kills Laminated Paper Look!)
// =========================================================================
const _derivedCache = new WeakMap();

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

// Blazing-fast integer hash (~50x faster than Math.sin per pixel!)
function hash2(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function goldMask(r, g, b, l, s) {
  if (r < g || g < b || r === b) return 0;
  const hue = (60 * (g - b)) / (r - b);
  return (
    smoothstep(32, 38, hue) *
    (1 - smoothstep(56, 64, hue)) *
    smoothstep(0.38, 0.56, s) *
    smoothstep(0.32, 0.52, l)
  );
}

/**
 * Classifies a MU texture filename into a tactile surface category so skin/hair/leather
 * never look like chrome plastic while steel/gold armor & forged weapons pop with crisp relief!
 */
export function classifyMuSurface(matName = '', assetUrl = '') {
  const n = String(matName || '').toLowerCase();
  const u = String(assetUrl || '').toLowerCase();

  // Physical drops (Línea IV)
  if (/\/drop_(bless|soul|life|chaos)(_d)?\.glb/.test(u)) return 'gem';
  if (/\/drop_zen(_d)?\.glb/.test(u)) return 'gold';
  if (/\/drop_box(_d)?\.glb/.test(u)) return 'armor';

  // Hair & human/hero skin (Línea III — never metallic!)
  if (/hair|heair/.test(n)) return 'hair';
  if (/^(levelclass107|tknighta|sfbody|skinclass[12]06head_n)\./.test(n)) return 'skin';
  if (/^skinclass[1-6]06_(glovecloth|lowertail)\./.test(n)) return 'cloth';
  if (/^skinclass[1-6]06_(upper|lower|headhelmet|glove|boot)\./.test(n)) return 'armor';
  if (/skin|face|head_base|man0|woman0|class0|barbarian|level_man|level_woman|level_elf/.test(n)) return 'skin';

  // Wings & capes (Línea IV)
  if (/\/(items\/wing_|item_wing_)/.test(u) || /wing|ndw|newww|lpwing/.test(n)) return 'wing';

  // Dedicated NPC material separation (Línea III — 20 NPCs including Hanzo, Lumen, Liam, Chaos Goblin, Lugard, Marlon, Raul, Archangel)
  if (/\/npc_/.test(u)) {
    if (/jewel|medicine|gem|crystal|glasses/.test(n)) return 'gem';
    if (/sword|sward|wand|staff|bow|mace|hammer/.test(n)) return 'weapon';
    if (/gold|treasure_chest/.test(n)) return 'gold';
    if (/head_|duprian_head|dopleganger_head|snow_girl|sebina|npc\.jpg/.test(n)) return 'skin';
    if (/tile_0[23]|upper_|lower_|gloves_|boots_|muujbody|guard_|machine|suho|stone|ng01|kannpc/.test(n)) return 'armor';
    if (/scarf|cloth|coat|science|magic_shop|snows|cristeen_body|julia_body|tailor_body|lplower|hpp/.test(n)) return 'cloth';
    if (/smith|ob3|ob\.jpg|chair|pillar|carriage|pipe|ricks|mirazu/.test(n)) return 'leather';
    return 'cloth';
  }

  // Dedicated Creature & Boss material separation (Línea V — 33 Mobs + 9 Bosses)
  if (/\/(mob_|boss_)/.test(u)) {
    if (/sword|polearm|spear|wand|staff|axe|mace/.test(n)) return 'weapon';
    if (/eye|jewel|gem|magic_bb/.test(n)) return 'gem';
    if (/helmat|helm|armor|baron|suhobody|guard|shield|knight/.test(n)) return 'armor';
    if (/cloth|clothes/.test(n)) return 'cloth';
    if (/skelet|lich|curse_rich|shadow_b|ktutl|death_angel|bone|skull/.test(u) || /curse_rich|ktutl|bone|skull/.test(n)) return 'bone';
    if (/dragon|drakan|hydra|gorgon|bahamut|lizard|vepar|phoenix|alquamos/.test(u) || /^p_d\.|^bbbb|^bbb0|^fs0|^starp/.test(n)) return 'scales';
    if (/yeti|wolf|hound|bull_fighter|rabbit|butterfly|goblin|golem|valkyrie/.test(u) || /fur|bulldug|rabbit|totemgolem|leaf/.test(n)) return 'fur';
    if (/kundun|balrog|selupan|maya_hand|tantallos|mutant|blood_soldier|devil|beam_knight|dark_knight|death_knight|phantom_knight|ice_queen|assassin|agon/.test(u)) return 'chitin';
    return 'chitin';
  }

  // Official MU Ridden Mounts (Fenrir, Dark Horse, Uniria, Dinorant — organic fur/scales/armored hide!)
  if (/\/items\/mount_/.test(u)) {
    if (/wing/.test(n)) return 'wing';
    if (/saddle|frontshd/.test(n)) return 'armor';
    if (/dinorant/.test(u) || /^rdgon/.test(n)) return 'scales';
    if (/fenrir/.test(u) || /fenril|panril/.test(n)) return 'chitin';
    return 'fur';
  }

  // Hero Armor Sets & Weapons (Línea IV)
  if (/\/set_(pad|silk|vine|wind|sphinx)\./.test(u)) return 'cloth';
  if (u.includes('/shd_sahamutt_book') || u.includes('/set_leather.')) return 'leather';
  if (u.includes('/sets/')) return 'armor';
  if (/\/(items\/|item_)/.test(u) || /sword|blade|staff|wand|bow|scepter|mace|spear|shield|claw|spweapon|stick/.test(n)) return 'weapon';
  if (/upper_|lower_|head_|gloves_|boots_|helm|armor/.test(n)) return 'armor';
  return 'prop';
}

// Keep the authored aspect ratio, including skinny belts, grips and plumes.
// The largest native equipment/body sheets are 256px. Limit upsampling of tiny maps.
export function detailDimensions(width, height, surface) {
  const longest = Math.max(width, height);
  const cap = surface === 'prop' ? 128 : 256;
  const target = surface === 'weapon' ? 192
               : surface === 'prop' ? 96
               : (surface === 'scales' || surface === 'chitin' || surface === 'bone' || surface === 'fur') ? 160
               : 128;
  const scale = Math.min(cap / longest, Math.max(1, Math.min(8, target / longest)));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Synthesizes crisp upscaled micro-detailed Diffuse + Sobel Normal Map + Roughness Map + Metalness Map
 * directly from any loaded MU texture image. Cached per image object so zero duplicate work!
 */
export function deriveMuDetailMaps(srcTex, surface = 'armor', maxAnisotropy = 8) {
  if (!srcTex || !srcTex.image) return null;
  const img = srcTex.image;
  const srcW = img.width || img.naturalWidth || 0;
  const srcH = img.height || img.naturalHeight || 0;
  if (srcW < 4 || srcH < 4) return null;

  let bySurf = _derivedCache.get(img);
  if (!bySurf) {
    bySurf = {};
    _derivedCache.set(img, bySurf);
  }
  if (bySurf[surface]) return bySurf[surface];

  const { width: w, height: h } = detailDimensions(srcW, srcH, surface);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, w, h);

  let imgData;
  try {
    imgData = ctx.getImageData(0, 0, w, h);
  } catch {
    return null;
  }
  const src = imgData.data;
  const count = w * h;

  // Pass 1: Extract luminance & saturation
  const luma = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const r = src[i * 4] / 255;
    const g = src[i * 4 + 1] / 255;
    const b = src[i * 4 + 2] / 255;
    luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  // Clamp atlas borders instead of embossing unrelated texels on the opposite edge.
  const address = (x, y) => Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x));
  const atL = (x, y) => luma[address(x, y)];

  // Pass 2: Enhance Diffuse (unsharp detail + micro-contrast + tactile forged grain / weave)
  // and build heightfield for crisp Sobel normal generation!
  const outDiff = new Uint8ClampedArray(count * 4);
  const heightBuf = new Float32Array(count);
  const sharpAmt = surface === 'weapon' ? 0.86 : surface === 'armor' ? 0.68 : surface === 'skin' ? 0.26 : 0.48;
  const grainAmt = surface === 'weapon' ? 0.047 : surface === 'armor' ? 0.042 : 0.032;
  const contrastGain = surface === 'skin' ? 1.04 : 1.14;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const idx = i * 4;
      const a = src[idx + 3];
      const l = luma[i];

      const blurL = (
        atL(x - 1, y - 1) + 2 * atL(x, y - 1) + atL(x + 1, y - 1) +
        2 * atL(x - 1, y) + 4 * l + 2 * atL(x + 1, y) +
        atL(x - 1, y + 1) + 2 * atL(x, y + 1) + atL(x + 1, y + 1)
      ) / 16;

      // Crisp local edge sharpening + subtle forged brushed/hammered grain
      const hp = (l - blurL) * sharpAmt;
      let grain = 0;
      if (surface === 'weapon') {
        // Directional brushed forged-steel grain + fine hammered micro-pits
        const brush = (hash2(x >> 1, y * 2) - 0.5) * 0.65 + (hash2(x, y) - 0.5) * 0.35;
        grain = brush * grainAmt * (0.45 + 0.55 * l);
      } else if (surface === 'armor') {
        // Forged metal micro-texture on bright plates, leather pebble on dark areas
        const forge = (hash2(x, y) - 0.5) * 0.7 + (hash2(x >> 1, y >> 1) - 0.5) * 0.3;
        grain = forge * grainAmt;
      } else if (surface === 'leather') {
        grain = (hash2(x, y) - 0.5) * 0.052 + Math.sin(x * 1.8 + y * 0.35) * 0.009;
      } else if (surface === 'hair') {
        grain = (hash2(x, y >> 3) - 0.5) * 0.043;
      } else if (surface === 'wing') {
        // Fine feathered/leathery striations along the wing span
        const stria = (hash2(x * 2, y >> 1) - 0.5) * 0.7 + (hash2(x, y) - 0.5) * 0.3;
        grain = stria * grainAmt;
      }

      // Rich micro-contrast lift (deepens dark crevices so patterns don't look flat!)
      const delta = hp + grain;
      const cScale = 1 + (l - 0.46) * (contrastGain - 1);
      for (let ch = 0; ch < 3; ch++) {
        let v = (src[idx + ch] / 255) * cScale + delta;
        // Subtle saturation enrichment on armor/weapons so crimson/gold stay vivid
        if (surface === 'armor' || surface === 'weapon') {
          v = l + (v - l) * 1.09;
        }
        outDiff[idx + ch] = Math.max(0, Math.min(255, Math.round(v * 255)));
      }
      outDiff[idx + 3] = a;

      // Do not turn alpha cutout borders into a thick raised rim.
      if (a < 10) { heightBuf[i] = blurL; continue; }
      // Heightfield combines enhanced luminance + micro-grain for tactile specular break-up
      heightBuf[i] = Math.max(0, Math.min(1, l + hp * 0.65 + grain * 1.4));
    }
  }

  ctx.putImageData(new ImageData(outDiff, w, h), 0, 0);

  // Pass 3: Derive Normal Map + Roughness/Metalness Map (OpenMU pbrDerive.ts normalized Sobel!)
  const normalBytes = new Uint8Array(count * 4);
  const mrBytes = new Uint8Array(count * 4); // R = AO/cavity, G = roughness, B = metalness
  const normalStr = surface === 'weapon' ? 2.35 : surface === 'armor' ? 1.95 : surface === 'wing' ? 1.55 : surface === 'skin' ? 0.65 : 1.35;
  const SOBEL_NORM = 1 / 8;

  const packRelief = ['armor', 'weapon', 'gold', 'cloth', 'leather', 'wing'].includes(surface);
  const atH = (x, y) => heightBuf[address(x, y)];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const idx = i * 4;

      const dx =
        atH(x + 1, y - 1) + 2 * atH(x + 1, y) + atH(x + 1, y + 1) -
        (atH(x - 1, y - 1) + 2 * atH(x - 1, y) + atH(x - 1, y + 1));
      const dy =
        atH(x - 1, y + 1) + 2 * atH(x, y + 1) + atH(x + 1, y + 1) -
        (atH(x - 1, y - 1) + 2 * atH(x, y - 1) + atH(x + 1, y - 1));

      let nx = -dx * SOBEL_NORM * normalStr;
      let ny = -dy * SOBEL_NORM * normalStr;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen; ny *= invLen; nz *= invLen;

      normalBytes[idx]     = Math.round((nx * 0.5 + 0.5) * 255);
      normalBytes[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalBytes[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalBytes[idx + 3] = 255;

      const r = outDiff[idx] / 255;
      const g = outDiff[idx + 1] / 255;
      const b = outDiff[idx + 2] / 255;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      const s = mx > 0.001 ? (mx - mn) / mx : 0;

      // Steel grey + saturated gold classifier (from OpenMu pbrDerive.ts!)
      const steel = Math.max(0, Math.min(1, 1 - s * 4.5)) * smoothstep(0.18, 0.52, l);
      const gold = goldMask(r, g, b, l, s);
      const cavity = smoothstep(0.06, 0.26, l); // dark grooves = matte AO crevices!

      let metal = 0.04;
      let rough = 0.85;
      if (surface === 'gold') {
        metal = 0.87;
        rough = 0.37 - 0.13 * l;
      } else if (surface === 'gem') {
        metal = 0.22;
        rough = 0.26 - 0.12 * l;
      } else if (surface === 'leather' || surface === 'cloth') {
        metal = gold * cavity * 0.76;
        rough = 0.83 - 0.37 * metal - 0.085 * l;
      } else if (surface === 'hair') {
        metal = 0;
        rough = 0.72 - 0.19 * l;
      } else if (surface === 'weapon') {
        // Forged weapons: razor steel & gold filigree gleam; dark leather grip/grooves stay matte
        metal = Math.max(steel * 0.88, gold * 0.92, smoothstep(0.32, 0.72, l) * 0.45) * cavity;
        rough = 0.72 - 0.48 * Math.max(metal, smoothstep(0.42, 0.88, l) * 0.72);
      } else if (surface === 'armor') {
        // Armor: gold trim & bright steel plates gleam; crimson enamel/cloth/leather stay richly textured!
        metal = Math.max(steel * 0.76, gold * 0.86) * cavity;
        rough = 0.82 - 0.45 * metal - 0.12 * smoothstep(0.45, 0.9, l);
      } else if (surface === 'wing') {
        // Wings: dark leathery/feathered membrane stays tactile (NEVER shiny plastic!), metallic bone spine gleams gently
        metal = Math.max(steel * 0.35, gold * 0.55) * smoothstep(0.35, 0.7, l);
        rough = 0.84 - 0.28 * metal;
      } else if (surface === 'skin') {
        metal = 0.0;
        rough = 0.76 - 0.10 * smoothstep(0.4, 0.8, l);
      } else if (surface === 'scales') {
        // Reptilian/dragon scales: slight satin ridge sheen, matte crevices, zero plastic wash
        metal = Math.max(gold * 0.45, steel * 0.18) * cavity;
        rough = 0.68 - 0.24 * smoothstep(0.35, 0.82, l) - 0.12 * metal;
      } else if (surface === 'bone') {
        // Weathered skeleton/lich bone: dry ivory highlights, chalky pores, zero metallic sheen
        metal = gold * cavity * 0.35;
        rough = 0.78 - 0.16 * smoothstep(0.45, 0.88, l);
      } else if (surface === 'chitin') {
        // Demon/boss dark armored carapace: satin-hard plates with dark matte joints
        metal = Math.max(steel * 0.42, gold * 0.68, smoothstep(0.42, 0.85, l) * 0.25) * cavity;
        rough = 0.64 - 0.30 * metal - 0.14 * smoothstep(0.42, 0.88, l);
      } else if (surface === 'fur') {
        // Beast fur / wool / heavy hide: soft matte diffuse, never chrome
        metal = 0.0;
        rough = 0.90 - 0.12 * smoothstep(0.45, 0.85, l);
      } else {
        metal = Math.max(steel * 0.45, gold * 0.65) * cavity;
        rough = 0.90 - 0.30 * metal - 0.10 * smoothstep(0.5, 0.9, l);
      }

      mrBytes[idx]     = Math.round(Math.max(0, Math.min(1, cavity)) * 255);
      mrBytes[idx + 1] = Math.round(Math.max(0.14, Math.min(0.96, rough)) * 255);
      mrBytes[idx + 2] = Math.round(Math.max(0.0, Math.min(0.94, metal)) * 255);
      // Signed two-scale relief in the spare ORM channel. Avoid embossing
      // transparent borders. Alpha of the original colour map stays intact.
      let relief = 0;
      if (packRelief && src[idx + 3] > 127) {
        const center = luma[i];
        const delta = j => src[4 * j + 3] > 127 ? center - luma[j] : 0;
        const near = delta(address(x-1,y)) + delta(address(x+1,y)) + delta(address(x,y-1)) + delta(address(x,y+1));
        const far = delta(address(x-2,y-2)) + delta(address(x+2,y-2)) + delta(address(x-2,y+2)) + delta(address(x+2,y+2));
        relief = 0.40 * near + 0.22 * far;
      }
      mrBytes[idx + 3] = packRelief ? Math.round(128 + 127 * Math.max(-1, Math.min(1, relief))) : 255;
    }
  }

  const copyTexSettings = (t, isSrgb) => {
    t.wrapS = srcTex.wrapS;
    t.wrapT = srcTex.wrapT;
    t.repeat.copy(srcTex.repeat);
    t.offset.copy(srcTex.offset);
    t.flipY = srcTex.flipY;
    t.anisotropy = maxAnisotropy;
    t.colorSpace = isSrgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  };

  const enhancedMap = copyTexSettings(new THREE.CanvasTexture(canvas), true);
  const normalMap = copyTexSettings(new THREE.DataTexture(normalBytes, w, h, THREE.RGBAFormat), false);
  const mrMap = copyTexSettings(new THREE.DataTexture(mrBytes, w, h, THREE.RGBAFormat), false);

  const result = { enhancedMap, normalMap, mrMap, surface };
  bySurf[surface] = result;
  return result;
}

/**
 * Applies crisp micro-detail, derived normal/roughness/metalness maps, and anti-plastic PBR calibration
 * to a Three.js MeshStandardMaterial loaded from a MU Online GLB.
 */
export function applyMuDetailToMaterial(mat, assetUrl = '', maxAnisotropy = 8) {
  if (!mat || mat.isMeshBasicMaterial || !mat.map || mat.userData.muSurface) return mat;
  const surface = classifyMuSurface(mat.name, assetUrl);
  // Authored GLB maps already encode the engraved pattern and material masks.
  if (mat.userData.dragonPBR === 2 && mat.normalMap && mat.metalnessMap && mat.roughnessMap) {
    mat.userData.muSurface = surface;
    mat.userData.gearProfile = gearSurface(assetUrl, surface);
    mat.normalMap.anisotropy = mat.metalnessMap.anisotropy = maxAnisotropy;
    if (mat.emissiveMap) {
      mat.emissiveMap.anisotropy = maxAnisotropy;
      mat.userData.cenizaEvolution = true;
    }
    mat.envMapIntensity = mat.userData.cenizaEvolution ? 1.05 : 0.88;
    mat.needsUpdate = true;
    return mat;
  }
  const derived = deriveMuDetailMaps(mat.map, surface, maxAnisotropy);
  if (!derived) return mat;

  mat.map = derived.enhancedMap;
  mat.normalMap = derived.normalMap;
  const nScale = surface === 'weapon' ? 1.45
               : surface === 'armor'  ? 1.25
               : surface === 'scales' ? 1.30
               : surface === 'chitin' ? 1.25
               : surface === 'bone'   ? 1.15
               : surface === 'wing'   ? 1.05
               : surface === 'fur'    ? 0.90
               : surface === 'skin'   ? 0.55
               : 0.95;
  mat.normalScale = new THREE.Vector2(nScale, nScale);
  mat.roughnessMap = derived.mrMap; // Three.js reads G channel
  mat.metalnessMap = derived.mrMap; // Three.js reads B channel
  mat.roughness = 1.0;
  mat.metalness = 1.0;

  if (surface === 'gem') mat.flatShading = true;
  if (mat.alphaTest > 0) mat.alphaToCoverage = true;

  // Strip the flat white-gray emissive wash baked into wing/item GLBs so dark membranes & steel read with real depth!
  if (mat.emissive) {
    mat.emissive.setRGB(0, 0, 0);
    mat.emissiveMap = null;
    mat.emissiveIntensity = 0;
  }

  // Calibrated IBL envMap intensity so RoomEnvironment adds subtle realistic rim reflections without bleaching diffuse art!
  if ('envMapIntensity' in mat) {
    mat.envMapIntensity = surface === 'weapon' ? 0.86
                        : surface === 'armor'  ? 0.60
                        : surface === 'chitin' ? 0.52
                        : surface === 'scales' ? 0.44
                        : surface === 'wing'   ? 0.35
                        : surface === 'bone'   ? 0.28
                        : surface === 'gold'   ? 1.05
                        : surface === 'gem'    ? 1.40
                        : surface === 'skin'   ? 0.19
                        : surface === 'fur'    ? 0.18
                        : 0.24;
  }
  mat.userData.muSurface = surface;
  const profile = gearSurface(assetUrl, surface);
  if (profile) {
    mat.userData.gearProfile = profile;
    // Several later sets paint exposed arms and legs into the armor sheet.
    mat.userData.gearMixed = /^skinclass[3-6]06_(upper|lower|glove|boot)\./i.test(mat.name);
  }
  mat.needsUpdate = true;
  return mat;
}

// =========================================================================
// 3. AUTHENTIC OPENMU +7..+15 / CHROME / METAL / EXCELLENT / ANCIENT SHADER
// =========================================================================
// Exact bitflags matching OpenMu-Client-Babylon itemMaterial.ts + item_looks/*.ts
export const MU_FX_EXCELLENT   = 1;
export const MU_FX_ANCIENT     = 2;
export const MU_FX_ARCHANGEL   = 4;  // Shiny01 RENDER_METAL + scrolling Chrome01 (Divine Sword/Bow/Staff/Scepter of Archangel!)
export const MU_FX_BONE_BLADE  = 8;  // Chrome07 molten amber sweep (Bone Blade / Explosion Blade / Daybreak!)
export const MU_FX_ARCANE      = 16; // Chrome01 + Chrome02 sapphire/violet pulse (Staff of Kundun / Rune Blade / Viper!)
export const MU_FX_GOLDEN_MOB  = 32; // OpenMU BodyShine (Golden Dragon / Golden Goblin liquid-gold additive sheen!)
export const MU_FX_CENIZA      = 64; // Next-Gen 5-Stage Dark Fantasy Evolution (+0..+6 Basalto -> +7..+9 Metal -> +10..+11 Fisura -> +12..+13 Aura -> +14..+15 Ceniza Viva!)

// Classic MU PartObjectColor chrome palette per item/set signature
export function resolveMuChromeProfile(itemKey = '', setId = '', plus = 0, rarity = 'common') {
  const k = String(itemKey || setId || '').toLowerCase();
  let flags = 0;
  if (rarity === 'rare' || rarity === 'epic') flags |= MU_FX_EXCELLENT;
  if (rarity === 'legendary') flags |= MU_FX_ANCIENT;

  let chromeHex = 0xff9828;  // Classic MU PartObjectColor[0] golden-amber
  let chrome2Hex = 0xffb844; // Classic MU +11..+15 golden-white

  if (k.includes('ceniza')) {
    flags = MU_FX_CENIZA;
    chromeHex = 0xff6b1a;
    chrome2Hex = 0xffc84a;
  } else if (k.includes('archangel')) {
    flags |= MU_FX_ARCHANGEL;
    chromeHex = 0xffd27a;
    chrome2Hex = 0xfff0c2;
  } else if (k.includes('bone_blade') || k.includes('explosion') || k.includes('daybreak') || k.includes('flame') || k.includes('balrog')) {
    flags |= MU_FX_BONE_BLADE;
    chromeHex = 0xff7b28;
    chrome2Hex = 0xffc455;
  } else if (k.includes('kundun') || k.includes('rune_blade') || k.includes('grand_soul') || k.includes('grandsoul') || k.includes('legendary') || k.includes('viper') || k.includes('storm_crow')) {
    flags |= MU_FX_ARCANE;
    chromeHex = 0x4ca8ff;
    chrome2Hex = 0x8cd8ff;
  } else if (k.includes('dragon') || k.includes('phoenix') || k.includes('sacred')) {
    chromeHex = 0xff9a28;
    chrome2Hex = 0xffcf54;
  } else if (k.includes('guardian') || k.includes('spirit') || k.includes('wind') || k.includes('sylph') || k.includes('celestial')) {
    chromeHex = 0x62e89c;
    chrome2Hex = 0xb8ffd4;
  } else if (k.includes('dark_master') || k.includes('dark_steel') || k.includes('scepter')) {
    chromeHex = 0xf5c84c;
    chrome2Hex = 0xfff0a0;
  } else if (k.includes('red_wing') || k.includes('mystery') || k.includes('redwing') || k.includes('sahamutt')) {
    chromeHex = 0xe879f9;
    chrome2Hex = 0xf5b8ff;
  }

  return {
    plus: Math.max(0, Math.min(15, plus | 0)),
    flags,
    chromeColor: new THREE.Color(chromeHex),
    chrome2Color: new THREE.Color(chrome2Hex)
  };
}

export function createMuEnchantUniforms(opts = {}) {
  const fx = getMuFxTextures();
  return {
    uMuTime:       { value: 0 },
    uMuLevel:      { value: opts.level ?? 0 },          // Legacy normalized 0..1 intensity
    uMuPlus:       { value: opts.plus ?? 0 },           // Exact MU +0..+15 level
    uMuFlags:      { value: opts.flags ?? 0 },          // Bitmask (Excellent, Ancient, Archangel, BoneBlade, Arcane, GoldenMob, Ceniza)
    uMuColor:      { value: opts.chromeColor ? opts.chromeColor.clone() : new THREE.Color(0xff9828) },
    uMuChrome2Col: { value: opts.chrome2Color ? opts.chrome2Color.clone() : new THREE.Color(0xffcf54) },
    uMuChrome01:   { value: fx.chrome01 },
    uMuChrome02:   { value: fx.chrome02 },
    uMuChrome07:   { value: fx.chrome07 },
    uMuShiny01:    { value: fx.shiny01 }
  };
}

const GLOBAL_STYLE_D_UNIFORM = { value: 0.0 };

export function setVisualStyleD(enabled) {
  GLOBAL_STYLE_D_UNIFORM.value = enabled ? 1.0 : 0.0;
}

export function getVisualStyleDUniform() {
  return GLOBAL_STYLE_D_UNIFORM;
}

/**
 * Injects the authentic OpenMU Chrome01 / Chrome02 / Chrome07 / Shiny01 world-normal shader
 * directly into a Three.js MeshStandardMaterial. Enhances metal & trim WITHOUT washing out diffuse detail!
 * For next-gen Ceniza Viva authored PBR+Emissive assets, drives the 5-stage +0..+15 visual evolution!
 */
export function injectOpenMuShader(material, uniforms) {
  if (!material || material.isMeshBasicMaterial) return uniforms;
  const uni = uniforms || createMuEnchantUniforms();
  // Guarantee textures exist even if caller passed legacy 3-uniform object
  const fx = getMuFxTextures();
  if (!uni.uMuPlus)       uni.uMuPlus       = { value: 0 };
  if (!uni.uMuFlags)      uni.uMuFlags      = { value: 0 };
  if (!uni.uMuChrome2Col) uni.uMuChrome2Col = { value: new THREE.Color(0xffcf54) };
  if (!uni.uMuChrome01)   uni.uMuChrome01   = { value: fx.chrome01 };
  if (!uni.uMuChrome02)   uni.uMuChrome02   = { value: fx.chrome02 };
  if (!uni.uMuChrome07)   uni.uMuChrome07   = { value: fx.chrome07 };
  if (!uni.uMuShiny01)    uni.uMuShiny01    = { value: fx.shiny01 };

  const hasCenizaEvo = !!(material.userData?.cenizaEvolution || material.emissiveMap);
  material.userData.muUniforms = uni;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      uMuTime:       uni.uMuTime,
      uMuLevel:      uni.uMuLevel,
      uMuPlus:       uni.uMuPlus,
      uMuFlags:      uni.uMuFlags,
      uMuColor:      uni.uMuColor,
      uMuChrome2Col: uni.uMuChrome2Col,
      uMuChrome01:   uni.uMuChrome01,
      uMuChrome02:   uni.uMuChrome02,
      uMuChrome07:   uni.uMuChrome07,
      uMuShiny01:    uni.uMuShiny01,
      uMuStyleD:     GLOBAL_STYLE_D_UNIFORM
    });

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec2 vMuBaseUv;`
      )
      .replace(
        '#include <project_vertex>',
        `#if defined(USE_UV) || defined(USE_MAP) || defined(USE_NORMALMAP) || defined(USE_ROUGHNESSMAP) || defined(USE_METALNESSMAP)
          vMuBaseUv = uv;
        #else
          vMuBaseUv = transformed.xy * 0.5;
        #endif
        #include <project_vertex>`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uMuTime;
        uniform float uMuLevel;
        uniform float uMuPlus;
        uniform float uMuFlags;
        uniform vec3 uMuColor;
        uniform vec3 uMuChrome2Col;
        uniform sampler2D uMuChrome01;
        uniform sampler2D uMuChrome02;
        uniform sampler2D uMuChrome07;
        uniform sampler2D uMuShiny01;
        uniform float uMuStyleD;
        varying vec2 vMuBaseUv;`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `${hasCenizaEvo ? `
        #ifdef USE_EMISSIVEMAP
          vec3 cenizaAuthoredMagma = texture2D(emissiveMap, vEmissiveMapUv).rgb;
        #else
          vec3 cenizaAuthoredMagma = vec3(0.0);
        #endif
        totalEmissiveRadiance = vec3(0.0);
        ` : '#include <emissivemap_fragment>'}
        // Use the actual skinned, normal-mapped surface in view space.
        vec3 muViewN = normalize(normal);
        vec3 muN = normalize(muViewN * mat3(viewMatrix));
        // OpenMU Z-up normal remap: (world.x, world.z, world.y)
        vec3 nm = vec3(muN.x, muN.z, muN.y);
        vec3 muV = normalize(vViewPosition);
        float muFres = pow(1.0 - clamp(abs(dot(muViewN, muV)), 0.0, 1.0), 3.4);
        float texLum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
        // Weight metallic chrome by texel brightness so dark crevices, cloth & leather keep crisp relief!
        float polished = smoothstep(0.08, 0.75, metalnessFactor);
        float leatherMask = (1.0 - polished) * (1.0 - smoothstep(0.62, 0.90, roughnessFactor));
        float trimWeight = mix(0.065, 0.87, smoothstep(0.035, 0.56, texLum)) * (0.54 + 0.46 * polished);
        // Moving pinpoints follow the reflection vector: sharp steel glint + broad warm leather sheen, matte cloth!
        vec3 reflected = reflect(-muV, muViewN);
        float facing = max(dot(reflected, normalize(vec3(-0.42, 0.68, 0.64))), 0.0);
        float glint = pow(facing, mix(100.0, 20.0, roughnessFactor));
        int muFlags = int(uMuFlags + 0.5);
        float effPlus = uMuPlus > 0.5 ? uMuPlus : (uMuLevel > 0.01 ? (6.5 + uMuLevel * 22.0) : 0.0);

        ${hasCenizaEvo ? `
        // =====================================================================
        // NEXT-GEN 5-STAGE +0..+15 EQUIPMENT VISUAL EVOLUTION (Ceniza Viva PBR)
        //   +0..+6 : Materiales naturales y desgaste (Basalto — zero artificial glow)
        //   +7..+9 : Reflejos metálicos y grabados iluminados
        //   +10..+11: Energía interna y grietas incandescentes (Fisura)
        //   +12..+13: Partículas mágicas y ornamentación avanzada
        //   +14..+15: Apariencia legendaria y efectos dinámicos (Ceniza Viva!)
        // =====================================================================
        float magmaMask = max(cenizaAuthoredMagma.r, max(cenizaAuthoredMagma.g, cenizaAuthoredMagma.b));
        // Forged metallic edge pinpoint (natural aged steel at +0..+6 -> crisp specular gleam at +7..+15!)
        float metalGlintScale = effPlus >= 7.0 ? mix(0.75, 1.10, smoothstep(7.0, 15.0, effPlus)) : 0.36;
        totalEmissiveRadiance += mix(vec3(0.88, 0.92, 1.0), uMuChrome2Col, smoothstep(6.0, 14.0, effPlus) * 0.48) * glint * polished * metalGlintScale;
        // Grounded dark-fantasy rim (subtle cold steel at +0..+6 -> smoldering ember rim at +12..+15!)
        vec3 rimCol = mix(vec3(0.22, 0.26, 0.34), vec3(1.0, 0.38, 0.08), smoothstep(10.0, 15.0, effPlus));
        float rimStr = effPlus >= 12.0 ? mix(0.22, 0.40, smoothstep(12.0, 15.0, effPlus)) : 0.07;
        totalEmissiveRadiance += rimCol * muFres * rimStr * (0.30 + 0.70 * polished);

        if (effPlus >= 7.0 && effPlus < 10.0) {
          // STAGE 2 (+7..+9): Illuminated antique bronze & steel engravings + faint deep smolder!
          float st2 = clamp((effPlus - 7.0) / 2.0, 0.0, 1.0);
          float warmGold = smoothstep(0.04, 0.24, diffuseColor.r - diffuseColor.b) * polished;
          float phase7 = 6.2831853 * (dot(vMuBaseUv, vec2(0.75, 0.42)) - uMuTime * 0.22);
          float sweep7 = pow(max(0.0, cos(phase7)), 24.0);
          totalEmissiveRadiance += uMuChrome2Col * (0.18 + 0.18 * st2) * (warmGold * 0.75 + sweep7 * polished * 0.50);
          totalEmissiveRadiance += cenizaAuthoredMagma * mix(0.16, 0.38, st2);
        } else if (effPlus >= 10.0) {
          // STAGE 3 (+10..+11 Fisura) -> STAGE 4 (+12..+13 Aura) -> STAGE 5 (+14..+15 Ceniza Viva!)
          float breath = 0.86 + 0.14 * sin(uMuTime * 2.8 + dot(vMuBaseUv, vec2(10.0, 7.0)));
          float flowWave = pow(0.5 + 0.5 * sin(uMuTime * 3.6 - vMuBaseUv.y * 16.0 + vMuBaseUv.x * 11.0), 2.2);
          float magmaGain = effPlus < 12.0
            ? mix(0.82, 1.05, clamp(effPlus - 10.0, 0.0, 1.0)) * breath
            : effPlus < 14.0
              ? mix(1.16, 1.38, clamp(effPlus - 12.0, 0.0, 1.0)) * (0.86 + 0.22 * flowWave)
              : mix(1.48, 1.76, clamp(effPlus - 14.0, 0.0, 1.0)) * (0.86 + 0.28 * flowWave);
          // Rich saturated volcanic magma (blazing crimson-orange -> hot amber core, never bleached pale cream under ACES!)
          vec3 lavaTint = mix(cenizaAuthoredMagma, vec3(1.0, 0.28, 0.03) * magmaMask, 0.28);
          totalEmissiveRadiance += lavaTint * magmaGain;
          // Subtle burnished antique-bronze & dark-iron bevel gleam at +10..+15
          float warmGold = smoothstep(0.05, 0.26, diffuseColor.r - diffuseColor.b) * polished;
          float sweepPhase = 6.2831853 * (dot(vMuBaseUv, vec2(0.68, 0.36)) - uMuTime * 0.30);
          float sweepHi = pow(max(0.0, cos(sweepPhase)), 24.0);
          totalEmissiveRadiance += uMuChrome2Col * (warmGold * 0.16 + sweepHi * polished * 0.22) * smoothstep(9.0, 15.0, effPlus);
        }
        ` : `
        totalEmissiveRadiance += mix(vec3(1.0), uMuChrome2Col, 0.32) * glint * polished * mix(0.82, 0.96, uMuStyleD);
        if (uMuStyleD > 0.5) {
          // Broad subtle leather sheen (distinct from razor steel reflection and true-matte cloth)
          float broadSheen = pow(facing, 7.5) * leatherMask * 0.14;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(1.06, 0.98, 0.88) * broadSheen;
        }
        // Narrow, continuous light sweep along the UV of upgraded pieces (+7..+15).
        float phase = 6.2831853 * (dot(vMuBaseUv, vec2(0.61, 0.34)) - uMuTime * 0.26);
        float sweep = pow(max(0.0, cos(phase)), 26.0);
        totalEmissiveRadiance += uMuChrome2Col * sweep * trimWeight * smoothstep(6.0, 15.0, uMuPlus) * 0.58;

        float tms = uMuTime * 1000.0;
        float wave = mod(tms, 10000.0) * 0.0001;
        vec2 uvChrome1 = fract(vec2(nm.z * 0.5 + wave, nm.y * 0.5 + wave * 2.0));
        vec2 uvMetal   = clamp(vec2(nm.z * 0.5 + 0.2, nm.y * 0.5 + 0.5), vec2(0.02), vec2(0.98));

        // 1. Subtle hero silhouette rim (Option D keeps +0 material clean & weighted rather than washed)
        float baseRim = mix(0.14, 0.055 + 0.065 * polished, uMuStyleD);
        totalEmissiveRadiance += vec3(0.22, 0.20, 0.26) * muFres * baseRim;

        // 2. OpenMU Divine Archangel Weapon Pass (Shiny01 RENDER_METAL + scrolling Chrome01)
        if ((muFlags & 4) != 0) {
          vec3 sh = texture2D(uMuShiny01, uvMetal).rgb;
          vec3 ch = texture2D(uMuChrome01, fract(vMuBaseUv + vec2(0.0, uMuTime * 0.14))).rgb;
          vec3 archGold = mix(vec3(0.88, 0.90, 1.0), vec3(1.0, 0.78, 0.36), smoothstep(0.25, 0.85, sh.r));
          totalEmissiveRadiance += (sh * 0.42 + ch * 0.36) * archGold * (0.14 + 0.76 * trimWeight);
        }

        // 3. OpenMU Bone Blade / Molten Weapon Pass (Chrome07 amber sweep)
        if ((muFlags & 8) != 0) {
          float sw7 = mod(tms, 4000.0) * 0.0004 - 0.7;
          vec3 ch7 = texture2D(uMuChrome07, fract(vec2(vMuBaseUv.x + sw7, vMuBaseUv.y))).rgb;
          totalEmissiveRadiance += ch7 * vec3(1.0, 0.62, 0.22) * 0.55 * trimWeight;
        }

        // 4. OpenMU Staff of Kundun / Rune Blade Arcane Chrome Pass
        if ((muFlags & 16) != 0) {
          float pulseA = max(0.0, sin(uMuTime * 4.2)) * 0.35 + 0.25;
          vec3 chA = texture2D(uMuChrome01, uvChrome1).rgb;
          totalEmissiveRadiance += chA * uMuColor * pulseA * trimWeight;
        }

        // 5. OpenMU Golden Invasion Monster BodyShine (Shiny01 + Chrome01 additive gold!)
        if ((muFlags & 32) != 0) {
          vec3 gShine = texture2D(uMuShiny01, uvMetal).rgb + texture2D(uMuChrome01, uvChrome1).rgb;
          totalEmissiveRadiance += gShine * vec3(1.0, 0.56, 0.06) * 0.62;
        }

        // 6. Authentic OpenMU +7..+15 Gear Enhancement Passes (Plan §6.IV.4 graduated progression!)
        if (effPlus >= 7.0) {
          float gain = mix(0.20, 0.38, smoothstep(7.0, 15.0, effPlus));
          vec3 c1 = texture2D(uMuChrome01, uvChrome1).rgb;
          totalEmissiveRadiance += c1 * uMuColor * gain * trimWeight;

          if (effPlus >= 9.0) {
            vec3 sh1 = texture2D(uMuShiny01, uvMetal).rgb;
            totalEmissiveRadiance += sh1 * uMuColor * (gain * 0.78) * trimWeight;
          }

          if (effPlus >= 11.0) {
            vec2 uv2;
            if (effPlus < 13.0) {
              float w2 = mod(tms, 5000.0) * 0.00024 - 0.4;
              uv2 = fract(vec2((nm.z + nm.x) * 0.8 + w2 * 2.0, (nm.y + nm.x) + w2 * 3.0));
            } else {
              vec3 Lv = vec3(cos(tms * 0.001), sin(tms * 0.002), 1.0);
              float d = dot(nm, Lv);
              uv2 = fract(vec2(d + nm.y * 0.5 + Lv.y * 3.0, (1.0 - d) - (nm.z * 0.5 + wave * 3.0)));
            }
            vec3 c2 = texture2D(uMuChrome02, uv2).rgb;
            float breath = 0.78 + 0.22 * sin(uMuTime * 3.8);
            totalEmissiveRadiance += c2 * uMuChrome2Col * (effPlus >= 13.0 ? 0.34 : 0.24) * breath * trimWeight;
            totalEmissiveRadiance += uMuChrome2Col * muFres * (effPlus >= 13.0 ? 0.24 : 0.14) * breath * (0.35 + 0.65 * polished);
          }

          if (effPlus >= 15.0) {
            float engravePulse = pow(max(0.0, sin(uMuTime * 2.6 + dot(vMuBaseUv, vec2(2.2, 1.4)))), 12.0);
            totalEmissiveRadiance += mix(vec3(1.0, 0.94, 0.76), uMuChrome2Col, 0.5) * engravePulse * trimWeight * (0.4 + 0.6 * polished) * 0.72;
          }
        }

        // 7. OpenMU Excellent (Cyan <-> Emerald texture pulse) & Ancient (Sapphire/Gold Chrome02)
        if ((muFlags & 1) != 0) {
          float excL = sin(uMuTime * 2.4) * 0.5 + 0.5;
          vec3 excCol = mix(vec3(0.18, 0.88, 1.0), vec3(0.28, 1.0, 0.48), excL);
          totalEmissiveRadiance += diffuseColor.rgb * excCol * 0.22 * trimWeight;
        } else if ((muFlags & 2) != 0) {
          float ancA = max(0.0, sin(uMuTime * 1.6) * 0.5 + 0.45);
          float dA = dot(nm, vec3(0.0, -0.1, -0.8));
          vec3 cAnc = texture2D(uMuChrome02, fract(vec2(dA, 1.0 - dA))).rgb;
          totalEmissiveRadiance += cAnc * vec3(0.18, 0.65, 1.0) * ancA * 0.32 * trimWeight;
        }
        `}`
      );
  };
  material.customProgramCacheKey = () => hasCenizaEvo ? 'openmu_ceniza_evo5_v1' : 'openmu_s6_pbr_chrome_v6';
  applySurfaceFinish(material);
  return uni;
}
