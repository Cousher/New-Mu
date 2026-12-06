// MU: Crónicas de Lorencia — Three.js WebGL2 AAA Engine (PBR + HDR IBL + PCFSoftShadowMap + UnrealBloomPass + GLTFLoader)
import {
  THREE,
  EffectComposer,
  RenderPass,
  UnrealBloomPass,
  OutputPass,
  RoomEnvironment
} from '../../vendor/three-engine.js';
import { ZONES } from '../data/world.js';
import { CLASS_DATA } from '../data/classes.js';
import { RARITIES } from '../data/items.js';
import { hexToRgb, terrainHeight } from './math.js';
import { buildPbrTextures } from './pbrTextures.js';
import { ModelLibrary } from './modelLoader.js';
import { createCharacterRig, createViewmodelRig, getSharedGeos, injectMuEnchantShader } from './characterRig.js';

// =========================================================================
// CUSTOM GLSL SHADERS (HDR Sky Dome, Volcanic Lava Sea, Water, Portals)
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
    p = p * 2.05 + vec2(11.3, 7.1);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = clamp(dir.y, 0.0, 1.0);

  // Linear HDR twilight / crimson / abyssal sky gradient
  vec3 topLin = pow(uSkyTop, vec3(2.15));
  vec3 horLin = pow(uSkyHorizon, vec3(2.15));
  vec3 sunLin = pow(uSunColor, vec3(2.0));
  vec3 col = mix(horLin, topLin, pow(h, 0.52));

  // Sun / Moon scattering disc & atmospheric halo
  vec3 sunD = normalize(uSunDir);
  float sunAmt = max(dot(dir, sunD), 0.0);
  col += sunLin * pow(sunAmt, 10.0) * 0.35;
  col += sunLin * pow(sunAmt, 140.0) * 1.45;

  // Drifting volumetric FBM cloud deck
  if (dir.y > 0.02) {
    vec2 cloudUv = dir.xz / (dir.y + 0.24) * 1.25 + vec2(uTime * 0.011, -uTime * 0.006);
    float c1 = fbm(cloudUv);
    float c2 = fbm(cloudUv * 2.1 - vec2(uTime * 0.008, 0.0));
    float cloud = smoothstep(0.45, 0.80, c1 * 0.72 + c2 * 0.35) * smoothstep(0.02, 0.22, dir.y);
    vec3 cloudLit = mix(topLin * 0.72, horLin * 1.15 + sunLin * 0.25, 0.45 + 0.55 * sunAmt);
    col = mix(col, cloudLit, cloud * 0.58);
  }

  // Crisp circular pinpoint twinkling stars in upper dome
  if (dir.y > 0.08) {
    vec2 starUv = dir.xz / (dir.y + 0.38) * 34.0;
    vec2 cell = floor(starUv);
    vec2 f = fract(starUv) - 0.5;
    float rnd = hash21(cell);
    if (rnd > 0.962) {
      vec2 jitter = vec2(hash21(cell + 13.7), hash21(cell + 29.1)) - 0.5;
      float d = length(f - jitter * 0.55);
      float dotStar = smoothstep(0.11, 0.012, d);
      float twinkle = 0.60 + 0.40 * sin(uTime * (2.5 + rnd * 4.0) + rnd * 40.0);
      col += vec3(0.95, 0.94, 1.0) * dotStar * twinkle * smoothstep(0.08, 0.32, dir.y) * 1.35;
    }
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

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
  vec2 uv1 = vUv * 20.0 + vec2(uTime * 0.06, -uTime * 0.04);
  vec2 uv2 = vUv * 12.0 - vec2(uTime * 0.04, uTime * 0.05);
  vec3 c1 = texture2D(uMap, uv1).rgb;
  vec3 c2 = texture2D(uMap, uv2).rgb;
  float heat = smoothstep(0.28, 0.85, (c1.r + c2.r) * 0.55);
  vec3 darkCrust = vec3(0.11, 0.02, 0.01);
  vec3 magma = mix(vec3(1.15, 0.24, 0.03), vec3(2.2, 1.25, 0.25), heat);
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
  float spiral = sin(vUv.x * 18.85 + vUv.y * 10.0 - uTime * 5.2) * 0.5 + 0.5;
  float bands  = sin(vUv.y * 22.0 - uTime * 4.5) * 0.5 + 0.5;
  float edgeFade = sin(vUv.y * 3.14159);
  vec3 col = uColor * (0.95 + spiral * 1.15 + bands * 0.55);
  gl_FragColor = vec4(col, (0.28 + 0.48 * spiral) * edgeFade);
}
`;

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
    this.threeRenderer.toneMappingExposure = 0.90;
    this.threeRenderer.outputColorSpace = THREE.SRGBColorSpace;
    this.threeRenderer.autoClear = false;
    this.gl = this.threeRenderer.getContext();

    // Real HDR Image-Based Lighting (PMREM RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.threeRenderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // World Scene + Camera
    this.scene = new THREE.Scene();
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.36;
    this.camera = new THREE.PerspectiveCamera(64, this.width / Math.max(1, this.height), 0.15, 360);

    // First-Person Viewmodel Scene + Camera (zero wall/mob clipping, balanced HDR lighting with zero specular blowout)
    this.viewScene = new THREE.Scene();
    this.viewScene.environment = this.envTexture;
    this.viewScene.environmentIntensity = 0.24;
    this.viewCamera = new THREE.PerspectiveCamera(56, this.width / Math.max(1, this.height), 0.05, 12);
    const vKey = new THREE.DirectionalLight(0xfff0d6, 0.78);
    vKey.position.set(1.4, 2.2, 2.0);
    const vRim = new THREE.DirectionalLight(0x7cb8ff, 0.42);
    vRim.position.set(-2.0, 1.2, -1.6);
    const vHemi = new THREE.HemisphereLight(0xd8e8ff, 0x3b2c20, 0.40);
    this.viewScene.add(vKey, vRim, vHemi);

    // Post-Processing Pipeline: World RenderPass -> Viewmodel RenderPass -> UnrealBloomPass -> ACES OutputPass
    this.composer = new EffectComposer(this.threeRenderer);
    this.worldPass = new RenderPass(this.scene, this.camera);
    this.viewPass = new RenderPass(this.viewScene, this.viewCamera);
    this.viewPass.clear = false;
    this.viewPass.clearDepth = true;
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(this.width, this.height),
      0.20, // cinematic subtle Unreal bloom strength
      0.40, // crisp halo radius
      1.45  // strict HDR threshold: runes, flames, lava & wings glow without blowing out metal weapons!
    );
    this.outputPass = new OutputPass();
    this.composer.addPass(this.worldPass);
    this.composer.addPass(this.viewPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);

    // World Lights
    this.sunLight = new THREE.DirectionalLight(0xffe6ba, 1.55);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 150;
    const sc = 42;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x8aa8d8, 0x3a2e24, 0.85);
    this.scene.add(this.hemiLight);

    // Sky Dome
    this.skyUniforms = {
      uSkyTop: { value: new THREE.Color(0x16243d) },
      uSkyHorizon: { value: new THREE.Color(0x5c4c38) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.72, 0.52) },
      uSunColor: { value: new THREE.Color(0xffe6b8) },
      uTime: { value: 0 }
    };
    this.skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(250, 32, 20),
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

    // First-Person 3D Glowing Slash Crescent Trail (flashes dynamically along strike trajectory!)
    const arcGeo = new THREE.RingGeometry(0.22, 0.33, 28, 1, -0.55, 2.05);
    this.slashArcMat = new THREE.MeshBasicMaterial({
      color: 0xff944d,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    this.slashArcMesh = new THREE.Mesh(arcGeo, this.slashArcMat);
    this.slashArcMesh.visible = false;
    this.viewScene.add(this.slashArcMesh);

    // PBR Textures + Real MU Season 6 GLB Model Library (upgrades entities, weapons & Lorencia props seamlessly as GLBs arrive!)
    this.textures = buildPbrTextures(this.threeRenderer);
    this.models = new ModelLibrary();
    this.models.onModelReady = key => {
      if (!key) return;
      if (key.startsWith('wing_') || key.startsWith('item_') || ['dk', 'dw', 'fe', 'mg', 'dl', 'sum', 'rf'].includes(key)) {
        this.playerRigKey = '';
      }
      if (key.startsWith('item_')) {
        this.viewmodelDirty = true;
      }
      if (key.startsWith('prop_') && this.currentZoneId === 'lorencia') {
        this.populateLorenciaMuProps();
      }
    };
    this.particleSprite = createSoftParticleTexture();

    // Dynamic Scene Containers
    this.zoneGroup = new THREE.Group();
    this.entityGroup = new THREE.Group();
    this.vfxGroup = new THREE.Group();
    this.scene.add(this.zoneGroup, this.entityGroup, this.vfxGroup);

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
    this.weatherPoints = null;
    this.weatherData = null;

    // Entity Rig Pools
    this.mobRigs = new Map();
    this.npcRigs = new Map();
    this.remoteRigs = new Map();
    this.playerRig = null;
    this.playerRigKey = '';
    this.viewmodel = null;
    this.viewmodelType = '';
    this.viewmodelDirty = false;

    // Selection Ring + Dynamic VFX Pools
    const ringGeo = new THREE.RingGeometry(0.80, 1.0, 40);
    ringGeo.rotateX(-Math.PI / 2);
    this.targetRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.92, side: THREE.DoubleSide })
    );
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);

    this.captureVisuals = new Map();
    this.dropVisuals = new Map();
    this.telegraphPool = [];
    this.vfxPool = [];

    // Projection Matrix synced for 2D HUD & Click-to-Target
    this.viewProj = new Float32Array(16);
    this._vpMat = new THREE.Matrix4();
    this.prevYaw = 0;
    this.swayYaw = 0;
    this.lastTimeSec = 0;

    // Live FPS Telemetry + Auto-Performance Governor + Top-12 Dynamic Shadow Budget (from OpenMu-Client-Babylon)
    this.fps = 60;
    this._fpsFrames = 0;
    this._fpsAccum = 0;
    this._lowFpsSec = 0;
    this._autoDowngraded = false;
    this._lastShadowRankSec = -1;
    this._contextLost = false;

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

  setQuality(mode) {
    this.quality = mode === 'medium' ? 'medium' : 'ultra';
    this.threeRenderer.setPixelRatio(this.quality === 'ultra' ? Math.min(window.devicePixelRatio || 1, 1.75) : 1.0);
    this.sunLight.shadow.mapSize.set(this.quality === 'ultra' ? 2048 : 1024, this.quality === 'ultra' ? 2048 : 1024);
    if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }
    this.resize(this.width, this.height);
    const btn = document.getElementById('btnGfxQuality');
    if (btn) btn.textContent = this.quality === 'ultra' ? `Gráficos: ULTRA` : `Gráficos: MEDIO`;
    return this.quality;
  }

  toggleQuality() {
    this._autoDowngraded = true; // User explicitly chose mode; don't override
    return this.setQuality(this.quality === 'ultra' ? 'medium' : 'ultra');
  }

  updatePerformanceGovernor(dt, state) {
    this._fpsFrames++;
    this._fpsAccum += dt;
    if (this._fpsAccum >= 0.5) {
      this.fps = Math.round(this._fpsFrames / this._fpsAccum);
      this._fpsFrames = 0;
      this._fpsAccum = 0;

      // Auto-light mode if real user GPU stays under 24 FPS for 3.5s (skip headless webdriver benchmarks)
      if (!this._autoDowngraded && this.quality === 'ultra' && state.started && !navigator.webdriver) {
        if (this.fps < 24) {
          this._lowFpsSec += 0.5;
          if (this._lowFpsSec >= 3.5) {
            this._autoDowngraded = true;
            this.setQuality('medium');
            state.addLog('Modo rendimiento MEDIO activado automáticamente (< 24 FPS). Puedes reactivar ULTRA en el botón Gráficos.', 'system');
          }
        } else {
          this._lowFpsSec = 0;
        }
      }
    }
  }

  // Top-12 Nearest Shadow Caster Budget (re-ranked every 0.25s, saves >50% shadow draw calls in crowds)
  updateShadowBudget(p, timeSec) {
    if (timeSec - this._lastShadowRankSec < 0.25) return;
    this._lastShadowRankSec = timeSec;
    const maxCasters = this.quality === 'ultra' ? 12 : 6;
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

  resize(w, h) {
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    const aspect = this.width / this.height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.viewCamera.aspect = aspect;
    this.viewCamera.updateProjectionMatrix();
    this.threeRenderer.setSize(this.width, this.height, false);
    this.composer.setSize(this.width, this.height);
    this.bloomPass.setSize(this.width, this.height);
  }

  clearEntityRigs() {
    while (this.entityGroup.children.length > 0) {
      this.entityGroup.remove(this.entityGroup.children[0]);
    }
    this.mobRigs.clear();
    this.npcRigs.clear();
    this.remoteRigs.clear();
    this.playerRig = null;
    this.playerRigKey = '';
  }

  makeMat(texKey, colorHex = 0xffffff, opts = {}) {
    const t = this.textures[texKey] || this.textures.wall;
    const rep = opts.repeat || [1, 1];
    let map = t.map, normalMap = t.normalMap, roughnessMap = t.roughnessMap;
    if (rep[0] !== 1 || rep[1] !== 1) {
      map = t.map.clone(); map.repeat.set(rep[0], rep[1]); map.needsUpdate = true;
      normalMap = t.normalMap.clone(); normalMap.repeat.set(rep[0], rep[1]); normalMap.needsUpdate = true;
      roughnessMap = t.roughnessMap.clone(); roughnessMap.repeat.set(rep[0], rep[1]); roughnessMap.needsUpdate = true;
    }
    return new THREE.MeshStandardMaterial({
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
  }

  // =========================================================================
  // ZONE WORLD BUILDER (128x128 Terrain + Gothic Architecture + Instanced Foliage)
  // =========================================================================
  buildZone(zoneId) {
    this.currentZoneId = zoneId;
    this.models.ensureZone(zoneId);
    const zone = ZONES[zoneId];

    // Clear previous zone meshes & entity rigs
    while (this.zoneGroup.children.length > 0) this.zoneGroup.remove(this.zoneGroup.children[0]);
    while (this.vfxGroup.children.length > 0) this.vfxGroup.remove(this.vfxGroup.children[0]);
    this.clearEntityRigs();
    this.captureVisuals.clear();
    this.dropVisuals.clear();
    this.telegraphPool = [];
    this.vfxPool = [];
    this.animatedShaderUniforms = [];
    this.animatedProps = [];
    this.flickerLights = [];
    this.portalMaterials = [];
    this.muPropMixers = [];
    this.fallbackLorenciaGroup = null;
    this.lorenciaMuPropGroup = null;
    this.lorenciaMuTreesGroup = null;
    this.lorenciaMuPlaced.clear();

    // Atmospheric Fog + Sky + Sun + Hemisphere IBL (convert sRGB zone palette -> linear HDR!)
    const fogCol = new THREE.Color().setRGB(zone.fogColor[0], zone.fogColor[1], zone.fogColor[2], THREE.SRGBColorSpace);
    this.scene.fog = new THREE.FogExp2(fogCol, zone.fogDensity * 0.56);
    this.skyUniforms.uSkyTop.value.setRGB(zone.skyTop[0], zone.skyTop[1], zone.skyTop[2]);
    this.skyUniforms.uSkyHorizon.value.setRGB(zone.skyHorizon[0], zone.skyHorizon[1], zone.skyHorizon[2]);
    this.skyUniforms.uSunDir.value.set(zone.sunDir[0], zone.sunDir[1], zone.sunDir[2]).normalize();
    this.skyUniforms.uSunColor.value.setRGB(zone.sunColor[0], zone.sunColor[1], zone.sunColor[2]);

    this.sunLight.color.setRGB(zone.sunColor[0], zone.sunColor[1], zone.sunColor[2], THREE.SRGBColorSpace);
    this.sunLight.intensity = zoneId === 'bloodcastle' ? 1.38 : zoneId === 'kalima' ? 1.32 : 1.58;
    this.hemiLight.color.setRGB(
      Math.min(1, zone.skyHorizon[0] + 0.16),
      Math.min(1, zone.skyHorizon[1] + 0.16),
      Math.min(1, zone.skyHorizon[2] + 0.20),
      THREE.SRGBColorSpace
    );
    this.hemiLight.groundColor.setRGB(zone.ambient[0], zone.ambient[1], zone.ambient[2], THREE.SRGBColorSpace);
    this.hemiLight.intensity = zoneId === 'kalima' ? 0.52 : 0.58;

    // 1. High-Resolution 128x128 Sculpted Terrain (or Bridge + Lava Sea in Blood Castle!)
    if (zoneId === 'bloodcastle') {
      this.buildBloodCastleWorld(zone);
    } else {
      this.buildOpenTerrain(zone);
    }

    // 2. Zone-Specific Landmark Architecture & Instanced Nature
    if (zone.architecture === 'lorencia') this.buildLorenciaArchitecture();
    else if (zone.architecture === 'noria') this.buildNoriaArchitecture();
    else if (zone.architecture === 'devias') this.buildDeviasArchitecture();
    else if (zone.architecture === 'kalima') this.buildKalimaArchitecture();
    else if (zone.architecture === 'kanturu') this.buildKanturuArchitecture();
    else if (zone.architecture === 'loren_pvp') this.buildLorenPvpArchitecture();

    // 3. Swirling HDR Portals
    for (const pt of (zone.portals || [])) {
      const py = terrainHeight(zoneId, pt.x, pt.z);
      const col = new THREE.Color(pt.color);

      // Glowing floor rune ring
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.35, 0.14, 12, 36),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, metalness: 0.6, roughness: 0.2 })
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(pt.x, py + 0.16, pt.z);
      this.zoneGroup.add(ring);
      this.animatedProps.push({ mesh: ring, spinZ: 1.4 });

      // Animated vortex cylinder
      const pUni = { uTime: { value: 0 }, uColor: { value: col } };
      this.animatedShaderUniforms.push(pUni);
      const vortex = new THREE.Mesh(
        new THREE.CylinderGeometry(1.95, 1.95, 5.2, 28, 1, true),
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
      vortex.position.set(pt.x, py + 2.65, pt.z);
      this.zoneGroup.add(vortex);

      // Portal point light
      const pl = new THREE.PointLight(col, 6, 16, 1.7);
      pl.position.set(pt.x, py + 2.4, pt.z);
      this.zoneGroup.add(pl);
    }

    // 4. GPU Weather Particle System (360 particles)
    this.buildWeatherParticles(zone);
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

    // Safe Plaza Royal Cobblestone / Ice Disc in Town Centers
    if (zone.id === 'lorencia' || zone.id === 'noria' || zone.id === 'devias') {
      const plazaR = zone.safeRadius + 2.5;
      const plazaGeo = new THREE.CircleGeometry(plazaR, 48);
      plazaGeo.rotateX(-Math.PI / 2);
      const plazaMat = this.makeMat(zone.roadTex, 0xffffff, {
        repeat: [12, 12],
        roughness: zone.roadTex === 'ice' ? 0.24 : 0.76,
        metalness: zone.roadTex === 'ice' ? 0.18 : 0.06,
        normalScale: 1.3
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

    // 2. Elevated Darkstone Bridge + Start/End Platforms
    const stoneMat = this.makeMat('darkstone', 0xc9b5be, { repeat: [4, 24], roughness: 0.72, normalScale: 1.35 });
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(19.2, 1.4, 132), stoneMat);
    bridge.position.set(0, -0.7, 10);
    bridge.receiveShadow = true;
    this.zoneGroup.add(bridge);

    const wallMat = this.makeMat('darkstone', 0x7c6a74, { repeat: [2, 12], roughness: 0.78 });
    // Low Gothic stone curb so the boiling volcanic lava sea glows visibly on both sides of the bridge
    for (const sx of [-9.3, 9.3]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.42, 130), wallMat);
      curb.position.set(sx, 0.21, 10);
      curb.castShadow = true;
      curb.receiveShadow = true;
      this.zoneGroup.add(curb);
    }

    // 3. Repeating Beveled Gothic Pointed Archways resting on Stone Buttress Pillars!
    const archGeo = createGothicArchGeo(17.2, 8.8, 1.45, 2.2);
    const archMat = this.makeMat('darkstone', 0x8f7c86, { repeat: [2, 2], roughness: 0.75, normalScale: 1.4 });
    const zPositions = [38, 18, -2, -22, -42];
    for (const az of zPositions) {
      const arch = new THREE.Mesh(archGeo, archMat);
      arch.position.set(0, 0, az);
      arch.castShadow = true;
      arch.receiveShadow = true;
      this.zoneGroup.add(arch);

      for (const sx of [-9.5, 9.5]) {
        // Buttress descending down into the lava sea
        const col = new THREE.Mesh(new THREE.BoxGeometry(2.4, 7.6, 2.6), archMat);
        col.position.set(sx, -2.2, az);
        col.castShadow = true;
        this.zoneGroup.add(col);

        // Flaming Iron Brazier mounted beside each arch
        this.addTorch(sx * 0.86, 0, az + 5.5, 0xff5a18, az === 18 || az === -2 || az === -22);
      }
    }

    // Warm volcanic under-glow light
    const lavaGlow = new THREE.PointLight(0xff4a14, 18, 95, 1.3);
    lavaGlow.position.set(0, -1.5, 8);
    this.zoneGroup.add(lavaGlow);
  }

  addTorch(x, y, z, colorHex = 0xff8a24, addLight = false) {
    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, 2.5, 10),
      this.makeMat('darkstone', 0x524b52, { roughness: 0.65, metalness: 0.55 })
    );
    stand.position.set(x, y + 1.25, z);
    stand.castShadow = true;
    this.zoneGroup.add(stand);

    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.22, 0.36, 10),
      new THREE.MeshStandardMaterial({ color: 0x3b302a, metalness: 0.85, roughness: 0.35 })
    );
    bowl.position.set(x, y + 2.55, z);
    this.zoneGroup.add(bowl);

    const flame = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 1),
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: new THREE.Color(colorHex),
        emissiveIntensity: 2.2,
        roughness: 0.1
      })
    );
    flame.position.set(x, y + 3.05, z);
    flame.scale.set(0.85, 1.35, 0.85);
    this.zoneGroup.add(flame);
    this.animatedProps.push({ mesh: flame, baseY: y + 3.05, bob: 0.08, spinY: 3.4 });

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

    // 2. Grand Lorencia Castle Gatehouse at z = -18 (Twin Crenellated Towers + Beveled Gothic Arch + Royal Banners)
    const gateArch = new THREE.Mesh(createGothicArchGeo(10.5, 7.6, 1.45, 2.6), wallMat);
    gateArch.position.set(0, 0, -18);
    gateArch.castShadow = true;
    gateArch.receiveShadow = true;
    this.zoneGroup.add(gateArch);

    for (const sx of [-6.8, 6.8]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.85, 11.4, 20), wallMat);
      tower.position.set(sx, 5.7, -18);
      tower.castShadow = true;
      tower.receiveShadow = true;
      this.zoneGroup.add(tower);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(3.2, 5.6, 20), roofMat);
      spire.position.set(sx, 14.1, -18);
      spire.castShadow = true;
      this.zoneGroup.add(spire);

      // Crimson Royal Banner with Golden Trim
      const banner = new THREE.Mesh(
        new THREE.BoxGeometry(1.55, 4.8, 0.12),
        new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.72, emissive: 0x2a0505, emissiveIntensity: 0.35 })
      );
      banner.position.set(sx, 6.8, -15.25);
      banner.castShadow = true;
      this.zoneGroup.add(banner);
      this.animatedProps.push({ mesh: banner, swayZ: 0.05 });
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

    // 6. Fallback Pine Forest (auto-hidden as soon as authentic MU Season 6 Lorencia Trees arrive!)
    this.fallbackLorenciaGroup = new THREE.Group();
    this.zoneGroup.add(this.fallbackLorenciaGroup);
    this.addInstancedForest('lorencia', 74, 0x26542b, 0x1d4222, this.fallbackLorenciaGroup);

    // 7. Authentic MU Online Season 6 Lorencia Props (Trees, Medieval Houses, Gothic Gates & Street Lamps)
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

      // Exclusion circles so Lorencia trees never block houses, portals, or main East/West/North roads
      const clearZones = [
        [0, 0, 26], [23.5, 4.5, 9], [-23.5, 4.5, 9], [25, -22, 9], [-25, -22, 9],
        [22.5, 16, 7], [-22.5, 16, 7], [20, -12, 6], [-20, -12, 6], [0, -23, 7]
      ];
      let placed = 0;
      for (let i = 0; i < 140 && placed < 32; i++) {
        const ang = (i * 2.399963) % (Math.PI * 2);
        const rad = 28 + ((i * 37.3) % 54);
        const x = Math.cos(ang) * rad;
        const z = Math.sin(ang) * rad;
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

    // B) Authentic MU Lorencia Medieval Houses flanking the town plaza
    if (this.models.has('prop_house') && !this.lorenciaMuPlaced.has('prop_house')) {
      this.lorenciaMuPlaced.add('prop_house');
      const houses = [
        [23.5, 4.5, -Math.PI / 2, 7.2],
        [-23.5, 4.5, Math.PI / 2, 7.2],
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

    // C) Authentic MU Lorencia Gothic Exit Gates leading East & West to hunting grounds
    if (this.models.has('prop_gate') && !this.lorenciaMuPlaced.has('prop_gate')) {
      this.lorenciaMuPlaced.add('prop_gate');
      const gates = [
        [22.5, 16.0, Math.PI / 2, 6.6],
        [-22.5, 16.0, -Math.PI / 2, 6.6]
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
    this.addInstancedForest('noria', 68, 0x2dd4bf, 0x115e59);
    const cryMat = new THREE.MeshPhysicalMaterial({
      color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 1.35,
      roughness: 0.12, metalness: 0.1, clearcoat: 1.0, iridescence: 0.85
    });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const x = Math.cos(a) * 16, z = Math.sin(a) * 16;
      const y = terrainHeight('noria', x, z);
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), cryMat);
      c.position.set(x, y + 2.4, z);
      c.scale.set(0.7, 1.8, 0.7);
      c.castShadow = true;
      this.zoneGroup.add(c);
      this.animatedProps.push({ mesh: c, baseY: y + 2.4, bob: 0.35, spinY: 0.9 });
    }
    this.addTorch(-10, 0, -6, 0x4ade80, true);
    this.addTorch(10, 0, -6, 0x4ade80, true);
  }

  buildDeviasArchitecture() {
    this.addInstancedForest('devias', 56, 0xcbe8ff, 0x3b6e8c);
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc, emissive: 0x0ea5e9, emissiveIntensity: 0.45,
      roughness: 0.10, metalness: 0.15, clearcoat: 1.0, iridescence: 0.65
    });
    const wallMat = this.makeMat('wall', 0xcbe0f5, { repeat: [3, 3] });
    const arch = new THREE.Mesh(createGothicArchGeo(10, 7.5, 1.4, 2.4), wallMat);
    arch.position.set(0, 0, -15);
    arch.castShadow = true;
    this.zoneGroup.add(arch);

    for (const sx of [-7.5, 7.5]) {
      const spire = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), iceMat);
      spire.position.set(sx, 5.2, -15);
      spire.scale.set(0.85, 2.6, 0.85);
      spire.castShadow = true;
      this.zoneGroup.add(spire);
    }
    this.addTorch(-8, 0, 6, 0x38bdf8, true);
    this.addTorch(8, 0, 6, 0x38bdf8, true);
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
    const stoneMat = this.makeMat('darkstone', 0x5c758a, { repeat: [2, 5], metalness: 0.55, roughness: 0.35 });
    const coreMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.9 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * 26, z = -10 + Math.sin(a) * 26;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 10, 8), stoneMat);
      pil.position.set(x, 5, z);
      pil.castShadow = true;
      this.zoneGroup.add(pil);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.14, 10, 32), coreMat);
      ring.position.set(x, 8.8, z);
      ring.rotation.x = 0.6;
      this.zoneGroup.add(ring);
      this.animatedProps.push({ mesh: ring, spinY: 1.8 });
    }
  }

  buildLorenPvpArchitecture() {
    const wallMat = this.makeMat('wall', 0xbfa88e, { repeat: [4, 2] });
    for (const [x, z] of [[-24, 16], [24, 16], [-24, -22], [24, -22]]) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 10.5, 14), wallMat);
      tower.position.set(x, 5.25, z);
      tower.castShadow = true;
      this.zoneGroup.add(tower);
      this.addTorch(x * 0.85, 0, z, 0xff5a20, true);
    }
  }

  buildWeatherParticles(zone) {
    const count = 360;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3]     = (Math.random() - 0.5) * 90;
      positions[i * 3 + 1] = Math.random() * 20;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
      speeds[i] = 0.65 + Math.random() * 1.4;
      phases[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const colorHex = zone.weather === 'snow' ? 0xeef6ff
                   : zone.weather === 'pollen' ? 0x6ee7b7
                   : zone.weather === 'arcane' ? 0xd8b4fe
                   : 0xffb347;

    const mat = new THREE.PointsMaterial({
      color: colorHex,
      map: this.particleSprite,
      size: zone.weather === 'snow' ? 0.42 : 0.36,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.weatherPoints = new THREE.Points(geo, mat);
    this.weatherData = { count, speeds, phases, weather: zone.weather };
    this.zoneGroup.add(this.weatherPoints);
  }

  // =========================================================================
  // ENTITY RIG SYNC (GLB Models OR High-Detail Three.js Articulated Rigs)
  // =========================================================================
  getOrCreateRig(map, id, modelKey, opts) {
    const existing = map.get(id);
    const wantGlb = modelKey && this.models.has(modelKey);
    if (existing && existing.isGlb === !!wantGlb && existing.sig === opts.sig) {
      return existing;
    }
    if (existing) this.entityGroup.remove(existing.group);

    let rig = null;
    if (wantGlb) {
      rig = this.models.instantiate(modelKey, opts.scale || 1.0, opts);
    }
    if (!rig) {
      rig = createCharacterRig(opts, this.textures);
      rig.group.scale.setScalar(opts.scale || 1.0);
    }
    rig.sig = opts.sig;
    this.entityGroup.add(rig.group);
    map.set(id, rig);
    return rig;
  }

  createMuViewmodel(wt) {
    const needSword = (wt === 'sword_shield' || wt === 'runeblade') && this.models.has('item_sword');
    const needStaff = (wt === 'staff' || wt === 'scepter' || wt === 'stick_book') && this.models.has('item_staff');
    const needBow   = wt === 'bow' && this.models.has('item_bow');
    if (!needSword && !needStaff && !needBow) return null;

    const root = new THREE.Group();
    const rightHand = new THREE.Group();
    const leftHand = new THREE.Group();
    root.add(rightHand, leftHand);

    const muEnchant = { uMuTime: { value: 0 }, uMuLevel: { value: 0 }, uMuColor: { value: new THREE.Color(0xffc940) } };
    const spinners = [];
    const propOpts = { fitMaxDim: true, centerOrigin: true, castShadow: false, receiveShadow: false, envMapIntensity: 0.30, roughness: 0.46, metalness: 0.24 };
    const attachEnchant = mats => {
      for (const m of mats) injectMuEnchantShader(m, muEnchant);
    };

    if (needSword) {
      const sword = this.models.instantiateProp('item_sword', 1.04, propOpts);
      if (sword) {
        // MU sword length runs along +Z in glTF (tip +Z, pommel -Z) -> RotX(-90°) stands blade UP, then RotY twists ornate broad face 3/4 toward camera!
        sword.group.rotation.order = 'YXZ';
        sword.group.rotation.set(-Math.PI / 2, Math.PI * 0.38, 0);
        sword.group.position.set(0, 0.24, 0);
        attachEnchant(sword.materials);
        rightHand.add(sword.group);
      }
      if (wt === 'sword_shield' && this.models.has('item_shield')) {
        const shield = this.models.instantiateProp('item_shield', 0.56, propOpts);
        if (shield) {
          // MU Season 6 Crimson Glory Shield (Shield_18): -Math.PI/2 shows the ornate sculpted front face cleanly!
          shield.group.rotation.set(0, -Math.PI / 2, 0);
          attachEnchant(shield.materials);
          leftHand.add(shield.group);
        }
      } else if (wt === 'runeblade') {
        const geos = getSharedGeos();
        const runeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.35, roughness: 0.15 });
        const orb = new THREE.Mesh(geos.crystal, runeMat);
        orb.scale.setScalar(0.45);
        leftHand.add(orb);
        spinners.push(orb);
      }
    } else if (needStaff) {
      const staff = this.models.instantiateProp('item_staff', 1.24, propOpts);
      if (staff) {
        staff.group.rotation.set(-Math.PI / 2, 0, 0);
        staff.group.position.set(0, 0.32, 0);
        attachEnchant(staff.materials);
        rightHand.add(staff.group);
      }
    } else if (needBow) {
      const bow = this.models.instantiateProp('item_bow', 0.96, propOpts);
      if (bow) {
        bow.group.rotation.set(0, Math.PI / 2, 0);
        attachEnchant(bow.materials);
        leftHand.add(bow.group);
      }
    }

    return {
      root,
      weaponType: wt,
      isMu: true,
      dyn: { bladeMat: null, runeMat: null, muEnchant, rightHand, leftHand, spinners }
    };
  }

  updateViewmodel(state, timeSec, dt) {
    const cls = state.classData;
    const wt = cls.weaponType;
    if (!this.viewmodel || this.viewmodelType !== wt || this.viewmodelDirty) {
      if (this.viewmodel) this.viewScene.remove(this.viewmodel.root);
      this.viewmodel = this.createMuViewmodel(wt) || createViewmodelRig(wt, this.textures);
      this.viewmodelType = wt;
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

    const bobX = p.isMoving ? Math.sin(timeSec * 8.5) * 0.032 : Math.sin(timeSec * 1.8) * 0.007;
    const bobY = p.isMoving ? Math.abs(Math.cos(timeSec * 8.5)) * 0.032 : Math.cos(timeSec * 1.8) * 0.006;
    const sw = p.attackAnim || 0;
    const swingArc = Math.sin(sw * Math.PI);

    // MU Season 6 +7..+15 Enchantment Aura, Diagonal Shimmer Wave & Rune Glow
    const { bladeMat, runeMat, muEnchant, rightHand, leftHand, spinners } = this.viewmodel.dyn;
    const enchant = plus >= 7 ? Math.min(1.0, (plus - 5) / 10) : 0;
    const pulse = 0.72 + 0.28 * Math.sin(timeSec * 5.2);
    if (muEnchant) {
      muEnchant.uMuTime.value = timeSec;
      muEnchant.uMuLevel.value = this.viewmodel.isMu
        ? (plus >= 13 ? 0.24 : enchant * 0.16)
        : (plus >= 13 ? 0.32 : enchant * 0.22);
      if (plus >= 13) muEnchant.uMuColor.value.setHex(0xffc940);
      else muEnchant.uMuColor.value.setRGB(rarCol[0], rarCol[1], rarCol[2], THREE.SRGBColorSpace);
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

    // Default resting poses
    let rx = 0.56 + bobX + this.swayYaw * 0.30, ry = -0.40 - bobY, rz = -1.06;
    let rrx = -0.18, rry = -0.34 + this.swayYaw * 0.45, rrz = 0.16;
    let lx = -0.56 - bobX * 0.45 + this.swayYaw * 0.22, ly = -0.28 - bobY, lz = -1.08;
    let lrx = 0.06, lry = 0.36 + this.swayYaw * 0.28, lrz = -0.04;

    // Glowing 3D Slash Crescent Trail during impact window
    let showArc = false;

    if (wt === 'sword_shield' || wt === 'runeblade') {
      if (active) {
        if (style === 'spin') {
          // Twisting Slash: wide horizontal whirlwind sweep right -> center -> far-left!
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
          // Death Stab: cock blade horizontal back -> explosive straight-forward crosshair lunge!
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
          // Rageful Blow: heave sword high overhead -> crushing vertical ground smash!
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
          // Escudo del Dragón: Crimson Glory Shield surges boldly forward-center in a heavy guard bash!
          lx += -wind * 0.12 + strike * 0.42;
          ly += wind * 0.04 + strike * 0.16;
          lz += wind * 0.14 - strike * 0.30;
          lrx += -strike * 0.16;
          lry += -strike * 0.34;
          lrz += -strike * 0.14;
          rx += strike * 0.12;
          rz += strike * 0.16;
          rrx += strike * 0.28;
        } else if (style === 'buff') {
          // Swell Life / Battle Cry: raise both Archangel Sword and Shield in a heroic salute!
          const lift = Math.sin(t * Math.PI);
          rx -= lift * 0.10; ry += lift * 0.30; rz -= lift * 0.10;
          rrx += lift * 0.42; rrz -= lift * 0.18;
          lx += lift * 0.14; ly += lift * 0.20; lz -= lift * 0.08;
        } else if (!comboFlip) {
          // Primary Melee Combo Hit 1: Crisp diagonal slash from upper-right across center to lower-left!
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
          // Primary Melee Combo Hit 2: Snappy reverse backhand diagonal sweep from lower-left up-right!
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
        leftHand.position.set(-0.56 - bobX, -0.34 - bobY + Math.sin(timeSec * 3.0) * 0.02 + (active ? strike * 0.18 : 0), -0.98 - (active ? strike * 0.18 : 0));
      }
    } else if (wt === 'staff' || wt === 'scepter' || wt === 'stick_book') {
      const thrust = active ? strike : 0;
      const pull = active ? wind : 0;
      rightHand.position.set(0.52 + bobX + this.swayYaw * 0.28 - thrust * 0.16 + castVib, -0.40 - bobY + pull * 0.14 + castProg * 0.20, -1.04 + pull * 0.16 - thrust * 0.34);
      rightHand.rotation.set(-0.16 + pull * 0.35 - thrust * 0.78 + castProg * 0.25, -0.18 + thrust * 0.22, 0.14 + thrust * 0.20);
      leftHand.position.set(-0.56 - bobX + thrust * 0.14, -0.34 - bobY + Math.sin(timeSec * 3.2) * 0.025 + thrust * 0.16 + castProg * 0.12, -0.98 - thrust * 0.22);
    } else if (wt === 'bow') {
      const draw = active ? wind : castProg;
      const snap = active ? strike : 0;
      leftHand.position.set(-0.42 - bobX + castVib, -0.18 - bobY + draw * 0.06 - snap * 0.04, -0.96 + draw * 0.18 - snap * 0.10);
      leftHand.rotation.set(snap * 0.14, 0.22 - draw * 0.08, -draw * 0.06);
    } else {
      // Rage Fighter: rapid alternating left-right uppercut/hook punches!
      const isLeft = comboFlip;
      const pL = active && isLeft ? strike : 0;
      const pR = active && !isLeft ? strike : 0;
      const wL = active && isLeft ? wind : 0;
      const wR = active && !isLeft ? wind : 0;
      leftHand.position.set(-0.48 - wL * 0.10 + pL * 0.24 - bobX, -0.36 - bobY - wL * 0.08 + pL * 0.18, -0.88 + wL * 0.18 - pL * 0.56);
      rightHand.position.set(0.48 + wR * 0.10 - pR * 0.24 + bobX, -0.36 - bobY - wR * 0.08 + pR * 0.18, -0.88 + wR * 0.18 - pR * 0.56);
    }

    // Update First-Person Glowing Slash Crescent visibility & color
    if (showArc && t >= 0.18 && t <= 0.58) {
      const u = (t - 0.18) / 0.40;
      this.slashArcMesh.visible = true;
      this.slashArcMat.color.set(p.attackColor || '#ff944d');
      this.slashArcMat.opacity = Math.sin(u * Math.PI) * 0.90;
    } else {
      this.slashArcMesh.visible = false;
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
    const dt = Math.min(0.05, Math.max(0.001, timeSec - (this.lastTimeSec || timeSec - 0.016)));
    this.lastTimeSec = timeSec;

    if (this.currentZoneId !== state.zoneId) {
      this.buildZone(state.zoneId);
    }

    const zone = ZONES[state.zoneId];
    const p = state.player;

    // 1. Update Camera (1st-Person Default or 3rd-Person [V]) with subtle combat impact recoil
    const bob = p.isMoving && !p.thirdPerson ? Math.sin(timeSec * 8.5) * 0.075 : 0;
    const shake = p.camShake || 0;
    const shakeYaw = shake > 0.01 ? Math.sin(timeSec * 52) * shake * 0.014 : 0;
    const shakePitch = shake > 0.01 ? Math.cos(timeSec * 44) * shake * 0.016 : 0;
    const eyeH = 2.05 + bob;
    const effYaw = p.yaw + shakeYaw;
    const effPitch = p.pitch + shakePitch;
    const lookX = Math.sin(effYaw) * Math.cos(effPitch);
    const lookY = Math.sin(effPitch);
    const lookZ = Math.cos(effYaw) * Math.cos(effPitch);

    if (p.thirdPerson) {
      const dist = 8.4;
      const cx = p.x - lookX * dist;
      const cz = p.z - lookZ * dist;
      const cy = Math.max(terrainHeight(state.zoneId, cx, cz) + 1.2, p.y + 3.4 - lookY * 3.8);
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(p.x, p.y + 1.85, p.z);
    } else {
      this.camera.position.set(p.x, p.y + eyeH, p.z);
      this.camera.lookAt(p.x + lookX, p.y + eyeH + lookY, p.z + lookZ);
    }
    this.camera.updateMatrixWorld();
    this._vpMat.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.viewProj.set(this._vpMat.elements);

    // Keep sky dome centered on camera & update animated shader uniforms
    this.skyMesh.position.copy(this.camera.position);
    this.skyUniforms.uTime.value = timeSec;
    for (const u of this.animatedShaderUniforms) u.uTime.value = timeSec;

    // Snap directional shadow camera texels around player for razor-sharp, flicker-free shadows
    const sDir = this.skyUniforms.uSunDir.value;
    const snapX = Math.round(p.x * 2) * 0.5;
    const snapZ = Math.round(p.z * 2) * 0.5;
    this.sunLight.target.position.set(snapX, p.y, snapZ);
    this.sunLight.position.set(snapX + sDir.x * 58, p.y + sDir.y * 58, snapZ + sDir.z * 58);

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

    // Animate Weather Particles
    if (this.weatherPoints && this.weatherData) {
      const posAttr = this.weatherPoints.geometry.attributes.position;
      const arr = posAttr.array;
      const { count, speeds, phases, weather } = this.weatherData;
      const fallDir = weather === 'snow' ? -2.2 : 0.72;
      for (let i = 0; i < count; i++) {
        let y = arr[i * 3 + 1] + dt * speeds[i] * fallDir;
        if (y < 0.3) y += 20;
        if (y > 20.3) y -= 20;
        arr[i * 3 + 1] = y;
        let dx = arr[i * 3] - p.x + Math.sin(timeSec + phases[i]) * dt * 0.4;
        let dz = arr[i * 3 + 2] - p.z;
        if (dx > 45) dx -= 90; if (dx < -45) dx += 90;
        if (dz > 45) dz -= 90; if (dz < -45) dz += 90;
        arr[i * 3] = p.x + dx;
        arr[i * 3 + 2] = p.z + dz;
      }
      posAttr.needsUpdate = true;
    }

    // 2. Sync NPCs
    for (const npc of (zone.npcs || [])) {
      const ny = terrainHeight(state.zoneId, npc.x, npc.z);
      const rig = this.getOrCreateRig(this.npcRigs, npc.id, npc.id, {
        sig: npc.id,
        scale: 1.08,
        bodyRgb: [0.24, 0.30, 0.42],
        accentRgb: hexToRgb(npc.color),
        isNpc: true,
        wings: npc.role === 'dungeon',
        wingColor: [1.0, 0.88, 0.36]
      });
      rig.group.position.set(npc.x, ny, npc.z);
      rig.group.rotation.y = Math.atan2(p.x - npc.x, p.z - npc.z);
      rig.update(dt, 0, 0, 0, timeSec);
    }

    // 3. Sync Remote Multiplayer Players
    const activeRemotes = new Set();
    for (const rp of (state.remotePlayers?.values() || [])) {
      activeRemotes.add(rp.id);
      const rCls = CLASS_DATA[rp.classId] || CLASS_DATA.dk;
      const bodyRgb = rp.factionId === 'legion' ? [0.42, 0.14, 0.20] : [0.16, 0.28, 0.48];
      const accentRgb = hexToRgb(rCls.color);
      const hasWings = (rp.wingsTier || 0) > 0;
      const sig = `${rp.classId}_${rp.factionId}_${rp.wingsTier || 0}_${this.models.has('wing_dragon') ? 1 : 0}_${this.models.has('item_sword') ? 1 : 0}`;
      const rig = this.getOrCreateRig(this.remoteRigs, rp.id, rp.classId, {
        sig,
        scale: 1.08,
        bodyRgb,
        accentRgb,
        isPlayer: true,
        weaponType: rCls.weaponType,
        wings: hasWings,
        wingsTier: rp.wingsTier || 0,
        wingColor: rp.wingColor ? hexToRgb(rp.wingColor) : accentRgb
      });
      rig.group.position.set(rp.x, rp.y, rp.z);
      rig.group.rotation.y = rp.yaw;
      rig.update(dt, rp.walkPhase || 0, rp.attackAnim || 0, 0, timeSec);
    }
    for (const [rid, rig] of this.remoteRigs.entries()) {
      if (!activeRemotes.has(rid)) {
        this.entityGroup.remove(rig.group);
        this.remoteRigs.delete(rid);
      }
    }

    // 4. Sync Monsters & Raid Bosses
    let targetPos = null;
    let targetScale = 1.4;
    const activeMobs = new Set();
    for (const m of state.mobs) {
      if (m.dead) continue;
      activeMobs.add(m.uid);
      const my = terrainHeight(state.zoneId, m.x, m.z);
      const rig = this.getOrCreateRig(this.mobRigs, m.uid, m.tplId, {
        sig: `${m.tplId}_${m.wings ? 1 : 0}`,
        scale: m.scale,
        shape: m.shape,
        bodyRgb: m.bodyRgb,
        accentRgb: m.accentRgb,
        wings: !!m.wings
      });
      rig.group.position.set(m.x, my, m.z);
      rig.group.rotation.y = m.yaw;
      rig.update(dt, m.walkPhase || 0, m.swingAnim || 0, m.hitFlash || 0, timeSec);

      if (state.targetId === m.uid) {
        targetPos = [m.x, my + 0.14, m.z];
        targetScale = 1.45 * m.scale;
      }
    }
    for (const [mid, rig] of this.mobRigs.entries()) {
      if (!activeMobs.has(mid)) {
        this.entityGroup.remove(rig.group);
        this.mobRigs.delete(mid);
      }
    }

    // Check if target is a remote player
    if (!targetPos && state.targetId && String(state.targetId).startsWith('player:')) {
      const rp = state.remotePlayers?.get(String(state.targetId).slice(7));
      if (rp) { targetPos = [rp.x, rp.y + 0.14, rp.z]; targetScale = 1.55; }
    }
    if (targetPos) {
      this.targetRing.visible = true;
      const pulse = 0.90 + 0.12 * Math.sin(timeSec * 6.0);
      this.targetRing.position.set(targetPos[0], targetPos[1], targetPos[2]);
      this.targetRing.scale.setScalar(targetScale * pulse);
      this.targetRing.rotation.y = timeSec * 1.5;
    } else {
      this.targetRing.visible = false;
    }

    // 5. Local Player Hero (3rd-Person [V]) OR First-Person AAA Viewmodel
    if (p.thirdPerson && state.started) {
      const wings = state.equipment.wings;
      const wTier = wings ? (wings.wingsTier || 2) : 0;
      const itemsReady = `${this.models.has('item_sword')?1:0}${this.models.has('item_shield')?1:0}${this.models.has('item_staff')?1:0}${this.models.has('item_bow')?1:0}`;
      const pKey = `${state.classId}_${wTier}_${wings ? wings.wingColor || '1' : '0'}_${this.models.has('wing_dragon') ? 1 : 0}_${this.models.has('wing_storm') ? 1 : 0}_${itemsReady}`;
      if (!this.playerRig || this.playerRigKey !== pKey) {
        if (this.playerRig) this.entityGroup.remove(this.playerRig.group);
        const wantGlb = this.models.has(state.classId);
        const pOpts = {
          scale: 1.08,
          bodyRgb: [0.18, 0.26, 0.40],
          accentRgb: hexToRgb(state.classData.color),
          isPlayer: true,
          weaponType: state.classData.weaponType,
          wings: !!wings,
          wingsTier: wTier,
          wingColor: wings ? hexToRgb(wings.wingColor || '#ffae2b') : [1, 0.82, 0.3]
        };
        this.playerRig = wantGlb
          ? this.models.instantiate(state.classId, 1.08, pOpts)
          : createCharacterRig(pOpts, this.textures);
        if (!wantGlb) this.playerRig.group.scale.setScalar(1.08);
        this.playerRigKey = pKey;
        this.entityGroup.add(this.playerRig.group);
      }
      this.playerRig.group.visible = true;
      this.playerRig.group.position.set(p.x, p.y, p.z);
      this.playerRig.group.rotation.y = p.yaw;
      this.playerRig.update(dt, p.walkPhase || 0, p.attackAnim || 0, 0, timeSec, p.attackStyle || 'slash', p.attackSeq || 0);
    } else if (this.playerRig) {
      this.playerRig.group.visible = false;
    }

    const showFp = !p.thirdPerson && state.started;
    this.viewPass.enabled = showFp;
    if (showFp) this.updateViewmodel(state, timeSec, dt);

    // 6. Dynamic Shadow Budget, Performance Governor & Dynamic VFX
    this.updateShadowBudget(p, timeSec);
    this.updatePerformanceGovernor(dt, state);
    this.syncDynamicVfx(state, timeSec);

    if (this._contextLost) return;

    // 7. Render Frame (ULTRA = EffectComposer + UnrealBloomPass + ACES OutputPass; MEDIO = Direct WebGL2 PBR)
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

  syncDynamicVfx(state, timeSec) {
    // Capture Point Banners (Valle de Loren)
    for (const cp of (state.capturePoints || [])) {
      let cv = this.captureVisuals.get(cp.id);
      if (!cv) {
        const grp = new THREE.Group();
        const cy = terrainHeight(state.zoneId, cp.x, cp.z);
        grp.position.set(cp.x, cy, cp.z);
        const rMat = new THREE.MeshStandardMaterial({ color: 0xffd24d, emissive: 0xffd24d, emissiveIntensity: 1.4 });
        const ring = new THREE.Mesh(new THREE.TorusGeometry(6.0, 0.14, 10, 48), rMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.18;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 8, 10), new THREE.MeshStandardMaterial({ color: 0xd8d0c0, metalness: 0.85, roughness: 0.25 }));
        pole.position.y = 4.0;
        const flag = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.7, 0.10), rMat);
        flag.position.set(1.3, 6.4, 0);
        grp.add(ring, pole, flag);
        this.vfxGroup.add(grp);
        cv = { grp, rMat, flag };
        this.captureVisuals.set(cp.id, cv);
      }
      const hex = cp.owner === 'ally' ? 0x38bdf8 : cp.owner === 'enemy' ? 0xef4444 : 0xfacc15;
      cv.rMat.color.setHex(hex);
      cv.rMat.emissive.setHex(hex);
      cv.flag.rotation.y = Math.sin(timeSec * 3.0) * 0.22;
    }

    // 3D Dropped Loot Light Pillars (MU Online Iconic Blooming Drops!)
    const activeDrops = new Set();
    for (const d of state.drops) {
      activeDrops.add(d.id);
      let dv = this.dropVisuals.get(d.id);
      if (!dv) {
        const col = new THREE.Color(d.color);
        const grp = new THREE.Group();
        const dy = terrainHeight(state.zoneId, d.x, d.z);
        grp.position.set(d.x, dy, d.z);
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.42, 0),
          new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.9, roughness: 0.1 })
        );
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.24, 5.8, 12, 1, true),
          new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
        );
        beam.position.y = 2.9;
        grp.add(gem, beam);
        this.vfxGroup.add(grp);
        dv = { grp, gem };
        this.dropVisuals.set(d.id, dv);
      }
      dv.gem.position.y = 0.72 + Math.sin(timeSec * 4.0 + d.x) * 0.18;
      dv.gem.rotation.y = timeSec * 2.8;
    }
    for (const [id, dv] of this.dropVisuals.entries()) {
      if (!activeDrops.has(id)) {
        this.vfxGroup.remove(dv.grp);
        this.dropVisuals.delete(id);
      }
    }

    // Clear & redraw lightweight Boss Telegraphs + Active Spell VFX meshes
    for (const m of this.telegraphPool) m.grp.visible = false;
    state.telegraphs.forEach((tg, i) => {
      let item = this.telegraphPool[i];
      if (!item) {
        const grp = new THREE.Group();
        const rGeo = new THREE.RingGeometry(0.88, 1.0, 48); rGeo.rotateX(-Math.PI / 2);
        const dGeo = new THREE.CircleGeometry(1.0, 40);    dGeo.rotateX(-Math.PI / 2);
        const rMat = new THREE.MeshBasicMaterial({ color: 0xff5511, transparent: true, opacity: 0.95, side: THREE.DoubleSide });
        const dMat = new THREE.MeshBasicMaterial({ color: 0xff5511, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
        const ring = new THREE.Mesh(rGeo, rMat);
        const disc = new THREE.Mesh(dGeo, dMat);
        disc.position.y = -0.02;
        grp.add(ring, disc);
        this.vfxGroup.add(grp);
        item = { grp, ring, disc, rMat, dMat };
        this.telegraphPool[i] = item;
      }
      item.grp.visible = true;
      const ty = terrainHeight(state.zoneId, tg.x, tg.z) + 0.16;
      const pct = Math.min(1, tg.elapsed / tg.duration);
      item.grp.position.set(tg.x, ty, tg.z);
      item.ring.scale.setScalar(tg.radius);
      item.disc.scale.setScalar(Math.max(0.05, tg.radius * pct));
      item.rMat.color.setRGB(tg.rgb[0] * 1.4, tg.rgb[1] * 1.4, tg.rgb[2] * 1.4);
      item.dMat.color.setRGB(tg.rgb[0], tg.rgb[1], tg.rgb[2]);
    });

    for (const m of this.vfxPool) m.grp.visible = false;
    state.vfx.forEach((v, i) => {
      let item = this.vfxPool[i];
      if (!item) {
        const mat = new THREE.MeshStandardMaterial({
          color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.85,
          transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
        });
        const ringGeo = new THREE.RingGeometry(0.75, 1.0, 32); ringGeo.rotateX(-Math.PI / 2);
        const ring = new THREE.Mesh(ringGeo, mat);
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 7.6, 18, 1, true), mat);
        const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.65, 1), mat);
        const grp = new THREE.Group();
        grp.add(ring, pillar, orb);
        this.vfxGroup.add(grp);
        item = { grp, ring, pillar, orb, mat };
        this.vfxPool[i] = item;
      }
      const prog = 1 - v.life / v.maxLife;
      const alpha = Math.max(0, 1 - prog);
      item.grp.visible = true;
      item.grp.position.set(v.x, v.y, v.z);
      item.mat.color.setRGB(v.rgb[0], v.rgb[1], v.rgb[2]);
      item.mat.emissive.setRGB(v.rgb[0], v.rgb[1], v.rgb[2]);
      item.mat.opacity = alpha * 0.9;
      item.ring.visible = v.kind === 'ring';
      item.pillar.visible = v.kind === 'pillar';
      item.orb.visible = v.kind !== 'ring' && v.kind !== 'pillar';
      if (v.kind === 'ring') {
        const r = 0.8 + prog * (v.radius || 7.5);
        item.ring.position.y = 0.45 + prog * 1.2;
        item.ring.scale.setScalar(r);
        item.ring.rotation.y = timeSec * 6;
      } else if (v.kind === 'pillar') {
        const r = (v.radius || 1.6) * (1 - prog * 0.4);
        item.pillar.position.y = 3.5;
        item.pillar.scale.set(r, 1, r);
        item.pillar.rotation.y = timeSec * 5;
      } else {
        item.orb.scale.setScalar(v.scale || 0.75);
        item.orb.rotation.set(timeSec * 7, timeSec * 5, 0);
      }
    });
  }
}
