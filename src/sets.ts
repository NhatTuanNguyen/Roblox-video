import * as THREE from 'three';
import {box,group,material,createProp} from './models.ts';
import type {SceneSpec,PropSpec} from './schema.ts';
const p=(kind:PropSpec['kind'],pos:[number,number,number],yaw=0,scale=1,color?:string,text?:string)=>({id:'internal',kind,position:pos,yaw,scale,color,text,action:'none',changeAt:.5} as PropSpec);
function prop(g:THREE.Object3D,kind:PropSpec['kind'],pos:[number,number,number],yaw=0,scale=1,color?:string,text?:string){g.add(createProp(p(kind,pos,yaw,scale,color,text)).root)}
function floor(g:THREE.Object3D,w:number,d:number,col:string,tile=0){
 box(g,[w,.2,d],[0,-.1,0],col,0);
 if(tile){
  const lines=new THREE.LineSegments(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:'#6b7582',opacity:.27,transparent:true}));
  const verts:number[]=[];
  for(let x=-w/2;x<=w/2;x+=tile)verts.push(x,.009,-d/2,x,.009,d/2);
  for(let z=-d/2;z<=d/2;z+=tile)verts.push(-w/2,.009,z,w/2,.009,z);
  lines.geometry.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));g.add(lines);
 }
}
function window(g:THREE.Object3D,x:number,y:number,z:number,w=1.2,h=1.05,col='#83c5de'){
 box(g,[w+.15,h+.15,.13],[x,y,z],'#eee0bf',.025);
 box(g,[w,h,.045],[x,y,z+.08],col,.02,0,col==='#24374c'?'#3a607c':undefined);
 box(g,[.055,h,.045],[x,y,z+.11],'#eee0bf',.008);
 box(g,[w,.055,.045],[x,y,z+.11],'#eee0bf',.008);
}
function tree(g:THREE.Object3D,x:number,z:number,s=1){
 const t=group(g,[x,0,z]);t.scale.setScalar(s);
 box(t,[.27,1.7,.27],[0,.85,0],'#8f6849',.08);
 for(const [a,b,c,r,col] of [[-.22,1.98,.08,.91,'#5b9e60'],[.33,1.89,-.13,.88,'#4d8c62'],[0,2.44,-.01,.97,'#78b96a']] as const){
  const m=new THREE.Mesh(new THREE.DodecahedronGeometry(r,0),material(col));m.position.set(a,b,c);m.castShadow=true;m.receiveShadow=true;t.add(m);
 }
}
function roof(g:THREE.Object3D,x:number,y:number,z:number,w:number,d:number,color:string){
 const sh=new THREE.Shape();sh.moveTo(-w/2,0);sh.lineTo(0,1.05);sh.lineTo(w/2,0);sh.closePath();
 const geo=new THREE.ExtrudeGeometry(sh,{depth:d,bevelEnabled:false});geo.translate(0,0,-d/2);
 const m=new THREE.Mesh(geo,material(color));m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;g.add(m);
 for(const dz of [-d/2,d/2]){box(g,[w+.12,.15,.12],[x,y-.02,z+dz],shadeRoof(color),.015)}
}
function shadeRoof(c:string){const h=new THREE.Color(c);h.multiplyScalar(.7);return '#'+h.getHexString()}
function smallHouse(g:THREE.Object3D,x:number,z:number,wall:string,r:string,flip=0){
 const h=group(g,[x,0,z]);h.rotation.y=flip;
 box(h,[3.5,2.8,2.8],[0,1.4,0],wall,.045);roof(h,0,2.78,0,3.9,3.10,r);
 box(h,[.88,1.63,.10],[.0,.815,1.44],'#6a4a40',.035);
 window(h,-1.04,1.74,1.43,.67,.73);window(h,1.04,1.74,1.43,.67,.73);
 box(h,[1.21,.13,.51],[0,.065,1.58],'#c2b4a1',.035);
 box(h,[.14,.18,.10],[.30,.82,1.52],'#d6be72',.02);
}
function outdoors(g:THREE.Object3D){
 floor(g,70,70,'#85ad78');
 box(g,[8,.10,35],[0,.01,-1],'#919ba1',.015);
 for(const x of [-4.35,4.35])box(g,[.68,.12,35],[x,.065,-1],'#d6cdbc',.025);
 for(let z=-16;z<16;z+=2.2)box(g,[.10,.013,.9],[0,.07,z],'#f5df9b',0);
 for(const [i,z] of [-8,-2,4,10].entries()){
  smallHouse(g,-7.5,z,['#dca775','#c3d3b6','#bfc5dc','#e6c4b4'][i],['#ad5f57','#657e9b','#956d9f','#b28759'][i],Math.PI*.5);
  smallHouse(g,7.5,z,['#9dbbd4','#f0cf92','#d6a58a','#bcd9c7'][i],['#6d819a','#b77252','#95687c','#568d82'][i],-Math.PI*.5);
 }
 for(const x of [-5.3,5.3])for(const z of [-11,0,10])tree(g,x,z,.85);
 for(const x of [-4.2,4.2]){prop(g,'lamp',[x,.1,-5]);prop(g,'lamp',[x,.1,5]);}
}
function homeExterior(g:THREE.Object3D,night:boolean){
 floor(g,42,42,'#93b67a');
 box(g,[15,.10,5.5],[0,.02,6.3],'#adbac4',.04);
 box(g,[2.0,.10,7.6],[-.7,.025,3.9],'#d5c8ad',.02);
 // House with a real cut-out doorway and a broad front window.
 const wall='#dbbb91',frame='#f6e6c5';
 box(g,[6.2,.26,4.3],[0,.05,-2.05],'#ae927e',.04);
 box(g,[6.2,3.65,.22],[0,1.85,-4.1],wall,.04);
 for(const x of [-3.0,3.0])box(g,[.22,3.65,4.2],[x,1.85,-2],wall,.04);
 // Main doorway x=-.85; window x=1.50. Wall is split, never a fake overlay.
 box(g,[1.25,3.65,.23],[-2.38,1.85,.08],wall,.03);
 box(g,[.75,3.65,.23],[.04,1.85,.08],wall,.03);
 box(g,[1.10,3.65,.23],[2.55,1.85,.08],wall,.03);
 box(g,[1.55,.86,.23],[-.97,3.22,.08],wall,.03);
 box(g,[1.88,1.10,.23],[1.37,.55,.08],wall,.03);
 box(g,[1.88,.78,.23],[1.37,3.26,.08],wall,.03);
 for(const x of [.42,2.31])box(g,[.11,1.88,.16],[x,2.02,.22],frame,.025);
 for(const y of [1.10,2.95])box(g,[2.0,.11,.16],[1.37,y,.22],frame,.025);
 box(g,[.07,1.85,.15],[1.37,2.02,.22],frame,.015);
 box(g,[2.0,.07,.15],[1.37,2.02,.22],frame,.015);
 // Warm interior floor and furniture visible behind window.
 box(g,[5.9,.11,3.95],[0,.13,-2.0],'#af8465',.02);
 prop(g,'bed',[1.45,.17,-2.55],Math.PI*.5,1);
 box(g,[1.8,1.15,.52],[-1.9,.70,-3.66],'#785747',.05);
 roof(g,0,3.62,-2.02,6.65,4.68,'#905d59');
 box(g,[1.65,.18,.7],[-.97,.10,.42],'#a88d74',.035);
 for(const x of [-2.6,2.6]){box(g,[.9,.28,.74],[x,.17,.65],'#8b725e',.07);for(let i=0;i<3;i++)box(g,[.22,.35,.22],[x-.31+i*.28,.49,.65],i%2?'#f3a5a0':'#79b879',.05)}
 smallHouse(g,-8.7,-2.2,'#aec8cb','#617f83',0);smallHouse(g,8.7,-2.7,'#ecc6a2','#b46e55',0);
 tree(g,-5.3,2.8,1.3);tree(g,5.4,1.4,1.15);
 prop(g,'lamp',[-4.5,0,4.0]);prop(g,'lamp',[4.6,0,4.0]);
 if(night){const l=new THREE.PointLight('#ffd6a4',12,9,1.6);l.position.set(1.3,2.5,-1.6);g.add(l)}
}
function bedroom(g:THREE.Object3D){
 floor(g,12,12,'#b28b65',.9);
 box(g,[7.8,3.9,.24],[0,1.95,-3.2],'#d2bf9e',.035);
 box(g,[.22,3.9,6.3],[-3.9,1.95,0],'#e0c9a9',.035);
 box(g,[.22,3.9,6.3],[3.9,1.95,0],'#ccb799',.035);
 window(g,1.8,2.55,-3.035,1.85,1.35,'#92b8d0');
 box(g,[1.95,.14,.42],[1.8,1.84,-2.92],'#f1dfbb',.04);
 // Wallpaper trim, bedside table, rug.
 box(g,[7.6,.13,.08],[0,.12,-3.04],'#9d7a5b',.02);
 box(g,[.07,.13,6],[-3.76,.12,0],'#9d7a5b',.02);
 box(g,[3.9,.035,2.6],[0,.026,1.25],'#7796ae',.025);
 prop(g,'bed',[1.9,0,-1.55],0);
 box(g,[.71,.75,.70],[.60,.375,-2.06],'#a57c59',.04);box(g,[.79,.09,.79],[.60,.78,-2.06],'#c69a73',.03);
 box(g,[.33,.35,.33],[.60,1.04,-2.06],'#eac28a',.045,0,'#edbe6a');
 prop(g,'desk',[-2.0,0,-2.4],0,1.0);
 box(g,[.58,.09,.42],[-2.19,1.36,-2.22],'#486f8f',.035);
}
function corridor(g:THREE.Object3D){
 floor(g,7,20,'#9c9aa1',1.0);
 for(const x of [-3.45,3.45])box(g,[.27,4,20],[x,2,0],'#9dabb4',.025);
 box(g,[7,4,.25],[0,2,-9.9],'#8496a6',.025);
 for(const x of [-2.5,2.5])for(const z of [-5,1])prop(g,'door',[x,0,z],x<0?Math.PI*.5:-Math.PI*.5,1,'#697e98');
 for(const z of [-6,-2,2])box(g,[1.25,.12,.38],[0,3.78,z],'#f6efd0',.03,0,'#e8e9c8');
}
function classroom(g:THREE.Object3D){
 floor(g,16,12,'#b8aca1',1);
 box(g,[12,4,.25],[0,2,-5.5],'#d1c8ad',.03);
 box(g,[.25,4,12],[-6,2,0],'#bfcac2',.03);
 box(g,[6,2.3,.18],[0,2.3,-5.25],'#365b55',.055);
 for(const x of [-3,0,3])for(const z of [-2.7,.4,3.1]){prop(g,'desk',[x,0,z],Math.PI,1);prop(g,'bench',[x,0,z+1.15],Math.PI,.58,'#8d7660')}
 for(const x of [-4,4])window(g,x,2.5,-5.33,1.5,1.4,'#a8d5de');
}
function factory(g:THREE.Object3D){
 floor(g,18,22,'#7f8a9a',1.3);
 box(g,[18,5,.3],[0,2.5,-10.7],'#53667a',.04);
 for(const x of [-8.8,8.8])box(g,[.25,5,22],[x,2.5,0],'#566b80',.04);
 for(const x of [-6,-3,0,3,6]){window(g,x,3.95,-10.51,1.9,1.2,'#8ccbd4');box(g,[1.6,.18,.44],[x,4.7,-4.0],'#a3d4cd',.02,0,'#84cdd2')}
 for(const x of [-6,6])for(const z of [-6,0,5])prop(g,'crate',[x,0,z],.1,1.3,'#9f835c');
}
function forest(g:THREE.Object3D){
 floor(g,52,52,'#547b61');
 box(g,[3.8,.07,28],[0,.02,0],'#a78f70',.04);
 for(let i=0;i<24;i++){const x=(i%2?1:-1)*(4.2+(i%4)*1.7),z=-15+i*1.35;tree(g,x,z,.95+(i%3)*.2)}
}
function station(g:THREE.Object3D){
 floor(g,23,24,'#7e8795',1.0);
 box(g,[23,.07,2.3],[0,.04,-3.25],'#cbb276',.025);
 box(g,[23,.04,.13],[0,.10,-2.15],'#e6c85d',.005);
 // A recognizable railcar sits just behind the platform.
 box(g,[21,3.1,2.9],[0,1.75,-6.0],'#315968',.14);
 box(g,[21.2,.38,3.1],[0,3.42,-6.0],'#adc3c9',.15);
 box(g,[20.8,.16,.05],[0,1.0,-4.5],'#d2a35e',.03);
 for(const x of [-8,-5.4,-2.7,2.7,5.4,8]){window(g,x,2.1,-4.49,1.8,1.0,'#81c1d6');}
 box(g,[1.75,2.62,.12],[0,1.51,-4.42],'#253849',.08);
 for(const x of [-.43,.43])window(g,x,2.02,-4.34,.56,.8,'#547f9a');
 for(const x of [-8,0,8])box(g,[.10,.14,.14],[x,3.15,-4.36],'#f5d99c',.03,0,'#efbc76');
 for(const z of [-7.0,-4.0]){box(g,[23,.08,.09],[0,.025,z],'#354047',.03);}
 for(const x of [-7.0,7.0])box(g,[.22,5,.22],[x,2.5,-1.9],'#485a6f',.04);
 box(g,[19,.22,4.7],[0,4.95,-1.9],'#54677a',.025);
}
function train(g:THREE.Object3D){
 floor(g,7,20,'#657c90',1.0);
 for(const side of [-1,1]){
  box(g,[.25,1.6,20],[side*3.45,.8,0],'#bac5c7',.025);
  box(g,[.25,.52,20],[side*3.45,3.72,0],'#bac5c7',.025);
  for(const z of [-7,-3,1,5,9])box(g,[.25,2.22,.27],[side*3.45,2.42,z],'#c1cdce',.025);
  for(const z of [-8.5,-4.5,-.5,3.5,7.5])box(g,[.06,2.05,3.48],[side*3.48,2.42,z],'#294965',.035,0,'#315670');
 }
 box(g,[7,4,.25],[0,2,-9.9],'#8496a6',.025);
 for(const z of [-7,-3,1,5])box(g,[1.1,.11,.60],[0,3.82,z],'#e9f0db',.03,0,'#f5dea4');
}

function battlefield(g:THREE.Object3D){
 floor(g,100,100,'#657753');
 // Repeated terrain details are instanced rather than hundreds of draw calls.
 const patch=new THREE.InstancedMesh(new THREE.BoxGeometry(.09,.40,.10),material('#8c9a59'),680);
 const matrix=new THREE.Matrix4(),q=new THREE.Quaternion(),p=new THREE.Vector3(),scale=new THREE.Vector3();
 const rand=(i:number)=>{const n=Math.sin(i*89.7+31.4)*43758.5453;return n-Math.floor(n)};
 for(let i=0;i<680;i++){const x=(rand(i*3)-.5)*58,z=(rand(i*3+1)-.5)*53,sy=.43+rand(i*3+2)*1.3;p.set(x,.15*sy,z);q.setFromAxisAngle(new THREE.Vector3(0,1,0),rand(i+60)*Math.PI);scale.set(1,sy,1);matrix.compose(p,q,scale);patch.setMatrixAt(i,matrix)}g.add(patch);
 // Rugged low-poly rock and a distinctive fortified city skyline.
 for(let i=0;i<11;i++){
  const m=new THREE.Mesh(new THREE.ConeGeometry(6+rand(i)*7,7+rand(i+11)*9,5),material(i%2?'#48645f':'#5b7266'));m.position.set(-43+i*8,3.0,-36-rand(i+23)*9);m.rotation.y=i*.47;g.add(m);
 }
 for(let i=0;i<13;i++)tree(g,-24+i*4.3,-18-rand(i+80)*8,2.0+rand(i+62)*.75);
 for(let i=0;i<9;i++){
  const x=-23+i*5.8,h=3.8+rand(i+30)*3.4;
  const tower=box(g,[2.3,h,2.2],[x,h/2,-25],'#3e5358',.17);
  tower.material=material('#3e5358',.46,.36);
  box(g,[2.8,.35,2.8],[x,h,-25],'#7d8e81',.12);
  for(let k=0;k<3;k++)box(g,[.19,.36,.10],[x-.65+k*.65,h-.75,-23.84],'#d6ba69',.02,0,'#ffc55b');
 }
 for(let i=0;i<20;i++){const x=(rand(i+5)-.5)*36,z=(rand(i+90)-.5)*17-3;
  const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.31+rand(i+11)*.38,0),material('#818575'));rock.position.set(x,.14,z);rock.rotation.set(i*.6,i*.4,0);rock.castShadow=true;rock.receiveShadow=true;g.add(rock);
 }
}

function citadel(g:THREE.Object3D){
 floor(g,44,44,'#797d7b');
 for(let i=-8;i<=8;i++){box(g,[.035,.013,30],[i*1.8,.015,-3],'#4b5b60',0);box(g,[30,.013,.035],[0,.015,i*1.8-3],'#4b5b60',0)}
 for(const x of [-4.5,4.5])for(const z of [-5,-1,3]){
  box(g,[1.05,.33,1.05],[x,.15,z],'#474e5b',.045);box(g,[.61,5.4,.61],[x,2.7,z],'#625f68',.06);box(g,[.89,.23,.89],[x,5.4,z],'#b09557',.03);
  box(g,[.08,3.9,.08],[x+(x<0?.33:-.33),2.8,z],'#4bcee1',.018,0,'#46bbd5');
 }
 box(g,[11,.52,2],[0,5.25,-5],'#3c4854',.08);box(g,[11,.13,.25],[0,4.89,-4.0],'#bd9b52',.025);
 for(let i=0;i<10;i++){const x=-10+i*2.2,h=4+(i%3)*1.7;box(g,[1.5,h,1.7],[x,h/2,-12],'#3a505b',.08);box(g,[1.55,.23,1.8],[x,h,-12],'#c4a362',.035);for(let k=0;k<3;k++)box(g,[.16,.4,.06],[x+(k-1)*.38,h-.65,-11.12],'#9acdd4',.016,0,'#5bc5db')}
}

// Indoor location with a real doorway aperture, side panels, deep passage and camera fixtures.
function elevatorLobby(g:THREE.Object3D){
 floor(g,8,16,'#474a52',.78);
 for(const x of [-3.88,3.88]){box(g,[.24,4,16],[x,2,0],'#505a64',.025);box(g,[.10,.22,15.9],[x*.966,.12,0],'#242a32',.01);}
 for(const x of [-2.45,2.45]){
  box(g,[2.8,4.0,.26],[x,2,-.43],'#48515b',.024);
  box(g,[2.75,1.02,.065],[x,.57,-.26],'#343b43',.018);
  box(g,[2.75,.065,.08],[x,1.10,-.22],'#78828b',.012);
  box(g,[.09,3.98,.07],[Math.sign(x)*1.12,2,-.22],'#87939c',.01);
 }
 box(g,[2.20,.58,.30],[0,3.69,-.43],'#313a43',.025);
 // The corridor through the lift remains dark and physically enclosed.
 for(const x of [-1.02,1.02]){box(g,[.14,3.20,4.8],[x,1.6,-2.9],'#28313c',.015);box(g,[.04,.1,4.6],[x*.92,.16,-2.9],'#7b323a',.01,0,'#a42948')}
 box(g,[2.08,3.25,.20],[0,1.63,-5.3],'#171d28',.025);
 for(const z of [-3.75,-1.95,1.45,4.35]){box(g,[1.9,.16,.34],[0,3.83,z],'#26313a',.02);box(g,[1.63,.035,.23],[0,3.73,z],'#d0e4e9',.018,0,'#7aa8c6')}
 for(const x of [-2.5,2.5]){box(g,[.48,.63,.09],[x,2.53,-.23],'#222a34',.025);box(g,[.37,.48,.025],[x,2.53,-.175],'#878f90',.01);for(let i=0;i<4;i++)box(g,[.25,.025,.012],[x,2.67-.078*i,-.155],'#414951',.005)}
 // Security camera body and lens set at the top right of the doorway.
 const c=group(g,[2.85,3.35,-.06]);c.rotation.y=-.45;box(c,[.14,.24,.18],[0,.02,0],'#252e36',.02);box(c,[.46,.26,.37],[0,-.08,.20],'#adb6bd',.035);box(c,[.21,.15,.07],[0,-.08,.416],'#171c21',.03);box(c,[.052,.045,.018],[.16,-.08,.42],'#f3405c',.008,0,'#f3405c');
}

export function buildSet(name:SceneSpec['set'],lighting:SceneSpec['lighting']){
 const g=new THREE.Group();
 switch(name){case 'town':outdoors(g);break;case 'house':homeExterior(g,lighting==='night'||lighting==='suspense');break;case 'bedroom':bedroom(g);break;case 'hallway':corridor(g);break;case 'classroom':classroom(g);break;case 'factory':factory(g);break;case 'forest':forest(g);break;case 'station':station(g);break;case 'train':train(g);break;case 'studio':floor(g,20,20,'#9faebf',1);break;case 'battlefield':battlefield(g);break;case 'citadel':citadel(g);break;case 'elevator-lobby':elevatorLobby(g);break}
 return g;
}
