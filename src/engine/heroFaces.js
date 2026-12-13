import { applySurfaceFinish } from './surfaceFinish.js';
import { THREE } from '../../vendor/three-engine.js';

// Eye-line center, width, height, rotation and eye-line offset on each original
// 256-unit UV sheet. A mirrored half-face reuses the corresponding atlas half.
const classic = [192, 25.8, 25.8, 25.5, 0, 0.19];
const layouts = {
  skin_wizard_01: classic, skin_barbarian_01: classic, skin_special_01: classic,
  level_man01: classic, level_man022: classic, level_man02: [194, 25.8, 23.6, 23.5, 0, 0.19],
  skin_warrior_01: [192, 25.2, 30, 24.8, 0, 0.22],
  level_man033: [192, 25.2, 30, 24.8, 0, 0.22],
  skinclass106: [186.8, 16.4, 26.5, 28.5, 0.59, 0.22],
  skinclass106head_n: [67, 53, 97, 106, 0.57, 0.22],
  skinclass206head_n: [67, 53, 97, 106, 0.57, 0.22],
  levelclass107: [184.1, 24.8, 73, 40.5, -0.09, 0.21],
  tknighta: [184.1, 24.8, 73, 40.5, -0.09, 0.21],
  sfbody: [184.1, 23.3, 61, 42, 0.04, 0.21]
};
const slots = ['dk', 'dw', 'fe', 'mg', 'dl', 'sum', 'rf'];
let atlas;

export function faceLayout(name) {
  return layouts[String(name).toLowerCase().split('.')[0]] || null;
}

function getAtlas(basePath) {
  if (!atlas) {
    // Loading is nonblocking. Keep the native face if the image is unavailable.
    atlas = { ready: { value: 0 } };
    const map = new THREE.TextureLoader().load(basePath + 'assets/textures/hero/faces-v1.webp',
      () => { atlas.ready.value = 1; });
    map.flipY = false;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    atlas.texture = { value: map };
  }
  return atlas;
}

export function applyHeroFace(material, classId, basePath) {
  const slot = slots.indexOf(classId);
  const layout = faceLayout(material.name);
  if (slot < 0 || !layout || !material.map || !material.isMeshStandardMaterial) return;
  const [u, v, width, height, theta, eyeY] = layout;
  const faces = getAtlas(basePath);
  const cs = Math.cos(theta), sn = Math.sin(theta);
  const uniforms = {
    uPortrait: faces.texture, uFaceReady: faces.ready,
    uFaceRegion: { value: new THREE.Vector4(u, v, 1 / width, 1 / height) },
    uFaceAxis: { value: new THREE.Vector3(cs, sn, eyeY) },
    uFaceTile: { value: new THREE.Vector2(slot % 4, Math.floor(slot / 4)) }
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uPortrait;
        uniform float uFaceReady;
        uniform vec4 uFaceRegion;
        uniform vec3 uFaceAxis;
        uniform vec2 uFaceTile;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 deltaUV = vMapUv * 256.0 - uFaceRegion.xy;
        vec2 localFace = vec2(dot(deltaUV, uFaceAxis.xy), dot(deltaUV, vec2(-uFaceAxis.y, uFaceAxis.x)));
        localFace = localFace * uFaceRegion.zw + vec2(0.5, uFaceAxis.z);
        vec2 edgeDist = min(localFace, 1.0 - localFace);
        vec2 softMask = smoothstep(vec2(0.0), vec2(0.17, 0.19), edgeDist);
        float skinBlend = softMask.x * softMask.y * uFaceReady;
        vec2 portraitUV = (clamp(localFace, 0.015, 0.985) + uFaceTile) * vec2(0.25, 0.5);
        vec3 features = texture2D(uPortrait, portraitUV).rgb;
        // Preserve the painted temples and hairline. Soften hard baked-in shadows at the seam.
        diffuseColor.rgb = mix(diffuseColor.rgb, features * 0.87, skinBlend);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(normal, nonPerturbedNormal, 0.82 * skinBlend));`);
  };
  material.customProgramCacheKey = () => 'mu_face_uv_v1';
  applySurfaceFinish(material, 'head');
  material.needsUpdate = true;
}
