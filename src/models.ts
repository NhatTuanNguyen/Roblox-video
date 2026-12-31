import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { CharacterSpec, Expr, PoseName, PropSpec } from './schema.ts';

const matCache=new Map<string,THREE.MeshStandardMaterial>();
const geoCache=new Map<string,THREE.BufferGeometry>();
const textureCache=new Map<string,THREE.CanvasTexture>();
export function material(color:string,roughness=.78,metalness=0,emission?:string){
  const k=[color,roughness,metalness,emission].join(':');
  let m=matCache.get(k);if(!m){m=new THREE.MeshStandardMaterial({color,roughness,metalness,...(emission?{emissive:emission,emissiveIntensity:.35}:{})});matCache.set(k,m)}return m;
}
export function box(parent:THREE.Object3D,size:[number,number,number],position:[number,number,number],color:string,round=.04,rotationY=0,emission?:string){
 const key=[...size,round].join(':');let g=geoCache.get(key);if(!g){const r=Math.min(round,...size.map(x=>x*.45));g=r>0?new RoundedBoxGeometry(...size,2,r):new THREE.BoxGeometry(...size);geoCache.set(key,g)}
 const m=new THREE.Mesh(g,material(color,.8,0,emission));m.position.set(...position);m.rotation.y=rotationY;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
export function group(parent:THREE.Object3D,pos?:[number,number,number]){const g=new THREE.Group();if(pos)g.position.set(...pos);parent.add(g);return g}
function canvasTexture(key:string,w:number,h:number,draw:(c:CanvasRenderingContext2D,w:number,h:number)=>void){
 let t=textureCache.get(key);if(!t){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d')!;draw(ctx,w,h);t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=2;textureCache.set(key,t)}return t;
}
function faceTexture(expr:Expr,accessory:CharacterSpec['accessory']){
 return canvasTexture('face:'+expr+':'+accessory,256,256,(c)=>{
  c.clearRect(0,0,256,256);
  const x1=78,x2=178,y=100;const ink='#2a2030';
  const wide=expr==='shocked',angry=expr==='angry'||expr==='smirk',sad=expr==='sad'||expr==='worried';
  for(const x of [x1,x2]){
   c.fillStyle='white';c.strokeStyle=ink;c.lineWidth=3.5;c.beginPath();c.ellipse(x,y,wide?25:19,wide?27:22,0,0,Math.PI*2);c.fill();c.stroke();
   c.fillStyle=ink;c.beginPath();c.ellipse(x+(angry?4:0),y+4,wide?11:10,wide?15:13,0,0,Math.PI*2);c.fill();
   c.fillStyle='#fff';c.beginPath();c.arc(x-4,y-4,4.5,0,Math.PI*2);c.fill();
  }
  c.strokeStyle=ink;c.lineWidth=9;c.lineCap='round';
  for(const [i,x] of [x1,x2].entries()){
   c.beginPath();c.moveTo(x-19,66+((angry&&i===1)||(sad&&i===0)?8:0));c.lineTo(x+19,66+((angry&&i===0)||(sad&&i===1)?8:0));c.stroke();
  }
  if(wide){c.fillStyle=ink;c.beginPath();c.ellipse(128,174,22,25,0,0,Math.PI*2);c.fill();c.fillStyle='#f6e7cf';c.beginPath();c.ellipse(128,158,13,5,0,0,Math.PI*2);c.fill()}
  else if(expr==='happy'||expr==='smirk'){c.strokeStyle=ink;c.lineWidth=9;c.beginPath();c.moveTo(95,158);c.quadraticCurveTo(128,196,164,158);c.stroke()}
  else if(sad){c.strokeStyle=ink;c.lineWidth=9;c.beginPath();c.moveTo(103,178);c.quadraticCurveTo(128,155,153,178);c.stroke()}
  else{c.strokeStyle=ink;c.lineWidth=8;c.beginPath();c.moveTo(108,168);c.lineTo(148,168);c.stroke()}
  if(accessory==='glasses'){
   c.strokeStyle='#33283e';c.lineWidth=9;
   for(const x of [x1,x2]){c.beginPath();c.roundRect(x-31,69,62,62,13);c.stroke()}
   c.beginPath();c.moveTo(110,99);c.lineTo(146,99);c.stroke()
  }
 });
}
function labelTexture(text:string,theme:string){
 return canvasTexture('label:'+theme+':'+text,1024,384,(c,w,h)=>{
  c.fillStyle=theme;c.beginPath();c.roundRect(8,8,w-16,h-16,44);c.fill();
  c.strokeStyle='#f6f3df';c.lineWidth=8;c.stroke();
  c.fillStyle='#fffbea';c.textAlign='center';c.textBaseline='middle';
  const lines=text.split('\n');let f=lines.length===1?162:126;
  do{c.font='800 '+f+'px "Noto Sans", Arial, sans-serif';if(Math.max(...lines.map(l=>c.measureText(l).width))<=w-80)break;f-=4}while(f>35);
  lines.forEach((l,i)=>{c.fillText(l,w/2,h/2+(i-(lines.length-1)/2)*f*1.05)});
 });
}
function floorDisplayTexture(text:string){return canvasTexture('floor-display:'+text,512,200,(c,w,h)=>{c.fillStyle='#151820';c.fillRect(0,0,w,h);c.strokeStyle='#464b54';c.lineWidth=7;c.strokeRect(4,4,w-8,h-8);c.fillStyle='#ff334f';c.shadowColor='#ff3048';c.shadowBlur=18;c.font='bold 140px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(text,w/2,h*.53);});}
export function textPanel(parent:THREE.Object3D,text:string,w:number,h:number,theme='#334d70'){
 const p=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:labelTexture(text,theme),transparent:true,depthWrite:false,side:THREE.DoubleSide}));parent.add(p);return p;
}
function createLimb(root:THREE.Object3D,pos:[number,number,number],size:[number,number,number],color:string,hand?:string){
 const limb=group(root,pos);box(limb,size,[0,-size[1]/2,0],color,.065);
 if(hand)box(limb,[size[0]*.91,.30,size[2]*.9],[0,-size[1]-.13,0],hand,.06);
 return limb;
}
export interface Rig {
 root:THREE.Group; body:THREE.Group; head:THREE.Group;
 arms:[THREE.Group,THREE.Group];legs:[THREE.Group,THREE.Group];face:THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>;
 character:CharacterSpec; expression:Expr;
}
export function createCharacter(c:CharacterSpec,held='none'):Rig{
 const root=new THREE.Group(),body=group(root);
 // Blocks have beveled edges and individually articulated shoulders/hips.
 box(body,[1.02,.94,.65],[0,1.51,0],c.shirt,.08);
 box(body,[.96,.12,.66],[0,1.07,0],'#283344',.035);
 if(c.style==='hoodie'){
  box(body,[.67,.22,.08],[0,1.88,.33],c.shirt,.06);
  box(body,[.51,.25,.06],[0,1.37,.355],shade(c.shirt,.77),.045);
  box(body,[.045,.32,.05],[-.13,1.68,.36],'#f4dfb0',.012);box(body,[.045,.32,.05],[.13,1.68,.36],'#f4dfb0',.012)
 }
 if(c.style==='uniform'){box(body,[.25,.17,.035],[.30,1.74,.34],'#f9d267',.02);box(body,[.08,.73,.04],[0,1.51,.34],'#22324c',.012)}
 if(c.style==='coat'){box(body,[.12,.83,.035],[0,1.51,.34],shade(c.shirt,.66),.015);box(body,[.30,.18,.04],[-.27,1.36,.345],shade(c.shirt,.72),.02)}
 const arms=[createLimb(body,[-.66,1.91,0],[.37,.55,.48],c.shirt,c.skin),createLimb(body,[.66,1.91,0],[.37,.55,.48],c.shirt,c.skin)] as [THREE.Group,THREE.Group];
 const legs=[createLimb(body,[-.24,1.05,0],[.44,.82,.51],c.pants),createLimb(body,[.24,1.05,0],[.44,.82,.51],c.pants)] as [THREE.Group,THREE.Group];
 for(const leg of legs){box(leg,[.46,.18,.64],[0,-.93,.065],'#222c40',.045);box(leg,[.46,.062,.64],[0,-1.02,.065],'#65717f',.018)}
 box(body,[.34,.23,.36],[0,2.035,0],c.skin,.05);
 const head=group(body,[0,2.46,0]);box(head,[.92,.83,.81],[0,0,0],c.skin,.12);
 // hair geometry avoids coincident surfaces
 box(head,[1.00,.27,.88],[0,.39,-.018],c.hair,.08);
 const bang=box(head,[.49,.23,.25],[-.23,.345,.39],c.hair,.063);bang.rotation.z=.17;
 const bang2=box(head,[.41,.23,.25],[.24,.315,.41],c.hair,.05);bang2.rotation.z=-.16;
 box(head,[.14,.48,.74],[-.42,.16,-.03],c.hair,.07);
 const face=new THREE.Mesh(new THREE.PlaneGeometry(.83,.74),new THREE.MeshBasicMaterial({map:faceTexture('neutral',c.accessory),transparent:true,depthWrite:false}));face.position.z=.419;head.add(face);
 if(c.accessory==='cap'){box(head,[1.01,.22,.88],[0,.51,0],shade(c.shirt,.68),.065);box(head,[.97,.08,.30],[0,.45,.53],shade(c.shirt,.56),.03)}
 if(c.accessory==='scarf'){box(body,[.80,.18,.74],[0,2.01,0],'#b93e52',.05);box(body,[.20,.47,.075],[-.20,1.78,.38],'#cf4d59',.03)}
 const hand=arms[1];
 if(held==='phone'){box(hand,[.26,.42,.10],[0,-.82,.22],'#172333',.04);box(hand,[.22,.33,.025],[0,-.82,.279],'#87bed9',.02,0,'#45779a')}
 if(held==='note'){const p=box(hand,[.34,.43,.025],[0,-.78,.22],'#f4e9c6',.012);p.rotation.z=-.14}
 if(held==='flashlight'){box(hand,[.17,.17,.47],[0,-.81,.32],'#26364a',.035);box(hand,[.21,.21,.07],[0,-.81,.58],'#fff2a7',.03,0,'#fff2a7')}
 root.scale.setScalar(c.scale);
 return {root,body,head,arms,legs,face,character:c,expression:'neutral'};
}
export function shade(hex:string,factor:number){const c=new THREE.Color(hex);c.multiplyScalar(factor);return '#'+c.getHexString()}
export function setExpression(r:Rig,expr:Expr){
 if(r.expression!==expr){r.face.material.map=faceTexture(expr,r.character.accessory);r.face.material.needsUpdate=true;r.expression=expr}
}
export function poseRig(r:Rig,pose:PoseName,expr:Expr,t:number,progress:number){
 setExpression(r,expr);
 const [l,rr]=r.arms,[ll,rl]=r.legs;
 for(const b of [l,rr,ll,rl,r.head])b.rotation.set(0,0,0);
 r.body.position.set(0,.025*Math.sin(t*3.4),0);r.body.rotation.set(0,0,0);
 l.rotation.z=.06;rr.rotation.z=-.06;
 const a=Math.sin(t*Math.PI*2*(pose==='run'||pose==='charge'?2.7:1.75));
 if(pose==='walk'||pose==='run'||pose==='charge'){
  const v=pose==='charge'?1.05:pose==='run'?.9:.48;l.rotation.x=-a*v;rr.rotation.x=a*v;ll.rotation.x=a*v;rl.rotation.x=-a*v;r.body.position.y=.065*Math.abs(a);r.body.rotation.x=pose==='charge'?.22:pose==='run'?.13:.03
 }else if(pose==='point'){rr.rotation.x=-1.36;rr.rotation.z=-.24;r.head.rotation.y=.11*Math.sin(t*2)}
 else if(pose==='wave'){rr.rotation.x=-.55;rr.rotation.z=-2.1+.21*Math.sin(t*8)}
 else if(pose==='gasp'){l.rotation.x=-1.12;rr.rotation.x=-1.12;l.rotation.z=-.35;rr.rotation.z=.35;r.head.rotation.z=.07*Math.sin(t*6)}
 else if(pose==='reach'){rr.rotation.x=-1.42-.25*Math.sin(progress*Math.PI);l.rotation.x=-.25}
 else if(pose==='hug'){rr.rotation.x=-1.36;l.rotation.x=-1.36;rr.rotation.z=-.32;l.rotation.z=.32}
 else if(pose==='sneak'){r.body.rotation.x=.18;r.body.position.y=-.13;ll.rotation.x=a*.32;rl.rotation.x=-a*.32;l.rotation.x=-.35;rr.rotation.x=-.25}
 else if(pose==='crouch'){r.body.position.y=-.40;r.body.rotation.x=.21;ll.rotation.x=-.62;rl.rotation.x=-.62;rr.rotation.x=-.36}
 else if(pose==='block'){const b=Math.sin(Math.PI*progress);l.rotation.x=-1.40;l.rotation.z=-.40;rr.rotation.x=.24;rr.rotation.z=-.18;r.body.rotation.x=.11;r.body.position.y=-.13-.08*b;ll.rotation.x=-.30;rl.rotation.x=.17}
 else if(pose==='strike'){const k=Math.sin(Math.PI*progress);rr.rotation.x=-.5-1.7*k;rr.rotation.z=-.22-1.05*Math.sin(Math.PI*progress*1.25);l.rotation.x=-.35;r.body.rotation.y=-.52+1.13*progress;r.body.rotation.x=.16*k;ll.rotation.x=-.4*k;rl.rotation.x=.25*k;r.body.position.y=-.09*k}
 else if(pose==='leap'){const k=Math.sin(Math.PI*progress);r.body.position.y=.7*k;rr.rotation.x=-1.15-.8*k;l.rotation.x=-.8;ll.rotation.x=-.7*k;rl.rotation.x=.5*k;r.body.rotation.x=-.16*k}
 else if(pose==='summon'){rr.rotation.x=-2.6;rr.rotation.z=-.20;l.rotation.x=-.22;r.body.rotation.x=-.14;r.head.rotation.x=-.18}
 else if(pose==='snap'){l.rotation.x=-1.53;l.rotation.z=-.36-.10*Math.sin(t*4);rr.rotation.x=-.26;r.body.rotation.y=.10;r.head.rotation.x=-.08}
 else if(pose==='fall'){const k=Math.min(1,progress*1.5);r.body.position.y=-.61*k;r.body.rotation.x=-1.15*k;ll.rotation.x=-.5*k;rl.rotation.x=-.4*k;l.rotation.x=-.5;rr.rotation.x=-.45}
 else if(pose==='sit'){r.body.position.y=-.69;ll.rotation.x=-Math.PI/2;rl.rotation.x=-Math.PI/2;l.rotation.x=-.26;rr.rotation.x=-.26}
 else {l.rotation.x=.04*Math.sin(t*2.7);rr.rotation.x=-.05*Math.sin(t*2.3);r.head.rotation.y=.04*Math.sin(t*1.7)}
}
export type BuiltProp={root:THREE.Group;moving?:THREE.Object3D;panel?:THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial>;spec:PropSpec};
export function createProp(s:PropSpec):BuiltProp{
 const root=new THREE.Group();root.position.set(...s.position);root.rotation.y=s.yaw;root.scale.setScalar(s.scale);
 const co=s.color??'#46627b';let moving:THREE.Object3D|undefined,panel:BuiltProp['panel'];
 switch(s.kind){
 case 'floor-display':{
  box(root,[1.0,.42,.115],[0,.21,0],s.color??'#22262c',.035);panel=new THREE.Mesh(new THREE.PlaneGeometry(.91,.34),new THREE.MeshBasicMaterial({map:floorDisplayTexture(s.text??'0'),transparent:false}));panel.position.set(0,.21,.065);root.add(panel);break;}
 case 'sign':case 'counter':case 'note':{
  const w=s.kind==='counter'?1.45:s.kind==='note'?1.1:2.8,h=s.kind==='counter'?.77:s.kind==='note'?.75:.92;
  box(root,[w,h,.13],[0,h/2,0],co,.045);panel=textPanel(root,s.text??'',w*.97,h*.91,co);panel.position.set(0,h/2,.071);break;}
 case 'elevator':{
  const h=2.75,w=1.48;
  // Brushed-metal trim and two panels; doors slide sideways instead of hinging.
  for(const x of [-w/2-.12,w/2+.12])box(root,[.25,h+.12,.28],[x,h/2,0],'#8a9aa8',.025);
  box(root,[w+.49,.16,.30],[0,h+.03,0],'#aab8c3',.025);
  const slides=group(root,[0,0,.16]);
  for(const side of [-1,1]){
   const leaf=group(slides,[side*w/4,0,0]);
   box(leaf,[w/2-.025,h,.13],[0,h/2,0],s.color??'#9caebb',.025);
   box(leaf,[.025,h-.09,.016],[-side*(w/4-.05),h/2,.075],'#c3d0da',.004);
  }
  // Door pockets make the opening read as a real lift.
  for(const side of [-1,1])box(root,[.72,h,.31],[side*(w/2+.46),h/2,.06],'#536171',.035);
  moving=slides;break}
 case 'door':case 'closet':{
  const w=s.kind==='closet'?1.5:1.25, h=s.kind==='closet'?2.5:2.75;
  for(const x of [-w/2-.055,w/2+.055])box(root,[.11,h+.10,.22],[x,h/2,0],'#694e40',.025);
  box(root,[w+.22,.12,.22],[0,h+.02,0],'#694e40',.025);
  if(s.kind==='closet')box(root,[w,h,.09],[0,h/2,-.13],'#17273b',.02);
  const hinge=group(root,[-w/2,0,.22]);box(hinge,[w,h,.14],[w/2,h/2,0],s.color??'#a57553',.04);
  box(hinge,[.10,.12,.12],[w-.18,h*.48,.12],'#e2c16e',.02);moving=hinge;break}
 case 'bed':{
  box(root,[1.8,.36,2.65],[0,.30,0],s.color??'#855943',.06);
  box(root,[1.73,.24,2.50],[0,.60,0],'#f0e3ce',.055);
  box(root,[1.70,.13,1.76],[0,.78,.32],'#4a7ea6',.045);
  box(root,[1.0,.19,.56],[0,.79,-.86],'#fcf6df',.055);
  box(root,[1.88,1.1,.20],[0,.67,-1.36],'#936649',.055);break}
 case 'window':{
  for(const x of [-.9,.9])box(root,[.13,1.45,.16],[x,.76,0],'#e0cfad',.025);
  for(const y of [.032,1.50])box(root,[1.93,.12,.15],[0,y,0],'#e0cfad',.025);
  box(root,[.075,1.45,.12],[0,.76,0],'#e0cfad',.015);box(root,[1.85,.07,.12],[0,.76,0],'#e0cfad',.015);break}
 case 'bench':box(root,[2.25,.19,.58],[0,.68,0],co,.05);for(const x of [-.85,.85])box(root,[.17,.60,.35],[x,.34,0],'#494755',.03);box(root,[2.25,.60,.11],[0,1.05,-.26],co,.05);break;
 case 'desk':box(root,[1.66,.15,.85],[0,1.23,0],s.color??'#b6865d',.045);for(const x of [-.73,.73])for(const z of [-.29,.29])box(root,[.12,1.19,.12],[x,.60,z],'#425369',.02);break;
 case 'lamp':box(root,[.15,3.5,.15],[0,1.75,0],'#3f5062',.03);box(root,[.62,.23,.55],[0,3.48,0],'#546477',.055);box(root,[.50,.055,.44],[0,3.33,0],'#fff0ae',.025,0,'#ffe69f');break;
 case 'mirror':box(root,[1.42,2.31,.12],[0,1.18,0],s.color??'#8e6548',.055);box(root,[1.26,2.12,.027],[0,1.18,.079],'#99bfcc',.03,0,'#557b9a');break;
 case 'phone':box(root,[.32,.53,.11],[0,.26,0],'#192b3e',.055);box(root,[.265,.44,.02],[0,.27,.067],'#8fd4e0',.02,0,'#62aaba');break;
 case 'cage':box(root,[1.8,.25,1.8],[0,.15,0],'#34485e',.04);box(root,[1.8,.20,1.8],[0,2.64,0],'#34485e',.04);for(const x of [-.83,.83])for(const z of [-.83,.83])box(root,[.10,2.48,.10],[x,1.4,z],'#66d4d4',.02,0,'#46a4b1');break;
 case 'lever':box(root,[1.02,1.9,.67],[0,.95,0],'#45556a',.06);const hinge=group(root,[0,1.35,.37]);box(hinge,[.18,.63,.14],[0,.20,.06],'#e9b64c',.04);box(hinge,[.28,.17,.19],[0,.51,.06],'#d75a59',.04);moving=hinge;break;
 case 'crate':box(root,[1.0,.82,1.0],[0,.41,0],s.color??'#a8794d',.055);for(const x of [-.38,.38])box(root,[.12,.76,.07],[x,.42,.52],'#805331',.025);break;
 }
 return {root,moving,panel,spec:s};
}
export function updateProp(p:BuiltProp,progress:number,t:number){
 const s=p.spec;const q=Math.max(0,Math.min(1,(progress-s.changeAt)/.16));
 p.root.visible=s.action!=='appear'||progress>=s.changeAt;
 if(p.moving){
  if(s.kind==='lever')p.moving.rotation.x=s.action==='switch'?q*1.2:0;
  else if(s.kind==='elevator'){const amount=s.action==='opened'?1:s.action==='open'?q:s.action==='close'?1-q:0;for(const [i,leaf] of p.moving.children.entries()){const side=i===0?-1:1;leaf.position.x=side*(1.48/4+amount*.72)}}
  else p.moving.rotation.y=s.action==='opened'?-1.56:s.action==='open'?q*-1.56:s.action==='close'?(1-q)*-1.56:0;
 }
 if(p.panel){
  const text=s.textAfter&&progress>=s.changeAt?s.textAfter:s.text??'';
  const tex=s.kind==='floor-display'?floorDisplayTexture(text):labelTexture(text,s.color??'#46627b');if(p.panel.material.map!==tex){p.panel.material.map=tex;p.panel.material.needsUpdate=true;}
  p.panel.scale.setScalar(s.action==='pulse'?(1+.055*Math.sin(t*8)):1);
 }
}
