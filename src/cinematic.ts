import * as THREE from 'three';
import {box,group,material,type Rig} from './models.ts';
import type {SceneSpec,ActorSpec} from './schema.ts';
const PI=Math.PI,TAU=PI*2;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
function rand(i:number){const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)}
const v=(x:number,y:number,z:number)=>new THREE.Vector3(x,y,z);
function cylinder(p:THREE.Object3D,r:number,h:number,color:string,pos:THREE.Vector3,metal=0,side=32){
 const m=new THREE.Mesh(new THREE.CylinderGeometry(r,r,h,side),new THREE.MeshStandardMaterial({color,metalness:metal,roughness:.42}));
 m.position.copy(pos);m.rotation.x=PI/2;m.castShadow=true;m.receiveShadow=true;p.add(m);return m;
}
function star(p:THREE.Object3D,r:number,y:number,z:number,color:string){
 const s=new THREE.Shape();
 for(let i=0;i<10;i++){const a=PI/2+i*PI/5,d=i%2?r*.43:r;const x=Math.cos(a)*d,yy=y+Math.sin(a)*d;if(i===0)s.moveTo(x,yy);else s.lineTo(x,yy)}s.closePath();
 const m=new THREE.Mesh(new THREE.ShapeGeometry(s),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));m.position.z=z;p.add(m);
}
function metalBox(p:THREE.Object3D,sz:[number,number,number],pos:[number,number,number],color:string){
 const m=box(p,sz,pos,color,.06);m.material=material(color,.42,.48);return m;
}
export function dressRig(r:Rig,held:ActorSpec['held'],stones=6){
 const {body,head,arms,legs}=r,c=r.character;const outfit=c.costume;
 if(outfit==='shield-hero'){
  box(body,[.9,.6,.1],[0,1.57,.32],'#172b45',.075);star(body,.18,1.66,.385,'#e9e6d8');
  for(const x of [-.26,0,.26])box(body,[.14,.23,.07],[x,1.23,.36],x?'#a73537':'#e1d5bd',.012);
  for(const a of arms){metalBox(a,[.39,.20,.51],[0,-.38,0],'#54677b');box(a,[.38,.20,.48],[0,-.67,0],'#342f31',.025)}
  box(head,[.93,.27,.84],[0,.37,0],'#1b3656',.09);star(head,.105,.34,.456,'#f5ebd1');
 }
 if(outfit==='thunder-hero'){
  metalBox(body,[.94,.65,.13],[0,1.56,.31],'#34475b');
  for(const x of [-.28,.28])for(const y of [1.72,1.42]){cylinder(body,.115,.085,'#c8d9df',v(x,y,.42),.65)}
  for(const a of arms){metalBox(a,[.43,.27,.53],[0,-.19,0],'#7e99ac');metalBox(a,[.43,.25,.52],[0,-.51,.03],'#7e99ac')}
  const cape=group(body,[0,1.94,-.34]);cape.name='cinematic-cape';
  for(let i=0;i<5;i++){const strip=box(cape,[.21,1.62,.075],[(i-2)*.21,-.73,-.15],'#a3273c',.045);strip.rotation.x=.17;strip.rotation.z=(i-2)*.04}
 }
 if(outfit==='gauntlet-villain'){
  metalBox(body,[1.08,.26,.76],[0,1.94,0],'#c59a4a');metalBox(body,[.96,.6,.1],[0,1.54,.35],'#8e672e');metalBox(body,[.88,.18,.73],[0,1.04,0],'#a99258');
  for(const a of arms){metalBox(a,[.44,.31,.55],[0,-.09,0],'#b9964d');metalBox(a,[.45,.24,.52],[0,-.51,0],'#b9964d')}
  for(const leg of legs){metalBox(leg,[.47,.42,.56],[0,-.59,0],'#78705a')}
  // Broad helmet crest, leaving the purple face visible.
  metalBox(head,[.97,.25,.85],[0,.40,0],'#b98d43');
  for(const x of [-.13,0,.13])box(head,[.036,.13,.045],[x,-.32,.42],'#654b80',.008);
  for(const x of [-.43,.43])metalBox(head,[.13,.57,.83],[x,.055,-.025],'#b98d43');
 }
 if(outfit==='panther-hero'){
  r.face.visible=false;
  // Stylized full mask with sculpted metallic eye slits rather than printed human eyes.
  for(const x of [-.20,.20]){
   const eye=box(head,[.23,.078,.045],[x,.065,.425],'#d2efff',.02,0,'#91c4e2');eye.rotation.z=x<0?.15:-.15;
   const trim=box(head,[.29,.035,.04],[x,.17,.424],'#78818d',.008);trim.rotation.z=x<0?.15:-.15;
  }
  box(head,[.13,.23,.05],[0,-.11,.425],'#333c4a',.025);
  metalBox(body,[1.02,.7,.12],[0,1.55,.32],'#20252e');
  for(let i=0;i<7;i++){const t=(i-3)/3;const spike=box(body,[.08,.17,.07],[t*.37,1.8-Math.abs(t)*.12,.42],'#bcc5cf',.015);spike.rotation.z=-t*.3}
  for(const x of [-.36,.36]){const ear=box(head,[.22,.30,.23],[x,.51,-.02],'#252c35',.025);ear.rotation.z=-x*.45}
 }
 if(outfit==='raider'){
  r.face.visible=false;
  for(const x of [-.22,.22]){const eye=box(head,[.26,.085,.045],[x,.08,.43],'#ffab46',.02,0,'#ff7920');eye.rotation.z=x<0?-.15:.15}
  box(head,[.36,.24,.11],[0,-.16,.435],'#343d3e',.036);
  for(let j=0;j<4;j++)box(head,[.045,.1,.035],[(j-1.5)*.07,-.15,.5],'#91a197',.012);
  metalBox(body,[1.04,.70,.12],[0,1.55,.32],'#414952');
  for(const x of [-.45,.45])metalBox(body,[.32,.24,.78],[x,1.87,0],'#535d58');
  metalBox(head,[.95,.27,.84],[0,.36,0],'#323d42');
  for(const x of [-.32,.32]){box(head,[.16,.06,.05],[x,.03,.44],'#f89439',.01,0,'#f8931c')}
  for(const a of arms)for(let j=0;j<3;j++){const claw=box(a,[.075,.24,.075],[(j-1)*.10,-.95,.12],'#a7b8b6',.018);claw.rotation.x=.22}
 }
 if(outfit==='vision-hero'){
  metalBox(body,[.93,.68,.12],[0,1.55,.34],'#25604e');metalBox(body,[.64,.17,.14],[0,1.69,.38],'#b69953');
  const gem=box(head,[.12,.13,.06],[0,.22,.43],'#ffdf6e',.025,0,'#ffe34d');gem.rotation.z=PI/4;
  const cape=group(body,[0,1.94,-.34]);cape.name='cinematic-cape';for(let i=0;i<5;i++)box(cape,[.21,1.50,.075],[(i-2)*.21,-.68,-.12],'#c8a95e',.045);
 }
 if(outfit==='witch-hero'){
  metalBox(body,[.94,.7,.1],[0,1.55,.34],'#711e3c');
  for(const x of [-.35,.35])box(head,[.20,.60,.78],[x,.02,-.07],'#6c3a2f',.045);
  const cape=group(body,[0,1.92,-.34]);cape.name='cinematic-cape';for(let i=0;i<5;i++)box(cape,[.21,1.42,.075],[(i-2)*.21,-.68,-.12],'#77192b',.045);
 }
 if(held==='shield'){
  const shield=group(arms[0],[0,-.62,.31]);shield.name='cinematic-shield';shield.rotation.y=-.05;
  cylinder(shield,.52,.12,'#a62e38',v(0,0,0),.55,48);
  cylinder(shield,.42,.035,'#d8d9d2',v(0,0,.071),.62,48);
  cylinder(shield,.32,.035,'#a82d39',v(0,0,.097),.45,48);
  cylinder(shield,.225,.04,'#254b77',v(0,0,.124),.45,48);star(shield,.15,0,.149,'#eef0e7');
 }
 if(held==='axe'){
  const axe=group(arms[1],[0,-.78,.14]);axe.name='cinematic-axe';axe.rotation.z=-PI/2;
  box(axe,[.15,1.26,.15],[0,.47,0],'#6d4935',.035);
  metalBox(axe,[.53,.37,.28],[.08,.97,0],'#849fae');
  const edge=metalBox(axe,[.26,.64,.15],[.33,.97,0],'#c3dbe0');edge.rotation.z=-.17;
 }
 if(held==='gauntlet'){
  const hand=group(arms[0],[0,-.78,0]);hand.name='cinematic-gauntlet';metalBox(hand,[.43,.55,.53],[0,.035,0],'#cba24d');
  for(const [i,col] of ['#42ddee','#ff525b','#bd73ff','#59eb82','#fa9746','#f8d45b'].slice(0,stones).entries()){
   const stone=new THREE.Mesh(new THREE.SphereGeometry(i===5?.087:.061,10,6),new THREE.MeshBasicMaterial({color:col}));
   stone.position.set((i%3-1)*.125,-.13-Math.floor(i/3)*.105,.278);hand.add(stone);
  }
  const fingers=group(hand,[0,-.24,.03]);fingers.name='snap-fingers';
  for(let k=0;k<4;k++){const finger=box(fingers,[.075,.23,.085],[(k-1.5)*.10,-.09,0],'#c3a050',.022);finger.rotation.x=k%2?-.27:.23}
  const thumb=box(fingers,[.10,.19,.10],[.24,.02,.08],'#e2bd61',.025);thumb.rotation.z=.64;
 }
}
export function updateCinematicRig(r:Rig,t:number,p:number,pose:string){
 const cape=r.body.getObjectByName('cinematic-cape');if(cape){cape.rotation.x=.12+.28*Math.sin(t*4.3);cape.children.forEach((x,i)=>{x.rotation.x=.16+.17*Math.sin(t*5.0+i*.7);x.rotation.z=(i-2)*.045+.025*Math.sin(t*3+i)})}
 // Visually subtle follow-through rather than adding stochastic movement.
 const fingers=r.body.getObjectByName('snap-fingers');if(fingers){const snap=pose==='snap'?Math.sin(Math.PI*Math.min(1,p*2.4)):0;fingers.rotation.x=-.35-.8*snap;fingers.children[0].rotation.x=.2+1.1*snap;fingers.children[4].rotation.z=.64-.95*snap}
 r.head.rotation.y+=.025*Math.sin(t*2.8);r.body.rotation.z+=.018*Math.sin(t*3.2)*Math.sin(PI*p);
}
let glowTex:THREE.CanvasTexture|undefined;
function glowTexture(){
 if(glowTex)return glowTex;const c=document.createElement('canvas');c.width=c.height=128;const ctx=c.getContext('2d')!;
 const g=ctx.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'rgba(255,255,255,.95)');g.addColorStop(.14,'rgba(255,255,255,.60)');g.addColorStop(.42,'rgba(255,255,255,.16)');g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
 glowTex=new THREE.CanvasTexture(c);return glowTex
}
function sprite(parent:THREE.Object3D,color:string,size:number,opacity=.85){
 const m=new THREE.SpriteMaterial({map:glowTexture(),color,transparent:true,opacity,blending:THREE.AdditiveBlending,depthWrite:false});
 const sp=new THREE.Sprite(m);sp.scale.set(size,size,1);parent.add(sp);return sp
}
type FX=SceneSpec['fx'][number];
type EffectNode={spec:FX,root:THREE.Group,glow:THREE.Sprite,bolts?:THREE.InstancedMesh<THREE.CylinderGeometry,THREE.MeshBasicMaterial>,ring?:THREE.Mesh<THREE.TorusGeometry,THREE.MeshBasicMaterial>,particles?:THREE.Points<THREE.BufferGeometry,THREE.PointsMaterial>,lines?:THREE.LineSegments<THREE.BufferGeometry,THREE.LineBasicMaterial>,light:THREE.PointLight};
export interface Cinema {dust:THREE.Points<THREE.BufferGeometry,THREE.PointsMaterial>,fx:EffectNode[]}
export function makeCinema(scene:THREE.Scene,spec:SceneSpec):Cinema{
 const ambientDust=new THREE.BufferGeometry(),dustData=new Float32Array(90*3);
 for(let i=0;i<90;i++){dustData[i*3]=(rand(i*3)-.5)*24;dustData[i*3+1]=.12+rand(i*3+1)*6;dustData[i*3+2]=(rand(i*3+2)-.5)*22}
 ambientDust.setAttribute('position',new THREE.BufferAttribute(dustData,3));
 const dust=new THREE.Points(ambientDust,new THREE.PointsMaterial({color:'#f8d6a5',size:.08,map:glowTexture(),transparent:true,opacity:.31,depthWrite:false}));scene.add(dust);
 const fx=spec.fx.map(s=>{
  const root=new THREE.Group();root.position.set(...s.position);scene.add(root);
  const glow=sprite(root,s.color,s.scale*4,.6);
  const light=new THREE.PointLight(s.color,0,Math.max(6,s.scale*5),2);root.add(light);
  let ring:EffectNode['ring'];let particles:EffectNode['particles'];let lines:EffectNode['lines'];let bolts:EffectNode['bolts'];
  if(['shockwave','portal','energy'].includes(s.kind)){
   ring=new THREE.Mesh(new THREE.TorusGeometry(1,.027,8,64),new THREE.MeshBasicMaterial({color:s.color,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));
   ring.rotation.x=s.kind==='shockwave'?PI/2:0;root.add(ring);
  }
  if(['sparks','dust','energy','lightning','shockwave','portal'].includes(s.kind)){
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(80*3),3));
   particles=new THREE.Points(g,new THREE.PointsMaterial({color:s.color,size:s.kind==='dust'?.18:.11,map:glowTexture(),transparent:true,opacity:0,blending:s.kind==='dust'?THREE.NormalBlending:THREE.AdditiveBlending,depthWrite:false}));root.add(particles)
  }
  if(s.kind==='lightning'){
   const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(3*2*30),3));lines=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:'#d5faff',transparent:true,opacity:0,blending:THREE.AdditiveBlending}));root.add(lines);
   bolts=new THREE.InstancedMesh(new THREE.CylinderGeometry(.018,.018,1,5),new THREE.MeshBasicMaterial({color:'#baf4ff',transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}),30);bolts.frustumCulled=false;root.add(bolts);
  }
  return {spec:s,root,glow,ring,particles,lines,bolts,light}
 });
 return {dust,fx};
}
export function updateCinema(c:Cinema,p:number,t:number):number{
 c.dust.rotation.y=t*.05;c.dust.position.set(Math.sin(t*.6)*.23,Math.sin(t*.3)*.15,Math.sin(t*.5)*.26);
 let shake=0;
 for(const n of c.fx){
  const {spec:s}=n,q=(p-s.at)/s.duration,active=q>=0&&q<=1;n.root.visible=active;if(!active)continue;
  const u=clamp(q),wave=Math.sin(PI*u),decay=(1-u)**2,k=s.scale;
  let brightness=wave;
  if(s.kind==='lightning'){brightness=wave*(.45+.55*Math.abs(Math.sin(t*55)));shake=Math.max(shake,.10*brightness)}
  else if(s.kind==='shockwave'){brightness=decay;shake=Math.max(shake,.15*decay)}
  else if(s.kind==='sparks')shake=Math.max(shake,.06*decay);
  n.glow.material.opacity=brightness*(s.kind==='dust'?.07:.52);n.glow.scale.setScalar(k*(s.kind==='lightning'?5:3+u*2));n.light.intensity=brightness*k*(s.kind==='lightning'?13:5);
  if(n.ring){const size=k*(.22+u*1.85);n.ring.scale.setScalar(size);n.ring.material.opacity=Math.max(0,(1-u)*.9);n.ring.rotation.z=t*.7}
  if(n.particles){
   const a=n.particles.geometry.attributes.position as THREE.BufferAttribute;
   for(let i=0;i<a.count;i++){
    const ang=rand(i+4)*TAU,r=rand(i+88),speed=.5+rand(i+88)*1.5;
    if(s.kind==='dust'){a.setXYZ(i,Math.cos(ang)*k*u*speed,rand(i+12)*k*1.4+u*.65,Math.sin(ang)*k*u*speed)}
    else if(s.kind==='portal'){a.setXYZ(i,Math.cos(ang+t)*k*(.7+.4*r),Math.sin(ang+t)*k*(.7+.4*r),(rand(i+3)-.5)*k*.35)}
    else{a.setXYZ(i,Math.cos(ang)*k*u*speed,Math.max(.05,(r*.8+.2)*k*(u*1.8-u*u*.85)),Math.sin(ang)*k*u*speed)}
   }a.needsUpdate=true;n.particles.material.opacity=(s.kind==='dust'?.72:.94)*Math.max(0,1-u*.85)
  }
  if(n.lines){
   const a=n.lines.geometry.attributes.position as THREE.BufferAttribute,phase=Math.floor(t*18);let index=0;
   for(let b=0;b<3;b++){
    let last=v((b-1)*.60*k,k*5.3,.45*k*(b-1));
    for(let j=1;j<=10;j++){
     const f=j/10;const next=v((b-1)*.5*k+(rand(j+phase*19+b*70)-.5)*k*Math.sin(f*PI),k*5.3*(1-f),(rand(j+phase*23)-.5)*k*Math.sin(f*PI));
     if(n.bolts){const delta=next.clone().sub(last),len=delta.length(),mid=last.clone().add(next).multiplyScalar(.5);
      const quat=new THREE.Quaternion().setFromUnitVectors(v(0,1,0),delta.normalize());
      n.bolts.setMatrixAt(index/2,new THREE.Matrix4().compose(mid,quat,v(k,len,k)))}
     a.setXYZ(index++,last.x,last.y,last.z);a.setXYZ(index++,next.x,next.y,next.z);last=next;
    }
   }a.needsUpdate=true;n.lines.material.opacity=brightness;if(n.bolts){n.bolts.instanceMatrix.needsUpdate=true;n.bolts.material.opacity=brightness}
  }
 }
 return shake;
}

export function addCinematicSky(scene:THREE.Scene){
 const mat=new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,uniforms:{top:{value:new THREE.Color('#26364c')},horizon:{value:new THREE.Color('#c88b69')}},
  vertexShader:`varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`varying vec3 direction;uniform vec3 top;uniform vec3 horizon;
   float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}
   void main(){vec3 d=normalize(direction);float h=clamp(d.y*2.3+.12,0.,1.);vec3 col=mix(horizon,top,smoothstep(0.,1.,h));
    float n=noise(d.xz*8.+vec2(d.y*8.))+noise(d.xz*18.+vec2(d.y*20.))*.45;
    col=mix(col,vec3(.12,.17,.24),smoothstep(.80,1.20,n)*.40*smoothstep(.03,.55,d.y));
    float sun=pow(max(dot(d,normalize(vec3(-.75,.20,-.65))),0.),48.);col+=vec3(1.,.6,.32)*sun*.50;
    gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const dome=new THREE.Mesh(new THREE.SphereGeometry(58,28,16),mat);dome.frustumCulled=false;scene.add(dome);
}

export interface Dissolution {rig:Rig,progress:{value:number},particles:THREE.Points<THREE.BufferGeometry,THREE.PointsMaterial>,from:number,to:number}
export function makeDissolution(scene:THREE.Scene,rig:Rig,a:ActorSpec):Dissolution|undefined{
 if(a.dissolveFrom===undefined)return;
 const progress={value:0};
 rig.root.traverse(o=>{
  if(!(o instanceof THREE.Mesh))return;
  const clone=(m:THREE.Material)=>{const c=m.clone();
   c.onBeforeCompile=shader=>{
    shader.uniforms.storyforgeDissolve=progress;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 dissolvePos;').replace('#include <begin_vertex>','#include <begin_vertex>\ndissolvePos=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 dissolvePos; uniform float storyforgeDissolve;').replace('#include <dithering_fragment>',`float ash=fract(sin(dot(floor(dissolvePos*24.0),vec3(12.9898,78.233,39.346)))*43758.5453);
      if(ash<storyforgeDissolve)discard;
      #include <dithering_fragment>`);
   };
   c.customProgramCacheKey=()=> 'storyforge-cinema-dissolve-v1';return c;
  };
  o.material=Array.isArray(o.material)?o.material.map(clone):clone(o.material);
 });
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(240*3),3));
 const particles=new THREE.Points(g,new THREE.PointsMaterial({color:'#a0a1a1',size:.115,transparent:true,opacity:0,depthWrite:false,map:glowTexture()}));particles.frustumCulled=false;scene.add(particles);
 return {rig,progress,particles,from:a.dissolveFrom,to:a.visibleUntil}
}
export function updateDissolution(d:Dissolution,p:number){
 const u=clamp((p-d.from)/(d.to-d.from)),after=Math.max(0,(p-d.to)/(1-d.to||1)),a=d.particles.geometry.attributes.position as THREE.BufferAttribute;
 d.progress.value=u;d.particles.visible=p>=d.from;d.particles.material.opacity=Math.sin(Math.PI*Math.min(.92,u)*.55)*.9*(1-after);
 d.particles.position.copy(d.rig.root.position);
 for(let i=0;i<a.count;i++){
  const y=.12+rand(i*4+31)*2.6,rad=y>1.9?.42:.56,theta=rand(i*4+32)*TAU,move=u+after;
  a.setXYZ(i,(Math.cos(theta)*rad+move*(rand(i*4+33)-.5)*3)*d.rig.root.scale.x,(y+move*(.6+rand(i*4+34)*1.4))*d.rig.root.scale.y,Math.sin(theta)*rad+move*(rand(i*4+35)-.5)*1.8);
 }
 a.needsUpdate=true;
}
