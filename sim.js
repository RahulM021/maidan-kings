// Pure cricket maths: no rendering here, so the same code runs the live game and quick simulations.
// World axes: x = across, y = up, z = along the pitch. Striker's stumps at z=-10.06, bowler's at +10.06.
export const G=9.81, R=.036, STUMP=10.06, CREASE=8.84, RX=66, RZ=71, STANCE_Z=-8.95, SWING=.18, LEAD=.12;
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t, hyp=Math.hypot;
export const rnd=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a);
export const gauss=()=>{let u=0;for(let i=0;i<6;i++)u+=Math.random();return (u-3)/.707;};
export const pick=a=>a[Math.floor(Math.random()*a.length)];
const curve=(x,pts)=>{if(x<=pts[0][0])return pts[0][1];for(let i=1;i<pts.length;i++)if(x<=pts[i][0])return lerp(pts[i-1][1],pts[i][1],(x-pts[i-1][0])/(pts[i][0]-pts[i-1][0]));return pts[pts.length-1][1];};

/* ---------------- deliveries ---------------- */
// sw = swing in the air, tn = movement off the pitch (metres at the bat). Negative is away from a right-hander.
const FAST=[
 {id:'stock',name:'Quick one',sw:0,tn:-.03,v:1,hint:'Straight and fast'},
 {id:'out',name:'Outswinger',sw:-.42,tn:-.05,v:.96,hint:'Curves away'},
 {id:'in',name:'Inswinger',sw:.42,tn:.05,v:.96,hint:'Curves in'},
 {id:'cut',name:'Off cutter',sw:0,tn:.24,v:.90,hint:'Grips and nips in'},
 {id:'slow',name:'Slower ball',sw:0,tn:.05,v:.70,hint:'Kills the timing'} ];
const OFF=[
 {id:'off',name:'Off break',sw:-.10,tn:.42,v:1,hint:'Turns in'},
 {id:'arm',name:'Arm ball',sw:-.16,tn:-.03,v:1.10,hint:'Skids straight on'},
 {id:'other',name:'The other one',sw:.05,tn:-.34,v:.97,hint:'Turns the wrong way'},
 {id:'top',name:'Top spinner',sw:0,tn:.03,v:.96,hop:1.35,hint:'Dips and jumps'},
 {id:'float',name:'Floater',sw:-.18,tn:.30,v:.80,hint:'Slow, tempting loop'} ];
const LEG=[
 {id:'leg',name:'Leg break',sw:.12,tn:-.46,v:1,hint:'Turns away'},
 {id:'goog',name:'Googly',sw:.0,tn:.40,v:.98,hint:'Turns in, looks the same'},
 {id:'flip',name:'Flipper',sw:0,tn:0,v:1.16,hop:.55,hint:'Stays low, hurries on'},
 {id:'top',name:'Top spinner',sw:0,tn:-.02,v:.96,hop:1.35,hint:'Dips and jumps'},
 {id:'float',name:'Floater',sw:.18,tn:-.34,v:.80,hint:'Slow, tempting loop'} ];
export const typesFor=p=>p.style==='off'?OFF:p.style==='leg'?LEG:FAST;
export const isSpin=p=>p.style==='off'||p.style==='leg';
export const lengthName=L=>L<1.3?'full toss':L<2.9?'yorker':L<5.2?'full':L<7.9?'good length':L<10.6?'short':'bouncer';

/** Build a delivery that pitches at (tx, L metres in front of the striker's stumps). */
/* how the pitch and outfield of the current ground play */
export const COND={sw:1,tn:1,bo:1,gr:1};
export function makeDelivery({bowler,type,tx,L,scale=.6,side=-1,rel}){
  const spin=isSpin(bowler), arm=bowler.lh?-1:1, kmh=bowler.kmh*type.v*(1+gauss()*.008), v=kmh/3.6*scale*(spin?1.52:1);
  const x0=rel?rel[0]:side*(spin?.62:.72), y0=rel?rel[1]:2.12, z0=rel?rel[2]:8.7;
  const skill=.75+bowler.bowl/200, sw=type.sw*arm*skill*(spin?.8:1)*COND.sw, tn=type.tn*arm*skill*COND.tn;
  L=Math.max(.2,L);const zb=-STUMP+L, tb=(z0-zb)/v, vy=(R-y0+.5*G*tb*tb)/tb, ax=2*sw*2/(tb*tb)*.5, vx=(tx-x0-.5*ax*tb*tb)/tb;
  const v2=v*(spin?.90:.885), zc=-9.0, full=zb<zc+.25, t2=Math.max(.05,(zb-zc)/v2);
  let h=curve(L,[[1.6,.10],[2.6,.17],[4,.36],[6,.66],[7.5,.90],[9,1.18],[10.6,1.50],[12,1.78],[14,1.55]])*(spin?.80:1)*COND.bo*(type.hop?lerp(1,type.hop,.55):1);
  const vy2=full?1.1:(h-R+.5*G*t2*t2)/t2, vx2=full?0:((vx+ax*tb)*.35*t2+tn)/Math.max(t2,.22)*(t2<.22?.6:1);
  const D={bowler,type,kmh,tx,L,tb,zb,v,v2,full,spin,x0,y0,z0,sw,tn,
    pos(t,o={}){
      if(t<=tb){o.x=x0+vx*t+.5*ax*t*t;o.y=y0+vy*t-.5*G*t*t;o.z=z0-v*t;}
      else{let u=t-tb;o.x=tx+vx2*u;o.z=zb-v2*u;let y=R+vy2*u-.5*G*u*u;
        if(y<R){const tl=2*vy2/G,w=u-tl;y=R+Math.max(0,vy2*.45*w-.5*G*w*w);}o.y=y;}
      return o;},
    tAt(z){return z>=zb?(z0-z)/v:tb+(zb-z)/v2;}};
  D.tBat=D.tAt(-8.42);D.tStump=D.tAt(-STUMP);const p=D.pos(D.tBat),s=D.pos(D.tStump);
  D.bx=p.x;D.by=p.y;D.sx=s.x;D.sy=s.y;D.hitsStumps=Math.abs(s.x)<.145&&s.y<.745;D.tKeep=D.tAt(-STUMP-(spin?1.5:8.5));
  return D;
}
/* ---------------- shots ---------------- */
// line: distance to the off side of the batter's middle stump guard; h: ball height at the bat
export const SHOTS={
  straight:{clip:'s_straight',name:'Straight drive',line:[-.22,.34],h:[0,.82],th:[-14,24],p:1},
  ondrive:{clip:'s_ondrive',name:'On drive',line:[-.35,.26],h:[0,.82],th:[-42,-10],p:1},
  cover:{clip:'s_cover',name:'Cover drive',line:[.02,.75],h:[0,.84],th:[22,66],p:1},
  square:{clip:'s_square',name:'Square drive',line:[.12,1.0],h:[0,.80],th:[62,116],p:1},
  flick:{clip:'s_flick',name:'Flick',line:[-.60,.24],h:[.05,.95],th:[-112,-32],p:.96},
  cut:{clip:'s_cut',name:'Cut',line:[.20,1.05],h:[.42,1.40],th:[56,122],p:1.03},
  latecut:{clip:'s_latecut',name:'Late cut',line:[.05,1.0],h:[.20,1.40],th:[108,180],p:.86},
  pull:{clip:'s_pull',name:'Pull',line:[-.55,.42],h:[.72,1.75],th:[-150,-30],p:1.04},
  sweep:{clip:'s_sweep',name:'Sweep',line:[-.60,.30],h:[0,.70],th:[-150,-62],p:.95},
  glance:{clip:'s_glance',name:'Leg glance',line:[-.65,.16],h:[.05,1.2],th:[-180,-100],p:.84},
  punch:{clip:'s_punch',name:'Back-foot punch',line:[-.25,.60],h:[.6,1.45],th:[-34,62],p:.96},
  defend:{clip:'s_defend',name:'Defence',line:[-.35,.5],h:[0,.9],th:[-35,35],p:.2},
  backdef:{clip:'s_backdef',name:'Back-foot defence',line:[-.35,.5],h:[.5,1.4],th:[-35,35],p:.2},
  loft:{clip:'s_loft',name:'Lofted drive',line:[-.32,.42],h:[.02,1.15],th:[-28,30],p:1.02,air:1},
  inout:{clip:'s_inout',name:'Inside-out',line:[-.05,.8],h:[.02,1.10],th:[24,92],p:.99,air:1},
  slog:{clip:'s_slog',name:'Slog over leg',line:[-.6,.30],h:[.08,1.10],th:[-122,-26],p:1.05,air:1},
  slogsweep:{clip:'s_sweep',name:'Slog sweep',line:[-.6,.30],h:[0,.75],th:[-140,-60],p:1.02,air:1},
  hook:{clip:'s_hook',name:'Hook',line:[-.6,.45],h:[.80,1.95],th:[-180,-28],p:1.05,air:1},
  upper:{clip:'s_cut',name:'Upper cut',line:[.05,1.05],h:[.60,1.75],th:[56,180],p:.96,air:1},
  // unorthodox: higher reward, tighter timing
  reverse:{clip:'s_reverse',name:'Reverse sweep',line:[-.45,.55],h:[0,.80],th:[64,152],p:1.02,odd:1},
  switch:{clip:'s_switch',name:'Switch hit',line:[-.55,.40],h:[.05,1.15],th:[26,112],p:1.08,air:1,odd:1},
  revramp:{clip:'s_revramp',name:'Reverse ramp',line:[-.30,.60],h:[.05,1.45],th:[112,180],p:.88,air:1,odd:1},
  scoop:{clip:'s_scoop',name:'Ramp',line:[-.45,.40],h:[.05,1.45],th:[-180,-134],p:.88,air:1,odd:1},
  lap:{clip:'s_lap',name:'Lap over leg',line:[-.35,.70],h:[.05,1.15],th:[-150,-84],p:.98,air:1,odd:1},
  whip:{clip:'s_whip',name:'Overhead whip',line:[-.45,.34],h:[0,.80],th:[-86,32],p:1.10,air:1,odd:1},
  tennis:{clip:'s_tennis',name:'Tennis smash',line:[-.45,.60],h:[.80,1.85],th:[-60,60],p:1.05,air:1,odd:1},
  charge:{clip:'s_charge',name:'Down the pitch',line:[-.40,.50],h:[.05,1.05],th:[-32,32],p:1.10,air:1,odd:1},
  leave:{clip:'b_leave',name:'Leave',line:[-9,9],h:[0,9],th:[0,0],p:0} };
const out=(v,[a,b])=>v<a?a-v:v>b?v-b:0;
export const suit=(s,line,h)=>Math.exp(-((out(line,s.line)/.20)**2+(out(h,s.h)/.24)**2));
/** Which stroke does this input mean? theta: degrees, 0 = back past the bowler, + = off side, null = no direction chosen.
 *  The direction always decides the stroke, so the ball leaves the way the player asked. */
export function chooseShot(kind,theta,line,h,spin){
  if(kind==='defend') return h>.85?'backdef':'defend';
  const t=theta;
  if(kind==='odd'){
    if(t===null) return h>1.0?'tennis':line>.32?'reverse':h<.45?'whip':'charge';
    if(t>=-30&&t<=32) return h>.95?'tennis':h<.42?'whip':'charge';
    if(t>32&&t<=62) return h>1.1?'tennis':'switch';
    if(t>62&&t<=112) return h>1.05?'upper':spin||h<.55?'reverse':'switch';
    if(t>112) return h<.75&&t<148?'reverse':'revramp';
    if(t<-30&&t>=-84) return h>.80?'tennis':'whip';
    return t>=-138?(h>1.15?'hook':'lap'):'scoop';
  }
  if(t===null){
    if(kind==='loft') return h>1.05?(line>.38?'upper':'hook'):line>.36?'inout':line<-.12?'slog':'loft';
    return h>.95?(line>.30?'cut':line>.05?'punch':'pull'):line>.55?(h>.42?'cut':'square'):line>.20?'cover':line<-.10?'flick':'straight';
  }
  if(kind==='loft'){
    if(t>=-28&&t<=30) return h>1.15?'tennis':'loft';
    if(t>30&&t<=92) return h>1.0?'upper':'inout';
    if(t>92) return h>.60?'upper':'revramp';
    if(t<-28&&t>=-62) return h>1.0?'hook':'slog';
    if(t>=-122) return h>.95?'hook':spin||h<.42?'slogsweep':'slog';
    return h>.95?'hook':'scoop';
  }
  const back=h>.90;
  if(t>=-12&&t<=24) return back?'punch':'straight';
  if(t>24&&t<=62) return back?'punch':'cover';
  if(t>62&&t<=112) return h>.45?'cut':'square';
  if(t>112) return 'latecut';
  if(t<-12&&t>=-34) return back?'punch':'ondrive';
  if(h>.80&&t>=-142) return 'pull';
  if(t>=-112) return t<-66&&(spin||h<.40)?'sweep':'flick';
  return 'glance';
}
export const naturalTheta={straight:2,ondrive:-24,cover:46,square:86,flick:-56,cut:92,latecut:138,pull:-78,sweep:-92,glance:-140,punch:22,defend:4,backdef:0,loft:4,inout:52,slog:-54,slogsweep:-88,hook:-86,upper:128,reverse:104,switch:62,revramp:150,scoop:-160,lap:-112,whip:-22,tennis:-6,charge:4,leave:0};
/**
 * Turn a stroke into a result. e = timing error in seconds (- early, + late), win = timing window multiplier.
 * hand: +1 right-hander, -1 left-hander. Returns {hit, vel:[x,y,z], q, tag, shot,...}
 */
export function playShot({D,shot,theta,e,win=1,bat,hand,rootX,settled=0,freePower=1,boost=1,aimed=false}){
  const S=SHOTS[shot], line=(D.bx-(rootX-hand*.30))*-hand, h=D.by, res={shot,name:S.name,line,h,e,theta};
  if(shot==='leave') return {...res,hit:false,left:true};
  const e0=e;if(aimed)e=(e-.015)*(e<.015?.72:1);   // a touch of screen lag is allowed for, and early is forgiven more than late
  const w=.034*win*(.86+bat.bat/420+settled*.30)*(S.odd?.84:1), a=Math.abs(e)/w;            // a=1 is the edge of "perfect"
  const tq=a<1?1:a<2.2?lerp(1,.80,(a-1)/1.2):a<3.8?lerp(.80,.42,(a-2.2)/1.6):a<5.6?lerp(.42,.08,(a-3.8)/1.8):0;
  let s=suit(S,line,h); if((shot==='sweep'||shot==='slogsweep'||shot==='reverse')&&!D.spin) s*=.80; if(aimed) s=Math.max(s,.34);
  const def=shot==='defend'||shot==='backdef', q=clamp(tq*(.30+.70*s),0,1);
  res.q=q;res.tq=tq;res.s=s;res.e=e;res.w=w;res.tag=a<1?'Perfect':a<2.2?'Good':e<0?(a<3.8?'Early':'Too early'):(a<3.8?'Late':'Too late');
  const reach=Math.abs(line-.0)>1.25;
  if(tq===0||reach||(q<.10&&Math.random()<.75)) return {...res,hit:false};
  // thin contact
  // a player who times it gets the shot he asked for: only clearly early or late swings find the edge
  const pe=aimed?clamp(.40-tq,0,.4)*(def?.5:1.15):clamp((def?.30:.50)-q,0,.5)*(def?.55:.95);
  if(Math.random()<pe){
    const inside=Math.random()<(e<0?.55:.30);
    if(inside&&D.hitsStumps&&Math.random()<.55) return {...res,hit:false,chop:true};
    const sp=rnd(9,20)*(def?.7:1), th=inside?rnd(-178,-120):rnd(138,176), up=rnd(-6,16);
    return {...res,hit:true,edge:inside?'inside':'outside',...exit(th,sp,up,hand,D),q:.12};
  }
  let th;
  if(aimed){ // the chosen direction is kept. Perfect: spot on. Early drags it a little to leg, late a little to off
    th=theta===null?naturalTheta[shot]+gauss()*3:theta;if(Math.abs(th)>168)th=(line>.08?1:-1)*166;
    th+=Math.sign(e)*Math.min(13,Math.max(0,a-1)*4.2)+gauss()*(1+2.5*(1-tq));
  }else{th=theta===null?naturalTheta[shot]+gauss()*7:theta;th=clamp(th,S.th[0],S.th[1]);th+=e/w*4.2+gauss()*(3+10*(1-q));}
  let sp,up;const pw=.80+bat.pow/400+settled*.05;
  if(def){sp=rnd(1.5,5);up=rnd(-8,2);}
  else if(S.air){
    sp=lerp(13,34.6,Math.pow(q,.95))*S.p*pw*freePower+gauss()*.8;up=lerp(58,shot==='tennis'?30:shot==='scoop'||shot==='revramp'?46:37,q)+gauss()*(2+5*(1-q))+(e<0?-a*1.3:a*1.9);up=clamp(up,14,74);
    if(D.kmh<110&&!D.spin) sp*=.97;
  }else{
    sp=lerp(7,31.5,Math.pow(q,1.15))*S.p*pw*(a<1?boost:1)+gauss()*.8;up=-3+gauss()*2+(q<.62?rnd(0,1)*(1-q)*30*(e<0?1.35:.8):0);
  }
  return {...res,hit:true,...exit(th,Math.max(1.2,sp),up,hand,D)};
}
// power: how hard it was struck, against the hardest hit in the game
function exit(th,sp,up,hand,D){const a=th*Math.PI/180,u=up*Math.PI/180;return {th,sp,up,power:clamp(sp/39,.03,1),vel:[-hand*Math.sin(a)*Math.cos(u)*sp,Math.sin(u)*sp,Math.cos(a)*Math.cos(u)*sp]};}
/* ---------------- ball in play ---------------- */
export const outside=(x,z)=>(x/RX)**2+(z/RZ)**2>1;
export function flight(p,v,{max=9,grass=COND.gr}={}){
  const dt=1/120,pts=[];let [x,y,z]=p,[vx,vy,vz]=v,b=0,t=0,rope=null,first=null,roll=false;
  for(let i=0;i<max*120;i++){
    if(i%2===0)pts.push(x,y,z);
    const s=hyp(vx,vy,vz),k=.0062*s;
    if(!roll){vx-=k*vx*dt;vy-=(k*vy+G)*dt;vz-=k*vz*dt;}
    x+=vx*dt;y+=vy*dt;z+=vz*dt;t+=dt;
    if(y<R&&!roll){y=R;b++;if(!first)first={x,z,t};const f=b===1?.80:.90;vx*=f;vz*=f;vy=-vy*.44;if(vy<.75){vy=0;roll=true;}}
    if(roll){y=R;const h=hyp(vx,vz),d=(2.1+.10*h)*grass*dt;if(h<=d){vx=vz=0;for(let k=0;k<60;k++)pts.push(x,y,z);break;}vx-=vx/h*d;vz-=vz/h*d;}
    if(!rope&&outside(x,z)){rope={t,x,y,z,six:b===0};}
    if(rope&&t>rope.t+(rope.six?1.4:.5))break;
  }
  return {pts,n:pts.length/3,rope,first,at(t,o={}){const f=clamp(t*60,0,this.n-1.001),i=Math.floor(f),u=f-i,q=this.pts;o.x=lerp(q[i*3],q[i*3+3],u);o.y=lerp(q[i*3+1],q[i*3+4],u);o.z=lerp(q[i*3+2],q[i*3+5],u);return o;}};
}
/* ---------------- fields: [angle from straight (+ off), distance from the bat] ---------------- */
export const FIELDS={
  attack:{name:'Attacking',set:[['Slip',164,11],['Gully',138,14],['Point',92,26],['Cover',56,27],['Mid off',18,30],['Mid on',-18,30],['Midwicket',-58,27],['Square leg',-95,25],['Fine leg',-150,60]]},
  balanced:{name:'Balanced',set:[['Slip',162,12],['Point',94,28],['Cover',58,28],['Mid off',18,32],['Mid on',-20,32],['Midwicket',-60,29],['Deep square',-96,61],['Fine leg',-146,58],['Deep cover',70,62]]},
  defend:{name:'Defensive',set:[['Short third',142,26],['Point',90,29],['Deep cover',62,63],['Long off',17,68],['Long on',-17,68],['Deep midwicket',-58,63],['Deep square',-98,61],['Fine leg',-146,58],['Extra cover',40,30]]},
  spin:{name:'Spin web',set:[['Slip',166,5],['Point',92,27],['Cover',52,27],['Long off',16,68],['Mid on',-20,30],['Midwicket',-52,28],['Deep square',-94,61],['Short fine leg',-140,24],['Deep cover',68,62]]},
  off:{name:'Off-side trap',set:[['Slip',163,12],['Gully',138,16],['Point',94,28],['Cover point',76,30],['Cover',54,29],['Mid off',20,31],['Deep cover',66,63],['Mid on',-20,32],['Fine leg',-148,58]]},
  leg:{name:'Leg-side trap',set:[['Leg slip',-160,12],['Short leg',-78,8],['Midwicket',-54,28],['Square leg',-96,28],['Deep midwicket',-60,63],['Deep square',-100,61],['Long on',-18,68],['Mid off',20,32],['Point',92,28]]},
  death:{name:'All on the rope',set:[['Third man',146,58],['Deep point',98,63],['Deep cover',62,64],['Long off',18,68],['Long on',-18,68],['Deep midwicket',-58,64],['Deep square',-98,61],['Fine leg',-146,58],['Midwicket',-40,28]]} };
export const setOf=I=>I.field==='custom'&&I.cfield?I.cfield:(FIELDS[I.field]||FIELDS.balanced).set;
export const posName=(a,d)=>{const o=a>0,x=Math.abs(a),far=d>46,near=d<16;if(x<32)return far?(o?'Long off':'Long on'):near?(o?'Silly mid off':'Silly mid on'):(o?'Mid off':'Mid on');if(x<78)return far?(o?'Deep cover':'Deep midwicket'):near?(o?'Short cover':'Short midwicket'):(o?'Cover':'Midwicket');if(x<116)return far?(o?'Deep point':'Deep square'):near?(o?'Silly point':'Short leg'):(o?'Point':'Square leg');if(x<152)return far?(o?'Third man':'Fine leg'):near?(o?'Gully':'Leg gully'):(o?'Short third':'Short fine leg');return far?(o?'Fine third':'Long stop'):(o?'Slip':'Leg slip');};
export const fieldPos=(set,hand)=>set.map(([n,a,d])=>{const r=a*Math.PI/180;let x=-hand*Math.sin(r)*d,z=STANCE_Z+Math.cos(r)*d;const k=Math.sqrt((x/(RX-3.5))**2+(z/(RZ-3.5))**2);if(k>1){x/=k;z/=k;}return {n,x,z};});
/** Who gets to the ball first, where, and how? fielders: [{x,z,skill,keeper}] */
export function planField(F,fielders,{diff=1}={}){
  let best=null;const lim=F.rope?F.rope.t:1e9,o={};
  const skip=new Set();
  for(let i=6;i<F.n;i++){const t=i/60;if(t>=lim-.02)break;F.at(t,o);if(o.y>2.45)continue;
    for(let k=0;k<fielders.length;k++){if(skip.has(k))continue;const f=fielders[k],d=hyp(o.x-f.x,o.z-f.z),sp=5.6+f.skill*.016,re=(f.keeper?.16:f.slow?.62:.26)-f.skill*.0008;
      const run=Math.max(0,t-re),cov=run<.35?sp*run*run/.7:sp*(run-.175);const need=d-(o.y>1.2?.55:.75);
      const dive=!f.slow&&need>cov&&need-1.35<=cov&&o.y<1.5&&d>1;
      if(need<=cov||dive){
        F.at(Math.max(0,t-.05),q0);const bs=hyp(o.x-q0.x,o.y-q0.y,o.z-q0.z)/.05, air=!F.first||t<F.first.t;
        // hot shots can beat a fielder
        const beat=clamp((bs-17)/34,0,.62)*(t<1.6?1:.35)*(1.35-f.skill/120)+(dive?.30-f.skill/500:0)+(air&&o.y<.16?.1:0);
        if(Math.random()<beat){skip.add(k);if(d<2.5)(best_misses.push({k,t}));continue;}
        best={k,t,x:o.x,y:o.y,z:o.z,air,dive,bs,run:d};break;}
    }
    if(best)break;}
  const misses=best_misses.splice(0);
  if(!best){ if(F.rope) return {rope:F.rope,misses};
    // nobody cuts it off: the nearest man collects it where it stops
    F.at(1e9,o);let k=0,m=1e9;fielders.forEach((f,i)=>{const d=hyp(f.x-o.x,f.z-o.z);if(d<m){m=d;k=i;}});
    return {k,t:Math.max(F.n/60,.4+m/6),x:o.x,y:R,z:o.z,air:false,dive:false,bs:0,run:m,misses}; }
  if(best.air&&best.y>.05){const f=fielders[best.k];
    let p=.955-Math.max(0,best.run-6)*.010-(best.dive?.34:0)-clamp((best.bs-20)/30,0,.4)*(best.t<1.1?1:.3)-(f.keeper||best.run<2&&best.t<1.1?.05:0)+(f.skill-75)/220;
    best.catchP=clamp(p*(diff),.05,.985);best.caught=Math.random()<best.catchP;}
  best.misses=misses;return best;
}
const q0={},best_misses=[];
export const throwTime=(d,skill=75)=>.62+d/(24+skill*.07);
export const RUN_T=2.72;
/** Safe number of runs for a stop at plan p. margin in seconds */
export function safeRuns(p,margin=.55){if(!p||p.rope||p.caught)return 0;const d=Math.min(hyp(p.x,p.z-STUMP),hyp(p.x,p.z+STUMP)),T=p.t+.35+throwTime(d)+(p.dive?.5:0)-.35;return Math.max(0,Math.min(3,Math.floor((T-margin)/RUN_T)));}
/* ---------------- AI ---------------- */
export function aiBowl({bowler,over,overs,settled=.2,hand,diff=.5,last}){
  const ty=typesFor(bowler),spin=isSpin(bowler),death=overs>2&&over/overs>.78;let type=Math.random()<.42?ty[0]:pick(ty),L,line;
  const r=Math.random();
  if(spin){L=r<.68?rnd(4.6,6.6):r<.86?rnd(3.2,4.6):rnd(7.4,8.8);line=rnd(-.05,.42);}
  else if(death){L=r<.44?rnd(1.9,3.0):r<.74?rnd(5.8,7.6):rnd(9.6,11.8);line=rnd(-.12,.45);}
  else{L=r<.60?rnd(5.6,7.8):r<.80?rnd(3.4,5.2):r<.93?rnd(8.6,11.4):rnd(1.9,2.8);line=rnd(-.10,.52);}
  const err=(1.15-bowler.bowl/100)*(1.25-diff*.7);L+=gauss()*err*1.6;line+=gauss()*err*.40;
  // aim so that movement brings it back towards the intended line
  const tn=type.tn*(bowler.lh?-1:1)*(.75+bowler.bowl/200);return {type,L:clamp(L,.9,13),tx:-hand*line-tn*.55};
}
export const difficulty=D=>clamp((Math.abs(D.tn)*.9+Math.abs(D.sw)*.5)+(D.L>1.4&&D.L<2.9?.55:0)+(D.L>5.6&&D.L<7.8?.16:0)+(D.L>10?.25:0)+(D.type.id==='slow'?.35:0)+(D.kmh>142?.18:0),0,1.3);
export function aiBat({D,bat,hand,rootX,aggr=.4,settled=0,skill=.5,fielders=[],read=0}){
  const line=(D.bx-(rootX-hand*.30))*-hand,h=D.by,df=difficulty(D);
  if(line>.95||line<-.85||h>1.95) return {shot:'leave',theta:0,e:0};
  if(line>.45&&h>.5&&!D.hitsStumps&&Math.random()>aggr+.55) return {shot:'leave',theta:0,e:0};
  const loft=Math.random()<aggr*aggr*.46+(bat.pow-70)/700, block=!loft&&Math.random()<clamp(.42-aggr*.62+df*.22,.02,.6);
  let names=block?['defend','backdef']:loft?['loft','inout','slog','hook','upper','slogsweep','whip','charge','scoop','revramp','switch','lap','tennis']:['straight','ondrive','cover','square','flick','cut','latecut','pull','sweep','glance','punch','reverse'];
  let b=null,bs=-1;for(const n of names){const v=suit(SHOTS[n],line,h)*rnd(.8,1.15)*(n==='sweep'&&!D.spin?.4:1)*(n==='glance'||n==='latecut'?.7:1)*(SHOTS[n].odd?.62+aggr*.22:1)*(n==='slogsweep'&&!D.spin?.6:1);if(v>bs){bs=v;b=n;}}
  const S=SHOTS[b];let th=naturalTheta[b],g=-1;
  for(let i=0;i<4;i++){const c=lerp(S.th[0],S.th[1],rnd(.12,.88));let m=180;for(const f of fielders){const a=Math.atan2(-hand*(f.x-rootX),f.z-STANCE_Z)*180/Math.PI,d=hyp(f.x,f.z-STANCE_Z);let q=Math.abs(((a-c+540)%360)-180);if(loft&&d<40)q+=25;m=Math.min(m,q);}if(m>g){g=m;th=c;}}
  const sg=.088*(1.45-bat.bat/125)*(1+df*.75)*(1.18-skill*.34)*(1-settled*.24)*(1-read*.22)*(loft?1.10:1)*(block?.72:1);
  return {shot:b,theta:th,e:gauss()*sg+(D.type.id==='slow'?-.022:0)+(D.kmh>143?.008:0)};
}
/** Outcome when nothing was hit. */
export function missed({D,shot,hand,rootX,res}){
  const front=!['pull','hook','cut','upper','backdef','punch','leave'].includes(shot),l=res?res.line:0;
  const body=shot!=='leave'&&Math.abs(D.bx-(rootX-hand*.12))<.21&&D.by<.72&&!['cut','upper','inout','latecut','square'].includes(shot);
  if(body&&!(res&&res.chop)&&!(D.hitsStumps&&Math.random()<.45)){
    const offline=(D.tx*-hand), legSide=offline<-.16, struck=Math.abs(D.bx)<.16&&D.hitsStumps;
    return {pad:true,appeal:struck||Math.abs(D.bx)<.24,lbw:struck&&!legSide&&Math.random()<.90,legSide,struck};}
  if(D.hitsStumps||(res&&res.chop)) return {bowled:true,chop:!!(res&&res.chop)};
  const wide=(-hand*D.sx)>.92||(-hand*D.sx)<-.62||D.sy>2.05;
  return {wide:wide,keeper:true,stumped:D.spin&&(((shot==='loft'||shot==='slog'||shot==='inout')&&!wide&&Math.random()<.20)||(shot==='charge'&&Math.random()<.85))};
}
