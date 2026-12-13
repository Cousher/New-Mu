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

test('Crywolf Cooperative Defense scales 1..5 defenders on dedicated crywolf map, progresses 3 waves to Balgass & activates 30-min Realm Blessing', () => {
  // Solo scale = 1
  const soloP = makePlayer('p1', 'dk', 'alliance', 'crywolf', 28, -8);
  const hSolo = makeHarness([soloP]);
  const res1 = hSolo.sim.triggerCrywolf();
  assert.equal(res1.ok, true);
  assert.equal(res1.state.zoneId, 'crywolf');
  assert.equal(res1.state.scale, 1);
  assert.equal(res1.state.altars.length, 2);
  const soloAltarHp = res1.state.altars[0].maxHp;
  const soloWave1Mobs = hSolo.sim.zones.crywolf.mobs.filter(m => m.crywolfEvent && !m.dead);
  assert.equal(soloWave1Mobs.length, 2); // scale + 1

  // 4-player scale = 4 -> higher altar HP & more wave 1 raiders
  const squad = [
    makePlayer('s1', 'dk', 'alliance', 'crywolf', 28, -8),
    makePlayer('s2', 'fe', 'alliance', 'crywolf', 29, -8),
    makePlayer('s3', 'dw', 'alliance', 'crywolf', 30, -8),
    makePlayer('s4', 'dl', 'alliance', 'crywolf', 31, -8)
  ];
  const hSquad = makeHarness(squad);
  const res4 = hSquad.sim.triggerCrywolf();
  assert.equal(res4.ok, true);
  assert.equal(res4.state.scale, 4);
  assert.ok(res4.state.altars[0].maxHp > soloAltarHp, '4 defenders should scale altar HP upward');
  assert.equal(hSquad.sim.zones.crywolf.mobs.filter(m => m.crywolfEvent && !m.dead).length, 5);

  // Clear Wave 1 -> Wave 2 -> Wave 3 (Balgass) on solo harness
  const clearCurrentWave = () => {
    const alive = hSolo.sim.zones.crywolf.mobs.filter(m => m.crywolfEvent && !m.dead);
    for (const m of alive) {
      m.contributors.set(soloP.id, 100);
      hSolo.sim.killMob(hSolo.sim.zones.crywolf, m, soloP);
    }
  };

  assert.equal(hSolo.sim.events.crywolf.wave, 1);
  clearCurrentWave();
  assert.equal(hSolo.sim.events.crywolf.wave, 2, 'Clearing Wave 1 must advance to Wave 2');

  clearCurrentWave();
  assert.equal(hSolo.sim.events.crywolf.wave, 3, 'Clearing Wave 2 must advance to Wave 3');
  assert.ok(
    hSolo.sim.zones.crywolf.mobs.some(m => m.crywolfEvent && m.tplId === 'balgass_boss' && !m.dead),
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

test('Dedicated Event Maps: Devil Square (devilsquare), Chaos Castle (chaoscastle), Illusion Temple (illusiontemple) & Louis S6 Raid Bosses', () => {
  const dsRewards = [];
  const ccRewards = [];
  const itRewards = [];
  const dgRewards = [];
  const igRewards = [];
  const players = new Map();
  const direct = [];
  const p1 = makePlayer('ev1', 'dk', 'alliance', 'devilsquare', 0, 0);
  players.set(p1.id, p1);

  const sim = new WorldSim({
    getPlayersInZone: zId => [...players.values()].filter(p => p.zoneId === zId),
    getPlayerById: id => players.get(id) || null,
    getPartyMemberIds: id => [id],
    broadcastZone: () => {},
    broadcastAll: () => {},
    sendToPlayer: (id, pkt) => direct.push({ id, pkt }),
    onDevilSquareReward: (p, info) => dsRewards.push({ id: p.id, ...info }),
    onChaosCastleReward: (p, info) => ccRewards.push({ id: p.id, ...info }),
    onIllusionTempleReward: (p, info) => itRewards.push({ id: p.id, ...info }),
    onDoppelgangerReward: (p, info) => dgRewards.push({ id: p.id, ...info }),
    onImperialGuardianReward: (p, info) => igRewards.push({ id: p.id, ...info })
  });

  // 1. Devil Square: 4 timed waves on dedicated devilsquare map -> Rank S & reward callback
  const dsStart = sim.triggerDevilSquare();
  assert.equal(dsStart.ok, true);
  assert.equal(dsStart.state.zoneId, 'devilsquare');
  assert.equal(dsStart.state.wave, 1);
  for (let wave = 1; wave <= 4; wave++) {
    const waveMobs = sim.zones.devilsquare.mobs.filter(m => m.dsEvent && !m.dead);
    assert.ok(waveMobs.length > 0, `Wave ${wave} should spawn Devil Square mobs on devilsquare map`);
    for (const m of waveMobs) {
      m.dead = true;
      m.hp = 0;
      sim.events.onDevilSquareMobKilled(m, [p1.id]);
    }
  }
  assert.equal(sim.getDevilSquareState().active, false);
  assert.equal(dsRewards.length, 1, 'Participant must receive Devil Square completion reward');
  assert.equal(dsRewards[0].victory, true);
  assert.equal(dsRewards[0].rank, 'S', 'Fast 4-wave clear must award Rank S');

  // 2. Chaos Castle: 3 phases shrinking safeRadius (28 -> 20 -> 13) on dedicated chaoscastle map + void damage outside ring
  p1.zoneId = 'chaoscastle';
  const ccStart = sim.triggerChaosCastle();
  assert.equal(ccStart.ok, true);
  assert.equal(ccStart.state.zoneId, 'chaoscastle');
  assert.equal(ccStart.state.safeRadius, 28);

  // Place player outside safeRadius (dist = 35 > 28) and step 2s -> must take void damage!
  p1.x = ccStart.state.cx + 35;
  p1.z = ccStart.state.cz;
  sim.events.stepChaosCastle(2.0);
  assert.ok(direct.some(d => d.id === p1.id && d.pkt.t === 'mob_hit' && /Vacío de Chaos Castle/i.test(d.pkt.source)), 'Standing outside Chaos Castle safe ring must inflict void damage');

  // Clear all 3 phases -> safeRadius shrinks 28 -> 20 -> 13 and fires guaranteed Ancient reward
  const seenRadii = [sim.getChaosCastleState().safeRadius];
  for (let ph = 1; ph <= 3; ph++) {
    const ccMobs = sim.zones.chaoscastle.mobs.filter(m => m.ccEvent && !m.dead);
    assert.ok(ccMobs.length > 0, `Phase ${ph} should spawn Chaos Castle enemies on chaoscastle map`);
    for (const m of ccMobs) {
      m.dead = true;
      m.hp = 0;
      sim.events.onChaosCastleMobKilled(m, [p1.id]);
    }
    if (ph < 3) seenRadii.push(sim.getChaosCastleState().safeRadius);
  }
  assert.deepEqual(seenRadii, [28, 20, 13], 'Chaos Castle ring must collapse 28 -> 20 -> 13');
  assert.equal(sim.getChaosCastleState().active, false);
  assert.equal(ccRewards.length, 1, 'Chaos Castle clear must grant reward callback');
  assert.equal(ccRewards[0].victory, true);

  // 3. Illusion Temple: 3 relic phases on dedicated illusiontemple map
  p1.zoneId = 'illusiontemple';
  const itStart = sim.triggerIllusionTemple();
  assert.equal(itStart.ok, true);
  assert.equal(itStart.state.zoneId, 'illusiontemple');
  assert.equal(itStart.state.phase, 1);
  for (let ph = 1; ph <= 3; ph++) {
    const itMobs = sim.zones.illusiontemple.mobs.filter(m => m.itEvent && !m.dead);
    assert.ok(itMobs.length > 0, `Phase ${ph} should spawn Illusion Temple spirits`);
    if (ph === 3) {
      assert.ok(itMobs.some(m => m.tplId === 'it_guardian'), 'Phase 3 must spawn Illusion Guardian boss');
    }
    for (const m of itMobs) {
      m.dead = true;
      m.hp = 0;
      sim.events.onIllusionTempleMobKilled(m, [p1.id]);
    }
  }
  assert.equal(sim.getIllusionTempleState().active, false);
  assert.equal(itRewards.length, 1, 'Illusion Temple clear must fire reward callback');
  assert.equal(itRewards[0].victory, true);
  assert.equal(itRewards[0].relicsSecured, 3);

  // 4. Doppelganger (Double Goer): 3 waves culminating in Ice Walker on dedicated doppelganger map
  p1.zoneId = 'doppelganger';
  const dgStart = sim.triggerDoppelganger();
  assert.equal(dgStart.ok, true);
  assert.equal(dgStart.state.zoneId, 'doppelganger');
  assert.equal(dgStart.state.wave, 1);
  for (let w = 1; w <= 3; w++) {
    const dgMobs = sim.zones.doppelganger.mobs.filter(m => m.dgEvent && !m.dead);
    assert.ok(dgMobs.length > 0, `Wave ${w} should spawn Doppelganger mobs`);
    if (w === 3) {
      assert.ok(dgMobs.some(m => m.tplId === 'dg_icewalker'), 'Wave 3 must spawn Ice Walker boss');
    }
    for (const m of dgMobs) {
      m.dead = true;
      m.hp = 0;
      sim.events.onDoppelgangerMobKilled(m, [p1.id]);
    }
  }
  assert.equal(sim.getDoppelgangerState().active, false);
  assert.equal(dgRewards.length, 1, 'Doppelganger clear must fire reward callback');
  assert.equal(dgRewards[0].victory, true);
  assert.equal(dgRewards[0].wave, 3);

  // 5. Imperial Guardian: 3 fortress stages (Destler -> Jerint -> Gaion Kharein) on dedicated imperialguardian map
  p1.zoneId = 'imperialguardian';
  const igStart = sim.triggerImperialGuardian();
  assert.equal(igStart.ok, true);
  assert.equal(igStart.state.zoneId, 'imperialguardian');
  assert.equal(igStart.state.stage, 1);
  const expectedStageBoss = { 1: 'ig_destler', 2: 'ig_jerint', 3: 'ig_gaion' };
  for (let st = 1; st <= 3; st++) {
    const igMobs = sim.zones.imperialguardian.mobs.filter(m => m.igEvent && !m.dead);
    assert.ok(igMobs.length > 0, `Stage ${st} should spawn Imperial Guardian defenders`);
    assert.ok(igMobs.some(m => m.tplId === expectedStageBoss[st]), `Stage ${st} must spawn ${expectedStageBoss[st]}`);
    for (const m of igMobs) {
      m.dead = true;
      m.hp = 0;
      sim.events.onImperialGuardianMobKilled(m, [p1.id]);
    }
  }
  assert.equal(sim.getImperialGuardianState().active, false);
  assert.equal(igRewards.length, 1, 'Imperial Guardian clear must fire reward callback');
  assert.equal(igRewards[0].victory, true);
  assert.equal(igRewards[0].stage, 3);

  // 6. Official Louis S6 Boss Arenas & Custom Boss placement across all 37 maps
  assert.ok(sim.zones.raklion_boss.mobs.some(m => m.tplId === 'selupan_boss'), 'Selupan must spawn in Raklion Hatchery (raklion_boss)');
  assert.ok(!sim.zones.kanturu.mobs.some(m => m.tplId === 'selupan_boss'), 'Selupan must no longer spawn in Kanturu');
  assert.ok(sim.zones.kanturu_core.mobs.some(m => m.tplId === 'maya_nightmare'), 'Nightmare (Maya) must spawn in Kanturu Core (kanturu_core)');
  assert.ok(sim.zones.kanturu_core.mobs.some(m => m.tplId === 'maya_hand_boss'), 'Maya Hands must guard Kanturu Core');
  assert.ok(sim.zones.refuge.mobs.some(m => m.tplId === 'refuge_darkelf'), 'Dark Elf of Refuge must spawn in Refuge of Balgass (refuge)');
  assert.ok(sim.zones.swamp.mobs.some(m => m.tplId === 'medusa_boss'), 'Medusa must spawn in Swamp of Calmness');
  assert.ok(sim.zones.landoftrials.mobs.some(m => m.tplId === 'erohim_boss'), 'Erohim must spawn in Land of Trials');
  assert.ok(sim.zones.aida.mobs.some(m => m.tplId === 'hell_maine_boss'), 'Hell Maine must spawn in Aida');
  assert.ok(sim.zones.santavillage.mobs.some(m => m.tplId === 'cursed_santa'), 'Cursed Santa must spawn in Santa Village');
  assert.ok(sim.zones.silentmap.mobs.some(m => m.tplId === 'anubisath_boss'), 'Anubisath must spawn in Silent Map');
  assert.ok(sim.zones.acheron.mobs.some(m => m.tplId === 'king_golem_boss'), 'King Golem must spawn in Acheron');
});

test('Phase 3 Endgame: Mythic+ Keystone Scaling/Completion, Crywolf -15% Open-World Bonus & Kundun Passive Regen', () => {
  const mythicCompletions = [];
  const players = new Map();
  const hero = makePlayer('m1', 'dk', 'alliance', 'bloodcastle', 0, 0);
  hero.authChar.level = 55;
  players.set(hero.id, hero);

  const sim = new WorldSim({
    getPlayersInZone: zId => [...players.values()].filter(p => p.zoneId === zId),
    getPlayerById: id => players.get(id) || null,
    getPartyMemberIds: id => [id],
    broadcastZone: () => {},
    broadcastAll: () => {},
    sendToPlayer: () => {},
    onMythicComplete: (p, info) => mythicCompletions.push({ id: p.id, ...info })
  });

  // 1. Mythic +4 scales Blood Castle boss HP and triggers completion callback on kill
  const normalBossHp = sim.zones.bloodcastle.mobs.find(m => m.rank === 'boss').maxHp;
  const started = sim.startMythicRun('bloodcastle', 4, hero);
  assert.equal(started.ok, true);
  assert.equal(started.state.level, 4);
  const mythicBoss = sim.zones.bloodcastle.mobs.find(m => m.rank === 'boss');
  assert.ok(mythicBoss.maxHp > normalBossHp * 1.4, `Mythic +4 boss HP (${mythicBoss.maxHp}) must scale above normal (${normalBossHp})`);

  // Destroy crystal gate if present & defeat Mythic boss
  const gate = sim.zones.bloodcastle.mobs.find(m => m.tplId === 'crystal_gate');
  if (gate) { gate.dead = true; gate.hp = 0; }
  hero.x = mythicBoss.x + 1;
  hero.z = mythicBoss.z + 1;
  mythicBoss.hp = 1;
  sim.handleMobDamage(hero, { mobUid: mythicBoss.uid, skillIdx: 0 }, () => 0.5);
  assert.equal(mythicCompletions.length, 1, 'Defeating Mythic+ boss must fire onMythicComplete');
  assert.equal(mythicCompletions[0].level, 4);
  assert.equal(mythicCompletions[0].timed, true);

  // 2. Crywolf Realm Blessing gives -15% effective open-world HP (*1.18 damage in open world)
  hero.zoneId = 'lorencia';
  const openMob = sim.zones.lorencia.mobs.find(m => !m.dead);
  hero.x = openMob.x + 1;
  hero.z = openMob.z + 1;
  openMob.hp = 50000;
  hero.skillLastCast = {};
  sim.events.crywolf.blessingUntil = 0;
  const dmgNormal = sim.handleMobDamage(hero, { mobUid: openMob.uid, skillIdx: 0 }, () => 0.99).dmg;
  hero.skillLastCast = {};
  sim.events.crywolf.blessingUntil = Date.now() + 600000;
  const dmgBlessed = sim.handleMobDamage(hero, { mobUid: openMob.uid, skillIdx: 0 }, () => 0.99).dmg;
  assert.ok(dmgBlessed > dmgNormal, `Crywolf open-world blessing should increase damage (${dmgBlessed} > ${dmgNormal})`);

  // 3. Lord of Kundun passive dark combat regen (heals unless stunned/weakened)
  const kundun = sim.zones.kalima.mobs.find(m => m.tplId === 'kundun_boss');
  assert.ok(kundun, 'Kalima must contain Lord of Kundun');
  hero.zoneId = 'kalima';
  hero.x = kundun.x + 3;
  hero.z = kundun.z + 3;
  kundun.hp = Math.round(kundun.maxHp * 0.5);
  kundun.aggroTarget = hero.id;
  kundun.stunTimer = 0;
  kundun.weakTimer = 0;
  const hpBeforeRegen = kundun.hp;
  sim.step(1.0);
  assert.ok(kundun.hp > hpBeforeRegen, 'Lord of Kundun should passively regenerate HP during combat when not stunned/weakened');
});

test('Phase 4 Combat & WorldSim: Raid Utilities (Bloodlust + Sated, Battle Rez, Raid Marks), Interrupt Miss, Server DPS & Spawns', () => {
  const dw = {
    id: 'p_dw', name: 'Archmage', classId: 'dw', factionId: 'alliance', partyId: 'pty1',
    zoneId: 'lorencia', x: 0, z: 0, y: 0, hp: 200, maxHp: 240, sd: 100, maxSd: 180, level: 35,
    authChar: { ...createAuthoritativeStarterCharacter({ playerName: 'Archmage', classId: 'dw', factionId: 'alliance' }), level: 35 }
  };
  const dk = {
    id: 'p_dk', name: 'SirBlade', classId: 'dk', factionId: 'alliance', partyId: 'pty1',
    zoneId: 'lorencia', x: 2, z: 2, y: 0, hp: 120, maxHp: 320, sd: 90, maxSd: 220, level: 35,
    authChar: { ...createAuthoritativeStarterCharacter({ playerName: 'SirBlade', classId: 'dk', factionId: 'alliance' }), level: 35 }
  };
  const fe = {
    id: 'p_fe', name: 'MuseElf', classId: 'fe', factionId: 'alliance', partyId: 'pty1',
    zoneId: 'lorencia', x: 3, z: 1, y: 0, hp: 150, maxHp: 250, sd: 110, maxSd: 190, level: 35,
    authChar: { ...createAuthoritativeStarterCharacter({ playerName: 'MuseElf', classId: 'fe', factionId: 'alliance' }), level: 35 }
  };
  const dl = {
    id: 'p_dl', name: 'Emperor', classId: 'dl', factionId: 'alliance', partyId: 'pty1',
    zoneId: 'lorencia', x: 1, z: 3, y: 0, hp: 240, maxHp: 280, sd: 140, maxSd: 210, level: 35,
    authChar: { ...createAuthoritativeStarterCharacter({ playerName: 'Emperor', classId: 'dl', factionId: 'alliance' }), level: 35 }
  };

  const { sim, broadcasts, direct } = makeHarness([dw, dk, fe, dl]);

  // 1. Bloodlust applies group haste/damage + 120s Sated debuff, blocking stacked Bloodlust from DL!
  const lust1 = sim.handleRaidUtility(dw, {});
  assert.equal(lust1.ok, true);
  assert.equal(lust1.kind, 'bloodlust');
  assert.equal(lust1.applied, 4);
  assert.ok(dk.satedUntil > Date.now() + 100000);
  const lust2 = sim.handleRaidUtility(dl, {});
  assert.equal(lust2.ok, false);
  assert.equal(lust2.reason, 'sated', 'Second Bloodlust while Sated must be rejected');

  // 2. Fairy Elf Battle Rez heals party & grants 60s auto-revive pact
  const brez = sim.handleRaidUtility(fe, {});
  assert.equal(brez.ok, true);
  assert.equal(brez.kind, 'battlerez');
  assert.ok(dk.hp > 120 && dk.battleRezUntil > Date.now() + 50000);

  // 3. DK Raid Utility applies physVulnTimer on target mob & increases physical damage, plus Server DPS meter & Interrupt Miss!
  const mob = sim.zones.lorencia.mobs.find(m => !m.dead);
  mob.hp = 80000;
  mob.maxHp = 80000;
  mob.casting = null;
  dk.x = mob.x + 1;
  dk.z = mob.z + 1;

  dk.skillLastCast = {};
  const hitBeforeMark = sim.handleMobDamage(dk, { mobUid: mob.uid, skillIdx: 3, interrupt: true }, () => 0.99);
  assert.equal(hitBeforeMark.ok, true);
  assert.ok(direct.some(d => d.id === 'p_dk' && d.pkt?.t === 'combat_event' && d.pkt?.kind === 'interrupt_miss'), 'Interrupting a non-casting mob must emit interrupt_miss to caster');
  assert.ok(sim.getPlayerDps(dk) > 0, 'Server-validated sliding DPS tracker must record player DPS');

  const markRes = sim.handleRaidUtility(dk, { targetMobUid: mob.uid });
  assert.equal(markRes.ok, true);
  assert.ok(mob.physVulnTimer > 0);
  dk.skillLastCast = {};
  const hitAfterMark = sim.handleMobDamage(dk, { mobUid: mob.uid, skillIdx: 3 }, () => 0.99);
  assert.ok(hitAfterMark.dmg > hitBeforeMark.dmg, `Physical vulnerability mark must increase physical hit (${hitAfterMark.dmg} > ${hitBeforeMark.dmg})`);

  // 4. Prey Ambush & Seasonal Boss spawns
  const preySpawn = sim.spawnPreyAmbush(dk, { stalkerTpl: 'prey_stalker_normal' });
  assert.equal(preySpawn.ok, true);
  assert.equal(preySpawn.mob.isPreyStalker, true);

  dk.zoneId = 'devias';
  const seasSpawn = sim.spawnSeasonalBoss(dk);
  assert.ok(seasSpawn.ok || seasSpawn.active);
  assert.ok(direct.some(d => d.pkt?.t === 'raid_utility_rx'));
});

