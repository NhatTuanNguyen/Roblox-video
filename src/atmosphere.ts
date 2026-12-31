import * as THREE from 'three';
import type {SceneSpec} from './schema.ts';
import type {FramingMode} from './framing.ts';
export function horrorLighting(scene:THREE.Scene,spec:SceneSpec){
 const day=spec.lighting==='day',lift=spec.set==='elevator-lobby';
 scene.fog=new THREE.FogExp2(day?'#aab2b5':'#243044',day?.025:.085);
 scene.background=new THREE.Color(day?'#8b9ba2':'#171e2a');
 const rim=new THREE.DirectionalLight(day?'#fff1d6':'#79c6e5',day?.95:1.3);rim.position.set(-4,3,-3);scene.add(rim);
 const local=new THREE.PointLight(day?'#ffdab6':'#b9d9e5',day?6:11,8,2);local.position.set(-.6,3.4,2.3);scene.add(local);
 if(lift){const red=new THREE.PointLight('#ff334f',5.7,5,2);red.position.set(0,3.1,.12);const dark=new THREE.PointLight('#477fbb',2.1,4.5,2);dark.position.set(0,2.1,-2.4);scene.add(red,dark);}
}
function panel(c:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,r:number,color:string){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
export function drawScreen(c:CanvasRenderingContext2D,w:number,h:number,s:SceneSpec,p:number,t:number,framing:FramingMode='tiktok'){
 const d=s.screen;if(!d||p<d.at||p>d.until)return;
 const safe=framing==='tiktok';
 const label=p>=d.changeAt?d.labelAfter??d.label:d.label;
 c.save();c.textBaseline='middle';
 if(d.kind==='phone'){
  const x=w*(safe?.18:.065),y=h*(safe?.175:.105),bw=w*(safe?.64:.87),bh=h*(safe?.087:.11);
  c.globalAlpha=Math.min(1,(p-d.at)*25,(d.until-p)*25);panel(c,x,y,bw,bh,w*.025,'rgba(13,20,29,.94)');
  panel(c,x+w*.022,y+h*(safe?.013:.016),w*(safe?.075:.09),w*(safe?.075:.09),w*.02,'#355e70');
  c.fillStyle='#aee1ee';c.font=`700 ${Math.round(w*.05)}px Arial`;c.textAlign='center';c.fillText('M',x+w*(safe?.0595:.067),y+h*(safe?.034:.041));
  c.textAlign='left';c.fillStyle='#a8bdc8';c.font=`700 ${Math.round(w*.029)}px Arial`;c.fillText(label,x+w*(safe?.115:.135),y+h*(safe?.025:.032),bw-w*.16);
  c.fillStyle='#f1f6f8';c.font=`700 ${Math.round(w*.048)}px Arial`;c.fillText(d.text,x+w*(safe?.115:.135),y+h*(safe?.058:.073),bw-w*.16);
 }else{
  c.fillStyle='rgba(22,68,88,.13)';c.fillRect(0,0,w,h);c.fillStyle='rgba(7,18,26,.16)';for(let y=0;y<h;y+=Math.max(4,Math.round(h/240)))c.fillRect(0,y,w,1);
  const x=w*(safe?.18:.065),y=h*(safe?.175:.07);panel(c,x,y,w*(safe?.64:.87),h*.052,w*.012,'rgba(8,15,22,.84)');
  c.fillStyle='#b6dce9';c.font=`700 ${Math.round(w*.036)}px monospace`;c.textAlign='left';c.fillText(label,x+w*.025,y+h*.026,w*(safe?.55:.62));c.fillStyle='#fa525c';c.beginPath();c.arc(w*(safe?.78:.861),y+h*.026,w*.011,0,Math.PI*2);c.fill();
  c.strokeStyle='rgba(185,218,229,.63)';c.lineWidth=w*.004;const a=w*.045,b=h*(safe?.175:.14),l=w*.09;for(const [x,y,dx,dy] of [[a,b,1,1],[w-a,b,-1,1],[a,h*.78,1,-1],[w-a,h*.78,-1,-1]]){c.beginPath();c.moveTo(x+dx*l,y);c.lineTo(x,y);c.lineTo(x,y+dy*l);c.stroke()}
  if(d.glitchAt!==undefined&&Math.abs(p-d.glitchAt)<.075){const k=1-Math.abs(p-d.glitchAt)/.075;for(let i=0;i<7;i++){const y=((i*271+Math.floor(t*19)*39)%h);c.fillStyle=`rgba(179,223,231,${.12*k})`;c.fillRect(0,y,w,Math.max(4,h*.009));}}
 }
 c.restore();
}
