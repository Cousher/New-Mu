import { createLorenciaQuarter, plazaSurface, registerTavernBatch } from './lorenciaQuarter.js';
import { terrainOcclusion, useFarMesh, shadowWindow } from './regionLighting.js';
// Authentic 1:1 MU Online Season 6 WebGL2 World Renderer
// - 1-draw-call WebGL2 sampler2DArray splatmap terrain (EncTerrain*.map + TerrainHeight.OZB + TerrainLight.jpg)
// - GPU-Instanced World Objects (Object1/3/4/12/25/31/38/*.glb) with exact MU AngleMatrix rotation & TerrainLight tinting
// - GPU vertex-shader wind sway on trees/foliage & real MU TerrainLight/Walkability Minimap generator
import { THREE, GLTFLoader } from '../../vendor/three-engine.js';
import { fadeAdditiveFog, getMuFxTextures } from './muDetailMaps.js';
import { classifyWorldSurface, refineWorldMesh, applyWorldStyleDMaterial } from './worldGeometry.js';
import {
  MU_BASE_TILE_SCALE,
  MU_TILE_SCALE,
  MU_HEIGHT_SCALE,
  MU_TW_SAFEZONE,
  MU_TW_NOMOVE,
  MU_TW_NOGROUND,
  MU_TW_WATER,
  loadMuTerrain,
  worldToMuTile
} from './muMapData.js';

// Authentic MU Season 6 removable interior roof slab object types:
// - Lorencia: HouseWall05 (125) & HouseWall06 (126) -> Lorencia Bar & NW House
// - Devias:   Object82 (81), Object83 (82), Object99 (98), Object100 (99) -> Inn, Church, Houses & Castles
// - Loren:    Object30 (29) -> Castle Throne Room roof
const INTERIOR_ROOF_TYPES = {
  lorencia:  new Set([125, 126]),
  devias:    new Set([81, 82, 98, 99]),
  loren_pvp: new Set([29])
};

const TERRAIN_VS = `
precision highp float;
precision highp sampler2DArray;

in vec2 aLayers;
in float aAlpha;
in vec4 aLight;

out vec2 vUv;
out vec3 vNormalW;
out vec3 vWorldPos;
out vec2 vLayers;
out float vAlpha;
out vec3 vLight;
out float vCavity;
out float vFogDepth;

void main() {
  vUv = uv;
  vLayers = aLayers;
  vAlpha = aAlpha;
  vLight = aLight.rgb;
  vCavity = aLight.a;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vec4 mvPos = viewMatrix * wp;
  vFogDepth = -mvPos.z;
  gl_Position = projectionMatrix * mvPos;
}
`;

const TERRAIN_FS = `
precision highp float;
precision highp sampler2DArray;

layout(location = 0) out highp vec4 pc_fragColor;
#define gl_FragColor pc_fragColor

uniform sampler2DArray uTileArray;
uniform float uTileScales[16];
uniform int uTileCount;
uniform int uWaterLayer;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyHorizon;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uAmbientLift;
uniform vec3 uHeroPos;
uniform vec3 uSpellPos;
uniform vec3 uSpellCol;
uniform vec3 uForgePos;
uniform vec3 uForgeCol;
uniform float uZoneSpec;
uniform float uStyleD;
uniform float uDetailQuality;
uniform float uContact;

in vec2 vUv;
in vec3 vNormalW;
in vec3 vWorldPos;
in vec2 vLayers;
in float vAlpha;
in vec3 vLight;
in float vCavity;
in float vFogDepth;

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

float luma(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.5);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

#ifdef TARKAN_SAND
float sandWeight(int tile) {
  return (tile == 0 || tile == 5 || tile == 7 || tile == 10) ? 1.0 : 0.0;
}
#endif

// Compute crisp 3D relief normal perturbation directly from MU tile luminance gradients!
vec2 sampleReliefGrad(vec2 uv, float layerIdx, float eps) {
  float hL = luma(texture(uTileArray, vec3(uv - vec2(eps, 0.0), layerIdx)).rgb);
  float hR = luma(texture(uTileArray, vec3(uv + vec2(eps, 0.0), layerIdx)).rgb);
  float hD = luma(texture(uTileArray, vec3(uv - vec2(0.0, eps), layerIdx)).rgb);
  float hU = luma(texture(uTileArray, vec3(uv + vec2(0.0, eps), layerIdx)).rgb);
  return vec2(hL - hR, hD - hU);
}

void main() {
  int l1 = int(floor(vLayers.x + 0.5));
  int l2 = int(floor(vLayers.y + 0.5));
  bool valid1 = l1 >= 0 && l1 < uTileCount;
  bool valid2 = vLayers.y >= -0.5 && l2 >= 0 && l2 < uTileCount;

  int i1 = valid1 ? l1 : 0;
  int i2 = valid2 ? l2 : 0;

  vec2 uv1 = vUv * uTileScales[i1];
  vec2 uv2 = vUv * uTileScales[i2];

  // Classic MU animated water scrolling + gentle dual-ripple distortion
  vec2 waterDrift = vec2(uTime * 0.028, sin(uTime * 0.85 + vWorldPos.x * 0.35) * 0.016 + uTime * 0.016);
  if (i1 == uWaterLayer) uv1 += waterDrift;
  if (i2 == uWaterLayer) uv2 += waterDrift;

  vec3 s1 = valid1 ? texture(uTileArray, vec3(uv1, float(i1))).rgb : vec3(0.10);
  vec3 c1 = srgbToLinear(s1);
  vec2 grad = valid1 ? sampleReliefGrad(uv1, float(i1), 0.0055) : vec2(0.0);

  vec3 col = c1;
  float mixA = clamp(vAlpha, 0.0, 1.0);
  if (valid2) {
    vec3 s2 = texture(uTileArray, vec3(uv2, float(i2))).rgb;
    vec3 c2 = srgbToLinear(s2);
    vec2 g2 = sampleReliefGrad(uv2, float(i2), 0.0055);
    col = mix(c1, c2, mixA);
    grad = mix(grad, g2, mixA);
  }

  // Up-close procedural stone/moss micro-grain to eliminate bilinear blur on 2003 tiles
  float distFade = 1.0 - smoothstep(14.0, 58.0, vFogDepth);
  float grain = (vnoise(vWorldPos.xz * 2.85) * 0.65 + vnoise(vWorldPos.xz * 8.2) * 0.35) - 0.5;
  col *= (1.0 + grain * 0.16 * distFade);

  // Plan Gráfico D: world-space macro tonal variation + near cobblestone/soil detail layer (auto-trimmed in Low)
  float nearDetail = (1.0 - smoothstep(4.5, 28.0, vFogDepth)) * uDetailQuality * uStyleD;
  if (uStyleD > 0.5) {
    float macroA = vnoise(vWorldPos.xz * 0.055);
    float macroB = vnoise(vWorldPos.xz * 0.145 + vec2(17.3, 9.1));
    float macro = (macroA * 0.62 + macroB * 0.38) - 0.5;
    // Subtle Skyrim-like dry/damp earth shift breaking repeating tiles
    vec3 macroTint = mix(vec3(0.93, 0.95, 0.99), vec3(1.06, 1.01, 0.93), clamp(macro + 0.5, 0.0, 1.0));
    col *= mix(vec3(1.0), macroTint, 0.42);
    if (nearDetail > 0.01) {
      float fineA = vnoise(vWorldPos.xz * 14.5);
      float fineB = vnoise(vWorldPos.xz * 29.0 + vec2(4.2, 8.7));
      float micro = (fineA * 0.6 + fineB * 0.4) - 0.5;
      col *= (1.0 + micro * 0.14 * nearDetail);
      // Reinforce relief gradient at close camera distance so grazing light catches stone edges
      grad *= (1.0 + 0.48 * nearDetail);
    }
  }

  ${plazaSurface}
  #ifdef TARKAN_SAND
    // Static world-space ripples across tile boundaries. Filter out subpixel
    // ridges in steep views and leave the roads, rubble and rock untouched.
    float sand = mix(valid1 ? sandWeight(i1) : 0.0, sandWeight(i2), valid2 ? mixA : 0.0);
    vec2 wind = normalize(vec2(4.0, 1.0));
    float drift = vnoise(vWorldPos.xz * 0.18);
    float ridge = dot(vWorldPos.xz, wind) * 13.0 + drift * 9.0;
    float relief = (1.0 - smoothstep(0.8, 2.9, fwidth(ridge))) * distFade * sand;
    float ripple = sin(ridge) * relief;
    grad += vec2(wind.x, -wind.y) * ripple * 0.052;
    col *= mix(vec3(1.0), vec3(1.04, 0.90, 0.74) * (0.90 + drift * 0.21), sand);
    col *= 1.0 + ripple * 0.045;
  #endif

  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(uSunDir);
  vec3 sunLin = srgbToLinear(uSunColor);
  vec3 horLin = srgbToLinear(uSkyHorizon);

  bool isWater = (valid1 && i1 == uWaterLayer && (!valid2 || mixA < 0.62)) ||
                 (valid2 && i2 == uWaterLayer && mixA > 0.38);

  if (isWater) {
    // Dual-layer animated reflective Fresnel water with sunlit caustic sparkles!
    float w1 = sin(vWorldPos.x * 1.45 + uTime * 2.3 + cos(vWorldPos.z * 1.15 - uTime * 1.6));
    float w2 = cos(vWorldPos.z * 1.95 - uTime * 2.8 + sin(vWorldPos.x * 1.35 + uTime * 1.9));
    N = normalize(vec3(w1 * 0.12, 1.0, w2 * 0.12));
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 72.0) * 1.35;
    float caustic = pow(max(0.0, sin(vWorldPos.x * 3.1 + uTime * 2.1) * cos(vWorldPos.z * 2.9 - uTime * 1.9)), 3.0);
    vec3 deepWater = col * vec3(0.55, 0.88, 1.12) + vec3(0.02, 0.09, 0.14);
    vec3 skyRefl = mix(horLin * 0.85, sunLin * 0.95, 0.25 + 0.45 * max(dot(reflect(-V, N), L), 0.0));
    col = mix(deepWater, skyRefl, clamp(0.18 + fresnel * 0.68, 0.0, 0.86));
    col += sunLin * (spec + caustic * 0.16);
  } else {
    // Perturb terrain normal with Sobel relief gradient (fades smoothly at distance to stay clean)
    float bumpStr = mix(1.65, 2.25, uStyleD) * (0.35 + 0.65 * distFade);
    N = normalize(vec3(N.x + grad.x * bumpStr, N.y, N.z - grad.y * bumpStr));
  }

  // Authentic MU TerrainLight (baked torches + tree shadows) + half-Lambert relief sun + cool shadow bounce
  vec3 bakedLin = srgbToLinear(clamp(vLight, 0.0, 1.0));
  float ndl = max(dot(N, L), 0.0);
  float wrapNdl = clamp(dot(N, L) * 0.65 + 0.35, 0.0, 1.0);
  vec3 coolBounce = mix(vec3(0.16, 0.19, 0.27), vec3(0.13, 0.18, 0.29), uStyleD);
  vec3 shadowFill = mix(coolBounce, horLin * 0.45, 0.45);
  vec3 sunTerm = sunLin * (ndl * mix(0.62, 0.78, uStyleD) + wrapNdl * mix(0.22, 0.16, uStyleD)) + shadowFill * mix(0.38, 0.42, uStyleD);
  vec3 lightMod = mix(vec3(uAmbientLift), bakedLin * 1.36, 0.80) * (mix(0.64, 0.58, uStyleD) + sunTerm * mix(0.72, 0.80, uStyleD));
  // Plan Fase 1A: cooler sky bounce in shade, directional warmth on exposed sunlit slopes
  if (uStyleD > 0.5 && !isWater) {
    // Preserve the darkest parts of the baked lightmap and all additive lights.
    lightMod *= 1.0 - 0.28 * vCavity * uDetailQuality * smoothstep(0.08, 0.52, luma(bakedLin));
    lightMod *= mix(vec3(0.84, 0.89, 0.98), vec3(1.07, 1.035, 0.98), ndl);
  }
  vec3 lit = col * lightMod;

  // Blinn-Phong PBR specular glint on cobblestones, ice, damp shaded eaves & relief ridges
  if (!isWater) {
    vec3 H = normalize(L + V);
    float ridgeMask = clamp(luma(col) * 1.6 + length(grad) * 2.4, 0.0, 1.0);
    // Subtle damp stone sheen under shaded eaves in Option D (Plan §1: dry road, damp eaves)
    float shadeDamp = uStyleD * (1.0 - smoothstep(0.18, 0.56, luma(bakedLin))) * smoothstep(0.05, 0.28, length(grad) * 4.5);
    float specPow = mix(mix(22.0, 52.0, uZoneSpec), 64.0, shadeDamp * 0.6);
    float specStr = mix(0.11, 0.34, uZoneSpec) * ridgeMask * distFade;
    specStr += shadeDamp * 0.18 * distFade;
    #ifdef TARKAN_SAND
      specStr *= 1.0 - 0.86 * sand;
    #endif
    float spec = pow(max(dot(N, H), 0.0), specPow) * specStr;
    vec3 specTint = mix(sunLin, horLin * 1.15, shadeDamp * 0.55);
    lit += specTint * spec * (0.45 + 0.55 * bakedLin);
  }

  // Real-time Dynamic Lantern Aura around Hero + Grounded Contact Shadow + Localized Forge Glow (Option D) + Active Spell Bounce Light!
  vec3 toHero = uHeroPos - vWorldPos;
  float heroD2 = dot(toHero, toHero);
  if (heroD2 < 160.0) {
    float att = 1.0 / (1.0 + heroD2 * 0.055);
    float hNdl = max(dot(N, normalize(toHero + vec3(0.0, 2.2, 0.0))), 0.15);
    lit += col * vec3(1.0, 0.76, 0.46) * att * hNdl * mix(0.34, 0.28, uStyleD);
  }
  // Local terrain contact shadow fades above the floor and never obscures spell light or flying heroes
  if (uStyleD > 0.5 && uContact > 0.5 && !isWater && heroD2 < 9.0) {
    vec2 axis = L.xz / max(0.001, length(L.xz));
    vec2 footprint = vec2((dot(toHero.xz, axis) - 0.78) * 1.22,
                          dot(toHero.xz, vec2(-axis.y, axis.x)) * 2.0);
    float edge = 1.0 - smoothstep(0.02, 1.05, dot(footprint, footprint));
    float grounded = 1.0 - smoothstep(0.15, 0.85, abs(toHero.y - 1.55));
    lit *= 1.0 - 0.22 * edge * grounded * smoothstep(0.06, 0.52, dot(toHero.xz, toHero.xz));
  }
  if (uStyleD > 0.5 && dot(uForgeCol, uForgeCol) > 0.001) {
    vec3 toFg = uForgePos - vWorldPos;
    float fgD2 = dot(toFg, toFg);
    if (fgD2 < 520.0) {
      float att = 1.0 / (1.0 + fgD2 * 0.018);
      float fNdl = max(dot(N, normalize(toFg + vec3(0.0, 2.5, 0.0))), 0.20);
      float pulse = 0.88 + 0.12 * sin(uTime * 7.5 + vWorldPos.x * 0.2);
      lit += col * uForgeCol * att * fNdl * pulse * 1.15;
    }
  }
  if (dot(uSpellCol, uSpellCol) > 0.001) {
    vec3 toSp = uSpellPos - vWorldPos;
    float spD2 = dot(toSp, toSp);
    if (spD2 < 320.0) {
      float att = 1.0 / (1.0 + spD2 * 0.045);
      float sNdl = max(dot(N, normalize(toSp + vec3(0.0, 2.0, 0.0))), 0.2);
      lit += col * uSpellCol * att * sNdl * 0.95;
    }
  }

  // Aerial Perspective Exponential Fog with warm Sun In-Scattering!
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  float sunScatter = pow(max(dot(-V, L), 0.0), 5.0);
  vec3 fogTarget = mix(uFogColor, mix(horLin, sunLin, 0.45) * 0.72, sunScatter * 0.55);
  lit = mix(lit, fogTarget, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(lit, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function getBasePath() {
  return (location.pathname.endsWith('/')
    ? location.pathname
    : location.pathname.replace(/\/[^/]*$/, '/')).replace(/\/dist\/$/, '/');
}

async function decodeImagePixels(url) {
  const res = await fetch(url);
  if (!res.ok) return null;
  const blob = await res.blob();
  const bmp = await createImageBitmap(blob);
  const w = bmp.width, h = bmp.height;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  const img = ctx.getImageData(0, 0, w, h);
  return { data: img.data, width: w, height: h };
}

export class MuWorldRenderer {
  constructor(maxAnisotropy = 8, particleSprite = null) {
    this.loader = new GLTFLoader();
    this.maxAnisotropy = maxAnisotropy;
    this.particleSprite = particleSprite;
    this.basePath = getBasePath();

    this.glbCache = new Map();       // url -> { prims: [{ geometry, material, isAdditive, baseRoughness }] }
    this.glbInFlight = new Map();
    this.zoneCache = new Map();      // zoneId -> { terrain, objectsJson, lightPixels, tilePixels, minimapCanvas }
    this.minimapCanvases = new Map();// zoneId -> HTMLCanvasElement (256x256 authentic MU minimap!)
    this.windUniforms = { uWindTime: { value: 0 } };
    this.activeZoneId = null;
    this.activeSerial = 0;
    this.lodCells = [];
    this.farCount = 0;
    this.activeTerrainUni = null;
    this.activeTerrainShadow = null;
    this.moveShadow = null;
    this.activeFlickerLights = [];
    this.visualStyle = 'classic';
    this.isHeroIndoors = false;
  }

  setVisualStyle(style, quality = 'ultra') {
    this.detailQuality = quality;
    for (const apply of this.tavernBatches || []) apply(style === 'd');
    this.visualStyle = style === 'd' ? 'd' : 'classic';
    const isD = this.visualStyle === 'd';
    if (this.activeTerrainUni) {
      this.activeTerrainUni.uStyleD.value = isD ? 1.0 : 0.0;
      this.activeTerrainUni.uDetailQuality.value = quality === 'low' ? 0.0 : quality === 'medium' ? 0.65 : 1.0;
    }
    if (this.activeTerrainShadow) {
      this.activeTerrainShadow.visible = isD && quality !== 'low';
    }
  }

  getMinimapCanvas(zoneId) {
    return this.minimapCanvases.get(zoneId) || null;
  }

  loadWorldGlb(relUrl) {
    const url = `${this.basePath}${relUrl}`;
    if (this.glbCache.has(url)) return Promise.resolve(this.glbCache.get(url));
    if (this.glbInFlight.has(url)) return this.glbInFlight.get(url);

    const p = new Promise(resolve => {
      this.loader.load(
        url,
        gltf => {
          const prims = [];
          gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse(obj => {
            if (!obj.isMesh || !obj.geometry) return;
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            const srcMat = mats[0];
            if (!srcMat) return;
            const matName = srcMat.name || '';
            const isAdditive = matName.includes('__MU_ADD__');

            // Bake any node transform directly into geometry once
            let geo = obj.geometry;
            if (!obj.matrixWorld.equals(new THREE.Matrix4())) {
              geo.applyMatrix4(obj.matrixWorld);
            }

            if (srcMat.map) {
              srcMat.map.anisotropy = this.maxAnisotropy;
              srcMat.map.needsUpdate = true;
            }

            let mat;
            if (isAdditive) {
              mat = new THREE.MeshBasicMaterial({
                name: matName,
                map: srcMat.map || null,
                color: 0xffffff,
                blending: THREE.AdditiveBlending,
                onBeforeCompile: fadeAdditiveFog,
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
                toneMapped: false
              });
            } else {
              const worldSurface = classifyWorldSurface(matName, relUrl);
              geo = refineWorldMesh(geo, worldSurface);
              mat = srcMat;
              mat.side = THREE.DoubleSide;
              if ('envMapIntensity' in mat) mat.envMapIntensity = 0.28;
              if ('roughness' in mat) mat.roughness = Math.max(0.66, Math.min(0.92, mat.roughness || 0.80));
              if ('metalness' in mat) mat.metalness = Math.min(0.22, mat.metalness || 0.06);
              // Prevent pitch-black untextured dark statues / ironwork by giving a soft ambient bounce lift
              if (mat.color && (mat.color.r + mat.color.g + mat.color.b) < 0.25) {
                mat.color.setRGB(0.42, 0.44, 0.48);
              }
              if (mat.alphaTest > 0) {
                mat.transparent = false;
                mat.alphaTest = 0.38;
              }
              applyWorldStyleDMaterial(mat, worldSurface, this.maxAnisotropy);
            }

            // Original silhouettes retain UVs. Only cache an alternate mesh if
            // dropping the bevels saves at least 20% of the submitted triangles.
            const raw = obj.geometry;
            const size = g => g.index?.count ?? g.attributes.position.count;
            let far = null;
            if (geo !== raw && raw.attributes.uv && size(raw) <= .8 * size(geo)) {
              far = raw;
              far.setAttribute('aWorldAO', new THREE.BufferAttribute(
                new Uint8Array(raw.attributes.position.count).fill(255), 1, true));
            }
            prims.push({ geometry: geo, far, material: mat, isAdditive });
          });
          const entry = { prims };
          this.glbCache.set(url, entry);
          this.glbInFlight.delete(url);
          resolve(entry);
        },
        undefined,
        () => {
          this.glbInFlight.delete(url);
          resolve(null);
        }
      );
    });
    this.glbInFlight.set(url, p);
    return p;
  }

  injectWindSway(mat) {
    if (mat.userData.__muWind) return mat;
    const cloned = mat.clone();
    cloned.userData = { ...(mat.userData || {}) };
    delete cloned.userData.__muWorldPbrD;
    if (cloned.userData.muWorldSurface) {
      applyWorldStyleDMaterial(cloned, cloned.userData.muWorldSurface, this.maxAnisotropy);
    }
    cloned.userData.__muWind = true;
    const wu = this.windUniforms;
    const prior = cloned.onBeforeCompile;
    const prevKey = typeof cloned.customProgramCacheKey === 'function' ? cloned.customProgramCacheKey() : '';
    cloned.onBeforeCompile = (shader, renderer) => {
      if (prior) prior.call(cloned, shader, renderer);
      shader.uniforms.uWindTime = wu.uWindTime;
      shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           vec3 instPos = instanceMatrix[3].xyz;
           float sway = sin(uWindTime * 1.85 + instPos.x * 0.18 + instPos.z * 0.21) * 0.055;
           float swayZ = cos(uWindTime * 1.45 + instPos.x * 0.14 - instPos.z * 0.17) * 0.038;
           float hLift = max(0.0, transformed.y - 0.35);
           transformed.x += sway * hLift;
           transformed.z += swayZ * hLift;
         #endif`
      );
    };
    cloned.customProgramCacheKey = () => `${prevKey}_muWind_v1`;
    return cloned;
  }

  async loadZoneBundle(zoneId) {
    if (this.zoneCache.has(zoneId)) {
      const cached = this.zoneCache.get(zoneId);
      this.zoneCache.delete(zoneId);
      this.zoneCache.set(zoneId, cached);
      return cached;
    }
    const mapBase = `${this.basePath}assets/maps/${zoneId}`;
    const [terrain, objRes, lightPixels, tilePixels] = await Promise.all([
      loadMuTerrain(zoneId),
      fetch(`${mapBase}/objects.json`).then(r => (r.ok ? r.json() : null)).catch(() => null),
      decodeImagePixels(`${mapBase}/light.jpg`).catch(() => null),
      decodeImagePixels(`${mapBase}/tiles_atlas.jpg`).catch(() => null)
    ]);
    if (!terrain || !objRes || !tilePixels) return null;

    // The legacy importer tags layer 5 as water everywhere. In World9 it is dune sand.
    if (zoneId === 'tarkan') objRes.waterLayer = -1;
    const minimapCanvas = this.buildMinimapCanvas(zoneId, terrain, lightPixels, objRes.waterLayer);
    this.minimapCanvases.set(zoneId, minimapCanvas);

    const bundle = { terrain, objectsJson: objRes, lightPixels, tilePixels, minimapCanvas };
    this.zoneCache.set(zoneId, bundle);
    // Bound decoded atlas pixels. GLB assets and authoritative heights are independent.
    while (this.zoneCache.size > 3) {
      const victim = [...this.zoneCache.keys()].find(id => id !== this.activeZoneId);
      this.zoneCache.delete(victim);
      this.minimapCanvases.delete(victim);
    }
    return bundle;
  }

  buildMinimapCanvas(zoneId, terrain, lightPixels, waterLayer = 5) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(256, 256);
    const d = img.data;
    const { att, layer1, height } = terrain;
    const lp = lightPixels?.data;

    // Zone-specific crisp MU minimap palette
    const isSnow = zoneId === 'devias' || zoneId === 'raklion' || zoneId === 'raklion_boss' || zoneId === 'santavillage' || zoneId === 'doppelganger';
    const isNoria = zoneId === 'noria' || zoneId === 'aida' || zoneId === 'swamp' || zoneId === 'silentmap';
    const isBlood = zoneId === 'bloodcastle' || zoneId === 'vulcanus' || zoneId === 'devilsquare' || zoneId === 'barracks' || zoneId === 'refuge' || zoneId === 'duelarena';
    const isKalima = zoneId === 'kalima' || zoneId === 'chaoscastle' || zoneId === 'illusiontemple' || zoneId === 'kanturu_core' || zoneId === 'imperialguardian' || zoneId === 'acheron';
    const isKanturu = zoneId === 'kanturu' || zoneId === 'kanturu_relics' || zoneId === 'landoftrials';

    for (let y = 0; y < 256; y++) {
      // Top of minimap = North (-Z = higher MU ty) -> flip Y so North is UP on minimap!
      const muY = 255 - y;
      for (let x = 0; x < 256; x++) {
        const i = muY * 256 + x;
        const o = (y * 256 + x) * 4;
        const fl = att[i];
        const l1 = layer1[i];
        const noGround = (fl & MU_TW_NOGROUND) !== 0;
        const noMove = (fl & MU_TW_NOMOVE) !== 0;
        const safe = (fl & MU_TW_SAFEZONE) !== 0;
        const water = (fl & MU_TW_WATER) !== 0 || l1 === waterLayer;

        if (noGround) {
          d[o] = isBlood ? 55 : 8;
          d[o + 1] = isBlood ? 14 : 11;
          d[o + 2] = isBlood ? 12 : 18;
          d[o + 3] = 255;
          continue;
        }

        const lr = lp ? (0.45 + (lp[i * 4] / 255) * 0.75) : 0.85;
        const lg = lp ? (0.45 + (lp[i * 4 + 1] / 255) * 0.75) : 0.85;
        const lb = lp ? (0.45 + (lp[i * 4 + 2] / 255) * 0.75) : 0.85;
        const hShade = 0.82 + (height[i] / 255) * 0.36;

        let r, g, b;
        if (water) {
          r = 34; g = 88; b = 138;
        } else if (safe) {
          r = isSnow ? 158 : isNoria ? 132 : 178;
          g = isSnow ? 176 : isNoria ? 162 : 154;
          b = isSnow ? 202 : isNoria ? 124 : 112;
        } else if (noMove) {
          r = isSnow ? 64 : isBlood ? 62 : 36;
          g = isSnow ? 78 : isBlood ? 24 : 40;
          b = isSnow ? 98 : isBlood ? 28 : 38;
        } else if (zoneId === 'tarkan' && (l1 === 0 || l1 === 5 || l1 === 7 || l1 === 10)) {
          r = 184; g = 136; b = 84;
        } else if (l1 >= 2 && l1 <= 4) {
          // Roads & dirt paths
          r = isSnow ? 132 : isKanturu ? 114 : isKalima ? 88 : 138;
          g = isSnow ? 148 : isKanturu ? 120 : isKalima ? 94 : 122;
          b = isSnow ? 168 : isKanturu ? 134 : isKalima ? 124 : 92;
        } else if (l1 >= 6) {
          // Stone / Rock / Wood bridges
          r = 128; g = 124; b = 122;
        } else {
          // Grass / Snow / Moss biome ground
          r = isSnow ? 148 : isNoria ? 52 : isKalima ? 56 : isKanturu ? 78 : isBlood ? 98 : 66;
          g = isSnow ? 166 : isNoria ? 116 : isKalima ? 64 : isKanturu ? 94 : isBlood ? 52 : 98;
          b = isSnow ? 186 : isNoria ? 74 : isKalima ? 98 : isKanturu ? 108 : isBlood ? 54 : 54;
        }

        d[o]     = Math.min(255, Math.round(r * lr * hShade));
        d[o + 1] = Math.min(255, Math.round(g * lg * hShade));
        d[o + 2] = Math.min(255, Math.round(b * lb * hShade));
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  buildTerrainMesh(zone, bundle, fogColor, fogDensity) {
    const { terrain, objectsJson, lightPixels, tilePixels } = bundle;
    const { height, layer1, layer2, alpha, att } = terrain;
    const [ox, oy] = objectsJson.origin;
    const S = MU_TILE_SCALE;
    const lp = lightPixels?.data;

    // 1. Precompute smooth terrain normals over 256x256 grid
    const normals = new Float32Array(256 * 256 * 3);
    for (let y = 0; y < 256; y++) {
      for (let x = 0; x < 256; x++) {
        const xm = Math.max(0, x - 1), xp = Math.min(255, x + 1);
        const ym = Math.max(0, y - 1), yp = Math.min(255, y + 1);
        const hx = (height[y * 256 + xp] - height[y * 256 + xm]) * MU_HEIGHT_SCALE;
        const hz = (height[yp * 256 + x] - height[ym * 256 + x]) * MU_HEIGHT_SCALE;
        // Note: world Z = -(y - oy) * S, so dH/dZ = -hz / (2*S)
        let nx = -hx / (2 * S);
        let ny = 1.0;
        let nz = hz / (2 * S);
        const len = Math.hypot(nx, ny, nz) || 1;
        const o = (y * 256 + x) * 3;
        normals[o] = nx / len; normals[o + 1] = ny / len; normals[o + 2] = nz / len;
      }
    }

    // 2. Count visible (non-TW_NOGROUND) tiles
    let tileCount = 0;
    for (let y = 0; y < 255; y++) {
      const row = y * 256;
      for (let x = 0; x < 255; x++) {
        if ((att[row + x] & MU_TW_NOGROUND) === 0) tileCount++;
      }
    }

    const vCount = tileCount * 4;
    const positions = new Float32Array(vCount * 3);
    const vNormals  = new Float32Array(vCount * 3);
    const uvs       = new Float32Array(vCount * 2);
    const aLayers   = new Float32Array(vCount * 2);
    const aAlpha    = new Float32Array(vCount);
    const aLight = new Uint8Array(vCount * 4);
    const indices = new Uint32Array(tileCount * 6);
    const cavity = bundle.cavity ??= terrainOcclusion(height, 256, MU_HEIGHT_SCALE/S, att, MU_TW_NOGROUND);
    const writeLight = (idx, vertex) => {
      const src = idx * 4, dst = vertex * 4;
      aLight[dst] = lp?.[src] ?? 191;
      aLight[dst+1] = lp?.[src+1] ?? 191;
      aLight[dst+2] = lp?.[src+2] ?? 191;
      aLight[dst+3] = cavity[idx];
    };

    const offsets = new Uint32Array(256 * 256);
    let v = 0, ind = 0;
    for (let y = 0; y < 255; y++) {
      const r0 = y * 256;
      const r1 = (y + 1) * 256;
      for (let x = 0; x < 255; x++) {
        const i1 = r0 + x;
        offsets[i1] = ind;
        if ((att[i1] & MU_TW_NOGROUND) !== 0) continue;
        const i2 = r0 + x + 1;
        const i3 = r1 + x + 1;
        const i4 = r1 + x;

        const wx0 = (x - ox) * S,     wx1 = (x + 1 - ox) * S;
        const wz0 = -(y - oy) * S,    wz1 = -(y + 1 - oy) * S;
        const h1 = height[i1] * MU_HEIGHT_SCALE;
        const h2 = height[i2] * MU_HEIGHT_SCALE;
        const h3 = height[i3] * MU_HEIGHT_SCALE;
        const h4 = height[i4] * MU_HEIGHT_SCALE;

        const p = v * 3;
        positions[p]     = wx0; positions[p + 1]  = h1; positions[p + 2]  = wz0;
        positions[p + 3] = wx1; positions[p + 4]  = h2; positions[p + 5]  = wz0;
        positions[p + 6] = wx1; positions[p + 7]  = h3; positions[p + 8]  = wz1;
        positions[p + 9] = wx0; positions[p + 10] = h4; positions[p + 11] = wz1;

        vNormals[p]     = normals[i1*3]; vNormals[p+1]  = normals[i1*3+1]; vNormals[p+2]  = normals[i1*3+2];
        vNormals[p + 3] = normals[i2*3]; vNormals[p+4]  = normals[i2*3+1]; vNormals[p+5]  = normals[i2*3+2];
        vNormals[p + 6] = normals[i3*3]; vNormals[p+7]  = normals[i3*3+1]; vNormals[p+8]  = normals[i3*3+2];
        vNormals[p + 9] = normals[i4*3]; vNormals[p+10] = normals[i4*3+1]; vNormals[p+11] = normals[i4*3+2];

        writeLight(i1, v + 0);
        writeLight(i2, v + 1);
        writeLight(i3, v + 2);
        writeLight(i4, v + 3);

        const u = v * 2;
        uvs[u]     = x / 256;       uvs[u + 1] = y / 256;
        uvs[u + 2] = (x + 1) / 256; uvs[u + 3] = y / 256;
        uvs[u + 4] = (x + 1) / 256; uvs[u + 5] = (y + 1) / 256;
        uvs[u + 6] = x / 256;       uvs[u + 7] = (y + 1) / 256;

        const al1 = alpha[i1], al2 = alpha[i2], al3 = alpha[i3], al4 = alpha[i4];
        const isOpaque = (al1 & al2 & al3 & al4) === 255;
        const hasAlpha = (al1 | al2 | al3 | al4) !== 0;
        const covered = !isOpaque && hasAlpha;
        const opL = isOpaque ? layer2[i1] : layer1[i1];
        const alL = covered ? layer2[i1] : -1;

        aLayers[u]     = opL; aLayers[u + 1] = alL;
        aLayers[u + 2] = opL; aLayers[u + 3] = alL;
        aLayers[u + 4] = opL; aLayers[u + 5] = alL;
        aLayers[u + 6] = opL; aLayers[u + 7] = alL;

        aAlpha[v]     = covered ? al1 / 255 : 0;
        aAlpha[v + 1] = covered ? al2 / 255 : 0;
        aAlpha[v + 2] = covered ? al3 / 255 : 0;
        aAlpha[v + 3] = covered ? al4 / 255 : 0;

        indices[ind]     = v;
        indices[ind + 1] = v + 1;
        indices[ind + 2] = v + 2;
        indices[ind + 3] = v;
        indices[ind + 4] = v + 2;
        indices[ind + 5] = v + 3;

        v += 4;
        ind += 6;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal',   new THREE.BufferAttribute(vNormals, 3));
    geo.setAttribute('uv',       new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('aLayers',  new THREE.BufferAttribute(aLayers, 2));
    geo.setAttribute('aAlpha',   new THREE.BufferAttribute(aAlpha, 1));
    geo.setAttribute('aLight',   new THREE.BufferAttribute(aLight, 4, true));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeBoundingSphere();

    // 3. Upload WebGL2 DataArrayTexture (256 x 256 x numTiles, 1 texture unit, zero seams!)
    const numTiles = objectsJson.tileCount;
    const tileArrayTex = new THREE.DataArrayTexture(tilePixels.data, 256, 256, numTiles);
    tileArrayTex.format = THREE.RGBAFormat;
    tileArrayTex.type = THREE.UnsignedByteType;
    tileArrayTex.wrapS = THREE.RepeatWrapping;
    tileArrayTex.wrapT = THREE.RepeatWrapping;
    tileArrayTex.minFilter = THREE.LinearMipmapLinearFilter;
    tileArrayTex.magFilter = THREE.LinearFilter;
    tileArrayTex.generateMipmaps = true;
    tileArrayTex.anisotropy = this.maxAnisotropy;
    tileArrayTex.needsUpdate = true;

    const scalesArr = new Float32Array(16).fill(64);
    for (let i = 0; i < Math.min(16, objectsJson.tileScales.length); i++) {
      scalesArr[i] = objectsJson.tileScales[i];
    }

    // Localized Forge / Hearth warm bounce anchor for Option D (e.g. Hanzo the Blacksmith in Lorencia!)
    const forgeNpc = (zone.npcs || []).find(n => n.modelKey === 'npc_smith' || n.id === 'npc_hanzo' || n.id === 'npc_smith' || n.role === 'forge');
    const forgePos = forgeNpc ? new THREE.Vector3(forgeNpc.x, 1.2, forgeNpc.z) : new THREE.Vector3(0, -100, 0);
    const forgeCol = forgeNpc ? new THREE.Vector3(1.0, 0.50, 0.16) : new THREE.Vector3(0, 0, 0);

    const isD = this.visualStyle === 'd';
    const uniforms = {
      uTileArray:     { value: tileArrayTex },
      uTileScales:    { value: scalesArr },
      uTileCount:     { value: numTiles },
      uWaterLayer:    { value: objectsJson.waterLayer ?? 5 },
      uTime:          { value: 0 },
      uSunDir:        { value: new THREE.Vector3(zone.sunDir[0], zone.sunDir[1], zone.sunDir[2]).normalize() },
      uSunColor:      { value: new THREE.Vector3(zone.sunColor[0], zone.sunColor[1], zone.sunColor[2]) },
      uSkyHorizon:    { value: new THREE.Vector3(zone.skyHorizon[0], zone.skyHorizon[1], zone.skyHorizon[2]) },
      uFogColor:      { value: fogColor.clone() },
      uFogDensity:    { value: fogDensity },
      uAmbientLift:   { value: (zone.id === 'kalima' || zone.id === 'chaoscastle' || zone.id === 'illusiontemple' || zone.id === 'kanturu_core' || zone.id === 'imperialguardian' || zone.id === 'acheron') ? 0.30 : (zone.id === 'bloodcastle' || zone.id === 'vulcanus' || zone.id === 'devilsquare' || zone.id === 'barracks' || zone.id === 'refuge' || zone.id === 'duelarena') ? 0.32 : 0.36 },
      uHeroPos:       { value: new THREE.Vector3(0, 0, 0) },
      uSpellPos:      { value: new THREE.Vector3(0, -100, 0) },
      uSpellCol:      { value: new THREE.Vector3(0, 0, 0) },
      uForgePos:      { value: forgePos },
      uForgeCol:      { value: forgeCol },
      uZoneSpec:      { value: (zone.id === 'devias' || zone.id === 'kanturu' || zone.id === 'kanturu_relics' || zone.id === 'raklion' || zone.id === 'raklion_boss' || zone.id === 'santavillage' || zone.id === 'doppelganger') ? 0.85 : (zone.id === 'kalima' || zone.id === 'chaoscastle' || zone.id === 'illusiontemple' || zone.id === 'swamp' || zone.id === 'kanturu_core' || zone.id === 'acheron') ? 0.65 : 0.35 },
      uStyleD:        { value: isD ? 1.0 : 0.0 },
      uDetailQuality: { value: 1.0 },
      uContact:       { value: 0.0 }
    };
    this.activeTerrainUni = uniforms;

    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      defines: zone.id === 'tarkan' ? { TARKAN_SAND: 1 } : zone.id === 'lorencia' ? { LORENCIA_QUARTER: 1 } : {},
      vertexShader: TERRAIN_VS,
      fragmentShader: TERRAIN_FS,
      uniforms
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData.ownedTextures = [tileArrayTex];

    // Plan Gráfico D §6.I.4: real-time directional solar shadows on sunlit terrain ONLY
    // (weighted by baked TerrainLight aLight so pre-baked shadow zones are NEVER double-darkened!)
    const shadowMat = new THREE.ShadowMaterial({
      color: 0x091120,
      opacity: 0.38,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2
    });
    shadowMat.onBeforeCompile = shader => {
      shader.uniforms.uHeroPos = uniforms.uHeroPos;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aLight;\nvarying vec3 vBakedLight;\nvarying float vShadowFade;\nuniform vec3 uHeroPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBakedLight = aLight.rgb;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec2 shDelta = abs(position.xz - uHeroPos.xz);\nvShadowFade = 1.0 - smoothstep(38.0, 52.0, length(shDelta));');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBakedLight;\nvarying float vShadowFade;')
        .replace(
          'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );',
          'float bakedLum = dot(clamp(vBakedLight, 0.0, 1.0), vec3(0.299, 0.587, 0.114));\nfloat sunArea = smoothstep(0.14, 0.58, bakedLum);\ngl_FragColor = vec4( color, opacity * vShadowFade * sunArea * ( 1.0 - getShadowMask() ) );'
        );
    };
    shadowMat.customProgramCacheKey = () => 'mu_terrain_shadow_d_v3';
    for (let y = 0; y < 255; y++) offsets[y*256+255] = y === 254 ? ind : offsets[(y+1)*256];
    const region = shadowWindow(geo, offsets, objectsJson.origin, S);
    this.moveShadow = region.move;
    const shadowMesh = new THREE.Mesh(region.result, shadowMat);
    shadowMesh.name = 'MU_TerrainShadowReceiver_D';
    shadowMesh.receiveShadow = true;
    shadowMesh.frustumCulled = false;
    shadowMesh.renderOrder = 1;
    shadowMesh.userData.zoneOwned = true;

    shadowMesh.visible = isD && this.detailQuality !== 'low';
    mesh.add(shadowMesh);
    this.activeTerrainShadow = shadowMesh;

    return mesh;
  }

  createFoliageTexture(kind) {
    this._foliageTexCache = this._foliageTexCache || new Map();
    if (this._foliageTexCache.has(kind)) return this._foliageTexCache.get(kind);
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);

    if (kind === 'crystal') {
      // Faceted crystalline frost / arcane shards
      const shards = [
        { x: 64, w: 18, h: 106, tilt: 0 },
        { x: 42, w: 14, h: 76, tilt: -0.26 },
        { x: 86, w: 13, h: 68, tilt: 0.28 },
        { x: 26, w: 10, h: 48, tilt: -0.45 },
        { x: 100, w: 10, h: 46, tilt: 0.44 }
      ];
      for (const s of shards) {
        ctx.save();
        ctx.translate(s.x, 126);
        ctx.rotate(s.tilt);
        const g = ctx.createLinearGradient(0, 0, 0, -s.h);
        g.addColorStop(0, '#385878');
        g.addColorStop(0.55, '#9ed8ff');
        g.addColorStop(1, '#eef9ff');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-s.w * 0.5, 0);
        ctx.lineTo(-s.w * 0.38, -s.h * 0.72);
        ctx.lineTo(0, -s.h);
        ctx.lineTo(s.w * 0.38, -s.h * 0.72);
        ctx.lineTo(s.w * 0.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    } else {
      // Lush painterly multi-blade curved meadow grass / Noria fern clump with dark root AO -> sunlit tips!
      const bladeCount = kind === 'noria' ? 15 : 13;
      for (let i = 0; i < bladeCount; i++) {
        const t = i / (bladeCount - 1);
        const bx = 22 + t * 84 + Math.sin(i * 7.3) * 5;
        const bend = (t - 0.5) * 46 + Math.sin(i * 4.1) * 14;
        const h = 52 + Math.sin(t * Math.PI) * 58 + (i % 3) * 7;
        const bw = 4.2 + (i % 2) * 1.8;
        const g = ctx.createLinearGradient(bx, 126, bx + bend, 126 - h);
        if (kind === 'noria') {
          g.addColorStop(0, '#14331d');
          g.addColorStop(0.55, '#3b7e49');
          g.addColorStop(1, '#85d67c');
        } else {
          g.addColorStop(0, '#1c2612');
          g.addColorStop(0.55, '#4b5e2c');
          g.addColorStop(1, '#8fa354');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(bx - bw * 0.5, 128);
        ctx.quadraticCurveTo(bx + bend * 0.35 - bw * 0.3, 128 - h * 0.55, bx + bend, 128 - h);
        ctx.quadraticCurveTo(bx + bend * 0.35 + bw * 0.3, 128 - h * 0.55, bx + bw * 0.5, 128);
        ctx.closePath();
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, this.maxAnisotropy);
    this._foliageTexCache.set(kind, tex);
    return tex;
  }

  // Single-draw-call GPU-instanced wind-swaying painterly 3D grass clumps / frost crystals / kelp on open terrain!
  buildGroundFoliage(zone, bundle) {
    const zId = zone.id;
    if (zId === 'bloodcastle' || zId === 'dungeon' || zId === 'losttower' || zId === 'icarus' || zId === 'devilsquare' || zId === 'chaoscastle' || zId === 'barracks' || zId === 'refuge' || zId === 'vulcanus' || zId === 'lorenmarket' || zId === 'illusiontemple' || zId === 'kanturu_core' || zId === 'raklion_boss' || zId === 'duelarena' || zId === 'imperialguardian') return null;
    const { terrain, objectsJson, lightPixels } = bundle;
    if (objectsJson?.terrainHidden) return null;
    const { height, layer1, att } = terrain;
    const [ox, oy] = objectsJson.origin;
    const S = MU_TILE_SCALE;
    const lp = lightPixels?.data;

    const isSnow = zId === 'devias' || zId === 'kanturu' || zId === 'kanturu_relics' || zId === 'raklion' || zId === 'santavillage' || zId === 'doppelganger';
    const isNoria = zId === 'noria' || zId === 'elbeland' || zId === 'aida' || zId === 'swamp' || zId === 'silentmap' || zId === 'acheron';
    const isKalima = zId === 'kalima';
    const isAtlans = zId === 'atlans';
    const isTarkan = zId === 'tarkan' || zId === 'karutan' || zId === 'karutan2';
    const kind = (isSnow || isKalima || isAtlans) ? 'crystal' : isNoria ? 'noria' : 'grass';

    // Crossed X-billboard UV-mapped quads (only 4 triangles per lush 13-blade painted clump!)
    const posArr = [], normArr = [], uvArr = [], idxArr = [];
    const w = ((isSnow || isKalima || isAtlans) ? 0.56 : 0.88) * 1.24;
    const h = (isSnow ? 0.44 : (isKalima || isAtlans) ? 0.56 : isNoria ? 0.72 : isTarkan ? 0.46 : 0.58) * 1.15;
    const planes = 2;
    for (let p = 0; p < planes; p++) {
      const a = (p / planes) * Math.PI + 0.35;
      const dx = Math.cos(a) * w * 0.5, dz = Math.sin(a) * w * 0.5;
      const base = p * 4;
      posArr.push(
        -dx, 0, -dz,
         dx, 0,  dz,
         dx, h,  dz,
        -dx, h, -dz
      );
      normArr.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
      uvArr.push(0, 0, 1, 0, 1, 1, 0, 1);
      idxArr.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    geo.setIndex(idxArr);

    const map = this.createFoliageTexture(kind);
    const tintHex = isKalima ? 0x5eead4
                  : isAtlans ? 0x38bdf8
                  : isTarkan ? 0xd99b52
                  : zId === 'elbeland' ? 0xd8b4fe
                  : 0xffffff;
    const emissiveHex = isKalima ? 0x0ea5e9 : isAtlans ? 0x06b6d4 : isSnow ? 0x1e3a8a : 0x000000;
    const mat = new THREE.MeshStandardMaterial({
      map,
      color: tintHex,
      emissive: emissiveHex,
      emissiveIntensity: (isKalima || isAtlans) ? 0.42 : isSnow ? 0.14 : 0.0,
      alphaTest: 0.38,
      roughness: (isSnow || isKalima || isAtlans) ? 0.30 : 0.88,
      metalness: (isSnow || isKalima || isAtlans) ? 0.32 : 0.0,
      side: THREE.DoubleSide
    });
    const windMat = this.injectWindSway(mat);
    if (windMat !== mat) mat.dispose();

    const maxCount = (isKalima || isSnow || isAtlans || isTarkan) ? 460 : 920;
    const placements = [];
    let seed = 1337 + zId.charCodeAt(0) * 97;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const spawnTile = worldToMuTile(zId, zone.spawn?.x || 0, zone.spawn?.z || 0);
    const radiusTiles = 70;
    for (let tries = 0; tries < maxCount * 5 && placements.length < maxCount; tries++) {
      const tx = Math.floor(spawnTile.tx + (rand() * 2 - 1) * radiusTiles);
      const ty = Math.floor(spawnTile.ty + (rand() * 2 - 1) * radiusTiles);
      if (tx < 2 || tx > 253 || ty < 2 || ty > 253) continue;
      const idx = ty * 256 + tx;
      const fl = att[idx];
      if ((fl & (MU_TW_NOGROUND | MU_TW_NOMOVE | MU_TW_WATER | MU_TW_SAFEZONE)) !== 0) continue;
      const l1 = layer1[idx];
      if (!isSnow && !isKalima && !isAtlans && !isTarkan && l1 > 1) continue;
      const fx = tx + rand();
      const fy = ty + rand();
      const wx = (fx - ox) * S;
      const wz = -(fy - oy) * S;
      const wy = height[idx] * MU_HEIGHT_SCALE;
      const lr = lp ? (0.48 + (lp[idx * 4] / 255) * 0.62) : 0.85;
      const lg = lp ? (0.48 + (lp[idx * 4 + 1] / 255) * 0.62) : 0.85;
      const lb = lp ? (0.48 + (lp[idx * 4 + 2] / 255) * 0.62) : 0.85;
      placements.push({ wx, wy, wz, rot: rand() * Math.PI * 2, sc: 0.72 + rand() * 0.68, lr, lg, lb });
    }
    if (!placements.length) {
      geo.dispose();
      windMat.dispose();
      return null;
    }

    // Partition foliage into spatial chunks with tight bounding spheres so offscreen grass/foliage is frustum-culled!
    const CELL = 68;
    const cells = new Map();
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const key = `${Math.floor(p.wx / CELL)}_${Math.floor(p.wz / CELL)}`;
      let arr = cells.get(key);
      if (!arr) { arr = []; cells.set(key, arr); }
      arr.push(p);
    }

    const foliageGroup = new THREE.Group();
    foliageGroup.userData.isFoliage = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    for (const list of cells.values()) {
      const im = new THREE.InstancedMesh(geo, windMat, list.length);
      im.castShadow = false;
      im.receiveShadow = true;
      im.frustumCulled = true;
      im.userData.zoneOwned = true;
      im.userData.isFoliage = true;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        dummy.position.set(p.wx, p.wy - 0.04, p.wz);
        dummy.rotation.set(0, p.rot, 0);
        dummy.scale.set(p.sc, p.sc * (0.85 + (i % 5) * 0.07), p.sc);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
        const varTint = 0.85 + ((i * 37) % 10) * 0.032;
        col.setRGB(p.lr * varTint, p.lg * varTint, p.lb * varTint);
        im.setColorAt(i, col);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      if (im.boundingSphere) im.boundingSphere.radius += 2.0;
      foliageGroup.add(im);
    }
    return foliageGroup;
  }

  // Luminous translucent celestial sky-bridge walkway for Icarus (renders ONLY walkable tiles, leaving the sky void open!)
  buildSkyBridgeMesh(zone, bundle) {
    const { terrain, objectsJson } = bundle;
    if (!terrain || !objectsJson?.origin) return null;
    const { height, att } = terrain;
    const [ox, oy] = objectsJson.origin;
    const S = MU_TILE_SCALE;
    const isWalk = (x, y) => {
      if (x < 0 || x >= 255 || y < 0 || y >= 255) return false;
      return (att[y * 256 + x] & (MU_TW_NOMOVE | MU_TW_NOGROUND)) === 0;
    };

    let tileCount = 0;
    for (let y = 0; y < 255; y++) {
      for (let x = 0; x < 255; x++) {
        if (isWalk(x, y)) tileCount++;
      }
    }
    if (!tileCount) return null;

    const positions = new Float32Array(tileCount * 12);
    const normals = new Float32Array(tileCount * 12);
    const colors = new Float32Array(tileCount * 12);
    const indices = new Uint32Array(tileCount * 6);

    let v = 0, ind = 0;
    for (let y = 0; y < 255; y++) {
      const r0 = y * 256;
      const r1 = (y + 1) * 256;
      for (let x = 0; x < 255; x++) {
        if (!isWalk(x, y)) continue;
        const i1 = r0 + x, i2 = r0 + x + 1, i3 = r1 + x + 1, i4 = r1 + x;
        const wx0 = (x - ox) * S, wx1 = (x + 1 - ox) * S;
        const wz0 = -(y - oy) * S, wz1 = -(y + 1 - oy) * S;
        const h1 = height[i1] * MU_HEIGHT_SCALE - 0.02;
        const h2 = height[i2] * MU_HEIGHT_SCALE - 0.02;
        const h3 = height[i3] * MU_HEIGHT_SCALE - 0.02;
        const h4 = height[i4] * MU_HEIGHT_SCALE - 0.02;

        const isEdge = !isWalk(x - 1, y) || !isWalk(x + 1, y) || !isWalk(x, y - 1) || !isWalk(x, y + 1);
        const checker = ((x + y) & 1) ? 1.0 : 0.88;
        const cr = (isEdge ? 0.88 : 0.42) * checker;
        const cg = (isEdge ? 0.94 : 0.64) * checker;
        const cb = (isEdge ? 1.00 : 0.92) * checker;

        const p = v * 3;
        positions[p]     = wx0; positions[p + 1]  = h1; positions[p + 2]  = wz0;
        positions[p + 3] = wx1; positions[p + 4]  = h2; positions[p + 5]  = wz0;
        positions[p + 6] = wx1; positions[p + 7]  = h3; positions[p + 8]  = wz1;
        positions[p + 9] = wx0; positions[p + 10] = h4; positions[p + 11] = wz1;

        for (let k = 0; k < 4; k++) {
          normals[p + k * 3] = 0;
          normals[p + k * 3 + 1] = 1;
          normals[p + k * 3 + 2] = 0;
          colors[p + k * 3] = cr;
          colors[p + k * 3 + 1] = cg;
          colors[p + k * 3 + 2] = cb;
        }
        indices[ind++] = v; indices[ind++] = v + 1; indices[ind++] = v + 2;
        indices[ind++] = v; indices[ind++] = v + 2; indices[ind++] = v + 3;
        v += 4;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeBoundingSphere();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      color: 0xbce6ff,
      emissive: 0x1e568f,
      emissiveIntensity: 0.36,
      roughness: 0.35,
      metalness: 0.25,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    return mesh;
  }

  // Mount real 1:1 MU Terrain + GPU-Instanced World Objects into targetGroup!
  async mountZone(zone, targetGroup, { fogColor, fogDensity, quality = 'medium', deferObjects = false, onReady } = {}) {
    const serial = ++this.activeSerial;
    this.activeZoneId = zone.id;
    this.tavernBatches = [];
    this.quarter = null;
    this.quarterHost = null;
    this.lodCells = [];
    this.farCount = 0;
    this.activeTerrainUni = null;
    this.activeTerrainShadow = null;
    this.moveShadow = null;
    this.isHeroIndoors = false;
    this.activeFlickerLights = [];
    this.activeLightSprites = [];
    this.activeFlameSprites = [];
    this.activeInteriorRoofs = [];
    this._deferredMount = null;
    this._lastHaloRankTime = -99;
    this._camFwd = this._camFwd || new THREE.Vector3();

    const bundle = await this.loadZoneBundle(zone.id);
    if (!bundle || serial !== this.activeSerial) return false;

    // 1. Add 1-draw-call WebGL2 MU Terrain Mesh + Living Ground Foliage (or luminous celestial sky-bridges on Icarus!)
    if (!bundle.objectsJson?.terrainHidden) {
      const terrainMesh = this.buildTerrainMesh(zone, bundle, fogColor, fogDensity);
      terrainMesh.userData.zoneOwned = true;
      targetGroup.add(terrainMesh);
      const foliageMesh = this.buildGroundFoliage(zone, bundle);
      if (foliageMesh) {
        foliageMesh.userData.zoneOwned = true;
        foliageMesh.userData.isFoliage = true;
        targetGroup.add(foliageMesh);
      }
    } else {
      const skyBridge = this.buildSkyBridgeMesh(zone, bundle);
      if (skyBridge) {
        skyBridge.userData.zoneOwned = true;
        targetGroup.add(skyBridge);
      }
    }
    if (zone.id === 'lorencia') this.quarterHost = targetGroup;
    onReady?.('terrain', bundle);

    // 2. Add authentic OpenMU flickering Torchfire/Flame01 sprites + Flare corona halos + dynamic PointLights
    // Positions & ranges scale 1:1 with MU_TILE_SCALE so wall sconces, bonfires & bar candles match the enlarged architecture!
    const fxTex = getMuFxTextures(this.maxAnisotropy);
    const { objectsJson } = bundle;
    const worldRatio = MU_TILE_SCALE / (objectsJson.tileScale || MU_BASE_TILE_SCALE);
    const lights = (objectsJson.lights || []).map(([lx, ly, lz, hex, range]) => [
      lx * worldRatio,
      ly * worldRatio,
      lz * worldRatio,
      hex,
      (range || 18) * worldRatio
    ]);
    const spX = zone.spawn?.x || 0, spZ = zone.spawn?.z || 0;
    const sortedLights = [...lights].sort((a, b) => ((a[0] - spX) ** 2 + (a[2] - spZ) ** 2) - ((b[0] - spX) ** 2 + (b[2] - spZ) ** 2));
    const maxDynamicLights = quality === 'low' ? 4 : quality === 'medium' ? 8 : 10;
    const initPairBudget = quality === 'low' ? 8 : quality === 'medium' ? 16 : 36;
    const isWarmFireZone = zone.id === 'lorencia' || zone.id === 'dungeon' || zone.id === 'losttower' || zone.id === 'bloodcastle' || zone.id === 'tarkan' || zone.id === 'loren_pvp' || zone.id === 'vulcanus' || zone.id === 'devilsquare' || zone.id === 'barracks' || zone.id === 'refuge' || zone.id === 'crywolf' || zone.id === 'landoftrials' || zone.id === 'karutan' || zone.id === 'karutan2' || zone.id === 'duelarena' || zone.id === 'imperialguardian';

    for (let i = 0; i < sortedLights.length; i++) {
      const [lx, ly, lz, hex, range] = sortedLights[i];
      const flameTex = isWarmFireZone ? fxTex.torchfire : fxTex.flare;
      const baseCoreOp = isWarmFireZone ? 0.88 : 0.72;
      const baseHaloOp = 0.28;
      const initOn = i < initPairBudget;

      const spCoreMat = new THREE.SpriteMaterial({
        map: flameTex,
        color: hex,
        transparent: true,
        opacity: initOn ? baseCoreOp : 0,
        blending: THREE.AdditiveBlending,
        onBeforeCompile: fadeAdditiveFog,
        depthWrite: false,
        toneMapped: false
      });
      const spCore = new THREE.Sprite(spCoreMat);
      spCore.position.set(lx, ly + (isWarmFireZone ? 0.30 : 0), lz);
      const baseW = (isWarmFireZone ? 1.15 : 1.10) * 1.16;
      const baseH = (isWarmFireZone ? 1.65 : 1.10) * 1.16;
      spCore.scale.set(baseW, baseH, 1);
      spCore.visible = initOn;
      spCore.userData.zoneOwned = true;
      targetGroup.add(spCore);

      const spHaloMat = new THREE.SpriteMaterial({
        map: fxTex.flare,
        color: hex,
        transparent: true,
        opacity: initOn ? baseHaloOp : 0,
        blending: THREE.AdditiveBlending,
        onBeforeCompile: fadeAdditiveFog,
        depthWrite: false
      });
      const spHalo = new THREE.Sprite(spHaloMat);
      spHalo.position.set(lx, ly + 0.14, lz);
      spHalo.scale.set(3.45, 3.45, 1);
      spHalo.visible = initOn;
      spHalo.userData.zoneOwned = true;
      targetGroup.add(spHalo);

      const rec = {
        x: lx, y: ly, z: lz,
        core: spCore, halo: spHalo,
        coreMat: spCoreMat, haloMat: spHaloMat,
        baseCoreOp, baseHaloOp,
        baseW, baseH,
        phase: lx * 0.7 + lz * 0.5,
        targetVis: initOn ? 1 : 0,
        visWeight: initOn ? 1 : 0
      };
      this.activeLightSprites.push(rec);
      this.activeFlameSprites.push({ sprite: spCore, baseW, baseH, phase: rec.phase });

      if (i < maxDynamicLights) {
        const pl = new THREE.PointLight(hex, 13.5, range * 1.25, 1.4);
        pl.position.set(lx, ly + 0.6, lz);
        targetGroup.add(pl);
        this.activeFlickerLights.push({ light: pl, base: 13.5, phase: lx * 0.4 + lz * 0.3 });
      }
    }

    if (deferObjects) {
      this._deferredMount = { serial, zone, targetGroup, bundle, onReady };
      return true;
    }

    return this._streamZoneObjects({ serial, zone, targetGroup, bundle, onReady });
  }

  flushDeferredObjects() {
    if (!this._deferredMount) return Promise.resolve(false);
    const job = this._deferredMount;
    this._deferredMount = null;
    return this._streamZoneObjects(job);
  }

  _buildInteriorRoofRooms(zone, roofPanels, targetGroup, lp) {
    if (!roofPanels.length) return;
    const dummy = new THREE.Object3D();
    const euler = new THREE.Euler(0, 0, 0, 'YZX');
    const instColor = new THREE.Color();

    // Cluster adjacent roof slabs into complete rooms (e.g., Lorencia Bar's 8 slabs -> 1 unified cutaway room!)
    const clusterDist = 6.5 * MU_TILE_SCALE;
    const visited = new Uint8Array(roofPanels.length);
    const rooms = [];
    for (let i = 0; i < roofPanels.length; i++) {
      if (visited[i]) continue;
      const queue = [i];
      visited[i] = 1;
      const grp = [];
      while (queue.length) {
        const cur = queue.shift();
        const a = roofPanels[cur];
        grp.push(a);
        for (let j = 0; j < roofPanels.length; j++) {
          if (visited[j]) continue;
          const b = roofPanels[j];
          if (Math.hypot(a.wx - b.wx, a.wz - b.wz) <= clusterDist) {
            visited[j] = 1;
            queue.push(j);
          }
        }
      }
      rooms.push(grp);
    }

    // Half-extent of a standard MU roof slab (~2.0 tiles) tightened slightly inward so walking OUTSIDE walls never hides the roof,
    // while stepping across the doorway threshold immediately opens the entire room cleanly!
    const halfFootprint = 1.95 * MU_TILE_SCALE;

    for (let rIdx = 0; rIdx < rooms.length; rIdx++) {
      const panels = rooms[rIdx];
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of panels) {
        if (p.wx < minX) minX = p.wx;
        if (p.wx > maxX) maxX = p.wx;
        if (p.wz < minZ) minZ = p.wz;
        if (p.wz > maxZ) maxZ = p.wz;
      }
      const room = {
        id: `${zone.id}_room_${rIdx}`,
        panelCount: panels.length,
        minX: minX - halfFootprint,
        maxX: maxX + halfFootprint,
        minZ: minZ - halfFootprint,
        maxZ: maxZ + halfFootprint,
        alpha: 1.0,
        meshes: []
      };

      // Group panels in this room by typeId so each primitive draws in 1 GPU-instanced call with a room-owned material
      const byType = new Map();
      for (const p of panels) {
        let arr = byType.get(p.typeId);
        if (!arr) { arr = []; byType.set(p.typeId, arr); }
        arr.push(p);
      }

      for (const list of byType.values()) {
        const asset = list[0].asset;
        for (const prim of asset.prims) {
          const roomMat = prim.material.clone();
          if (prim.isAdditive) roomMat.onBeforeCompile = fadeAdditiveFog;
          else if (roomMat.userData.muWorldSurface) {
            // Material.clone omits the shader hook while retaining the applied flag.
            delete roomMat.userData.__muWorldPbrD;
            applyWorldStyleDMaterial(roomMat, roomMat.userData.muWorldSurface, this.maxAnisotropy);
          }
          roomMat.transparent = false;
          roomMat.opacity = 1.0;
          roomMat.depthWrite = !prim.isAdditive;

          const im = new THREE.InstancedMesh(prim.geometry, roomMat, list.length);
          im.castShadow = !prim.isAdditive;
          im.receiveShadow = !prim.isAdditive;
          // Mark zoneOwned + sharedGeo so disposeZoneObjectTree frees roomMat & instance buffers without touching cached GLB geometry!
          im.userData.zoneOwned = true;
          im.userData.sharedGeo = true;
          im.userData.isInteriorRoof = true;

          for (let j = 0; j < list.length; j++) {
            const it = list[j];
            dummy.position.set(it.wx, it.wy, it.wz);
            euler.set(it.rx, it.rz, -it.ry, 'YZX');
            dummy.quaternion.setFromEuler(euler);
            dummy.scale.setScalar(it.sc);
            dummy.updateMatrix();
            im.setMatrixAt(j, dummy.matrix);

            if (!prim.isAdditive) {
              if (lp) {
                const { tx, ty } = worldToMuTile(zone.id, it.wx, it.wz);
                const ix = Math.max(0, Math.min(255, Math.floor(tx)));
                const iy = Math.max(0, Math.min(255, Math.floor(ty)));
                const li = (iy * 256 + ix) * 4;
                const r = Math.min(1.24, 0.62 + (lp[li] / 255) * 0.62);
                const g = Math.min(1.24, 0.62 + (lp[li + 1] / 255) * 0.62);
                const b = Math.min(1.24, 0.62 + (lp[li + 2] / 255) * 0.62);
                instColor.setRGB(r, g, b);
              } else {
                instColor.setRGB(0.98, 0.98, 0.98);
              }
              im.setColorAt(j, instColor);
            }
          }
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
          im.computeBoundingSphere();
          if (im.boundingSphere) {
            im.boundingSphere.radius += 3.0 * MU_TILE_SCALE;
            im.frustumCulled = true;
          } else {
            im.frustumCulled = false;
          }
          targetGroup.add(im);
          room.meshes.push({ mesh: im, mat: roomMat, isAdditive: !!prim.isAdditive });
        }
      }

      this.activeInteriorRoofs.push(room);
    }
  }

  getActiveInteriorRoom(wx, wz) {
    for (const room of (this.activeInteriorRoofs || [])) {
      if (wx >= room.minX && wx <= room.maxX && wz >= room.minZ && wz <= room.maxZ) {
        return room;
      }
    }
    return null;
  }

  async _streamZoneObjects({ serial, zone, targetGroup, bundle, onReady }) {
    if (serial !== this.activeSerial) return false;
    const { objectsJson, lightPixels } = bundle;
    const lp = lightPixels?.data;
    const worldRatio = MU_TILE_SCALE / (objectsJson.tileScale || MU_BASE_TILE_SCALE);
    const roofTypeSet = INTERIOR_ROOF_TYPES[zone.id] || null;
    const collectedRoofPanels = [];

    // 3. Stream & GPU-instance every authentic MU ObjectN/*.glb in spatial frustum-culled cells!
    const typeEntries = Object.entries(objectsJson.types || {});
    typeEntries.sort((a, b) => (a[1].wind - b[1].wind) || (a[1].count - b[1].count));

    const dummy = new THREE.Object3D();
    const euler = new THREE.Euler(0, 0, 0, 'YZX');
    const instColor = new THREE.Color();
    const batchSize = 14;
    const CELL_SIZE = Math.round(72 * worldRatio);

    for (let start = 0; start < typeEntries.length; start += batchSize) {
      if (serial !== this.activeSerial) return false;
      const chunk = typeEntries.slice(start, start + batchSize);
      const loaded = await Promise.all(chunk.map(async ([id, meta]) => ({ id, meta, asset: await this.loadWorldGlb(meta.url) })));
      if (serial !== this.activeSerial) return false;

      for (const { id, meta, asset } of loaded) {
        if (!asset || !asset.prims.length) continue;
        const raw = objectsJson.instances[id];
        if (!raw || raw.length < 7) continue;
        const count = (raw.length / 7) | 0;
        const typeNum = Number(id);

        // Defer removable interior roof slabs so they cluster into unified per-room cutaway roofs!
        if (roofTypeSet && roofTypeSet.has(typeNum)) {
          for (let i = 0; i < count; i++) {
            const o = i * 7;
            collectedRoofPanels.push({
              typeId: typeNum,
              asset,
              wx: raw[o] * worldRatio,
              wy: raw[o + 1] * worldRatio,
              wz: raw[o + 2] * worldRatio,
              rx: raw[o + 3],
              ry: raw[o + 4],
              rz: raw[o + 5],
              sc: raw[o + 6] * worldRatio
            });
          }
          continue;
        }

        // Partition high-density props into spatial cells so off-screen areas frustum-cull cleanly without fragmenting draw calls!
        let groups;
        if (count >= 40) {
          const cellMap = new Map();
          for (let i = 0; i < count; i++) {
            const o = i * 7;
            const key = `${Math.floor((raw[o] * worldRatio) / CELL_SIZE)}_${Math.floor((raw[o + 2] * worldRatio) / CELL_SIZE)}`;
            let arr = cellMap.get(key);
            if (!arr) { arr = []; cellMap.set(key, arr); }
            arr.push(i);
          }
          groups = [...cellMap.values()];
        } else {
          const all = [];
          for (let i = 0; i < count; i++) all.push(i);
          groups = [all];
        }

        for (const prim of asset.prims) {
          // Cache wind-sway material once on the shared primitive so zone revisits never clone materials repeatedly!
          let mat = prim.material;
          if (meta.wind && !prim.isAdditive) {
            if (!prim.windMaterial) prim.windMaterial = this.injectWindSway(prim.material);
            mat = prim.windMaterial;
          }

          for (const idxs of groups) {
            const cCount = idxs.length;
            const im = new THREE.InstancedMesh(prim.geometry, mat, cCount);
            im.castShadow = !prim.isAdditive && count <= 160;
            im.receiveShadow = !prim.isAdditive;

            for (let j = 0; j < cCount; j++) {
              const o = idxs[j] * 7;
              const wx = raw[o] * worldRatio;
              const wy = raw[o + 1] * worldRatio;
              const wz = raw[o + 2] * worldRatio;
              const rx = raw[o + 3], ry = raw[o + 4], rz = raw[o + 5];
              const sc = raw[o + 6] * worldRatio;

              dummy.position.set(wx, wy, wz);
              euler.set(rx, rz, -ry, 'YZX');
              dummy.quaternion.setFromEuler(euler);
              dummy.scale.setScalar(sc);
              dummy.updateMatrix();
              im.setMatrixAt(j, dummy.matrix);

              if (!prim.isAdditive) {
                if (lp) {
                  const { tx, ty } = worldToMuTile(zone.id, wx, wz);
                  const ix = Math.max(0, Math.min(255, Math.floor(tx)));
                  const iy = Math.max(0, Math.min(255, Math.floor(ty)));
                  const li = (iy * 256 + ix) * 4;
                  const r = Math.min(1.24, 0.62 + (lp[li] / 255) * 0.62);
                  const g = Math.min(1.24, 0.62 + (lp[li + 1] / 255) * 0.62);
                  const b = Math.min(1.24, 0.62 + (lp[li + 2] / 255) * 0.62);
                  instColor.setRGB(r, g, b);
                } else {
                  instColor.setRGB(0.98, 0.98, 0.98);
                }
                im.setColorAt(j, instColor);
              }
            }
            im.instanceMatrix.needsUpdate = true;
            if (im.instanceColor) im.instanceColor.needsUpdate = true;
            im.computeBoundingSphere();
            if (im.boundingSphere) {
              im.boundingSphere.radius += (meta.wind ? 3.5 : 2.0) * worldRatio;
              im.frustumCulled = true;
            } else {
              im.frustumCulled = false;
            }
            if (zone.id === 'lorencia') {
              const apply = registerTavernBatch(im,typeNum);
              if (apply) {
                this.tavernBatches.push(apply);
                apply(this.visualStyle === 'd');
              }
            }
            if (prim.far && im.boundingSphere) this.lodCells.push({im, prim});
            targetGroup.add(im);
          }
        }
      }
    }

    if (collectedRoofPanels.length > 0 && serial === this.activeSerial) {
      this._buildInteriorRoofRooms(zone, collectedRoofPanels, targetGroup, lp);
    }

    this.objectsReadySerial = serial;
    onReady?.('objects', bundle);
    return true;
  }

  update(timeSec, heroPos = null, spellPos = null, spellCol = null, camera = null, quality = 'medium', dt = 0.016, camMode = 0) {
    this.windUniforms.uWindTime.value = timeSec;
    if (this.quarterHost && !this.quarter && this.visualStyle === 'd') {
      this.quarter = createLorenciaQuarter();
      this.quarterHost.add(this.quarter.group);
    }
    this.quarter?.update(timeSec, this.visualStyle === 'd', quality, camera);
    if (camera && (timeSec >= (this._nextLod ?? 0) || this._lodMode !== this.visualStyle ||
        this._lodQuality !== quality || this._lodSize !== this.lodCells.length)) {
      this._nextLod = timeSec + .15;
      this._lodMode = this.visualStyle;
      this._lodQuality = quality;
      this._lodSize = this.lodCells.length;
      this.farCount = 0;
      for (const {im, prim} of this.lodCells) {
        const bounds = im.boundingSphere;
        const gap = camera.position.distanceTo(bounds.center) - bounds.radius;
        const far = this.visualStyle === 'd' && useFarMesh(im.geometry === prim.far, gap, quality);
        im.geometry = far ? prim.far : prim.geometry;
        if (far) this.farCount++;
      }
    }
    const isD = this.visualStyle === 'd';
    if (heroPos && this.activeTerrainShadow?.visible) this.moveShadow?.(heroPos);
    if (this.activeTerrainUni) {
      this.activeTerrainUni.uTime.value = timeSec;
      this.activeTerrainUni.uStyleD.value = isD ? 1.0 : 0.0;
      this.activeTerrainUni.uDetailQuality.value = quality === 'low' ? 0.0 : quality === 'medium' ? 0.65 : 1.0;
      if (heroPos) this.activeTerrainUni.uHeroPos.value.copy(heroPos);
      if (spellPos && spellCol) {
        this.activeTerrainUni.uSpellPos.value.copy(spellPos);
        this.activeTerrainUni.uSpellCol.value.copy(spellCol);
      } else {
        this.activeTerrainUni.uSpellCol.value.set(0, 0, 0);
      }
    }
    if (this.activeTerrainShadow) {
      this.activeTerrainShadow.visible = isD && quality !== 'low';
    }
    for (const fl of this.activeFlickerLights) {
      fl.light.intensity = fl.base + Math.sin(timeSec * 8.5 + fl.phase) * 1.45 + Math.sin(timeSec * 15.0 + fl.phase) * 0.65;
    }

    // Smooth Room-Level Interior Roof Cutaway (hides the entire room's roof in 3rd-Person & MU Isometric; keeps roof visible in 1st-Person!)
    let anyIndoors = false;
    if (this.activeInteriorRoofs && this.activeInteriorRoofs.length) {
      const fadeStep = Math.min(1, Math.max(0.08, dt * 6.5));
      for (const room of this.activeInteriorRoofs) {
        const inside = !!heroPos && heroPos.x >= room.minX && heroPos.x <= room.maxX && heroPos.z >= room.minZ && heroPos.z <= room.maxZ;
        if (inside) anyIndoors = true;
        const targetAlpha = (inside && camMode !== 0) ? 0.0 : 1.0;
        if (Math.abs(room.alpha - targetAlpha) > 0.002) {
          room.alpha += (targetAlpha - room.alpha) * fadeStep;
          if (Math.abs(room.alpha - targetAlpha) <= 0.015) room.alpha = targetAlpha;
        }
        const a = room.alpha;
        for (const entry of room.meshes) {
          if (a <= 0.02) {
            entry.mesh.visible = false;
            entry.mesh.castShadow = false;
          } else if (a >= 0.99) {
            entry.mesh.visible = true;
            entry.mesh.castShadow = !entry.isAdditive;
            if (entry.mat.transparent) {
              entry.mat.transparent = false;
              entry.mat.depthWrite = !entry.isAdditive;
              entry.mat.needsUpdate = true;
            }
            entry.mat.opacity = 1.0;
          } else {
            entry.mesh.visible = true;
            entry.mesh.castShadow = false;
            if (!entry.mat.transparent) {
              entry.mat.transparent = true;
              entry.mat.depthWrite = false;
              entry.mat.needsUpdate = true;
            }
            entry.mat.opacity = a;
          }
        }
      }
    }
    this.isHeroIndoors = anyIndoors;

    // Camera-prioritized decorative light halo budget (Low: 16 sprites, Medium: 32 sprites, Ultra: 72 sprites)
    const lights = this.activeLightSprites;
    if (lights && lights.length) {
      const pairBudget = quality === 'low' ? 8 : quality === 'medium' ? 16 : 36;
      if (timeSec - (this._lastHaloRankTime || -99) >= 0.14) {
        this._lastHaloRankTime = timeSec;
        const refX = camera ? camera.position.x : (heroPos ? heroPos.x : 0);
        const refZ = camera ? camera.position.z : (heroPos ? heroPos.z : 0);
        let fx = 0, fz = 1;
        if (camera) {
          camera.getWorldDirection(this._camFwd);
          const flen = Math.hypot(this._camFwd.x, this._camFwd.z) || 1;
          fx = this._camFwd.x / flen;
          fz = this._camFwd.z / flen;
        }
        const scored = lights.map((rec, idx) => {
          const dx = rec.x - refX;
          const dz = rec.z - refZ;
          const d2 = dx * dx + dz * dz;
          const dist = Math.sqrt(d2) || 1;
          const dot = (dx * fx + dz * fz) / dist;
          // Strongly favor torches in front of camera so visible lights get full budget
          const penalty = dot < -0.15 ? 4.0 : (dot < 0.2 ? 1.55 : 1.0);
          return { idx, score: d2 * penalty };
        });
        scored.sort((a, b) => a.score - b.score);
        for (let i = 0; i < scored.length; i++) {
          lights[scored[i].idx].targetVis = i < pairBudget ? 1 : 0;
        }
      }

      const fadeStep = Math.min(1, Math.max(0.05, dt * 5.0));
      for (const rec of lights) {
        rec.visWeight += (rec.targetVis - rec.visWeight) * fadeStep;
        const vis = rec.visWeight > 0.02;
        rec.core.visible = vis;
        rec.halo.visible = vis;
        if (vis) {
          rec.coreMat.opacity = rec.baseCoreOp * rec.visWeight;
          rec.haloMat.opacity = rec.baseHaloOp * rec.visWeight;
          const flick = 0.88 + 0.14 * Math.sin(timeSec * 11.5 + rec.phase) + 0.08 * Math.cos(timeSec * 19.0 + rec.phase * 1.3);
          rec.core.scale.set(rec.baseW * (0.94 + 0.08 * flick), rec.baseH * flick, 1);
        }
      }
    }
  }
}
