import { THREE } from '../../vendor/three-engine.js';
import { getVisualStyleDUniform } from './muDetailMaps.js';

import { installGearFinish } from './gearFinish.js';
const installed = new WeakMap();

// Tile, repetition and strength of the shared height atlases. Sample with explicit
// derivatives so UV seams and mirrored islands cannot select a spurious mip.
const finishes = {
  weapon:  [0, 0, 2.7, 1.25, 0], armor:   [0, 0, 3.0, 1.05, 0], gold: [0, 0, 1.4, 0.82, 0],
  leather: [1, 0, 1.6, 1.16, 0], cloth:   [0, 1, 2.0, 0.94, 0],
  wing:    [1, 0, 1.4, 0.65, 0], hair:    [1, 1, 1.05, 1.32, 0], head: [1, 1, 2.9, 1.8, 0],
  // Plan Gráfico D Líneas III & V: creature & NPC organic surfaces (Row 3 of 4x4 arch-surfaces-v1.webp)
  scales:  [0, 3, 2.4, 1.18, 1], bone:    [1, 3, 2.1, 1.02, 1],
  chitin:  [2, 3, 2.2, 1.12, 1], fur:     [3, 3, 2.6, 0.98, 1]
};
let heroAtlas;
let creatureAtlas;

function sharedTexture(atlasIdx = 0) {
  const base = (typeof location !== 'undefined'
    ? location.pathname.replace(/[^/]*$/, '').replace(/\/dist\/$/, '/')
    : '/');
  if (atlasIdx === 1) {
    if (!creatureAtlas) {
      const ready = { value: 0 };
      const tex = new THREE.TextureLoader().load(base + 'assets/textures/world/arch-surfaces-v1.webp', () => { ready.value = 1; });
      tex.flipY = false;
      tex.colorSpace = THREE.NoColorSpace;
      tex.anisotropy = 4;
      creatureAtlas = { uSurfaceAtlas: { value: tex }, uSurfaceLoaded: ready };
    }
    return creatureAtlas;
  }
  if (!heroAtlas) {
    const ready = { value: 0 };
    const tex = new THREE.TextureLoader().load(base + 'assets/textures/hero/surfaces-v1.webp', () => { ready.value = 1; });
    tex.flipY = false;
    tex.anisotropy = 4;
    heroAtlas = { uSurfaceAtlas: { value: tex }, uSurfaceLoaded: ready };
  }
  return heroAtlas;
}

// Run after other hooks (face mapping or enchantment). Never customize the
// cached GLB itself, since Three material clones do not inherit shader hooks.
export function applySurfaceFinish(mat, surface = mat.userData?.muSurface) {
  const profile = finishes[surface];
  if (!profile || !mat.isMeshStandardMaterial || !mat.map || installed.get(mat) === mat.onBeforeCompile) return;

  const prior = mat.onBeforeCompile;
  const sourceKey = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey() : '';
  const hairline = surface === 'head';
  const isCreature = profile[4] === 1;
  const invGrid = isCreature ? 0.25 : 0.5;
  const uniforms = {
    ...sharedTexture(profile[4]),
    uFinish: { value: new THREE.Vector4(profile[0], profile[1], profile[2], profile[3]) },
    uFinishStyleD: getVisualStyleDUniform()
  };
  mat.onBeforeCompile = (shader, renderer) => {
    if (prior) prior.call(mat, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uSurfaceAtlas;
        uniform float uSurfaceLoaded;
        uniform vec4 uFinish;
        uniform float uFinishStyleD;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec2 weaveUV = vMapUv * uFinish.z;
        vec2 dU = dFdx(weaveUV), dV = dFdy(weaveUV);
        float spread = max(length(dU), length(dV));
        float styleBoost = ${isCreature ? 'mix(0.35, 1.0, uFinishStyleD)' : 'mix(0.88, 1.12, uFinishStyleD)'};
        float strength = uFinish.w * styleBoost * uSurfaceLoaded * (1.0 - smoothstep(0.016, 0.085, spread));
        ${hairline ? `// Preserve the face and neck on the mixed body/hairstyle atlas.
        float outside = smoothstep(0.45, 0.77, length(localFace - vec2(0.5, 0.44)));
        strength *= outside * (1.0 - smoothstep(0.80, 1.16, localFace.y));` : ''}
        if (strength > 0.005) {
          vec2 st = abs(fract(weaveUV * 0.5) * 2.0 - 1.0);
          vec2 tile = (uFinish.xy + mix(vec2(0.025), vec2(0.975), st)) * ${invGrid.toFixed(2)};
          vec3 sTex = textureGrad(uSurfaceAtlas, tile, dU * ${(invGrid * 0.95).toFixed(4)}, dV * ${(invGrid * 0.95).toFixed(4)}).rgb;
          float fine = (sTex.r - 0.46) * strength;
          ${isCreature ? 'diffuseColor.rgb *= mix(1.0, 0.78 + 0.22 * sTex.b, clamp(strength, 0.0, 1.0));' : ''}
          diffuseColor.rgb *= clamp(1.0 + fine, 0.50, 1.55);
          roughnessFactor = clamp(roughnessFactor - fine * 0.58, 0.18, 0.98);
          ${hairline ? 'diffuseColor.rgb += vec3(0.09, 0.075, 0.06) * max(0.0, fine);' : ''}
        }`);
  };
  mat.customProgramCacheKey = () => sourceKey + (hairline ? '_fiber_head_v1' : isCreature ? '_fiber_org_v1' : '_fiber_v1');
  installGearFinish(mat, mat.userData.gearProfile, uniforms.uFinishStyleD);
  installed.set(mat, mat.onBeforeCompile);
  mat.needsUpdate = true;
}
