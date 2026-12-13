// Per-material constants keep every item on the same program for a given
// vertex layout. No extra texture fetches, frame callbacks or render passes.
import { THREE } from '../../vendor/three-engine.js';

// Lacquer response, grazing sheen, saturated light transmission approximation.
const profiles = {
  weapon: [0.88, 0.18, 0], armor: [0.72, 0.15, 0], gold: [1, 0.19, 0],
  cloth: [0, 0.28, 0], leather: [0.14, 0.13, 0], wing: [0.05, 0.32, 0],
  gem: [0.35, 0.45, 1]
};

export function gearSurface(url, surface) {
  if (!Object.hasOwn(profiles, surface)) return null;
  return /(?:^|\/)mu\/(?:sets\/|items\/|item_|dk_|dw_|mg_|fe_|drop_zen)/i.test(url)
    ? surface : null;
}

const hooks = new WeakMap();
export function installGearFinish(mat, profile, style) {
  if (!mat.isMeshStandardMaterial || !profiles[profile] || hooks.get(mat) === mat.onBeforeCompile) return;
  const prior = mat.onBeforeCompile;
  const key = mat.customProgramCacheKey();
  const rim = !!mat.userData.gearRim;
  const mixed = !!mat.userData.gearMixed;
  const packed = !!mat.userData.gearProfile && !!mat.metalnessMap;
  const response = { value: new THREE.Vector3(...profiles[profile]) };
  mat.onBeforeCompile = (shader, renderer) => {
    prior.call(mat, shader, renderer);
    shader.uniforms.uGearResponse = response;
    shader.uniforms.uGearD = style;
    if (mixed) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>',
      'totalEmissiveRadiance *= 1.0 - gSkin;\n#include <lights_physical_fragment>');
    if (rim) shader.vertexShader = 'attribute float gearRim; varying float vGearRim;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGearRim = gearRim;');
    shader.fragmentShader = (rim ? 'varying float vGearRim;\n' : '') +
      'uniform vec3 uGearResponse; uniform float uGearD;\n' +
      shader.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        ${mixed ? `vec3 gBase = diffuseColor.rgb;
        float gWarm = smoothstep(0.015,0.08,gBase.r-gBase.g) * smoothstep(0.0,0.045,gBase.g-gBase.b);
        float gSkin = gWarm * smoothstep(0.36,0.65,gBase.b / max(0.001,gBase.r));` : ''}
        float gEdge = ${rim ? 'vGearRim' : '0.0'};
        float gHeight = ${packed ? '(texelMetalness.a - 128.0 / 255.0)' : '0.0'};
        float gPeak = smoothstep(0.012, 0.26, gHeight);
        float gPit = smoothstep(0.014, 0.24, -gHeight);
        float gPlate = uGearResponse.x;
        float gLuma = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float gPolish = clamp(metalnessFactor + gPlate * (0.32 * smoothstep(0.04,0.42,gLuma)
          + gEdge + 0.38 * gPeak), 0.0, 1.0);
        if (uGearD > 0.5) {
          vec3 pigment = max(vec3(0.0), mix(vec3(gLuma), diffuseColor.rgb, 1.14));
          diffuseColor.rgb = pigment * (0.91 + 0.54*gPeak - 0.37*gPit + 0.18*gEdge);
          diffuseColor.rgb += vec3(0.064,0.070,0.086) * gEdge * gPlate;
          roughnessFactor = clamp(roughnessFactor + 0.18*gPit - gPolish*0.16 - 0.10*gPeak, 0.17, 0.96);
          metalnessFactor = mix(metalnessFactor, gPolish, 0.64 * gPlate);
          ${mixed ? `diffuseColor.rgb = mix(diffuseColor.rgb, gBase, gSkin);
          metalnessFactor *= 1.0 - gSkin;
          roughnessFactor = mix(roughnessFactor, 0.73, gSkin);` : ''}
        }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uGearD > 0.5) {
          float grazing = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
          vec3 tint = sqrt(max(diffuseColor.rgb, vec3(0.0)));
          vec3 sheen = mix(tint, vec3(0.76,0.86,1.0), 0.42 * gPolish);
          totalEmissiveRadiance += sheen * grazing*grazing * uGearResponse.y * (1.0 - 0.72*gPit);
          totalEmissiveRadiance += tint * (0.075*gEdge + 0.12*gPeak) * gPolish;
          totalEmissiveRadiance += tint * uGearResponse.z * (0.05 + 0.30*grazing);
        }`);
  };
  hooks.set(mat, mat.onBeforeCompile);
  mat.customProgramCacheKey = () => key + '_gear1_' + Number(rim) + Number(packed) + Number(mixed);
  mat.needsUpdate = true;
}
