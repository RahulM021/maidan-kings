// Everything you hear is synthesised here: crowd, bat, dhol, horns, a small original menu groove, and spoken commentary.
let C,master,crowdG,crowdF,musicG,fxG,noise,on=true,voice=null,speak=true,music=true,timer=null;
export const sound={
  start(){if(C){C.resume();return;}try{C=new (window.AudioContext||window.webkitAudioContext)();}catch{return;}
    master=C.createGain();master.gain.value=on?.8:0;const cp=C.createDynamicsCompressor();master.connect(cp);cp.connect(C.destination);fxG=g(1);musicG=g(.0);
    const n=C.sampleRate*4,b=C.createBuffer(2,n,C.sampleRate);for(let c=0;c<2;c++){const d=b.getChannelData(c);let l=0;for(let i=0;i<n;i++){const w=Math.random()*2-1;l=(l+.04*w)/1.04;d[i]=w*.35+l*4.5;}for(let i=0;i<4000;i++){const k=i/4000;d[i]=d[i]*k+d[n-4000+i]*(1-k);}}noise=b;
    // stadium murmur
    const s=C.createBufferSource();s.buffer=b;s.loop=true;crowdF=C.createBiquadFilter();crowdF.type='bandpass';crowdF.frequency.value=620;crowdF.Q.value=.45;crowdG=g(.09);s.connect(crowdF);crowdF.connect(crowdG);s.start();
    const l=C.createOscillator(),lg=C.createGain();l.frequency.value=.13;lg.gain.value=.018;l.connect(lg);lg.connect(crowdG.gain);l.start();
    if(window.speechSynthesis){const v=()=>{const a=speechSynthesis.getVoices();voice=a.find(x=>/en[-_]IN/i.test(x.lang)&&/ravi|prabhat|male/i.test(x.name))||a.find(x=>/en[-_]IN/i.test(x.lang))||a.find(x=>/en[-_]GB/i.test(x.lang))||a.find(x=>/^en/i.test(x.lang));};v();speechSynthesis.onvoiceschanged=v;}
  },
  set(k,v){if(k==='on'){on=v;if(master)master.gain.value=v?.8:0;if(!v)speechSynthesis?.cancel();}if(k==='voice'){speak=v;if(!v)window.speechSynthesis?.cancel();}if(k==='music'){music=v;if(!v)this.stopMusic();}},
  mood(x){if(!C)return;const t=C.currentTime;crowdG.gain.cancelScheduledValues(t);crowdG.gain.setTargetAtTime(.06+.20*x,t,.35);crowdF.frequency.setTargetAtTime(560+620*x,t,.4);},
  roar(p=1){if(!C)return;const t=C.currentTime;for(const [f,q,v] of[[900,.7,.42],[1700,1.1,.20],[430,.8,.30]]){const s=C.createBufferSource();s.buffer=noise;s.loop=true;const b=C.createBiquadFilter();b.type='bandpass';b.frequency.setValueAtTime(f*.7,t);b.frequency.linearRampToValueAtTime(f*1.12,t+.5);b.frequency.linearRampToValueAtTime(f*.8,t+3.2*p);b.Q.value=q;const e=g(0);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(v*p,t+.22);e.gain.setTargetAtTime(0,t+1.1*p,1.0*p);s.connect(b);b.connect(e);s.start(t,Math.random()*3);s.stop(t+6);}
    if(p>.7){this.whistle(.4);this.whistle(1.1);this.horn(.7);}},
  groan(){if(!C)return;const t=C.currentTime,s=C.createBufferSource();s.buffer=noise;const b=C.createBiquadFilter();b.type='bandpass';b.Q.value=1.4;b.frequency.setValueAtTime(700,t);b.frequency.exponentialRampToValueAtTime(260,t+1.3);const e=g(0);e.gain.linearRampToValueAtTime(.4,t+.15);e.gain.setTargetAtTime(0,t+.7,.35);s.connect(b);b.connect(e);s.start(t);s.stop(t+3);},
  lag(){return C?Math.min(.09,Math.max(0,(C.baseLatency||0)+(C.outputLatency||0))):0;}, // how long the speakers take, so the crack can be started that much early
  bat(q=1,edge){if(!C)return;const t=C.currentTime;tone(edge?1500:260+q*90,t,.05+.05*q,.5*(.4+q*.6),'triangle',edge?700:120);click(t,edge?3800:1500+q*900,.9*(.35+.65*q),edge?.02:.045);if(q>.85)tone(120,t,.13,.5,'sine',60);},
  thud(v=.4){if(!C)return;const t=C.currentTime;tone(120,t,.09,v,'sine',50);click(t,500,v*.6,.03);},
  stumps(){if(!C)return;const t=C.currentTime;for(let i=0;i<6;i++){tone(700+Math.random()*900,t+i*.022+Math.random()*.012,.07,.35,'triangle',380);click(t+i*.025,2600,.4,.02);}},
  whistle(d=0){const t=C.currentTime+d,o=C.createOscillator(),e=g(0);o.type='sine';o.frequency.setValueAtTime(1900,t);o.frequency.linearRampToValueAtTime(2900,t+.16);o.frequency.linearRampToValueAtTime(2100,t+.42);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(.045,t+.04);e.gain.linearRampToValueAtTime(0,t+.45);o.connect(e);o.start(t);o.stop(t+.5);},
  horn(d=0){const t=C.currentTime+d;for(const [a,l] of[[0,.13],[.18,.13],[.36,.38]])for(const f of[392,494]){const o=C.createOscillator(),e=g(0);o.type='sawtooth';o.frequency.value=f;e.gain.setValueAtTime(.028,t+a);e.gain.setValueAtTime(.028,t+a+l);e.gain.linearRampToValueAtTime(0,t+a+l+.04);o.connect(e);o.start(t+a);o.stop(t+a+l+.05);}},
  dhol(bars=2,vol=.55,when=0,out){if(!C)return;const st=.115,t0=C.currentTime+.05+when,P='B.tkB.t.B.tkBBt.';for(let b=0;b<bars;b++)for(let i=0;i<16;i++){const c=P[i],t=t0+(b*16+i)*st;if(c==='B'){tone(150,t,.20,vol,'sine',62,out);click(t,300,vol*.35,.03,out);}else if(c!=='.'){tone(c==='t'?520:680,t,.05,vol*.30,'triangle',400,out);click(t,2600,vol*.32,.02,out);}}},
  ui(){if(!C)return;const t=C.currentTime;tone(620,t,.05,.10,'triangle',880);},
  startMusic(){if(!C||!music||timer)return;musicG.gain.setTargetAtTime(.5,C.currentTime,.4);let bar=0,next=C.currentTime+.1;const S=[0,2,4,7,9],root=196;
    const loop=()=>{while(next<C.currentTime+.6){const st=.118;if(bar%4!==3||bar%8===7)this.dhol(1,.34,next-C.currentTime-.05,musicG);const ch=[0,0,-5,-3][bar%4];
      for(const [i,l] of[[0,3],[3,2],[6,3],[10,3],[13,2]])tone(root/2*2**((ch)/12),next+i*st,l*st*.9,.26,'triangle',null,musicG);
      if(bar%8>1){let k=(bar*7)%5;for(let i=0;i<16;i+=(i%6===4?1:2)){const r=Math.sin(bar*12.9+i*4.7);if(r>-.35){k=Math.max(0,Math.min(9,k+(r>.45?1:r<0?-1:2*(i%4?0:1))));const n=S[k%5]+12*Math.floor(k/5);pluck(root*2*2**(n/12),next+i*st,.11);}}}
      next+=16*st;bar++;}};loop();timer=setInterval(loop,200);},
  stopMusic(){if(timer){clearInterval(timer);timer=null;}if(musicG)musicG.gain.setTargetAtTime(0,C.currentTime,.25);},
  say(text,urgent){if(!speak||!on||!window.speechSynthesis||!voice)return;if(speechSynthesis.speaking){if(!urgent)return;speechSynthesis.cancel();}const u=new SpeechSynthesisUtterance(text);u.voice=voice;u.rate=1.12;u.pitch=urgent?1.12:1;u.volume=.95;speechSynthesis.speak(u);}
};
const g=v=>{const n=C.createGain();n.gain.value=v;n.connect(master);return n;};
function tone(f,t,d,v,type='sine',to,out){const o=C.createOscillator(),e=C.createGain();e.connect(out||fxG);o.type=type;o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(v,t+.004);e.gain.exponentialRampToValueAtTime(.0008,t+d);o.connect(e);o.start(t);o.stop(t+d+.02);}
function click(t,f,v,d,out){const s=C.createBufferSource();s.buffer=noise;const b=C.createBiquadFilter();b.type='bandpass';b.frequency.value=f;b.Q.value=.9;const e=C.createGain();e.connect(out||fxG);e.gain.setValueAtTime(v,t);e.gain.exponentialRampToValueAtTime(.001,t+d);s.connect(b);b.connect(e);s.start(t,Math.random()*3,d+.05);}
function pluck(f,t,v){tone(f,t,.30,v,'sawtooth',null,musicG);tone(f*2.003,t,.16,v*.4,'square',null,musicG);}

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
 win:['And that is the match! What a finish!'],start:['Welcome to the ground. It is a full house and a lovely pitch.'],
 dive:['Brilliant stop! {f} throws himself full length.'] };
export function line(kind,d={}){const a=LINES[kind];if(!a)return '';return a[Math.floor(Math.random()*a.length)].replace('{b}',d.b||'the batter').replace('{w}',d.w||'the bowler').replace(/\{f\}/g,d.f||'the fielder');}
