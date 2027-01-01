// Match engine: runs each ball from the bowler's mark to the umpire's signal.
import * as THREE from 'three';
import { loadPlayers, Actor, store } from './actors.js';
import { World } from './world.js';
import { sound, line } from './audio.js';
import { TEAMS, team } from './data.js';
import * as S from './sim.js';
const { clamp, lerp, rnd, hyp, STUMP } = S;
const v3=(x,y,z)=>new THREE.Vector3(x,y,z), ease=u=>u*u*(3-2*u);
export const DIFF=[{name:'Gully',win:1.95,scale:.52,ai:.12},{name:'Club',win:1.42,scale:.60,ai:.5},{name:'International',win:1.02,scale:.70,ai:.95}];
const HOME=8.62, CONTACT_Z=-8.42;
class Abort extends Error{}

export class Game{
  constructor(canvas,ui){
    this.ui=ui;this.canvas=canvas;const r=this.r=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
    r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;r.toneMapping=THREE.ACESFilmicToneMapping;
    this.scene=new THREE.Scene();this.cam=new THREE.PerspectiveCamera(35,1,.1,1600);this.world=new World(this.scene,r);
    this.t=0;this.ts=1;this.waiters=[];this.tasks=new Set();this.paused=false;this.actors=[];this.keys={};this.set={cam:'bowl',quality:2};this.look=v3(0,1,0);this.cmode={n:'menu'};this.cp=v3(0,8,40);this.rec=[];this.recT=0;this.fineT=0;this.input={x:0,y:0};this.aimV=null;this.move=0;this.view='bowl';this.presses=[];this.token=0;
  }
  async init(progress,groundId){
    await Promise.all([this.world.load(progress,groundId),loadPlayers(progress)]);
    const mk=(n,m)=>{const g=store.parts[n].geometry;return new THREE.Mesh(g,m);};
    const wood=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.5});
    this.ballM=mk('ball',new THREE.MeshStandardMaterial({vertexColors:true,color:'#ffffff',roughness:.32,emissive:'#8a8a80',emissiveIntensity:.35}));this.ballM.castShadow=true;this.scene.add(this.ballM);this.ball=v3(0,-9,0);this.spin=0;
    this.wk=[-1,1].map(s=>{const o=[];for(const x of[-.095,0,.095]){const m=mk('stump',wood);m.castShadow=true;m.home=[x,0,s*STUMP];o.push(m);}for(const x of[-.049,.049]){const m=mk('bail',wood);m.home=[x,.722,s*STUMP];o.push(m);}o.forEach(m=>this.scene.add(m));return {s,o,broken:false,v:[]};});
    this.fixStumps();
    // pitch marker
    const cg=new THREE.Group();this.mk={g:cg,ring:new THREE.Mesh(new THREE.RingGeometry(.17,.25,36),new THREE.MeshBasicMaterial({color:'#ffd21f',transparent:true,opacity:.95,depthWrite:false,toneMapped:false})),dot:new THREE.Mesh(new THREE.CircleGeometry(.075,20),new THREE.MeshBasicMaterial({color:'#ff3b1f',transparent:true,depthWrite:false,toneMapped:false})),cue:new THREE.Mesh(new THREE.RingGeometry(.95,1.0,48),new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:.9,depthWrite:false,toneMapped:false}))};
    this.cueG=new THREE.Group();{const s=new THREE.Shape();s.moveTo(0,-1.1);s.lineTo(.42,-.2);s.lineTo(.16,-.2);s.lineTo(.16,.9);s.lineTo(-.16,.9);s.lineTo(-.16,-.2);s.lineTo(-.42,-.2);const q=new THREE.Mesh(new THREE.ShapeGeometry(s),new THREE.MeshBasicMaterial({color:'#ffd21f',transparent:true,opacity:.92,depthWrite:false,toneMapped:false}));q.rotation.x=-Math.PI/2;q.scale.set(.8,-1.9,1);q.material.side=THREE.DoubleSide;q.position.y=.03;q.renderOrder=3;q.visible=false;this.sideM=q;this.scene.add(q);}this.mk.goal=new THREE.Mesh(new THREE.RingGeometry(.93,1,48),new THREE.MeshBasicMaterial({color:'#ffd21f',transparent:true,opacity:.75,depthWrite:false,toneMapped:false}));this.mk.goal.scale.setScalar(.62);this.cueG.visible=false;this.scene.add(this.cueG);for(const k of['ring','dot','cue','goal']){const m=this.mk[k];Object.assign(m.material,{polygonOffset:true,polygonOffsetFactor:-14,polygonOffsetUnits:-14});m.rotation.x=-Math.PI/2;m.position.y=.02;m.renderOrder=3;(k==='cue'||k==='goal'?this.cueG:cg).add(m);}cg.visible=false;this.scene.add(cg);
    // aim arrow
    const sh=new THREE.Shape();sh.moveTo(-.07,.5);sh.lineTo(-.07,2.3);sh.lineTo(-.24,2.3);sh.lineTo(0,2.85);sh.lineTo(.24,2.3);sh.lineTo(.07,2.3);sh.lineTo(.07,.5);this.aim=new THREE.Mesh(new THREE.ShapeGeometry(sh),new THREE.MeshBasicMaterial({color:'#ffd21f',transparent:true,opacity:.8,depthWrite:false,side:THREE.DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-14,polygonOffsetUnits:-14}));this.aim.renderOrder=3;this.aim.visible=false;this.aimG=new THREE.Group();this.aim.rotation.x=Math.PI/2;this.aim.position.y=.03;this.aimG.add(this.aim);this.scene.add(this.aimG);
    // soft contact shadows, trail, particles
    const bc=document.createElement('canvas');bc.width=bc.height=64;const x=bc.getContext('2d'),gr=x.createRadialGradient(32,32,2,32,32,31);gr.addColorStop(0,'rgba(0,0,0,.62)');gr.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=gr;x.fillRect(0,0,64,64);const bt=new THREE.CanvasTexture(bc);
    this.blob=new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15,1.15).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:bt,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}),20);this.blob.frustumCulled=false;this.blob.renderOrder=2;this.scene.add(this.blob);
    const tg=new THREE.BufferGeometry();this.trN=18;tg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(this.trN*6),3));tg.setAttribute('a',new THREE.BufferAttribute(new Float32Array(this.trN*2),1));const ix=[];for(let i=0;i<this.trN-1;i++)ix.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);tg.setIndex(ix);
    this.trail=new THREE.Mesh(tg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,uniforms:{c:{value:new THREE.Color('#fff4c8')}},vertexShader:'attribute float a;varying float v;void main(){v=a;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform vec3 c;varying float v;void main(){gl_FragColor=vec4(c,v*.55);}'}));this.trail.frustumCulled=false;this.scene.add(this.trail);this.trP=[];
    const sg=new THREE.BufferGeometry();this.swN=16;sg.setAttribute('position',new THREE.BufferAttribute(new Float32Array(this.swN*6),3));sg.setAttribute('a',new THREE.BufferAttribute(new Float32Array(this.swN*2),1));const sx=[];for(let i=0;i<this.swN-1;i++)sx.push(i*2,i*2+1,i*2+2,i*2+1,i*2+3,i*2+2);sg.setIndex(sx);
    this.streak=new THREE.Mesh(sg,this.trail.material.clone());this.streak.material.uniforms.c.value=new THREE.Color('#ffffff');this.streak.material.fragmentShader='uniform vec3 c;varying float v;void main(){gl_FragColor=vec4(c,v*.5);}';this.streak.frustumCulled=false;this.streak.visible=false;this.scene.add(this.streak);this.swP=[];
    {const k=document.createElement('canvas');k.width=k.height=128;const y=k.getContext('2d');y.translate(64,64);const q=y.createRadialGradient(0,0,2,0,0,34);q.addColorStop(0,'rgba(255,255,255,1)');q.addColorStop(1,'rgba(255,255,255,0)');y.fillStyle=q;y.fillRect(-64,-64,128,128);y.fillStyle='rgba(255,255,255,.9)';for(let i=0;i<10;i++){y.rotate(Math.PI/5);const L=i%2?60:40;y.beginPath();y.moveTo(-3.2,0);y.lineTo(0,-L);y.lineTo(3.2,0);y.fill();}
      this.flash=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(k),transparent:true,depthWrite:false,depthTest:false,blending:THREE.AdditiveBlending,toneMapped:false}));this.flash.visible=false;this.flash.renderOrder=6;this.flash.userData={l:0};this.scene.add(this.flash);}
    this.pn=260;this.pp=[];this.pm=new THREE.InstancedMesh(new THREE.PlaneGeometry(.13,.08),new THREE.MeshBasicMaterial({side:THREE.DoubleSide,toneMapped:false}),this.pn);this.pm.frustumCulled=false;for(let i=0;i<this.pn;i++)this.pm.setColorAt(i,new THREE.Color('#fff'));this.scene.add(this.pm);
    const ump={n:'Umpire',ht:1,look:{tone:[182,130,92],hair:'hair_short',col:[120,118,116],beard:.1,extra:'moustache',m:{age:1,face_fat:.5,heavy:.8}}},ump2={n:'Umpire B',ht:.98,look:{tone:[150,100,70],hair:'hair_short',col:[34,23,18],beard:0,extra:'',m:{age:.6}}};
    this.ump=new Actor(ump,TEAMS[0],{umpire:1,hat:1});this.ump2=new Actor(ump2,TEAMS[0],{umpire:1,hat:1});
    this.resize();addEventListener('resize',()=>this.resize());
  }
  resize(){const w=innerWidth,h=innerHeight,q=this.set.quality;this.r.setPixelRatio(Math.min(devicePixelRatio||1,(this.ui.isT?[1,1.6,2]:[1,1.4,2])[q])*(this.dyn||1));this.r.setSize(w,h,false);this.cam.aspect=w/h;this.cam.updateProjectionMatrix();this.r.shadowMap.enabled=q>0;const s=this.world.sun;if(s){s.castShadow=q>0;const n=q>1?2048:1024;if(s.shadow.mapSize.x!==n){s.shadow.mapSize.set(n,n);s.shadow.map?.dispose();s.shadow.map=null;}}if(this.world.crowdM){this.world.crowdM.geometry.instanceCount=Math.floor(this.world.nCrowd*[.5,.85,1][q]);}}
  /* ------------ clock ------------ */
  /** let the page draw, and stop here if the player has left this match in the meantime */
  async breathe(ms=0){const k=this.token;await new Promise(r=>setTimeout(r,ms));if(k!==this.token)throw new Abort();}
  wait(s){return this.until(()=>false,s);}
  until(f,max=1e9){const tk=this.token,end=this.t+max;return new Promise((ok,no)=>this.waiters.push({f,end,ok,no,tk}));}
  abort(){this.token++;if(this.sideM)this.sideM.visible=false;for(const w of this.waiters.splice(0))w.no(new Abort());this.tasks.clear();this.presses.length=0;this.replay=null;this.ts=1;}
  press(k){if(!this.paused)this.presses.push(k);}
  took(...ks){const i=this.presses.findIndex(k=>ks.includes(k));if(i<0)return null;const k=this.presses[i];this.presses.length=0;return k;}
  update(real){
    const dt=this.paused?0:Math.min(real,.05)*this.ts;this.world.tick(this.paused?0:Math.min(real,.05));
    if(dt>0){this.t+=dt;
      if(this.replay)this.stepReplay(dt);
      else{for(const f of[...this.tasks])if(f(dt)===false)this.tasks.delete(f);for(const a of this.actors)a.tick(dt);this.stumpsTick(dt);this.fxTick(dt);}
      for(let i=0;i<this.waiters.length;i++){const w=this.waiters[i];let r;if(w.tk!==this.token){this.waiters.splice(i--,1);continue;}r=w.f();if(r||this.t>=w.end){this.waiters.splice(i--,1);w.ok(r);}}
      if(!this.replay)this.record(dt);
    }
    if(dt>0)this.streakTick();this.place(real);this.camera(real);this.ui.frame(this);this.r.render(this.scene,this.cam);
  }
  place(real){
    this.ballM.position.copy(this.ball);const d=this.cam.position.distanceTo(this.ball);const bs=clamp(d*this.cam.fov/300,1.5,3.6)*(this.ui.isT?.66:.86)*(this.M?.test?.76:1);this.ballM.scale.setScalar(bs);this.spin+=real*14;this.ballM.rotation.set(this.spin,.5,0);
    const M=new THREE.Matrix4();let i=0;for(const a of this.actors){if(!a.root.visible)continue;a.detail(this.cam.position.distanceTo(a.root.position)*this.cam.fov<330);if(i>=20)continue;const p=a.by.pelvis;const px=p?p.position.x:0,pz=p?p.position.z:0,s=Math.sin(a.ry),c=Math.cos(a.ry);M.makeTranslation(a.x+px*a.flip*c+pz*s,.022,a.z-px*a.flip*s+pz*c);this.blob.setMatrixAt(i++,M);}this.blob.count=i;this.blob.instanceMatrix.needsUpdate=true;
    // ribbon trail
    const P=this.trP;if(this.trailOn){P.unshift(this.ball.clone());if(P.length>this.trN)P.pop();}else if(P.length)P.pop();const pa=this.trail.geometry.attributes.position,aa=this.trail.geometry.attributes.a,vd=v3(),sd=v3();
    for(let k=0;k<this.trN;k++){const p=P[Math.min(k,P.length-1)]||this.ball,q=P[Math.min(k+1,P.length-1)]||p;vd.subVectors(p,q);sd.subVectors(this.cam.position,p).cross(vd).normalize().multiplyScalar(.034*bs*(1-k/this.trN));pa.setXYZ(k*2,p.x+sd.x,p.y+sd.y,p.z+sd.z);pa.setXYZ(k*2+1,p.x-sd.x,p.y-sd.y,p.z-sd.z);const al=P.length>2?1-k/this.trN:0;aa.setX(k*2,al);aa.setX(k*2+1,al);}pa.needsUpdate=aa.needsUpdate=true;
  }
  /** make the blade meet the ball: pose the batter at the instant of contact, measure what is left between bat and ball, and close it
   *  with his feet first, then his arms, then the angle of the bat */
  connect(a,clip,tc,ball,ry,dx,dz,lift){
    const k={cur:a.cur,prev:a.prev,w:a.w,x:a.x,z:a.z,ry:a.ry},x0=a.x,z0=a.z,i=store.skel.bones.findIndex(b=>b.name==='batbone'),at=s=>v3(0,s,.347),E=v3(),P=v3(),piv=v3(),v=v3(),inv=new THREE.Matrix4();lift.q=new THREE.Quaternion();
    a.cur={n:clip,t:tc,meta:store.meta[clip]};a.prev=null;a.w=1;a.ry=ry;a.lift=lift;
    for(let n=0;n<12;n++){
      a.x=x0+dx;a.z=z0+dz;a.apply();a.root.updateMatrixWorld(true);const M=a.bones[i].matrixWorld.clone().multiply(store.skel.boneInverses[i]);
      const A=at(.30).applyMatrix4(M),B=at(.655).applyMatrix4(M),d=B.clone().sub(A),s=clamp(v.copy(ball).sub(A).dot(d)/d.lengthSq(),0,1);P.copy(A).addScaledVector(d,s);E.copy(ball).sub(P);if(E.length()<.004)break;
      const nx=clamp(dx+E.x,-.75,.75),nz=clamp(dz+E.z,-.95,.55);E.x-=nx-dx;E.z-=nz-dz;dx=nx;dz=nz;
      if(n<4){lift.y=clamp(lift.y+E.y,-.55,.80);}
      else{inv.copy(a.by.batbone.parent.matrixWorld).invert();piv.copy(at(.98).applyMatrix4(M)).applyMatrix4(inv);v.copy(P).add(E).applyMatrix4(inv).sub(piv).normalize();const u=P.applyMatrix4(inv).sub(piv).normalize(),w=v;
        lift.q.premultiply(new THREE.Quaternion().setFromUnitVectors(u,w));const an=2*Math.acos(Math.min(1,Math.abs(lift.q.w)));if(an>1.25)lift.q.slerp(new THREE.Quaternion(),1-1.25/an);}
    }
    Object.assign(a,k);a.apply();return [dx,dz,lift];
  }
  batPoints(a){const i=store.skel.bones.findIndex(b=>b.name==='batbone'),bn=a.bones[i];if(!bn)return null;a.root.updateMatrixWorld(true);const M=bn.matrixWorld.clone().multiply(store.skel.boneInverses[i]);return [v3(0,.20,.3).applyMatrix4(M),v3(0,.62,.3).applyMatrix4(M)];}
  streakTick(){const w=this.swoosh,P=this.swP;if(this.replay){this.streak.visible=false;P.length=0;return;}const on=w&&w.a.cur.n.startsWith('s_')&&w.a.cur.t>.17&&w.a.cur.t<.62;if(on)P.unshift(this.batPoints(w.a));else if(P.length)P.pop();if(P.length>this.swN)P.pop();this.streak.visible=P.length>2;if(!this.streak.visible)return;
    const q=this.streak.geometry.attributes;for(let k=0;k<this.swN;k++){const e=P[Math.min(k,P.length-1)],al=k<P.length-1?(1-k/this.swN)**1.5:0;q.position.setXYZ(k*2,e[0].x,e[0].y,e[0].z);q.position.setXYZ(k*2+1,e[1].x,e[1].y,e[1].z);q.a.setX(k*2,al);q.a.setX(k*2+1,al*.25);}q.position.needsUpdate=q.a.needsUpdate=true;}
  /* ------------ props ------------ */
  fixStumps(){for(const w of this.wk){w.broken=false;w.o.forEach(m=>{m.position.set(...m.home);m.rotation.set(0,0,0);m.vel=null;});}}
  breakStumps(end,vx=0,vz=0,pow=1){const w=this.wk[end<0?0:1];if(w.broken)return;w.broken=true;sound.stumps();w.o.forEach((m,i)=>{const b=i>2,hit=b||Math.random()<.75;if(!hit)return;m.vel={x:vx*.12+rnd(-1,1)*(b?1.6:.5)*pow,y:b?rnd(2,4.2)*pow:rnd(.4,1.4)*pow,z:vz*.14+rnd(-.5,.5),rx:(b?rnd(-14,14):Math.sign(vz||-1)*rnd(2.2,5))*pow,rz:rnd(-3,3)*pow};});}
  stumpsTick(dt){for(const w of this.wk)if(w.broken)for(const m of w.o){const v=m.vel;if(!v)continue;v.y-=9.8*dt;m.position.x+=v.x*dt;m.position.y+=v.y*dt;m.position.z+=v.z*dt;m.rotation.x+=v.rx*dt;m.rotation.z+=v.rz*dt;if(m.position.y<.02){m.position.y=.02;if(Math.abs(v.y)>1){v.y*=-.3;v.x*=.5;v.z*=.5;v.rx*=.4;v.rz*=.4;}else{m.vel=null;if(w.o.indexOf(m)<3)m.rotation.x=Math.PI/2*Math.sign(m.rotation.x||1);}}}}
  burst(p,n,cols,sp=2,up=2,life=.7,g=6){for(let i=0;i<n;i++){if(this.pp.length>=this.pn)this.pp.shift();const a=rnd(6.28),s=rnd(.3,1)*sp;this.pp.push({x:p.x,y:p.y,z:p.z,vx:Math.cos(a)*s,vy:rnd(.3,1)*up,vz:Math.sin(a)*s,l:life*rnd(.6,1.2),m:life,g,r:rnd(6),c:new THREE.Color(S.pick(cols)),sc:g<3?1:.45});}}
  /** a flash and sparks where bat meets ball: bigger and hotter the harder it is hit */
  impact(p,pw){const c=new THREE.Color().setHSL(lerp(.15,.03,pw),1,lerp(.86,.60,pw)),m=this.flash;m.position.copy(p);m.userData={l:.06,m:.06,s:.28+.62*pw};m.material.color.copy(c);m.material.rotation=rnd(6.28);
    this.streak.material.uniforms.c.value.copy(c);this.trail.material.uniforms.c.value.set('#fff4c8').lerp(c,clamp(pw*1.4-.35,0,1));if(pw>.3)this.burst(p,Math.round(6+16*pw),['#fff6c8','#ffd21f',pw>.75?'#ff6a1f':'#ffe9a0'],1.5+3*pw,1.5+2*pw,.3);}
  confetti(n=160,at){const c=at||this.cam.position.clone().add(this.cam.getWorldDirection(v3()).multiplyScalar(9)).setY(6);for(let i=0;i<n;i++)this.burst(v3(c.x+rnd(-7,7),c.y+rnd(-1,4),c.z+rnd(-5,5)),1,[this.M?.uc||'#ff7a1a','#ffffff','#ffc21a','#e2341d'],.8,.4,4.5,1.1);}
  fxTick(dt){{const m=this.flash,u=m.userData;if(u.l>0){u.l-=dt;const k=clamp(u.l/u.m,0,1);m.visible=k>0;m.scale.setScalar(u.s*(1.25-.5*k));m.material.opacity=k;}else m.visible=false;}const M=new THREE.Matrix4(),Q=new THREE.Quaternion(),E=new THREE.Euler();let i=0;this.pp=this.pp.filter(p=>(p.l-=dt)>0);for(const p of this.pp){p.vy-=p.g*dt;if(p.g<3)p.vy=Math.max(p.vy,-1.3);p.x+=p.vx*dt;p.y=Math.max(.02,p.y+p.vy*dt);p.z+=p.vz*dt;E.set(p.r+p.l*5,p.l*7,p.r);Q.setFromEuler(E);const s=p.sc*Math.min(1,p.l/p.m*3);M.compose(v3(p.x,p.y,p.z),Q,v3(s,s,s));this.pm.setMatrixAt(i,M);this.pm.setColorAt(i,p.c);i++;}this.pm.count=i;this.pm.instanceMatrix.needsUpdate=true;if(this.pm.instanceColor)this.pm.instanceColor.needsUpdate=true;}
  /* ------------ replay ------------ */
  record(dt){this.recT+=dt;if(this.recT<(this.t<this.fineT?1/90:1/30))return;this.recT=0;this.rec.push({t:this.t,a:this.actors.map(a=>a.snap()),b:this.ball.toArray(),s:this.wk.map(w=>w.o.map(m=>[m.position.x,m.position.y,m.position.z,m.rotation.x,m.rotation.z]))});if(this.rec.length>520)this.rec.shift();}
  async playReplay(from,to,cams,speed=.45){
    const R=this.rec.filter(f=>f.t>=from&&f.t<=to);if(R.length<8||R[0].a.length!==this.actors.length)return;const keep=this.actors.map(a=>a.snap()),kb=this.ball.clone(),ks=this.wk.map(w=>w.o.map(m=>[m.position.clone(),m.rotation.clone()])),kc=this.cmode;
    this.ui.wipe();this.ui.replay(true);await this.wait(.18);this.presses.length=0;const tr=this.trailOn;this.trailOn=true;
    for(const c of cams){this.trP.length=0;this.replay={R,t:R[0].t,end:R[R.length-1].t,speed};this.setCam('rep',c,true);await this.until(()=>!this.replay||this.took('hit','loft','skip','def'));if(this.replay)break;}
    this.replay=null;this.ui.replay(false);this.ui.wipe();this.actors.forEach((a,i)=>a.restore(keep[i],keep[i],0));this.ball.copy(kb);this.wk.forEach((w,i)=>w.o.forEach((m,j)=>{m.position.copy(ks[i][j][0]);m.rotation.copy(ks[i][j][1]);}));this.trailOn=tr;this.trP.length=0;this.cmode=kc;
  }
  stepReplay(dt){const p=this.replay;p.t+=dt*p.speed;if(p.t>=p.end){this.replay=null;return;}const R=p.R;let i=0;while(i<R.length-2&&R[i+1].t<p.t)i++;const a=R[i],b=R[i+1],u=clamp((p.t-a.t)/(b.t-a.t||1),0,1);this.actors.forEach((x,k)=>x.restore(a.a[k],b.a[k],u));this.ball.set(lerp(a.b[0],b.b[0],u),lerp(a.b[1],b.b[1],u),lerp(a.b[2],b.b[2],u));this.wk.forEach((w,k)=>w.o.forEach((m,j)=>{const s=b.s[k][j];m.position.set(s[0],s[1],s[2]);m.rotation.set(s[3],0,s[4]);}));}
  /* ------------ cameras ------------ */
  setCam(n,o={},cut){if(n==='close'&&o.a&&!this.replay)for(const x of this.actors)if(x!==o.a&&x.root.visible&&hyp(x.x-o.a.x,x.z-o.a.z)<(o.d||2.7)+1.2&&(x===this.sA||x===this.sB||x===this.ump||x===this.ump2||(x.x-o.a.x)*Math.sin(o.a.ry)+(x.z-o.a.z)*Math.cos(o.a.ry)>-.6))x.root.visible=false;this.cmode={n,...o,t0:this.t,cut:cut!==false};}
  camera(real){
    const c=this.cmode,cam=this.cam,p=v3(),l=v3();let f=35,k=9,b=this.ball;const T=this.t-(c.t0||0),narrow=cam.aspect<1?1.75:cam.aspect<1.4?1.2:1,ph=this.ui.isT,tall=cam.aspect<1,pn=ph?(tall?1.42:innerHeight<480?.92:narrow):narrow;   // pn: a little closer on phones
    {const want=ph&&tall&&['bowl','aim','bat','follow'].includes(c.n)?(c.n==='aim'?.17:.11):0;this.vo=c.cut?want:lerp(this.vo||0,want,1-Math.exp(-6*real));const w=innerWidth,h=innerHeight;if(this.vo>.002)cam.setViewOffset(w,h,0,h*this.vo,w,h);else if(cam.view?.enabled)cam.clearViewOffset();}   // upright: lift the play above the buttons
    if(c.n==='menu'){const a=performance.now()*.00005+.9;p.set(Math.sin(a)*42,11+Math.sin(a*2)*3,Math.cos(a)*50);l.set(-Math.sin(a)*8,7,-Math.cos(a)*8);f=48;}
    else if(c.n==='hero'){const a=performance.now()*.0004;const w=cam.aspect>1.1;p.set(c.x+(w?-.2:1.0)+Math.sin(a)*.3,1.5,c.z+(w?4.7:6.2));l.set(c.x+(w?-.35:1.0),w?1.06:.35,c.z);f=w?31:38;}
    else if(c.n==='bowl'||c.n==='aim'){p.set(0,8.1,38);l.set(0,0,c.n==='aim'?-7:-5);f=(c.n==='aim'?15.8:16.8)*pn*[.78,1,1.2][this.set.zoom??1];k=6;}
    else if(c.n==='bat'){p.set((c.hand||1)*.2,5.0,-25.5);l.set(0,0,3.5);f=34*Math.min(pn,1.4)*[.82,1,1.15][this.set.zoom??1];k=6;}
    else if(c.n==='follow'){ // stays on the side it started from, so left is always left; it only slides, climbs and pans
      const s=c.s,zb=b.z*s,y0=s>0?8.1:5.0,z0=s>0?38:25.5,near=c.dz*s>.15;
      const pz=near?clamp(Math.max(zb+31,z0),z0,93):clamp(z0+(zb+(s>0?8.4:-8.4))*.45,s>0?15:12,z0);
      p.set(b.x*(near?.52:.40),y0+clamp(Math.abs(b.x)*.09+Math.max(0,zb)*.15,0,12)+Math.min(b.y,30)*.28,pz*s);l.set(b.x,Math.max(.5,b.y*.84),b.z);
      f=clamp(2*Math.atan(9.5/p.distanceTo(b))*57.3,16,40)*Math.min(narrow,1.45);k=3.4;}
    else if(c.n==='close'){const a=c.a,r=a.ry+(c.off||.35)+T*.06,h=(a.p.ht||1),d=(c.d||2.7)*Math.min(narrow,1.3);const pel=a.by.pelvis.position,s=Math.sin(a.ry),q=Math.cos(a.ry),ax=a.x+pel.x*a.flip*q+pel.z*s,az=a.z-pel.x*a.flip*s+pel.z*q;p.set(ax+Math.sin(r)*d,(c.h||1.55)*h,az+Math.cos(r)*d);l.set(ax,(c.ly||1.42)*h,az);f=32;k=6;}
    else if(c.n==='wide'){const a=.7+T*.05;p.set(Math.sin(a)*54,17,Math.cos(a)*58);l.set(0,3,0);f=52;}
    else if(c.n==='fly'){const u=ease(clamp(T/(c.T||5),0,1));p.set(lerp(-58,-6,u),lerp(34,3.2,u),lerp(-52,-17,u));l.set(lerp(20,0,u),lerp(6,1.2,u),lerp(20,-6,u));f=lerp(58,40,u);}
    else if(c.n==='rep'){if(c.v==='side'){p.set(-(c.hand||1)*5.4,1.45,-7.2);const d=b.distanceTo(v3(0,.9,-8.8));l.lerpVectors(v3(0,.95,-9.3),b,clamp(d/20,0,.14));f=clamp(25+d*.9,25,38);}
      else if(c.v==='snick'){const h=c.hand||1;p.set(c.bx-h*1.15,Math.max(.55,c.by+.22),-6.15);l.set(c.bx,Math.max(.3,c.by),-8.6);f=26;}
      else if(c.v==='keeper'){p.set((c.hand||1)*1.3,1.55,-15.6);l.copy(b).lerp(v3(0,.9,-9.6),.5);f=30;}
      else if(c.v==='low'){p.set((c.hand||1)*2.6,.5,-4.2);l.copy(b).lerp(v3(0,.95,-9),.35);f=44;}
      else if(c.v==='sky'){const e=v3(c.dx||0,0,c.dz||1);p.set(c.x-e.x*7,2.2,c.z-e.z*7);l.copy(b);f=clamp(46-b.distanceTo(p)*.35,14,46);}
      else if(c.v==='man'&&c.a){const a=c.a,m=hyp(a.x,a.z)||1,ox=a.x/m,oz=a.z/m,near=clamp(1-hyp(b.x-a.x,b.z-a.z)/45,0,1);p.set(a.x+ox*4.2-oz*1.5,1.9,a.z+oz*4.2+ox*1.5);l.copy(b).lerp(v3(a.x,1.5,a.z),.35+.35*near);f=38;}
      f*=Math.min(narrow,1.4);k=10;}
    else if(c.n==='hawk'){if(c.s){p.set(.02,1.28,-3.1);l.set(0,.40,-STUMP);f=24*Math.min(narrow,1.4);k=3.2;}else{p.set(.02,2.6,15.5);l.set(0,.35,-7.2);f=13*Math.min(narrow,1.5);k=8;}}
    if(c.cut){this.cp.copy(p);this.look.copy(l);this.cf=f;c.cut=false;}
    const u=1-Math.exp(-k*real);this.cp.lerp(p,c.n==='menu'||c.n==='fly'?1:u);this.look.lerp(l,c.n==='follow'?1-Math.exp(-7*real):c.n==='rep'?1-Math.exp(-11*real):u);this.cf=lerp(this.cf||f,f,u);
    cam.position.copy(this.cp);if(this.shake>0&&c.n!=='hawk'){this.shake-=real;const q=this.shake*.10;cam.position.x+=rnd(-q,q);cam.position.y+=rnd(-q,q);}
    if(Math.abs(cam.fov-this.cf)>.001){cam.fov=this.cf;cam.updateProjectionMatrix();}cam.lookAt(this.look);
    // keep the crisp shadow map near the action
    const tgt=c.n==='bowl'||c.n==='bat'||c.n==='aim'?[0,-2,17]:c.n==='close'||c.n==='hero'?[c.a?c.a.x:c.x,c.a?c.a.z:c.z,7]:c.n==='menu'||c.n==='wide'||c.n==='fly'?[0,0,30]:[this.look.x,this.look.z,18];this.world.shadowBox(tgt[2]);this.world.follow(tgt[0],tgt[1]);
  }
  /* ------------ people ------------ */
  addActor(a){this.actors.push(a);this.scene.add(a.root);return a;}
  clearActors(){for(const a of this.actors)if(a!==this.ump&&a!==this.ump2)a.dispose();else a.root.parent?.remove(a.root);this.actors=[];this.F=null;this.ready=null;}
  batter(idx){const I=this.I,p=I.bt.players[idx],a=this.addActor(new Actor(p,I.bt,{helmet:1,pads:1,gloves:1,bat:1}));a.idx=idx;a.setHand(p.lh);a.hd=p.lh?-1:1;return a;}
  async cast(){ // everyone needed for this innings
    this.clearActors();this.rec=[];const I=this.I;this.F=[];
    for(let i=0;i<11;i++){const p=I.bw.players[i],a=new Actor(p,I.bw,{cap:p.role!=='Bowl',keep:p.role==='Keeper',pads:p.role==='Keeper'});a.idx=i;this.addActor(a);this.F.push(a);if(i%3===2){this.ui.busy((i+1)/14);await this.breathe();}}
    this.kp=this.F.find(a=>a.p.role==='Keeper');this.addActor(this.ump);this.addActor(this.ump2);
    this.sA=this.batter(I.st);this.sB=this.batter(I.ns);this.ready=I.bw;this.ui.busy(null);
  }
  baseline(cut=true){ // reset for the next ball
    if(this.R){this.R.live=false;this.R.want=0;this.R.dead=true;}   // a boundary can end the ball mid-run: nobody keeps running into the next one
    const I=this.I,bow=this.bw=this.F[I.bowler],spin=S.isSpin(bow.p),hand=this.hand=this.sA.hd;this.rootX=hand*.30;this.fixStumps();this.trailOn=false;this.trP.length=0;this.pp=this.pp.filter(p=>p.g<3);
    this.sA.at(this.rootX,S.STANCE_Z,0).play('b_idle',{fade:0});this.sA.t0=0;this.sB.play('b_nonstrike',{fade:0});
    bow.setHand(bow.p.lh);this.runZ=spin?10.05:9.65;this.runD=spin?4.6:14.6;this.placeBowler();
    this.kp.at(-hand*(spin?.12:.55),-STUMP-(spin?1.75:8.9),0).play('f_ready',{fade:0,t:1});
    this.ump.at(0,STUMP+1.9,Math.PI).play('u_idle',{fade:0});this.ump2.at(hand*15,-8.9,-hand*Math.PI/2).play('u_idle',{fade:0});
    this.refield();
    for(const a of this.actors){a.root.visible=true;a.y=0;a.speed=1;a.tick(0);}this.hold=bow;this.ball.copy(bow.hand());this.ts=1;this.power=0;
  }
  placeBowler(){const I=this.I,bow=this.bw,spin=S.isSpin(bow.p),side=this.side=(bow.p.lh?1:-1)*(I.round?-1:1);bow.at(side*(spin?.64:.80),this.runZ+this.runD,Math.PI).play('f_idle',{fade:0});this.sB.at(-side*1.25,8.45,Math.PI);this.ump.at(side*(I.round?.0:.0),STUMP+1.9,Math.PI);}
  /** the restrictions in force for this ball, and the field after they are applied */
  rule(){const M=this.M;return M.mode==='nets'?{n:0,max:5,leg:5,left:0,name:''}:S.powerplay(M.overs,this.I.balls,M.test);}
  fset(){return S.legalise(S.setOf(this.I),this.rule());}
  ballLook(){const M=this.M,k=M&&M.test?(M.time==='night'?['#ff4f93','#8a1f4c']:['#c4201f','#5c0d0c']):['#ffffff','#8a8a80'];this.ballM.material.color.set(k[0]);this.ballM.material.emissive.set(k[1]);}
  refield(){const I=this.I;if(!this.bw)return;const set=S.fieldPos(this.fset(),this.hand),oth=this.F.filter(a=>a!==this.bw&&a!==this.kp);oth.forEach((a,i)=>{const h=set[i];a.pos=h.n;a.at(h.x,h.z).face(0,-9).play(i%2?'f_hips':'f_idle',{fade:0,t:rnd(2)});});}
  goto(a,x,z,sp,then,clip='run'){const sx=a.x,sz=a.z,d=hyp(x-sx,z-sz);if(d<.25){then&&then();return;}const T=d/sp;let t=0;a.face(x,z);a.play(clip,{fade:.12,speed:clamp(sp/6.1,.55,1.4)});const f=dt=>{t+=dt;const u=clamp(t/T,0,1);a.x=lerp(sx,x,u);a.z=lerp(sz,z,u);if(u>=1){then&&then();return false;}};a.job&&this.tasks.delete(a.job);a.job=f;this.tasks.add(f);return T;}
  stop(a){if(a.job){this.tasks.delete(a.job);a.job=null;}}
  /* ------------ aim ------------ */
  theta(){ // chosen direction on screen -> degrees from straight, + = off side
    const v=this.aimV;if(!v||hyp(v.x,v.y)<.3)return null;const s=this.view==='bat'?-1:1;return Math.atan2(-this.hand*v.x*s,-v.y*s)*180/Math.PI;}
  showAim(on){const th=on?this.theta():null;this.aim.visible=th!==null;if(th!==null){const a=th*Math.PI/180;this.aimG.position.set(this.sA.x-this.hand*.3,0,-8.6);this.aimG.rotation.y=-this.hand*a;this.aimG.scale.set(3.4,1,1.7);}}
  get userBats(){return this.M.user===this.I.bt.id&&!this.auto;} get userBowls(){return this.M.user===this.I.bw.id&&!this.auto;}
  /* ============================ one ball ============================ */
  async deliver(){
    const M=this.M,I=this.I,df=DIFF[M.diff],bow=this.F[I.bowler];this.wear();this.baseline();this.reviewed=false;
    const spin=S.isSpin(bow.p),types=S.typesFor(bow.p),str=I.bat[I.st],hand=this.hand,scale=df.scale*(spin?1.0:1);let plan,noball=false;this.presses.length=0;
    this.world.u.excite.value=.10+.25*M.heat;sound.mood(.15+.5*M.heat);this.hold=bow;
    const follow=()=>{if(this.hold)this.ball.copy(this.hold.held());};this.tasks.add(follow);
    this.trail.material.uniforms.c.value.set('#fff4c8');this.streak.material.uniforms.c.value.set('#ffffff');this.view=this.userBats?this.set.cam:'bowl';this.aimV=this.userBats&&this.heldAim?this.heldAim():null;this.ui.phase(this.userBats?'bat':this.userBowls?'bowl':'watch',{types});
    if(this.userBowls){
      this.setCam('aim');const A=this.aimB=this.aimB||{x:-hand*.2,L:6.4,i:0};A.i=Math.min(A.i,types.length-1);this.mk.g.visible=true;this.cueG.visible=false;this.ui.types(types,A.i);
      this.sideM.visible=true;const mv=dt=>{this.sideM.position.set(this.side*(spin?.62:.72),.03,8.0);A.x=clamp(A.x+this.input.x*dt*1.5,-1.25,1.25);A.L=clamp(A.L+(-this.input.y)*dt*5.2,.6,13);this.mk.g.position.set(A.x,0,-STUMP+A.L);this.ui.len(S.lengthName(A.L));};this.tasks.add(mv);
      await this.until(()=>{const k=this.took('hit','side','t0','t1','t2','t3','t4');if(!k)return false;if(k==='side'){I.round=!I.round;this.placeBowler();this.ui.types(types,A.i);sound.ui();return false;}if(k[0]==='t'){A.i=+k[1];this.ui.types(types,A.i);return false;}return true;});this.tasks.delete(mv);this.sideM.visible=false;plan={type:types[A.i],L:A.L,tx:A.x};
    }else{
      this.setCam(this.userBats?this.set.cam:'bowl',{hand},true);
      const sh=dt=>{if(!this.userBats)return;this.showAim(true);const m=(this.view==='bat'?-1:1)*this.move,x0=this.rootX;this.rootX=clamp(x0+m*dt*.95,hand*.30-.50,hand*.30+.50);this.sA.x=this.rootX;
        const n=this.sA.cur.n;if(n==='b_idle'||n==='b_shuffle')this.sA.play(this.rootX!==x0?'b_shuffle':'b_idle',{fade:.12});};this.tasks.add(sh);this.shuf=sh;
      await this.until(()=>this.took('hit','skip'),this.userBats?1.8:.9);plan=S.aiBowl({bowler:bow.p,over:Math.floor(I.balls/6),overs:M.test?1e4:M.overs,hand,diff:df.ai});if(M.free)plan.L=clamp(plan.L,1.8,8);
    }
    // run-up
    const v=spin?4.6:6.5,rt=this.runD/v;let meter=null,m0=0;this.ui.speed(null);
    this.goto(bow,bow.x,this.runZ,v,null,spin?'run':'bowl_run');for(const a of this.F)if(a!==bow&&a!==this.kp)a.play('f_ready',{fade:.35});this.kp.play('k_crouch',{fade:.3});
    const clip=spin?'bowl_spin':'bowl_fast',meta=store.meta[clip],T0=this.t,TR=rt+meta.release;
    if(this.userBowls){this.setCam('bowl',{},true);const mt=()=>{const m=clamp((this.t-T0)/TR,0,1)*1.0;this.ui.meter(m,meter);if(meter===null&&this.took('hit'))meter=m;if(m>=1){return false;}};this.tasks.add(mt);}
    await this.wait(rt);bow.play(clip,{fade:.07});this.ump.play('u_watch');
    const mz=-STUMP+plan.L,pre=[.55,.30,.05][M.diff];
    await this.wait(meta.release-.42);this.sA.play('b_ready',{fade:.12});
    if(this.userBowls){}
    await this.until(()=>bow.cur.t>=meta.release-.004,.6);
    if(this.userBowls){if(meter===null)this.took('hit')&&(meter=1);const e=(meter===null?1:meter)-.86;if(Math.abs(e)>.025){const k=Math.abs(e)-.02;plan.L=clamp(plan.L+e*7*rnd(.7,1.2),.8,13);plan.tx+=S.pick([-1,1])*k*rnd(.8,2.2);}noball=e>.105&&Math.random()<.65;plan.acc=Math.abs(e)<.03;}
    this.nb=noball;this.ui.meter(null);if(this.shuf)this.tasks.delete(this.shuf);
    // release
    const rel=bow.local(meta.rel),D=S.makeDelivery({bowler:bow.p,type:plan.type,tx:plan.tx,L:plan.L,scale,rel:[rel.x,rel.y,rel.z]});this.D=D;this.tasks.delete(follow);this.hold=null;const t0=this.t;this.tRel=t0;this.trailOn=true;
    this.ui.speed(D.kmh);const cue=this.userBats&&M.diff<2;if(this.userBats||this.userBowls){this.mk.g.visible=true;this.mk.g.position.set(plan.tx,0,Math.max(-9.6,D.zb));}this.cueG.visible=cue;this.cueG.position.set(D.bx,0,-8.5);
    let sw=null,res=null,bounced=false;const st=str.set;this.presses.length=0;
    const swing=(kind,th,tp,ai)=>{const lineX=(D.bx-(this.rootX-hand*.30))*-hand,shot=ai||S.chooseShot(kind,th,lineX,D.by,spin),e=tp+S.SWING-D.tBat;
      res=S.playShot({D,shot,theta:th,e,win:this.userBats?df.win*(M.test?.90+.26*st:st>.95?1.12:1):1,bat:this.sA.p,hand,rootX:this.rootX,settled:st,freePower:M.test?S.testLoft(st+(this.userBats?0:.22)):st>.95?1.05:1,nerves:M.test?1.3-.7*st:1,boost:this.userBats?1.13:1,aimed:this.userBats});sw={tp,shot,e};
      if(M.test&&this.userBats&&S.SHOTS[shot].air&&res.hit&&!res.edge&&st<.6&&!I.loftTip){I.loftTip=1;setTimeoutG(this,.9,()=>this.ui.note('Lofts grow with confidence'));}
      const latest=D.tAt(-9.30);if(res.hit&&tp+.07>latest)res={...res,hit:false,edge:null,tag:'Too late'};   // the ball is already past the bat: a miss, not a hit out of thin air
      const a=this.sA,c=S.SHOTS[shot].clip,m=store.meta[c],h=a.p.ht||1;sw.tc=D.tBat;
      // the batter turns his shoulders so the bat finishes along the line the ball takes
      const nat=S.naturalTheta[shot]??0,to=res.hit&&!res.edge?res.th:th??nat,off=shot==='defend'||shot==='backdef'?0:clamp(((to-nat+540)%360)-180,-34,34)*.62,ry=-hand*off*Math.PI/180,cs=Math.cos(ry),sn=Math.sin(ry);
      const sx=m.sweet?m.sweet[0]*a.flip*h:0,sz=m.sweet?m.sweet[2]*h:0,wx=sx*cs+sz*sn,wz=-sx*sn+sz*cs,meet=res.hit&&m.sweet;
      if(meet)sw.tc=clamp(D.tAt(a.z+wz),tp+.07,Math.max(tp+.07,latest));
      const T=res.hit?sw.tc-tp:S.SWING,sp=clamp(S.SWING/T,1.15,2.6),wait=Math.max(0,T-S.SWING/sp),pace=shot==='defend'||shot==='backdef'?1.1:1.2+.25*(res.power||0);let q=0;const p=D.pos(sw.tc),x0=a.x,z0=a.z;let dx=0,dz=0;a.lift=null;
      if(meet){const X=p.x-(a.x+wx),Y=p.y-m.sweet[1]*h,Z=p.z-(a.z+wz);dx=clamp(X,-.55,.55);const az=clamp(Z,-.10,.10);dz=clamp(Z-az,-.9,.4);const lx=clamp(X-dx,-.25,.25);
        [dx,dz,a.lift]=this.connect(a,c,m.contact,p,ry,dx,dz,{n:c,x:lx*cs-az*sn,y:Y<0?clamp(Y,-.32,0):0,z:lx*sn+az*cs});}
      a.play(c,{t:S.LEAD,fade:clamp(T*.6,.07,.12),speed:wait?1e-4:sp});   // pressed early: the bat waits up high, then always comes down at full speed
      sw.x=x0+dx;sw.z=z0+dz;sw.ry=ry;this.power=res.hit?res.power:0;this.fineT=this.t+1;
      this.tasks.add(dt=>{if(a.cur.n!==c)return false;q+=dt;if(q>wait&&a.speed<.01){a.cur.t=S.LEAD+Math.max(0,q-wait-dt)*sp;a.speed=sp;}const e=ease(clamp(q/T,0,1));a.x=x0+dx*e;a.z=z0+dz*e;a.ry=ry*e;if(q>T)a.speed=a.cur.t<.66?pace:1;return q<T+.7;});this.swoosh={a,t:0};};
    let ai=null;if(!this.userBats){const fl=this.F.filter(a=>a!==this.kp&&a!==bow);ai=S.aiBat({D,bat:this.sA.p,hand,rootX:this.rootX,aggr:this.aggr(),settled:st,skill:df.ai,fielders:fl,read:M.lastType===D.type.id&&M.prevType===D.type.id?1:0,...this.testBat()});ai.tp=clamp(D.tBat-S.SWING+ai.e,.05,D.tBat+.1);}
    M.prevType=M.lastType;M.lastType=D.type.id;
    const wantT=D.tBat-S.SWING,stepT=Math.max(.10,D.tBat-.60);let stepped=false;
    await this.until(()=>{const u=this.t-t0,tH=res&&res.hit&&sw.tc;D.pos(tH?Math.min(u,tH):u,this.ball);if(tH&&u>=tH){const a=this.sA;if(a.cur.n.startsWith('s_')){a.cur.t=a.cur.meta.contact;a.prev=null;a.w=1;a.x=sw.x;a.z=sw.z;a.ry=sw.ry;a.apply();this.recT=1;}}   // the frame that shows contact shows it exactly
      if(tH&&!res.rung&&u>=tH-sound.lag()*this.ts){res.rung=true;(sound.bat(res.q,res.edge),this.userBats&&navigator.vibrate?.(res.q>.8?28:14));}
      if(!bounced&&u>=D.tb&&!D.full){bounced=true;sound.thud(.22);this.burst(v3(D.tx,.03,D.zb),7,['#c9ab74','#b18f58'],.7,.9,.45);this.mk.dot.visible=false;}
      if(!stepped&&!sw&&u>=stepT){stepped=true;this.sA.play(D.L<6.6?'b_fwd':'b_bk',{fade:.16});}
      if(this.userBats){this.showAim(!sw);if(cue){const lf=wantT+.015-u;this.mk.cue.scale.setScalar(.62+clamp(lf*3.4,0,2.6));const ok=Math.abs(lf)<.034*df.win;this.mk.cue.material.color.set(ok?'#7dff5a':'#ffffff');this.mk.goal.material.color.set(ok?'#7dff5a':'#ffd21f');if(sw||lf<-.10)this.cueG.visible=false;}
        if(!sw&&u>.06){const k=this.took('hit','loft','def','odd');if(k)swing(k==='def'?'defend':k,this.theta(),u);}}
      else if(ai&&!sw&&u>=ai.tp){if(ai.shot==='leave'){this.sA.play('b_leave',{fade:.1});sw={shot:'leave'};res={hit:false,left:true};}else swing(null,ai.theta,u,ai.shot);}
      return u>=(sw&&sw.tc||D.tBat);});
    this.showAim(false);this.cueG.visible=false;this.mk.g.visible=false;this.mk.dot.visible=true;
    if(this.userBats&&!sw){const k=this.took('hit','loft','def','odd');if(k)swing(k==='def'?'defend':k,this.theta(),this.t-t0);}
    this.ui.phase('live');
    let o={runs:0,D,res,noball};
    if(res&&res.hit)Object.assign(o,await this.inPlay(res,D,sw&&sw.tc));
    else{const m=S.missed({D,shot:sw?sw.shot:'none',hand,rootX:this.rootX,res,test:M.test});if(this.userBats&&res&&!res.left)this.ui.tag({...res,tag:'Missed',miss:true,faint:m.pad?'Hit on the pad':m.beat?'Past the edge?':''});Object.assign(o,await this.goThrough(res,D,t0,sw,m));}
    this.ui.phase('live');this.trailOn=false;return o;
  }
  aggr(){if(this.M.test)return this.aggrTest();const M=this.M,I=this.I,left=M.overs*6-I.balls,o=I.balls/(M.overs*6);let a=(M.overs<=2?.80:M.overs<=5?.64:.42)+.32*o-.035*I.wkts;if(M.cur===1){const rr=(I.target-I.runs)/Math.max(1,left)*6;a=clamp(.18+rr/18,.12,1);}return clamp(a+(DIFF[M.diff].ai-.5)*.06,.1,1);}
  /** ball beat the bat */
  async goThrough(res,D,t0,sw,m){
    const hand=this.hand,bow=this.bw,M=this.M,safe=M.free||o_noball(this);
    const fly=until=>this.until(()=>{const u=this.t-t0;D.pos(u,this.ball);return u>=until;});this.fineT=Math.max(this.fineT,t0+D.tBat+.5);
    if(m.pad){if(m.nick)sound.bat(.1,true);await fly(D.tAt(-8.72));sound.thud(.55);const s=this.ball.clone();let q=0;this.tasks.add(dt=>{q+=dt;this.ball.set(s.x+q*.7*hand,Math.max(.036,s.y-3.5*q*q),s.z+q*1.6*Math.exp(-q));return q<1.6;});
      if(m.appeal&&!safe){await this.appeal();if(await this.decide({kind:'lbw',given:S.umpireLbw(m.track)&&!(m.nick&&Math.random()<.3),track:m.track,nick:m.nick,D,t0,shot:sw?sw.shot:'none'}))return {out:'lbw',tEv:t0+D.tBat,drs:this.reviewed};
      }else await this.wait(.8);return {runs:0,pad:true};}
    if(m.bowled){if(m.chop)sound.bat(.2,true);await fly(D.tStump);this.breakStumps(-1,0,-D.v2,1);this.shake=.35;const s=this.ball.clone();let q=0;this.tasks.add(dt=>{q+=dt;this.ball.set(s.x+q*.6,Math.max(.036,s.y+q*.8-4.9*q*q),s.z-q*4);return q<1.2;});if(M.free||o_noball(this)){this.ui.note('Free hit, not out');await this.wait(1.3);return {runs:0};}await this.wait(.55);return {out:'bowled',tEv:t0+D.tStump};}
    const kp=this.kp,ky=S.clamp(D.pos(D.tKeep).y,.2,2),kx=clamp(D.pos(D.tKeep).x,-1.9,1.9),x0=kp.x;const far=Math.abs(kx-x0);let started=false;
    await this.until(()=>{const u=this.t-t0;D.pos(u,this.ball);if(u<D.tKeep-.25)kp.x=lerp(x0,kx,ease(clamp((u-D.tBat)/(D.tKeep-.25-D.tBat+.001),0,1)));else if(!started){started=true;kp.play('k_take',{fade:.08});}return u>=D.tKeep;});
    sound.thud(.35);this.hold=kp;this.tasks.add(this.holdTask=()=>{if(this.hold)this.ball.copy(this.hold.held());});
    if(m.stumped&&!M.free&&!o_noball(this)){await this.wait(.12);kp.play('k_break',{fade:.05});await this.wait(.1);this.breakStumps(-1,0,2,.8);sound.roar(.7);await this.wait(.8);return {out:'stumped',tEv:this.t-.8};}
    if(m.beat&&!safe&&!m.stumped&&M.mode!=='nets'){await this.wait(.15);await this.appeal();if(await this.decide({kind:'edge',given:Math.random()<.20,nick:false,D,t0}))return {out:'caught',by:kp.idx,behind:true,man:kp,tEv:t0+D.tBat,drs:this.reviewed};return {runs:0,beaten:true};}
    if(m.wide){this.ump.play('u_wide');this.ui.note('Wide');await this.wait(.3);this.say('wide');this.setCam('close',{a:this.ump,d:3.6,off:.15,h:1.6,ly:1.25},true);await this.wait(1.0);return {wide:true,runs:0};}
    if(D.hitsStumps===false&&Math.abs(D.sx)<.32&&D.sy<.95)sound.groan();await this.wait(.65);return {runs:0,beaten:!(res&&res.left)};
  }
  /* ============================ umpires and reviews ============================ */
  async appeal(){sound.roar(.35);this.bw.play('c_appeal',{fade:.15});this.near(5).forEach(a=>{a.face(0,12);a.play('c_appeal',{fade:.2});});this.ui.note('Howzat?');await this.wait(.7);}
  /** The umpire decides, then either side may send it upstairs. q.given: his decision. q.nick: was there really an edge? */
  async decide(q){
    const M=this.M,I=this.I,side=q.given?'bat':'bowl';this.setCam('close',{a:this.ump,d:3.0,off:.2},true);await this.wait(1.0);this.ump.play(q.given?'u_out':'u_idle',{fade:.2});this.ui.note(q.given?'Given out':'Not out');if(q.given)sound.roar(.5);else this.say('notout');await this.wait(.6);
    if(M.mode==='nets')return q.given;const left=I.rev[side],user=side==='bat'?this.userBats:this.userBowls;let ask=false;
    if(left>0&&user){ // ICC: the captain or batter has 15 seconds
      const t=this.t;this.presses.length=0;this.ui.phase('review',{side});this.ui.review({given:q.given,side,left,kind:q.kind});
      const k=await this.until(()=>{this.ui.reviewT(15-(this.t-t));return this.took('review','skip','no');},15);this.ui.review(null);this.ui.phase('live');ask=k==='review';
    }else if(left>0){const ok=this.verdict(q)===q.given,call=q.track&&q.track.call&&!q.nick;await this.wait(.7);ask=Math.random()<(!ok?.74:call?.30:.09)*(left===1?.8:1);}
    if(!ask){await this.wait(.7);return q.given;}
    return this.drs(q,side);}
  /** what the cameras make of it; on umpire's call the decision on the field stands */
  verdict(q){if(q.kind==='edge')return !!q.nick;const t=q.track;return !q.nick&&!t.dead&&(t.call?q.given:true);}
  async drs(q,side){
    const M=this.M,I=this.I,D=q.D,hand=this.hand,tb=q.t0+D.tBat,ui=this.ui,lbw=q.kind==='lbw',t=q.track,T=side==='bat'?I.bt:I.bw;this.reviewed=true;this.say('review');sound.roar(.3);
    ui.drs({team:T,given:q.given,rows:lbw?['Front foot','Edge mic','Pitching','Impact','Wickets']:['Front foot','Edge mic']});await this.wait(1.1);ui.drsRow(0,'Fair ball','g');await this.wait(.5);
    ui.wave({edge:!!q.nick,pad:lbw?D.tAt(-8.72)-D.tBat:null,t0:tb});await this.playReplay(tb-.15,tb+.19,[{v:'snick',hand,bx:D.bx,by:D.by}],.085);ui.wave(null);ui.drsRow(1,q.nick?'Edge found':'No edge',q.nick?'a':'n');await this.wait(.7);
    if(lbw&&!q.nick)await this.hawk(q);
    const out=this.verdict(q),changed=out!==q.given,call=lbw&&!q.nick&&t.call,kept=changed||call;if(!kept)I.rev[side]--;
    this.setCam('close',{a:this.ump,d:3.0,off:.2},true);this.ump.play(out?'u_out':'u_idle',{fade:.15,force:true});ui.drsEnd({out,text:changed?'Decision overturned':call?"Umpire's call. The decision stands":'Decision stands',sub:kept?`${T.name} keep the review`:`${T.name} have ${I.rev[side]} review${I.rev[side]===1?'':'s'} left`});
    this.say(changed?'over':call?'ucall':'stays');(out?I.bw:I.bt).id===M.user?sound.roar(.8):sound.groan();await this.beat(2.6);ui.drs(null);ui.score(this);return out;}
  /** ball tracking: the real path in red, the predicted path in blue, one zone at a time */
  async hawk(q){
    const D=q.D,t=q.track,ui=this.ui,G=new THREE.Group(),seen=this.actors.map(a=>a.root.visible),hb=this.hold,tail=this.trailOn;ui.wipe();await this.wait(.16);this.hold=null;this.trailOn=false;this.trP.length=0;this.actors.forEach(a=>a.root.visible=false);this.ballM.visible=false;this.fixStumps();
    const tube=(a,b,c)=>{const P=[],n=Math.max(6,Math.ceil((b-a)*70));for(let i=0;i<=n;i++){const p=D.pos(a+(b-a)*i/n,{});P.push(v3(p.x,Math.max(.036,p.y),p.z));}const g=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P,false,'centripetal'),n*3,.037,10),m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:c,toneMapped:false,transparent:true,opacity:.92}));m.n=g.index.count;g.setDrawRange(0,0);G.add(m);return m;};
    const A=D.full?null:tube(0,D.tb,'#e2341d'),B=tube(D.full?0:D.tb,t.tp,'#e2341d'),C=tube(t.tp,D.tStump+.012,'#3d8bff');
    const strip=new THREE.Mesh(new THREE.PlaneGeometry(.2286,STUMP*2),new THREE.MeshBasicMaterial({color:'#4f8dff',transparent:true,opacity:.34,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-16,polygonOffsetUnits:-16}));strip.rotation.x=-Math.PI/2;strip.position.y=.024;strip.renderOrder=3;G.add(strip);
    const COL={g:'#49e05c',a:'#ffc21a',r:'#ff4a33'},dot=(x,y,z,c)=>{const m=new THREE.Mesh(new THREE.SphereGeometry(.052,20,14),new THREE.MeshBasicMaterial({color:COL[c],toneMapped:false}));m.position.set(x,y,z);G.add(m);};
    this.scene.add(G);const draw=(m,s)=>{let u=0;this.tasks.add(dt=>{u=Math.min(1,u+dt/s);m.geometry.setDrawRange(0,Math.floor(m.n*u/3)*3);return u<1;});return this.wait(s);};
    try{
      this.setCam('hawk',{s:0},true);await this.wait(.3);if(A)await draw(A,.75);
      const P={full:['Full toss','g'],line:['In line','g'],off:['Outside off','g'],leg:['Outside leg','r']}[t.pitch];if(!D.full)dot(D.tx,.04,D.zb,P[1]);ui.drsRow(2,...P);await this.wait(.55);
      this.setCam('hawk',{s:1},false);await draw(B,.55);const noShot=q.shot==='leave'||q.shot==='none',J={line:['In line','g'],call:["Umpire's call",'a'],off:noShot?['Outside off, no shot','g']:['Outside off','r'],leg:['Outside leg','r']}[t.impact];dot(t.ix,t.iy,-8.72,J[1]);await this.wait(.35);ui.drsRow(3,...J);await this.wait(.75);
      await draw(C,.5);const W={hit:['Hitting','g'],call:["Umpire's call",'a'],miss:['Missing','r']}[t.wicket];dot(t.sx,Math.max(.036,t.sy),-STUMP,W[1]);await this.wait(.45);ui.drsRow(4,...W);await this.wait(1.3);
    }finally{this.scene.remove(G);G.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});this.actors.forEach((a,i)=>a.root.visible=seen[i]);this.hold=hb;this.trailOn=tail;this.ballM.visible=true;}
  }
  near(n){return this.F.filter(a=>a!==this.bw).sort((a,b)=>hyp(a.x,a.z+9)-hyp(b.x,b.z+9)).slice(0,n);}
  /** ball hit: field it, run, throw */
  async inPlay(res,D,tHit=D.tBat){
    const M=this.M,I=this.I,sA=this.sA,sB=this.sB,hand=this.hand,p0=D.pos(tHit);if(!res.rung)(sound.bat(res.q,res.edge),this.userBats&&navigator.vibrate?.(res.q>.8?28:14));this.ball.set(p0.x,p0.y,p0.z);
    const pw=res.power||0,soft=res.edge||pw<.3;if(!soft&&res.q>.6)this.shake=.10+.16*pw;
    const F=S.flight([p0.x,Math.max(.05,p0.y),p0.z],res.vel),men=this.F.map(a=>({x:a.x,z:a.z,skill:a.p.fld,keeper:a===this.kp,a})),easy=this.userBats?[.80,.94,1.03][M.diff]:[1.05,1,.97][M.diff];
    men.forEach(m=>{if(m.a===this.bw){m.skill-=22;m.slow=true;}});const pl=S.planField(F,men,{diff:easy}),t0=Math.max(this.t-.05,Math.min(this.t,this.tRel+tHit)),tEv=t0;let u=0;   // the hit starts at the exact instant the bat met the ball, not a frame later
    const thin=res.edge&&pl.caught&&men[pl.k].a===this.kp&&!M.free&&!this.nb;   // a feather behind: nobody is told until the umpire speaks
    if(!thin)this.impact(this.ball,res.edge?.12:pw);this.ui.tag(thin?{...res,edge:null,miss:true,faint:'Past the edge?'}:res,!this.userBats&&!thin);if(thin&&!this.userBats)this.ui.tag(null);this.fineT=Math.max(this.fineT,this.t+.5);
    const vel=res.vel,sp=hyp(vel[0],vel[2])||1,dx=vel[0]/sp,dz=vel[2]/sp;
    const fol=()=>this.setCam('follow',{s:this.view==='bat'?-1:1,dz},false);const seat=this.cmode;
    setTimeoutG(this,res.edge?.07:soft?.14:.27,()=>{if(this.cmode===seat)fol();});   // hold the batting view, no zoom, until the stroke is finished, then go with the ball
    if(res.q>.75&&!res.edge)this.world.u.excite.value=Math.max(this.world.u.excite.value,.35);if(res.up>20){sound.mood(.75);}
    /* runners */
    const R={live:false,p:0,n:0,want:0,e:1,T:S.RUN_T};this.R=R;const ends=[[sA,-1],[sB,1]],from=[[sA.x,sA.z],[sB.x,sB.z]];
    const go=()=>{if(R.dv&&this.t<R.up){R.want++;return;}R.dv=R.wd=null;R.live=true;R.p=0;ends.forEach(([a,e],i)=>{if(a.cur.n.startsWith('s_')){a.settle('b_run',.24);a.speed=1.05;}else a.play('b_run',{fade:.16,speed:1.05});from[i]=[a.x,a.z];});};
    /* a dive: the bat reaches the crease well before the body, but he is on the ground for a while afterwards */
    const dive=()=>{const a=(ends.find(([q,e])=>-e===(R.tend??-1))||ends[0])[0];R.dv=a;R.d0=this.t;R.zs=Math.abs(a.z)*(a.z*(R.tend??-1)<0?-1:1);R.ze=clamp(R.zs+2.35,7.45,7.95);R.up=this.t+1.7;a.play('b_dive',{fade:.12});setTimeoutG(this,.28,()=>{sound.thud(.35);this.burst(v3(a.x,.05,a.z),16,['#d9bd86','#b89a62'],1.6,1.3,.6);});this.tasks.add(()=>{if(a.cur.n!=='b_dive')return false;if(a.done){a.play('b_nonstrike',{fade:.25});return false;}});};
    const lane=a=>a===sB&&R.lane!==undefined&&Math.abs(R.lane)>1.35&&R.n<1?R.lane:(a===sA?hand:-hand)*1.35;
    const run=dt=>{if(!R.live){if(R.want>0&&!R.dead){R.want--;go();}return;}R.p+=dt/(R.T*(R.n?1.0:1.05)*(R.back?.8:1));const k=clamp(R.p,0,1);ends.forEach(([a,e],i)=>{a.x=lerp(from[i][0],lane(a),clamp(k*5,0,1));a.z=R.dv===a?-e*lerp(R.zs,R.ze,1-(1-clamp((this.t-R.d0)/((R.ze-R.zs)/3.5),0,1))**2):lerp(from[i][1],-e*HOME,k);const w=Math.atan2(lane(a)-a.x+.0001,-e);a.ry+=(((w-a.ry+Math.PI*3)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI)*(1-Math.exp(-dt*15));});
      if(R.wd&&!R.dv&&!R.back&&R.p>=.80)dive();
      if(R.p>=1){R.live=false;if(!R.back)R.n++;R.back=false;ends.forEach(q=>q[1]*=-1);if(R.want>0&&!R.dead){R.want--;go();}else ends.forEach(([a])=>{if(a!==R.dv)a.play('b_nonstrike',{fade:.2});});}};
    /* metres his bat is short of the crease: where you see it is what the umpire gives */
    const gap=end=>{const a=ends.find(([q,e])=>-e===end)[0],dv=R.dv===a,z=a.z*end;return 8.84-z-(dv?lerp(.75,1.95,clamp((this.t-R.d0)/.3,0,1)):.75);};
    this.tasks.add(run);
    const user=this.userBats,cpu=pl.caught||pl.rope?0:S.safeRuns(pl,.42-.25*this.aggr()*Math.random());if(!user)this.tasks.add(()=>{if(this.t-t0>.28){R.want+=cpu;return false;}});
    if(pl.rope&&!user)this.tasks.add(()=>{if(this.t-t0>.35&&!pl.rope.six){R.want=Math.min(1,Math.floor(pl.rope.t/2.6));return false;}return this.t-t0<.4;});
    this.ui.phase(user?'run':'live');
    const ctl=()=>{if(!user||R.dead)return;for(const k of this.presses.splice(0)){if(k==='run'){R.want=Math.min(R.want+1,R.live?2:1);sound.ui();}if(k==='dive'&&R.live&&!R.back&&R.p>.25&&R.p<.94)R.wd=true;if(k==='back'&&R.live&&!R.dv&&R.p<.42&&!R.back){ends.forEach(q=>q[1]*=-1);from[0]=[sA.x,sA.z];from[1]=[sB.x,sB.z];R.T=S.RUN_T;const done=R.p;R.p=1-done;R.back=true;R.want=0;ends.forEach(([a,e],i)=>{const tz=-e*HOME;from[i]=[a.x,(a.z-tz*R.p)/(1-R.p)];});}}};this.tasks.add(ctl);
    /* fielders */
    for(const m of pl.misses||[]){const a=men[m.k].a;if(a===this.kp||a===this.bw)continue;const d=hyp(m.x-a.x,m.z-a.z),ux=(m.x-a.x)/d,uz=(m.z-a.z)/d,go=Math.max(0,d-1.85),leap=d<3||Math.random()<.3;   // he gets close, and the ball goes past his reach
      const fin=()=>{if(!leap){a.face(this.ball.x,this.ball.z);a.play('f_idle',{fade:.2});return;}a.face(0,-9);const s=Math.sin(a.ry),c=Math.cos(a.ry);a.play(ux*c-uz*s>0?'f_dive_l':'f_dive_r',{fade:.08});};
      if(go>.3)setTimeoutG(this,.22,()=>this.goto(a,a.x+ux*go,a.z+uz*go,Math.max(2,go/Math.max(.25,m.t-.5)),fin));else setTimeoutG(this,Math.max(0,m.t-.3),fin);}
    /* the umpire and the batter at the other end get out of the way of anything hit at them */
    for(const a of[this.ump,this.ump2,sB]){const q={},T=pl.rope?pl.rope.t:pl.t;let m=9,tm=0,px=0;for(let t=.08;t<T;t+=1/90){F.at(t,q);if(q.y>2)continue;const d=hyp(q.x-a.x,q.z-a.z);if(d<m){m=d;tm=t;px=q.x;}}
      if(m<.85){const sd=a===sB?-hand:a.x===px?(Math.random()<.5?-1:1):Math.sign(a.x-px)||1,far=a===sB?px+sd*.95:px+sd*1.0;if(a===sB&&Math.sign(far-a.x)!==sd&&Math.abs(a.x-px)>.85)continue;const x0=a.x,s0=clamp(tm-.42,.03,9),dur=Math.max(.14,Math.min(.34,tm-s0));if(a===sB)R.lane=far;
        this.tasks.add(()=>{const w=this.t-t0-s0;if(w<0)return;if(a===sB&&R.live)return false;const k=clamp(w/dur,0,1);a.x=lerp(x0,far,k*k*(3-2*k));a.y=.10*Math.sin(Math.PI*k);if(k>=1){a.y=0;return false;}});}}
    if(!pl.rope&&!pl.caught)setTimeoutG(this,Math.max(.55,Math.min(1.1,pl.t*.6)),()=>{const u=this.ump,sd=(pl.x>0?-1:1);if(pl.t>.5&&Math.abs(u.x)<2.4)this.goto(u,sd*3.3,STUMP+1.5,3.6,()=>{u.face(0,STUMP);u.play('u_watch',{fade:.2});});});
    const mark=pl.rope?{x:pl.rope.x*.985,z:pl.rope.z*.985,t:pl.rope.t}:pl;
    men.map((m,k)=>({m,k,d:hyp(m.x-mark.x,m.z-mark.z)})).filter(q=>q.k!==pl.k&&q.m.a!==this.kp&&q.m.a!==this.bw&&!(pl.misses||[]).some(z=>z.k===q.k)).sort((a,b)=>a.d-b.d).slice(0,pl.rope?2:1).forEach((q,i)=>{const far=clamp((q.d-(pl.rope?1:5))/q.d,0,1);if(q.d>4)setTimeoutG(this,.3+i*.2,()=>{const a=q.m.a;this.goto(a,lerp(a.x,mark.x,far),lerp(a.z,mark.z,far),Math.min(6.9,q.d*far/Math.max(.6,mark.t-.2)+1),()=>a.play('f_idle',{fade:.25}));});});
    if(pl.k===undefined||men[pl.k].a!==this.kp)setTimeoutG(this,.25,()=>{const s=S.isSpin(this.bw.p);this.goto(this.kp,0,-STUMP-.62,5,()=>{this.kp.face(this.ball.x,this.ball.z);this.kp.play('f_ready',{fade:.2});});});
    const bowEnd=()=>{if(pl.k===undefined||men[pl.k].a!==this.bw)this.goto(this.bw,.0,STUMP+.62,4.6,()=>{this.bw.face(this.ball.x,this.ball.z);this.bw.play('f_ready',{fade:.2});});};
    setTimeoutG(this,Math.max(.1,store.meta[this.bw.cur.n]?.T-this.bw.cur.t||.1),()=>{if(this.bw.cur.n.startsWith('bowl_'))this.bw.settle('f_idle',.2);bowEnd();});
    let bounces=0,lastY=9,roped=false;
    const flyB=()=>{u=this.t-t0;F.at(u,this.ball);if(this.ball.y<.05&&lastY>=.05&&u>.05&&u<5){if(bounces++<4&&this.ball.distanceTo(this.cam.position)<60)sound.thud(.10);if(bounces===1)this.burst(this.ball,5,['#8fae5a','#c9ab74'],.8,1,.4);}lastY=this.ball.y;};
    if(pl.rope){const six=pl.rope.six;
      await this.until(()=>{flyB();if(!roped&&u>pl.rope.t-(six?.9:.35)){roped=true;this.ui.phase('live');sound.roar(six?1.15:.85);this.world.u.excite.value=six?1:.8;}return u>=pl.rope.t+(six?1.25:.35);});R.dead=true;
      this.ui.phase('live');return {runs:six?6:4,six,four:!six,tEv,F,dir:{x:p0.x,z:p0.z,dx,dz},land:F.first,th:res.th,edge:res.edge};}
    /* the interception */
    {const n=hyp(pl.x,pl.z+STUMP),q=hyp(pl.x,pl.z-STUMP);R.tend=n<q||Math.abs(n-q)<12&&Math.random()<.5?-1:1;}   // the end he will throw to, so the right man dives
    const f=men[pl.k],a=f.a,hard=pl.air&&pl.catchP!==undefined;let clip=pl.dive?'dive':hard?(pl.y>1.3?'f_catch_high':'f_catch_low'):a===this.kp?'k_take':'f_pickup';
    this.stop(a);let ry=Math.atan2(p0.x-pl.x,p0.z-pl.z);if(clip==='dive'){ry=Math.atan2(0-f.x,-9-f.z);const s=Math.sin(ry),c=Math.cos(ry),side=(pl.x-f.x)*c-(pl.z-f.z)*s;clip=side>0?'f_dive_l':'f_dive_r';}
    const cm=store.meta[clip],h=cm.hands||[0,1,.4],ht=a.p.ht||1,s=Math.sin(ry),c=Math.cos(ry),hx=h[0]*a.flip*ht,hz=h[2]*ht,tx=pl.x-(hx*c+hz*s),tz=pl.z-(-hx*s+hz*c),x0=a.x,z0=a.z,dist=hyp(tx-x0,tz-z0),tc=Math.max(.02,pl.t-cm.contact),re=Math.min(.22,tc*.4);let st=0;
    const chase=()=>{const w=this.t-t0;if(w<re)return;const k=clamp((w-re)/Math.max(.01,tc-re),0,1);if(st===0&&w<tc){st=1;if(dist>1.1){a.face(tx,tz);a.play('run',{fade:.12,speed:clamp(dist/(tc-re)/6,.45,1.5)});}}a.x=lerp(x0,tx,k);a.z=lerp(z0,tz,k);if(w>=tc){a.ry=ry;a.play(clip,{fade:Math.min(.1,Math.max(.03,pl.t-w)),t:clamp(cm.contact-(pl.t-w),0,cm.contact)});return false;}};this.tasks.add(chase);
    if(hard&&pl.t>1.15&&this.userBowls&&!M.free){ // timed catch for the player in the field
      const tT=pl.t-.02;let done=false;this.presses.length=0;
      this.tasks.add(()=>{const w=this.t-t0,r=(tT-w)/.95;if(w>tT+.12||done){this.ui.ring(null);return false;}if(r<1.6){this.ui.ring(r,pl);if(this.took('hit')){done=true;const er=Math.abs(tT-w);pl.caught=Math.random()<(er<.07?.985:er<.15?.82:.30);this.ui.note(er<.07?'Safe hands':er<.15?'Juggled':'Mistimed');this.ui.ring(null);return false;}}});}
    await this.until(()=>{flyB();return u>=pl.t;});
    const grab=()=>{this.hold=a;this.holdTask&&this.tasks.delete(this.holdTask);this.tasks.add(this.holdTask=()=>{if(this.hold)this.ball.copy(this.hold.held());});};
    if(hard){
      if(pl.caught&&!M.free&&!this.nb){grab();sound.thud(.4);R.dead=true;R.want=0;sound.roar(1);this.world.u.excite.value=.85;await this.wait(pl.dive?.9:.55);if(thin&&M.mode!=='nets'){await this.appeal();if(!await this.decide({kind:'edge',given:Math.random()<.86,nick:true,D,t0:this.tRel}))return {runs:0,beaten:true,res:{...res,edge:null}};}return {drs:this.reviewed,out:'caught',by:a.idx,behind:a===this.kp,tEv,F,man:a,runs:0,th:res.th,dir:{x:p0.x,z:p0.z,dx,dz}};}
      if(!pl.caught){sound.groan();this.say('drop',{f:sur(a.p)});this.ui.note('Dropped!');I.drops=(I.drops||0)+1;const b0=this.ball.clone();let q=0;await this.until(()=>{q=this.t-t0-pl.t;this.ball.set(b0.x+dx*q*.9,Math.max(.036,b0.y+1.2*q-4.9*q*q),b0.z+dz*q*.9);return q>.95;});a.face(this.ball.x,this.ball.z);a.at(this.ball.x-Math.sin(a.ry)*.5,this.ball.z-Math.cos(a.ry)*.5);a.play('f_pickup',{fade:.15});if(!user)R.want=Math.max(R.want,R.n+R.want+(R.live?1:0)<1?1:0);await this.wait(.2);}
      grab();
    }else if(pl.fumble){sound.thud(.3);sound.mood(.6);this.ui.note('Fumbled!');const b0=this.ball.clone(),vx=dx*rnd(1.6,2.6)+dz*rnd(-1.8,1.8),vz=dz*rnd(1.6,2.6)-dx*rnd(-1.8,1.8),TF=pl.dive?1.35:.85;let q=0;
      if(!user&&!R.live&&R.n<2)R.want=Math.max(R.want,1);
      await this.until(()=>{q=this.t-t0-pl.t;const e=(1-Math.exp(-2.2*q))/2.2;this.ball.set(b0.x+vx*e,Math.max(.036,b0.y*Math.exp(-4*q)+.5*q-2.4*q*q),b0.z+vz*e);return q>TF*.35;});
      if(pl.dive){await this.until(()=>{q=this.t-t0-pl.t;const e=(1-Math.exp(-2.2*q))/2.2;this.ball.set(b0.x+vx*e,.036,b0.z+vz*e);return q>.9;});a.settle('f_idle',.12);}
      const e9=(1-Math.exp(-2.2*(TF+.35)))/2.2,ex=b0.x+vx*e9,ez=b0.z+vz*e9,x1=a.x,z1=a.z,dd=hyp(ex-x1,ez-z1)||1,kk=Math.max(0,1-.5/dd),T0=this.t,T1=Math.max(.3,t0+pl.t+TF+.35-this.t);a.face(ex,ez);if(dd>1)a.play('run',{fade:.1,speed:clamp(dd/T1/6,.5,1.3)});let bent=false;
      await this.until(()=>{q=this.t-t0-pl.t;const e=(1-Math.exp(-2.2*Math.min(q,TF+.35)))/2.2,k=clamp((this.t-T0)/T1,0,1);this.ball.set(b0.x+vx*e,.036,b0.z+vz*e);a.x=lerp(x1,x1+(ex-x1)*kk,k);a.z=lerp(z1,z1+(ez-z1)*kk,k);if(!bent&&this.t-T0>T1-.3){bent=true;a.play('f_pickup',{fade:.1,t:Math.max(0,(store.meta.f_pickup.contact||.3)-.3)});}return k>=1;});pl.dive=false;grab();
    }else{grab();sound.thud(.16);if(pl.dive){this.say('dive',{f:sur(a.p)});sound.roar(.35);this.burst(this.ball,8,['#8fae5a','#c9ab74'],1.2,1.2,.5);}}
    /* the return */
    await this.wait(pl.dive?1.0:.30);if(pl.dive&&a.cur.n.startsWith('f_dive'))a.settle('f_idle',.15);
    const near=hyp(a.x,a.z+STUMP)<3?-1:hyp(a.x,a.z-STUMP)<3?1:0,dN=hyp(a.x,a.z+STUMP),dP=hyp(a.x,a.z-STUMP),danger=R.live&&R.p<.93;const end=R.tend,rec=end<0?this.kp:this.bw;if(!user&&danger&&Math.random()<.8)R.wd=true;
    if(rec!==a){a.face(0,end*STUMP);a.play('f_throw',{fade:.08,speed:danger?1.15:1});await this.wait(.40);this.hold=null;const b0=a.hand().clone(),tgt=v3(0,.95,end*(STUMP+.25)),d=b0.distanceTo(tgt),TT=d/(24+a.p.fld*.07)*(danger?1:1.25);let took=false;const tT=this.t;this.stop(rec);if(hyp(rec.x,rec.z-end*(STUMP+.62))>.6)this.goto(rec,0,end*(STUMP+.62),6,()=>{rec.face(a.x,a.z);rec.play('f_ready',{fade:.1});});
      await this.until(()=>{const k=clamp((this.t-tT)/TT,0,1);this.ball.lerpVectors(b0,tgt,k);this.ball.y+=Math.sin(Math.PI*k)*d*.045*(danger?.8:1.2);if(k>.7&&!took){took=true;rec.face(a.x,a.z);}return k>=1;});}
    else if(!near&&danger){this.goto(a,0,end*(STUMP+.5),6.2,null);await this.until(()=>hyp(a.x,a.z-end*STUMP)<.9,3);}
    this.stop(rec);this.hold=rec;R.want=0;
    if(R.live&&R.p<.985){ // wicket broken with someone short?
      rec.play('k_break',{fade:.05});await this.wait(.09);const short=R.live&&gap(end)>0;this.breakStumps(end,0,-end*2,.9);
      if(short&&!R.back){const who=ends.find(([q,e])=>-e===end)[0];R.dead=true;const tt=this.t;sound.roar(.9);this.world.u.excite.value=.8;await this.wait(.9);this.tasks.delete(run);ends.forEach(([q])=>{if(q!==R.dv)q.play('b_nonstrike',{fade:.2});});return {out:'run out',runs:R.n,who:who===sA?'st':'ns',by:a.idx,tEv:tt-1.6,runout:true,end,th:res.th,crossed:R.p>.5};}
      R.dead=true;sound.groan();await this.until(()=>!R.live,3);
    }else{if(rec!==a)rec.play('k_take',{fade:.1,t:.22});R.dead=true;await this.until(()=>!R.live,3);}
    R.dead=true;this.ui.phase('live');if(R.dv)await this.wait(clamp(R.up+.35-this.t,0,2));await this.wait(R.n?.35:.45);this.tasks.delete(run);this.tasks.delete(ctl);return {runs:R.n,th:res.th,edge:res.edge,dive:pl.dive,man:a,close:R.n&&danger};
  }
  say(k,d={}){const I=this.I,t=d.text||line(k,{b:sur(I.bt.players[I.st]),w:sur(I.bw.players[Math.max(0,I.bowler)]),...d});this.ui.caption(t);sound.say(t,['six','four','bowled','caught','behind','lbw','runout','stumped','win','fifty','hundred','noball'].includes(k));return t;}
}
const o_noball=g=>g.nb;
function setTimeoutG(g,s,f){const e=g.t+s,k=g.token;g.tasks.add(()=>{if(g.token!==k)return false;if(g.t>=e){f();return false;}});}
export const sur=p=>p.n.split(' ').slice(1).join(' ');
export {Abort,setTimeoutG};
