/* Guarda la app en el teléfono para abrirla sin señal. Primero intenta la red (para tener siempre la versión nueva),
   pero si la señal es débil y no responde en 4 segundos, abre la copia guardada. Lo que va al servidor (POST) nunca se guarda aquí. */
const V="padron-v4";
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(["./","index.html","manifest.json"])));self.skipWaiting()});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||(u.origin!==location.origin&&u.hostname!=="cdn.jsdelivr.net"))return;
 const pag=e.request.mode==="navigate",guardada=()=>caches.match(pag?"index.html":e.request,{ignoreSearch:pag}).then(r=>r||caches.match("index.html"));
 const red=fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(x=>x.put(pag?"index.html":e.request,c))}return r});
 e.respondWith(Promise.race([red,new Promise((_,no)=>setTimeout(no,4000))]).catch(()=>guardada().then(r=>r||red)))});
