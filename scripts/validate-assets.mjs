#!/usr/bin/env node
// Plan Gráfico D §6.I.6 & §6.III — Asset Catalog, 44-Clip Skeleton & 13-Map Manifest Validator
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const REQUIRED_PLAYER_CLIPS = [
  'IdleMale', 'IdleFemale', 'IdleSum', 'IdleSword', 'Idle2H', 'IdleBow', 'IdleWand',
  'IdleFly', 'IdleFlyBow',
  'WalkMale', 'WalkFemale', 'WalkSword', 'Walk2H', 'WalkBow',
  'Run', 'RunSword', 'Run2H', 'RunBow', 'RunWand',
  'Fly', 'FlyBow',
  'AttackSword1', 'AttackSword2', 'Attack2H1', 'Attack2H2', 'AttackBow', 'AttackFlyBow', 'AttackFist',
  'SkillWheel', 'SkillFury', 'SkillSpear', 'SkillHand', 'SkillWeapon', 'SkillFlash',
  'SkillInferno', 'SkillElfBuff', 'SkillMultiShot', 'SkillVitality', 'SkillRfKick', 'SkillRfThrust',
  'Defense', 'Hit', 'Die'
];

export function readGlbJson(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 20 || buf.toString('ascii', 0, 4) !== 'glTF') {
    throw new Error(`Invalid GLB header: ${filePath}`);
  }
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
}

export function validateAssets(rootDir = ROOT) {
  const errors = [];
  const warnings = [];
  const manifestPath = path.join(rootDir, 'assets/models/manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const models = manifest.models || {};

  // 1. Validate all manifest relative URLs exist on disk (no absolute paths)
  let checkedManifestEntries = 0;
  for (const [key, cfg] of Object.entries(models)) {
    checkedManifestEntries++;
    if (!cfg?.url || cfg.url.startsWith('/') || cfg.url.includes('..')) {
      errors.push(`manifest[${key}]: invalid relative url "${cfg?.url}"`);
      continue;
    }
    const full = path.join(rootDir, cfg.url);
    if (!fs.existsSync(full)) {
      errors.push(`manifest[${key}]: missing file ${cfg.url}`);
    }
  }

  // 2. Verify player_skeleton.glb preserves all 60 joints & 44 clips (never stripped by optimize-models!)
  const skelPath = path.join(rootDir, 'assets/models/mu/player_skeleton.glb');
  const skelGlb = readGlbJson(skelPath);
  const clipNames = (skelGlb.animations || []).map(a => a.name);
  const clipSet = new Set(clipNames);
  const jointCount = skelGlb.skins?.[0]?.joints?.length || 0;
  for (const req of REQUIRED_PLAYER_CLIPS) {
    if (!clipSet.has(req)) errors.push(`player_skeleton.glb missing required clip "${req}"`);
  }
  if (clipNames.length < 44) {
    errors.push(`player_skeleton.glb expected >= 44 clips, found ${clipNames.length}`);
  }
  if (jointCount !== 60) {
    warnings.push(`player_skeleton.glb joint count=${jointCount} (expected 60)`);
  }

  // 3. Validate all 26 armor sets & 7 base sets + audit known slot-mesh exceptions (Plan §6.IV.3)
  const setsDir = path.join(rootDir, 'assets/models/mu/sets');
  const setFiles = fs.readdirSync(setsDir).filter(f => f.endsWith('.glb')).sort();
  const setSlotAudit = {};
  for (const file of setFiles) {
    const id = file.replace(/\.glb$/, '');
    const glb = readGlbJson(path.join(setsDir, file));
    const nodeNames = new Set((glb.nodes || []).map(n => n.name));
    const slots = ['Slot_Helm', 'Slot_Armor', 'Slot_Pants', 'Slot_Gloves', 'Slot_Boots'].filter(s => nodeNames.has(s));
    setSlotAudit[id] = slots;
  }

  // 4. Validate all 13 zone map manifests (assets/maps/<zone>/objects.json)
  const mapsDir = path.join(rootDir, 'assets/maps');
  const zoneDirs = fs.readdirSync(mapsDir).filter(d => fs.existsSync(path.join(mapsDir, d, 'objects.json'))).sort();
  let totalPlacements = 0;
  let totalObjectTypes = 0;
  const mapSummary = {};
  for (const zid of zoneDirs) {
    const objJson = JSON.parse(fs.readFileSync(path.join(mapsDir, zid, 'objects.json'), 'utf8'));
    const typesObj = objJson.types || {};
    const instancesObj = objJson.instances || {};
    const typeEntries = Object.entries(typesObj);
    let zonePlacements = 0;
    for (const [tid, cfg] of typeEntries) {
      if (cfg?.url) {
        if (cfg.url.startsWith('/') || cfg.url.includes('..')) {
          errors.push(`map[${zid}].types[${tid}]: invalid relative url "${cfg.url}"`);
        } else if (!fs.existsSync(path.join(rootDir, cfg.url))) {
          errors.push(`map[${zid}].types[${tid}]: missing file ${cfg.url}`);
        }
      }
      const rawInst = instancesObj[tid];
      const instCount = Array.isArray(rawInst) ? Math.floor(rawInst.length / 7) : (Number(cfg?.count) || 0);
      zonePlacements += instCount;
    }
    totalPlacements += zonePlacements;
    totalObjectTypes += typeEntries.length;
    mapSummary[zid] = { types: typeEntries.length, placements: zonePlacements, lights: (objJson.lights || []).length };
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    manifestCount: checkedManifestEntries,
    skeleton: { clips: clipNames.length, joints: jointCount },
    setsCount: setFiles.length,
    setSlotAudit,
    mapsCount: zoneDirs.length,
    totalObjectTypes,
    totalPlacements,
    mapSummary
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = validateAssets();
  console.log(JSON.stringify({
    ok: res.ok,
    manifestCount: res.manifestCount,
    skeleton: res.skeleton,
    setsCount: res.setsCount,
    mapsCount: res.mapsCount,
    totalPlacements: res.totalPlacements,
    errors: res.errors,
    warnings: res.warnings
  }, null, 2));
  if (!res.ok) process.exit(1);
}
