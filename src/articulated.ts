import * as THREE from 'three';
import {group,material,type Rig} from './models.ts';
import {createContinuousLimb,updateContinuousLimb,type ContinuousLimb} from './limb.ts';
import type {PoseName} from './schema.ts';
import {clamp01,smooth01,mix,legIK,gaitFoot,gaitProfile,walking,CONTACT_PHASE,type MotionSample} from './motion.ts';
const PI=Math.PI;
export type Articulation={torso:THREE.Group,elbows:THREE.Group[],knees:THREE.Group[],ankles:THREE.Group[],sleeves:ContinuousLimb[],trousers:ContinuousLimb[]};
// Upgrade only opt-in scenes. Existing costumes/props move with the lower limb;
// classic scenes retain identical geometry and their original posing function.
export function articulate(r:Rig):Articulation{
 const torso=group(r.body,[0,1.05,0]);for(const child of [...r.body.children])if(child!==torso&&!r.legs.includes(child as THREE.Group)){torso.add(child);child.position.y-=1.05;}
 const sleeves:ContinuousLimb[]=[],trousers:ContinuousLimb[]=[];
 const elbows=r.arms.map(arm=>{
  const old=[...arm.children];arm.remove(old[0]);const joint=group(arm,[0,-.28,0]);
  sleeves.push(createContinuousLimb(arm,{joint:.28,length:.60,top:.065,width:.37,depth:.48,lowerWidth:.35,lowerDepth:.46,bend:.145,bevel:.055},material(r.character.shirt,.8)));
  for(const c of old.slice(1))if(c.position.y<-.275){joint.add(c);c.position.y+=.28;}
  return joint;
 });
 const knees:THREE.Group[]=[],ankles:THREE.Group[]=[];
 for(const leg of r.legs){const old=[...leg.children];leg.remove(old[0]);const knee=group(leg,[0,-.43,0]),ankle=group(knee,[0,-.40,0]);knees.push(knee);ankles.push(ankle);trousers.push(createContinuousLimb(leg,{joint:.43,length:.90,top:.06,width:.44,depth:.51,lowerWidth:.42,lowerDepth:.49,bend:.19,bevel:.055},material(r.character.pants,.8)));
  for(const c of old.slice(1)){if(c.position.y<-.78){ankle.add(c);c.position.y+=.83;}else if(c.position.y<-.425){knee.add(c);c.position.y+=.43;}}
 }
 return {torso,elbows,knees,ankles,sleeves,trousers};
}
export function updateContinuousLimbs(j:Articulation){
 for(let i=0;i<2;i++){updateContinuousLimb(j.sleeves[i],j.elbows[i].rotation.x);updateContinuousLimb(j.trousers[i],j.knees[i].rotation.x);}
}
type State={hipY:number,torsoX:number,torsoY:number,torsoZ:number,headX:number,arms:number[],spread:number[],elbows:number[],hips:number[],knees:number[],ankles:number[],roll:number,airborne:number};
function state(pose:PoseName,p:number,t:number,speed:number,distance?:number,pace?:number):State{
 const s:State={hipY:-.035,torsoX:.02,torsoY:0,torsoZ:0,headX:0,arms:[.08,.08],spread:[.07,-.07],elbows:[-.24,-.24],hips:[-.12,-.12],knees:[.24,.24],ankles:[-.12,-.12],roll:0,airborne:0};
 if(walking(pose)){
  const v=Math.max(0,speed),profile=gaitProfile(pose==='run'||pose==='charge',pace??v),stride=profile.stride;
  const phase=(distance??t*v)/(2*stride);const amp=Math.min(1,v/.75);s.hipY=-.11+.04*Math.cos(phase*PI*4)*amp;s.torsoX=profile.lean*amp;s.torsoY=.13*Math.sin(phase*PI*2)*amp;s.torsoZ=.045*Math.cos(phase*PI*2)*amp;
  const feet=[gaitFoot(phase,stride,profile.lift,profile.duty),gaitFoot(phase+.5,stride,profile.lift,profile.duty)];
  // A genuine run has a short flight phase when both feet are swinging.
  s.airborne=Math.min(feet[0].lift,feet[1].lift)*.55*profile.effort;
  for(let i=0;i<2;i++){const f=feet[i],ik=legIK(-(.83+s.hipY)+f.lift,pose==='backstep'?-f.z:f.z);s.hips[i]=ik.hip;s.knees[i]=ik.knee;s.ankles[i]=ik.ankle;s.arms[i]=(i?1:-1)*.72*Math.cos(phase*PI*2)*amp;s.elbows[i]=-profile.elbow;}
 }else if(pose==='phone-ear'){
  s.arms=[-.08,-1.45];s.spread=[.09,-.25];s.elbows=[-.18,-1.48];s.torsoY=-.06;s.headX=.08;s.torsoZ=.025*Math.sin(t*2);
 }else if(pose==='phone-read'){
  s.arms=[-.1,-.84];s.elbows=[-.20,-1.10];s.spread=[.08,-.10];s.headX=.37;s.torsoX=.11;
 }else if(pose==='wave'){
  s.arms=[.02,-1.34];s.spread=[.06,-.64-.20*Math.sin(t*6.8)];s.elbows=[-.20,-1.10-.18*Math.sin(t*6.8+.8)];s.headX=.03;s.torsoZ=.025*Math.sin(t*3);
 }else if(pose==='strike'){
  // Wind-up > fast acceleration > full reach at 48% > deceleration and recovery.
  const wind=p<.24?smooth01(p/.24):1-smooth01((p-.24)/.24),hit=p<CONTACT_PHASE?smooth01((p-.24)/(.48-.24)):1-smooth01((p-.48)/.52);
  s.hipY=-.12-.07*wind;s.torsoY=-.55*wind+.60*hit;s.torsoX=.10+.12*hit;s.arms=[-.65,-.35+.95*wind-1.22*hit];s.spread=[.35,-.20-.28*wind];s.elbows=[-1.05,-1.65*wind-.08*hit-.28*(1-wind-hit)];s.hips=[-.48,-.15];s.knees=[.53,.35];s.ankles=[-.05,-.2];
 }else if(pose==='block'||pose==='guard'){
  const k=pose==='block'?Math.sin(Math.PI*p):.2;s.hipY=-.16-.07*k;s.torsoX=.18;s.torsoY=-.14;s.arms=[-1.05,-.45];s.spread=[.12,-.21];s.elbows=[-.78,-1.15];s.torsoZ=.015*Math.sin(t*3);s.headX=.025*Math.sin(t*2);s.hips=[-.42,.06];s.knees=[.67,.37];s.ankles=[-.25,-.43];
 }else if(pose==='stagger'){
  const hit=Math.sin(PI*Math.min(1,p*1.8));s.hipY=-.08-.18*hit;s.torsoX=-.48*hit;s.torsoY=.38*hit;s.headX=-.18*hit;s.arms=[.40*hit,.65*hit];s.spread=[.65*hit,-.6*hit];s.elbows=[-.40,-.4];s.hips=[-.58,.30];s.knees=[.72,.25];s.ankles=[-.14,-.55];
 }else if(pose==='fall'){
  const k=smooth01(p/.75);s.roll=-1.43*k;s.hipY=.39*k-.035;s.arms=[.32,-.55];s.spread=[.48,-.64];s.elbows=[-.25,-.50];s.hips=[-.52,-.25];s.knees=[.48,.65];s.ankles=[-.07,-.40];
 }else if(pose==='land'||pose==='crouch'||pose==='kneel'){
  const recoil=pose==='land'?Math.sin(PI*smooth01(p)):.85;s.hipY=-.18-.33*recoil;s.torsoX=.37+.24*recoil;s.hips=[-.68,-.82];s.knees=[1.25,1.40];s.ankles=[-.57,-.58];s.arms=[-.45,-.75];s.elbows=[-.74,-.80];if(pose==='kneel'){s.hips[1]=.25;s.knees[1]=1.65;s.ankles[1]=-.3;}
 }else if(pose==='leap'){
  const k=Math.sin(PI*p);s.hipY=.65*k-.08;s.torsoX=.18;s.hips=[-.72,-.32];s.knees=[1.03,.85];s.arms=[-.9,-1.25];s.elbows=[-.7,-.55];
 }else if(pose==='summon'||pose==='reach'||pose==='point'||pose==='snap'||pose==='gasp'||pose==='hug'){
  const lift=pose==='snap'?0:1;const arm=pose==='snap'?0:1;s.arms[arm]=pose==='summon'?-2.30:pose==='snap'?-.78:-1.15;s.elbows[arm]=pose==='summon'?-.21:pose==='snap'?-1.0:-.48;s.spread[arm]=arm?-.26:.2;s.torsoX=pose==='summon'?-.13:.04;s.headX=-.12*lift;
  if(pose==='gasp'||pose==='hug'){s.arms=[-1.0,-1.0];s.elbows=[-.95,-.95];s.spread=[.12,-.12];}
 }else {s.hipY=-.04+.009*Math.sin(t*2.5);s.torsoZ=.014*Math.sin(t*1.9);s.elbows=[-.22,-.22]}
 return s;
}
export function poseArticulated(r:Rig,j:Articulation,m:MotionSample,clock:number){
 const scale=r.root.scale.x,local=(v?:number)=>v===undefined?undefined:v/scale;
 const s=state(m.pose,m.phase,m.elapsed,m.speed/scale,local(m.distance),local(m.pace)),old=state(m.previous,m.previousPhase,m.previousElapsed??clock,(m.previousSpeed??0)/scale,local(m.previousDistance),local(m.previousPace)),w=m.blend;
 const shield=r.body.getObjectByName('cinematic-shield'),axe=r.body.getObjectByName('cinematic-axe');
 if(axe)axe.rotation.set(0,0,-PI/2);
 // A shielded fighter bashes with the shield arm, with the free arm guarding.
 if(shield&&m.pose==='strike'){s.arms.reverse();s.elbows.reverse();s.spread=[-s.spread[1],-s.spread[0]];s.torsoY*=-1}
 if(shield&&m.previous==='strike'){old.arms.reverse();old.elbows.reverse();old.spread=[-old.spread[1],-old.spread[0]];old.torsoY*=-1}
 const val=(key:keyof State)=>mix(old[key] as number,s[key] as number,w),arr=(key:keyof State,i:number)=>mix((old[key] as number[])[i],(s[key] as number[])[i],w);
 r.body.rotation.set(val('roll'),0,0);r.body.position.set(0,val('hipY'),0);j.torso.rotation.set(val('torsoX'),val('torsoY'),val('torsoZ'));r.head.rotation.set(val('headX'),0,0);
 for(let i=0;i<2;i++){r.arms[i].rotation.set(arr('arms',i),0,arr('spread',i));j.elbows[i].rotation.set(arr('elbows',i),0,0);r.legs[i].rotation.set(arr('hips',i),0,0);j.knees[i].rotation.set(arr('knees',i),0,0);j.ankles[i].rotation.set(arr('ankles',i),0,0);}
 // Without root jumps/falls, correct approximate sole contact to avoid hovering.
 if(!['leap','fall','kneel'].includes(m.pose)){r.root.updateMatrixWorld(true);let min=Infinity;for(const a of j.ankles){const sole=a.localToWorld(new THREE.Vector3(0,-.22,.065));min=Math.min(min,sole.y-r.root.position.y);}r.body.position.y-=min/r.root.scale.y;r.body.position.y+=val('airborne');}
}
// Contact is an authored visual event: close the hand toward the other actor's
// chest at impact, within the physical reach of the articulated segments.
export function aimImpact(r:Rig,j:Articulation,target:Rig,phase:number){
 const strength=Math.max(0,1-Math.abs(phase-CONTACT_PHASE)/.17);if(!strength)return;
 const armIndex=r.body.getObjectByName('cinematic-shield')?0:1,shoulder=r.arms[armIndex];r.root.updateMatrixWorld(true);target.root.updateMatrixWorld(true);
 const contact=target.body.localToWorld(new THREE.Vector3(0,1.52,0));
 const shoulderWorld=shoulder.getWorldPosition(new THREE.Vector3()),direction=shoulderWorld.clone().sub(contact).normalize();
 contact.addScaledVector(direction,.33*target.root.scale.x);
 const axe=r.body.getObjectByName('cinematic-axe');
 // For a long prop the head, not the grip, should reach the target.
 const goal=contact.clone().addScaledVector(direction,axe?.parent?.isObject3D ? .88*r.root.scale.x:0);
 const local=shoulder.parent!.worldToLocal(goal).sub(shoulder.position);if(local.lengthSq()<.01)return;
 // Forearm stays connected; blend toward extension rather than stretching mesh.
 const length=Math.max(.18,Math.min(.80,local.length())),upper=.28,lower=.52;const bend=Math.acos(Math.max(-1,Math.min(1,(length*length-upper*upper-lower*lower)/(2*upper*lower))));
 const offset=Math.atan2(lower*Math.sin(bend),upper+lower*Math.cos(bend));
 const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,-1,0),local.normalize());q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),offset));shoulder.quaternion.slerp(q,smooth01(strength));j.elbows[armIndex].rotation.x=mix(j.elbows[armIndex].rotation.x,-bend,strength);
 if(axe?.parent){r.root.updateMatrixWorld(true);const aim=axe.parent.worldToLocal(contact.clone()).sub(axe.position);if(aim.lengthSq()>.01)axe.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),aim.normalize()),smooth01(strength));}
}

// Keep shield plate facing the opponent rather than rotating flat with the arm.
export function orientShield(r:Rig){
 const shield=r.body.getObjectByName('cinematic-shield');if(!shield||!shield.parent)return;
 r.root.updateMatrixWorld(true);const facing=r.root.getWorldQuaternion(new THREE.Quaternion());
 const inv=shield.parent.getWorldQuaternion(new THREE.Quaternion()).invert();shield.quaternion.copy(inv.multiply(facing));
}
