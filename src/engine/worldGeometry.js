// Plan Gráfico D — Línea II: World Architecture & Biome Prop Geometry + PBR Remaster Pipeline
// Upgrades all 842 MU Season 6 world GLBs (w1..w52 + prop_*.glb) with:
// 1. Deterministic 12-family material classifier (stone, wood, iron, bronze, sandstone, ice, bark, brick, volcanic, marble, foliage, ceramic)
// 2. Angle-aware welded smooth normals + architectural edge micro-beveling (preserves pivots, UVs & bounding boxes)
// 3. Baked geometric dihedral crevice & ground-contact Vertex AO (attribute aWorldAO)
// 4. Live reversible Option D shader hook (uStyleD): tangent-space normal perturbation + micro-surface roughness/AO from shared 1024x1024 WebP atlases
import { THREE } from '../../vendor/three-engine.js';
import { getVisualStyleDUniform } from './muDetailMaps.js';

// 4x4 tile coordinates in assets/textures/world/arch-surfaces-v1.webp & arch-normals-v1.webp
export const WORLD_SURFACE_PROFILES = {
  stone:     { tile: [0, 0], uvScale: 2.2, heightStr: 0.42, normStr: 0.65, rough: 0.84, metal: 0.04, smoothCos: 0.74, bevel: true  },
  wood:      { tile: [1, 0], uvScale: 2.0, heightStr: 0.38, normStr: 0.58, rough: 0.68, metal: 0.04, smoothCos: 0.62, bevel: true  },
  iron:      { tile: [2, 0], uvScale: 2.6, heightStr: 0.44, normStr: 0.72, rough: 0.36, metal: 0.78, smoothCos: 0.76, bevel: true  },
  bronze:    { tile: [3, 0], uvScale: 2.0, heightStr: 0.36, normStr: 0.62, rough: 0.32, metal: 0.72, smoothCos: 0.42, bevel: true  },
  sandstone: { tile: [0, 1], uvScale: 1.8, heightStr: 0.46, normStr: 0.72, rough: 0.88, metal: 0.02, smoothCos: 0.52, bevel: false },
  ice:       { tile: [1, 1], uvScale: 2.0, heightStr: 0.36, normStr: 0.68, rough: 0.22, metal: 0.14, smoothCos: 0.70, bevel: true  },
  bark:      { tile: [2, 1], uvScale: 2.2, heightStr: 0.48, normStr: 0.74, rough: 0.88, metal: 0.02, smoothCos: 0.44, bevel: false },
  brick:     { tile: [3, 1], uvScale: 2.2, heightStr: 0.44, normStr: 0.68, rough: 0.78, metal: 0.05, smoothCos: 0.74, bevel: true  },
  volcanic:  { tile: [0, 2], uvScale: 2.0, heightStr: 0.48, normStr: 0.76, rough: 0.84, metal: 0.12, smoothCos: 0.56, bevel: false },
  marble:    { tile: [1, 2], uvScale: 1.8, heightStr: 0.30, normStr: 0.48, rough: 0.44, metal: 0.08, smoothCos: 0.58, bevel: true  },
  foliage:   { tile: [2, 2], uvScale: 1.8, heightStr: 0.24, normStr: 0.36, rough: 0.78, metal: 0.00, smoothCos: 0.30, bevel: false },
  ceramic:   { tile: [3, 2], uvScale: 2.2, heightStr: 0.28, normStr: 0.42, rough: 0.26, metal: 0.10, smoothCos: 0.38, bevel: false }
};

/**
 * Deterministically classifies any MU Season 6 world prop/building material across all 13 zones (842 GLBs)
 * into one of the 12 physical PBR surface families.
 */
export function classifyWorldSurface(matName = '', relUrl = '') {
  const n = String(matName || '').toLowerCase();
  const u = String(relUrl || '').toLowerCase();

  // Explicit material families first (work across every biome)
  if (/reagon_waterspout|waterspout|dragon_statue|bronze|copper|brass|bell|trophy|gold/.test(n)) return 'bronze';
  if (/steel|iron|anvil|forge|barred|gate|chain|gear|machine|metal|doorknob|plate\d?\.|pot\d?\.|chest|armor|weapon|sword|spear|shield|rail|fence/.test(n)) return 'iron';
  if (/bottle|winecup|jar|candle|glass|window|lamp|lantern|crystal|gem|jewel|potion|medicine/.test(n)) return 'ceramic';
  if (/grass|leaf|leaves|flower|bush|vine|ivy|moss|plant|shrub|fern|tree_a|tree_0[4-9]|tree_1|foliage|branch|clover|mushroom/.test(n)) return 'foliage';
  if (/tree|bark|trunk|root|stump|log/.test(n)) return 'bark';
  if (/wood|plank|desk|chair|table|bookshelf|bridge|ship|boat|barrel|drum|wagon|horse_drawn|cart|sign|notice|door|beam|roof_w|house_w|joint|ladder|crate|box/.test(n)) return 'wood';
  if (/ice|snow|frost|glacier|icicle|winter|devias/.test(n)) return 'ice';
  if (/lava|magma|ash|volcan|ember|hell|inferno|burnt|char/.test(n)) return 'volcanic';
  if (/sand|desert|dune|cactus|oasis|tarkan/.test(n)) return 'sandstone';
  if (/marble|coral|pearl|shell|angel|sky|cloud|icarus|atlans|pillar|column|temple|altar/.test(n)) return 'marble';
  if (/brick|crypt|dungeon|grave|tomb|skull|bone|coffin|sewer|kalima|blood|castle/.test(n)) return 'brick';
  if (/stone|ston|wall|rock|cliff|tile|ground|floor|road|statue|well|arch|castle|house|ruin|obelisk/.test(n)) return 'stone';

  // Biome-authentic fallback when texture uses opaque MU numeric naming (e.g. w9/obj_12 -> ob01.jpg)
  if (/\/w9\/|tarkan/.test(u)) return 'sandstone';
  if (/\/w3\/|devias/.test(u)) return 'ice';
  if (/\/w4\/|noria/.test(u)) return 'bark';
  if (/\/w5\/|losttower/.test(u)) return 'volcanic';
  if (/\/w2\/|\/w12\/|\/w25\/|dungeon|bloodcastle|kalima/.test(u)) return 'brick';
  if (/\/w8\/|\/w11\/|atlans|icarus/.test(u)) return 'marble';
  if (/\/w38\/|kanturu/.test(u)) return 'iron';
  if (/\/w52\/|elbeland/.test(u)) return 'stone';
  if (/\/w31\/|loren/.test(u)) return 'stone';
  return 'stone';
}

/**
 * Refines a static world GLB BufferGeometry (indexed or non-indexed):
 * - Smooths vertex normals across organic/curved angles while keeping architectural crispness
 * - Micro-bevels rigid architectural edges (stone, iron, bronze, wood, brick, marble, ice)
 * - Bakes dihedral crevice + ground-contact AO into Float32 attribute `aWorldAO`
 * Preserves exact pivots, UVs, and world-space bounds (never moves coordinates).
 */
export function refineWorldMesh(geo, surface = 'stone') {
  if (!geo || geo.userData?.__muWorldRefined) return geo;
  const a = geo.attributes;
  if (!a || !a.position || !a.normal || Object.keys(geo.morphAttributes || {}).length) {
    if (a?.position && !a.aWorldAO) {
      geo.setAttribute('aWorldAO', new THREE.BufferAttribute(new Float32Array(a.position.count).fill(1.0), 1));
    }
    return geo;
  }
  const prof = WORLD_SURFACE_PROFILES[surface] || WORLD_SURFACE_PROFILES.stone;
  const idxAttr = geo.index;
  const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(a.position.count / 3);
  if (triCount <= 0 || triCount > 12000) {
    // Still ensure aWorldAO exists for shader compatibility
    if (!a.aWorldAO) {
      const ao = new Float32Array(a.position.count).fill(1.0);
      geo.setAttribute('aWorldAO', new THREE.BufferAttribute(ao, 1));
    }
    return geo;
  }

  const posAttr = a.position;
  const normAttr = a.normal;
  const uvAttr = a.uv || null;
  const colAttr = a.color || null;

  const bounds = new THREE.Box3().setFromBufferAttribute(posAttr);
  const sizeVec = bounds.getSize(new THREE.Vector3());
  const span = sizeVec.length() || 1;
  const minY = bounds.min.y;
  const height = Math.max(0.01, sizeVec.y);
  const invSnap = 2e4 / span;

  // Step 1: Unroll triangle soup + weld coincident spatial positions (handles indexed & non-indexed identically)
  const welded = new Map();
  const vertices = new Array(triCount * 3);
  const getSrcIdx = k => (idxAttr ? idxAttr.getX(k) : k);

  for (let k = 0; k < triCount * 3; k++) {
    const si = getSrcIdx(k);
    const px = posAttr.getX(si), py = posAttr.getY(si), pz = posAttr.getZ(si);
    const key = `${Math.round(px * invSnap)},${Math.round(py * invSnap)},${Math.round(pz * invSnap)}`;
    let joint = welded.get(key);
    if (!joint) {
      joint = { id: welded.size, normals: [], concave: 0, edgeCount: 0, minY };
      welded.set(key, joint);
    }
    const v = {
      joint,
      pos: new THREE.Vector3(px, py, pz),
      n: new THREE.Vector3(normAttr.getX(si), normAttr.getY(si), normAttr.getZ(si)).normalize(),
      uv: uvAttr ? new THREE.Vector2(uvAttr.getX(si), uvAttr.getY(si)) : new THREE.Vector2((px + pz) * 0.25, py * 0.25),
      col: colAttr ? new THREE.Vector3(colAttr.getX(si), colAttr.getY(si), colAttr.getZ(si)) : null,
      ao: 1.0
    };
    vertices[k] = v;
  }

  const jointCount = welded.size;
  const edgeKey = (u, v) => (u.id < v.id ? u.id * jointCount + v.id : v.id * jointCount + u.id);
  const edges = new Map();
  const triangles = new Array(triCount);
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();

  for (let t = 0; t < triCount; t++) {
    const x = vertices[t * 3], y = vertices[t * 3 + 1], z = vertices[t * 3 + 2];
    e1.subVectors(y.pos, x.pos);
    e2.subVectors(z.pos, x.pos);
    const n = new THREE.Vector3().crossVectors(e1, e2);
    const area2 = n.length();
    if (area2 < 1e-10) {
      n.copy(x.n);
    } else {
      n.divideScalar(area2);
      if (n.dot(x.n) + n.dot(y.n) + n.dot(z.n) < 0) n.negate();
    }
    const tri = [x, y, z];
    const center = new THREE.Vector3().add(x.pos).add(y.pos).add(z.pos).multiplyScalar(1 / 3);
    for (let k = 0; k < 3; k++) {
      const u = tri[k].joint, v = tri[(k + 1) % 3].joint;
      u.normals.push(n);
      const ek = edgeKey(u, v);
      let list = edges.get(ek);
      if (!list) { list = []; edges.set(ek, list); }
      list.push({ n, center });
    }
    triangles[t] = { tri, n, area2, center };
  }

  // Step 2: Estimate per-joint dihedral concavity for baked architectural crevice AO
  const diffVec = new THREE.Vector3();
  for (const [ek, adj] of edges) {
    if (adj.length !== 2) continue;
    const dot = Math.max(-1, Math.min(1, adj[0].n.dot(adj[1].n)));
    if (dot > 0.96) continue;
    diffVec.subVectors(adj[1].center, adj[0].center);
    // Positive projection along face normal means adjacent face folds INWARD (concave crevice!)
    const inward = diffVec.dot(adj[0].n) > 0;
    const fold = (1 - dot) * (inward ? 0.55 : 0.10);
    const aId = Math.floor(ek / jointCount);
    const bId = ek - aId * jointCount;
    // Fast lookup via triangle joints happens in pass 3; accumulate by joint id
    if (!edges._conc) edges._conc = new Float32Array(jointCount);
    edges._conc[aId] = Math.min(0.65, edges._conc[aId] + fold);
    edges._conc[bId] = Math.min(0.65, edges._conc[bId] + fold);
  }
  const concArr = edges._conc || new Float32Array(jointCount);

  // Step 3: Angle-aware normal smoothing + ground-contact & crevice AO
  const smoothCos = prof.smoothCos;
  const smoothBlend = surface === 'bronze' || surface === 'ceramic' || surface === 'bark' ? 0.72 : 0.56;
  const groundFadeH = height > 0.45 ? Math.min(0.75, height * 0.24) : 0;

  for (let t = 0; t < triCount; t++) {
    const { tri, n } = triangles[t];
    for (let k = 0; k < 3; k++) {
      const v = tri[k];
      const avg = new THREE.Vector3();
      const ns = v.joint.normals;
      for (let j = 0; j < ns.length; j++) {
        if (ns[j].dot(n) >= smoothCos) avg.add(ns[j]);
      }
      if (avg.lengthSq() > 1e-8) {
        v.n.lerp(avg.normalize(), smoothBlend).normalize();
      }
      const creviceAO = 1.0 - Math.min(0.42, concArr[v.joint.id] * 0.72);
      let contactAO = 1.0;
      if (groundFadeH > 0 && surface !== 'foliage') {
        const hNorm = Math.max(0, Math.min(1, (v.pos.y - minY) / groundFadeH));
        contactAO = 0.76 + 0.24 * (hNorm * hNorm * (3 - 2 * hNorm));
      }
      v.ao = Math.max(0.45, Math.min(1.0, creviceAO * contactAO));
    }
  }

  // Step 4: Architectural edge micro-beveling (adds crisp chamfered highlights on rigid stone/iron/bronze/wood/brick edges)
  const allowBevel = prof.bevel && triCount <= 2200;
  const outPos = [], outNorm = [], outUv = [], outAo = [], outCol = [], outIdx = [];
  const unique = new Map();

  function emit(v) {
    const q = x => Math.round(x * 1e4);
    const key = colAttr
      ? `${q(v.pos.x)},${q(v.pos.y)},${q(v.pos.z)}|${q(v.n.x)},${q(v.n.y)},${q(v.n.z)}|${q(v.uv.x)},${q(v.uv.y)}|${Math.round(v.ao * 200)}|${Math.round(v.col.x * 255)},${Math.round(v.col.y * 255)},${Math.round(v.col.z * 255)}`
      : `${q(v.pos.x)},${q(v.pos.y)},${q(v.pos.z)}|${q(v.n.x)},${q(v.n.y)},${q(v.n.z)}|${q(v.uv.x)},${q(v.uv.y)}|${Math.round(v.ao * 200)}`;
    let idx = unique.get(key);
    if (idx === undefined) {
      idx = unique.size;
      unique.set(key, idx);
      outPos.push(v.pos.x, v.pos.y, v.pos.z);
      outNorm.push(v.n.x, v.n.y, v.n.z);
      outUv.push(v.uv.x, v.uv.y);
      outAo.push(v.ao);
      if (colAttr) outCol.push(v.col.x, v.col.y, v.col.z);
    }
    outIdx.push(idx);
  }
  const emitTri = (x, y, z) => { emit(x); emit(y); emit(z); };

  for (let t = 0; t < triCount; t++) {
    const { tri, n, area2 } = triangles[t];
    const [x, y, z] = tri;
    let side = -1, across = null, bestLen = 0;

    if (allowBevel && area2 > span * span * 0.0004) {
      for (let k = 0; k < 3; k++) {
        const p = tri[k], q = tri[(k + 1) % 3];
        const adj = edges.get(edgeKey(p.joint, q.joint));
        if (!adj || adj.length !== 2) continue;
        const other = adj[0].n === n ? adj[1].n : adj[0].n;
        const dot = n.dot(other);
        const len = p.pos.distanceTo(q.pos);
        if (dot > -0.35 && dot < 0.72 && len > bestLen) {
          side = k;
          bestLen = len;
          across = other;
        }
      }
    }

    if (side < 0) {
      emitTri(x, y, z);
      continue;
    }

    const p = tri[side], q = tri[(side + 1) % 3], r = tri[(side + 2) % 3];
    const frac = Math.min(0.14, span * 0.0022 * bestLen / area2);
    const makeInset = v => ({
      ...v,
      pos: v.pos.clone().lerp(r.pos, frac),
      uv: v.uv.clone().lerp(r.uv, frac),
      col: v.col ? v.col.clone().lerp(r.col, frac) : null,
      ao: v.ao + (r.ao - v.ao) * frac
    });
    const makeLip = v => ({
      ...v,
      n: n.clone().lerp(across, 0.46).normalize()
    });
    const pi = makeInset(p), qi = makeInset(q);
    emitTri(makeLip(p), makeLip(q), qi);
    emitTri(makeLip(p), qi, pi);
    emitTri(pi, qi, r);
  }

  const out = new THREE.BufferGeometry();
  out.setIndex(outIdx);
  out.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(outNorm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
  out.setAttribute('aWorldAO', new THREE.Float32BufferAttribute(outAo, 1));
  if (colAttr) out.setAttribute('color', new THREE.Float32BufferAttribute(outCol, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  out.userData = { ...(out.userData || {}), __muWorldRefined: true };
  return out;
}

// =========================================================================
// SHARED 1024x1024 WORLD/BIOME PBR ATLASES (2 textures total for all 842 GLBs!)
// =========================================================================
let _worldAtlas = null;
export function getWorldPbrAtlas(maxAnisotropy = 4) {
  if (_worldAtlas) return _worldAtlas;
  const base = (typeof location !== 'undefined'
    ? location.pathname.replace(/[^/]*$/, '').replace(/\/dist\/$/, '/')
    : '/');
  const surfReady = { value: 0 };
  const normReady = { value: 0 };
  const loader = new THREE.TextureLoader();

  const surfTex = loader.load(`${base}assets/textures/world/arch-surfaces-v1.webp`, () => { surfReady.value = 1; });
  surfTex.flipY = false;
  surfTex.colorSpace = THREE.NoColorSpace;
  surfTex.anisotropy = Math.min(maxAnisotropy, 4);

  const normTex = loader.load(`${base}assets/textures/world/arch-normals-v1.webp`, () => { normReady.value = 1; });
  normTex.flipY = false;
  normTex.colorSpace = THREE.NoColorSpace;
  normTex.anisotropy = Math.min(maxAnisotropy, 4);

  _worldAtlas = {
    uWorldSurfAtlas: { value: surfTex },
    uWorldNormAtlas: { value: normTex },
    uWorldAtlasReady: surfReady,
    uWorldNormReady: normReady
  };
  return _worldAtlas;
}

/**
 * Injects live reversible Plan Gráfico D PBR surface separation, tangent-space normal perturbation,
 * and baked geometric crevice/ground-contact AO onto a world MeshStandardMaterial.
 * - Classic (uStyleD == 0): zero visual modification
 * - Option D (uStyleD == 1): full stone/wood/iron/bronze/ice/sandstone/brick/bark PBR + normals + AO!
 */
export function applyWorldStyleDMaterial(mat, surface = 'stone', maxAnisotropy = 4) {
  if (!mat || !mat.isMeshStandardMaterial || mat.userData.__muWorldPbrD) return mat;
  const prof = WORLD_SURFACE_PROFILES[surface] || WORLD_SURFACE_PROFILES.stone;
  mat.userData.__muWorldPbrD = true;
  mat.userData.muWorldSurface = surface;

  const atlas = getWorldPbrAtlas(maxAnisotropy);
  const styleDUni = getVisualStyleDUniform();
  const prior = mat.onBeforeCompile;
  const prevKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey() : '';

  const uTile = { value: new THREE.Vector4(prof.tile[0], prof.tile[1], prof.uvScale, prof.heightStr) };
  const uPbr = { value: new THREE.Vector4(prof.rough, prof.metal, prof.normStr, 0.0) };

  mat.onBeforeCompile = (shader, renderer) => {
    if (prior) prior.call(mat, shader, renderer);
    shader.uniforms.uStyleD = styleDUni;
    shader.uniforms.uWorldSurfAtlas = atlas.uWorldSurfAtlas;
    shader.uniforms.uWorldNormAtlas = atlas.uWorldNormAtlas;
    shader.uniforms.uWorldAtlasReady = atlas.uWorldAtlasReady;
    shader.uniforms.uWorldNormReady = atlas.uWorldNormReady;
    shader.uniforms.uWorldTile = uTile;
    shader.uniforms.uWorldPbr = uPbr;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float aWorldAO;
        varying float vWorldAO;
        varying vec2 vWorldPbrUv;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWorldAO = aWorldAO;
        #ifdef USE_MAP
          vWorldPbrUv = uv;
        #else
          vWorldPbrUv = (position.xz + position.xy) * 0.35;
        #endif`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uStyleD;
        uniform sampler2D uWorldSurfAtlas;
        uniform sampler2D uWorldNormAtlas;
        uniform float uWorldAtlasReady;
        uniform float uWorldNormReady;
        uniform vec4 uWorldTile;
        uniform vec4 uWorldPbr;
        varying float vWorldAO;
        varying vec2 vWorldPbrUv;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dOn = uStyleD;
        vec3 wSurfSample = vec3(0.5, 0.5, 1.0);
        vec3 wNormSample = vec3(0.0, 0.0, 1.0);
        float wDetailFade = 0.0;
        vec2 wDetailUv = vWorldPbrUv * uWorldTile.z;
        vec2 wDu = dFdx(wDetailUv);
        vec2 wDv = dFdy(wDetailUv);
        if (dOn > 0.01) {
          float spread = max(length(wDu), length(wDv));
          wDetailFade = dOn * (1.0 - smoothstep(0.025, 0.14, spread));
          if (wDetailFade > 0.005 && uWorldAtlasReady > 0.5) {
            vec2 st = abs(fract(wDetailUv * 0.5) * 2.0 - 1.0);
            vec2 atlasUv = (uWorldTile.xy + mix(vec2(0.02), vec2(0.98), st)) * 0.25;
            wSurfSample = textureGrad(uWorldSurfAtlas, atlasUv, wDu * 0.24, wDv * 0.24).rgb;
            if (uWorldNormReady > 0.5) {
              wNormSample = textureGrad(uWorldNormAtlas, atlasUv, wDu * 0.24, wDv * 0.24).rgb * 2.0 - 1.0;
            }
          }
          // Ground-contact & dihedral crevice AO + tactile micro-relief contrast
          float geoAo = mix(1.0, clamp(vWorldAO, 0.45, 1.0), dOn);
          float texAo = mix(1.0, 0.72 + 0.28 * wSurfSample.b, wDetailFade);
          float microH = (wSurfSample.r - 0.5) * uWorldTile.w * wDetailFade;
          diffuseColor.rgb *= geoAo * texAo * clamp(1.0 + microH, 0.72, 1.32);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        if (dOn > 0.01) {
          float targetRough = uWorldPbr.x + (wSurfSample.g - 0.5) * 0.34 * wDetailFade;
          roughnessFactor = mix(roughnessFactor, clamp(targetRough, 0.16, 0.96), dOn);
        }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        if (dOn > 0.01) {
          float targetMetal = uWorldPbr.y * (0.72 + 0.28 * wSurfSample.b);
          metalnessFactor = mix(metalnessFactor, clamp(targetMetal, 0.0, 0.92), dOn);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (wDetailFade > 0.01 && uWorldNormReady > 0.5) {
          vec3 q0 = dFdx( -vViewPosition );
          vec3 q1 = dFdy( -vViewPosition );
          float det = wDu.x * wDv.y - wDu.y * wDv.x;
          if (abs(det) > 1e-7) {
            vec3 S = normalize( q0 * wDv.y - q1 * wDu.y );
            vec3 T = normalize( -q0 * wDv.x + q1 * wDu.x );
            vec3 N0 = normalize( normal );
            float nAmt = uWorldPbr.z * wDetailFade;
            normal = normalize( N0 + (S * wNormSample.x + T * wNormSample.y) * nAmt );
          }
        }`);
  };

  mat.customProgramCacheKey = () => `${prevKey}_muWorldPbrD_v1`;
  mat.needsUpdate = true;
  return mat;
}
