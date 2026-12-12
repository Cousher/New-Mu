import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultDaily, normalizeDaily, getDailyKey, daysBetweenKeys, msUntilDailyReset,
  getLoginStatus, claimDailyLogin, DAILY_LOGIN_REWARDS,
  generateDailyContracts, advanceDailyContracts, claimDailyContract, claimDailyBonus,
  getRestedCap, accrueRestedXp, consumeRestedXp, countDailyClaimables,
  RESTED_RATE_PER_HOUR, RESTED_CAP_LEVELS
} from '../shared/daily.js';
import { xpForLevel, MAX_HERO_LEVEL, createAuthoritativeStarterCharacter } from '../shared/rules.js';
import { ZONES, MOB_TEMPLATES } from '../src/data/world.js';
import { validateClientMessage } from '../shared/protocol.js';
import { applyAuraToEntity, getEntityAuraModifiers, SKILL_AURA_PROCS, AURA_DEFS } from '../shared/auras.js';
import { executeEconomyAction, prepareDailyOnEnter, applyServerMobReward } from '../server/economy.js';
import { CLASS_DATA } from '../src/data/classes.js';

const DAY = 86400000;
const T0 = Date.parse('2026-03-10T12:00:00Z');

function makeSession(level = 15) {
  const char = createAuthoritativeStarterCharacter({ playerName: 'Ritualista', classId: 'dk', factionId: 'alliance' });
  char.level = level;
  return {
    id: 'sess_daily', accountKey: null, zoneId: 'lorencia', x: 0, z: 0,
    hp: 300, maxHp: 300, mp: 150, maxMp: 150, sd: 120, maxSd: 120,
    authChar: char, pendingDrops: new Map()
  };
}

test('Date helpers: UTC day keys, gaps and reset countdown', () => {
  assert.equal(getDailyKey(T0), '2026-03-10');
  assert.equal(daysBetweenKeys('2026-03-10', '2026-03-11'), 1);
  assert.equal(daysBetweenKeys('2026-02-28', '2026-03-02'), 2);
  assert.equal(daysBetweenKeys(null, '2026-03-02'), Infinity);
  assert.equal(msUntilDailyReset(T0), 12 * 3600000);
});

test('Login calendar: 7-day streak, weekly chest, wrap, break and double-claim guard', () => {
  const d = createDefaultDaily();
  assert.equal(DAILY_LOGIN_REWARDS.length, 7);
  assert.ok(DAILY_LOGIN_REWARDS[6].big, 'Day 7 is the weekly chest');
  for (let i = 0; i < 7; i++) {
    const r = claimDailyLogin(d, T0 + i * DAY);
    assert.equal(r.ok, true);
    assert.equal(r.day, i + 1);
    const again = claimDailyLogin(d, T0 + i * DAY + 1000);
    assert.equal(again.ok, false, 'cannot claim twice the same day');
  }
  assert.equal(d.login.streakLen, 7);
  // Day 8 wraps to Day 1 but the streak keeps counting.
  const wrap = claimDailyLogin(d, T0 + 7 * DAY);
  assert.equal(wrap.day, 1);
  assert.equal(d.login.streakLen, 8);
  assert.equal(d.login.best, 8);
  // Missing a day breaks the streak.
  const st = getLoginStatus(d, T0 + 9 * DAY);
  assert.equal(st.canClaim, true);
  assert.equal(st.streakBroken, true);
  assert.equal(st.nextDay, 1);
  const broken = claimDailyLogin(d, T0 + 9 * DAY);
  assert.equal(broken.day, 1);
  assert.equal(d.login.streakLen, 1);
  assert.equal(d.login.best, 8, 'best streak is preserved');
  assert.equal(d.login.total, 9);
});

test('Contract board is deterministic per seed/day, always 3 contracts with a valid hunt target', () => {
  const a = generateDailyContracts(25, '2026-03-10', 'char_abc');
  const b = generateDailyContracts(25, '2026-03-10', 'char_abc');
  assert.deepEqual(a, b);
  let differs = false;
  for (let i = 11; i < 20 && !differs; i++) {
    differs = JSON.stringify(generateDailyContracts(25, `2026-03-${i}`, 'char_abc')) !== JSON.stringify(a);
  }
  assert.ok(differs, 'board changes across days');
  for (const lv of [1, 6, 12, 25, 38, 50, 60]) {
    for (const seed of ['x', 'y', 'z', 'w']) {
      const list = generateDailyContracts(lv, '2026-03-10', seed);
      assert.equal(list.length, 3);
      assert.equal(list[0].kind, 'hunt');
      const zone = ZONES[list[0].zoneId];
      assert.ok(zone && zone.type === 'open' && (zone.reqLv || 1) <= lv, `hunt zone ok for lv ${lv}`);
      assert.ok(zone.spawns.some(sp => sp.tpl === list[0].tplId), 'hunt target spawns in its zone');
      assert.equal(MOB_TEMPLATES[list[0].tplId]?.rank, 'normal');
      assert.equal(new Set(list.map(c => c.kind)).size, 3, 'no duplicate kinds');
      for (const c of list) assert.ok(c.reward && c.reward.zen > 0);
    }
  }
});

test('normalizeDaily sanitizes untrusted input and regenerates on day change', () => {
  const evil = { login: { day: 99, total: -5, lastClaimDay: '<script>' }, contracts: { dayKey: '2026-03-10', list: 'x' }, rested: { pool: -100 } };
  const d = normalizeDaily(evil, { level: 10, seedKey: 's', nowMs: T0 });
  assert.equal(d.login.day, 7);
  assert.equal(d.login.total, 0);
  assert.equal(d.login.lastClaimDay, null);
  assert.equal(d.rested.pool, 0);
  assert.equal(d.contracts.list.length, 3);
  d.contracts.list[1].progress = 2;
  const same = normalizeDaily(d, { level: 10, seedKey: 's', nowMs: T0 + 3600000 });
  assert.equal(same.contracts.list[1].progress, 2, 'same day keeps progress');
  const next = normalizeDaily(d, { level: 10, seedKey: 's', nowMs: T0 + DAY });
  assert.notEqual(next.contracts.dayKey, d.contracts.dayKey);
  assert.ok(next.contracts.list.every(c => c.progress === 0 && !c.claimed));
});

test('Contract progress: hunt matches tpl+zone, helper ignored, streak takes max, harvest counts', () => {
  const d = normalizeDaily(null, { level: 20, seedKey: 'p', nowMs: T0 });
  d.contracts.list = [
    { id: 'dc_hunt', kind: 'hunt', tplId: 'spider', zoneId: 'lorencia', goal: 2, progress: 0, claimed: false, label: 'h', reward: { zen: 1 } },
    { id: 'dc_streak', kind: 'streak', goal: 10, progress: 0, claimed: false, label: 's', reward: { zen: 1 } },
    { id: 'dc_harvest', kind: 'harvest', goal: 1, progress: 0, claimed: false, label: 'v', reward: { zen: 1 } }
  ];
  advanceDailyContracts(d, { type: 'kill', tplId: 'spider', zoneId: 'devias', streak: 3 });
  assert.equal(d.contracts.list[0].progress, 0, 'wrong zone');
  advanceDailyContracts(d, { type: 'kill', tplId: 'spider', zoneId: 'lorencia', streak: 12, helper: true });
  assert.equal(d.contracts.list[0].progress, 0, 'helper kills ignored');
  assert.equal(d.contracts.list[1].progress, 3, 'helper kill did not raise streak to 12');
  advanceDailyContracts(d, { type: 'kill', tplId: 'spider', zoneId: 'lorencia', streak: 7 });
  advanceDailyContracts(d, { type: 'kill', tplId: 'budge', zoneId: 'lorencia', streak: 4 });
  assert.equal(d.contracts.list[0].progress, 1);
  assert.equal(d.contracts.list[1].progress, 7, 'streak keeps max');
  const done = advanceDailyContracts(d, { type: 'kill', tplId: 'spider', zoneId: 'lorencia', streak: 15 });
  assert.deepEqual(done.map(c => c.id).sort(), ['dc_hunt', 'dc_streak']);
  assert.equal(d.contracts.list[1].progress, 10, 'clamped to goal');
  const h = advanceDailyContracts(d, { type: 'harvest' });
  assert.equal(h.length, 1);
  assert.equal(countDailyClaimables(d, T0), 4, 'login + 3 ready contracts');
});

test('Claims require completion; rewards scale to current level; Cofre Diario requires all 3', () => {
  const d = normalizeDaily(null, { level: 5, seedKey: 'q', nowMs: T0 });
  assert.equal(claimDailyContract(d, 0, 5).ok, false);
  assert.equal(claimDailyBonus(d, 30).ok, false);
  for (const c of d.contracts.list) c.progress = c.goal;
  const lv5Zen = d.contracts.list[0].reward.zen;
  const lv5Xp = d.contracts.list[0].reward.xp;
  const c0 = claimDailyContract(d, 0, 30);
  assert.equal(c0.ok, true);
  assert.ok(c0.reward.zen > lv5Zen && c0.reward.xp > lv5Xp, 'mid-day level-up scales contract reward');
  assert.equal(claimDailyContract(d, 0, 30).ok, false, 'no double claim');
  assert.equal(claimDailyBonus(d, 30).ok, false);
  claimDailyContract(d, 1, 30);
  claimDailyContract(d, 2, 30);
  const bonus = claimDailyBonus(d, 30);
  assert.equal(bonus.ok, true);
  assert.equal(bonus.reward.boxTier, 2);
  assert.equal(claimDailyBonus(d, 30).ok, false);
  assert.equal(claimDailyContract(d, 99, 30).ok, false, 'index clamped to a claimed slot');
});

test('Rested XP: accrual threshold, rate, cap, max level, consumption', () => {
  const lv = 20;
  const lvXp = xpForLevel(lv);
  const d = createDefaultDaily();
  assert.equal(accrueRestedXp(d, lv, T0 - 10 * 60000, T0), 0, '<15 min gives nothing');
  const d2 = createDefaultDaily();
  const g = accrueRestedXp(d2, lv, T0 - 10 * 3600000, T0);
  assert.equal(g, Math.round(lvXp * RESTED_RATE_PER_HOUR * 10));
  const d3 = createDefaultDaily();
  accrueRestedXp(d3, lv, T0 - 7 * DAY, T0);
  assert.equal(d3.rested.pool, getRestedCap(lv));
  assert.equal(getRestedCap(lv), Math.round(lvXp * RESTED_CAP_LEVELS));
  // Re-accrual within the same session does not double count.
  assert.equal(accrueRestedXp(d3, lv, T0 - 7 * DAY, T0 + 1000), 0);
  const d4 = createDefaultDaily();
  assert.equal(accrueRestedXp(d4, MAX_HERO_LEVEL, T0 - DAY, T0), 0, 'no rested at max level');
  assert.equal(getRestedCap(MAX_HERO_LEVEL), 0);
  // Consumption doubles XP until the pool runs out.
  d2.rested.pool = 150;
  assert.equal(consumeRestedXp(d2, 100), 100);
  assert.equal(consumeRestedXp(d2, 100), 50);
  assert.equal(consumeRestedXp(d2, 100), 0);
  d2.rested.pool = 500;
  assert.equal(consumeRestedXp(d2, 100, { helper: true }), 0, 'MU Helper never consumes rested');
  assert.equal(d2.rested.pool, 500);
});

test('Server: claim_daily_login pays once per day and prepareDailyOnEnter accrues rested XP', () => {
  const session = makeSession(15);
  const char = session.authChar;
  const zen0 = char.zen;
  const r1 = executeEconomyAction(session, { action: 'claim_daily_login' }, null);
  assert.equal(r1.ok, true, r1.error || r1.msg);
  assert.ok(session.authChar.zen > zen0, 'day 1 pays zen');
  assert.equal(session.authChar.daily.login.day, 1);
  const r2 = executeEconomyAction(session, { action: 'claim_daily_login' }, null);
  assert.equal(r2.ok, false);

  const c2 = makeSession(15).authChar;
  c2.savedAt = Date.now() - 20 * 3600000;
  const { restedGain } = prepareDailyOnEnter(c2);
  assert.ok(restedGain > 0);
  assert.equal(c2.daily.rested.pool, restedGain);
  assert.equal(c2.daily.contracts.list.length, 3);
});

test('Server: contract claim rejects incomplete, mob reward consumes rested and advances contracts', () => {
  const session = makeSession(15);
  const rFail = executeEconomyAction(session, { action: 'claim_daily_contract', slotIndex: 0 }, null);
  assert.equal(rFail.ok, false);
  const char = session.authChar;
  char.daily.rested.pool = 10000;
  const hunt = char.daily.contracts.list[0];
  const tpl = MOB_TEMPLATES[hunt.tplId];
  const mob = { uid: 'smob_d1', tplId: hunt.tplId, name: tpl.name, rank: 'normal', level: 15, xp: 100, zen: 20, x: 0, z: 0 };
  const reward = applyServerMobReward(session, mob, ZONES[hunt.zoneId], null, () => 0.99);
  assert.ok(reward.restedBonus > 0, 'rested bonus applied');
  assert.equal(session.authChar.daily.contracts.list[0].progress, 1);
  // Complete everything and claim through the economy.
  for (const c of session.authChar.daily.contracts.list) c.progress = c.goal;
  for (let i = 0; i < 3; i++) {
    const r = executeEconomyAction(session, { action: 'claim_daily_contract', slotIndex: i }, null);
    assert.equal(r.ok, true, r.error || r.msg);
  }
  const b = executeEconomyAction(session, { action: 'claim_daily_bonus' }, null);
  assert.equal(b.ok, true, b.error || b.msg);
  assert.equal(executeEconomyAction(session, { action: 'claim_daily_bonus' }, null).ok, false);
});

test('Protocol accepts ping and daily eco actions', () => {
  const p = validateClientMessage({ t: 'ping', c: 12345 });
  assert.equal(p.ok, true);
  assert.equal(p.msg.c, 12345);
  for (const action of ['claim_daily_login', 'claim_daily_contract', 'claim_daily_bonus']) {
    assert.equal(validateClientMessage({ t: 'eco_action', action, slotIndex: 1 }).ok, true, action);
  }
});

test('RF Uppercut stun: proc wired to a real skill, boss-immune, PvP DR, stunned modifier', () => {
  assert.equal(SKILL_AURA_PROCS.uppercut.targetAura, 'rf_uppercut_stun');
  const rfSkills = (CLASS_DATA.rf?.skills || []).map(s => s.id);
  assert.ok(rfSkills.includes('uppercut'), 'uppercut is a real RF skill id');
  assert.equal(AURA_DEFS.rf_uppercut_stun.drCategory, 'stun');
  const boss = {};
  assert.equal(applyAuraToEntity(boss, 'rf_uppercut_stun', { isBoss: true }).applied, false);
  const victim = {};
  const now = 1_000_000;
  const a1 = applyAuraToEntity(victim, 'rf_uppercut_stun', { isPvp: true, nowMs: now });
  assert.equal(a1.applied, true);
  assert.equal(getEntityAuraModifiers(victim).stunned, true);
  const a2 = applyAuraToEntity(victim, 'rf_uppercut_stun', { isPvp: true, nowMs: now + 1000 });
  assert.ok(a2.aura.duration < a1.aura.duration, 'second stun is diminished');
  applyAuraToEntity(victim, 'rf_uppercut_stun', { isPvp: true, nowMs: now + 2000 });
  const a4 = applyAuraToEntity(victim, 'rf_uppercut_stun', { isPvp: true, nowMs: now + 3000 });
  assert.equal(a4.applied, false, '4th stun within window is immune');
});
