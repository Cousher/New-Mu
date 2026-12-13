import { installGearFinish } from './gearFinish.js';
import { THREE } from '../../vendor/three-engine.js';
import { applySurfaceFinish } from './surfaceFinish.js';
import { resolveItemVisual, RARITIES } from '../data/items.js';
import { createMuEnchantUniforms, injectOpenMuShader, resolveMuChromeProfile, getVisualStyleDUniform } from './muDetailMaps.js';
import { isCustomBackpiece, createClassBackpiece } from './classBackpieces.js';

const slots = { helm: 'Slot_Helm', armor: 'Slot_Armor', pants: 'Slot_Pants', boots: 'Slot_Boots', gloves: 'Slot_Gloves' };

export function itemDisplaySpec(drop, classId) {
  if (drop.kind === 'jewel') {
    if (drop.jewel === 'harmony') return { kind: 'jewel', color: '#34d399' };
    const key = ['bless', 'soul', 'chaos', 'life'].includes(drop.jewel) ? drop.jewel : 'chaos';
    return { kind: 'prop', key: 'drop_' + key };
  }
  if (drop.kind === 'zen') return { kind: 'prop', key: 'drop_zen' };
  const item = drop.item;
  if (!item || drop.kind === 'box' || item.isBox || item.slot === 'box') return { kind: 'prop', key: 'drop_box' };
  const visual = resolveItemVisual(item, classId);
  const common = { color: item.proc?.color || RARITIES[item.rarity]?.color || '#62caff', plus: item.plus, rarity: item.rarity };
  if (visual?.setId && slots[item.slot]) return { ...common, kind: 'set', key: visual.setId, slot: slots[item.slot] };
  const model = visual?.wingKey || visual?.modelKey || item.modelKey;
  if (model) return { ...common, kind: 'item', key: model };
  return { ...common, kind: item.slot, key: item.petId || item.trinketId };
}

// Accessories have no native GLB. Use shared cuts and mounts, with a separate
// enamel color per instance. A pet is represented by its summoning medallion.
const cuts = new Map();
function shape(name, make) {
  if (!cuts.has(name)) cuts.set(name, make());
  return cuts.get(name);
}

function accessory(spec, inner, materials) {
  const color = new THREE.Color(spec.color || '#43baff');
  const gold = new THREE.MeshStandardMaterial({ color: 0xf7bb55, roughness: 0.26, metalness: 0.83, envMapIntensity: 1.3 });
  const gem = new THREE.MeshStandardMaterial({
    color: color.clone().multiplyScalar(0.64), emissive: color, emissiveIntensity: 0.08, metalness: 0.48, roughness: 0.16, flatShading: true
  });
  installGearFinish(gold, 'gold', getVisualStyleDUniform());
  installGearFinish(gem, 'gem', getVisualStyleDUniform());
  materials.push(gold, gem);
  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    inner.add(m);
    return m;
  };
  const ring = shape('band', () => new THREE.LatheGeometry([
    [0.27,-0.05], [0.28,-0.068], [0.35,-0.068], [0.37,-0.048],
    [0.36,-0.032], [0.374,-0.016], [0.374,0.016], [0.36,0.032],
    [0.37,0.048], [0.35,0.068], [0.28,0.068], [0.27,0.05], [0.27,-0.05]
  ].map(([r,h]) => new THREE.Vector2(r,h)), 64).rotateX(Math.PI/2));
  const stone = shape('stone', () => new THREE.LatheGeometry([
    [0,-0.28], [0.29,-0.025], [0.29,0.01], [0.205,0.15], [0.135,0.19], [0,0.19]
  ].map(([r,h]) => new THREE.Vector2(r,h)), 10).rotateX(Math.PI/2));
  if (spec.slot === 'Slot_Gloves') {
    // Gauntlet tokens for the two RF sets whose hands are part of their body mesh.
    const cuff = shape('wrist', () => new THREE.CylinderGeometry(0.13, 0.18, 0.32, 8));
    for (const x of [-0.21, 0.21]) {
      add(cuff, gold, x, 0, 0);
      add(stone, gem, x, 0, 0.145).scale.set(0.28, 0.42, 0.22);
      const trim = add(ring, gold, x, -0.15, 0);
      trim.scale.setScalar(0.55);
      trim.rotation.x = Math.PI / 2;
    }
  } else if (spec.slot === 'Slot_Helm') {
    // Storm Crow is an open-head set. Represent its crest with a circlet.
    add(ring, gold, 0, 0, 0).rotation.x = 1.15;
    add(stone, gem, 0, -0.065, 0.34).scale.set(0.32, 0.58, 0.25);
    for (const sign of [-1, 1]) {
      const tip = add(stone, gold, sign * 0.17, 0.01, 0.27);
      tip.scale.set(0.16, 0.66, 0.17);
      tip.rotation.z = -sign * 0.81;
    }
  } else if (spec.kind === 'ring') {
    add(ring, gold, 0, 0, 0);
    const cut = add(stone, gem, 0, 0.375, 0);
    cut.rotation.x = -Math.PI / 2;
    cut.scale.set(0.62, 0.76, 0.57);
    const mount = add(ring, gold, 0, 0.32, 0);
    mount.scale.set(0.48, 0.61, 0.65);
    mount.rotation.x = Math.PI / 2;
    // Two rows of flush-set stones, rendered together.
    const accents = new THREE.InstancedMesh(stone, gem, 8);
    const seat = new THREE.Object3D();
    for (let j = 0; j < 8; j++) {
      const angle = (j < 4 ? -1 : 1) * (0.64 + (j % 4) * 0.21);
      seat.position.set(Math.sin(angle) * 0.374, Math.cos(angle) * 0.374, 0);
      seat.rotation.set(-Math.PI / 2, 0, -angle, 'ZXY');
      seat.scale.set(0.096, 0.105, 0.088);
      seat.updateMatrix();
      accents.setMatrixAt(j, seat.matrix);
    }
    inner.add(accents);
    inner.rotation.x = 0.53;
  } else if (spec.kind === 'jewel') {
    add(stone, gem, 0, 0, 0).scale.set(1, 1.5, 1);
    add(ring, gold, 0, 0, 0).rotation.x = 1.28;
  } else {
    const pet = spec.kind === 'pet';
    add(ring, gold, 0, 0, 0).scale.y = pet ? 1 : 1.24;
    add(ring, gold, 0, pet ? 0.42 : 0.49, 0).scale.setScalar(0.29);
    if (pet) {
      add(stone, gem, 0, -0.07, 0).scale.set(0.65, 0.54, 0.42);
      for (const x of [-1, 0, 1]) add(stone, gem, x * 0.14, 0.16 - Math.abs(x) * 0.05, 0).scale.set(0.2, 0.28, 0.2);
    } else {
      add(stone, gem, 0, 0, 0).scale.set(1, 1.36, 0.58);
      for (const sign of [-1, 1]) add(stone, gold, sign * 0.3, 0, 0.06).scale.set(0.24, 0.42, 0.23);
    }
  }
}

// Returns null only while the native model is unavailable. Static slot meshes
// use the bind pose and share the exact geometry and textures used by the hero.
export function createItemDisplay(models, spec, size = 1) {
  const { key, kind } = spec;
  const inner = new THREE.Group(), group = new THREE.Group();
  const materials = [];
  let enchant = null;
  let customBackpiece = null;
  if (kind === 'item' && isCustomBackpiece(key)) {
    customBackpiece = createClassBackpiece(key, { plus: spec.plus || 0, rarity: spec.rarity || 'common', forDisplay: true });
    if (customBackpiece) inner.add(customBackpiece.group);
  } else if (kind === 'item' || kind === 'set' || kind === 'prop') {
    const useD = kind === 'prop' && getVisualStyleDUniform().value > 0.5 && models.cache.has(`${key}_d`);
    const resolvedKey = useD ? `${key}_d` : key;
    const asset = kind === 'set' ? models.ensureSet(key) : kind === 'item' ? models.ensureItem(key) : models.cache.get(resolvedKey)?.asset;
    if (!asset) return null;
    asset.scene.updateMatrixWorld(true);
    const root = kind === 'set' ? asset.scene.getObjectByName(spec.slot) : asset.scene;
    const profile = resolveMuChromeProfile(key, '', spec.plus || 0, spec.rarity);
    if (profile.plus >= 7 || profile.flags) enchant = createMuEnchantUniforms(profile);
    root?.traverse(o => {
      if (!o.isMesh || !o.visible) return;
      if (spec.slot === 'Slot_Helm' && ['skin', 'hair'].includes(o.material.userData?.muSurface)) return;
      const clone = m => {
        const c = m.clone();
        if ((enchant || c.userData.cenizaEvolution) && !c.isMeshBasicMaterial && !['skin', 'hair'].includes(c.userData.muSurface)) {
          if (!enchant) enchant = createMuEnchantUniforms(profile);
          injectOpenMuShader(c, enchant);
          applySurfaceFinish(c);
        } else applySurfaceFinish(c);
        materials.push(c);
        return c;
      };
      const mesh = new THREE.Mesh(o.geometry, Array.isArray(o.material) ? o.material.map(clone) : clone(o.material));
      mesh.name = o.name || '';
      mesh.applyMatrix4(o.matrixWorld);
      inner.add(mesh);
    });
    if (key === 'drop_zen' && !useD) inner.rotation.x = 0.96;
    if (key.startsWith('wpn_')) inner.rotation.set(0, 1.31, 0.52, 'ZYX');
    if (key.startsWith('shd_')) inner.rotation.y = -1.35;
    if (key === 'wpn_archangel_bow') inner.rotation.y = 0.15;
    if (key === 'wpn_sacred_glove') inner.rotation.y = -0.7;
    if (key === 'shd_sahamutt_book') inner.rotation.set(0.25, 0.14, 0.25);
    if (key === 'wing_ceniza_viva') inner.rotation.y = Math.PI;
  }
  if (!inner.children.length) accessory(spec, inner, materials);
  const box = new THREE.Box3().setFromObject(inner, true);
  const extent = box.getSize(new THREE.Vector3());
  const scale = size / Math.max(0.00001, extent.x, extent.y, extent.z);
  inner.scale.setScalar(scale);
  inner.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-scale);
  group.add(inner);
  return {
    group,
    setPlus(nextPlus) {
      if (enchant) enchant.uMuPlus.value = Math.max(0, Math.min(15, Number(nextPlus) || 0));
    },
    update(time) {
      if (enchant) enchant.uMuTime.value = time;
      if (customBackpiece) customBackpiece.update(time, false);
    },
    dispose() {
      customBackpiece?.dispose?.();
      for (const obj of inner.children) if (obj.isInstancedMesh) obj.dispose();
      for (const m of materials) m.dispose();
    }
  };
}
