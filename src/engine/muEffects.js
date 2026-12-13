// Authentic OpenMU Season 6 Visual Effects Engine (Wings, Weapons, +11..+15 Gear Aura, Skills & Map Ambient VFX)
// Directly adapts OpenMu-Client-Babylon's wings.ts, wingObject.ts, weaponSprites.ts, blur.ts, feathers.ts,
// itemSparkle.ts, itemCrackle.ts, spiritSwarm.ts, ambientWeather.ts & skills/* into high-FPS Three.js WebGL2!
import { THREE } from '../../vendor/three-engine.js';
import { addAmbientLayer } from './ambientParticles.js';
import { fadeAdditiveFog, getMuFxTextures } from './muDetailMaps.js';
import { resolveSkillVfxTag } from '../../shared/vfxTags.js';

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();

function makeAdditiveSprite(tex, colorHex, opacity = 0.9) {
  const mat = new THREE.SpriteMaterial({
    map: tex,
    color: colorHex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    onBeforeCompile: fadeAdditiveFog,
    depthWrite: false,
    toneMapped: false
  });
  return new THREE.Sprite(mat);
}

// =========================================================================
// 1. AUTHENTIC OPENMU WING EFFECTS (Bone Flares, Thunder, Feathers & Embers!)
// =========================================================================
const WING_PROFILES = {
  wing_storm: {
    // Exact OpenMU Wing of Storm (ZzzObject.cpp:9914-9963)
    coreBones: [12, 64, 98, 52],
    coreColor: 0xff2818,
    coreScale: 42,
    jointBones: [8, 17, 26, 34, 44, 61, 69, 77, 86, 97, 103, 49],
    jointColor: 0xffa638,
    jointScale: 24,
    thunderBones: [11, 21, 29, 63, 81, 89],
    thunderColor: 0x99ccff,
    emberColor: 0xff7b29,
    featherColor: 0xff5a22,
    particleKind: 'ember_feather',
    count: 20,
    scrollLightning: true
  },
  wing_ceniza_viva: {
    // Set Dragon III — Alas de Ceniza Viva: subtle wrist ember glow + rising volcanic embers (no angel feathers!)
    coreBones: [3, 9],
    coreColor: 0xff5a12,
    coreScale: 24,
    jointBones: [2, 4, 5, 8, 10, 11],
    jointColor: 0xffaa2b,
    jointScale: 14,
    emberColor: 0xff6b1a,
    featherColor: 0xffb83d,
    particleKind: 'ember_only',
    count: 26
  },
  wing_dragon: {
    // Wings of Dragon Lv.2: molten amber/crimson wingtip glow + rising fiery embers & glowing plumes
    coreBones: [6, 18, 44, 58],
    coreColor: 0xff7a1a,
    coreScale: 34,
    jointBones: [12, 24, 34, 50, 64, 72],
    jointColor: 0xffc44d,
    jointScale: 20,
    emberColor: 0xff8c28,
    featherColor: 0xffa838,
    particleKind: 'ember_feather',
    count: 18
  },
  wing_soul: {
    // Wings of Soul Lv.2: azure arcane flares + spinning Shiny02 stars + drifting spirit wisps
    coreBones: [8, 22, 42, 58],
    coreColor: 0x38bdf8,
    coreScale: 34,
    jointBones: [14, 30, 50, 66],
    jointColor: 0x93e2ff,
    jointScale: 22,
    emberColor: 0x38bdf8,
    featherColor: 0xa5f3fc,
    particleKind: 'star_feather',
    count: 18
  },
  wing_eternal: {
    // Wings of Eternal Lv.3: radiant sapphire-gold archmage feathers & starlight sparks
    coreBones: [6, 18, 34, 48],
    coreColor: 0x60a5fa,
    coreScale: 38,
    jointBones: [12, 24, 40, 52],
    jointColor: 0xfde047,
    jointScale: 24,
    emberColor: 0x7dd3fc,
    featherColor: 0xe0f2fe,
    particleKind: 'star_feather',
    count: 20
  },
  wing_spirit: {
    // Wings of Spirit Lv.2: emerald-gold fairy glow + tumbling fairy feathers & pollen
    coreBones: [4, 9, 14, 18],
    coreColor: 0x4ade80,
    coreScale: 32,
    jointBones: [6, 11, 16],
    jointColor: 0xfef08a,
    jointScale: 20,
    emberColor: 0x6ee7b7,
    featherColor: 0xd9f99d,
    particleKind: 'star_feather',
    count: 18
  },
  wing_illusion: {
    // Wings of Illusion Lv.3: iridescent violet-emerald illusion wisps & fluttering feathers
    coreBones: [6, 14, 24, 32],
    coreColor: 0xe879f9,
    coreScale: 36,
    jointBones: [10, 18, 28, 36],
    jointColor: 0x5eead4,
    jointScale: 22,
    emberColor: 0xf0abfc,
    featherColor: 0xc4b5fd,
    particleKind: 'star_feather',
    count: 20
  },
  wing_satan: {
    coreBones: [4, 8, 12, 14],
    coreColor: 0xef4444,
    coreScale: 26,
    jointBones: [6, 10],
    jointColor: 0xff7b3b,
    jointScale: 18,
    emberColor: 0xff5a22,
    featherColor: 0xfb7185,
    particleKind: 'ember_feather',
    count: 12
  },
  wing_heaven: {
    coreBones: [4, 8, 12, 14],
    coreColor: 0x93c5fd,
    coreScale: 26,
    jointBones: [6, 10],
    jointColor: 0xfef9c3,
    jointScale: 18,
    emberColor: 0xbae6fd,
    featherColor: 0xffffff,
    particleKind: 'star_feather',
    count: 12
  },
  wing_fairy: {
    coreBones: [3, 6, 8, 10],
    coreColor: 0x4ade80,
    coreScale: 24,
    jointBones: [5, 9],
    jointColor: 0xfef08a,
    jointScale: 16,
    emberColor: 0x86efac,
    featherColor: 0xfef9c3,
    particleKind: 'star_feather',
    count: 12
  },
  cape_lord: {
    coreBones: [0, 1],
    coreColor: 0xfbbf24,
    coreScale: 16,
    jointBones: [4, 5],
    jointColor: 0x60a5fa,
    jointScale: 12,
    emberColor: 0xfacc15,
    featherColor: 0x93c5fd,
    particleKind: 'star_feather',
    count: 10
  },
  cape_emperor: {
    coreBones: [0, 1],
    coreColor: 0xfde047,
    coreScale: 22,
    jointBones: [2, 3, 4, 5],
    jointColor: 0xf59e0b,
    jointScale: 15,
    emberColor: 0xfde047,
    featherColor: 0xfca5a5,
    particleKind: 'star_feather',
    count: 16
  },
  cape_warrior: {
    coreBones: [0, 1],
    coreColor: 0xfb923c,
    coreScale: 15,
    jointBones: [4, 5],
    jointColor: 0xf97316,
    jointScale: 12,
    emberColor: 0xf97316,
    featherColor: 0xfdba74,
    particleKind: 'ember_feather',
    count: 10
  },
  cape_death: {
    coreBones: [0, 1],
    coreColor: 0xf97316,
    coreScale: 22,
    jointBones: [2, 3, 4, 5],
    jointColor: 0xfef08a,
    jointScale: 15,
    emberColor: 0xef4444,
    featherColor: 0xfb923c,
    particleKind: 'ember_feather',
    count: 16
  },
  wing_curse: {
    coreBones: [0, 3],
    coreColor: 0xd946ef,
    coreScale: 22,
    jointBones: [1, 4],
    jointColor: 0xf0abfc,
    jointScale: 15,
    emberColor: 0xd946ef,
    featherColor: 0xf5d0fe,
    particleKind: 'star_feather',
    count: 12
  },
  wing_despair: {
    coreBones: [0, 1, 3, 4],
    coreColor: 0xe879f9,
    coreScale: 28,
    jointBones: [2, 5],
    jointColor: 0xf472b6,
    jointScale: 18,
    emberColor: 0xe879f9,
    featherColor: 0xf9a8d4,
    particleKind: 'star_feather',
    count: 16
  },
  wing_dimension: {
    coreBones: [0, 1, 3, 4],
    coreColor: 0xf472b6,
    coreScale: 34,
    jointBones: [2, 5],
    jointColor: 0xc084fc,
    jointScale: 22,
    emberColor: 0xf43f5e,
    featherColor: 0xf0abfc,
    particleKind: 'star_feather',
    count: 20
  },
  wing_darkness: {
    coreBones: [0, 1, 3, 4],
    coreColor: 0x8b5cf6,
    coreScale: 28,
    jointBones: [2, 5],
    jointColor: 0x60a5fa,
    jointScale: 18,
    emberColor: 0xa855f7,
    featherColor: 0x818cf8,
    particleKind: 'star_feather',
    count: 16
  },
  wing_ruin: {
    coreBones: [0, 1, 3, 4],
    coreColor: 0xa855f7,
    coreScale: 34,
    jointBones: [2, 5],
    jointColor: 0x38bdf8,
    jointScale: 22,
    thunderBones: [1, 4],
    thunderColor: 0xc084fc,
    emberColor: 0x818cf8,
    featherColor: 0xc4b5fd,
    particleKind: 'star_feather',
    count: 20
  }
};

export function createWingFx(wingScene, heroWrapper, wingKey, plus = 9) {
  const prof = WING_PROFILES[wingKey];
  if (!prof || !wingScene || !heroWrapper) return null;
  // For Ceniza Viva wings, +0..+9 stays grounded dark leather without artificial glow flares;
  // +10..+11 ignites subtle bone ember glow; +12..+15 unleashes rising volcanic embers!
  if (wingKey === 'wing_ceniza_viva' && plus < 10) return null;
  const fx = getMuFxTextures();

  // Collect skinned skeleton bones inside the mounted wing GLB (or custom backpiece FX anchors)
  let bones = [];
  const lightningMats = [];
  const additivePulseMats = [];
  wingScene.traverse(o => {
    if (o.isSkinnedMesh && o.skeleton && bones.length === 0) {
      bones = o.skeleton.bones || [];
    }
    if (o.isMesh && o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        const n = (m.name || '').toLowerCase();
        if (n.includes('lightningblast') && m.map) {
          m.map = m.map.clone();
          m.map.wrapS = THREE.RepeatWrapping;
          m.map.repeat.set(0.25, 1);
          m.map.needsUpdate = true;
          lightningMats.push(m);
        } else if (m.blending === THREE.AdditiveBlending) {
          additivePulseMats.push(m);
        }
      }
    }
  });
  if (bones.length === 0 && Array.isArray(wingScene.userData?.fxBones)) {
    bones = wingScene.userData.fxBones;
  }

  const pickBone = idx => bones.length > 0 ? bones[Math.min(bones.length - 1, Math.max(0, idx))] : null;
  const boneSprites = [];
  const emitBones = [];
  const isEmberOnly = prof.particleKind === 'ember_only';
  const emberIntensity = wingKey === 'wing_ceniza_viva' ? (plus >= 14 ? 1.0 : plus >= 12 ? 0.72 : 0.42) : 1.0;

  // Auto-detect outer left & right wingtip bones so every wing tier glows right at its true animated tips!
  if (bones.length >= 4 && !isEmberOnly) {
    wingScene.updateMatrixWorld(true);
    let minXBone = null, maxXBone = null, minX = Infinity, maxX = -Infinity;
    for (const b of bones) {
      b.getWorldPosition(_vA);
      if (_vA.x < minX) { minX = _vA.x; minXBone = b; }
      if (_vA.x > maxX) { maxX = _vA.x; maxXBone = b; }
    }
    for (const tipBone of [minXBone, maxXBone]) {
      if (!tipBone) continue;
      const sp = makeAdditiveSprite(fx.flare, prof.coreColor, 0.85);
      sp.scale.set(prof.coreScale * 1.35, prof.coreScale * 1.35, 1);
      tipBone.add(sp);
      boneSprites.push({ sprite: sp, baseScale: prof.coreScale * 1.35, phase: tipBone === minXBone ? 0.4 : 2.1, kind: 'core' });
      emitBones.push(tipBone);
    }
  }

  // 1. Core bone flares (OpenMU RenderLinkObject flare01)
  for (const bIdx of (prof.coreBones || [])) {
    const b = pickBone(bIdx);
    if (!b) continue;
    const sp = makeAdditiveSprite(fx.flare, prof.coreColor, (isEmberOnly ? 0.45 : 0.72) * emberIntensity);
    const sc = prof.coreScale * emberIntensity;
    sp.scale.set(sc, sc, 1);
    b.add(sp);
    boneSprites.push({ sprite: sp, baseScale: sc, phase: bIdx * 0.73, kind: 'core' });
    emitBones.push(b);
  }

  // 2. Joint flares / rotating Shiny02 stars
  for (const bIdx of (prof.jointBones || [])) {
    const b = pickBone(bIdx);
    if (!b) continue;
    const isStar = prof.particleKind === 'star_feather';
    const sp = makeAdditiveSprite(isStar ? fx.shiny02 : fx.flare, prof.jointColor, (isEmberOnly ? 0.36 : 0.68) * emberIntensity);
    const sc = prof.jointScale * emberIntensity;
    sp.scale.set(sc, sc, 1);
    b.add(sp);
    boneSprites.push({ sprite: sp, baseScale: sc, phase: bIdx * 1.19, kind: isStar ? 'star' : 'joint' });
    if (emitBones.length < 10) emitBones.push(b);
  }

  // 3. Wing of Storm crackling lightning bolt flashes (ZzzObject.cpp:9928-9940)
  const thunderBolts = [];
  for (const bIdx of (prof.thunderBones || [])) {
    const b = pickBone(bIdx);
    if (!b) continue;
    const sp = makeAdditiveSprite(fx.thunder01, prof.thunderColor || 0x99ccff, 0.0);
    sp.scale.set(44, 44, 1);
    b.add(sp);
    thunderBolts.push({ sprite: sp, life: 0, maxLife: 0.16, cooldown: 0.2 + Math.random() * 1.2 });
  }

  // 4. Shedding feathers & drifting glowing embers/wisps in heroWrapper local space!
  const pGroup = new THREE.Group();
  pGroup.name = 'MU_WingParticles';
  heroWrapper.add(pGroup);

  const particles = [];
  const pCount = isEmberOnly ? Math.max(8, Math.round(prof.count * emberIntensity)) : prof.count;
  for (let i = 0; i < pCount; i++) {
    const isFeather = !isEmberOnly && (i % 3 === 0);
    const tex = isFeather ? fx.feather : ((prof.particleKind === 'ember_feather' || isEmberOnly) ? fx.spark01 : fx.shiny02);
    const col = isFeather ? prof.featherColor : (isEmberOnly && i % 3 === 0 ? prof.featherColor : prof.emberColor);
    const sp = makeAdditiveSprite(tex, col, 0.0);
    sp.frustumCulled = false;
    pGroup.add(sp);
    particles.push({
      sprite: sp,
      isFeather,
      age: Math.random() * 2.2,
      life: 1.4 + Math.random() * 1.4,
      vx: 0, vy: 0, vz: 0,
      swayPhase: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 4.0,
      baseSize: isFeather ? (0.16 + Math.random() * 0.12) : isEmberOnly ? (0.065 + Math.random() * 0.065) : (0.12 + Math.random() * 0.10)
    });
  }

  const respawn = (pt, idx) => {
    pt.age = 0;
    pt.life = pt.isFeather ? (1.7 + Math.random() * 1.3) : (1.0 + Math.random() * 1.1);
    // Spawn directly at one of the live wing bones transformed into heroWrapper space!
    const srcBone = emitBones.length > 0 ? emitBones[idx % emitBones.length] : null;
    if (srcBone) {
      srcBone.getWorldPosition(_vA);
      heroWrapper.worldToLocal(_vA);
      pt.sprite.position.set(
        _vA.x + (Math.random() - 0.5) * (isEmberOnly ? 0.55 : 0.26),
        _vA.y + (Math.random() - 0.5) * (isEmberOnly ? 0.45 : 0.22),
        _vA.z + (Math.random() - 0.5) * 0.22
      );
    } else {
      const side = (idx & 1) ? 1 : -1;
      pt.sprite.position.set(
        side * (0.45 + Math.random() * 0.75),
        1.25 + Math.random() * 0.75,
        -0.25 - Math.random() * 0.35
      );
    }
    if (pt.isFeather) {
      // Exact OpenMU feathers.ts slow sway + graceful tumble fall!
      pt.vx = (Math.random() - 0.5) * 0.24;
      pt.vy = -(0.22 + Math.random() * 0.24);
      pt.vz = -0.18 + (Math.random() - 0.5) * 0.22;
    } else if (prof.particleKind === 'ember_feather' || isEmberOnly) {
      // Fiery Dragon/Storm/Ceniza Viva embers drift upward & outward
      pt.vx = (Math.random() - 0.5) * 0.46;
      pt.vy = 0.36 + Math.random() * 0.58;
      pt.vz = -0.16 + (Math.random() - 0.5) * 0.30;
    } else {
      // Ethereal Soul/Spirit/Illusion starlight motes float softly
      pt.vx = (Math.random() - 0.5) * 0.32;
      pt.vy = 0.10 + Math.random() * 0.30;
      pt.vz = -0.18 + (Math.random() - 0.5) * 0.28;
    }
  };

  let inited = false;
  return {
    update(dt, timeSec) {
      const tms = timeSec * 1000;
      // Animate Wing of Storm 4-frame lightningblast sprite strip (every 160ms)
      if (lightningMats.length) {
        const frame = Math.floor((tms % 640) / 160) * 0.25;
        for (const lm of lightningMats) lm.map.offset.x = frame;
      }
      // Gentle breathing glow on additive wing vein layers (NDW_R, NEWW_R, etc.)
      if (additivePulseMats.length) {
        const breath = 0.78 + 0.22 * Math.sin(timeSec * 3.4);
        for (const am of additivePulseMats) am.opacity = breath;
      }
      // Pulse & spin bone-anchored OpenMU flares/stars
      for (const bs of boneSprites) {
        const pulse = bs.kind === 'core'
          ? (0.82 + 0.24 * Math.abs(Math.sin(timeSec * 3.0 + bs.phase)))
          : (0.72 + 0.34 * Math.abs(Math.sin(timeSec * 4.4 + bs.phase)));
        const sc = bs.baseScale * pulse;
        bs.sprite.scale.set(sc, sc, 1);
        if (bs.kind === 'star') bs.sprite.material.rotation = timeSec * 1.8 + bs.phase;
      }
      // Random Wing of Storm thunder arcs
      for (const tb of thunderBolts) {
        if (tb.life > 0) {
          tb.life -= dt;
          const f = Math.max(0, tb.life / tb.maxLife);
          tb.sprite.material.opacity = f * 0.92;
          const sc = 36 + (1 - f) * 24;
          tb.sprite.scale.set(sc, sc, 1);
        } else {
          tb.cooldown -= dt;
          tb.sprite.material.opacity = 0;
          if (tb.cooldown <= 0) {
            tb.life = tb.maxLife;
            tb.cooldown = 0.45 + Math.random() * 1.45;
            tb.sprite.material.rotation = Math.random() * Math.PI * 2;
          }
        }
      }
      // Update drifting feathers & embers
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        pt.age += dt;
        if (!inited || pt.age >= pt.life) {
          respawn(pt, i);
          if (!inited) pt.age = Math.random() * pt.life * 0.85;
        }
        const u = pt.age / pt.life;
        const fade = u < 0.15 ? (u / 0.15) : (u > 0.55 ? Math.max(0, 1 - (u - 0.55) / 0.45) : 1.0);
        const sway = pt.isFeather ? Math.cos(pt.swayPhase + pt.age * 2.6) * 0.24 : (isEmberOnly ? Math.sin(pt.swayPhase + pt.age * 3.2) * 0.12 : 0);
        pt.sprite.position.x += (pt.vx + sway) * dt;
        pt.sprite.position.y += pt.vy * dt;
        pt.sprite.position.z += pt.vz * dt;
        pt.sprite.material.rotation += pt.rotSpeed * dt;
        pt.sprite.material.opacity = fade * (pt.isFeather ? 0.78 : 0.85) * emberIntensity;
        const sc = pt.baseSize * (pt.isFeather ? (0.85 + 0.2 * Math.sin(pt.age * 4)) : (0.65 + 0.55 * fade));
        pt.sprite.scale.set(sc * (pt.isFeather ? 0.65 : 1), sc, 1);
      }
      inited = true;
    },
    dispose() {
      heroWrapper.remove(pGroup);
      for (const pt of particles) pt.sprite.material.dispose();
      for (const bs of boneSprites) bs.sprite.material.dispose();
      for (const tb of thunderBolts) tb.sprite.material.dispose();
    }
  };
}

// =========================================================================
// 2. AUTHENTIC OPENMU WEAPON SPRITES & LIVE 3D SWING RIBBON TRAIL (blur.ts!)
// =========================================================================
export function createWeaponFx(itemScene, heroWrapper, itemKey = '', plus = 0, isOffhand = false) {
  if (!itemScene) return null;
  const fx = getMuFxTextures();
  const k = String(itemKey || '').toLowerCase();

  // Measure the weapon's exact local bounding box inside MU_Root (cm space) to anchor glints & trail hilt/tip!
  const muRoot = itemScene.getObjectByName('MU_Root') || itemScene;
  muRoot.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const tmpBox = new THREE.Box3();
  muRoot.traverse(o => {
    if (o.isMesh && o.geometry) {
      o.geometry.computeBoundingBox();
      if (o.geometry.boundingBox) {
        tmpBox.copy(o.geometry.boundingBox);
        box.union(tmpBox);
      }
    }
  });
  if (box.isEmpty()) box.set(new THREE.Vector3(-8, -140, -10), new THREE.Vector3(8, 20, 10));

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  // Longest axis is typically Y (swords/staffs: tip at min.y ~ -190, hilt near 0) or Z (bows/shields)
  const longY = size.y >= size.z && size.y >= size.x;
  const hiltPt = new THREE.Object3D();
  const tipPt = new THREE.Object3D();
  if (longY) {
    hiltPt.position.set(center.x, box.max.y - size.y * 0.22, center.z);
    tipPt.position.set(center.x, box.min.y + size.y * 0.04, center.z);
  } else {
    hiltPt.position.set(center.x, center.y, box.max.z - size.z * 0.2);
    tipPt.position.set(center.x, center.y, box.min.z + size.z * 0.05);
  }
  muRoot.add(hiltPt, tipPt);

  // Attach iconic OpenMU weapon sprites (divine_sword_of_archangel.ts, bone_blade.ts, staff_of_kundun.ts, grand_soul_shield.ts!)
  const sprites = [];
  const addPoint = (t, tex, col, baseScale, kind = 'flare', offsetX = 0) => {
    const sp = makeAdditiveSprite(tex, col, 0.85);
    sp.position.lerpVectors(hiltPt.position, tipPt.position, t);
    sp.position.x += offsetX;
    sp.scale.set(baseScale, baseScale, 1);
    muRoot.add(sp);
    sprites.push({ sprite: sp, baseScale, kind, phase: t * 6.28 + offsetX });
  };

  if (k.includes('ceniza')) {
    // Set Dragon III — Ceniza Viva sword & shield: grounded medieval steel at +0..+9, living volcanic embers at +10..+15!
    if (plus >= 10) {
      const fScale = plus >= 14 ? 1.0 : plus >= 12 ? 0.78 : 0.55;
      if (k.includes('shd_')) {
        const sp = makeAdditiveSprite(fx.flare, 0xff5a12, 0.65 * fScale);
        sp.position.set(center.x + 12, center.y - 8, center.z + 6);
        sp.scale.set(28 * fScale, 28 * fScale, 1);
        muRoot.add(sp);
        sprites.push({ sprite: sp, baseScale: 28 * fScale, kind: 'flicker', phase: 0.5 });
      } else {
        addPoint(0.14, fx.flare, 0xff6b1a, 24 * fScale, 'flicker');
        if (plus >= 12) addPoint(0.55, fx.flame01, 0xff7b22, 22 * fScale, 'flicker');
        if (plus >= 14) addPoint(0.86, fx.spark01, 0xffc84a, 24 * fScale, 'flicker');
      }
    }
  } else if (k.includes('archangel')) {
    // OpenMU archangelGlint: warm crimson-gold Flare + twinkling diamond Shiny02 along blade!
    for (const t of [0.22, 0.48, 0.72, 0.94]) {
      addPoint(t, fx.flare, 0xff6b28, 34, 'arch_flare', 4);
      addPoint(t, fx.shiny02, 0xfff5d0, 26, 'arch_star', -4);
    }
  } else if (k.includes('bone_blade') || k.includes('explosion') || k.includes('daybreak') || k.includes('balrog')) {
    // OpenMU bone_blade.ts: glowing amber-red Impack03 at hilt sides + fiery Flame01 at tip!
    addPoint(0.15, fx.impack03, 0xff5522, 28, 'flicker', 10);
    addPoint(0.15, fx.impack03, 0xff5522, 28, 'flicker', -10);
    addPoint(0.88, fx.flame01, 0xff8830, 34, 'flicker');
  } else if (k.includes('kundun') || k.includes('staff') || k.includes('viper') || k.includes('platina') || k.includes('stick')) {
    // OpenMU staff_of_kundun.ts: pulsing sapphire Flare + twin counter-rotating Shiny02 stars on staff crown!
    const col = k.includes('redwing') || k.includes('stick') ? 0xe879f9 : 0x38bdf8;
    addPoint(0.92, fx.flare, col, 42, 'pulse');
    addPoint(0.92, fx.shiny02, 0xe0f2fe, 30, 'spin_cw');
    addPoint(0.92, fx.shiny02, 0xe0f2fe, 30, 'spin_ccw');
    addPoint(0.68, fx.flare, col, 24, 'pulse');
  } else if (k.includes('rune_blade') || k.includes('dark_reign')) {
    addPoint(0.50, fx.flare, 0x7c3aed, 32, 'pulse');
    addPoint(0.90, fx.shiny02, 0x93c5fd, 26, 'spin_cw');
  } else if (k.includes('shd_')) {
    // OpenMU grand_soul_shield.ts: glowing emblem star + flare!
    const col = k.includes('grandsoul') || k.includes('elemental') ? 0x60a5fa : 0xffb347;
    const sp1 = makeAdditiveSprite(fx.flare, col, 0.78);
    sp1.position.copy(center);
    sp1.scale.set(34, 34, 1);
    const sp2 = makeAdditiveSprite(fx.shiny02, 0xffffff, 0.76);
    sp2.position.copy(center);
    sp2.scale.set(24, 24, 1);
    muRoot.add(sp1, sp2);
    sprites.push({ sprite: sp1, baseScale: 34, kind: 'pulse', phase: 0 });
    sprites.push({ sprite: sp2, baseScale: 24, kind: 'spin_cw', phase: 1.5 });
  } else if (plus >= 9) {
    // High-enchant (+9..+15) weapon tip sparkle
    const col = plus >= 13 ? 0xffd24d : 0x7dd3fc;
    addPoint(0.88, fx.flare, col, 26, 'pulse');
    addPoint(0.88, fx.shiny02, 0xffffff, 20, 'spin_cw');
  }

  // Live 3D OpenMU Weapon Swing Ribbon Trail (SwordEff.jpg — blur.ts!) for primary weapons!
  let trailMesh = null;
  let trailPos = null;
  let trailMat = null;
  const TRAIL_SEGS = 12;
  let trailActive = false;
  if (!isOffhand && heroWrapper && !k.includes('bow')) {
    const geo = new THREE.BufferGeometry();
    trailPos = new Float32Array(TRAIL_SEGS * 2 * 3);
    const uvs = new Float32Array(TRAIL_SEGS * 2 * 2);
    const cols = new Float32Array(TRAIL_SEGS * 2 * 3);
    const idx = [];
    for (let i = 0; i < TRAIL_SEGS; i++) {
      const u = i / (TRAIL_SEGS - 1);
      const fade = Math.pow(1 - u, 1.35);
      uvs[i * 4] = u; uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1;
      cols[i * 6] = fade; cols[i * 6 + 1] = fade; cols[i * 6 + 2] = fade;
      cols[i * 6 + 3] = fade; cols[i * 6 + 4] = fade; cols[i * 6 + 5] = fade;
      if (i < TRAIL_SEGS - 1) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    geo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.setIndex(idx);
    trailMat = new THREE.MeshBasicMaterial({
      map: fx.swordEff,
      color: k.includes('ceniza') ? 0xff5a12 : k.includes('archangel') ? 0xffd27a : k.includes('rune') ? 0xa78bfa : 0xff944d,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      onBeforeCompile: fadeAdditiveFog,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    trailMesh = new THREE.Mesh(geo, trailMat);
    trailMesh.frustumCulled = false;
    trailMesh.visible = false;
    heroWrapper.add(trailMesh);
  }

  return {
    update(dt, timeSec, swingAnim = 0, attackColor = null) {
      for (const s of sprites) {
        if (s.kind === 'arch_flare') {
          const lum = 0.70 + 0.30 * Math.sin(timeSec * 8.0 + s.phase);
          const sc = s.baseScale * lum;
          s.sprite.scale.set(sc, sc, 1);
          s.sprite.material.opacity = 0.55 + 0.25 * lum;
        } else if (s.kind === 'arch_star') {
          // Twinkling diamond star glint (1 frame in 3 flash vibe, smoothed)
          const tw = Math.pow(Math.max(0, Math.sin(timeSec * 7.5 + s.phase * 3.1)), 3.0);
          const sc = s.baseScale * (0.4 + 0.9 * tw);
          s.sprite.scale.set(sc, sc, 1);
          s.sprite.material.opacity = 0.2 + 0.8 * tw;
          s.sprite.material.rotation = timeSec * 2.6 + s.phase;
        } else if (s.kind === 'flicker') {
          const fl = 0.72 + 0.28 * Math.sin(timeSec * 14.0 + s.phase);
          s.sprite.scale.set(s.baseScale * fl, s.baseScale * fl, 1);
          s.sprite.material.opacity = 0.55 + 0.3 * fl;
        } else if (s.kind === 'spin_cw') {
          s.sprite.material.rotation = timeSec * 2.4 + s.phase;
        } else if (s.kind === 'spin_ccw') {
          s.sprite.material.rotation = -timeSec * 2.4 - s.phase;
        } else {
          const pl = 0.78 + 0.24 * Math.sin(timeSec * 3.6 + s.phase);
          s.sprite.scale.set(s.baseScale * pl, s.baseScale * pl, 1);
        }
      }

      if (trailMesh && heroWrapper) {
        if (swingAnim > 0.04) {
          hiltPt.getWorldPosition(_vA);
          tipPt.getWorldPosition(_vB);
          heroWrapper.worldToLocal(_vA);
          heroWrapper.worldToLocal(_vB);
          if (!trailActive) {
            for (let i = 0; i < TRAIL_SEGS; i++) {
              trailPos[i * 6] = _vA.x; trailPos[i * 6 + 1] = _vA.y; trailPos[i * 6 + 2] = _vA.z;
              trailPos[i * 6 + 3] = _vB.x; trailPos[i * 6 + 4] = _vB.y; trailPos[i * 6 + 5] = _vB.z;
            }
            trailActive = true;
          } else {
            trailPos.copyWithin(6, 0, (TRAIL_SEGS - 1) * 6);
            trailPos[0] = _vA.x; trailPos[1] = _vA.y; trailPos[2] = _vA.z;
            trailPos[3] = _vB.x; trailPos[4] = _vB.y; trailPos[5] = _vB.z;
          }
          if (attackColor) trailMat.color.set(attackColor);
          trailMat.opacity = Math.min(0.92, swingAnim * 1.45);
          trailMesh.geometry.attributes.position.needsUpdate = true;
          trailMesh.visible = true;
        } else {
          trailActive = false;
          trailMesh.visible = false;
        }
      }
    },
    dispose() {
      for (const s of sprites) s.sprite.material.dispose();
      if (trailMesh && heroWrapper) {
        heroWrapper.remove(trailMesh);
        trailMesh.geometry.dispose();
        trailMat.dispose();
      }
    }
  };
}

// =========================================================================
// 3. AUTHENTIC OPENMU +11..+15 GEAR SPARKLE & +12..+15 CENIZA VIVA EMBER AURA!
// =========================================================================
export function createArmorAuraFx(heroWrapper, maxPlus = 0, accentHex = '#ffd24d', isCeniza = false) {
  // Ceniza Viva 5-Stage Evolution: particles begin at +12..+13 and peak dynamically at +14..+15!
  const minPlus = isCeniza ? 12 : 11;
  if (!heroWrapper || maxPlus < minPlus) return null;
  const fx = getMuFxTextures();
  const group = new THREE.Group();
  group.name = 'MU_GearAura';
  heroWrapper.add(group);

  const count = isCeniza ? (maxPlus >= 14 ? 24 : 14) : (maxPlus >= 13 ? 14 : 8);
  const motes = [];
  for (let i = 0; i < count; i++) {
    const col = isCeniza
      ? (i % 3 === 0 ? 0xffc84a : i % 3 === 1 ? 0xff6b1a : 0xff3b0a)
      : (maxPlus >= 13 ? 0xffd54f : new THREE.Color(accentHex));
    const tex = isCeniza ? (i % 4 === 0 ? fx.flare : fx.spark01) : (i % 2 === 0 ? fx.shiny02 : fx.spark01);
    const sp = makeAdditiveSprite(tex, col, 0.85);
    sp.frustumCulled = false;
    group.add(sp);
    motes.push({
      sprite: sp,
      angle: (i / count) * Math.PI * 2,
      radius: isCeniza ? (0.34 + (i % 5) * 0.14) : (0.42 + (i % 3) * 0.16),
      height: Math.random() * 2.1,
      speedY: isCeniza ? (0.55 + Math.random() * 0.65) : (0.45 + Math.random() * 0.45),
      orbitSpd: (i % 2 === 0 ? 1 : -1) * (isCeniza ? (0.55 + Math.random() * 0.65) : (1.2 + Math.random() * 0.8)),
      size: isCeniza ? (0.055 + Math.random() * 0.065) : (0.11 + Math.random() * 0.09)
    });
  }

  return {
    update(dt, timeSec) {
      for (const m of motes) {
        m.height += m.speedY * dt;
        if (m.height > (isCeniza ? 2.35 : 2.15)) m.height = 0.08;
        m.angle += m.orbitSpd * dt;
        const u = (m.height - 0.08) / (isCeniza ? 2.27 : 2.07);
        const fade = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
        const drift = isCeniza ? Math.sin(timeSec * 2.2 + m.angle * 2) * 0.08 : 0;
        m.sprite.position.set(Math.cos(m.angle) * (m.radius + drift), m.height, Math.sin(m.angle) * (m.radius + drift));
        m.sprite.material.rotation = timeSec * 2.4 + m.angle;
        m.sprite.material.opacity = fade * (maxPlus >= 14 ? 0.92 : maxPlus >= 13 ? 0.82 : 0.65);
        const sc = m.size * (0.65 + 0.55 * fade);
        m.sprite.scale.set(sc, sc, 1);
      }
    },
    dispose() {
      heroWrapper.remove(group);
      for (const m of motes) m.sprite.material.dispose();
    }
  };
}

// =========================================================================
// 4. AUTHENTIC OPENMU SKILL VFX RENDERER (All 7 MU Classes!)
// =========================================================================
export class MuSkillVfxRenderer {
  constructor(vfxGroup) {
    this.vfxGroup = vfxGroup;
    this.fx = getMuFxTextures();
    this.instances = new Map(); // vfxObj -> { group, update(prog, alpha, timeSec, dt), dispose() }
    this.sharedGeos = {
      disc: new THREE.PlaneGeometry(2, 2),
      slashArc: new THREE.RingGeometry(0.52, 1.0, 28, 1, -0.7, 2.2),
      icicle: new THREE.ConeGeometry(0.20, 1.45, 5),
      meteor: new THREE.IcosahedronGeometry(0.62, 1),
      barrier: new THREE.IcosahedronGeometry(1.45, 1),
      boltCard: new THREE.PlaneGeometry(0.65, 4.8),
      lanceCard: new THREE.PlaneGeometry(0.85, 3.6),
      arrowCard: new THREE.PlaneGeometry(0.32, 1.9)
    };
    this.sharedGeos.disc.rotateX(-Math.PI / 2);
    this.sharedGeos.slashArc.rotateX(-Math.PI / 2);
    this.sharedGeos.icicle.rotateX(Math.PI); // tip pointing DOWN!
    this.sharedGeos.lanceCard.rotateX(-Math.PI / 2);
    this.sharedGeos.arrowCard.rotateX(-Math.PI / 2);
  }

  _addMat(tex, color, opacity = 0.9, doubleSide = true) {
    return new THREE.MeshBasicMaterial({
      map: tex,
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      onBeforeCompile: fadeAdditiveFog,
      depthWrite: false,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      toneMapped: false
    });
  }

  _buildEffect(v) {
    const grp = new THREE.Group();
    const col = new THREE.Color().setRGB(v.rgb[0], v.rgb[1], v.rgb[2]);
    const fx = this.fx;
    const mats = [];
    const geos = [];
    const tag = resolveSkillVfxTag(v);
    const radius = v.radius || 5.5;
    const yaw = v.yaw || 0;

    // ---- A. DARK WIZARD: EVIL SPIRIT (6 swirling spectral dragons with JointSpirit01!) ----
    if (tag === 'evilspirit' || tag === 'redstorm') {
      const isRed = tag === 'redstorm';
      const mainCol = isRed ? new THREE.Color(0xff2a55) : new THREE.Color(0x6b4cff);
      const headCol = isRed ? new THREE.Color(0xff99aa) : new THREE.Color(0xc4b5fd);
      const circleMat = this._addMat(fx.magicCircle, mainCol, 0.85);
      mats.push(circleMat);
      const groundSigil = new THREE.Mesh(this.sharedGeos.disc, circleMat);
      groundSigil.position.y = 0.14;
      grp.add(groundSigil);

      const dragons = [];
      for (let d = 0; d < 6; d++) {
        const segs = 12;
        const pos = new Float32Array(segs * 2 * 3);
        const uvs = new Float32Array(segs * 2 * 2);
        const idx = [];
        for (let s = 0; s < segs; s++) {
          const u = s / (segs - 1);
          uvs[s * 4] = u; uvs[s * 4 + 1] = 0;
          uvs[s * 4 + 2] = u; uvs[s * 4 + 3] = 1;
          if (s < segs - 1) { const a = s * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        g.setIndex(idx);
        geos.push(g);
        const m = this._addMat(fx.jointSpirit, mainCol, 0.92);
        mats.push(m);
        const ribbon = new THREE.Mesh(g, m);
        ribbon.frustumCulled = false;
        const head = makeAdditiveSprite(fx.flare, headCol, 0.95);
        head.scale.set(1.35, 1.35, 1);
        mats.push(head.material);
        grp.add(ribbon, head);
        dragons.push({ ribbon, pos, head, baseA: (d / 6) * Math.PI * 2, dir: d % 2 === 0 ? 1 : -1, hBias: 0.7 + (d % 3) * 0.55 });
      }
      return {
        group: grp,
        update(prog, alpha, timeSec) {
          groundSigil.scale.setScalar(radius * (0.35 + prog * 0.75));
          groundSigil.rotation.y = timeSec * 2.2;
          circleMat.opacity = alpha * 0.72;
          for (const dr of dragons) {
            for (let s = 0; s < 12; s++) {
              const pLag = Math.max(0, prog - s * 0.045);
              const r = 0.6 + pLag * radius * 1.05;
              const ang = dr.baseA + dr.dir * (pLag * 5.6 + Math.sin(pLag * 8.0 + dr.baseA) * 0.45);
              const y = dr.hBias + Math.sin(pLag * 9.0 + dr.baseA) * 0.65;
              const halfW = (1 - s / 12) * 0.48 + 0.08;
              const cx = Math.cos(ang) * r;
              const cz = Math.sin(ang) * r;
              dr.pos[s * 6]     = cx; dr.pos[s * 6 + 1] = y - halfW; dr.pos[s * 6 + 2] = cz;
              dr.pos[s * 6 + 3] = cx; dr.pos[s * 6 + 4] = y + halfW; dr.pos[s * 6 + 5] = cz;
              if (s === 0) dr.head.position.set(cx, y, cz);
            }
            dr.ribbon.geometry.attributes.position.needsUpdate = true;
            dr.ribbon.material.opacity = alpha * 0.92;
            dr.head.material.opacity = alpha;
          }
        },
        dispose() {
          for (const g of geos) g.dispose();
          for (const m of mats) m.dispose();
        }
      };
    }

    // ---- B. DARK KNIGHT: TWISTING SLASH / CYCLONE / FLAME STRIKE / POWER SLASH ----
    if (tag === 'twisting' || tag === 'cyclone' || tag === 'flamestrike' || tag === 'powerslash' || tag === 'fireslash') {
      const bladeTex = tag === 'powerslash' ? fx.kwave : fx.swordEff;
      const arcMat1 = this._addMat(bladeTex, col, 0.95);
      const arcMat2 = this._addMat(fx.kwave, new THREE.Color(0xffd260), 0.85);
      const ringMat = this._addMat(fx.shockwave, col, 0.85);
      mats.push(arcMat1, arcMat2, ringMat);

      const arc1 = new THREE.Mesh(this.sharedGeos.slashArc, arcMat1);
      const arc2 = new THREE.Mesh(this.sharedGeos.slashArc, arcMat2);
      arc2.rotation.y = Math.PI;
      const shock = new THREE.Mesh(this.sharedGeos.disc, ringMat);
      shock.position.y = 0.22;
      grp.add(arc1, arc2, shock);

      // Orbiting blade embers / fire sparks
      const sparks = [];
      for (let i = 0; i < 10; i++) {
        const sp = makeAdditiveSprite(i % 2 === 0 ? fx.flame01 : fx.spark01, col, 0.9);
        mats.push(sp.material);
        grp.add(sp);
        sparks.push({ sp, a0: (i / 10) * Math.PI * 2, h: 0.45 + (i % 3) * 0.45 });
      }
      return {
        group: grp,
        update(prog, alpha) {
          const spin = yaw + prog * (tag === 'twisting' ? Math.PI * 4.5 : Math.PI * 2.2);
          const r = 1.2 + prog * Math.min(radius, 7.2);
          arc1.position.y = 1.05;
          arc1.scale.setScalar(r);
          arc1.rotation.y = spin;
          arc2.position.y = 1.32;
          arc2.scale.setScalar(r * 0.88);
          arc2.rotation.y = spin + Math.PI;
          arcMat1.opacity = alpha * 0.96;
          arcMat2.opacity = alpha * 0.85;
          shock.scale.setScalar(r * 0.92);
          shock.rotation.y = -spin * 0.5;
          ringMat.opacity = alpha * 0.65;
          for (const s of sparks) {
            const ang = s.a0 + spin * 1.15;
            const sr = r * 0.82;
            s.sp.position.set(Math.cos(ang) * sr, s.h + prog * 0.7, Math.sin(ang) * sr);
            s.sp.scale.setScalar(0.85 * (1 - prog * 0.4));
            s.sp.material.opacity = alpha * 0.9;
          }
        },
        dispose() { for (const m of mats) m.dispose(); }
      };
    }

    // ---- C. DARK KNIGHT: DEATH STAB / FAIRY ELF: PENETRATION (Piercing Lightning Lance!) ----
    if (tag === 'deathstab' || tag === 'stab' || tag === 'penetration' || tag === 'pierce') {
      const lanceMat = this._addMat(fx.piercing, col, 0.95);
      const thMat = this._addMat(fx.jointThunder, new THREE.Color(0xfff0b0), 0.9);
      const swMat = this._addMat(fx.shockwave, col, 0.88);
      mats.push(lanceMat, thMat, swMat);
      const lance1 = new THREE.Mesh(this.sharedGeos.lanceCard, lanceMat);
      const lance2 = new THREE.Mesh(this.sharedGeos.lanceCard, thMat);
      lance2.rotation.z = Math.PI * 0.5;
      const beamGrp = new THREE.Group();
      beamGrp.position.y = 1.25;
      beamGrp.rotation.y = yaw;
      beamGrp.add(lance1, lance2);

      const impactShock = new THREE.Mesh(this.sharedGeos.disc, swMat);
      impactShock.position.y = 0.25;
      const burst = makeAdditiveSprite(fx.impack03, col, 0.95);
      burst.position.y = 1.25;
      mats.push(burst.material);
      grp.add(beamGrp, impactShock, burst);
      return {
        group: grp,
        update(prog, alpha) {
          beamGrp.scale.set(1 + prog * 0.4, 1, 0.8 + prog * 1.6);
          lanceMat.opacity = alpha;
          thMat.opacity = alpha * 0.9;
          impactShock.scale.setScalar(0.6 + prog * 3.4);
          swMat.opacity = alpha * 0.85;
          const bsc = 1.4 + prog * 2.4;
          burst.scale.set(bsc, bsc, 1);
          burst.material.opacity = alpha;
          burst.material.rotation = prog * 4.5;
        },
        dispose() { for (const m of mats) m.dispose(); }
      };
    }

    // ---- D. DARK WIZARD: METEORITE / FIRE BURST / CHAOTIC DISEIER (Sky Meteor + Crater Explosion!) ----
    if (tag === 'meteor' || tag === 'fireburst' || tag === 'chaotic' || tag === 'darkfire') {
      const mMat = new THREE.MeshBasicMaterial({ map: fx.fire01, color: 0xff8830, toneMapped: false });
      const tailSp = makeAdditiveSprite(fx.flame01, 0xff6a1a, 0.95);
      const expSp = makeAdditiveSprite(fx.explosion, 0xffaa44, 0.0);
      const swMat = this._addMat(fx.shockwave, 0xff6018, 0.0);
      const crMat = this._addMat(fx.magicGround, 0xff4510, 0.0);
      const smSp = makeAdditiveSprite(fx.smoke, 0x554438, 0.0);
      mats.push(mMat, tailSp.material, expSp.material, swMat, crMat, smSp.material);

      const rock = new THREE.Mesh(this.sharedGeos.meteor, mMat);
      const shock = new THREE.Mesh(this.sharedGeos.disc, swMat);
      shock.position.y = 0.18;
      const crater = new THREE.Mesh(this.sharedGeos.disc, crMat);
      crater.position.y = 0.10;
      grp.add(rock, tailSp, expSp, shock, crater, smSp);

      const sparks = [];
      for (let i = 0; i < 8; i++) {
        const sp = makeAdditiveSprite(fx.spark01, 0xffb347, 0.0);
        mats.push(sp.material);
        grp.add(sp);
        sparks.push({ sp, a: (i / 8) * Math.PI * 2, spd: 2.2 + (i % 3) * 1.1 });
      }
      return {
        group: grp,
        update(prog, _alpha) {
          const dropT = Math.min(1, prog / 0.36);
          if (prog < 0.40) {
            // Blazing meteor descending at 20° angle (exact OpenMU meteorite/index.ts!)
            const h = (1 - dropT) * 9.5 + 0.6;
            const ox = (1 - dropT) * 3.2;
            rock.visible = true;
            rock.position.set(ox, h, 0);
            rock.rotation.set(prog * 12, prog * 9, 0);
            tailSp.visible = true;
            tailSp.position.set(ox + 0.35, h + 0.85, 0);
            tailSp.scale.set(2.4, 3.2, 1);
            tailSp.material.opacity = 0.92;
          } else {
            rock.visible = false;
            tailSp.visible = false;
            const imp = (prog - 0.36) / 0.64;
            const impA = Math.max(0, 1 - imp);
            expSp.position.set(0, 1.1 + imp * 1.4, 0);
            expSp.scale.setScalar(2.4 + imp * 3.6);
            expSp.material.opacity = impA;
            shock.scale.setScalar(1.0 + imp * Math.max(4.5, radius * 0.9));
            swMat.opacity = impA * 0.92;
            crater.scale.setScalar(2.8 + imp * 1.4);
            crMat.opacity = impA * 0.82;
            smSp.position.set(0, 0.6 + imp * 2.5, 0);
            smSp.scale.setScalar(2.0 + imp * 3.4);
            smSp.material.opacity = impA * 0.55;
            for (const s of sparks) {
              s.sp.position.set(Math.cos(s.a) * imp * s.spd * 2.2, 0.4 + Math.sin(imp * Math.PI) * 2.6, Math.sin(s.a) * imp * s.spd * 2.2);
              s.sp.scale.setScalar(0.55 * impA + 0.15);
              s.sp.material.opacity = impA;
            }
          }
        },
        dispose() { for (const m of mats) m.dispose(); }
      };
    }

    // ---- E. DARK WIZARD: ICE STORM / FAIRY ELF: ICE ARROW (Raining Ice Shards + Frost Rune!) ----
    if (tag === 'icestorm' || tag === 'icearrow' || tag === 'ice') {
      const frostCol = new THREE.Color(0x70e8ff);
      const runeMat = this._addMat(fx.magicCircle, frostCol, 0.85);
      const swMat = this._addMat(fx.shockwave, 0xbef4ff, 0.82);
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0x99f0ff, emissive: 0x38bdf8, emissiveIntensity: 1.4, roughness: 0.15, metalness: 0.35, transparent: true, opacity: 0.9
      });
      mats.push(runeMat, swMat, iceMat);
      const rune = new THREE.Mesh(this.sharedGeos.disc, runeMat);
      rune.position.y = 0.14;
      const shock = new THREE.Mesh(this.sharedGeos.disc, swMat);
      shock.position.y = 0.22;
      grp.add(rune, shock);

      const shardCount = tag === 'icestorm' ? 10 : 3;
      const shards = [];
      for (let i = 0; i < shardCount; i++) {
        const mesh = new THREE.Mesh(this.sharedGeos.icicle, iceMat);
        const a = (i / shardCount) * Math.PI * 2 + (i % 2) * 0.3;
        const dist = tag === 'icestorm' ? (0.8 + ((i * 37) % 100) / 100 * (radius * 0.72)) : (i * 0.45);
        const delay = (i % 4) * 0.08;
        const halo = makeAdditiveSprite(fx.flare, 0x7dd3fc, 0.75);
        mats.push(halo.material);
        grp.add(mesh, halo);
        shards.push({ mesh, halo, x: Math.cos(a) * dist, z: Math.sin(a) * dist, delay });
      }
      return {
        group: grp,
        update(prog, alpha, timeSec) {
          rune.scale.setScalar(Math.max(2.6, radius * 0.88));
          rune.rotation.y = timeSec * 1.8;
          runeMat.opacity = alpha * 0.82;
          shock.scale.setScalar(0.8 + prog * Math.max(3.5, radius * 0.95));
          swMat.opacity = alpha * 0.65;
          iceMat.opacity = alpha * 0.92;
          for (const sh of shards) {
            const u = Math.max(0, Math.min(1, (prog - sh.delay) / (1 - sh.delay)));
            const fall = Math.min(1, u * 2.2);
            const y = (1 - fall) * 8.5 + 0.55;
            sh.mesh.position.set(sh.x, y, sh.z);
            sh.mesh.rotation.y = timeSec * 4 + sh.delay * 10;
            sh.halo.position.set(sh.x, Math.max(0.4, y - 0.3), sh.z);
            sh.halo.scale.setScalar(fall >= 1 ? (1.2 + (u - 0.45) * 1.8) : 0.9);
            sh.halo.material.opacity = alpha * 0.75;
          }
        },
        dispose() { for (const m of mats) m.dispose(); }
      };
    }

    // ---- F. GIGANTIC STORM / CHAIN LIGHTNING / DARK FLASH (Jagged Multi-Bolt Lightning Strikes!) ----
    if (tag === 'gigantic' || tag === 'chain' || tag === 'darkflash' || tag === 'lightning') {
      const boltMat = this._addMat(fx.jointThunder, col, 0.95);
      const swMat = this._addMat(fx.shockwave, col, 0.88);
      mats.push(boltMat, swMat);
      const shock = new THREE.Mesh(this.sharedGeos.disc, swMat);
      shock.position.y = 0.2;
      grp.add(shock);

      const bolts = [];
      const bCount = tag === 'gigantic' ? 7 : 4;
      for (let i = 0; i < bCount; i++) {
        const bGrp = new THREE.Group();
        const a = (i / bCount) * Math.PI * 2;
        const r = i === 0 ? 0 : (1.4 + (i % 3) * (radius * 0.28));
        bGrp.position.set(Math.cos(a) * r, 2.4, Math.sin(a) * r);
        const c1 = new THREE.Mesh(this.sharedGeos.boltCard, boltMat);
        const c2 = new THREE.Mesh(this.sharedGeos.boltCard, boltMat);
        c2.rotation.y = Math.PI * 0.5;
        const flash = makeAdditiveSprite(fx.flare, 0xe0f7ff, 0.9);
        flash.position.y = -2.1;
        mats.push(flash.material);
        bGrp.add(c1, c2, flash);
        grp.add(bGrp);
        bolts.push({ bGrp, flash, phase: i * 1.7 });
      }
      return {
        group: grp,
        update(prog, alpha, timeSec) {
          shock.scale.setScalar(1.0 + prog * Math.max(4.5, radius));
          swMat.opacity = alpha * 0.82;
          boltMat.opacity = alpha * (0.68 + 0.32 * Math.abs(Math.sin(timeSec * 38)));
          for (const b of bolts) {
            b.bGrp.rotation.y = timeSec * 12 + b.phase;
            b.bGrp.scale.set(1 + prog * 0.45, 1.35, 1 + prog * 0.45);
            b.flash.scale.setScalar(1.8 * alpha + 0.4);
            b.flash.material.opacity = alpha;
          }
        },
        dispose() { for (const m of mats) m.dispose(); }
      };
    }

    // ---- G. RAGEFUL BLOW / EARTHSHAKE / DRAGON ROAR (Earth Fissure + Fiery Shockwave + Fire Plumes!) ----
    if (tag === 'rageful' || tag === 'earthshake' || tag === 'dragonroar' || tag === 'quake') {
      const groundMat = this._addMat(fx.magicGround, col, 0.92);
      const swMat = this._addMat(fx.shockwave, new THREE.Color(0xffd255), 0.92);
      mats.push(groundMat, swMat);
      const fissure = new THREE.Mesh(this.sharedGeos.disc, groundMat);
      fissure.position.y = 0.14;
      const shock = new THREE.Mesh(this.sharedGeos.disc, swMat);
      shock.position.y = 0.28;
      grp.add(fissure, shock);

      const plumes = [];
      for (let i = 0; i < 8; i++) {
        const sp = makeAdditiveSprite(i % 2 === 0 ? fx.flame01 : fx.fire01, col, 0.95);
        mats.push(sp.material);
        grp.add(sp);
        plumes.push({ sp, a: (i / 8) * Math.PI * 2 });
      }
      return {
        group: grp,
        update(prog, alpha) {
          const r = 1.0 + prog * Math.max(5.5, radius);
          fissure.scale.setScalar(r * 0.88);
          groundMat.opacity = alpha * 0.88;
          shock.scale.setScalar(r * 1.05);
          swMat.opacity = alpha * 0.92;
          for (const p of plumes) {
            const pr = r * 0.62;
            p.sp.position.set(Math.cos(p.a) * pr, 0.6 + prog * 2.1, Math.sin(p.a) * pr);
            p.sp.scale.set(1.25 * (1 - prog * 0.35), 1.9 * (0.7 + prog * 0.6), 1);
            p.sp.material.opacity = alpha * 0.92;
          }
        },
        dispose() { for (const m of mats) m.dispose(); }
      };
    }

    // ---- H. FAIRY ELF: TRIPLE SHOT / MULTI-SHOT (Fan Volley of Streaking Emerald-Gold Arrows!) ----
    if (tag === 'tripleshot' || tag === 'multishot' || tag === 'arrow') {
      const aMat = this._addMat(fx.piercing, col, 0.95);
      mats.push(aMat);
      const fanAngles = tag === 'multishot' ? [-0.52, -0.31, -0.11, 0.11, 0.31, 0.52] : [-0.22, 0, 0.22];
      const arrows = [];
      for (const da of fanAngles) {
        const aGrp = new THREE.Group();
        const mesh = new THREE.Mesh(this.sharedGeos.arrowCard, aMat);
        const tip = makeAdditiveSprite(fx.flare, 0xd9f99d, 0.9);
        tip.scale.set(0.75, 0.75, 1);
        mats.push(tip.material);
        aGrp.add(mesh, tip);
        aGrp.rotation.y = yaw + da;
        grp.add(aGrp);
        arrows.push({ aGrp, dirX: Math.sin(yaw + da), dirZ: Math.cos(yaw + da) });
      }
      return {
        group: grp,
        update(prog, alpha) {
          const travel = prog * Math.max(9.0, radius * 1.45);
          aMat.opacity = alpha;
          for (const ar of arrows) {
            ar.aGrp.position.set(ar.dirX * travel, 1.35, ar.dirZ * travel);
          }
        },
        dispose() { for (const m of mats) m.dispose(); }
      };
    }

    // ---- I. BUFFS / HEALS / SOUL BARRIER / TELEPORT / LEVEL UP (Runic Magic_Circle1 + Rising Stars!) ----
    if (tag === 'soulbarrier' || tag === 'heal' || tag === 'swell' || tag === 'elvenbuff' || tag === 'critaura' || tag === 'fortress' || tag === 'teleport' || tag === 'pillar' || tag.startsWith('aura')) {
      const sigilMat = this._addMat(fx.magicCircle, col, 0.9);
      const energyMat = this._addMat(fx.jointEnergy, col, 0.72);
      mats.push(sigilMat, energyMat);
      const sigil = new THREE.Mesh(this.sharedGeos.disc, sigilMat);
      sigil.position.y = 0.14;
      grp.add(sigil);

      let dome = null;
      if (tag === 'soulbarrier' || tag === 'fortress') {
        const dMat = new THREE.MeshBasicMaterial({
          color: col, wireframe: true, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false
        });
        mats.push(dMat);
        dome = new THREE.Mesh(this.sharedGeos.barrier, dMat);
        dome.position.y = 1.25;
        grp.add(dome);
      }

      const stars = [];
      for (let i = 0; i < 10; i++) {
        const sp = makeAdditiveSprite(i % 2 === 0 ? fx.shiny02 : fx.flare, col, 0.9);
        mats.push(sp.material);
        grp.add(sp);
        stars.push({ sp, a: (i / 10) * Math.PI * 2, r: 0.9 + (i % 3) * 0.45 });
      }
      return {
        group: grp,
        update(prog, alpha, timeSec) {
          const r = Math.max(2.2, radius * 0.68) * (0.75 + prog * 0.35);
          sigil.scale.setScalar(r);
          sigil.rotation.y = timeSec * 2.4;
          sigilMat.opacity = alpha * 0.9;
          if (dome) {
            dome.rotation.y = timeSec * 2.6;
            dome.rotation.x = timeSec * 1.1;
            dome.material.opacity = alpha * 0.72;
          }
          for (const s of stars) {
            const ang = s.a + prog * 3.8;
            s.sp.position.set(Math.cos(ang) * s.r, 0.25 + prog * 3.6 + (s.r * 0.3), Math.sin(ang) * s.r);
            s.sp.scale.setScalar(0.55 * alpha + 0.18);
            s.sp.material.rotation = timeSec * 4 + s.a;
            s.sp.material.opacity = alpha * 0.95;
          }
        },
        dispose() { for (const m of mats) m.dispose(); }
      };
    }

    // ---- J. GENERIC HIGH-DETAIL RING / ORB / HIT IMPACT (Uses Shockwave / Flare / Shiny02!) ----
    if (v.kind === 'ring') {
      const rMat = this._addMat(fx.shockwave, col, 0.9);
      mats.push(rMat);
      const disc = new THREE.Mesh(this.sharedGeos.disc, rMat);
      disc.position.y = 0.22;
      grp.add(disc);
      return {
        group: grp,
        update(prog, alpha, timeSec) {
          disc.scale.setScalar(0.8 + prog * radius);
          disc.rotation.y = timeSec * 3.2;
          rMat.opacity = alpha * 0.88;
        },
        dispose() { for (const m of mats) m.dispose(); }
      };
    }

    // Crisp magical orb / impact flare + star burst (Energy Ball, Drain Life, Dark Raven, basic hits!)
    const coreSp = makeAdditiveSprite(fx.flare, col, 0.95);
    const starSp = makeAdditiveSprite(fx.shiny02, 0xffffff, 0.9);
    const sparkSp = makeAdditiveSprite(fx.impack03, col, 0.85);
    mats.push(coreSp.material, starSp.material, sparkSp.material);
    grp.add(coreSp, starSp, sparkSp);
    return {
      group: grp,
      update(prog, alpha, timeSec) {
        const sc = (v.scale || 1.0) * (0.9 + prog * 1.1);
        coreSp.scale.set(sc * 1.8, sc * 1.8, 1);
        coreSp.material.opacity = alpha * 0.95;
        starSp.scale.set(sc * 1.35, sc * 1.35, 1);
        starSp.material.rotation = timeSec * 6.5;
        starSp.material.opacity = alpha * 0.9;
        sparkSp.scale.set(sc * 1.5, sc * 1.5, 1);
        sparkSp.material.rotation = -timeSec * 4.5;
        sparkSp.material.opacity = alpha * 0.78;
      },
      dispose() { for (const m of mats) m.dispose(); }
    };
  }

  sync(vfxList, timeSec, dt = 0.016, opts = null) {
    const reducedFlash = !!opts?.reducedFlash;
    const focus = opts?.focusPos || null;
    const maxDist2 = opts?.quality === 'low' ? 38 * 38 : 68 * 68;
    const alive = new Set();
    for (const v of (vfxList || [])) {
      // Plan §6.V: trim far decorative sparks first under low quality while keeping active combat clear
      if (focus && !v.important) {
        const dx = v.x - focus.x;
        const dz = v.z - focus.z;
        if (dx * dx + dz * dz > maxDist2) continue;
      }
      alive.add(v);
      let inst = this.instances.get(v);
      if (!inst) {
        inst = this._buildEffect(v);
        this.vfxGroup.add(inst.group);
        this.instances.set(v, inst);
      }
      const prog = Math.max(0, Math.min(1, 1 - v.life / Math.max(0.01, v.maxLife)));
      const baseAlpha = Math.max(0, 1 - prog);
      // Reduced-flashes accessibility / clarity mode moderates bright bursts while preserving silhouettes
      const alpha = reducedFlash ? baseAlpha * 0.56 : baseAlpha;
      inst.group.position.set(v.x, v.y, v.z);
      inst.update(prog, alpha, timeSec, dt);
    }
    for (const [v, inst] of this.instances.entries()) {
      if (!alive.has(v)) {
        this.vfxGroup.remove(inst.group);
        inst.dispose();
        this.instances.delete(v);
      }
    }
  }

  clear() {
    for (const inst of this.instances.values()) {
      this.vfxGroup.remove(inst.group);
      inst.dispose();
    }
    this.instances.clear();
  }
}

// =========================================================================
// 5. AUTHENTIC OPENMU MAP AMBIENT EFFECTS (All 13 MU Season 6 Maps!)
// =========================================================================
export function buildMuMapAmbientFx(zone, zoneGroup, fx = getMuFxTextures()) {
  const root = new THREE.Group();
  root.name = `MU_MapAmbient_${zone.id}`;
  root.userData.zoneOwned = true;
  zoneGroup.add(root);

  const zid = zone.id;
  const updaters = [];

  const addParticleLayer = spec => updaters.push(addAmbientLayer(root, zid, spec));

  // --- ZONE-SPECIFIC AUTHENTIC OPENMU RECIPES ---
  if (zid === 'lorencia') {
    // OpenMU LORENCIA_LEAVES (World1/leaf01.OZT drifting along -X wind!) + warm golden dust motes
    addParticleLayer({ count: 180, tex: fx.leafLorencia, color: 0xffe8cc, size: 0.44, opacity: 0.92, additive: false, vx: -2.4, vy: -0.45, vz: 0.25, sway: 0.85, gusts: true });
    addParticleLayer({ count: 140, tex: fx.flare, color: 0xffc864, size: 0.28, opacity: 0.48, additive: true, vx: -0.4, vy: 0.28, vz: 0.15, sway: 0.55 });
  } else if (zid === 'noria') {
    // OpenMU NORIA_PETALS (World4/leaf01.OZT!) + dancing emerald/gold fairy fireflies!
    addParticleLayer({ count: 180, tex: fx.leafNoria, color: 0xffffff, size: 0.46, opacity: 0.92, additive: false, vx: -1.8, vy: -0.35, vz: 0.35, sway: 0.95, gusts: true });
    addParticleLayer({ count: 180, tex: fx.shiny02, color: 0x6ee7b7, size: 0.42, opacity: 0.82, additive: true, vx: 0.2, vy: 0.42, vz: -0.2, sway: 1.2 });
  } else if (zid === 'devias') {
    // OpenMU SNOW_SQUALLS (World3/leaf01.OZT snowflakes!) + icy crystal shimmer
    addParticleLayer({ count: 320, tex: fx.snowDevias, color: 0xeef8ff, size: 0.46, opacity: 0.9, additive: false, vx: -1.6, vy: -2.1, vz: 0.7, sway: 0.9, gusts: true });
    addParticleLayer({ count: 110, tex: fx.shiny02, color: 0xbae6fd, size: 0.34, opacity: 0.55, additive: true, vx: -0.9, vy: -0.6, vz: 0.3, sway: 0.6 });
  } else if (zid === 'atlans') {
    // OpenMU ATLANS_DRIFT (World8/leaf01.OZJ marine snow!) + backlit 4-part ATLANS_BUBBLES + underwater sunbeam shafts!
    addParticleLayer({ count: 240, tex: fx.leafAtlans, color: 0x99e8ff, size: 0.32, opacity: 0.55, additive: true, vx: -0.75, vy: 0.14, vz: 0.25, sway: 0.75 });
    addParticleLayer({ count: 140, tex: fx.bubble, color: 0xd8f8ff, size: 0.54, opacity: 0.86, additive: true, vx: -0.15, vy: 1.45, vz: 0.1, sway: 0.45 });

    // Underwater translucent caustic light-shaft ribbons descending from the ocean surface!
    const shaftGeo = new THREE.PlaneGeometry(5.5, 28);
    const shaftMat = new THREE.MeshBasicMaterial({
      map: fx.cloudLight,
      color: 0x38d8f8,
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      onBeforeCompile: fadeAdditiveFog,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const shafts = [];
    for (let i = 0; i < 8; i++) {
      const s = new THREE.Mesh(shaftGeo, shaftMat);
      const a = (i / 8) * Math.PI * 2;
      const dist = 10 + (i % 3) * 11;
      s.position.set(Math.cos(a) * dist, 12, Math.sin(a) * dist);
      s.rotation.set(0.18, a, 0.22);
      s.userData.zoneOwned = true;
      root.add(s);
      shafts.push({ mesh: s, ox: Math.cos(a) * dist, oz: Math.sin(a) * dist, phase: i * 0.9 });
    }
    updaters.push((_dt, timeSec, fxPos, fzPos) => {
      shaftMat.opacity = 0.11 + 0.05 * Math.sin(timeSec * 1.1);
      for (const sh of shafts) {
        sh.mesh.position.x = fxPos + sh.ox + Math.sin(timeSec * 0.4 + sh.phase) * 2.5;
        sh.mesh.position.z = fzPos + sh.oz + Math.cos(timeSec * 0.35 + sh.phase) * 2.5;
      }
    });
  } else if (zid === 'icarus') {
    // OpenMU Icarus: multi-layered luminous drifting cloudLight cloud decks + celestial starlight!
    addParticleLayer({ count: 220, tex: fx.shiny02, color: 0xbae6fd, size: 0.44, opacity: 0.82, additive: true, vx: -0.6, vy: 0.22, vz: 0.2, sway: 0.65 });
    const cloudGeo = new THREE.PlaneGeometry(38, 38);
    cloudGeo.rotateX(-Math.PI / 2);
    const cloudMat = new THREE.MeshBasicMaterial({
      map: fx.cloudLight,
      color: 0x88c8ff,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      onBeforeCompile: fadeAdditiveFog,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const clouds = [];
    for (let i = 0; i < 10; i++) {
      const c = new THREE.Mesh(cloudGeo, cloudMat);
      const a = (i / 10) * Math.PI * 2;
      const r = 14 + (i % 3) * 16;
      c.position.set(Math.cos(a) * r, -1.8 + (i % 3) * 2.4, Math.sin(a) * r);
      c.rotation.y = a;
      c.userData.zoneOwned = true;
      root.add(c);
      clouds.push({ mesh: c, ox: Math.cos(a) * r, oz: Math.sin(a) * r, phase: i });
    }
    updaters.push((_dt, timeSec, fxPos, fzPos) => {
      for (const cl of clouds) {
        cl.mesh.position.x = fxPos + cl.ox + Math.sin(timeSec * 0.14 + cl.phase) * 8.0;
        cl.mesh.position.z = fzPos + cl.oz + Math.cos(timeSec * 0.12 + cl.phase) * 6.0;
      }
    });
  } else if (zid === 'tarkan') {
    // Low wind-driven sand sheets and much smaller sunlit grains share a gust cycle.
    addParticleLayer({ kind: 'sand', count: 128, tex: fx.smoke, color: 0xe6ad66, size: 6.2, opacity: 0.40,
      additive: false, boxX: 68, boxY: 2.4, minY: 0.18, vx: 4.8, vy: 0.08, vz: 1.2, sway: 0.57, gusts: true });
    addParticleLayer({ count: 210, tex: fx.flare, color: 0xffd28b, size: 0.22, opacity: 0.64,
      boxX: 56, boxY: 7.5, vx: 5.6, vy: 0.14, vz: 1.4, sway: 0.86, gusts: true });
  } else if (zid === 'dungeon' || zid === 'losttower' || zid === 'bloodcastle' || zid === 'loren_pvp') {
    // Volcanic/crypt rising molten embers (Spark01) + drifting dark smoke wisps (MAP_SMOKE1)
    addParticleLayer({ count: 220, tex: fx.spark01, color: 0xff7b28, size: 0.38, opacity: 0.88, additive: true, vx: 0.35, vy: 1.15, vz: -0.25, sway: 0.75 });
    addParticleLayer({ kind: 'smoke', count: 95, tex: fx.smoke, color: 0x503734, size: 2.8, opacity: 0.35, boxY: 9, additive: false, vx: 0.4, vy: 0.55, vz: 0.2, sway: 0.45 });
  } else if (zid === 'elbeland') {
    // Elbeland: violet-rose drifting petals + arcane starlight spores
    addParticleLayer({ count: 170, tex: fx.leafNoria, color: 0xf0abfc, size: 0.44, opacity: 0.88, additive: false, vx: -1.4, vy: -0.32, vz: 0.35, sway: 0.85, gusts: true });
    addParticleLayer({ count: 180, tex: fx.shiny02, color: 0xd8b4fe, size: 0.42, opacity: 0.78, additive: true, vx: 0.1, vy: 0.36, vz: -0.1, sway: 0.95 });
  } else {
    // Kalima / Kanturu: swirling cyan/violet arcane motes + plasma sparks
    const mainHex = zid === 'kanturu' ? 0x38bdf8 : 0xa855f7;
    addParticleLayer({ count: 220, tex: fx.spark03, color: mainHex, size: 0.42, opacity: 0.84, additive: true, vx: -0.45, vy: 0.55, vz: 0.35, sway: 0.9 });
    addParticleLayer({ count: 120, tex: fx.shiny02, color: 0x7dd3fc, size: 0.36, opacity: 0.72, additive: true, vx: 0.3, vy: 0.32, vz: -0.2, sway: 0.75 });
  }

  return {
    root,
    update(dt, timeSec, focusX, focusZ, quality, budgetScale = 1.0) {
      for (const fn of updaters) fn(dt, timeSec, focusX, focusZ, quality, budgetScale);
    },
    dispose() {
      const seenGeos = new Set();
      const seenMats = new Set();
      root.traverse(obj => {
        if (obj.geometry && !seenGeos.has(obj.geometry)) {
          seenGeos.add(obj.geometry);
          obj.geometry.dispose?.();
        }
        if (obj.material) {
          const ms = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of ms) {
            if (m && !seenMats.has(m)) {
              seenMats.add(m);
              m.dispose?.();
            }
          }
        }
      });
      if (root.parent) root.parent.remove(root);
    }
  };
}
