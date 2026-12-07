// Three.js Articulated Fantasy Character, Dragon, Raid Boss, MU Wings & First-Person Weapon Sculptor
import { THREE } from '../../vendor/three-engine.js';

let _geos = null;

function createBeveledSwordGeo() {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(0.072, 0.04);
  s.lineTo(0.088, 0.22); // flared ricasso
  s.lineTo(0.068, 0.78);
  s.lineTo(0.048, 0.94);
  s.lineTo(0, 1.14);     // razor tip
  s.lineTo(-0.048, 0.94);
  s.lineTo(-0.068, 0.78);
  s.lineTo(-0.088, 0.22);
  s.lineTo(-0.072, 0.04);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 2
  });
  geo.translate(0, 0, -0.007);
  geo.computeVertexNormals();
  return geo;
}

function createCrossguardGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.26, 0.08);
  s.quadraticCurveTo(-0.14, 0.01, -0.05, 0.03);
  s.lineTo(0, 0.07);
  s.lineTo(0.05, 0.03);
  s.quadraticCurveTo(0.14, 0.01, 0.26, 0.08);
  s.quadraticCurveTo(0.17, -0.04, 0.06, -0.04);
  s.lineTo(0, -0.065);
  s.lineTo(-0.06, -0.04);
  s.quadraticCurveTo(-0.17, -0.04, -0.26, 0.08);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2
  });
  geo.translate(0, 0, -0.019);
  geo.computeVertexNormals();
  return geo;
}

function createKiteShieldGeo() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.34);
  s.quadraticCurveTo(0.16, 0.34, 0.25, 0.28);
  s.quadraticCurveTo(0.26, 0.04, 0.19, -0.14);
  s.quadraticCurveTo(0.11, -0.29, 0, -0.39);
  s.quadraticCurveTo(-0.11, -0.29, -0.19, -0.14);
  s.quadraticCurveTo(-0.26, 0.04, -0.25, 0.28);
  s.quadraticCurveTo(-0.16, 0.34, 0, 0.34);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.024,
    bevelSize: 0.022,
    bevelSegments: 3
  });
  // Slight cylindrical curvature for an authentic medieval kite shield
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setZ(i, z - x * x * 0.42);
  }
  geo.computeVertexNormals();
  return geo;
}

function createFeatherBladeGeo(len = 1.35, width = 0.21) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.quadraticCurveTo(len * 0.28, width * 0.85, len * 0.72, width * 0.42);
  s.lineTo(len, 0);
  s.quadraticCurveTo(len * 0.65, -width * 0.42, len * 0.22, -width * 0.36);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2
  });
  geo.translate(0, 0, -0.009);
  geo.computeVertexNormals();
  return geo;
}

function createCurvedHornGeo() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, 0.26, -0.06),
    new THREE.Vector3(0.22, 0.54, -0.18),
    new THREE.Vector3(0.32, 0.84, -0.10),
    new THREE.Vector3(0.26, 1.06, 0.06)
  ]);
  const geo = new THREE.TubeGeometry(curve, 14, 0.09, 8, false);
  // Taper radius gracefully toward tip
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getY(i) / 1.08));
    const pt = curve.getPoint(t);
    const shrink = 1.0 - t * 0.86;
    pos.setXYZ(
      i,
      pt.x + (pos.getX(i) - pt.x) * shrink,
      pt.y + (pos.getY(i) - pt.y) * shrink,
      pt.z + (pos.getZ(i) - pt.z) * shrink
    );
  }
  geo.computeVertexNormals();
  return geo;
}

function createBowGeo() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.60, 0.06),
    new THREE.Vector3(0, -0.42, -0.18),
    new THREE.Vector3(0, -0.18, -0.26),
    new THREE.Vector3(0,  0.00, -0.21),
    new THREE.Vector3(0,  0.18, -0.26),
    new THREE.Vector3(0,  0.42, -0.18),
    new THREE.Vector3(0,  0.60, 0.06)
  ]);
  return new THREE.TubeGeometry(curve, 24, 0.028, 10, false);
}

function createBreastplateGeo() {
  const pts = [
    new THREE.Vector2(0.01, -0.42),
    new THREE.Vector2(0.24, -0.40),
    new THREE.Vector2(0.28, -0.18),
    new THREE.Vector2(0.36,  0.18),
    new THREE.Vector2(0.33,  0.38),
    new THREE.Vector2(0.18,  0.44),
    new THREE.Vector2(0.01,  0.44)
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.scale(1.06, 1.0, 0.72);
  geo.computeVertexNormals();
  return geo;
}

function createCapeGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.26, 0);
  s.lineTo(0.26, 0);
  s.lineTo(0.42, -1.08);
  s.lineTo(0.16, -0.96);
  s.lineTo(0, -1.16);
  s.lineTo(-0.16, -0.96);
  s.lineTo(-0.42, -1.08);
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

export function getSharedGeos() {
  if (_geos) return _geos;
  _geos = {
    swordBlade: createBeveledSwordGeo(),
    crossguard: createCrossguardGeo(),
    kiteShield: createKiteShieldGeo(),
    featherLong: createFeatherBladeGeo(1.42, 0.22),
    featherMed:  createFeatherBladeGeo(1.16, 0.19),
    featherShort: createFeatherBladeGeo(0.86, 0.16),
    horn: createCurvedHornGeo(),
    bow: createBowGeo(),
    breastplate: createBreastplateGeo(),
    cape: createCapeGeo(),
    pauldron: new THREE.SphereGeometry(0.22, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
    limb: new THREE.CapsuleGeometry(0.12, 0.44, 6, 12),
    boot: new THREE.BoxGeometry(0.22, 0.18, 0.32),
    head: new THREE.SphereGeometry(0.24, 16, 14),
    crystal: new THREE.OctahedronGeometry(0.24, 0),
    halo: new THREE.TorusGeometry(0.48, 0.04, 10, 28),
    grip: new THREE.CylinderGeometry(0.032, 0.038, 0.28, 12),
    pommel: new THREE.OctahedronGeometry(0.062, 0),
    dragonBody: new THREE.CapsuleGeometry(0.42, 0.92, 8, 16),
    dragonSnout: new THREE.ConeGeometry(0.22, 0.65, 8)
  };
  return _geos;
}

// MU Season 6 +7..+15 Excellent / Ancient animated holographic shimmer + AAA Fresnel Hero Rim Lighting!
export function injectMuEnchantShader(material, uniforms = { uMuTime: { value: 0 }, uMuLevel: { value: 0 }, uMuColor: { value: new THREE.Color(0xffc940) } }) {
  material.userData.muUniforms = uniforms;
  material.onBeforeCompile = shader => {
    shader.uniforms.uMuTime = uniforms.uMuTime;
    shader.uniforms.uMuLevel = uniforms.uMuLevel;
    shader.uniforms.uMuColor = uniforms.uMuColor;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vMuWorldPos;')
      .replace('#include <project_vertex>', 'vMuWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uMuTime;\nuniform float uMuLevel;\nuniform vec3 uMuColor;\nvarying vec3 vMuWorldPos;')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 muViewDir = normalize(vViewPosition);
        float muFresnel = pow(1.0 - clamp(abs(dot(normalize(vNormal), muViewDir)), 0.0, 1.0), 3.0);
        // Subtle cinematic cool-gold rim silhouette so dark armor plates read crisply at every angle
        totalEmissiveRadiance += vec3(0.24, 0.22, 0.28) * muFresnel * 0.22;
        if (uMuLevel > 0.01) {
          float diag = sin((vMuWorldPos.y * 4.2 + vMuWorldPos.x * 2.6 + vMuWorldPos.z * 2.3) - uMuTime * 4.6);
          float band = smoothstep(0.66, 0.99, diag);
          float diag2 = sin((vMuWorldPos.y * 8.5 - vMuWorldPos.x * 4.0) + uMuTime * 6.0);
          float sparkle = smoothstep(0.84, 1.0, diag2) * 0.35;
          float pulse = 0.72 + 0.28 * sin(uMuTime * 4.5 + vMuWorldPos.y * 1.8);
          totalEmissiveRadiance += uMuColor * (band * 0.68 + muFresnel * 0.52 + sparkle + 0.10 * pulse) * uMuLevel;
        }`
      );
  };
  material.customProgramCacheKey = () => 'mu_s6_enchant_pbr_v3';
  return uniforms;
}

export function makeWingPair(wingRgb, geos = getSharedGeos(), scale = 1.0, featherCount = 5) {
  const wingRoot = new THREE.Group();
  const baseCol = new THREE.Color().setRGB(wingRgb[0], wingRgb[1], wingRgb[2], THREE.SRGBColorSpace);
  const tipMat = new THREE.MeshPhysicalMaterial({
    color: baseCol,
    emissive: baseCol.clone(),
    emissiveIntensity: 0.72,
    metalness: 0.42,
    roughness: 0.24,
    clearcoat: 0.75,
    iridescence: 0.55,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide
  });
  const spineMat = new THREE.MeshStandardMaterial({
    color: 0xd9a83c,
    emissive: new THREE.Color(0x4a2f05),
    emissiveIntensity: 0.45,
    metalness: 0.92,
    roughness: 0.22
  });

  const sides = [];
  for (const dir of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(dir * 0.14 * scale, 0.06 * scale, -0.22 * scale);

    // Golden articulated shoulder joint rib
    const rib = new THREE.Mesh(geos.horn, spineMat);
    rib.scale.set(dir * 0.45 * scale, 0.72 * scale, 0.45 * scale);
    rib.rotation.z = -dir * 1.1;
    pivot.add(rib);

    for (let i = 0; i < featherCount; i++) {
      const t = i / Math.max(1, featherCount - 1);
      const geo = i < 2 ? geos.featherLong : i < 4 ? geos.featherMed : geos.featherShort;
      const m = new THREE.Mesh(geo, tipMat);
      m.scale.set(dir * (1.0 - t * 0.22) * scale, (1.0 - t * 0.16) * scale, scale);
      m.position.set(dir * 0.05 * scale, (0.24 - t * 0.44) * scale, -0.02 * scale);
      m.rotation.z = dir * (0.48 - t * 0.96);
      m.rotation.y = -dir * (0.26 + t * 0.12);
      pivot.add(m);
    }
    wingRoot.add(pivot);
    sides.push({ pivot, dir });
  }
  return { wingRoot, sides };
}

export function createCharacterRig(opts, textures) {
  const geos = getSharedGeos();
  const shape = opts.shape || 'humanoid';
  const bodyCol = new THREE.Color().setRGB(opts.bodyRgb[0], opts.bodyRgb[1], opts.bodyRgb[2], THREE.SRGBColorSpace);
  const accCol  = new THREE.Color().setRGB(opts.accentRgb[0], opts.accentRgb[1], opts.accentRgb[2], THREE.SRGBColorSpace);
  const metalTex = textures.metal;

  const armorMat = new THREE.MeshPhysicalMaterial({
    color: bodyCol,
    map: metalTex.map,
    normalMap: metalTex.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    metalness: shape === 'dragon' ? 0.22 : 0.78,
    roughness: shape === 'dragon' ? 0.46 : 0.30,
    clearcoat: shape === 'boss' ? 0.75 : 0.35,
    envMapIntensity: 1.0
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: accCol,
    map: metalTex.map,
    normalMap: metalTex.normalMap,
    metalness: 0.88,
    roughness: 0.24,
    emissive: accCol.clone(),
    emissiveIntensity: shape === 'boss' ? 0.34 : opts.isNpc ? 0.20 : 0.14,
    clearcoat: 0.60,
    envMapIntensity: 1.0
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: accCol,
    emissive: accCol.clone(),
    emissiveIntensity: shape === 'boss' ? 1.25 : 1.05,
    roughness: 0.18,
    metalness: 0.2
  });

  const root = new THREE.Group();
  const animParts = { wings: null, leftLeg: null, rightLeg: null, leftArm: null, rightArm: null, cape: null, head: null, halo: null, tail: null, hitMats: [armorMat, accentMat] };

  // 1. CRYSTAL GATE (Blood Castle)
  if (shape === 'crystal') {
    const cryMat = new THREE.MeshPhysicalMaterial({
      color: bodyCol,
      emissive: bodyCol.clone(),
      emissiveIntensity: 1.25,
      metalness: 0.12,
      roughness: 0.08,
      clearcoat: 1.0,
      iridescence: 0.9,
      transparent: true,
      opacity: 0.92
    });
    const shards = [
      [0, 1.3, 0, 1.1, 2.7, 1.1, 0, 0],
      [-0.65, 0.9, 0.3, 0.65, 1.8, 0.65, 0.15, 0.22],
      [0.65, 0.95, 0.25, 0.7, 1.9, 0.7, -0.14, -0.22],
      [0.1, 0.8, -0.58, 0.6, 1.6, 0.6, -0.2, 0.08]
    ];
    for (const [x, y, z, sx, sy, sz, rx, rz] of shards) {
      const m = new THREE.Mesh(geos.crystal, cryMat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.rotation.set(rx, 0, rz);
      m.castShadow = true;
      root.add(m);
    }
    const halo = new THREE.Mesh(geos.halo, glowMat);
    halo.position.set(0, 1.45, 0);
    halo.rotation.x = Math.PI / 2;
    halo.scale.setScalar(2.4);
    root.add(halo);
    animParts.halo = halo;
    animParts.hitMats = [cryMat];
  }
  // 2. SCULPTED DRAGON (Budge Dragon / Selupan)
  else if (shape === 'dragon') {
    const torso = new THREE.Mesh(geos.dragonBody, armorMat);
    torso.position.set(0, 1.08, 0);
    torso.rotation.x = Math.PI * 0.44;
    torso.castShadow = true;
    root.add(torso);

    // Armored dorsal spines along back
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Mesh(geos.crystal, accentMat);
      sp.position.set(0, 1.44 - i * 0.06, 0.42 - i * 0.32);
      sp.scale.set(0.32, 0.65, 0.45);
      sp.rotation.x = -0.35;
      root.add(sp);
    }

    // Dragon Neck + Horned Head + Snout + Glowing Eyes
    const headGrp = new THREE.Group();
    headGrp.position.set(0, 1.42, 0.72);
    const skull = new THREE.Mesh(geos.head, armorMat);
    skull.scale.set(1.2, 1.0, 1.35);
    skull.castShadow = true;
    headGrp.add(skull);

    const snout = new THREE.Mesh(geos.dragonSnout, armorMat);
    snout.position.set(0, -0.04, 0.45);
    snout.rotation.x = Math.PI / 2;
    headGrp.add(snout);

    for (const dir of [-1, 1]) {
      const h = new THREE.Mesh(geos.horn, accentMat);
      h.position.set(dir * 0.16, 0.14, -0.05);
      h.scale.set(dir * 0.55, 0.62, 0.55);
      h.rotation.x = -0.45;
      headGrp.add(h);

      const eye = new THREE.Mesh(geos.crystal, glowMat);
      eye.position.set(dir * 0.15, 0.06, 0.24);
      eye.scale.set(0.18, 0.14, 0.18);
      headGrp.add(eye);
    }
    root.add(headGrp);
    animParts.head = headGrp;

    // Articulated Tail
    const tail = new THREE.Mesh(geos.dragonSnout, armorMat);
    tail.position.set(0, 0.92, -1.05);
    tail.rotation.x = -Math.PI * 0.56;
    tail.scale.set(0.95, 2.3, 0.95);
    root.add(tail);
    animParts.tail = tail;

    // Legs
    for (const [lx, lz, isL] of [[-0.36, 0.35, true], [0.36, 0.35, false], [-0.38, -0.42, false], [0.38, -0.42, true]]) {
      const leg = new THREE.Mesh(geos.limb, armorMat);
      leg.position.set(lx, 0.46, lz);
      leg.castShadow = true;
      root.add(leg);
      if (isL) animParts.leftLeg = leg; else animParts.rightLeg = leg;
    }

    // Dragon Swept Wings
    const wingCol = opts.wingColor || opts.accentRgb;
    const wp = makeWingPair(wingCol, geos, 1.12, 5);
    wp.wingRoot.position.set(0, 1.38, 0.15);
    root.add(wp.wingRoot);
    animParts.wings = wp.sides;
  }
  // 3. SCULPTED ARTICULATED HERO / NPC / BRUTE / CASTER / RAID BOSS (Lord of Kundun!)
  else {
    const isBoss = shape === 'boss';
    const isBrute = shape === 'brute';
    const isCaster = shape === 'caster';
    const torsoW = isBrute ? 1.32 : isBoss ? 1.24 : 1.0;

    // Articulated Legs + Armored Boots
    const makeLeg = x => {
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.86, 0);
      const leg = new THREE.Mesh(geos.limb, armorMat);
      leg.position.y = -0.36;
      leg.scale.set(isBrute ? 1.28 : 1.05, 1.08, isBrute ? 1.28 : 1.05);
      leg.castShadow = true;
      pivot.add(leg);
      const boot = new THREE.Mesh(geos.boot, accentMat);
      boot.position.set(0, -0.76, 0.05);
      boot.castShadow = true;
      pivot.add(boot);
      root.add(pivot);
      return pivot;
    };
    animParts.leftLeg = makeLeg(-0.22 * torsoW);
    animParts.rightLeg = makeLeg(0.22 * torsoW);

    // Sculpted Medieval Breastplate & Waist Tasset
    const chest = new THREE.Mesh(geos.breastplate, armorMat);
    chest.position.set(0, 1.28, 0);
    chest.scale.set(torsoW, 1.06, torsoW);
    chest.castShadow = true;
    chest.receiveShadow = true;
    root.add(chest);

    // Glowing Chest Core Rune Gem
    const gem = new THREE.Mesh(geos.crystal, glowMat);
    gem.position.set(0, 1.38, 0.28 * torsoW);
    gem.scale.set(0.38, 0.56, 0.24);
    root.add(gem);

    // Flowing Heroic Cape (for NPCs, Players & Bosses)
    if (opts.isNpc || opts.isPlayer || isBoss || isCaster) {
      const capeMat = new THREE.MeshStandardMaterial({
        color: accCol.clone().multiplyScalar(0.75),
        roughness: 0.72,
        metalness: 0.12,
        side: THREE.DoubleSide
      });
      const cape = new THREE.Mesh(geos.cape, capeMat);
      cape.position.set(0, 1.62, -0.24 * torsoW);
      cape.rotation.x = 0.16;
      cape.castShadow = true;
      root.add(cape);
      animParts.cape = cape;
    }

    // Sculpted Domed Pauldrons + Spikes
    for (const dir of [-1, 1]) {
      const p = new THREE.Mesh(geos.pauldron, accentMat);
      p.position.set(dir * 0.45 * torsoW, 1.60, 0);
      p.scale.set(isBoss ? 1.32 : 1.08, 1.08, 1.12);
      p.rotation.z = -dir * 0.24;
      p.castShadow = true;
      root.add(p);

      if (isBoss || isBrute || opts.isPlayer) {
        const sp = new THREE.Mesh(geos.horn, accentMat);
        sp.position.set(dir * 0.52 * torsoW, 1.66, 0);
        sp.scale.set(dir * 0.28, 0.34, 0.28);
        sp.rotation.z = -dir * 0.5;
        root.add(sp);
      }
    }

    // Armored Helm / Crown + Glowing Eyes
    const headGrp = new THREE.Group();
    headGrp.position.set(0, 1.94, 0);
    const head = new THREE.Mesh(geos.head, opts.isNpc ? accentMat : armorMat);
    head.castShadow = true;
    headGrp.add(head);

    // Visor brow + glowing eyes facing +Z
    for (const dir of [-1, 1]) {
      const eye = new THREE.Mesh(geos.crystal, glowMat);
      eye.position.set(dir * 0.085, 0.02, 0.21);
      eye.scale.set(0.14, 0.09, 0.08);
      headGrp.add(eye);
    }

    if (isBoss || isBrute) {
      for (const dir of [-1, 1]) {
        const horn = new THREE.Mesh(geos.horn, accentMat);
        horn.position.set(dir * 0.16, 0.12, 0);
        horn.scale.set(dir * (isBoss ? 0.56 : 0.42), isBoss ? 0.68 : 0.48, 0.46);
        headGrp.add(horn);
      }
    }
    if (isBoss || opts.isNpc) {
      const halo = new THREE.Mesh(geos.halo, glowMat);
      halo.position.set(0, isBoss ? 0.52 : 0.42, 0);
      halo.rotation.x = Math.PI / 2;
      halo.scale.setScalar(isBoss ? 1.25 : 0.72);
      headGrp.add(halo);
      animParts.halo = halo;
    }
    root.add(headGrp);
    animParts.head = headGrp;

    // Articulated Arms + Weapon
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.46 * torsoW, 1.56, 0);
    const lMesh = new THREE.Mesh(geos.limb, armorMat);
    lMesh.position.y = -0.32;
    lMesh.castShadow = true;
    leftArm.add(lMesh);
    root.add(leftArm);
    animParts.leftArm = leftArm;

    const rightArm = new THREE.Group();
    rightArm.position.set(0.46 * torsoW, 1.56, 0);
    const rMesh = new THREE.Mesh(geos.limb, armorMat);
    rMesh.position.y = -0.32;
    rMesh.castShadow = true;
    rightArm.add(rMesh);

    // Sculpted Weapon in Right Hand!
    const weapGrp = new THREE.Group();
    weapGrp.position.set(0, -0.56, 0.18);
    weapGrp.rotation.x = Math.PI * 0.42;
    if (isCaster) {
      const staff = new THREE.Mesh(geos.grip, accentMat);
      staff.scale.set(1.1, 4.8, 1.1);
      staff.position.y = 0.45;
      weapGrp.add(staff);
      const orb = new THREE.Mesh(geos.crystal, glowMat);
      orb.position.y = 1.22;
      orb.scale.setScalar(0.75);
      weapGrp.add(orb);
    } else {
      const blade = new THREE.Mesh(geos.swordBlade, isBoss ? glowMat : accentMat);
      blade.scale.setScalar(isBoss ? 1.35 : 0.96);
      blade.castShadow = true;
      weapGrp.add(blade);
      const guard = new THREE.Mesh(geos.crossguard, accentMat);
      guard.scale.setScalar(isBoss ? 1.2 : 0.9);
      weapGrp.add(guard);
    }
    rightArm.add(weapGrp);
    root.add(rightArm);
    animParts.rightArm = rightArm;

    // Sculpted MU Season 6 Multi-Feather Wings!
    if (opts.wings) {
      const wCol = opts.wingColor || opts.accentRgb;
      const wp = makeWingPair(wCol, geos, isBoss ? 1.42 : 1.06, isBoss ? 6 : 5);
      wp.wingRoot.position.set(0, 1.52, -0.22 * torsoW);
      root.add(wp.wingRoot);
      animParts.wings = wp.sides;
    }
  }

  const shadowMeshes = [];
  root.traverse(obj => { if (obj.isMesh && obj.castShadow) shadowMeshes.push(obj); });

  return {
    group: root,
    isGlb: false,
    setCastShadow(enabled) {
      for (const m of shadowMeshes) m.castShadow = enabled;
    },
    update(dt, walkPhase, swingAnim, hitFlash, timeSec) {
      const sw = Math.sin(walkPhase) * 0.56;
      if (animParts.leftLeg)  animParts.leftLeg.rotation.x = sw;
      if (animParts.rightLeg) animParts.rightLeg.rotation.x = -sw;
      if (animParts.leftArm)  animParts.leftArm.rotation.x = -sw * 0.7;
      if (animParts.rightArm) animParts.rightArm.rotation.x = sw * 0.6 - Math.sin(swingAnim * Math.PI) * 1.35;
      if (animParts.cape)     animParts.cape.rotation.x = 0.16 + Math.abs(sw) * 0.25 + Math.sin(timeSec * 3.2) * 0.06;
      if (animParts.halo)     animParts.halo.rotation.z = timeSec * 1.4;
      if (animParts.tail)     animParts.tail.rotation.z = Math.sin(timeSec * 4.5 + walkPhase) * 0.28;
      if (animParts.wings) {
        const flap = Math.sin(timeSec * 4.2 + walkPhase * 0.5) * 0.22;
        for (const w of animParts.wings) {
          w.pivot.rotation.y = -w.dir * (0.28 + flap);
        }
      }
      // Subtle hit flash emissive kick
      if (hitFlash > 0.01) {
        armorMat.emissive.setRGB(hitFlash * 1.2, hitFlash * 0.25, hitFlash * 0.15);
        armorMat.emissiveIntensity = 1.0;
      } else {
        armorMat.emissive.setRGB(0, 0, 0);
        armorMat.emissiveIntensity = 0;
      }
    }
  };
}

// First-Person AAA Weapon Viewmodel Builder (Sword+Dragon Shield, Staff, Elven Bow, Dragon Claws)
export function createViewmodelRig(weaponType, textures) {
  const geos = getSharedGeos();
  const root = new THREE.Group();
  const rightHand = new THREE.Group();
  const leftHand = new THREE.Group();
  root.add(rightHand);
  root.add(leftHand);

  const metalTex = textures.metal;
  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: 0x7d8ea6,
    metalness: 0.72,
    roughness: 0.34,
    clearcoat: 0.25,
    iridescence: 0.20,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
    envMapIntensity: 0.55
  });
  const muEnchant = injectMuEnchantShader(bladeMat);

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xd9a734,
    metalness: 0.90,
    roughness: 0.24,
    clearcoat: 0.65,
    emissive: new THREE.Color(0x3a2403),
    emissiveIntensity: 0.22,
    envMapIntensity: 1.0
  });

  const runeMat = new THREE.MeshStandardMaterial({
    color: 0xffd86b,
    emissive: new THREE.Color(0xffaa22),
    emissiveIntensity: 1.25,
    roughness: 0.14,
    metalness: 0.2
  });

  const gauntletMat = new THREE.MeshPhysicalMaterial({
    color: 0x222d40,
    map: metalTex.map,
    normalMap: metalTex.normalMap,
    metalness: 0.80,
    roughness: 0.32,
    clearcoat: 0.35
  });

  const dyn = { bladeMat, runeMat, muEnchant, rightHand, leftHand, spinners: [] };

  if (weaponType === 'sword_shield' || weaponType === 'runeblade') {
    // Right Hand: Armored Gauntlet + Sculpted Beveled MU Broadsword
    const gauntlet = new THREE.Mesh(geos.limb, gauntletMat);
    gauntlet.position.set(0.02, -0.34, 0.08);
    gauntlet.rotation.x = 0.65;
    gauntlet.scale.set(0.55, 0.55, 0.55);
    rightHand.add(gauntlet);

    const grip = new THREE.Mesh(geos.grip, new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.82 }));
    grip.position.y = -0.14;
    rightHand.add(grip);

    const pommel = new THREE.Mesh(geos.pommel, goldMat);
    pommel.position.y = -0.29;
    rightHand.add(pommel);

    const guard = new THREE.Mesh(geos.crossguard, goldMat);
    guard.position.y = 0.01;
    rightHand.add(guard);

    const guardGem = new THREE.Mesh(geos.crystal, runeMat);
    guardGem.position.set(0, 0.01, 0.034);
    guardGem.scale.set(0.22, 0.28, 0.14);
    rightHand.add(guardGem);

    const blade = new THREE.Mesh(geos.swordBlade, bladeMat);
    blade.position.y = 0.03;
    rightHand.add(blade);

    // Glowing fuller rune vein running cleanly along the sword spine
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.66, 0.056), runeMat);
    vein.position.set(0, 0.44, 0);
    rightHand.add(vein);

    if (weaponType === 'sword_shield') {
      // Left Hand: Sculpted Curved Royal Crimson Enamel Dragon Kite Shield!
      const shieldMat = new THREE.MeshPhysicalMaterial({
        color: 0x821111,
        metalness: 0.46,
        roughness: 0.24,
        clearcoat: 0.92,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.0
      });
      const shield = new THREE.Mesh(geos.kiteShield, shieldMat);
      leftHand.add(shield);

      // Raised Gold Heraldic Cross & Radiant Central Dragon Gem
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.044, 0.026), goldMat);
      hBar.position.set(0, 0.06, 0.058);
      leftHand.add(hBar);

      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.56, 0.026), goldMat);
      vBar.position.set(0, -0.02, 0.058);
      leftHand.add(vBar);

      const boss = new THREE.Mesh(geos.crystal, runeMat);
      boss.position.set(0, 0.06, 0.088);
      boss.scale.set(0.32, 0.48, 0.20);
      leftHand.add(boss);
    } else {
      // Magic Gladiator Left Hand: Orbiting Arcane Rune Crystal
      const orb = new THREE.Mesh(geos.crystal, runeMat);
      orb.scale.setScalar(0.55);
      leftHand.add(orb);
      const ring = new THREE.Mesh(geos.halo, goldMat);
      ring.scale.setScalar(0.46);
      leftHand.add(ring);
      dyn.spinners.push(orb, ring);
    }
  } else if (weaponType === 'staff' || weaponType === 'scepter' || weaponType === 'stick_book') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.05, 14), goldMat);
    shaft.position.y = 0.25;
    rightHand.add(shaft);
    for (const dir of [-1, 1]) {
      const prong = new THREE.Mesh(geos.horn, goldMat);
      prong.position.set(dir * 0.05, 0.68, 0);
      prong.scale.set(dir * 0.20, 0.26, 0.20);
      rightHand.add(prong);
    }
    const orb = new THREE.Mesh(geos.crystal, runeMat);
    orb.position.set(0, 0.92, 0);
    orb.scale.setScalar(0.56);
    rightHand.add(orb);
    const ring = new THREE.Mesh(geos.halo, runeMat);
    ring.position.set(0, 0.92, 0);
    ring.scale.setScalar(0.42);
    rightHand.add(ring);
    dyn.spinners.push(orb, ring);

    const offOrb = new THREE.Mesh(
      weaponType === 'stick_book' ? new THREE.BoxGeometry(0.28, 0.06, 0.36) : new THREE.IcosahedronGeometry(0.14, 1),
      weaponType === 'stick_book' ? goldMat : runeMat
    );
    leftHand.add(offOrb);
    dyn.spinners.push(offOrb);
  } else if (weaponType === 'bow') {
    const bowMesh = new THREE.Mesh(geos.bow, goldMat);
    leftHand.add(bowMesh);
    const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.84, 8), runeMat);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0.08, 0, -0.18);
    leftHand.add(arrow);
  } else {
    // Rage Fighter: Twin Blazing Dragon Claws
    for (const hand of [leftHand, rightHand]) {
      const fist = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), gauntletMat);
      hand.add(fist);
      for (const ox of [-0.06, 0, 0.06]) {
        const claw = new THREE.Mesh(geos.horn, runeMat);
        claw.position.set(ox, 0.02, -0.12);
        claw.rotation.x = -Math.PI * 0.5;
        claw.scale.set(0.14, 0.36, 0.14);
        hand.add(claw);
      }
    }
  }

  return { root, dyn, weaponType };
}
