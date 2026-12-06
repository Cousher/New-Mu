// Authentic 1:1 MU Online Season 6 WebGL2 World Renderer
// - 1-draw-call WebGL2 sampler2DArray splatmap terrain (EncTerrain*.map + TerrainHeight.OZB + TerrainLight.jpg)
// - GPU-Instanced World Objects (Object1/3/4/12/25/31/38/*.glb) with exact MU AngleMatrix rotation & TerrainLight tinting
// - GPU vertex-shader wind sway on trees/foliage & real MU TerrainLight/Walkability Minimap generator
import { THREE, GLTFLoader } from '../../vendor/three-engine.js';
import {
  MU_TILE_SCALE,
  MU_HEIGHT_SCALE,
  MU_TW_SAFEZONE,
  MU_TW_NOMOVE,
  MU_TW_NOGROUND,
  MU_TW_WATER,
  loadMuTerrain,
  worldToMuTile
} from './muMapData.js';

const TERRAIN_VS = `
precision highp float;
precision highp sampler2DArray;

in vec2 aLayers;
in float aAlpha;
in vec3 aLight;

out vec2 vUv;
out vec3 vNormalW;
out vec2 vLayers;
out float vAlpha;
out vec3 vLight;
out float vFogDepth;

void main() {
  vUv = uv;
  vLayers = aLayers;
  vAlpha = aAlpha;
  vLight = aLight;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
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
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uAmbientLift;

in vec2 vUv;
in vec3 vNormalW;
in vec2 vLayers;
in float vAlpha;
in vec3 vLight;
in float vFogDepth;

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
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

  // Classic MU animated water scrolling + gentle ripple distortion on WATER_LAYER (slot 5)
  vec2 waterDrift = vec2(uTime * 0.032, sin(uTime * 0.9 + vUv.x * 48.0) * 0.014 + uTime * 0.018);
  if (i1 == uWaterLayer) uv1 += waterDrift;
  if (i2 == uWaterLayer) uv2 += waterDrift;

  vec3 c1 = valid1 ? srgbToLinear(texture(uTileArray, vec3(uv1, float(i1))).rgb) : vec3(0.06);
  vec3 col = c1;
  if (valid2) {
    vec3 c2 = srgbToLinear(texture(uTileArray, vec3(uv2, float(i2))).rgb);
    col = mix(c1, c2, clamp(vAlpha, 0.0, 1.0));
  }

  // Subtle water specular shimmer on water tiles
  bool isWater = (valid1 && i1 == uWaterLayer && (!valid2 || vAlpha < 0.65)) ||
                 (valid2 && i2 == uWaterLayer && vAlpha > 0.35);
  if (isWater) {
    float shim = sin(vUv.x * 360.0 + uTime * 2.6) * cos(vUv.y * 360.0 - uTime * 2.2) * 0.5 + 0.5;
    col += vec3(0.04, 0.09, 0.14) * shim;
  }

  // Authentic MU TerrainLight (baked torches + tree shadows) + soft directional sun shading
  vec3 bakedLin = srgbToLinear(clamp(vLight, 0.0, 1.0));
  float ndl = max(dot(normalize(vNormalW), normalize(uSunDir)), 0.0);
  vec3 sunLin = srgbToLinear(uSunColor);
  vec3 lightMod = mix(vec3(uAmbientLift), bakedLin * 1.28, 0.84) * (0.76 + ndl * 0.36 * sunLin);
  vec3 lit = col * lightMod;

  // Exponential squared fog matching scene.fog seamlessly
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
  lit = mix(lit, uFogColor, clamp(fogFactor, 0.0, 1.0));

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
    this.activeTerrainUni = null;
    this.activeFlickerLights = [];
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
            const geo = obj.geometry;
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
                transparent: true,
                depthWrite: false,
                side: THREE.DoubleSide,
                toneMapped: false
              });
            } else {
              mat = srcMat;
              mat.side = THREE.DoubleSide;
              if ('envMapIntensity' in mat) mat.envMapIntensity = 0.52;
              if ('roughness' in mat) mat.roughness = Math.max(0.58, mat.roughness || 0.8);
              if ('metalness' in mat) mat.metalness = Math.min(0.28, mat.metalness || 0.05);
              if (mat.alphaTest > 0) {
                mat.transparent = false;
                mat.alphaTest = 0.40;
              }
            }

            prims.push({ geometry: geo, material: mat, isAdditive });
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
    cloned.userData.__muWind = true;
    const wu = this.windUniforms;
    cloned.onBeforeCompile = shader => {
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
    return cloned;
  }

  async loadZoneBundle(zoneId) {
    if (this.zoneCache.has(zoneId)) return this.zoneCache.get(zoneId);
    const mapBase = `${this.basePath}assets/maps/${zoneId}`;
    const [terrain, objRes, lightPixels, tilePixels] = await Promise.all([
      loadMuTerrain(zoneId),
      fetch(`${mapBase}/objects.json`).then(r => (r.ok ? r.json() : null)).catch(() => null),
      decodeImagePixels(`${mapBase}/light.jpg`).catch(() => null),
      decodeImagePixels(`${mapBase}/tiles_atlas.jpg`).catch(() => null)
    ]);
    if (!terrain || !objRes || !tilePixels) return null;

    const minimapCanvas = this.buildMinimapCanvas(zoneId, terrain, lightPixels);
    this.minimapCanvases.set(zoneId, minimapCanvas);

    const bundle = { terrain, objectsJson: objRes, lightPixels, tilePixels, minimapCanvas };
    this.zoneCache.set(zoneId, bundle);
    return bundle;
  }

  buildMinimapCanvas(zoneId, terrain, lightPixels) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(256, 256);
    const d = img.data;
    const { att, layer1, height } = terrain;
    const lp = lightPixels?.data;

    // Zone-specific crisp MU minimap palette
    const isSnow = zoneId === 'devias';
    const isNoria = zoneId === 'noria';
    const isBlood = zoneId === 'bloodcastle';
    const isKalima = zoneId === 'kalima';
    const isKanturu = zoneId === 'kanturu';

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
        const water = (fl & MU_TW_WATER) !== 0 || l1 === 5;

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
    const S = objectsJson.tileScale || MU_TILE_SCALE;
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
    const aLight    = new Float32Array(vCount * 3);
    const indices   = new Uint32Array(tileCount * 6);

    const writeLight = (idx, outOff) => {
      if (lp) {
        const p = idx * 4;
        aLight[outOff]     = lp[p] / 255;
        aLight[outOff + 1] = lp[p + 1] / 255;
        aLight[outOff + 2] = lp[p + 2] / 255;
      } else {
        aLight[outOff] = 0.75; aLight[outOff + 1] = 0.75; aLight[outOff + 2] = 0.75;
      }
    };

    let v = 0, ind = 0;
    for (let y = 0; y < 255; y++) {
      const r0 = y * 256;
      const r1 = (y + 1) * 256;
      for (let x = 0; x < 255; x++) {
        const i1 = r0 + x;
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

        writeLight(i1, p);
        writeLight(i2, p + 3);
        writeLight(i3, p + 6);
        writeLight(i4, p + 9);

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
    geo.setAttribute('aLight',   new THREE.BufferAttribute(aLight, 3));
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

    const uniforms = {
      uTileArray:   { value: tileArrayTex },
      uTileScales:  { value: scalesArr },
      uTileCount:   { value: numTiles },
      uWaterLayer:  { value: objectsJson.waterLayer ?? 5 },
      uTime:        { value: 0 },
      uSunDir:      { value: new THREE.Vector3(zone.sunDir[0], zone.sunDir[1], zone.sunDir[2]).normalize() },
      uSunColor:    { value: new THREE.Vector3(zone.sunColor[0], zone.sunColor[1], zone.sunColor[2]) },
      uFogColor:    { value: fogColor.clone() },
      uFogDensity:  { value: fogDensity },
      uAmbientLift: { value: zone.id === 'kalima' ? 0.24 : zone.id === 'bloodcastle' ? 0.26 : 0.30 }
    };
    this.activeTerrainUni = uniforms;

    const mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: TERRAIN_VS,
      fragmentShader: TERRAIN_FS,
      uniforms
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  }

  // Mount real 1:1 MU Terrain + GPU-Instanced World Objects into targetGroup!
  async mountZone(zone, targetGroup, { fogColor, fogDensity, onReady } = {}) {
    const serial = ++this.activeSerial;
    this.activeZoneId = zone.id;
    this.activeTerrainUni = null;
    this.activeFlickerLights = [];

    const bundle = await this.loadZoneBundle(zone.id);
    if (!bundle || serial !== this.activeSerial) return false;

    // 1. Add 1-draw-call WebGL2 MU Terrain Mesh immediately!
    const terrainMesh = this.buildTerrainMesh(zone, bundle, fogColor, fogDensity);
    targetGroup.add(terrainMesh);
    onReady?.('terrain', bundle);

    // 2. Add authentic MU glowing lamp/bonfire light halos + nearest dynamic PointLights
    const { objectsJson, lightPixels } = bundle;
    const lp = lightPixels?.data;
    const lights = objectsJson.lights || [];
    // Sort lights by distance to town spawn (0, 0) so town center gets crisp real PointLights!
    const sortedLights = [...lights].sort((a, b) => (a[0]*a[0] + a[2]*a[2]) - (b[0]*b[0] + b[2]*b[2]));
    const maxDynamicLights = 8;
    for (let i = 0; i < sortedLights.length; i++) {
      const [lx, ly, lz, hex, range] = sortedLights[i];
      if (this.particleSprite) {
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.particleSprite,
            color: hex,
            transparent: true,
            opacity: 0.36,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        sp.position.set(lx, ly, lz);
        sp.scale.set(1.15, 1.15, 1);
        targetGroup.add(sp);
      }
      if (i < maxDynamicLights) {
        const pl = new THREE.PointLight(hex, 8.5, range || 18, 1.5);
        pl.position.set(lx, ly + 0.4, lz);
        targetGroup.add(pl);
        this.activeFlickerLights.push({ light: pl, base: 8.5, phase: lx * 0.4 + lz * 0.3 });
      }
    }

    // 3. Stream & GPU-instance every authentic MU ObjectN/*.glb in fast parallel batches!
    const typeEntries = Object.entries(objectsJson.types || {});
    // Prioritize town buildings / landmarks (lower count = big unique architecture) + high-impact structures first
    typeEntries.sort((a, b) => (a[1].wind - b[1].wind) || (a[1].count - b[1].count));

    const dummy = new THREE.Object3D();
    const euler = new THREE.Euler(0, 0, 0, 'YZX');
    const instColor = new THREE.Color();
    const batchSize = 14;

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

        for (const prim of asset.prims) {
          const mat = (meta.wind && !prim.isAdditive) ? this.injectWindSway(prim.material) : prim.material;
          const im = new THREE.InstancedMesh(prim.geometry, mat, count);
          im.castShadow = !prim.isAdditive && count <= 160;
          im.receiveShadow = !prim.isAdditive;
          im.frustumCulled = false;

          for (let i = 0; i < count; i++) {
            const o = i * 7;
            const wx = raw[o], wy = raw[o + 1], wz = raw[o + 2];
            const rx = raw[o + 3], ry = raw[o + 4], rz = raw[o + 5];
            const sc = raw[o + 6];

            dummy.position.set(wx, wy, wz);
            // Exact proper SO(3) conversion: P * Rz(rz) * Ry(ry) * Rx(rx) * P^-1 = Ry(rz) * Rz(-ry) * Rx(rx)
            euler.set(rx, rz, -ry, 'YZX');
            dummy.quaternion.setFromEuler(euler);
            dummy.scale.setScalar(sc);
            dummy.updateMatrix();
            im.setMatrixAt(i, dummy.matrix);

            if (!prim.isAdditive) {
              if (lp) {
                const { tx, ty } = worldToMuTile(zone.id, wx, wz);
                const ix = Math.max(0, Math.min(255, Math.floor(tx)));
                const iy = Math.max(0, Math.min(255, Math.floor(ty)));
                const li = (iy * 256 + ix) * 4;
                // Rich authentic MU TerrainLight tint on each building/tree/wall!
                const r = Math.min(1.18, 0.48 + (lp[li] / 255) * 0.72);
                const g = Math.min(1.18, 0.48 + (lp[li + 1] / 255) * 0.72);
                const b = Math.min(1.18, 0.48 + (lp[li + 2] / 255) * 0.72);
                instColor.setRGB(r, g, b);
              } else {
                instColor.setRGB(0.95, 0.95, 0.95);
              }
              im.setColorAt(i, instColor);
            }
          }
          im.instanceMatrix.needsUpdate = true;
          if (im.instanceColor) im.instanceColor.needsUpdate = true;
          targetGroup.add(im);
        }
      }
    }

    onReady?.('objects', bundle);
    return true;
  }

  update(timeSec) {
    this.windUniforms.uWindTime.value = timeSec;
    if (this.activeTerrainUni) {
      this.activeTerrainUni.uTime.value = timeSec;
    }
    for (const fl of this.activeFlickerLights) {
      fl.light.intensity = fl.base + Math.sin(timeSec * 8.5 + fl.phase) * 1.2 + Math.sin(timeSec * 15.0 + fl.phase) * 0.55;
    }
  }
}
