// Boot, input and the frame loop.
import { Match, db } from './match.js';
import { UI } from './ui.js';
import { sound } from './audio.js';
import { team } from './data.js';
const $=s=>document.querySelector(s);
if(!document.createElement('canvas').getContext('webgl2')){$('#loadmsg').textContent='This browser has 3D graphics switched off. Try Chrome or Safari.';$('#load .bar').hidden=true;throw new Error('no webgl2');}
const ui=new UI(), g=new Match($('#c'),ui);ui.g=g;window.MK=g;
Object.assign(g.set,db.get('set',{}));if(g.set.zoom===undefined)g.set.zoom=1;if(!db.get('pic2',0)){g.set.quality=2;db.set('pic2',1);}   // an older version could quietly lower the picture quality
if(ui.isT&&!db.get('pic3',0)){g.set.quality=1;db.set('pic3',1);}   // phones start on the lighter picture setting
for(const k of['sound','voice','music','replays','full'])if(g.set[k]===undefined)g.set[k]=true;
/* loading with real byte progress */
import { ground } from './grounds.js';
const first=ground(ui.cfg.ground).id,files={'players.json':7358870,['g_'+first+'.json']:2000000},got={};
// models are glTF documents kept as JSON; rebuild the binary container the loader expects
const toGLB=t=>{const o=JSON.parse(t),s=atob(o.buffer),b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);let j=new TextEncoder().encode(JSON.stringify(o.gltf));const jl=Math.ceil(j.length/4)*4,bl=Math.ceil(b.length/4)*4,r=new Uint8Array(28+jl+bl).fill(32,20,20+jl),v=new DataView(r.buffer);v.setUint32(0,0x46546C67,true);v.setUint32(4,2,true);v.setUint32(8,r.length,true);v.setUint32(12,jl,true);v.setUint32(16,0x4E4F534A,true);r.set(j,20);v.setUint32(20+jl,bl,true);v.setUint32(24+jl,0x004E4942,true);r.set(b,28+jl);return r.buffer;};
const progress=async(u,plain)=>{const r=await fetch(u),out=t=>plain?JSON.parse(t):toGLB(t);if(!r.ok)throw new Error(u+' '+r.status);if(!r.body)return out(await r.text());const rd=r.body.getReader(),ch=[];let n=0;for(;;){const {done,value}=await rd.read();if(done)break;ch.push(value);n+=value.length;got[u]=n;const a=Object.values(got).reduce((x,y)=>x+y,0)/Object.values(files).reduce((x,y)=>x+y,0);$('#loadbar').style.width=Math.min(94,a*94)+'%';$('#loadmsg').textContent=a<.35?'Rolling the pitch':a<.7?'Filling the stands':'Padding up';}const o=new Uint8Array(n);let k=0;for(const c of ch){o.set(c,k);k+=c.length;}return out(new TextDecoder().decode(o));};
const app=g.app={
  home(){g.paused=false;g.sim=false;sound.mood(.1);g.world.board({});g.world.u.wave.value=0;g.world.setTime(ui.cfg.time);app.seeGround(ui.cfg.ground);g.hero(ui.cfg.user);ui.menu();},
  seeGround(id){g.world.setGround(id).catch(e=>console.error(e));},
  heroTeam(id){g.world.setTime(ui.cfg.time);g.hero(id);},
  pause(){if(!g.M||ui.hud.hidden||$('#screen').children.length)return;g.paused=true;ui.pause();},
  unpause(){$('#screen').innerHTML='';g.paused=false;last=performance.now();},
  jump(){g.token++;for(const w of g.waiters.splice(0));g.tasks.clear();g.replay=null;g.ts=1;ui.clear();ui.replay(false);(async()=>{const M=g.M,tk=g.token;try{ui.show('hud');await g.fastForward();g.save();while(true){await g.playInnings();if(M.cur===1)break;await g.breakTime();}await g.finish();}catch(e){if(e.constructor.name!=='Abort')console.error(e);}})();},
  quit(){g.paused=false;g.abort();ui.show('menu');app.home();sound.startMusic();},
  toggleCam(){g.set.cam=g.set.cam==='bat'?'bowl':'bat';app.applySettings();if(g.M&&(g.cmode.n==='bat'||g.cmode.n==='bowl')&&g.userBats&&ui.ph==='bat'){if(g.view!==g.set.cam&&g.aimV)g.aimV={x:-g.aimV.x,y:-g.aimV.y};g.view=g.set.cam;g.setCam(g.set.cam,{hand:g.hand},true);}},
  applySettings(){const {sound:s,voice,music,cam,zoom,replays,quality,full}=g.set;db.set('set',{sound:s,voice,music,cam,zoom,replays,quality,full});sound.set('on',s);sound.set('voice',voice);sound.set('music',music);if(music&&!g.M)sound.startMusic();g.resize();},
  challenge(c){const u=ui.cfg.user,o=c.opp===u?'IND':c.opp;g.begin({mode:'chal',chal:c,user:u,first:c.chase?u:o,second:c.chase?o:u,diff:ui.cfg.diff,time:c.time,ground:c.ground,overs:20});},
  nets(){const u=ui.cfg.user,o=ui.cfg.opp===u?'AUS':ui.cfg.opp;g.begin({mode:'nets',user:u,first:u,second:o,diff:ui.cfg.diff,time:ui.cfg.time,ground:ui.cfg.ground,overs:999});} };
/* keyboard. Arrows choose the shot direction; A and D move the batter. The two never touch each other. */
const held=new Set(),wasd=new Set(),vec=(w)=>{const h=k=>held.has(k)||(w&&wasd.has(k));return {x:(h('R')?1:0)-(h('L')?1:0),y:(h('U')?1:0)-(h('D')?1:0)};};
let aimT=0;const dir=down=>{const bowl=ui.ph==='bowl',v=vec(bowl);g.input.x=v.x;g.input.y=v.y;g.move=ui.ph==='bat'?(wasd.has('R')?1:0)-(wasd.has('L')?1:0):0;
  if(ui.ph!=='bat')return;clearTimeout(aimT);const a=vec();if(!a.x&&!a.y)return;       // letting go keeps the direction you chose
  if(down)g.aimV=a;else aimT=setTimeout(()=>{const n=vec();if((n.x||n.y)&&ui.ph==='bat')g.aimV=n;},130);};
g.heldAim=()=>{const v=vec();return v.x||v.y?v:null;};
const ARR={ArrowLeft:'L',ArrowRight:'R',ArrowUp:'U',ArrowDown:'D'},WAS={KeyA:'L',KeyD:'R',KeyW:'U',KeyS:'D'},K={Space:'hit',KeyJ:'hit',ShiftLeft:'loft',ShiftRight:'loft',KeyK:'loft',KeyE:'odd',KeyF:'def',KeyL:'def',KeyR:'run',KeyC:'back',Enter:'skip',Digit1:'t0',Digit2:'t1',Digit3:'t2',Digit4:'t3',Digit5:'t4'};
addEventListener('keydown',e=>{sound.start();const live=!ui.hud.hidden&&!g.paused&&!$('#screen').children.length;if(document.querySelector('.fe')){if(['Escape','KeyP','KeyF','Enter'].includes(e.code)){e.preventDefault();ui.closeField();}return;}if(e.code==='KeyP'||e.code==='Escape'){if(g.paused&&g.M&&!ui.hud.hidden)app.unpause();else app.pause();return;}if(!live)return;
  if(ARR[e.code]){e.preventDefault();if(!e.repeat){held.add(ARR[e.code]);dir(true);}return;}
  if(WAS[e.code]){e.preventDefault();if(e.repeat)return;if(ui.ph==='bat'&&(e.code==='KeyW'||e.code==='KeyS')){g.press(e.code==='KeyW'?'loft':'def');return;}wasd.add(WAS[e.code]);dir();return;}
  if(ui.ph==='bowl'&&e.code==='KeyF'){e.preventDefault();ui.fieldEditor();return;}if(ui.ph==='bowl'&&e.code==='KeyQ'){g.press('side');return;}
  if(e.code==='KeyV'){app.toggleCam();return;}if(K[e.code]){e.preventDefault();if(!e.repeat)g.press(K[e.code]);}});
addEventListener('keyup',e=>{if(ARR[e.code]){held.delete(ARR[e.code]);dir();}if(WAS[e.code]){wasd.delete(WAS[e.code]);dir();}});addEventListener('blur',()=>{held.clear();wasd.clear();dir();});
g.onPhase=()=>dir();
/* mouse: click towards where you want the ball to go; drag to move the bowling marker */
const cv=$('#c');let drag=false;const ray=e=>{const r=g.cam,v=g.look.clone().set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2,.5).unproject(r).sub(r.position);if(v.y>=-.001)return null;const k=-r.position.y/v.y;return {x:r.position.x+v.x*k,z:r.position.z+v.z*k};};
const mark=e=>{const p=ray(e);if(p&&g.aimB){g.aimB.x=Math.max(-1.25,Math.min(1.25,p.x));g.aimB.L=Math.max(.6,Math.min(13,p.z+10.06));}};
let sw=null,grab=null;const buzz=n=>{try{navigator.vibrate?.(n);}catch{}};
cv.addEventListener('pointerdown',e=>{sound.start();if(!g.M||g.paused)return;const touch=ui.isT&&e.pointerType!=='mouse';
  if(ui.ph==='bowl'&&g.cmode.n==='aim'){drag=true;if(touch){const p=ray(e);grab=p&&g.aimB?{p,x:g.aimB.x,L:g.aimB.L}:null;}else{grab=null;mark(e);}return;}
  if(touch){if(ui.ph==='bat')sw={id:e.pointerId,x:e.clientX,y:e.clientY};else g.press(ui.ph==='bowl'||(ui.ph==='live'&&g.userBowls)?'hit':'skip');return;}
  if(ui.ph==='bat'&&g.sA){const p=g.look.clone().set(g.sA.x,1,g.sA.z).project(g.cam),dx=e.clientX-(p.x*.5+.5)*innerWidth,dy=(.5-p.y*.5)*innerHeight-e.clientY,l=Math.hypot(dx,dy);if(l>50)g.aimV={x:dx/l,y:dy/l};g.press(e.button===2?'loft':e.button===1?'odd':'hit');}else if(ui.ph!=='run')g.press('hit');});
addEventListener('pointermove',e=>{
  if(drag){if(!grab)mark(e);else{const p=ray(e);if(p&&g.aimB){g.aimB.x=Math.max(-1.25,Math.min(1.25,grab.x+p.x-grab.p.x));g.aimB.L=Math.max(.6,Math.min(13,grab.L+(p.z-grab.p.z)*.5));}}}   // on touch the marker moves with the finger, not under it
  if(sw&&e.pointerId===sw.id&&ui.ph==='bat'){const dx=e.clientX-sw.x,dy=sw.y-e.clientY,l=Math.hypot(dx,dy);if(l>26){sw=null;g.aimV={x:dx/l,y:dy/l};const u=g.t-g.tRel;if(g.D&&u>.06&&u<3)g.press('hit');}}});   // swipe: plays the shot that way; before the ball is bowled it only sets the aim
for(const n of['pointerup','pointercancel'])addEventListener(n,()=>{drag=false;sw=null;});
for(const n of['touchend','click'])addEventListener(n,()=>sound.start(),{passive:true});   // iPhones only unlock sound here
for(const n of['gesturestart','dblclick'])document.addEventListener(n,e=>e.preventDefault());
/* full screen, where the phone and the page allow it */
let D=document;try{if(parent!==window&&parent.document.getElementById('game'))D=parent.document;}catch{}   // inside our own landscape frame, the outer page goes full screen
const root=D.documentElement;app.canFull=!!(D.fullscreenEnabled&&root.requestFullscreen);
const enter=async()=>{try{await root.requestFullscreen({navigationUI:'hide'});await D.defaultView.screen.orientation?.lock?.('landscape');}catch{}};
app.isFull=()=>!!D.fullscreenElement;
app.full=async()=>{if(D.fullscreenElement){try{await D.exitFullscreen();}catch{}}else await enter();};
addEventListener('click',e=>{if(e.target.closest?.('[data-full]'))app.full();});
// the first tap goes full screen. If you leave it, we stay out until you next start a match.
let wantFull=true;D.addEventListener('fullscreenchange',()=>{if(!D.fullscreenElement)wantFull=false;});
const autoFull=e=>{if(!ui.isT||!app.canFull||g.set.full===false)return;const t=e.target.closest?e.target:null;if(t?.closest('[data-full]')||t?.closest('[data-k=full]'))return;
  if(t?.closest('[data-a=go],[data-a=nets],[data-a=resume],[data-a=again],[data-b],[data-c]'))wantFull=true;if(wantFull&&!D.fullscreenElement)enter();};
addEventListener('click',autoFull,true);cv.addEventListener('touchend',autoFull,{passive:true});
cv.addEventListener('contextmenu',e=>e.preventDefault());
/* touch stick and buttons */
const st=$('#stick'),kn=st.firstElementChild;let sid=null;const mv=e=>{const r=st.getBoundingClientRect(),m=r.width/2;let x=(e.clientX-r.left-m)/m,y=(e.clientY-r.top-m)/m;const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}kn.style.transform=`translate(${x*40}px,${y*40}px)`;g.input.x=Math.abs(x)<.2?0:x;g.input.y=Math.abs(y)<.2?0:-y;if(ui.ph==='bat')g.aimV=Math.hypot(x,y)<.32?null:{x,y:-y};};
st.addEventListener('pointerdown',e=>{sid=e.pointerId;st.setPointerCapture(sid);mv(e);});st.addEventListener('pointermove',e=>{if(e.pointerId===sid)mv(e);});for(const n of['pointerup','pointercancel'])st.addEventListener(n,()=>{sid=null;kn.style.transform='';g.input.x=g.input.y=0;});
$('#pads').addEventListener('pointerdown',e=>{const k=e.target.dataset.k;if(k){e.preventDefault();sound.start();buzz(8);g.press(k);}});
for(const b of document.querySelectorAll('#moves button')){const v=+b.dataset.m,s=e=>{e.preventDefault();sound.start();g.move=v;},u=()=>{g.move=0;};b.addEventListener('pointerdown',s);for(const n of['pointerup','pointercancel','pointerleave'])b.addEventListener(n,u);}
document.addEventListener('visibilitychange',()=>{if(document.hidden)app.pause();});
/* loop, with a gentle automatic quality step-down */
let last=0,slow=0,nf=0;
function frame(t){requestAnimationFrame(frame);if(window.MK_MANUAL)return;const dt=Math.min(.1,(t-last)/1000||.016);last=t;g.update(dt);nf++;if(nf>120&&!document.hidden&&!g.paused){slow=slow*.98+dt*.02;if(nf%120===0){const d=g.dyn||1;if(slow>.027&&d>.62){g.dyn=Math.max(.62,d-.12);g.resize();}else if(slow<.0175&&d<1){g.dyn=Math.min(1,d+.06);g.resize();}}}else slow=.018;}
(async()=>{try{await Promise.race([Promise.all(['64px Shrikhand','600 40px Teko','700 40px Teko','500 16px Hind'].map(f=>document.fonts.load(f))),new Promise(r=>setTimeout(r,3500))]).catch(()=>{});
  await g.init(progress,first);sound.set('on',g.set.sound);sound.set('voice',g.set.voice);sound.set('music',g.set.music);$('#loadbar').style.width='100%';g.world.onGround=()=>g.resize();app.home();requestAnimationFrame(frame);const l=$('#load');l.style.opacity=0;setTimeout(()=>l.remove(),500);window.MK_READY=1;}
  catch(e){console.error(e);$('#loadmsg').textContent='Could not load the ground. '+(e.message||'')+' Reload to try again.';}})();
