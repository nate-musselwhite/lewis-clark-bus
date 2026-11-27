const root=self.registration.scope;
const prefix='campus-bus-'+new URL(root).pathname+'-';
const version=prefix+'1';
const assets=['./','./style.css','./app.js','./schedule.js','./trimet.json','./manifest.webmanifest',
  './icons/bus-180.png','./icons/bus-192.png','./icons/bus-512.png'].map(path=>new URL(path,root).href);

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(version).then(cache=>cache.addAll(assets)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith(prefix)&&key!==version)
    .map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET') return;
  if(request.mode==='navigate'&&new URL(request.url).pathname===new URL(root).pathname) {
    event.respondWith(fetch(request).then(async response=>{
      if(response.ok&&!response.redirected){
        const cache=await caches.open(version);
        await cache.put(root,response.clone()).catch(()=>{});
      }
      return response;
    }).catch(async()=>(await caches.match(root))||Response.error()));
  } else if(assets.includes(request.url)){
    event.respondWith(caches.open(version).then(cache=>cache.match(request)).then(entry=>entry||fetch(request)));
  }
});
