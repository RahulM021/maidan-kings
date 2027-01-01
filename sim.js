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
/** Tests: a new man can only chip it over the infield. The power to clear the rope comes with confidence (0 to 1) */
export const testLoft=c=>lerp(.64,1.05,clamp(c,0,1));
export function playShot({D,shot,theta,e,win=1,bat,hand,rootX,settled=0,freePower=1,boost=1,aimed=false,nerves=1}){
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
  const pe=nerves*(aimed?clamp(.40-tq,0,.4)*(def?.5:1.15):clamp((def?.30:.50)-q,0,.5)*(def?.55:.95));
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
// out: how many stand outside the circle. Presets are legal under the ICC rules below for as many as they send out.
export const FIELDS={
  pp:{name:'Powerplay',out:2,set:[['Slip',163,12],['Point',88,26],['Cover',56,27],['Mid off',18,30],['Mid on',-18,30],['Midwicket',-56,27],['Square leg',-88,25],['Fine leg',-148,58],['Third man',146,58]]},
  attack:{name:'Attacking',out:1,set:[['Slip',164,11],['Gully',138,14],['Point',90,26],['Cover',56,27],['Mid off',18,30],['Mid on',-18,30],['Midwicket',-58,27],['Square leg',-88,25],['Fine leg',-150,60]]},
  balanced:{name:'Balanced',out:3,set:[['Slip',162,12],['Point',92,26],['Cover',54,27],['Mid off',18,31],['Mid on',-20,31],['Midwicket',-60,27],['Deep square',-96,61],['Fine leg',-146,58],['Deep cover',70,62]]},
  defend:{name:'Defensive',out:5,set:[['Short third',142,25],['Point',88,26],['Deep cover',62,63],['Long off',17,68],['Long on',-17,68],['Midwicket',-50,27],['Deep square',-90,61],['Deep midwicket',-62,63],['Extra cover',38,30]]},
  spin:{name:'Spin web',out:4,set:[['Slip',166,5],['Point',90,26],['Cover',50,27],['Long off',16,68],['Long on',-18,68],['Midwicket',-50,27],['Deep square',-94,61],['Short fine leg',-140,24],['Deep cover',68,62]]},
  off:{name:'Off-side trap',out:2,set:[['Slip',163,12],['Gully',138,16],['Point',92,26],['Cover point',74,27],['Cover',52,28],['Mid off',20,31],['Deep cover',66,63],['Mid on',-20,31],['Fine leg',-148,58]]},
  leg:{name:'Leg-side trap',out:2,set:[['Leg slip',-160,12],['Short leg',-74,7],['Midwicket',-50,27],['Deep midwicket',-62,63],['Deep square',-97,61],['Mid off',20,31],['Cover',52,27],['Point',90,26],['Slip',164,12]]},
  death:{name:'Five on the rope',out:5,set:[['Third man',146,58],['Deep cover',66,64],['Long off',17,68],['Long on',-17,68],['Deep midwicket',-58,64],['Point',90,26],['Extra cover',40,28],['Midwicket',-36,28],['Short fine leg',-140,24]]},
  close:{name:'Round the bat',out:0,test:1,set:[['Slip',166,11],['Second slip',156,12],['Gully',138,14],['Silly point',88,6],['Short leg',-74,6],['Mid off',18,30],['Mid on',-18,30],['Midwicket',-56,27],['Cover',56,27]]} };
/* ---- ICC fielding restrictions ----
 * The circle: two half circles of 27.43 m (30 yards) round each middle stump, joined by straight lines.
 * T20 (20 overs or fewer): powerplay is the first 30% of the innings, to the nearest ball. Two men out, then five.
 * One-day (more than 20 overs): first 20% two out, next 60% four out, last 20% five out.
 * All limited-overs games: never more than five on the leg side. Every format: no more than two behind square on the leg side. */
export const CIRCLE=27.43;
export const inCircle=(x,z)=>{const q=Math.max(0,Math.abs(z)-STUMP);return hyp(x,q)<=CIRCLE+.01;};
export function powerplay(overs,balls,test){if(test)return {n:0,max:9,leg:9,left:0,name:''};
  const N=overs*6;if(overs<=20){const e=Math.round(N*.3);return balls<e?{n:1,max:2,leg:5,left:e-balls,len:e,name:'Powerplay'}:{n:0,max:5,leg:5,left:0,name:''};}
  const a=Math.round(N*.2),b=Math.round(N*.8);return balls<a?{n:1,max:2,leg:5,left:a-balls,len:a,name:'Powerplay 1'}:balls<b?{n:2,max:4,leg:5,left:b-balls,len:b-a,name:'Powerplay 2'}:{n:3,max:5,leg:5,left:N-balls,len:N-b,name:'Powerplay 3'};}
const spot=(a,d)=>{const r=a*Math.PI/180;return {x:-Math.sin(r)*d,z:STANCE_Z+Math.cos(r)*d};};
export const isOut=([,a,d])=>{const p=spot(a,d);return !inCircle(p.x,p.z);};
/** counts against the rules: men outside the circle, on the leg side, and behind square on the leg side */
export function fieldCount(set){let out=0,leg=0,behind=0;for(const f of set){if(isOut(f))out++;if(f[1]<0&&Math.abs(f[1])<179.5)leg++;if(f[1]<0&&spot(f[1],f[2]).z<-CREASE-.15)behind++;}return {out,leg,behind};}
export const legalField=(set,pp)=>{const c=fieldCount(set);return c.out<=pp.max&&c.leg<=pp.leg&&c.behind<=2;};
const ORDER=['Long off','Long on','Deep cover','Deep point','Deep midwicket','Third man','Fine third','Deep square','Fine leg'];   // who comes in first
/** the same field, brought inside the rules: extra deep men come up to the ring on the same line */
export function legalise(set,pp){if(legalField(set,pp))return set;const S=set.map(f=>[...f]);let g=0;
  while(fieldCount(S).behind>2&&g++<9){const k=S.findIndex(f=>f[1]<0&&spot(f[1],f[2]).z<-CREASE-.15);S[k][1]=-80;S[k][0]=posName(-80,S[k][2]);}
  while(fieldCount(S).leg>pp.leg&&g++<20){const k=S.findIndex(f=>f[1]<0);S[k][1]=Math.min(150,-S[k][1]);S[k][0]=posName(S[k][1],S[k][2]);}
  while(fieldCount(S).out>pp.max&&g++<40){const L=S.map((f,i)=>[i,isOut(f)?ORDER.indexOf(f[0]):99]).filter(q=>q[1]<99).sort((a,b)=>(a[1]<0?50:a[1])-(b[1]<0?50:b[1])),f=S[L[0][0]];let d=Math.min(f[2],44);while(d>15&&isOut([f[0],f[1],d]))d-=.5;f[2]=d-.6;f[0]=posName(f[1],f[2]);}
  // two men must not stand on top of each other
  for(let i=0;i<S.length;i++)for(let j=0;j<i;j++){const p=spot(S[i][1],S[i][2]),q=spot(S[j][1],S[j][2]);if(hyp(p.x-q.x,p.z-q.z)<5){const s=S[i][1]>=S[j][1]?1:-1;for(let k=0;k<12;k++){const t=[S[i][0],S[i][1]+s*3,S[i][2]];if(Math.abs(t[1])>170)break;if(isOut(t))t[2]-=1.2;S[i]=t;const u=spot(t[1],t[2]);if(hyp(u.x-q.x,u.z-q.z)>7)break;}S[i][0]=posName(S[i][1],S[i][2]);}}
  return S;}
export const setOf=I=>I.field==='custom'&&I.cfield?I.cfield:(FIELDS[I.field]||FIELDS.balanced).set;
export const posName=(a,d)=>{const o=a>0,x=Math.abs(a),far=d>46,near=d<16;if(x<32)return far?(o?'Long off':'Long on'):near?(o?'Silly mid off':'Silly mid on'):(o?'Mid off':'Mid on');if(x<78)return far?(o?'Deep cover':'Deep midwicket'):near?(o?'Short cover':'Short midwicket'):(o?'Cover':'Midwicket');if(x<116)return far?(o?'Deep point':'Deep square'):near?(o?'Silly point':'Short leg'):(o?'Point':'Square leg');if(x<152)return far?(o?'Third man':'Fine leg'):near?(o?'Gully':'Leg gully'):(o?'Short third':'Short fine leg');return far?(o?'Fine third':'Long stop'):(o?'Slip':'Leg slip');};
export const fieldPos=(set,hand)=>set.map(([n,a,d])=>{const r=a*Math.PI/180;let x=-hand*Math.sin(r)*d,z=STANCE_Z+Math.cos(r)*d;const k=Math.sqrt((x/(RX-3.5))**2+(z/(RZ-3.5))**2);if(k>1){x/=k;z/=k;}return {n,x,z};});
/** Who gets to the ball first, where, and how? fielders: [{x,z,skill,keeper}] */
export function planField(F,fielders,{diff=1}={}){
  let best=null;const lim=F.rope?F.rope.t:1e9,o={};
  const skip=new Set();let div=null;   // a dive is kept in reserve: used only if nobody can get there on his feet in time
  for(let i=6;i<F.n;i++){const t=i/60;if(t>=lim-.02)break;if(div&&(t>div.t+.45||div.air&&F.first&&t>F.first.t))break;F.at(t,o);if(o.y>2.45)continue;
    for(let k=0;k<fielders.length;k++){if(skip.has(k))continue;const f=fielders[k],d=hyp(o.x-f.x,o.z-f.z),sp=5.2+f.skill*.016,re=(f.keeper?.16:f.slow?.62:.38)-f.skill*.0008;
      const run=Math.max(0,t-re),cov=run<.35?sp*run*run/.7:sp*(run-.175);const need=d-(o.y>1.2?.60:.95);   // a stride and a stretch
      let dive=!f.slow&&need>cov&&need-1.15<=cov&&o.y<1.5&&d>1;
      if(dive)for(const w of[.08,.2]){F.at(t+w,q1);if(q1.y<1.5&&hyp(q1.x-f.x,q1.z-f.z)-.95-cov-sp*w*.9<need-cov-.04){dive=false;break;}}   // it is still coming to him: stay on his feet
      if(need<=cov||dive&&!div){
        F.at(Math.max(0,t-.05),q0);const bs=hyp(o.x-q0.x,o.y-q0.y,o.z-q0.z)/.05, air=!F.first||t<F.first.t;
        // he is there: a hot one may burst through his hands, but it is never let by untouched. Only a dive can miss, and then by a clear distance
        const hot=clamp((bs-17)/34,0,.62)*(t<1.6?1:.35)*(1.35-f.skill/120)+(air&&o.y<.16?.1:0);let fumble=false;
        if(dive&&need-cov>.5&&Math.random()<.34-f.skill/500+hot*.5){skip.add(k);best_misses.push({k,t,dive,x:o.x,z:o.z});continue;}
        if(!(air&&o.y>.05)&&Math.random()<hot*.5+(dive?.12:.012))fumble=true;
        const got={k,t,x:o.x,y:o.y,z:o.z,air,dive,bs,run:d,fumble};if(dive){div=got;continue;}if(div&&div.air&&!air)continue;best=got;break;}
    }
    if(best)break;}
  if(!best)best=div;const misses=best_misses.splice(0);
  if(!best){ if(F.rope) return {rope:F.rope,misses};
    // nobody cuts it off: the nearest man collects it where it stops
    F.at(1e9,o);let k=0,m=1e9;fielders.forEach((f,i)=>{const d=hyp(f.x-o.x,f.z-o.z);if(d<m){m=d;k=i;}});
    return {k,t:Math.max(F.n/60,.4+m/6),x:o.x,y:R,z:o.z,air:false,dive:false,bs:0,run:m,misses}; }
  if(best.air&&best.y>.05){const f=fielders[best.k];
    let p=.975-Math.max(0,best.run-6)*.010-(best.dive?.34:0)-clamp((best.bs-20)/30,0,.4)*(best.t<1.1?1:.3)-(f.keeper||best.run<2&&best.t<1.1?.05:0)+(f.skill-75)/220;
    best.catchP=clamp(p*(diff),.05,.985);best.caught=Math.random()<best.catchP;}
  best.misses=misses;return best;
}
const q0={},q1={},best_misses=[];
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
export function aiBat({D,bat,hand,rootX,aggr=.4,settled=0,skill=.5,fielders=[],read=0,pat=0,err=1,air=1}){
  const line=(D.bx-(rootX-hand*.30))*-hand,h=D.by,df=difficulty(D);
  if(line>.95||line<-.85||h>1.95) return {shot:'leave',theta:0,e:0};
  if(line>.45&&h>.5&&!D.hitsStumps&&Math.random()>aggr+.55) return {shot:'leave',theta:0,e:0};
  // pat: Test patience. Leave what need not be played, block the good ones, keep it on the ground
  if(pat&&!D.hitsStumps&&line>.30&&Math.random()<pat*.62*(1-aggr*.7))return {shot:'leave',theta:0,e:0};
  const loft=Math.random()<(aggr*aggr*.46+(bat.pow-70)/700)*(1-pat*.8)*air, block=!loft&&Math.random()<clamp(.42-aggr*.62+df*.22+pat*.34,.02,.78);
  let names=block?['defend','backdef']:loft?['loft','inout','slog','hook','upper','slogsweep','whip','charge','scoop','revramp','switch','lap','tennis']:['straight','ondrive','cover','square','flick','cut','latecut','pull','sweep','glance','punch','reverse'];
  let b=null,bs=-1;for(const n of names){const v=suit(SHOTS[n],line,h)*rnd(.8,1.15)*(n==='sweep'&&!D.spin?.4:1)*(n==='glance'||n==='latecut'?.7:1)*(SHOTS[n].odd?.62+aggr*.22:1)*(n==='slogsweep'&&!D.spin?.6:1);if(v>bs){bs=v;b=n;}}
  const S=SHOTS[b];let th=naturalTheta[b],g=-1;
  for(let i=0;i<4;i++){const c=lerp(S.th[0],S.th[1],rnd(.12,.88));let m=180;for(const f of fielders){const a=Math.atan2(-hand*(f.x-rootX),f.z-STANCE_Z)*180/Math.PI,d=hyp(f.x,f.z-STANCE_Z);let q=Math.abs(((a-c+540)%360)-180);if(loft&&d<40)q+=25;m=Math.min(m,q);}if(m>g){g=m;th=c;}}
  const sg=.088*(1.45-bat.bat/125)*(1+df*.75)*(1.18-skill*.34)*(1-settled*.24)*(1-read*.22)*(loft?1.10:1)*(block?.72:1)*err;
  return {shot:b,theta:th,e:gauss()*sg+(D.type.id==='slow'?-.022:0)+(D.kmh>143?.008:0)};
}
/* ---------------- lbw and ball tracking ---------------- */
const HALF=.1143, TOP=.737;   // half the width of the wicket; top of the bails
/** What ball tracking shows for this ball if it hit the pad at z=-8.72. Zones follow the ICC player review rules:
 *  pitching goes by the centre of the ball; on impact and wickets, a ball only partly inside is umpire's call. */
export function track(D,hand,shot){
  const tp=D.tAt(-8.72),i=D.pos(tp,{}),s=D.pos(D.tStump,{}),off=v=>-hand*v,zone=x=>Math.abs(x)<=HALF?2:Math.abs(x)<=HALF+R?1:0;
  const pitch=D.full?'full':off(D.tx)<-HALF?'leg':off(D.tx)>HALF?'off':'line';
  const iz=zone(i.x),impact=iz===2?'line':iz===1?'call':off(i.x)>0?'off':'leg';
  const wz=Math.min(zone(s.x),s.y<=TOP?2:s.y<=TOP+R?1:0),wicket=wz===2?'hit':wz===1?'call':'miss';
  const offer=shot!=='leave'&&shot!=='none',dead=pitch==='leg'||impact==='leg'||(impact==='off'&&offer)||wicket==='miss';
  const call=!dead&&(impact==='call'||wicket==='call');
  return {tp,ix:i.x,iy:i.y,sx:s.x,sy:s.y,pitch,impact,wicket,dead,call,out:!dead&&!call,margin:Math.max(Math.abs(s.x)-HALF,s.y-TOP)};}
/** The umpire has one look at full speed. Mostly right; now and then not. */
export function umpireLbw(t){if(t.out)return Math.random()<(t.margin>-.05?.80:.91);if(t.call)return Math.random()<.45;
  const close=t.pitch!=='leg'||Math.random()<.35;return close&&t.margin<.10&&Math.random()<(t.wicket==='miss'?.15:.11);}
/** Outcome when nothing was hit. */
export function missed({D,shot,hand,rootX,res,test}){
  const l=res?res.line:0;
  const body=shot!=='leave'&&Math.abs(D.bx-(rootX-hand*.12))<.21&&D.by<.72&&!['cut','upper','inout','latecut','square'].includes(shot);
  if(body&&!(res&&res.chop)&&!(D.hitsStumps&&Math.random()<.30)){
    const t=track(D,hand,shot),nick=shot!=='none'&&res&&!res.left&&Math.random()<.07;   // now and then there is a faint inside edge first
    return {pad:true,track:t,nick,appeal:t.out||t.call||(t.margin<.11&&!(t.pitch==='leg'&&t.margin>.03))};}
  if(D.hitsStumps||(res&&res.chop)) return {bowled:true,chop:!!(res&&res.chop)};
  const ox=-hand*D.sx,wide=ox>(test?1.25:.92)||ox<(test?-.95:-.62)||D.sy>(test?2.3:2.05);
  const beat=!wide&&res&&!res.left&&shot!=='none'&&l>-.1&&l<.62&&D.by<1.3&&Math.random()<.20;   // past the edge: the keeper goes up
  return {wide,keeper:true,beat,stumped:D.spin&&(((shot==='loft'||shot==='slog'||shot==='inout')&&!wide&&Math.random()<.20)||(shot==='charge'&&Math.random()<.85))};
}
