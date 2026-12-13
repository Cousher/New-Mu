import { THREE } from '../../vendor/three-engine.js';

// Linear radiance, independent of camera exposure. Low resolution is deliberate:
// the result only feeds rough reflections and diffuse image-based lighting.
export function skyRadiance(zone, width = 256) {
  const h = width / 2, pixels = new Float32Array(width * h * 4);
  const sun = new THREE.Vector3(...zone.sunDir).normalize();
  const top = zone.skyTop, horizon = zone.skyHorizon;
  for (let y = 0; y < h; y++) {
    const lat = Math.PI * ((y + .5) / h - .5);
    const up = Math.sin(lat), radius = Math.cos(lat);
    const t = Math.sqrt(Math.abs(up));
    for (let x = 0; x < width; x++) {
      const lon = 2 * Math.PI * ((x + .5) / width - .5);
      const facing = Math.max(0, radius * (sun.x*Math.cos(lon) + sun.z*Math.sin(lon)) + sun.y*up);
      const halo = 1.3 * facing ** 24 + 14 * facing ** 530;
      const i = 4 * (y * width + x);
      for (let c = 0; c < 3; c++) {
        const pole = up > 0 ? top[c] * 1.15 : zone.ambient[c] * .48;
        pixels[i+c] = .055 + horizon[c] * (1-t) + pole*t + zone.sunColor[c]*halo;
      }
      pixels[i+3] = 1;
    }
  }
  return pixels;
}

export function bakeRegion(renderer, zone) {
  const tex = new THREE.DataTexture(skyRadiance(zone), 256, 128, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  try {
    return pmrem.fromEquirectangular(tex);
  } finally {
    tex.dispose();
    pmrem.dispose();
  }
}

// Keep at most one regional target. The original room remains available to the
// item viewer and is also the fallback for devices without renderable HDR.
export function selectRegion(game, zone, generate = bakeRegion) {
  const gl = game.threeRenderer;
  const active = zone && game.visualStyle === 'd' && game.quality !== 'low' &&
    !game._contextLost && gl?.extensions?.has('EXT_color_buffer_float');
  const key = active ? zone.id : null;
  if (key !== game._regionKey) {
    const old = game._regionTarget;
    game._regionTarget = null;
    game._regionKey = key;
    if (active) {
      try { game._regionTarget = generate(gl, zone); }
      catch (err) { console.warn('Entorno regional no disponible', err); }
    }
    old?.dispose();
  }
  const env = game._regionTarget?.texture ?? game.envTexture;
  if (game.scene) game.scene.environment = env;
  if (game.viewScene) game.viewScene.environment = env;
}

// Horizon obstruction over opposite samples. A uniform slope cancels out.
// Values are stored in the spare byte of the normalized terrain light attribute.
export function terrainOcclusion(height, width, scale, mask, noGround) {
  const ao = new Uint8Array(height.length);
  const rows = height.length / width;
  for (const r of [1, 3, 6]) {
    for (let y = r; y < rows-r; y++) {
      for (let x = r; x < width-r; x++) {
        const i = y*width+x;
        if (mask[i] & noGround) continue;
        let sum = 0;
        for (let k = 0; k < 4; k++) {
          const d = k === 0 ? r : r*(width+k-2);
          if ((mask[i-d] | mask[i+d]) & noGround) continue;
          const rise = (height[i+d] + height[i-d] - 2*height[i])*scale;
          sum += Math.min(1, Math.max(0, rise / (r * (k === 0 || k === 2 ? 1 : Math.SQRT2))));
        }
        ao[i] = Math.min(255, ao[i] + Math.round(sum*21.25));
      }
    }
  }
  return ao;
}

export function useFarMesh(wasFar, gap, quality) {
  const limit = quality === 'low' ? 22 : quality === 'medium' ? 36 : 55;
  return gap > limit * (wasFar ? .85 : 1);
}

// Only submit nearby terrain triangles to the extra shadow pass. Row offsets
// refer to the exact topology of the primary pass, including missing tiles.
export function shadowWindow(geometry, offsets, origin, tileSize) {
  const result = new THREE.BufferGeometry();
  for (const key of ['position','normal','aLight']) result.setAttribute(key, geometry.getAttribute(key));
  const radius = Math.ceil(52 / tileSize) + 2;
  const target = new Uint32Array((radius * 2 + 1) ** 2 * 6);
  const index = new THREE.BufferAttribute(target, 1).setUsage(THREE.DynamicDrawUsage);
  result.setIndex(index);
  result.setDrawRange(0, 0);
  let cx, cy;
  const move = pos => {
    const x = Math.round(pos.x / tileSize + origin[0]);
    const y = Math.round(origin[1] - pos.z / tileSize);
    if (x === cx && y === cy) return;
    cx = x;
    cy = y;
    const left = Math.max(0,x-radius), end = Math.min(255,x+radius+1);
    const bottom = Math.min(255,y+radius+1);
    let n = 0;
    if (left < end) {
      for (let row = Math.max(0,y-radius); row < bottom; row++) {
        const begin = offsets[row*256+left], stop = offsets[row*256+end];
        target.set(geometry.index.array.subarray(begin,stop), n);
        n += stop - begin;
      }
    }
    result.setDrawRange(0,n);
    index.needsUpdate = true;
  };
  return {result, move};
}
