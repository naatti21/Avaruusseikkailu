const CACHE='avaruusseikkailu-v0.2.1';
const ASSETS=['./','./index.html','./styles.css','./app.mjs','./game-core.mjs','./manifest.webmanifest',
  './assets/kestrel.svg','./assets/vela.svg','./assets/cinder.svg',
  './assets/orion.svg','./assets/nyx.svg',
  './assets/med.svg','./assets/parts.svg','./assets/ore.svg','./assets/seeds.svg','./assets/mail.svg'
];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;
  e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE).then(c=>c.put(e.request,copy));}
    return response;
  })));
});