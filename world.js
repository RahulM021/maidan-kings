// Ground, stadium, sky, crowd and light.
import * as THREE from 'three';
import { RX, RZ } from './sim.js';
import { img } from './actors.js';
import { ground as groundOf } from './grounds.js';

const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return [c,c.getContext('2d')];};
const tex=(c,o={})=>{const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;Object.assign(t,o);return t;};
export const TIMES={
  day:{sun:[60,78,38],sunC:'#fff3dc',sunI:3.3,hemi:['#cfe2ff','#6d7f45'],hemiI:1.55,top:'#2f7fd0',mid:'#8fc3ec',low:'#e8efe6',fog:'#cfe0e4',exp:.98,lamps:.25,win:0},
  dusk:{sun:[-84,42,50],sunC:'#ffd2a0',sunI:3.7,hemi:['#d8bccb','#6b6a44'],hemiI:1.5,top:'#3c62a8',mid:'#f0a27a',low:'#ffd79a',fog:'#e8b694',exp:1.13,lamps:1.4,win:.55},
  night:{sun:[46,62,58],sunC:'#f2f6ff',sunI:2.9,hemi:['#8fa3cc','#33482a'],hemiI:.95,top:'#070b1c',mid:'#141d3c',low:'#3a3350',fog:'#1b2038',exp:1.06,lamps:3.2,win:1} };
const BRANDS=[['NIMBU FIZZ','#0c7a4d','#fff36b'],['MAIDAN KINGS','#d8321c','#fff1cf'],['Rocket Rickshaw','#ffc21a','#17120c'],['CHAI ADDA','#6a2410','#ffd9a0'],['Dhamaal Bats','#1437a8','#ffffff'],['TIFFIN EXPRESS','#f4ede0','#c22a14'],['Jugaad Tools','#0f8c8c','#ffffff']];

export class World{
  constructor(scene,renderer){this.scene=scene;this.renderer=renderer;this.u={time:{value:0},excite:{value:.12},lit:{value:1},win:{value:0},wave:{value:0},dim:{value:0}};this.flags=[];}
  async load(progress,id='central'){
    this.cache={};this.g=groundOf(id);const first=await progress('g_'+this.g.id+'.json',true);
    this.ringPt=(a,r)=>{const c=Math.cos(a),s=Math.sin(a);let nx=c*RZ,nz=s*RX;const l=Math.hypot(nx,nz);return [RX*c+nx/l*r,-(RZ*s+nz/l*r)];};
    this.stand=new THREE.Mesh(new THREE.BufferGeometry(),this.standMat());this.stand.receiveShadow=true;this.stand.frustumCulled=false;this.scene.add(this.stand);
    this.led=this.ledTex();this.scene.add(new THREE.Mesh(this.ringGeo(220,14),new THREE.MeshBasicMaterial({map:this.led,side:THREE.DoubleSide,toneMapped:false})));
    this.scene.add(new THREE.Mesh(this.ropeGeo(),new THREE.MeshStandardMaterial({color:'#f6f1e4',roughness:.8})));
    [this.scr,this.sx]=cv(512,260);this.scrT=tex(this.scr);this.scrM=new THREE.MeshBasicMaterial({map:this.scrT,toneMapped:false});this.lampM=new THREE.MeshBasicMaterial({map:this.lampTex(),side:THREE.DoubleSide,toneMapped:false});this.kit=new THREE.Group();this.scene.add(this.kit);
    this.crowdT=new THREE.Texture(await img('crowd.png'));this.crowdT.needsUpdate=true;this.crowdT.colorSpace=THREE.SRGBColorSpace;this.crowdT.generateMipmaps=true;this.crowdT.anisotropy=4;
    this.ground();this.sky();this.lights();this.time='day';this.cache[this.g.id]=this.unpack(first);this.fit(this.g,this.cache[this.g.id]);this.board({});
  }
  /** move everyone to another ground; the model is fetched the first time it is needed */
  async setGround(id){const g=groundOf(id);this.want=g.id;if(this.gid===g.id)return;if(!this.cache[g.id]){const r=await fetch('g_'+g.id+'.json');if(!r.ok)throw new Error('ground '+r.status);this.cache[g.id]=this.unpack(await r.json());}if(this.want!==g.id||this.gid===g.id)return;this.fit(g,this.cache[g.id]);this.onGround?.();}
  unpack(d){
    const bin=s=>{const a=atob(s),b=new Uint8Array(a.length);for(let i=0;i<a.length;i++)b[i]=a.charCodeAt(i);return b;},pb=bin(d.pos),I=new Int16Array(pb.buffer),C=bin(d.col),n=I.length/3,P=new Float32Array(n*3),N=new Int8Array(n*4),K=new Uint16Array(n*4),W=new Uint8Array(n),X=new Uint32Array(n/4*6);
    for(let i=0;i<n*3;i++)P[i]=I[i]/d.q;for(let i=0;i<n;i++){for(let k=0;k<3;k++){const c=C[i*4+k]/255;K[i*4+k]=c*c*65535;}K[i*4+3]=65535;W[i]=C[i*4+3];}
    for(let q=0,o=0;q<n/4;q++){const a=q*4,v=(i,k)=>P[(a+i)*3+k];let nx=0,ny=0,nz=0;for(const [i,j] of[[1,2],[2,3]]){const ux=v(i,0)-v(0,0),uy=v(i,1)-v(0,1),uz=v(i,2)-v(0,2),wx=v(j,0)-v(0,0),wy=v(j,1)-v(0,1),wz=v(j,2)-v(0,2);nx+=uy*wz-uz*wy;ny+=uz*wx-ux*wz;nz+=ux*wy-uy*wx;}const l=Math.hypot(nx,ny,nz)||1;for(let i=0;i<4;i++){N[(a+i)*4]=nx/l*127;N[(a+i)*4+1]=ny/l*127;N[(a+i)*4+2]=nz/l*127;}X[o++]=a;X[o++]=a+1;X[o++]=a+2;X[o++]=a;X[o++]=a+2;X[o++]=a+3;}
    const G=new THREE.BufferGeometry();G.setAttribute('position',new THREE.BufferAttribute(P,3));G.setAttribute('normal',new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N,4),3,0,true));G.setAttribute('color',new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(K,4),3,0,true));G.setAttribute('aw',new THREE.BufferAttribute(W,1,true));G.setIndex(new THREE.BufferAttribute(X,1));
    return {geo:G,tiers:d.tiers,lamps:d.lamps,screens:d.screens};}
  fit(g,d){this.g=g;this.gid=g.id;this.info=d;this.stand.geometry=d.geo;
    for(const o of[...this.kit.children]){this.kit.remove(o);o.geometry.dispose();}
    for(const [x,y,z,s,w,h] of d.screens){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),this.scrM);m.position.set(x,z,-y);if(s<0)m.rotation.y=Math.PI;this.kit.add(m);}
    const P=[],U=[],X=[];d.lamps.forEach(([x,y,z,r,w,h],i)=>{const tx=-Math.sin(r)*w/2,tz=-Math.cos(r)*w/2,v=Math.min(1,h/9);for(const [a,b] of[[-1,-1],[1,-1],[1,1],[-1,1]]){P.push(x+tx*a,z+b*h/2,-y+tz*a);U.push((a+1)/2,(b+1)/2*v);}X.push(i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3);});
    const L=new THREE.BufferGeometry();L.setAttribute('position',new THREE.Float32BufferAttribute(P,3));L.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));L.setIndex(X);const lm=new THREE.Mesh(L,this.lampM);lm.frustumCulled=false;this.kit.add(lm);
    const u=this.gu;u.uA.value.set(...g.grass[0]);u.uB.value.set(...g.grass[1]);u.uO.value.set(...g.out);u.uSea.value=g.sea||0;this.pitchM.color.set(g.pitchC);
    this.crowd(g.dens||.80);this.setTime(this.time);if(this.lastFlags)this.flagsFor(...this.lastFlags);}
  ringGeo(n,rep){const P=[],U=[],X=[];let L=0,q=null;const l=[0];for(let i=0;i<=n;i++){const p=this.ringPt(i/n*Math.PI*2,3.4);if(q)l.push(L+=Math.hypot(p[0]-q[0],p[1]-q[1]));q=p;}
    for(let i=0;i<=n;i++)for(const v of[0,1]){const p=this.ringPt(i/n*Math.PI*2,3.4+.25*v);P.push(p[0],.12+v,p[1]);U.push(-l[i]/L*rep,v);}for(let i=0;i<n;i++){const a=i*2;X.push(a,a+1,a+3,a,a+3,a+2);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(X);return g;}
  ropeGeo(){const P=[],N=[],X=[],n=160,m=6;for(let i=0;i<=n;i++){const a=i/n*Math.PI*2,o=this.ringPt(a,0),e=this.ringPt(a,1);for(let k=0;k<m;k++){const t=k/m*Math.PI*2,c=Math.cos(t),s=Math.sin(t),nx=e[0]-o[0],nz=e[1]-o[1];P.push(o[0]+nx*c*.18,.14+s*.14,o[1]+nz*c*.18);N.push(nx*c,s,nz*c);if(i<n){const a0=i*m+k,b0=i*m+(k+1)%m;X.push(a0,b0,b0+m,a0,b0+m,a0+m);}}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setIndex(X);return g;}
  standMat(){const m=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide});m.onBeforeCompile=s=>{s.uniforms.uWin=this.u.win;s.uniforms.uDim=this.u.dim;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float aw;varying float vA;varying vec3 vW;varying vec3 vNw;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vNw=normal;vA=aw;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vA;varying vec3 vW;varying vec3 vNw;uniform float uWin,uDim;float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}')
       .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        diffuseColor.rgb*=1.-uDim*smoothstep(112.,170.,length(vW.xz));   // beyond the floodlights it is dark
        if(vA>.5&&abs(vNw.y)<.5&&vW.y>2.){float a=abs(vNw.x)>abs(vNw.z)?vW.z:vW.x;vec2 c=vec2(a/3.2,vW.y/3.4);vec2 f=fract(c);float m=step(.22,f.x)*step(f.x,.78)*step(.25,f.y)*step(f.y,.80);float r=h2(floor(c)+floor(vW.xz/40.));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.14,.18),m*.75);totalEmissiveRadiance+=m*step(.52,r)*uWin*mix(vec3(1.,.72,.36),vec3(.7,.85,1.),step(.86,r))*.75;}`);};return m;}
  lampTex(){const [c,x]=cv(256,176);x.fillStyle='#1a1d24';x.fillRect(0,0,256,176);for(let i=0;i<9;i++)for(let j=0;j<6;j++){const g=x.createRadialGradient(16+i*28,16+j*29,1,16+i*28,16+j*29,14);g.addColorStop(0,'#fff');g.addColorStop(.5,'#f4f8ff');g.addColorStop(1,'rgba(180,200,240,0)');x.fillStyle=g;x.fillRect(i*28,j*29,34,34);}return tex(c);}
  ledTex(){const [c,x]=cv(2048,96);let a=0;const w=2048/BRANDS.length;for(const [n,b,f] of BRANDS){x.fillStyle=b;x.fillRect(a,0,w+1,96);x.fillStyle=f;x.font=/[a-z]/.test(n)?'50px Shrikhand, Georgia, serif':'700 68px Teko, Impact, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(n,a+w/2,52,w-24);a+=w;}const t=tex(c);t.wrapS=THREE.RepeatWrapping;return t;}
  ground(){
    // noise tile for the outfield
    const [c,x]=cv(512,512);x.fillStyle='#808080';x.fillRect(0,0,512,512);for(let i=0;i<26000;i++){const v=70+Math.random()*130|0,l=3+Math.random()*7,a=Math.random()*512,b=Math.random()*512;x.strokeStyle=`rgba(${v},${v},${v},.42)`;x.lineWidth=1;for(const dx of[0,-512])for(const dy of[0,-512]){x.beginPath();x.moveTo(a+dx,b+dy);x.lineTo(a+dx+Math.random()*4-2,b+dy+l);x.stroke();}}
    const nt=new THREE.CanvasTexture(c);nt.wrapS=nt.wrapT=THREE.RepeatWrapping;nt.anisotropy=8;
    const m=new THREE.MeshLambertMaterial({color:'#ffffff'});this.gu={uN:{value:nt},uA:{value:new THREE.Vector3()},uB:{value:new THREE.Vector3()},uO:{value:new THREE.Vector3()},uSea:{value:0},uT:this.u.time,uDim:this.u.dim,uWater:{value:new THREE.Color('#9fd0e6')}};m.onBeforeCompile=s=>{Object.assign(s.uniforms,this.gu);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vW;uniform sampler2D uN;uniform vec3 uA,uB,uO,uWater;uniform float uSea,uT,uDim;').replace('#include <color_fragment>',`#include <color_fragment>
        float far=smoothstep(25.,110.,length(vViewPosition));float n1=texture2D(uN,vW.xz*.42).r,n2=texture2D(uN,vW.zx*.071+.3).r,n3=texture2D(uN,vW.xz*.013).r;
        float e=length(vW.xz/vec2(${RX.toFixed(1)},${RZ.toFixed(1)}));float st=smoothstep(-.06,.06,sin(vW.z*.5236));float st2=smoothstep(-.06,.06,sin(vW.x*.5236));
        vec3 g=mix(uA,uB,mix(st,st2,.28));float inn=smoothstep(27.6,27.2,length(vec2(vW.x,max(0.,abs(vW.z)-10.))));g=mix(g,g*vec3(1.10,1.06,1.0),inn);
        g*=.72+.56*mix(n1,.5,far*.7);g*=.80+.40*n2;g=mix(g,g*vec3(1.25,1.05,.8),smoothstep(.50,.62,n3)*.4);
        g=mix(g,uA*.92*(.75+.5*n1),smoothstep(1.0,1.004,e));g=mix(g,uO*(.80+.4*mix(n1,n2,.5)),smoothstep(1.125,1.13,e));
        float sq=smoothstep(12.5,11.8,abs(vW.x))*smoothstep(13.4,12.4,abs(vW.z));g=mix(g,g*vec3(1.22,1.12,.92),sq*.55);
        if(uSea>0.){float sh=uSea+5.*sin(vW.x*.021)+3.*sin(vW.x*.057+1.)+30.*exp(-pow((vW.x-101.)/27.,2.))+34.*smoothstep(150.,260.,abs(vW.x)),d=-vW.z-sh;
          if(d>-7.){float w1=texture2D(uN,vec2(vW.x*.010+uT*.004,vW.z*.045+uT*.018)).r,w2=texture2D(uN,vec2(vW.x*.023-uT*.006,vW.z*.09+uT*.03)).r,rp=(w1+w2)*.5;float s=smoothstep(-.6,.8,d+2.*sin(uT*.6+vW.x*.05));
            vec3 wt=mix(vec3(.10,.44,.42),vec3(.015,.17,.26),smoothstep(0.,60.,d));wt=mix(wt,uWater,smoothstep(120.,420.,length(vViewPosition))*.55);wt*=.72+.62*rp;wt+=smoothstep(.60,.66,rp)*.10;
            float fo=smoothstep(.55,1.,sin(d*.62-uT*1.1+w1*5.))*smoothstep(26.,1.,d)*step(.40,w2);wt=mix(wt,vec3(.92,.96,.95),fo*.7);wt=mix(vec3(.90,.94,.92),wt,smoothstep(.0,1.8,d+2.*sin(uT*.6+vW.x*.05)));
            g=mix(g*mix(1.,.72,smoothstep(-7.,-.5,d)),wt,s);}}
        g*=1.-uDim*smoothstep(105.,165.,length(vW.xz));
        diffuseColor.rgb=g;`);};
    const p=new THREE.Mesh(new THREE.CircleGeometry(520,96),m);p.rotation.x=-Math.PI/2;p.receiveShadow=true;this.scene.add(p);
    // the pitch
    const W=512,H=3584,[pc,q]=cv(W,H),X=v=>(v/4+.5)*W,Z=v=>(v/26+.5)*H;q.clearRect(0,0,W,H);
    const gr=q.createLinearGradient(0,0,W,0);gr.addColorStop(0,'rgba(186,158,108,0)');gr.addColorStop(.12,'rgba(188,160,110,1)');gr.addColorStop(.5,'rgba(206,180,130,1)');gr.addColorStop(.88,'rgba(188,160,110,1)');gr.addColorStop(1,'rgba(186,158,108,0)');q.fillStyle=gr;q.fillRect(0,Z(-11.6),W,Z(11.6)-Z(-11.6));
    q.globalCompositeOperation='source-atop';for(let i=0;i<9000;i++){const v=Math.random()<.5?0:1;q.fillStyle=v?`rgba(236,214,168,${Math.random()*.20})`:`rgba(110,84,48,${Math.random()*.20})`;const r=1+Math.random()*4;q.fillRect(Math.random()*W,Math.random()*H,r,r*(1+Math.random()*4));}
    for(let i=0;i<70;i++){q.strokeStyle='rgba(92,68,38,.30)';q.lineWidth=.8+Math.random();let a=Math.random()*W,b=Math.random()*H;q.beginPath();q.moveTo(a,b);for(let k=0;k<7;k++){a+=Math.random()*26-13;b+=Math.random()*26-9;q.lineTo(a,b);}q.stroke();}
    for(const s of[-1,1])for(let i=0;i<170;i++){q.fillStyle=`rgba(120,88,50,${.10+Math.random()*.16})`;q.beginPath();q.ellipse(X(-.55*s+(Math.random()-.5)*.9),Z(s*(7.4+Math.random()*2.6)),4+Math.random()*7,9+Math.random()*16,Math.random()-.5,0,7);q.fill();}
    q.globalCompositeOperation='source-over';q.fillStyle='rgba(250,248,240,.96)';const ln=(x0,z0,x1,z1)=>q.fillRect(Math.min(X(x0),X(x1)),Math.min(Z(z0),Z(z1)),Math.max(6,Math.abs(X(x1)-X(x0))),Math.max(7,Math.abs(Z(z1)-Z(z0))));
    for(const s of[-1,1]){ln(-1.83,s*8.84,1.83,s*8.84+s*.05);ln(-1.32,s*10.06,1.32,s*10.06+s*.05);for(const a of[-1.32,1.32])ln(a-.025,s*8.84,a+.025,s*11.2);for(const a of[-.89,.89])ln(a-.02,s*8.84,a+.02,s*10.06);}
    const pt=tex(pc);this.pitchM=new THREE.MeshLambertMaterial({map:pt,transparent:true,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});const pm=new THREE.Mesh(new THREE.PlaneGeometry(4,26),this.pitchM);pm.rotation.x=-Math.PI/2;pm.position.y=.006;pm.receiveShadow=true;pm.renderOrder=1;this.scene.add(pm);
    // inner circle markers
    const dg=new THREE.CylinderGeometry(.16,.2,.03,10),d=new THREE.InstancedMesh(dg,new THREE.MeshStandardMaterial({color:'#fff8e6'}),46),M=new THREE.Matrix4();{const Z=10.06,C=27.43,A=Math.PI*C,T=2*(A+2*Z);for(let i=0;i<46;i++){let q=i/46*T,px,pz;if(q<A){const a=q/C;px=Math.cos(a)*C;pz=Z+Math.sin(a)*C;}else if((q-=A)<2*Z){px=-C;pz=Z-q;}else if((q-=2*Z)<A){const a=Math.PI+q/C;px=Math.cos(a)*C;pz=-Z+Math.sin(a)*C;}else{q-=A;px=C;pz=-Z+q;}M.makeTranslation(px,.015,pz);d.setMatrixAt(i,M);}}this.ringD=d;this.scene.add(d);
  }
  sky(){const m=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms:{a:{value:new THREE.Color()},b:{value:new THREE.Color()},c:{value:new THREE.Color()},sun:{value:new THREE.Vector3(0,1,0)},sc:{value:new THREE.Color()},star:{value:0},time:this.u.time},vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec3 d;uniform vec3 a,b,c,sun,sc;uniform float star,time;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}float fb(vec2 p){float s=0.,k=.5;for(int i=0;i<5;i++){s+=k*n(p);p=p*2.03+7.;k*=.5;}return s;}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 col=mix(c,b,smoothstep(0.,.20,y));col=mix(col,a,smoothstep(.12,.72,y));vec2 q=v.xz/(y+.16)*1.25+time*.003;float k=smoothstep(.50,.80,fb(q))*smoothstep(.02,.22,y);vec3 cl=mix(mix(c,vec3(1.),.55),b,.18);col=mix(col,cl*(1.-star*.75),k*(.80-star*.45));
      float s=max(dot(v,normalize(sun)),0.);col+=sc*(pow(s,900.)*3.+pow(s,14.)*.22)*(1.-star);col+=star*step(.9975,h(floor(v.xz/(y+.4)*260.)))*smoothstep(.1,.4,y)*.8;gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`});this.skyM=m;this.skyMesh=new THREE.Mesh(new THREE.SphereGeometry(900,32,20),m);this.skyMesh.renderOrder=-1;this.scene.add(this.skyMesh);}
  lights(){this.hemi=new THREE.HemisphereLight();this.scene.add(this.hemi);const s=this.sun=new THREE.DirectionalLight();s.castShadow=true;s.shadow.mapSize.set(2048,2048);s.shadow.bias=-.0004;s.shadow.normalBias=.025;this.scene.add(s,s.target);this.fill=new THREE.DirectionalLight('#cfe0ff',.6);this.scene.add(this.fill);this.shadowBox(16);}
  shadowBox(r){if(this.sr===r)return;this.sr=r;const c=this.sun.shadow.camera;c.left=c.bottom=-r;c.right=c.top=r;c.near=10;c.far=240;c.updateProjectionMatrix();}
  setTime(n){const T={...(TIMES[n]||TIMES.day),...(this.g.sky?.[n]||{})};this.T=T;this.time=n;this.hemi.color.set(T.hemi[0]);this.hemi.groundColor.set(T.hemi[1]);this.hemi.intensity=T.hemiI;this.sun.color.set(T.sunC);this.sun.intensity=T.sunI;this.dir=new THREE.Vector3(...T.sun).normalize();this.fill.position.copy(this.dir).multiplyScalar(-1).setY(.8);this.fill.intensity=n==='night'?1.7:n==='dusk'?.9:.8;
    const u=this.skyM.uniforms;u.a.value.set(T.top);u.b.value.set(T.mid);u.c.value.set(T.low);u.sun.value.copy(this.dir);u.sc.value.set(T.sunC);u.star.value=n==='night'?1:0;this.u.win.value=T.win;this.u.dim.value=n==='night'?.74:0;this.u.lit.value=n==='night'?.95:n==='dusk'?.92:1.05;this.lampM.color.setScalar(T.lamps);this.scene.fog=new THREE.Fog(T.fog,...(this.g.fog||[190,620]));this.gu.uWater.value.set(T.mid);this.renderer.toneMappingExposure=T.exp;this.follow(0,0);
    if(this.env)this.env.dispose();const p=new THREE.PMREMGenerator(this.renderer),es=new THREE.Scene(),k=this.skyMesh.clone();es.add(k);const f=new THREE.Mesh(new THREE.CircleGeometry(800,24),new THREE.MeshBasicMaterial({color:n==='night'?'#1c2a18':'#4d6a30'}));f.rotation.x=-Math.PI/2;f.position.y=-2;es.add(f);
    if(n==='night')for(const [x,z] of[[60,60],[-60,60],[60,-60],[-60,-60]]){const l=new THREE.Mesh(new THREE.PlaneGeometry(16,10),new THREE.MeshBasicMaterial({color:new THREE.Color(9,9.5,10),side:THREE.DoubleSide}));l.position.set(x,50,z);l.lookAt(0,0,0);es.add(l);}
    this.env=p.fromScene(es,.02);this.scene.environment=this.env.texture;this.scene.environmentIntensity=n==='night'?.7:.68;p.dispose();}
  follow(x,z){this.sun.target.position.set(x,0,z);this.sun.position.set(x+this.dir.x*120,this.dir.y*120,z+this.dir.z*120);this.sun.target.updateMatrixWorld();}
  crowd(dens=.80){
    for(const o of[this.crowdM,this.flagM])if(o){this.scene.remove(o);o.geometry.dispose();o.material.dispose();}
    const t=this.crowdT,I=this.info,P=[],big=I.tiers.reduce((s,T)=>s+T.rows*(T.a1-T.a0),0)>210,gap=big?.96:.80,D=180/Math.PI;
    for(const T of I.tiers){const bank=T.name==='bank',k=bank?.42:dens*(T.name==='upper'?.92:1);for(let r=0;r<T.rows;r++){const R=T.r0+(r+(bank?Math.random():.42))*T.dr,n=Math.floor((T.a1-T.a0)*(68+R)/gap);for(let i=0;i<n;i++){const a=T.a0+(i+.5)/n*(T.a1-T.a0),s=((a-T.a0)*D)%12;if(!bank&&s>9&&s<9.8&&T.rows>10)continue;if(Math.random()>k)continue;if(Math.abs(Math.cos(a))<.13&&r<8&&T.r0<10)continue;const [x,z]=this.ringPt(a,R);P.push(x,T.z0+(R-T.r0)/T.dr*T.dz-(bank?.0:.42*T.dz)+.02,z);}}}
    for(let i=P.length/3-1;i>0;i--){const j=Math.random()*(i+1)|0;for(let k=0;k<3;k++){const q=P[i*3+k];P[i*3+k]=P[j*3+k];P[j*3+k]=q;}}   // shuffled, so a lighter setting thins the crowd evenly
    const n=P.length/3,g=new THREE.InstancedBufferGeometry(),b=new THREE.PlaneGeometry(1.02,2.04);b.translate(0,1.0,0);g.index=b.index;g.attributes.position=b.attributes.position;g.attributes.uv=b.attributes.uv;const A=new Float32Array(n*4);for(let i=0;i<n;i++){A[i*4]=Math.floor(Math.random()*16);A[i*4+1]=Math.random();A[i*4+2]=Math.random();A[i*4+3]=.80+Math.random()*.35;}
    g.setAttribute('ip',new THREE.InstancedBufferAttribute(new Float32Array(P),3));g.setAttribute('ia',new THREE.InstancedBufferAttribute(A,4));g.instanceCount=n;this.nCrowd=n;
    const m=new THREE.ShaderMaterial({uniforms:{map:{value:t},time:this.u.time,excite:this.u.excite,lit:this.u.lit,wave:this.u.wave},side:THREE.DoubleSide,vertexShader:`attribute vec3 ip;attribute vec4 ia;uniform float time,excite,wave;varying vec2 vu;varying float vs;varying float dd;
      void main(){float slot=floor(time*.55+ia.y*7.);float r=fract(sin(slot*12.7+ia.z*311.)*4375.5);float ang=atan(ip.z,ip.x);float wv=smoothstep(.55,.95,cos(ang-time*1.7))*wave;float up=step(r,max(excite,wv));float j=up*abs(sin(time*(5.+ia.y*4.)+ia.z*6.))*.22*max(excite,.25)+(1.-up)*sin(time*1.6+ia.y*20.)*.012;
      vu=vec2((ia.x+uv.x)/16.,(uv.y+(1.-up))*.5);vec3 d=normalize(vec3(-ip.x,0.,-ip.z));vec3 rt=vec3(d.z,0.,-d.x);vec3 p=ip+rt*position.x*(mod(ia.x+floor(ia.y*9.),2.)<1.?1.:-1.)+vec3(0.,position.y+j,0.);vs=ia.w;vec4 q=modelViewMatrix*vec4(p,1.);dd=-q.z;gl_Position=projectionMatrix*q;}`,
      fragmentShader:`uniform sampler2D map;uniform float lit;varying vec2 vu;varying float vs;varying float dd;void main(){vec4 c=texture2D(map,vu,-.6);if(c.a<.42)discard;gl_FragColor=vec4(c.rgb*vs*lit*.86,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`});
    this.crowdM=new THREE.Mesh(g,m);this.crowdM.frustumCulled=false;this.scene.add(this.crowdM);
    // waving flags
    const fg=new THREE.PlaneGeometry(1.8,1.1,8,1);fg.translate(.9,2.6,0);const fc=new Float32Array(90*7),fi=new THREE.InstancedBufferGeometry();fi.index=fg.index;fi.attributes.position=fg.attributes.position;fi.attributes.uv=fg.attributes.uv;this.fc=fc;for(let i=0;i<90;i++){const k=Math.floor(Math.random()*n);fc.set([P[k*3],P[k*3+1],P[k*3+2],Math.random()*9,1,1,1],i*7);}const ib=new THREE.InstancedInterleavedBuffer(fc,7);this.fib=ib;fi.setAttribute('ip',new THREE.InterleavedBufferAttribute(ib,4,0));fi.setAttribute('ic',new THREE.InterleavedBufferAttribute(ib,3,4));fi.instanceCount=90;
    const fm=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{time:this.u.time,lit:this.u.lit,excite:this.u.excite},vertexShader:`attribute vec4 ip;attribute vec3 ic;uniform float time,excite;varying vec3 c;varying float s;varying vec2 u;void main(){u=uv;float w=sin(time*(5.+excite*4.)+ip.w*5.-uv.x*5.)*uv.x*.28;vec3 d=normalize(vec3(-ip.x,0.,-ip.z));vec3 r=vec3(d.z,0.,-d.x);float sw=sin(time*(1.6+excite*2.)+ip.w)*.5;vec3 p=ip.xyz+r*(position.x+sw)+d*(w+.4)+vec3(0.,position.y+w*.4+sin(time*3.+ip.w)*.15,0.);c=ic;s=.85+w;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,fragmentShader:`varying vec3 c;varying float s;varying vec2 u;uniform float lit;void main(){vec3 k=abs(u.y-.5)<.16?vec3(.95):c;gl_FragColor=vec4(k*s*lit,1.);
      #include <colorspace_fragment>
      }`});
    this.flagM=new THREE.Mesh(fi,fm);this.flagM.frustumCulled=false;this.scene.add(this.flagM);
  }
  flagsFor(a,b){this.lastFlags=[a,b];const A=new THREE.Color(a),B=new THREE.Color(b);for(let i=0;i<90;i++){const c=i%4?A:B;this.fc.set([c.r,c.g,c.b],i*7+4);}this.fib.needsUpdate=true;}
  board(s){const x=this.sx;x.save();x.fillStyle='#0a1430';x.fillRect(0,0,512,260);x.translate(0,0);
    if(s.big){x.fillStyle=s.col||'#ff7a1a';x.fillRect(0,0,512,260);x.fillStyle='#fff';x.textAlign='center';x.textBaseline='middle';x.font=(s.big.length>4?'120px':'210px')+' Shrikhand, Georgia, serif';x.fillText(s.big,256,136,480);}
    else{x.fillStyle='#ffc21a';x.fillRect(0,0,512,54);x.fillStyle='#17120c';x.font='700 46px Teko, Impact, sans-serif';x.textAlign='left';x.textBaseline='middle';x.fillText((s.title||'MAIDAN KINGS').toUpperCase(),18,31,476);x.fillStyle='#fff';x.font='700 132px Teko, Impact, sans-serif';x.fillText(s.score||'0-0',18,128);x.font='600 52px Teko, Impact, sans-serif';x.textAlign='right';x.fillStyle='#9fd0ff';x.fillText(s.overs||'',494,116,200);x.textAlign='left';x.fillStyle='#fff';x.font='600 40px Teko, Impact, sans-serif';x.fillText(s.line||'Welcome to the ground',18,216,476);}
    x.restore();this.scrT.needsUpdate=true;}
  tick(dt){this.u.time.value+=dt;this.led.offset.x+=dt*.006;}
}
