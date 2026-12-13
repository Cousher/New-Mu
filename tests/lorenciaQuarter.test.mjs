import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {THREE} from '../vendor/three-engine.js';
import {createLorenciaQuarter,registerTavernBatch} from '../src/engine/lorenciaQuarter.js';
import {disposeZoneObjectTree} from '../src/engine/zoneDisposal.js';
import {MU_TW_NOMOVE,worldToMuTile} from '../src/engine/muMapData.js';

test('Lorencia mantiene un presupuesto fijo y libera sus recursos al salir',()=>{
  const {group,update}=createLorenciaQuarter(()=>3.465);
  const entries=group.children;
  assert.equal(entries.filter(x=>x.isInstancedMesh).length,5);
  assert.equal(entries.length,8);
  const disposed=new Set();
  for (const o of entries) {
    assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
    if(o.isInstancedMesh) assert.ok(o.instanceMatrix.array.every(Number.isFinite));
    for (const resource of [o.geometry,o.material]) resource.addEventListener('dispose',()=>disposed.add(resource));
  }
  update(1,false,'medium');
  assert.equal(group.visible,false);
  update(2,true,'low');
  assert.equal(group.visible,true);
  const plume=entries.find(o=>o.isPoints);
  assert.equal(plume.visible,false);
  update(3,true,'ultra');
  assert.equal(plume.visible,true);
  update(4,true,'medium',{position:new THREE.Vector3(180,0,0)});
  assert.equal(group.visible,false);
  disposeZoneObjectTree(group);
  assert.equal(disposed.size,entries.length*2);
});

test('La fragua, los mástiles y el arce usan casillas originalmente bloqueadas',()=>{
  const {group}=createLorenciaQuarter(()=>0);
  const terrain=readFileSync('assets/maps/lorencia/terrain.bin');
  const tree=group.getObjectByName('Lorencia_wood');
  const mat=new THREE.Matrix4();
  tree.getMatrixAt(2,mat);
  for(const v of [...group.children.filter(c=>!c.isInstancedMesh).map(c=>c.position),
    new THREE.Vector3().setFromMatrixPosition(mat)]) {
    const {tx,ty}=worldToMuTile('lorencia',v.x,v.z);
    assert.ok(terrain[4*65536+Math.floor(ty)*256+Math.floor(tx)]&MU_TW_NOMOVE);
  }
});

test('El ajuste de Lumen solo modifica el bar y recupera las matrices originales',()=>{
  const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),2);
  mesh.setMatrixAt(0,new THREE.Matrix4().makeTranslation(-22,3.46,-7.35));
  mesh.setMatrixAt(1,new THREE.Matrix4().makeTranslation(-22,3.46,8));
  const base=mesh.instanceMatrix.array.slice();
  assert.equal(registerTavernBatch(mesh,125),null);
  const apply=registerTavernBatch(mesh,144);
  apply(true);
  assert.ok(mesh.instanceMatrix.array[5]<.7);
  assert.deepEqual(mesh.instanceMatrix.array.slice(16),base.slice(16));
  apply(false);
  assert.deepEqual(mesh.instanceMatrix.array,base);
});
