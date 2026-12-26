// Energy Go: abre al instante con lo guardado y se actualiza por detrás.
// Los precios NO pasan por aquí: los gestiona index.html.
const SHELL='eg-shell-v1', LIBS='eg-libs-v1', TILES='eg-tiles-v1', MAX_TILES=600;
const LEAFLET=['https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css','https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js'];

self.addEventListener('install',e=>{
  self.skipWaiting();
  e.waitUntil((async()=>{
    await (await caches.open(SHELL)).add(new Request('./',{cache:'reload'}));
    await (await caches.open(LIBS)).addAll(LEAFLET);
  })());
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const k of await caches.keys()) if(k.startsWith('eg-')&&![SHELL,LIBS,TILES].includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

// Descarga la página; si ha cambiado, la guarda y avisa a la app
async function refreshShell(){
  const c=await caches.open(SHELL), old=await c.match('./');
  const res=await fetch('./',{cache:'no-cache'});
  if(!res.ok||res.redirected) return res;
  const changed=old&&(await old.text())!==(await res.clone().text());
  await c.put('./',res.clone());
  if(changed) for(const w of await self.clients.matchAll({type:'window',includeUncontrolled:true})) w.postMessage('nueva-version');
  return res;
}
let puts=0;
async function cacheFirst(name,url,max){
  const c=await caches.open(name), hit=await c.match(url);
  if(hit) return hit;
  const res=await fetch(url,{mode:'cors',credentials:'omit'});
  if(res.ok){
    try{
      await c.put(url,res.clone());
      if(max&&++puts%50===0){ const ks=await c.keys(); await Promise.all(ks.slice(0,Math.max(0,ks.length-max)).map(k=>c.delete(k))); }
    }catch{}
  }
  return res;
}
self.addEventListener('fetch',e=>{
  const r=e.request, u=new URL(r.url);
  if(r.method!=='GET') return;
  const root=new URL('./',self.location).pathname;
  if(r.mode==='navigate'){
    if(u.origin!==self.location.origin||(u.pathname!==root&&u.pathname!==root+'index.html')) return;
    const net=refreshShell();
    e.waitUntil(net.catch(()=>{}));
    e.respondWith(caches.open(SHELL).then(c=>c.match('./')).then(hit=>hit||net));
  }else if(['cdnjs.cloudflare.com','fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname)) e.respondWith(cacheFirst(LIBS,r.url));
  else if(u.hostname==='www.ign.es'&&u.pathname.startsWith('/wmts/')) e.respondWith(cacheFirst(TILES,r.url,MAX_TILES));
});
