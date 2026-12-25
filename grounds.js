// The five grounds. Geometry comes from Blender (g_<id>.json); this file holds how each one looks, and how its pitch plays.
// sw swing, tn turn, bo bounce, gr outfield drag (below 1 the ball races away)
export const GROUNDS=[
 {id:'central',name:'Clocktower Maidan',place:'Heart of the city',pitch:'True pitch, fair to all',hello:'Welcome to the Clocktower Maidan. It is a full house and a lovely pitch.',play:{sw:1,tn:1,bo:1,gr:1},
  grass:[[.092,.190,.036],[.128,.248,.050]],out:[.33,.27,.19],pitchC:'#ffffff'},
 {id:'sagar',name:'Sagar Bowl',place:'Beside the sea',pitch:'Sea breeze, the ball swings',hello:'Welcome to the Sagar Bowl. There is a breeze off the sea, so expect some swing.',play:{sw:1.4,tn:1,bo:1,gr:1},
  grass:[[.070,.196,.050],[.100,.262,.066]],out:[.62,.50,.32],pitchC:'#f3bf9c',sea:140,fog:[230,760],
  sky:{day:{top:'#1c78d6',mid:'#79c4f2',low:'#e2f3f1',fog:'#cfe8ec'},dusk:{top:'#4a5fae',mid:'#f58f74',low:'#ffd38a',fog:'#eeb28c'}}},
 {id:'devdar',name:'Devdar Hills',place:'Under the snow peaks',pitch:'Green pitch, extra bounce',hello:'Welcome to Devdar Hills. Cold air, a green pitch and plenty of bounce.',play:{sw:1.2,tn:.75,bo:1.12,gr:1.08},
  grass:[[.066,.180,.034],[.094,.232,.044]],out:[.115,.235,.052],pitchC:'#dbe6b4',fog:[240,980],
  sky:{day:{top:'#1f66c4',mid:'#8cc4f2',low:'#eaf4fb',fog:'#c4d9ea'},dusk:{top:'#3f58a4',mid:'#e99aa0',low:'#ffd9b0',fog:'#d9b0b4'},night:{top:'#060a1c',mid:'#101b3c',low:'#26345a',fog:'#141d38'}}},
 {id:'haveli',name:'Haveli Oval',place:'Below the desert fort',pitch:'Dry pitch, spin turns a lot',hello:'Welcome to the Haveli Oval. The pitch is bone dry, and the spinners are smiling.',play:{sw:.75,tn:1.45,bo:.93,gr:.96},
  grass:[[.122,.184,.044],[.160,.238,.058]],out:[.66,.47,.28],pitchC:'#fff0cc',fog:[210,820],
  sky:{day:{top:'#3a86cc',mid:'#a3cde2',low:'#f6e6c6',fog:'#eedcb8'},dusk:{top:'#46549a',mid:'#f08a5a',low:'#ffc46a',fog:'#eaa470'}}},
 {id:'crown',name:'Crown Arena',place:'The biggest stage of all',pitch:'Hard, fast outfield',hello:'Welcome to the Crown Arena. Three tiers, all of them full. Listen to that noise.',play:{sw:.9,tn:.85,bo:1.07,gr:.86},
  grass:[[.074,.184,.044],[.110,.246,.060]],out:[.20,.21,.23],pitchC:'#f6e8cf',dens:.74} ];
export const ground=id=>GROUNDS.find(g=>g.id===id)||GROUNDS[0];
