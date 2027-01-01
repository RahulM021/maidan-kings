// Everything you hear is synthesised here: a soft crowd of voices, bat on ball, calm menu music and spoken commentary.
let C,master,crowdG,crowdF,musicG,fxG,noise,on=true,voice=null,speak=true,timer=null;
const LV=[0,.5,1];   // off, soft, full
let crowdLv=1,musicLv=1,inGround=false,B=null,murSrc=null,musT=0;
/* ---- the crowd: dozens of small voices, each with its own pitch, vowel and rhythm, in a big soft room ---- */
const SR=24000,R=Math.random,rr=(a,b)=>a+R()*(b-a);
const VOW={a:[740,1220],o:[460,860],e:[520,1750],u:[350,820],i:[330,2050],m:[260,1050]};
function room(X,len=1.9,dark=2100){const n=Math.floor(SR*len),b=X.createBuffer(2,n,SR);for(let c=0;c<2;c++){const d=b.getChannelData(c);let l=0;const k=Math.exp(-2*Math.PI*dark/SR);for(let i=0;i<n;i++){l=l*k+(1-k)*(R()*2-1);d[i]=l*Math.pow(1-i/n,2.6)*(i<220?i/220:1);}}const v=X.createConvolver();v.buffer=b;return v;}
function voice1(X,out,{f0,t0,t1,kind,g=1}){
  const o=X.createOscillator(),e=X.createGain(),p=X.createStereoPanner(),A=X.createBiquadFilter(),F=X.createBiquadFilter(),ga=X.createGain(),gb=X.createGain();o.type='sawtooth';o.frequency.value=f0;e.gain.value=0;p.pan.value=rr(-.9,.9);ga.gain.value=1;gb.gain.value=.42;
  A.type=F.type='bandpass';A.Q.value=rr(4,7);F.Q.value=rr(6,9);o.connect(A);o.connect(F);A.connect(ga);F.connect(gb);ga.connect(e);gb.connect(e);e.connect(p);p.connect(out);
  const set=(v,t,d)=>{const q=VOW[v];A.frequency.setTargetAtTime(q[0]*rr(.9,1.12),t,d);F.frequency.setTargetAtTime(q[1]*rr(.9,1.1),t,d);};
  if(kind==='talk'){let t=t0+rr(0,.8);set('a',0,.001);while(t<t1){const n=Math.floor(rr(3,10));for(let i=0;i<n&&t<t1;i++){const d=rr(.11,.25);set('aoeuim'[Math.floor(R()*6)],t,.035);o.frequency.setTargetAtTime(f0*rr(.86,1.24)*(1-i/n*.14),t,.05);e.gain.setTargetAtTime(g*rr(.45,1),t,.03);e.gain.setTargetAtTime(g*.06,t+d*.72,.035);t+=d;}t+=rr(.25,1.5);}}
  if(kind==='cheer'){const s=t0+rr(0,.42),L=rr(1.1,2.7);set(R()<.6?'a':'e',0,.001);o.frequency.setValueAtTime(f0*.9,s);o.frequency.linearRampToValueAtTime(f0*rr(1.2,1.5),s+rr(.22,.5));o.frequency.linearRampToValueAtTime(f0*rr(.85,1.05),s+L);for(let t=s;t<s+L;t+=.09)o.detune.setTargetAtTime(rr(-35,35),t,.04);e.gain.setTargetAtTime(g*rr(.6,1),s,.11);e.gain.setTargetAtTime(0,s+L*.62,.30);}
  if(kind==='ooh'){const s=t0+rr(0,.16),L=rr(.7,1.2);set('o',0,.001);o.frequency.setValueAtTime(f0*1.14,s);o.frequency.exponentialRampToValueAtTime(f0*.72,s+L);e.gain.setTargetAtTime(g*rr(.6,1),s,.07);e.gain.setTargetAtTime(0,s+L*.55,.17);}
  o.start(0);o.stop(t1+.2);}
const pitch=()=>R()<.68?rr(98,165):rr(178,262);
function bed(T,n,kind,cut,wet){const X=new OfflineAudioContext(2,Math.floor(SR*T),SR),lp=X.createBiquadFilter(),hp=X.createBiquadFilter(),mix=X.createGain(),dry=X.createGain(),w=X.createGain(),v=room(X);mix.gain.value=1/Math.sqrt(n);lp.type='lowpass';lp.frequency.value=cut;lp.Q.value=.4;hp.type='highpass';hp.frequency.value=150;dry.gain.value=1-wet;w.gain.value=wet*2.2;mix.connect(dry);mix.connect(v);v.connect(w);dry.connect(lp);w.connect(lp);lp.connect(hp);hp.connect(X.destination);
  for(let i=0;i<n;i++)voice1(X,mix,{f0:pitch(),t0:0,t1:kind==='talk'?T:T-1.2,kind,g:rr(.35,1)});return X.startRendering();}
function claps(T){const n=Math.floor(SR*T),X=new OfflineAudioContext(2,n,SR),b=X.createBuffer(2,n,SR);const L=b.getChannelData(0),Q=b.getChannelData(1);
  for(let k=0;k<T*190;k++){const t=R()*T,env=Math.min(1,t/.35)*Math.pow(1-t/T,1.3),a=env*rr(.1,.5),p=R(),f=rr(700,1500)/SR*6.283,d=rr(.004,.009)*SR;let i0=Math.floor(t*SR),ph=R()*6;for(let i=0;i<d*5&&i0+i<n;i++){const y=a*Math.exp(-i/d)*(Math.sin(ph+f*i)*.55+(R()-.5)*.5)*Math.min(1,i/10);L[i0+i]+=y*(1-p);Q[i0+i]+=y*p;}}
  const s=X.createBufferSource(),lp=X.createBiquadFilter(),v=room(X,1.3,2600),w=X.createGain();s.buffer=b;lp.type='lowpass';lp.frequency.value=2500;w.gain.value=1.1;s.connect(lp);s.connect(v);v.connect(w);w.connect(lp);lp.connect(X.destination);s.start();return X.startRendering();}
// every bed is set to the same loudness, so one never jumps out
function level(b,rms){let q=0,n=0,pk=0;for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i+=3){q+=d[i]*d[i];n++;}for(let i=0;i<d.length;i++)pk=Math.max(pk,Math.abs(d[i]));}const k=Math.min(rms/Math.sqrt(q/n||1),.9/pk);for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++)d[i]*=k;}return b;}
function seam(X,b,x=1.6){const n=Math.floor(SR*x),L=b.length-n,o=X.createBuffer(2,L,SR);for(let c=0;c<2;c++){const s=b.getChannelData(c),d=o.getChannelData(c);d.set(s.subarray(0,L));for(let i=0;i<n;i++){const k=i/n;d[i]=s[i]*Math.sqrt(k)+s[L+i]*Math.sqrt(1-k);}}return o;}
export async function crowdBeds(X){const [m,c,o,p]=await Promise.all([bed(15,44,'talk',1700,.62),bed(4.6,64,'cheer',2600,.5),bed(2.9,40,'ooh',1500,.5),claps(4.2)]);return {murmur:level(seam(X,m),.10),cheer:level(c,.13),ooh:level(o,.11),clap:level(p,.085)};}
function shout(n,vol,{rate=1,att=.12,hold=9,out}={}){if(!C||!B||!vol)return;const t=C.currentTime+.01,s=C.createBufferSource(),e=C.createGain();s.buffer=B[n];s.playbackRate.value=rate*rr(.96,1.04);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(vol,t+att);e.gain.setTargetAtTime(0,t+hold,.5);s.connect(e);e.connect(out||crowdG);s.start(t);}
/* ---- menu music: slow warm chords and a few soft thumb-piano notes ---- */
const CH=[[146.8,220,277.2,329.6],[123.5,185,220,293.7],[98,196,246.9,293.7],[110,164.8,220,277.2]],SC=[293.7,329.6,370,440,493.9,587.3];
export function musicBar(X,out,t,bar){const D=3.4,c=CH[bar%4];
  for(const [i,f] of c.entries()){const o=X.createOscillator(),q=X.createOscillator(),e=X.createGain(),l=X.createBiquadFilter();o.type='triangle';q.type='sine';o.frequency.value=f;q.frequency.value=f*1.003;l.type='lowpass';l.frequency.value=620;e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(i?.045:.075,t+1.1);e.gain.setTargetAtTime(0,t+D-.5,.55);o.connect(l);q.connect(l);l.connect(e);e.connect(out);o.start(t);q.start(t);o.stop(t+D+2.2);q.stop(t+D+2.2);}
  let k=(bar*5+1)%SC.length;for(let i=0;i<8;i++){const h=Math.sin(bar*7.3+i*3.1);if(h<.05)continue;k=Math.max(0,Math.min(SC.length-1,k+(h>.7?2:h>.4?-1:1)));const f=SC[k],s=t+i*D/8;for(const [m,g,d] of[[1,.085,1.1],[2,.018,.5],[3.01,.008,.16]]){const o=X.createOscillator(),e=X.createGain();o.frequency.value=f*m;e.gain.setValueAtTime(0,s);e.gain.linearRampToValueAtTime(g,s+.008);e.gain.exponentialRampToValueAtTime(.0004,s+d);o.connect(e);e.connect(out);o.start(s);o.stop(s+d+.05);}}
  return D;}
export const sound={
  start(){if(C){if(C.state!=='running')C.resume();return;}try{C=new (window.AudioContext||window.webkitAudioContext)();}catch{return;}
    master=C.createGain();master.gain.value=on?.8:0;const cp=C.createDynamicsCompressor();cp.threshold.value=-16;cp.ratio.value=3;master.connect(cp);cp.connect(C.destination);fxG=g(.9);musicG=g(0);crowdG=g(LV[crowdLv]);crowdF=C.createGain();crowdF.gain.value=0;crowdF.connect(crowdG);
    const n=C.sampleRate*2,b=C.createBuffer(1,n,C.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=R()*2-1;noise=b;
    crowdBeds(C).then(x=>{B=x;murSrc=C.createBufferSource();murSrc.buffer=B.murmur;murSrc.loop=true;murSrc.connect(crowdF);murSrc.start();this.mood(this.m??.1);}).catch(e=>console.warn('crowd sound',e));
    if(window.speechSynthesis){const v=()=>{const a=speechSynthesis.getVoices();voice=a.find(x=>/en[-_]IN/i.test(x.lang)&&/ravi|prabhat|male/i.test(x.name))||a.find(x=>/en[-_]IN/i.test(x.lang))||a.find(x=>/en[-_]GB/i.test(x.lang))||a.find(x=>/^en/i.test(x.lang));};v();speechSynthesis.onvoiceschanged=v;}
  },
  set(k,v){if(k==='on'){on=v;if(master)master.gain.setTargetAtTime(v?.8:0,C.currentTime,.05);if(!v)window.speechSynthesis?.cancel();}if(k==='voice'){speak=v;if(!v)window.speechSynthesis?.cancel();}if(k==='music'){musicLv=+v;if(!musicLv)this.stopMusic();else if(timer)musicG.gain.setTargetAtTime(LV[musicLv]*.9,C.currentTime,.3);}if(k==='crowd'){crowdLv=+v;if(crowdG)crowdG.gain.setTargetAtTime(LV[crowdLv],C.currentTime,.2);}},
  /** true while a match is on: the menus are free of crowd noise */
  ground(v){inGround=v;this.mood(this.m??.1);},
  mood(x){this.m=x;if(!C)return;crowdF.gain.setTargetAtTime(inGround?.16+.30*x:0,C.currentTime,inGround?1.2:.4);},
  roar(p=1){if(!C)return;const t=C.currentTime;if(t-(this.lr||-9)<1.1&&p<=(this.lp||0))return;this.lr=t;this.lp=p;shout('cheer',.16+.62*Math.min(1.1,p),{rate:.94+.05*p,att:.16,hold:1.0+1.5*p});if(p>.5)setTimeout(()=>shout('clap',.42*Math.min(1,p),{att:.4}),350);},
  clap(v=.3){shout('clap',v,{att:.25});},
  groan(){shout('ooh',.42,{att:.07});},
  lag(){return C?Math.min(.09,Math.max(0,(C.baseLatency||0)+(C.outputLatency||0))):0;}, // how long the speakers take, so the crack can be started that much early
  bat(q=1,edge){if(!C)return;const t=C.currentTime;if(edge){tone(1150,t,.035,.16,'triangle',700);click(t,2900,.30,.016);return;}tone(250+q*80,t,.05+.045*q,.34*(.4+q*.6),'triangle',120);click(t,1250+q*650,.62*(.35+.65*q),.038);if(q>.85)tone(118,t,.12,.36,'sine',62);},
  thud(v=.4){if(!C)return;const t=C.currentTime;tone(112,t,.09,v*.8,'sine',52);click(t,420,v*.4,.028);},
  stumps(){if(!C)return;const t=C.currentTime;for(let i=0;i<5;i++){tone(560+R()*560,t+i*.024+R()*.012,.07,.22,'triangle',330);click(t+i*.025,1900,.2,.018);}},
  dhol(bars=1,vol=.3,when=0){if(!C||crowdLv<2)return;const st=.125,t0=C.currentTime+.05+when,P='B..kB.t.B..kB.t.';for(let b=0;b<Math.min(2,bars);b++)for(let i=0;i<16;i++){const c=P[i],t=t0+(b*16+i)*st;if(c==='B')tone(138,t,.20,vol*.55,'sine',64,crowdG);else if(c!=='.')tone(c==='t'?330:420,t,.045,vol*.16,'sine',260,crowdG);}},
  ui(){if(!C)return;const t=C.currentTime;tone(520,t,.045,.045,'sine',640);},
  startMusic(){if(!C||!musicLv||timer)return;musicG.gain.setTargetAtTime(LV[musicLv]*.9,C.currentTime,.8);let bar=0,next=C.currentTime+.15;if(!this.echo){const d=this.echo=C.createDelay(1),f=C.createGain(),l=C.createBiquadFilter();d.delayTime.value=.425;f.gain.value=.34;l.type='lowpass';l.frequency.value=1400;musicG.connect(d);d.connect(l);l.connect(f);f.connect(d);f.connect(master);}
    const loop=()=>{while(next<C.currentTime+1)next+=musicBar(C,musicG,next,bar++);};loop();timer=setInterval(loop,300);},
  stopMusic(){if(timer){clearInterval(timer);timer=null;}if(musicG)musicG.gain.setTargetAtTime(0,C.currentTime,.35);},
  say(text,urgent){if(!speak||!on||!window.speechSynthesis||!voice)return;if(speechSynthesis.speaking){if(!urgent)return;speechSynthesis.cancel();}const u=new SpeechSynthesisUtterance(text);u.voice=voice;u.rate=1.06;u.pitch=1;u.volume=.85;speechSynthesis.speak(u);}
};
const g=v=>{const n=C.createGain();n.gain.value=v;n.connect(master);return n;};
function tone(f,t,d,v,type='sine',to,out){const o=C.createOscillator(),e=C.createGain();e.connect(out||fxG);o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(v,t+.004);e.gain.exponentialRampToValueAtTime(.0008,t+d);o.connect(e);o.start(t);o.stop(t+d+.02);}
function click(t,f,v,d,out){const s=C.createBufferSource();s.buffer=noise;const b=C.createBiquadFilter();b.type='bandpass';b.frequency.value=f;b.Q.value=.9;const e=C.createGain();e.connect(out||fxG);e.gain.setValueAtTime(v,t);e.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(b);b.connect(e);s.start(t,R()*1.5,d+.05);}

// Commentary. {b}=batter {w}=bowler {f}=fielder
const LINES={
 six:['That is enormous! {b} sends it into the crowd!','Up, up and gone! Six runs!','No need to run for that. {b} has cleared the lot!','Oh, what a strike! Somebody in the stands has a souvenir!','High into the evening, and it is six!'],
 four:['Cracked away, and it races to the rope!','Four! {b} finds the gap beautifully.','That had boundary written on it the moment it left the bat.','No chance for the fielder. Four runs!','Timed to perfection by {b}.'],
 edge4:['Off the edge, and it runs away for four! Fortune smiles.','Not where he meant it, but they all count.'],
 bowled:['Bowled him! The stumps are a mess!','Through the gate! {w} strikes!','{w} has knocked him over! What a ball!'],
 caught:['In the air, and taken! {f} makes no mistake.','He has picked out {f}, and that is a big wicket!','Up it goes, and {f} is under it. Gone!'],
 behind:['Feathered through to the keeper! He has to go.','There was a nick, and the keeper has it!'],
 lbw:['Trapped in front! Up goes the finger!','That looked very straight, and the umpire agrees!'],
 notout:['Big appeal, but the umpire is not interested.','A huge shout! Not out, says the umpire.'],
 runout:['Direct trouble! He is short of his ground! Run out!','Hesitation, and it costs him. Run out!'],
 stumped:['Down the track, missed it, and the bails are off! Stumped!'],
 drop:['Dropped! {f} has let him off!','Oh, he has put it down! That could be costly.'],
 dot:['Nothing doing there.','Good, tight bowling from {w}.','Straight to the fielder.','Beaten! That was a lovely ball.'],
 one:['Quick single taken.','They rotate the strike.','Pushed away for one.'],
 two:['Good running, and they come back for the second.','Two more to the total.'],
 three:['Terrific running between the wickets! Three of them!'],
 wide:['Down the wrong line, and that is a wide.'],
 noball:['He has overstepped. No ball, and a free hit to come!'],
 fifty:['A fine half century for {b}! The crowd is on its feet.'],hundred:['A hundred for {b}! What an innings we have seen!'],
 win:['And that is the match! What a finish!'],draw:['Time is up, and honours are even. The match is drawn.','Nobody blinked. It ends in a draw.'],
 review:['They want another look at that one. Upstairs we go!','Up goes the T. Let us see what the cameras say.'],over:['Overturned! The review was worth it.','The umpire has to change his mind!'],stays:['The decision stands.','No change. The umpire had it right.'],ucall:['Umpire\'s call! It could not be closer.'],
 ppend:['That is the end of the powerplay. The field can spread now.'],lunch:['That is lunch. Time for a samosa.'],tea:['That is tea. Everybody put the kettle on.'],stumps:['And that is stumps for the day.'],declare:['The captain is waving them in. They have declared!'],follow:['They will have to bat again. The follow-on is enforced.'],start:['Welcome to the ground. It is a full house and a lovely pitch.'],
 dive:['Brilliant stop! {f} throws himself full length.'] };
export function line(kind,d={}){const a=LINES[kind];if(!a)return '';return a[Math.floor(Math.random()*a.length)].replace('{b}',d.b||'the batter').replace('{w}',d.w||'the bowler').replace(/\{f\}/g,d.f||'the fielder');}
