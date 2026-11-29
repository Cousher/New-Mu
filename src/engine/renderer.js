// AAA Pure WebGL Engine: Cook-Torrance PBR + Sobel Normal Maps + Real-Time PCF Shadows + Multi-Pass Bloom + ACES Filmic Tone Mapping
import { mat4Identity, mat4Perspective, mat4Ortho, mat4LookAt, mat4Multiply, mat4TRS, hexToRgb, terrainHeight } from './math.js';
import { buildTextures } from './textures.js';
import { buildAllMeshes, uploadMesh } from './meshes.js';
import { ZONES } from '../data/world.js';
import { CLASS_DATA } from '../data/classes.js';
import { RARITIES } from '../data/items.js';

// ==================== 1. PROCEDURAL ATMOSPHERIC SKYBOX (CLOUDS + STARS + SCATTERING) ====================
const SKY_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.9999, 1.0);
}`;

const SKY_FS = `
precision mediump float;
varying vec2 vUv;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uSunColor;
uniform vec2 uSunScreen;
uniform float uSunVis;
uniform float uYaw;
uniform float uPitch;
uniform float uTime;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.05; a *= 0.5; }
  return v;
}

void main() {
  float elev = clamp(vUv.y + uPitch * 0.42, 0.0, 1.0);
  vec3 topLin = pow(uSkyTop, vec3(2.0));
  vec3 horLin = pow(uSkyHorizon, vec3(2.0));
  vec3 sunLin = pow(uSunColor, vec3(1.8));
  vec3 col = mix(horLin * 1.15, topLin * 0.9, pow(elev, 0.58));

  // Rich horizon atmospheric scattering band
  float horizonBand = exp(-abs(elev - 0.12) * 8.5);
  col += sunLin * horizonBand * 0.24;

  // Drifting stylized dark-fantasy volumetric clouds
  if (elev > 0.06) {
    vec2 cloudUv = vec2((vUv.x - 0.5) * 2.8 + uYaw * 0.55 + uTime * 0.012, elev * 3.6);
    float c = fbm(cloudUv);
    float cloudMask = smoothstep(0.46, 0.78, c) * smoothstep(0.06, 0.30, elev) * smoothstep(0.98, 0.62, elev);
    vec3 cloudLit = mix(horLin * 1.35, sunLin * 0.95, 0.42);
    col = mix(col, cloudLit, cloudMask * 0.44);
  }

  // Crisp circular pinpoint twinkling stars near zenith
  if (elev > 0.32) {
    vec2 stUv = vec2(vUv.x * 130.0 + uYaw * 42.0, elev * 75.0);
    vec2 cell = floor(stUv);
    vec2 f = fract(stUv) - 0.5;
    float st = hash(cell);
    if (st > 0.985) {
      vec2 jitter = vec2(hash(cell + 17.3), hash(cell + 43.1)) * 0.45 - 0.225;
      float dStar = length(f - jitter);
      float pt = smoothstep(0.14, 0.02, dStar);
      float tw = 0.55 + 0.45 * sin(uTime * 3.2 + st * 90.0);
      col += vec3(0.95, 0.97, 1.0) * pt * smoothstep(0.32, 0.72, elev) * tw * 1.15;
    }
  }

  // Sun / Moon disc + corona scatter
  if (uSunVis > 0.0) {
    float d = distance(vUv, uSunScreen);
    float corona = exp(-d * 6.5) * 0.42 + exp(-d * 18.0) * 0.65;
    float disc = smoothstep(0.040, 0.018, d) * 1.35;
    col += sunLin * (corona + disc) * uSunVis;
  }

  gl_FragColor = vec4(col, 1.0);
}`;

// ==================== 2. REAL-TIME SHADOW DEPTH PASS ====================
const SHADOW_VS = `
attribute vec3 aPos;
uniform mat4 uModel;
uniform mat4 uLightVP;
varying float vDepth;
void main() {
  vec4 lp = uLightVP * uModel * vec4(aPos, 1.0);
  vDepth = lp.z * 0.5 + 0.5;
  gl_Position = lp;
}`;

const SHADOW_FS = `
precision mediump float;
varying float vDepth;
vec4 packDepth(float d) {
  vec4 enc = fract(d * vec4(1.0, 255.0, 65025.0, 16581375.0));
  enc -= enc.yzww * vec4(1.0/255.0, 1.0/255.0, 1.0/255.0, 0.0);
  return enc;
}
void main() {
  gl_FragColor = packDepth(clamp(vDepth, 0.0, 0.9999));
}`;

// ==================== 3. AAA COOK-TORRANCE PBR + NORMAL MAP + PCF SHADOWS + MU SHIMMER ====================
const PBR_VS = `
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aUv;
uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat4 uLightVP;
uniform vec2 uUvScale;
varying vec3 vWorldPos;
varying vec3 vNorm;
varying vec2 vUv;
varying vec4 vLightSpace;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  vUv = aUv * uUvScale;
  vLightSpace = uLightVP * wp;
  gl_Position = uViewProj * wp;
}`;

const PBR_FS = `
precision mediump float;
varying vec3 vWorldPos;
varying vec3 vNorm;
varying vec2 vUv;
varying vec4 vLightSpace;

uniform sampler2D uTex;
uniform sampler2D uNormTex;
uniform sampler2D uShadowMap;
uniform vec3 uColor;
uniform vec3 uEmissive;
uniform float uAlpha;
uniform float uMetallic;
uniform float uRoughness;
uniform float uBump;
uniform float uAnimMode;    // 0: standard, 1: water, 2: lava, 3: portal, 4: MU +7..+15 sheen
uniform float uEnchant;     // 0..1 MU +0..+15 shimmer intensity
uniform float uTime;
uniform float uShadowEnabled;

uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uAmbient;
uniform vec3 uFogColor;
uniform float uFogDensity;

uniform int uNumLights;
uniform vec3 uLightPos[8];
uniform vec3 uLightCol[8];
uniform float uLightRad[8];

const float PI = 3.14159265;

float unpackDepth(vec4 c) {
  return dot(c, vec4(1.0, 1.0/255.0, 1.0/65025.0, 1.0/16581375.0));
}

float calcShadow(vec4 ls, float ndl) {
  if (uShadowEnabled < 0.5) return 1.0;
  vec3 proj = ls.xyz / ls.w * 0.5 + 0.5;
  if (proj.x < 0.01 || proj.x > 0.99 || proj.y < 0.01 || proj.y > 0.99 || proj.z > 0.99) return 1.0;
  float bias = max(0.0028 * (1.0 - ndl), 0.0012);
  float sum = 0.0;
  float texel = 1.0 / 1024.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float d = unpackDepth(texture2D(uShadowMap, proj.xy + vec2(float(x), float(y)) * texel));
      sum += (proj.z - bias > d) ? 0.38 : 1.0;
    }
  }
  return sum / 9.0;
}

float D_GGX(float ndh, float rough) {
  float a = rough * rough;
  float a2 = a * a;
  float d = (ndh * ndh) * (a2 - 1.0) + 1.0;
  return a2 / max(PI * d * d, 0.0005);
}

vec3 F_Schlick(float cosT, vec3 F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosT, 0.0, 1.0), 5.0);
}

float G_Smith(float ndv, float ndl, float rough) {
  float k = ((rough + 1.0) * (rough + 1.0)) * 0.125;
  float g1 = ndv / (ndv * (1.0 - k) + k);
  float g2 = ndl / (ndl * (1.0 - k) + k);
  return g1 * g2;
}

vec3 evalPBR(vec3 N, vec3 V, vec3 L, vec3 radiance, vec3 albedo, float met, float rough, vec3 F0) {
  vec3 H = normalize(V + L);
  float ndl = max(dot(N, L), 0.0);
  float ndv = max(dot(N, V), 0.001);
  float ndh = max(dot(N, H), 0.0);
  float hdv = max(dot(H, V), 0.0);

  float NDF = D_GGX(ndh, rough);
  float G   = G_Smith(ndv, ndl, rough);
  vec3  F   = F_Schlick(hdv, F0);

  vec3 spec = (NDF * G * F) / max(4.0 * ndv * ndl, 0.001);
  vec3 kD = (vec3(1.0) - F) * (1.0 - met);
  return (kD * albedo / PI + spec) * radiance * ndl;
}

void main() {
  vec2 uv = vUv;
  vec3 extraEmissive = uEmissive;

  // Animated AAA Special Materials
  if (uAnimMode > 0.5 && uAnimMode < 1.5) {
    // 1. Flowing Fountain Water
    uv += vec2(sin(uTime * 0.9 + vUv.y * 6.0) * 0.04, uTime * 0.08);
  } else if (uAnimMode >= 1.5 && uAnimMode < 2.5) {
    // 2. Pulsing Volcanic Lava (Blood Castle)
    uv += vec2(uTime * 0.025, sin(uTime * 0.6 + vUv.x * 4.0) * 0.02);
  } else if (uAnimMode >= 2.5 && uAnimMode < 3.5) {
    // 3. Swirling Portal Energy
    uv += vec2(uTime * 0.35, -uTime * 0.55);
  }

  vec3 texRgb = texture2D(uTex, uv).rgb;
  // Convert sRGB texture to linear lighting space
  vec3 albedo = pow(texRgb * uColor, vec3(2.0));

  // Analytical Tangent-Space Normal Mapping from 512px Sobel Normal Map
  vec3 baseN = normalize(vNorm);
  vec3 upRef = abs(baseN.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 T = normalize(cross(upRef, baseN));
  vec3 B = cross(baseN, T);
  vec3 mapN = texture2D(uNormTex, uv).rgb * 2.0 - 1.0;
  vec3 N = normalize(mix(baseN, normalize(T * mapN.x + B * mapN.y + baseN * mapN.z), uBump));

  vec3 V = normalize(uCamPos - vWorldPos);
  float rough = clamp(uRoughness, 0.08, 0.96);
  float met = clamp(uMetallic, 0.0, 1.0);
  vec3 F0 = mix(vec3(0.04), albedo, met);

  // Directional Sun/Moon PBR + Real-Time 3x3 PCF Soft Shadow
  vec3 Lsun = normalize(uSunDir);
  float ndlSun = max(dot(N, Lsun), 0.0);
  float shadow = calcShadow(vLightSpace, ndlSun);
  vec3 Lo = evalPBR(N, V, Lsun, uSunColor * 2.45 * shadow, albedo, met, rough, F0);

  // Dynamic Point Lights (Torches, Chaos Forge, Spells, Portals!)
  for (int i = 0; i < 8; i++) {
    if (i >= uNumLights) break;
    vec3 toL = uLightPos[i] - vWorldPos;
    float dist = length(toL);
    if (dist < uLightRad[i]) {
      float att = clamp(1.0 - dist / uLightRad[i], 0.0, 1.0);
      att = att * att * 2.6;
      Lo += evalPBR(N, V, toL / max(dist, 0.001), uLightCol[i] * att, albedo, met, rough, F0);
    }
  }

  // Stylized Hemisphere IBL (Sky & Ground Environmental Reflections!)
  vec3 R = reflect(-V, N);
  float skyFactor = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 envDiffuse = mix(uAmbient * 0.45, uSkyHorizon * 0.85 + uAmbient * 0.65, skyFactor);
  vec3 envSpec = mix(uAmbient * 0.4, mix(uSkyHorizon, uSkyTop * 1.4, clamp(R.y * 0.5 + 0.5, 0.0, 1.0)), 1.0 - rough);
  vec3 Fenv = F_Schlick(max(dot(N, V), 0.0), F0);
  vec3 ambientCol = (albedo * envDiffuse * (1.0 - met * 0.55)) + envSpec * Fenv * (0.45 + met * 0.85);

  // Subtle Rim Light for crisp heroic 3D silhouette readability
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.6);
  ambientCol += uSkyHorizon * rim * (0.14 + met * 0.22);

  // Lava glowing crevices
  if (uAnimMode >= 1.5 && uAnimMode < 2.5) {
    float hot = smoothstep(0.28, 0.85, texRgb.r);
    float pulse = 0.85 + 0.22 * sin(uTime * 3.2 + vWorldPos.x * 0.35 + vWorldPos.z * 0.35);
    extraEmissive += vec3(1.4, 0.42, 0.06) * hot * pulse;
  }

  // Iconic MU Online Season 6 +7..+15 Flowing Diagonal Enchantment Shimmer!
  if (uEnchant > 0.05) {
    float wave = sin((vWorldPos.y * 9.0 + vWorldPos.x * 5.0) - uTime * 5.2);
    float sheen = smoothstep(0.55, 0.98, wave) * uEnchant;
    vec3 sheenCol = mix(vec3(0.45, 0.85, 1.4), vec3(1.5, 1.12, 0.35), smoothstep(0.45, 0.9, uEnchant));
    extraEmissive += sheenCol * (sheen * 0.95 + rim * uEnchant * 0.55);
  }

  vec3 color = ambientCol + Lo + extraEmissive;

  // Height-Aware Atmospheric Distance Fog with Sun In-Scattering!
  if (uFogDensity > 0.0) {
    float dist = length(uCamPos - vWorldPos);
    float heightFactor = exp(-max(0.0, vWorldPos.y) * 0.055);
    float fogAmt = clamp(1.0 - exp(-dist * dist * uFogDensity * uFogDensity * (0.65 + 0.55 * heightFactor)), 0.0, 0.92);
    float sunAlign = pow(max(dot(-V, Lsun), 0.0), 5.0);
    vec3 fogRgb = mix(pow(uFogColor, vec3(1.8)), uSunColor * 0.9, sunAlign * 0.38);
    color = mix(color, fogRgb, fogAmt);
  }

  gl_FragColor = vec4(color, uAlpha);
}`;

// ==================== 4. POST-PROCESSING: BLOOM EXTRACT, GAUSSIAN BLUR & ACES FILMIC COMPOSITE ====================
const POST_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const BLOOM_EXTRACT_FS = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uScene;
void main() {
  vec3 c = texture2D(uScene, vUv).rgb;
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float mask = smoothstep(0.68, 1.05, luma);
  gl_FragColor = vec4(c * mask * 1.15, 1.0);
}`;

const BLUR_FS = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec3 sum = texture2D(uTex, vUv).rgb * 0.227027;
  sum += texture2D(uTex, vUv + uDir * 1.3846).rgb * 0.316216;
  sum += texture2D(uTex, vUv - uDir * 1.3846).rgb * 0.316216;
  sum += texture2D(uTex, vUv + uDir * 3.2307).rgb * 0.070270;
  sum += texture2D(uTex, vUv - uDir * 3.2307).rgb * 0.070270;
  gl_FragColor = vec4(sum, 1.0);
}`;

const COMPOSITE_FS = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uBloomStrength;
uniform float uDangerVignette;

vec3 acesToneMap(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 scene = texture2D(uScene, vUv).rgb;
  vec3 bloom = texture2D(uBloom, vUv).rgb * uBloomStrength;
  vec3 col = scene + bloom;

  // ACES Filmic Tone Mapping + Gamma Correction
  col = acesToneMap(col * 1.15);
  col = pow(col, vec3(1.0 / 2.15));

  // Subtle AAA Cinematic Vignette + Low-HP Blood Pulse
  vec2 centered = vUv * 2.0 - 1.0;
  float vig = dot(centered, centered);
  col *= (1.0 - vig * 0.16);
  if (uDangerVignette > 0.01) {
    col = mix(col, vec3(0.75, 0.06, 0.06), clamp(vig * uDangerVignette * 0.45, 0.0, 0.55));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error('Shader compile error: ' + gl.getShaderInfoLog(s));
  }
  return s;
}

function createProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('Program link error: ' + gl.getProgramInfoLog(p));
  }
  return p;
}

function createFbo(gl, width, height, withDepth = false) {
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

  let rb = null;
  if (withDepth) {
    rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, width, height);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fb, tex, rb, width, height };
}

function buildTerrainMesh(gl, zoneId, size = 196, grid = 64) {
  const pos = [], norm = [], uv = [], idx = [];
  const half = size / 2, step = size / grid;
  for (let gz = 0; gz <= grid; gz++) {
    for (let gx = 0; gx <= grid; gx++) {
      const x = -half + gx * step, z = -half + gz * step;
      const y = terrainHeight(zoneId, x, z);
      const hL = terrainHeight(zoneId, x - 0.8, z);
      const hR = terrainHeight(zoneId, x + 0.8, z);
      const hD = terrainHeight(zoneId, x, z - 0.8);
      const hU = terrainHeight(zoneId, x, z + 0.8);
      let nx = hL - hR, ny = 1.6, nz = hD - hU;
      const nl = Math.hypot(nx, ny, nz) || 1;
      pos.push(x, y, z);
      norm.push(nx / nl, ny / nl, nz / nl);
      uv.push(gx * 0.72, gz * 0.72);
    }
  }
  for (let gz = 0; gz < grid; gz++) {
    for (let gx = 0; gx < grid; gx++) {
      const i = gz * (grid + 1) + gx;
      idx.push(i, i + grid + 1, i + 1, i + 1, i + grid + 1, i + grid + 2);
    }
  }
  return uploadMesh(gl, pos, norm, uv, idx);
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' })
            || canvas.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) throw new Error('WebGL no está disponible en este navegador.');
    this.gl = gl;
    this.quality = 'ultra'; // 'ultra' | 'medium'

    // Compile all AAA shaders
    this.skyProg       = createProgram(gl, SKY_VS, SKY_FS);
    this.shadowProg    = createProgram(gl, SHADOW_VS, SHADOW_FS);
    this.pbrProg       = createProgram(gl, PBR_VS, PBR_FS);
    this.bloomExtProg  = createProgram(gl, POST_VS, BLOOM_EXTRACT_FS);
    this.blurProg      = createProgram(gl, POST_VS, BLUR_FS);
    this.compositeProg = createProgram(gl, POST_VS, COMPOSITE_FS);
    this.cacheLocations();

    this.materials = buildTextures(gl);
    this.meshes = buildAllMeshes(gl);

    this.quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

    // Shadow Map FBO (1024x1024)
    this.shadowFbo = createFbo(gl, 1024, 1024, true);
    this.sceneFbo = null;
    this.bloomA = null;
    this.bloomB = null;

    this.currentZoneId = null;
    this.terrainMesh = null;
    this.zoneProps = [];
    this.zoneTorches = [];
    this.weatherParticles = [];
    this.viewProj = mat4Identity();
    this.lightVP = mat4Identity();
    this.width = canvas.width || 1280;
    this.height = canvas.height || 720;
    this.renderW = this.width;
    this.renderH = this.height;
    this.prevYaw = Math.PI;
    this.swayX = 0;

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  cacheLocations() {
    const gl = this.gl;
    this.skyLoc = {
      aPos: gl.getAttribLocation(this.skyProg, 'aPos'),
      uSkyTop: gl.getUniformLocation(this.skyProg, 'uSkyTop'),
      uSkyHorizon: gl.getUniformLocation(this.skyProg, 'uSkyHorizon'),
      uSunColor: gl.getUniformLocation(this.skyProg, 'uSunColor'),
      uSunScreen: gl.getUniformLocation(this.skyProg, 'uSunScreen'),
      uSunVis: gl.getUniformLocation(this.skyProg, 'uSunVis'),
      uYaw: gl.getUniformLocation(this.skyProg, 'uYaw'),
      uPitch: gl.getUniformLocation(this.skyProg, 'uPitch'),
      uTime: gl.getUniformLocation(this.skyProg, 'uTime')
    };
    this.shLoc = {
      aPos: gl.getAttribLocation(this.shadowProg, 'aPos'),
      uModel: gl.getUniformLocation(this.shadowProg, 'uModel'),
      uLightVP: gl.getUniformLocation(this.shadowProg, 'uLightVP')
    };
    const p = this.pbrProg;
    this.loc = {
      aPos: gl.getAttribLocation(p, 'aPos'),
      aNorm: gl.getAttribLocation(p, 'aNorm'),
      aUv: gl.getAttribLocation(p, 'aUv'),
      uModel: gl.getUniformLocation(p, 'uModel'),
      uViewProj: gl.getUniformLocation(p, 'uViewProj'),
      uLightVP: gl.getUniformLocation(p, 'uLightVP'),
      uUvScale: gl.getUniformLocation(p, 'uUvScale'),
      uTex: gl.getUniformLocation(p, 'uTex'),
      uNormTex: gl.getUniformLocation(p, 'uNormTex'),
      uShadowMap: gl.getUniformLocation(p, 'uShadowMap'),
      uColor: gl.getUniformLocation(p, 'uColor'),
      uEmissive: gl.getUniformLocation(p, 'uEmissive'),
      uAlpha: gl.getUniformLocation(p, 'uAlpha'),
      uMetallic: gl.getUniformLocation(p, 'uMetallic'),
      uRoughness: gl.getUniformLocation(p, 'uRoughness'),
      uBump: gl.getUniformLocation(p, 'uBump'),
      uAnimMode: gl.getUniformLocation(p, 'uAnimMode'),
      uEnchant: gl.getUniformLocation(p, 'uEnchant'),
      uTime: gl.getUniformLocation(p, 'uTime'),
      uShadowEnabled: gl.getUniformLocation(p, 'uShadowEnabled'),
      uCamPos: gl.getUniformLocation(p, 'uCamPos'),
      uSunDir: gl.getUniformLocation(p, 'uSunDir'),
      uSunColor: gl.getUniformLocation(p, 'uSunColor'),
      uSkyTop: gl.getUniformLocation(p, 'uSkyTop'),
      uSkyHorizon: gl.getUniformLocation(p, 'uSkyHorizon'),
      uAmbient: gl.getUniformLocation(p, 'uAmbient'),
      uFogColor: gl.getUniformLocation(p, 'uFogColor'),
      uFogDensity: gl.getUniformLocation(p, 'uFogDensity'),
      uNumLights: gl.getUniformLocation(p, 'uNumLights'),
      uLightPos: gl.getUniformLocation(p, 'uLightPos'),
      uLightCol: gl.getUniformLocation(p, 'uLightCol'),
      uLightRad: gl.getUniformLocation(p, 'uLightRad')
    };
    this.postLoc = {
      extPos: gl.getAttribLocation(this.bloomExtProg, 'aPos'),
      extScene: gl.getUniformLocation(this.bloomExtProg, 'uScene'),
      blurPos: gl.getAttribLocation(this.blurProg, 'aPos'),
      blurTex: gl.getUniformLocation(this.blurProg, 'uTex'),
      blurDir: gl.getUniformLocation(this.blurProg, 'uDir'),
      compPos: gl.getAttribLocation(this.compositeProg, 'aPos'),
      compScene: gl.getUniformLocation(this.compositeProg, 'uScene'),
      compBloom: gl.getUniformLocation(this.compositeProg, 'uBloom'),
      compStrength: gl.getUniformLocation(this.compositeProg, 'uBloomStrength'),
      compDanger: gl.getUniformLocation(this.compositeProg, 'uDangerVignette')
    };
  }

  resize(w, h) {
    const gl = this.gl;
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality === 'ultra' ? 1.75 : 1.15);
    this.width = Math.max(320, Math.floor(w));
    this.height = Math.max(240, Math.floor(h));
    this.renderW = Math.floor(this.width * dpr);
    this.renderH = Math.floor(this.height * dpr);
    this.canvas.width = this.renderW;
    this.canvas.height = this.renderH;

    // Recreate offscreen HDR/Bloom FBOs cleanly
    const dispose = f => {
      if (!f) return;
      gl.deleteFramebuffer(f.fb); gl.deleteTexture(f.tex);
      if (f.rb) gl.deleteRenderbuffer(f.rb);
    };
    dispose(this.sceneFbo); dispose(this.bloomA); dispose(this.bloomB);
    this.sceneFbo = createFbo(gl, this.renderW, this.renderH, true);
    const bw = Math.max(160, Math.floor(this.renderW / 2));
    const bh = Math.max(120, Math.floor(this.renderH / 2));
    this.bloomA = createFbo(gl, bw, bh, false);
    this.bloomB = createFbo(gl, bw, bh, false);
  }

  toggleQuality() {
    this.quality = this.quality === 'ultra' ? 'medium' : 'ultra';
    this.resize(this.width, this.height);
    return this.quality;
  }

  loadZone(zoneId) {
    if (this.currentZoneId === zoneId) return;
    this.currentZoneId = zoneId;
    this.terrainMesh = buildTerrainMesh(this.gl, zoneId, 196, 64);
    this.zoneProps = [];
    this.zoneTorches = [];
    this.buildArchitecture(zoneId);
    this.weatherParticles = [];
    for (let i = 0; i < 110; i++) {
      this.weatherParticles.push({
        x: (Math.random() - 0.5) * 90,
        y: Math.random() * 18 + 0.5,
        z: (Math.random() - 0.5) * 90,
        spd: 0.6 + Math.random() * 1.4,
        phase: Math.random() * 6.28
      });
    }
  }

  addProp(mesh, tex, x, y, z, sx, sy, sz, color = [1,1,1], opts = {}) {
    this.zoneProps.push({
      mesh, tex, x, y, z,
      rx: opts.rx || 0, ry: opts.ry || 0, rz: opts.rz || 0,
      sx, sy, sz, color,
      emissive: opts.emissive || [0,0,0],
      uvScale: opts.uvScale || [1,1],
      metallic: opts.metallic ?? 0.1,
      roughness: opts.roughness ?? 0.65,
      bump: opts.bump ?? 0.65,
      anim: opts.anim || 0,
      enchant: opts.enchant || 0,
      alpha: opts.alpha ?? 1.0,
      spin: opts.spin || 0,
      bob: opts.bob || 0,
      castShadow: opts.castShadow ?? true
    });
  }

  addBrazier(x, z, color = [1.0, 0.58, 0.16]) {
    const y = terrainHeight(this.currentZoneId, x, z);
    this.addProp('taperCyl', 'darkstone', x, y + 1.05, z, 0.72, 2.1, 0.72, [0.55, 0.52, 0.50], { roughness: 0.78 });
    this.addProp('cyl', 'metal', x, y + 2.18, z, 1.05, 0.34, 1.05, [0.30, 0.28, 0.26], { metallic: 0.85, roughness: 0.38 });
    this.addProp('oct', 'metal', x, y + 2.75, z, 0.55, 0.92, 0.55, color, { emissive: color.map(c => c * 1.35), spin: 2.4, bob: 0.14, castShadow: false });
    this.zoneTorches.push({ x, y: y + 3.4, z, color, rad: 25 });
  }

  addTree(x, z, leafColor = [0.18, 0.42, 0.20], scale = 1.0) {
    const y = terrainHeight(this.currentZoneId, x, z);
    this.addProp('taperCyl', 'wood', x, y + 2.2 * scale, z, 0.85 * scale, 4.6 * scale, 0.85 * scale, [0.58, 0.44, 0.32], { roughness: 0.88, bump: 0.8 });
    this.addProp('cone', 'grass', x, y + 4.8 * scale, z, 3.8 * scale, 3.8 * scale, 3.8 * scale, leafColor, { roughness: 0.82 });
    this.addProp('cone', 'grass', x, y + 6.9 * scale, z, 2.9 * scale, 3.4 * scale, 2.9 * scale, leafColor.map(c => c * 1.12), { roughness: 0.80 });
    this.addProp('cone', 'grass', x, y + 8.7 * scale, z, 1.9 * scale, 2.5 * scale, 1.9 * scale, leafColor.map(c => c * 1.24), { roughness: 0.78 });
  }

  buildArchitecture(zoneId) {
    const z = ZONES[zoneId];
    if (!z) return;

    if (zoneId === 'lorencia') {
      // Hand-laid Cobblestone Plaza & Grand Roads
      this.addProp('box', 'cobble', 0, 0.04, 0, 40, 0.16, 40, [1.0, 0.96, 0.90], { uvScale: [13, 13], roughness: 0.72, bump: 0.9, castShadow: false });
      this.addProp('box', 'cobble', 0, 0.03, -38, 9.5, 0.12, 42, [0.95, 0.91, 0.85], { uvScale: [3, 14], roughness: 0.74, bump: 0.85, castShadow: false });
      this.addProp('box', 'cobble', 38, 0.03, 0, 42, 0.12, 9.5, [0.95, 0.91, 0.85], { uvScale: [14, 3], roughness: 0.74, bump: 0.85, castShadow: false });
      this.addProp('box', 'cobble', -38, 0.03, 0, 42, 0.12, 9.5, [0.95, 0.91, 0.85], { uvScale: [14, 3], roughness: 0.74, bump: 0.85, castShadow: false });

      // Iconic Lorencia Multi-Tiered Animated Water Fountain & Floating Golden Relic
      this.addProp('cyl', 'wall', 0, 0.45, -6.5, 6.2, 0.85, 6.2, [0.86, 0.82, 0.76], { uvScale: [4, 1], roughness: 0.65, bump: 0.85 });
      this.addProp('disc', 'ice', 0, 0.90, -6.5, 2.75, 1, 2.75, [0.28, 0.78, 1.0], { emissive: [0.06, 0.25, 0.42], metallic: 0.25, roughness: 0.12, anim: 1, castShadow: false });
      this.addProp('taperCyl', 'wall', 0, 2.5, -6.5, 1.25, 3.6, 1.25, [0.90, 0.85, 0.78], { roughness: 0.58 });
      this.addProp('ring', 'metal', 0, 4.9, -6.5, 1.45, 1, 1.45, [1.0, 0.82, 0.34], { emissive: [0.65, 0.45, 0.12], metallic: 0.9, roughness: 0.2, spin: 1.3, castShadow: false });
      this.addProp('oct', 'metal', 0, 5.4, -6.5, 0.95, 1.45, 0.95, [1.0, 0.85, 0.38], { emissive: [1.05, 0.72, 0.22], metallic: 0.9, roughness: 0.18, spin: -1.6, bob: 0.22, castShadow: false });

      // Lorencia Tavern & Auction Hall (East side — Terracotta Shingle Roof + Warm Glowing Windows!)
      this.addProp('box', 'wall', 17.5, 3.2, 6, 9.5, 6.4, 12, [0.92, 0.88, 0.82], { uvScale: [3, 2], roughness: 0.76, bump: 0.85 });
      this.addProp('cone', 'roof', 17.5, 8.6, 6, 13.5, 4.6, 15.0, [0.95, 0.85, 0.80], { ry: Math.PI / 4, uvScale: [4, 4], roughness: 0.68, bump: 0.85 });
      this.addProp('box', 'metal', 12.7, 3.4, 4.2, 0.18, 2.0, 1.8, [1.0, 0.82, 0.36], { emissive: [1.25, 0.82, 0.25], castShadow: false });
      this.addProp('box', 'metal', 12.7, 3.4, 8.2, 0.18, 2.0, 1.8, [1.0, 0.82, 0.36], { emissive: [1.25, 0.82, 0.25], castShadow: false });
      this.zoneTorches.push({ x: 11.8, y: 3.6, z: 6.0, color: [1.0, 0.72, 0.32], rad: 22 });

      // Chaos Goblin Arcane Forge Pavilion (West side — Spinning Chaos Machine Rings!)
      this.addProp('cyl', 'darkstone', -13.5, 0.45, 3, 5.6, 0.9, 5.6, [0.68, 0.64, 0.62], { uvScale: [3, 1], roughness: 0.75 });
      this.addProp('ring', 'metal', -13.5, 2.35, 3, 1.85, 1, 1.85, [1.0, 0.78, 0.24], { emissive: [0.85, 0.45, 0.12], metallic: 0.9, roughness: 0.2, rx: 0.4, spin: 2.2, castShadow: false });
      this.addProp('oct', 'metal', -13.5, 2.45, 3, 1.15, 1.55, 1.15, [1.0, 0.82, 0.28], { emissive: [1.35, 0.72, 0.18], metallic: 0.95, roughness: 0.15, spin: -2.8, bob: 0.22, castShadow: false });
      this.zoneTorches.push({ x: -13.5, y: 3.6, z: 3, color: [1.0, 0.62, 0.18], rad: 26 });

      // Grand Gothic Castle Gate Archway (North) with Twin Towers, Battlements & Banners!
      for (const sx of [-7.0, 7.0]) {
        this.addProp('cyl', 'wall', sx, 5.6, -18, 4.2, 11.2, 4.2, [0.88, 0.84, 0.78], { uvScale: [3, 4], roughness: 0.76, bump: 0.9 });
        this.addProp('cone', 'roof', sx, 13.4, -18, 5.0, 4.8, 5.0, [0.55, 0.42, 0.48], { uvScale: [3, 3], roughness: 0.65 });
        this.addProp('box', 'metal', sx, 6.2, -15.8, 1.2, 3.4, 0.12, [0.76, 0.16, 0.18], { emissive: [0.16, 0.03, 0.03], roughness: 0.75 });
      }
      this.addProp('arch', 'wall', 0, 5.4, -18, 6.6, 5.2, 5.6, [0.86, 0.82, 0.76], { uvScale: [4, 2], roughness: 0.74, bump: 0.9 });
      this.addProp('box', 'wall', 0, 10.6, -18, 14.5, 1.6, 2.8, [0.84, 0.80, 0.74], { uvScale: [5, 1], roughness: 0.76, bump: 0.85 });

      // Warm Medieval Plaza Braziers
      [[-9.5,-9.5],[9.5,-9.5],[-9.5,14],[9.5,14],[0,-16.5]].forEach(([tx, tz]) => this.addBrazier(tx, tz, [1.0, 0.56, 0.18]));

      // Surrounding Dark-Fantasy Pines & Boulders
      const trees = [[26,28],[32,35],[48,12],[52,-18],[28,-46],[-26,30],[-48,26],[-50,-16],[-28,-48],[56,34],[-54,-44],[24,-24],[-24,-26],[46,40],[-44,44]];
      trees.forEach(([tx, tz], i) => this.addTree(tx, tz, [0.20, 0.40 + (i % 3) * 0.05, 0.18], 1.15 + (i % 3) * 0.25));
    } else if (zoneId === 'noria') {
      this.addProp('cyl', 'cobble', 0, 0.06, 0, 34, 0.2, 34, [0.84, 0.96, 0.88], { uvScale: [11, 11], roughness: 0.68, bump: 0.85, castShadow: false });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const x = Math.cos(a) * 14.5, zz = Math.sin(a) * 14.5;
        this.addProp('taperCyl', 'wall', x, 3.4, zz, 1.4, 6.8, 1.4, [0.78, 0.90, 0.84], { roughness: 0.65 });
        this.addProp('crystal', 'ice', x, 6.8, zz, 1.5, 1.6, 1.5, [0.30, 1.0, 0.65], { emissive: [0.26, 1.15, 0.58], metallic: 0.3, roughness: 0.15, spin: 0.9, castShadow: false });
      }
      this.zoneTorches.push({ x: 0, y: 6.5, z: 0, color: [0.35, 1.0, 0.65], rad: 38 });
      this.addBrazier(11, 2, [1.0, 0.72, 0.2]);
      for (let i = 0; i < 24; i++) {
        const a = i * 1.9, d = 24 + (i % 5) * 11;
        this.addTree(Math.cos(a) * d, Math.sin(a) * d, [0.12, 0.56, 0.38], 1.45 + (i % 3) * 0.35);
      }
    } else if (zoneId === 'devias') {
      this.addProp('box', 'ice', 0, 0.05, 0, 36, 0.16, 36, [0.88, 0.96, 1.0], { uvScale: [10, 10], metallic: 0.25, roughness: 0.16, bump: 0.75, castShadow: false });
      for (const [tx, tz] of [[-16,-16],[16,-16],[-16,16],[16,16]]) {
        this.addProp('cyl', 'wall', tx, 6.5, tz, 4.4, 13.0, 4.4, [0.82, 0.89, 0.98], { uvScale: [3, 4], roughness: 0.62 });
        this.addProp('cone', 'ice', tx, 15.6, tz, 5.4, 5.8, 5.4, [0.55, 0.88, 1.0], { emissive: [0.12, 0.36, 0.62], metallic: 0.3, roughness: 0.14 });
      }
      this.addProp('arch', 'ice', 0, 4.5, -16, 7.5, 5.5, 5.0, [0.68, 0.92, 1.0], { emissive: [0.08, 0.25, 0.45], roughness: 0.18 });
      for (const [bx, bz] of [[-8,-8],[8,-8],[-8,8],[8,8]]) this.addBrazier(bx, bz, [0.35, 0.86, 1.0]);
      for (let i = 0; i < 18; i++) {
        const a = i * 2.1, d = 28 + (i % 4) * 12;
        this.addProp('crystal', 'ice', Math.cos(a) * d, 0, Math.sin(a) * d, 3.2, 5.6, 3.2, [0.68, 0.90, 1.0], { roughness: 0.16 });
      }
    } else if (zoneId === 'bloodcastle') {
      // Dramatic Gothic Blood Castle Bridge over Animated Molten Lava Chasm!
      this.addProp('box', 'darkstone', 0, -0.35, 10, 18.8, 0.9, 130, [0.78, 0.68, 0.66], { uvScale: [4, 28], roughness: 0.72, bump: 0.92, castShadow: false });
      for (let bz = 48; bz >= -42; bz -= 18) {
        this.addProp('cyl', 'darkstone', -8.5, 2.2, bz, 1.5, 4.6, 1.5, [0.52, 0.42, 0.44], { roughness: 0.75 });
        this.addProp('cyl', 'darkstone',  8.5, 2.2, bz, 1.5, 4.6, 1.5, [0.52, 0.42, 0.44], { roughness: 0.75 });
        this.addProp('arch', 'darkstone', 0, 4.2, bz, 8.8, 6.2, 4.2, [0.54, 0.44, 0.46], { uvScale: [4, 2], roughness: 0.74, bump: 0.88 });
        this.addBrazier(-8.4, bz + 4, [1.0, 0.34, 0.12]);
        this.addBrazier( 8.4, bz + 4, [1.0, 0.34, 0.12]);
      }
      // Archangel Sanctuary Altar at far end
      this.addProp('cyl', 'wall', 0, 1.0, -52, 16, 2.0, 16, [0.72, 0.60, 0.56], { uvScale: [4, 1], roughness: 0.68 });
      this.addProp('ring', 'metal', 0, 7.2, -52, 3.4, 1, 3.4, [1.0, 0.84, 0.32], { emissive: [1.1, 0.78, 0.18], rx: 0.5, spin: 1.4, castShadow: false });
      this.addProp('oct', 'metal', 0, 7.6, -52, 2.0, 3.6, 2.0, [1.0, 0.90, 0.42], { emissive: [1.4, 0.95, 0.25], spin: -1.4, bob: 0.35, castShadow: false });
    } else if (zoneId === 'kalima') {
      this.addProp('cyl', 'rune', 0, 0.06, -10, 58, 0.2, 58, [0.92, 0.84, 1.0], { uvScale: [12, 12], roughness: 0.45, bump: 0.8, castShadow: false });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x = Math.cos(a) * 26, zz = -10 + Math.sin(a) * 26;
        this.addProp('taperCyl', 'darkstone', x, 6.8, zz, 3.0, 13.6, 3.0, [0.46, 0.38, 0.62], { uvScale: [2, 4], roughness: 0.62 });
        this.addProp('crystal', 'ice', x, 13.6, zz, 1.8, 2.2, 1.8, [0.76, 0.36, 1.0], { emissive: [0.92, 0.30, 1.35], spin: 1.2, castShadow: false });
      }
      this.addBrazier(-10, -28, [0.85, 0.32, 1.0]);
      this.addBrazier(10, -28, [0.85, 0.32, 1.0]);
      this.addBrazier(0, 18, [1.0, 0.72, 0.25]);
    } else if (zoneId === 'kanturu') {
      this.addProp('box', 'darkstone', 0, 0.05, -6, 68, 0.16, 76, [0.76, 0.86, 0.94], { uvScale: [14, 14], roughness: 0.42, metallic: 0.25, castShadow: false });
      for (const [px, pz] of [[-24,-24],[24,-24],[-24,18],[24,18],[0,-42]]) {
        this.addProp('cyl', 'metal', px, 7.0, pz, 3.2, 14.0, 3.2, [0.42, 0.58, 0.72], { metallic: 0.78, roughness: 0.32 });
        this.addProp('crystal', 'ice', px, 14.0, pz, 2.4, 3.0, 2.4, [0.30, 0.94, 1.0], { emissive: [0.25, 0.95, 1.35], spin: 1.2, castShadow: false });
      }
      this.addBrazier(-14, -30, [0.22, 1.0, 0.72]);
      this.addBrazier(20, -10, [0.25, 0.88, 1.0]);
    } else if (zoneId === 'loren_pvp') {
      this.addProp('cyl', 'cobble', 0, 0.06, 0, 74, 0.2, 74, [0.94, 0.88, 0.80], { uvScale: [18, 18], roughness: 0.7, bump: 0.88, castShadow: false });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const x = Math.cos(a) * 58, zz = Math.sin(a) * 58;
        this.addProp('box', 'wall', x, 6.0, zz, 9.2, 12.0, 3.6, [0.82, 0.74, 0.66], { ry: -a + Math.PI / 2, uvScale: [2, 3], roughness: 0.76 });
      }
      this.addBrazier(-12, 0, [0.28, 0.70, 1.0]);
      this.addBrazier(12, 0, [1.0, 0.28, 0.24]);
    }
  }

  bindMesh(mesh, posLoc, normLoc = -1, uvLoc = -1) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);

    if (normLoc >= 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.norm);
      gl.enableVertexAttribArray(normLoc);
      gl.vertexAttribPointer(normLoc, 3, gl.FLOAT, false, 0, 0);
    }
    if (uvLoc >= 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uv);
      gl.enableVertexAttribArray(uvLoc);
      gl.vertexAttribPointer(uvLoc, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
  }

  drawMesh(mesh, texKey, modelMat, color = [1,1,1], opts = {}) {
    const gl = this.gl;
    if (this._shadowPass) {
      if (opts.castShadow === false) return;
      this.bindMesh(mesh, this.shLoc.aPos);
      gl.uniformMatrix4fv(this.shLoc.uModel, false, modelMat);
      gl.drawElements(gl.TRIANGLES, mesh.count, mesh.idxType, 0);
      return;
    }

    this.bindMesh(mesh, this.loc.aPos, this.loc.aNorm, this.loc.aUv);
    const mat = this.materials[texKey] || this.materials.metal;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mat.albedo);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, mat.normal);

    gl.uniformMatrix4fv(this.loc.uModel, false, modelMat);
    gl.uniform3fv(this.loc.uColor, color);
    gl.uniform3fv(this.loc.uEmissive, opts.emissive || [0,0,0]);
    gl.uniform1f(this.loc.uAlpha, opts.alpha ?? 1.0);
    gl.uniform1f(this.loc.uMetallic, opts.metallic ?? 0.25);
    gl.uniform1f(this.loc.uRoughness, opts.roughness ?? 0.52);
    gl.uniform1f(this.loc.uBump, opts.bump ?? 0.55);
    gl.uniform1f(this.loc.uAnimMode, opts.anim || 0);
    gl.uniform1f(this.loc.uEnchant, opts.enchant || 0);
    gl.uniform2fv(this.loc.uUvScale, opts.uvScale || [1,1]);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.idxType, 0);
  }

  // Sculpted AAA Creatures, Heroes, Bosses & Multi-Feather MU Season 6 Wings!
  drawHumanoid(x, y, z, yaw, scale, bodyCol, accentCol, walkPhase, swingPhase, opts = {}) {
    const s = scale || 1;
    const bob = Math.abs(Math.sin(walkPhase)) * 0.14 * s;
    const legA = Math.sin(walkPhase) * 0.52;
    const armA = Math.sin(walkPhase + Math.PI) * 0.42 + swingPhase * 1.35;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);

    const local = (lx, ly, lz, rx, ry, rz, sx, sy2, sz) => {
      const wx = x + (lx * cy + lz * sy) * s;
      const wz = z + (-lx * sy + lz * cy) * s;
      const wy = y + ly * s + bob;
      return mat4TRS(wx, wy, wz, rx, yaw + ry, rz, sx * s, sy2 * s, sz * s);
    };

    const flash = opts.hitFlash > 0 ? [0.95, 0.25, 0.20] : [0, 0, 0];
    const armorMet = { metallic: 0.72, roughness: 0.34, bump: 0.45, emissive: flash };

    if (opts.shape === 'crystal') {
      this.drawMesh(this.meshes.crystal, 'ice', mat4TRS(x, y, z, 0, walkPhase * 0.35, 0, 2.2 * s, 2.6 * s, 2.2 * s), bodyCol, {
        emissive: [0.22, 0.78, 1.05], metallic: 0.35, roughness: 0.14, alpha: 0.94
      });
      return;
    }

    if (opts.shape === 'dragon') {
      // Sculpted Dragon / Selupan: muscular capsule torso, neck, snout, curved horns, dorsal spines, tail & sculpted multi-feather wings!
      const drMet = { metallic: 0.42, roughness: 0.42, emissive: flash };
      this.drawMesh(this.meshes.capsule, 'metal', local(0, 1.38, 0.0, Math.PI / 2, 0, 0, 1.65, 1.45, 1.35), bodyCol, drMet);
      this.drawMesh(this.meshes.capsule, 'metal', local(0, 1.78, 0.95, 0.65, 0, 0, 0.95, 0.85, 0.95), bodyCol, drMet);
      this.drawMesh(this.meshes.sphere,  'metal', local(0, 2.08, 1.45, 0, 0, 0, 0.95, 0.78, 1.25), bodyCol, drMet);
      // Curved Dragon Horns & Dorsal Spines
      this.drawMesh(this.meshes.horn, 'metal', local(-0.26, 2.32, 1.20, -0.4, -0.35,  0.32, 0.65, 0.78, 0.65), accentCol, { metallic: 0.65, roughness: 0.32 });
      this.drawMesh(this.meshes.horn, 'metal', local( 0.26, 2.32, 1.20, -0.4,  0.35, -0.32, -0.65, 0.78, 0.65), accentCol, { metallic: 0.65, roughness: 0.32 });
      this.drawMesh(this.meshes.cone, 'metal', local(0, 1.88, -0.35, -0.2, 0, 0, 0.32, 0.62, 0.42), accentCol, drMet);
      this.drawMesh(this.meshes.cone, 'metal', local(0, 1.28, -1.75, -1.25, 0, 0, 0.50, 1.95, 0.50), accentCol, drMet);
      // Sculpted Swept Flapping Dragon Wings
      const flap = Math.sin(walkPhase * 1.8 + performance.now() * 0.005) * 0.38;
      this.drawMesh(this.meshes.wing, 'metal', local( 0.35, 1.65, 0.1, 0.15, -0.25,  0.12 + flap, 1.45, 1.25, 1.25), accentCol, { metallic: 0.5, roughness: 0.38, emissive: accentCol.map(c => c * 0.28) });
      this.drawMesh(this.meshes.wing, 'metal', local(-0.35, 1.65, 0.1, 0.15,  0.25, -0.12 - flap, -1.45, 1.25, 1.25), accentCol, { metallic: 0.5, roughness: 0.38, emissive: accentCol.map(c => c * 0.28) });
      // Blazing Dragon Eyes
      const eyeEm = { emissive: [1.8, 1.35, 0.15], castShadow: false };
      this.drawMesh(this.meshes.sphere, 'metal', local(-0.24, 2.16, 1.92, 0, 0, 0, 0.17, 0.13, 0.14), [1, 0.95, 0.25], eyeEm);
      this.drawMesh(this.meshes.sphere, 'metal', local( 0.24, 2.16, 1.92, 0, 0, 0, 0.17, 0.13, 0.14), [1, 0.95, 0.25], eyeEm);
      return;
    }

    const bulk = opts.shape === 'brute' || opts.shape === 'boss' ? 1.25 : 1.0;
    const bossEm = opts.shape === 'boss' ? accentCol.map(c => c * 0.24) : flash;
    const matBody = { metallic: 0.68, roughness: 0.38, bump: 0.5, emissive: bossEm };
    const matTrim = { metallic: 0.88, roughness: 0.24, bump: 0.4, emissive: bossEm, enchant: opts.shape === 'boss' ? 0.65 : 0 };

    // Legs / Flowing Caster Robe
    if (opts.shape === 'caster') {
      this.drawMesh(this.meshes.taperCyl, 'metal', local(0, 0.72, 0, 0, 0, 0, 1.05 * bulk, 1.38, 1.05 * bulk), bodyCol.map(c => c * 0.85), { metallic: 0.2, roughness: 0.68, emissive: bossEm });
    } else {
      this.drawMesh(this.meshes.capsule, 'metal', local(-0.25 * bulk, 0.54, 0, legA, 0, 0, 0.52 * bulk, 0.82, 0.54 * bulk), bodyCol.map(c => c * 0.8), matBody);
      this.drawMesh(this.meshes.capsule, 'metal', local( 0.25 * bulk, 0.54, 0, -legA, 0, 0, 0.52 * bulk, 0.82, 0.54 * bulk), bodyCol.map(c => c * 0.8), matBody);
    }

    // Sculpted Armored Cuirass + Radiant Chest Core + Rounded Warcraft Pauldrons!
    this.drawMesh(this.meshes.capsule, 'metal', local(0, 1.44, 0, 0, 0, 0, 1.22 * bulk, 0.88, 0.88 * bulk), bodyCol, matBody);
    this.drawMesh(this.meshes.oct, 'metal', local(0, 1.54, 0.34 * bulk, 0, 0, 0, 0.26 * bulk, 0.36 * bulk, 0.16), accentCol, { emissive: accentCol.map(c => c * 1.1), metallic: 0.9, roughness: 0.15, castShadow: false });
    this.drawMesh(this.meshes.sphere, 'metal', local(-0.64 * bulk, 1.80, 0, 0, 0, 0, 0.58 * bulk, 0.52 * bulk, 0.58 * bulk), accentCol, matTrim);
    this.drawMesh(this.meshes.sphere, 'metal', local( 0.64 * bulk, 1.80, 0, 0, 0, 0, 0.58 * bulk, 0.52 * bulk, 0.58 * bulk), accentCol, matTrim);
    if (opts.shape === 'boss' || opts.shape === 'brute') {
      this.drawMesh(this.meshes.horn, 'metal', local(-0.74 * bulk, 1.98, 0, 0, 0,  0.48,  0.52 * bulk, 0.68 * bulk, 0.52 * bulk), accentCol, matTrim);
      this.drawMesh(this.meshes.horn, 'metal', local( 0.74 * bulk, 1.98, 0, 0, 0, -0.48, -0.52 * bulk, 0.68 * bulk, 0.52 * bulk), accentCol, matTrim);
    }

    // Smooth Armored Helmet + Curved Boss Horns + Glowing Visor Eyes
    this.drawMesh(this.meshes.sphere, 'metal', local(0, 2.22, 0, 0, 0, 0, 0.58 * bulk, 0.62 * bulk, 0.58 * bulk), accentCol.map(c => c * 0.92), matTrim);
    if (opts.shape === 'boss' || opts.shape === 'caster') {
      this.drawMesh(this.meshes.horn, 'metal', local(-0.22 * bulk, 2.42, 0, -0.2, 0,  0.35,  0.48 * bulk, 0.72 * bulk, 0.48 * bulk), accentCol, matTrim);
      this.drawMesh(this.meshes.horn, 'metal', local( 0.22 * bulk, 2.42, 0, -0.2, 0, -0.35, -0.48 * bulk, 0.72 * bulk, 0.48 * bulk), accentCol, matTrim);
    }
    const eyeCol = opts.isNpc ? [0.4, 0.96, 1.0] : [1.0, 0.36, 0.16];
    this.drawMesh(this.meshes.sphere, 'metal', local(-0.12 * bulk, 2.24, 0.27 * bulk, 0, 0, 0, 0.11, 0.08, 0.08), eyeCol, { emissive: eyeCol.map(c => c * 1.6), castShadow: false });
    this.drawMesh(this.meshes.sphere, 'metal', local( 0.12 * bulk, 2.24, 0.27 * bulk, 0, 0, 0, 0.11, 0.08, 0.08), eyeCol, { emissive: eyeCol.map(c => c * 1.6), castShadow: false });

    // Sculpted Arms + Broadsword / Glowing Raid Staff
    this.drawMesh(this.meshes.capsule, 'metal', local(-0.64 * bulk, 1.36, 0.08, -armA * 0.45, 0, 0, 0.40 * bulk, 0.72, 0.40 * bulk), bodyCol, matBody);
    this.drawMesh(this.meshes.capsule, 'metal', local( 0.64 * bulk, 1.36, 0.12, -armA, 0, 0, 0.40 * bulk, 0.72, 0.40 * bulk), bodyCol, matBody);
    this.drawMesh(this.meshes.swordBlade, 'metal', local(0.68 * bulk, 1.15, 0.62, 0.65 - armA, 0, 0, 1.35 * bulk, 1.55 * bulk, 1.35 * bulk), accentCol, {
      metallic: 0.92, roughness: 0.18, emissive: accentCol.map(c => c * 0.45), enchant: opts.shape === 'boss' ? 0.9 : 0.3
    });
    if (opts.shape === 'boss' || opts.shape === 'caster') {
      this.drawMesh(this.meshes.oct, 'metal', local(0.68 * bulk, 2.15, 1.25, 0, performance.now() * 0.004, 0, 0.36, 0.48, 0.36), accentCol, { emissive: accentCol.map(c => c * 1.5), castShadow: false });
    }

    // TRUE SCULPTED MULTI-FEATHER MU SEASON 6 WINGS!
    if (opts.wings) {
      const wCol = opts.wingColor || accentCol;
      const wOpts = {
        metallic: 0.72, roughness: 0.22, alpha: 0.92,
        emissive: wCol.map(c => c * 0.68), enchant: 0.75, castShadow: true
      };
      const flap = Math.sin(walkPhase * 1.2 + performance.now() * 0.0045) * 0.24;
      this.drawMesh(this.meshes.wing, 'metal', local( 0.22 * bulk, 1.72, -0.32, 0.12, -0.30 - flap,  0.05,  1.28 * bulk, 1.28 * bulk, 1.28 * bulk), wCol, wOpts);
      this.drawMesh(this.meshes.wing, 'metal', local(-0.22 * bulk, 1.72, -0.32, 0.12,  0.30 + flap, -0.05, -1.28 * bulk, 1.28 * bulk, 1.28 * bulk), wCol, wOpts);
    }

    // Sovereign Floating Raid Boss Crown Halo
    if (opts.shape === 'boss') {
      this.drawMesh(this.meshes.ring, 'metal', local(0, 2.75, 0, 0.15, performance.now() * 0.0025, 0, 0.75, 1, 0.75), [1.0, 0.85, 0.25], { emissive: [1.3, 0.9, 0.18], castShadow: false });
      this.drawMesh(this.meshes.oct, 'metal', local(0, 3.05, 0, 0, -performance.now() * 0.003, 0, 0.42, 0.68, 0.42), [1, 0.88, 0.3], { emissive: [1.5, 1.05, 0.2], castShadow: false });
    }
  }

  // AAA First-Person Sculpted Weapons + Armored Gauntlet + Dynamic Turn Sway + MU +15 Shimmer!
  drawFirstPersonViewmodel(state, timeSec) {
    const gl = this.gl;
    gl.clear(gl.DEPTH_BUFFER_BIT);

    const aspect = this.width / this.height;
    const vmProj = mat4Perspective(56 * Math.PI / 180, aspect, 0.04, 25);
    const vp = mat4Multiply(vmProj, mat4Identity());

    gl.uniformMatrix4fv(this.loc.uViewProj, false, vp);
    gl.uniform3fv(this.loc.uCamPos, [0, 0, 0]);
    gl.uniform1f(this.loc.uFogDensity, 0.0);
    gl.uniform1f(this.loc.uShadowEnabled, 0.0);
    // Heroic studio rim & key light on first-person weapons
    gl.uniform3fv(this.loc.uSunDir, [0.42, 0.72, 0.56]);
    gl.uniform3fv(this.loc.uSunColor, [1.0, 0.94, 0.86]);
    gl.uniform3fv(this.loc.uAmbient, [0.45, 0.42, 0.40]);

    const cls = state.classData;
    const weapon = state.equipment.weapon;
    const plus = weapon ? (weapon.plus || 0) : 0;
    const rarCol = weapon ? hexToRgb(RARITIES[weapon.rarity].color) : [0.85, 0.88, 0.94];

    // Iconic MU Season 6 +0..+15 Enchantment Aura!
    const enchantVal = Math.min(1.0, plus >= 13 ? 0.78 : plus >= 10 ? 0.58 : plus >= 7 ? 0.40 : plus >= 3 ? 0.22 : 0.10);
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5.0);
    const glowCol = plus >= 13 ? [1.0, 0.76, 0.22] : plus >= 10 ? [0.38, 0.82, 1.0] : rarCol;
    const bladeEm = glowCol.map(c => c * enchantVal * (0.18 + pulse * 0.12));

    // Smooth camera turn sway inertia + walk bob
    let dYaw = state.player.yaw - this.prevYaw;
    while (dYaw > Math.PI) dYaw -= Math.PI * 2;
    while (dYaw < -Math.PI) dYaw += Math.PI * 2;
    this.prevYaw = state.player.yaw;
    this.swayX = this.swayX * 0.84 + Math.max(-0.08, Math.min(0.08, dYaw * 1.4)) * 0.16;

    const moving = state.player.isMoving ? 1 : 0;
    const bobX = Math.sin(timeSec * 7.8) * 0.024 * moving + this.swayX;
    const bobY = Math.abs(Math.cos(timeSec * 7.8)) * 0.025 * moving + Math.sin(timeSec * 2.0) * 0.007;

    const sw = state.player.attackAnim || 0;
    const swingArc = Math.sin(sw * Math.PI);
    const swRotX = -swingArc * 0.88;
    const swRotY = swingArc * 0.62;
    const swPush = -swingArc * 0.30;

    const wt = cls.weaponType;
    const drawPart = (root, mesh, tex, tx, ty, tz, rx, ry, rz, sx, sy, sz, col, opts = {}) => {
      const m = mat4Multiply(root, mat4TRS(tx, ty, tz, rx, ry, rz, sx, sy, sz));
      this.drawMesh(this.meshes[mesh], tex, m, col, { metallic: 0.88, roughness: 0.24, bump: 0.45, ...opts });
    };

    if (wt === 'sword_shield' || wt === 'runeblade') {
      const root = mat4TRS(
        0.56 + bobX - swingArc * 0.26,
        -0.46 - bobY + swingArc * 0.12,
        -1.00 + swPush,
        -0.28 + swRotX,
        -0.26 + swRotY,
        0.20,
        1, 1, 1
      );
      const bladeCol = wt === 'runeblade' ? [0.68, 0.54, 0.96] : [0.76, 0.82, 0.90];
      const coreCol  = wt === 'runeblade' ? [0.88, 0.34, 1.0] : glowCol;

      // Armored Knight Gauntlet gripping the hilt
      drawPart(root, 'capsule', 'metal', 0.02, -0.22, 0.06, 0.35, 0, 0, 0.19, 0.22, 0.19, [0.34, 0.36, 0.44], { metallic: 0.8, roughness: 0.35 });
      // Pommel + Leather Grip
      drawPart(root, 'oct', 'metal', 0, -0.24, 0, 0, 0, 0, 0.078, 0.09, 0.078, [0.96, 0.78, 0.28], { emissive: [0.22, 0.15, 0.04] });
      drawPart(root, 'cyl', 'wood',  0, -0.10, 0, 0, 0, 0, 0.048, 0.24, 0.048, [0.42, 0.24, 0.14], { metallic: 0.1, roughness: 0.8 });
      // Sculpted Winged Crossguard + Radiant Core Gem
      drawPart(root, 'box', 'metal', 0, 0.03, 0, 0, 0, 0, 0.28, 0.048, 0.07, [0.96, 0.78, 0.28], { emissive: [0.22, 0.14, 0.03] });
      drawPart(root, 'horn', 'metal', -0.12, 0.04, 0, 0, 0,  1.25,  0.14, 0.16, 0.14, [0.96, 0.80, 0.30]);
      drawPart(root, 'horn', 'metal',  0.12, 0.04, 0, 0, 0, -1.25, -0.14, 0.16, 0.14, [0.96, 0.80, 0.30]);
      drawPart(root, 'oct',  'metal',  0, 0.04, 0.045, 0, 0, 0, 0.065, 0.08, 0.045, coreCol, { emissive: coreCol.map(c => c * 1.15) });
      // Sculpted Diamond-Cross-Section Broadsword Blade + Glowing Rune Vein + MU +15 Shimmer!
      drawPart(root, 'swordBlade', 'metal', 0, 0.04, 0, 0, 0, 0, 1.02, 0.94, 1.05, bladeCol, {
        metallic: 0.92, roughness: 0.22, emissive: bladeEm, enchant: enchantVal * 0.75
      });
      drawPart(root, 'box', 'metal', 0, 0.44, 0, 0, 0, 0, 0.022, 0.62, 0.042, coreCol, {
        emissive: coreCol.map(c => c * (0.75 + enchantVal * 0.45)), roughness: 0.15
      });

      // Left Hand: Sculpted Curved Heraldic Dragon Kite Shield (DK) or Swirling Rune Orb (MG)
      if (wt === 'sword_shield') {
        const shRoot = mat4TRS(-0.60 - bobX * 0.55, -0.28 - bobY, -1.05, 0.08, 0.44, -0.05, 1, 1, 1);
        drawPart(shRoot, 'kiteShield', 'metal', 0, 0, 0, 0, 0, 0, 0.96, 0.96, 0.96, [0.70, 0.13, 0.12], { metallic: 0.65, roughness: 0.34, emissive: [0.08, 0.01, 0.01] });
        // Gold heraldic cross & beveled rim accent sitting cleanly atop the curved front face
        drawPart(shRoot, 'box', 'metal', 0, 0.06, 0.092, 0, 0, 0, 0.38, 0.042, 0.025, [0.98, 0.80, 0.28], { metallic: 0.92, roughness: 0.22, emissive: [0.24, 0.16, 0.03] });
        drawPart(shRoot, 'box', 'metal', 0, 0.01, 0.092, 0, 0, 0, 0.044, 0.48, 0.025, [0.98, 0.80, 0.28], { metallic: 0.92, roughness: 0.22, emissive: [0.24, 0.16, 0.03] });
        drawPart(shRoot, 'oct', 'metal', 0, 0.06, 0.125, 0, 0, 0, 0.11, 0.17, 0.055, [1.0, 0.86, 0.34], { emissive: [0.85, 0.60, 0.16] });
      } else {
        const orbR = mat4TRS(-0.56 - bobX, -0.36 - bobY, -0.92, timeSec * 1.6, timeSec * 2.1, 0, 1, 1, 1);
        drawPart(orbR, 'oct', 'metal', 0, 0, 0, 0, 0, 0, 0.16, 0.20, 0.16, [0.82, 0.42, 1.0], { emissive: [1.1, 0.42, 1.5] });
        drawPart(orbR, 'ring', 'metal', 0, 0, 0, 0.6, timeSec * 2, 0, 0.20, 1, 0.20, [1.0, 0.62, 0.25], { emissive: [1.2, 0.65, 0.2] });
      }
    } else if (wt === 'staff' || wt === 'scepter' || wt === 'stick_book') {
      const root = mat4TRS(0.56 + bobX, -0.44 - bobY, -1.00 + swPush * 0.6, -0.22 + swRotX * 0.5, -0.15, 0.14, 1, 1, 1);
      const rodCol = wt === 'scepter' ? [0.95, 0.76, 0.26] : wt === 'stick_book' ? [0.76, 0.22, 0.54] : [0.46, 0.68, 1.0];
      const orbCol = wt === 'scepter' ? [1.0, 0.78, 0.22] : wt === 'stick_book' ? [1.0, 0.30, 0.72] : [0.35, 0.82, 1.0];
      drawPart(root, 'cyl',  'metal', 0, 0.22, 0, 0, 0, 0, 0.05, 1.02, 0.05, rodCol, { enchant: enchantVal * 0.6 });
      drawPart(root, 'horn', 'metal', -0.06, 0.68, 0, 0, 0,  0.55,  0.16, 0.22, 0.16, [0.96, 0.80, 0.30]);
      drawPart(root, 'horn', 'metal',  0.06, 0.68, 0, 0, 0, -0.55, -0.16, 0.22, 0.16, [0.96, 0.80, 0.30]);
      drawPart(root, 'oct',  'metal', 0, 0.88, 0, timeSec * 1.4, timeSec * 2.4, 0, 0.17, 0.24, 0.17, orbCol, { emissive: orbCol.map(c => c * (1.2 + pulse * 0.45)) });
      drawPart(root, 'ring', 'metal', 0, 0.88, 0, 0.5, -timeSec * 2.8, 0, 0.22, 1, 0.22, orbCol, { emissive: orbCol.map(c => c * 1.1) });

      if (wt === 'stick_book') {
        const bk = mat4TRS(-0.58 - bobX, -0.36 - bobY + Math.sin(timeSec * 3) * 0.02, -0.92, 0.4, 0.45, -0.15, 1, 1, 1);
        drawPart(bk, 'box', 'wood', 0, 0, 0, 0, 0, 0, 0.30, 0.06, 0.38, [0.58, 0.14, 0.34], { emissive: [0.35, 0.08, 0.22], metallic: 0.2 });
        drawPart(bk, 'oct', 'metal', 0, 0.14, 0, 0, timeSec * 2.5, 0, 0.11, 0.16, 0.11, [1, 0.35, 0.85], { emissive: [1.3, 0.32, 1.0] });
      } else {
        const lOrb = mat4TRS(-0.56 - bobX, -0.36 - bobY + Math.sin(timeSec * 3.4) * 0.025, -0.92, timeSec, timeSec * 2.2, 0, 1, 1, 1);
        drawPart(lOrb, 'sphere', 'metal', 0, 0, 0, 0, 0, 0, 0.20, 0.20, 0.20, orbCol, { emissive: orbCol.map(c => c * 1.25) });
      }
    } else if (wt === 'bow') {
      const root = mat4TRS(-0.42 - bobX, -0.18 - bobY, -0.92 + swingArc * 0.10, 0, 0.20, 0, 1, 1, 1);
      drawPart(root, 'bow', 'wood', 0, 0, 0, 0, 0, 0, 1.0, 1.0, 1.0, [0.55, 0.98, 0.68], { emissive: bladeEm, enchant: enchantVal });
      drawPart(root, 'cyl', 'metal', 0.14, 0, -0.04 + swingArc * 0.22, Math.PI / 2, 0, 0, 0.022, 0.78, 0.022, [0.88, 1.0, 0.65], { emissive: [0.7, 1.35, 0.65] });
    } else {
      const punchL = sw > 0.5 ? Math.sin((sw - 0.5) * 2 * Math.PI) : 0;
      const punchR = sw <= 0.5 && sw > 0 ? Math.sin(sw * 2 * Math.PI) : 0;
      for (const [side, p] of [[-1, punchL], [1, punchR]]) {
        const root = mat4TRS(side * (0.48 - p * 0.14) + bobX * side, -0.40 - bobY + p * 0.10, -0.88 - p * 0.40, 0.12, -side * 0.24, 0, 1, 1, 1);
        drawPart(root, 'capsule', 'metal', 0, 0, 0, Math.PI / 2, 0, 0, 0.34, 0.32, 0.34, [0.85, 0.36, 0.16], { emissive: bladeEm, enchant: enchantVal });
        drawPart(root, 'horn', 'metal', -0.06, 0.02, -0.22, -Math.PI / 2, 0, 0, 0.16, 0.34, 0.16, [1.0, 0.78, 0.28], { emissive: [1.2, 0.65, 0.15] });
        drawPart(root, 'horn', 'metal',  0.06, 0.02, -0.22, -Math.PI / 2, 0, 0, -0.16, 0.34, 0.16, [1.0, 0.78, 0.28], { emissive: [1.2, 0.65, 0.15] });
      }
    }
  }

  drawSceneGeometry(state, zone, timeSec, shadowPass = false) {
    this._shadowPass = shadowPass;
    const p = state.player;

    // Terrain (receives shadows, never needs to cast shadow onto itself)
    if (!shadowPass) {
      const isLava = zone.groundTex === 'lava';
      this.drawMesh(this.terrainMesh, zone.groundTex, mat4Identity(), [1, 1, 1], {
        metallic: zone.groundTex === 'ice' ? 0.2 : 0.05,
        roughness: zone.groundTex === 'ice' ? 0.22 : 0.84,
        bump: 0.85,
        anim: isLava ? 2 : 0,
        uvScale: [1, 1]
      });
    }

    // Zone Architecture Props
    for (const pr of this.zoneProps) {
      if (shadowPass && !pr.castShadow) continue;
      const m = mat4TRS(
        pr.x, pr.y + (pr.bob ? Math.sin(timeSec * 2.5 + pr.x) * pr.bob : 0), pr.z,
        pr.rx, pr.ry + (pr.spin ? timeSec * pr.spin : 0), pr.rz,
        pr.sx, pr.sy, pr.sz
      );
      this.drawMesh(this.meshes[pr.mesh], pr.tex, m, pr.color, pr);
    }

    // NPCs
    for (const npc of (zone.npcs || [])) {
      const ny = terrainHeight(state.zoneId, npc.x, npc.z);
      const yawToPlayer = Math.atan2(p.x - npc.x, p.z - npc.z);
      this.drawHumanoid(npc.x, ny, npc.z, yawToPlayer, 1.08, [0.28, 0.32, 0.42], hexToRgb(npc.color), 0, 0, {
        isNpc: true,
        wings: npc.role === 'dungeon',
        wingColor: [1.0, 0.88, 0.38]
      });
    }

    // Remote Multiplayer Players (3D Heroes with MU Season 6 Wings!)
    for (const rp of (state.remotePlayers?.values() || [])) {
      const rCls = CLASS_DATA[rp.classId] || CLASS_DATA.dk;
      const bodyCol = rp.factionId === 'legion' ? [0.38, 0.16, 0.22] : [0.18, 0.28, 0.44];
      const accentCol = hexToRgb(rCls.color);
      this.drawHumanoid(rp.x, rp.y, rp.z, rp.yaw, 1.08, bodyCol, accentCol, rp.walkPhase || 0, rp.attackAnim || 0, {
        isNpc: rp.factionId === state.factionId,
        wings: (rp.wingsTier || 0) > 0,
        wingColor: rp.wingColor ? hexToRgb(rp.wingColor) : accentCol
      });
      if (!shadowPass && state.targetId === 'player:' + rp.id) {
        const pulse = 0.88 + 0.14 * Math.sin(timeSec * 6);
        this.drawMesh(this.meshes.ring, 'metal', mat4TRS(rp.x, rp.y + 0.14, rp.z, 0, timeSec * 1.6, 0, 1.55 * pulse, 1, 1.55 * pulse), [1.0, 0.22, 0.18], { emissive: [1.3, 0.25, 0.2], alpha: 0.92, castShadow: false });
      }
    }

    // Monsters & Raid Bosses
    for (const m of state.mobs) {
      if (m.dead) continue;
      const my = terrainHeight(state.zoneId, m.x, m.z);
      this.drawHumanoid(m.x, my, m.z, m.yaw, m.scale, m.bodyRgb, m.accentRgb, m.walkPhase, m.swingAnim, {
        shape: m.shape, wings: m.wings, hitFlash: m.hitFlash
      });
      if (!shadowPass && state.targetId === m.uid) {
        const ringR = 1.45 * m.scale;
        const pulse = 0.88 + 0.14 * Math.sin(timeSec * 6);
        this.drawMesh(this.meshes.ring, 'metal', mat4TRS(m.x, my + 0.14, m.z, 0, timeSec * 1.5, 0, ringR * pulse, 1, ringR * pulse), [1.0, 0.24, 0.18], { emissive: [1.35, 0.25, 0.18], alpha: 0.94, castShadow: false });
      }
    }

    if (shadowPass) return;

    // Portals (Swirling Radiant Bloom Columns!)
    for (const pt of (zone.portals || [])) {
      const py = terrainHeight(state.zoneId, pt.x, pt.z);
      const rgb = hexToRgb(pt.color);
      this.drawMesh(this.meshes.ring, 'metal', mat4TRS(pt.x, py + 0.18, pt.z, 0, timeSec * 1.5, 0, 2.7, 1, 2.7), rgb, { emissive: rgb.map(c => c * 1.45), alpha: 0.95 });
      this.drawMesh(this.meshes.cyl, 'rune', mat4TRS(pt.x, py + 2.5, pt.z, 0, -timeSec * 2.1, 0, 2.25, 4.8, 2.25), rgb, { emissive: rgb.map(c => c * 0.95), alpha: 0.42, anim: 3 });
    }

    // PvP Capture Point Flag Pillars
    for (const cp of (state.capturePoints || [])) {
      const cy = terrainHeight(state.zoneId, cp.x, cp.z);
      const col = cp.owner === 'ally' ? [0.28, 0.72, 1.0] : cp.owner === 'enemy' ? [1.0, 0.26, 0.26] : [1.0, 0.84, 0.30];
      this.drawMesh(this.meshes.ring, 'metal', mat4TRS(cp.x, cy + 0.15, cp.z, 0, timeSec, 0, 6.2, 1, 6.2), col, { emissive: col.map(c => c * 1.25), alpha: 0.9 });
      this.drawMesh(this.meshes.cyl, 'metal', mat4TRS(cp.x, cy + 4.0, cp.z, 0, 0, 0, 0.34, 8.0, 0.34), [0.85, 0.82, 0.74], { metallic: 0.85, roughness: 0.28 });
      this.drawMesh(this.meshes.box, 'metal', mat4TRS(cp.x + 1.25, cy + 6.4, cp.z, 0, Math.sin(timeSec * 3) * 0.25, 0, 2.5, 1.65, 0.10), col, { emissive: col.map(c => c * 0.95) });
    }

    // Ground Boss AoE Telegraphs (High-Visibility Blooming Warning Zones!)
    for (const tg of state.telegraphs) {
      const ty = terrainHeight(state.zoneId, tg.x, tg.z) + 0.16;
      const pct = Math.min(1, tg.elapsed / tg.duration);
      this.drawMesh(this.meshes.ring, 'metal', mat4TRS(tg.x, ty, tg.z, 0, timeSec * 2.4, 0, tg.radius, 1, tg.radius), tg.rgb, { emissive: tg.rgb.map(c => c * 1.6), alpha: 0.98 });
      this.drawMesh(this.meshes.disc, 'metal', mat4TRS(tg.x, ty - 0.02, tg.z, 0, 0, 0, tg.radius * pct, 1, tg.radius * pct), tg.rgb, { emissive: tg.rgb.map(c => c * 1.15), alpha: 0.38 });
    }

    // 3D Dropped Loot Beams (MU Online Blooming Light Pillars!)
    for (const drop of state.drops) {
      const dy = terrainHeight(state.zoneId, drop.x, drop.z);
      const col = hexToRgb(drop.color);
      this.drawMesh(this.meshes.oct, 'metal', mat4TRS(drop.x, dy + 0.68 + Math.sin(timeSec * 4 + drop.x) * 0.18, drop.z, 0, timeSec * 2.8, 0, 0.44, 0.68, 0.44), col, { emissive: col.map(c => c * 1.65), alpha: 0.96 });
      this.drawMesh(this.meshes.cyl, 'metal', mat4TRS(drop.x, dy + 2.9, drop.z, 0, timeSec, 0, 0.24, 5.8, 0.24), col, { emissive: col.map(c => c * 1.3), alpha: 0.34 });
    }

    // 3D Spell VFX
    for (const v of state.vfx) {
      const prog = 1 - v.life / v.maxLife;
      const alpha = Math.max(0, 1 - prog);
      const em = v.rgb.map(c => c * 1.75);
      if (v.kind === 'ring') {
        const r = 0.8 + prog * (v.radius || 7.5);
        this.drawMesh(this.meshes.ring, 'metal', mat4TRS(v.x, v.y + 0.45 + prog * 1.2, v.z, 0, timeSec * 6, 0, r, 1, r), v.rgb, { emissive: em, alpha: alpha * 0.92 });
      } else if (v.kind === 'pillar') {
        this.drawMesh(this.meshes.cyl, 'metal', mat4TRS(v.x, v.y + 3.5, v.z, 0, timeSec * 5, 0, (v.radius || 1.6) * (1 - prog * 0.4), 7.6, (v.radius || 1.6) * (1 - prog * 0.4)), v.rgb, { emissive: em, alpha: alpha * 0.72 });
      } else {
        this.drawMesh(this.meshes.sphere, 'metal', mat4TRS(v.x, v.y, v.z, timeSec * 8, timeSec * 6, 0, v.scale || 0.75, v.scale || 0.75, v.scale || 0.75), v.rgb, { emissive: em, alpha: alpha * 0.95 });
      }
    }

    // Weather Particles
    const wCol = zone.weather === 'snow' ? [0.92, 0.96, 1.0]
               : zone.weather === 'pollen' ? [0.45, 1.0, 0.68]
               : zone.weather === 'arcane' ? [0.78, 0.48, 1.0]
               : [1.0, 0.72, 0.28];
    const wEm = wCol.map(c => c * 1.35);
    for (const wp of this.weatherParticles) {
      const fall = zone.weather === 'snow' ? -wp.spd * 2.2 : 0.65 * wp.spd;
      const py = ((wp.y + timeSec * fall) % 18 + 18) % 18 + 0.6;
      const px = p.x + ((wp.x - p.x + 45) % 90 + 90) % 90 - 45 + Math.sin(timeSec + wp.phase) * 0.6;
      const pz = p.z + ((wp.z - p.z + 45) % 90 + 90) % 90 - 45;
      this.drawMesh(this.meshes.oct, 'metal', mat4TRS(px, py, pz, 0, timeSec, 0, 0.13, 0.13, 0.13), wCol, { emissive: wEm, alpha: 0.72 });
    }
  }

  drawFullscreenQuad(posLoc) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  render(state, timeSec) {
    const gl = this.gl;
    const zone = ZONES[state.zoneId];
    this.loadZone(state.zoneId);
    if (!this.sceneFbo) this.resize(this.width, this.height);

    const p = state.player;
    const isUltra = this.quality === 'ultra';

    // ==================== PASS 1: REAL-TIME DIRECTIONAL SHADOW MAP ====================
    if (isUltra) {
      const sunLen = Math.hypot(...zone.sunDir) || 1;
      const sdx = zone.sunDir[0] / sunLen, sdy = zone.sunDir[1] / sunLen, sdz = zone.sunDir[2] / sunLen;
      const cx = Math.round(p.x / 2) * 2, cz = Math.round(p.z / 2) * 2; // Texel snapping prevents shadow shimmer!
      const lightEye = [cx + sdx * 48, 4 + sdy * 48, cz + sdz * 48];
      const lightView = mat4LookAt(lightEye, [cx, 0, cz], [0, 1, 0]);
      const lightProj = mat4Ortho(-42, 42, -42, 42, 4, 130);
      this.lightVP = mat4Multiply(lightProj, lightView);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo.fb);
      gl.viewport(0, 0, this.shadowFbo.width, this.shadowFbo.height);
      gl.clearColor(1, 1, 1, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      gl.useProgram(this.shadowProg);
      gl.uniformMatrix4fv(this.shLoc.uLightVP, false, this.lightVP);
      this.drawSceneGeometry(state, zone, timeSec, true);
      gl.enable(gl.BLEND);
    }

    // ==================== PASS 2: MAIN HDR PBR 3D SCENE ====================
    const aspect = this.width / this.height;
    const proj = mat4Perspective(72 * Math.PI / 180, aspect, 0.15, 220);

    const shake = (p.camShake || 0) * 0.22;
    const sx = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    const sy = shake > 0 ? (Math.random() - 0.5) * shake : 0;
    const bob = p.isMoving && !p.thirdPerson ? Math.sin(timeSec * 8.5) * 0.08 : 0;

    let camPos, camTarget;
    const lookDirX = Math.sin(p.yaw) * Math.cos(p.pitch);
    const lookDirY = Math.sin(p.pitch);
    const lookDirZ = Math.cos(p.yaw) * Math.cos(p.pitch);

    if (p.thirdPerson) {
      const dist = 7.4;
      camPos = [p.x - lookDirX * dist + sx, p.y + 3.4 - lookDirY * dist * 0.65 + sy, p.z - lookDirZ * dist];
      camTarget = [p.x, p.y + 2.0, p.z];
    } else {
      camPos = [p.x + sx, p.y + 2.15 + bob + sy, p.z];
      camTarget = [camPos[0] + lookDirX * 10, camPos[1] + lookDirY * 10, camPos[2] + lookDirZ * 10];
    }

    const view = mat4LookAt(camPos, camTarget);
    this.viewProj = mat4Multiply(proj, view);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo.fb);
    gl.viewport(0, 0, this.sceneFbo.width, this.sceneFbo.height);
    gl.clearColor(zone.fogColor[0], zone.fogColor[1], zone.fogColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 2A. Atmospheric Sky Dome (Clouds + Stars + Sun Corona)
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.skyProg);
    gl.uniform3fv(this.skyLoc.uSkyTop, zone.skyTop);
    gl.uniform3fv(this.skyLoc.uSkyHorizon, zone.skyHorizon);
    gl.uniform3fv(this.skyLoc.uSunColor, zone.sunColor);
    gl.uniform1f(this.skyLoc.uYaw, p.yaw);
    gl.uniform1f(this.skyLoc.uPitch, p.pitch);
    gl.uniform1f(this.skyLoc.uTime, timeSec);

    const sunW = [camPos[0] + zone.sunDir[0] * 100, camPos[1] + zone.sunDir[1] * 100, camPos[2] + zone.sunDir[2] * 100];
    const scX = this.viewProj[0]*sunW[0] + this.viewProj[4]*sunW[1] + this.viewProj[8]*sunW[2] + this.viewProj[12];
    const scY = this.viewProj[1]*sunW[0] + this.viewProj[5]*sunW[1] + this.viewProj[9]*sunW[2] + this.viewProj[13];
    const scW = this.viewProj[3]*sunW[0] + this.viewProj[7]*sunW[1] + this.viewProj[11]*sunW[2] + this.viewProj[15];
    if (scW > 0.1) {
      gl.uniform2f(this.skyLoc.uSunScreen, (scX / scW) * 0.5 + 0.5, (scY / scW) * 0.5 + 0.5);
      gl.uniform1f(this.skyLoc.uSunVis, 1.0);
    } else {
      gl.uniform2f(this.skyLoc.uSunScreen, -2, -2);
      gl.uniform1f(this.skyLoc.uSunVis, 0.0);
    }
    this.drawFullscreenQuad(this.skyLoc.aPos);
    gl.enable(gl.DEPTH_TEST);

    // 2B. PBR World Pass
    gl.useProgram(this.pbrProg);
    gl.uniformMatrix4fv(this.loc.uViewProj, false, this.viewProj);
    gl.uniformMatrix4fv(this.loc.uLightVP, false, this.lightVP);
    gl.uniform3fv(this.loc.uCamPos, camPos);
    gl.uniform3fv(this.loc.uSunDir, zone.sunDir);
    gl.uniform3fv(this.loc.uSunColor, zone.sunColor);
    gl.uniform3fv(this.loc.uSkyTop, zone.skyTop);
    gl.uniform3fv(this.loc.uSkyHorizon, zone.skyHorizon);
    gl.uniform3fv(this.loc.uAmbient, zone.ambient);
    gl.uniform3fv(this.loc.uFogColor, zone.fogColor);
    gl.uniform1f(this.loc.uFogDensity, zone.fogDensity);
    gl.uniform1f(this.loc.uTime, timeSec);
    gl.uniform1f(this.loc.uShadowEnabled, isUltra ? 1.0 : 0.0);
    gl.uniform1i(this.loc.uTex, 0);
    gl.uniform1i(this.loc.uNormTex, 1);
    gl.uniform1i(this.loc.uShadowMap, 2);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowFbo.tex);

    // Up to 8 Real-Time Dynamic Point Lights
    const lights = [];
    for (const t of this.zoneTorches) {
      const flick = 0.88 + 0.16 * Math.sin(timeSec * 8.5 + t.x * 1.7);
      lights.push({ d: Math.hypot(t.x - p.x, t.z - p.z), x: t.x, y: t.y, z: t.z, col: t.color.map(c => c * flick), rad: t.rad });
    }
    for (const v of state.vfx) lights.push({ d: 0, x: v.x, y: v.y + 1.5, z: v.z, col: v.rgb.map(c => c * 1.3), rad: 20 });
    lights.sort((a, b) => a.d - b.d);
    const activeL = lights.slice(0, 8);
    const lPos = new Float32Array(24), lCol = new Float32Array(24), lRad = new Float32Array(8);
    activeL.forEach((l, i) => {
      lPos[i*3] = l.x; lPos[i*3+1] = l.y; lPos[i*3+2] = l.z;
      lCol[i*3] = l.col[0]; lCol[i*3+1] = l.col[1]; lCol[i*3+2] = l.col[2];
      lRad[i] = l.rad;
    });
    gl.uniform1i(this.loc.uNumLights, activeL.length);
    gl.uniform3fv(this.loc.uLightPos, lPos);
    gl.uniform3fv(this.loc.uLightCol, lCol);
    gl.uniform1fv(this.loc.uLightRad, lRad);

    this.drawSceneGeometry(state, zone, timeSec, false);

    // Player (3rd-Person Winged Hero OR 1st-Person Sculpted Weapon Viewmodel)
    if (p.thirdPerson) {
      const wings = state.equipment.wings;
      this.drawHumanoid(p.x, p.y, p.z, p.yaw, 1.06, [0.22, 0.28, 0.38], hexToRgb(state.classData.color), p.walkPhase, p.attackAnim, {
        wings: !!wings,
        wingColor: wings ? hexToRgb(wings.wingColor || '#ffae2b') : [1, 0.82, 0.3]
      });
    } else {
      this.drawFirstPersonViewmodel(state, timeSec);
    }

    // ==================== PASS 3: MULTI-PASS HDR BLOOM + ACES FILMIC COMPOSITE ====================
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    if (isUltra) {
      // Extract bright emissive regions -> bloomA
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fb);
      gl.viewport(0, 0, this.bloomA.width, this.bloomA.height);
      gl.useProgram(this.bloomExtProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.sceneFbo.tex);
      gl.uniform1i(this.postLoc.extScene, 0);
      this.drawFullscreenQuad(this.postLoc.extPos);

      // Separable Gaussian Blur Horizontal (bloomA -> bloomB) + Vertical (bloomB -> bloomA)
      gl.useProgram(this.blurProg);
      gl.uniform1i(this.postLoc.blurTex, 0);
      for (let pass = 0; pass < 2; pass++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomB.fb);
        gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
        gl.uniform2f(this.postLoc.blurDir, (1.5 + pass) / this.bloomA.width, 0.0);
        this.drawFullscreenQuad(this.postLoc.blurPos);

        gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomA.fb);
        gl.bindTexture(gl.TEXTURE_2D, this.bloomB.tex);
        gl.uniform2f(this.postLoc.blurDir, 0.0, (1.5 + pass) / this.bloomA.height);
        this.drawFullscreenQuad(this.postLoc.blurPos);
      }
    }

    // Final ACES Filmic Tone Mapping + Bloom + Low-HP Vignette -> Screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.renderW, this.renderH);
    gl.useProgram(this.compositeProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneFbo.tex);
    gl.uniform1i(this.postLoc.compScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bloomA.tex);
    gl.uniform1i(this.postLoc.compBloom, 1);
    gl.uniform1f(this.postLoc.compStrength, isUltra ? 0.58 : 0.0);
    const hpRatio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
    const danger = state.started && hpRatio < 0.35 ? (1 - hpRatio / 0.35) * (0.65 + 0.35 * Math.sin(timeSec * 6.5)) : 0;
    gl.uniform1f(this.postLoc.compDanger, danger);
    this.drawFullscreenQuad(this.postLoc.compPos);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
  }
}
