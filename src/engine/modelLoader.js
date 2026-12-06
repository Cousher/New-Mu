// Production GLTF/GLB Asset Container, URL-Deduplicated Loader, Skeletal AnimationMixer & MU Season 6 Bone-Attached Wings/Horns
import { THREE, GLTFLoader, SkeletonUtils } from '../../vendor/three-engine.js';
import { getSharedGeos, makeWingPair, injectMuEnchantShader } from './characterRig.js';

export class ModelLibrary {
  constructor() {
    this.loader = new GLTFLoader();
    this.manifest = {};
    this.urlCache = new Map();     // resolvedUrl -> { scene, animations, baseHeight, minY, centerX, centerZ }
    this.urlInFlight = new Map();  // resolvedUrl -> Promise
    this.cache = new Map();        // key -> { url, cfg, asset }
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
        for (const [key, cfg] of Object.entries(this.manifest)) {
          if (cfg && cfg.url) this.preload(key, cfg);
        }
      }
    } catch {
      // Optional manifest — sculpted Three.js rigs cover any unloaded entity seamlessly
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
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                for (const m of mats) {
                  if ('envMapIntensity' in m) m.envMapIntensity = 0.85;
                  if ('roughness' in m && m.roughness < 0.35) m.roughness = 0.45;
                }
              }
            }
          });
          // Measure canonical bounding box once in rest pose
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
            centerZ: center.z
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

  async loadFromFile(key, file, height = 2.25, yawOffset = 0) {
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

  instantiate(key, targetScale = 1.0, opts = {}) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    const { cfg, asset } = entry;

    const wrapper = new THREE.Group();
    const cloned = SkeletonUtils.clone(asset.scene);

    // Hide duplicate weapons/shields specified in manifest (e.g. KayKit multi-weapon handslots)
    const hideSet = cfg.hideNodes ? new Set(cfg.hideNodes) : null;
    const tintColor = cfg.tint ? new THREE.Color(cfg.tint) : null;
    const isBoss = opts.shape === 'boss';
    const clonedMats = [];
    const shadowMeshes = [];
    let muUniforms = null;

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
            if (tintColor && c.color) c.color.multiply(tintColor);
            if (isBoss) {
              c.metalness = Math.max(c.metalness || 0, 0.45);
              c.roughness = Math.min(c.roughness || 0.7, 0.42);
              muUniforms = injectMuEnchantShader(c, {
                uMuTime: { value: 0 },
                uMuLevel: { value: 0.48 },
                uMuColor: { value: new THREE.Color(opts.accentRgb ? new THREE.Color().setRGB(opts.accentRgb[0], opts.accentRgb[1], opts.accentRgb[2], THREE.SRGBColorSpace) : 0xffb830) }
              });
            }
            clonedMats.push(c);
            return c;
          };
          obj.material = Array.isArray(obj.material) ? obj.material.map(cloneOne) : cloneOne(obj.material);
        }
      }
    });

    // Normalize character height and snap boots cleanly to y = 0
    const desiredH = (cfg.height || 2.2) * targetScale;
    const s = desiredH / asset.baseHeight;
    cloned.scale.setScalar(s);
    cloned.position.set(-asset.centerX * s, -asset.minY * s, -asset.centerZ * s);
    cloned.rotation.y = cfg.yawOffset || 0;
    wrapper.add(cloned);

    // Attach MU Season 6 Sculpted Multi-Feather Wings & Boss Horns/Halo onto Skeleton Bones!
    const geos = getSharedGeos();
    let wingSides = null;
    let bossHalo = null;

    if (opts.wings) {
      const wCol = opts.wingColor || opts.accentRgb || [1.0, 0.78, 0.25];
      const chestBone = cloned.getObjectByName('chest') || cloned.getObjectByName('spine');
      const wingScale = isBoss ? 1.38 : 1.0;
      const wp = makeWingPair(wCol, geos, wingScale, isBoss ? 6 : 5);
      if (chestBone) {
        // Bone is already scaled by `cloned.scale`, so attach in unscaled local rig space
        wp.wingRoot.position.set(0, 0.30, -0.28);
        wp.wingRoot.scale.setScalar(0.88);
        chestBone.add(wp.wingRoot);
      } else {
        wp.wingRoot.position.set(0, desiredH * 0.66, -0.22 * targetScale);
        wp.wingRoot.scale.setScalar(targetScale);
        wrapper.add(wp.wingRoot);
      }
      wingSides = wp.sides;
    }

    if (isBoss) {
      const headBone = cloned.getObjectByName('head');
      const accCol = opts.accentRgb
        ? new THREE.Color().setRGB(opts.accentRgb[0], opts.accentRgb[1], opts.accentRgb[2], THREE.SRGBColorSpace)
        : new THREE.Color(0xf59e0b);
      const hornMat = new THREE.MeshStandardMaterial({
        color: accCol,
        emissive: accCol.clone(),
        emissiveIntensity: 0.45,
        metalness: 0.88,
        roughness: 0.22
      });
      const haloMat = new THREE.MeshStandardMaterial({
        color: accCol,
        emissive: accCol.clone(),
        emissiveIntensity: 1.55,
        roughness: 0.15
      });

      const crownGrp = new THREE.Group();
      for (const dir of [-1, 1]) {
        const horn = new THREE.Mesh(geos.horn, hornMat);
        horn.position.set(dir * 0.22, 0.45, 0.04);
        horn.scale.set(dir * 0.55, 0.72, 0.55);
        crownGrp.add(horn);
      }
      bossHalo = new THREE.Mesh(geos.halo, haloMat);
      bossHalo.position.set(0, 0.98, 0);
      bossHalo.rotation.x = Math.PI / 2;
      bossHalo.scale.setScalar(1.35);
      crownGrp.add(bossHalo);

      if (headBone) {
        headBone.add(crownGrp);
      } else {
        crownGrp.position.set(0, desiredH * 0.86, 0);
        crownGrp.scale.setScalar(targetScale);
        wrapper.add(crownGrp);
      }
    }

    // Skeletal AnimationMixer State Machine (Idle / Run / Attack / Hit)
    let mixer = null;
    const actions = {};
    if (asset.animations.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      const byName = name => asset.animations.find(c => c.name === name);
      const findRx = rx => asset.animations.find(c => rx.test(c.name));

      const idleClip = byName('Idle') || findRx(/idle|stand/i) || asset.animations[0];
      const runClip  = byName('Running_A') || byName('Walking_A') || findRx(/run|walk/i) || idleClip;
      const atkClip  = (cfg.attackClip && byName(cfg.attackClip))
                    || byName('1H_Melee_Attack_Slice_Diagonal')
                    || findRx(/attack|slash|spell|cast/i)
                    || runClip;
      const hitClip  = byName('Hit_A') || findRx(/hit|damage/i);

      if (idleClip) actions.idle = mixer.clipAction(idleClip);
      if (runClip)  actions.walk = mixer.clipAction(runClip);
      if (atkClip)  actions.attack = mixer.clipAction(atkClip);
      if (hitClip)  actions.hit = mixer.clipAction(hitClip);

      actions.idle?.play();
    }

    let currentAction = actions.idle || null;
    let lastWalkPhase = 0;
    let moveCooldown = 0;

    const switchAction = (next, speed = 1.0) => {
      if (!next) return;
      next.timeScale = speed;
      if (next === currentAction) return;
      next.reset().fadeIn(0.14).play();
      currentAction?.fadeOut(0.14);
      currentAction = next;
    };

    return {
      group: wrapper,
      isGlb: true,
      setCastShadow(enabled) {
        for (const m of shadowMeshes) m.castShadow = enabled;
      },
      update(dt, walkPhase, swingAnim, hitFlash, timeSec = 0) {
        if (mixer) {
          const moved = Math.abs(walkPhase - lastWalkPhase) > 0.0008;
          lastWalkPhase = walkPhase;
          if (moved) moveCooldown = 0.14;
          else moveCooldown = Math.max(0, moveCooldown - dt);

          if (swingAnim > 0.06 && actions.attack) switchAction(actions.attack, 1.55);
          else if (hitFlash > 0.55 && actions.hit) switchAction(actions.hit, 1.35);
          else if (moveCooldown > 0 && actions.walk) switchAction(actions.walk, 1.15);
          else if (actions.idle) switchAction(actions.idle, 1.0);
          mixer.update(dt);
        }

        if (wingSides) {
          const flap = Math.sin(timeSec * 4.2 + walkPhase * 0.5) * 0.22;
          for (const w of wingSides) w.pivot.rotation.y = -w.dir * (0.28 + flap);
        }
        if (bossHalo) bossHalo.rotation.z = timeSec * 1.4;
        if (muUniforms) muUniforms.uMuTime.value = timeSec;

        for (const m of clonedMats) {
          if (m.emissive) {
            if (hitFlash > 0.01) {
              m.emissive.setRGB(hitFlash * 1.05, hitFlash * 0.22, hitFlash * 0.14);
              m.emissiveIntensity = 1.0;
            } else {
              m.emissive.setRGB(0, 0, 0);
              m.emissiveIntensity = 0;
            }
          }
        }
      }
    };
  }
}
