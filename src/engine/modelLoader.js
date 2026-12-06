// Production GLTF/GLB Asset Container for Authentic MU Online Season 6 Models
// Features: URL deduplication, per-zone lazy preloading, real MU bone-attached Wings, Prop & Weapon instantiation, Skeletal AnimationMixer
import { THREE, GLTFLoader, SkeletonUtils } from '../../vendor/three-engine.js';
import { getSharedGeos, makeWingPair, injectMuEnchantShader } from './characterRig.js';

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

export class ModelLibrary {
  constructor(maxAnisotropy = 8) {
    this.loader = new GLTFLoader();
    this.maxAnisotropy = maxAnisotropy;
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
                  if (m.map) {
                    m.map.anisotropy = this.maxAnisotropy;
                    m.map.needsUpdate = true;
                  }
                  // MU Online Season 6 RENDER_BRIGHT black-keyed additive textures (Archangel wings, Elf wings, Forge fire, Selupan mane, Shield aura, Streetlamp glow)
                  if (/^(ju01_r|lpwing|serufanhair_r|fire_0[23]|gra|streetlight_brightness)/i.test(name) && m.map) {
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

    // Grounded soft Ambient Occlusion contact shadow beneath every hero, NPC, monster & boss
    const aoShadow = getContactShadow();
    const aoR = Math.max(0.75, Math.min(3.6, desiredH * (isBoss ? 0.52 : 0.42)));
    aoShadow.scale.setScalar(aoR);
    aoShadow.position.y = 0.03;
    wrapper.add(aoShadow);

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

    // Attach Authentic MU Online 3D Weapons & Shield onto Player Hand Bones (3rd-Person [V] & Multiplayer!)
    if (opts.isPlayer) {
      const mountRawItem = (boneName, itemKey) => {
        const entryItem = this.cache.get(itemKey);
        if (!entryItem) return;
        let targetBone = null;
        cloned.traverse(o => { if (o.name === boneName) targetBone = o; });
        if (!targetBone) return;
        const holder = new THREE.Group();
        // Extract meshes directly under MU_Root (bone is already in MU Z-up cm space!)
        entryItem.asset.scene.traverse(obj => {
          if (obj.isMesh && obj.visible) {
            const m = new THREE.Mesh(obj.geometry, obj.material);
            m.castShadow = true;
            m.receiveShadow = true;
            holder.add(m);
          }
        });
        targetBone.add(holder);
      };
      const wt = opts.weaponType || 'sword_shield';
      if (wt === 'sword_shield') {
        mountRawItem('knife_gdf', 'item_sword');
        mountRawItem('hand_bofdgne01', 'item_shield');
      } else if (wt === 'runeblade' || wt === 'claws') {
        mountRawItem('knife_gdf', 'item_sword');
      } else if (wt === 'staff' || wt === 'scepter' || wt === 'stick_book') {
        mountRawItem('knife_gdf', 'item_staff');
      } else if (wt === 'bow') {
        mountRawItem('hand_bofdgne01', 'item_bow');
      }
    }

    // Skeletal AnimationMixer State Machine (Idle / Walk / Attack / Attack2 / Spin / Slam / Stab / Spell / Bow / Hit)
    let mixer = null;
    const actions = {};
    if (asset.animations.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      const byName = name => asset.animations.find(c => c.name === name);
      const findRx = rx => asset.animations.find(c => rx.test(c.name));

      const idleClip = byName('Idle') || findRx(/idle|stand/i) || asset.animations[0];
      const walkClip = byName('Walk') || byName('Running_A') || findRx(/walk|run/i) || idleClip;
      const atkClip  = byName('Attack') || (cfg.attackClip && byName(cfg.attackClip)) || findRx(/attack|slash/i) || walkClip;
      const atk2Clip = byName('Attack2') || atkClip;
      const spinClip = byName('Spin') || atkClip;
      const slamClip = byName('Slam') || atkClip;
      const stabClip = byName('Stab') || atkClip;
      const spellClip = byName('Spell') || atkClip;
      const bowClip  = byName('Bow') || atkClip;
      const hitClip  = byName('Hit') || findRx(/hit|damage/i);

      const bindOneShot = clip => {
        if (!clip) return null;
        const a = mixer.clipAction(clip);
        a.setLoop(THREE.LoopOnce, 1);
        a.clampWhenFinished = false;
        return a;
      };

      if (idleClip) actions.idle = mixer.clipAction(idleClip);
      if (walkClip) actions.walk = mixer.clipAction(walkClip);
      actions.attack  = bindOneShot(atkClip);
      actions.attack2 = bindOneShot(atk2Clip);
      actions.spin    = bindOneShot(spinClip);
      actions.slam    = bindOneShot(slamClip);
      actions.stab    = bindOneShot(stabClip);
      actions.spell   = bindOneShot(spellClip);
      actions.bow     = bindOneShot(bowClip);
      if (hitClip) actions.hit = bindOneShot(hitClip);

      actions.idle?.play();
    }

    let currentAction = actions.idle || null;
    let activeAttackAction = null;
    let lastWalkPhase = 0;
    let moveCooldown = 0;
    let lastAttackSeq = -1;
    let lastSwingAnim = 0;

    const switchAction = (next, speed = 1.0, fade = 0.12, forceRestart = false) => {
      if (!next) return;
      next.timeScale = speed;
      if (next === currentAction && !forceRestart) return;
      if (currentAction && currentAction !== next) currentAction.fadeOut(fade);
      next.reset().setEffectiveTimeScale(speed).setEffectiveWeight(1).fadeIn(fade).play();
      currentAction = next;
    };

    const pickAttackAction = (style, seq) => {
      if (style === 'spin') return actions.spin || actions.attack;
      if (style === 'slam') return actions.slam || actions.attack;
      if (style === 'stab') return actions.stab || actions.attack;
      if (style === 'spell' || style === 'buff') return actions.spell || actions.attack;
      if (style === 'bow') return actions.bow || actions.attack;
      return (seq % 2 === 1 && actions.attack2) ? actions.attack2 : actions.attack;
    };

    return {
      group: wrapper,
      isGlb: true,
      isMu,
      setCastShadow(enabled) {
        for (const m of shadowMeshes) m.castShadow = enabled;
      },
      update(dt, walkPhase, swingAnim, hitFlash, timeSec = 0, attackStyle = 'slash', attackSeq = 0) {
        if (mixer) {
          const moved = Math.abs(walkPhase - lastWalkPhase) > 0.0008;
          lastWalkPhase = walkPhase;
          if (moved) moveCooldown = 0.16;
          else moveCooldown = Math.max(0, moveCooldown - dt);

          const seqTriggered = attackSeq > 0 && attackSeq !== lastAttackSeq;
          const swingRose = swingAnim > lastSwingAnim + 0.25;
          lastSwingAnim = swingAnim;

          if ((seqTriggered || swingRose) && swingAnim > 0.05) {
            lastAttackSeq = attackSeq;
            const atkAct = pickAttackAction(attackStyle, attackSeq);
            if (atkAct) {
              activeAttackAction = atkAct;
              const spd = attackStyle === 'spin' ? 1.25 : attackStyle === 'slam' ? 1.15 : 1.18;
              switchAction(atkAct, spd, 0.06, true);
            }
          } else if (swingAnim > 0.05 && activeAttackAction) {
            // Keep active one-shot attack animation playing smoothly to completion!
          } else {
            activeAttackAction = null;
            if (hitFlash > 0.65 && actions.hit) switchAction(actions.hit, 1.25, 0.08);
            else if (moveCooldown > 0 && actions.walk) switchAction(actions.walk, 1.15, 0.10);
            else if (actions.idle) switchAction(actions.idle, 0.85, 0.14);
          }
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
