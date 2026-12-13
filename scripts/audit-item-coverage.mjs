#!/usr/bin/env node
// Plan Gráfico D §6.IV.1, §6.IV.3 & §6.IV.6 — Complete Item-to-3D Visual Coverage Matrix Generator
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALL_CLASS_IDS,
  WEAPON_CATALOG,
  OFFHAND_CATALOG,
  CLASS_ARMOR_TIERS,
  WINGS_BY_CLASS_TIER,
  PET_CATALOG,
  TRINKET_CATALOG,
  JEWEL_INFO,
  createWingsItem,
  createPetItem,
  createTrinketItem,
  resolveItemVisual
} from '../src/data/items.js';
import { itemDisplaySpec } from '../src/engine/itemDisplay.js';
import { isCustomBackpiece } from '../src/engine/classBackpieces.js';
import { readGlbJson } from './validate-assets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const KNOWN_SET_EXCEPTIONS = {
  set_storm_crow:  { missingSlots: ['helm'],   note: 'Magic Gladiator sets intentionally omit independent helm mesh (head uses base_mg).' },
  set_thunder_hawk:{ missingSlots: ['helm'],   note: 'Magic Gladiator sets intentionally omit independent helm mesh (head uses base_mg).' },
  set_valiant:     { missingSlots: ['helm'],   note: 'Magic Gladiator sets intentionally omit independent helm mesh (head uses base_mg).' },
  set_hurricane:   { missingSlots: ['helm'],   note: 'Magic Gladiator sets intentionally omit independent helm mesh (head uses base_mg).' },
  set_volcano:     { missingSlots: ['helm'],   note: 'Magic Gladiator sets intentionally omit independent helm mesh (head uses base_mg).' },
  set_destroy:     { missingSlots: ['helm'],   note: 'Magic Gladiator sets intentionally omit independent helm mesh (head uses base_mg).' },
  set_sacred_fire: { missingSlots: ['gloves'], note: 'Rage Fighter Sacred Fire omits independent gloves mesh (hands use base_rf).' },
  set_storm_hard:  { missingSlots: ['gloves'], note: 'Rage Fighter Storm Hard omits independent gloves mesh (hands use base_rf).' },
  set_piercing:    { missingSlots: ['gloves'], note: 'Rage Fighter Piercing omits independent gloves mesh (hands use base_rf).' },
  set_phoenix_soul:{ missingSlots: ['gloves'], note: 'Rage Fighter Phoenix Soul omits independent gloves mesh (hands use base_rf).' }
};

export function generateItemCoverageMatrix(rootDir = ROOT) {
  const itemsDir = path.join(rootDir, 'assets/models/mu/items');
  const setsDir = path.join(rootDir, 'assets/models/mu/sets');
  const muDir = path.join(rootDir, 'assets/models/mu');

  const hasItemGlb = key => fs.existsSync(path.join(itemsDir, `${key}.glb`));
  const hasSetGlb = key => fs.existsSync(path.join(setsDir, `${key}.glb`));
  const setSlotsCache = new Map();
  const getSetSlots = setId => {
    if (setSlotsCache.has(setId)) return setSlotsCache.get(setId);
    const full = path.join(setsDir, `${setId}.glb`);
    if (!fs.existsSync(full)) { setSlotsCache.set(setId, null); return null; }
    const glb = readGlbJson(full);
    const nodes = new Set((glb.nodes || []).map(n => n.name));
    setSlotsCache.set(setId, nodes);
    return nodes;
  };

  const rows = [];
  const missing = [];
  const exceptions = [];

  // 1. Weapons (all 7 classes)
  for (const cid of ALL_CLASS_IDS) {
    for (const w of (WEAPON_CATALOG[cid] || [])) {
      const item = { slot: 'weapon', name: w.name, modelKey: w.modelKey, weaponKind: w.kind, rarity: 'epic', plus: 9 };
      const vis = resolveItemVisual(item, cid);
      const spec = itemDisplaySpec({ kind: 'item', item }, cid);
      const key = vis.modelKey || vis.weaponKey;
      const ok = !!(key && hasItemGlb(key));
      rows.push({ category: 'weapon', classId: cid, slot: 'weapon', name: w.name, resolvedKey: key, source: 'glb', displayKind: spec.kind, ok });
      if (!ok) missing.push(`weapon:${cid}:${w.name} -> ${key}`);
    }
  }

  // 2. Offhands / Shields / Books (all 7 classes)
  for (const cid of ALL_CLASS_IDS) {
    for (const o of (OFFHAND_CATALOG[cid] || [])) {
      const item = { slot: 'offhand', name: o.name, modelKey: o.modelKey, rarity: 'epic', plus: 9 };
      const vis = resolveItemVisual(item, cid);
      const spec = itemDisplaySpec({ kind: 'item', item }, cid);
      const key = vis.modelKey || vis.offhandKey;
      const ok = !!(key && hasItemGlb(key));
      rows.push({ category: 'offhand', classId: cid, slot: 'offhand', name: o.name, resolvedKey: key, source: 'glb', displayKind: spec.kind, ok });
      if (!ok) missing.push(`offhand:${cid}:${o.name} -> ${key}`);
    }
  }

  // 3. Armor Sets x 5 Slots (all 7 classes) + deliberate exception audit (Plan §6.IV.3)
  const slotToNode = { helm: 'Slot_Helm', armor: 'Slot_Armor', pants: 'Slot_Pants', gloves: 'Slot_Gloves', boots: 'Slot_Boots' };
  for (const cid of ALL_CLASS_IDS) {
    for (const tier of (CLASS_ARMOR_TIERS[cid] || [])) {
      const setExists = hasSetGlb(tier.setId);
      const nodes = getSetSlots(tier.setId);
      for (const slot of ['helm', 'armor', 'pants', 'gloves', 'boots']) {
        const item = { slot, name: `${tier.prefix} ${slot}`, setId: tier.setId, rarity: 'epic', plus: 9 };
        const vis = resolveItemVisual(item, cid);
        const spec = itemDisplaySpec({ kind: 'item', item }, cid);
        const nodeName = slotToNode[slot];
        const hasSlotMesh = !!(nodes && nodes.has(nodeName));
        const knownExc = KNOWN_SET_EXCEPTIONS[tier.setId]?.missingSlots?.includes(slot);
        let exception = null;
        if (!hasSlotMesh && knownExc) {
          exception = KNOWN_SET_EXCEPTIONS[tier.setId].note;
          if (!exceptions.some(e => e.setId === tier.setId && e.classId === cid && e.slot === slot)) {
            exceptions.push({ setId: tier.setId, classId: cid, slot, note: exception });
          }
        }
        const resolvedSet = vis.setId || vis.armorSet;
        const ok = setExists && (hasSlotMesh || !!knownExc) && resolvedSet === tier.setId;
        rows.push({ category: 'armor', classId: cid, slot, name: `${tier.prefix} (${slot})`, resolvedKey: tier.setId, source: hasSlotMesh ? 'glb-slot' : 'base-fallback', displayKind: spec.kind, exception, ok });
        if (!ok) missing.push(`armor:${cid}:${tier.setId}:${slot}`);
      }
    }
  }

  // 4. Wings & Capes (all 7 classes x 3 tiers)
  for (const cid of ALL_CLASS_IDS) {
    for (let t = 1; t <= 3; t++) {
      const w = createWingsItem(t, cid);
      const vis = resolveItemVisual(w, cid);
      const spec = itemDisplaySpec({ kind: 'item', item: w }, cid);
      const isCustom = isCustomBackpiece(vis.wingKey);
      const ok = !!(vis.wingKey && (isCustom || hasItemGlb(vis.wingKey)));
      rows.push({ category: 'wings', classId: cid, slot: 'wings', name: w.name, resolvedKey: vis.wingKey, source: isCustom ? 'procedural-3d' : 'glb', displayKind: spec.kind, ok });
      if (!ok) missing.push(`wings:${cid}:t${t}:${w.name} -> ${vis.wingKey}`);
    }
  }

  // 5. Pets, Trinkets, Rings, Jewels & Physical Drops
  for (const pet of PET_CATALOG) {
    const item = createPetItem(pet.id);
    const spec = itemDisplaySpec({ kind: 'item', item }, 'dk');
    rows.push({ category: 'pet', classId: 'all', slot: 'pet', name: pet.name, resolvedKey: spec.kind, source: 'procedural-3d', displayKind: spec.kind, ok: !!spec.kind });
  }
  for (const tr of TRINKET_CATALOG) {
    const item = createTrinketItem(tr.id);
    const spec = itemDisplaySpec({ kind: 'item', item }, 'dk');
    rows.push({ category: 'trinket', classId: 'all', slot: 'trinket', name: tr.name, resolvedKey: spec.kind, source: 'procedural-3d', displayKind: spec.kind, ok: !!spec.kind });
  }
  for (const jKey of Object.keys(JEWEL_INFO)) {
    const dropKey = ['bless', 'soul', 'life', 'chaos'].includes(jKey) ? `drop_${jKey}` : null;
    const spec = itemDisplaySpec({ kind: 'jewel', jewelKey: jKey }, 'dk');
    const ok = dropKey ? fs.existsSync(path.join(muDir, `${dropKey}.glb`)) : !!spec.kind;
    rows.push({ category: 'jewel', classId: 'all', slot: 'jewel', name: JEWEL_INFO[jKey].name, resolvedKey: dropKey || spec.kind, source: dropKey ? 'glb' : 'procedural-3d', displayKind: spec.kind, ok });
    if (!ok) missing.push(`jewel:${jKey}`);
  }
  for (const dropGlb of ['drop_zen', 'drop_box']) {
    const ok = fs.existsSync(path.join(muDir, `${dropGlb}.glb`));
    rows.push({ category: 'drop', classId: 'all', slot: 'drop', name: dropGlb, resolvedKey: dropGlb, source: 'glb', displayKind: 'prop', ok });
    if (!ok) missing.push(`drop:${dropGlb}`);
  }

  return {
    ok: missing.length === 0,
    totalEntries: rows.length,
    coveredEntries: rows.filter(r => r.ok).length,
    missing,
    exceptions,
    rows
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = generateItemCoverageMatrix();
  const outIdx = process.argv.indexOf('--out');
  if (outIdx >= 0 && process.argv[outIdx + 1]) {
    fs.writeFileSync(process.argv[outIdx + 1], JSON.stringify(report, null, 2), 'utf8');
  }
  console.log(JSON.stringify({
    ok: report.ok,
    totalEntries: report.totalEntries,
    coveredEntries: report.coveredEntries,
    missingCount: report.missing.length,
    exceptionsCount: report.exceptions.length,
    exceptions: report.exceptions
  }, null, 2));
  if (!report.ok) process.exit(1);
}
