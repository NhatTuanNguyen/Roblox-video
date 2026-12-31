import * as THREE from "three";
import type { Episode, SceneSpec, Vec } from "./schema.ts";
import { clamp01, motionSample } from "./motion.ts";

export type FramingMode = "tiktok" | "original";
export const TIKTOK_SAFE = { left: .18, right: .82, top: .14, bottom: .72 } as const;
export type PortraitFraming = { factor: number; offsetX: number; offsetY: number };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (p: number) => p < .5 ? 4*p*p*p : 1-4*(1-p)**3;
const mixVec = (a: Vec, b: Vec, t: number) => a.map((v,i)=>mix(v,b[i],t)) as Vec;
const clamp = (x:number, low:number, high:number) => Math.max(low,Math.min(high,x));
export function widenFov(fov:number, factor:number) {
  return Math.min(94, THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(fov)/2)*factor)));
}

// A shot-wide fit, not a feedback loop: sample the authored camera and actor
// paths once and keep fixed offsets/lens expansion for the entire cut. This
// avoids breathing/jitter and never changes world geometry, gait, or timing.
export function portraitFraming(spec:SceneSpec, characters:Episode["characters"], duration:number, aspect=9/16):PortraitFraming {
  const camera=new THREE.PerspectiveCamera(spec.camera.from.fov,aspect,.06,90);
  const points=new Set<number>(Array.from({length:21},(_,i)=>i/20));
  for(const actor of spec.actors) {
    points.add(actor.visibleFrom);points.add(actor.visibleUntil);
    for(const beat of actor.beats??[]) points.add(beat.at);
  }
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  const from=spec.camera.from,to=spec.camera.to??from;
  for(const p of points) {
    const q=ease(clamp01((p-spec.camera.motionFrom)/(spec.camera.motionUntil-spec.camera.motionFrom)));
    camera.position.set(...mixVec(from.position,to.position,q));
    camera.lookAt(...mixVec(from.lookAt,to.lookAt,q));
    camera.fov=mix(from.fov,to.fov,q);
    camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    for(const a of spec.actors) {
      if(p<a.visibleFrom||p>a.visibleUntil)continue;
      const end=a.to??a.from,phase=clamp01((p-a.motionFrom)/(a.motionUntil-a.motionFrom));
      const m=a.beats?motionSample(a,p,duration):undefined;
      const linear=["walk","run","charge"].includes(a.pose);
      const pos=m?.position??mixVec(a.from.position,end.position,linear?phase:ease(phase));
      const actorQ=ease(p);
      const yaw=m?.yaw??mix(a.from.yaw,end.yaw,actorQ);
      const k=characters[a.character].scale*mix(a.from.scale,end.scale,actorQ);
      const pose=m?.pose??(p>=a.changeAt?a.poseAfter??a.pose:a.pose);
      // Rounded body, hair, shoes and the typical moving hand/foot envelope.
      const top=pose==="leap"?3.7:3.08;
      const radius=["gasp","wave","reach","strike","point","hug","summon"].includes(pose)?1.08:.96;
      const corners:THREE.Vector3[]=[];
      for(const x of [-radius,radius])for(const y of [-.08,top])for(const z of [-.65,.65]){
        const v=new THREE.Vector3(x*k,y*k,z*k).applyAxisAngle(new THREE.Vector3(0,1,0),yaw).add(new THREE.Vector3(...pos));
        // Ignore truly behind-camera actors and don't divide by near-zero depth.
        if(v.clone().applyMatrix4(camera.matrixWorldInverse).z<-.25)corners.push(v.project(camera));
      }
      if(corners.length<4)continue;
      const ax0=Math.min(...corners.map(v=>v.x)),ax1=Math.max(...corners.map(v=>v.x));
      const ay0=Math.min(...corners.map(v=>v.y)),ay1=Math.max(...corners.map(v=>v.y));
      if(ax1< -1.12||ax0>1.12||ay1< -1.12||ay0>1.12)continue;
      // Exclude remote/off-frame extras while keeping partially cropped actors.
      x0=Math.min(x0,ax0);x1=Math.max(x1,ax1);y0=Math.min(y0,ay0);y1=Math.max(y1,ay1);
    }
    // Clues attached to the set are just as important as the actors.
    // Reserve the actual sign/counter envelope, rather than cropping a
    // readable number above a doorway when the characters move up.
    for(const prop of spec.props) {
      if(!prop.text||prop.text==="▲ ▼"||!["floor-display","counter","sign","note"].includes(prop.kind))continue;
      if(prop.action==="appear"&&p<prop.changeAt)continue;
      const w=prop.kind==="floor-display"?1:prop.kind==="counter"?1.45:prop.kind==="note"?1.1:2.8;
      const h=prop.kind==="floor-display"?.42:prop.kind==="counter"?.77:prop.kind==="note"?.75:.92;
      const corners:THREE.Vector3[]=[];
      for(const x of [-w/2,w/2])for(const y of [0,h])for(const z of [-.08,.08]){
        const v=new THREE.Vector3(x*prop.scale,y*prop.scale,z*prop.scale).applyAxisAngle(new THREE.Vector3(0,1,0),prop.yaw).add(new THREE.Vector3(...prop.position));
        if(v.clone().applyMatrix4(camera.matrixWorldInverse).z<-.25)corners.push(v.project(camera));
      }
      if(corners.length<4)continue;
      const px0=Math.min(...corners.map(v=>v.x)),px1=Math.max(...corners.map(v=>v.x));
      const py0=Math.min(...corners.map(v=>v.y)),py1=Math.max(...corners.map(v=>v.y));
      if(px1< -1.15||px0>1.15||py1< -1.15||py0>1.15)continue;
      x0=Math.min(x0,px0);x1=Math.max(x1,px1);y0=Math.min(y0,py0);y1=Math.max(y1,py1);
    }
  }
  if(!Number.isFinite(x0))return {factor:1,offsetX:0,offsetY:0};
  // Reserve a separate band above the characters for authored phone/CCTV
  // clues, and keep feet above the caption row when possible.
  const hasClue=spec.props.some(p=>p.text&&p.text!=="▲ ▼"&&["floor-display","counter","sign","note"].includes(p.kind));
  const actorTop=spec.screen?.kind==="phone"?.255:spec.screen?.kind==="cctv"?.215:hasClue?.21:TIKTOK_SAFE.top;
  const actorBottom=hasClue?.675:.655;
  const targetW=(TIKTOK_SAFE.right-TIKTOK_SAFE.left)*2;
  const targetH=(actorBottom-actorTop)*2;
  const factor=clamp(Math.max(1,(x1-x0)/targetW,(y1-y0)/targetH),1,1.85);
  // Symmetric horizontal safe region: the subject stays on the actual screen center.
  const targetX=0;
  const targetY=1-actorTop-actorBottom;
  return {factor,offsetX:clamp(((x0+x1)/(2*factor)-targetX)/2,-.24,.24),
    offsetY:clamp((targetY-(y0+y1)/(2*factor))/2,-.24,.24)};
}
