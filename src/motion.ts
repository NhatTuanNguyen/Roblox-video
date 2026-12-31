// Deterministic motion sampling: actions occupy explicit intervals, and positions
// are evaluated from absolute time, not previous rendered frames.
import type {ActorSpec,PoseName,Expr,Vec} from './schema.ts';
export const clamp01=(x:number)=>Math.max(0,Math.min(1,x));
export const smooth01=(x:number)=>{const a=clamp01(x);return a*a*(3-2*a)};
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export const walking=(p:PoseName)=>['walk','run','charge','sneak','backstep'].includes(p);
export const CONTACT_PHASE=.48;
export function shortestYaw(a:number,b:number,t:number){return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t}
export type MotionSample={position:Vec,yaw:number,pose:PoseName,previous:PoseName,previousPhase:number,blend:number,expression:Expr,phase:number,elapsed:number,speed:number,distance?:number,pace?:number,previousElapsed?:number,previousSpeed?:number,previousDistance?:number,previousPace?:number,target?:string};
export function motionSample(a:ActorSpec,p:number,duration:number):MotionSample{
 const b=a.beats!;let i=b.findIndex((k,j)=>j>0&&p<k.at)-1;if(i<0)i=b.length-2;
 const k=b[i],n=b[i+1],span=(n.at-k.at)*duration,segmentElapsed=clamp01((p-k.at)/(n.at-k.at))*span,segmentPhase=clamp01(segmentElapsed/span);
 let first=i,last=i+1;while(first>0&&b[first-1].pose===k.pose)first--;while(last<b.length-1&&b[last].pose===k.pose)last++;
 const elapsed=Math.max(0,(p-b[first].at)*duration),phase=clamp01(elapsed/((b[last].at-b[first].at)*duration));
 const easing=k.ease==='linear'?segmentPhase:k.ease==='out'?1-Math.pow(1-segmentPhase,3):smooth01(segmentPhase);
 const dist=(j:number)=>Math.hypot(b[j+1].position[0]-b[j].position[0],b[j+1].position[2]-b[j].position[2]);
 const distance=dist(i),sum=(from:number,to:number)=>{let d=0;for(let j=from;j<to;j++)d+=dist(j);return d};
 const travelled=sum(first,i)+distance*easing,pace=sum(first,last)/((b[last].at-b[first].at)*duration);
 let prior=first-1;while(prior>0&&b[prior-1].pose===b[first-1].pose)prior--;
 const previousElapsed=first?(b[first].at-b[prior].at)*duration:0,previousDistance=first?sum(prior,first):0,previousPace=previousElapsed?previousDistance/previousElapsed:0;
 const previousSpeed=first&&b[first-1].ease==='linear'?dist(first-1)/((b[first].at-b[first-1].at)*duration):0;
 const derivative=k.ease==='linear'?1:k.ease==='out'?3*(1-segmentPhase)**2:6*segmentPhase*(1-segmentPhase);
 return {position:k.position.map((v,j)=>mix(v,n.position[j],easing)) as Vec,yaw:shortestYaw(k.yaw,n.yaw,easing),pose:k.pose,previous:first?b[first-1].pose:k.pose,previousPhase:first?1:0,blend:first?smooth01(elapsed/Math.min(.13,(b[last].at-b[first].at)*duration*.25)):1,expression:k.expression??a.expression,phase,elapsed,speed:distance/span*derivative,distance:travelled,pace,previousElapsed,previousSpeed,previousDistance,previousPace,target:k.target};
}
// Analytic planar two-bone IK. Knees flex backwards; ankle compensates.
export function legIK(y:number,z:number,a=.43,b=.40){
 const d=Math.max(.08,Math.min(a+b-.0001,Math.hypot(y,z)));
 const knee=Math.acos(Math.max(-1,Math.min(1,(d*d-a*a-b*b)/(2*a*b))));
 const hip=Math.atan2(-z,-y)-Math.atan2(b*Math.sin(knee),a+b*Math.cos(knee));
 return {hip,knee,ankle:-hip-knee};
}
// A half gait cycle keeps the planted foot moving backwards relative to actor
// at the same speed as root travel. Swing foot arcs forward, never teleports.
export function gaitFoot(phase:number,stride:number,lift:number,duty=.5){
 const p=((phase%1)+1)%1;
 // Ground contact speed remains -2*stride, regardless of the duty cycle.
 if(p<duty)return {z:stride*(duty-2*p),lift:0};
 const q=(p-duty)/(1-duty);return {z:stride*(-duty+2*duty*smooth01(q)),lift:lift*Math.sin(Math.PI*q)};
}
export function gaitProfile(requestedRun:boolean,pace:number){
 // Do not pose a slowly translating actor like a sprinting one. World pace is
 // expressed in actor-local units, so small characters remain proportional.
 const effort=requestedRun?smooth01((pace-1.05)/.85):0;
 return {effort,stride:Math.min(mix(.55,.75,effort),Math.max(.06,pace/(2*mix(1.1,1.8,effort)))),lift:mix(.13,.25,effort),duty:mix(.5,.38,effort),lean:mix(.13,.30,effort),elbow:mix(.43,1.10,effort)};
}
