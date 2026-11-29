// Custom Pure WebGL 3D First-Person Engine built from scratch
import { mat4Identity, mat4Perspective, mat4LookAt, mat4Multiply, mat4TRS, hexToRgb, terrainHeight } from './math.js';
import { buildTextures } from './textures.js';
import { ZONES } from '../data/world.js';
import { CLASS_DATA } from '../data/classes.js';
import { RARITIES } from '../data/items.js';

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
void main() {
  float h = clamp(vUv.y, 0.0, 1.0);
  vec3 col = mix(uSkyHorizon, uSkyTop, pow(h, 0.65));
  if (uSunVis > 0.0) {
    float d = distance(vUv, uSunScreen);
    float glow = exp(-d * 7.5) * 0.65 + smoothstep(0.055, 0.02, d) * 0.9;
    col += uSunColor * glow * uSunVis;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

const WORLD_VS = `
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aUv;
uniform mat4 uModel;
uniform mat4 uViewProj;
uniform vec2 uUvScale;
varying vec3 vWorldPos;
varying vec3 vNorm;
varying vec2 vUv;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  vUv = aUv * uUvScale;
  gl_Position = uViewProj * wp;
}`;

const WORLD_FS = `
precision mediump float;
varying vec3 vWorldPos;
varying vec3 vNorm;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec3 uColor;
uniform vec3 uEmissive;
uniform float uAlpha;
uniform float uSpec;
uniform vec3 uCamPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbient;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform int uNumLights;
uniform vec3 uLightPos[6];
uniform vec3 uLightCol[6];
uniform float uLightRad[6];

void main() {
  vec4 texCol = texture2D(uTex, vUv);
  vec3 albedo = texCol.rgb * uColor;
  vec3 N = normalize(vNorm);
  vec3 V = normalize(uCamPos - vWorldPos);

  // Hemisphere ambient + directional sun
  float hemi = N.y * 0.5 + 0.5;
  vec3 light = mix(uAmbient * 0.65, uAmbient * 1.25, hemi);
  vec3 L = normalize(uSunDir);
  float ndl = max(dot(N, L), 0.0);
  light += uSunColor * ndl * 0.85;

  // Specular highlight
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 28.0) * uSpec * ndl;
  vec3 specCol = uSunColor * spec;

  // Dynamic point lights (torches, portals, spells, forge)
  for (int i = 0; i < 6; i++) {
    if (i >= uNumLights) break;
    vec3 toL = uLightPos[i] - vWorldPos;
    float dist = length(toL);
    float att = clamp(1.0 - dist / uLightRad[i], 0.0, 1.0);
    att = att * att;
    float pndl = max(dot(N, normalize(toL)), 0.18);
    light += uLightCol[i] * att * pndl * 1.45;
  }

  vec3 col = albedo * light + specCol + uEmissive;

  // Atmospheric distance fog
  if (uFogDensity > 0.0) {
    float dist = length(uCamPos - vWorldPos);
    float fogFactor = clamp(1.0 - exp(-dist * dist * uFogDensity * uFogDensity), 0.0, 0.92);
    col = mix(col, uFogColor, fogFactor);
  }
  gl_FragColor = vec4(col, uAlpha);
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

function makeMesh(gl, positions, normals, uvs, indices) {
  const mesh = { count: indices.length };
  mesh.pos = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);

  mesh.norm = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.norm);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(normals), gl.STATIC_DRAW);

  mesh.uv = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uv);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);

  mesh.idx = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
  const use32 = indices.length > 65000 && gl.getExtension('OES_element_index_uint');
  mesh.idxType = use32 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, use32 ? new Uint32Array(indices) : new Uint16Array(indices), gl.STATIC_DRAW);
  return mesh;
}

function buildBoxMesh(gl) {
  const faces = [
    { n: [0,0,1],  v: [[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]] },
    { n: [0,0,-1], v: [[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]] },
    { n: [0,1,0],  v: [[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5],[-.5,.5,-.5]] },
    { n: [0,-1,0], v: [[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]] },
    { n: [1,0,0],  v: [[.5,-.5,.5],[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5]] },
    { n: [-1,0,0], v: [[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5]] }
  ];
  const pos = [], norm = [], uv = [], idx = [];
  faces.forEach((f, fi) => {
    const base = fi * 4;
    f.v.forEach((p, vi) => {
      pos.push(...p); norm.push(...f.n);
      uv.push(vi === 1 || vi === 2 ? 1 : 0, vi >= 2 ? 1 : 0);
    });
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  return makeMesh(gl, pos, norm, uv, idx);
}

function buildCylinderMesh(gl, segs = 12, topR = 0.5, botR = 0.5) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const nx = c, nz = s, ny = (botR - topR) * 0.5;
    const nl = Math.hypot(nx, ny, nz) || 1;
    pos.push(c * botR, -0.5, s * botR, c * topR, 0.5, s * topR);
    norm.push(nx / nl, ny / nl, nz / nl, nx / nl, ny / nl, nz / nl);
    uv.push(i / segs, 0, i / segs, 1);
  }
  for (let i = 0; i < segs; i++) {
    const b = i * 2;
    idx.push(b, b + 2, b + 3, b, b + 3, b + 1);
  }
  // Top cap
  const topCenter = pos.length / 3;
  pos.push(0, 0.5, 0); norm.push(0, 1, 0); uv.push(0.5, 0.5);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pos.push(Math.cos(a) * topR, 0.5, Math.sin(a) * topR);
    norm.push(0, 1, 0);
    uv.push(Math.cos(a) * 0.5 + 0.5, Math.sin(a) * 0.5 + 0.5);
  }
  for (let i = 0; i < segs; i++) idx.push(topCenter, topCenter + 1 + i, topCenter + 2 + i);
  return makeMesh(gl, pos, norm, uv, idx);
}

function buildOctahedronMesh(gl) {
  const pts = [[0,0.65,0],[0,-0.65,0],[0.5,0,0],[-0.5,0,0],[0,0,0.5],[0,0,-0.5]];
  const tris = [
    [0,4,2],[0,2,5],[0,5,3],[0,3,4],
    [1,2,4],[1,5,2],[1,3,5],[1,4,3]
  ];
  const pos = [], norm = [], uv = [], idx = [];
  tris.forEach((t, ti) => {
    const a = pts[t[0]], b = pts[t[1]], c = pts[t[2]];
    const ux = b[0]-a[0], uy = b[1]-a[1], uz = b[2]-a[2];
    const vx = c[0]-a[0], vy = c[1]-a[1], vz = c[2]-a[2];
    let nx = uy*vz - uz*vy, ny = uz*vx - ux*vz, nz = ux*vy - uy*vx;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    pos.push(...a, ...b, ...c);
    norm.push(nx,ny,nz, nx,ny,nz, nx,ny,nz);
    uv.push(0.5,1, 0,0, 1,0);
    idx.push(ti*3, ti*3+1, ti*3+2);
  });
  return makeMesh(gl, pos, norm, uv, idx);
}

function buildRingMesh(gl, innerR = 0.78, outerR = 1.0, segs = 32) {
  const pos = [], norm = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    pos.push(c * innerR, 0, s * innerR, c * outerR, 0, s * outerR);
    norm.push(0, 1, 0, 0, 1, 0);
    uv.push(i / segs, 0, i / segs, 1);
  }
  for (let i = 0; i < segs; i++) {
    const b = i * 2;
    idx.push(b, b + 1, b + 3, b, b + 3, b + 2);
  }
  return makeMesh(gl, pos, norm, uv, idx);
}

function buildDiscMesh(gl, segs = 28) {
  const pos = [0, 0, 0], norm = [0, 1, 0], uv = [0.5, 0.5], idx = [];
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    pos.push(Math.cos(a), 0, Math.sin(a));
    norm.push(0, 1, 0);
    uv.push(Math.cos(a) * 0.5 + 0.5, Math.sin(a) * 0.5 + 0.5);
  }
  for (let i = 0; i < segs; i++) idx.push(0, i + 1, i + 2);
  return makeMesh(gl, pos, norm, uv, idx);
}

function buildTerrainMesh(gl, zoneId, size = 190, grid = 56) {
  const pos = [], norm = [], uv = [], idx = [];
  const half = size / 2;
  const step = size / grid;
  for (let gz = 0; gz <= grid; gz++) {
    for (let gx = 0; gx <= grid; gx++) {
      const x = -half + gx * step;
      const z = -half + gz * step;
      const y = terrainHeight(zoneId, x, z);
      const hL = terrainHeight(zoneId, x - 0.8, z);
      const hR = terrainHeight(zoneId, x + 0.8, z);
      const hD = terrainHeight(zoneId, x, z - 0.8);
      const hU = terrainHeight(zoneId, x, z + 0.8);
      let nx = hL - hR, ny = 1.6, nz = hD - hU;
      const nl = Math.hypot(nx, ny, nz) || 1;
      pos.push(x, y, z);
      norm.push(nx / nl, ny / nl, nz / nl);
      uv.push(gx * 0.65, gz * 0.65);
    }
  }
  for (let gz = 0; gz < grid; gz++) {
    for (let gx = 0; gx < grid; gx++) {
      const i = gz * (grid + 1) + gx;
      idx.push(i, i + grid + 1, i + 1, i + 1, i + grid + 1, i + grid + 2);
    }
  }
  return makeMesh(gl, pos, norm, uv, idx);
}

export class GameRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false })
            || canvas.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) throw new Error('WebGL no está disponible en este navegador.');
    this.gl = gl;

    this.skyProg = createProgram(gl, SKY_VS, SKY_FS);
    this.worldProg = createProgram(gl, WORLD_VS, WORLD_FS);
    this.cacheLocations();

    this.textures = buildTextures(gl);
    this.meshes = {
      box: buildBoxMesh(gl),
      cyl: buildCylinderMesh(gl, 12, 0.5, 0.5),
      cone: buildCylinderMesh(gl, 10, 0.02, 0.6),
      oct: buildOctahedronMesh(gl),
      ring: buildRingMesh(gl, 0.78, 1.0, 32),
      disc: buildDiscMesh(gl, 28)
    };

    // Fullscreen sky quad
    this.skyQuad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

    this.currentZoneId = null;
    this.terrainMesh = null;
    this.zoneProps = [];
    this.zoneTorches = [];
    this.weatherParticles = [];
    this.viewProj = mat4Identity();
    this.width = canvas.width || 1280;
    this.height = canvas.height || 720;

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
      uSunVis: gl.getUniformLocation(this.skyProg, 'uSunVis')
    };
    const p = this.worldProg;
    this.loc = {
      aPos: gl.getAttribLocation(p, 'aPos'),
      aNorm: gl.getAttribLocation(p, 'aNorm'),
      aUv: gl.getAttribLocation(p, 'aUv'),
      uModel: gl.getUniformLocation(p, 'uModel'),
      uViewProj: gl.getUniformLocation(p, 'uViewProj'),
      uUvScale: gl.getUniformLocation(p, 'uUvScale'),
      uTex: gl.getUniformLocation(p, 'uTex'),
      uColor: gl.getUniformLocation(p, 'uColor'),
      uEmissive: gl.getUniformLocation(p, 'uEmissive'),
      uAlpha: gl.getUniformLocation(p, 'uAlpha'),
      uSpec: gl.getUniformLocation(p, 'uSpec'),
      uCamPos: gl.getUniformLocation(p, 'uCamPos'),
      uSunDir: gl.getUniformLocation(p, 'uSunDir'),
      uSunColor: gl.getUniformLocation(p, 'uSunColor'),
      uAmbient: gl.getUniformLocation(p, 'uAmbient'),
      uFogColor: gl.getUniformLocation(p, 'uFogColor'),
      uFogDensity: gl.getUniformLocation(p, 'uFogDensity'),
      uNumLights: gl.getUniformLocation(p, 'uNumLights'),
      uLightPos: gl.getUniformLocation(p, 'uLightPos'),
      uLightCol: gl.getUniformLocation(p, 'uLightCol'),
      uLightRad: gl.getUniformLocation(p, 'uLightRad')
    };
  }

  resize(w, h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, Math.floor(w));
    this.height = Math.max(240, Math.floor(h));
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  loadZone(zoneId) {
    if (this.currentZoneId === zoneId) return;
    this.currentZoneId = zoneId;
    this.terrainMesh = buildTerrainMesh(this.gl, zoneId, 196, 56);
    this.zoneProps = [];
    this.zoneTorches = [];
    this.buildArchitecture(zoneId);
    // Ambient weather particles
    this.weatherParticles = [];
    for (let i = 0; i < 95; i++) {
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
      spec: opts.spec ?? 0.25,
      alpha: opts.alpha ?? 1.0,
      spin: opts.spin || 0,
      bob: opts.bob || 0
    });
  }

  addBrazier(x, z, color = [1.0, 0.55, 0.18]) {
    const y = terrainHeight(this.currentZoneId, x, z);
    this.addProp('cyl', 'darkstone', x, y + 1.1, z, 0.7, 2.2, 0.7, [0.55, 0.52, 0.50]);
    this.addProp('box', 'metal', x, y + 2.25, z, 1.0, 0.28, 1.0, [0.32, 0.30, 0.28]);
    this.addProp('oct', 'metal', x, y + 2.75, z, 0.65, 0.9, 0.65, color, { emissive: color, spin: 2.2, bob: 0.14 });
    this.zoneTorches.push({ x, y: y + 3.2, z, color, rad: 22 });
  }

  addTree(x, z, leafColor = [0.18, 0.42, 0.19], scale = 1.0) {
    const y = terrainHeight(this.currentZoneId, x, z);
    this.addProp('cyl', 'wood', x, y + 2.0 * scale, z, 0.75 * scale, 4.2 * scale, 0.75 * scale, [0.62, 0.46, 0.34]);
    this.addProp('cone', 'grass', x, y + 4.8 * scale, z, 3.6 * scale, 3.8 * scale, 3.6 * scale, leafColor);
    this.addProp('cone', 'grass', x, y + 6.9 * scale, z, 2.7 * scale, 3.2 * scale, 2.7 * scale, leafColor.map(c => c * 1.12));
  }

  buildArchitecture(zoneId) {
    const z = ZONES[zoneId];
    if (!z) return;

    if (zoneId === 'lorencia') {
      // Lorencia Central Cobblestone Plaza + Roads
      this.addProp('box', 'cobble', 0, 0.05, 0, 38, 0.15, 38, [1, 0.96, 0.90], { uvScale: [12, 12] });
      this.addProp('box', 'cobble', 0, 0.04, -36, 9, 0.12, 42, [0.95, 0.90, 0.85], { uvScale: [3, 14] });
      this.addProp('box', 'cobble', 36, 0.04, 0, 42, 0.12, 9, [0.95, 0.90, 0.85], { uvScale: [14, 3] });
      this.addProp('box', 'cobble', -36, 0.04, 0, 42, 0.12, 9, [0.95, 0.90, 0.85], { uvScale: [14, 3] });

      // Central Fountain & Obelisk (iconic Lorencia Plaza behind Commander Liam!)
      this.addProp('cyl', 'wall', 0, 0.55, -6.5, 5.4, 1.0, 5.4, [0.85, 0.82, 0.76], { uvScale: [3, 1] });
      this.addProp('disc', 'ice', 0, 1.08, -6.5, 2.4, 1, 2.4, [0.32, 0.75, 1.0], { emissive: [0.08, 0.28, 0.45], spec: 0.9 });
      this.addProp('cyl', 'wall', 0, 2.7, -6.5, 1.0, 3.8, 1.0, [0.88, 0.82, 0.72]);
      this.addProp('oct', 'metal', 0, 5.4, -6.5, 1.0, 1.5, 1.0, [1.0, 0.82, 0.35], { emissive: [0.80, 0.58, 0.16], spin: 1.1, bob: 0.25 });

      // Lorencia Tavern & Auction Hall (East side)
      this.addProp('box', 'wall', 16.5, 3.2, 6, 9, 6.4, 11, [0.88, 0.84, 0.78], { uvScale: [3, 2] });
      this.addProp('cone', 'wood', 16.5, 8.2, 6, 12.2, 4.2, 13.5, [0.58, 0.24, 0.18], { ry: Math.PI / 4 });
      this.addProp('box', 'metal', 11.9, 3.2, 6, 0.2, 2.2, 2.8, [1.0, 0.82, 0.35], { emissive: [0.9, 0.65, 0.18] }); // warm tavern glow

      // Chaos Goblin Forge Pavilion (West side)
      this.addProp('cyl', 'darkstone', -13.5, 0.5, 3, 5.0, 1.0, 5.0, [0.65, 0.60, 0.58]);
      this.addProp('oct', 'metal', -13.5, 2.4, 3, 1.3, 1.6, 1.3, [1.0, 0.78, 0.2], { emissive: [0.95, 0.55, 0.12], spin: 2.6, bob: 0.22 });
      this.zoneTorches.push({ x: -13.5, y: 3.4, z: 3, color: [1.0, 0.62, 0.15], rad: 24 });

      // Castle Gate Archway North
      for (const sx of [-6.5, 6.5]) {
        this.addProp('box', 'wall', sx, 5.0, -18, 3.4, 10.0, 3.4, [0.82, 0.78, 0.72], { uvScale: [1, 3] });
        this.addProp('cone', 'darkstone', sx, 11.5, -18, 4.4, 3.5, 4.4, [0.35, 0.32, 0.36]);
      }
      this.addProp('box', 'wall', 0, 8.8, -18, 13, 2.4, 2.6, [0.80, 0.76, 0.70], { uvScale: [4, 1] });

      // Perimeter Wall Pillars & Warm Torches
      const torchCoords = [[-10,-10],[10,-10],[-10,14],[10,14],[0,-16]];
      torchCoords.forEach(([tx, tz]) => this.addBrazier(tx, tz, [1.0, 0.58, 0.18]));

      // Lorencia Trees around fields
      const trees = [[26,28],[32,35],[48,12],[52,-18],[28,-46],[-26,30],[-48,26],[-50,-16],[-28,-48],[56,34],[-54,-44],[24,-24],[-24,-26],[46,40],[-44,44]];
      trees.forEach(([tx, tz], i) => this.addTree(tx, tz, [0.22, 0.42 + (i % 3) * 0.05, 0.20], 1.1 + (i % 3) * 0.25));
    } else if (zoneId === 'noria') {
      this.addProp('cyl', 'cobble', 0, 0.08, 0, 32, 0.2, 32, [0.85, 0.95, 0.88], { uvScale: [10, 10] });
      // Giant Elven Spirit Crystals & Bioluminescent Trees
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const x = Math.cos(a) * 14, zz = Math.sin(a) * 14;
        this.addProp('cyl', 'wall', x, 3.2, zz, 1.4, 6.4, 1.4, [0.76, 0.88, 0.82]);
        this.addProp('oct', 'metal', x, 7.2, zz, 1.2, 1.8, 1.2, [0.35, 1.0, 0.65], { emissive: [0.22, 0.85, 0.45], spin: 1.4, bob: 0.28 });
      }
      this.zoneTorches.push({ x: 0, y: 6, z: 0, color: [0.35, 1.0, 0.65], rad: 34 });
      this.addBrazier(11, 2, [1.0, 0.72, 0.2]);
      for (let i = 0; i < 22; i++) {
        const a = i * 1.9, d = 24 + (i % 5) * 11;
        this.addTree(Math.cos(a) * d, Math.sin(a) * d, [0.14, 0.56, 0.36], 1.45 + (i % 3) * 0.35);
      }
    } else if (zoneId === 'devias') {
      this.addProp('box', 'ice', 0, 0.06, 0, 34, 0.16, 34, [0.88, 0.96, 1.0], { uvScale: [10, 10], spec: 0.85 });
      // Ice Citadel Towers
      for (const [tx, tz] of [[-16,-16],[16,-16],[-16,16],[16,16]]) {
        this.addProp('cyl', 'wall', tx, 6.5, tz, 4.2, 13.0, 4.2, [0.78, 0.86, 0.96], { uvScale: [2, 4] });
        this.addProp('cone', 'ice', tx, 15.2, tz, 5.2, 5.2, 5.2, [0.55, 0.86, 1.0], { emissive: [0.10, 0.25, 0.45], spec: 0.9 });
      }
      for (const [bx, bz] of [[-8,-8],[8,-8],[-8,8],[8,8]]) this.addBrazier(bx, bz, [0.35, 0.82, 1.0]);
      for (let i = 0; i < 18; i++) {
        const a = i * 2.1, d = 28 + (i % 4) * 12;
        this.addProp('cone', 'ice', Math.cos(a) * d, 3.8, Math.sin(a) * d, 2.8, 8.2, 2.8, [0.65, 0.88, 1.0], { spec: 0.9 });
      }
    } else if (zoneId === 'bloodcastle') {
      // Iconic Blood Castle Narrow Stone Bridge over glowing Lava Chasm!
      this.addProp('box', 'darkstone', 0, -0.35, 10, 18.5, 0.9, 128, [0.75, 0.66, 0.64], { uvScale: [4, 28] });
      // Bridge side parapets & flaming crimson braziers!
      for (let bz = 52; bz >= -44; bz -= 12) {
        this.addProp('box', 'darkstone', -8.8, 1.2, bz, 1.2, 2.4, 3.2, [0.55, 0.45, 0.45]);
        this.addProp('box', 'darkstone',  8.8, 1.2, bz, 1.2, 2.4, 3.2, [0.55, 0.45, 0.45]);
        if (bz % 24 === 0) {
          this.addBrazier(-8.8, bz, [1.0, 0.30, 0.14]);
          this.addBrazier( 8.8, bz, [1.0, 0.30, 0.14]);
        }
      }
      // Archangel Altar at far end (-50)
      this.addProp('cyl', 'wall', 0, 1.0, -52, 16, 2.0, 16, [0.68, 0.56, 0.54], { uvScale: [4, 1] });
      this.addProp('oct', 'metal', 0, 7.5, -52, 2.0, 3.6, 2.0, [1.0, 0.85, 0.35], { emissive: [0.95, 0.72, 0.18], spin: 1.2, bob: 0.35 });
    } else if (zoneId === 'kalima') {
      // Kalima Abyssal Raid Temple
      this.addProp('cyl', 'rune', 0, 0.08, -10, 56, 0.2, 56, [0.85, 0.76, 1.0], { uvScale: [12, 12] });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const x = Math.cos(a) * 26, zz = -10 + Math.sin(a) * 26;
        this.addProp('box', 'darkstone', x, 6.5, zz, 2.8, 13.0, 2.8, [0.46, 0.38, 0.62], { uvScale: [1, 4] });
        this.addProp('oct', 'metal', x, 14.5, zz, 1.4, 2.2, 1.4, [0.72, 0.35, 1.0], { emissive: [0.65, 0.22, 0.95], spin: 1.8, bob: 0.3 });
      }
      this.addBrazier(-10, -28, [0.82, 0.32, 1.0]);
      this.addBrazier(10, -28, [0.82, 0.32, 1.0]);
      this.addBrazier(0, 18, [0.95, 0.68, 0.25]);
    } else if (zoneId === 'kanturu') {
      // Kanturu & LaCleon Refinery + Ice Citadel
      this.addProp('box', 'darkstone', 0, 0.06, -6, 68, 0.16, 76, [0.74, 0.84, 0.92], { uvScale: [14, 14] });
      for (const [px, pz] of [[-24,-24],[24,-24],[-24,18],[24,18],[0,-42]]) {
        this.addProp('cyl', 'metal', px, 7.0, pz, 3.0, 14.0, 3.0, [0.40, 0.56, 0.68], { spec: 0.85 });
        this.addProp('oct', 'ice', px, 15.2, pz, 2.2, 3.2, 2.2, [0.30, 0.92, 1.0], { emissive: [0.18, 0.72, 0.95], spin: 1.6, bob: 0.3 });
      }
      this.addBrazier(-14, -30, [0.22, 0.95, 0.68]);
      this.addBrazier(20, -10, [0.25, 0.85, 1.0]);
    } else if (zoneId === 'loren_pvp') {
      // Valle de Loren Colosseum Arena
      this.addProp('cyl', 'cobble', 0, 0.08, 0, 74, 0.2, 74, [0.92, 0.86, 0.78], { uvScale: [18, 18] });
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const x = Math.cos(a) * 58, zz = Math.sin(a) * 58;
        this.addProp('box', 'wall', x, 6.0, zz, 9.0, 12.0, 3.5, [0.78, 0.70, 0.62], { ry: -a + Math.PI / 2, uvScale: [2, 3] });
      }
      this.addBrazier(-12, 0, [0.3, 0.68, 1.0]);
      this.addBrazier(12, 0, [1.0, 0.3, 0.25]);
    }
  }

  bindMesh(mesh) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
    gl.enableVertexAttribArray(this.loc.aPos);
    gl.vertexAttribPointer(this.loc.aPos, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.norm);
    gl.enableVertexAttribArray(this.loc.aNorm);
    gl.vertexAttribPointer(this.loc.aNorm, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uv);
    gl.enableVertexAttribArray(this.loc.aUv);
    gl.vertexAttribPointer(this.loc.aUv, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
  }

  drawMesh(mesh, texKey, modelMat, color = [1,1,1], emissive = [0,0,0], alpha = 1.0, spec = 0.25, uvScale = [1,1]) {
    const gl = this.gl;
    this.bindMesh(mesh);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.textures[texKey] || this.textures.metal);
    gl.uniformMatrix4fv(this.loc.uModel, false, modelMat);
    gl.uniform3fv(this.loc.uColor, color);
    gl.uniform3fv(this.loc.uEmissive, emissive);
    gl.uniform1f(this.loc.uAlpha, alpha);
    gl.uniform1f(this.loc.uSpec, spec);
    gl.uniform2fv(this.loc.uUvScale, uvScale);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.idxType, 0);
  }

  drawHumanoid(x, y, z, yaw, scale, bodyCol, accentCol, walkPhase, swingPhase, opts = {}) {
    const s = scale || 1;
    const bob = Math.abs(Math.sin(walkPhase)) * 0.14 * s;
    const legA = Math.sin(walkPhase) * 0.55;
    const armA = Math.sin(walkPhase + Math.PI) * 0.45 + swingPhase * 1.4;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);

    const local = (lx, ly, lz, rx, ry, rz, sx, sy2, sz) => {
      const wx = x + (lx * cy + lz * sy) * s;
      const wz = z + (-lx * sy + lz * cy) * s;
      const wy = y + ly * s + bob;
      return mat4TRS(wx, wy, wz, rx, yaw + ry, rz, sx * s, sy2 * s, sz * s);
    };

    const flash = opts.hitFlash > 0 ? [0.7, 0.25, 0.25] : [0, 0, 0];
    const em = opts.emissive || flash;

    if (opts.shape === 'crystal') {
      this.drawMesh(this.meshes.oct, 'ice', mat4TRS(x, y + 2.4 * s, z, 0, walkPhase * 0.4, 0, 2.2 * s, 3.6 * s, 2.2 * s), bodyCol, [0.18, 0.55, 0.72], 0.92, 0.95);
      return;
    }

    if (opts.shape === 'dragon') {
      // Sculpted Budge Dragon / Selupan: torso, neck, snout, horns, dorsal spines, tail & layered swept wings
      this.drawMesh(this.meshes.box, 'metal', local(0, 1.3, 0, 0, 0, 0, 1.15, 0.88, 1.95), bodyCol, em, 1, 0.55);
      this.drawMesh(this.meshes.cone, 'metal', local(0, 1.92, -0.3, 0, 0, 0, 0.34, 0.6, 0.45), accentCol, em);
      this.drawMesh(this.meshes.cone, 'metal', local(0, 1.92, 0.35, 0, 0, 0, 0.34, 0.6, 0.45), accentCol, em);
      this.drawMesh(this.meshes.box, 'metal', local(0, 1.88, 1.18, 0.14, 0, 0, 0.72, 0.62, 1.1), bodyCol, em, 1, 0.55);
      this.drawMesh(this.meshes.cone, 'metal', local(-0.26, 2.34, 0.95, -0.35, 0, 0.22, 0.16, 0.55, 0.16), accentCol, em);
      this.drawMesh(this.meshes.cone, 'metal', local( 0.26, 2.34, 0.95, -0.35, 0,-0.22, 0.16, 0.55, 0.16), accentCol, em);
      this.drawMesh(this.meshes.cone, 'metal', local(0, 1.18, -1.65, -1.25, 0, 0, 0.48, 1.75, 0.48), accentCol, em);
      const flap = Math.sin(walkPhase * 1.8 + performance.now() * 0.005) * 0.42 + 0.18;
      this.drawMesh(this.meshes.box, 'metal', local(-1.35, 1.88, 0.0, 0.08, 0.15, flap, 1.9, 0.10, 0.95), accentCol, accentCol.map(c => c * 0.28));
      this.drawMesh(this.meshes.box, 'metal', local(-1.10, 1.55, -0.5, 0.12, 0.30, flap * 0.8, 1.3, 0.08, 0.65), bodyCol, accentCol.map(c => c * 0.18));
      this.drawMesh(this.meshes.box, 'metal', local( 1.35, 1.88, 0.0, 0.08, -0.15, -flap, 1.9, 0.10, 0.95), accentCol, accentCol.map(c => c * 0.28));
      this.drawMesh(this.meshes.box, 'metal', local( 1.10, 1.55, -0.5, 0.12, -0.30, -flap * 0.8, 1.3, 0.08, 0.65), bodyCol, accentCol.map(c => c * 0.18));
      // Glowing dragon eyes
      this.drawMesh(this.meshes.box, 'metal', local(-0.22, 1.96, 1.72, 0, 0, 0, 0.14, 0.11, 0.12), [1, 0.95, 0.2], [1, 0.85, 0.1]);
      this.drawMesh(this.meshes.box, 'metal', local( 0.22, 1.96, 1.72, 0, 0, 0, 0.14, 0.11, 0.12), [1, 0.95, 0.2], [1, 0.85, 0.1]);
      return;
    }

    const bulk = opts.shape === 'brute' || opts.shape === 'boss' ? 1.28 : 1.0;
    const bossEm = opts.shape === 'boss' ? accentCol.map(c => c * 0.18) : em;

    // Armored Legs / Caster Robe
    if (opts.shape === 'caster') {
      this.drawMesh(this.meshes.cone, 'metal', local(0, 0.72, 0, 0, 0, 0, 1.05 * bulk, 1.35, 1.05 * bulk), bodyCol.map(c => c * 0.82), bossEm, 1, 0.45);
    } else {
      this.drawMesh(this.meshes.cyl, 'metal', local(-0.26 * bulk, 0.54, 0, legA, 0, 0, 0.34 * bulk, 1.05, 0.36 * bulk), bodyCol.map(c => c * 0.78), bossEm, 1, 0.55);
      this.drawMesh(this.meshes.cyl, 'metal', local( 0.26 * bulk, 0.54, 0, -legA, 0, 0, 0.34 * bulk, 1.05, 0.36 * bulk), bodyCol.map(c => c * 0.78), bossEm, 1, 0.55);
    }
    // Chestplate + Glowing Runic Core + WoW Oversized Spiked Pauldrons
    this.drawMesh(this.meshes.box, 'metal', local(0, 1.45, 0, 0, 0, 0, 0.90 * bulk, 1.02, 0.54 * bulk), bodyCol, bossEm, 1, 0.65);
    this.drawMesh(this.meshes.oct, 'metal', local(0, 1.54, 0.30 * bulk, 0, 0, 0, 0.24 * bulk, 0.32 * bulk, 0.14), accentCol, accentCol.map(c => c * 0.65), 1, 0.95);
    this.drawMesh(this.meshes.box, 'metal', local(-0.66 * bulk, 1.84, 0, 0, 0, 0.28, 0.48 * bulk, 0.38 * bulk, 0.52 * bulk), accentCol, bossEm, 1, 0.8);
    this.drawMesh(this.meshes.box, 'metal', local( 0.66 * bulk, 1.84, 0, 0, 0, -0.28, 0.48 * bulk, 0.38 * bulk, 0.52 * bulk), accentCol, bossEm, 1, 0.8);
    if (opts.shape === 'boss' || opts.shape === 'brute') {
      this.drawMesh(this.meshes.cone, 'metal', local(-0.84 * bulk, 2.12, 0, 0, 0, 0.42, 0.24 * bulk, 0.56 * bulk, 0.24 * bulk), accentCol, bossEm);
      this.drawMesh(this.meshes.cone, 'metal', local( 0.84 * bulk, 2.12, 0, 0, 0, -0.42, 0.24 * bulk, 0.56 * bulk, 0.24 * bulk), accentCol, bossEm);
    }

    // Helm + Horn Crest + Glowing Eyes
    this.drawMesh(this.meshes.box, 'metal', local(0, 2.22, 0, 0, 0, 0, 0.50 * bulk, 0.52 * bulk, 0.50 * bulk), accentCol.map(c => c * 0.92), bossEm, 1, 0.7);
    if (opts.shape === 'boss' || opts.shape === 'caster') {
      this.drawMesh(this.meshes.cone, 'metal', local(-0.28 * bulk, 2.58, 0, 0, 0, 0.36, 0.16 * bulk, 0.52 * bulk, 0.16 * bulk), accentCol, accentCol.map(c => c * 0.35));
      this.drawMesh(this.meshes.cone, 'metal', local( 0.28 * bulk, 2.58, 0, 0, 0, -0.36, 0.16 * bulk, 0.52 * bulk, 0.16 * bulk), accentCol, accentCol.map(c => c * 0.35));
    }
    const eyeCol = opts.isNpc ? [0.4, 0.95, 1.0] : [1.0, 0.36, 0.18];
    this.drawMesh(this.meshes.box, 'metal', local(-0.13 * bulk, 2.25, 0.26 * bulk, 0, 0, 0, 0.12, 0.08, 0.08), eyeCol, eyeCol);
    this.drawMesh(this.meshes.box, 'metal', local( 0.13 * bulk, 2.25, 0.26 * bulk, 0, 0, 0, 0.12, 0.08, 0.08), eyeCol, eyeCol);

    // Arms + Sculpted Weapon (Sword or Glowing Staff)
    this.drawMesh(this.meshes.cyl, 'metal', local(-0.66 * bulk, 1.35, 0.08, -armA * 0.45, 0, 0, 0.28 * bulk, 0.88, 0.28 * bulk), bodyCol, bossEm);
    this.drawMesh(this.meshes.cyl, 'metal', local( 0.66 * bulk, 1.35, 0.12, -armA, 0, 0, 0.28 * bulk, 0.88, 0.28 * bulk), bodyCol, bossEm);
    this.drawMesh(this.meshes.box, 'metal', local( 0.72 * bulk, 1.48, 0.76, 0.45 - armA, 0, 0, 0.13, 1.65, 0.15), accentCol, accentCol.map(c => c * 0.45), 1, 0.95);
    if (opts.shape === 'boss' || opts.shape === 'caster') {
      this.drawMesh(this.meshes.oct, 'metal', local( 0.72 * bulk, 2.25, 1.12, 0, performance.now() * 0.004, 0, 0.36, 0.46, 0.36), accentCol, accentCol.map(c => c * 0.85));
    }

    // Layered Multi-Blade MU Season 6 Wings!
    if (opts.wings) {
      const wCol = opts.wingColor || accentCol;
      const wEm = wCol.map(c => c * 0.48);
      const flap = Math.sin(walkPhase * 1.2 + performance.now() * 0.0045) * 0.24;
      for (const side of [-1, 1]) {
        // Upper dramatic swept wing blade
        this.drawMesh(this.meshes.box, 'metal', local(side * 1.15 * bulk, 2.08, -0.45, 0.18, -side * (0.36 + flap), -side * 0.42, 1.75, 0.52, 0.08), wCol, wEm, 0.9, 0.85);
        // Middle wing feather tier
        this.drawMesh(this.meshes.box, 'metal', local(side * 1.02 * bulk, 1.62, -0.50, 0.22, -side * (0.44 + flap * 0.9), -side * 0.18, 1.42, 0.40, 0.07), wCol.map(c => c * 0.86), wEm.map(c => c * 0.8), 0.84, 0.8);
        // Lower tail feather tip
        this.drawMesh(this.meshes.cone, 'metal', local(side * 0.82 * bulk, 1.18, -0.52, 0.25, -side * (0.48 + flap * 0.7), side * 0.65, 0.44, 1.15, 0.12), [1.0, 0.92, 0.65], wEm, 0.82, 0.9);
      }
    }
    // Floating Raid Boss Crown
    if (opts.shape === 'boss') {
      this.drawMesh(this.meshes.oct, 'metal', local(0, 2.95, 0, 0, performance.now() * 0.0025, 0, 0.48, 0.72, 0.48), [1, 0.86, 0.25], [0.95, 0.70, 0.12]);
    }
  }

  drawFirstPersonViewmodel(state, timeSec) {
    const gl = this.gl;
    gl.clear(gl.DEPTH_BUFFER_BIT);

    const aspect = this.width / this.height;
    const vmProj = mat4Perspective(58 * Math.PI / 180, aspect, 0.05, 25);
    const vmView = mat4Identity();
    const vp = mat4Multiply(vmProj, vmView);

    gl.uniformMatrix4fv(this.loc.uViewProj, false, vp);
    gl.uniform3fv(this.loc.uCamPos, [0, 0, 0]);
    gl.uniform1f(this.loc.uFogDensity, 0.0);
    // Crisp studio lighting on First-Person weapon so metallic bevels always gleam!
    gl.uniform3fv(this.loc.uSunDir, [0.45, 0.75, 0.55]);
    gl.uniform3fv(this.loc.uSunColor, [1.0, 0.94, 0.84]);
    gl.uniform3fv(this.loc.uAmbient, [0.46, 0.44, 0.42]);

    const cls = state.classData;
    const weapon = state.equipment.weapon;
    const plus = weapon ? (weapon.plus || 0) : 0;
    const rarCol = weapon ? hexToRgb(RARITIES[weapon.rarity].color) : [0.85, 0.85, 0.88];

    // MU Online +7..+15 weapon glow pulse!
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 5.2);
    const glowStrength = plus >= 13 ? 0.85 : plus >= 10 ? 0.62 : plus >= 7 ? 0.36 : plus >= 4 ? 0.18 : 0.07;
    const glowColor = plus >= 13 ? [1.0, 0.78, 0.24] : plus >= 10 ? [0.45, 0.82, 1.0] : rarCol;
    const bladeEmissive = glowColor.map(c => c * glowStrength * (0.78 + pulse * 0.32));

    const moving = state.player.isMoving ? 1 : 0;
    const bobX = Math.sin(timeSec * 7.5) * 0.024 * moving;
    const bobY = Math.abs(Math.cos(timeSec * 7.5)) * 0.026 * moving + Math.sin(timeSec * 2.1) * 0.007;

    const sw = state.player.attackAnim || 0;
    const swingArc = Math.sin(sw * Math.PI);
    const swRotX = -swingArc * 0.82;
    const swRotY = swingArc * 0.55;
    const swPush = -swingArc * 0.28;

    const wt = cls.weaponType;
    const drawPart = (root, mesh, tex, tx, ty, tz, rx, ry, rz, sx, sy, sz, col, em = [0,0,0], alpha = 1, spec = 0.9) => {
      const m = mat4Multiply(root, mat4TRS(tx, ty, tz, rx, ry, rz, sx, sy, sz));
      this.drawMesh(this.meshes[mesh], tex, m, col, em, alpha, spec);
    };

    if (wt === 'sword_shield' || wt === 'runeblade') {
      // Right hand: Hierarchically Joined Sculpted MU Dragon Sword / Rune Blade
      const root = mat4TRS(
        0.58 + bobX - swingArc * 0.24,
        -0.46 - bobY + swingArc * 0.10,
        -1.02 + swPush,
        -0.32 + swRotX,
        -0.28 + swRotY,
        0.22,
        1, 1, 1
      );
      const bladeCol = wt === 'runeblade' ? [0.76, 0.56, 1.0] : [0.88, 0.92, 0.98];
      const coreCol = wt === 'runeblade' ? [0.82, 0.36, 1.0] : glowColor;
      // Pommel + Leather Grip
      drawPart(root, 'oct', 'metal', 0, -0.22, 0, 0, 0, 0, 0.075, 0.085, 0.075, [0.95, 0.78, 0.28], [0.25, 0.16, 0.04]);
      drawPart(root, 'cyl', 'wood',  0, -0.09, 0, 0, 0, 0, 0.048, 0.24, 0.048, [0.42, 0.24, 0.14], [0,0,0], 1, 0.3);
      // Winged Golden Crossguard + Gem
      drawPart(root, 'box', 'metal', 0,  0.04, 0, 0, 0, 0, 0.28, 0.055, 0.075, [0.96, 0.78, 0.28], [0.24, 0.16, 0.04]);
      drawPart(root, 'oct', 'metal', 0,  0.04, 0.04, 0, 0, 0, 0.065, 0.075, 0.04, coreCol, coreCol.map(c => c * 0.75));
      // Fullered Broad Blade + Glowing Rune Strip + Tapered Tip (all seamlessly joined!)
      drawPart(root, 'box',  'metal', 0, 0.44, 0, 0, 0, 0, 0.105, 0.76, 0.030, bladeCol, bladeEmissive, 1, 1.0);
      drawPart(root, 'box',  'metal', 0, 0.42, 0, 0, 0, 0, 0.036, 0.66, 0.036, coreCol, coreCol.map(c => c * (0.45 + glowStrength * 0.5)), 1, 1.0);
      drawPart(root, 'cone', 'metal', 0, 0.92, 0, 0, 0, 0, 0.095, 0.22, 0.032, bladeCol, bladeEmissive, 1, 1.0);

      // Left hand: Dragon Shield (DK) or Floating Runic Crystal (MG)
      if (wt === 'sword_shield') {
        const shRoot = mat4TRS(-0.68 - bobX * 0.6, -0.52 - bobY, -0.96, 0.10, 0.48, -0.08, 1, 1, 1);
        drawPart(shRoot, 'box', 'metal', 0, 0, 0, 0, 0, 0, 0.40, 0.52, 0.05, [0.68, 0.18, 0.16], [0.12, 0.03, 0.02], 1, 0.8);
        drawPart(shRoot, 'box', 'metal', 0, 0, 0.02, 0, 0, 0, 0.44, 0.06, 0.04, [0.95, 0.78, 0.28], [0.22, 0.15, 0.04]);
        drawPart(shRoot, 'oct', 'metal', 0, 0.02, 0.05, 0, 0, 0, 0.14, 0.20, 0.06, [1.0, 0.80, 0.28], [0.42, 0.28, 0.06]);
      } else {
        this.drawMesh(this.meshes.oct, 'metal', mat4TRS(-0.56 - bobX, -0.38 - bobY, -0.94, timeSec * 1.6, timeSec * 2.1, 0, 0.15, 0.18, 0.15), [0.75, 0.45, 1.0], [0.68, 0.32, 0.98]);
      }
    } else if (wt === 'staff' || wt === 'scepter' || wt === 'stick_book') {
      const root = mat4TRS(0.56 + bobX, -0.44 - bobY, -1.00 + swPush * 0.6, -0.22 + swRotX * 0.5, -0.15, 0.14, 1, 1, 1);
      const rodCol = wt === 'scepter' ? [0.92, 0.74, 0.25] : wt === 'stick_book' ? [0.72, 0.22, 0.52] : [0.46, 0.66, 0.98];
      const orbCol = wt === 'scepter' ? [1.0, 0.78, 0.20] : wt === 'stick_book' ? [1.0, 0.30, 0.68] : [0.35, 0.78, 1.0];
      drawPart(root, 'cyl', 'metal', 0, 0.22, 0, 0, 0, 0, 0.052, 1.02, 0.052, rodCol, bladeEmissive.map(c => c * 0.5));
      drawPart(root, 'box', 'metal', 0, 0.72, 0, 0, 0, 0, 0.22, 0.05, 0.06, [0.96, 0.80, 0.30], [0.28, 0.20, 0.06]);
      drawPart(root, 'oct', 'metal', 0, 0.88, 0, timeSec * 1.4, timeSec * 2.4, 0, 0.17, 0.23, 0.17, orbCol, orbCol.map(c => c * (0.68 + pulse * 0.32)), 0.96, 1.0);
      if (wt === 'stick_book') {
        const bk = mat4TRS(-0.58 - bobX, -0.36 - bobY + Math.sin(timeSec * 3) * 0.02, -0.92, 0.4, 0.45, -0.15, 1, 1, 1);
        drawPart(bk, 'box', 'wood', 0, 0, 0, 0, 0, 0, 0.30, 0.06, 0.38, [0.58, 0.14, 0.34], [0.22, 0.04, 0.15]);
        drawPart(bk, 'oct', 'metal', 0, 0.12, 0, 0, timeSec * 2.5, 0, 0.10, 0.14, 0.10, [1, 0.35, 0.8], [0.85, 0.2, 0.65]);
      } else {
        this.drawMesh(this.meshes.oct, 'metal', mat4TRS(-0.56 - bobX, -0.36 - bobY + Math.sin(timeSec * 3.4) * 0.025, -0.92, timeSec, timeSec * 2.2, 0, 0.14, 0.14, 0.14), orbCol, orbCol.map(c => c * 0.78));
      }
    } else if (wt === 'bow') {
      const root = mat4TRS(-0.44 - bobX, -0.22 - bobY, -0.94 + swingArc * 0.10, 0, 0.22, 0, 1, 1, 1);
      drawPart(root, 'box', 'wood', 0,  0.22, 0, -0.28, 0, 0.18, 0.048, 0.50, 0.055, [0.55, 0.95, 0.65], bladeEmissive);
      drawPart(root, 'box', 'wood', 0, -0.22, 0,  0.28, 0,-0.18, 0.048, 0.50, 0.055, [0.55, 0.95, 0.65], bladeEmissive);
      drawPart(root, 'cyl', 'metal', 0.16, 0, -0.04 + swingArc * 0.22, Math.PI / 2, 0, 0, 0.022, 0.76, 0.022, [0.88, 1.0, 0.65], [0.45, 0.95, 0.45]);
    } else {
      const punchL = sw > 0.5 ? Math.sin((sw - 0.5) * 2 * Math.PI) : 0;
      const punchR = sw <= 0.5 && sw > 0 ? Math.sin(sw * 2 * Math.PI) : 0;
      for (const [side, p] of [[-1, punchL], [1, punchR]]) {
        const root = mat4TRS(side * (0.48 - p * 0.14) + bobX * side, -0.40 - bobY + p * 0.10, -0.88 - p * 0.40, 0.12, -side * 0.24, 0, 1, 1, 1);
        drawPart(root, 'box', 'metal', 0, 0, 0, 0, 0, 0, 0.20, 0.18, 0.28, [0.82, 0.35, 0.16], bladeEmissive);
        drawPart(root, 'cone', 'metal', -0.05, 0.02, -0.24, -Math.PI / 2, 0, 0, 0.065, 0.32, 0.065, [1.0, 0.76, 0.28], [0.75, 0.42, 0.10]);
        drawPart(root, 'cone', 'metal',  0.05, 0.02, -0.24, -Math.PI / 2, 0, 0, 0.065, 0.32, 0.065, [1.0, 0.76, 0.28], [0.75, 0.42, 0.10]);
      }
    }
  }

  render(state, timeSec) {
    const gl = this.gl;
    const zone = ZONES[state.zoneId];
    this.loadZone(state.zoneId);

    const p = state.player;
    const aspect = this.width / this.height;
    const proj = mat4Perspective(72 * Math.PI / 180, aspect, 0.15, 210);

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
      camPos = [
        p.x - lookDirX * dist + sx,
        p.y + 3.4 - lookDirY * dist * 0.65 + sy,
        p.z - lookDirZ * dist
      ];
      camTarget = [p.x, p.y + 2.0, p.z];
    } else {
      // TRUE FIRST-PERSON CAMERA (default!)
      camPos = [p.x + sx, p.y + 2.15 + bob + sy, p.z];
      camTarget = [camPos[0] + lookDirX * 10, camPos[1] + lookDirY * 10, camPos[2] + lookDirZ * 10];
    }

    const view = mat4LookAt(camPos, camTarget);
    this.viewProj = mat4Multiply(proj, view);

    gl.clearColor(zone.fogColor[0], zone.fogColor[1], zone.fogColor[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 1. Sky Dome Pass
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.skyProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuad);
    gl.enableVertexAttribArray(this.skyLoc.aPos);
    gl.vertexAttribPointer(this.skyLoc.aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(this.skyLoc.uSkyTop, zone.skyTop);
    gl.uniform3fv(this.skyLoc.uSkyHorizon, zone.skyHorizon);
    gl.uniform3fv(this.skyLoc.uSunColor, zone.sunColor);

    const sunWorld = [camPos[0] + zone.sunDir[0] * 100, camPos[1] + zone.sunDir[1] * 100, camPos[2] + zone.sunDir[2] * 100];
    const sClipX = this.viewProj[0]*sunWorld[0] + this.viewProj[4]*sunWorld[1] + this.viewProj[8]*sunWorld[2] + this.viewProj[12];
    const sClipY = this.viewProj[1]*sunWorld[0] + this.viewProj[5]*sunWorld[1] + this.viewProj[9]*sunWorld[2] + this.viewProj[13];
    const sClipW = this.viewProj[3]*sunWorld[0] + this.viewProj[7]*sunWorld[1] + this.viewProj[11]*sunWorld[2] + this.viewProj[15];
    if (sClipW > 0.1) {
      gl.uniform2f(this.skyLoc.uSunScreen, (sClipX / sClipW) * 0.5 + 0.5, (sClipY / sClipW) * 0.5 + 0.5);
      gl.uniform1f(this.skyLoc.uSunVis, 1.0);
    } else {
      gl.uniform2f(this.skyLoc.uSunScreen, -2, -2);
      gl.uniform1f(this.skyLoc.uSunVis, 0.0);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.DEPTH_TEST);

    // 2. World Pass Setup
    gl.useProgram(this.worldProg);
    gl.uniformMatrix4fv(this.loc.uViewProj, false, this.viewProj);
    gl.uniform3fv(this.loc.uCamPos, camPos);
    gl.uniform3fv(this.loc.uSunDir, zone.sunDir);
    gl.uniform3fv(this.loc.uSunColor, zone.sunColor);
    gl.uniform3fv(this.loc.uAmbient, zone.ambient);
    gl.uniform3fv(this.loc.uFogColor, zone.fogColor);
    gl.uniform1f(this.loc.uFogDensity, zone.fogDensity);
    gl.uniform1i(this.loc.uTex, 0);

    // Gather up to 6 dynamic point lights (nearest torches + active spells)
    const lights = [];
    for (const t of this.zoneTorches) {
      const flick = 0.88 + 0.16 * Math.sin(timeSec * 8 + t.x * 1.7);
      lights.push({ d: Math.hypot(t.x - p.x, t.z - p.z), x: t.x, y: t.y, z: t.z, col: t.color.map(c => c * flick), rad: t.rad });
    }
    for (const v of state.vfx) {
      lights.push({ d: 0, x: v.x, y: v.y + 1.5, z: v.z, col: v.rgb, rad: 18 });
    }
    lights.sort((a, b) => a.d - b.d);
    const activeLights = lights.slice(0, 6);
    const lPos = new Float32Array(18), lCol = new Float32Array(18), lRad = new Float32Array(6);
    activeLights.forEach((l, i) => {
      lPos[i*3] = l.x; lPos[i*3+1] = l.y; lPos[i*3+2] = l.z;
      lCol[i*3] = l.col[0]; lCol[i*3+1] = l.col[1]; lCol[i*3+2] = l.col[2];
      lRad[i] = l.rad;
    });
    gl.uniform1i(this.loc.uNumLights, activeLights.length);
    gl.uniform3fv(this.loc.uLightPos, lPos);
    gl.uniform3fv(this.loc.uLightCol, lCol);
    gl.uniform1fv(this.loc.uLightRad, lRad);

    // Draw Terrain
    const terrainEmissive = zone.groundTex === 'lava' ? [0.45, 0.12, 0.03] : [0, 0, 0];
    this.drawMesh(this.terrainMesh, zone.groundTex, mat4Identity(), [1, 1, 1], terrainEmissive, 1.0, 0.15, [1, 1]);

    // Draw Zone Architecture Props
    for (const pr of this.zoneProps) {
      const m = mat4TRS(
        pr.x, pr.y + (pr.bob ? Math.sin(timeSec * 2.5 + pr.x) * pr.bob : 0), pr.z,
        pr.rx, pr.ry + (pr.spin ? timeSec * pr.spin : 0), pr.rz,
        pr.sx, pr.sy, pr.sz
      );
      this.drawMesh(this.meshes[pr.mesh], pr.tex, m, pr.color, pr.emissive, pr.alpha, pr.spec, pr.uvScale);
    }

    // Draw Portals (spinning glowing warp rings!)
    for (const pt of (zone.portals || [])) {
      const py = terrainHeight(state.zoneId, pt.x, pt.z);
      const rgb = hexToRgb(pt.color);
      this.drawMesh(this.meshes.ring, 'metal', mat4TRS(pt.x, py + 0.18, pt.z, 0, timeSec * 1.4, 0, 2.6, 1, 2.6), rgb, rgb.map(c => c * 0.8), 0.9);
      this.drawMesh(this.meshes.cyl, 'metal', mat4TRS(pt.x, py + 2.4, pt.z, 0, -timeSec * 2, 0, 2.2, 4.6, 2.2), rgb, rgb.map(c => c * 0.55), 0.34);
    }

    // Draw PvP Capture Point Flag Pillars (Valle de Loren)
    for (const cp of (state.capturePoints || [])) {
      const cy = terrainHeight(state.zoneId, cp.x, cp.z);
      const col = cp.owner === 'ally' ? [0.28, 0.68, 1.0] : cp.owner === 'enemy' ? [1.0, 0.28, 0.28] : [0.95, 0.82, 0.35];
      this.drawMesh(this.meshes.ring, 'metal', mat4TRS(cp.x, cy + 0.15, cp.z, 0, timeSec, 0, 6.2, 1, 6.2), col, col.map(c => c * 0.7), 0.85);
      this.drawMesh(this.meshes.cyl, 'metal', mat4TRS(cp.x, cy + 4.0, cp.z, 0, 0, 0, 0.35, 8.0, 0.35), [0.85, 0.80, 0.72]);
      this.drawMesh(this.meshes.box, 'metal', mat4TRS(cp.x + 1.2, cy + 6.4, cp.z, 0, Math.sin(timeSec * 3) * 0.25, 0, 2.4, 1.6, 0.12), col, col.map(c => c * 0.55));
    }

    // Draw NPCs
    for (const npc of (zone.npcs || [])) {
      const ny = terrainHeight(state.zoneId, npc.x, npc.z);
      const yawToPlayer = Math.atan2(p.x - npc.x, p.z - npc.z);
      const col = hexToRgb(npc.color);
      this.drawHumanoid(npc.x, ny, npc.z, yawToPlayer, 1.08, [0.30, 0.34, 0.42], col, 0, 0, {
        isNpc: true,
        wings: npc.role === 'dungeon',
        wingColor: [1.0, 0.90, 0.45]
      });
    }

    // Draw Remote Multiplayer Players (Real-Time 3D Heroes with MU Season 6 Wings!)
    for (const rp of (state.remotePlayers?.values() || [])) {
      const rCls = CLASS_DATA[rp.classId] || CLASS_DATA.dk;
      const bodyCol = rp.factionId === 'legion' ? [0.36, 0.18, 0.22] : [0.18, 0.28, 0.42];
      const accentCol = hexToRgb(rCls.color);
      this.drawHumanoid(rp.x, rp.y, rp.z, rp.yaw, 1.08, bodyCol, accentCol, rp.walkPhase || 0, rp.attackAnim || 0, {
        isNpc: rp.factionId === state.factionId,
        wings: (rp.wingsTier || 0) > 0,
        wingColor: rp.wingColor ? hexToRgb(rp.wingColor) : accentCol
      });
      if (state.targetId === 'player:' + rp.id) {
        const pulse = 0.88 + 0.14 * Math.sin(timeSec * 6);
        this.drawMesh(this.meshes.ring, 'metal', mat4TRS(rp.x, rp.y + 0.14, rp.z, 0, timeSec * 1.6, 0, 1.55 * pulse, 1, 1.55 * pulse), [1.0, 0.24, 0.20], [1.0, 0.20, 0.15], 0.92);
      }
    }

    // Draw Monsters & Bosses
    for (const m of state.mobs) {
      if (m.dead) continue;
      const my = terrainHeight(state.zoneId, m.x, m.z);
      this.drawHumanoid(m.x, my, m.z, m.yaw, m.scale, m.bodyRgb, m.accentRgb, m.walkPhase, m.swingAnim, {
        shape: m.shape,
        wings: m.wings,
        hitFlash: m.hitFlash
      });
      // WoW Target Selection Circle under targeted mob!
      if (state.targetId === m.uid) {
        const ringR = 1.45 * m.scale;
        const pulse = 0.88 + 0.14 * Math.sin(timeSec * 6);
        this.drawMesh(this.meshes.ring, 'metal', mat4TRS(m.x, my + 0.14, m.z, 0, timeSec * 1.5, 0, ringR * pulse, 1, ringR * pulse), [1.0, 0.24, 0.20], [1.0, 0.20, 0.15], 0.92);
      }
    }

    // Draw Ground Boss AoE Telegraphs (dodge in First-Person!)
    for (const tg of state.telegraphs) {
      const ty = terrainHeight(state.zoneId, tg.x, tg.z) + 0.16;
      const pct = Math.min(1, tg.elapsed / tg.duration);
      this.drawMesh(this.meshes.ring, 'metal', mat4TRS(tg.x, ty, tg.z, 0, timeSec * 2, 0, tg.radius, 1, tg.radius), tg.rgb, tg.rgb, 0.95);
      this.drawMesh(this.meshes.disc, 'metal', mat4TRS(tg.x, ty - 0.02, tg.z, 0, 0, 0, tg.radius * pct, 1, tg.radius * pct), tg.rgb, tg.rgb.map(c => c * 0.85), 0.36);
    }

    // Draw 3D Dropped Loot Beams (MU Online glowing item pillars!)
    for (const drop of state.drops) {
      const dy = terrainHeight(state.zoneId, drop.x, drop.z);
      const col = hexToRgb(drop.color);
      this.drawMesh(this.meshes.oct, 'metal', mat4TRS(drop.x, dy + 0.65 + Math.sin(timeSec * 4 + drop.x) * 0.18, drop.z, 0, timeSec * 2.8, 0, 0.45, 0.65, 0.45), col, col, 0.95);
      this.drawMesh(this.meshes.cyl, 'metal', mat4TRS(drop.x, dy + 2.8, drop.z, 0, timeSec, 0, 0.28, 5.6, 0.28), col, col, 0.34);
    }

    // Draw 3D Spell VFX
    for (const v of state.vfx) {
      const prog = 1 - v.life / v.maxLife;
      const alpha = Math.max(0, 1 - prog);
      if (v.kind === 'ring') {
        const r = 0.8 + prog * (v.radius || 7.5);
        this.drawMesh(this.meshes.ring, 'metal', mat4TRS(v.x, v.y + 0.45 + prog * 1.2, v.z, 0, timeSec * 6, 0, r, 1, r), v.rgb, v.rgb, alpha * 0.9);
      } else if (v.kind === 'pillar') {
        this.drawMesh(this.meshes.cyl, 'metal', mat4TRS(v.x, v.y + 3.5, v.z, 0, timeSec * 5, 0, (v.radius || 1.6) * (1 - prog * 0.4), 7.5, (v.radius || 1.6) * (1 - prog * 0.4)), v.rgb, v.rgb, alpha * 0.72);
      } else {
        this.drawMesh(this.meshes.oct, 'metal', mat4TRS(v.x, v.y, v.z, timeSec * 8, timeSec * 6, 0, v.scale || 0.75, v.scale || 0.75, v.scale || 0.75), v.rgb, v.rgb, alpha * 0.95);
      }
    }

    // Draw Weather Particles (snow, Lorencia embers, Noria pollen, Kalima arcane motes)
    const wCol = zone.weather === 'snow' ? [0.92, 0.96, 1.0]
               : zone.weather === 'pollen' ? [0.45, 1.0, 0.68]
               : zone.weather === 'arcane' ? [0.76, 0.48, 1.0]
               : [1.0, 0.68, 0.28];
    for (const wp of this.weatherParticles) {
      const fall = zone.weather === 'snow' ? -wp.spd * 2.2 : 0.65 * wp.spd;
      const py = ((wp.y + timeSec * fall) % 18 + 18) % 18 + 0.6;
      const px = p.x + ((wp.x - p.x + 45) % 90 + 90) % 90 - 45 + Math.sin(timeSec + wp.phase) * 0.6;
      const pz = p.z + ((wp.z - p.z + 45) % 90 + 90) % 90 - 45;
      this.drawMesh(this.meshes.oct, 'metal', mat4TRS(px, py, pz, 0, timeSec, 0, 0.14, 0.14, 0.14), wCol, wCol, 0.68);
    }

    // 3. Draw Player (Third-Person with MU Wings OR First-Person 3D Weapon Viewmodel!)
    if (p.thirdPerson) {
      const wings = state.equipment.wings;
      this.drawHumanoid(p.x, p.y, p.z, p.yaw, 1.05, [0.24, 0.28, 0.36], hexToRgb(state.classData.color), p.walkPhase, p.attackAnim, {
        wings: !!wings,
        wingColor: wings ? hexToRgb(wings.wingColor || '#ffae2b') : [1, 0.8, 0.3]
      });
    } else {
      this.drawFirstPersonViewmodel(state, timeSec);
    }
  }
}
