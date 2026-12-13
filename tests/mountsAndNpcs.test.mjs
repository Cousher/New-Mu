import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PET_CATALOG,
  MOUNT_KEY_BY_PET_ID,
  createPetItem,
  getMountVisualForPet,
  getEquipmentVisuals,
  getEquipmentVisualSummary,
  normalizeItemGlbKey
} from '../src/data/items.js';
import { classifyMuSurface } from '../src/engine/muDetailMaps.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseGlb(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', `${filePath} must be valid GLB`);
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const binOff = 20 + jsonLen;
  const binLen = binOff + 8 <= buf.length ? buf.readUInt32LE(binOff) : 0;
  const bin = binLen > 0 ? buf.subarray(binOff + 8, binOff + 8 + binLen) : Buffer.alloc(0);
  return { json, bin };
}

function readFloatAccessor(glb, accIdx) {
  const acc = glb.json.accessors[accIdx];
  const bv = glb.json.bufferViews[acc.bufferView];
  const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
  const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Float32Array(acc.count * comps);
  for (let i = 0; i < out.length; i++) {
    out[i] = glb.bin.readFloatLE(byteOffset + i * 4);
  }
  return { data: out, count: acc.count, comps };
}

function inspectGlbAnimations(filePath) {
  const glb = parseGlb(filePath);
  const clips = new Map();
  for (const anim of (glb.json.animations || [])) {
    let minDot = 1;
    let maxKeys = 0;
    let duration = 0;
    let maxLoopPosGap = 0;
    let maxLoopRotGap = 0;
    for (const ch of anim.channels) {
      const smp = anim.samplers[ch.sampler];
      const tAcc = readFloatAccessor(glb, smp.input);
      const vAcc = readFloatAccessor(glb, smp.output);
      if (tAcc.count > maxKeys) maxKeys = tAcc.count;
      if (tAcc.count > 0) duration = Math.max(duration, tAcc.data[tAcc.count - 1]);
      if (ch.target.path === 'rotation' && vAcc.count >= 2) {
        for (let i = 1; i < vAcc.count; i++) {
          const a = (i - 1) * 4;
          const b = i * 4;
          const dot =
            vAcc.data[a] * vAcc.data[b] +
            vAcc.data[a + 1] * vAcc.data[b + 1] +
            vAcc.data[a + 2] * vAcc.data[b + 2] +
            vAcc.data[a + 3] * vAcc.data[b + 3];
          if (dot < minDot) minDot = dot;
        }
        const last = (vAcc.count - 1) * 4;
        const loopDot = Math.abs(
          vAcc.data[0] * vAcc.data[last] +
          vAcc.data[1] * vAcc.data[last + 1] +
          vAcc.data[2] * vAcc.data[last + 2] +
          vAcc.data[3] * vAcc.data[last + 3]
        );
        maxLoopRotGap = Math.max(maxLoopRotGap, Math.max(0, 1 - loopDot));
      } else if (ch.target.path === 'translation' && vAcc.count >= 2) {
        const last = (vAcc.count - 1) * 3;
        const dist = Math.hypot(
          vAcc.data[last] - vAcc.data[0],
          vAcc.data[last + 1] - vAcc.data[1],
          vAcc.data[last + 2] - vAcc.data[2]
        );
        maxLoopPosGap = Math.max(maxLoopPosGap, dist);
      }
    }
    clips.set(anim.name, { keys: maxKeys, duration, minDot, maxLoopPosGap, maxLoopRotGap });
  }
  return { glb, clips };
}

test('All 7 MU mounts resolve mountKey/mountFamily and propagate to visuals & multiplayer summary', () => {
  const expected = {
    fenrir_red:   { mountKey: 'mount_fenrir_red',   mountFamily: 'fenrir' },
    fenrir_black: { mountKey: 'mount_fenrir_black', mountFamily: 'fenrir' },
    fenrir_blue:  { mountKey: 'mount_fenrir_blue',  mountFamily: 'fenrir' },
    fenrir_gold:  { mountKey: 'mount_fenrir_gold',  mountFamily: 'fenrir' },
    dark_horse:   { mountKey: 'mount_dark_horse',   mountFamily: 'horse' },
    uniria:       { mountKey: 'mount_uniria',       mountFamily: 'ride' },
    dinorant:     { mountKey: 'mount_dinorant',     mountFamily: 'ride' }
  };

  assert.equal(Object.keys(MOUNT_KEY_BY_PET_ID).length, 7);

  for (const [petId, exp] of Object.entries(expected)) {
    const pet = createPetItem(petId);
    const mv = getMountVisualForPet(pet);
    assert.equal(mv.petId, petId);
    assert.equal(mv.mountKey, exp.mountKey);
    assert.equal(mv.mountFamily, exp.mountFamily);
    assert.equal(normalizeItemGlbKey(exp.mountKey), exp.mountKey);

    const vis = getEquipmentVisuals({ pet }, 'dk');
    assert.equal(vis.petId, petId);
    assert.equal(vis.mountKey, exp.mountKey);
    assert.equal(vis.mountFamily, exp.mountFamily);

    const summary = getEquipmentVisualSummary({ pet }, 'dk');
    assert.equal(summary.pt, petId);
    assert.equal(summary.mt, exp.mountKey);

    // Legacy save fallback (name-only without petId)
    const legacy = getMountVisualForPet({ name: pet.name });
    assert.equal(legacy.mountKey, exp.mountKey, `Legacy name fallback failed for ${pet.name}`);
  }

  // Non-mount companion pets must NOT mount the player
  const nonMounts = PET_CATALOG.filter(p => !expected[p.id]);
  assert.ok(nonMounts.length >= 4);
  for (const petDef of nonMounts) {
    const pet = createPetItem(petDef.id);
    const vis = getEquipmentVisuals({ pet }, 'dk');
    assert.equal(vis.mountKey, null, `${petDef.id} should not be a ridden mount`);
    assert.equal(vis.mountFamily, null);
  }
});

test('player_skeleton.glb contains all 82 clips (including Fenrir, RageFenrir, Horse & Ride) with zero quat flips and closed loops', () => {
  const skelPath = path.join(ROOT, 'assets/models/mu/player_skeleton.glb');
  const { glb, clips } = inspectGlbAnimations(skelPath);
  assert.equal(glb.json.skins?.[0]?.joints?.length, 60);
  assert.ok(clips.size >= 82, `Expected >= 82 clips, got ${clips.size}`);

  const requiredRiding = [
    'FenrirStand', 'FenrirStand2H', 'FenrirStandRight', 'FenrirStandLeft',
    'FenrirWalk', 'FenrirWalk2H', 'FenrirWalkRight', 'FenrirWalkLeft',
    'FenrirRun', 'FenrirRun2H', 'FenrirRunRight', 'FenrirRunLeft', 'FenrirRunElf', 'FenrirRunElfLeft',
    'FenrirAttack', 'FenrirAttackDl', 'FenrirAttack2H', 'FenrirAttackMagic', 'FenrirAttackSword', 'FenrirAttackBow',
    'FenrirSkill', 'FenrirHit',
    'RageFenrirStand', 'RageFenrirWalk', 'RageFenrirRun', 'RageFenrirAttack', 'RageFenrirSkill', 'RageFenrirHit',
    'RideStand', 'RideStandWeapon', 'RideRun', 'RideRunWeapon', 'RideAttackSword', 'RideAttackBow',
    'HorseStand', 'HorseRun', 'HorseAttack', 'HorseSkill'
  ];
  for (const name of requiredRiding) {
    assert.ok(clips.has(name), `Missing Player.bmd riding clip: ${name}`);
    const info = clips.get(name);
    const minKeys = /Stand|Walk|Run/.test(name) ? 5 : 3;
    assert.ok(info.keys >= minKeys, `${name} should have full keyframes (>=${minKeys}), got ${info.keys}`);
    assert.ok(info.minDot >= 0, `${name} has quaternion sign flip (minDot=${info.minDot})`);
  }

  const loopingRiding = requiredRiding.filter(n => /Stand|Walk|Run/.test(n));
  for (const name of loopingRiding) {
    const info = clips.get(name);
    assert.ok(info.maxLoopPosGap < 1e-3, `${name} loop pos gap too large: ${info.maxLoopPosGap}`);
    assert.ok(info.maxLoopRotGap < 1e-3, `${name} loop rot gap too large: ${info.maxLoopRotGap}`);
  }
});

test('All 7 mount GLBs exist, animate cleanly, and synchronize Fenrir cycles with Player.bmd', () => {
  const skelClips = inspectGlbAnimations(path.join(ROOT, 'assets/models/mu/player_skeleton.glb')).clips;
  const mountSpecs = [
    ['mount_fenrir_red',   ['Stand', 'Walk', 'Run', 'Attack', 'Skill', 'Hit']],
    ['mount_fenrir_black', ['Stand', 'Walk', 'Run', 'Attack', 'Skill', 'Hit']],
    ['mount_fenrir_blue',  ['Stand', 'Walk', 'Run', 'Attack', 'Skill', 'Hit']],
    ['mount_fenrir_gold',  ['Stand', 'Walk', 'Run', 'Attack', 'Skill', 'Hit']],
    ['mount_dark_horse',   ['Stand', 'Run', 'Attack', 'Skill']],
    ['mount_uniria',       ['Stand', 'Run', 'Attack']],
    ['mount_dinorant',     ['Stand', 'Run', 'Attack']]
  ];

  for (const [key, reqClips] of mountSpecs) {
    const fp = path.join(ROOT, 'assets/models/mu/items', `${key}.glb`);
    assert.ok(fs.existsSync(fp), `Missing mount GLB: ${fp}`);
    const { glb, clips } = inspectGlbAnimations(fp);
    assert.ok((glb.json.meshes?.length || 0) >= 1, `${key} has no meshes`);
    assert.ok((glb.json.skins?.length || 0) >= 1, `${key} has no skin`);
    for (const cname of reqClips) {
      assert.ok(clips.has(cname), `${key} missing clip ${cname}`);
      const c = clips.get(cname);
      assert.ok(c.keys >= 5, `${key}.${cname} crushed to ${c.keys} keys`);
      assert.ok(c.minDot >= 0, `${key}.${cname} has quaternion flip (minDot=${c.minDot})`);
      if (cname === 'Stand' || cname === 'Walk' || cname === 'Run') {
        assert.ok(c.maxLoopPosGap < 1e-3, `${key}.${cname} loop pos gap ${c.maxLoopPosGap}`);
        assert.ok(c.maxLoopRotGap < 1e-3, `${key}.${cname} loop rot gap ${c.maxLoopRotGap}`);
      }
    }
    // Verify 1:1 cycle synchronization between Fenrir mount and Player.bmd rider
    if (key.startsWith('mount_fenrir_')) {
      for (const [mClip, pClip] of [['Stand', 'FenrirStand'], ['Walk', 'FenrirWalk'], ['Run', 'FenrirRun']]) {
        const diff = Math.abs(clips.get(mClip).duration - skelClips.get(pClip).duration);
        assert.ok(diff < 0.05, `${key}.${mClip} duration (${clips.get(mClip).duration.toFixed(3)}s) desynced from ${pClip} (${skelClips.get(pClip).duration.toFixed(3)}s)`);
      }
    }
    // Verify tactile organic PBR surface classification (not metallic 'weapon')
    for (const mat of (glb.json.materials || [])) {
      const surf = classifyMuSurface(mat.name || '', `assets/models/mu/items/${key}.glb`);
      assert.notEqual(surf, 'weapon', `${key} material ${mat.name} should not be metallic weapon`);
    }
  }
});

test('All 22 NPC GLBs have smooth full-keyframe Idle/Idle2 loops, zero quat flips, and no misnamed Walk clips', () => {
  const muDir = path.join(ROOT, 'assets/models/mu');
  const npcFiles = fs.readdirSync(muDir).filter(f => /^npc_.*\.glb$/.test(f)).sort();
  assert.equal(npcFiles.length, 22, `Expected 22 NPC GLBs, found ${npcFiles.length}`);

  const formerlyCrushed = ['npc_smith.glb', 'npc_elf.glb', 'npc_chaos_goblin.glb', 'npc_battlemaster.glb', 'npc_zienna.glb'];
  for (const file of npcFiles) {
    const { clips } = inspectGlbAnimations(path.join(muDir, file));
    assert.ok(clips.has('Idle'), `${file} missing Idle clip`);
    assert.ok(!clips.has('Walk'), `${file} should not misname secondary idle gesture as Walk`);
    const idle = clips.get('Idle');
    assert.ok(idle.keys >= 6, `${file} Idle has too few keyframes (${idle.keys})`);
    assert.ok(idle.minDot >= 0, `${file} Idle has quaternion flip (minDot=${idle.minDot})`);
    assert.ok(idle.maxLoopPosGap < 1e-3, `${file} Idle loop pos gap ${idle.maxLoopPosGap}`);
    assert.ok(idle.maxLoopRotGap < 1e-3, `${file} Idle loop rot gap ${idle.maxLoopRotGap}`);
    if (clips.has('Idle2')) {
      const idle2 = clips.get('Idle2');
      assert.ok(idle2.keys >= 6, `${file} Idle2 has too few keyframes (${idle2.keys})`);
      assert.ok(idle2.minDot >= 0, `${file} Idle2 has quaternion flip (minDot=${idle2.minDot})`);
    }
    if (formerlyCrushed.includes(file)) {
      assert.ok(idle.keys >= 10, `${file} must no longer be crushed to 2k (got ${idle.keys})`);
    }
  }
});
