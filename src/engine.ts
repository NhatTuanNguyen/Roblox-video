import * as THREE from 'three';
import {gsap} from 'gsap';
import {parseEpisode,type Episode,type SceneSpec,type TimelineScene} from './schema.ts';
import {createCharacter,poseRig,createProp,updateProp,type Rig,type BuiltProp} from './models.ts';
import {buildSet} from './sets.ts';
const smooth=gsap.parseEase('power2.inOut');
const linear=gsap.parseEase('none');
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
interface Shot{
 scene:THREE.Scene;
 actors:Map<string,Rig>;
 props:BuiltProp[];
 camera:THREE.PerspectiveCamera;
 background:THREE.Color;
 spec:SceneSpec;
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
 private width=720;private height=1280;
 constructor(private canvasTarget:HTMLElement){
  this.renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,alpha:false,powerPreference:'high-performance'});
  this.renderer.setPixelRatio(1);this.renderer.setSize(this.width,this.height,false);
  this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.15;
  canvasTarget.prepend(this.renderer.domElement);
 }
 load(raw:unknown,timeline:TimelineScene[],width=720,height=1280){
  const e=parseEpisode(raw);
  if(timeline.length!==e.scenes.length)throw new Error('Timeline and episode scene counts do not match');
  let end=0;timeline.forEach((s,i)=>{
   if(s.sceneId!==e.scenes[i].id||Math.abs(s.start-end)>.0001||s.end<=s.start||s.frames!==Math.round((s.end-s.start)*e.fps)||s.voiceStart<s.start||s.voiceEnd>s.end+.0001)throw new Error('Invalid scene timeline at '+i);
   end=s.end;
  });
  this.episode=e;this.timeline=timeline;this.cache.clear();this.sceneIndex=-1;
  this.width=width;this.height=height;this.renderer.setSize(width,height,false);
  this.frame(0);return {duration:end,sceneCount:e.scenes.length,fps:e.fps,width,height};
 }
 private makeShot(index:number){
  if(!this.episode)throw new Error('No episode loaded');
  const spec=this.episode.scenes[index],scene=new THREE.Scene(),colors=palettes[spec.lighting],background=new THREE.Color(colors.sky);
  scene.background=background.clone();scene.fog=new THREE.Fog(colors.fog,19,65);
  scene.add(new THREE.HemisphereLight(colors.hemi,colors.ground,colors.ambient));
  const sun=new THREE.DirectionalLight(colors.sun,colors.intensity);
  sun.position.set(-6,10,7);sun.target.position.set(0,0,0);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  const sc=sun.shadow.camera;sc.left=-11;sc.right=11;sc.top=11;sc.bottom=-11;sc.near=.5;sc.far=34;sc.updateProjectionMatrix();
  sun.shadow.bias=-.0005;sun.shadow.normalBias=.036;sun.shadow.radius=3;
  scene.add(sun,sun.target);
  // Camera-side fill leaves dark scenes legible on phones.
  const fill=new THREE.DirectionalLight(spec.lighting==='night'?'#8bace7':'#f5dac9',spec.lighting==='day'?.55:.75);fill.position.set(5,3,8);scene.add(fill);
  scene.add(buildSet(spec.set,spec.lighting));
  const actors=new Map<string,Rig>();
  for(const a of spec.actors){const rig=createCharacter(this.episode.characters[a.character],a.held);actors.set(a.id,rig);scene.add(rig.root);}
  const props=spec.props.map(p=>{const b=createProp(p);scene.add(b.root);return b});
  const camera=new THREE.PerspectiveCamera(spec.camera.from.fov,this.width/this.height,.06,90);
  return {scene,actors,props,camera,background,spec};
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
  for(const a of spec.actors){
   const r=shot.actors.get(a.id)!,progress=clamp((p-a.motionFrom)/(a.motionUntil-a.motionFrom)),motion=a.pose==='walk'||a.pose==='run'?linear(progress):smooth(progress);
   r.root.visible=p>=a.visibleFrom&&p<=a.visibleUntil;
   const to=a.to??a.from;
   r.root.position.set(...a.from.position.map((v,j)=>lerp(v,to.position[j],motion)) as [number,number,number]);
   r.root.rotation.y=lerp(a.from.yaw,to.yaw,q);r.root.scale.setScalar(r.character.scale*lerp(a.from.scale,to.scale,q));
   const pose=p>=a.changeAt?a.poseAfter??a.pose:a.pose,expr=p>=a.changeAt?a.expressionAfter??a.expression:a.expression;
   poseRig(r,pose,expr,local,p);
  }
  for(const b of shot.props)updateProp(b,p,local);
  const f=spec.camera.from,to=spec.camera.to??f;
  const pos=f.position.map((v,j)=>lerp(v,to.position[j],q)) as [number,number,number];
  const look=f.lookAt.map((v,j)=>lerp(v,to.lookAt[j],q)) as [number,number,number];
  shot.camera.position.set(...pos);shot.camera.lookAt(...look);shot.camera.fov=lerp(f.fov,to.fov,q);shot.camera.updateProjectionMatrix();
  let exposure=1.15;
  if(spec.effect==='blackout'){const proximity=Math.max(0,1-Math.abs(p-spec.effectAt)/.20);exposure*=1-.94*proximity}
  if(spec.effect==='flash'){const proximity=Math.max(0,1-Math.abs(p-spec.effectAt)/.10);exposure+=1.5*proximity}
  this.renderer.toneMappingExposure=exposure;
  this.renderer.render(shot.scene,shot.camera);
  return {sceneId:spec.id,sceneIndex:i,progress:p,time:t};
 }
 capture(time:number,quality=.93){
  this.frame(time);
  // Capture deterministic frames, not real-time intervals. No skipped animation.
  return this.renderer.domElement.toDataURL('image/jpeg',quality).split(',')[1];
 }
 getDuration(){return this.timeline.at(-1)?.end??0}
}
