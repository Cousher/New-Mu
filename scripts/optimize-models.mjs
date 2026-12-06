// Optimizes CC0 KayKit .glb characters: keeps 7 core MMORPG combat clips and purges orphaned samplers/accessors (~90% smaller!)
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, resample } from '@gltf-transform/functions';

const SRC_DIR = '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/60817dfd-5d27-44c8-b653-96764dfd49f6/scratch/kaykit';
const OUT_DIR = path.resolve(import.meta.dirname, '..', 'assets', 'models');
fs.mkdirSync(OUT_DIR, { recursive: true });

const KEEP_ANIMS = new Set([
  'Idle',
  'Walking_A',
  'Running_A',
  '1H_Melee_Attack_Slice_Diagonal',
  '2H_Melee_Attack_Spin',
  'Spellcast_Shoot',
  'Hit_A'
]);

const FILES = [
  ['Knight.glb', 'knight.glb'],
  ['Mage.glb', 'mage.glb'],
  ['Rogue_Hooded.glb', 'rogue.glb'],
  ['Barbarian.glb', 'barbarian.glb'],
  ['Skeleton_Warrior.glb', 'skeleton_warrior.glb'],
  ['Skeleton_Mage.glb', 'skeleton_mage.glb']
];

const io = new NodeIO();

for (const [srcName, outName] of FILES) {
  const srcPath = path.join(SRC_DIR, srcName);
  const outPath = path.join(OUT_DIR, outName);
  const doc = await io.read(srcPath);

  const kept = [];
  for (const anim of doc.getRoot().listAnimations()) {
    if (KEEP_ANIMS.has(anim.getName())) {
      kept.push(anim.getName());
    } else {
      for (const ch of anim.listChannels()) ch.dispose();
      for (const sm of anim.listSamplers()) sm.dispose();
      anim.dispose();
    }
  }

  await doc.transform(resample(), dedup(), prune());
  await io.write(outPath, doc);

  const srcKb = (fs.statSync(srcPath).size / 1024).toFixed(0);
  const outKb = (fs.statSync(outPath).size / 1024).toFixed(0);
  console.log(`${outName}: ${srcKb} KB -> ${outKb} KB (${kept.length} clips)`);
}
