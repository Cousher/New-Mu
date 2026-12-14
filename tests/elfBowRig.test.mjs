import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THREE } from '../vendor/three-engine.js';
import {
  isBowWeaponKey,
  isCrossbowWeaponKey,
  isolateMountedItemBones
} from '../src/engine/modelLoader.js';
import { WEAPON_CATALOG } from '../src/data/items.js';

test('Every Fairy Elf weapon is classified cleanly into bow (left hand) or crossbow (right hand)', () => {
  const feWeapons = WEAPON_CATALOG.fe || [];
  assert.ok(feWeapons.length >= 15);
  const crossbows = [];
  const bows = [];
  for (const w of feWeapons) {
    assert.equal(isBowWeaponKey(w.modelKey), true, `${w.modelKey} must be recognized as bow/crossbow`);
    if (isCrossbowWeaponKey(w.modelKey)) crossbows.push(w.modelKey);
    else bows.push(w.modelKey);
  }
  assert.deepEqual(
    crossbows.sort(),
    ['wpn_archangel_bow', 'wpn_crossbow', 'wpn_great_reign_cbow', 'wpn_saint_crossbow']
  );
  assert.ok(bows.includes('wpn_short_bow') && bows.includes('wpn_sylph_bow') && bows.includes('wpn_albatross_bow'));
  assert.equal(isBowWeaponKey('wpn_ceniza_viva'), false);
  assert.equal(isCrossbowWeaponKey('wpn_sylph_bow'), false);
});

test('isolateMountedItemBones prevents player_skeleton AnimationMixer from hijacking mounted bow Bone01..Bone08 tracks', () => {
  // Simulate player_skeleton hierarchy where hand_bofdgne01 (left hand) precedes Bone01..Bone05 in DFS order!
  const playerRoot = new THREE.Group();
  playerRoot.name = 'PlayerRoot';
  const leftHand = new THREE.Bone();
  leftHand.name = 'hand_bofdgne01';
  const playerBone01 = new THREE.Bone();
  playerBone01.name = 'Bone01';
  const playerMesh01 = new THREE.Object3D();
  playerMesh01.name = 'Mesh01';
  playerRoot.add(leftHand, playerBone01, playerMesh01);

  // Mounted bow with colliding Bone01 & Mesh01 nodes + embedded Flap draw/release clip
  const bowScene = new THREE.Group();
  const bowMuRoot = new THREE.Group();
  bowMuRoot.name = 'MU_Root';
  const bowBone01 = new THREE.Bone();
  bowBone01.name = 'Bone01';
  const bowMesh01 = new THREE.Object3D();
  bowMesh01.name = 'Mesh01';
  bowMuRoot.add(bowBone01, bowMesh01);
  bowScene.add(bowMuRoot);

  const rawBowClip = new THREE.AnimationClip('Flap', 0.78, [
    new THREE.VectorKeyframeTrack('Bone01.position', [0, 0.4], [0, 0, 0, 0, 51, 0]),
    new THREE.QuaternionKeyframeTrack('Mesh01.quaternion', [0, 0.4], [0, 0, 0, 1, 0, 0.5, 0, 0.866])
  ]);

  const isolatedClip = isolateMountedItemBones(bowScene, rawBowClip, '__itm0_');
  leftHand.add(bowScene);

  // MU_Root stays intact for createWeaponFx lookup, while colliding bones are uniquely prefixed!
  assert.equal(bowScene.getObjectByName('MU_Root'), bowMuRoot);
  assert.equal(bowBone01.name, '__itm0_Bone01');
  assert.equal(bowMesh01.name, '__itm0_Mesh01');
  assert.equal(isolatedClip.tracks[0].name, '__itm0_Bone01.position');
  assert.equal(isolatedClip.tracks[1].name, '__itm0_Mesh01.quaternion');

  // Player mixer targeting Bone01 & Mesh01 MUST resolve ONLY to the player's own bones, NEVER the bow's!
  assert.equal(THREE.PropertyBinding.findNode(playerRoot, 'Bone01'), playerBone01);
  assert.equal(THREE.PropertyBinding.findNode(playerRoot, 'Mesh01'), playerMesh01);

  const playerMixer = new THREE.AnimationMixer(playerRoot);
  const playerClip = new THREE.AnimationClip('IdleBow', 1.0, [
    new THREE.VectorKeyframeTrack('Bone01.position', [0, 0.5], [0, 0, 0, 10, 20, 30])
  ]);
  playerMixer.clipAction(playerClip).play();
  playerMixer.update(0.5);

  // Player's Bone01 moved; bow's isolated Bone01 stayed 100% motionless at rest (0, 0, 0)!
  assert.ok(playerBone01.position.length() > 1);
  assert.equal(bowBone01.position.length(), 0);

  // Bow's own mixer with isolatedClip still animates the bow cleanly when explicitly triggered!
  const bowMixer = new THREE.AnimationMixer(bowScene);
  bowMixer.clipAction(isolatedClip).play();
  bowMixer.update(0.4);
  assert.ok(bowBone01.position.y > 40, 'isolated bow clip still animates bowBone01 during bow shot');
});
