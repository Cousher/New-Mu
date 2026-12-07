import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSkillVfxTag, isRecognizedVfxTag } from '../shared/vfxTags.js';
import { CLASS_DATA } from '../src/data/classes.js';

test('resolveSkillVfxTag fixes Audit B shadowed skills (runicsurge, vitality, uppercut) while preserving known skillIds', () => {
  assert.equal(resolveSkillVfxTag({ skillId: 'runicsurge', vfxTag: 'aura_purple', kind: 'buff' }), 'aura_purple');
  assert.equal(resolveSkillVfxTag({ skillId: 'vitality', vfxTag: 'heal', kind: 'buff' }), 'heal');
  assert.equal(resolveSkillVfxTag({ skillId: 'uppercut', vfxTag: 'quake', kind: 'melee' }), 'quake');
  assert.equal(resolveSkillVfxTag({ skillId: 'evilspirit', vfxTag: 'dark', kind: 'aoe' }), 'evilspirit');
  assert.equal(resolveSkillVfxTag({ skillId: 'twisting', vfxTag: 'slash', kind: 'aoe' }), 'twisting');
  assert.equal(resolveSkillVfxTag({ skillId: 'unknown_skill', vfxTag: 'meteor', kind: 'ranged' }), 'meteor');
});

test('Every class skill with a vfxTag in CLASS_DATA resolves to a recognized MU VFX family', () => {
  const unresolved = [];
  for (const [clsId, cls] of Object.entries(CLASS_DATA)) {
    for (const sk of cls.skills || []) {
      const resolved = resolveSkillVfxTag({ skillId: sk.id, vfxTag: sk.vfx, kind: sk.type });
      if (sk.vfx && isRecognizedVfxTag(sk.vfx.toLowerCase()) && !isRecognizedVfxTag(resolved)) {
        unresolved.push(`${clsId}.${sk.id} (vfx=${sk.vfx} -> ${resolved})`);
      }
    }
  }
  assert.deepEqual(unresolved, [], `Skills should not fall through to generic VFX: ${unresolved.join(', ')}`);
});
