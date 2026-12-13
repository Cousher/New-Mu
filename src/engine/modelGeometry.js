import { THREE } from '../../vendor/three-engine.js';

// The MU importer emits triangle soup. Keep the UV islands and four bone weights
// independent, but evaluate curvature at coincident positions, even across UV seams.
export function refineMuMesh(geo, surface, isHead = false, gear = false) {
  if (!geo || geo.userData?.__muRefined) return geo;
  const a = geo.attributes;
  if (!a || !a.position || !a.uv || !a.normal || geo.groups?.length ||
      Object.keys(geo.morphAttributes || {}).length ||
      Object.keys(a).some(k => !['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(k))) return geo;
  const idxAttr = geo.index;
  const rawVerts = idxAttr ? idxAttr.count : a.position.count;
  if (rawVerts < 3 || rawVerts % 3 !== 0 || rawVerts > 24000) return geo;
  const face = isHead && surface === 'skin';
  const metal = surface === 'armor' || surface === 'weapon' || surface === 'gold';
  const organic = surface === 'scales' || surface === 'bone' || surface === 'chitin' || surface === 'fur' || surface === 'skin';
  const vertices = [], welded = new Map(), triangles = [], edges = new Map();
  const bounds = new THREE.Box3().setFromBufferAttribute(a.position);
  const span = bounds.getSize(new THREE.Vector3()).length() || 1;
  const inverse = 1e5 / span;
  const read = (attr, i) => new THREE.Vector3().fromBufferAttribute(attr, i);
  for (let k = 0; k < rawVerts; k++) {
    const i = idxAttr ? idxAttr.getX(k) : k;
    const pos = read(a.position, i);
    const key = [pos.x, pos.y, pos.z].map(x => Math.round(x * inverse)).join(',');
    let joint = welded.get(key);
    if (!joint) {
      joint = { id: welded.size, normals: [], sum: new THREE.Vector3() };
      welded.set(key, joint);
    }
    const vertex = { joint, pos, n: read(a.normal, i).normalize(), uv: new THREE.Vector2().fromBufferAttribute(a.uv, i) };
    if (a.skinIndex) {
      vertex.bones = new THREE.Vector4().fromBufferAttribute(a.skinIndex, i);
      vertex.weights = new THREE.Vector4().fromBufferAttribute(a.skinWeight, i);
    }
    vertices.push(vertex);
  }
  const edgeKey = (u, v) => Math.min(u.id, v.id) * welded.size + Math.max(u.id, v.id);
  for (let i = 0; i < vertices.length; i += 3) {
    const tri = vertices.slice(i, i + 3);
    const [x, y, z] = tri;
    const n = y.pos.clone().sub(x.pos).cross(z.pos.clone().sub(x.pos));
    const area2 = n.length();
    if (n.dot(x.n) + n.dot(y.n) + n.dot(z.n) < 0) n.negate();
    n.normalize();
    for (let k = 0; k < 3; k++) {
      const u = tri[k].joint, v = tri[(k + 1) % 3].joint;
      u.normals.push(n);
      u.sum.add(n);
      const key = edgeKey(u, v);
      if (!edges.has(key)) edges.set(key, []);
      edges.get(key).push(n);
    }
    triangles.push({ tri, n, area2 });
  }
  for (const p of welded.values()) p.sum.normalize();
  const smoothDot = face ? 0.18 : organic ? 0.32 : metal ? 0.78 : 0.52;
  const smoothMix = face ? 0.72 : organic ? 0.58 : metal ? 0.57 : 0.36;
  for (const { tri, n } of triangles) {
    for (const v of tri) {
      const avg = new THREE.Vector3();
      for (const other of v.joint.normals) {
        if (other.dot(n) > smoothDot) avg.add(other);
      }
      if (avg.lengthSq() > 0) v.n.lerp(avg.normalize(), smoothMix).normalize();
    }
  }

  const rims = [], positions = [], normals = [], uv = [], bones = [], weights = [], indices = [];
  const unique = new Map();
  function emit(v) {
    const attrs = [...v.pos, ...v.n, ...v.uv];
    if (v.bones) attrs.push(...v.bones, ...v.weights);
    if (gear && metal) attrs.push(v.rim || 0);
    const key = attrs.join(',');
    let index = unique.get(key);
    if (index === undefined) {
      index = unique.size;
      unique.set(key, index);
      if (gear && metal) rims.push(v.rim || 0);
      positions.push(...v.pos);
      normals.push(...v.n);
      uv.push(...v.uv);
      if (v.bones) { bones.push(...v.bones); weights.push(...v.weights); }
    }
    indices.push(index);
  }
  function triangle(x, y, z) { emit(x); emit(y); emit(z); }

  function midpoint(x, y) {
    const pos = x.pos.clone().lerp(y.pos, 0.5);
    const a = x.joint.sum, b = y.joint.sum;
    // Only curve interior edges. A single pair of welded normals determines
    // both sides of a seam, so opposing triangles cannot pull apart.
    if (edges.get(edgeKey(x.joint, y.joint)).length === 2 && a.dot(b) > 0.12) {
      const d = y.pos.clone().sub(x.pos);
      const delta = b.clone().multiplyScalar(d.dot(b)).addScaledVector(a, -d.dot(a));
      pos.add(delta.multiplyScalar(0.105).clampLength(0, d.length() * 0.06));
    }
    const v = { pos, n: x.n.clone().add(y.n).normalize(), uv: x.uv.clone().lerp(y.uv, 0.5) };
    if (x.bones) {
      const mix = new Map();
      for (const p of [x, y]) for (let j = 0; j < 4; j++) {
        const bone = p.bones.getComponent(j), w = p.weights.getComponent(j);
        if (w) mix.set(bone, (mix.get(bone) || 0) + w);
      }
      const top = [...mix].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 4);
      const total = top.reduce((sum, pair) => sum + pair[1], 0);
      v.bones = new THREE.Vector4(0, 0, 0, 0);
      v.weights = new THREE.Vector4(0, 0, 0, 0);
      top.forEach(([bone, w], i) => { v.bones.setComponent(i, bone); v.weights.setComponent(i, w / total); });
    }
    return v;
  }

  for (const { tri, n, area2 } of triangles) {
    const [x, y, z] = tri;
    if (face) {
      const xy = midpoint(x, y), yz = midpoint(y, z), zx = midpoint(z, x);
      triangle(x, xy, zx); triangle(xy, y, yz); triangle(zx, yz, z); triangle(xy, yz, zx);
      continue;
    }
    // Confine the polished edge to a narrow strip on large rigid facets. A split
    // across two different skin weights would open a crack during animation.
    const rigid = !x.bones || tri.every(v => v.bones.equals(x.bones) && v.weights.equals(x.weights));
    let side = -1, across, length = 0;
    if (metal && rigid && area2 > span * span * 0.00035) {
      for (let k = 0; k < 3; k++) {
        const p = tri[k], q = tri[(k + 1) % 3];
        const adjacent = edges.get(edgeKey(p.joint, q.joint));
        if (adjacent.length !== 2) continue;
        const other = adjacent[0] === n ? adjacent[1] : adjacent[0];
        const dot = n.dot(other), len = p.pos.distanceTo(q.pos);
        if (dot > -0.5 && dot < 0.77 && len > length) {
          side = k; length = len; across = other;
        }
      }
    }
    if (side < 0) { triangle(x, y, z); continue; }
    const p = tri[side], q = tri[(side + 1) % 3], r = tri[(side + 2) % 3];
    const fraction = Math.min(0.16, span * 0.0019 * length / area2);
    const inset = v => ({ ...v, pos: v.pos.clone().lerp(r.pos, fraction), uv: v.uv.clone().lerp(r.uv, fraction) });
    const lip = v => ({ ...v, rim: 255, n: n.clone().lerp(across, 0.44).normalize() });
    const pi = inset(p), qi = inset(q);
    triangle(lip(p), lip(q), qi); triangle(lip(p), qi, pi); triangle(pi, qi, r);
  }
  const result = new THREE.BufferGeometry();
  result.setIndex(indices);
  if (rims.length) result.setAttribute('gearRim', new THREE.Uint8BufferAttribute(rims, 1, true));
  result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  result.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  result.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  if (bones.length) {
    result.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4));
    result.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  }
  result.computeBoundingBox();
  result.computeBoundingSphere();
  result.userData = { ...(result.userData || {}), __muRefined: true };
  return result;
}
