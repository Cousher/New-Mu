import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldSim } from '../server/worldSim.js';
import { createAuthoritativeStarterCharacter } from '../shared/rules.js';

function makeHarness(initialPlayers = []) {
  const players = new Map();
  for (const p of initialPlayers) players.set(p.id, p);
  const broadcasts = [];
  const direct = [];
  const crywolfRewards = [];
  const pvpVictories = [];
  const siegeRewards = [];
  const antiCheat = [];

  const sim = new WorldSim({
    getPlayersInZone: zId => [...players.values()].filter(p => p.zoneId === zId),
    getPlayerById: id => players.get(id) || null,
    getPartyMemberIds: id => {
      const p = players.get(id);
      if (!p?.partyId) return [id];
      return [...players.values()].filter(x => x.partyId === p.partyId).map(x => x.id);
    },
    broadcastZone: (zId, pkt) => broadcasts.push({ scope: zId, pkt }),
    broadcastAll: pkt => broadcasts.push({ scope: 'all', pkt }),
    sendToPlayer: (id, pkt) => direct.push({ id, pkt }),
    onCrywolfReward: (p, info) => crywolfRewards.push({ playerId: p.id, ...info }),
    onPvpVictoryReward: (p, merit) => { pvpVictories.push({ playerId: p.id, merit }); return p.authChar; },
    onSiegeMeritReward: (p, merit) => siegeRewards.push({ playerId: p.id, merit }),
    onAntiCheat: (p, kind, detail) => antiCheat.push({ playerId: p.id, kind, detail })
  });

  return { sim, players, broadcasts, direct, crywolfRewards, pvpVictories, siegeRewards, antiCheat };
}

function makePlayer(id, classId = 'dk', factionId = 'alliance', zoneId = 'lorencia', x = 0, z = 0) {
  const authChar = createAuthoritativeStarterCharacter({ playerName: `Hero_${id}`, classId, factionId });
  return {
    id,
    accountKey: `acc_${id}`,
    isGuest: false,
    name: `Hero_${id}`,
    classId,
    factionId,
    zoneId,
    x,
    y: 0,
    z,
    hp: 300,
    maxHp: 300,
    mp: 150,
    maxMp: 150,
    sd: 120,
    maxSd: 120,
    partyId: null,
    authChar
  };
}

test('Crywolf Cooperative Defense scales 1..5 defenders, progresses 3 waves to Balgass & activates 30-min Realm Blessing', () => {
  // Solo scale = 1
  const soloP = makePlayer('p1', 'dk', 'alliance', 'lorencia', 28, -8);
  const hSolo = makeHarness([soloP]);
  const res1 = hSolo.sim.triggerCrywolf();
  assert.equal(res1.ok, true);
  assert.equal(res1.state.scale, 1);
  assert.equal(res1.state.altars.length, 2);
  const soloAltarHp = res1.state.altars[0].maxHp;
  const soloWave1Mobs = hSolo.sim.zones.lorencia.mobs.filter(m => m.crywolfEvent && !m.dead);
  assert.equal(soloWave1Mobs.length, 2); // scale + 1

  // 4-player scale = 4 -> higher altar HP & more wave 1 raiders
  const squad = [
    makePlayer('s1', 'dk', 'alliance', 'lorencia', 28, -8),
    makePlayer('s2', 'fe', 'alliance', 'lorencia', 29, -8),
    makePlayer('s3', 'dw', 'alliance', 'lorencia', 30, -8),
    makePlayer('s4', 'dl', 'alliance', 'lorencia', 31, -8)
  ];
  const hSquad = makeHarness(squad);
  const res4 = hSquad.sim.triggerCrywolf();
  assert.equal(res4.ok, true);
  assert.equal(res4.state.scale, 4);
  assert.ok(res4.state.altars[0].maxHp > soloAltarHp, '4 defenders should scale altar HP upward');
  assert.equal(hSquad.sim.zones.lorencia.mobs.filter(m => m.crywolfEvent && !m.dead).length, 5);

  // Clear Wave 1 -> Wave 2 -> Wave 3 (Balgass) on solo harness
  const clearCurrentWave = () => {
    const alive = hSolo.sim.zones.lorencia.mobs.filter(m => m.crywolfEvent && !m.dead);
    for (const m of alive) {
      m.contributors.set(soloP.id, 100);
      hSolo.sim.killMob(hSolo.sim.zones.lorencia, m, soloP);
    }
  };

  assert.equal(hSolo.sim.events.crywolf.wave, 1);
  clearCurrentWave();
  assert.equal(hSolo.sim.events.crywolf.wave, 2, 'Clearing Wave 1 must advance to Wave 2');

  clearCurrentWave();
  assert.equal(hSolo.sim.events.crywolf.wave, 3, 'Clearing Wave 2 must advance to Wave 3');
  assert.ok(
    hSolo.sim.zones.lorencia.mobs.some(m => m.crywolfEvent && m.tplId === 'balgass_boss' && !m.dead),
    'Wave 3 must spawn Balgass'
  );

  clearCurrentWave();
  assert.equal(hSolo.sim.events.crywolf.active, false, 'Killing Balgass finishes Crywolf');
  assert.equal(hSolo.sim.isCrywolfBlessingActive(), true, 'Crywolf victory must activate 30-min Realm Blessing');
  assert.equal(hSolo.crywolfRewards.length, 1);
  assert.equal(hSolo.crywolfRewards[0].victory, true);
});

test('Compact Loren Valley Siege adapts 1-switch (<4 players) vs 2-switch (>=4 players), channels Royal Seal & scores Role Merits', () => {
  const h = makeHarness([]);
  const loren = h.sim.zones.loren_pvp;
  const swNorth = loren.capturePoints.find(cp => cp.role === 'switch');
  const sealCp = loren.capturePoints.find(cp => cp.role === 'seal');
  assert.ok(swNorth && sealCp, 'Loren must define switch and seal capture points');

  // 1 player -> adaptive requiredSwitches = 1
  const p1 = makePlayer('a1', 'dk', 'alliance', 'loren_pvp', swNorth.x, swNorth.z);
  h.players.set(p1.id, p1);
  for (let i = 0; i < 12; i++) h.sim.events.stepLorenSiege(0.5);
  const st1 = h.sim.events.getSiegeState();
  assert.equal(st1.requiredSwitches, 1);
  assert.equal(st1.sealUnlockedBy, 'alliance', 'Capturing 1 switch with <4 players must unlock the Royal Seal');

  // Add 3 more players (4 total) -> adaptive threshold rises to 2 switches!
  const l1 = makePlayer('l1', 'dw', 'legion', 'loren_pvp', 99, 99);
  h.players.set('l1', l1);
  h.players.set('l2', makePlayer('l2', 'mg', 'legion', 'loren_pvp', 99, 99));
  h.players.set('l3', makePlayer('l3', 'rf', 'legion', 'loren_pvp', 99, 99));
  h.sim.events.stepLorenSiege(0.5);
  const st4 = h.sim.events.getSiegeState();
  assert.equal(st4.requiredSwitches, 2);
  assert.equal(st4.sealUnlockedBy, null, 'With 4 players, holding only 1 switch must lock the Seal');

  // Back to compact 2-player skirmish so 1 switch unlocks Seal -> channel Seal to 100% (16s at 6.5%/s)
  h.players.delete('l2');
  h.players.delete('l3');
  h.sim.events.creditSiegeMerit(p1, 'interrupt', 2);
  h.sim.events.creditSiegeMerit(p1, 'allyHeal', 1);
  // Losing-side defender earns high role merit via interrupts + kills -> should STILL get merit reward!
  h.sim.events.creditSiegeMerit(l1, 'interrupt', 2);
  p1.x = sealCp.x;
  p1.z = sealCp.z;
  for (let i = 0; i < 40 && h.pvpVictories.length === 0; i++) {
    h.sim.events.stepLorenSiege(0.5);
  }
  assert.equal(h.pvpVictories.length, 1, 'Channeling Seal to 100% must award PvP victory to capturing faction');
  assert.ok(h.pvpVictories[0].merit.score > 100, 'Winner merit score should reflect switchSec + sealSec + interrupts + allyHeal');
  assert.equal(h.siegeRewards.length, 1, 'Losing-side active defender (>=30 merit score) must receive Role Merit reward');
  assert.equal(h.siegeRewards[0].playerId, 'l1');
  assert.ok(h.siegeRewards[0].merit.score >= 50);
});

test('Authoritative 7-Class Party Support validates class allowlist, blocks spoofed heals/buffs & enforces cooldown', () => {
  const ally = makePlayer('ally', 'dk', 'alliance', 'loren_pvp', 4, 4);
  ally.hp = 120;
  ally.maxHp = 300;
  const cases = [
    { cls: 'dk',  buffId: 'swell',       healPct: 0.20 },
    { cls: 'dw',  buffId: 'soulbarrier', healPct: 0 },
    { cls: 'fe',  buffId: 'elvenbuff',   healPct: 0.35 },
    { cls: 'mg',  buffId: 'runicsurge',  healPct: 0 },
    { cls: 'dl',  buffId: 'critaura',    healPct: 0 },
    { cls: 'sum', buffId: 'reflect',     healPct: 0 },
    { cls: 'rf',  buffId: 'vitality',    healPct: 0.20 }
  ];

  for (const tc of cases) {
    const caster = makePlayer(`c_${tc.cls}`, tc.cls, 'alliance', 'loren_pvp', 2, 2);
    const h = makeHarness([caster, ally]);
    const res = h.sim.handleAllySupport(caster, { healPct: tc.healPct, buff: { id: tc.buffId } });
    assert.equal(res.ok, true, `Class ${tc.cls} should be authorized to cast ${tc.buffId}`);
    assert.equal(res.count, 1);
    assert.equal(res.buff.id, tc.buffId);
    assert.ok(h.direct.some(d => d.id === ally.id && d.pkt.t === 'ally_support_rx'));

    // Immediate recast blocked by 3.5s cooldown
    const cdRes = h.sim.handleAllySupport(caster, { healPct: tc.healPct, buff: { id: tc.buffId } });
    assert.equal(cdRes.ok, false);
    assert.equal(cdRes.reason, 'cooldown');
  }

  // Spoof attempt: Dark Wizard tries to cast Fairy Elf's heal & Aura de Noria -> rejected + anti-cheat!
  const spoofDw = makePlayer('spoof_dw', 'dw', 'alliance', 'loren_pvp', 2, 2);
  const hSpoof = makeHarness([spoofDw, ally]);
  const bad = hSpoof.sim.handleAllySupport(spoofDw, { healPct: 0.9, buff: { id: 'elvenbuff' } });
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, 'unauthorized');
  assert.equal(hSpoof.antiCheat.length, 1);
  assert.equal(hSpoof.antiCheat[0].kind, 'spoof_support');
});
