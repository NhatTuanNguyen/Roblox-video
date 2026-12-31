import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {createContinuousLimb,updateContinuousLimb,limbCenter,type LimbShape} from '../src/limb.ts';

const arm:LimbShape={joint:.28,length:.60,top:.065,width:.37,depth:.48,lowerWidth:.35,lowerDepth:.46,bend:.145,bevel:.055};
const leg:LimbShape={joint:.43,length:.90,top:.06,width:.44,depth:.51,lowerWidth:.42,lowerDepth:.49,bend:.19,bevel:.055};
test('each flexible sleeve or trouser is one closed indexed surface',()=>{
 for(const shape of [arm,leg]){
  const parent=new THREE.Group(),limb=createContinuousLimb(parent,shape,new THREE.MeshBasicMaterial());
  assert.equal(parent.children.length,1);
  const index=limb.mesh.geometry.index!.array,edges=new Map<string,number>();
  for(let i=0;i<index.length;i+=3)for(const [a,b] of [[index[i],index[i+1]],[index[i+1],index[i+2]],[index[i+2],index[i]]]){
   const k=[Math.min(a,b),Math.max(a,b)].join(':');edges.set(k,(edges.get(k)??0)+1);
  }
  assert.ok([...edges.values()].every(n=>n===2),'no open mesh edge');
  const used=new Set(index);assert.equal(used.size,limb.mesh.geometry.attributes.position.count);
 }
});
test('deep bend updates the same geometry while retaining rigid wrist/ankle alignment',()=>{
 for(const shape of [arm,leg]){
  const limb=createContinuousLimb(new THREE.Group(),shape,new THREE.MeshBasicMaterial()),geometry=limb.mesh.geometry;
  const original=Float32Array.from(geometry.attributes.position.array);
  for(const angle of [-1.65,-1.1,0,.8,1.65]){
   updateContinuousLimb(limb,angle);
   assert.equal(limb.mesh.geometry,geometry);
   assert.ok(Array.from(geometry.attributes.position.array).every(Number.isFinite));
   assert.ok(Array.from(geometry.attributes.normal.array).every(Number.isFinite));
   const end=limbCenter(shape.length,shape,angle),d=shape.length-shape.joint;
   assert.ok(Math.abs(end.y+shape.joint+d*Math.cos(angle))<1e-8);
   assert.ok(Math.abs(end.z+d*Math.sin(angle))<1e-8);
  }
  updateContinuousLimb(limb,0);assert.deepEqual(Float32Array.from(geometry.attributes.position.array),original);
 }
});
