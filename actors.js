// Turns the Blender-made parts into individual cricketers and drives their animation.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V=new THREE.Vector3();export const img=async u=>{const r=await fetch(u);if(!r.ok)throw new Error(u+' '+r.status);const s=URL.createObjectURL(await r.blob());return new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(new Error('Could not read '+u));i.src=s;});};
export const store={parts:{},clips:{},meta:null};
const css=a=>`rgb(${a.map(Math.round).join(',')})`;
const lin=c=>new THREE.Color(c);

export async function loadPlayers(progress){
  const loader=new GLTFLoader();
  const buf=await progress('players.json'), gltf=await loader.parseAsync(buf,'');
  store.meta=await (await fetch('clips.json')).json();
  let skel=null;
  gltf.scene.traverse(o=>{
    if(o.isMesh){const n=o.userData.name||o.name;store.parts[n]=o;if(o.isSkinnedMesh&&!skel)skel=o;}
  });
  store.root=gltf.scene;store.skel=skel.skeleton;store.bind=skel.bindMatrix.clone();
  store.rig=skel.skeleton.bones[0];while(store.rig.parent&&store.rig.parent!==gltf.scene)store.rig=store.rig.parent;
  for(const a of gltf.animations) store.clips[a.name]=a;
  const px=async u=>{const i=await img(u),c=document.createElement('canvas');c.width=i.width;c.height=i.height;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(i,0,0);return x.getImageData(0,0,c.width,c.height);};
  [store.fa,store.fb,store.fc]=await Promise.all(['face_a.jpg','face_b.jpg','face_c.jpg'].map(px));
  store.ao=await img('kit_ao.jpg');
  const n=new THREE.Texture(await img('kit_n.jpg'));n.flipY=false;n.needsUpdate=true;n.anisotropy=4;store.kitN=n;
}
/* ------------ geometry helpers ------------ */
function morphed(name,w={}){                       // apply shape-key weights on the CPU, rebuild smooth normals
  const m=store.parts[name],g=m.geometry,p=g.attributes.position.array.slice(),d=m.morphTargetDictionary||{};let any=false;
  for(const k in d){const v=w[k];if(!v)continue;any=true;const t=g.morphAttributes.position[d[k]].array;for(let i=0;i<p.length;i++)p[i]+=t[i]*v;}
  const o={position:p,normal:g.attributes.normal.array,uv:g.attributes.uv?.array,color:g.attributes.color,index:g.index.array,skinIndex:g.attributes.skinIndex.array,skinWeight:g.attributes.skinWeight.array,n:p.length/3};
  if(any)o.normal=smooth(o,g.attributes.position.array);return o;
}
function smooth(o,key){const N=new Float32Array(o.position.length),p=o.position,ix=o.index,map=new Map(),id=new Int32Array(o.n);
  for(let i=0;i<o.n;i++){const k=Math.round(key[i*3]*2e4)+','+Math.round(key[i*3+1]*2e4)+','+Math.round(key[i*3+2]*2e4);let j=map.get(k);if(j===undefined){j=i;map.set(k,i);}id[i]=j;}
  for(let i=0;i<ix.length;i+=3){const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3,ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    for(const q of[ix[i],ix[i+1],ix[i+2]]){const k=id[q]*3;N[k]+=nx;N[k+1]+=ny;N[k+2]+=nz;}}
  const R=new Float32Array(N.length);for(let i=0;i<o.n;i++){const k=id[i]*3,l=Math.hypot(N[k],N[k+1],N[k+2])||1;R[i*3]=N[k]/l;R[i*3+1]=N[k+1]/l;R[i*3+2]=N[k+2]/l;}return R;}
function merge(list){let n=0,m=0;for(const o of list){n+=o.n;m+=o.index.length;}
  const g=new THREE.BufferGeometry(),P=new Float32Array(n*3),N=new Float32Array(n*3),U=new Float32Array(n*2),C=list[0].rgb?new Float32Array(n*3):null,I=new Uint32Array(m),J=new Uint16Array(n*4),W=new Float32Array(n*4);let a=0,b=0;
  for(const o of list){P.set(o.position,a*3);N.set(o.normal,a*3);if(o.uv)U.set(o.uv,a*2);if(C)C.set(o.rgb,a*3);J.set(o.skinIndex,a*4);W.set(norm(o.skinWeight),a*4);for(let i=0;i<o.index.length;i++)I[b+i]=o.index[i]+a;a+=o.n;b+=o.index.length;}
  g.setAttribute('position',new THREE.BufferAttribute(P,3));g.setAttribute('normal',new THREE.BufferAttribute(N,3));g.setAttribute('uv',new THREE.BufferAttribute(U,2));if(C)g.setAttribute('color',new THREE.BufferAttribute(C,3));
  g.setAttribute('skinIndex',new THREE.BufferAttribute(J,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(W,4));g.setIndex(new THREE.BufferAttribute(I,1));return g;}
const norm=w=>{const s=w instanceof Float32Array?1:1/(w instanceof Uint8Array?255:65535);if(s===1)return w;const r=new Float32Array(w.length);for(let i=0;i<r.length;i++)r[i]=w[i]*s;return r;};
// vertex colours carry codes from Blender: (s,0,s)=team colour, (0,s,0)=accent, (s,s,0)=skin
function paint(o,{pri,acc,skin},flat){const c=o.color,r=new Float32Array(o.n*3);
  for(let i=0;i<o.n;i++){let x=c?c.getX(i):1,y=c?c.getY(i):0,z=c?c.getZ(i):1,q=null,s=0;
    if(flat){q=flat;s=1;}else if(y<.02&&x>.03){q=pri;s=x;}else if(x<.02&&z<.02&&y>.03){q=acc;s=y;}else if(z<.02&&x>.03){q=skin;s=x;}
    if(q){x=q.r*s;y=q.g*s;z=q.b*s;}r[i*3]=x;r[i*3+1]=y;r[i*3+2]=z;}
  o.rgb=r;return o;}
// white gloves with the finger rolls in the team's second colour: each hand reads as a hand, even far away
/* ------------ textures ------------ */
function faceTexture(k,size=512){
  const c=document.createElement('canvas');c.width=c.height=size;const x=c.getContext('2d'),I=x.createImageData(size,size),d=I.data,A=store.fa.data,B=store.fb.data,C=store.fc.data,W=store.fa.width,s=W/size;
  const [tr,tg,tb]=k.tone,[hr,hg,hb]=k.col,bd=Math.min(1,k.beard*(k.extra.startsWith('beard')?1.05:.72)),mu=k.extra?1:k.beard*.9,go=k.beard>.15&&k.beard<.6?k.beard*.7:0,sc=k.hair==='patka'?0:.93,lr=tr*.45+150*.55,lg=tg*.45+84*.55,lb=tb*.45+76*.55;
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const p=((Math.floor((j+.5)*s)*W+Math.floor((i+.5)*s))*4),q=(j*size+i)*4,sh=.46+.60*A[p]/255,br=A[p+1]/255,lp=A[p+2]/255*.8,bl=C[p+1]/255;
    let r=tr*(1-bl*.02),g=tg*(1-bl*.15),b=tb*(1-bl*.15);r+=(lr-r)*lp;g+=(lg-g)*lp;b+=(lb-b)*lp;r*=sh;g*=sh;b*=sh;
    const mix=m=>{m=m>1?1:m;r+=(hr-r)*m;g+=(hg-g)*m;b+=(hb-b)*m;};
    mix(B[p]/255*bd);mix(B[p+2]/255*mu);mix(C[p]/255*go);mix(B[p+1]/255*sc);mix(br*.95);
    d[q]=r;d[q+1]=g;d[q+2]=b;d[q+3]=255;}
  x.putImageData(I,0,0);
  // eye tile in an unused corner of the map
  const e=size/8,cx=size-e/2,cy=e/2;x.fillStyle='#c9beb4';x.fillRect(size-e,0,e,e);let g=x.createRadialGradient(cx,cy,e*.1,cx,cy,e*.5);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(90,50,40,.55)');x.fillStyle=g;x.fillRect(size-e,0,e,e);
  x.fillStyle='#1d0f08';x.beginPath();x.arc(cx,cy,e*.30,0,7);x.fill();x.fillStyle=k.m.euro?(k.col[0]>120?'#4f7390':'#5b5a3a'):'#3a2011';x.beginPath();x.arc(cx,cy,e*.268,0,7);x.fill();x.fillStyle='#050404';x.beginPath();x.arc(cx,cy,e*.13,0,7);x.fill();x.fillStyle='#fff';x.beginPath();x.arc(cx-e*.07,cy-e*.08,e*.045,0,7);x.fill();
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.flipY=false;t.anisotropy=4;return t;
}
const kitCache={};
const CREAM='#f4f1e7';
export function kitTexture(team,flip=false,white=false){                  // atlas: shirt front/back on top, trousers below
  const ck=team.id+(flip?'L':'')+(white?'W':'');if(kitCache[ck])return kitCache[ck];if(white)team={...team,pri:CREAM,acc:team.pri,trim:team.acc,style:'plain'};   // Test whites: cream cloth, team colours only in the trim
  const S=1024,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d'),{pri,acc,trim}=team;x.fillStyle=pri;x.fillRect(0,0,S,S);
  const X=(m,b)=>(m+.5)*.5*S+(b?S/2:0), Y=z=>S-(.69+(z-.9)*.5)*S, m=.5*S;       // metres -> atlas
  for(const b of[0,1]){const f=b?-1:1;x.save();x.beginPath();x.rect(b*S/2,0,S/2,.31*S);x.clip();
    if(team.style==='sash'){x.fillStyle=acc;x.beginPath();x.moveTo(X(-.24*f,b),Y(1.50));x.lineTo(X(-.13*f,b),Y(1.50));x.lineTo(X(.22*f,b),Y(1.10));x.lineTo(X(.22*f,b),Y(.98));x.closePath();x.fill();x.fillStyle=trim;x.beginPath();x.moveTo(X(-.115*f,b),Y(1.50));x.lineTo(X(-.09*f,b),Y(1.50));x.lineTo(X(.22*f,b),Y(1.145));x.lineTo(X(.22*f,b),Y(1.12));x.closePath();x.fill();}
    if(team.style==='panel'){x.fillStyle=acc;for(const s of[-1,1]){x.beginPath();x.moveTo(X(s*.20,b),Y(1.5));x.lineTo(X(s*.115,b),Y(1.3));x.lineTo(X(s*.115,b),Y(.9));x.lineTo(X(s*.24,b),Y(.9));x.closePath();x.fill();}x.fillStyle=trim;for(const s of[-1,1])x.fillRect(X(s*.105,b)-4,Y(1.30),7,m*.42);}
    if(team.style==='chevron'){x.fillStyle=acc;x.beginPath();x.moveTo(X(-.25,b),Y(1.36));x.lineTo(X(0,b),Y(1.22));x.lineTo(X(.25,b),Y(1.36));x.lineTo(X(.25,b),Y(1.28));x.lineTo(X(0,b),Y(1.14));x.lineTo(X(-.25,b),Y(1.28));x.closePath();x.fill();x.strokeStyle=trim;x.lineWidth=6;x.beginPath();x.moveTo(X(-.25,b),Y(1.255));x.lineTo(X(0,b),Y(1.115));x.lineTo(X(.25,b),Y(1.255));x.stroke();}
    // sleeve cuffs
    x.strokeStyle=acc;x.lineWidth=white?7:15;for(const s of[-1,1]){x.beginPath();x.moveTo(X(s*.26,b),Y(1.225));x.lineTo(X(s*.42,b),Y(1.40));x.stroke();}
    if(!b){x.fillStyle=white?acc:team.style==='sash'?'#fff':trim;x.font=(white?'600 21px':'700 27px')+' Teko, Impact, sans-serif';x.textAlign='center';x.save();x.translate(X(0,0),Y(team.style==='chevron'?1.05:1.175));if(flip)x.scale(-1,1);x.fillText(team.name.toUpperCase(),0,0);x.restore();
      x.fillStyle=trim;x.beginPath();x.arc(X(.10,0),Y(1.37),11,0,7);x.fill();x.fillStyle=acc;x.beginPath();x.moveTo(X(.10,0),Y(1.37)-7);x.lineTo(X(.10,0)+6,Y(1.37)+5);x.lineTo(X(.10,0)-6,Y(1.37)+5);x.fill();
      x.strokeStyle='rgba(0,0,0,.35)';x.lineWidth=1.5;x.beginPath();x.moveTo(X(0,0),Y(1.46));x.lineTo(X(0,0),Y(1.33));x.stroke();x.fillStyle='#fff';for(const z of[1.43,1.39,1.35]){x.beginPath();x.arc(X(0,0),Y(z),2.2,0,7);x.fill();}}
    x.restore();}
  // trousers: side stripe on the outer edges, waistband
  const TX=(m_,b)=>((m_+.32)*.5+(b?.34:0))*S,TY=z=>S-(.14+z*.5)*S;
  for(const b of[0,1])for(const s of[-1,1]){x.strokeStyle=acc;x.lineWidth=white?3:15;x.beginPath();x.moveTo(TX(s*.195,b),TY(1.0));x.lineTo(TX(s*.285,b),TY(.04));x.stroke();x.strokeStyle=white?'rgba(0,0,0,0)':trim;x.lineWidth=4;x.beginPath();x.moveTo(TX(s*.172,b),TY(1.0));x.lineTo(TX(s*.262,b),TY(.04));x.stroke();}
  x.fillStyle='rgba(0,0,0,.18)';x.fillRect(0,TY(1.035),.68*S,TY(1.0)-TY(1.035));
  x.lineWidth=2;for(let i=-S;i<S;i+=13){x.strokeStyle=i%26?'rgba(255,255,255,.045)':'rgba(0,0,0,.055)';x.beginPath();x.moveTo(i,0);x.lineTo(i+S*.55,S);x.stroke();x.beginPath();x.moveTo(i+S*.55,0);x.lineTo(i,S);x.stroke();}
  x.globalCompositeOperation='multiply';x.globalAlpha=.58;x.drawImage(store.ao,0,0,S,S);x.globalAlpha=1;x.globalCompositeOperation='source-over';
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.flipY=false;t.anisotropy=8;return kitCache[ck]=t;
}
function nameTexture(p,team,white){const c=document.createElement('canvas');c.width=256;c.height=304;const x=c.getContext('2d');x.textAlign='center';const l=p.n.split(' ').slice(1).join(' ').toUpperCase();
  const dark=lin(team.pri).getHSL({}).l>.55;x.fillStyle=white?(/^#(f|8)/.test(team.pri)?'#22303a':team.pri):dark?'#10131c':'#ffffff';let f=62;x.font=`600 ${f}px Teko, Impact, sans-serif`;while(x.measureText(l).width>238&&f>30){f-=3;x.font=`600 ${f}px Teko, Impact, sans-serif`;}x.fillText(l,128,62);x.font='700 210px Teko, Impact, sans-serif';x.fillText(p.no,128,222);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.flipY=false;t.anisotropy=8;return t;}
/** willow: face, back, edges and a ribbed grip on one sheet (shoulder at the top) */
let batTex;function batTexture(){if(batTex)return batTex;const c=document.createElement('canvas');c.width=1024;c.height=1024;const x=c.getContext('2d'),H=1024,rn=(a,b)=>a+Math.random()*(b-a);
  const wood=(x0,w,n)=>{x.save();x.beginPath();x.rect(x0,0,w,H);x.clip();x.fillStyle='#e3c491';x.fillRect(x0,0,w,H);for(let k=0;k<90;k++){x.fillStyle=`rgba(${rn(150,205)|0},${rn(105,150)|0},${rn(50,90)|0},${rn(.03,.09)})`;x.fillRect(rn(x0,x0+w),0,rn(2,14),H);}
    for(let k=0;k<n;k++){const a=x0+w*(k+.5)/n+rn(-4,4);x.strokeStyle=`rgba(122,76,34,${rn(.34,.5)})`;x.lineWidth=rn(1.6,2.8);x.beginPath();x.moveTo(a,0);x.bezierCurveTo(a+rn(-7,7),H*.3,a+rn(-7,7),H*.7,a+rn(-5,5),H);x.stroke();}x.restore();};
  wood(0,410,9);wood(410,410,9);wood(820,112,7);
  for(const o of[0,410]){ // darker cane let into the top of the blade in a V
    x.fillStyle='rgba(150,98,48,.62)';x.beginPath();x.moveTo(o+148,0);x.lineTo(o+262,0);x.lineTo(o+205,250);x.fill();x.strokeStyle='rgba(84,48,20,.7)';x.lineWidth=3;x.beginPath();x.moveTo(o+148,0);x.lineTo(o+205,250);x.lineTo(o+262,0);x.stroke();
    const g=x.createLinearGradient(0,H-90,0,H);g.addColorStop(0,'rgba(70,40,18,0)');g.addColorStop(1,'rgba(70,40,18,.55)');x.fillStyle=g;x.fillRect(o,H-90,410,90);}
  const tag=(o,y,h,big)=>{x.save();x.beginPath();x.rect(o+8,0,394,H);x.clip();x.fillStyle='#d92b1a';x.beginPath();x.moveTo(o+44,y+34);x.lineTo(o+366,y);x.lineTo(o+366,y+h-34);x.lineTo(o+44,y+h);x.fill();x.fillStyle='#ffc21a';x.beginPath();x.moveTo(o+44,y+h+10);x.lineTo(o+366,y+h-24);x.lineTo(o+366,y+h);x.lineTo(o+44,y+h+34);x.fill();x.fillStyle='#1c120b';x.beginPath();x.moveTo(o+44,y+h+44);x.lineTo(o+366,y+h+10);x.lineTo(o+366,y+h+18);x.lineTo(o+44,y+h+52);x.fill();
    x.translate(o+205,y+h/2);x.rotate(-Math.PI/2);x.fillStyle='#fff';x.font=`${big}px Shrikhand, Georgia, serif`;x.textAlign='center';x.textBaseline='middle';x.fillText('Dhamaal',0,8,h-70);x.restore();};
  tag(0,270,300,118);tag(410,270,430,150);x.fillStyle='#d92b1a';x.fillRect(470,880,290,26);x.fillStyle='#ffc21a';x.fillRect(470,912,290,10);
  for(let k=0;k<16;k++){x.fillStyle=`rgba(170,40,30,${rn(.05,.16)})`;x.beginPath();x.ellipse(rn(80,330),rn(600,900),rn(8,20),rn(8,20),0,0,7);x.fill();}   // marks left by the ball
  x.fillStyle='#d92b1a';x.fillRect(836,330,78,190);x.save();x.translate(875,425);x.rotate(-Math.PI/2);x.fillStyle='#fff';x.font='44px Shrikhand, Georgia, serif';x.textAlign='center';x.textBaseline='middle';x.fillText('Dhamaal',0,2,170);x.restore();
  x.fillStyle='#15161b';x.fillRect(932,0,92,H);for(let y=0;y<H;y+=22){x.fillStyle=y%44?'#2c2e37':'#3a3d49';x.fillRect(932,y,92,9);}x.fillStyle='#d92b1a';x.fillRect(932,0,92,34);
  const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.flipY=false;t.anisotropy=8;return batTex=t;}
/* ------------ actor ------------ */
// grip points measured on the rest pose in Blender (knuckle line, finger direction, palm), turned into bone-local points
const GA=new THREE.Vector3(),GB=new THREE.Vector3(),GC=new THREE.Vector3(),GD=new THREE.Vector3(),GE=new THREE.Vector3();let GR;
function grip(){if(GR)return GR;const inv=n=>store.skel.boneInverses[store.skel.bones.findIndex(b=>b.name===n)],bi=store.bind,t=v=>new THREE.Vector3(v[0],v[2],-v[1]);
  const at=(n,p)=>p.applyMatrix4(bi).applyMatrix4(inv(n));
  const H={l:{i:[-.3838,-.8082,.4465],d:[.5418,-.5887,-.5999],p:[-.7477,-.0117,-.6639],w:[.5048,-.2144,1.1078]},r:{i:[.3838,-.8082,.4465],d:[-.5418,-.5887,-.5999],p:[.7477,-.0117,-.6639],w:[-.5048,-.2144,1.1078]}};
  const mid=(h,kd,kp)=>t(h.w).addScaledVector(t(h.d),kd).addScaledVector(t(h.p),kp),BAT=[0,-.3,1.0];
  return GR={hand:at('hand_r',mid(H.r,.082,.028)),handAx:at('hand_r',mid(H.r,.082,.028).add(t(H.r.i))),batF:at('batbone',t([BAT[0],BAT[1]-1,BAT[2]])),hf:{l:[t(H.l.i),t(H.l.d),t(H.l.p)],r:[t(H.r.i),t(H.r.d),t(H.r.p)]},bat:at('batbone',t(BAT)),batAx:at('batbone',t([BAT[0],BAT[1],BAT[2]-1])),
    palm:{l:at('hand_l',mid(H.l,.085,.045)),r:at('hand_r',mid(H.r,.085,.045))}};}
/** hands on the handle, metres from the grip point towards the blade: glove beside glove, as in a real hold */
export const HOLD={top:-.032,bottom:.082,along:.069,palm:.0331};
const bindQ=n=>{const c=bindQ.c=bindQ.c||{};if(!c[n]){const q=new THREE.Quaternion(),m=store.skel.boneInverses[store.skel.bones.findIndex(b=>b.name===n)].clone().invert().premultiply(store.bind.clone().invert());m.decompose(new THREE.Vector3(),q,new THREE.Vector3());c[n]=q;}return c[n];};
const MAT={};const once=(k,f)=>MAT[k]||(MAT[k]=f());
export const materials=MAT;
const R4=new THREE.Matrix4(),RM=new THREE.Matrix4(),RS=new THREE.Vector3();
const SW=new THREE.Quaternion(),SV=new THREE.Vector3();
const headCache=new Map(),decalCache=new Map();
/** gear: {helmet,pads,gloves,bat,cap,keep,hat,umpire} */
export class Actor{
  constructor(player,team,gear={},opt={}){
    this.p=player;this.team=team;this.gear=gear;this.root=new THREE.Group();this.body=new THREE.Group();this.root.add(this.body);
    const rig=store.rig.clone(true);const kill=[];rig.traverse(o=>{if(o.isMesh)kill.push(o);});kill.forEach(o=>o.parent.remove(o));this.body.add(rig);
    const by={};rig.traverse(o=>by[o.name]=o);if(!by[store.rig.name])by[store.rig.name]=rig;
    this.bones=store.skel.bones.map(b=>by[b.name]);this.by=by;this.skeleton=new THREE.Skeleton(this.bones,store.skel.boneInverses);
    this.mixer=new THREE.AnimationMixer(rig);this.act={};this.x=0;this.z=0;this.ry=0;this.y=0;this.cur=null;this.prev=null;this.w=1;this.speed=1;this.flip=1;
    this.build(opt);
    this.body.scale.setScalar(player.ht||1);this.play('f_idle',{fade:0});
  }
  build(opt){
    const wh=!!store.white&&!this.gear.umpire;this.kk=this.team.id+(wh?'W':'');this.wh=wh;
    const k=this.p.look,g=this.gear,team=this.team,w={...k.m},c={pri:lin(g.umpire?'#f4f2ea':team.pri),acc:lin(g.umpire?'#1c2230':team.acc),skin:lin(css(k.tone)).multiplyScalar(.93)};
    const hat=g.helmet||g.cap||g.hat;if(hat&&k.hair!=='patka')w.capped=1;if(g.pads)w.padded=1;
    if(k.hair==='patka'&&g.helmet)w.capped=1;
    this.level={};this.make=lo=>{ // build one detail level; the far one uses the light meshes from Blender
      const q=n=>lo&&store.parts[n+'_lo']?n+'_lo':n,vc=[],P=n=>paint(morphed(q(n),w),c),out=[],add=(geo,mat)=>{const m=this.add(geo,mat);out.push(m);return m;};
      vc.push(P(g.gloves?'arms_grip':'arms'),P('shoes'),paint(morphed(q('collar'),w),wh?{...c,pri:lin(CREAM)}:c));
      if(g.pads)vc.push(P('pads'));if(g.gloves)vc.push(P('gloves_bat'),P('armguard'));if(g.keep)vc.push(P('gloves_keep'));
      if(g.helmet)vc.push(P('helmet'));else if(g.hat)vc.push(P('sunhat'));else if(g.cap&&k.hair!=='patka')vc.push(P('cap'));
      if(k.hair==='patka'&&!g.helmet)vc.push(paint(morphed(q('patka'),w),c,c.pri.clone().multiplyScalar(.85)));
      add(merge(vc),once('vc',()=>new THREE.MeshStandardMaterial({vertexColors:true,roughness:.58})));
      const kt=g.umpire?'ump':this.kk,km=once('kit'+kt,()=>{const m=new THREE.MeshStandardMaterial({roughness:.78,normalMap:store.kitN,normalScale:new THREE.Vector2(1.1,1.1)});m.map=g.umpire?umpKit():kitTexture(team,false,wh);return m;});
      const kit=add(merge([morphed(q('kit_shirt'),w),morphed(q('kit_trousers'),w)]),km);if(!g.umpire){(this.kitMeshes=this.kitMeshes||[]).push(kit);if(this.flip<0)kit.material=this.leftKit();}
      const eyes=morphed('eyes',w),eu=new Float32Array(eyes.uv.length);for(let i=0;i<eyes.n;i++){eu[i*2]=.875+eyes.uv[i*2]*.125;eu[i*2+1]=(1-eyes.uv[i*2+1])*.125;}eyes.uv=eu;
      const id=this.p.n+(opt.hi?'H':'');if(!headCache.has(id))headCache.set(id,new THREE.MeshStandardMaterial({map:faceTexture(k,opt.hi?1024:512),roughness:.56}));
      add(merge([morphed(q('head'),w),eyes]),headCache.get(id));
      const hr=[];if(k.hair&&k.hair!=='patka')hr.push(morphed(q(k.hair),w));if(k.extra.startsWith('beard'))hr.push(morphed(q(k.extra),w));if(k.extra==='moustache'||k.extra==='beard_full')hr.push(morphed(q('moustache'),w));
      if(hr.length)add(merge(hr),once('hair'+k.col,()=>new THREE.MeshStandardMaterial({color:lin(css(k.col)),roughness:.58,map:strands()})));
      if(g.bat)this.bat=add(store.parts.bat.geometry,once('bat',()=>new THREE.MeshStandardMaterial({map:batTexture(),roughness:.42})));
      this.level[lo?'lo':'hi']=out;return out;};
    this.fine=!!(g.bat||opt.hi);this.make(!this.fine);
    if(!g.umpire){const dk=this.p.n+(wh?'W':'');if(!decalCache.has(dk))decalCache.set(dk,new THREE.MeshStandardMaterial({map:nameTexture(this.p,team,wh),transparent:true,roughness:.8,polygonOffset:true,polygonOffsetFactor:-2}));this.decal=this.add(merge([morphed('decal',w)]),decalCache.get(dk));this.decal.castShadow=false;}
  }
  add(geo,mat){const m=new THREE.SkinnedMesh(geo,mat);m.castShadow=true;m.receiveShadow=true;m.frustumCulled=false;this.body.add(m);m.bind(this.skeleton,store.bind);return m;}
  leftKit(){return once('kitL'+this.kk,()=>{const m=MAT['kit'+this.kk].clone();m.map=kitTexture(this.team,true,this.wh);return m;});}
  detail(hi){if(this.fine===hi||this.gear.bat)return;const k=hi?'hi':'lo';if(!this.level[k])this.make(!hi);for(const m of this.level.hi||[])m.visible=hi;for(const m of this.level.lo||[])m.visible=!hi;this.fine=hi;}
  setHand(left){ // left-handers are mirrored; un-mirror the shirt lettering
    const s=left?-1:1;if(s===this.flip)return;this.flip=s;const h=this.p.ht||1;this.body.scale.set(h*s,h,h);
    for(const m of this.kitMeshes||[])m.material=s<0?this.leftKit():MAT['kit'+this.kk];
    if(this.decal){const u=this.decal.geometry.attributes.uv;for(let i=0;i<u.count;i++)u.setX(i,1-u.getX(i));u.needsUpdate=true;}}
  play(n,{fade=.15,speed=1,t=0,force=false}={}){
    if(!store.clips[n])return this;if(this.cur&&this.cur.n===n&&!force){this.speed=speed;return this;}
    if(this.prev)this.prev.shift=null;this.prev=fade>0&&this.cur?this.cur:null;this.cur={n,t,meta:store.meta[n]};this.w=this.prev?0:1;this.fade=fade;this.speed=speed;return this;}
  /** finish a clip that travelled: move the root to where the hips ended up */
  settle(next,fade=.2){const e=this.cur.meta.end,h=this.p.ht||1,s=Math.sin(this.ry),c=Math.cos(this.ry),ex=e[0]*this.flip*h,ez=e[1]*h;this.x+=ex*c+ez*s;this.z+=-ex*s+ez*c;const o=this.cur;this.play(next,{fade});if(this.prev)this.prev.shift=e;return this;}
  action(n){let a=this.act[n];if(!a){a=this.act[n]=this.mixer.clipAction(store.clips[n]);a.play();a.enabled=true;a.setEffectiveWeight(0);}return a;}
  tick(dt){if(!this.cur)return;const adv=(c,k)=>{c.t+=dt*k;const T=c.meta.T;if(c.meta.loop)c.t=((c.t%T)+T)%T;else c.t=Math.min(c.t,T-.0005);};
    adv(this.cur,this.speed);if(this.prev){adv(this.prev,1);this.w=Math.min(1,this.w+dt/this.fade);if(this.w>=1)this.prev=null;}this.apply();}
  apply(){
    if(this.undo){for(let i=this.undo.length-1;i>=0;i--){const [o,p,q]=this.undo[i];o.position.copy(p);o.quaternion.copy(q);}this.undo=null;}
    for(const n in this.act)this.act[n].setEffectiveWeight(0);
    const w=this.w*this.w*(3-2*this.w);if(this.prev&&this.prev.n!==this.cur.n){const a=this.action(this.prev.n);a.time=this.prev.t;a.setEffectiveWeight(1-w);}
    const a=this.action(this.cur.n);a.time=this.cur.t;a.setEffectiveWeight(this.prev&&this.prev.n!==this.cur.n?w:1);this.mixer.update(0);
    if(this.lift&&this.lift.n===this.cur.n)this.reach();
    const hs=this.gear.bat?.92:this.gear.keep?1.1:1.18;this.by.hand_l.scale.setScalar(hs);this.by.hand_r.scale.setScalar(hs);
    if(this.bat){this.gripBat();if(!this.noTuck)this.hold(w);}
    this.sleeves();
    const pel=this.by.pelvis;if(this.prev&&this.prev.shift){pel.position.x-=this.prev.shift[0]*(1-w);pel.position.z-=this.prev.shift[1]*(1-w);}
    this.root.position.set(this.x,this.y,this.z);this.root.rotation.y=this.ry;}
  /** steer bat and both hands on to the real ball: fades in through the downswing, exact at contact, fades out in the follow-through */
  reach(){const L=this.lift,t=this.cur.t,up=Math.min(1,Math.max(0,(t-.15)/.15)),dn=Math.min(1,Math.max(0,(t-.32)/.30)),k0=up*up*(3-2*up)*(1-dn*dn*(3-2*dn))*this.w;if(k0<.002)return;
    const b=this.by,rig=b.batbone.parent,h=this.p.ht||1;rig.updateMatrixWorld(true);const inv=R4.copy(rig.matrixWorld).invert(),rel=(o,p,q)=>{RM.multiplyMatrices(inv,o.matrixWorld).decompose(p,q,RS);};
    const J=['l','r'].map(s=>{const o={c:b['clavicle_'+s],u:b['upperarm_'+s],l:b['lowerarm_'+s],h:b['hand_'+s]};for(const n in{...o}){o['p'+n]=new THREE.Vector3();o['q'+n]=new THREE.Quaternion();rel(o[n],o['p'+n],o['q'+n]);}o.a=o.pu.distanceTo(o.pl);o.b=o.pl.distanceTo(o.ph);return o;});
    const D=new THREE.Vector3(L.x*this.flip/h,L.y/h,L.z/h).multiplyScalar(k0);for(let i=0;i<8;i++){if(J.every(o=>o.pu.distanceTo(SV.copy(o.ph).add(D))<(o.a+o.b)*.997))break;D.multiplyScalar(.8);}
    this.undo=[b.batbone,...J.flatMap(o=>[o.u,o.l,o.h])].map(o=>[o,o.position.clone(),o.quaternion.clone()]);b.batbone.position.add(D);
    // turn bat and hands together about the grip when reaching alone is not enough
    let Q=null,G0=null;if(L.q&&L.q.w<.99999){Q=new THREE.Quaternion().slerp(L.q,k0);G0=J[0].ph.clone().add(J[1].ph).multiplyScalar(.5).add(D);b.batbone.position.sub(G0).applyQuaternion(Q).add(G0);b.batbone.quaternion.premultiply(Q);}
    for(const o of J){const W=o.ph.clone().add(D);if(Q){W.sub(G0).applyQuaternion(Q).add(G0);o.qh.premultiply(Q);}const ax=W.clone().sub(o.pu),d=Math.max(ax.length(),Math.abs(o.a-o.b)+.02);ax.normalize();const pole=o.pl.clone().sub(o.pu);pole.addScaledVector(ax,-pole.dot(ax));if(pole.lengthSq()<1e-6)pole.set(0,-1,0);pole.normalize();
      const ca=(o.a*o.a+d*d-o.b*o.b)/(2*o.a*d),E=o.pu.clone().addScaledVector(ax,o.a*ca).addScaledVector(pole,o.a*Math.sqrt(Math.max(0,1-ca*ca)));
      const qu=new THREE.Quaternion().setFromUnitVectors(o.pl.clone().sub(o.pu).normalize(),E.clone().sub(o.pu).normalize()).multiply(o.qu),ql=new THREE.Quaternion().setFromUnitVectors(o.ph.clone().sub(o.pl).normalize(),W.clone().sub(E).normalize()).multiply(o.ql);
      o.u.quaternion.copy(o.qc).invert().multiply(qu);o.l.quaternion.copy(qu).invert().multiply(ql);o.h.quaternion.copy(ql).invert().multiply(o.qh);}}
  /** the handle always sits in the bottom hand: through blends, running, ball-reach and replays */
  gripBat(){const G=grip(),b=this.by,B=b.batbone,rig=B.parent,H=b.hand_r;rig.updateMatrixWorld(true);const inv=R4.copy(rig.matrixWorld).invert();
    if(!this.undo)this.undo=[];this.undo.push([B,B.position.clone(),B.quaternion.clone()]);
    RM.multiplyMatrices(inv,H.matrixWorld);const hp=GA.copy(G.hand).applyMatrix4(RM),ax=GB.copy(G.handAx).applyMatrix4(RM).sub(hp).normalize(),p=GC.copy(hp);
    RM.multiplyMatrices(inv,B.matrixWorld);const g0=GD.copy(G.bat).applyMatrix4(RM),a0=GE.copy(G.batAx).applyMatrix4(RM).sub(g0).normalize();
    const along=Math.max(-.115,Math.min(.072,g0.clone().sub(p).dot(a0)));                 // where up the handle this hand holds
    const off=a0.angleTo(ax),turn=new THREE.Quaternion().setFromUnitVectors(a0,ax),k=Math.min(1,Math.max(0,off-.5)/Math.max(off,1e-4));B.quaternion.premultiply(new THREE.Quaternion().slerp(turn,k));ax.copy(a0).applyQuaternion(new THREE.Quaternion().slerp(turn,k));
    const centre=p.addScaledVector(ax,along);B.updateMatrixWorld(true);
    RM.multiplyMatrices(inv,B.matrixWorld);B.position.add(centre.sub(GD.copy(G.bat).applyMatrix4(RM)));}
  /** The hold. Both hands are fixed to the bat, close together, with the V of thumb and finger down the back of the handle.
   *  meta.arm holds, for each frame, [turn round the handle, slant across the palm, elbow swing] for the bottom hand and then the top hand, in hundredths;
   *  a seventh number rolls the bat in the hands' favour through the backlift and follow-through (never at contact). */
  armAt(c,i){const A=c&&c.meta.arm;if(!A)return 0;const n=A.length/7,f=Math.min(n-1,Math.max(0,c.t*(c.meta.af||60))),k=Math.floor(f),u=f-k,a=A[k*7+i],b=A[Math.min(n-1,k+1)*7+i];return (a+(b-a)*u)/100;}
  armPose(){const b=this.by,rig=b.batbone.parent,G=grip();rig.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(rig.matrixWorld).invert(),M=new THREE.Matrix4(),sc=new THREE.Vector3(),rel=(o,p,q)=>M.multiplyMatrices(inv,o.matrixWorld).decompose(p,q,sc);
    M.multiplyMatrices(inv,b.batbone.matrixWorld);const g=G.bat.clone().applyMatrix4(M),ax=G.batAx.clone().applyMatrix4(M).sub(g).normalize(),F=G.batF.clone().applyMatrix4(M).sub(g).normalize(),E=F.clone().cross(ax);
    return ['r','l'].map(s=>{const o={s,u:b['upperarm_'+s],l:b['lowerarm_'+s],h:b['hand_'+s],c:b['clavicle_'+s],ax,F,E};for(const n of['u','l','h','c']){o['p'+n]=new THREE.Vector3();o['q'+n]=new THREE.Quaternion();rel(o[n],o['p'+n],o['q'+n]);}
      o.a=o.pu.distanceTo(o.pl);o.b=o.pl.distanceTo(o.ph);o.g=g.clone().addScaledVector(ax,s==='r'?HOLD.bottom:HOLD.top);return o;});}
  /** wrist place and hand directions for a given turn and slant */
  handOn(o,turn,slant){const d0=o.F.clone().multiplyScalar(Math.cos(turn)).addScaledVector(o.E,Math.sin(turn)),p=o.ax.clone().cross(d0);if(o.s==='l')p.negate();const c=Math.cos(slant),s=Math.sin(slant),d=d0.clone().multiplyScalar(c).addScaledVector(o.ax,s),i=o.ax.clone().multiplyScalar(c).addScaledVector(d0,-s);
    return {i,d,p,W:o.g.clone().addScaledVector(d,-HOLD.along).addScaledVector(p,-HOLD.palm)};}
  hold(w){const p=this.prev,cA=!!this.cur.meta.arm,pA=!!(p&&p.meta.arm),k=p?(cA?w:0)+(pA?1-w:0):cA?1:0;if(k<.002)return;const wc=cA?(pA?w:1):0,v=[0,1,2,3,4,5,6].map(i=>this.armAt(this.cur,i)*wc+(pA?this.armAt(p,i)*(1-wc):0));
    const Q=new THREE.Quaternion(),q2=new THREE.Quaternion(),m=new THREE.Matrix4(),G=grip();let P=this.armPose();if(Math.abs(v[6]*k)>.002){const B=this.by.batbone,g=G.bat.clone().applyMatrix4(m.multiplyMatrices(R4.copy(B.parent.matrixWorld).invert(),B.matrixWorld));Q.setFromAxisAngle(P[0].ax,v[6]*k);B.position.sub(g).applyQuaternion(Q).add(g);B.quaternion.premultiply(Q);P=this.armPose();}
    for(const [n,o] of P.entries()){for(const x of[o.u,o.l,o.h])this.undo.push([x,x.position.clone(),x.quaternion.clone()]);
      const H=this.handOn(o,v[n*3],v[n*3+1]),hf=G.hf[o.s],qh=new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(H.i,H.d,o.s==='l'?H.p.clone().negate():H.p)).multiply(q2.setFromRotationMatrix(m.makeBasis(hf[0],hf[1],o.s==='l'?hf[2].clone().negate():hf[2])).invert()).multiply(bindQ('hand_'+o.s));
      if(k<1){qh.slerpQuaternions(o.qh,qh.clone(),k);H.W.lerpVectors(o.ph,H.W.clone(),k);}
      const W=H.W,a=o.a,b=o.b,x=W.clone().sub(o.pu),d=Math.min(Math.max(x.length(),Math.abs(a-b)+.02),(a+b)*.999);x.normalize();
      const pole=o.pl.clone().sub(o.pu);pole.addScaledVector(x,-pole.dot(x));if(pole.lengthSq()<1e-6)pole.set(0,-1,0);pole.normalize().applyQuaternion(q2.setFromAxisAngle(x,v[n*3+2]*k));
      const ca=(a*a+d*d-b*b)/(2*a*d),E=o.pu.clone().addScaledVector(x,a*ca).addScaledVector(pole,a*Math.sqrt(Math.max(0,1-ca*ca)));
      const qu=new THREE.Quaternion().setFromUnitVectors(o.pl.clone().sub(o.pu).normalize(),E.clone().sub(o.pu).normalize()).multiply(o.qu),f=W.clone().sub(E).normalize(),ql=new THREE.Quaternion().setFromUnitVectors(o.ph.clone().sub(o.pl).normalize(),f).multiply(o.ql);
      // the forearm shares the turn of the hand, so the wrist never wrings like a towel
      Q.copy(ql).multiply(q2.copy(bindQ('lowerarm_'+o.s)).invert()).multiply(bindQ('hand_'+o.s)).invert().premultiply(qh);if(Q.w<0)Q.set(-Q.x,-Q.y,-Q.z,-Q.w);ql.premultiply(q2.setFromAxisAngle(f,2*Math.atan2(Q.x*f.x+Q.y*f.y+Q.z*f.z,Q.w)*.6*k));
      o.u.quaternion.copy(o.qc).invert().multiply(qu);o.l.quaternion.copy(qu).invert().multiply(ql);o.h.quaternion.copy(ql).invert().multiply(qh);}}
  /** where a caught or carried ball sits: between both hands for a catch, else in the throwing hand */
  held(out=new THREE.Vector3()){const G=grip(),b=this.by,n=this.cur.n;this.root.updateMatrixWorld(true);
    out.copy(G.palm.r).applyMatrix4(b.hand_r.matrixWorld);if(/catch|take|pickup|dive/.test(n)){GA.copy(G.palm.l).applyMatrix4(b.hand_l.matrixWorld);if(GA.distanceTo(out)<.4)out.add(GA).multiplyScalar(.5);}return out;}
  /** shirt sleeves follow where the upper arm points but not how it twists */
  sleeves(){for(const s of['_l','_r']){const b=this.by,u=b['upperarm'+s],S=b['sleeve'+s],D=b['delt'+s];if(!S)return;if(!S.q0){S.q0=S.quaternion.clone();S.ax=b['lowerarm'+s].position.clone().normalize();S.d0=S.ax.clone().applyQuaternion(S.q0);}
    SW.setFromUnitVectors(S.d0,SV.copy(S.ax).applyQuaternion(u.quaternion).normalize());S.quaternion.copy(SW).multiply(S.q0);D.quaternion.identity().slerp(SW,.5).multiply(S.q0);S.position.copy(u.position);D.position.copy(u.position);}}
  get done(){return !this.cur.meta.loop&&this.cur.t>=this.cur.meta.T-.02;}
  face(x,z){this.ry=Math.atan2(x-this.x,z-this.z);return this;}
  at(x,z,ry){this.x=x;this.z=z;if(ry!==undefined)this.ry=ry;return this;}
  hand(out=new THREE.Vector3(),side='r'){this.root.updateMatrixWorld(true);return this.by['hand_'+side].getWorldPosition(out).add(V.set(0,-.05,0));}
  local(v,out=new THREE.Vector3()){const h=this.p.ht||1,s=Math.sin(this.ry),c=Math.cos(this.ry),x=v[0]*this.flip*h,z=v[2]*h;return out.set(this.x+x*c+z*s,v[1]*h,this.z-x*s+z*c);}
  snap(){const c=this.cur,p=this.prev;return [this.x,this.z,this.ry,c.n,c.t,p?p.n:null,p?p.t:0,this.w,p&&p.shift||null,this.root.visible,this.y];}
  restore(a,b,u){const L=(p,q)=>p+(q-p)*u;let d=b[2]-a[2];d=((d+Math.PI*3)%(Math.PI*2))-Math.PI;const near=Math.hypot(b[0]-a[0],b[1]-a[1])<1.2;const s=near?a:b;this.x=near?L(a[0],b[0]):b[0];this.z=near?L(a[1],b[1]):b[1];this.ry=a[2]+d*u;this.y=L(a[10],b[10]);
    const same=a[3]===b[3]&&b[4]>=a[4]&&b[4]-a[4]<.3;this.cur={n:b[3],t:same?L(a[4],b[4]):b[4],meta:store.meta[b[3]]};this.prev=b[5]?{n:b[5],t:b[6],meta:store.meta[b[5]],shift:b[8]}:null;this.w=b[7];this.root.visible=b[9];this.apply();}
  dispose(){this.root.parent?.remove(this.root);this.body.traverse(o=>{if(o.isSkinnedMesh&&o!==this.bat)o.geometry.dispose();});this.skeleton.dispose();}
}
let sT;function strands(){if(sT)return sT;const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,128,128);for(let i=0;i<260;i++){const v=150+Math.random()*105|0;x.strokeStyle=`rgba(${v},${v},${v},.55)`;x.lineWidth=1+Math.random();const a=Math.random()*128;x.beginPath();x.moveTo(a,0);x.lineTo(a+Math.random()*10-5,128);x.stroke();}sT=new THREE.CanvasTexture(c);sT.wrapS=sT.wrapT=THREE.RepeatWrapping;sT.colorSpace=THREE.SRGBColorSpace;return sT;}
let uT;function umpKit(){if(uT)return uT;const S=512,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');x.fillStyle='#15181f';x.fillRect(0,0,S,S);x.fillStyle='#f1eee4';x.fillRect(0,0,S,.312*S);x.fillStyle='#e5573a';x.fillRect(0,.16*S,S,.018*S);x.globalCompositeOperation='multiply';x.drawImage(store.ao,0,0,S,S);uT=new THREE.CanvasTexture(c);uT.colorSpace=THREE.SRGBColorSpace;uT.flipY=false;return uT;}
