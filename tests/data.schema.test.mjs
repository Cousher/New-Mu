import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASS_DATA, HEROIC_PATHS, APEX_TALENTS } from '../src/data/classes.js';
import { ZONES, MOB_TEMPLATES } from '../src/data/world.js';
import {
  AURA_DEFS, SKILL_AURA_PROCS, applyAuraToEntity, notifyEntityDamagedAuras,
  tickEntityAuras, getEntityAuraModifiers, serializeEntityAuras, calcKillStreakTier
} from '../shared/auras.js';
import { WorldSim } from '../server/worldSim.js';

test('Las 7 clases tienen kit completo: 6 skills, utilidad de banda, 2 Caminos Heroicos y Ápice', () => {
  const ids = Object.keys(CLASS_DATA);
  assert.equal(ids.length, 7);
  for (const id of ids) {
    const c = CLASS_DATA[id];
    assert.equal(c.skills.length, 6, `${id}: 6 skills`);
    assert.equal(new Set(c.skills.map(s => s.id)).size, 6, `${id}: skill ids únicos`);
    assert.ok(c.raidUtility?.id, `${id}: raidUtility`);
    assert.equal(HEROIC_PATHS[id]?.length, 2, `${id}: 2 heroic paths`);
    assert.ok(APEX_TALENTS[id]?.perRank, `${id}: apex perRank`);
    assert.equal(APEX_TALENTS[id].steps.length, 3, `${id}: apex 1+2+1 (3 escalones)`);
  }
});

test('Cada proc de aura apunta a un aura existente y a una skill real de alguna clase', () => {
  const allSkillIds = new Set(Object.values(CLASS_DATA).flatMap(c => c.skills.map(s => s.id)));
  for (const [skillId, proc] of Object.entries(SKILL_AURA_PROCS)) {
    const auraId = proc.targetAura || proc.selfOrPartyAura;
    assert.ok(AURA_DEFS[auraId], `aura ${auraId} existe`);
    assert.ok(allSkillIds.has(skillId), `proc "${skillId}" corresponde a una skill real`);
  }
  // Las 7 clases tienen al menos un proc
  for (const [cid, c] of Object.entries(CLASS_DATA)) {
    assert.ok(c.skills.some(s => SKILL_AURA_PROCS[s.id]), `${cid} tiene al menos un aura proc`);
  }
  for (const [id, def] of Object.entries(AURA_DEFS)) {
    assert.equal(def.id, id);
    assert.ok(def.dur > 0 && def.name && def.kind, `${id} bien formado`);
  }
});

test('DoT apila hasta maxStacks y el tick dispara el callback de daño', () => {
  const mob = { maxHp: 1000 };
  for (let i = 0; i < 5; i++) applyAuraToEntity(mob, 'dk_bleed', { ap: 200 });
  const inst = mob.auras.get('dk_bleed');
  assert.equal(inst.stacks, AURA_DEFS.dk_bleed.maxStacks);
  assert.equal(inst.stacks, 3);
  const ticks = [];
  tickEntityAuras(mob, 1.6, t => ticks.push(t));
  assert.ok(ticks.length >= 1, 'DoT tick');
  assert.equal(ticks[0].kind, 'dot');
  assert.deepEqual(serializeEntityAuras(mob).map(a => a.id), ['dk_bleed']);
  tickEntityAuras(mob, 10, () => {});
  assert.equal(mob.auras.has('dk_bleed'), false, 'Expira');
});

test('Raíz glacial: inmoviliza, se rompe con daño ≥18% y los jefes son inmunes', () => {
  const mob = { maxHp: 1000 };
  assert.equal(applyAuraToEntity(mob, 'dw_frost_root').applied, true);
  assert.equal(getEntityAuraModifiers(mob).rooted, true);
  assert.equal(getEntityAuraModifiers(mob).slowMult, 0);
  assert.deepEqual(notifyEntityDamagedAuras(mob, 100), []);
  assert.deepEqual(notifyEntityDamagedAuras(mob, 90), ['dw_frost_root']);
  assert.equal(getEntityAuraModifiers(mob).rooted, false);

  const boss = { maxHp: 50000 };
  const r = applyAuraToEntity(boss, 'dw_frost_root', { isBoss: true });
  assert.equal(r.applied, false);
  assert.equal(r.reason, 'boss_immune_root');
});

test('PvP Diminishing Returns: 100% → 50% → 25% → inmune', () => {
  const victim = { maxHp: 2000 };
  const t0 = 5_000_000;
  const base = AURA_DEFS.dw_frost_root.dur;
  const durs = [];
  for (let i = 0; i < 3; i++) {
    const r = applyAuraToEntity(victim, 'dw_frost_root', { isPvp: true, nowMs: t0 + i * 1000 });
    assert.equal(r.applied, true);
    durs.push(r.aura.duration);
    victim.auras.delete('dw_frost_root');
  }
  assert.deepEqual(durs, [base, +(base * 0.5).toFixed(2), +(base * 0.25).toFixed(2)]);
  const imm = applyAuraToEntity(victim, 'dw_frost_root', { isPvp: true, nowMs: t0 + 3500 });
  assert.equal(imm.applied, false);
  assert.equal(imm.reason, 'dr_immune');
  // Pasada la ventana de 18s el DR se reinicia
  const reset = applyAuraToEntity(victim, 'dw_frost_root', { isPvp: true, nowMs: t0 + 3500 + 19000 });
  assert.equal(reset.applied, true);
  assert.equal(reset.aura.duration, base);
});

test('Entidad en EVADE no recibe auras', () => {
  const r = applyAuraToEntity({ maxHp: 500, evading: true }, 'dk_bleed');
  assert.equal(r.applied, false);
  assert.equal(r.reason, 'evading');
});

test('Racha de caza: escalones 5/10/20/35 con fiebre desde 20', () => {
  assert.equal(calcKillStreakTier(4).tier, 0);
  assert.equal(calcKillStreakTier(5).tier, 1);
  assert.equal(calcKillStreakTier(10).tier, 2);
  const t3 = calcKillStreakTier(20);
  assert.equal(t3.tier, 3);
  assert.equal(t3.fever, true);
  const t4 = calcKillStreakTier(35);
  assert.equal(t4.tier, 4);
  assert.equal(t4.label, 'FRENESÍ DE KUNDUN');
  assert.equal(t4.xpBonus, 0.15);
  assert.equal(t4.zenBonus, 0.20);
  assert.equal(calcKillStreakTier('basura').tier, 0);
});

test('Todas las zonas tienen spawns válidos y portales a zonas existentes', () => {
  for (const [zid, z] of Object.entries(ZONES)) {
    assert.equal(z.id, zid);
    assert.ok(z.spawn && Number.isFinite(z.spawn.x) && Number.isFinite(z.spawn.z), `${zid}: spawn`);
    for (const sp of z.spawns || []) {
      assert.ok(MOB_TEMPLATES[sp.tpl], `${zid}: plantilla de mob "${sp.tpl}" existe`);
      assert.ok(sp.count > 0, `${zid}/${sp.tpl}: count > 0`);
    }
    for (const p of z.portals || []) {
      assert.ok(ZONES[p.target], `${zid}: portal ${p.id} → zona "${p.target}" existe`);
    }
  }
});

function makeSim() {
  const sent = [];
  const sim = new WorldSim({
    broadcastZone: () => {},
    broadcastAll: () => {},
    sendToPlayer: (id, msg) => sent.push({ id, msg }),
    getPlayersInZone: () => [],
    getPlayerById: () => null,
    getPartyMemberIds: () => [],
    onAntiCheat: () => {}
  });
  return { sim, sent };
}

test('WorldSim: un mob en EVADE ignora el daño y muestra "¡EVADE!"', () => {
  const { sim, sent } = makeSim();
  const mob = sim.zones.lorencia.mobs.find(m => !m.dead && m.rank !== 'boss');
  assert.ok(mob);
  mob.evading = true;
  const player = { id: 'p1', zoneId: 'lorencia', classId: 'dk', level: 10, x: mob.x, z: mob.z, hp: 500, maxHp: 500 };
  const r = sim.handleMobDamage(player, { mobUid: mob.uid, skillIdx: 0 }, () => 0.5);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'evading');
  assert.ok(sent.some(s => s.msg.t === 'float_text' && /EVADE/.test(s.msg.text)));
  assert.equal(sim.serializeMob(mob).evading, true);
});

test('WorldSim: Call for Help — atacar a un mob avisa a compañeros cercanos del mismo tipo', () => {
  const { sim } = makeSim();
  const z = sim.zones.lorencia;
  const victim = z.mobs.find(m => !m.dead && m.rank !== 'boss' && !m.golden);
  // Coloca dos aliados idle del mismo tipo junto a la víctima
  const allies = z.mobs.filter(m => m !== victim && m.tplId === victim.tplId && !m.dead).slice(0, 2);
  assert.equal(allies.length, 2, 'Hay al menos 2 aliados del mismo tipo');
  for (const m of [victim, ...allies]) { m.aggroTarget = null; m.threatMap.clear(); m.evading = false; }
  allies.forEach((a, i) => { a.x = victim.x + 2 + i; a.z = victim.z + 1; });
  const player = { id: 'p_cfh', zoneId: 'lorencia', classId: 'dk', level: 10, x: victim.x + 1, z: victim.z, hp: 500, maxHp: 500 };
  const r = sim.handleMobDamage(player, { mobUid: victim.uid, skillIdx: 0, castSeq: 1 }, () => 0.5);
  assert.equal(r.ok !== false, true, `golpe aceptado (${r.reason || 'ok'})`);
  for (const a of allies) {
    if (a.dead) continue;
    assert.equal(a.aggroTarget, 'p_cfh', 'aliado entra en combate');
  }
});
