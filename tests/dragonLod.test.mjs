import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { THREE } from '../vendor/three-engine.js';
import { dragonController, dragonTier, dragonLevels } from '../src/engine/dragonLod.js';
import { applyMuDetailToMaterial } from '../src/engine/muDetailMaps.js';

function primitives(path) {
  const file = readFileSync('assets/models/mu/' + path + '.glb');
  const end = 20 + file.readUInt32LE(12);
  const glb = JSON.parse(file.subarray(20,end));
  return glb.meshes.flatMap(m => m.primitives.filter(p=>p.extras?.dragonQuarters || p.extras?.dragonStrips).map(p=>{
    const geo = new THREE.BufferGeometry();
    geo.userData = p.extras;
    const a = glb.accessors[p.indices];
    assert.equal(a.componentType,5123);
    const start = end + 8 + glb.bufferViews[a.bufferView].byteOffset + (a.byteOffset || 0);
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(file.buffer,file.byteOffset+start,a.count),1));
    geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(glb.accessors[p.attributes.POSITION].count*3),3));
    if (p.extras.dragonStrips) {
      assert.ok(glb.materials[p.material].normalTexture);
      assert.ok(glb.materials[p.material].pbrMetallicRoughness.metallicRoughnessTexture);
      assert.ok(glb.accessors[p.attributes.TANGENT]);
    }
    return geo;
  }));
}

test('Dragon index variants preserve attributes and stay in bounds for every slot',()=>{
  for(const path of ['sets/set_dragon','items/shd_dragon','items/wpn_knight_blade']){
    const parts=primitives(path);
    assert.ok(parts.length>=2);
    const counts=[0,0,0];
    for(const geo of parts){
      const levels=dragonLevels(geo);
      assert.equal(levels,dragonLevels(geo));
      levels.forEach((item,i)=>{
        if (!item) return;
        assert.equal(item.attributes.position,geo.attributes.position);
        assert.equal(item.index.count%3,0);
        assert.ok(item.index.array.every(v=>v<geo.attributes.position.count));
        counts[i]+=item.index.count/3;
      });
    }
    assert.ok(counts[2]<counts[1] && counts[1]<counts[0]);
  }
});

test('Remote rigs change independently and can recover the original geometry',()=>{
  const geo=primitives('items/shd_dragon').find(g=>g.userData.dragonStrips);
  const a=new THREE.Mesh(geo), b=new THREE.Mesh(geo);
  const controller=dragonController();
  controller.bind(a);
  controller.update(14,'ultra');
  assert.notEqual(a.geometry,b.geometry);
  controller.update(40,'ultra');
  assert.ok(!a.visible && b.visible);
  controller.update(1,'ultra');
  assert.ok(a.visible && a.geometry===geo);
  assert.equal(dragonLevels(new THREE.BoxGeometry()),null);
});

test('Quality and hysteresis prevent oscillation at the switch distance',()=>{
  assert.equal(dragonTier(9,'ultra',0),0);
  assert.equal(dragonTier(9,'ultra',1),1);
  assert.equal(dragonTier(23,'ultra',2),2);
  assert.equal(dragonTier(23,'ultra',1),1);
  assert.equal(dragonTier(16,'low'),2);
  assert.equal(dragonTier(16,'medium'),1);
});

test('The loader retains authored Dragon maps instead of deriving replacements',()=>{
  const map=new THREE.Texture(), normal=new THREE.Texture(), orm=new THREE.Texture();
  const mat=new THREE.MeshStandardMaterial({map,normalMap:normal,metalnessMap:orm,roughnessMap:orm});
  mat.userData.dragonPBR=2;
  applyMuDetailToMaterial(mat,'assets/models/mu/sets/set_dragon.glb',4);
  assert.equal(mat.map,map);
  assert.equal(mat.normalMap,normal);
  assert.equal(mat.metalnessMap,orm);
  assert.equal(mat.userData.gearProfile,'armor');
});

test('All 58 sets have an authored PBR overlay per existing slot and three valid detail levels',()=>{
  const files = readdirSync('assets/models/mu/sets').filter(f=>/^set_.*\.glb$/.test(f));
  assert.ok(files.length>=58);
  let slots=0;
  for(const file of files) {
    const buf=readFileSync('assets/models/mu/sets/'+file);
    const glb=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)));
    assert.equal(glb.skins[0].joints.length,60,file);
    for(const mesh of glb.meshes) {
      const overlays=mesh.primitives.filter(p=>p.extras?.dragonStrips);
      assert.equal(overlays.length,1,file+' '+mesh.name);
      const overlay=overlays[0];
      assert.equal(glb.materials[overlay.material].extras.dragonPBR,2);
      for (const name of ['WEIGHTS_0','JOINTS_0','TANGENT','NORMAL','TEXCOORD_0']) {
        assert.equal(glb.accessors[overlay.attributes[name]].count,glb.accessors[overlay.attributes.POSITION].count);
      }
      slots++;
    }
    const totals=[0,0,0];
    for(const geo of primitives('sets/'+file.slice(0,-4))) {
      const levels=dragonLevels(geo);
      assert.ok(levels,file);
      levels.forEach((variant,i)=>{
        if (!variant) return;
        const idx=variant.index;
        assert.equal(idx.count%3,0,file);
        assert.ok(idx.array.every(v=>v<variant.attributes.position.count),file);
        totals[i]+=idx.count;
      });
    }
    assert.ok(totals[0]>totals[1] && totals[1]>totals[2],file);
  }
  assert.ok(slots>=280);
});
