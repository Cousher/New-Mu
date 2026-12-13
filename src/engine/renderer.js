import { selectRegion } from './regionLighting.js';
// MU: Crónicas de Lorencia — Three.js WebGL2 AAA Engine (PBR + HDR IBL + PCFSoftShadowMap + UnrealBloomPass + CAS Filmic Grading + GLTFLoader)
import {
  THREE,
  EffectComposer,
  RenderPass,
  UnrealBloomPass,
  ShaderPass,
  OutputPass,
  RoomEnvironment
} from '../../vendor/three-engine.js';
import { ZONES, RESOURCE_NODES } from '../data/world.js';
import { LORE_STONES } from '../data/lore.js';
import { CLASS_DATA } from '../data/classes.js';
import { RARITIES, getEquipmentVisuals, getMountVisualForPet, WINGS_BY_CLASS_TIER } from '../data/items.js';
import { hexToRgb, terrainHeight, lerpAngle } from './math.js';
import { buildPbrTextures } from './pbrTextures.js';
import { createItemDisplay, itemDisplaySpec } from './itemDisplay.js';
import { ModelLibrary } from './modelLoader.js';
import { MuWorldRenderer } from './muWorldRenderer.js';
import { isMuSafeZone } from './muMapData.js';
import { createCharacterRig, createViewmodelRig, getSharedGeos, injectMuEnchantShader } from './characterRig.js';
import { createMuEnchantUniforms, injectOpenMuShader, resolveMuChromeProfile, setVisualStyleD } from './muDetailMaps.js';
import { MuSkillVfxRenderer, buildMuMapAmbientFx, createWeaponFx } from './muEffects.js';
import { disposeZoneObjectTree, disposeEntityRig, markSubtreeZoneOwned } from './zoneDisposal.js';
import { computeFramePercentiles, createVariantResolver, buildPerfReport } from './perfMetrics.js';
import { profileFor, AdaptiveScale } from './visualProfile.js';

// =========================================================================
// CUSTOM GLSL SHADERS (HDR Aurora/Mountain Sky, Filmic CAS Grading, VFX)
// =========================================================================
const SKY_VS = `
varying vec3 vWorldDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FS = `
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uTime;
uniform float uAuroraMode; // 0=twilight, 1=fairy_aurora, 2=arctic_aurora, 3=arcane_nebula, 4=infernal, 5=underwater, 6=desert
varying vec3 vWorldDir;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.04 + vec2(11.3, 7.1);
    a *= 0.5;
  }
  return v;
}

// Tarkan: windblown veils over two stationary ridges, continuous across the sky seam.
vec3 desertSky(vec3 dir, vec3 zenith, vec3 horizon, vec3 sunlight) {
  float h = max(dir.y, 0.0);
  float sun = max(dot(dir, normalize(uSunDir)), 0.0);
  vec3 color = mix(horizon, vec3(0.42, 0.145, 0.083), smoothstep(0.00, 0.27, h));
  color = mix(color, zenith, smoothstep(0.18, 0.88, h));
  vec2 drift = vec2(1.0, 0.25) * uTime * 0.017;
  vec2 uv = dir.xz / (h + 0.28) - drift;
  float veil = fbm(uv * vec2(1.2, 2.4) + h * 3.0);
  float haze = smoothstep(0.33, 0.78, veil) * (1.0 - smoothstep(0.12, 0.75, h));
  color = mix(color, horizon * 1.2, haze * 0.46);
  color += sunlight * (0.38 * pow(sun, 9.0) + 0.70 * pow(sun, 165.0));
  color += sunlight * 2.2 * smoothstep(0.9990, 0.9995, sun);
  if (dir.y < 0.19) {
    vec2 bearing = dir.xz / max(length(dir.xz), 0.001);
    float crest = fbm(bearing * 4.8);
    float mesas = 0.045 + crest * 0.05 + 0.09 * smoothstep(0.43, 0.58, crest);
    float nearRidge = 0.025 + fbm(bearing * 8.4 + 5.3) * 0.085;
    float farMask = 1.0 - smoothstep(mesas - 0.006, mesas + 0.006, dir.y);
    float nearMask = 1.0 - smoothstep(nearRidge - 0.003, nearRidge + 0.003, dir.y);
    color = mix(color, vec3(0.56, 0.245, 0.135), farMask * 0.66);
    color = mix(color, vec3(0.36, 0.14, 0.065), nearMask * 0.72);
    color = mix(color, horizon, (0.48 + 0.32 * haze) * (1.0 - smoothstep(0.0, 0.14, h)));
  }
  return color;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = clamp(dir.y, 0.0, 1.0);

  // Rich atmospheric twilight / golden-hour / arctic / underwater gradient
  vec3 topLin = pow(uSkyTop, vec3(2.0));
  vec3 horLin = pow(uSkyHorizon, vec3(2.0));
  vec3 sunLin = pow(uSunColor, vec3(1.9));
  if (uAuroraMode > 5.5) {
    gl_FragColor = vec4(desertSky(dir, topLin, horLin, sunLin), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  vec3 midLin = mix(horLin, topLin, 0.42) + vec3(0.04, 0.025, 0.06) * (1.0 - step(0.5, uAuroraMode));
  vec3 col = mix(horLin, midLin, smoothstep(0.0, 0.24, h));
  col = mix(col, topLin, smoothstep(0.18, 0.85, h));

  // Rayleigh + Mie solar glow, atmospheric scattering band & crisp sun/moon disc
  vec3 sunD = normalize(uSunDir);
  float sunAmt = max(dot(dir, sunD), 0.0);
  float horizonBand = exp(-abs(dir.y) * 7.5);
  col += sunLin * horizonBand * (0.20 + 0.42 * pow(sunAmt, 3.0));
  col += sunLin * pow(sunAmt, 14.0) * 0.48;
  col += sunLin * pow(sunAmt, 220.0) * 1.95;

  // Zone-specific Celestial Aurora Curtains / Arcane Nebula / Infernal Rift / Atlans Underwater Caustics
  if (dir.y > 0.04 && uAuroraMode > 0.5) {
    vec2 aUv = dir.xz / (dir.y + 0.34);
    float wave = sin(aUv.x * 2.8 + uTime * 0.28 + fbm(aUv * 1.4 + uTime * 0.05) * 3.6);
    float ribbon = smoothstep(0.25, 0.95, 1.0 - abs(wave)) * smoothstep(0.05, 0.28, dir.y) * (1.0 - smoothstep(0.30, 0.88, dir.y));
    float shimmer = 0.55 + 0.45 * fbm(vec2(aUv.x * 4.5 - uTime * 0.14, aUv.y * 2.2));
    vec3 aurCol = vec3(0.15, 0.95, 0.62);
    if (uAuroraMode > 1.5 && uAuroraMode < 2.5) {
      aurCol = mix(vec3(0.12, 0.88, 0.72), vec3(0.32, 0.62, 1.0), smoothstep(0.15, 0.55, dir.y));
    } else if (uAuroraMode >= 2.5 && uAuroraMode < 3.5) {
      aurCol = mix(vec3(0.10, 0.68, 0.96), vec3(0.58, 0.32, 0.95), shimmer);
    } else if (uAuroraMode >= 3.5 && uAuroraMode < 4.5) {
      aurCol = mix(vec3(0.96, 0.24, 0.06), vec3(1.0, 0.58, 0.16), shimmer);
    } else if (uAuroraMode >= 4.5) {
      // Atlans underwater caustic rays filtering down from ocean surface!
      float caust = pow(fbm(aUv * 3.2 + vec2(uTime * 0.16, -uTime * 0.11)), 2.2);
      aurCol = vec3(0.18, 0.86, 0.98) * (0.65 + caust * 1.4);
      ribbon = smoothstep(0.08, 0.65, dir.y) * (0.45 + 0.55 * caust);
    }
    col += aurCol * ribbon * shimmer * 0.42;
  }

  // Multi-layered backlit volumetric FBM cloud deck with silver/gold sun rim
  if (dir.y > 0.015) {
    vec2 cloudUv = dir.xz / (dir.y + 0.22) * 1.15 + vec2(uTime * 0.009, -uTime * 0.005);
    float c1 = fbm(cloudUv);
    float c2 = fbm(cloudUv * 2.15 - vec2(uTime * 0.006, 0.0));
    float density = smoothstep(0.42, 0.82, c1 * 0.70 + c2 * 0.38);
    float fade = smoothstep(0.015, 0.16, dir.y) * (1.0 - smoothstep(0.60, 0.98, dir.y));
    float cloud = density * fade;
    // Sample slight offset toward sun for volumetric self-shadowing & backlit silver-lining!
    float cSun = fbm(cloudUv + sunD.xz * 0.14);
    float rimLit = clamp((c1 - cSun) * 2.4 + 0.5, 0.0, 1.0);
    vec3 cloudShadow = mix(topLin * 0.62, horLin * 0.75, 0.45);
    vec3 cloudBright = horLin * 1.18 + sunLin * (0.35 + 0.75 * pow(sunAmt, 4.0));
    vec3 cloudCol = mix(cloudShadow, cloudBright, clamp(rimLit * 0.75 + sunAmt * 0.45, 0.0, 1.0));
    col = mix(col, cloudCol, cloud * 0.66);
  }

  // Delicate crisp starfield in upper sky (dimmed gracefully near horizon & sun)
  if (dir.y > 0.12) {
    vec2 starUv = dir.xz / (dir.y + 0.42) * 48.0;
    vec2 cell = floor(starUv);
    vec2 f = fract(starUv) - 0.5;
    float rnd = hash21(cell);
    if (rnd > 0.968) {
      vec2 jitter = vec2(hash21(cell + 13.7), hash21(cell + 29.1)) - 0.5;
      float d = length(f - jitter * 0.55);
      float dotStar = 1.0 - smoothstep(0.010, 0.085, d);
      float twinkle = 0.58 + 0.42 * sin(uTime * (2.2 + rnd * 3.8) + rnd * 40.0);
      vec3 starTint = mix(vec3(0.84, 0.90, 1.0), vec3(1.0, 0.92, 0.78), fract(rnd * 17.3));
      float starVis = smoothstep(0.12, 0.42, dir.y) * (1.0 - smoothstep(0.65, 0.96, sunAmt));
      col += starTint * dotStar * twinkle * starVis * 0.92;
    }
  }

  // Distant painterly alpine mountain-range silhouette hugging the horizon
  float az = atan(dir.z, dir.x);
  float mRidge = 0.025 + fbm(vec2(az * 2.6, 1.4)) * 0.075 + fbm(vec2(az * 7.2, 3.8)) * 0.024;
  float mMask = 1.0 - smoothstep(mRidge - 0.008, mRidge + 0.008, dir.y);
  if (mMask > 0.001) {
    vec3 mtnBase = mix(topLin * 0.34, horLin * 0.56, clamp((dir.y + 0.04) * 7.0, 0.0, 1.0));
    vec3 mtnMist = mix(mtnBase, horLin * 0.84 + sunLin * pow(sunAmt, 5.0) * 0.22, 0.45);
    col = mix(col, mtnMist, mMask * 0.88);
  }

  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// AAA Post-Processing Pass: 5-tap Contrast Adaptive Sharpening (CAS) + Dark-Fantasy Filmic Grading + Dynamic Vignette/Combat Pulses
const CINEMATIC_GRADE_SHADER = {
  uniforms: {
    tDiffuse:   { value: null },
    uTexel:     { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uSharpness: { value: 0.32 },
    uVignette:  { value: 0.28 },
    uLowHp:     { value: 0.0 },
    uGoldFlash: { value: 0.0 },
    uStyleD:    { value: 0.0 },
    uTime:      { value: 0.0 }
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexel;
    uniform float uSharpness;
    uniform float uVignette;
    uniform float uLowHp;
    uniform float uGoldFlash;
    uniform float uStyleD;
    uniform float uTime;
    varying vec2 vUv;

    void main() {
      vec3 c  = texture2D(tDiffuse, vUv).rgb;
      // 1. Contrast Adaptive Micro-Sharpening (makes MU stone/armor/weapon textures tack-sharp without ringing)
      float sharpAmt = mix(uSharpness, uSharpness * 1.18, uStyleD);
      if (sharpAmt > 0.001) {
        vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb;
        vec3 avg = (n + s + e + w) * 0.25;
        vec3 detail = clamp(c - avg, vec3(-0.18), vec3(0.18));
        c = max(vec3(0.0), c + detail * sharpAmt);
      }

      // 2. Dark-Fantasy Split-Tone Grading (Option D leans into grounded medieval steel/stone contrast)
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      // Subtle filmic S-curve toe/shoulder in Option D for crisp stone/steel depth without crushing darks
      if (uStyleD > 0.01 && lum > 0.001) {
        float tLum = clamp(lum, 0.0, 1.0);
        float sLum = tLum * tLum * (3.0 - 2.0 * tLum);
        float targetLum = mix(lum, sLum * 0.96 + max(0.0, lum - 1.0), 0.16 * uStyleD);
        c *= clamp(targetLum / lum, 0.84, 1.14);
        lum = targetLum;
      }
      float shadowW = 1.0 - smoothstep(0.0, 0.38, lum);
      float highW   = smoothstep(0.42, 1.30, lum);
      vec3 coolSh = mix(vec3(0.95, 0.98, 1.05), vec3(0.89, 0.95, 1.08), uStyleD);
      vec3 warmHi = mix(vec3(1.04, 1.01, 0.95), vec3(1.08, 1.02, 0.91), uStyleD);
      c *= mix(vec3(1.0), coolSh, shadowW * mix(0.45, 0.62, uStyleD));
      c *= mix(vec3(1.0), warmHi, highW * mix(0.35, 0.48, uStyleD));

      // Gentle saturation / vibrance lift (more disciplined in Option D so snow/sand/enamel never neon-clip)
      float mx = max(c.r, max(c.g, c.b));
      float mn = min(c.r, min(c.g, c.b));
      float sat = (mx - mn) / max(mx, 0.001);
      float vib = (1.0 - sat) * mix(0.14, 0.08, uStyleD);
      c = mix(vec3(lum), c, 1.0 + vib);

      // 3. Cinematic Edge Vignette + Low-HP Heartbeat & Golden Proc/Combo Aura!
      vec2 p = (vUv - 0.5) * 2.0;
      float r2 = dot(p, p);
      float vig = 1.0 - smoothstep(0.42, 1.65, r2) * uVignette;
      c *= vig;

      float edgeMask = smoothstep(0.55, 1.48, r2);
      if (uLowHp > 0.01) {
        float beat = 0.55 + 0.45 * sin(uTime * 6.5);
        c = mix(c, c + vec3(0.55, 0.04, 0.03), edgeMask * uLowHp * beat * 0.65);
      }
      if (uGoldFlash > 0.01) {
        c += vec3(0.75, 0.52, 0.12) * edgeMask * uGoldFlash * 0.45;
      }

      gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);
    }
  `
};

const LAVA_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const LAVA_FS = `
uniform float uTime;
uniform sampler2D uMap;
varying vec2 vUv;
void main() {
  vec2 uv1 = vUv * 20.0 + vec2(uTime * 0.04, -uTime * 0.03);
  vec2 uv2 = vUv * 12.0 - vec2(uTime * 0.03, uTime * 0.04);
  vec3 c1 = texture2D(uMap, uv1).rgb;
  vec3 c2 = texture2D(uMap, uv2).rgb;
  float heat = smoothstep(0.40, 0.90, (c1.r + c2.r) * 0.56);
  vec3 darkCrust = vec3(0.05, 0.01, 0.008);
  vec3 magma = mix(vec3(0.60, 0.11, 0.02), vec3(1.35, 0.44, 0.07), heat);
  vec3 col = mix(darkCrust, magma, heat);
  gl_FragColor = vec4(col, 1.0);
}
`;

const WATER_FS = `
uniform float uTime;
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  float wave = sin(r * 22.0 - uTime * 4.2) * 0.5 + 0.5;
  float shimmer = sin(p.x * 18.0 + uTime * 2.6) * cos(p.y * 18.0 - uTime * 2.2) * 0.5 + 0.5;
  vec3 deep = vec3(0.06, 0.34, 0.56);
  vec3 foam = vec3(0.55, 0.96, 1.28);
  vec3 col = mix(deep, foam, wave * 0.42 + shimmer * 0.34);
  float edge = 1.0 - smoothstep(0.85, 1.0, r);
  gl_FragColor = vec4(col, 0.88 * edge + 0.12);
}
`;

const PORTAL_FS = `
uniform float uTime;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float spiral = sin(vUv.x * 18.85 + vUv.y * 10.0 - uTime * 4.2) * 0.5 + 0.5;
  float bands  = sin(vUv.y * 22.0 - uTime * 3.8) * 0.5 + 0.5;
  float edgeFade = sin(vUv.y * 3.14159) * (1.0 - vUv.y * 0.45);
  vec3 col = uColor * (0.70 + spiral * 0.60 + bands * 0.25);
  gl_FragColor = vec4(col, (0.12 + 0.24 * spiral) * edgeFade);
}
`;

// Translucent Spiraling Arcane/Golden Energy Pillar (replaces solid blinding white cylinder!)
const VORTEX_PILLAR_FS = `
uniform float uTime;
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float s1 = sin(vUv.x * 25.13 + vUv.y * 8.5 - uTime * 9.0) * 0.5 + 0.5;
  float s2 = sin(vUv.x * 12.56 - vUv.y * 14.0 - uTime * 6.5) * 0.5 + 0.5;
  float strands = pow(s1 * 0.65 + s2 * 0.45, 2.2);
  float vFade = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
  vec3 core = mix(uColor, vec3(1.0, 0.96, 0.85), strands * 0.35);
  float a = (0.08 + strands * 0.58) * vFade * uOpacity;
  gl_FragColor = vec4(core * 1.15, a);
}
`;

// Diablo IV / MU Season 6 Vertical Shimmering Loot Sky-Beam Shader
const LOOT_BEAM_FS = `
uniform float uTime;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float radial = sin(vUv.x * 3.14159);
  float core = pow(radial, 2.4);
  float vFade = smoothstep(0.0, 0.10, vUv.y) * pow(1.0 - vUv.y, 1.85);
  float shimmer = 0.78 + 0.22 * sin(vUv.y * 16.0 - uTime * 5.2);
  vec3 col = mix(uColor, vec3(1.0, 0.98, 0.90), core * 0.38);
  gl_FragColor = vec4(col * 1.25, core * vFade * shimmer * 0.58);
}
`;

// First-Person Luminous Tapered Slash Crescent Shader
const SLASH_ARC_FS = `
uniform vec3 uColor;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  float along = sin(vUv.x * 3.14159);
  float across = sin(vUv.y * 3.14159);
  float core = pow(across, 2.0) * pow(along, 0.85);
  vec3 col = mix(uColor, vec3(1.0, 0.96, 0.88), core * 0.55);
  gl_FragColor = vec4(col * 1.35, core * uOpacity);
}
`;

// Iconic MU Season 6 +13 Showcase Presets for the Live 3D Start Screen (100% class-authentic sets, weapons, shields & wings/capes!)
const SHOWCASE_PRESETS = {
  dk:  { baseSet: 'base_dk',  set: 'set_dragon',       weaponKey: 'wpn_archangel_sword',   weaponKind: 'sword',   offhandKey: 'shd_dragon',        wingKey: 'wing_storm',     wingColor: '#ffae2b' },
  dw:  { baseSet: 'base_dw',  set: 'set_grand_soul',   weaponKey: 'wpn_kundun_staff',      weaponKind: 'wand',    offhandKey: 'shd_grandsoul',     wingKey: 'wing_eternal',   wingColor: '#7dd3fc' },
  fe:  { baseSet: 'base_fe',  set: 'set_guardian',     weaponKey: 'wpn_archangel_bow',     weaponKind: 'bow',     offhandKey: null,                wingKey: 'wing_illusion',  wingColor: '#4ade80' },
  mg:  { baseSet: 'base_mg',  set: 'set_storm_crow',   weaponKey: 'wpn_rune_blade',        weaponKind: 'twohand', offhandKey: null,                wingKey: 'wing_ruin',      wingColor: '#a855f7' },
  dl:  { baseSet: 'base_dl',  set: 'set_dark_master',  weaponKey: 'wpn_archangel_scepter', weaponKind: 'sword',   offhandKey: 'shd_plate',         wingKey: 'cape_emperor',   wingColor: '#fde047' },
  sum: { baseSet: 'base_sum', set: 'set_red_wing',     weaponKey: 'wpn_redwing_stick',     weaponKind: 'wand',    offhandKey: 'shd_sahamutt_book', wingKey: 'wing_dimension', wingColor: '#f472b6' },
  rf:  { baseSet: 'base_rf',  set: 'set_phoenix_soul', weaponKey: 'wpn_phoenix_claw',      weaponKind: 'fist',    offhandKey: 'wpn_phoenix_claw',  wingKey: 'cape_death',     wingColor: '#fb7185' }
};

function createSoftParticleTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function createGothicArchGeo(span = 9.5, height = 7.4, thickness = 1.15, depth = 1.8) {
  const half = span * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-half - thickness, 0);
  shape.lineTo(-half - thickness, height * 0.58);
  shape.quadraticCurveTo(-half - thickness, height * 1.08, 0, height * 1.18);
  shape.quadraticCurveTo(half + thickness, height * 1.08, half + thickness, height * 0.58);
  shape.lineTo(half + thickness, 0);
  shape.lineTo(half, 0);
  shape.lineTo(half, height * 0.56);
  shape.quadraticCurveTo(half, height * 0.94, 0, height * 1.02);
  shape.quadraticCurveTo(-half, height * 0.94, -half, height * 0.56);
  shape.lineTo(-half, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 2
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function createFountainBasinGeo() {
  const pts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(3.65, 0.0),
    new THREE.Vector2(3.80, 0.35),
    new THREE.Vector2(3.55, 0.85),
    new THREE.Vector2(3.75, 1.05),
    new THREE.Vector2(3.25, 1.05),
    new THREE.Vector2(3.15, 0.55),
    new THREE.Vector2(0.75, 0.55),
    new THREE.Vector2(0.58, 1.65),
    new THREE.Vector2(1.45, 2.05),
    new THREE.Vector2(1.30, 2.20),
    new THREE.Vector2(0.42, 2.10),
    new THREE.Vector2(0.28, 3.10),
    new THREE.Vector2(0.01, 3.35)
  ];
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  return geo;
}

function createHeraldicBannerTexture(anisotropy = 4) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 256;
  const ctx = c.getContext('2d');
  // Rich woven crimson tapestry base
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#9e1919');
  g.addColorStop(0.55, '#7c1212');
  g.addColorStop(1, '#4f0a0a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 256);

  // Subtle fabric weave lines
  ctx.fillStyle = 'rgba(255,255,255,0.04)';
  for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 128, 1);

  // Ornate gilded double border trim
  ctx.strokeStyle = '#e5b84b';
  ctx.lineWidth = 6;
  ctx.strokeRect(7, 7, 114, 240);
  ctx.strokeStyle = '#fce28b';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, 100, 226);

  // Royal Lorencia Golden Crown & Crossed Sword Crest
  ctx.save();
  ctx.translate(64, 108);
  ctx.fillStyle = '#f5c74c';
  ctx.strokeStyle = '#633c08';
  ctx.lineWidth = 2;
  // Crown base & 3 points
  ctx.beginPath();
  ctx.moveTo(-28, -22); ctx.lineTo(-22, -48); ctx.lineTo(-8, -32);
  ctx.lineTo(0, -56); ctx.lineTo(8, -32); ctx.lineTo(22, -48);
  ctx.lineTo(28, -22); ctx.closePath();
  ctx.fill(); ctx.stroke();
  // Royal emblem shield + sword silhouette
  ctx.beginPath();
  ctx.moveTo(0, -14); ctx.lineTo(26, -6); ctx.lineTo(20, 32);
  ctx.lineTo(0, 52); ctx.lineTo(-20, 32); ctx.lineTo(-26, -6); ctx.closePath();
  ctx.fillStyle = '#380909'; ctx.fill();
  ctx.strokeStyle = '#f5c74c'; ctx.lineWidth = 3; ctx.stroke();
  // Radiant golden sword inside crest
  ctx.fillStyle = '#ffe58a';
  ctx.fillRect(-3, -6, 6, 46);
  ctx.fillRect(-14, 4, 28, 5);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function createSwallowtailBannerGeo(w = 1.65, h = 4.9) {
  const s = new THREE.Shape();
  s.moveTo(-w * 0.5, 0);
  s.lineTo(w * 0.5, 0);
  s.lineTo(w * 0.5, -h);
  s.lineTo(0, -h * 0.80);
  s.lineTo(-w * 0.5, -h);
  s.closePath();
  const geo = new THREE.ShapeGeometry(s, 4);
  // Normalize UVs [0..1] cleanly across banner bounds
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + w * 0.5) / w, 1 + pos.getY(i) / h);
  }
  geo.computeVertexNormals();
  return geo;
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.width = canvas.clientWidth || window.innerWidth;
    this.height = canvas.clientHeight || window.innerHeight;
    this.quality = 'ultra'; // 'ultra' (UnrealBloom + 2048 PCFSoft Shadows) | 'medium'
    this.engineName = 'Three.js r187 WebGL2 PBR + UnrealBloom + GLTFLoader';

    // Core Three.js WebGL2 Renderer
    this.threeRenderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.threeRenderer.setSize(this.width, this.height, false);
    this.threeRenderer.shadowMap.enabled = true;
    this.threeRenderer.shadowMap.type = THREE.PCFShadowMap;
    this.threeRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.threeRenderer.toneMappingExposure = 1.02;
    this.threeRenderer.outputColorSpace = THREE.SRGBColorSpace;
    this.threeRenderer.autoClear = false;
    this.gl = this.threeRenderer.getContext();

    // Real HDR Image-Based Lighting (PMREM RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.threeRenderer);
    const room = new RoomEnvironment();
    this._roomTarget = pmrem.fromScene(room, 0.04);
    this.envTexture = this._roomTarget.texture;
    room.dispose();
    pmrem.dispose();

    // World Scene + Camera
    this.scene = new THREE.Scene();
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.28;
    this.camera = new THREE.PerspectiveCamera(62, this.width / Math.max(1, this.height), 0.15, 580);

    // First-Person Viewmodel Scene + Camera (sculpted 3-point studio lighting for crisp metal & runes)
    this.viewScene = new THREE.Scene();
    this.viewScene.environment = this.envTexture;
    this.viewScene.environmentIntensity = 0.26;
    this.viewCamera = new THREE.PerspectiveCamera(54, this.width / Math.max(1, this.height), 0.05, 12);
    const vKey = new THREE.DirectionalLight(0xffefd2, 1.15);
    vKey.position.set(1.5, 2.4, 2.0);
    const vRim = new THREE.DirectionalLight(0x7cc4ff, 0.52);
    vRim.position.set(-2.2, 1.3, -1.5);
    const vHemi = new THREE.HemisphereLight(0xdceaff, 0x423120, 0.44);
    this.viewScene.add(vKey, vRim, vHemi);

    // Post-Processing Pipeline: World RenderPass -> Viewmodel RenderPass -> UnrealBloomPass -> CAS Filmic Grading -> ACES OutputPass
    this.composer = new EffectComposer(this.threeRenderer);
    this.worldPass = new RenderPass(this.scene, this.camera);
    this.viewPass = new RenderPass(this.viewScene, this.viewCamera);
    this.viewPass.clear = false;
    this.viewPass.clearDepth = true;
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      0.26, // refined AAA HDR bloom
      0.48, // lush atmospheric halo radius
      1.18  // runes, torches, wings, loot beams & procs glow cleanly without clipping
    );
    this.gradePass = new ShaderPass(CINEMATIC_GRADE_SHADER);
    this.gradePass.uniforms.uTexel.value.set(1 / Math.max(1, this.width), 1 / Math.max(1, this.height));
    this.outputPass = new OutputPass();
    this.composer.addPass(this.worldPass);
    this.composer.addPass(this.viewPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.gradePass);
    this.composer.addPass(this.outputPass);

    // 3-Point Heroic World Lights (Key Sun + Cool Opposite Sky Rim + Hemisphere IBL + Hero Fill)
    this.sunLight = new THREE.DirectionalLight(0xffe6ba, 1.78);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 190;
    const sc = 54;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x88b4ff, 0.56);
    this.rimLight.position.set(-40, 26, -36);
    this.scene.add(this.rimLight);

    this.hemiLight = new THREE.HemisphereLight(0x9cbcf0, 0x453628, 0.88);
    this.scene.add(this.hemiLight);

    this.heroFillLight = new THREE.PointLight(0xffd28a, 5.2, 16, 1.6);
    this.scene.add(this.heroFillLight);

    // Sky Dome (Rayleigh/Mie Sunset + Volumetric Clouds + Aurora Borealis + Distant Mountain Range)
    this.skyUniforms = {
      uSkyTop: { value: new THREE.Color(0x16243d) },
      uSkyHorizon: { value: new THREE.Color(0x8c6844) },
      uSunDir: { value: new THREE.Vector3(0.58, 0.46, 0.48) },
      uSunColor: { value: new THREE.Color(0xffe6b8) },
      uTime: { value: 0 },
      uAuroraMode: { value: 0 }
    };
    this.skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(265, 36, 24),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VS,
        fragmentShader: SKY_FS,
        uniforms: this.skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false
      })
    );
    this.scene.add(this.skyMesh);

    // First-Person 3D Luminous GLSL Slash Crescent Trail
    const arcGeo = new THREE.RingGeometry(0.20, 0.34, 32, 1, -0.55, 2.05);
    this.slashArcUni = { uColor: { value: new THREE.Color(0xff944d) }, uOpacity: { value: 0 } };
    this.slashArcMat = new THREE.ShaderMaterial({
      vertexShader: LAVA_VS,
      fragmentShader: SLASH_ARC_FS,
      uniforms: this.slashArcUni,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.slashArcMesh = new THREE.Mesh(arcGeo, this.slashArcMat);
    this.slashArcMesh.visible = false;
    this.viewScene.add(this.slashArcMesh);

    // PBR Textures + Real MU Season 6 GLB Model Library (upgrades entities, weapons & zone props seamlessly as GLBs arrive!)
    const maxAniso = Math.min(8, this.threeRenderer.capabilities.getMaxAnisotropy?.() || 4);
    this.textures = buildPbrTextures(this.threeRenderer);
    this.heraldicBannerTex = createHeraldicBannerTexture(maxAniso);
    this.models = new ModelLibrary(maxAniso);
    this._visualAssetEpoch = 0;
    this.models.onModelReady = key => {
      if (!key) return;
      if (key === 'player_skeleton' || key.startsWith('set:') || key.startsWith('item:') || key.startsWith('wing_')) {
        this._visualAssetEpoch++;
        this.playerRigKey = '';
        this.showcaseRigKey = '';
      }
      if (key.startsWith('item:')) {
        this.viewmodelDirty = true;
      }
      if (key.startsWith('drop_')) {
        for (const dv of this.dropVisuals.values()) {
          dv.prop?.dispose?.();
          disposeZoneObjectTree(dv.grp);
          this.vfxGroup.remove(dv.grp);
        }
        this.dropVisuals.clear();
      }
    };
    this.particleSprite = createSoftParticleTexture();
    this.muWorld = new MuWorldRenderer(maxAniso, this.particleSprite);
    this.portalGroups = [];

    // Dynamic Scene Containers
    this.zoneGroup = new THREE.Group();
    this.entityGroup = new THREE.Group();
    this.vfxGroup = new THREE.Group();
    this.showcaseGroup = new THREE.Group();
    this.scene.add(this.zoneGroup, this.entityGroup, this.vfxGroup, this.showcaseGroup);

    // Live 3D Start Screen Hero Showcase Pedestal & State
    this.showcaseClassId = 'dk';
    this.showcaseFactionId = 'alliance';
    this.showcaseRig = null;
    this.showcaseRigKey = '';
    this.showcasePedestal = this.buildShowcasePedestal();
    this.showcaseGroup.add(this.showcasePedestal);
    this.showcaseGroup.visible = false;

    this.currentZoneId = null;
    this.animatedShaderUniforms = [];
    this.animatedProps = [];
    this.flickerLights = [];
    this.portalMaterials = [];
    this.muPropMixers = [];
    this.fallbackLorenciaGroup = null;
    this.lorenciaMuPropGroup = null;
    this.lorenciaMuTreesGroup = null;
    this.lorenciaMuPlaced = new Set();
    this.fallbackNoriaGroup = null;
    this.noriaMuPropGroup = null;
    this.fallbackDeviasGroup = null;
    this.deviasMuPropGroup = null;
    this.deviasFallbackIce = null;
    this.zoneMuPlaced = new Set();

    // Entity Rig Pools
    this.mobRigs = new Map();
    this.dyingMobs = new Map();
    this.npcRigs = new Map();
    this.remoteRigs = new Map();
    this.playerRig = null;
    this.playerRigKey = '';
    this.viewmodel = null;
    this.viewmodelType = '';
    this.viewmodelDirty = false;

    // Ornate Dual-Ring Arcane Selection Reticle + Dynamic VFX Pools
    this.targetRing = new THREE.Group();
    const outerRingGeo = new THREE.RingGeometry(0.86, 1.0, 48);
    outerRingGeo.rotateX(-Math.PI / 2);
    this.targetOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff453a, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    const innerRingGeo = new THREE.RingGeometry(0.62, 0.70, 8);
    innerRingGeo.rotateX(-Math.PI / 2);
    this.targetInnerMat = new THREE.MeshBasicMaterial({
      color: 0xfde047, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    this.targetOuterMesh = new THREE.Mesh(outerRingGeo, this.targetOuterMat);
    this.targetInnerMesh = new THREE.Mesh(innerRingGeo, this.targetInnerMat);
    this.targetInnerMesh.position.y = 0.02;
    this.targetRing.add(this.targetOuterMesh, this.targetInnerMesh);
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);

    this.captureVisuals = new Map();
    this.dropVisuals = new Map();
    this.telegraphPool = [];
    this.crywolfAltarPool = [];
    this.resourceNodeVisuals = [];
    this.chaosCastleRing = null;
    this.vfxPool = [];
    this.muSkillVfx = new MuSkillVfxRenderer(this.vfxGroup);
    this.mapAmbientFx = null;
    this._heroPosVec = new THREE.Vector3();
    this._spellPosVec = new THREE.Vector3();
    this._spellColVec = new THREE.Vector3();
    this._goldFlashEnv = 0;

    // Projection Matrix synced for 2D HUD & Click-to-Target
    this.viewProj = new Float32Array(16);
    this._vpMat = new THREE.Matrix4();
    this.prevYaw = 0;
    this.swayYaw = 0;
    this.lastTimeSec = 0;

    // Live FPS Telemetry (unclamped wall-clock + p50/p95 percentiles) + Auto-Performance Governor + Top-12 Dynamic Shadow Budget
    this.fps = 60;
    this.avgFrameMs = 16.7;
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this._lastFramePerfMs = 0;
    this._lowFpsSec = 0;
    this._autoDowngraded = false;
    this._lastShadowRankSec = -1;
    this._contextLost = false;
    this._wasStarted = false;

    // Plan Gráfico D: reversible classic / d style, isolated effect toggles, p50/p95 telemetry & separate 3D viewer cost
    this.visualStyle = 'classic';
    this.requestedQuality = this.quality;
    this.bloomEnabled = true;
    this.reducedFlash = false;
    this.scaleControl = new AdaptiveScale();
    this.autoScale = false;
    this._skipFrameSample = false;
    this.ambientBudgetScale = 1.0;
    this._indoorBlend = 0.0;
    this._baseExposure = 1.02;
    this._zoneLightBase = null;
    this._styleDLights = [];
    this._frameSamples = new Float32Array(240);
    this._frameSampleCount = 0;
    this._frameSampleIdx = 0;
    this.viewerMetrics = { lastMs: 0, p95Ms: 0, calls: 0, triangles: 0, samples: [], openCount: 0 };
    this._variantResolver = createVariantResolver({
      isOptionD: () => this.visualStyle === 'd',
      hasAsset: key => !!(this.models?.has(key) || this.models?.hasItem(key) || this.models?.hasSet(key))
    });
    this.missingVariants = this._variantResolver.missing;

    const isTouchOrNarrow = (typeof window !== 'undefined') && (
      window.innerWidth <= 900 ||
      window.matchMedia?.('(pointer: coarse)')?.matches
    );
    let savedQual = null;
    let savedStyle = null;
    let savedBloom = null;
    let savedReducedFlash = null;
    let savedAutoScale = null;
    try {
      savedQual = localStorage.getItem('mu_quality_v1');
      savedStyle = localStorage.getItem('mu_visual_style_v1');
      savedBloom = localStorage.getItem('mu_bloom_v1');
      savedReducedFlash = localStorage.getItem('mu_reduced_flash_v1');
      savedAutoScale = localStorage.getItem('mu_auto_scale_v1');
    } catch {}
    let urlStyle = null;
    try { urlStyle = new URLSearchParams(window.location.search).get('style'); } catch {}

    const initQual = (savedQual === 'low' || savedQual === 'medium' || savedQual === 'ultra')
      ? savedQual
      : (isTouchOrNarrow ? 'medium' : 'ultra');
    this.requestedQuality = initQual;
    if (initQual !== this.quality) {
      this.setQuality(initQual, { persist: false, manual: false });
    }
    const initStyle = (urlStyle === 'd' || urlStyle === 'classic')
      ? urlStyle
      : (savedStyle === 'd' ? 'd' : 'classic');
    if (savedBloom === '0') this.setBloomEnabled(false, { persist: false });
    if (savedReducedFlash === '1') this.setReducedFlash(true, { persist: false });
    if (savedAutoScale === '1') this.autoScale = true;
    this.setVisualStyle(initStyle, { persist: false });

    this.setupDragDropGlb();
    this.setupContextLossRecovery();
  }

  setupContextLossRecovery() {
    this.canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this._contextLost = true;
      let banner = document.getElementById('webglLostBanner');
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'webglLostBanner';
        banner.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(8,10,16,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:#f5e6c8;font-family:system-ui,sans-serif;text-align:center;padding:24px;';
        banner.innerHTML = '<div style="font-size:20px;font-weight:700;color:#f5b041;">Contexto WebGL pausado por la GPU</div><div style="max-width:420px;font-size:14px;color:#cbd5e1;">El navegador liberó memoria gráfica (común al cambiar de app en celular). Pulsa para restaurar la escena 3D sin perder tu progreso.</div><button onclick="location.reload()" style="padding:10px 20px;border-radius:8px;border:1px solid #f5b041;background:#2a1f10;color:#fde68a;font-weight:700;cursor:pointer;">Recargar Escena 3D</button>';
        document.body.appendChild(banner);
      }
      banner.style.display = 'flex';
    });
    this.canvas.addEventListener('webglcontextrestored', () => {
      this._contextLost = false;
      const room = new RoomEnvironment();
      const pmrem = new THREE.PMREMGenerator(this.threeRenderer);
      this._roomTarget.dispose();
      this._roomTarget = pmrem.fromScene(room, 0.04);
      this.envTexture = this._roomTarget.texture;
      room.dispose();
      pmrem.dispose();
      this._regionKey = undefined;
      this.applyZoneLightingProfile();
      const banner = document.getElementById('webglLostBanner');
      if (banner) banner.style.display = 'none';
      this.resize(this.width, this.height);
    });
  }

  setupDragDropGlb() {
    // Allow users to drag & drop any .glb file onto the 3D viewport to test it live on their hero!
    this.canvas.addEventListener('dragover', e => e.preventDefault());
    this.canvas.addEventListener('drop', async e => {
      e.preventDefault();
      const file = [...(e.dataTransfer?.files || [])].find(f => /\.(glb|gltf)$/i.test(f.name));
      if (!file) return;
      const g = window.__MU_GAME__;
      const key = g?.state?.classId || 'dk';
      try {
        await this.models.loadFromFile(key, file, 2.25, 0);
        g?.state?.addLog(`Modelo 3D .glb cargado en vivo (${file.name}) para clase ${key.toUpperCase()} — pulsa [V] para verlo en 3ª persona.`, 'system');
      } catch {
        g?.state?.addLog(`No se pudo cargar ${file.name} como modelo .glb.`, 'combat');
      }
    });
  }

  async loadCustomGlb(slotKey, file, height = 2.25) {
    return this.models.loadFromFile(slotKey, file, height, 0);
  }

  setQuality(mode, { persist = true, manual = true } = {}) {
    this.quality = (mode === 'low' || mode === 'medium') ? mode : 'ultra';
    if (manual) {
      this.requestedQuality = this.quality;
      this.ambientBudgetScale = 1.0;
    }
    if (persist) {
      try { localStorage.setItem('mu_quality_v1', this.quality); } catch {}
    }
    const dpr = this.quality === 'ultra' ? Math.min(window.devicePixelRatio || 1, 1.75)
              : this.quality === 'medium' ? 1.0
              : 0.78;
    this._frameSampleCount = 0;
    this._skipFrameSample = true;
    this.scaleControl = new AdaptiveScale();
    this.threeRenderer.setPixelRatio(dpr);
    const shadowsOn = this.quality !== 'low';
    this.threeRenderer.shadowMap.enabled = shadowsOn;
    this.sunLight.castShadow = shadowsOn;
    if (shadowsOn) {
      const sz = this.quality === 'ultra' ? 2048 : 1024;
      this.sunLight.shadow.mapSize.set(sz, sz);
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
    // Hide dense ground grass on LOW quality for integrated/mobile GPUs
    this.zoneGroup.traverse(obj => {
      if (obj.userData && obj.userData.isFoliage) obj.visible = this.quality !== 'low';
    });
    if (this.muWorld) {
      this.muWorld._lastHaloRankTime = -99;
      this.muWorld.setVisualStyle(this.visualStyle, this.quality);
    }
    this.applyZoneLightingProfile();
    this.resize(this.width, this.height);
    const label = this.quality === 'ultra' ? 'ULTRA' : this.quality === 'medium' ? 'MEDIO' : 'BAJO';
    const btn = document.getElementById('btnGfxQuality');
    if (btn) btn.textContent = `Gráficos: ${label}`;
    const touchBtn = document.getElementById('btnTouchQuality');
    if (touchBtn) touchBtn.textContent = `GFX: ${label}`;
    return this.quality;
  }

  toggleQuality() {
    this._autoDowngraded = true; // User explicitly chose mode; don't override
    const next = this.quality === 'ultra' ? 'medium' : this.quality === 'medium' ? 'low' : 'ultra';
    return this.setQuality(next, { persist: true, manual: true });
  }

  setAutoScale(enabled, { persist = true } = {}) {
    this.autoScale = !!enabled;
    if (persist) {
      try { localStorage.setItem('mu_auto_scale_v1', this.autoScale ? '1' : '0'); } catch {}
    }
    this.resetScale();
    return this.autoScale;
  }

  resetScale() {
    const changed = (this.scaleControl?.step || 0) !== 0;
    this.scaleControl = new AdaptiveScale();
    if (changed) this.resize(this.width, this.height);
  }

  // Plan Gráfico D §6.I.1: Reversible classic / d visual comparator independent of quality profile
  setVisualStyle(style, { persist = true } = {}) {
    this.resetScale();
    this.visualStyle = style === 'd' ? 'd' : 'classic';
    const isD = this.visualStyle === 'd';
    if (persist) {
      try { localStorage.setItem('mu_visual_style_v1', this.visualStyle); } catch {}
    }
    setVisualStyleD(isD);
    if (isD) this.models?.ensureZone?.('option_d');
    if (this.dropVisuals?.size) {
      for (const dv of this.dropVisuals.values()) {
        dv.prop?.dispose?.();
        disposeZoneObjectTree(dv.grp);
        this.vfxGroup?.remove(dv.grp);
      }
      this.dropVisuals.clear();
    }
    if (this.muWorld) this.muWorld.setVisualStyle(this.visualStyle, this.quality);
    if (this.gradePass?.uniforms?.uStyleD) {
      this.gradePass.uniforms.uStyleD.value = isD ? 1.0 : 0.0;
    }
    this.applyZoneLightingProfile();
    const styleBtn = document.getElementById('btnVisualStyle');
    if (styleBtn) {
      styleBtn.textContent = isD ? 'Estilo · Opción D' : 'Estilo · Clásico';
      styleBtn.setAttribute('aria-pressed', String(isD));
    }
    return this.visualStyle;
  }

  toggleVisualStyle() {
    return this.setVisualStyle(this.visualStyle === 'd' ? 'classic' : 'd', { persist: true });
  }

  setBloomEnabled(enabled, { persist = true } = {}) {
    this.bloomEnabled = !!enabled;
    if (this.bloomPass) this.bloomPass.enabled = this.bloomEnabled;
    if (persist) {
      try { localStorage.setItem('mu_bloom_v1', this.bloomEnabled ? '1' : '0'); } catch {}
    }
    return this.bloomEnabled;
  }

  toggleBloom() {
    return this.setBloomEnabled(!this.bloomEnabled, { persist: true });
  }

  setReducedFlash(enabled, { persist = true } = {}) {
    this.reducedFlash = !!enabled;
    if (persist) {
      try { localStorage.setItem('mu_reduced_flash_v1', this.reducedFlash ? '1' : '0'); } catch {}
    }
    return this.reducedFlash;
  }

  toggleReducedFlash() {
    return this.setReducedFlash(!this.reducedFlash, { persist: true });
  }

  resolveVariantAsset(zoneId, slot, key, fallbackKey = key) {
    return this._variantResolver.resolve(zoneId, slot, key, fallbackKey);
  }

  // Plan Gráfico D §6.I.3 + Fase 1A: Per-biome calibrated Option D lighting, fog & localized forge/tavern warmth
  applyZoneLightingProfile() {
    const isD = this.visualStyle === 'd';
    const base = this._zoneLightBase;
    selectRegion(this, ZONES[this.currentZoneId]);
    const p = profileFor(this.currentZoneId, isD);
    if (base) {
      this.sunLight.intensity = base.sunIntensity * p.sun;
      this.hemiLight.intensity = base.hemiIntensity * p.fill;
      this.rimLight.intensity = base.rimIntensity * p.rim;
      if (this.scene?.fog && Number.isFinite(base.fogDensity)) {
        this.scene.fog.density = base.fogDensity * p.mist;
      }
    }
    if (this.scene) this.scene.environmentIntensity = 0.28 * p.reflections;
    if (this.viewScene) this.viewScene.environmentIntensity = 0.26 * p.reflections;
    this._baseExposure = p.exposure;
    if (this.threeRenderer) this.threeRenderer.toneMappingExposure = p.exposure;
    if (this.bloomPass) {
      this.bloomPass.strength = p.strength;
      this.bloomPass.threshold = p.threshold;
      this.bloomPass.enabled = this.bloomEnabled !== false;
    }
    const terrain = this.muWorld?.activeTerrainUni;
    if (terrain) {
      if (terrain.uFogDensity && this.scene?.fog) terrain.uFogDensity.value = this.scene.fog.density;
      if (terrain.uStyleD) terrain.uStyleD.value = p.active ? 1.0 : 0.0;
    }
    const showLocalLights = isD && this.quality !== 'low';
    for (const l of (this._styleDLights || [])) {
      l.visible = true;
      l.intensity = showLocalLights ? (l.userData.baseIntensity ?? 8.5) : 0;
    }
    this._frameSampleCount = 0;
    this._skipFrameSample = true;
  }

  // Plan Gráfico D §6.I.2 & §6.IV.5: Separate 3D Armería viewer cost tracking
  recordViewerMetrics({ drawMs = 0, calls = 0, triangles = 0, opened = false } = {}) {
    const vm = this.viewerMetrics;
    if (opened) vm.openCount++;
    if (drawMs > 0) {
      vm.lastMs = +drawMs.toFixed(2);
      vm.samples.push(drawMs);
      if (vm.samples.length > 60) vm.samples.shift();
      const stats = computeFramePercentiles(vm.samples, vm.samples.length);
      vm.p95Ms = stats.p95Ms;
    }
    if (calls) vm.calls = calls;
    if (triangles) vm.triangles = triangles;
  }

  getPerfMetrics() {
    const info = this.threeRenderer?.info || {};
    const pct = computeFramePercentiles(this._frameSamples, this._frameSampleCount);
    const domEl = this.threeRenderer?.domElement;
    return {
      fps: this.fps || 0,
      frameMs: +(this.avgFrameMs || 16.7).toFixed(1),
      p50Ms: pct.p50Ms || +(this.avgFrameMs || 16.7).toFixed(1),
      p95Ms: pct.p95Ms || +(this.avgFrameMs || 16.7).toFixed(1),
      maxMs: pct.maxMs || +(this.avgFrameMs || 16.7).toFixed(1),
      sampleCount: pct.sampleCount,
      scale: Math.round((this.scaleControl?.ratio ?? 1) * 100),
      autoScale: !!this.autoScale,
      resolution: [domEl?.width || this.width || 0, domEl?.height || this.height || 0],
      calls: info.render?.calls ?? 0,
      triangles: info.render?.triangles ?? 0,
      geometries: info.memory?.geometries ?? 0,
      textures: info.memory?.textures ?? 0,
      programs: info.programs?.length ?? 0,
      regionalHDR: this._regionTarget ? this._regionKey : null,
      distantBatches: this.muWorld?.farCount ?? 0,
      cachedZones: this.muWorld?.zoneCache?.size ?? 0,
      requestedQuality: this.requestedQuality || this.quality,
      quality: this.quality,
      visualStyle: this.visualStyle,
      bloomEnabled: this.bloomEnabled,
      reducedFlash: this.reducedFlash,
      ambientBudgetScale: +this.ambientBudgetScale.toFixed(2),
      isIndoors: !!this.muWorld?.isHeroIndoors,
      zone: this.currentZoneId || '',
      viewerMetrics: {
        lastMs: this.viewerMetrics.lastMs,
        p95Ms: this.viewerMetrics.p95Ms,
        calls: this.viewerMetrics.calls,
        triangles: this.viewerMetrics.triangles,
        openCount: this.viewerMetrics.openCount
      },
      missingVariants: [...this.missingVariants]
    };
  }

  exportPerfReport(state = null) {
    return buildPerfReport(this.getPerfMetrics(), {
      cameraMode: state?.player?.cameraMode ?? (state?.player?.thirdPerson ? 1 : 0),
      viewport: {
        width: this.width,
        height: this.height,
        dpr: +(this.threeRenderer?.getPixelRatio?.() || 1).toFixed(2)
      }
    });
  }

  // Uses REAL unclamped wall-clock frame delta (rawDt) for p50/p95 telemetry, AdaptiveScale & gradual Performance Governor!
  updatePerformanceGovernor(rawDt, state) {
    if (document.hidden || this._contextLost || !state?.started) {
      this._frameSampleCount = 0;
      this._skipFrameSample = true;
      return;
    }
    if (!Number.isFinite(rawDt) || rawDt <= 0 || rawDt >= 1.5) return;
    if (!this._skipFrameSample) {
      const ms = rawDt * 1000;
      this._frameSamples[this._frameSampleIdx] = ms;
      this._frameSampleIdx = (this._frameSampleIdx + 1) % this._frameSamples.length;
      if (this._frameSampleCount < this._frameSamples.length) this._frameSampleCount++;
    }
    this._skipFrameSample = false;

    this._fpsFrames++;
    this._fpsAccum += rawDt;
    if (this._fpsAccum >= 0.5) {
      const realFps = this._fpsFrames / this._fpsAccum;
      this.fps = Math.max(1, Math.round(realFps));
      this.avgFrameMs = (this._fpsAccum / this._fpsFrames) * 1000;
      const sampleDur = this._fpsAccum;
      this._fpsFrames = 0;
      this._fpsAccum = 0;

      // Fase 1A optional dynamic internal resolution scaler (80%–100% on intermediate passes in Option D Ultra; HUD stays native!)
      if (this.visualStyle === 'd' && this.autoScale && this.quality === 'ultra' && state.started &&
          !document.hidden && this.scaleControl.update(realFps, sampleDur)) {
        this.resize(this.width, this.height);
      }

      // Plan §6.VII: degrade background ambient budget first, then drop quality only if user hasn't manually pinned it
      if (!this._autoDowngraded && this.quality === 'ultra' && state.started && !navigator.webdriver) {
        if (this.fps < 24) {
          this._lowFpsSec += sampleDur;
          if (this._lowFpsSec >= 1.5 && this.ambientBudgetScale > 0.65) {
            this.ambientBudgetScale = 0.65;
          }
          if (this._lowFpsSec >= 3.5) {
            this._autoDowngraded = true;
            this.setQuality('medium', { persist: false, manual: false });
            state.addChat('system', 'Modo rendimiento MEDIO activado automáticamente (< 24 FPS). Puedes cambiar entre ULTRA / MEDIO / BAJO en el botón Gráficos.');
          }
        } else {
          this._lowFpsSec = 0;
        }
      }
    }
  }

  // Nearest Shadow Caster Budget (0 on low, 6 on medium, 12 on ultra)
  updateShadowBudget(p, timeSec) {
    if (timeSec - this._lastShadowRankSec < 0.25) return;
    this._lastShadowRankSec = timeSec;
    const maxCasters = this.quality === 'ultra' ? 12 : this.quality === 'medium' ? 6 : 0;
    const candidates = [];
    for (const map of [this.mobRigs, this.npcRigs, this.remoteRigs]) {
      for (const rig of map.values()) {
        if (!rig.setCastShadow) continue;
        const pos = rig.group.position;
        const d2 = (pos.x - p.x) ** 2 + (pos.z - p.z) ** 2;
        candidates.push({ rig, d2 });
      }
    }
    candidates.sort((a, b) => a.d2 - b.d2);
    for (let i = 0; i < candidates.length; i++) {
      candidates[i].rig.setCastShadow(i < maxCasters && candidates[i].d2 < 1600);
    }
  }

  buildShowcasePedestal() {
    const grp = new THREE.Group();
    const sigilUni = {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xf6c953) },
      uAccent: { value: new THREE.Color(0x60a5fa) }
    };
    const sigilMat = new THREE.ShaderMaterial({
      vertexShader: LAVA_VS,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform vec3 uAccent;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          float a = atan(p.y, p.x);
          // Delicate concentric etched arcane hairlines + rotating runic notches
          float outerLine = smoothstep(0.032, 0.0, abs(r - 0.88));
          float midLine   = smoothstep(0.022, 0.0, abs(r - 0.66));
          float innerLine = smoothstep(0.018, 0.0, abs(r - 0.44));
          float ticksOuter = smoothstep(0.55, 0.92, sin(a * 16.0 + uTime * 0.85)) * smoothstep(0.08, 0.0, abs(r - 0.77));
          float ticksInner = smoothstep(0.65, 0.95, sin(a * 8.0 - uTime * 1.15)) * smoothstep(0.06, 0.0, abs(r - 0.55));
          float softPool   = pow(1.0 - r, 2.2) * 0.24;
          float pulse = 0.82 + 0.18 * sin(uTime * 2.6);
          float alpha = (outerLine * 0.72 + midLine * 0.48 + innerLine * 0.36 + ticksOuter * 0.52 + ticksInner * 0.42 + softPool) * smoothstep(1.0, 0.88, r);
          vec3 col = mix(uColor, uAccent, ticksInner * 0.55 + softPool * 0.65) * pulse;
          gl_FragColor = vec4(col * 1.15, clamp(alpha * 0.78, 0.0, 0.82));
        }
      `,
      uniforms: sigilUni,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const sigilDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), sigilMat);
    sigilDisc.rotation.x = -Math.PI / 2;
    sigilDisc.position.y = 0.06;

    const spot = new THREE.PointLight(0xffd47a, 2.6, 13, 1.6);
    spot.position.set(1.9, 3.0, 2.3);
    const backRim = new THREE.PointLight(0x60a5fa, 3.1, 12, 1.6);
    backRim.position.set(-2.0, 2.7, -2.2);

    grp.add(sigilDisc, spot, backRim);
    grp.userData = { sigilUni, spot, backRim };
    return grp;
  }

  setShowcaseHero(classId, factionId = 'alliance', customVis = null) {
    const cid = SHOWCASE_PRESETS[classId] ? classId : 'dk';
    const nextVis = customVis && typeof customVis === 'object' ? customVis : null;
    const nextVisKey = nextVis ? JSON.stringify([
      nextVis.helmSet, nextVis.armorSet, nextVis.pantsSet, nextVis.glovesSet, nextVis.bootsSet,
      nextVis.helmPlus, nextVis.armorPlus, nextVis.pantsPlus, nextVis.glovesPlus, nextVis.bootsPlus,
      nextVis.helmRarity, nextVis.armorRarity, nextVis.pantsRarity, nextVis.glovesRarity, nextVis.bootsRarity,
      nextVis.weaponKey, nextVis.weaponKind, nextVis.weaponPlus, nextVis.weaponRarity,
      nextVis.offhandKey, nextVis.offhandPlus, nextVis.offhandRarity,
      nextVis.wingKey, nextVis.wingPlus, nextVis.wingRarity, nextVis.wingColor,
      nextVis.mountKey
    ]) : '';
    if (this.showcaseClassId !== cid || this.showcaseFactionId !== factionId || this.showcaseCustomVisKey !== nextVisKey) {
      this.showcaseClassId = cid;
      this.showcaseFactionId = factionId;
      this.showcaseCustomVis = nextVis;
      this.showcaseCustomVisKey = nextVisKey;
      this.showcaseRigKey = '';
    }
    const preset = SHOWCASE_PRESETS[cid];
    if (nextVis) {
      for (const sId of new Set([nextVis.baseSet, nextVis.helmSet, nextVis.armorSet, nextVis.pantsSet, nextVis.glovesSet, nextVis.bootsSet].filter(Boolean))) {
        this.models.ensureSet(sId);
      }
      if (nextVis.weaponKey) this.models.ensureItem(nextVis.weaponKey);
      if (nextVis.offhandKey) this.models.ensureItem(nextVis.offhandKey);
      if (nextVis.wingKey) this.models.ensureItem(nextVis.wingKey);
      if (nextVis.mountKey) this.models.ensureItem(nextVis.mountKey);
    } else if (preset) {
      this.models.ensureSet(preset.baseSet);
      this.models.ensureSet(preset.set);
      if (preset.weaponKey) this.models.ensureItem(preset.weaponKey);
      if (preset.offhandKey) this.models.ensureItem(preset.offhandKey);
      if (preset.wingKey) this.models.ensureItem(preset.wingKey);
    }
  }

  resize(w, h) {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    const aspect = this.width / this.height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.viewCamera.aspect = aspect;
    this.viewCamera.updateProjectionMatrix();
    this.threeRenderer.setSize(this.width, this.height, false);
    // Only resize intermediate passes; output canvas & HUD remain crisp native resolution
    const ratio = this.scaleControl?.ratio ?? 1;
    const rw = Math.max(1, Math.round(this.width * ratio));
    const rh = Math.max(1, Math.round(this.height * ratio));
    this.composer.setSize(rw, rh);
    this.bloomPass.setSize(rw, rh);
    this._frameSampleCount = 0;
    this._skipFrameSample = true;
    if (this.gradePass?.uniforms?.uTexel) {
      this.gradePass.uniforms.uTexel.value.set(1 / rw, 1 / rh);
    }
  }

  clearEntityRigs() {
    for (const map of [this.mobRigs, this.npcRigs, this.remoteRigs]) {
      for (const rig of map.values()) disposeEntityRig(rig);
      map.clear();
    }
    for (const d of this.dyingMobs.values()) {
      if (d?.rig) disposeEntityRig(d.rig);
    }
    this.dyingMobs.clear();
    if (this.playerRig) disposeEntityRig(this.playerRig);
    this.playerRig = null;
    this.playerRigKey = '';
    while (this.entityGroup.children.length > 0) {
      this.entityGroup.remove(this.entityGroup.children[0]);
    }
  }

  makeMat(texKey, colorHex = 0xffffff, opts = {}) {
    const t = this.textures[texKey] || this.textures.wall;
    const rep = opts.repeat || [1, 1];
    let map = t.map, normalMap = t.normalMap, roughnessMap = t.roughnessMap;
    let ownedTextures = null;
    if (rep[0] !== 1 || rep[1] !== 1) {
      map = t.map.clone(); map.repeat.set(rep[0], rep[1]); map.needsUpdate = true;
      normalMap = t.normalMap.clone(); normalMap.repeat.set(rep[0], rep[1]); normalMap.needsUpdate = true;
      roughnessMap = t.roughnessMap.clone(); roughnessMap.repeat.set(rep[0], rep[1]); roughnessMap.needsUpdate = true;
      ownedTextures = [map, normalMap, roughnessMap];
    }
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      map,
      normalMap,
      normalScale: new THREE.Vector2(opts.normalScale ?? 1.05, opts.normalScale ?? 1.05),
      roughnessMap,
      roughness: opts.roughness ?? 0.82,
      metalness: opts.metalness ?? 0.08,
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      vertexColors: !!opts.vertexColors
    });
    if (ownedTextures) mat.userData.ownedTextures = ownedTextures;
    return mat;
  }

  // =========================================================================
  // ZONE WORLD BUILDER (Authentic 1:1 MU Online Season 6 Terrain + Objects!)
  // =========================================================================
  buildZone(zoneId, { deferObjects = false } = {}) {
    this.resetScale();
    this.currentZoneId = zoneId;
    this.models.ensureZone(zoneId);
    const zone = ZONES[zoneId];

    // Deterministically dispose ALL zone-exclusive GPU geometries, materials, uTileArray DataArrayTexture,
    // InstancedMesh buffers, ambient weather, drop/telegraph VFX, and SkinnedMesh skeleton boneTextures!
    this.mapAmbientFx?.dispose?.();
    this.mapAmbientFx = null;
    this.muSkillVfx?.clear();
    for (const dv of this.dropVisuals.values()) {
      dv.prop?.dispose?.();
      disposeZoneObjectTree(dv.grp);
    }
    disposeZoneObjectTree(this.zoneGroup);
    disposeZoneObjectTree(this.vfxGroup);

    // Clear previous zone meshes & entity rigs
    while (this.zoneGroup.children.length > 0) this.zoneGroup.remove(this.zoneGroup.children[0]);
    while (this.vfxGroup.children.length > 0) this.vfxGroup.remove(this.vfxGroup.children[0]);
    this.clearEntityRigs();
    this.captureVisuals.clear();
    this.dropVisuals.clear();
    this.telegraphPool = [];
    this.crywolfAltarPool = [];
    this.vfxPool = [];
    this.animatedShaderUniforms = [];
    this.animatedProps = [];
    this.flickerLights = [];
    this._styleDLights = [];
    this.portalMaterials = [];
    this.portalGroups = [];
    this.loreStoneVisuals = [];
    this.resourceNodeVisuals = [];
    this.chaosCastleRing = null;
    this.muPropMixers = [];

    const loaderEl = document.getElementById('zoneLoader');
    const loaderTxt = document.getElementById('zoneLoaderText');
    if (loaderEl && !this.muWorld.zoneCache.has(zoneId)) {
      if (loaderTxt) loaderTxt.textContent = `Cargando ${zone.name}...`;
      loaderEl.classList.remove('hidden');
    }

    // Atmospheric Fog + Aurora/Twilight/Underwater Sky + 3-Point Sun/Rim/Hemisphere IBL
    const fogCol = new THREE.Color().setRGB(zone.fogColor[0], zone.fogColor[1], zone.fogColor[2], THREE.SRGBColorSpace);
    const fogDens = zone.fogDensity * 0.36;
    this.scene.fog = new THREE.FogExp2(fogCol, fogDens);
    this.skyUniforms.uSkyTop.value.setRGB(zone.skyTop[0], zone.skyTop[1], zone.skyTop[2]);
    this.skyUniforms.uSkyHorizon.value.setRGB(zone.skyHorizon[0], zone.skyHorizon[1], zone.skyHorizon[2]);
    this.skyUniforms.uSunDir.value.set(zone.sunDir[0], zone.sunDir[1], zone.sunDir[2]).normalize();
    this.skyUniforms.uSunColor.value.setRGB(zone.sunColor[0], zone.sunColor[1], zone.sunColor[2]);
    const auroraMap = { twilight: 0, fairy_aurora: 1, arctic_aurora: 2, arcane_nebula: 3, infernal: 4, underwater: 5, desert: 6 };
    this.skyUniforms.uAuroraMode.value = auroraMap[zone.skyStyle] ?? 0;

    this.sunLight.color.setRGB(zone.sunColor[0], zone.sunColor[1], zone.sunColor[2], THREE.SRGBColorSpace);
    const baseSunInt = (zoneId === 'bloodcastle' || zoneId === 'dungeon' || zoneId === 'losttower') ? 1.58 : zoneId === 'kalima' ? 1.52 : 1.82;
    this.sunLight.intensity = baseSunInt;
    this.rimLight.position.set(-zone.sunDir[0] * 50, 26, -zone.sunDir[2] * 50);
    this.rimLight.color.setHex(
      (zoneId === 'bloodcastle' || zoneId === 'losttower' || zoneId === 'dungeon') ? 0xff7844
      : zoneId === 'noria' ? 0x6ee7b7
      : (zoneId === 'kalima' || zoneId === 'atlans') ? 0x38bdf8
      : zoneId === 'elbeland' ? 0xc084fc
      : zoneId === 'tarkan' ? 0xfb923c
      : 0x8bb8ff
    );
    const baseRimInt = (zoneId === 'bloodcastle' || zoneId === 'losttower') ? 0.72 : 0.58;
    this.rimLight.intensity = baseRimInt;
    this.hemiLight.color.setRGB(
      Math.min(1, zone.skyHorizon[0] + 0.22),
      Math.min(1, zone.skyHorizon[1] + 0.22),
      Math.min(1, zone.skyHorizon[2] + 0.26),
      THREE.SRGBColorSpace
    );
    this.hemiLight.groundColor.setRGB(zone.ambient[0], zone.ambient[1], zone.ambient[2], THREE.SRGBColorSpace);
    const baseHemiInt = zoneId === 'kalima' ? 0.78 : 0.86;
    this.hemiLight.intensity = baseHemiInt;
    this._zoneLightBase = { sunIntensity: baseSunInt, rimIntensity: baseRimInt, hemiIntensity: baseHemiInt, fogDensity: fogDens };

    // Plan Gráfico D §1 & §3: localized warm Forge (Hanzo) & Tavern interior portrait fill (Lumen)
    for (const npc of (zone.npcs || [])) {
      const ny = terrainHeight(zoneId, npc.x, npc.z);
      if (npc.modelKey === 'npc_smith' || npc.id === 'npc_hanzo' || npc.id === 'npc_smith' || npc.role === 'forge') {
        const forgeLight = new THREE.PointLight(0xff8c36, 9.5, 22, 1.55);
        forgeLight.position.set(npc.x + 0.9, ny + 2.4, npc.z + 0.8);
        forgeLight.userData.zoneOwned = true;
        forgeLight.userData.baseIntensity = 9.5;
        this.zoneGroup.add(forgeLight);
        this._styleDLights.push(forgeLight);
      } else if (npc.yOffset > 0.1 || npc.id === 'npc_shop' || npc.id === 'npc_lumen') {
        // Warm tavern key fill so Lumen's face reads cleanly even against doorway backlight
        const tavernLight = new THREE.PointLight(0xffd296, 8.2, 18, 1.5);
        tavernLight.position.set(npc.x, ny + 2.6 + (npc.yOffset || 0), npc.z + 1.4);
        tavernLight.userData.zoneOwned = true;
        tavernLight.userData.baseIntensity = 8.2;
        this.zoneGroup.add(tavernLight);
        this._styleDLights.push(tavernLight);
      }
    }
    this.applyZoneLightingProfile();

    // 1. Mount Authentic 1:1 MU Season 6 Terrain Splatmap + GPU-Instanced World Objects!
    const muGroup = new THREE.Group();
    muGroup.name = `MU_World_${zoneId}`;
    this.zoneGroup.add(muGroup);
    this.muWorld.mountZone(zone, muGroup, {
      fogColor: fogCol,
      fogDensity: fogDens,
      quality: this.quality,
      deferObjects,
      onReady: phase => {
        if (phase === 'terrain' && this.currentZoneId === zoneId) {
          this.applyZoneLightingProfile();
          document.getElementById('zoneLoader')?.classList.add('hidden');
          // Respect LOW quality foliage hiding
          if (this.quality === 'low') {
            muGroup.traverse(obj => { if (obj.userData?.isFoliage) obj.visible = false; });
          }
          // Re-seat portals, capture altars, NPC bartender decks, 3D Lore Obelisks & Resource Nodes cleanly onto exact MU TerrainHeight.OZB elevation!
          for (const pg of this.portalGroups) {
            pg.group.position.y = terrainHeight(zoneId, pg.x, pg.z);
          }
          for (const cv of this.captureVisuals.values()) {
            cv.grp.position.y = terrainHeight(zoneId, cv.grp.position.x, cv.grp.position.z);
          }
          for (const ls of this.loreStoneVisuals) {
            ls.group.position.y = terrainHeight(zoneId, ls.x, ls.z);
          }
          for (const rn of (this.resourceNodeVisuals || [])) {
            rn.group.position.y = terrainHeight(zoneId, rn.x, rn.z);
          }
          for (const nd of (this.npcDecks || [])) {
            nd.mesh.position.y = terrainHeight(zoneId, nd.x, nd.z) + nd.h * 0.5;
          }
        }
      }
    });

    // Blood Castle glowing volcanic lava sea beneath the real MU Blood Castle Bridge chasm!
    if (zoneId === 'bloodcastle') {
      const lavaUni = { uTime: { value: 0 }, uMap: { value: this.textures.lava.map } };
      this.animatedShaderUniforms.push(lavaUni);
      const lavaPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(360, 360),
        new THREE.ShaderMaterial({ vertexShader: LAVA_VS, fragmentShader: LAVA_FS, uniforms: lavaUni })
      );
      lavaPlane.rotation.x = -Math.PI / 2;
      lavaPlane.position.set(0, -11.5, -55);
      lavaPlane.userData.zoneOwned = true;
      this.zoneGroup.add(lavaPlane);
      const lavaGlow = new THREE.PointLight(0xff4a14, 10, 95, 1.4);
      lavaGlow.position.set(0, -1.5, -45);
      this.zoneGroup.add(lavaGlow);
    }

    // 1b. Grounded Rustic Oak Bartender Riser Deck under elevated shop NPCs (e.g. Lumen behind Bar de Lorencia counter)
    this.npcDecks = [];
    for (const npc of (zone.npcs || [])) {
      if (!(npc.yOffset > 0.1)) continue;
      const ny = terrainHeight(zoneId, npc.x, npc.z);
      const deckGeo = new THREE.BoxGeometry(4.4, npc.yOffset, 1.45);
      const deckMat = this.makeMat('wood', 0x5c3e26, { repeat: [2, 1], roughness: 0.86 });
      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.set(npc.x, ny + npc.yOffset * 0.5, npc.z);
      deck.castShadow = true;
      deck.receiveShadow = true;
      deck.userData.zoneOwned = true;
      this.zoneGroup.add(deck);
      this.npcDecks.push({ mesh: deck, x: npc.x, z: npc.z, h: npc.yOffset });
    }

    // 2. Swirling HDR Portals (sleek MU magic ground gates)
    for (const pt of (zone.portals || [])) {
      const py = terrainHeight(zoneId, pt.x, pt.z);
      const col = new THREE.Color(pt.color);
      const pGrp = new THREE.Group();
      pGrp.position.set(pt.x, py, pt.z);

      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.45, 0.09, 10, 32),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.15, metalness: 0.6, roughness: 0.25 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.12;
      pGrp.add(ring);
      this.animatedProps.push({ mesh: ring, spinZ: 1.4 });

      const pUni = { uTime: { value: 0 }, uColor: { value: col } };
      this.animatedShaderUniforms.push(pUni);
      const vortex = new THREE.Mesh(
        new THREE.CylinderGeometry(1.25, 1.25, 3.0, 24, 1, true),
        new THREE.ShaderMaterial({
          vertexShader: LAVA_VS,
          fragmentShader: PORTAL_FS,
          uniforms: pUni,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide
        })
      );
      vortex.position.y = 1.55;
      pGrp.add(vortex);

      const pl = new THREE.PointLight(col, 3.5, 12, 1.7);
      pl.position.y = 1.6;
      pGrp.add(pl);
      markSubtreeZoneOwned(pGrp);
      this.zoneGroup.add(pGrp);
      this.portalGroups.push({ group: pGrp, x: pt.x, z: pt.z });
    }

    // 2B. Discoverable Ancient 3D Lore Obelisks / Chronicles in this Zone!
    for (const st of LORE_STONES.filter(x => x.zoneId === zoneId)) {
      const sy = terrainHeight(zoneId, st.x, st.z);
      const sGrp = new THREE.Group();
      sGrp.position.set(st.x, sy, st.z);

      const plinth = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.64, 1.15, 6),
        new THREE.MeshStandardMaterial({ color: 0x262936, roughness: 0.62, metalness: 0.42 })
      );
      plinth.position.y = 0.58;
      sGrp.add(plinth);

      const trimRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.045, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0xf6d784, emissive: 0xd97706, emissiveIntensity: 0.65, metalness: 0.8, roughness: 0.25 })
      );
      trimRing.rotation.x = Math.PI / 2;
      trimRing.position.y = 1.14;
      sGrp.add(trimRing);

      const crystalMat = new THREE.MeshStandardMaterial({
        color: 0xfde047,
        emissive: 0xf59e0b,
        emissiveIntensity: 1.5,
        roughness: 0.14,
        metalness: 0.45
      });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), crystalMat);
      crystal.scale.set(0.82, 1.38, 0.82);
      crystal.position.y = 1.92;
      sGrp.add(crystal);
      this.animatedProps.push({ mesh: crystal, baseY: 1.92, bob: 0.16, spinY: 1.35 });

      const haloMat = new THREE.SpriteMaterial({
        map: this.particleSprite,
        color: 0xfde047,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const halo = new THREE.Sprite(haloMat);
      halo.position.y = 1.95;
      halo.scale.set(2.2, 2.2, 1);
      sGrp.add(halo);

      const sLight = new THREE.PointLight(0xfacc15, 4.2, 11, 1.6);
      sLight.position.y = 2.0;
      sGrp.add(sLight);

      markSubtreeZoneOwned(sGrp);
      this.zoneGroup.add(sGrp);
      this.loreStoneVisuals.push({ id: st.id, loreId: st.loreId, group: sGrp, x: st.x, z: st.z, crystalMat, haloMat, light: sLight });
    }

    // 2C. 3D Gathering Nodes (WoW Professions: Mining Ore Veins & Herbalism Arcane Flora)
    for (const rn of (RESOURCE_NODES || []).filter(n => n.zoneId === zoneId)) {
      const ry = terrainHeight(zoneId, rn.x, rn.z);
      const rGrp = new THREE.Group();
      rGrp.position.set(rn.x, ry, rn.z);
      const isOre = rn.kind === 'ore';
      const baseCol = isOre ? 0x3b4252 : 0x1e4635;
      const glowCol = new THREE.Color(rn.color || (isOre ? '#38bdf8' : '#34d399'));
      const emisCol = glowCol.clone().multiplyScalar(0.7);

      const mound = new THREE.Mesh(
        new THREE.DodecahedronGeometry(isOre ? 0.68 : 0.56, 0),
        new THREE.MeshStandardMaterial({ color: baseCol, roughness: 0.78, metalness: isOre ? 0.45 : 0.1 })
      );
      mound.scale.set(1.25, 0.52, 1.15);
      mound.position.y = 0.25;
      rGrp.add(mound);

      const coreMat = new THREE.MeshStandardMaterial({
        color: glowCol,
        emissive: emisCol,
        emissiveIntensity: 1.35,
        roughness: 0.2,
        metalness: isOre ? 0.7 : 0.15
      });
      const cluster = new THREE.Group();
      const count = isOre ? 3 : 4;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 + 0.4;
        const spire = new THREE.Mesh(
          isOre ? new THREE.OctahedronGeometry(0.26, 0) : new THREE.ConeGeometry(0.18, 0.72, 5),
          coreMat
        );
        spire.scale.set(isOre ? 0.75 : 1.0, isOre ? 1.85 : 1.0, isOre ? 0.75 : 1.0);
        spire.position.set(Math.cos(ang) * 0.26, isOre ? 0.68 : 0.62, Math.sin(ang) * 0.26);
        spire.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.24;
        spire.rotation.x = 0.18;
        cluster.add(spire);
      }
      rGrp.add(cluster);

      const haloMat = new THREE.SpriteMaterial({
        map: this.particleSprite,
        color: glowCol,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const halo = new THREE.Sprite(haloMat);
      halo.position.y = 0.92;
      halo.scale.set(1.9, 1.9, 1);
      rGrp.add(halo);

      const rLight = new THREE.PointLight(glowCol, 2.8, 9, 1.6);
      rLight.position.y = 1.0;
      rGrp.add(rLight);

      markSubtreeZoneOwned(rGrp);
      this.zoneGroup.add(rGrp);
      this.resourceNodeVisuals.push({ id: rn.id, kind: rn.kind, group: rGrp, cluster, x: rn.x, z: rn.z, coreMat, haloMat, light: rLight });
    }

    // 3. Authentic OpenMU Per-Map Ambient VFX (Leaves, Petals, Snow Squalls, Atlans Bubbles/Caustics, Icarus Clouds, Volcanic Embers!)
    this.mapAmbientFx = buildMuMapAmbientFx(zone, this.zoneGroup);
  }

  buildOpenTerrain(zone) {
    const size = zone.bounds * 2 + 30;
    const segs = 124;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const isLorencia = zone.id === 'lorencia';
    const isKalima = zone.id === 'kalima';

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = terrainHeight(zone.id, x, z);
      pos.setY(i, y);

      const dist = Math.hypot(x, z);
      let r = 1, g = 1, b = 1;
      if (isLorencia) {
        // Warm bright greens outside, subtle shading in hills
        const hill = Math.max(0, y) * 0.08;
        r = 0.94 + hill; g = 1.0 - hill * 0.25; b = 0.92;
      } else if (isKalima) {
        const glow = Math.max(0, 1 - dist / 52) * 0.28;
        r = 0.88 + glow; g = 0.78 + glow * 0.5; b = 1.05 + glow;
      } else {
        const shade = 0.92 + Math.min(0.18, Math.max(-0.12, y * 0.05));
        r = shade; g = shade; b = shade;
      }
      colors[i * 3] = r; colors[i * 3 + 1] = g; colors[i * 3 + 2] = b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const groundMat = this.makeMat(zone.groundTex, 0xffffff, {
      repeat: [26, 26],
      roughness: zone.groundTex === 'rune' ? 0.58 : 0.88,
      metalness: zone.groundTex === 'rune' ? 0.22 : 0.04,
      emissive: zone.groundTex === 'rune' ? 0x3b186e : 0x000000,
      emissiveIntensity: zone.groundTex === 'rune' ? 0.48 : 0,
      vertexColors: true
    });
    const terrain = new THREE.Mesh(geo, groundMat);
    terrain.receiveShadow = true;
    this.zoneGroup.add(terrain);

    // Safe Plaza Royal Cobblestone / Ice Disc in Town Centers (with weathered center-to-curb vertex color variation!)
    if (zone.id === 'lorencia' || zone.id === 'noria' || zone.id === 'devias') {
      const plazaR = zone.safeRadius + 2.5;
      const plazaGeo = new THREE.CircleGeometry(plazaR, 48);
      plazaGeo.rotateX(-Math.PI / 2);
      const pPos = plazaGeo.attributes.position;
      const pCols = new Float32Array(pPos.count * 3);
      for (let i = 0; i < pPos.count; i++) {
        const px = pPos.getX(i), pz = pPos.getZ(i);
        const edge = Math.min(1, Math.hypot(px, pz) / plazaR);
        const shade = 1.0 - edge * 0.20 + Math.sin(px * 0.25) * Math.cos(pz * 0.25) * 0.04;
        pCols[i * 3] = shade * 1.02;
        pCols[i * 3 + 1] = shade;
        pCols[i * 3 + 2] = shade * 0.96;
      }
      plazaGeo.setAttribute('color', new THREE.BufferAttribute(pCols, 3));
      const plazaMat = this.makeMat(zone.roadTex, 0xffffff, {
        repeat: [12, 12],
        roughness: zone.roadTex === 'ice' ? 0.26 : 0.78,
        metalness: zone.roadTex === 'ice' ? 0.16 : 0.05,
        normalScale: 1.15,
        vertexColors: true
      });
      const plaza = new THREE.Mesh(plazaGeo, plazaMat);
      plaza.position.y = 0.045;
      plaza.receiveShadow = true;
      this.zoneGroup.add(plaza);

      // Decorative carved stone curb ring framing the plaza
      const curb = new THREE.Mesh(
        new THREE.TorusGeometry(plazaR, 0.34, 10, 64),
        this.makeMat('wall', 0xd8cdb8, { repeat: [24, 1], roughness: 0.75 })
      );
      curb.rotation.x = Math.PI / 2;
      curb.position.y = 0.08;
      curb.receiveShadow = true;
      this.zoneGroup.add(curb);
    }

    // Terrain-conforming Roads, Trail Torches & GPU-Instanced Natural Rocks/Ruins
    this.buildZoneRoadsAndClutter(zone);
  }

  addTerrainRoad(zoneId, x1, z1, x2, z2, width, mat) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 1) return;
    const segs = Math.max(8, Math.round(len / 2.2));
    const geo = new THREE.PlaneGeometry(width, len, 4, segs);
    geo.rotateX(-Math.PI / 2);
    const ux = dx / len, uz = dz / len;
    const px = -uz, pz = ux; // perpendicular vector
    const cx = (x1 + x2) * 0.5, cz = (z1 + z2) * 0.5;
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i); // across width [-w/2, w/2]
      const lz = pos.getZ(i); // along length [-len/2, len/2]
      const wx = cx + ux * lz + px * lx;
      const wz = cz + uz * lz + pz * lx;
      const edge = Math.abs(lx) / (width * 0.5);
      const wy = terrainHeight(zoneId, wx, wz) + 0.055 - edge * 0.02;
      pos.setXYZ(i, wx, wy, wz);
      const shade = 1.0 - edge * 0.24;
      cols[i * 3] = shade; cols[i * 3 + 1] = shade * 0.98; cols[i * 3 + 2] = shade * 0.94;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const road = new THREE.Mesh(geo, mat);
    road.receiveShadow = true;
    this.zoneGroup.add(road);
  }

  addSpotSanctum(zoneId, x, z, colorHex, radius = 6.2, pillars = 4, stoneHex = 0x5c5368) {
    const y = terrainHeight(zoneId, x, z);
    const ringMat = new THREE.MeshStandardMaterial({
      color: colorHex, emissive: colorHex, emissiveIntensity: 1.4, roughness: 0.2, metalness: 0.4
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.14, 10, 44), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, y + 0.14, z);
    this.zoneGroup.add(ring);
    this.animatedProps.push({ mesh: ring, spinZ: 0.35 });

    const obMat = this.makeMat('darkstone', stoneHex, { repeat: [1, 3], roughness: 0.72 });
    for (let i = 0; i < pillars; i++) {
      const a = (i / pillars) * Math.PI * 2 + 0.4;
      const ox = x + Math.cos(a) * (radius + 1.2);
      const oz = z + Math.sin(a) * (radius + 1.2);
      const oy = terrainHeight(zoneId, ox, oz);
      const h = 3.6 + (i % 2) * 1.1;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.68, h, 6), obMat);
      col.position.set(ox, oy + h * 0.5 - 0.1, oz);
      col.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.06;
      col.castShadow = true; col.receiveShadow = true;
      this.zoneGroup.add(col);
    }
  }

  buildZoneRoadsAndClutter(zone) {
    const zId = zone.id;
    const roadMat = this.makeMat(zone.roadTex, 0xd8d0c2, {
      repeat: [2, 14],
      roughness: zone.roadTex === 'ice' ? 0.30 : 0.80,
      metalness: zone.roadTex === 'ice' ? 0.14 : 0.04,
      vertexColors: true
    });

    if (zId === 'lorencia' || zId === 'noria' || zId === 'devias') {
      const r0 = zone.safeRadius + 1.5;
      const r1 = 62;
      // 4 cardinal MU hunting roads leading straight from town gates to farming spots!
      this.addTerrainRoad(zId, r0, 0, r1, 0, 5.4, roadMat);
      this.addTerrainRoad(zId, -r0, 0, -r1, 0, 5.4, roadMat);
      this.addTerrainRoad(zId, 0, r0, 0, r1, 5.4, roadMat);
      this.addTerrainRoad(zId, 0, -r0, 0, -r1, 5.4, roadMat);

      // Trail signpost braziers along outer roads guiding players toward spots
      const tCol = zId === 'noria' ? 0x4ade80 : zId === 'devias' ? 0x38bdf8 : 0xff9430;
      for (const [tx, tz] of [[29, 3.8], [46, -3.8], [-29, 3.8], [-46, -3.8], [3.8, 29], [-3.8, 46], [3.8, -32], [-3.8, -46]]) {
        this.addTorch(tx, terrainHeight(zId, tx, tz), tz, tCol, false);
      }
    } else if (zId === 'kalima') {
      this.addTerrainRoad(zId, 0, 46, 0, -24, 7.2, roadMat);
    } else if (zId === 'kanturu') {
      this.addTerrainRoad(zId, 0, 46, 0, 4, 6.8, roadMat);
      this.addTerrainRoad(zId, 0, 4, -14, -30, 5.4, roadMat);
      this.addTerrainRoad(zId, 0, 4, 18, -12, 5.4, roadMat);
    } else if (zId === 'loren_pvp') {
      this.addTerrainRoad(zId, 0, 52, 0, -34, 6.8, roadMat);
      this.addTerrainRoad(zId, -22, -4, 32, -6, 5.8, roadMat);
    }

    // Single-draw-call GPU-Instanced Natural Boulders enriching outer hunting zones
    const rockCount = (zId === 'lorencia' || zId === 'noria' || zId === 'devias') ? 44 : 24;
    const rockGeo = new THREE.DodecahedronGeometry(1.15, 1);
    const rockTint = zId === 'devias' ? 0xa9c8e4 : zId === 'noria' ? 0x5c7c6a : zId === 'kalima' ? 0x4c3663 : zId === 'kanturu' ? 0x4b6375 : 0x7c766c;
    const rockMat = this.makeMat('darkstone', rockTint, { repeat: [1, 1], roughness: 0.86, metalness: 0.08 });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    rocks.castShadow = false;
    rocks.receiveShadow = true;

    const dummy = new THREE.Object3D();
    let rIdx = 0;
    const minRad = (zId === 'lorencia' || zId === 'noria' || zId === 'devias') ? 26 : 24;
    for (let i = 0; i < rockCount * 4 && rIdx < rockCount; i++) {
      const ang = (i * 2.399963 + 0.7) % (Math.PI * 2);
      const rad = minRad + ((i * 29.7) % (zone.bounds - minRad - 6));
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      // Keep cardinal roads and main plazas completely clear
      if (Math.abs(x) < 6.5 || Math.abs(z) < 6.5) continue;
      if (zId === 'loren_pvp' && Math.abs(x) < 28 && z > -26 && z < 20) continue;
      const y = terrainHeight(zId, x, z);
      const sx = 0.8 + ((i * 13.3) % 10) * 0.14;
      const sy = 0.45 + ((i * 7.9) % 10) * 0.08;
      const sz = 0.75 + ((i * 17.1) % 10) * 0.13;
      dummy.position.set(x, y + sy * 0.32, z);
      dummy.rotation.set(((i * 3.1) % 10) * 0.05, ang * 2.3, ((i * 5.7) % 10) * 0.05);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      rocks.setMatrixAt(rIdx++, dummy.matrix);
    }
    rocks.count = rIdx;
    this.zoneGroup.add(rocks);
  }

  buildBloodCastleWorld() {
    // 1. Animated Volcanic Lava Sea (HDR ShaderMaterial that blooms!)
    const lavaUni = { uTime: { value: 0 }, uMap: { value: this.textures.lava.map } };
    this.animatedShaderUniforms.push(lavaUni);
    const lavaPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(230, 230),
      new THREE.ShaderMaterial({ vertexShader: LAVA_VS, fragmentShader: LAVA_FS, uniforms: lavaUni })
    );
    lavaPlane.rotation.x = -Math.PI / 2;
    lavaPlane.position.y = -5.4;
    this.zoneGroup.add(lavaPlane);

    // 2. Elevated Darkstone Bridge + Glowing Crimson Runic Carpet Runner
    const stoneMat = this.makeMat('darkstone', 0xc9b5be, { repeat: [4, 24], roughness: 0.72, normalScale: 1.35 });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(19.2, 1.4, 132), stoneMat);
    bridge.position.set(0, -0.7, 10);
    bridge.receiveShadow = true;
    this.zoneGroup.add(bridge);

    const runnerMat = new THREE.MeshStandardMaterial({
      color: 0x7f1d1d, emissive: 0x991b1b, emissiveIntensity: 0.45, roughness: 0.75, metalness: 0.15
    });
    const runner = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 118), runnerMat);
    runner.rotation.x = -Math.PI / 2;
    runner.position.set(0, 0.025, 6);
    runner.receiveShadow = true;
    this.zoneGroup.add(runner);

    const wallMat = this.makeMat('darkstone', 0x7c6a74, { repeat: [2, 12], roughness: 0.78 });
    // Low Gothic stone curb so the boiling volcanic lava sea glows visibly on both sides of the bridge
    for (const sx of [-9.3, 9.3]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 130), wallMat);
      curb.position.set(sx, 0.21, 10);
      curb.castShadow = true;
      curb.receiveShadow = true;
      this.zoneGroup.add(curb);
    }

    // 3. Repeating Beveled Gothic Pointed Archways + Hanging Heraldic Blood Banners!
    const archGeo = createGothicArchGeo(17.2, 8.8, 1.45, 2.2);
    const archMat = this.makeMat('darkstone', 0x8f7c86, { repeat: [2, 2], roughness: 0.75, normalScale: 1.4 });
    const bannerGeo = createSwallowtailBannerGeo(1.45, 3.8);
    const bannerMat = new THREE.MeshStandardMaterial({
      map: this.heraldicBannerTex, roughness: 0.68, emissive: 0x450a0a, emissiveIntensity: 0.35, side: THREE.DoubleSide
    });
    const zPositions = [38, 18, -2, -22, -42];
    for (const az of zPositions) {
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.position.set(0, 0, az);
      arch.castShadow = true;
      arch.receiveShadow = true;
      this.zoneGroup.add(arch);

      for (const sx of [-9.5, 9.5]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(2.4, 7.6, 2.6), archMat);
        col.position.set(sx, -2.2, az);
        col.castShadow = true;
        this.zoneGroup.add(col);

        // Hanging Blood Castle banner flanking each gothic arch
        const bn = new THREE.Mesh(bannerGeo, bannerMat);
        bn.position.set(sx * 0.84, 7.2, az + 1.3);
        this.zoneGroup.add(bn);
        this.animatedProps.push({ mesh: bn, swayZ: 0.04 });

        // Flaming Iron Brazier mounted beside each arch
        this.addTorch(sx * 0.86, 0, az + 5.5, 0xff5a18, az === 18 || az === -2 || az === -22);
      }
    }

    // 4. Golden Archangel Sanctum Pedestal behind the Bridge Boss at z = -51
    const sanctumBase = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 6.0, 0.85, 16), archMat);
    sanctumBase.position.set(0, 0.42, -51);
    sanctumBase.receiveShadow = true;
    this.zoneGroup.add(sanctumBase);
    const sanctumRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.4, 0.16, 10, 48),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.8 })
    );
    sanctumRing.rotation.x = Math.PI / 2;
    sanctumRing.position.set(0, 0.92, -51);
    this.zoneGroup.add(sanctumRing);
    this.animatedProps.push({ mesh: sanctumRing, spinZ: 0.55 });

    // Warm volcanic under-glow light
    const lavaGlow = new THREE.PointLight(0xff4a14, 18, 95, 1.3);
    lavaGlow.position.set(0, -1.5, 8);
    this.zoneGroup.add(lavaGlow);
  }

  buildHorizonRing(zone) {
    // Single-draw-call sculpted 360° distant mountain / monolith silhouette framing the entire world!
    const radius = zone.bounds + 36;
    const segs = 80;
    const hBase = zone.id === 'devias' ? 38 : zone.id === 'kalima' || zone.id === 'kanturu' ? 34 : 26;
    const geo = new THREE.CylinderGeometry(radius, radius + 14, hBase, segs, 2, true);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const topCol = new THREE.Color().setRGB(
      zone.skyHorizon[0] * 0.58 + zone.fogColor[0] * 0.42,
      zone.skyHorizon[1] * 0.58 + zone.fogColor[1] * 0.42,
      zone.skyHorizon[2] * 0.58 + zone.fogColor[2] * 0.42,
      THREE.SRGBColorSpace
    );
    const botCol = new THREE.Color().setRGB(zone.fogColor[0] * 0.85, zone.fogColor[1] * 0.85, zone.fogColor[2] * 0.85, THREE.SRGBColorSpace);
    const snowCap = zone.id === 'devias' ? new THREE.Color(0xcde4fa) : topCol;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ang = Math.atan2(z, x);
      if (y > 0) {
        const ridge = Math.sin(ang * 5) * 0.35 + Math.cos(ang * 11 + 1.2) * 0.25 + Math.sin(ang * 19 + 0.4) * 0.16 + Math.cos(ang * 31) * 0.08;
        const peakH = hBase * (0.55 + Math.max(-0.28, ridge));
        pos.setY(i, peakH);
        const c = (zone.id === 'devias' && ridge > 0.20) ? snowCap : topCol;
        colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      } else if (y < -1) {
        pos.setY(i, -6);
        colors[i * 3] = botCol.r; colors[i * 3 + 1] = botCol.g; colors[i * 3 + 2] = botCol.b;
      } else {
        const mid = botCol.clone().lerp(topCol, 0.5);
        colors[i * 3] = mid.r; colors[i * 3 + 1] = mid.g; colors[i * 3 + 2] = mid.b;
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const ring = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: true })
    );
    this.zoneGroup.add(ring);
  }

  addCrenellatedTower(x, z, wallMat, roofMat = null, { height = 11.4, radius = 2.6, yBase = 0 } = {}) {
    // Heavy chamfered stone plinth anchoring the tower into the earth
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.18, radius * 1.32, 1.3, 16), wallMat);
    plinth.position.set(x, yBase + 0.65, z);
    plinth.castShadow = true; plinth.receiveShadow = true;
    this.zoneGroup.add(plinth);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 1.10, height, 20), wallMat);
    shaft.position.set(x, yBase + height * 0.5, z);
    shaft.castShadow = true; shaft.receiveShadow = true;
    this.zoneGroup.add(shaft);

    // Protruding parapet collar & 8 medieval crenellated battlements (merlons)
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.16, radius * 1.04, 0.85, 20), wallMat);
    collar.position.set(x, yBase + height + 0.25, z);
    collar.castShadow = true; collar.receiveShadow = true;
    this.zoneGroup.add(collar);

    const merlonGeo = new THREE.BoxGeometry(0.85, 1.05, 0.65);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const m = new THREE.Mesh(merlonGeo, wallMat);
      m.position.set(x + Math.cos(a) * (radius * 1.08), yBase + height + 1.05, z + Math.sin(a) * (radius * 1.08));
      m.rotation.y = -a + Math.PI / 2;
      m.castShadow = true;
      this.zoneGroup.add(m);
    }

    if (roofMat) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(radius * 1.24, 5.6, 20), roofMat);
      spire.position.set(x, yBase + height + 3.4, z);
      spire.castShadow = true;
      this.zoneGroup.add(spire);
    }
  }

  addTorch(x, y, z, colorHex = 0xff8a24, addLight = false) {
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.28, 2.5, 10),
      this.makeMat('darkstone', 0x48424a, { roughness: 0.62, metalness: 0.60 })
    );
    stand.position.set(x, y + 1.25, z);
    stand.castShadow = true;
    this.zoneGroup.add(stand);

    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.22, 0.38, 10),
      new THREE.MeshStandardMaterial({ color: 0x352c26, metalness: 0.88, roughness: 0.32 })
    );
    bowl.position.set(x, y + 2.55, z);
    this.zoneGroup.add(bowl);

    // Dual-layer sculpted dancing volumetric fire (orange outer tongue + white-gold core + soft ember halo!)
    const fireGrp = new THREE.Group();
    fireGrp.position.set(x, y + 2.75, z);
    const outerCol = new THREE.Color(colorHex);
    const outerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.30, 0.96, 8),
      new THREE.MeshBasicMaterial({ color: outerCol, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    outerFlame.position.y = 0.44;
    const innerFlame = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.58, 7),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    innerFlame.position.y = 0.28;
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.particleSprite, color: outerCol, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    halo.position.y = 0.46;
    halo.scale.set(1.55, 1.85, 1);
    fireGrp.add(outerFlame, innerFlame, halo);
    this.zoneGroup.add(fireGrp);
    this.animatedProps.push({ mesh: outerFlame, baseY: 0.44, bob: 0.06, spinY: 3.8, swayZ: 0.14 });
    this.animatedProps.push({ mesh: innerFlame, baseY: 0.28, bob: 0.04, spinY: -4.5, swayZ: 0.10 });

    if (addLight) {
      const pl = new THREE.PointLight(colorHex, 10, 22, 1.6);
      pl.position.set(x, y + 3.6, z);
      this.zoneGroup.add(pl);
      this.flickerLights.push({ light: pl, base: 10, phase: x * 0.7 + z * 0.4 });
    }
  }

  buildLorenciaArchitecture() {
    const wallMat = this.makeMat('wall', 0xdfd3be, { repeat: [3, 3], roughness: 0.78, normalScale: 1.35 });
    const roofMat = this.makeMat('roof', 0x9e2b2b, { repeat: [3, 2], roughness: 0.68, normalScale: 1.2 });
    const woodMat = this.makeMat('wood', 0x8b5e36, { repeat: [2, 2], roughness: 0.82 });

    // 1. Royal Marble Fountain at (0, -6.5) — LatheGeometry Basin + Animated Water + Glowing Spire
    const basin = new THREE.Mesh(
      createFountainBasinGeo(),
      this.makeMat('wall', 0xede6d8, { repeat: [4, 2], roughness: 0.42, metalness: 0.12 })
    );
    basin.position.set(0, 0, -6.5);
    basin.castShadow = true;
    basin.receiveShadow = true;
    this.zoneGroup.add(basin);

    const waterUni = { uTime: { value: 0 } };
    this.animatedShaderUniforms.push(waterUni);
    const waterDisc = new THREE.Mesh(
      new THREE.CircleGeometry(3.25, 32),
      new THREE.ShaderMaterial({ vertexShader: LAVA_VS, fragmentShader: WATER_FS, uniforms: waterUni, transparent: true })
    );
    waterDisc.rotation.x = -Math.PI / 2;
    waterDisc.position.set(0, 0.82, -6.5);
    this.zoneGroup.add(waterDisc);

    // Floating Golden Crest above Fountain
    const fGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({ color: 0xffe478, emissive: 0xffb830, emissiveIntensity: 1.85, roughness: 0.15, metalness: 0.5 })
    );
    fGem.position.set(0, 4.15, -6.5);
    this.zoneGroup.add(fGem);
    this.animatedProps.push({ mesh: fGem, baseY: 4.15, bob: 0.22, spinY: 1.8 });

    const fLight = new THREE.PointLight(0x88d8ff, 8, 18, 1.6);
    fLight.position.set(0, 2.8, -6.5);
    this.zoneGroup.add(fLight);

    // 2. Grand Lorencia Castle Gatehouse at z = -18 (Twin Crenellated Battlement Towers + Beveled Gothic Arch + Heraldic Swallowtail Banners!)
    const gateArch = new THREE.Mesh(createGothicArchGeo(10.5, 7.6, 1.45, 2.6), wallMat);
    gateArch.position.set(0, 0, -18);
    gateArch.castShadow = true;
    gateArch.receiveShadow = true;
    this.zoneGroup.add(gateArch);

    const bannerGeo = createSwallowtailBannerGeo(1.75, 4.9);
    const bannerMat = new THREE.MeshStandardMaterial({
      map: this.heraldicBannerTex,
      roughness: 0.70,
      metalness: 0.12,
      emissive: new THREE.Color(0x3a0c06),
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide
    });
    const rodMat = new THREE.MeshStandardMaterial({ color: 0xd4a438, metalness: 0.85, roughness: 0.28 });

    for (const sx of [-6.8, 6.8]) {
      this.addCrenellatedTower(sx, -18, wallMat, roofMat, { height: 11.4, radius: 2.55 });

      // Ornate gilded hanging rod + swallowtail royal Lorencia heraldic banner
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 8), rodMat);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(sx, 9.25, -15.15);
      this.zoneGroup.add(rod);

      const banner = new THREE.Mesh(bannerGeo, bannerMat);
      banner.position.set(sx, 9.22, -15.12);
      banner.castShadow = true;
      this.zoneGroup.add(banner);
      this.animatedProps.push({ mesh: banner, swayZ: 0.045 });
    }

    // 3. Chaos Goblin Arcane Forge Platform at (-11, 3)
    const forgeBase = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.65, 24), this.makeMat('darkstone', 0x625a6a, { repeat: [3, 1] }));
    forgeBase.position.set(-11, 0.32, 3);
    forgeBase.receiveShadow = true;
    forgeBase.castShadow = true;
    this.zoneGroup.add(forgeBase);

    const chaosRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.65, 0.11, 10, 32),
      new THREE.MeshStandardMaterial({ color: 0xffd040, emissive: 0xffa818, emissiveIntensity: 1.85, metalness: 0.7, roughness: 0.2 })
    );
    chaosRing.position.set(-11, 2.75, 1.2);
    chaosRing.rotation.x = 0.65;
    this.zoneGroup.add(chaosRing);
    this.animatedProps.push({ mesh: chaosRing, spinY: 1.5, spinZ: 1.1 });

    // 4. Auction House Medieval Pavilion at (11, 3)
    const ahBase = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.45, 5.8), wallMat);
    ahBase.position.set(11, 0.22, 3);
    ahBase.receiveShadow = true;
    this.zoneGroup.add(ahBase);
    for (const [ox, oz] of [[-2.8, -2.3], [2.8, -2.3], [-2.8, 2.3], [2.8, 2.3]]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.4, 10), woodMat);
      col.position.set(11 + ox, 2.4, 3 + oz);
      col.castShadow = true;
      this.zoneGroup.add(col);
    }
    const ahRoof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.6, 4), roofMat);
    ahRoof.position.set(11, 5.85, 3);
    ahRoof.rotation.y = Math.PI / 4;
    ahRoof.castShadow = true;
    this.zoneGroup.add(ahRoof);

    // 5. Plaza Braziers with Warm Flickering PointLights
    for (const [tx, tz, lit] of [[-12, -12, true], [12, -12, true], [-14, 12, false], [14, 12, false], [-5.2, -14.8, true], [5.2, -14.8, true]]) {
      this.addTorch(tx, 0, tz, 0xff922b, lit);
    }

    // 6. Lorencia Outer Hunting Spot Landmarks (Skeleton Graveyard NE + Dark Lich Ritual Altar NW!)
    const graveMat = this.makeMat('darkstone', 0x6f6c68, { repeat: [1, 2], roughness: 0.85 });
    for (const [gx, gz, rot] of [[35, -24, 0.2], [41, -25, -0.3], [36, -32, 0.4], [42, -31, -0.15], [39, -22, 0.05], [34, -29, 0.25]]) {
      const gy = terrainHeight('lorencia', gx, gz);
      const stone = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.9, 0.34), graveMat);
      stone.position.set(gx, gy + 0.9, gz);
      stone.rotation.set(0.06, rot, (rot * 0.25));
      stone.castShadow = true; stone.receiveShadow = true;
      this.zoneGroup.add(stone);
    }
    this.addTorch(38, terrainHeight('lorencia', 38, -28), -28, 0x60a5fa, false);
    this.addSpotSanctum('lorencia', -40, -34, 0xa855f7, 6.4, 4, 0x4b3b5e);

    // 7. Fallback Pine Forest (auto-hidden as soon as authentic MU Season 6 Lorencia Trees arrive!)
    this.fallbackLorenciaGroup = new THREE.Group();
    this.zoneGroup.add(this.fallbackLorenciaGroup);
    this.addInstancedForest('lorencia', 82, 0x26542b, 0x1d4222, this.fallbackLorenciaGroup);

    // 8. Authentic MU Online Season 6 Lorencia Props (Trees, Medieval Houses, Gothic Gates & Street Lamps)
    this.lorenciaMuPropGroup = new THREE.Group();
    this.zoneGroup.add(this.lorenciaMuPropGroup);
    this.populateLorenciaMuProps();
  }

  populateLorenciaMuProps() {
    if (this.currentZoneId !== 'lorencia' || !this.lorenciaMuPropGroup) return;

    // A) Authentic MU Lorencia Trees (replaces primitive cone forest cleanly!)
    const hasT1 = this.models.has('prop_tree1');
    const hasT2 = this.models.has('prop_tree2');
    const treeSig = `${hasT1 ? 1 : 0}_${hasT2 ? 1 : 0}`;
    if ((hasT1 || hasT2) && !this.lorenciaMuPlaced.has(`trees_${treeSig}`)) {
      this.lorenciaMuPlaced.add(`trees_${treeSig}`);
      if (this.fallbackLorenciaGroup) this.fallbackLorenciaGroup.visible = false;
      if (this.lorenciaMuTreesGroup) {
        this.lorenciaMuPropGroup.remove(this.lorenciaMuTreesGroup);
      }
      this.lorenciaMuTreesGroup = new THREE.Group();
      this.lorenciaMuPropGroup.add(this.lorenciaMuTreesGroup);

      // Exclusion circles so Lorencia trees never block houses, portals, or main East/West/North/South roads
      const clearZones = [
        [0, 0, 26], [25.5, 12.5, 9], [-25.5, 12.5, 9], [25, -22, 9], [-25, -22, 9],
        [23, 0, 8], [-23, 0, 8], [0, 23, 8], [20, -12, 6], [-20, -12, 6], [0, -23, 7],
        [-40, -34, 9], [38, -28, 8]
      ];
      let placed = 0;
      for (let i = 0; i < 220 && placed < 48; i++) {
        const ang = (i * 2.399963) % (Math.PI * 2);
        const rad = 28 + ((i * 37.3) % 58);
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad;
        if (Math.abs(x) < 6.5 || Math.abs(z) < 6.5) continue;
        if (clearZones.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr)) continue;

        const key = (hasT1 && hasT2) ? (placed % 2 === 0 ? 'prop_tree1' : 'prop_tree2')
                  : hasT1 ? 'prop_tree1' : 'prop_tree2';
        const h = (key === 'prop_tree2' ? 9.2 : 8.4) * (0.85 + ((i * 19.7) % 10) * 0.045);
        const prop = this.models.instantiateProp(key, h, {
          staticMesh: true,
          castShadow: placed < 12,
          receiveShadow: true
        });
        if (!prop) continue;
        const y = terrainHeight('lorencia', x, z);
        prop.group.position.set(x, y - 0.18, z);
        prop.group.rotation.y = ang * 1.7;
        this.lorenciaMuTreesGroup.add(prop.group);
        placed++;
      }
    }

    // B) Authentic MU Lorencia Medieval Houses flanking the town plaza (clear of East/West roads!)
    if (this.models.has('prop_house') && !this.lorenciaMuPlaced.has('prop_house')) {
      this.lorenciaMuPlaced.add('prop_house');
      const houses = [
        [25.5, 12.5, -Math.PI * 0.65, 7.0],
        [-25.5, 12.5, Math.PI * 0.65, 7.0],
        [25.0, -22.0, -Math.PI * 0.72, 6.8],
        [-25.0, -22.0, Math.PI * 0.72, 6.8]
      ];
      for (const [hx, hz, ry, hh] of houses) {
        const prop = this.models.instantiateProp('prop_house', hh, {
          staticMesh: true,
          castShadow: true,
          receiveShadow: true
        });
        if (!prop) continue;
        prop.group.position.set(hx, terrainHeight('lorencia', hx, hz) - 0.12, hz);
        prop.group.rotation.y = ry;
        this.lorenciaMuPropGroup.add(prop.group);
      }
    }

    // C) Open Walk-Through Gothic Stone Exit Archways straddling East, West & South hunting roads!
    if (!this.lorenciaMuPlaced.has('exit_arches')) {
      this.lorenciaMuPlaced.add('exit_arches');
      const archGeo = createGothicArchGeo(7.6, 5.8, 1.15, 2.0);
      const archMat = this.makeMat('wall', 0xd8cbb4, { repeat: [2, 2], roughness: 0.78, normalScale: 1.3 });
      for (const [ax, az, ry] of [[23.0, 0.0, Math.PI / 2], [-23.0, 0.0, Math.PI / 2], [0.0, 23.0, 0]]) {
        const arch = new THREE.Mesh(archGeo, archMat);
        arch.position.set(ax, terrainHeight('lorencia', ax, az) - 0.05, az);
        arch.rotation.y = ry;
        arch.castShadow = true; arch.receiveShadow = true;
        this.lorenciaMuPropGroup.add(arch);
      }
    }
    // Decorative MU Lorencia Gatehouse Walls flanking the northern courtyard perimeter
    if (this.models.has('prop_gate') && !this.lorenciaMuPlaced.has('prop_gate')) {
      this.lorenciaMuPlaced.add('prop_gate');
      const gates = [
        [24.0, -15.5, -Math.PI * 0.35, 6.2],
        [-24.0, -15.5, Math.PI * 0.35, 6.2]
      ];
      for (const [gx, gz, ry, gh] of gates) {
        const prop = this.models.instantiateProp('prop_gate', gh, {
          staticMesh: true,
          castShadow: true,
          receiveShadow: true
        });
        if (!prop) continue;
        prop.group.position.set(gx, terrainHeight('lorencia', gx, gz) - 0.1, gz);
        prop.group.rotation.y = ry;
        this.lorenciaMuPropGroup.add(prop.group);
      }
    }

    // D) Authentic MU Lorencia Medieval Street Lamps along the royal plaza
    if (this.models.has('prop_lamp') && !this.lorenciaMuPlaced.has('prop_lamp')) {
      this.lorenciaMuPlaced.add('prop_lamp');
      const lamps = [
        [-10.5, -10.5, Math.PI * 0.25],
        [10.5, -10.5, -Math.PI * 0.25],
        [-12.5, 10.5, Math.PI * 0.75],
        [12.5, 10.5, -Math.PI * 0.75]
      ];
      const bulbGeo = new THREE.SphereGeometry(0.18, 10, 8);
      const bulbMat = new THREE.MeshStandardMaterial({
        color: 0xffd268, emissive: 0xffa828, emissiveIntensity: 2.1, roughness: 0.2
      });
      for (const [lx, lz, ry] of lamps) {
        const prop = this.models.instantiateProp('prop_lamp', 4.4, {
          staticMesh: true,
          castShadow: false,
          receiveShadow: true
        });
        if (!prop) continue;
        const ly = terrainHeight('lorencia', lx, lz);
        prop.group.position.set(lx, ly - 0.05, lz);
        prop.group.rotation.y = ry;
        const bulb = new THREE.Mesh(bulbGeo, bulbMat);
        bulb.position.set(0, 3.85, 0.45);
        prop.group.add(bulb);
        this.lorenciaMuPropGroup.add(prop.group);
      }
    }
  }

  addInstancedForest(zoneId, count, colTop, colBot, targetGroup = this.zoneGroup) {
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.48, 3.6, 8);
    const foliage1Geo = new THREE.ConeGeometry(2.55, 4.6, 9);
    const foliage2Geo = new THREE.ConeGeometry(1.95, 3.8, 9);
    const trunkMat = this.makeMat('wood', 0x6b4728, { roughness: 0.9 });
    const leafMat1 = new THREE.MeshStandardMaterial({ color: colBot, roughness: 0.84, metalness: 0.04 });
    const leafMat2 = new THREE.MeshStandardMaterial({ color: colTop, roughness: 0.80, metalness: 0.04 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const leaves1 = new THREE.InstancedMesh(foliage1Geo, leafMat1, count);
    const leaves2 = new THREE.InstancedMesh(foliage2Geo, leafMat2, count);
    trunks.castShadow = leaves1.castShadow = leaves2.castShadow = true;
    trunks.receiveShadow = leaves1.receiveShadow = leaves2.receiveShadow = true;

    const dummy = new THREE.Object3D();
    let idx = 0;
    for (let i = 0; i < count * 3 && idx < count; i++) {
      const ang = (i * 2.399963) % (Math.PI * 2);
      const rad = 26 + ((i * 37.3) % 58);
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      if (Math.hypot(x, z) < 25) continue;
      const y = terrainHeight(zoneId, x, z);
      const s = 0.85 + ((i * 19.7) % 10) * 0.065;

      dummy.position.set(x, y + 1.8 * s, z);
      dummy.rotation.set(0, ang, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      trunks.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, y + 4.4 * s, z);
      dummy.updateMatrix();
      leaves1.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(x, y + 6.9 * s, z);
      dummy.updateMatrix();
      leaves2.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
    trunks.count = leaves1.count = leaves2.count = idx;
    targetGroup.add(trunks, leaves1, leaves2);
  }

  buildNoriaArchitecture() {
    this.fallbackNoriaGroup = new THREE.Group();
    this.zoneGroup.add(this.fallbackNoriaGroup);
    this.addInstancedForest('noria', 72, 0x2dd4bf, 0x115e59, this.fallbackNoriaGroup);

    const cryMat = new THREE.MeshPhysicalMaterial({
      color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.35,
      roughness: 0.12, metalness: 0.1, clearcoat: 1.0, iridescence: 0.85
    });
    const pedMat = this.makeMat('wall', 0xa8cbb9, { repeat: [2, 1], roughness: 0.72 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = Math.cos(a) * 16, z = Math.sin(a) * 16;
      const y = terrainHeight('noria', x, z);
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.88, 1.15, 8), pedMat);
      ped.position.set(x, y + 0.58, z);
      ped.castShadow = true; ped.receiveShadow = true;
      this.zoneGroup.add(ped);

      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), cryMat);
      c.position.set(x, y + 2.35, z);
      c.scale.set(0.65, 1.6, 0.65);
      this.zoneGroup.add(c);
      this.animatedProps.push({ mesh: c, baseY: y + 2.35, bob: 0.28, spinY: 1.0 });
    }

    // Elven Moonwell Water Shrine at (0, -10)
    const moonBasin = new THREE.Mesh(createFountainBasinGeo(), pedMat);
    moonBasin.scale.setScalar(0.82);
    moonBasin.position.set(0, 0, -10);
    moonBasin.castShadow = true; moonBasin.receiveShadow = true;
    this.zoneGroup.add(moonBasin);
    const moonWater = new THREE.Mesh(
      new THREE.CircleGeometry(2.65, 28),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 1.25, roughness: 0.15, metalness: 0.3 })
    );
    moonWater.rotation.x = -Math.PI / 2;
    moonWater.position.set(0, 0.68, -10);
    this.zoneGroup.add(moonWater);

    // Agon Ancient Forest Sanctum (NW hunting spot)
    this.addSpotSanctum('noria', -34, -36, 0x34d399, 6.4, 4, 0x3f6b56);

    this.addTorch(-10, 0, -6, 0x4ade80, true);
    this.addTorch(10, 0, -6, 0x4ade80, true);

    this.noriaMuPropGroup = new THREE.Group();
    this.zoneGroup.add(this.noriaMuPropGroup);
    this.populateNoriaMuProps();
  }

  populateNoriaMuProps() {
    if (this.currentZoneId !== 'noria' || !this.noriaMuPropGroup) return;
    if (this.models.has('prop_noria_tree') && !this.zoneMuPlaced.has('noria_trees')) {
      this.zoneMuPlaced.add('noria_trees');
      if (this.fallbackNoriaGroup) this.fallbackNoriaGroup.visible = false;
      let placed = 0;
      for (let i = 0; i < 200 && placed < 44; i++) {
        const ang = (i * 2.399963) % (Math.PI * 2);
        const rad = 24 + ((i * 33.7) % 58);
        const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
        if (Math.hypot(x, z) < 23 || Math.abs(x) < 6.5 || Math.abs(z) < 6.5) continue;
        if (Math.hypot(x + 34, z + 36) < 9.5) continue;
        const h = 7.4 + ((i * 17.3) % 10) * 0.38;
        const prop = this.models.instantiateProp('prop_noria_tree', h, { staticMesh: true, castShadow: placed < 10, receiveShadow: true });
        if (!prop) continue;
        prop.group.position.set(x, terrainHeight('noria', x, z) - 0.15, z);
        prop.group.rotation.y = ang * 1.4;
        this.noriaMuPropGroup.add(prop.group);
        placed++;
      }
    }
    if (this.models.has('prop_noria_flower') && !this.zoneMuPlaced.has('noria_flowers')) {
      this.zoneMuPlaced.add('noria_flowers');
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 + 0.18;
        const rad = 18.5 + (i % 5) * 7.8;
        const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
        if (Math.abs(x) < 5.5 || Math.abs(z) < 5.5) continue;
        const prop = this.models.instantiateProp('prop_noria_flower', 2.8 + (i % 3) * 0.55, { staticMesh: true, castShadow: false, receiveShadow: true });
        if (!prop) continue;
        prop.group.position.set(x, terrainHeight('noria', x, z) - 0.08, z);
        prop.group.rotation.y = a * 2.1;
        this.noriaMuPropGroup.add(prop.group);
      }
    }
  }

  buildDeviasArchitecture() {
    this.fallbackDeviasGroup = new THREE.Group();
    this.zoneGroup.add(this.fallbackDeviasGroup);
    this.addInstancedForest('devias', 68, 0xcbe8ff, 0x3b6e8c, this.fallbackDeviasGroup);

    const wallMat = this.makeMat('wall', 0xcbe0f5, { repeat: [3, 3], roughness: 0.70 });
    const roofMat = this.makeMat('roof', 0x3b6e9c, { repeat: [3, 2], roughness: 0.55 });
    const arch = new THREE.Mesh(createGothicArchGeo(10.2, 7.6, 1.45, 2.5), wallMat);
    arch.position.set(0, 0, -15);
    arch.castShadow = true; arch.receiveShadow = true;
    this.zoneGroup.add(arch);

    // Snow-frosted crenellated citadel towers flanking the Devias Gatehouse!
    for (const sx of [-7.0, 7.0]) {
      this.addCrenellatedTower(sx, -15, wallMat, roofMat, { height: 10.6, radius: 2.35 });
    }

    // Devias 2 Frozen Watchtower Outpost guarding the Northern Yeti Pass (0, -53)
    const wtY = terrainHeight('devias', 0, -53);
    this.addCrenellatedTower(0, -53, wallMat, roofMat, { height: 11.2, radius: 2.45, yBase: wtY });
    this.addTorch(-3.6, terrainHeight('devias', -3.6, -49), -49, 0x38bdf8, false);
    this.addTorch(3.6, terrainHeight('devias', 3.6, -49), -49, 0x38bdf8, false);

    // Devias 3 Ice Queen Crystal Throne Sanctum (-36, -38)
    this.addSpotSanctum('devias', -36, -38, 0x38bdf8, 6.8, 5, 0x7ba4c7);

    // Fallback glacial spires (auto-replaced by authentic MU Devias Glacial Ice GLB!)
    this.deviasFallbackIce = new THREE.Group();
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 0.40,
      roughness: 0.10, metalness: 0.15, clearcoat: 1.0, iridescence: 0.65
    });
    for (const sx of [-11.5, 11.5]) {
      const spire = new THREE.Mesh(new THREE.OctahedronGeometry(1.8, 0), iceMat);
      spire.position.set(sx, 4.2, -14);
      spire.scale.set(0.85, 2.3, 0.85);
      this.deviasFallbackIce.add(spire);
    }
    this.zoneGroup.add(this.deviasFallbackIce);

    this.addTorch(-8, 0, 6, 0x38bdf8, true);
    this.addTorch(8, 0, 6, 0x38bdf8, true);
    this.addTorch(-5.4, 0, -12.2, 0x60a5fa, false);
    this.addTorch(5.4, 0, -12.2, 0x60a5fa, false);

    this.deviasMuPropGroup = new THREE.Group();
    this.zoneGroup.add(this.deviasMuPropGroup);
    this.populateDeviasMuProps();
  }

  populateDeviasMuProps() {
    if (this.currentZoneId !== 'devias' || !this.deviasMuPropGroup) return;
    if (this.models.has('prop_devias_tree') && !this.zoneMuPlaced.has('devias_trees')) {
      this.zoneMuPlaced.add('devias_trees');
      if (this.fallbackDeviasGroup) this.fallbackDeviasGroup.visible = false;
      let placed = 0;
      for (let i = 0; i < 200 && placed < 46; i++) {
        const ang = (i * 2.399963) % (Math.PI * 2);
        const rad = 24 + ((i * 35.1) % 58);
        const x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
        if (Math.hypot(x, z) < 22 || Math.abs(x) < 6.5 || Math.abs(z) < 6.5) continue;
        if (Math.hypot(x + 36, z + 38) < 9.5 || Math.hypot(x, z + 53) < 8) continue;
        const h = 7.8 + ((i * 13.7) % 10) * 0.40;
        const prop = this.models.instantiateProp('prop_devias_tree', h, { staticMesh: true, castShadow: placed < 10, receiveShadow: true });
        if (!prop) continue;
        prop.group.position.set(x, terrainHeight('devias', x, z) - 0.16, z);
        prop.group.rotation.y = ang * 1.9;
        this.deviasMuPropGroup.add(prop.group);
        placed++;
      }
    }
    if (this.models.has('prop_devias_ice') && !this.zoneMuPlaced.has('devias_ice')) {
      this.zoneMuPlaced.add('devias_ice');
      if (this.deviasFallbackIce) this.deviasFallbackIce.visible = false;
      const spots = [
        [-12.5, -14.5, 0.3, 6.8], [12.5, -14.5, -0.4, 6.8],
        [-19, 4, 1.2, 5.6], [19, 4, -1.1, 5.6],
        [36, -24, 0.6, 7.4], [44, -40, -0.8, 8.2],
        [-44, -34, 1.4, 7.6], [-32, -46, -0.5, 7.2],
        [36, 26, 0.9, 6.2], [-36, 28, -1.3, 6.4],
        [14, -52, 0.2, 6.8], [-14, -52, -0.3, 6.8]
      ];
      for (const [ix, iz, ry, ih] of spots) {
        const prop = this.models.instantiateProp('prop_devias_ice', ih, { staticMesh: true, castShadow: false, receiveShadow: true });
        if (!prop) continue;
        prop.group.position.set(ix, terrainHeight('devias', ix, iz) - 0.15, iz);
        prop.group.rotation.y = ry;
        this.deviasMuPropGroup.add(prop.group);
      }
    }
  }

  buildKalimaArchitecture() {
    const obMat = this.makeMat('darkstone', 0x433058, { repeat: [2, 6], roughness: 0.52, metalness: 0.35 });
    const cryMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8b4fe, emissive: 0xa855f7, emissiveIntensity: 1.75,
      roughness: 0.1, metalness: 0.2, clearcoat: 1.0, iridescence: 0.9
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = Math.cos(a) * 28;
      const z = -10 + Math.sin(a) * 28;
      const y = terrainHeight('kalima', x, z);
      const ob = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.75, 11.5, 6), obMat);
      ob.position.set(x, y + 5.75, z);
      ob.castShadow = true;
      ob.receiveShadow = true;
      this.zoneGroup.add(ob);

      const cry = new THREE.Mesh(new THREE.OctahedronGeometry(1.45, 0), cryMat);
      cry.position.set(x, y + 13.0, z);
      cry.scale.set(0.8, 1.45, 0.8);
      this.zoneGroup.add(cry);
      this.animatedProps.push({ mesh: cry, baseY: y + 13.0, bob: 0.45, spinY: 1.4 });
    }
    // Ceremonial arcane braziers lining the grand approach to Kundun
    for (const az of [32, 16, 0, -14]) {
      for (const sx of [-6.4, 6.4]) {
        this.addTorch(sx, terrainHeight('kalima', sx, az), az, 0xc084fc, az === 16);
      }
    }
    // Arcane ritual halo beneath Lord of Kundun's throne
    const throneRing = new THREE.Mesh(
      new THREE.TorusGeometry(9.5, 0.22, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.65 })
    );
    throneRing.rotation.x = Math.PI / 2;
    throneRing.position.set(0, 0.18, -28);
    this.zoneGroup.add(throneRing);
    this.animatedProps.push({ mesh: throneRing, spinZ: 0.45 });

    const bossLight = new THREE.PointLight(0xb84aff, 16, 48, 1.4);
    bossLight.position.set(0, 8, -28);
    this.zoneGroup.add(bossLight);
  }

  buildKanturuArchitecture() {
    const stoneMat = this.makeMat('darkstone', 0x567085, { repeat: [2, 5], metalness: 0.55, roughness: 0.35 });
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.85 });
    const frostRingMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.55 });

    // Expanded r=36 reactor pylon perimeter (leaves BOTH Selupan (-14,-34) & Maya Hand (20,-14) 100% clear!)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * 36, z = -10 + Math.sin(a) * 36;
      const py = terrainHeight('kanturu', x, z);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.6, 1.4, 8), stoneMat);
      base.position.set(x, py + 0.7, z);
      this.zoneGroup.add(base);

      const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.55, 11.5, 8), stoneMat);
      pil.position.set(x, py + 5.75, z);
      pil.castShadow = true; pil.receiveShadow = true;
      this.zoneGroup.add(pil);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.14, 10, 32), coreMat);
      ring.position.set(x, py + 9.4, z);
      ring.rotation.x = 0.6;
      this.zoneGroup.add(ring);
      this.animatedProps.push({ mesh: ring, spinY: 1.6 });
    }

    // Illuminated cryo-beacons flanking the Refinery Entrance Walkway
    for (const [bx, bz] of [[-5.6, 32], [5.6, 32], [-5.6, 16], [5.6, 16], [-10, -14], [12, -4]]) {
      this.addTorch(bx, terrainHeight('kanturu', bx, bz), bz, 0x22d3ee, false);
    }

    // Glowing Holographic Boss Arena Sanctums under Selupan (-14, -34) & Maya Hand (20, -14)
    for (const [bx, bz, col, r] of [[-14, -34, 0x38bdf8, 8.8], [20, -14, 0xa855f7, 7.6]]) {
      const by = terrainHeight('kanturu', bx, bz);
      const mat = col === 0x38bdf8 ? frostRingMat : new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 1.6 });
      const arenaRing = new THREE.Mesh(new THREE.TorusGeometry(r, 0.18, 12, 56), mat);
      arenaRing.rotation.x = Math.PI / 2;
      arenaRing.position.set(bx, by + 0.18, bz);
      this.zoneGroup.add(arenaRing);
      this.animatedProps.push({ mesh: arenaRing, spinZ: 0.42 });

      const bLight = new THREE.PointLight(col, 14, 34, 1.5);
      bLight.position.set(bx, by + 6.5, bz);
      this.zoneGroup.add(bLight);
    }
  }

  buildLorenPvpArchitecture() {
    const wallMat = this.makeMat('wall', 0xbfa88e, { repeat: [4, 2], roughness: 0.78 });
    const roofMat = this.makeMat('roof', 0x7f1d1d, { repeat: [2, 2], roughness: 0.65 });
    const woodMat = this.makeMat('wood', 0x7c502c, { repeat: [2, 1], roughness: 0.85 });

    // 4 Crenellated Siege Towers anchoring the Castle Siege Arena
    for (const [x, z] of [[-24, 16], [24, 16], [-24, -22], [24, -22]]) {
      this.addCrenellatedTower(x, z, wallMat, roofMat, { height: 10.5, radius: 2.5 });
      this.addTorch(x * 0.84, 0, z, 0xff5a20, true);
    }

    // Medieval Crenellated Curtain Walls enclosing East & West flanks of the Siege Battlefield!
    for (const sx of [-24, 24]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.8, 6.2, 34), wallMat);
      wall.position.set(sx, 3.1, -3);
      wall.castShadow = true; wall.receiveShadow = true;
      this.zoneGroup.add(wall);
      for (let wz = -18; wz <= 12; wz += 4.2) {
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.25, 1.8), wallMat);
        merlon.position.set(sx, 6.8, wz);
        merlon.castShadow = true;
        this.zoneGroup.add(merlon);
      }
    }

    // Tactical Wooden Siege Barricades flanking the Center Throne battlefield
    for (const [bx, bz, ry] of [[-11, 10, 0.25], [11, 10, -0.25], [-11, -14, -0.25], [11, -14, 0.25]]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.35, 0.65), woodMat);
      bar.position.set(bx, 0.68, bz);
      bar.rotation.y = ry;
      bar.castShadow = true; bar.receiveShadow = true;
      this.zoneGroup.add(bar);
    }

    // Northern Citadel Arch framing the Siege Throne
    const siegeArch = new THREE.Mesh(createGothicArchGeo(12.5, 8.2, 1.5, 2.4), wallMat);
    siegeArch.position.set(0, 0, -24);
    siegeArch.castShadow = true; siegeArch.receiveShadow = true;
    this.zoneGroup.add(siegeArch);
  }

  // =========================================================================
  // ENTITY RIG SYNC (GLB Models OR High-Detail Three.js Articulated Rigs)
  // =========================================================================
  getOrCreateRig(map, id, modelKey, opts) {
    const existing = map.get(id);
    if (modelKey && !this.models.has(modelKey)) this.models.ensureModel(modelKey);
    const wantGlb = modelKey && this.models.has(modelKey);
    if (existing && existing.isGlb === !!wantGlb && existing.sig === opts.sig) {
      return existing;
    }
    if (existing) {
      disposeEntityRig(existing);
      this.entityGroup.remove(existing.group);
    }

    let rig = null;
    if (wantGlb) {
      rig = this.models.instantiate(modelKey, opts.scale || 1.0, opts);
    }
    if (!rig) {
      rig = createCharacterRig(opts, this.textures);
      rig.group.scale.setScalar(opts.scale || 1.0);
    }
    if (opts.golden) {
      if (!rig.isGlb) {
        rig.group.traverse(obj => {
          if (!obj.isMesh || !obj.material) return;
          const applyGold = mat => {
            const cloned = mat.clone();
            cloned.userData = { ...(cloned.userData || {}), rigOwnedMat: true };
            if (cloned.color) cloned.color.lerp(new THREE.Color(0xffd54f), 0.72);
            if (cloned.emissive) {
              cloned.emissive.setHex(0xb47800);
              cloned.emissiveIntensity = 0.62;
            }
            if ('metalness' in cloned) cloned.metalness = Math.max(0.65, cloned.metalness || 0);
            if ('roughness' in cloned) cloned.roughness = Math.min(0.36, cloned.roughness ?? 0.45);
            return cloned;
          };
          obj.material = Array.isArray(obj.material) ? obj.material.map(applyGold) : applyGold(obj.material);
        });
      }
      const haloGeo = new THREE.RingGeometry(0.95, 1.48, 32);
      haloGeo.rotateX(-Math.PI / 2);
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.y = 0.08;
      rig.group.add(halo);
      rig.goldenHalo = halo;
    }
    rig.sig = opts.sig;
    this.entityGroup.add(rig.group);
    map.set(id, rig);
    return rig;
  }

  createMuViewmodel(vis, wt) {
    const wpnKey = vis?.weaponKey || null;
    const offKey = vis?.offhandKey || null;
    if (wpnKey) this.models.ensureItem(wpnKey);
    if (offKey) this.models.ensureItem(offKey);

    const hasWpn = wpnKey && this.models.hasItem(wpnKey);
    const hasOff = offKey && this.models.hasItem(offKey);
    // If an equipped weapon is still downloading, briefly use procedural fallback until onModelReady swaps it in
    if (wpnKey && !hasWpn) return null;

    const root = new THREE.Group();
    const rightHand = new THREE.Group();
    const leftHand = new THREE.Group();
    root.add(rightHand, leftHand);

    const wProf = resolveMuChromeProfile(wpnKey || '', '', vis?.weaponPlus || 0, vis?.weaponRarity || 'common');
    const muEnchant = createMuEnchantUniforms({
      plus: wProf.plus,
      flags: wProf.flags,
      chromeColor: wProf.chromeColor,
      chrome2Color: wProf.chrome2Color
    });
    const oProf = resolveMuChromeProfile(offKey || '', '', vis?.offhandPlus || 0, vis?.offhandRarity || 'common');
    const offEnchant = createMuEnchantUniforms({
      plus: oProf.plus,
      flags: oProf.flags,
      chromeColor: oProf.chromeColor,
      chrome2Color: oProf.chrome2Color
    });
    const spinners = [];
    const vmFxList = [];
    // Do NOT override roughness/metalness here so derived PBR Normal/Roughness/Metalness maps stay tack-sharp!
    const propOpts = { fitMaxDim: true, centerOrigin: true, castShadow: false, receiveShadow: false };
    const attachEnchant = (mats, uni) => {
      for (const m of mats) if (!m.isMeshBasicMaterial) injectOpenMuShader(m, uni);
    };

    const isBow = vis?.weaponKind === 'bow' || wt === 'bow';
    const isStaff = vis?.weaponKind === 'wand' || wt === 'staff' || wt === 'scepter' || wt === 'stick_book';
    const isClaws = vis?.weaponKind === 'fist' || wt === 'claws';

    if (hasWpn) {
      if (isBow) {
        const bow = this.models.instantiateItemProp(wpnKey, 0.86, propOpts);
        if (bow) {
          bow.group.rotation.order = 'YXZ';
          bow.group.rotation.set(-Math.PI / 2, -Math.PI * 0.86, 0.04);
          attachEnchant(bow.materials, muEnchant);
          const fx = createWeaponFx(bow.inner, null, wpnKey, vis?.weaponPlus || 0, true);
          if (fx) vmFxList.push(fx);
          leftHand.add(bow.group);
        }
      } else if (isClaws) {
        const clawR = this.models.instantiateItemProp(wpnKey, 0.54, propOpts);
        if (clawR) {
          clawR.group.rotation.order = 'YXZ';
          clawR.group.rotation.set(-Math.PI / 2, Math.PI * 0.28, 0);
          clawR.group.position.set(0, 0.08, 0);
          attachEnchant(clawR.materials, muEnchant);
          const fx = createWeaponFx(clawR.inner, null, wpnKey, vis?.weaponPlus || 0, true);
          if (fx) vmFxList.push(fx);
          rightHand.add(clawR.group);
        }
      } else if (isStaff) {
        const staff = this.models.instantiateItemProp(wpnKey, 1.24, propOpts);
        if (staff) {
          staff.group.rotation.set(-Math.PI / 2, 0, 0);
          staff.group.position.set(0, 0.30, 0);
          attachEnchant(staff.materials, muEnchant);
          const fx = createWeaponFx(staff.inner, null, wpnKey, vis?.weaponPlus || 0, true);
          if (fx) vmFxList.push(fx);
          rightHand.add(staff.group);
        }
      } else {
        const swordLen = vis?.weaponKind === 'twohand' ? 1.12 : (wpnKey === 'wpn_short_sword' || wpnKey === 'wpn_gladius' ? 0.84 : 0.96);
        const sword = this.models.instantiateItemProp(wpnKey, swordLen, propOpts);
        if (sword) {
          // MU sword length runs along +Z in glTF (tip +Z, pommel -Z) -> RotX(-90°) stands blade UP, then RotY twists broad face 3/4 toward camera!
          sword.group.rotation.order = 'YXZ';
          sword.group.rotation.set(-Math.PI / 2, Math.PI * 0.38, 0);
          sword.group.position.set(0, 0.24, 0);
          attachEnchant(sword.materials, muEnchant);
          const fx = createWeaponFx(sword.inner, null, wpnKey, vis?.weaponPlus || 0, true);
          if (fx) vmFxList.push(fx);
          rightHand.add(sword.group);
        }
      }
    }

    // Offhand Shield / Book / Secondary Claw in Left Hand (only when equipped and not holding a Bow!)
    if (!isBow && hasOff) {
      if (offKey === 'shd_sahamutt_book') {
        const book = this.models.instantiateItemProp(offKey, 0.42, propOpts);
        if (book) {
          book.group.rotation.set(0.45, 0.35, -0.18);
          attachEnchant(book.materials, offEnchant);
          leftHand.add(book.group);
        }
      } else if (isClaws) {
        const clawL = this.models.instantiateItemProp(offKey, 0.54, propOpts);
        if (clawL) {
          clawL.group.rotation.order = 'YXZ';
          clawL.group.rotation.set(-Math.PI / 2, -Math.PI * 0.28, 0);
          clawL.group.position.set(0, 0.08, 0);
          attachEnchant(clawL.materials, offEnchant);
          leftHand.add(clawL.group);
        }
      } else {
        // Sleek defensive tuck scale (0.40 instead of bulky 0.56 so Buckler/Shield frames the edge cleanly!)
        const shield = this.models.instantiateItemProp(offKey, 0.40, propOpts);
        if (shield) {
          shield.group.rotation.set(0.08, -Math.PI * 0.42, -0.06);
          attachEnchant(shield.materials, offEnchant);
          const fx = createWeaponFx(shield.inner, null, offKey, vis?.offhandPlus || 0, true);
          if (fx) vmFxList.push(fx);
          leftHand.add(shield.group);
        }
      }
    }

    return {
      root,
      weaponType: wt,
      isMu: true,
      dyn: { bladeMat: null, runeMat: null, muEnchant, offEnchant, vmFxList, rightHand, leftHand, spinners }
    };
  }

  updateViewmodel(state, timeSec, dt) {
    const cls = state.classData;
    const wt = cls.weaponType;
    const vis = getEquipmentVisuals(state.equipment, state.classId, state.transmog);
    if (vis.weaponKey) this.models.ensureItem(vis.weaponKey);
    if (vis.offhandKey) this.models.ensureItem(vis.offhandKey);
    const vmKey = `${wt}|${vis.weaponKey || 'unarmed'}:${vis.weaponPlus}:${vis.weaponRarity}|${vis.offhandKey || 'none'}:${vis.offhandPlus}:${vis.offhandRarity}|${this.models.hasItem(vis.weaponKey) ? 1 : 0}|${this.models.hasItem(vis.offhandKey) ? 1 : 0}`;
    if (!this.viewmodel || this.viewmodelType !== vmKey || this.viewmodelDirty) {
      if (this.viewmodel) this.viewScene.remove(this.viewmodel.root);
      this.viewmodel = this.createMuViewmodel(vis, wt) || createViewmodelRig(wt, this.textures);
      this.viewmodelType = vmKey;
      this.viewmodelDirty = false;
      this.viewScene.add(this.viewmodel.root);
    }

    const p = state.player;
    const weapon = state.equipment.weapon;
    const plus = weapon ? (weapon.plus || 0) : 0;
    const rarCol = weapon ? hexToRgb(RARITIES[weapon.rarity].color) : [0.85, 0.90, 0.96];

    // Smooth camera turn inertia + walking bob
    let dYaw = p.yaw - this.prevYaw;
    if (dYaw > Math.PI) dYaw -= Math.PI * 2;
    if (dYaw < -Math.PI) dYaw += Math.PI * 2;
    this.prevYaw = p.yaw;
    this.swayYaw += (Math.max(-0.14, Math.min(0.14, dYaw * 1.9)) - this.swayYaw) * Math.min(1, dt * 12);

    const bobX = p.isMoving ? Math.sin(timeSec * 8.5) * 0.028 : Math.sin(timeSec * 1.8) * 0.006;
    const bobY = p.isMoving ? Math.abs(Math.cos(timeSec * 8.5)) * 0.028 : Math.cos(timeSec * 1.8) * 0.005;
    const sw = p.attackAnim || 0;
    const swingArc = Math.sin(sw * Math.PI);

    // MU Season 6 +7..+15 Enchantment Aura, OpenMU Chrome01/Chrome02 & Held Weapon Glints
    const { bladeMat, runeMat, muEnchant, offEnchant, vmFxList, rightHand, leftHand, spinners } = this.viewmodel.dyn;
    const enchant = plus >= 7 ? Math.min(1.0, (plus - 5) / 10) : plus >= 3 ? 0.14 : 0;
    const pulse = 0.72 + 0.28 * Math.sin(timeSec * 5.2);
    if (muEnchant) {
      muEnchant.uMuTime.value = timeSec;
      if (muEnchant.uMuPlus) muEnchant.uMuPlus.value = plus;
      muEnchant.uMuLevel.value = this.viewmodel.isMu
        ? (plus >= 13 ? 0.32 : enchant * 0.22)
        : (plus >= 13 ? 0.36 : enchant * 0.26);
    }
    if (offEnchant) offEnchant.uMuTime.value = timeSec;
    if (vmFxList) {
      for (const fx of vmFxList) fx.update(dt, timeSec, 0, null);
    }
    if (bladeMat && runeMat) {
      if (plus >= 13) {
        bladeMat.emissive.setRGB(0.18 * pulse, 0.13 * pulse, 0.03 * pulse);
        bladeMat.emissiveIntensity = 0.16;
        bladeMat.iridescence = 0.55;
        runeMat.emissive.setRGB(1.0, 0.72, 0.16);
        runeMat.emissiveIntensity = 1.35 * pulse;
      } else if (plus >= 7) {
        bladeMat.emissive.setRGB(rarCol[0] * 0.15 * enchant, rarCol[1] * 0.15 * enchant, rarCol[2] * 0.15 * enchant);
        bladeMat.emissiveIntensity = 0.16;
        runeMat.emissive.setRGB(rarCol[0], rarCol[1], rarCol[2]);
        runeMat.emissiveIntensity = 1.15 * pulse;
      } else {
        bladeMat.emissive.setRGB(0, 0, 0);
        bladeMat.emissiveIntensity = 0;
        runeMat.emissive.setRGB(rarCol[0], rarCol[1], rarCol[2]);
        runeMat.emissiveIntensity = 0.80;
      }
    }

    // 3-Phase Skill-Specific First-Person Combat Choreography (wind-up -> fast strike -> weighty recovery!)
    const active = sw > 0.005;
    const t = active ? Math.max(0, Math.min(1, 1 - sw)) : 0; // 0 -> 1 over ~0.54s
    const style = p.attackStyle || 'slash';
    const comboFlip = (p.attackSeq || 0) % 2 === 1;
    const castProg = p.casting ? Math.min(1, p.casting.elapsed / Math.max(0.1, p.casting.duration)) : 0;
    const castVib = castProg > 0 ? Math.sin(timeSec * 36) * 0.012 * castProg : 0;

    // Smooth ease helper: wind-up [0..0.22], explosive strike [0.22..0.48], smooth recovery [0.48..1.0]
    const smooth = v => v * v * (3 - 2 * v);
    let wind = 0, strike = 0;
    if (active) {
      if (t < 0.22) {
        wind = smooth(t / 0.22);
      } else if (t < 0.48) {
        const u = (t - 0.22) / 0.26;
        wind = 1 - smooth(u);
        strike = smooth(u);
      } else {
        const u = (t - 0.48) / 0.52;
        strike = 1 - smooth(u);
      }
    }

    // Refined resting poses (cleanly framed lower-right blade & tucked lower-left shield!)
    let rx = 0.60 + bobX + this.swayYaw * 0.28, ry = -0.46 - bobY, rz = -1.14;
    let rrx = -0.18, rry = -0.34 + this.swayYaw * 0.42, rrz = 0.16;
    let lx = -0.68 - bobX * 0.42 + this.swayYaw * 0.20, ly = -0.44 - bobY, lz = -1.18;
    let lrx = 0.08, lry = 0.42 + this.swayYaw * 0.25, lrz = -0.06;

    // Glowing 3D Slash Crescent Trail during impact window
    let showArc = false;

    if (wt === 'sword_shield' || wt === 'runeblade') {
      if (active) {
        if (style === 'spin') {
          rx += wind * 0.22 - strike * 0.96;
          ry += wind * 0.10 + strike * 0.06;
          rz += wind * 0.14 - strike * 0.30;
          rrx += wind * 0.30 - strike * 0.95;
          rry += -wind * 0.55 + strike * 1.45;
          rrz += -wind * 0.40 + strike * 1.28;
          lx -= strike * 0.12;
          lry += strike * 0.28;
          showArc = true;
          this.slashArcMesh.position.set(0.05 - strike * 0.18, -0.04, -1.12);
          this.slashArcMesh.rotation.set(0.28, 0.0, -0.2 + strike * 1.15);
          this.slashArcMesh.scale.set(1.38, 0.85, 1);
        } else if (style === 'stab') {
          rx += wind * 0.06 - strike * 0.34;
          ry += wind * 0.04 + strike * 0.18;
          rz += wind * 0.28 - strike * 0.62;
          rrx += -wind * 0.45 - strike * 1.18;
          rry += wind * 0.10 + strike * 0.28;
          rrz += strike * 0.22;
          lx -= strike * 0.08;
          lz += strike * 0.08;
          showArc = true;
          this.slashArcMesh.position.set(0.04, -0.06, -1.05 - strike * 0.35);
          this.slashArcMesh.rotation.set(0.1, 0, Math.PI * 0.25);
          this.slashArcMesh.scale.set(0.55 + strike * 0.35, 0.55 + strike * 0.35, 1);
        } else if (style === 'slam') {
          rx += -wind * 0.20 - strike * 0.26;
          ry += wind * 0.62 - strike * 0.44;
          rz += wind * 0.18 - strike * 0.38;
          rrx += wind * 0.88 - strike * 1.38;
          rry += strike * 0.25;
          rrz += -wind * 0.20 + strike * 0.35;
          ly += wind * 0.14 - strike * 0.12;
          showArc = true;
          this.slashArcMesh.position.set(0.06, 0.16 - strike * 0.36, -1.12);
          this.slashArcMesh.rotation.set(0.15, 0.35, -Math.PI * 0.48);
          this.slashArcMesh.scale.set(1.15, 1.05, 1);
        } else if (style === 'shield') {
          lx += -wind * 0.12 + strike * 0.42;
          ly += wind * 0.04 + strike * 0.22;
          lz += wind * 0.14 - strike * 0.30;
          lrx += -strike * 0.16;
          lry += -strike * 0.34;
          lrz += -strike * 0.14;
          rx += strike * 0.12;
          rz += strike * 0.16;
          rrx += strike * 0.28;
        } else if (style === 'buff') {
          const lift = Math.sin(t * Math.PI);
          rx -= lift * 0.10; ry += lift * 0.30; rz -= lift * 0.10;
          rrx += lift * 0.42; rrz -= lift * 0.18;
          lx += lift * 0.14; ly += lift * 0.20; lz -= lift * 0.08;
        } else if (!comboFlip) {
          rx += wind * 0.16 - strike * 0.72;
          ry += wind * 0.24 - strike * 0.16;
          rz += wind * 0.12 - strike * 0.28;
          rrx += wind * 0.42 - strike * 1.08;
          rry += -wind * 0.24 + strike * 0.88;
          rrz += -wind * 0.34 + strike * 1.05;
          lx -= strike * 0.08;
          ly -= strike * 0.04;
          showArc = true;
          this.slashArcMesh.position.set(0.04, -0.02, -1.14);
          this.slashArcMesh.rotation.set(0.18, 0.0, -0.65 + strike * 0.65);
          this.slashArcMesh.scale.set(1.12, 0.92, 1);
        } else {
          rx += -wind * 0.56 + strike * 0.24;
          ry += -wind * 0.24 + strike * 0.28;
          rz += wind * 0.08 - strike * 0.30;
          rrx += -wind * 0.35 - strike * 0.85;
          rry += wind * 0.85 - strike * 0.45;
          rrz += wind * 1.10 - strike * 0.65;
          lx -= strike * 0.06;
          showArc = true;
          this.slashArcMesh.position.set(0.02, -0.04, -1.14);
          this.slashArcMesh.rotation.set(-0.18, 0.0, 2.15 - strike * 0.65);
          this.slashArcMesh.scale.set(1.10, 0.88, 1);
        }
      }
      rightHand.position.set(rx + castVib, ry + castProg * 0.14, rz);
      rightHand.rotation.set(rrx + castProg * 0.22, rry, rrz);
      if (wt === 'sword_shield') {
        leftHand.position.set(lx, ly, lz);
        leftHand.rotation.set(lrx, lry, lrz);
      } else {
        leftHand.position.set(-0.56 - bobX, -0.26 - bobY + Math.sin(timeSec * 3.0) * 0.02 + (active ? strike * 0.18 : 0), -1.12 - (active ? strike * 0.18 : 0));
      }
    } else if (wt === 'staff' || wt === 'scepter' || wt === 'stick_book') {
      const thrust = active ? strike : 0;
      const pull = active ? wind : 0;
      rightHand.position.set(0.56 + bobX + this.swayYaw * 0.28 - thrust * 0.16 + castVib, -0.44 - bobY + pull * 0.14 + castProg * 0.20, -1.10 + pull * 0.16 - thrust * 0.34);
      rightHand.rotation.set(-0.16 + pull * 0.35 - thrust * 0.78 + castProg * 0.25, -0.18 + thrust * 0.22, 0.14 + thrust * 0.20);
      leftHand.position.set(-0.58 - bobX + thrust * 0.14, -0.32 - bobY + Math.sin(timeSec * 3.2) * 0.022 + thrust * 0.16 + castProg * 0.12, -1.14 - thrust * 0.22);
    } else if (wt === 'bow') {
      const draw = active ? wind : castProg;
      const snap = active ? strike : 0;
      leftHand.position.set(-0.50 - bobX + castVib, -0.22 - bobY + draw * 0.06 - snap * 0.04, -1.08 + draw * 0.16 - snap * 0.10);
      leftHand.rotation.set(snap * 0.14, 0.16 - draw * 0.08, -draw * 0.06);
    } else {
      const isLeft = comboFlip;
      const pL = active && isLeft ? strike : 0;
      const pR = active && !isLeft ? strike : 0;
      const wL = active && isLeft ? wind : 0;
      const wR = active && !isLeft ? wind : 0;
      leftHand.position.set(-0.52 - wL * 0.10 + pL * 0.24 - bobX, -0.40 - bobY - wL * 0.08 + pL * 0.18, -0.96 + wL * 0.18 - pL * 0.56);
      rightHand.position.set(0.52 + wR * 0.10 - pR * 0.24 + bobX, -0.40 - bobY - wR * 0.08 + pR * 0.18, -0.96 + wR * 0.18 - pR * 0.56);
    }

    // Update First-Person Luminous GLSL Slash Crescent visibility & color
    if (showArc && t >= 0.18 && t <= 0.58) {
      const u = (t - 0.18) / 0.40;
      this.slashArcMesh.visible = true;
      this.slashArcUni.uColor.value.set(p.attackColor || '#ff944d');
      this.slashArcUni.uOpacity.value = Math.sin(u * Math.PI) * 0.92;
    } else {
      this.slashArcMesh.visible = false;
      this.slashArcUni.uOpacity.value = 0;
    }

    for (const sp of spinners) {
      sp.rotation.x += dt * 1.4;
      sp.rotation.y += dt * 2.2;
    }
  }

  // =========================================================================
  // MAIN FRAME RENDER LOOP
  // =========================================================================
  render(state, timeSec) {
    // Separate real unclamped wall-clock frame delta (for accurate [F3] FPS & Performance Governor)
    // from clamped simulation dt <= 0.05s (for stable animation & camera smoothing)!
    const nowPerfMs = performance.now();
    const rawWallDt = this._lastFramePerfMs ? (nowPerfMs - this._lastFramePerfMs) / 1000 : 0.016;
    this._lastFramePerfMs = nowPerfMs;
    const dt = Math.min(0.05, Math.max(0.001, timeSec - (this.lastTimeSec || timeSec - 0.016)));
    this.lastTimeSec = timeSec;

    if (this.currentZoneId !== state.zoneId) {
      const isNarrowStart = !state.started && (
        window.innerWidth <= 980 ||
        window.matchMedia?.('(pointer: coarse)')?.matches
      );
      this.buildZone(state.zoneId, { deferObjects: isNarrowStart });
    }
    if (state.started && !this._wasStarted) {
      this._wasStarted = true;
      this.muWorld.flushDeferredObjects?.();
      if (this.showcaseRig) {
        disposeEntityRig(this.showcaseRig);
        this.showcaseGroup.remove(this.showcaseRig.group);
        this.showcaseRig = null;
        this.showcaseRigKey = '';
      }
    }

    const zone = ZONES[state.zoneId];
    const p = state.player;

    // 1. Update Camera (0 = 1st-Person, 1 = 3rd-Person, 2 = Clásica MU Online Isométrica!)
    const camMode = p.cameraMode ?? (p.thirdPerson ? 1 : 0);
    const localMountVis = state.started ? getMountVisualForPet(state.equipment?.pet) : null;
    const mountCamLift = localMountVis?.mountKey ? (localMountVis.mountFamily === 'horse' ? 0.65 : 0.52) : 0;
    const bob = p.isMoving && camMode === 0 ? Math.sin(timeSec * (mountCamLift > 0 ? 10.5 : 8.5)) * (mountCamLift > 0 ? 0.11 : 0.075) : 0;
    const shake = p.camShake || 0;
    const shakeYaw = shake > 0.01 ? Math.sin(timeSec * 52) * shake * 0.014 : 0;
    const shakePitch = shake > 0.01 ? Math.cos(timeSec * 44) * shake * 0.016 : 0;
    const eyeH = 1.68 + mountCamLift + bob;
    const effYaw = p.yaw + shakeYaw;
    const effPitch = p.pitch + shakePitch;
    const lookX = Math.sin(effYaw) * Math.cos(effPitch);
    const lookY = Math.sin(effPitch);
    const lookZ = Math.cos(effYaw) * Math.cos(effPitch);

    if (!state.started) {
      // Live 3D Character Creation Showcase right in Golden-Hour Lorencia Plaza!
      const sx = zone.spawn?.x ?? 10;
      const sz = zone.spawn?.z ?? 4;
      const sy = terrainHeight(state.zoneId, sx, sz);
      const orbitA = Math.sin(timeSec * 0.24) * 0.42 + 0.18;
      const showMount = !!this.showcaseCustomVis?.mountKey;
      const camDist = showMount ? 6.4 : 5.1;
      const cx = sx + Math.sin(orbitA) * camDist;
      const cz = sz + Math.cos(orbitA) * camDist;
      const cy = sy + (showMount ? 2.35 : 1.95) + Math.sin(timeSec * 0.4) * 0.08;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(sx, sy + (showMount ? 1.55 : 1.28), sz);
      this._heroPosVec.set(sx, sy + (showMount ? 1.85 : 1.6), sz);
      this.heroFillLight.position.set(sx + Math.sin(orbitA + 0.5) * 2.5, sy + 2.6, sz + Math.cos(orbitA + 0.5) * 2.5);
      this.heroFillLight.intensity = 2.6;
    } else if (camMode === 2) {
      // Iconic MU Online Season 6 45-degree elevated isometric camera!
      const isoYaw = effYaw;
      const dist = 18.5;
      const cx = p.x - Math.sin(isoYaw) * dist;
      const cz = p.z - Math.cos(isoYaw) * dist;
      const cy = Math.max(terrainHeight(state.zoneId, cx, cz) + 5.0, p.y + 17.8);
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(p.x, p.y + 1.15 + mountCamLift * 0.6, p.z);
      this._heroPosVec.set(p.x, p.y + 1.55 + mountCamLift * 0.6, p.z);
      this.heroFillLight.position.set(p.x, p.y + 2.4 + mountCamLift, p.z);
      this.heroFillLight.intensity = 3.2;
    } else if (camMode === 1) {
      const dist = mountCamLift > 0 ? 9.6 : 8.8;
      const cx = p.x - lookX * dist;
      const cz = p.z - lookZ * dist;
      const cy = Math.max(terrainHeight(state.zoneId, cx, cz) + 1.2, p.y + 3.55 + mountCamLift * 0.7 - lookY * 3.8);
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(p.x, p.y + 1.55 + mountCamLift * 0.7, p.z);
      this._heroPosVec.set(p.x, p.y + 1.55 + mountCamLift * 0.7, p.z);
      this.heroFillLight.position.set(p.x, p.y + 2.4 + mountCamLift, p.z);
      this.heroFillLight.intensity = 3.2;
    } else {
      this.camera.position.set(p.x, p.y + eyeH, p.z);
      this.camera.lookAt(p.x + lookX, p.y + eyeH + lookY, p.z + lookZ);
      this._heroPosVec.set(p.x, p.y + 1.55 + mountCamLift * 0.6, p.z);
      this.heroFillLight.position.set(p.x, p.y + 2.2 + mountCamLift, p.z);
      this.heroFillLight.intensity = 2.8;
    }
    this.camera.updateMatrixWorld();
    this._vpMat.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.viewProj.set(this._vpMat.elements);

    // Find brightest active spell VFX to cast dynamic colored ground bounce light onto bumped terrain!
    let activeSpellPos = null, activeSpellCol = null;
    if (state.vfx && state.vfx.length > 0) {
      const v0 = state.vfx[state.vfx.length - 1];
      const fade = Math.max(0, v0.life / Math.max(0.05, v0.maxLife));
      this._spellPosVec.set(v0.x, v0.y + 1.0, v0.z);
      this._spellColVec.set(v0.rgb[0] * fade * 1.4, v0.rgb[1] * fade * 1.4, v0.rgb[2] * fade * 1.4);
      activeSpellPos = this._spellPosVec;
      activeSpellCol = this._spellColVec;
    }

    // Keep sky dome centered on camera & update animated shader uniforms + MU terrain relief/water/wind + interior roofs + halo budget!
    this.skyMesh.position.copy(this.camera.position);
    this.skyUniforms.uTime.value = timeSec;
    this.muWorld.update(timeSec, this._heroPosVec, activeSpellPos, activeSpellCol, this.camera, this.quality, dt, camMode);
    for (const u of this.animatedShaderUniforms) u.uTime.value = timeSec;

    // Plan Gráfico D §4 Parada D: smooth interior exposure adaptation (tavern/church/castle doorways)
    const targetIndoors = (this.visualStyle === 'd' && state.started && this.muWorld.isHeroIndoors) ? 1.0 : 0.0;
    this._indoorBlend += (targetIndoors - this._indoorBlend) * Math.min(1, Math.max(0.08, dt * 4.5));
    this.threeRenderer.toneMappingExposure = this._baseExposure + this._indoorBlend * 0.14;
    if (this._indoorBlend > 0.01) {
      this.heroFillLight.intensity += this._indoorBlend * 2.1;
    }

    // Snap directional shadow camera texels around focus point for razor-sharp, flicker-free shadows
    const sDir = this.skyUniforms.uSunDir.value;
    const focusX = state.started ? p.x : (zone.spawn?.x ?? 10);
    const focusZ = state.started ? p.z : (zone.spawn?.z ?? 4);
    const focusY = state.started ? p.y : terrainHeight(state.zoneId, focusX, focusZ);
    const snapX = Math.round(focusX * 2) * 0.5;
    const snapZ = Math.round(focusZ * 2) * 0.5;
    this.sunLight.target.position.set(snapX, focusY, snapZ);
    this.sunLight.position.set(snapX + sDir.x * 58, focusY + sDir.y * 58, snapZ + sDir.z * 58);

    // Animate props, MU swaying trees & flickering torch PointLights
    for (const mx of this.muPropMixers) mx.update(dt);
    for (const ap of this.animatedProps) {
      if (ap.bob) ap.mesh.position.y = ap.baseY + Math.sin(timeSec * 2.6 + ap.mesh.position.x) * ap.bob;
      if (ap.spinY) ap.mesh.rotation.y += dt * ap.spinY;
      if (ap.spinZ) ap.mesh.rotation.z += dt * ap.spinZ;
      if (ap.swayZ) ap.mesh.rotation.z = Math.sin(timeSec * 2.4 + ap.mesh.position.x) * ap.swayZ;
    }
    for (const fl of this.flickerLights) {
      fl.light.intensity = fl.base + Math.sin(timeSec * 9.5 + fl.phase) * 1.4 + Math.sin(timeSec * 16.0 + fl.phase) * 0.7;
    }

    // Animate Authentic OpenMU Map Ambient Particles (Leaves, Petals, Snow, Bubbles, Caustic Shafts, Icarus Clouds, Embers!)
    if (this.mapAmbientFx) {
      this.mapAmbientFx.update(dt, timeSec, focusX, focusZ, this.quality, this.ambientBudgetScale);
    }

    // 1B. Sync Ancient 3D Lore Obelisks (hide on start screen; bright gold when unread, calm sapphire once discovered!)
    for (const ls of (this.loreStoneVisuals || [])) {
      ls.group.visible = !!state.started;
      if (!state.started) continue;
      const isRead = !!state.discoveredStones?.[ls.id];
      ls.crystalMat.color.setHex(isRead ? 0x38bdf8 : 0xfde047);
      ls.crystalMat.emissive.setHex(isRead ? 0x0284c7 : 0xf59e0b);
      ls.crystalMat.emissiveIntensity = isRead ? 0.95 : (1.35 + Math.sin(timeSec * 3.5) * 0.35);
      ls.haloMat.color.setHex(isRead ? 0x38bdf8 : 0xfde047);
      ls.haloMat.opacity = isRead ? 0.34 : 0.62;
      ls.light.color.setHex(isRead ? 0x38bdf8 : 0xfacc15);
      ls.light.intensity = isRead ? 2.2 : 4.2;
    }

    // 1C. Sync 3D Resource Nodes (Glowing when ready, dimmed & shrunk while regenerating)
    const nowMs = Date.now();
    for (const rn of (this.resourceNodeVisuals || [])) {
      rn.group.visible = !!state.started;
      if (!state.started) continue;
      const onCd = (state.nodeCooldowns?.[rn.id] || 0) > nowMs;
      rn.cluster.rotation.y = timeSec * (onCd ? 0.15 : 0.65);
      const targetScale = onCd ? 0.55 : 1.0;
      rn.cluster.scale.setScalar(targetScale);
      rn.coreMat.emissiveIntensity = onCd ? 0.18 : (1.25 + Math.sin(timeSec * 3.0 + rn.x) * 0.32);
      rn.haloMat.opacity = onCd ? 0.10 : 0.52;
      rn.light.intensity = onCd ? 0.35 : 2.8;
    }

    // 2. Sync NPCs (natural fixed post orientation; only turn smoothly to greet while actively talking!)
    const spX = zone.spawn?.x ?? 0;
    const spZ = zone.spawn?.z ?? 0;
    for (const npc of (zone.npcs || [])) {
      const ny = terrainHeight(state.zoneId, npc.x, npc.z);
      const rig = this.getOrCreateRig(this.npcRigs, npc.id, npc.modelKey || npc.id, {
        sig: `${npc.id}_${npc.modelKey || npc.id}`,
        scale: 0.90,
        bodyRgb: [0.24, 0.30, 0.42],
        accentRgb: hexToRgb(npc.color),
        isNpc: true
      });
      if (!Number.isFinite(rig.restYaw)) {
        if (Number.isFinite(npc.yaw)) {
          rig.restYaw = npc.yaw;
        } else {
          const dxS = spX - npc.x;
          const dzS = spZ - npc.z;
          rig.restYaw = Math.hypot(dxS, dzS) > 1.2 ? Math.atan2(dxS, dzS) : 0;
        }
        rig.curYaw = rig.restYaw;
      }
      const isTalking = state.started && state.talkingNpcId === npc.id;
      if (isTalking && !rig.wasTalking) rig.triggerGreet?.();
      rig.wasTalking = isTalking;
      const targetNpcYaw = isTalking ? Math.atan2(p.x - npc.x, p.z - npc.z) : rig.restYaw;
      rig.curYaw = lerpAngle(rig.curYaw, targetNpcYaw, Math.min(1, dt * 7.5));
      rig.group.visible = !!state.started;
      rig.group.position.set(npc.x, ny + (npc.yOffset || 0), npc.z);
      rig.group.rotation.y = rig.curYaw;
      if (state.started) rig.update(dt, 0, 0, 0, timeSec);
    }

    // 3. Sync Remote Multiplayer Players (Modular MU Season 6 Armor, Weapons, Wings/Capes, Mounts & Flight!)
    const activeRemotes = new Set();
    for (const rp of (state.remotePlayers?.values() || [])) {
      activeRemotes.add(rp.id);
      const rCls = CLASS_DATA[rp.classId] || CLASS_DATA.dk;
      const bodyRgb = rp.factionId === 'legion' ? [0.42, 0.14, 0.20] : [0.16, 0.28, 0.48];
      const accentRgb = hexToRgb(rCls.color);
      const rv = rp.vis;
      const rClsId = rp.classId || 'dk';
      const rBase = `base_${rClsId}`;
      const rTier = Math.max(0, Math.min(3, Number(rv?.wt ?? rp.wingsTier) || 0));
      const fallbackWingKey = rTier > 0 ? (WINGS_BY_CLASS_TIER[rTier]?.[rClsId]?.wingKey || WINGS_BY_CLASS_TIER[rTier]?.def?.wingKey || null) : null;
      const rMount = rv?.mt
        ? { mountKey: rv.mt, mountFamily: rv.mt.startsWith('mount_fenrir_') ? 'fenrir' : rv.mt === 'mount_dark_horse' ? 'horse' : 'ride' }
        : getMountVisualForPet(rv?.pt);
      const rVis = rv ? {
        classId: rClsId,
        baseSet: rBase,
        helmSet: rv.h || rBase,
        armorSet: rv.a || rBase,
        pantsSet: Object.prototype.hasOwnProperty.call(rv, 'p') ? (rv.p || rBase) : (rv.a || rBase),
        glovesSet: rv.g || rBase,
        bootsSet: rv.b || rBase,
        helmPlus: rv.hp || 0,
        armorPlus: rv.ap || 0,
        pantsPlus: Object.prototype.hasOwnProperty.call(rv, 'pp') ? (rv.pp || 0) : (rv.ap || 0),
        glovesPlus: rv.gp || 0,
        bootsPlus: rv.bp || 0,
        weaponKey: rv.w || null, weaponKind: rv.wk || 'unarmed', weaponPlus: rv.wp || 0,
        offhandKey: rv.o || null, offhandPlus: rv.op || 0,
        wingKey: rv.wg || fallbackWingKey,
        wingsTier: rTier,
        wingColor: rv.wc || rp.wingColor || null,
        mountKey: rMount.mountKey || null,
        mountFamily: rMount.mountFamily || null
      } : {
        classId: rClsId,
        baseSet: rBase,
        helmSet: rBase, armorSet: rBase, pantsSet: rBase, glovesSet: rBase, bootsSet: rBase,
        helmPlus: 0, armorPlus: 0, pantsPlus: 0, glovesPlus: 0, bootsPlus: 0,
        weaponKey: null, weaponKind: 'unarmed', weaponPlus: 0,
        offhandKey: null, offhandPlus: 0,
        wingKey: fallbackWingKey,
        wingsTier: rTier,
        wingColor: rp.wingColor || null,
        mountKey: null,
        mountFamily: null
      };
      const rSets = [...new Set([rVis.baseSet, rVis.helmSet, rVis.armorSet, rVis.pantsSet, rVis.glovesSet, rVis.bootsSet].filter(Boolean))];
      for (const sId of rSets) this.models.ensureSet(sId);
      if (rVis.weaponKey) this.models.ensureItem(rVis.weaponKey);
      if (rVis.offhandKey) this.models.ensureItem(rVis.offhandKey);
      if (rVis.wingKey) this.models.ensureItem(rVis.wingKey);
      if (rVis.mountKey) this.models.ensureItem(rVis.mountKey);
      const rReady = this.models.has('player_skeleton')
        && rSets.every(sId => this.models.isSetSettled(sId))
        && (!rVis.weaponKey || this.models.isItemSettled(rVis.weaponKey))
        && (!rVis.offhandKey || this.models.isItemSettled(rVis.offhandKey))
        && (!rVis.wingKey || this.models.isItemSettled(rVis.wingKey))
        && (!rVis.mountKey || this.models.isItemSettled(rVis.mountKey));
      const hasWings = !!rVis.wingKey;
      const sig = `${rVis.classId}|${rVis.helmSet}:${rVis.helmPlus}|${rVis.armorSet}:${rVis.armorPlus}|${rVis.pantsSet}:${rVis.pantsPlus}|${rVis.glovesSet}:${rVis.glovesPlus}|${rVis.bootsSet}:${rVis.bootsPlus}|${rVis.weaponKey || ''}:${rVis.weaponPlus}|${rVis.offhandKey || ''}:${rVis.offhandPlus}|${rVis.wingKey || ''}:${rVis.wingsTier}:${rVis.wingColor || ''}|${rVis.mountKey || ''}|r${rReady ? 1 : 0}|e${this._visualAssetEpoch}`;
      let rig = this.remoteRigs.get(rp.id);
      const canBuildRemote = !rig || !rig.isModularHero || rReady;
      if (canBuildRemote && (!rig || rig.sig !== sig)) {
        const rOpts = {
          scale: 1.0,
          bodyRgb,
          accentRgb,
          isPlayer: true,
          weaponType: rCls.weaponType,
          wings: hasWings,
          wingsTier: rVis.wingsTier || 0,
          wingColor: rVis.wingColor ? hexToRgb(rVis.wingColor) : accentRgb
        };
        const nextRig = this.models.instantiateModularHero(rVis, 1.0, rOpts);
        if (nextRig) {
          if (rig) {
            disposeEntityRig(rig);
            this.entityGroup.remove(rig.group);
          }
          rig = nextRig;
          rig.sig = sig;
          this.entityGroup.add(rig.group);
          this.remoteRigs.set(rp.id, rig);
        } else if (!rig) {
          rig = createCharacterRig(rOpts, this.textures);
          rig.group.scale.setScalar(1.0);
          rig.sig = sig;
          this.entityGroup.add(rig.group);
          this.remoteRigs.set(rp.id, rig);
        }
      }
      rig.group.position.set(rp.x, rp.y, rp.z);
      rig.group.rotation.y = rp.yaw;
      rig.setGearDistance?.(this.camera.position.distanceTo(rig.group.position), this.quality);
      if (rig.isModularHero) {
        rig.update(dt, {
          walkPhase: rp.walkPhase || 0,
          isMoving: !!rp.isMoving,
          sprinting: !!rp.sprinting,
          inSafeZone: isMuSafeZone(state.zoneId, rp.x, rp.z),
          hasWings,
          weaponKind: rVis.weaponKind,
          swingAnim: rp.attackAnim || 0,
          attackStyle: rp.attackStyle || 'slash',
          timeSec
        });
      } else {
        rig.update(dt, rp.walkPhase || 0, rp.attackAnim || 0, 0, timeSec);
      }
    }
    for (const [rid, rig] of this.remoteRigs.entries()) {
      if (!activeRemotes.has(rid)) {
        disposeEntityRig(rig);
        this.entityGroup.remove(rig.group);
        this.remoteRigs.delete(rid);
      }
    }

    // 4. Sync Monsters & Raid Bosses (distance culling, LOD + authentic MU Die corpse animation!)
    this.mobLodFrame = (this.mobLodFrame || 0) + 1;
    let targetPos = null;
    let targetScale = 1.4;
    const activeMobs = new Set();
    const deadMobIds = new Set();
    let mobIdx = 0;
    for (const m of state.mobs) {
      if (m.dead) { deadMobIds.add(m.uid); continue; }
      activeMobs.add(m.uid);
      const dx = m.x - p.x, dz = m.z - p.z;
      const d2 = dx * dx + dz * dz;
      const my = terrainHeight(state.zoneId, m.x, m.z);
      if (m.wingKey) this.models.ensureItem(m.wingKey);
      const wingReady = !m.wingKey || this.models.hasItem(m.wingKey);
      const rig = this.getOrCreateRig(this.mobRigs, m.uid, m.modelTpl || m.tplId, {
        sig: `${m.tplId}_${m.flying ? 'f' : ''}_${m.wingKey || ''}_${wingReady ? 1 : 0}_${m.golden ? 'g' : ''}`,
        scale: m.scale,
        shape: m.shape,
        bodyRgb: m.bodyRgb,
        accentRgb: m.accentRgb,
        flying: !!m.flying,
        flyHeight: m.flyHeight || 0,
        wingKey: m.wingKey || null,
        wings: !!(m.wingKey && !m.wingKey.startsWith('cape_')),
        golden: !!m.golden
      });
      rig.group.position.set(m.x, my, m.z);
      rig.group.rotation.y = m.yaw;
      if (rig.goldenHalo) {
        rig.goldenHalo.rotation.z = timeSec * 1.4;
        const pulse = 1 + Math.sin(timeSec * 4.5) * 0.1;
        rig.goldenHalo.scale.set(pulse, pulse, 1);
      }

      const isTarget = state.targetId === m.uid;
      if (d2 > 98 * 98 && !isTarget && !m.golden) {
        rig.group.visible = false;
      } else {
        rig.group.visible = true;
        if (d2 <= 52 * 52 || isTarget || m.golden || ((this.mobLodFrame + mobIdx) & 1) === 0) {
          const stepDt = (d2 > 52 * 52 && !isTarget && !m.golden) ? dt * 2 : dt;
          rig.update(stepDt, m.walkPhase || 0, m.swingAnim || 0, m.hitFlash || 0, timeSec);
        }
      }
      mobIdx++;

      if (isTarget) {
        targetPos = [m.x, my + 0.14, m.z];
        targetScale = 1.45 * m.scale;
      }
    }
    for (const [mid, rig] of this.mobRigs.entries()) {
      if (!activeMobs.has(mid)) {
        this.mobRigs.delete(mid);
        const ddx = rig.group.position.x - p.x;
        const ddz = rig.group.position.z - p.z;
        if (deadMobIds.has(mid) && rig.playDie && (ddx * ddx + ddz * ddz) < 68 * 68) {
          // Keep freshly killed mob playing its authentic MU Die collapse animation!
          rig.group.visible = true;
          rig.playDie();
          rig.setCastShadow?.(false);
          this.dyingMobs.set(`${mid}_${Math.round(timeSec * 1000)}`, {
            rig,
            timer: 1.75,
            baseY: rig.group.position.y
          });
        } else {
          disposeEntityRig(rig);
          this.entityGroup.remove(rig.group);
        }
      }
    }
    // Step dying monster corpses (full MU Die clip + gentle ground sink in final 0.45s)
    for (const [did, dm] of this.dyingMobs.entries()) {
      dm.timer -= dt;
      if (dm.timer <= 0) {
        disposeEntityRig(dm.rig);
        this.entityGroup.remove(dm.rig.group);
        this.dyingMobs.delete(did);
        continue;
      }
      dm.rig.update(dt, 0, 0, 0, timeSec, 'slash', 0, true);
      if (dm.timer < 0.45) {
        const sink = (0.45 - dm.timer) / 0.45;
        dm.rig.group.position.y = dm.baseY - sink * 0.65;
      }
    }

    // Check if target is a remote player
    if (!targetPos && state.targetId && String(state.targetId).startsWith('player:')) {
      const rp = state.remotePlayers?.get(String(state.targetId).slice(7));
      if (rp) { targetPos = [rp.x, rp.y + 0.14, rp.z]; targetScale = 1.55; }
    }
    if (targetPos && state.started) {
      this.targetRing.visible = true;
      const tEnt = state.getTarget?.();
      const isGoldTarget = !!(tEnt && (tEnt.golden || tEnt.rank === 'boss'));
      this.targetOuterMat.color.setHex(isGoldTarget ? 0xfacc15 : 0xff453a);
      this.targetInnerMat.color.setHex(isGoldTarget ? 0xfff3b0 : 0xffa94d);
      const pulse = 0.92 + 0.10 * Math.sin(timeSec * 5.8);
      this.targetRing.position.set(targetPos[0], targetPos[1], targetPos[2]);
      this.targetRing.scale.setScalar(targetScale * pulse);
      this.targetOuterMesh.rotation.y = timeSec * 1.4;
      this.targetInnerMesh.rotation.y = -timeSec * 2.2;
    } else {
      this.targetRing.visible = false;
    }

    // 4B. Live 3D Start Screen Hero Showcase (real MU +13 Armor, Weapon, Shield & Wings right in Lorencia Plaza!)
    if (!state.started) {
      this.showcaseGroup.visible = true;
      const sx = zone.spawn?.x ?? 10;
      const sz = zone.spawn?.z ?? 4;
      const sy = terrainHeight(state.zoneId, sx, sz);
      this.showcaseGroup.position.set(sx, sy, sz);
      const ped = this.showcasePedestal?.userData;
      if (ped) {
        const facCol = this.showcaseFactionId === 'legion' ? 0xef4444 : 0x60a5fa;
        if (ped.sigilUni) {
          ped.sigilUni.uTime.value = timeSec;
          ped.sigilUni.uAccent.value.setHex(facCol);
        }
        ped.backRim.color.setHex(facCol);
      }

      const cid = this.showcaseClassId || 'dk';
      const preset = SHOWCASE_PRESETS[cid] || SHOWCASE_PRESETS.dk;
      const cls = CLASS_DATA[cid] || CLASS_DATA.dk;
      const customVis = this.showcaseCustomVis;
      const sVis = customVis ? {
        ...customVis,
        classId: cid,
        baseSet: customVis.baseSet || preset.baseSet
      } : {
        classId: cid,
        baseSet: preset.baseSet,
        helmSet: preset.set, armorSet: preset.set, pantsSet: preset.set, glovesSet: preset.set, bootsSet: preset.set,
        helmPlus: 13, armorPlus: 13, pantsPlus: 13, glovesPlus: 13, bootsPlus: 13,
        helmRarity: 'epic', armorRarity: 'epic', pantsRarity: 'epic', glovesRarity: 'epic', bootsRarity: 'epic',
        weaponKey: preset.weaponKey, weaponKind: preset.weaponKind, weaponPlus: 13, weaponRarity: 'legendary',
        offhandKey: preset.offhandKey, offhandPlus: 13, offhandRarity: 'epic',
        wingKey: preset.wingKey, wingsTier: 3, wingPlus: 13, wingRarity: 'legendary', wingColor: preset.wingColor
      };

      const neededSets = [...new Set([sVis.baseSet, sVis.helmSet, sVis.armorSet, sVis.pantsSet, sVis.glovesSet, sVis.bootsSet].filter(Boolean))];
      for (const sId of neededSets) this.models.ensureSet(sId);
      if (sVis.weaponKey) this.models.ensureItem(sVis.weaponKey);
      if (sVis.offhandKey) this.models.ensureItem(sVis.offhandKey);
      if (sVis.wingKey) this.models.ensureItem(sVis.wingKey);
      if (sVis.mountKey) this.models.ensureItem(sVis.mountKey);

      const allReady = this.models.has('player_skeleton')
        && neededSets.every(sId => this.models.isSetSettled(sId))
        && (!sVis.weaponKey || this.models.isItemSettled(sVis.weaponKey))
        && (!sVis.offhandKey || this.models.isItemSettled(sVis.offhandKey))
        && (!sVis.wingKey || this.models.isItemSettled(sVis.wingKey))
        && (!sVis.mountKey || this.models.isItemSettled(sVis.mountKey));
      const sKey = `${cid}|${this.showcaseFactionId}|${this.showcaseCustomVisKey || 'preset'}|${sVis.mountKey || ''}|r${allReady ? 1 : 0}|e${this._visualAssetEpoch}`;
      const canBuild = !this.showcaseRig || !this.showcaseRig.isModularHero || allReady;
      const showcaseHasFlyingWings = !!sVis.wingKey;
      if (canBuild && (!this.showcaseRig || this.showcaseRigKey !== sKey)) {
        const sOpts = {
          scale: 1.18,
          bodyRgb: this.showcaseFactionId === 'legion' ? [0.42, 0.14, 0.20] : [0.18, 0.28, 0.48],
          accentRgb: hexToRgb(cls.color),
          isPlayer: true,
          weaponType: cls.weaponType,
          wings: showcaseHasFlyingWings,
          wingsTier: sVis.wingsTier || 0,
          wingColor: hexToRgb(sVis.wingColor || preset.wingColor)
        };
        const modRig = this.models.instantiateModularHero(sVis, 1.18, sOpts);
        if (modRig) {
          if (this.showcaseRig) {
            disposeEntityRig(this.showcaseRig);
            this.showcaseGroup.remove(this.showcaseRig.group);
          }
          this.showcaseRig = modRig;
          this.showcaseRigKey = sKey;
          this.showcaseGroup.add(this.showcaseRig.group);
        } else if (!this.showcaseRig) {
          this.showcaseRig = createCharacterRig(sOpts, this.textures);
          this.showcaseRig.group.scale.setScalar(1.18);
          this.showcaseRigKey = sKey;
          this.showcaseGroup.add(this.showcaseRig.group);
        }
      }
      if (this.showcaseRig) {
        this.showcaseRig.group.rotation.y = Math.sin(timeSec * 0.42) * 0.35 + 0.12;
        if (this.showcaseRig.isModularHero) {
          this.showcaseRig.update(dt, {
            walkPhase: 0,
            isMoving: false,
            sprinting: false,
            inSafeZone: false,
            hasWings: showcaseHasFlyingWings,
            weaponKind: sVis.weaponKind || 'unarmed',
            swingAnim: 0,
            attackStyle: 'slash',
            attackSeq: 0,
            hitFlash: 0,
            dead: false,
            timeSec
          });
        } else {
          this.showcaseRig.update(dt, 0, 0, 0, timeSec);
        }
      }
    } else {
      this.showcaseGroup.visible = false;
    }

    // 5. Local Player Hero (Live Modular 5-Slot MU Armor + Weapon + Shield + Animated Wings + Mounts + Transmog + 82-Action State Machine!)
    const localVis = state.started ? getEquipmentVisuals(state.equipment, state.classId, state.transmog) : null;
    const groundUni = this.muWorld?.activeTerrainUni;
    if (groundUni?.uContact) {
      // Honor DL & RF cape flight (all wingKey items fly outside safe zone unless riding a ground mount!)
      const flying = !!(localVis?.wingKey && !localVis?.mountKey && !p.inSafeZone);
      groundUni.uContact.value = localVis && camMode !== 0 && !flying ? 1 : 0;
    }
    if (localVis) {
      // Pre-warm equipped modular set & weapon/wing/mount GLBs even in 1st-person so [V] camera switch is instant!
      this.models.ensureSet(localVis.baseSet);
      this.models.ensureSet(localVis.helmSet);
      this.models.ensureSet(localVis.armorSet);
      this.models.ensureSet(localVis.pantsSet);
      this.models.ensureSet(localVis.glovesSet);
      this.models.ensureSet(localVis.bootsSet);
      if (localVis.weaponKey) this.models.ensureItem(localVis.weaponKey);
      if (localVis.offhandKey) this.models.ensureItem(localVis.offhandKey);
      if (localVis.wingKey) this.models.ensureItem(localVis.wingKey);
      if (localVis.mountKey) this.models.ensureItem(localVis.mountKey);
    }

    if (p.thirdPerson && state.started && localVis) {
      const allPiecesReady = this.models.has('player_skeleton')
        && this.models.isSetSettled(localVis.baseSet)
        && this.models.isSetSettled(localVis.helmSet)
        && this.models.isSetSettled(localVis.armorSet)
        && this.models.isSetSettled(localVis.pantsSet)
        && this.models.isSetSettled(localVis.glovesSet)
        && this.models.isSetSettled(localVis.bootsSet)
        && (!localVis.weaponKey || this.models.isItemSettled(localVis.weaponKey))
        && (!localVis.offhandKey || this.models.isItemSettled(localVis.offhandKey))
        && (!localVis.wingKey || this.models.isItemSettled(localVis.wingKey))
        && (!localVis.mountKey || this.models.isItemSettled(localVis.mountKey));
      const pKey = `${localVis.classId}|${localVis.helmSet}:${localVis.helmPlus}:${localVis.helmRarity}|${localVis.armorSet}:${localVis.armorPlus}:${localVis.armorRarity}|${localVis.pantsSet}:${localVis.pantsPlus}:${localVis.pantsRarity}|${localVis.glovesSet}:${localVis.glovesPlus}:${localVis.glovesRarity}|${localVis.bootsSet}:${localVis.bootsPlus}:${localVis.bootsRarity}|${localVis.weaponKey || ''}:${localVis.weaponKind}:${localVis.weaponPlus}:${localVis.weaponRarity}|${localVis.offhandKey || ''}:${localVis.offhandPlus}:${localVis.offhandRarity}|${localVis.wingKey || ''}:${localVis.wingPlus}:${localVis.wingRarity}:${localVis.wingColor || ''}|${localVis.mountKey || ''}|r${allPiecesReady ? 1 : 0}|e${this._visualAssetEpoch}`;
      const canRebuild = !this.playerRig || !this.playerRig.isModularHero || allPiecesReady;
      if (canRebuild && (!this.playerRig || this.playerRigKey !== pKey)) {
        const pOpts = {
          scale: 1.0,
          bodyRgb: [0.18, 0.26, 0.40],
          accentRgb: hexToRgb(state.classData.color),
          isPlayer: true,
          weaponType: state.classData.weaponType,
          wings: !!localVis.wingKey,
          wingsTier: localVis.wingsTier || 0,
          wingColor: localVis.wingColor ? hexToRgb(localVis.wingColor) : [1, 0.82, 0.3]
        };
        const modRig = this.models.instantiateModularHero(localVis, 1.0, pOpts);
        if (modRig) {
          if (this.playerRig) {
            disposeEntityRig(this.playerRig);
            this.entityGroup.remove(this.playerRig.group);
          }
          this.playerRig = modRig;
          this.playerRigKey = pKey;
          this.entityGroup.add(this.playerRig.group);
        } else if (!this.playerRig) {
          this.playerRig = createCharacterRig(pOpts, this.textures);
          this.playerRig.group.scale.setScalar(1.0);
          this.playerRigKey = pKey;
          this.entityGroup.add(this.playerRig.group);
        }
      }
      this.playerRig.group.visible = true;
      this.playerRig.group.position.set(p.x, p.y, p.z);
      this.playerRig.group.rotation.y = Number.isFinite(p.facingYaw) ? p.facingYaw : p.yaw;
      if (this.playerRig.isModularHero) {
        this.playerRig.update(dt, {
          walkPhase: p.walkPhase || 0,
          isMoving: !!p.isMoving,
          sprinting: !!p.sprinting,
          inSafeZone: !!p.inSafeZone,
          hasWings: !!localVis.wingKey,
          weaponKind: localVis.weaponKind,
          swingAnim: p.attackAnim || 0,
          attackStyle: p.attackStyle || 'slash',
          attackColor: p.attackColor || '#ff944d',
          attackSeq: p.attackSeq || 0,
          hitFlash: p.hitFlash || 0,
          dead: p.hp <= 0,
          timeSec
        });
      } else {
        this.playerRig.update(dt, p.walkPhase || 0, p.attackAnim || 0, p.hitFlash || 0, timeSec, p.attackStyle || 'slash', p.attackSeq || 0);
      }
    } else if (this.playerRig) {
      this.playerRig.group.visible = false;
    }

    // 5b. Live 3D AI Companion during Solo Abyss 1..11 runs (Punto 11)
    const abRun = state.started && state.abyssRun?.active ? state.abyssRun : null;
    if (abRun) {
      const compModelKey = abRun.companionModelKey || 'npc_elf';
      const compSig = `${compModelKey}|${abRun.role || 'healer'}|${this.models.has(compModelKey) ? 1 : 0}`;
      if (!this.models.has(compModelKey)) this.models.ensureModel(compModelKey);
      if (!this.abyssCompanionRig || this.abyssCompanionKey !== compSig) {
        if (this.abyssCompanionRig) {
          disposeEntityRig(this.abyssCompanionRig);
          this.entityGroup.remove(this.abyssCompanionRig.group);
          this.abyssCompanionRig = null;
        }
        const cRig = this.models.has(compModelKey)
          ? this.models.instantiate(compModelKey, 0.94, { isNpc: true })
          : createCharacterRig({ scale: 0.94, bodyRgb: [0.2, 0.35, 0.5], accentRgb: hexToRgb(abRun.companionColor || '#4ade80') }, this.textures);
        if (cRig) {
          this.abyssCompanionRig = cRig;
          this.abyssCompanionKey = compSig;
          this.entityGroup.add(cRig.group);
        }
      }
      if (this.abyssCompanionRig) {
        const yaw = Number.isFinite(p.facingYaw) ? p.facingYaw : p.yaw;
        const sideAng = yaw + Math.PI * 0.62;
        const cx = p.x + Math.sin(sideAng) * 2.15;
        const cz = p.z + Math.cos(sideAng) * 2.15;
        const cy = terrainHeight(state.zoneId, cx, cz);
        const grp = this.abyssCompanionRig.group;
        grp.visible = true;
        grp.position.set(cx, cy, cz);
        grp.rotation.y = yaw;
        this.abyssCompanionRig.update(dt, p.isMoving ? (p.walkPhase || 0) : 0, 0, 0, timeSec);
      }
    } else if (this.abyssCompanionRig) {
      this.abyssCompanionRig.group.visible = false;
    }

    const showFp = !p.thirdPerson && state.started;
    this.viewPass.enabled = showFp;
    if (showFp) this.updateViewmodel(state, timeSec, dt);

    // 6. Dynamic Shadow Budget, Unclamped Performance Governor, Dynamic VFX & Cinematic Grading Pulses
    this.updateShadowBudget(p, timeSec);
    this.updatePerformanceGovernor(rawWallDt, state);
    this.syncDynamicVfx(state, timeSec, dt);

    if (this.gradePass?.uniforms) {
      const gu = this.gradePass.uniforms;
      gu.uTime.value = timeSec;
      const hpRatio = state.started ? (p.hp / Math.max(1, p.maxHp)) : 1.0;
      gu.uLowHp.value = hpRatio < 0.28 ? Math.min(1.0, (0.28 - hpRatio) / 0.24) : 0.0;
      const procOn = state.started && p.activeProc && p.activeProc.remain > 0;
      const targetGold = procOn ? 0.55 : 0.0;
      this._goldFlashEnv += (targetGold - this._goldFlashEnv) * Math.min(1, dt * 6);
      gu.uGoldFlash.value = this._goldFlashEnv;
      gu.uVignette.value = state.started ? 0.26 : 0.34;
    }

    if (this._contextLost) return;

    // 7. Render Frame (accumulate real full-frame draw calls & triangles for [F3] telemetry!)
    this.threeRenderer.info.autoReset = false;
    this.threeRenderer.info.reset();
    if (this.quality === 'ultra') {
      this.composer.render();
    } else {
      this.threeRenderer.clear();
      this.threeRenderer.render(this.scene, this.camera);
      if (showFp) {
        this.threeRenderer.clearDepth();
        this.threeRenderer.render(this.viewScene, this.viewCamera);
      }
    }
  }

  syncDynamicVfx(state, timeSec, dt = 0.016) {
    // Capture Point War Altars & Swallowtail Faction Banners (Valle de Loren)
    for (const cp of (state.capturePoints || [])) {
      let cv = this.captureVisuals.get(cp.id);
      if (!cv) {
        const grp = new THREE.Group();
        const cy = terrainHeight(state.zoneId, cp.x, cp.z);
        grp.position.set(cp.x, cy, cp.z);
        const rMat = new THREE.MeshStandardMaterial({ color: 0xffd24d, emissive: 0xffd24d, emissiveIntensity: 1.4 });
        const pedMat = this.makeMat('darkstone', 0x6f686a, { repeat: [2, 1], roughness: 0.72 });
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xe2b646, metalness: 0.88, roughness: 0.24 });

        const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 0.65, 8), pedMat);
        ped.position.y = 0.32;
        const ring = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.16, 10, 48), rMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.18;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 8.2, 10), goldMat);
        pole.position.y = 4.3;
        const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), rMat);
        finial.position.y = 8.55;

        const flagMat = new THREE.MeshStandardMaterial({
          color: 0xffd24d,
          map: this.heraldicBannerTex,
          emissive: new THREE.Color(0xffd24d),
          emissiveIntensity: 0.38,
          roughness: 0.55,
          side: THREE.DoubleSide
        });
        const flag = new THREE.Mesh(createSwallowtailBannerGeo(1.85, 3.1), flagMat);
        flag.rotation.z = Math.PI / 2;
        flag.position.set(0.15, 7.25, 0);
        grp.add(ped, ring, pole, finial, flag);
        markSubtreeZoneOwned(grp);
        this.vfxGroup.add(grp);
        cv = { grp, rMat, flagMat, flag };
        this.captureVisuals.set(cp.id, cv);
      }
      const hex = cp.owner === 'ally' ? 0x38bdf8 : cp.owner === 'enemy' ? 0xef4444 : 0xfacc15;
      cv.rMat.color.setHex(hex);
      cv.rMat.emissive.setHex(hex);
      cv.flagMat.color.setHex(hex);
      cv.flagMat.emissive.setHex(hex);
      cv.flag.rotation.y = Math.sin(timeSec * 3.0) * 0.22;
    }

    // Authentic MU Online 3D Dropped Items, Jewels & Box of Kundun!
    const activeDrops = new Set();
    for (const d of state.drops) {
      const dropId = d.uid || d.id;
      if (!dropId) continue;
      activeDrops.add(dropId);

      let dv = this.dropVisuals.get(dropId);
      if (dv?.pending && dv.epoch !== this._visualAssetEpoch) {
        dv.epoch = this._visualAssetEpoch;
        const loaded = createItemDisplay(this.models, dv.pending, 0.72);
        if (loaded) {
          dv.grp.remove(dv.gem);
          disposeZoneObjectTree(dv.gem);
          dv.prop = loaded;
          dv.gem = loaded.group;
          dv.grp.add(dv.gem);
          dv.pending = null;
        }
      }
      if (!dv) {
        const col = new THREE.Color(d.color || '#facc15');
        const grp = new THREE.Group();
        const dy = terrainHeight(state.zoneId, d.x, d.z);
        grp.position.set(d.x, dy, d.z);

        const spec = itemDisplaySpec(d, state.classId);
        const size = d.kind === 'box' ? 0.82 : d.kind === 'item' ? 0.72 : 0.48;
        const prop = createItemDisplay(this.models, spec, size);

        let gem;
        if (prop) {
          gem = prop.group;
        } else {
          gem = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.32, 0),
            new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.5, roughness: 0.16, metalness: 0.55 })
          );
          gem.userData.zoneOwned = true;
        }

        const ringR = d.kind === 'box' ? [0.42, 0.62] : [0.32, 0.48];
        const ringGeo = new THREE.RingGeometry(ringR[0], ringR[1], 24);
        ringGeo.rotateX(-Math.PI / 2);
        const ring = new THREE.Mesh(
          ringGeo,
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: d.kind === 'box' ? 0.88 : 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
        );
        ring.userData.zoneOwned = true;
        ring.position.y = 0.06;

        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: this.particleSprite, color: col, transparent: true, opacity: d.kind === 'box' ? 0.72 : 0.54, blending: THREE.AdditiveBlending, depthWrite: false })
        );
        halo.userData.zoneOwned = true;
        halo.position.y = 0.48;
        const haloSz = d.kind === 'box' ? 1.55 : 1.18;
        halo.scale.set(haloSz, haloSz, 1);

        // Shimmering vertical Diablo / MU Season 6 Loot Sky-Beam on Box of Kundun, Jewels & Rare+ Equipment!
        let beamUni = null;
        const showBeam = d.kind === 'box' || d.kind === 'jewel' || (d.kind === 'item' && d.item && d.item.rarity !== 'common');
        if (showBeam) {
          const beamH = d.kind === 'box' ? 7.4 : d.kind === 'jewel' ? 5.6 : (d.item?.rarity === 'legendary' || d.item?.rarity === 'epic') ? 6.4 : 4.2;
          const beamR = d.kind === 'box' ? 0.34 : 0.24;
          beamUni = { uTime: { value: timeSec }, uColor: { value: col.clone() } };
          const beamMat = new THREE.ShaderMaterial({
            vertexShader: LAVA_VS,
            fragmentShader: LOOT_BEAM_FS,
            uniforms: beamUni,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide
          });
          const beam = new THREE.Mesh(new THREE.CylinderGeometry(beamR * 0.45, beamR, beamH, 12, 1, true), beamMat);
          beam.userData.zoneOwned = true;
          beam.position.y = beamH * 0.5 + 0.08;
          grp.add(beam);
        }

        grp.add(gem, ring, halo);
        this.vfxGroup.add(grp);
        dv = { grp, prop, gem, ring, beamUni, pending: prop ? null : spec, epoch: this._visualAssetEpoch };
        this.dropVisuals.set(dropId, dv);
      }
      dv.grp.position.set(d.x, terrainHeight(state.zoneId, d.x, d.z), d.z);
      dv.gem.position.y = 0.44 + Math.sin(timeSec * 3.6 + d.x) * 0.10;
      dv.gem.rotation.y = timeSec * 1.1;
      dv.prop?.update(timeSec);
      if (dv.ring) dv.ring.rotation.z = timeSec * 1.4;
      if (dv.beamUni) dv.beamUni.uTime.value = timeSec;
    }
    for (const [id, dv] of this.dropVisuals.entries()) {
      if (!activeDrops.has(id)) {
        dv.prop?.dispose?.();
        disposeZoneObjectTree(dv.grp);
        this.vfxGroup.remove(dv.grp);
        this.dropVisuals.delete(id);
      }
    }

    // High-Legibility 3-Camera Boss Telegraphs (ground ring + fill disc + 2.4m vertical warning wall drawn above allied VFX)
    for (const m of this.telegraphPool) m.grp.visible = false;
    state.telegraphs.forEach((tg, i) => {
      let item = this.telegraphPool[i];
      if (!item) {
        const grp = new THREE.Group();
        const rGeo = new THREE.RingGeometry(0.86, 1.0, 48); rGeo.rotateX(-Math.PI / 2);
        const dGeo = new THREE.CircleGeometry(1.0, 40);    dGeo.rotateX(-Math.PI / 2);
        const wGeo = new THREE.CylinderGeometry(1.0, 1.0, 2.4, 36, 1, true);
        const tGeo = new THREE.RingGeometry(0.95, 1.0, 36); tGeo.rotateX(-Math.PI / 2);

        const rMat = new THREE.MeshBasicMaterial({ color: 0xff5511, transparent: true, opacity: 0.96, side: THREE.DoubleSide, depthWrite: false });
        const dMat = new THREE.MeshBasicMaterial({ color: 0xff5511, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
        const wMat = new THREE.MeshBasicMaterial({ color: 0xff5511, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
        const tMat = new THREE.MeshBasicMaterial({ color: 0xffdd55, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });

        const ring = new THREE.Mesh(rGeo, rMat);
        const disc = new THREE.Mesh(dGeo, dMat);
        const wall = new THREE.Mesh(wGeo, wMat);
        const topRim = new THREE.Mesh(tGeo, tMat);
        ring.renderOrder = 50;
        disc.renderOrder = 49;
        wall.renderOrder = 51;
        topRim.renderOrder = 52;
        disc.position.y = -0.02;
        wall.position.y = 1.2;
        topRim.position.y = 2.38;

        grp.add(ring, disc, wall, topRim);
        markSubtreeZoneOwned(grp);
        this.vfxGroup.add(grp);
        item = { grp, ring, disc, wall, topRim, rMat, dMat, wMat, tMat };
        this.telegraphPool[i] = item;
      }
      item.grp.visible = true;
      const ty = terrainHeight(state.zoneId, tg.x, tg.z) + 0.18;
      const pct = Math.min(1, tg.elapsed / Math.max(0.05, tg.duration));
      const pulse = 0.78 + 0.22 * Math.sin(timeSec * (8 + pct * 10));
      item.grp.position.set(tg.x, ty, tg.z);
      item.ring.scale.setScalar(tg.radius);
      item.disc.scale.setScalar(Math.max(0.08, tg.radius * pct));
      item.wall.scale.set(tg.radius, 0.7 + pct * 0.45, tg.radius);
      item.topRim.scale.setScalar(tg.radius);
      const rgb = (Array.isArray(tg.rgb) && tg.rgb.length >= 3 && tg.rgb[0] <= 1.05 && tg.rgb[1] <= 1.05 && tg.rgb[2] <= 1.05)
        ? tg.rgb
        : hexToRgb(tg.color || '#ef4444');
      item.rMat.color.setRGB(rgb[0] * 1.45, rgb[1] * 1.45, rgb[2] * 1.45);
      item.dMat.color.setRGB(rgb[0], rgb[1], rgb[2]);
      item.dMat.opacity = 0.24 + pct * 0.28;
      item.wMat.color.setRGB(rgb[0] * 1.25, rgb[1] * 1.05, rgb[2] * 1.05);
      item.wMat.opacity = (0.16 + pct * 0.22) * pulse;
      item.tMat.opacity = (0.55 + pct * 0.40) * pulse;
    });

    // Crywolf Cooperative Defense: 2 Wolf Altar 3D Beacons in Fortaleza de Crywolf
    for (const a of this.crywolfAltarPool) a.grp.visible = false;
    const cw = state.crywolfEvent;
    const cwZoneId = cw?.zoneId || 'crywolf';
    if (state.zoneId === cwZoneId && cw?.active && Array.isArray(cw.altars)) {
      cw.altars.forEach((altar, i) => {
        let vis = this.crywolfAltarPool[i];
        if (!vis) {
          const grp = new THREE.Group();
          const baseGeo = new THREE.CylinderGeometry(1.15, 1.45, 0.65, 8);
          const baseMat = new THREE.MeshStandardMaterial({ color: 0x3b3346, roughness: 0.7, metalness: 0.35 });
          const base = new THREE.Mesh(baseGeo, baseMat);
          base.position.y = 0.32;
          const beamGeo = new THREE.CylinderGeometry(0.42, 0.72, 6.2, 16, 1, true);
          const beamMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
          const beam = new THREE.Mesh(beamGeo, beamMat);
          beam.position.y = 3.2;
          const ringGeo = new THREE.RingGeometry(2.6, 3.1, 32); ringGeo.rotateX(-Math.PI / 2);
          const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.position.y = 0.12;
          grp.add(base, beam, ring);
          markSubtreeZoneOwned(grp);
          this.vfxGroup.add(grp);
          vis = { grp, beam, beamMat, ring, ringMat };
          this.crywolfAltarPool[i] = vis;
        }
        vis.grp.visible = true;
        const ay = terrainHeight(cwZoneId, altar.x, altar.z);
        vis.grp.position.set(altar.x, ay, altar.z);
        const hpRatio = altar.maxHp > 0 ? Math.max(0, altar.hp / altar.maxHp) : 0;
        vis.beam.visible = hpRatio > 0;
        vis.beam.scale.set(1, Math.max(0.25, hpRatio), 1);
        vis.beamMat.color.setHex(hpRatio > 0.45 ? 0x38bdf8 : hpRatio > 0 ? 0xf97316 : 0xef4444);
        vis.ringMat.color.setHex(hpRatio > 0.45 ? 0xfacc15 : hpRatio > 0 ? 0xf97316 : 0x52525b);
        vis.ring.rotation.z = timeSec * 0.7;
      });
    }

    // 7. Chaos Castle 3D Collapsing Void Ring (Dedicated Chaos Castle Map)
    const ccEv = state.chaosCastleEvent;
    const ccZoneId = ccEv?.zoneId || 'chaoscastle';
    const showCcRing = state.zoneId === ccZoneId && ccEv && ccEv.active;
    if (showCcRing) {
      if (!this.chaosCastleRing) {
        const grp = new THREE.Group();
        const ringGeo = new THREE.RingGeometry(0.965, 1.035, 64);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xc084fc, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        const wallGeo = new THREE.CylinderGeometry(1.0, 1.0, 4.2, 48, 1, true);
        const wallMat = new THREE.MeshBasicMaterial({
          color: 0xa855f7, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending
        });
        const wall = new THREE.Mesh(wallGeo, wallMat);
        wall.position.y = 2.1;
        grp.add(ring, wall);
        markSubtreeZoneOwned(grp);
        this.vfxGroup.add(grp);
        this.chaosCastleRing = { grp, ringMat, wallMat };
      }
      const cx = Number.isFinite(ccEv.cx) ? ccEv.cx : 0;
      const cz = Number.isFinite(ccEv.cz) ? ccEv.cz : 0;
      const safeR = Math.max(4, Number(ccEv.safeRadius) || 28);
      const cy = terrainHeight(ccZoneId, cx, cz) + 0.16;
      const phaseCol = ccEv.phase >= 3 ? 0xf43f5e : ccEv.phase === 2 ? 0xf472b6 : 0xc084fc;
      this.chaosCastleRing.grp.visible = true;
      this.chaosCastleRing.grp.position.set(cx, cy, cz);
      this.chaosCastleRing.grp.scale.set(safeR, 1, safeR);
      this.chaosCastleRing.ringMat.color.setHex(phaseCol);
      this.chaosCastleRing.wallMat.color.setHex(phaseCol);
      this.chaosCastleRing.wallMat.opacity = 0.16 + Math.sin(timeSec * 4.2) * 0.07;
    } else if (this.chaosCastleRing) {
      this.chaosCastleRing.grp.visible = false;
    }

    // Authentic OpenMU Season 6 Skill Effects (Evil Spirit, Twisting Slash, Death Stab, Ice Storm, Meteorite, Multi-Shot, etc.)
    if (this.muSkillVfx) {
      this.muSkillVfx.sync(state.vfx, timeSec, dt, {
        reducedFlash: this.reducedFlash,
        focusPos: state.player,
        quality: this.quality
      });
    }
  }
}
