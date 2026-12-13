import { THREE } from '../../vendor/three-engine.js';

// The artist-authored GLBs carry strip layouts and subdivided triangles.
// Cache only index variants, keeping the original UVs, weights and normals.
const variants = new WeakMap();

function alternate(base, indices) {
  const result = new THREE.BufferGeometry();
  for (const [name, buffer] of Object.entries(base.attributes)) result.setAttribute(name, buffer);
  result.setIndex(indices);
  result.boundingBox = base.boundingBox;
  result.boundingSphere = base.boundingSphere;
  base.addEventListener('dispose', () => result.dispose());
  return result;
}

export function dragonLevels(base) {
  if (variants.has(base)) return variants.get(base);
  const { dragonQuarters, dragonStrips } = base.userData;
  if (!base.index || (!dragonQuarters && !dragonStrips)) return null;
  const src = base.index.array;
  const out = [];
  let levels;
  if (dragonQuarters) {
    // Each source triangle is stored as three corner triangles and a centre.
    if (src.length % 12) return null;
    for (let i=0; i<src.length; i+=12) out.push(src[i],src[i+3],src[i+6]);
    levels = [base, base, alternate(base, out)];
  } else {
    let cursor = 0;
    for (const [start, first, rows, sides] of dragonStrips) {
      const end = start + 6 * (rows * sides - 2);
      if (start < cursor || rows < 2 || sides < 6 || end > src.length ||
          first < 0 || first + rows * sides > base.attributes.position.count) return null;
      while (cursor < start) out.push(src[cursor++]);
      cursor = end;
      // Keep the first and last rings. Rebuild both caps in their original winding.
      const last = first + (rows-1)*sides;
      for (let a=first; a<last; a+=2*sides) {
        const b = Math.min(last,a+2*sides);
        for (let i=0; i<sides; i+=2) {
          const j = i+2 >= sides ? 0 : i+2;
          out.push(a+i,a+j,b+i,b+i,a+j,b+j);
        }
      }
      for (let j=2; j+2<sides; j+=2) out.push(first,first+j+2,first+j,last,last+j,last+j+2);
    }
    while (cursor < src.length) out.push(src[cursor++]);
    levels = [base, alternate(base, out), null];
  }
  variants.set(base, levels);
  return levels;
}

// Hysteresis keeps a remote player from flickering across a boundary.
export function dragonTier(distance, quality, previous = 0) {
  const scale = quality === 'low' ? .6 : quality === 'medium' ? .82 : 1;
  const near = 10 * scale * (previous > 0 ? .85 : 1);
  const far = 26 * scale * (previous === 2 ? .85 : 1);
  return distance > far ? 2 : distance > near ? 1 : 0;
}

export function dragonController() {
  let tier = 0;
  const tracked = [];
  return {
    bind(mesh) {
      const levels = dragonLevels(mesh.geometry);
      if (levels) tracked.push({ mesh, levels });
    },
    update(distance, quality) {
      if (!tracked.length) return;
      const next = dragonTier(distance, quality, tier);
      if (tier === next) return;
      tier = next;
      for (const { mesh, levels } of tracked) {
        mesh.visible = !!levels[tier];
        if (mesh.visible) mesh.geometry = levels[tier];
      }
    }
  };
}
