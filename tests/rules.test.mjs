import test from 'node:test';
import assert from 'node:assert/strict';
import {
  xpForLevel,
  calcUpgradeSuccessRate,
  computeHeroStats,
  computeServerHit,
  getMaxSkillReach,
  validateMoveStep,
  sanitizeCharacterSave
} from '../shared/rules.js';
import { validateClientMessage } from '../shared/protocol.js';
import { resolveSafeStaticPath } from '../server/security.js';
import path from 'node:path';

test('XP curve & Chaos Machine probabilities are monotonic and bounded', () => {
  assert.ok(xpForLevel(1) > 0);
  assert.ok(xpForLevel(20) > xpForLevel(10));
  assert.ok(xpForLevel(60) > xpForLevel(30));
  assert.equal(calcUpgradeSuccessRate(0, false, 'bless'), 100);
  assert.equal(calcUpgradeSuccessRate(6, false, 'bless'), 0);
  assert.ok(calcUpgradeSuccessRate(10, true, 'chaos') > calcUpgradeSuccessRate(10, false, 'chaos'));
  assert.equal(calcUpgradeSuccessRate(15, true, 'chaos'), 0);
});

test('Server damage calculation scales by level/gear and ignores hacked client values', () => {
  const lv1 = computeHeroStats({ classId: 'dk', level: 1, masterLevel: 0 });
  const lv50 = computeHeroStats({ classId: 'dk', level: 50, masterLevel: 10 });
  assert.ok(lv50.ap > lv1.ap * 2);

  const hitLv1 = computeServerHit({ attackerStats: lv1, skillIdx: 0, rng: () => 0.99 });
  assert.ok(hitLv1.dmg >= 10 && hitLv1.dmg < 120, `Lv1 hit should be realistic, got ${hitLv1.dmg}`);

  const hitPvp = computeServerHit({ attackerStats: lv50, skillIdx: 2, targetArmor: 200, isPvp: true, rng: () => 0.99 });
  assert.ok(hitPvp.dmg > 0 && hitPvp.dmg < 1500);
  assert.ok(getMaxSkillReach('dw', 0) > getMaxSkillReach('dk', 0));
});

test('Movement validator allows normal walking and blink, blocks speed-hack teleport', () => {
  const okWalk = validateMoveStep({ x: 0, z: 0 }, { x: 1.5, z: 1.0 }, 0.1, { sprinting: false });
  assert.equal(okWalk.ok, true);

  const okBlink = validateMoveStep({ x: 0, z: 0 }, { x: 12, z: 0 }, 0.1, { teleportReason: 'blink' });
  assert.equal(okBlink.ok, true);

  const hackTp = validateMoveStep({ x: 0, z: 0 }, { x: 120, z: 80 }, 0.1, { sprinting: true });
  assert.equal(hackTp.ok, false);
});

test('Character save sanitizer blocks hacked level 60, fake Zen, fake +99 items & inflated MU stats', () => {
  const prev = sanitizeCharacterSave(null, {
    playerName: 'Aldric', classId: 'dk', factionId: 'alliance',
    level: 60, zen: 99999999, statPoints: 999,
    inventory: [{ uid: 'x1', name: 'Sword', plus: 99, ap: 9999, ilvl: 999 }]
  });
  // Brand-new account must be strictly capped at Lv.1, starter Zen <= 1500, plus <= 15
  assert.equal(prev.level, 1);
  assert.ok(prev.zen <= 1500);
  assert.equal(prev.inventory[0].plus, 15);
  assert.ok(prev.inventory[0].ap <= 480);

  // Subsequent hacked save with zero earned budget must NOT jump to Lv.60 or 99M Zen!
  const hacked = sanitizeCharacterSave(prev, {
    ...prev,
    level: 60,
    zen: 99999999,
    muStats: { str: 5000, agi: 5000, vit: 5000, ene: 5000, cmd: 0 }
  }, { xpEarned: 0, zenEarned: 0, honorEarned: 0, pvpKillsEarned: 0 });
  assert.ok(hacked.level < 10, `Hacked level jump blocked, got ${hacked.level}`);
  assert.ok(hacked.zen <= prev.zen + 35000, `Hacked Zen blocked, got ${hacked.zen}`);
  assert.equal(hacked.muStats.str, prev.muStats.str, 'Inflated MU stats reverted');
});

test('Protocol schema rejects spoofable pvp_killed and public announce messages', () => {
  assert.equal(validateClientMessage({ t: 'pvp_killed', killerId: 'abc' }).ok, false);
  assert.equal(validateClientMessage({ t: 'announce', text: 'FAKE ADMIN' }).ok, false);
  assert.equal(validateClientMessage({ t: 'mob_hit', mobUid: 'smob_1', dmg: 35000, skillIdx: 1 }).ok, true);
  // Note: validated mob_hit intentionally strips client-supplied dmg!
  const cleanHit = validateClientMessage({ t: 'mob_hit', mobUid: 'smob_1', dmg: 35000, skillIdx: 1 });
  assert.equal(cleanHit.msg.dmg, undefined);
});

test('Static path whitelist strictly blocks .git/, server/, scripts/, deploy/, Dockerfile, package.json', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const blocked = [
    '/.git/HEAD', '/.git/config', '/.env',
    '/server/index.js', '/server/data/realm.sqlite',
    '/scripts/mu-import-maps.mjs', '/deploy/ecosystem.config.cjs',
    '/package.json', '/Dockerfile', '/tests/rules.test.mjs',
    '/assets/../../server/db.js'
  ];
  for (const p of blocked) {
    assert.equal(resolveSafeStaticPath(root, p, { allowSourceFallback: false }), null, `Expected ${p} to be blocked`);
  }
  const okAsset = resolveSafeStaticPath(root, '/assets/maps/lorencia/terrain.bin', { allowSourceFallback: false });
  assert.ok(okAsset && okAsset.immutable === true);
});
