// Innings, matches, the cup, challenges, saves and the broadcast between balls.
import * as THREE from 'three';
import { Game, DIFF, Abort, sur } from './game.js';
import { Actor, store } from './actors.js';
import { sound } from './audio.js';
import { TEAMS, team, CHALLENGES } from './data.js';
import { ground } from './grounds.js';
import * as S from './sim.js';
const { clamp, rnd, pick } = S;
export const ov=b=>Math.floor(b/6)+'.'+b%6;
const db={get(k,d){try{return JSON.parse(localStorage.getItem('mk.'+k))??d;}catch{return d;}},set(k,v){try{localStorage.setItem('mk.'+k,JSON.stringify(v));}catch{}}};
export {db};

export class Match extends Game{
  innings(bt,bw){return {bt,bw,runs:0,wkts:0,balls:0,ex:0,st:0,ns:1,next:2,bowler:-1,last:-1,field:'balanced',fow:[],shots:[],part:{r:0,b:0},over:[],overs:[],ball0:0,spell:[],rev:{bat:this.M?.test?3:2,bowl:this.M?.test?3:2},
    bat:bt.players.map(p=>({r:0,b:0,f4:0,f6:0,out:null,set:this.M?.test?clamp(.07+(p.bat-50)/330,.05,.2):0,in:false})),bowl:bw.players.map(()=>({b:0,r:0,w:0}))};}
  get I(){return this.M.inns[this.M.cur];}
  begin(cfg){this.abort();const test=cfg.mode==='test';const M=this.M={test,perDay:test?cfg.overs:0,days:test?cfg.days||1:0,bowled:0,brk:0,mode:cfg.mode||'quick',user:cfg.user,overs:test?cfg.overs*(cfg.days||1):cfg.overs,diff:cfg.diff,time:cfg.time,ground:cfg.ground||'central',cur:0,inns:[],heat:.2,free:false,uc:team(cfg.user).pri,cup:cfg.cup,chal:cfg.chal};
    const A=team(cfg.first),B=team(cfg.second);
    if(cfg.chal){const c=cfg.chal,q=c.chase||c.defend,f=this.innings(B,A),i=this.innings(A,B);f.runs=q.target-1;f.balls=q.of*6;f.wkts=6;M.overs=q.of;i.runs=q.runs;i.wkts=q.wkts;i.balls=q.of*6-q.balls;i.target=q.target;i.st=q.wkts;i.ns=q.wkts+1>10?0:q.wkts+1;if(q.wkts===9){i.st=2;i.ns=9;}i.next=Math.max(q.wkts+2,3);i.solo=q.wkts;i.bat[i.st]={r:c.chase?34:28,b:c.chase?21:19,f4:3,f6:1,out:null,set:.7,in:true};i.bat[i.ns].in=true;i.overs=[];M.inns=[f,i];M.cur=1;}
    else M.inns=[this.innings(A,B)];
    this.run(cfg);}
  resume(s){this.abort();const M=this.M={...s,uc:team(s.user).pri};M.inns=s.inns.map(i=>({ball0:0,spell:[],rev:{bat:2,bowl:2},...i,bt:team(i.bt),bw:team(i.bw)}));this.run({resumed:true});}
  save(){const M=this.M;if(M.mode==='nets')return;db.set('save',{...M,inns:M.inns.map(i=>({...i,bt:i.bt.id,bw:i.bw.id}))});}
  async run(cfg){
    try{const M=this.M;sound.stopMusic();sound.ground(true);store.white=!!M.test;this.ui.show('hud');this.ui.busy(0);const G=ground(M.ground);Object.assign(S.COND,G.play);if(this.world.gid!==G.id){const k=this.token;await this.world.setGround(G.id);if(this.token!==k)throw new Abort();}this.world.setTime(M.test?this.light():M.time);this.world.ringD.visible=!M.test;this.ballLook();const u=team(M.user),o=M.inns[0].bt.id===M.user?M.inns[0].bw:M.inns[0].bt;this.world.flagsFor(u.pri,o.pri);this.ui.busy(0);await this.breathe(30);
      if(!cfg.resumed&&!cfg.chal&&M.mode!=='nets'){this.pickBowler(true);await this.cast();this.baseline();this.ui.score(this);this.setCam('fly',{T:5.5},true);this.ui.title(`${M.inns[0].bt.name} v ${M.inns[0].bw.name}`,M.cup?['Quarter-final','Semi-final','The final'][M.cup.round]:M.test?`Test match. ${M.days} day${M.days>1?'s':''}, ${M.perDay} overs a day`:`${M.overs} over${M.overs>1?'s':''} a side`,G.name);this.say('start',{text:G.hello});await this.beat(5.4);this.ui.title(null);}
      else{if(this.I.bowler<0)this.pickBowler(true);await this.cast();}
      while(true){await this.playInnings();if(M.mode==='nets')return;if(this.done())break;await this.breakTime();}
      await this.finish();
    }catch(e){if(!(e instanceof Abort)){console.error(e);this.ui.oops(e);}}}
  beat(s){this.presses.length=0;return this.until(()=>this.took('skip','hit','loft','def'),s);}
  /** balls left: in this innings, or in the whole match for a Test */
  get left(){const M=this.M;return M.overs*6-(M.test?M.bowled:this.I.balls);}
  over(){const I=this.I;return I.wkts>=10||I.next>11||!!I.dec||this.left<=0||(!!I.target&&I.runs>=I.target);}
  total(id){return this.M.inns.reduce((a,i)=>a+(i.bt.id===id?i.runs:0),0);}
  /** is the match finished now that an innings has ended? */
  done(){const M=this.M,I=this.I;if(!M.test)return M.cur===1;return this.left<=0||!!I.target||(M.cur===2&&this.total(I.bt.id)<this.total(I.bw.id));}
  /* ---- Test match clock: three sessions a day ---- */
  light(k=this.M.brk){return (this.M.time==='night'?['day','dusk','night']:['day','day','dusk'])[k%3];}
  when(){const M=this.M,k=M.brk;return {day:Math.min(M.days,Math.floor(k/3)+1),sess:['Morning','Afternoon','Evening'][k%3],left:Math.max(0,Math.ceil(((Math.floor(k/3)+1)*M.perDay*6-M.bowled)/6))};}
  lead(){const I=this.I;return this.total(I.bt.id)-this.total(I.bw.id);}
  /** lunch, tea and stumps, taken at the end of an over */
  async session(quiet){const M=this.M,I=this.I,L=M.perDay*2;
    while(M.test&&M.bowled>=(M.brk+1)*L&&this.left>0){M.brk++;for(const b of I.bat)if(b.in&&!b.out)b.set=Math.max(.05,b.set-.06);   // everyone has to play himself in again after a break
      const k=M.brk%3,d=Math.ceil(M.brk/3),n=['Stumps','Lunch','Tea'][k];if(quiet){M.pend=true;continue;}
      this.ui.phase('live');this.setCam('wide',{},true);this.say(['stumps','lunch','tea'][k]);sound.clap(.35);this.ui.title(`${n}, day ${d}`,`${I.bt.name} ${I.runs}-${I.wkts}`,this.state());await this.beat(3.2);this.ui.title(null);
      if(!k){this.save();await this.ui.scorecard(this,M.cur,`Stumps, day ${d}`,`Start day ${d+1}`);}this.world.setTime(this.light());}
    if(M.pend&&!quiet){M.pend=false;this.world.setTime(this.light());}}
  /** where the Test stands, in a few words */
  state(){const M=this.M,I=this.I,l=this.lead();if(I.target)return `Need ${Math.max(0,I.target-I.runs)} more to win`;if(!M.cur)return 'First innings';return l>0?`Lead by ${l}`:l<0?`Trail by ${-l}`:'Scores level';}
  /** the pitch wears and the ball ages in a Test */
  wear(){const M=this.M,I=this.I,P=ground(M.ground).play;if(!M.test)return;if(I.balls-I.ball0>=480&&I.balls%6===0){I.ball0=I.balls;this.ui.note('New ball taken');}const a=(I.balls-I.ball0)/6,u=M.bowled/(M.overs*6);S.COND.sw=P.sw*(a<12?1.3:a<25?1.08:.86);S.COND.tn=P.tn*(.92+.55*u);S.COND.bo=P.bo*(1+(Math.random()-.5)*.16*u);S.COND.gr=P.gr;}
  /** Test batting: see off the good ball, cash in once settled, hurry only when the match needs it */
  aggrTest(){const I=this.I,b=I.bat[I.st],L=this.left;let a=.20+.20*b.set-.012*I.wkts+.46*this.brisk;if(I.target){const r=(I.target-I.runs)/Math.max(1,L)*6;a=r>13?.12:clamp(.16+r/14,.16,.85);}else if(this.M.cur===2&&this.lead()>40)a+=.14+.2*(1-L/(this.M.overs*6));else if(!this.M.cur&&L<this.M.overs*3.4)a+=.12;return clamp(a,.08,.9);}
  /** how the computer bats in a Test. Short Tests have livelier pitches, or nobody would ever get twenty wickets */
  testBat(){const M=this.M;if(!M.test)return {};const h=this.brisk;return {pat:clamp(1-this.aggr()*1.3,.1,1)*.62*(1-h),err:1.25+.56*h+Math.max(0,h-.55)*.95,air:clamp(this.I.bat[this.I.st].set*1.2+.25+.4*h,.3,1)};}
  /** how hurried this Test is: 1 for thirty overs in all, 0 for a full five days of ninety */
  get brisk(){return clamp(1-Math.log(this.M.overs/30)/Math.log(15),0,1);}
  /** should the computer captain close the innings? */
  wantsDec(){const M=this.M,I=this.I,T=M.overs*6,L=this.left;if(I.target||!I.balls||I.wkts>=9)return false;
    const h=this.brisk;if(!M.cur)return M.bowled>T*(.42-.16*h)&&I.runs>T/6*(.9+.3*h)||M.bowled>T*(.48-.13*h);if(M.cur===1)return this.lead()>(h>.6?-12:10)&&M.bowled>T*(.64-.10*h);return this.lead()>L/6*(3.5+1.0*h)+10-4*h&&L>T*.08;}
  declare(){const I=this.I;I.dec=true;}
  async playInnings(){
    const M=this.M;let I=this.I;I.bat[I.st].in=I.bat[I.ns].in=true;this.ui.score(this);if(this.ready!==I.bw)await this.cast();
    if(M.mode!=='nets'&&!I.balls){await this.lowerBatters();}
    while(!this.over()){
      if(I.balls%6===0&&I.lastOver!==I.balls){await this.session();
        if(M.test&&!this.userBats&&this.wantsDec()){I.dec=true;this.say('declare');this.ui.title(`${I.bt.name} declare`,`${I.runs}-${I.wkts}`,this.state());this.setCam('wide',{},true);await this.beat(3);this.ui.title(null);break;}
        I.lastOver=I.balls;I.over=[];if(this.userBowls&&M.mode!=='nets'){this.pickBowler();await this.chooseBowler();}else if(I.balls||I.bowler<0)this.pickBowler();I.spell.push(I.bowler);}
      const pp=this.rule();if(I.pn!==undefined&&I.pn!==pp.n&&M.mode!=='nets'){this.say('ppend');this.ui.note(pp.n?`${pp.name}: ${pp.max} men can go out`:'Powerplay over: five men can go out');}I.pn=pp.n;
      this.ui.score(this);const o=await this.deliver();if(this.sim)await this.fastForward();else{const e=this.apply(o);await this.present(o,e);}
      M.heat=this.heat();this.save();
    }
  }
  heat(){const M=this.M,I=this.I,l=this.left;if(M.test){const s=I.bat[I.st].set;return clamp(.12+.15*s+(I.target?.3*(1-Math.min(1,(I.target-I.runs)/120)):0)+(l<90?.2:0),.1,.9);}let h=.2+.25*I.balls/(M.overs*6);if(M.cur===1&&l>0){const rr=(I.target-I.runs)/l*6;if(l<=18)h+=clamp(1-Math.abs(rr-10)/12,0,1)*.6;}return clamp(h,.15,1);}
  /* bowlers */
  eligible(){const I=this.I,q=this.M.test?1e5:Math.max(1,Math.ceil(this.M.overs/5));let L=I.bw.players.map((p,i)=>i).filter(i=>I.bw.players[i].bowl>=66&&i!==I.last&&I.bowl[i].b<q*6);if(!L.length)L=I.bw.players.map((p,i)=>i).filter(i=>I.bw.players[i].bowl>20&&i!==I.last&&I.bw.players[i].role!=='Keeper');return L;}
  pickBowler(first){const M=this.M,I=this.I,o=Math.floor(I.balls/6),L=this.eligible();if(first&&I.bowler>=0)return;const w=i=>{const p=I.bw.players[i],sp=S.isSpin(p);if(M.test){const a=(I.balls-I.ball0)/6,tired=I.spell.slice(-14).filter(x=>x===i).length,age=M.bowled/(M.overs*6);return p.bowl+(sp?(a<10?-16:-3+14*age):(a<12?10:a<22?2:-3))-tired*3.1+I.bowl[i].w*1.2+rnd(-7,7);}const d=o/M.overs;return p.bowl+(d<.25||d>.75?(sp?-14:8):(sp?10:0))+rnd(-8,8);};I.last=I.bowler;const E=first?L:this.eligible();I.bowler=E.sort((a,b)=>w(b)-w(a))[0];
    if(I.bw.id!==M.user||this.auto){if(M.test){const p=I.bw.players[I.bowler],sp=S.isSpin(p),a=(I.balls-I.ball0)/6,st=I.bat[I.st].set;I.round=Math.random()<.2;I.field=I.target&&I.target-I.runs>0&&(I.target-I.runs)/Math.max(6,this.left)*6>5?'defend':st<.35||a<12?(sp&&Math.random()<.6?'close':'attack'):sp?'spin':'balanced';return;}const p=I.bw.players[I.bowler],d=o/M.overs,P1=this.rule().n===1;I.round=Math.random()<(S.isSpin(p)?.3:.15);I.field=P1?(Math.random()<.5?'attack':'pp'):S.isSpin(p)?'spin':d<.2&&M.overs>5?'attack':(d>.7||M.overs<=5)?'defend':'balanced';if(M.cur===1&&I.target-I.runs<14&&I.wkts<8&&M.overs*6-I.balls>6)I.field='balanced';}}
  async chooseBowler(){const I=this.I,L=this.eligible();this.setCam('wide',{},true);const c=await this.ui.bowlers(this,L.includes(I.bowler)?L:[I.bowler,...L]);if(c!=null)I.bowler=c;if(!L.includes(I.bowler)&&!L.length)I.bowler=I.bowler;}
  /* scoring */
  apply(o,quiet){
    const M=this.M,I=this.I,b=I.bat[I.st],w=I.bowl[I.bowler],e={};const st=I.st;let legal=!o.noball&&!o.wide,sym=''+(o.runs||'·');
    if(o.noball){I.runs++;I.ex++;w.r++;sym='nb'+(o.runs||'');}if(o.wide){I.runs+=1;I.ex++;w.r++;sym='wd';}
    else{b.b++;}
    const r0=b.r;I.runs+=o.runs||0;b.r+=o.runs||0;w.r+=o.runs||0;I.part.r+=(o.runs||0)+(legal?0:1);if(legal)I.part.b++;if(o.four)b.f4++;if(o.six)b.f6++;
    if(M.test){ // confidence: built ball by ball with good strokes, dented by a play and miss
      const q=o.res,c0=b.set,own=!quiet&&I.bt.id===M.user;let d=0;   // played by hand it builds slowly; the computer's own batting is quicker to settleif(q&&!o.wide){const df=q.shot==='defend'||q.shot==='backdef';d=q.left?.005:q.edge?-.055:!q.hit?-.03:q.tag==='Perfect'?own?(df?.012:.018):(df?.022:.042):q.tag==='Good'?own?(df?.010:.013):(df?.018:.030):q.tq>.5?.006:-.012;}
      if(!o.out)b.set=clamp(b.set+d+(own?.5:1)*((o.runs||0)*.004+(o.four||o.six?.016:0)),.03,1);b.dc=b.set-c0;}
    else if(!o.wide&&!o.out)b.set=clamp(b.set+.045+(o.runs||0)*.022,0,1);if(o.th!==undefined&&!o.wide)I.shots.push([Math.round(o.th),o.runs||0,o.out?1:0,this.hand||1]);
    if(b.r>=50&&r0<50)e.fifty=true;if(b.r>=100&&r0<100)e.hundred=true;
    if((o.runs||0)%2)[I.st,I.ns]=[I.ns,I.st];
    if(o.out&&M.mode!=='nets'){const bn=sur(I.bw.players[I.bowler]),f=o.by!==undefined?sur(I.bw.players[o.by]):'',oi=o.out==='run out'?(o.who==='st'?st:(st===I.st?I.ns:I.st)):st;const how={bowled:'b '+bn,caught:o.by===I.bowler?'c & b '+bn:`c ${f} b ${bn}`,lbw:'lbw b '+bn,stumped:`st ${sur(this.kpP())} b ${bn}`,'run out':`run out (${f})`}[o.out];
      I.bat[oi].out=how;if(o.out!=='run out')w.w++;I.wkts++;sym='W';e.wicket=oi;I.fow.push([I.runs,I.wkts,ov(I.balls+(legal?1:0)),sur(I.bt.players[oi])]);I.part={r:0,b:0};
      const nx=I.next<=10?I.next:-1;I.next++;e.nextIn=nx;if(nx>=0){I.bat[nx].in=true;if(I.st===oi)I.st=nx;else I.ns=nx;}else I.wkts=10;if(o.crossed&&nx>=0)[I.st,I.ns]=[I.ns,I.st];
      if(I.solo!==undefined&&I.wkts>=10)I.wkts=10;}
    else if(o.out)sym='W';
    if(o.noball)M.nbSt=st;
    if(legal){I.balls++;w.b++;if(M.test)M.bowled++;}M.free=!M.test&&(!!o.noball||(M.free&&!legal));I.over.push(sym);
    const oi=Math.floor((I.balls-(legal?1:0))/6);(I.overs[oi]=I.overs[oi]||{r:0,w:0}).r+=(o.runs||0)+(o.noball||o.wide?1:0);if(o.out)I.overs[oi].w++;
    if(legal&&I.balls%6===0){[I.st,I.ns]=[I.ns,I.st];e.over=true;}
    if(!quiet)this.board();return e;}
  kpP(){return this.I.bw.players.find(p=>p.role==='Keeper');}
  board(big){const M=this.M,I=this.I;if(big)return this.world.board(big);const l=this.left;this.world.board({title:I.bt.name,score:`${I.runs}-${I.wkts}`,overs:ov(I.balls)+' ov',line:M.mode==='nets'?'Net session':M.test?this.state():M.cur===1&&l>0&&I.runs<I.target?`Need ${I.target-I.runs} off ${l}`:`${sur(I.bt.players[I.st])} ${I.bat[I.st].r}`});}
  /* what the viewer sees after the ball */
  async present(o,e){
    const M=this.M,I=this.I,D=o.D,u=this.world.u,bat=this.sA,isUserBat=I.bt.id===M.user;this.ui.score(this);const last=this.over();
    const t0=this.tRel-.35;
    if(o.noball){this.ump.play('u_noball');this.ui.note(M.test?'No ball':'No ball. Free hit next');M.test||this.say('noball');await this.beat(1.1);}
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
      if(this.set.replays!==false&&D&&!o.drs)await this.playReplay(t0,(o.tEv||this.t)+(o.out==='caught'?Math.min(4,(o.F?.n||60)/60):o.runout?2.3:.9),[o.out==='bowled'?{v:'keeper',hand:this.hand}:o.out==='caught'&&man&&!o.behind?{v:'man',a:man}:{v:'side',hand:this.hand}]);
      const oa=[this.sA,this.sB].find(a=>a.idx===oi)||this.sA;oa.play('b_dejected',{fade:.3});this.setCam('close',{a:oa,d:3.1,off:-.45,h:1.5},true);this.ui.lower(op,I.bt,`${bs.r}`,`${bs.b} ball${bs.b===1?'':'s'}`,bs.out);await this.beat(2.6);this.ui.lower(null);
      if(!last&&e.nextIn>=0){this.swapIn(oi,e.nextIn);const na=[this.sA,this.sB].find(a=>a.idx===e.nextIn);this.baselineLite();na.at(3,-14,-.5).play('b_walk',{fade:0});this.goto(na,.5,-9.4,1.5,()=>na.play('b_nonstrike',{fade:.3}),'b_walk');this.setCam('close',{a:na,d:3.0,off:.3,h:1.45},true);const p=I.bt.players[e.nextIn];this.ui.lower(p,I.bt,'New batter',p.lh?'Left hand':'Right hand',p.quirk||'');await this.beat(2.3);this.ui.lower(null);this.stop(na);}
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
  async lowerBatters(){const I=this.I;for(const i of[I.st]){const a=this.sA,p=I.bt.players[i];this.baseline();this.setCam('close',{a,d:3.0,off:-.9,h:1.4,ly:1.25},true);this.ui.lower(p,I.bt,'On strike',p.lh?'Left hand':'Right hand',I.target?`Chasing ${I.target}`:p.quirk||'Opening the batting');await this.beat(2.4);this.ui.lower(null);}}
  /* innings break, result */
  async breakTime(){const M=this.M,I=this.I;if(M.test)return this.breakTest();const n=this.innings(I.bw,I.bt);n.target=I.runs+1;M.inns.push(n);this.ui.phase('live');this.setCam('wide',{},true);await this.ui.scorecard(this,0,`${n.bt.name} need ${n.target} to win`,'Start the chase');M.cur=1;M.free=false;M.lastType=M.prevType=null;this.pickBowler(true);await this.cast();this.save();}
  /** follow-on lead under Law 14: it depends on how many days the match has */
  get followOn(){return [75,75,100,150,150,200][Math.min(5,this.M.days)];}
  async breakTest(){const M=this.M,I=this.I,c=M.cur,A=M.inns[0].bt,B=M.inns[0].bw;let bt=I.bw,head;this.ui.phase('live');this.setCam('wide',{},true);
    if(c===1&&-this.lead()>=this.followOn){const d=-this.lead(),f=A.id===M.user?await this.ui.choose(`${B.name} trail by ${d}`,'You can make them bat again straight away. That is the follow-on.','Enforce the follow-on','Bat again yourself'):this.left<M.overs*3.4||Math.random()<.6;if(f){bt=B;this.say('follow');}}
    const bw=bt===A?B:A,n=this.innings(bt,bw);M.inns.push(n);const l=this.total(bt.id)-this.total(bw.id);if(c===2)n.target=1-l;
    head=c===2?`${bt.name} need ${n.target} to win`:l<0?`${bt.name} trail by ${-l}`:l>0?`${bt.name} lead by ${l}`:`${bt.name} start level`;
    await this.ui.scorecard(this,c,head,bt.id===M.user?'Go out to bat':'Take the field');M.cur=c+1;M.free=false;M.lastType=M.prevType=null;this.pickBowler(true);await this.session();await this.cast();this.save();}
  result(){if(this.M.test)return this.resultTest();const M=this.M,[a,b]=M.inns;if(b.runs>=b.target){const w=10-b.wkts,l=M.overs*6-b.balls;return {win:b.bt.id,text:`${b.bt.name} win by ${w} wicket${w===1?'':'s'}`,sub:`${l} ball${l===1?'':'s'} to spare`};}if(b.runs===b.target-1)return {win:null,text:'Scores level. It is a tie!',sub:''};const d=b.target-1-b.runs;return {win:a.bt.id,text:`${a.bt.name} win by ${d} run${d===1?'':'s'}`,sub:''};}
  resultTest(){const M=this.M,I=this.I,X=I.bt,Y=I.bw,l=this.lead();
    if(I.target){if(I.runs>=I.target){const w=10-I.wkts;return {win:X.id,text:`${X.name} win by ${w} wicket${w===1?'':'s'}`,sub:`${Math.floor(this.left/6)} overs to spare`};}
      if(I.wkts>=10||I.next>11)return l===0?{win:null,text:'Scores level. It is a tie!',sub:''}:{win:Y.id,text:`${Y.name} win by ${-l} run${l===-1?'':'s'}`,sub:''};}
    else if(M.cur===2&&l<0&&(I.wkts>=10||I.dec||I.next>11))return {win:Y.id,text:`${Y.name} win by an innings and ${-l} run${l===-1?'':'s'}`,sub:''};
    return {win:null,draw:true,text:'The match is drawn',sub:I.target?`${X.name} were ${I.target-I.runs} short`:this.state()};}
  mom(win){let best=null;for(const I of this.M.inns){I.bat.forEach((x,i)=>{const s=x.r*1.05+x.f6*2+(I.bt.id===win?8:0)-(this.M.chal?0:0);best=!best||s>best.s?{s,p:I.bt.players[i],t:I.bt,l:`${x.r} off ${x.b}`}:best;});I.bowl.forEach((x,i)=>{const s=x.w*22-x.r*.35+(I.bw.id===win&&x.w?8:0);if(!best||s>best.s)best={s,p:I.bw.players[i],t:I.bw,l:`${x.w} for ${x.r}`};});}return best;}
  async finish(){
    const M=this.M,R=this.result(),won=R.win===M.user;db.set('save',null);this.ui.phase('live');this.say(R.draw?'draw':'win');this.board({big:won?'WON':'END',col:won?'#e2341d':'#17120c'});const u=this.world.u;u.excite.value=won?1:.4;u.wave.value=won?.9:0;
    const stats=db.get('stats',{p:0,w:0,hs:0,six:0});stats.p++;if(won)stats.w++;for(const I of M.inns)if(I.bt.id===M.user){I.bat.forEach(b=>{stats.hs=Math.max(stats.hs,M.chal?0:b.r);stats.six+=b.f6;});}db.set('stats',stats);
    // the winners celebrate in the middle
    this.tasks.clear();this.hold=null;this.ball.set(0,-9,0);this.fixStumps();const W=team(R.win||M.user);this.clearActors();for(let i=0;i<8;i++){const a=this.addActor(new Actor(W.players[i],W,{cap:i%3===1}));a.setHand(W.players[i].lh&&i%2===0);a.at((i%4-1.5)*1.25+(i>3?.6:0),2-(i>3?1.4:0),.0).play(won||R.win?(i%3===2?'c_fist':'c_jump'):'c_clap',{fade:0,t:rnd(.8)});if(i%3===0)await this.breathe();}
    this.cmode={n:'fixed'};this.setCam('close',{a:this.actors[1],d:5.6,off:.15,h:1.6,ly:1.0},true);for(const a of this.actors)a.root.visible=true;sound.roar(R.win?1:.5);if(R.win){sound.dhol(4,.55);for(let i=0;i<3;i++)setTimeout(()=>this.confetti(80,new THREE.Vector3(0,5.5,3)),i*900);}
    this.ui.title(R.text,R.sub);const cf=()=>{if(Math.random()<.05&&won)this.confetti(3,new THREE.Vector3(rnd(-3,3),5,3));};this.tasks.add(cf);await this.beat(4.5);this.ui.title(null);
    if(M.chal&&won){const d=db.get('chal',{});d[M.chal.id]=1;db.set('chal',d);}
    let cup=null;if(M.cup){cup=db.get('cup',null);if(cup){cup.res=cup.res||[];if(won){cup.round++;if(cup.round>2)cup.champ=true;}else if(R.win)cup.out=true;db.set('cup',cup);}}
    await this.ui.result(this,R,this.mom(R.win),won,cup);
  }
  /* skip ahead without watching */
  async fastForward(){const M=this.M,I=this.I;this.sim=false;this.tasks.clear();this.hold=null;let g=0;const all=this.simAll,brk=M.brk;if(I.bowler<0)this.pickBowler(true);while(!this.over()&&g++<4000){if(I.balls%6===0&&I.lastOver!==I.balls){if(all!==true&&all!=='sess'&&g>1)break;await this.session(true);if(all==='sess'&&M.brk!==brk){M.brk--;M.pend=false;break;}if(M.test&&I.bt.id!==M.user&&this.wantsDec()){I.dec=true;break;}I.lastOver=I.balls;I.over=[];if(I.balls)this.pickBowler();I.spell.push(I.bowler);}this.wear();this.apply(this.quick(),true);if(g%60===0)await this.breathe();}
    this.simAll=false;this.board();this.sA=null;this.ui.score(this);if(!this.over()&&this.ready===I.bw)this.syncAll();}
  syncAll(){for(const a of this.actors.filter(a=>a.gear.bat)){a.dispose();}this.actors=this.actors.filter(a=>!a.gear.bat);this.rec.length=0;this.sA=this.batter(this.I.st);this.sB=this.batter(this.I.ns);}
  quick(){const o=this.quick0();o.res=this.qres;return o;}
  quick0(){const M=this.M,I=this.I,bw=I.bw.players[I.bowler],bat=I.bt.players[I.st],hand=bat.lh?-1:1,rootX=hand*.3,ub=I.bt.id===M.user,sk=ub?1-DIFF[M.diff].ai*.6:DIFF[M.diff].ai,F=S.fieldPos(this.fset(),hand).map(f=>({...f,skill:76}));F.push({x:0,z:-STP(bw),skill:86,keeper:true},{x:-.5,z:6.5,skill:58});this.hand=hand;const idx=I.bw.players.map((p,i)=>i).filter(i=>i!==I.bowler&&I.bw.players[i].role!=='Keeper'),kp=I.bw.players.findIndex(p=>p.role==='Keeper');
    const a=S.aiBowl({bowler:bw,over:Math.floor(I.balls/6),overs:M.test?1e4:M.overs,hand,diff:.5}),D=S.makeDelivery({bowler:bw,...a}),c=S.aiBat({D,bat,hand,rootX,aggr:this.aggr(),settled:I.bat[I.st].set,skill:sk,fielders:F,...this.testBat()}),res=S.playShot({D,shot:c.shot,theta:c.theta,e:c.e,bat,hand,rootX,settled:I.bat[I.st].set,nerves:M.test?1.3-.7*I.bat[I.st].set:1,freePower:M.test?S.testLoft(I.bat[I.st].set+(ub?0:.22)):1});this.qres=res;
    if(!res.hit){const m=S.missed({D,shot:c.shot,hand,rootX,res,test:M.test});return m.bowled?{runs:0,out:'bowled'}:m.pad&&!m.nick&&!m.track.dead&&(!m.track.call||Math.random()<.45)?{runs:0,out:'lbw'}:m.stumped?{runs:0,out:'stumped'}:m.wide?{runs:0,wide:true}:{runs:0};}
    const p=D.pos(D.tBat),fl=S.flight([p.x,p.y,p.z],res.vel),pl=S.planField(fl,F);const by=pl.k===undefined?0:pl.k<9?idx[pl.k]:pl.k===9?kp:I.bowler;if(pl.rope)return {runs:pl.rope.six?6:4,six:pl.rope.six,four:!pl.rope.six,th:res.th};if(pl.caught)return {runs:0,out:'caught',by,th:res.th};const r=S.safeRuns(pl,.45);return r&&Math.random()<(M.test?.005:.012)?{runs:r-1,out:'run out',who:'st',by,th:res.th}:{runs:r,th:res.th};}
  /* attract scene behind the menus */
  async hero(id='IND'){this.abort();this.M=null;store.white=false;this.ballLook();if(this.world.ringD)this.world.ringD.visible=true;sound.ground(false);this.clearActors();this.hold=null;this.ball?.set(0,-9,0);this.fixStumps();this.trailOn=false;const t=team(id);this.world.flagsFor(t.pri,t.acc);const a=this.addActor(new Actor(t.players[2],t,{pads:1,gloves:1,bat:1},{hi:1}));a.at(2.0,-3,-.25).play('b_nonstrike',{fade:0});const b=this.addActor(new Actor(t.players[4],t,{},{hi:1}));b.at(3.25,-4.3,-.4).play('f_hips',{fade:0});const c=this.addActor(new Actor(t.players[8],t,{},{hi:1}));c.at(.95,-4.7,-.05).play('f_idle',{fade:0,t:1});this.setCam('hero',{x:1.15,z:-3},true);this.world.u.excite.value=.12;}
  portrait(p,t,w=200,h=230){ // rendered from the same 3D heads
    this.pc=this.pc||{};const ck=p.n+(store.white?'W':'');if(this.pc[ck])return this.pc[ck];if(!this.ps){const s=this.ps=new THREE.Scene();s.add(new THREE.HemisphereLight('#ffffff','#8a6a50',1.7));const k=new THREE.DirectionalLight('#fff1dc',3.0);k.position.set(-2,3,4);const r=new THREE.DirectionalLight('#bcd4ff',1.6);r.position.set(3,2,-3);s.add(k,r);this.pcam=new THREE.PerspectiveCamera(17,w/h,.1,20);}
    const a=new Actor(p,t,{},{hi:1});a.play('f_idle',{fade:0});a.at(0,0,.16);a.tick(0);this.ps.add(a.root);this.ps.background=new THREE.Color(t.acc);const H=p.ht||1;this.pcam.position.set(0,1.62*H,2.3);this.pcam.lookAt(0,1.565*H,0);const r=this.r,z=r.getSize(new THREE.Vector2()),q=r.getPixelRatio(),sh=r.shadowMap.enabled,ex=r.toneMappingExposure;r.setPixelRatio(1);r.setSize(w,h,false);r.shadowMap.autoUpdate=false;r.toneMappingExposure=1;r.render(this.ps,this.pcam);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(this.canvas,0,0);r.shadowMap.autoUpdate=true;r.toneMappingExposure=ex;r.setPixelRatio(q);r.setSize(z.x,z.y,false);a.dispose();r.render(this.scene,this.cam);return this.pc[ck]=c.toDataURL('image/jpeg',.86);}
}
const STP=b=>S.STUMP+(S.isSpin(b)?1.75:8.9);
export function newCup(user,overs,diff){const o=TEAMS.map(t=>t.id).filter(x=>x!==user).sort(()=>Math.random()-.5),q=[user,...o],str=id=>team(id).players.reduce((a,p)=>a+p.bat*.5+p.bowl*.4,0)/11;const win=(a,b)=>Math.random()<.5+(str(a)-str(b))/60?a:b;const s1=win(q[2],q[3]),s2=win(q[4],q[5]),s3=win(q[6],q[7]),f=win(s2,s3);const c={user,overs,diff,round:0,q,sf:[s1,s2,s3],f,opp:[q[1],s1,f]};db.set('cup',c);return c;}
