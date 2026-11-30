// Real .glb / .gltf 3D Model Registry & AnimationMixer Wrapper (Three.js GLTFLoader + SkeletonUtils)
import { THREE, GLTFLoader, SkeletonUtils } from '../../vendor/three-engine.js';

export class ModelLibrary {
  constructor() {
    this.loader = new GLTFLoader();
    this.manifest = {};
    this.cache = new Map();     // key -> { scene, animations, height, yawOffset }
    this.loading = new Set();
    this.onModelReady = null;
    this.loadManifest();
  }

  async loadManifest() {
    try {
      const base = (location.pathname.endsWith('/')
        ? location.pathname
        : location.pathname.replace(/\/[^/]*$/, '/')).replace(/\/dist\/$/, '/');
      const res = await fetch(`${base}assets/models/manifest.json`, { cache: 'no-cache' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.models && typeof data.models === 'object') {
        this.manifest = data.models;
        for (const [key, cfg] of Object.entries(this.manifest)) {
          if (cfg && cfg.url) this.preload(key, cfg);
        }
      }
    } catch {
      // Optional manifest — procedural PBR rigs seamlessly cover all entities
    }
  }

  preload(key, cfg) {
    if (this.cache.has(key) || this.loading.has(key)) return;
    this.loading.add(key);
    this.loader.load(
      cfg.url,
      gltf => {
        this.loading.delete(key);
        const root = gltf.scene;
        root.traverse(obj => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (obj.material) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if ('envMapIntensity' in m) m.envMapIntensity = 1.25;
              }
            }
          }
        });
        this.cache.set(key, {
          scene: root,
          animations: gltf.animations || [],
          height: cfg.height || 2.1,
          yawOffset: cfg.yawOffset || 0
        });
        this.onModelReady?.(key);
      },
      undefined,
      () => {
        this.loading.delete(key);
      }
    );
  }

  // Runtime custom GLB loader (e.g. drag & drop or File API testing!)
  async loadFromFile(key, file, height = 2.1, yawOffset = 0) {
    const url = URL.createObjectURL(file);
    return new Promise((resolve, reject) => {
      this.loader.load(
        url,
        gltf => {
          URL.revokeObjectURL(url);
          const root = gltf.scene;
          root.traverse(obj => {
            if (obj.isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          this.cache.set(key, {
            scene: root,
            animations: gltf.animations || [],
            height,
            yawOffset
          });
          this.onModelReady?.(key);
          resolve(true);
        },
        undefined,
        err => {
          URL.revokeObjectURL(url);
          reject(err);
        }
      );
    });
  }

  has(key) {
    return this.cache.has(key);
  }

  instantiate(key, targetScale = 1.0) {
    const entry = this.cache.get(key);
    if (!entry) return null;

    const wrapper = new THREE.Group();
    const cloned = SkeletonUtils.clone(entry.scene);

    // Auto-normalize height and snap feet cleanly to y = 0
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const h = Math.max(0.01, size.y);
    const desiredH = entry.height * targetScale;
    const s = desiredH / h;
    cloned.scale.multiplyScalar(s);
    cloned.position.set(-center.x * s, -box.min.y * s, -center.z * s);
    cloned.rotation.y = entry.yawOffset || 0;
    wrapper.add(cloned);

    let mixer = null;
    const actions = {};
    if (entry.animations.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      const findClip = rx => entry.animations.find(c => rx.test(c.name));
      const idleClip = findClip(/idle|stand|breath/i) || entry.animations[0];
      const walkClip = findClip(/walk|run|move/i) || idleClip;
      const atkClip  = findClip(/attack|slash|hit|cast|punch/i) || walkClip;
      if (idleClip) actions.idle = mixer.clipAction(idleClip);
      if (walkClip) actions.walk = mixer.clipAction(walkClip);
      if (atkClip)  actions.attack = mixer.clipAction(atkClip);
      actions.idle?.play();
    }

    let currentAction = actions.idle || null;
    const switchAction = next => {
      if (!next || next === currentAction) return;
      next.reset().fadeIn(0.16).play();
      currentAction?.fadeOut(0.16);
      currentAction = next;
    };

    return {
      group: wrapper,
      isGlb: true,
      update(dt, walkPhase, swingAnim, hitFlash) {
        if (mixer) {
          if (swingAnim > 0.05 && actions.attack) switchAction(actions.attack);
          else if (walkPhase > 0.01 && actions.walk) switchAction(actions.walk);
          else if (actions.idle) switchAction(actions.idle);
          mixer.update(dt);
        }
        cloned.traverse(obj => {
          if (obj.isMesh && obj.material && 'emissive' in obj.material) {
            if (hitFlash > 0.01) {
              obj.material.emissive.setRGB(hitFlash * 0.9, hitFlash * 0.2, hitFlash * 0.15);
            }
          }
        });
      }
    };
  }
}
