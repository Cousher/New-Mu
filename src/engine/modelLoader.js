import { dragonController } from './dragonLod.js';
// Production GLTF/GLB Asset Container for Authentic MU Online Season 6 Models
// Features:
// - URL deduplication & per-zone lazy preloading
// - On-demand lazy loader for 33 modular MU Armor Sets (sets/*.glb) & 55 Weapons/Shields/Wings (items/*.glb)
// - Shared 60-bone Player.bmd Modular Hero Builder (live armor/weapon/shield/wing swapping + per-slot +7..+15 glow)
// - Full 44-action Player.bmd Animation State Machine (Wings Hover/Fly, SafeZone Walk, Combat Run, Weapon Stances, Class Skills, Hit, Die)
// - Full MU MonsterActionType State Machine (Idle/Idle2, Fixed Walk, Attack/Attack2/Attack3, Hit, Die)
import { THREE, GLTFLoader, SkeletonUtils } from '../../vendor/three-engine.js';
import { refineMuMesh } from './modelGeometry.js';
import { applySurfaceFinish } from './surfaceFinish.js';
import { applyHeroFace } from './heroFaces.js';
import { isCustomBackpiece, createClassBackpiece } from './classBackpieces.js';
import { getSharedGeos, makeWingPair } from './characterRig.js';
import {
  applyMuDetailToMaterial,
  createMuEnchantUniforms,
  injectOpenMuShader,
  resolveMuChromeProfile,
  MU_FX_GOLDEN_MOB
} from './muDetailMaps.js';
import { createWingFx, createWeaponFx, createArmorAuraFx } from './muEffects.js';
import { normalizeSetGlbId, normalizeItemGlbKey } from '../data/items.js';

let _contactShadowGeo = null;
let _contactShadowMat = null;
function getContactShadow() {
  if (!_contactShadowGeo) {
    _contactShadowGeo = new THREE.CircleGeometry(1.0, 24);
    _contactShadowGeo.rotateX(-Math.PI / 2);
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0.0, 'rgba(0,0,0,0.52)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.24)');
    g.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    _contactShadowMat = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(c),
      transparent: true,
      depthWrite: false
    });
  }
  return new THREE.Mesh(_contactShadowGeo, _contactShadowMat);
}

const CLASS_HEIGHTS = {
  dk: 2.02,
  dw: 1.98,
  fe: 1.90,
  mg: 2.04,
  dl: 2.08,
  sum: 1.90,
  rf: 2.12
};

export function isBowWeaponKey(itemKey = '') {
  return /(?:bow|cbow)/i.test(String(itemKey || ''));
}

export function isCrossbowWeaponKey(itemKey = '') {
  return /(?:crossbow|cbow|archangel_bow)/i.test(String(itemKey || ''));
}

// Namespace all child bone/node names on mounted weapons/wings/shields so Three.js PropertyBinding.findNode
// on player_skeleton's AnimationMixer can NEVER hijack colliding MU bone names (Bone01..Bone08, Mesh01..Mesh04)!
export function isolateMountedItemBones(root, clip, prefix) {
  const renameMap = new Map();
  root.traverse(o => {
    if (o === root || !o.name || o.name === 'MU_Root') return;
    const oldName = o.name;
    const oldSan = THREE.PropertyBinding.sanitizeNodeName(oldName);
    const nextName = `${prefix}${oldName}`;
    o.name = nextName;
    renameMap.set(oldName, nextName);
    renameMap.set(oldSan, THREE.PropertyBinding.sanitizeNodeName(nextName));
  });
  if (!clip) return null;
  const clonedClip = clip.clone();
  for (const tr of clonedClip.tracks) {
    const dot = tr.name.lastIndexOf('.');
    if (dot <= 0) continue;
    const nodePart = tr.name.slice(0, dot);
    const propPart = tr.name.slice(dot);
    const mapped = renameMap.get(nodePart);
    if (mapped) tr.name = mapped + propPart;
  }
  return clonedClip;
}

const BOW_SHOT_CLIPS = new Set([
  'AttackBow', 'AttackFlyBow', 'SkillMultiShot', 'FenrirAttackBow', 'RideAttackBow'
]);

const LOOPING_PLAYER_CLIPS = new Set([
  'IdleMale', 'IdleFemale', 'IdleSum', 'IdleSword', 'Idle2H', 'IdleBow', 'IdleWand',
  'IdleFly', 'IdleFlyBow',
  'WalkMale', 'WalkFemale', 'WalkSword', 'Walk2H', 'WalkBow',
  'Run', 'RunSword', 'Run2H', 'RunBow', 'RunWand',
  'Fly', 'FlyBow',
  'FenrirStand', 'FenrirStand2H', 'FenrirStandRight', 'FenrirStandLeft',
  'FenrirWalk', 'FenrirWalk2H', 'FenrirWalkRight', 'FenrirWalkLeft',
  'FenrirRun', 'FenrirRun2H', 'FenrirRunRight', 'FenrirRunLeft',
  'FenrirRunElf', 'FenrirRunElfLeft',
  'RageFenrirStand', 'RageFenrirWalk', 'RageFenrirRun',
  'RideStand', 'RideStandWeapon', 'RideRun', 'RideRunWeapon',
  'HorseStand', 'HorseRun'
]);

export class ModelLibrary {
  constructor(maxAnisotropy = 8) {
    this.loader = new GLTFLoader();
    this.maxAnisotropy = maxAnisotropy;
    this.manifest = {};
    this.manifestReady = false;
    this.urlCache = new Map();     // resolvedUrl -> { scene, animations, baseHeight, minY, centerX, centerZ, size }
    this.urlInFlight = new Map();  // resolvedUrl -> Promise
    this.cache = new Map();        // manifestKey -> { url, cfg, asset }
    this.setCache = new Map();     // setId -> asset
    this.itemCache = new Map();    // itemKey -> asset
    this.setInFlight = new Set();  // setId
    this.itemInFlight = new Set(); // itemKey
    this.failedSets = new Set();   // setId that 404'd / failed so rigs settle cleanly instead of freezing
    this.failedItems = new Set();  // itemKey that 404'd / failed
    this.keyInFlight = new Set();  // manifestKey
    this.pendingKeys = new Set();  // manifestKey requested before manifest loaded
    this.loadedZones = new Set();
    this.pendingZones = new Set(['core', 'lorencia']);
    this.onModelReady = null;
    this.basePath = (location.pathname.endsWith('/')
      ? location.pathname
      : location.pathname.replace(/\/[^/]*$/, '/')).replace(/\/dist\/$/, '/');
    this.loadManifest();
  }

  resolveUrl(url) {
    if (/^(https?:|blob:|data:|\/)/i.test(url)) return url;
    return `${this.basePath}${url}`;
  }

  async loadManifest() {
    try {
      const res = await fetch(`${this.basePath}assets/models/manifest.json`, { cache: 'no-cache' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.models && typeof data.models === 'object') {
        this.manifest = data.models;
        this.manifestReady = true;
        for (const z of this.pendingZones) this.ensureZone(z);
        for (const k of this.pendingKeys) this.ensureModel(k);
        this.pendingKeys.clear();
      }
    } catch {
      // Optional manifest — procedural rigs cover offline fallback seamlessly
    }
  }

  ensureModel(key) {
    if (!key || this.cache.has(key) || this.keyInFlight.has(key)) return;
    if (!this.manifestReady) {
      this.pendingKeys.add(key);
      return;
    }
    const cfg = this.manifest[key];
    if (cfg && cfg.url) {
      this.keyInFlight.add(key);
      this.preload(key, cfg);
    }
  }

  ensureZone(zoneId) {
    this.pendingZones.add(zoneId);
    if (!this.manifestReady || this.loadedZones.has(zoneId)) return;
    this.loadedZones.add(zoneId);
    for (const [key, cfg] of Object.entries(this.manifest)) {
      if (cfg && cfg.url && (!cfg.zone || cfg.zone === zoneId)) {
        this.keyInFlight.add(key);
        this.preload(key, cfg);
      }
    }
  }

  loadAssetUrl(rawUrl) {
    const url = this.resolveUrl(rawUrl);
    if (this.urlCache.has(url)) return Promise.resolve(this.urlCache.get(url));
    if (this.urlInFlight.has(url)) return this.urlInFlight.get(url);

    const p = new Promise(resolve => {
      this.loader.load(
        url,
        gltf => {
          const root = gltf.scene;
          root.traverse(obj => {
            if (obj.isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
              if (obj.material) {
                const fixMat = m => {
                  const name = (m.name || '').toLowerCase();
                  if (m.map) {
                    m.map.anisotropy = this.maxAnisotropy;
                    m.map.needsUpdate = true;
                  }
                  // Hide untextured MU effect helper quads (e.g. Selupan blast2_r or Shield flareRed without Effect/ texture)
                  if (/^(blast\d*_r|flarered)\./i.test(name) && !m.map) {
                    obj.visible = false;
                    return m;
                  }
                  // Authentic MU Season 6 RENDER_BRIGHT black-keyed additive overlays ONLY!
                  // (Solid weapon/armor/hair textures like sword44_R.jpg, hair_R.jpg, kundunStic_R.jpg stay SOLID PBR + OpenMU Metal/Chrome!)
                  const isTrueMuAdditive = m.map && (
                    /^(ndw_r|neww_r|ju01_r|lpwing|serufanhair_r|fire_0[23]|gra|streetlight_brightness|elfin_wing|newingel|elfwing3d_r|lightningblast|mmsss_r)\./i.test(name) ||
                    (/^(wd_r|wdn_r)\./i.test(name) && rawUrl.includes('shd_elemental'))
                  );
                  if (isTrueMuAdditive) {
                    obj.castShadow = false;
                    obj.receiveShadow = false;
                    return new THREE.MeshBasicMaterial({
                      name: m.name,
                      map: m.map,
                      color: 0xffffff,
                      blending: THREE.AdditiveBlending,
                      transparent: true,
                      opacity: 0.92,
                      depthWrite: false,
                      side: THREE.DoubleSide,
                      toneMapped: false
                    });
                  }
                  // Run OpenMU PBR Micro-Detail Derivation (upscaled crisp diffuse + Sobel Normal + Roughness/Metalness + anti-plastic calibration!)
                  return applyMuDetailToMaterial(m, rawUrl, this.maxAnisotropy);
                };
                obj.material = Array.isArray(obj.material) ? obj.material.map(fixMat) : fixMat(obj.material);
                // Refine all game-owned GLBs once per cached asset (Líneas III, IV & V: sets, items, drops, 20 NPCs, 33 mobs, 9 bosses).
                // Explicitly exclude player_skeleton.glb so its 60 bones & 44 clips stay byte-for-byte untouched!
                const isPlayerSkel = /player_skeleton\.glb/i.test(rawUrl);
                if (!obj.geometry.userData.dragonStrips && !obj.geometry.userData.dragonQuarters && !isPlayerSkel && /\/mu\/(sets\/|items\/|item_|drop_|npc_|mob_|boss_|dk_|dw_|fe_|mg_|prop_)/.test(rawUrl)) {
                  const matsArr = Array.isArray(obj.material) ? obj.material : [obj.material];
                  const surf = matsArr[0]?.userData?.muSurface;
                  if (surf) {
                    const head = obj.name.startsWith('Slot_Helm') || obj.parent?.name === 'Slot_Helm';
                    const gear = matsArr.some(m => m.userData?.gearProfile);
                    obj.geometry = refineMuMesh(obj.geometry, surf, head, gear);
                    if (obj.geometry.attributes.gearRim) {
                      for (const m of matsArr) m.userData.gearRim = true;
                    }
                  }
                }
              }
            }
          });
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const asset = {
            scene: root,
            animations: gltf.animations || [],
            baseHeight: Math.max(0.05, size.y),
            minY: box.min.y,
            centerX: center.x,
            centerZ: center.z,
            size
          };
          this.urlCache.set(url, asset);
          this.urlInFlight.delete(url);
          resolve(asset);
        },
        undefined,
        () => {
          this.urlInFlight.delete(url);
          resolve(null);
        }
      );
    });
    this.urlInFlight.set(url, p);
    return p;
  }

  preload(key, cfg) {
    if (this.cache.has(key)) return;
    this.loadAssetUrl(cfg.url).then(asset => {
      if (!asset) return;
      this.cache.set(key, { url: cfg.url, cfg, asset });
      this.onModelReady?.(key);
    });
  }

  // On-demand lazy loader for modular MU Armor Sets (sets/<setId>.glb)
  hasSet(setId) {
    const id = normalizeSetGlbId(setId);
    return !!(id && this.setCache.has(id));
  }

  isSetSettled(setId) {
    const id = normalizeSetGlbId(setId);
    return !id || this.setCache.has(id) || this.failedSets.has(id);
  }

  ensureSet(setId) {
    const id = normalizeSetGlbId(setId);
    if (!id || this.failedSets.has(id)) return null;
    if (this.setCache.has(id)) return this.setCache.get(id);
    const rawUrl = `assets/models/mu/sets/${id}.glb`;
    const resolved = this.resolveUrl(rawUrl);
    if (this.urlCache.has(resolved)) {
      const asset = this.urlCache.get(resolved);
      this.setCache.set(id, asset);
      return asset;
    }
    if (!this.setInFlight.has(id)) {
      this.setInFlight.add(id);
      this.loadAssetUrl(rawUrl).then(asset => {
        this.setInFlight.delete(id);
        if (!asset) {
          this.failedSets.add(id);
          this.onModelReady?.(`set_fail:${id}`);
          return;
        }
        this.setCache.set(id, asset);
        this.onModelReady?.(`set:${id}`);
      });
    }
    return null;
  }

  // On-demand lazy loader for authentic MU Weapons, Shields & Wings (items/<itemKey>.glb)
  hasItem(itemKey) {
    const key = normalizeItemGlbKey(itemKey);
    return !!(key && (isCustomBackpiece(key) || this.itemCache.has(key)));
  }

  isItemSettled(itemKey) {
    const key = normalizeItemGlbKey(itemKey);
    return !key || isCustomBackpiece(key) || this.itemCache.has(key) || this.failedItems.has(key);
  }

  ensureItem(itemKey) {
    const key = normalizeItemGlbKey(itemKey);
    if (!key || this.failedItems.has(key)) return null;
    if (isCustomBackpiece(key)) return { isCustomBackpiece: true, key };
    if (this.itemCache.has(key)) return this.itemCache.get(key);
    const rawUrl = `assets/models/mu/items/${key}.glb`;
    const resolved = this.resolveUrl(rawUrl);
    if (this.urlCache.has(resolved)) {
      const asset = this.urlCache.get(resolved);
      this.itemCache.set(key, asset);
      return asset;
    }
    if (!this.itemInFlight.has(key)) {
      this.itemInFlight.add(key);
      this.loadAssetUrl(rawUrl).then(asset => {
        this.itemInFlight.delete(key);
        if (!asset) {
          this.failedItems.add(key);
          this.onModelReady?.(`item_fail:${key}`);
          return;
        }
        this.itemCache.set(key, asset);
        this.onModelReady?.(`item:${key}`);
      });
    }
    return null;
  }

  async loadFromFile(key, file, height = 2.2, yawOffset = 0) {
    const url = URL.createObjectURL(file);
    try {
      const asset = await this.loadAssetUrl(url);
      if (!asset) throw new Error('Invalid GLB');
      this.cache.set(key, { url, cfg: { url, height, yawOffset }, asset });
      this.onModelReady?.(key);
      return true;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  has(key) {
    return this.cache.has(key);
  }

  // Internal shared prop builder (works for both manifest props and items/*.glb!)
  _instantiateAssetProp(asset, desiredH, opts = {}) {
    const wrapper = new THREE.Group();
    const maxDim = opts.fitMaxDim
      ? Math.max(asset.size.x, asset.size.y, asset.size.z, 0.05)
      : asset.baseHeight;
    const s = desiredH / maxDim;

    if (opts.staticMesh) {
      const cloned = new THREE.Group();
      asset.scene.updateMatrixWorld(true);
      asset.scene.traverse(obj => {
        if (obj.isMesh && obj.visible) {
          const m = new THREE.Mesh(obj.geometry, obj.material);
          for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
            if (mat.userData.gearProfile) applySurfaceFinish(mat);
          }
          m.applyMatrix4(obj.matrixWorld);
          m.castShadow = opts.castShadow !== false;
          m.receiveShadow = opts.receiveShadow !== false;
          cloned.add(m);
        }
      });
      cloned.scale.setScalar(s);
      if (opts.centerOrigin) {
        cloned.position.set(-asset.centerX * s, -(asset.minY + asset.baseHeight * 0.5) * s, -asset.centerZ * s);
      } else {
        cloned.position.set(-asset.centerX * s, -asset.minY * s, -asset.centerZ * s);
      }
      wrapper.add(cloned);
      return { group: wrapper, inner: cloned, materials: [], mixer: null };
    }

    const cloned = SkeletonUtils.clone(asset.scene);
    cloned.scale.setScalar(s);
    if (opts.centerOrigin) {
      cloned.position.set(-asset.centerX * s, -(asset.minY + asset.baseHeight * 0.5) * s, -asset.centerZ * s);
    } else {
      cloned.position.set(-asset.centerX * s, -asset.minY * s, -asset.centerZ * s);
    }

    const materials = [];
    cloned.traverse(obj => {
      if (obj.isMesh && obj.visible) {
        obj.castShadow = opts.castShadow !== false;
        obj.receiveShadow = opts.receiveShadow !== false;
        if (obj.material) {
          const cloneOne = m => {
            const c = m.clone();
            c.userData = { ...(c.userData || {}), rigOwnedMat: true };
            if (opts.envMapIntensity !== undefined && 'envMapIntensity' in c) c.envMapIntensity = opts.envMapIntensity;
            if (opts.roughness !== undefined && 'roughness' in c) c.roughness = opts.roughness;
            if (opts.metalness !== undefined && 'metalness' in c) c.metalness = opts.metalness;
            if (c.userData.gearProfile) applySurfaceFinish(c);
            materials.push(c);
            return c;
          };
          obj.material = Array.isArray(obj.material) ? obj.material.map(cloneOne) : cloneOne(obj.material);
        }
      }
    });

    wrapper.add(cloned);
    let mixer = null;
    if (asset.animations.length > 0 && opts.animate !== false) {
      mixer = new THREE.AnimationMixer(cloned);
      const act = mixer.clipAction(asset.animations[0]);
      act.timeScale = opts.animSpeed || 0.75;
      act.play();
    }
    return {
      group: wrapper,
      inner: cloned,
      materials,
      mixer,
      dispose() {
        for (const m of materials) m?.dispose?.();
        cloned.traverse(obj => { if (obj.isSkinnedMesh && obj.skeleton) obj.skeleton.dispose?.(); });
      }
    };
  }

  // Instantiate a static or animated World Prop GLB from manifest
  instantiateProp(key, targetHeight = null, opts = {}) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    return this._instantiateAssetProp(entry.asset, targetHeight || entry.cfg.height || 1.0, opts);
  }

  // Instantiate a modular Weapon / Shield / Wing GLB from items/*.glb (used for 1st-Person Viewmodel!)
  instantiateItemProp(itemKey, targetHeight = 1.0, opts = {}) {
    const asset = this.ensureItem(itemKey);
    if (!asset || asset.isCustomBackpiece) return null;
    const resolvedOpts = (opts.animate === undefined && isBowWeaponKey(itemKey))
      ? { ...opts, animate: false }
      : opts;
    return this._instantiateAssetProp(asset, targetHeight, resolvedOpts);
  }

  // =========================================================================
  // MODULAR SHARED-SKELETON MU ONLINE HERO BUILDER (Live Armor/Weapon/Wings!)
  // =========================================================================
  instantiateModularHero(visuals, targetScale = 1.0, opts = {}) {
    const skelEntry = this.cache.get('player_skeleton');
    if (!skelEntry) return null;

    const classId = visuals.classId || 'dk';
    const baseSetId = visuals.baseSet || `base_${classId}`;

    // Trigger on-demand lazy downloads for all referenced sets & items
    const baseAsset   = this.ensureSet(baseSetId);
    const helmAsset   = this.ensureSet(visuals.helmSet || baseSetId);
    const armorAsset  = this.ensureSet(visuals.armorSet || baseSetId);
    const pantsAsset  = this.ensureSet(visuals.pantsSet || baseSetId);
    const glovesAsset = this.ensureSet(visuals.glovesSet || baseSetId);
    const bootsAsset  = this.ensureSet(visuals.bootsSet || baseSetId);
    const weaponAsset = visuals.weaponKey ? this.ensureItem(visuals.weaponKey) : null;
    const offAsset    = visuals.offhandKey ? this.ensureItem(visuals.offhandKey) : null;
    const wingAsset   = visuals.wingKey ? this.ensureItem(visuals.wingKey) : null;
    const mountAsset  = visuals.mountKey ? this.ensureItem(visuals.mountKey) : null;
    const mountFamily = visuals.mountFamily || (!visuals.mountKey ? null
      : visuals.mountKey.startsWith('mount_fenrir_') ? 'fenrir'
      : visuals.mountKey === 'mount_dark_horse' ? 'horse'
      : 'ride');
    const hasMount = !!(mountAsset && mountFamily);

    // Wait for base body asset first so unequipped slots never fall back to another armor set!
    if (!baseAsset && !this.isSetSettled(baseSetId)) return null;
    if (!baseAsset && !armorAsset && !helmAsset) return null;

    const wrapper = new THREE.Group();
    const skelClone = SkeletonUtils.clone(skelEntry.asset.scene);

    let anchorMesh = null;
    skelClone.traverse(o => {
      if (o.isSkinnedMesh && o.skeleton && !anchorMesh) anchorMesh = o;
    });
    if (!anchorMesh) return null;

    const heroSkeleton = anchorMesh.skeleton;
    const muRoot = anchorMesh.parent || skelClone;
    anchorMesh.visible = false;
    anchorMesh.frustumCulled = false;

    const desiredH = (CLASS_HEIGHTS[classId] || 2.16) * targetScale;
    const s = desiredH / 1.92;
    const riderYOffset = !hasMount ? 0.006 * s
      : visuals.mountKey === 'mount_dinorant' ? 0.44 * s
      : visuals.mountKey === 'mount_uniria' ? 0.24 * s
      : 0.006 * s;
    skelClone.scale.setScalar(s);
    skelClone.position.set(0, riderYOffset, 0);
    wrapper.add(skelClone);

    // Grounded soft Ambient Occlusion contact shadow (shrinks while flying, expands under mounts!)
    const aoShadow = getContactShadow();
    const aoBaseR = Math.max(0.80, desiredH * 0.42);
    aoShadow.scale.setScalar(hasMount ? aoBaseR * 1.48 : aoBaseR);
    aoShadow.position.y = 0.03;
    wrapper.add(aoShadow);

    const clonedMats = [];
    const gearLod = dragonController();
    const shadowMeshes = [];
    const enchantUniforms = [];
    const subMixers = [];
    let bowAnim = null;
    const weaponFxList = [];
    let wingFx = null;

    // Instantiate Official MU Ridden Mount (Fenrir Red/Black/Blue/Gold, Dark Horse, Uniria, Dinorant)
    // Shares exact origin & facing with Player.bmd so rider's saddle animations stay 1:1 synchronized!
    let mountClone = null;
    let mountMixer = null;
    const mountActions = {};
    if (hasMount) {
      mountClone = SkeletonUtils.clone(mountAsset.scene);
      const mountScale = (mountFamily === 'horse' || visuals.mountKey === 'mount_uniria'
        ? 1.0
        : visuals.mountKey === 'mount_dinorant' ? 0.92 : 0.90) * s;
      const mountYOffset = visuals.mountKey === 'mount_dinorant' ? 0.32 * s : 0.006 * s;
      mountClone.scale.setScalar(mountScale);
      mountClone.position.set(0, mountYOffset, 0);
      mountClone.traverse(obj => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
          shadowMeshes.push(obj);
          if (obj.material) {
            const cloneOne = m => {
              const c = m.clone();
              c.userData = { ...(c.userData || {}), rigOwnedMat: true };
              applySurfaceFinish(c);
              clonedMats.push(c);
              return c;
            };
            obj.material = Array.isArray(obj.material) ? obj.material.map(cloneOne) : cloneOne(obj.material);
          }
        }
      });
      wrapper.add(mountClone);
      if (mountAsset.animations && mountAsset.animations.length > 0) {
        mountMixer = new THREE.AnimationMixer(mountClone);
        for (const clip of mountAsset.animations) {
          const act = mountMixer.clipAction(clip);
          if (clip.name === 'Stand' || clip.name === 'Walk' || clip.name === 'Run') {
            act.setLoop(THREE.LoopRepeat, Infinity);
          } else {
            act.setLoop(THREE.LoopOnce, 1);
            act.clampWhenFinished = false;
          }
          mountActions[clip.name] = act;
        }
      }
    }

    const makeSlotShader = (itemKey, setId, plus, rarity = 'common') => {
      const prof = resolveMuChromeProfile(itemKey, setId, plus, rarity);
      if (prof.plus < 7 && prof.flags === 0) return null;
      const uni = createMuEnchantUniforms({
        plus: prof.plus,
        flags: prof.flags,
        chromeColor: prof.chromeColor,
        chrome2Color: prof.chrome2Color
      });
      enchantUniforms.push(uni);
      return uni;
    };

    const collectSlotSkinnedMeshes = (asset, slotName) => {
      if (!asset || !asset.scene) return [];
      const slotNode = asset.scene.getObjectByName(slotName);
      if (!slotNode) return [];
      const found = [];
      if (slotNode.isSkinnedMesh) found.push(slotNode);
      else slotNode.traverse(c => { if (c.isSkinnedMesh) found.push(c); });
      return found;
    };

    // Support full-body 60-bone Louis Custom Skins (Slot_FullBody) without clipping default body slots!
    const fullBodyMeshes = collectSlotSkinnedMeshes(armorAsset, 'Slot_FullBody');
    const fallbackAsset = baseAsset;
    const slotConfigs = fullBodyMeshes.length
      ? [['Slot_FullBody', armorAsset, visuals.armorSet || baseSetId, visuals.armorPlus || 0, visuals.armorRarity || 'common']]
      : [
          ['Slot_Helm',   helmAsset,   visuals.helmSet   || baseSetId, visuals.helmPlus   || 0, visuals.helmRarity   || 'common'],
          ['Slot_Armor',  armorAsset,  visuals.armorSet  || baseSetId, visuals.armorPlus  || 0, visuals.armorRarity  || 'common'],
          ['Slot_Pants',  pantsAsset,  visuals.pantsSet  || baseSetId, visuals.pantsPlus  || 0, visuals.pantsRarity  || 'common'],
          ['Slot_Gloves', glovesAsset, visuals.glovesSet || baseSetId, visuals.glovesPlus || 0, visuals.glovesRarity || 'common'],
          ['Slot_Boots',  bootsAsset,  visuals.bootsSet  || baseSetId, visuals.bootsPlus  || 0, visuals.bootsRarity  || 'common']
        ];

    for (const [slotName, primaryAsset, setId, plus, rarity] of slotConfigs) {
      let srcMeshes = slotName === 'Slot_FullBody' ? fullBodyMeshes : collectSlotSkinnedMeshes(primaryAsset, slotName);
      // These three elven GLBs contain only a circlet, without a face.
      // Keep the base head on the rig. The item viewer still shows the circlet alone.
      if (classId === 'fe' && slotName === 'Slot_Helm' && srcMeshes.length &&
          ['set_vine', 'set_silk', 'set_wind'].includes(setId) && primaryAsset !== baseAsset) {
        srcMeshes = [...collectSlotSkinnedMeshes(baseAsset, slotName), ...srcMeshes];
      }
      let usedBaseFallback = setId === baseSetId;
      // Authentic MU fallback: MG Storm Crow has no Helm -> shows Class04 spiky hair; RF Sacred Fire has no Gloves -> shows base arms!
      if (!srcMeshes.length && slotName !== 'Slot_FullBody') {
        srcMeshes = collectSlotSkinnedMeshes(fallbackAsset, slotName);
        usedBaseFallback = true;
      }
      if (!srcMeshes.length) continue;

      const slotEnch = (usedBaseFallback || slotName === 'Slot_FullBody') ? null : makeSlotShader('', setId, plus, rarity);
      for (const src of srcMeshes) {
        const cloneMat = m => {
          const c = m.clone();
          c.userData = { ...(c.userData || {}), rigOwnedMat: true };
          // Never put metallic +7..+15 chrome wash on organic skin/hair surfaces!
          if (slotName === 'Slot_Helm' && c.userData.muSurface === 'skin') {
            applyHeroFace(c, classId, this.basePath);
          } else if ((slotEnch || c.userData.cenizaEvolution) && !c.isMeshBasicMaterial && !['skin', 'hair'].includes(c.userData.muSurface)) {
            const uni = slotEnch || (() => {
              const u = createMuEnchantUniforms({ plus, flags: 64 });
              enchantUniforms.push(u);
              return u;
            })();
            injectOpenMuShader(c, uni);
            applySurfaceFinish(c);
          } else applySurfaceFinish(c);
          clonedMats.push(c);
          return c;
        };
        const mat = Array.isArray(src.material) ? src.material.map(cloneMat) : cloneMat(src.material);
        const sm = new THREE.SkinnedMesh(src.geometry, mat);
        sm.name = `${slotName}_bound`;
        sm.castShadow = true;
        sm.receiveShadow = true;
        sm.frustumCulled = false;
        muRoot.add(sm);
        sm.bind(heroSkeleton, anchorMesh.bindMatrix);
        gearLod.bind(sm);
        shadowMeshes.push(sm);
      }
    }

    // Locate authentic MU hand & wing attachment bones inside the live 60-bone hierarchy
    let rightHandBone = null; // knife_gdf (Bone 33)
    let leftHandBone  = null; // hand_bofdgne01 (Bone 42)
    let wingBone      = null; // Bone05 (Bone 47)
    skelClone.traverse(o => {
      if (o.name === 'knife_gdf') rightHandBone = o;
      else if (o.name === 'hand_bofdgne01') leftHandBone = o;
      else if (o.name === 'Bone05') wingBone = o;
    });

    let mountItemSeq = 0;
    const mountBoneItem = (targetBone, asset, { itemKey = '', plus = 0, rarity = 'common', isWing = false, isOffhand = false, isBow = false, animSpeed = 1.0 } = {}) => {
      if (!targetBone || !asset) return null;
      const cloned = SkeletonUtils.clone(asset.scene);
      // Bone is already inside hero's MU_Root (RotX(-90°) + scale 0.01), so reset item's MU_Root to pure MU Z-up cm space!
      const itemMuRoot = cloned.getObjectByName('MU_Root');
      if (itemMuRoot) {
        itemMuRoot.position.set(0, 0, 0);
        itemMuRoot.rotation.set(0, 0, 0);
        itemMuRoot.scale.set(1, 1, 1);
      }
      // Prevent player_skeleton tracks (Bone01..Bone08, Mesh01..Mesh04) from hijacking mounted item bones!
      const rawClip = asset.animations && asset.animations.length > 0 ? asset.animations[0] : null;
      const isolatedClip = isolateMountedItemBones(cloned, rawClip, `__itm${mountItemSeq++}_`);
      const itemEnch = makeSlotShader(itemKey, '', plus, rarity);
      cloned.traverse(obj => {
        if (obj.isMesh && obj.visible) {
          obj.castShadow = !isWing;
          obj.receiveShadow = !isWing;
          obj.frustumCulled = false;
          if (!isWing) { gearLod.bind(obj); shadowMeshes.push(obj); }
          if (obj.material) {
            const cloneOne = m => {
              const c = m.clone();
              c.userData = { ...(c.userData || {}), rigOwnedMat: true };
              if ((itemEnch || c.userData.cenizaEvolution) && !c.isMeshBasicMaterial) {
                const uni = itemEnch || (() => {
                  const u = createMuEnchantUniforms({ plus, flags: 64 });
                  enchantUniforms.push(u);
                  return u;
                })();
                injectOpenMuShader(c, uni);
              } else applySurfaceFinish(c);
              clonedMats.push(c);
              return c;
            };
            obj.material = Array.isArray(obj.material) ? obj.material.map(cloneOne) : cloneOne(obj.material);
          }
        }
      });
      targetBone.add(cloned);
      const isBowShotClip = !isWing && (isBow || isBowWeaponKey(itemKey));
      if (isolatedClip) {
        const smx = new THREE.AnimationMixer(cloned);
        const act = smx.clipAction(isolatedClip);
        if (isBowShotClip) {
          // Authentic MU Online: bow/crossbow embedded clip is the bowstring draw & release cycle.
          // Keep it strictly at rest (t = 0) while idle/walking/flying and fire one-shot only on bow attacks!
          act.setLoop(THREE.LoopOnce, 1);
          act.clampWhenFinished = false;
          act.stop();
          smx.setTime(0);
          bowAnim = { mixer: smx, action: act, playing: false };
        } else {
          act.timeScale = animSpeed;
          act.play();
          subMixers.push(smx);
        }
      }
      if (isWing && itemKey) {
        wingFx = createWingFx(cloned, wrapper, itemKey, plus);
      } else if (!isWing && itemKey) {
        const wfx = createWeaponFx(cloned, wrapper, itemKey, plus, isOffhand);
        if (wfx) weaponFxList.push(wfx);
      }
      return cloned;
    };

    // Mount Weapon onto authentic MU hand bone:
    //   - Bows go in Left Hand (hand_bofdgne01)
    //   - Crossbows, Swords, Staffs, Scepters & Claws go in Right Hand (knife_gdf)
    const isBowEquipped = visuals.weaponKind === 'bow';
    const isCrossbowEquipped = isBowEquipped && isCrossbowWeaponKey(visuals.weaponKey);
    if (weaponAsset) {
      mountBoneItem((isBowEquipped && !isCrossbowEquipped) ? leftHandBone : rightHandBone, weaponAsset, {
        itemKey: visuals.weaponKey || '',
        plus: visuals.weaponPlus || 0,
        rarity: visuals.weaponRarity || 'common',
        isOffhand: false,
        isBow: isBowEquipped
      });
    }
    // Mount Offhand Shield / Book / Offhand Claw onto Left Hand (unless Bow/Crossbow occupies bow slot!)
    if (offAsset && !isBowEquipped) {
      mountBoneItem(leftHandBone, offAsset, {
        itemKey: visuals.offhandKey || '',
        plus: visuals.offhandPlus || 0,
        rarity: visuals.offhandRarity || 'common',
        isOffhand: true
      });
    }

    // Mount Authentic Animated MU Wings or Class Capes directly onto Bone05 (Bone 47) + OpenMU FX!
    // In MU Online Season 6, both Wings AND DL/RF Capes grant full flight (IdleFly / Fly)!
    let proceduralWingSides = null;
    let customBackpiece = null;
    const hasFlyingBackpiece = !!visuals.wingKey;
    if (visuals.wingKey) {
      if (wingAsset?.isCustomBackpiece) {
        customBackpiece = createClassBackpiece(visuals.wingKey, {
          plus: visuals.wingPlus ?? (visuals.wingsTier === 3 ? 9 : 0),
          rarity: visuals.wingRarity || 'common'
        });
        if (customBackpiece && wingBone) {
          wingBone.add(customBackpiece.group);
          wingFx = createWingFx(customBackpiece.group, wrapper, visuals.wingKey, visuals.wingPlus ?? 9);
        }
      } else if (wingAsset) {
        const defaultWingPlus = visuals.wingKey === 'wing_ceniza_viva'
          ? (visuals.wingPlus ?? visuals.armorPlus ?? 14)
          : (visuals.wingPlus ?? (visuals.wingsTier === 3 ? 9 : 0));
        mountBoneItem(wingBone, wingAsset, { itemKey: visuals.wingKey, isWing: true,
          plus: defaultWingPlus, rarity: visuals.wingRarity, animSpeed: visuals.wingKey === 'wing_ceniza_viva' ? 0.95 : 1.05 });
      } else {
        // Brief procedural wings fallback only for the few ms while wing_*.glb downloads
        const wCol = opts.wingColor || opts.accentRgb || [1.0, 0.78, 0.25];
        const wp = makeWingPair(wCol, getSharedGeos(), 0.95 * targetScale, 5);
        wp.wingRoot.position.set(0, desiredH * 0.68, -0.22 * targetScale);
        wrapper.add(wp.wingRoot);
        proceduralWingSides = wp.sides;
      }
    }

    // OpenMU +11..+15 Orbiting Starlight Sparkle Aura (and +12..+15 Ceniza Viva Volcanic Embers!)
    const maxPlus = Math.max(
      visuals.helmPlus || 0,
      visuals.armorPlus || 0,
      visuals.glovesPlus || 0,
      visuals.bootsPlus || 0,
      visuals.weaponPlus || 0
    );
    const isCenizaSet = [visuals.helmSet, visuals.armorSet, visuals.pantsSet, visuals.glovesSet, visuals.bootsSet, visuals.weaponKey, visuals.wingKey]
      .some(k => typeof k === 'string' && k.includes('ceniza'));
    const armorAuraFx = createArmorAuraFx(wrapper, maxPlus, visuals.wingColor || '#ffd24d', isCenizaSet);

    // =========================================================================
    // FULL 44-ACTION PLAYER.BMD ANIMATION STATE MACHINE
    // =========================================================================
    const mixer = new THREE.AnimationMixer(skelClone);
    const actions = {};
    for (const clip of skelEntry.asset.animations) {
      const act = mixer.clipAction(clip);
      if (LOOPING_PLAYER_CLIPS.has(clip.name)) {
        act.setLoop(THREE.LoopRepeat, Infinity);
      } else {
        act.setLoop(THREE.LoopOnce, 1);
        act.clampWhenFinished = clip.name === 'Die';
      }
      actions[clip.name] = act;
    }

    const isFemale = classId === 'fe' || classId === 'sum';
    const isRf = classId === 'rf';
    let currentAction = null;
    let currentClipName = '';
    let currentMountAction = null;
    let currentMountClipName = '';
    let activeAttackAction = null;
    let lastWalkPhase = 0;
    let moveCooldown = 0;
    let lastAttackSeq = -1;
    let lastSwingAnim = 0;
    let isDeadState = false;

    const switchMountAction = (mClipName, speed = 1.0, fade = 0.12, forceRestart = false) => {
      if (!mountMixer) return;
      const next = mountActions[mClipName] || mountActions.Stand;
      if (!next) return;
      next.timeScale = speed;
      if (next === currentMountAction && !forceRestart) return;
      if (currentMountAction && currentMountAction !== next) currentMountAction.fadeOut(fade);
      next.reset().setEffectiveTimeScale(speed).setEffectiveWeight(1).fadeIn(fade).play();
      currentMountAction = next;
      currentMountClipName = next.getClip()?.name || mClipName;
    };

    const switchAction = (clipName, speed = 1.0, fade = 0.12, forceRestart = false, mountClipName = null) => {
      const next = actions[clipName] || actions.IdleMale;
      if (!next) return;
      next.timeScale = speed;
      const changed = next !== currentAction || forceRestart;
      if (changed) {
        if (currentAction && currentAction !== next) currentAction.fadeOut(fade);
        next.reset().setEffectiveTimeScale(speed).setEffectiveWeight(1).fadeIn(fade).play();
        currentAction = next;
        currentClipName = next.getClip()?.name || clipName;
      }
      if (hasMount && mountClipName) {
        switchMountAction(mountClipName, speed, fade, forceRestart);
      }
    };

    const pickIdleClip = (hasWings, wk, inSafeZone = false) => {
      const stanceWk = (wk === 'bow' && isCrossbowEquipped) ? 'sword' : wk;
      if (inSafeZone) {
        if (classId === 'sum' && actions.IdleSum) return { clip: 'IdleSum', mount: null };
        if (classId === 'fe' && actions.IdleFemale) return { clip: 'IdleFemale', mount: null };
        return { clip: 'IdleMale', mount: null };
      }
      if (hasMount) {
        if (mountFamily === 'fenrir') {
          if (isRf && actions.RageFenrirStand) return { clip: 'RageFenrirStand', mount: 'Stand' };
          if (stanceWk === 'bow' && actions.FenrirStandLeft) return { clip: 'FenrirStandLeft', mount: 'Stand' };
          if (stanceWk === 'twohand' && actions.FenrirStand2H) return { clip: 'FenrirStand2H', mount: 'Stand' };
          if ((stanceWk === 'sword' || stanceWk === 'wand') && actions.FenrirStandRight) return { clip: 'FenrirStandRight', mount: 'Stand' };
          return { clip: actions.FenrirStand ? 'FenrirStand' : 'IdleMale', mount: 'Stand' };
        }
        if (mountFamily === 'horse') {
          return { clip: actions.HorseStand ? 'HorseStand' : 'IdleMale', mount: 'Stand' };
        }
        const rStand = stanceWk !== 'unarmed' && actions.RideStandWeapon ? 'RideStandWeapon' : 'RideStand';
        return { clip: actions[rStand] ? rStand : 'IdleMale', mount: 'Stand' };
      }
      if (hasWings) return { clip: stanceWk === 'bow' ? 'IdleFlyBow' : 'IdleFly', mount: null };
      if (stanceWk === 'bow') return { clip: 'IdleBow', mount: null };
      if (stanceWk === 'twohand') return { clip: 'Idle2H', mount: null };
      if (stanceWk === 'wand') return { clip: 'IdleWand', mount: null };
      if (stanceWk === 'sword') return { clip: 'IdleSword', mount: null };
      if (classId === 'sum') return { clip: 'IdleSum', mount: null };
      if (classId === 'fe') return { clip: 'IdleFemale', mount: null };
      return { clip: 'IdleMale', mount: null };
    };

    const pickMoveClip = (hasWings, wk, inSafeZone, _sprinting) => {
      const stanceWk = (wk === 'bow' && isCrossbowEquipped) ? 'sword' : wk;
      // Authentic MU Online city/safe-zone movement: ALWAYS grounded walk on foot (no mount, no flying, no combat crouch!)
      if (inSafeZone) {
        return { clip: isFemale ? 'WalkFemale' : 'WalkMale', mount: null };
      }
      if (hasMount) {
        if (mountFamily === 'fenrir') {
          if (isRf && actions.RageFenrirRun) return { clip: 'RageFenrirRun', mount: 'Run' };
          if (isFemale) {
            if (stanceWk === 'bow' && actions.FenrirRunElfLeft) return { clip: 'FenrirRunElfLeft', mount: 'Run' };
            if (actions.FenrirRunElf) return { clip: 'FenrirRunElf', mount: 'Run' };
          }
          if (stanceWk === 'bow' && actions.FenrirRunLeft) return { clip: 'FenrirRunLeft', mount: 'Run' };
          if (stanceWk === 'twohand' && actions.FenrirRun2H) return { clip: 'FenrirRun2H', mount: 'Run' };
          if ((stanceWk === 'sword' || stanceWk === 'wand') && actions.FenrirRunRight) return { clip: 'FenrirRunRight', mount: 'Run' };
          return { clip: actions.FenrirRun ? 'FenrirRun' : 'Run', mount: 'Run' };
        }
        if (mountFamily === 'horse') {
          return { clip: actions.HorseRun ? 'HorseRun' : 'Run', mount: 'Run' };
        }
        const rRun = stanceWk !== 'unarmed' && actions.RideRunWeapon ? 'RideRunWeapon' : 'RideRun';
        return { clip: actions[rRun] ? rRun : 'Run', mount: 'Run' };
      }
      // Wearing Wings or Class Cape outside safe zone -> SOAR / FLY (authentic MU Online flight!)
      if (hasWings) return { clip: stanceWk === 'bow' ? 'FlyBow' : 'Fly', mount: null };
      if (stanceWk === 'bow') return { clip: 'RunBow', mount: null };
      if (stanceWk === 'twohand') return { clip: 'Run2H', mount: null };
      if (stanceWk === 'wand') return { clip: 'RunWand', mount: null };
      if (stanceWk === 'sword') return { clip: 'RunSword', mount: null };
      return { clip: 'Run', mount: null };
    };

    const pickAttackClip = (style, seq, hasWings, wk) => {
      if (hasMount) {
        const isMajorSkill = ['spin', 'slam', 'stab', 'flash', 'inferno', 'multishot', 'buff'].includes(style);
        if (mountFamily === 'fenrir') {
          if (isRf) {
            const rfClip = isMajorSkill && actions.RageFenrirSkill ? 'RageFenrirSkill' : (actions.RageFenrirAttack ? 'RageFenrirAttack' : 'FenrirAttack');
            return { clip: rfClip, mount: isMajorSkill ? 'Skill' : 'Attack' };
          }
          if (isMajorSkill && actions.FenrirSkill) return { clip: 'FenrirSkill', mount: 'Skill' };
          if ((style === 'bow' || wk === 'bow') && actions.FenrirAttackBow) return { clip: 'FenrirAttackBow', mount: 'Attack' };
          if ((style === 'spell' || wk === 'wand') && actions.FenrirAttackMagic) return { clip: 'FenrirAttackMagic', mount: 'Attack' };
          if (classId === 'dl' && actions.FenrirAttackDl) return { clip: 'FenrirAttackDl', mount: 'Attack' };
          if (wk === 'twohand' && actions.FenrirAttack2H) return { clip: 'FenrirAttack2H', mount: 'Attack' };
          if (wk === 'sword' && actions.FenrirAttackSword) return { clip: 'FenrirAttackSword', mount: 'Attack' };
          return { clip: actions.FenrirAttack ? 'FenrirAttack' : 'AttackSword1', mount: 'Attack' };
        }
        if (mountFamily === 'horse') {
          const hClip = isMajorSkill && actions.HorseSkill ? 'HorseSkill' : (actions.HorseAttack ? 'HorseAttack' : 'AttackSword1');
          return { clip: hClip, mount: isMajorSkill ? 'Skill' : 'Attack' };
        }
        const rAtk = (style === 'bow' || wk === 'bow') && actions.RideAttackBow ? 'RideAttackBow' : (actions.RideAttackSword ? 'RideAttackSword' : 'AttackSword1');
        return { clip: rAtk, mount: 'Attack' };
      }
      if (style === 'spin') return { clip: 'SkillWheel', mount: null };
      if (style === 'slam') return { clip: classId === 'rf' ? 'SkillRfKick' : 'SkillFury', mount: null };
      if (style === 'stab') return { clip: 'SkillSpear', mount: null };
      if (style === 'shield') return { clip: 'Defense', mount: null };
      if (style === 'buff') {
        if (classId === 'fe') return { clip: 'SkillElfBuff', mount: null };
        if (classId === 'dk' || classId === 'rf') return { clip: 'SkillVitality', mount: null };
        return { clip: 'SkillHand', mount: null };
      }
      if (style === 'multishot') return { clip: 'SkillMultiShot', mount: null };
      if (style === 'flash') return { clip: 'SkillFlash', mount: null };
      if (style === 'inferno') return { clip: 'SkillInferno', mount: null };
      if (style === 'bow' || wk === 'bow') return { clip: hasWings ? 'AttackFlyBow' : 'AttackBow', mount: null };
      if (style === 'spell' || wk === 'wand') return { clip: (seq % 2 === 1) ? 'SkillHand' : 'SkillWeapon', mount: null };
      if (style === 'punch' || wk === 'fist') return { clip: (seq % 3 === 2) ? 'SkillRfThrust' : 'AttackFist', mount: null };
      if (wk === 'unarmed') return { clip: 'AttackFist', mount: null };
      if (wk === 'twohand') return { clip: (seq % 2 === 1) ? 'Attack2H2' : 'Attack2H1', mount: null };
      return { clip: (seq % 2 === 1) ? 'AttackSword2' : 'AttackSword1', mount: null };
    };

    const resetBowAnim = () => {
      if (!bowAnim) return;
      bowAnim.action.stop();
      bowAnim.mixer.setTime(0);
      bowAnim.playing = false;
    };

    // Start immediately in the exact authentic stance (SafeZone > Mount > Wings/Cape > Foot)
    const startStance = pickIdleClip(hasFlyingBackpiece, visuals.weaponKind || 'unarmed', !!opts.inSafeZone);
    switchAction(startStance.clip, 1.0, 0.01, true, startStance.mount);

    return {
      group: wrapper,
      isGlb: true,
      isModularHero: true,
      setGearDistance: gearLod.update,
      isMu: true,
      isMounted: hasMount,
      mountFamily: hasMount ? mountFamily : null,
      getActiveClipName() { return currentClipName; },
      getMountClipName() { return currentMountClipName; },
      isBowAnimating() { return !!(bowAnim && bowAnim.playing); },
      setCastShadow(enabled) {
        for (const m of shadowMeshes) m.castShadow = enabled;
      },
      update(dt, animOrWalk, swingAnimArg = 0, hitFlashArg = 0, timeSecArg = 0, attackStyleArg = 'slash', attackSeqArg = 0) {
        let walkPhase, isMoving, sprinting, inSafeZone, hasWings, wk, swingAnim, attackStyle, attackSeq, hitFlash, dead, timeSec;
        if (animOrWalk && typeof animOrWalk === 'object') {
          walkPhase   = animOrWalk.walkPhase || 0;
          isMoving    = !!animOrWalk.isMoving;
          sprinting   = !!animOrWalk.sprinting;
          inSafeZone  = !!animOrWalk.inSafeZone;
          hasWings    = animOrWalk.hasWings !== undefined ? !!animOrWalk.hasWings : hasFlyingBackpiece;
          wk          = animOrWalk.weaponKind || visuals.weaponKind || 'unarmed';
          swingAnim   = animOrWalk.swingAnim || 0;
          attackStyle = animOrWalk.attackStyle || 'slash';
          attackSeq   = animOrWalk.attackSeq || 0;
          hitFlash    = animOrWalk.hitFlash || 0;
          dead        = !!animOrWalk.dead;
          timeSec     = animOrWalk.timeSec || 0;
        } else {
          walkPhase   = animOrWalk || 0;
          isMoving    = Math.abs(walkPhase - lastWalkPhase) > 0.0008;
          sprinting   = false;
          inSafeZone  = false;
          hasWings    = hasFlyingBackpiece;
          wk          = visuals.weaponKind || 'unarmed';
          swingAnim   = swingAnimArg || 0;
          attackStyle = attackStyleArg || 'slash';
          attackSeq   = attackSeqArg || 0;
          hitFlash    = hitFlashArg || 0;
          dead        = false;
          timeSec     = timeSecArg || 0;
        }

        const phaseMoved = Math.abs(walkPhase - lastWalkPhase) > 0.0008;
        lastWalkPhase = walkPhase;
        if (isMoving || phaseMoved) moveCooldown = 0.14;
        else moveCooldown = Math.max(0, moveCooldown - dt);
        const movingNow = moveCooldown > 0;

        if (dead) {
          if (!isDeadState) {
            isDeadState = true;
            activeAttackAction = null;
            resetBowAnim();
            switchAction('Die', 1.0, 0.08, true, hasMount ? 'Stand' : null);
          }
        } else {
          isDeadState = false;
          const seqTriggered = !inSafeZone && attackSeq > 0 && attackSeq !== lastAttackSeq;
          const swingRose = !inSafeZone && swingAnim > lastSwingAnim + 0.25;
          lastSwingAnim = swingAnim;

          if ((seqTriggered || swingRose) && swingAnim > 0.05) {
            lastAttackSeq = attackSeq;
            const atkPick = pickAttackClip(attackStyle, attackSeq, hasWings, wk);
            activeAttackAction = actions[atkPick.clip] || actions.AttackSword1;
            const spd = attackStyle === 'spin' ? 1.15 : attackStyle === 'slam' ? 1.05 : 1.12;
            switchAction(atkPick.clip, spd, 0.06, true, atkPick.mount);
            if (bowAnim && BOW_SHOT_CLIPS.has(atkPick.clip)) {
              bowAnim.action.reset().setEffectiveTimeScale(1.18).setEffectiveWeight(1).play();
              bowAnim.playing = true;
            }
          } else if (!inSafeZone && swingAnim > 0.05 && activeAttackAction) {
            // Let active skill/attack clip play through cleanly!
          } else {
            activeAttackAction = null;
            if (inSafeZone && bowAnim?.playing) resetBowAnim();
            const hitClipName = hasMount && mountFamily === 'fenrir'
              ? (isRf && actions.RageFenrirHit ? 'RageFenrirHit' : (actions.FenrirHit ? 'FenrirHit' : 'Hit'))
              : 'Hit';
            if (!inSafeZone && hitFlash > 0.65 && !movingNow && actions[hitClipName]) {
              switchAction(hitClipName, 1.15, 0.06, false, hasMount ? (mountActions.Hit ? 'Hit' : 'Stand') : null);
            } else if (movingNow) {
              const mPick = pickMoveClip(hasWings, wk, inSafeZone, sprinting);
              const mSpd = inSafeZone
                ? (sprinting ? 1.24 : 0.96)
                : hasMount
                  ? (sprinting ? 1.15 : 1.0)
                  : hasWings ? (sprinting ? 1.25 : 1.02) : (sprinting ? 1.28 : 1.10);
              switchAction(mPick.clip, mSpd, 0.11, false, mPick.mount);
            } else {
              const iPick = pickIdleClip(hasWings, wk, inSafeZone);
              switchAction(iPick.clip, 1.0, 0.15, false, iPick.mount);
            }
          }
        }

        mixer.update(dt);
        if (mountMixer) mountMixer.update(dt);
        for (const smx of subMixers) smx.update(dt);
        if (bowAnim && bowAnim.playing) {
          bowAnim.mixer.update(dt);
          if (!bowAnim.action.isRunning()) resetBowAnim();
        }
        const flyingNow = hasWings && !hasMount && !inSafeZone;
        if (customBackpiece) customBackpiece.update(timeSec, movingNow, flyingNow);
        if (proceduralWingSides) {
          const flapAmp = flyingNow ? 0.24 : 0.08;
          const flapRate = flyingNow ? 4.6 : 2.1;
          const flap = Math.sin(timeSec * flapRate + walkPhase * 0.5) * flapAmp;
          for (const w of proceduralWingSides) w.pivot.rotation.y = -w.dir * (0.28 + flap);
        }

        // Dynamic AO contact shadow expands under mounts and shrinks subtly while hovering with Wings/Cape outside town!
        const targetShadowR = hasMount ? aoBaseR * 1.48 : (flyingNow ? aoBaseR * 0.72 : aoBaseR);
        aoShadow.scale.setScalar(targetShadowR);

        for (const u of enchantUniforms) u.uMuTime.value = timeSec;
        if (wingFx) wingFx.update(dt, timeSec);
        const atkCol = (animOrWalk && typeof animOrWalk === 'object') ? animOrWalk.attackColor : null;
        for (const wfx of weaponFxList) wfx.update(dt, timeSec, swingAnim, atkCol);
        if (armorAuraFx) armorAuraFx.update(dt, timeSec);
        for (const m of clonedMats) {
          if (m.emissive && !m.isMeshBasicMaterial) {
            if (hitFlash > 0.01) {
              m.emissive.setRGB(hitFlash * 0.95, hitFlash * 0.20, hitFlash * 0.12);
              m.emissiveIntensity = 1.0;
            } else if (m.userData?.cenizaEvolution) {
              m.emissive.setRGB(1, 1, 1);
              m.emissiveIntensity = 1.0;
            } else {
              m.emissive.setRGB(0, 0, 0);
              m.emissiveIntensity = 0;
            }
          }
        }
      },
      dispose() {
        wingFx?.dispose?.();
        customBackpiece?.dispose?.();
        for (const wfx of weaponFxList) wfx.dispose?.();
        armorAuraFx?.dispose?.();
        for (const m of clonedMats) m?.dispose?.();
        heroSkeleton?.dispose?.();
        wrapper.traverse(obj => { if (obj.isSkinnedMesh && obj.skeleton) obj.skeleton.dispose?.(); });
      }
    };
  }

  // =========================================================================
  // MONSTER / BOSS / NPC GLB INSTANTIATOR (Full MU MonsterActionType State Machine!)
  // =========================================================================
  instantiate(key, targetScale = 1.0, opts = {}) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    const { cfg, asset } = entry;

    const wrapper = new THREE.Group();
    const cloned = SkeletonUtils.clone(asset.scene);

    const hideSet = cfg.hideNodes ? new Set(cfg.hideNodes) : null;
    const tintColor = cfg.tint ? new THREE.Color(cfg.tint) : null;
    const isBoss = opts.shape === 'boss';
    const isGolden = !!opts.golden;
    const isMu = !!cfg.isMu;
    const clonedMats = [];
    const shadowMeshes = [];
    let muUniforms = null;

    if (isGolden) {
      muUniforms = createMuEnchantUniforms({ plus: 13, flags: MU_FX_GOLDEN_MOB, chromeColor: new THREE.Color(0xffb824), chrome2Color: new THREE.Color(0xffe066) });
    } else if (isBoss) {
      const bCol = opts.accentRgb ? new THREE.Color().setRGB(opts.accentRgb[0], opts.accentRgb[1], opts.accentRgb[2], THREE.SRGBColorSpace) : new THREE.Color(0xffb830);
      muUniforms = createMuEnchantUniforms({ plus: 11, flags: 0, chromeColor: bCol, chrome2Color: bCol });
    }

    cloned.traverse(obj => {
      if (hideSet && hideSet.has(obj.name)) {
        obj.visible = false;
        return;
      }
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        shadowMeshes.push(obj);
        if (obj.material) {
          const cloneOne = m => {
            const c = m.clone();
            c.userData = { ...(c.userData || {}), rigOwnedMat: true };
            if (tintColor && c.color) c.color.multiply(tintColor);
            if (muUniforms && !c.isMeshBasicMaterial) {
              injectOpenMuShader(c, muUniforms);
            }
            applySurfaceFinish(c);
            clonedMats.push(c);
            return c;
          };
          obj.material = Array.isArray(obj.material) ? obj.material.map(cloneOne) : cloneOne(obj.material);
        }
      }
    });

    // Normalize character height & snap feet cleanly to y = 0 inside a hoverable bodyGroup
    const desiredH = (cfg.height || 2.15) * targetScale;
    const s = desiredH / asset.baseHeight;
    const bodyGroup = new THREE.Group();
    cloned.scale.setScalar(s);
    cloned.position.set(-asset.centerX * s, -asset.minY * s, -asset.centerZ * s);
    cloned.rotation.y = cfg.yawOffset || 0;
    bodyGroup.add(cloned);
    wrapper.add(bodyGroup);

    // Native airborne hover/flight for flying MU monsters (NO Dark Knight wings glued on!)
    const isFlyingMob = !!opts.flying;
    const baseFlyLift = isFlyingMob ? (Number(opts.flyHeight) > 0 ? Number(opts.flyHeight) : 0.55) : 0;
    const flyPhase = Math.random() * Math.PI * 2;
    let curFlyLift = baseFlyLift;
    bodyGroup.position.y = curFlyLift;

    // Grounded soft Ambient Occlusion contact shadow (stays on ground and shrinks subtly when flying!)
    const aoShadow = getContactShadow();
    const aoR = Math.max(0.75, Math.min(3.6, desiredH * (isBoss ? 0.52 : 0.42)));
    aoShadow.scale.setScalar(isFlyingMob ? aoR * 0.74 : aoR);
    aoShadow.position.y = 0.03;
    wrapper.add(aoShadow);

    // Explicit class backpiece ONLY when opts.wingKey is passed (e.g. PvP rival player champions)
    let wingMixer = null;
    let wingProp = null;
    let customBackpiece = null;
    let backpieceFx = null;

    if (opts.wingKey) {
      if (isCustomBackpiece(opts.wingKey)) {
        customBackpiece = createClassBackpiece(opts.wingKey, { plus: 11, rarity: 'legendary' });
        if (customBackpiece) {
          const muScale = desiredH / 205;
          customBackpiece.group.scale.setScalar(muScale);
          customBackpiece.group.rotation.x = -Math.PI / 2;
          customBackpiece.group.position.set(0, desiredH * 0.70, -0.10 * targetScale);
          bodyGroup.add(customBackpiece.group);
          backpieceFx = createWingFx(customBackpiece.group, bodyGroup, opts.wingKey);
        }
      } else {
        const wProp = this.instantiateItemProp(opts.wingKey, 2.75 * targetScale, { fitMaxDim: true, centerOrigin: true, castShadow: false, animSpeed: 1.05 })
          || this.instantiateProp(opts.wingKey, 2.75 * targetScale, { fitMaxDim: true, centerOrigin: true, castShadow: false, animSpeed: 1.05 });
        if (wProp) {
          wProp.group.position.set(0, desiredH * 0.72, -0.22 * targetScale);
          wProp.group.rotation.y = Math.PI;
          bodyGroup.add(wProp.group);
          wingMixer = wProp.mixer;
          wingProp = wProp;
        }
      }
    }

    // Full MonsterActionType Skeletal AnimationMixer (Idle, Idle2, Walk, Attack, Attack2, Attack3, Hit, Die!)
    let mixer = null;
    const actions = {};
    const attackPool = [];
    if (asset.animations.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      const byName = name => asset.animations.find(c => c.name === name);
      const findRx = rx => asset.animations.find(c => rx.test(c.name));

      const idleClip  = byName('Idle')  || findRx(/idle|stand/i) || asset.animations[0];
      const idle2Clip = byName('Idle2');
      const walkClip  = byName('Walk')  || byName('Running_A') || findRx(/walk|run/i) || idleClip;
      const atkClip   = byName('Attack') || (cfg.attackClip && byName(cfg.attackClip)) || findRx(/attack|slash/i) || walkClip;
      const atk2Clip  = byName('Attack2');
      const atk3Clip  = byName('Attack3');
      const hitClip   = byName('Hit') || findRx(/hit|damage/i);
      const dieClip   = byName('Die') || findRx(/die|death/i);

      const bindOneShot = (clip, clamp = false) => {
        if (!clip) return null;
        const a = mixer.clipAction(clip);
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = clamp;
        return a;
      };

      const isNpcRig = !!opts.isNpc;
      if (idleClip)  actions.idle  = mixer.clipAction(idleClip);
      if (idle2Clip) actions.idle2 = bindOneShot(idle2Clip, true);
      if (walkClip)  actions.walk  = mixer.clipAction(walkClip);
      actions.attack  = bindOneShot(atkClip, false);
      actions.attack2 = bindOneShot(atk2Clip, false);
      actions.attack3 = bindOneShot(atk3Clip, false);
      if (hitClip) actions.hit = bindOneShot(hitClip, false);
      if (dieClip) actions.die = bindOneShot(dieClip, true);

      if (actions.attack)  attackPool.push({ name: 'Attack',  act: actions.attack });
      if (actions.attack2) attackPool.push({ name: 'Attack2', act: actions.attack2 });
      if (actions.attack3) attackPool.push({ name: 'Attack3', act: actions.attack3 });

      if (actions.idle) {
        actions.idle.play();
        if (isNpcRig) {
          const idleDur = actions.idle.getClip()?.duration || 1.5;
          if (idleDur > 0.1) mixer.setTime(Math.random() * idleDur);
        }
      }
    }

    const isNpcRig = !!opts.isNpc;
    const npcIdleSpeed = isNpcRig ? 1.0 : 0.90;
    const npcIdle2Speed = isNpcRig ? 1.0 : 0.95;
    let currentAction = actions.idle || null;
    let currentClipName = actions.idle ? 'Idle' : '';
    let activeAttackAction = null;
    let lastWalkPhase = 0;
    let moveCooldown = 0;
    let lastSwingAnim = 0;
    let atkToggle = 0;
    let idle2Timer = 4.0 + Math.random() * 5.5;
    let playingIdle2 = 0;
    let isDeadPlayed = false;

    const switchAction = (next, clipName, speed = 1.0, fade = 0.12, forceRestart = false) => {
      if (!next) return;
      next.timeScale = speed;
      if (next === currentAction && !forceRestart) return;
      if (currentAction && currentAction !== next) currentAction.fadeOut(fade);
      next.reset().setEffectiveTimeScale(speed).setEffectiveWeight(1).fadeIn(fade).play();
      currentAction = next;
      currentClipName = clipName;
    };

    const startIdle2Gesture = () => {
      if (!actions.idle2) return false;
      const dur = actions.idle2.getClip()?.duration || 1.4;
      playingIdle2 = Math.max(0.25, (dur / npcIdle2Speed) - 0.18);
      idle2Timer = 6.5 + Math.random() * 6.0;
      switchAction(actions.idle2, 'Idle2', npcIdle2Speed, 0.18, true);
      return true;
    };

    return {
      group: wrapper,
      isGlb: true,
      isMu,
      isFlying: isFlyingMob,
      getActiveClipName() { return currentClipName; },
      triggerGreet() {
        if (isDeadPlayed || playingIdle2 > 0) return false;
        return startIdle2Gesture();
      },
      setCastShadow(enabled) {
        for (const m of shadowMeshes) m.castShadow = enabled;
      },
      playDie() {
        if (isDeadPlayed) return;
        isDeadPlayed = true;
        activeAttackAction = null;
        if (actions.die) switchAction(actions.die, 'Die', 1.0, 0.08, true);
      },
      update(dt, walkPhase, swingAnim, hitFlash, timeSec = 0, _attackStyle = 'slash', _attackSeq = 0, dead = false) {
        if (mixer) {
          if (dead || isDeadPlayed) {
            if (!isDeadPlayed) {
              isDeadPlayed = true;
              activeAttackAction = null;
              if (actions.die) switchAction(actions.die, 'Die', 1.0, 0.08, true);
            }
          } else {
            const moved = Math.abs(walkPhase - lastWalkPhase) > 0.0008;
            lastWalkPhase = walkPhase;
            if (moved) moveCooldown = 0.16;
            else moveCooldown = Math.max(0, moveCooldown - dt);

            const swingRose = swingAnim > lastSwingAnim + 0.25;
            lastSwingAnim = swingAnim;

            if (swingRose && swingAnim > 0.05 && attackPool.length) {
              const pick = attackPool[(atkToggle++) % attackPool.length];
              activeAttackAction = pick.act;
              playingIdle2 = 0;
              switchAction(pick.act, pick.name, 1.15, 0.06, true);
            } else if (swingAnim > 0.05 && activeAttackAction) {
              // Keep active one-shot monster Attack / Attack2 / Attack3 playing cleanly!
            } else {
              activeAttackAction = null;
              if (hitFlash > 0.16 && actions.hit) {
                playingIdle2 = 0;
                switchAction(actions.hit, 'Hit', 1.2, 0.06);
              } else if (moveCooldown > 0 && actions.walk) {
                playingIdle2 = 0;
                switchAction(actions.walk, 'Walk', 1.10, 0.10);
              } else if (playingIdle2 > 0 && actions.idle2) {
                playingIdle2 -= dt;
              } else {
                idle2Timer -= dt;
                if (idle2Timer <= 0 && actions.idle2) {
                  startIdle2Gesture();
                } else if (actions.idle) {
                  switchAction(actions.idle, 'Idle', npcIdleSpeed, 0.20);
                }
              }
            }
          }
          mixer.update(dt);
        }

        // Smooth native flight hover & landing on death (without needing player/DK wings!)
        if (isFlyingMob) {
          if (dead || isDeadPlayed) {
            curFlyLift = Math.max(0, curFlyLift - dt * 2.4);
            bodyGroup.position.y = curFlyLift;
            bodyGroup.rotation.x *= Math.max(0, 1 - dt * 8);
          } else {
            curFlyLift = baseFlyLift;
            const bob = Math.sin(timeSec * 2.4 + flyPhase) * 0.14 + Math.cos(timeSec * 1.4 + flyPhase) * 0.05;
            bodyGroup.position.y = Math.max(0.08, curFlyLift + bob);
            const targetPitch = moveCooldown > 0 ? 0.07 : 0;
            bodyGroup.rotation.x += (targetPitch - bodyGroup.rotation.x) * Math.min(1, dt * 6);
          }
          const liftRatio = baseFlyLift > 0 ? (curFlyLift / baseFlyLift) : 0;
          aoShadow.scale.setScalar(aoR * (1 - 0.26 * liftRatio));
        }

        if (wingMixer) wingMixer.update(dt);
        if (customBackpiece) customBackpiece.update(timeSec, moveCooldown > 0, isFlyingMob && !dead && !isDeadPlayed);
        if (backpieceFx) backpieceFx.update(dt, timeSec);
        if (muUniforms) muUniforms.uMuTime.value = timeSec;

        for (const m of clonedMats) {
          if (m.emissive && !m.isMeshBasicMaterial) {
            if (hitFlash > 0.01 && !dead) {
              m.emissive.setRGB(hitFlash * 0.95, hitFlash * 0.20, hitFlash * 0.12);
              m.emissiveIntensity = 1.0;
            } else {
              m.emissive.setRGB(0, 0, 0);
              m.emissiveIntensity = 0;
            }
          }
        }
      },
      dispose() {
        backpieceFx?.dispose?.();
        customBackpiece?.dispose?.();
        wingProp?.dispose?.();
        for (const m of clonedMats) m?.dispose?.();
        cloned.traverse(obj => { if (obj.isSkinnedMesh && obj.skeleton) obj.skeleton.dispose?.(); });
      }
    };
  }
}
