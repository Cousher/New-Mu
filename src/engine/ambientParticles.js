import { THREE } from '../../vendor/three-engine.js';
import { terrainHeight } from './math.js';

// One camera-facing, instanced quad per particle. Dimensions are in world units.
const vertexShader = /* glsl */ `
attribute vec4 aCenter;
attribute vec2 aSeed;
uniform float uTime, uSize, uOpacity;
varying vec2 vUv;
varying float vOpacity;
void main() {
  vec4 center = modelViewMatrix * vec4(aCenter.xyz, 1.0);
  float phase = aSeed.y + uTime * aSeed.x * 0.48;
  vec2 offset = position.xy * uSize * (0.5 + 0.45 * aSeed.x);
  float depth = -center.z;
  #ifdef SAND
    // Compress the plume when looking along the prevailing wind.
    float side = abs((mat3(modelViewMatrix) * normalize(vec3(4.0, 0.0, 1.0))).x);
    offset *= vec2(0.48 + 0.52 * side, 0.22 + 0.065 * sin(phase));
    offset.y += offset.x * 0.085 * sin(phase * 0.7);
    float fade = smoothstep(2.5, 7.0, depth);
  #elif defined(SMOKE)
    float angle = phase * 0.5;
    offset = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * offset;
    float fade = smoothstep(1.5, 5.0, depth);
  #else
    offset *= 0.6;
    #ifdef FLUTTER
      offset.x *= 0.42 + 0.58 * abs(cos(phase * 2.0));
      offset = mat2(cos(phase), sin(phase), -sin(phase), cos(phase)) * offset;
    #endif
    float fade = smoothstep(0.6, 2.3, depth);
  #endif
  vUv = uv;
  vOpacity = uOpacity * aCenter.w * fade;
  center.xy += offset * fade;
  gl_Position = projectionMatrix * center;
}`;

const fragmentShader = /* glsl */ `
uniform sampler2D uSprite;
uniform vec3 uTint;
varying vec2 vUv;
varying float vOpacity;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 >= 0.96) discard;
  vec4 sprite = texture2D(uSprite, vUv);
  #if defined(SAND) || defined(SMOKE)
    // MAP_SMOKE1.jpg has no alpha channel: extract smooth soft wisp luminance and apply
    // a quadratic radial envelope so plumes vanish cleanly before the quad border (zero squares/halos).
    float lum = dot(sprite.rgb, vec3(0.2126, 0.7152, 0.0722));
    float ink = smoothstep(0.018, 0.24, lum);
    float radial = 1.0 - smoothstep(0.02, 0.90, r2);
    float coverage = ink * radial * radial;
    vec3 color = uTint * (0.98 + 0.16 * ink);
  #else
    float radial = 1.0 - smoothstep(0.54, 0.95, r2);
    float coverage = sprite.a * radial;
    vec3 color = uTint * sprite.rgb;
  #endif
  float alpha = vOpacity * coverage;
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function wrap(value, period) {
  return value - Math.floor(value / period) * period;
}

export function addAmbientLayer(root, zoneId, {
  count, tex, color, size, opacity, kind = 'sprite', additive = true,
  boxX = 76, boxY = 18, minY = 0.4, vx = 0, vy = -0.6, vz = 0,
  sway = 0.65, gusts = false
}) {
  const half = boxX * 0.5;
  const centers = new Float32Array(count * 4);
  const heights = new Float32Array(count);
  const seeds = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    centers[i * 4] = (Math.random() - 0.5) * boxX;
    heights[i] = Math.random() * boxY;
    centers[i * 4 + 2] = (Math.random() - 0.5) * boxX;
    seeds[i * 2] = 0.65 + Math.random() * 0.9;
    seeds[i * 2 + 1] = Math.random() * Math.PI * 2;
  }

  const plane = new THREE.PlaneGeometry();
  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(plane.index);
  geo.setAttribute('position', plane.attributes.position);
  geo.setAttribute('uv', plane.attributes.uv);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 2));
  const center = new THREE.InstancedBufferAttribute(centers, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aCenter', center);
  geo.instanceCount = 0;
  const defines = kind === 'sand' ? { SAND: 1 } : kind === 'smoke' ? { SMOKE: 1 }
    : additive ? {} : { FLUTTER: 1 };
  const material = new THREE.ShaderMaterial({
    defines, vertexShader, fragmentShader,
    uniforms: {
      uSprite: { value: tex }, uTint: { value: new THREE.Color(color) },
      uSize: { value: size }, uOpacity: { value: opacity }, uTime: { value: 0 }
    },
    transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = `Ambient_${zoneId}_${kind}`;
  mesh.frustumCulled = false;
  mesh.userData.zoneOwned = true;
  root.add(mesh);

  return (dt, time, focusX, focusZ, quality, budgetScale = 1.0) => {
    const qScale = quality === 'low' ? 0.45 : quality === 'medium' ? 0.75 : 1.0;
    geo.instanceCount = Math.max(0, Math.round(count * qScale * Math.max(0.25, Math.min(1, budgetScale))));
    material.uniforms.uTime.value = time;
    const gust = gusts ? 0.65 + 0.35 * Math.sin(time * 0.36) + 0.14 * Math.cos(time * 0.82) : 1;
    for (let i = 0; i < geo.instanceCount; i++) {
      const j = i * 4;
      const speed = seeds[i * 2] * gust;
      const phase = seeds[i * 2 + 1];
      const dx = centers[j] - focusX + (vx * speed + Math.sin(time * 1.2 + phase) * sway) * dt;
      const dz = centers[j + 2] - focusZ + (vz * speed + Math.cos(time * 1.1 + phase) * sway * 0.7) * dt;
      const x = wrap(dx + half, boxX) - half;
      const z = wrap(dz + half, boxX) - half;
      const h = wrap(heights[i] + (vy * speed + Math.sin(time * 1.4 + phase) * sway * 0.25) * dt, boxY);
      heights[i] = h;
      centers[j] = focusX + x;
      centers[j + 2] = focusZ + z;
      centers[j + 1] = terrainHeight(zoneId, centers[j], centers[j + 2]) + minY + h;
      // Smooth fade at perimeter and vertical bounds (including near ground so sand hugs terrain cleanly)
      const edge = half - Math.max(Math.abs(x), Math.abs(z));
      const vFade = Math.min(h / (boxY * 0.18), (boxY - h) / (boxY * 0.22));
      centers[j + 3] = Math.max(0, Math.min(1, edge / (half * 0.24), vFade));
    }
    center.needsUpdate = true;
  };
}
