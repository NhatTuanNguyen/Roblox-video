import * as THREE from 'three';
import {gsap} from 'gsap';
import {parseEpisode,type Episode,type SceneSpec,type TimelineScene} from './schema.ts';
import {createCharacter,poseRig,setExpression,createProp,updateProp,type Rig,type BuiltProp} from './models.ts';
import {buildSet} from './sets.ts';
import {dressRig,makeCinema,updateCinema,updateCinematicRig,addCinematicSky,makeDissolution,updateDissolution,type Dissolution,type Cinema} from './cinematic.ts';
import {articulate,poseArticulated,aimImpact,orientShield,updateContinuousLimbs,type Articulation} from './articulated.ts';
import {horrorLighting,drawScreen} from './atmosphere.ts';
import {motionSample,type MotionSample} from './motion.ts';
import {portraitFraming,widenFov,type FramingMode,type PortraitFraming} from './framing.ts';
const smooth=gsap.parseEase('power2.inOut');
const linear=gsap.parseEase('none');
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
interface Shot{
 scene:THREE.Scene;
 actors:Map<string,Rig>;
 props:BuiltProp[];
 camera:THREE.PerspectiveCamera;
 framing:PortraitFraming;
 background:THREE.Color;
 spec:SceneSpec;
 cinema?:Cinema;
 dissolves:Map<string,Dissolution>;
 joints:Map<string,Articulation>;
}
const palettes={
 day:{sky:'#91bdd7',fog:'#a8c6d7',hemi:'#e9f5ff',ground:'#9a8c77',sun:'#fff0ce',intensity:2.35,ambient:2.0},
 sunset:{sky:'#d1a599',fog:'#c0a69c',hemi:'#ffd8ae',ground:'#686984',sun:'#ffbf86',intensity:2.4,ambient:1.5},
 night:{sky:'#1a2944',fog:'#2c4261',hemi:'#9bbde4',ground:'#5e5577',sun:'#bddcfa',intensity:1.5,ambient:1.3},
 suspense:{sky:'#28394f',fog:'#364760',hemi:'#b8d1e9',ground:'#5c626e',sun:'#e8d2b3',intensity:1.7,ambient:1.25}
} as const;
export class StoryForge {
 readonly renderer:THREE.WebGLRenderer;
 private episode:Episode|null=null;
 private timeline:TimelineScene[]=[];
 private cache=new Map<number,Shot>();
 private sceneIndex=-1;
 private width=720;private height=1280;private framing:FramingMode='tiktok';
 private composite=document.createElement('canvas');
 constructor(private canvasTarget:HTMLElement){
  this.renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:false,powerPreference:'high-performance'});
  this.renderer.setPixelRatio(1);this.renderer.setSize(this.width,this.height,false);
  this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.15;
  canvasTarget.prepend(this.renderer.domElement);
 }
 load(raw:unknown,timeline:TimelineScene[],width=720,height=1280,framing:FramingMode='tiktok'){
  const e=parseEpisode(raw);
  if(timeline.length!==e.scenes.length)throw new Error('Timeline and episode scene counts do not match');
  let end=0;timeline.forEach((s,i)=>{
   if(s.sceneId!==e.scenes[i].id||Math.abs(s.start-end)>.0001||s.end<=s.start||s.frames!==Math.round((s.end-s.start)*e.fps)||s.voiceStart<s.start||s.voiceEnd>s.end+.0001)throw new Error('Invalid scene timeline at '+i);
   end=s.end;
  });
  this.episode=e;this.timeline=timeline;this.cache.clear();this.sceneIndex=-1;
  this.width=width;this.height=height;this.framing=framing;this.renderer.setSize(width,height,false);this.composite.width=width;this.composite.height=height;
  this.frame(0);return {duration:end,sceneCount:e.scenes.length,fps:e.fps,width,height};
 }
 private makeShot(index:number){
  if(!this.episode)throw new Error('No episode loaded');
  const spec=this.episode.scenes[index],scene=new THREE.Scene(),colors=palettes[spec.lighting],background=new THREE.Color(colors.sky);
  scene.background=background.clone();scene.fog=new THREE.Fog(colors.fog,19,65);
  const cinematic=spec.look==='cinematic',horror=spec.look==='horror';
  scene.add(new THREE.HemisphereLight(colors.hemi,colors.ground,colors.ambient*(cinematic?.48:horror?.70:1)));
  const sun=new THREE.DirectionalLight(cinematic?'#ffbf77':horror&&spec.lighting!=='day'?'#b8d8ed':colors.sun,colors.intensity*(cinematic?1.35:horror?.75:1));
  sun.position.set(cinematic?-9:-6,10,cinematic?-7:7);sun.target.position.set(0,0,0);
  sun.castShadow=true;sun.shadow.mapSize.set(cinematic?2048:1024,cinematic?2048:1024);
  const sc=sun.shadow.camera;sc.left=-11;sc.right=11;sc.top=11;sc.bottom=-11;sc.near=.5;sc.far=34;sc.updateProjectionMatrix();
  sun.shadow.bias=-.0005;sun.shadow.normalBias=.036;sun.shadow.radius=3;
  scene.add(sun,sun.target);
  // Camera-side fill leaves dark scenes legible on phones.
  const fill=new THREE.DirectionalLight(spec.lighting==='night'?'#8bace7':'#f5dac9',spec.lighting==='day'?.55:.75);fill.position.set(5,3,8);scene.add(fill);
  if(cinematic){addCinematicSky(scene);const rim=new THREE.DirectionalLight('#83ccff',1.55);rim.position.set(6,4,4);scene.add(rim);scene.fog=new THREE.FogExp2('#8a8884',.035);}
  if(horror)horrorLighting(scene,spec);
  scene.add(buildSet(spec.set,spec.lighting));
  const actors=new Map<string,Rig>(),dissolves=new Map<string,Dissolution>(),joints=new Map<string,Articulation>();
  for(const a of spec.actors){const rig=createCharacter(this.episode.characters[a.character],a.held);dressRig(rig,a.held,a.stones);if(spec.rig==='articulated')joints.set(a.id,articulate(rig));actors.set(a.id,rig);scene.add(rig.root);const d=makeDissolution(scene,rig,a);if(d)dissolves.set(a.id,d);}
  const props=spec.props.map(p=>{const b=createProp(p);scene.add(b.root);return b});
  const camera=new THREE.PerspectiveCamera(spec.camera.from.fov,this.width/this.height,.06,90);
  const framing=this.framing==='tiktok'?portraitFraming(spec,this.episode.characters,this.timeline[index].end-this.timeline[index].start,this.width/this.height):{factor:1,offsetX:0,offsetY:0};
  if(this.framing==='tiktok')camera.setViewOffset(this.width,this.height,framing.offsetX*this.width,framing.offsetY*this.height,this.width,this.height);
  return {scene,actors,props,camera,framing,background,spec,dissolves,joints,cinema:cinematic?makeCinema(scene,spec):undefined};
 }
 private getShot(index:number){
  let x=this.cache.get(index);if(!x){x=this.makeShot(index);this.cache.set(index,x)}return x;
 }
 frame(time:number){
  if(!this.episode)throw new Error('No episode loaded');
  const duration=this.timeline.at(-1)!.end,t=Math.max(0,Math.min(time,duration-1e-6));
  let i=this.timeline.findIndex(x=>t<x.end);if(i<0)i=this.timeline.length-1;
  const cut=this.timeline[i],shot=this.getShot(i),{spec}=shot, local=t-cut.start,p=clamp(local/(cut.end-cut.start)),q=smooth(p);
  this.sceneIndex=i;
  const contacts:{rig:Rig,joints:Articulation,m:MotionSample}[]=[];
  for(const a of spec.actors){
   const r=shot.actors.get(a.id)!,progress=clamp((p-a.motionFrom)/(a.motionUntil-a.motionFrom)),motion=a.pose==='walk'||a.pose==='run'||a.pose==='charge'?linear(progress):smooth(progress);
   r.root.visible=p>=a.visibleFrom&&p<=a.visibleUntil;
   const to=a.to??a.from;
   r.root.position.set(...a.from.position.map((v,j)=>lerp(v,to.position[j],motion)) as [number,number,number]);
   r.root.rotation.y=lerp(a.from.yaw,to.yaw,q);r.root.scale.setScalar(r.character.scale*lerp(a.from.scale,to.scale,q));
   const pose=p>=a.changeAt?a.poseAfter??a.pose:a.pose,expr=p>=a.changeAt?a.expressionAfter??a.expression:a.expression;
   const poseProgress=shot.cinema&&a.poseAfter?(p<a.changeAt?clamp(p/Math.max(.001,a.changeAt)):clamp((p-a.changeAt)/Math.max(.001,1-a.changeAt))):p;
   const joints=shot.joints.get(a.id);
   if(joints){
    const m:MotionSample=a.beats?motionSample(a,p,cut.end-cut.start):{position:r.root.position.toArray(),yaw:r.root.rotation.y,pose,previous:pose,previousPhase:0,blend:1,expression:expr,phase:poseProgress,elapsed:local,speed:a.to?Math.hypot(a.to.position[0]-a.from.position[0],a.to.position[2]-a.from.position[2])/((cut.end-cut.start)*(a.motionUntil-a.motionFrom)):0};
    r.root.position.set(...m.position);r.root.rotation.y=m.yaw;setExpression(r,m.expression);poseArticulated(r,joints,m,local);if(shot.cinema)updateCinematicRig(r,local,m.phase,m.pose);if(m.pose==='strike'&&m.target)contacts.push({rig:r,joints,m});
   }else{poseRig(r,pose,expr,local,poseProgress);if(shot.cinema)updateCinematicRig(r,local,poseProgress,pose);}
   const d=shot.dissolves.get(a.id);if(d)updateDissolution(d,p);
  }
  for(const c of contacts){const target=shot.actors.get(c.m.target!);if(target?.root.visible)aimImpact(c.rig,c.joints,target,c.m.phase);}
  for(const [id,j] of shot.joints){updateContinuousLimbs(j);orientShield(shot.actors.get(id)!);}
  for(const b of shot.props)updateProp(b,p,local);
  const f=spec.camera.from,to=spec.camera.to??f;
  const cameraQ=smooth(clamp((p-spec.camera.motionFrom)/(spec.camera.motionUntil-spec.camera.motionFrom)));
  const pos=f.position.map((v,j)=>lerp(v,to.position[j],cameraQ)) as [number,number,number];
  const look=f.lookAt.map((v,j)=>lerp(v,to.lookAt[j],cameraQ)) as [number,number,number];
  const shake=shot.cinema?updateCinema(shot.cinema,p,local):0;
  if(shake){pos[0]+=shake*Math.sin(local*57);pos[1]+=shake*.65*Math.cos(local*47);pos[2]+=shake*.35*Math.sin(local*31);}
  shot.camera.position.set(...pos);shot.camera.lookAt(...look);shot.camera.fov=widenFov(lerp(f.fov,to.fov,cameraQ),shot.framing.factor);shot.camera.updateProjectionMatrix();
  let exposure=1.15;
  if(spec.effect==='blackout'){const proximity=Math.max(0,1-Math.abs(p-spec.effectAt)/.20);exposure*=1-.94*proximity}
  if(spec.effect==='flash'){const proximity=Math.max(0,1-Math.abs(p-spec.effectAt)/.10);exposure+=1.5*proximity}
  this.renderer.toneMappingExposure=exposure;
  this.renderer.render(shot.scene,shot.camera);
  return {sceneId:spec.id,sceneIndex:i,progress:p,time:t};
 }
 capture(time:number,quality=.93){
  const state=this.frame(time);const spec=this.episode?.scenes[this.sceneIndex];
  // Opt-in film finish; deterministic, preserves original resolution.
  if(spec&&(spec.look==='cinematic'||spec.look==='horror'||spec.screen)){
   const c=this.composite.getContext('2d')!,w=this.width,h=this.height;
   c.drawImage(this.renderer.domElement,0,0,w,h);
   const g=c.createRadialGradient(w*.5,h*.43,Math.min(w,h)*.22,w*.5,h*.5,h*.65);
   g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(.48,'rgba(0,0,0,0)');g.addColorStop(1,spec.look==='horror'?'rgba(3,8,18,.69)':'rgba(3,10,24,.57)');
   c.fillStyle=g;c.fillRect(0,0,w,h);
   // Brief original title overlay: does not delay the opening action.
   if(spec.look==='cinematic'&&this.sceneIndex===0&&time<1.8){
    const fade=Math.min(1,time/.20,(1.8-time)/.38),x=w*.08,y=h*(this.framing==='tiktok'?.14:.071);
    c.save();c.globalAlpha=Math.max(0,fade);
    c.fillStyle='#e7bc79';c.fillRect(x,y,w*.095,Math.max(2,w*.005));
    c.font=`700 ${Math.round(w*.024)}px Arial, sans-serif`;c.fillText('STORYFORGE  /  CINEMATIC',x,y+h*.031);
    c.font=`900 ${Math.round(w*.048)}px Arial, sans-serif`;c.fillStyle='#f7f3ed';
    const title=this.episode!.title,max=w*(this.framing==='tiktok'?.73:.88);if(c.measureText(title).width<=max)c.fillText(title,x,y+h*.066);
    else {const parts=title.split(' — ');for(let j=0;j<parts.length;j++)c.fillText(parts[j],x,y+h*(.066+j*.034),max)}
    c.restore();
   }
   drawScreen(c,w,h,spec,state.progress,time,this.framing);
   return this.composite.toDataURL('image/jpeg',quality).split(',')[1];
  }
  return this.renderer.domElement.toDataURL('image/jpeg',quality).split(',')[1];
 }
 getDuration(){return this.timeline.at(-1)?.end??0}
}
