// Authentic MU Online Season 6 Class Backpieces (Capes for DL/RF + Class Wings for SUM/MG)
// 100% MIT procedural Three.js geometry, painted dark-fantasy PBR textures & live cloth/flap animation.
// Built directly in MU Bone05 cm space (+X right, +Y back, +Z up) so they mount identically to MU wing_*.glb.

import { installGearFinish } from './gearFinish.js';
import { getVisualStyleDUniform } from './muDetailMaps.js';
import { THREE } from '../../vendor/three-engine.js';

export const CUSTOM_BACKPIECE_KEYS = new Set([
  'cape_lord',
  'cape_emperor',
  'cape_warrior',
  'cape_death',
  'wing_curse',
  'wing_despair',
  'wing_dimension',
  'wing_darkness',
  'wing_ruin'
]);

export function isCustomBackpiece(key) {
  return typeof key === 'string' && CUSTOM_BACKPIECE_KEYS.has(key);
}

export function isCapeBackpiece(key) {
  return typeof key === 'string' && key.startsWith('cape_');
}

const CAPE_CONFIGS = {
  cape_lord: {
    tier: 1,
    primary: '#152552',
    secondary: '#0b1430',
    trim: '#c99733',
    accent: '#f5d276',
    emissive: '#92400e',
    emissiveInt: 0.24,
    metalCol: 0xd4a43e,
    shoulderCol: 0x2a3b68,
    topHalfW: 24,
    botHalfW: 54,
    length: 118,
    backArc: 30,
    tattered: false,
    doubleLayer: true,
    crest: 'crown'
  },
  cape_emperor: {
    tier: 3,
    primary: '#680d1b',
    secondary: '#22050c',
    trim: '#e4b33c',
    accent: '#fde68a',
    emissive: '#b45309',
    emissiveInt: 0.38,
    metalCol: 0xe6b848,
    shoulderCol: 0x6f1120,
    topHalfW: 26,
    botHalfW: 64,
    length: 126,
    backArc: 36,
    tattered: false,
    doubleLayer: true,
    crest: 'emperor'
  },
  cape_warrior: {
    tier: 1,
    primary: '#471515',
    secondary: '#1a0a0a',
    trim: '#a8692f',
    accent: '#f59e0b',
    emissive: '#9a3412',
    emissiveInt: 0.24,
    metalCol: 0x9e6334,
    shoulderCol: 0x351e16,
    topHalfW: 26,
    botHalfW: 52,
    length: 108,
    backArc: 26,
    tattered: true,
    doubleLayer: false,
    crest: 'fist'
  },
  cape_death: {
    tier: 3,
    primary: '#180e13',
    secondary: '#090507',
    trim: '#cf3e1e',
    accent: '#f59e0b',
    emissive: '#c2410c',
    emissiveInt: 0.50,
    metalCol: 0xb85226,
    shoulderCol: 0x261114,
    topHalfW: 27,
    botHalfW: 60,
    length: 120,
    backArc: 34,
    tattered: true,
    doubleLayer: true,
    crest: 'phoenix'
  }
};

const WING_CONFIGS = {
  wing_curse: {
    tier: 1,
    style: 'summoner',
    span: 108,
    height: 68,
    drop: 44,
    rootDark: '#120518',
    midCol: '#3f0e49',
    edgeCol: '#8b1e6b',
    glowHex: '#d946ef',
    boneColor: 0x261530,
    metalColor: 0x5c3670,
    glowColor: 0xc026d3,
    emissiveInt: 0.42,
    plumes: 5,
    lowerPlumes: 0,
    flapSpeed: 3.5,
    flapAmp: 0.18
  },
  wing_despair: {
    tier: 2,
    style: 'summoner',
    span: 142,
    height: 98,
    drop: 64,
    rootDark: '#100416',
    midCol: '#4c0d3d',
    edgeCol: '#a21caf',
    glowHex: '#e879f9',
    boneColor: 0x2d1738,
    metalColor: 0x7a438f,
    glowColor: 0xd946ef,
    emissiveInt: 0.56,
    plumes: 7,
    lowerPlumes: 3,
    flapSpeed: 3.0,
    flapAmp: 0.20
  },
  wing_dimension: {
    tier: 3,
    style: 'summoner',
    span: 170,
    height: 122,
    drop: 84,
    rootDark: '#0e0314',
    midCol: '#580d3a',
    edgeCol: '#be185d',
    glowHex: '#f0abfc',
    boneColor: 0x2b1535,
    metalColor: 0x9b5bb8,
    glowColor: 0xe879f9,
    emissiveInt: 0.72,
    plumes: 8,
    lowerPlumes: 4,
    flapSpeed: 2.7,
    flapAmp: 0.21
  },
  wing_darkness: {
    tier: 2,
    style: 'gladiator',
    span: 146,
    height: 102,
    drop: 68,
    rootDark: '#090b16',
    midCol: '#1b1642',
    edgeCol: '#4c1d95',
    glowHex: '#8b5cf6',
    boneColor: 0x1e2438,
    metalColor: 0x4c5a7d,
    glowColor: 0x7c3aed,
    emissiveInt: 0.52,
    plumes: 7,
    lowerPlumes: 3,
    flapSpeed: 2.9,
    flapAmp: 0.19
  },
  wing_ruin: {
    tier: 3,
    style: 'gladiator',
    span: 174,
    height: 126,
    drop: 86,
    rootDark: '#070a14',
    midCol: '#171d4d',
    edgeCol: '#3730a3',
    glowHex: '#60a5fa',
    boneColor: 0x1b2338,
    metalColor: 0x6478a8,
    glowColor: 0x818cf8,
    emissiveInt: 0.72,
    plumes: 8,
    lowerPlumes: 4,
    flapSpeed: 2.6,
    flapAmp: 0.20
  }
};

const texCache = new Map();

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function getCapeTextures(key, cfg) {
  if (texCache.has(key)) return texCache.get(key);
  const cDiff = makeCanvas(512, 512);
  const cEmis = makeCanvas(512, 512);
  if (!cDiff || !cEmis) return { map: null, emissiveMap: null };

  const ctx = cDiff.getContext('2d');
  const ectx = cEmis.getContext('2d');
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, 512, 512);

  // Rich vertical velvet gradient with darkened top fold shadow
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, cfg.secondary);
  grad.addColorStop(0.24, cfg.primary);
  grad.addColorStop(0.82, cfg.primary);
  grad.addColorStop(1, cfg.secondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle woven velvet & vertical drapery shadows
  for (let x = 0; x < 512; x += 6) {
    const shade = Math.sin(x * 0.06) * 0.06;
    ctx.fillStyle = shade >= 0 ? `rgba(255,235,200,${shade.toFixed(3)})` : `rgba(0,0,0,${(-shade * 1.4).toFixed(3)})`;
    ctx.fillRect(x, 0, 6, 512);
  }
  for (let y = 0; y < 512; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.03)';
    ctx.fillRect(0, y, 512, 2);
  }

  // Ornate embroidered side & bottom brocade borders
  const bw = cfg.tier >= 3 ? 34 : 26;
  ctx.fillStyle = cfg.trim;
  ctx.fillRect(0, 0, bw, 512);
  ctx.fillRect(512 - bw, 0, bw, 512);
  ctx.fillRect(0, 512 - bw - 12, 512, bw + 12);

  ctx.fillStyle = cfg.secondary;
  ctx.fillRect(bw - 9, 0, 4, 512 - bw);
  ctx.fillRect(512 - bw + 5, 0, 4, 512 - bw);
  ctx.fillRect(bw - 5, 512 - bw - 5, 512 - (bw - 5) * 2, 4);

  // Filigree diamond embroidery along border trim
  ctx.fillStyle = cfg.accent;
  ectx.fillStyle = cfg.trim;
  for (let y = 18; y < 488; y += 26) {
    for (const cx of [bw * 0.44, 512 - bw * 0.44]) {
      ctx.beginPath();
      ctx.moveTo(cx, y - 6); ctx.lineTo(cx + 5, y); ctx.lineTo(cx, y + 6); ctx.lineTo(cx - 5, y);
      ctx.closePath(); ctx.fill();
      if (cfg.tier >= 3) {
        ectx.beginPath();
        ectx.moveTo(cx, y - 4); ectx.lineTo(cx + 3.5, y); ectx.lineTo(cx, y + 4); ectx.lineTo(cx - 3.5, y);
        ectx.closePath(); ectx.fill();
      }
    }
  }
  for (let x = bw + 14; x < 512 - bw - 14; x += 26) {
    const cy = 512 - bw * 0.62;
    ctx.beginPath();
    ctx.moveTo(x, cy - 7); ctx.lineTo(x + 7, cy); ctx.lineTo(x, cy + 7); ctx.lineTo(x - 7, cy);
    ctx.closePath(); ctx.fill();
    if (cfg.tier >= 3) {
      ectx.beginPath();
      ectx.moveTo(x, cy - 5); ectx.lineTo(x + 5, cy); ectx.lineTo(x, cy + 5); ectx.lineTo(x - 5, cy);
      ectx.closePath(); ectx.fill();
    }
  }

  // Class Heraldic Crest on the lower-center back (clear of the upper capelet!)
  const drawCrest = (target, strokeCol, fillCol, scale = 1) => {
    target.save();
    target.translate(256, 300);
    target.scale(scale, scale);
    target.strokeStyle = strokeCol;
    target.fillStyle = fillCol;
    target.lineWidth = 5;

    if (cfg.crest === 'crown' || cfg.crest === 'emperor') {
      // Imperial Dark Lord Winged Crown & Scepter Sigil
      target.beginPath();
      target.moveTo(0, -96);
      target.lineTo(22, -46); target.lineTo(72, -74); target.lineTo(50, -18);
      target.lineTo(98, -22); target.lineTo(58, 20); target.lineTo(76, 52);
      target.lineTo(22, 38); target.lineTo(0, 114); target.lineTo(-22, 38);
      target.lineTo(-76, 52); target.lineTo(-58, 20); target.lineTo(-98, -22);
      target.lineTo(-50, -18); target.lineTo(-72, -74); target.lineTo(-22, -46);
      target.closePath();
      target.fill();
      target.stroke();
      target.fillStyle = cfg.crest === 'emperor' ? '#fef08a' : '#60a5fa';
      target.beginPath();
      target.moveTo(0, -30); target.lineTo(18, 0); target.lineTo(0, 38); target.lineTo(-18, 0);
      target.closePath(); target.fill();
    } else {
      // Rage Fighter Blazing Phoenix-Fist War Sigil
      target.beginPath();
      target.moveTo(0, -100);
      target.lineTo(48, -42); target.lineTo(92, -62); target.lineTo(70, 8);
      target.lineTo(94, 50); target.lineTo(32, 42); target.lineTo(0, 110);
      target.lineTo(-32, 42); target.lineTo(-94, 50); target.lineTo(-70, 8);
      target.lineTo(-92, -62); target.lineTo(-48, -42);
      target.closePath();
      target.fill();
      target.stroke();
      target.fillStyle = '#fde047';
      target.beginPath();
      target.arc(0, 2, 22, 0, Math.PI * 2);
      target.fill();
    }
    target.restore();
  };
  drawCrest(ctx, cfg.accent, cfg.trim, 0.95);
  drawCrest(ectx, cfg.accent, cfg.emissive, 0.92);

  // Scalloped royal bottom OR battle-tattered warrior bottom cutout
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(512, 0);
  ctx.lineTo(512, cfg.tattered ? 426 : 476);
  if (cfg.tattered) {
    const pts = [
      [472, 498], [440, 434], [398, 508], [356, 444], [312, 506],
      [256, 452], [200, 506], [156, 444], [114, 508], [72, 434], [40, 498], [0, 426]
    ];
    for (const [px, py] of pts) ctx.lineTo(px, py);
  } else {
    ctx.quadraticCurveTo(426, 502, 366, 480);
    ctx.quadraticCurveTo(298, 512, 256, 510);
    ctx.quadraticCurveTo(214, 512, 146, 480);
    ctx.quadraticCurveTo(86, 502, 0, 476);
  }
  ctx.closePath();
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';

  const map = new THREE.CanvasTexture(cDiff);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(cEmis);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.needsUpdate = true;

  const out = { map, emissiveMap };
  texCache.set(key, out);
  return out;
}

// Paints a razor-sharp individual dark-fantasy MU feather / obsidian-blade plume (256x512, root at left U=0, razor tip at right U=1)
function getPlumeTextures(key, cfg) {
  if (texCache.has(key)) return texCache.get(key);
  const w = 512, h = 256;
  const cDiff = makeCanvas(w, h);
  const cEmis = makeCanvas(w, h);
  if (!cDiff || !cEmis) return { map: null, emissiveMap: null };

  const ctx = cDiff.getContext('2d');
  const ectx = cEmis.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ectx.fillStyle = '#000';
  ectx.fillRect(0, 0, w, h);

  const tracePlume = (target) => {
    target.beginPath();
    if (cfg.style === 'summoner') {
      // Sleek curved gothic demon-feather blade tapering to a razor tip with subtle barb notches
      target.moveTo(4, 128);
      target.bezierCurveTo(90, 42, 260, 14, 506, 98);
      target.bezierCurveTo(430, 148, 378, 170, 344, 166);
      target.lineTo(372, 190);
      target.bezierCurveTo(286, 212, 224, 216, 186, 204);
      target.lineTo(208, 226);
      target.bezierCurveTo(120, 232, 48, 200, 4, 152);
    } else {
      // Forged obsidian-steel MG blade-pinion with sharp crystalline step-notches
      target.moveTo(4, 124);
      target.lineTo(148, 36);
      target.lineTo(362, 28);
      target.lineTo(508, 92);
      target.lineTo(392, 164);
      target.lineTo(418, 188);
      target.lineTo(276, 210);
      target.lineTo(292, 230);
      target.lineTo(132, 216);
      target.lineTo(8, 156);
    }
    target.closePath();
  };

  ctx.save();
  tracePlume(ctx);
  ctx.clip();

  // Deep gothic dark-fantasy gradient (dark at root, rich saturated color mid-blade, luminous tip)
  const grad = ctx.createLinearGradient(0, 128, 506, 98);
  grad.addColorStop(0, cfg.rootDark);
  grad.addColorStop(0.32, cfg.midCol);
  grad.addColorStop(0.76, cfg.edgeCol);
  grad.addColorStop(1, cfg.glowHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Dark upper/lower shading for 3D bevel depth
  const vGrad = ctx.createLinearGradient(0, 20, 0, 236);
  vGrad.addColorStop(0, 'rgba(255,235,255,0.22)');
  vGrad.addColorStop(0.35, 'rgba(0,0,0,0.0)');
  vGrad.addColorStop(0.75, 'rgba(6,2,14,0.48)');
  vGrad.addColorStop(1, 'rgba(4,2,10,0.82)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);

  // Hundreds of fine diagonal feather barb / forged metallic striations (kills flat vector look!)
  for (let i = 0; i < 92; i++) {
    const x0 = 12 + i * 5.2;
    const isLight = i % 4 === 0;
    ctx.strokeStyle = isLight ? 'rgba(255,220,255,0.14)' : 'rgba(6,2,14,0.34)';
    ctx.lineWidth = isLight ? 1.4 : 2.1;
    ctx.beginPath();
    ctx.moveTo(x0, 96 - Math.sin((x0 / w) * Math.PI) * 34);
    ctx.lineTo(x0 - 34, 232);
    ctx.stroke();
  }

  // Central sculpted dark quill / steel fuller rib
  ctx.strokeStyle = 'rgba(10, 4, 20, 0.85)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(0, 132);
  ctx.quadraticCurveTo(220, 66, 504, 98);
  ctx.stroke();

  ctx.strokeStyle = cfg.glowHex;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(24, 128);
  ctx.quadraticCurveTo(224, 64, 502, 98);
  ctx.stroke();

  // Subtle glowing arcane edge & tip ember on emissive map
  ectx.save();
  tracePlume(ectx);
  ectx.clip();
  const eGrad = ectx.createLinearGradient(120, 128, 508, 96);
  eGrad.addColorStop(0, 'rgba(0,0,0,0)');
  eGrad.addColorStop(0.55, 'rgba(0,0,0,0)');
  eGrad.addColorStop(0.84, cfg.edgeCol);
  eGrad.addColorStop(1, cfg.glowHex);
  ectx.fillStyle = eGrad;
  ectx.fillRect(0, 0, w, h);

  ectx.strokeStyle = cfg.glowHex;
  ectx.lineWidth = cfg.tier >= 3 ? 4.2 : 2.6;
  ectx.beginPath();
  ectx.moveTo(60, 122);
  ectx.quadraticCurveTo(230, 64, 502, 98);
  ectx.stroke();

  // Rim light along sharp outer contour
  tracePlume(ectx);
  ectx.strokeStyle = cfg.glowHex;
  ectx.lineWidth = cfg.tier >= 3 ? 3.2 : 2.0;
  ectx.stroke();
  ectx.restore();

  ctx.restore();

  const map = new THREE.CanvasTexture(cDiff);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(cEmis);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.needsUpdate = true;

  const out = { map, emissiveMap };
  texCache.set(key, out);
  return out;
}

function buildCapeMesh(cfg, { widthScale = 1, lengthScale = 1, yOffset = 0, zTop = 17, segX = 12, segY = 16 } = {}) {
  const geo = new THREE.BufferGeometry();
  const cols = segX + 1;
  const rows = segY + 1;
  const count = cols * rows;
  const pos = new Float32Array(count * 3);
  const basePos = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const indices = [];

  const len = cfg.length * lengthScale;
  const topW = cfg.topHalfW * widthScale;
  const botW = cfg.botHalfW * widthScale;

  for (let iy = 0; iy < rows; iy++) {
    const v = iy / segY;
    const halfW = topW + (botW - topW) * Math.pow(v, 0.90);
    const z = zTop - v * len;
    const baseY = 9 + yOffset + Math.pow(v, 1.15) * cfg.backArc;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / segX;
      const s = u * 2 - 1;
      const x = s * halfW;
      const shoulderWrap = (1 - v) * (1 - s * s) * 3.8;
      const flute = v * Math.cos(s * Math.PI * 2.5) * 3.4;
      const y = baseY + shoulderWrap + flute;
      const idx = iy * cols + ix;
      pos[idx * 3] = basePos[idx * 3] = x;
      pos[idx * 3 + 1] = basePos[idx * 3 + 1] = y;
      pos[idx * 3 + 2] = basePos[idx * 3 + 2] = z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = 1 - v;
    }
  }
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return { geo, basePos, cols, rows };
}

function createCapeBackpiece(key, cfg, { plus = 0, forDisplay = false } = {}) {
  const root = new THREE.Group();
  root.name = `MU_CustomCape_${key}`;
  const content = new THREE.Group();
  if (forDisplay) {
    content.rotation.set(-Math.PI / 2, Math.PI, 0, 'YXZ');
  }
  root.add(content);

  const textures = getCapeTextures(key, cfg);
  const plusBoost = plus >= 7 ? Math.min(0.40, (plus - 6) * 0.045) : 0;
  const clothMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.map,
    emissive: new THREE.Color(cfg.emissive),
    emissiveMap: textures.emissiveMap,
    emissiveIntensity: cfg.emissiveInt + plusBoost,
    roughness: 0.64,
    metalness: 0.14,
    side: THREE.DoubleSide,
    alphaTest: 0.35
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: cfg.metalCol,
    emissive: new THREE.Color(cfg.emissive),
    emissiveIntensity: 0.18 + plusBoost * 0.5,
    roughness: 0.28,
    metalness: 0.86
  });
  const pauldronMat = new THREE.MeshStandardMaterial({
    color: cfg.shoulderCol,
    roughness: 0.42,
    metalness: 0.55
  });

  installGearFinish(clothMat, 'cloth', getVisualStyleDUniform());
  installGearFinish(metalMat, 'gold', getVisualStyleDUniform());
  installGearFinish(pauldronMat, 'armor', getVisualStyleDUniform());
  const animatedCloths = [];
  const geometries = [];

  // 1. Main majestic royal / war cape body
  const mainCloth = buildCapeMesh(cfg, { widthScale: 1, lengthScale: 1, yOffset: 0, zTop: 17 });
  geometries.push(mainCloth.geo);
  animatedCloths.push({ ...mainCloth, phase: 0, amp: 7.0 });
  const mainMesh = new THREE.Mesh(mainCloth.geo, clothMat);
  mainMesh.frustumCulled = false;
  content.add(mainMesh);

  // 2. Cleanly offset upper royal mantle capelet (never clips into the main cloak!)
  if (cfg.doubleLayer) {
    const upper = buildCapeMesh(
      { ...cfg, backArc: cfg.backArc * 0.62, topHalfW: cfg.topHalfW * 0.96, botHalfW: cfg.topHalfW * 1.48 },
      { widthScale: 1, lengthScale: 0.32, yOffset: 6.5, zTop: 18, segX: 10, segY: 7 }
    );
    geometries.push(upper.geo);
    animatedCloths.push({ ...upper, phase: 0.55, amp: 3.2 });
    const upMesh = new THREE.Mesh(upper.geo, clothMat);
    upMesh.frustumCulled = false;
    content.add(upMesh);
  }

  // 3. Slim sculpted metallic shoulder clasps & royal mantle bridge
  const collarGeo = new THREE.TorusGeometry(22, 2.2, 8, 22, Math.PI * 0.88);
  geometries.push(collarGeo);
  const collar = new THREE.Mesh(collarGeo, metalMat);
  collar.position.set(0, 8.5, 17);
  collar.rotation.set(0.28, 0, Math.PI * 0.06);
  content.add(collar);

  const claspGeo = new THREE.OctahedronGeometry(cfg.tier >= 3 ? 6.4 : 5.2, 1);
  geometries.push(claspGeo);
  for (const sign of [-1, 1]) {
    const clasp = new THREE.Mesh(claspGeo, metalMat);
    clasp.scale.set(1.2, 0.68, 1.3);
    clasp.position.set(sign * (cfg.topHalfW - 2), 10.5, 17.5);
    content.add(clasp);

    if (cfg.tier >= 3) {
      const plateGeo = new THREE.ConeGeometry(6.8, 18, 5);
      geometries.push(plateGeo);
      const plate = new THREE.Mesh(plateGeo, pauldronMat);
      plate.position.set(sign * (cfg.topHalfW + 4), 12, 21);
      plate.rotation.set(-0.32, 0, -sign * 0.96);
      content.add(plate);

      const trimSpire = new THREE.Mesh(plateGeo, metalMat);
      trimSpire.scale.set(0.5, 1.12, 0.5);
      trimSpire.position.set(sign * (cfg.topHalfW + 7), 14.5, 23.5);
      trimSpire.rotation.set(-0.38, 0, -sign * 0.82);
      content.add(trimSpire);
    }
  }

  // FX anchor points for createWingFx (shoulders + mid-hem + lower corners)
  const fxBones = [
    [-cfg.topHalfW, 12, 17], [cfg.topHalfW, 12, 17],
    [-cfg.botHalfW * 0.72, 12 + cfg.backArc * 0.65, 17 - cfg.length * 0.65],
    [cfg.botHalfW * 0.72, 12 + cfg.backArc * 0.65, 17 - cfg.length * 0.65],
    [-cfg.botHalfW * 0.52, 14 + cfg.backArc, 17 - cfg.length * 0.92],
    [cfg.botHalfW * 0.52, 14 + cfg.backArc, 17 - cfg.length * 0.92]
  ].map(([x, y, z]) => {
    const a = new THREE.Object3D();
    a.position.set(x, y, z);
    content.add(a);
    return a;
  });
  root.userData.fxBones = fxBones;

  const materials = [clothMat, metalMat, pauldronMat];

  return {
    group: root,
    isCape: true,
    update(timeSec, isMoving = false, isFlying = false) {
      const speed = isMoving ? 5.2 : isFlying ? 3.1 : 2.3;
      const moveLift = isFlying ? (isMoving ? 22.0 : 9.5) : (isMoving ? 16.0 : 0.0);
      for (const cl of animatedCloths) {
        const attr = cl.geo.attributes.position;
        const arr = attr.array;
        const base = cl.basePos;
        for (let iy = 0; iy < cl.rows; iy++) {
          const v = iy / (cl.rows - 1);
          const weight = Math.pow(v, 1.35);
          for (let ix = 0; ix < cl.cols; ix++) {
            const u = ix / (cl.cols - 1);
            const idx = (iy * cl.cols + ix) * 3;
            const waveY = Math.sin(timeSec * speed - v * 4.4 + u * 2.1 + cl.phase) * cl.amp * weight
              + Math.cos(timeSec * speed * 0.65 - v * 2.8 - u * 1.4) * (cl.amp * 0.35) * weight;
            const waveX = Math.sin(timeSec * (speed * 0.7) - v * 3.0 + cl.phase) * 2.4 * weight;
            arr[idx] = base[idx] + waveX;
            arr[idx + 1] = base[idx + 1] + waveY + moveLift * weight;
            arr[idx + 2] = base[idx + 2] + moveLift * 0.24 * weight;
          }
        }
        attr.needsUpdate = true;
        cl.geo.computeVertexNormals();
      }
      const hemWave = Math.sin(timeSec * speed - 4.0) * 6.0 + moveLift;
      fxBones[4].position.y = 14 + cfg.backArc + hemWave;
      fxBones[5].position.y = 14 + cfg.backArc + hemWave;
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    }
  };
}

// Single sculpted cambered 3D feather/blade strip along +X (length L, width W, gentle 3D curve & twist)
function buildPlumeGeo(length, width, { arch = 14, sweepY = 18 } = {}) {
  const segU = 7, segV = 3;
  const cols = segU + 1, rows = segV + 1;
  const pos = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const indices = [];

  for (let iy = 0; iy < rows; iy++) {
    const v = iy / segV; // 0 = lower edge, 1 = upper leading edge
    const s = v - 0.5;
    for (let ix = 0; ix < cols; ix++) {
      const u = ix / segU; // 0 = root, 1 = razor tip
      const x = u * length;
      const z = s * width * (0.65 + 0.55 * Math.sin(u * Math.PI * 0.78)) + Math.sin(u * Math.PI * 0.72) * arch;
      const y = Math.pow(u, 1.35) * sweepY + (1 - Math.abs(s * 2)) * 3.5;
      const idx = iy * cols + ix;
      pos[idx * 3] = x;
      pos[idx * 3 + 1] = y;
      pos[idx * 3 + 2] = z;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }
  for (let iy = 0; iy < segV; iy++) {
    for (let ix = 0; ix < segU; ix++) {
      const a = iy * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

function createWingBackpiece(key, cfg, { plus = 0, forDisplay = false } = {}) {
  const root = new THREE.Group();
  root.name = `MU_CustomWing_${key}`;
  const content = new THREE.Group();
  if (forDisplay) {
    content.rotation.set(-Math.PI / 2, Math.PI, 0, 'YXZ');
  }
  root.add(content);

  const textures = getPlumeTextures(key, cfg);
  const plusBoost = plus >= 7 ? Math.min(0.42, (plus - 6) * 0.045) : 0;

  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.map,
    emissive: new THREE.Color(cfg.glowColor),
    emissiveMap: textures.emissiveMap,
    emissiveIntensity: cfg.emissiveInt + plusBoost,
    roughness: cfg.style === 'gladiator' ? 0.34 : 0.44,
    metalness: cfg.style === 'gladiator' ? 0.64 : 0.28,
    side: THREE.DoubleSide,
    alphaTest: 0.30
  });
  const glowMat = new THREE.MeshBasicMaterial({
    color: cfg.glowColor,
    map: textures.emissiveMap,
    transparent: true,
    opacity: cfg.tier >= 3 ? 0.44 : 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: cfg.boneColor,
    emissive: new THREE.Color(cfg.glowColor),
    emissiveIntensity: 0.06 + plusBoost * 0.20,
    roughness: 0.36,
    metalness: 0.76
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: cfg.metalColor,
    emissive: new THREE.Color(cfg.glowColor),
    emissiveIntensity: 0.14 + plusBoost * 0.32,
    roughness: 0.28,
    metalness: 0.84
  });

  const geometries = [];
  installGearFinish(wingMat, 'wing', getVisualStyleDUniform());
  installGearFinish(boneMat, 'leather', getVisualStyleDUniform());
  installGearFinish(metalMat, 'gold', getVisualStyleDUniform());
  const unitPlumeGeo = buildPlumeGeo(100, 44, { arch: 12, sweepY: 16 });
  geometries.push(unitPlumeGeo);

  // Recessed dark gothic wing-root armature tucked cleanly behind the feather bases (no exposed floating wire)
  const elbowX = cfg.span * 0.25;
  const elbowY = 18;
  const elbowZ = cfg.height * 0.54;

  const rootArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 12, 6),
    new THREE.Vector3(elbowX * 0.54, 16, elbowZ * 0.52),
    new THREE.Vector3(elbowX * 1.02, elbowY + 2, elbowZ * 0.94)
  ]);
  const rArm = cfg.tier >= 3 ? 3.2 : 2.5;
  const rootArmGeo = new THREE.TubeGeometry(rootArmCurve, 10, rArm, 6, false);
  const spurGeo = new THREE.ConeGeometry(rArm * 1.35, cfg.tier >= 3 ? 28 : 20, 5);
  const hubGeo = new THREE.OctahedronGeometry(cfg.tier >= 3 ? 9.0 : 7.2, 1);
  geometries.push(rootArmGeo, spurGeo, hubGeo);

  // Spine hub clasp
  const hub = new THREE.Mesh(hubGeo, boneMat);
  hub.scale.set(0.95, 0.7, 1.45);
  hub.position.set(0, 13, 10);
  content.add(hub);

  const pivots = [];
  const fxBones = [];

  for (const sign of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(sign * 6, 11, 10);
    const mirror = new THREE.Group();
    mirror.scale.x = sign;
    pivot.add(mirror);

    // Recessed dark structural spine-to-crest rib + subtle gothic crest spur aligned with top leading feather
    mirror.add(new THREE.Mesh(rootArmGeo, boneMat));
    const spur = new THREE.Mesh(spurGeo, boneMat);
    spur.position.set(elbowX * 1.05 + 4, elbowY + 2, elbowZ * 0.94 + 8);
    spur.rotation.set(0.14, 0, -0.82);
    mirror.add(spur);

    // Primary overlapping 3D dark-fantasy feather/blade fan (anchored seamlessly from shoulder to upper crest)
    const nMain = cfg.plumes;
    for (let i = 0; i < nMain; i++) {
      const t = i / (nMain - 1); // 0 = top outer razor primary, 1 = inner lower secondary
      const holder = new THREE.Group();
      const ax = 6 + (1 - t) * (elbowX * 0.98);
      const ay = 7 + (1 - t) * 7 + (i % 2) * 1.8;
      const az = 2 + Math.pow(1 - t, 0.88) * (elbowZ * 0.90);
      holder.position.set(ax, ay, az);

      // Fan angle in the X-Z plane (negative pitchY lifts outer tip UP, positive drops outer tip DOWN)
      const pitchY = -0.34 + t * 1.46;
      const sweepZ = 0.08 + t * 0.20;
      const twistX = -0.14 + t * 0.24;
      holder.rotation.set(twistX, pitchY, sweepZ, 'ZYX');

      const lenScale = (cfg.span / 100) * (0.96 - t * 0.28) * (i === 0 ? 1.08 : 1.0);
      const widScale = (0.86 + (1 - Math.abs(t - 0.35)) * 0.38) * (cfg.tier >= 3 ? 1.10 : 0.98);
      holder.scale.set(lenScale, 1, widScale);

      const blade = new THREE.Mesh(unitPlumeGeo, wingMat);
      blade.frustumCulled = false;
      holder.add(blade);
      if (i < 4 || cfg.tier >= 3) {
        const glow = new THREE.Mesh(unitPlumeGeo, glowMat);
        glow.position.y = 1.2;
        glow.frustumCulled = false;
        holder.add(glow);
      }
      mirror.add(holder);
    }

    // Inner shoulder covert plumes bridging spine -> main fan so there is zero empty gap near the shoulders
    const nCoverts = cfg.tier >= 3 ? 4 : 3;
    for (let c = 0; c < nCoverts; c++) {
      const ct = c / (nCoverts - 1);
      const ch = new THREE.Group();
      ch.position.set(
        4 + (1 - ct) * (elbowX * 0.62),
        5 + (1 - ct) * 5.5 + (c % 2) * 1.4,
        6 + (1 - ct) * (elbowZ * 0.66)
      );
      ch.rotation.set(-0.10 + ct * 0.20, -0.26 + ct * 1.15, 0.14 + ct * 0.16, 'ZYX');
      const cLen = (cfg.span / 100) * (0.58 - ct * 0.12);
      ch.scale.set(cLen, 1, 0.88);
      const cb = new THREE.Mesh(unitPlumeGeo, wingMat);
      cb.frustumCulled = false;
      ch.add(cb);
      mirror.add(ch);
    }

    // Lower sweeping secondary wing tier (Lv.2 & Lv.3 iconic MU 4-wing silhouette!)
    let lowerGroup = null;
    if (cfg.lowerPlumes > 0) {
      lowerGroup = new THREE.Group();
      lowerGroup.position.set(6, 7, -6);
      for (let j = 0; j < cfg.lowerPlumes; j++) {
        const t = cfg.lowerPlumes > 1 ? j / (cfg.lowerPlumes - 1) : 0.5;
        const lh = new THREE.Group();
        lh.position.set(6 + t * 10, 3 + j * 1.8, -6 - t * 12);
        lh.rotation.set(0.16, 0.76 + t * 0.58, 0.22 + t * 0.10, 'ZYX');
        const ls = (cfg.span / 100) * (0.68 - t * 0.14);
        lh.scale.set(ls, 1, 0.84);
        const lb = new THREE.Mesh(unitPlumeGeo, wingMat);
        lb.frustumCulled = false;
        const lg = new THREE.Mesh(unitPlumeGeo, glowMat);
        lg.position.y = 1.2;
        lg.frustumCulled = false;
        lh.add(lb, lg);
        lowerGroup.add(lh);
      }
      mirror.add(lowerGroup);
    }

    // FX anchor markers on upper crest, outer primary tip & lower pinion
    for (const [ax, ay, az] of [
      [elbowX, elbowY, elbowZ],
      [elbowX + cfg.span * 0.82, 26, elbowZ + cfg.span * 0.22],
      [cfg.span * 0.56, 22, -cfg.drop * 0.55]
    ]) {
      const marker = new THREE.Object3D();
      marker.position.set(ax, ay, az);
      mirror.add(marker);
      fxBones.push(marker);
    }

    content.add(pivot);
    pivots.push({ pivot, lowerGroup, sign });
  }

  root.userData.fxBones = fxBones;
  const materials = [wingMat, glowMat, boneMat, metalMat];

  return {
    group: root,
    isCape: false,
    update(timeSec, isMoving = false) {
      const spd = cfg.flapSpeed * (isMoving ? 1.38 : 1.0);
      const baseSweep = isMoving ? 0.36 : 0.24;
      const flap = Math.sin(timeSec * spd) * cfg.flapAmp;
      const lowerFlap = Math.sin(timeSec * spd - 0.55) * (cfg.flapAmp * 0.65);
      for (const p of pivots) {
        p.pivot.rotation.z = p.sign * (baseSweep + flap);
        p.pivot.rotation.y = Math.sin(timeSec * spd * 0.5) * 0.04;
        if (p.lowerGroup) {
          p.lowerGroup.rotation.z = 0.08 + lowerFlap * 0.45;
        }
      }
      glowMat.opacity = (cfg.tier >= 3 ? 0.38 : 0.24) + 0.12 * Math.sin(timeSec * 3.4);
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
    }
  };
}

export function createClassBackpiece(key, opts = {}) {
  if (CAPE_CONFIGS[key]) return createCapeBackpiece(key, CAPE_CONFIGS[key], opts);
  if (WING_CONFIGS[key]) return createWingBackpiece(key, WING_CONFIGS[key], opts);
  return null;
}
