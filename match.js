// Innings, matches, the cup, challenges, saves and the broadcast between balls.
import * as THREE from 'three';
import { Game, DIFF, Abort, sur } from './game.js';
import { Actor } from './actors.js';
import { sound } from './audio.js';
import { TEAMS, team, CHALLENGES } from './data.js';
import { ground } from './grounds.js';
import * as S from './sim.js';
const { clamp, rnd, pick } = S;
export const ov=b=>Math.floor(b/6)+'.'+b%6;
const db={get(k,d){try{return JSON.parse(localStorage.getItem('mk.'+k))??d;}catch{return d;}},set(k,v){try{localStorage.setItem('mk.'+k,JSON.stringify(v));}catch{}}};
export {db};

export class Match extends Game{
  innings(bt,bw){return {bt,bw,runs:0,wkts:0,balls:0,ex:0,st:0,ns:1,next:2,bowler:-1,last:-1,field:'balanced',fow:[],shots:[],part:{r:0,b:0},over:[],overs:[],
    bat:bt.players.map(()=>({r:0,b:0,f4:0,f6:0,out:null,set:0,in:false})),bowl:bw.players.map(()=>({b:0,r:0,w:0}))};}
  get I(){return this.M.inns[this.M.cur];}
  begin(cfg){this.abort();const M=this.M={mode:cfg.mode||'quick',user:cfg.user,overs:cfg.overs,diff:cfg.diff,time:cfg.time,ground:cfg.ground||'central',cur:0,inns:[],heat:.2,free:false,uc:team(cfg.user).pri,cup:cfg.cup,chal:cfg.chal};
    const A=team(cfg.first),B=team(cfg.second);
    if(cfg.chal){const c=cfg.chal,q=c.chase||c.defend,f=this.innings(B,A),i=this.innings(A,B);f.runs=q.target-1;f.balls=q.of*6;f.wkts=6;M.overs=q.of;i.runs=q.runs;i.wkts=q.wkts;i.balls=q.of*6-q.balls;i.target=q.target;i.st=q.wkts;i.ns=q.wkts+1>10?0:q.wkts+1;if(q.wkts===9){i.st=2;i.ns=9;}i.next=Math.max(q.wkts+2,3);i.solo=q.wkts;i.bat[i.st]={r:c.chase?34:28,b:c.chase?21:19,f4:3,f6:1,out:null,set:.7,in:true};i.bat[i.ns].in=true;i.overs=[];M.inns=[f,i];M.cur=1;}
    else M.inns=[this.innings(A,B)];
    this.run(cfg);}
  resume(s){this.abort();const M=this.M={...s,uc:team(s.user).pri};M.inns=s.inns.map(i=>({...i,bt:team(i.bt),bw:team(i.bw)}));this.run({resumed:true});}
  save(){const M=this.M;if(M.mode==='nets')return;db.set('save',{...M,inns:M.inns.map(i=>({...i,bt:i.bt.id,bw:i.bw.id}))});}
  async run(cfg){
    try{const M=this.M;sound.stopMusic();this.ui.show('hud');this.ui.busy(0);const G=ground(M.ground);Object.assign(S.COND,G.play);if(this.world.gid!==G.id){const k=this.token;await this.world.setGround(G.id);if(this.token!==k)throw new Abort();}this.world.setTime(M.time);const u=team(M.user),o=M.inns[0].bt.id===M.user?M.inns[0].bw:M.inns[0].bt;this.world.flagsFor(u.pri,o.pri);this.ui.busy(0);await new Promise(r=>setTimeout(r,30));
      if(!cfg.resumed&&!cfg.chal&&M.mode!=='nets'){this.pickBowler(true);await this.cast();this.baseline();this.ui.score(this);this.setCam('fly',{T:5.5},true);this.ui.title(`${M.inns[0].bt.name} v ${M.inns[0].bw.name}`,M.cup?['Quarter-final','Semi-final','The final'][M.cup.round]:`${M.overs} over${M.overs>1?'s':''} a side`,G.name);this.say('start',{text:G.hello});await this.beat(5.4);this.ui.title(null);}
      else{if(this.I.bowler<0)this.pickBowler(true);await this.cast();}
      while(true){await this.playInnings();if(M.mode==='nets')return;if(M.cur===1)break;await this.breakTime();}
      await this.finish();
    }catch(e){if(!(e instanceof Abort)){console.error(e);this.ui.oops(e);}}}
  beat(s){this.presses.length=0;return this.until(()=>this.took('skip','hit','loft','def'),s);}
  over(){const M=this.M,I=this.I;return I.wkts>=10||I.next>11||I.balls>=M.overs*6||(M.cur===1&&I.runs>=I.target);}
  async playInnings(){
    const M=this.M;let I=this.I;I.bat[I.st].in=I.bat[I.ns].in=true;this.ui.score(this);if(!this.F||this.F[0].team!==I.bw)await this.cast();
    if(M.mode!=='nets'&&!I.balls){await this.lowerBatters();}
    while(!this.over()){
      if(I.balls%6===0&&I.lastOver!==I.balls){I.lastOver=I.balls;I.over=[];if(this.userBowls&&M.mode!=='nets'){this.pickBowler();await this.chooseBowler();}else if(I.balls||I.bowler<0)this.pickBowler();}
      this.ui.score(this);const o=await this.deliver();if(this.sim)await this.fastForward();else{const e=this.apply(o);await this.present(o,e);}
      M.heat=this.heat();this.save();
    }
  }
  heat(){const M=this.M,I=this.I,l=M.overs*6-I.balls;let h=.2+.25*I.balls/(M.overs*6);if(M.cur===1&&l>0){const rr=(I.target-I.runs)/l*6;if(l<=18)h+=clamp(1-Math.abs(rr-10)/12,0,1)*.6;}return clamp(h,.15,1);}
  /* bowlers */
  eligible(){const I=this.I,q=Math.max(1,Math.ceil(this.M.overs/5));let L=I.bw.players.map((p,i)=>i).filter(i=>I.bw.players[i].bowl>=66&&i!==I.last&&I.bowl[i].b<q*6);if(!L.length)L=I.bw.players.map((p,i)=>i).filter(i=>I.bw.players[i].bowl>20&&i!==I.last&&I.bw.players[i].role!=='Keeper');return L;}
  pickBowler(first){const M=this.M,I=this.I,o=Math.floor(I.balls/6),L=this.eligible();if(first&&I.bowler>=0)return;const w=i=>{const p=I.bw.players[i],sp=S.isSpin(p),d=o/M.overs;return p.bowl+(d<.25||d>.75?(sp?-14:8):(sp?10:0))+rnd(-8,8);};I.last=I.bowler;const E=first?L:this.eligible();I.bowler=E.sort((a,b)=>w(b)-w(a))[0];
    if(I.bw.id!==M.user||this.auto){const p=I.bw.players[I.bowler],d=o/M.overs;I.round=Math.random()<(S.isSpin(p)?.3:.15);I.field=S.isSpin(p)?'spin':d<.2&&M.overs>5?'attack':(d>.7||M.overs<=5)?'defend':'balanced';if(M.cur===1&&I.target-I.runs<14&&I.wkts<8&&M.overs*6-I.balls>6)I.field='balanced';}}
  async chooseBowler(){const I=this.I,L=this.eligible();this.setCam('wide',{},true);const c=await this.ui.bowlers(this,L.includes(I.bowler)?L:[I.bowler,...L]);if(c!=null)I.bowler=c;if(!L.includes(I.bowler)&&!L.length)I.bowler=I.bowler;}
  /* scoring */
  apply(o,quiet){
    const M=this.M,I=this.I,b=I.bat[I.st],w=I.bowl[I.bowler],e={};const st=I.st;let legal=!o.noball&&!o.wide,sym=''+(o.runs||'·');
    if(o.noball){I.runs++;I.ex++;w.r++;sym='nb'+(o.runs||'');}if(o.wide){I.runs+=1;I.ex++;w.r++;sym='wd';}
    else{b.b++;}
    const r0=b.r;I.runs+=o.runs||0;b.r+=o.runs||0;w.r+=o.runs||0;I.part.r+=(o.runs||0)+(legal?0:1);if(legal)I.part.b++;if(o.four)b.f4++;if(o.six)b.f6++;
    if(!o.wide&&!o.out)b.set=clamp(b.set+.045+(o.runs||0)*.022,0,1);if(o.th!==undefined&&!o.wide)I.shots.push([Math.round(o.th),o.runs||0,o.out?1:0,this.hand||1]);
    if(b.r>=50&&r0<50)e.fifty=true;if(b.r>=100&&r0<100)e.hundred=true;
    if((o.runs||0)%2)[I.st,I.ns]=[I.ns,I.st];
    if(o.out&&M.mode!=='nets'){const bn=sur(I.bw.players[I.bowler]),f=o.by!==undefined?sur(I.bw.players[o.by]):'',oi=o.out==='run out'?(o.who==='st'?st:(st===I.st?I.ns:I.st)):st;const how={bowled:'b '+bn,caught:o.by===I.bowler?'c & b '+bn:`c ${f} b ${bn}`,lbw:'lbw b '+bn,stumped:`st ${sur(this.kpP())} b ${bn}`,'run out':`run out (${f})`}[o.out];
      I.bat[oi].out=how;if(o.out!=='run out')w.w++;I.wkts++;sym='W';e.wicket=oi;I.fow.push([I.runs,I.wkts,ov(I.balls+(legal?1:0)),sur(I.bt.players[oi])]);I.part={r:0,b:0};
      const nx=I.next<=10?I.next:-1;I.next++;e.nextIn=nx;if(nx>=0){I.bat[nx].in=true;if(I.st===oi)I.st=nx;else I.ns=nx;}else I.wkts=10;if(o.crossed&&nx>=0)[I.st,I.ns]=[I.ns,I.st];
      if(I.solo!==undefined&&I.wkts>=10)I.wkts=10;}
    else if(o.out)sym='W';
    if(legal){I.balls++;w.b++;}M.free=!!o.noball||(M.free&&!legal);I.over.push(sym);
    const oi=Math.floor((I.balls-(legal?1:0))/6);(I.overs[oi]=I.overs[oi]||{r:0,w:0}).r+=(o.runs||0)+(o.noball||o.wide?1:0);if(o.out)I.overs[oi].w++;
    if(legal&&I.balls%6===0){[I.st,I.ns]=[I.ns,I.st];e.over=true;}
    if(!quiet)this.board();return e;}
  kpP(){return this.I.bw.players.find(p=>p.role==='Keeper');}
  board(big){const M=this.M,I=this.I;if(big)return this.world.board(big);const l=M.overs*6-I.balls;this.world.board({title:I.bt.name,score:`${I.runs}-${I.wkts}`,overs:ov(I.balls)+' ov',line:M.mode==='nets'?'Net session':M.cur===1&&l>0&&I.runs<I.target?`Need ${I.target-I.runs} off ${l}`:`${sur(I.bt.players[I.st])} ${I.bat[I.st].r}`});}
  /* what the viewer sees after the ball */
  async present(o,e){
    const M=this.M,I=this.I,D=o.D,u=this.world.u,bat=this.sA,isUserBat=I.bt.id===M.user;this.ui.score(this);const last=this.over();
    const t0=this.tRel-.35;
    if(o.noball){this.ump.play('u_noball');this.ui.note('No ball. Free hit next');this.say('noball');await this.beat(1.1);}
    if(o.six||o.four){
      const big=o.six?'SIX':'FOUR';this.board({big,col:o.six?'#e2341d':'#1b56c4'});this.ui.big(o.six?'Six!':'Four!',o.six?'six':'four');this.say(o.six?'six':o.edge?'edge4':'four',{b:sur(bat.p)});sound.dhol(o.six?2:1,.5,.2);u.wave.value=o.six?.8:0;if(o.six&&isUserBat)this.confetti(90,new THREE.Vector3(o.land?.x*.5||0,8,o.land?.z*.5||0));
      await this.beat(.9);this.ump.play(o.six?'u_six':'u_four',{fade:.2});this.setCam('close',{a:this.ump,d:4.0,off:.2,h:1.65,ly:1.35},true);if(o.six&&o.land)this.ui.note(`${Math.round(Math.hypot(o.dir.x-o.land.x,o.dir.z-o.land.z))} metres`);await this.beat(1.6);
      if(this.set.replays!==false&&(o.six||Math.random()<.35)&&D){const h=this.hand;await this.playReplay(t0,o.tEv+(o.six?2.3:1.3),[pick(o.six?[{v:'side',hand:h},{v:'sky',...o.dir}]:[{v:'side',hand:h},{v:'low',hand:h}])]);}
      u.wave.value=0;
    }else if(o.out&&M.mode==='nets'){this.ui.note('That would be out: '+o.out);await this.beat(1.0);}
    else if(o.out){
      const oi=e.wicket,op=I.bt.players[oi],bs=I.bat[oi],bow=this.bw,man=o.man||(o.by!==undefined?this.F[o.by]:null);sound.roar(isUserBat?.6:1.1);if(!isUserBat)sound.dhol(2,.5,.3);u.excite.value=isUserBat?.35:.95;this.board({big:'OUT',col:'#17120c'});this.ui.big('Out!','out');
      const kind=o.out==='run out'?'runout':o.behind?'behind':o.out;this.say(kind,{f:man?sur(man.p):'',b:sur(op)});
      this.setCam('close',{a:man&&o.out==='caught'&&!o.behind?man:bow,d:3.3,off:.4,h:1.4,ly:1.45},true);const hero=man&&o.out==='caught'&&!o.behind?man:bow;this.stop(hero);if(hero===bow&&hero.cur.n.startsWith('bowl_'))hero.settle('c_fist',.2);else hero.play('c_fist',{fade:.2,force:true});for(const a of this.near(8))if(a!==hero){this.stop(a);a.play('c_jump',{fade:.25,t:rnd(.4)});}
      await this.beat(1.5);
      if(this.set.replays!==false&&D)await this.playReplay(t0,(o.tEv||this.t)+(o.out==='caught'?Math.min(4,(o.F?.n||60)/60):o.runout?2.3:.9),[o.out==='bowled'?{v:'keeper',hand:this.hand}:o.out==='caught'&&man&&!o.behind?{v:'man',a:man}:{v:'side',hand:this.hand}]);
      const oa=[this.sA,this.sB].find(a=>a.idx===oi)||this.sA;oa.play('b_dejected',{fade:.3});this.setCam('close',{a:oa,d:3.1,off:-.45,h:1.5},true);this.ui.lower(op,I.bt,`${bs.r}`,`${bs.b} ball${bs.b===1?'':'s'}`,bs.out);await this.beat(2.6);this.ui.lower(null);
      if(!last&&e.nextIn>=0){this.swapIn(oi,e.nextIn);const na=[this.sA,this.sB].find(a=>a.idx===e.nextIn);this.baselineLite();na.at(3,-14,-.5).play('b_walk',{fade:0});this.goto(na,.5,-9.4,1.5,()=>na.play('b_nonstrike',{fade:.3}),'b_walk');this.setCam('close',{a:na,d:3.0,off:.3,h:1.45},true);const p=I.bt.players[e.nextIn];this.ui.lower(p,I.bt,'New batter',p.lh?'Left hand':'Right hand',`${p.role==='Bowl'?'Hanging around at the end':'Strike power '+p.pow}`);await this.beat(2.3);this.ui.lower(null);this.stop(na);}
    }else if(!o.wide&&!o.noball){const r=o.runs||0;
      if(o.close&&r)this.ui.note(`${r} taken, just in time`);
      if(r)this.say(r===1?'one':r===2?'two':'three');else if(!o.pad&&!o.dive&&Math.random()<.4)this.say('dot');await this.beat(r?.45:.25);}
    if((e.fifty||e.hundred)&&!o.out){const a=bat;this.baselineLite();a.play('b_celebrate',{fade:.2});a.face(0,20);this.setCam('close',{a,d:3.4,off:.3},true);const bi=a.idx,bb=I.bat[bi];this.say(e.hundred?'hundred':'fifty',{b:sur(a.p)});sound.roar(1);sound.dhol(2,.5);u.excite.value=.9;this.ui.lower(a.p,I.bt,bb.r+'*',`${bb.b} balls`,`${bb.f4} fours, ${bb.f6} sixes`);await this.beat(3.6);this.ui.lower(null);}
    if(e.nextIn===undefined||e.nextIn<0||M.mode==='nets'){}
    this.syncBatters();
    if(e.over&&!last&&M.mode!=='nets'){const v=I.overs[I.overs.length-1]||{r:0};const bi=I.bowler,bo=I.bowl[bi],p=I.bw.players[bi];this.setCam('wide',{},true);this.ui.lower(p,I.bw,`${bo.w}-${bo.r}`,`${ov(bo.b)} overs`,`${v.r} off the over. ${I.bt.name} ${I.runs}-${I.wkts}`);await this.beat(2.3);this.ui.lower(null);}
  }
  baselineLite(){this.fixStumps();this.hold=null;this.ball.set(0,-9,0);this.tasks.clear();}
  swapIn(oi,ni){const old=[this.sA,this.sB].find(a=>a.idx===oi);if(!old)return;const n=this.batter(ni);old.dispose();this.actors=this.actors.filter(a=>a!==old);if(old===this.sA)this.sA=n;else this.sB=n;this.rec.length=0;n.play('b_idle',{fade:0});}
  syncBatters(){const I=this.I;for(const i of[I.st,I.ns])if(![this.sA,this.sB].some(a=>a.idx===i)){const gone=[this.sA,this.sB].find(a=>a.idx!==I.st&&a.idx!==I.ns);if(gone)this.swapIn(gone.idx,i);}if(this.sA.idx!==I.st)[this.sA,this.sB]=[this.sB,this.sA];}
  async lowerBatters(){const I=this.I;for(const i of[I.st]){const a=this.sA,p=I.bt.players[i];this.baseline();this.setCam('close',{a,d:3.0,off:-.9,h:1.4,ly:1.25},true);this.ui.lower(p,I.bt,'On strike',p.lh?'Left hand':'Right hand',this.M.cur===1?`Chasing ${I.target}`:'Opening the batting');await this.beat(2.4);this.ui.lower(null);}}
  /* innings break, result */
  async breakTime(){const M=this.M,I=this.I,n=this.innings(I.bw,I.bt);n.target=I.runs+1;M.inns.push(n);this.ui.phase('live');this.setCam('wide',{},true);await this.ui.scorecard(this,0,`${n.bt.name} need ${n.target} to win`,'Start the chase');M.cur=1;M.free=false;M.lastType=M.prevType=null;this.pickBowler(true);await this.cast();this.save();}
  result(){const M=this.M,[a,b]=M.inns;if(b.runs>=b.target){const w=10-b.wkts,l=M.overs*6-b.balls;return {win:b.bt.id,text:`${b.bt.name} win by ${w} wicket${w===1?'':'s'}`,sub:`${l} ball${l===1?'':'s'} to spare`};}if(b.runs===b.target-1)return {win:null,text:'Scores level. It is a tie!',sub:''};const d=b.target-1-b.runs;return {win:a.bt.id,text:`${a.bt.name} win by ${d} run${d===1?'':'s'}`,sub:''};}
  mom(win){let best=null;for(const I of this.M.inns){I.bat.forEach((x,i)=>{const s=x.r*1.05+x.f6*2+(I.bt.id===win?8:0)-(this.M.chal?0:0);best=!best||s>best.s?{s,p:I.bt.players[i],t:I.bt,l:`${x.r} off ${x.b}`}:best;});I.bowl.forEach((x,i)=>{const s=x.w*22-x.r*.35+(I.bw.id===win&&x.w?8:0);if(!best||s>best.s)best={s,p:I.bw.players[i],t:I.bw,l:`${x.w} for ${x.r}`};});}return best;}
  async finish(){
    const M=this.M,R=this.result(),won=R.win===M.user;db.set('save',null);this.ui.phase('live');this.say('win');this.board({big:won?'WON':'END',col:won?'#e2341d':'#17120c'});const u=this.world.u;u.excite.value=won?1:.4;u.wave.value=won?.9:0;
    const stats=db.get('stats',{p:0,w:0,hs:0,six:0});stats.p++;if(won)stats.w++;for(const I of M.inns)if(I.bt.id===M.user){I.bat.forEach(b=>{stats.hs=Math.max(stats.hs,M.chal?0:b.r);stats.six+=b.f6;});}db.set('stats',stats);
    // the winners celebrate in the middle
    this.tasks.clear();this.hold=null;this.ball.set(0,-9,0);this.fixStumps();const W=team(R.win||M.user);this.clearActors();for(let i=0;i<8;i++){const a=this.addActor(new Actor(W.players[i],W,{cap:i%3===1}));a.setHand(W.players[i].lh&&i%2===0);a.at((i%4-1.5)*1.25+(i>3?.6:0),2-(i>3?1.4:0),.0).play(won||R.win?(i%3===2?'c_fist':'c_jump'):'c_clap',{fade:0,t:rnd(.8)});if(i%3===0)await new Promise(r=>setTimeout(r));}
    this.cmode={n:'fixed'};this.setCam('close',{a:this.actors[1],d:5.6,off:.15,h:1.6,ly:1.0},true);for(const a of this.actors)a.root.visible=true;sound.roar(1.1);if(R.win){sound.dhol(4,.55);for(let i=0;i<3;i++)setTimeout(()=>this.confetti(80,new THREE.Vector3(0,5.5,3)),i*900);}
    this.ui.title(R.text,R.sub);const cf=()=>{if(Math.random()<.05&&won)this.confetti(3,new THREE.Vector3(rnd(-3,3),5,3));};this.tasks.add(cf);await this.beat(4.5);this.ui.title(null);
    if(M.chal&&won){const d=db.get('chal',{});d[M.chal.id]=1;db.set('chal',d);}
    let cup=null;if(M.cup){cup=db.get('cup',null);if(cup){cup.res=cup.res||[];if(won){cup.round++;if(cup.round>2)cup.champ=true;}else if(R.win)cup.out=true;db.set('cup',cup);}}
    await this.ui.result(this,R,this.mom(R.win),won,cup);
  }
  /* skip ahead without watching */
  async fastForward(){const I=this.I;this.sim=false;this.tasks.clear();this.hold=null;let g=0;const over=Math.floor(I.balls/6),all=this.simAll;while(!this.over()&&g++<800){if(I.balls%6===0&&I.lastOver!==I.balls){if(!all&&g>1)break;I.lastOver=I.balls;I.over=[];if(I.balls)this.pickBowler();}this.apply(this.quick(),true);}
    this.board();this.sA=null;this.ui.score(this);if(!this.over()){this.syncAll();}}
  syncAll(){for(const a of this.actors.filter(a=>a.gear.bat)){a.dispose();}this.actors=this.actors.filter(a=>!a.gear.bat);this.rec.length=0;this.sA=this.batter(this.I.st);this.sB=this.batter(this.I.ns);}
  quick(){const M=this.M,I=this.I,bw=I.bw.players[I.bowler],bat=I.bt.players[I.st],hand=bat.lh?-1:1,rootX=hand*.3,ub=I.bt.id===M.user,sk=ub?1-DIFF[M.diff].ai*.6:DIFF[M.diff].ai,F=S.fieldPos(S.setOf(I),hand).map(f=>({...f,skill:76}));F.push({x:0,z:-STP(bw),skill:86,keeper:true},{x:-.5,z:6.5,skill:58});this.hand=hand;const idx=I.bw.players.map((p,i)=>i).filter(i=>i!==I.bowler&&I.bw.players[i].role!=='Keeper'),kp=I.bw.players.findIndex(p=>p.role==='Keeper');
    const a=S.aiBowl({bowler:bw,over:Math.floor(I.balls/6),overs:M.overs,hand,diff:.5}),D=S.makeDelivery({bowler:bw,...a}),c=S.aiBat({D,bat,hand,rootX,aggr:this.aggr(),settled:I.bat[I.st].set,skill:sk,fielders:F}),res=S.playShot({D,shot:c.shot,theta:c.theta,e:c.e,bat,hand,rootX,settled:I.bat[I.st].set});
    if(!res.hit){const m=S.missed({D,shot:c.shot,hand,rootX,res});return m.bowled?{runs:0,out:'bowled'}:m.lbw?{runs:0,out:'lbw'}:m.stumped?{runs:0,out:'stumped'}:m.wide?{runs:0,wide:true}:{runs:0};}
    const p=D.pos(D.tBat),fl=S.flight([p.x,p.y,p.z],res.vel),pl=S.planField(fl,F);const by=pl.k===undefined?0:pl.k<9?idx[pl.k]:pl.k===9?kp:I.bowler;if(pl.rope)return {runs:pl.rope.six?6:4,six:pl.rope.six,four:!pl.rope.six,th:res.th};if(pl.caught)return {runs:0,out:'caught',by,th:res.th};const r=S.safeRuns(pl,.45);return r&&Math.random()<.012?{runs:r-1,out:'run out',who:'st',by,th:res.th}:{runs:r,th:res.th};}
  /* attract scene behind the menus */
  async hero(id='IND'){this.abort();this.M=null;this.clearActors();this.hold=null;this.ball?.set(0,-9,0);this.fixStumps();this.trailOn=false;const t=team(id);this.world.flagsFor(t.pri,t.acc);const a=this.addActor(new Actor(t.players[2],t,{pads:1,gloves:1,bat:1},{hi:1}));a.at(2.0,-3,-.25).play('b_nonstrike',{fade:0});const b=this.addActor(new Actor(t.players[4],t,{},{hi:1}));b.at(3.25,-4.3,-.4).play('f_hips',{fade:0});const c=this.addActor(new Actor(t.players[8],t,{},{hi:1}));c.at(.95,-4.7,-.05).play('f_idle',{fade:0,t:1});this.setCam('hero',{x:1.15,z:-3},true);this.world.u.excite.value=.12;}
  portrait(p,t,w=200,h=230){ // rendered from the same 3D heads
    this.pc=this.pc||{};if(this.pc[p.n])return this.pc[p.n];if(!this.ps){const s=this.ps=new THREE.Scene();s.add(new THREE.HemisphereLight('#ffffff','#8a6a50',1.7));const k=new THREE.DirectionalLight('#fff1dc',3.0);k.position.set(-2,3,4);const r=new THREE.DirectionalLight('#bcd4ff',1.6);r.position.set(3,2,-3);s.add(k,r);this.pcam=new THREE.PerspectiveCamera(17,w/h,.1,20);}
    const a=new Actor(p,t,{},{hi:1});a.play('f_idle',{fade:0});a.at(0,0,.16);a.tick(0);this.ps.add(a.root);this.ps.background=new THREE.Color(t.acc);const H=p.ht||1;this.pcam.position.set(0,1.62*H,2.3);this.pcam.lookAt(0,1.565*H,0);const r=this.r,z=r.getSize(new THREE.Vector2()),q=r.getPixelRatio(),sh=r.shadowMap.enabled,ex=r.toneMappingExposure;r.setPixelRatio(1);r.setSize(w,h,false);r.shadowMap.autoUpdate=false;r.toneMappingExposure=1;r.render(this.ps,this.pcam);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(this.canvas,0,0);r.shadowMap.autoUpdate=true;r.toneMappingExposure=ex;r.setPixelRatio(q);r.setSize(z.x,z.y,false);a.dispose();r.render(this.scene,this.cam);return this.pc[p.n]=c.toDataURL('image/jpeg',.86);}
}
const STP=b=>S.STUMP+(S.isSpin(b)?1.75:8.9);
export function newCup(user,overs,diff){const o=TEAMS.map(t=>t.id).filter(x=>x!==user).sort(()=>Math.random()-.5),q=[user,...o],str=id=>team(id).players.reduce((a,p)=>a+p.bat*.5+p.bowl*.4,0)/11;const win=(a,b)=>Math.random()<.5+(str(a)-str(b))/60?a:b;const s1=win(q[2],q[3]),s2=win(q[4],q[5]),s3=win(q[6],q[7]),f=win(s2,s3);const c={user,overs,diff,round:0,q,sf:[s1,s2,s3],f,opp:[q[1],s1,f]};db.set('cup',c);return c;}
