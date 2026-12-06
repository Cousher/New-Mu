// Production GLTF/GLB Asset Container for Authentic MU Online Season 6 Models
// Features: URL deduplication, per-zone lazy preloading, real MU bone-attached Wings, Prop & Weapon instantiation, Skeletal AnimationMixer
import { THREE, GLTFLoader, SkeletonUtils } from '../../vendor/three-engine.js';
import { getSharedGeos, makeWingPair, injectMuEnchantShader } from './characterRig.js';

export class ModelLibrary {
  constructor() {
    this.loader = new GLTFLoader();
    this.manifest = {};
    this.manifestReady = false;
    this.urlCache = new Map();     // resolvedUrl -> { scene, animations, baseHeight, minY, centerX, centerZ, size }
    this.urlInFlight = new Map();  // resolvedUrl -> Promise
    this.cache = new Map();        // key -> { url, cfg, asset }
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
      }
    } catch {
      // Optional manifest — procedural rigs cover offline fallback seamlessly
    }
  }

  ensureZone(zoneId) {
    this.pendingZones.add(zoneId);
    if (!this.manifestReady || this.loadedZones.has(zoneId)) return;
    this.loadedZones.add(zoneId);
    for (const [key, cfg] of Object.entries(this.manifest)) {
      if (cfg && cfg.url && (!cfg.zone || cfg.zone === zoneId)) {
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
                  // MU Online Season 6 RENDER_BRIGHT black-keyed additive textures (Archangel wings, Elf wings, Forge fire, Selupan mane, Shield aura)
                  if (/^(ju01_r|lpwing|serufanhair_r|fire_0[23]|gra)\./i.test(name) && m.map) {
                    obj.castShadow = false;
                    obj.receiveShadow = false;
                    return new THREE.MeshBasicMaterial({
                      name: m.name,
                      map: m.map,
                      color: 0xffffff,
                      blending: THREE.AdditiveBlending,
                      transparent: true,
                      depthWrite: false,
                      side: THREE.DoubleSide,
                      toneMapped: false
                    });
                  }
                  // Hide untextured MU effect helper quads (e.g. Selupan blast2_r or Shield flareRed without Effect/ texture)
                  if (/^(blast\d*_r|flarered)\./i.test(name) && !m.map) {
                    obj.visible = false;
                    return m;
                  }
                  if ('envMapIntensity' in m) m.envMapIntensity = 0.65;
                  if ('roughness' in m && m.roughness < 0.32) m.roughness = 0.42;
                  return m;
                };
                obj.material = Array.isArray(obj.material) ? obj.material.map(fixMat) : fixMat(obj.material);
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

  // Instantiate a static or animated World Prop / First-Person Weapon GLB normalized to targetHeight!
  instantiateProp(key, targetHeight = null, opts = {}) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    const { cfg, asset } = entry;
    const wrapper = new THREE.Group();

    const desiredH = targetHeight || cfg.height || 1.0;
    const maxDim = opts.fitMaxDim
      ? Math.max(asset.size.x, asset.size.y, asset.size.z, 0.05)
      : asset.baseHeight;
    const s = desiredH / maxDim;

    if (opts.staticMesh) {
      // Ultra-fast static prop path: bakes MU_Root matrix & shares GPU geometry/materials (zero SkinnedMesh/Mixer cost!)
      const cloned = new THREE.Group();
      asset.scene.updateMatrixWorld(true);
      asset.scene.traverse(obj => {
        if (obj.isMesh) {
          const m = new THREE.Mesh(obj.geometry, obj.material);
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
      if (obj.isMesh) {
        obj.castShadow = opts.castShadow !== false;
        obj.receiveShadow = opts.receiveShadow !== false;
        if (obj.material) {
          const cloneOne = m => {
            const c = m.clone();
            if (opts.envMapIntensity !== undefined) c.envMapIntensity = opts.envMapIntensity;
            if (opts.roughness !== undefined) c.roughness = opts.roughness;
            if (opts.metalness !== undefined) c.metalness = opts.metalness;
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
    return { group: wrapper, inner: cloned, materials, mixer };
  }

  instantiate(key, targetScale = 1.0, opts = {}) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    const { cfg, asset } = entry;

    const wrapper = new THREE.Group();
    const cloned = SkeletonUtils.clone(asset.scene);

    const hideSet = cfg.hideNodes ? new Set(cfg.hideNodes) : null;
    const tintColor = cfg.tint ? new THREE.Color(cfg.tint) : null;
    const isBoss = opts.shape === 'boss';
    const isMu = !!cfg.isMu;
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
              muUniforms = injectMuEnchantShader(c, {
                uMuTime: { value: 0 },
                uMuLevel: { value: 0.34 },
                uMuColor: { value: opts.accentRgb ? new THREE.Color().setRGB(opts.accentRgb[0], opts.accentRgb[1], opts.accentRgb[2], THREE.SRGBColorSpace) : new THREE.Color(0xffb830) }
              });
            }
            clonedMats.push(c);
            return c;
          };
          obj.material = Array.isArray(obj.material) ? obj.material.map(cloneOne) : cloneOne(obj.material);
        }
      }
    });

    // Normalize character height & snap feet cleanly to y = 0
    const desiredH = (cfg.height || 2.15) * targetScale;
    const s = desiredH / asset.baseHeight;
    cloned.scale.setScalar(s);
    cloned.position.set(-asset.centerX * s, -asset.minY * s, -asset.centerZ * s);
    cloned.rotation.y = cfg.yawOffset || 0;
    wrapper.add(cloned);

    // Attach Authentic MU Online Wings (.glb!) onto Players (or Procedural fallback if not loaded yet)
    // Note: Real MU Bosses (Kundun, Death Angel, Archangel) already include their own authentic MU wings!
    const geos = getSharedGeos();
    let wingSides = null;
    let wingMixer = null;

    if (opts.wings && !isBoss && !key.includes('archangel')) {
      const wingKey = (opts.wingsTier || 2) >= 3 && this.has('wing_storm') ? 'wing_storm'
                    : this.has('wing_dragon') ? 'wing_dragon' : null;
      if (wingKey) {
        const wProp = this.instantiateProp(wingKey, 2.75 * targetScale, { fitMaxDim: true, centerOrigin: true, castShadow: false, animSpeed: 1.05 });
        if (wProp) {
          wProp.group.position.set(0, desiredH * 0.72, -0.22 * targetScale);
          wProp.group.rotation.y = Math.PI;
          wrapper.add(wProp.group);
          wingMixer = wProp.mixer;
        }
      } else {
        const wCol = opts.wingColor || opts.accentRgb || [1.0, 0.78, 0.25];
        const wp = makeWingPair(wCol, geos, 0.95 * targetScale, 5);
        wp.wingRoot.position.set(0, desiredH * 0.66, -0.22 * targetScale);
        wrapper.add(wp.wingRoot);
        wingSides = wp.sides;
      }
    }

    // Skeletal AnimationMixer State Machine (Idle / Walk / Attack / Spin / Spell / Hit)
    let mixer = null;
    const actions = {};
    if (asset.animations.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      const byName = name => asset.animations.find(c => c.name === name);
      const findRx = rx => asset.animations.find(c => rx.test(c.name));

      const idleClip = byName('Idle') || findRx(/idle|stand/i) || asset.animations[0];
      const walkClip = byName('Walk') || byName('Running_A') || findRx(/walk|run/i) || idleClip;
      const atkClip  = (cfg.attackClip && byName(cfg.attackClip))
                    || byName('Attack')
                    || byName('Spin')
                    || byName('Spell')
                    || findRx(/attack|slash|spin|spell/i)
                    || walkClip;
      const hitClip  = byName('Hit') || findRx(/hit|damage/i);

      if (idleClip) actions.idle = mixer.clipAction(idleClip);
      if (walkClip) actions.walk = mixer.clipAction(walkClip);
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
      isMu,
      setCastShadow(enabled) {
        for (const m of shadowMeshes) m.castShadow = enabled;
      },
      update(dt, walkPhase, swingAnim, hitFlash, timeSec = 0) {
        if (mixer) {
          const moved = Math.abs(walkPhase - lastWalkPhase) > 0.0008;
          lastWalkPhase = walkPhase;
          if (moved) moveCooldown = 0.16;
          else moveCooldown = Math.max(0, moveCooldown - dt);

          if (swingAnim > 0.06 && actions.attack) switchAction(actions.attack, 1.45);
          else if (hitFlash > 0.55 && actions.hit) switchAction(actions.hit, 1.3);
          else if (moveCooldown > 0 && actions.walk) switchAction(actions.walk, 1.25);
          else if (actions.idle) switchAction(actions.idle, 0.9);
          mixer.update(dt);
        }

        if (wingMixer) wingMixer.update(dt);
        if (wingSides) {
          const flap = Math.sin(timeSec * 4.2 + walkPhase * 0.5) * 0.22;
          for (const w of wingSides) w.pivot.rotation.y = -w.dir * (0.28 + flap);
        }
        if (muUniforms) muUniforms.uMuTime.value = timeSec;

        for (const m of clonedMats) {
          if (m.emissive) {
            if (hitFlash > 0.01) {
              m.emissive.setRGB(hitFlash * 0.95, hitFlash * 0.20, hitFlash * 0.12);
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
