// Lets the game be installed and played without a connection.
// The newest copy always wins: the saved one is used only when the network cannot be reached.
const C='maidan-kings-1',CORE=['/','/index.html','/play.html','/style.css','/main.js','/ui.js','/match.js','/game.js','/sim.js','/actors.js','/world.js','/grounds.js','/audio.js','/data.js','/clips.json','/players.json','/g_central.json','/gt_central.jpg','/gt_sagar.jpg','/gt_devdar.jpg','/gt_haveli.jpg','/gt_crown.jpg','/crowd.png','/face_a.jpg','/face_b.jpg','/face_c.jpg','/kit_ao.jpg','/kit_n.jpg','/icon.png','/icon-192.png','/manifest.webmanifest'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>Promise.allSettled(CORE.map(u=>c.add(u)))));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||r.headers.has('range')||!/^https?:$/.test(u.protocol))return;
  const own=u.origin===location.origin,lib=/(^|\.)(jsdelivr\.net|googleapis\.com|gstatic\.com)$/.test(u.hostname);if(!own&&!lib)return;
  const keep=x=>{if(x&&(x.ok||x.type==='opaque')){const k=x.clone();caches.open(C).then(c=>c.put(r,k)).catch(()=>{});}return x;};
  if(lib)e.respondWith(caches.match(r).then(h=>h||fetch(r).then(keep)));   // fixed versions: never change
  else e.respondWith(fetch(r).then(keep).catch(()=>caches.match(r,{ignoreSearch:true}).then(h=>h||Response.error())));});
