// Deterministic GPU Resource Disposal Helpers for Zone Transitions & Entity Rigs
// Prevents WebGL geometry, material, shader uniform texture, and SkinnedMesh boneTexture leaks across portals.

function disposeMaterialAndOwnedTextures(mat) {
  if (!mat) return;
  if (Array.isArray(mat)) {
    for (const m of mat) disposeMaterialAndOwnedTextures(m);
    return;
  }
  // Dispose explicit zone/material-owned textures (e.g., DataArrayTexture uTileArray or cloned repeat textures)
  if (Array.isArray(mat.userData?.ownedTextures)) {
    for (const tex of mat.userData.ownedTextures) tex?.dispose?.();
    mat.userData.ownedTextures = [];
  }
  if (mat.uniforms?.uTileArray?.value?.dispose) {
    mat.uniforms.uTileArray.value.dispose();
    mat.uniforms.uTileArray.value = null;
  }
  mat.dispose?.();
}

/**
 * Disposes a single Three.js subtree marked as zone-owned (or InstancedMesh buffers)
 * WITHOUT disposing shared global GLB model/texture caches!
 */
export function disposeZoneObjectTree(root) {
  if (!root) return;
  const disposedGeos = new Set();
  const disposedMats = new Set();
  const disposedTexs = new Set();
  const disposedSkels = new Set();

  root.traverse(obj => {
    // 1. Free SkinnedMesh skeleton boneTexture (GPU DataTexture!) if any animated prop lives in zone
    if (obj.isSkinnedMesh && obj.skeleton && !disposedSkels.has(obj.skeleton)) {
      disposedSkels.add(obj.skeleton);
      obj.skeleton.dispose?.();
    }

    // 2. Free explicit owned textures attached directly to mesh userData
    if (Array.isArray(obj.userData?.ownedTextures)) {
      for (const tex of obj.userData.ownedTextures) {
        if (tex && !disposedTexs.has(tex)) {
          disposedTexs.add(tex);
          tex.dispose?.();
        }
      }
      obj.userData.ownedTextures = [];
    }

    // 3. Free InstancedMesh GPU instanceMatrix & instanceColor buffers (never touches shared geometry!)
    if (obj.isInstancedMesh) {
      obj.dispose?.();
    }

    // 4. Only dispose geometry & material when explicitly zone-owned (preserves shared cached GLBs!)
    if (obj.userData?.zoneOwned) {
      if (obj.geometry && !obj.userData.sharedGeo && !disposedGeos.has(obj.geometry)) {
        disposedGeos.add(obj.geometry);
        obj.geometry.dispose?.();
      }
      if (obj.material && !obj.userData.sharedMat) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m && !disposedMats.has(m)) {
            disposedMats.add(m);
            disposeMaterialAndOwnedTextures(m);
          }
        }
      }
    }
  });
}

/**
 * Disposes a character / mob / NPC / remote player rig completely:
 * - Calls custom rig.dispose() (wings/weapon/aura sprites & trails)
 * - Frees ALL SkinnedMesh skeleton.boneTexture GPU DataTextures!
 * - Frees rig-owned cloned materials & procedural helper geometries (e.g. goldenHalo), preserving cached GLB meshes & textures!
 */
export function disposeEntityRig(rig) {
  if (!rig) return;
  try { rig.dispose?.(); } catch {}
  if (rig.goldenHalo) {
    rig.goldenHalo.geometry?.dispose?.();
    rig.goldenHalo.material?.dispose?.();
    rig.goldenHalo = null;
  }
  if (!rig.group) return;

  const disposedSkels = new Set();
  const disposedMats = new Set();
  const disposedGeos = new Set();

  rig.group.traverse(obj => {
    if (obj.isSkinnedMesh && obj.skeleton && !disposedSkels.has(obj.skeleton)) {
      disposedSkels.add(obj.skeleton);
      obj.skeleton.dispose?.();
    }
    if (obj.userData?.rigOwnedGeo && obj.geometry && !disposedGeos.has(obj.geometry)) {
      disposedGeos.add(obj.geometry);
      obj.geometry.dispose?.();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && m.userData?.rigOwnedMat && !disposedMats.has(m)) {
          disposedMats.add(m);
          disposeMaterialAndOwnedTextures(m);
        }
      }
    }
  });
}

/**
 * Marks every mesh/sprite/points inside a container as zoneOwned so disposeZoneObjectTree frees them cleanly.
 */
export function markSubtreeZoneOwned(root, { sharedGeo = false, sharedMat = false } = {}) {
  if (!root) return root;
  root.traverse(obj => {
    if (obj.isMesh || obj.isSprite || obj.isPoints || obj.isLine) {
      obj.userData.zoneOwned = true;
      if (sharedGeo) obj.userData.sharedGeo = true;
      if (sharedMat) obj.userData.sharedMat = true;
    }
  });
  return root;
}
