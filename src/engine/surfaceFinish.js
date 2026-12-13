import { THREE } from '../../vendor/three-engine.js';

// Tile, repetition and strength of the shared height atlas. Sample with explicit
// derivatives so UV seams and mirrored islands cannot select a spurious mip.
const finishes = {
  weapon: [0, 0, 2.7, 1.25], armor: [0, 0, 3.0, 1.05], gold: [0, 0, 1.4, 0.82],
  leather: [1, 0, 1.6, 1.16], cloth: [0, 1, 2.0, 0.94],
  wing: [1, 0, 1.4, 0.65], hair: [1, 1, 1.05, 1.32], head: [1, 1, 2.9, 1.8]
};
let atlas;
function sharedTexture() {
  if (!atlas) {
    const base = location.pathname.replace(/[^/]*$/, '').replace(/\/dist\/$/, '/');
    const ready = { value: 0 };
    const tex = new THREE.TextureLoader().load(base + 'assets/textures/hero/surfaces-v1.webp', () => { ready.value = 1; });
    tex.flipY = false;
    tex.anisotropy = 4;
    atlas = { uSurfaceAtlas: { value: tex }, uSurfaceLoaded: ready };
  }
  return atlas;
}

// Run after other hooks (face mapping or enchantment). Never customize the
// cached GLB itself, since Three material clones do not inherit shader hooks.
export function applySurfaceFinish(mat, surface = mat.userData?.muSurface) {
  const profile = finishes[surface];
  if (!profile || !mat.isMeshStandardMaterial || !mat.map) return;
  const prior = mat.onBeforeCompile;
  const sourceKey = mat.customProgramCacheKey();
  const hairline = surface === 'head';
  const uniforms = { ...sharedTexture(), uFinish: { value: new THREE.Vector4(...profile) } };
  mat.onBeforeCompile = (shader, renderer) => {
    prior.call(mat, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uSurfaceAtlas;
        uniform float uSurfaceLoaded;
        uniform vec4 uFinish;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        vec2 weaveUV = vMapUv * uFinish.z;
        vec2 dU = dFdx(weaveUV), dV = dFdy(weaveUV);
        float spread = max(length(dU), length(dV));
        float strength = uFinish.w * uSurfaceLoaded * (1.0 - smoothstep(0.016, 0.08, spread));
        ${hairline ? `// Preserve the face and neck on the mixed body/hairstyle atlas.
        float outside = smoothstep(0.45, 0.77, length(localFace - vec2(0.5, 0.44)));
        strength *= outside * (1.0 - smoothstep(0.80, 1.16, localFace.y));` : ''}
        if (strength > 0.005) {
          vec2 st = abs(fract(weaveUV * 0.5) * 2.0 - 1.0);
          vec2 tile = (uFinish.xy + mix(vec2(0.025), vec2(0.975), st)) * 0.5;
          float fine = (textureGrad(uSurfaceAtlas, tile, dU * 0.475, dV * 0.475).r - 0.44) * strength;
          diffuseColor.rgb *= clamp(1.0 + fine, 0.50, 1.55);
          roughnessFactor = clamp(roughnessFactor - fine * 0.64, 0.18, 0.98);
          ${hairline ? 'diffuseColor.rgb += vec3(0.09, 0.075, 0.06) * max(0.0, fine);' : ''}
        }`);
  };
  mat.customProgramCacheKey = () => sourceKey + (hairline ? '_fiber_head_v1' : '_fiber_v1');
  mat.needsUpdate = true;
}
