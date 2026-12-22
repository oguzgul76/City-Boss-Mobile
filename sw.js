const VERSION='760ec949098010716f76';
const SCOPE=self.registration.scope;
const PREFIX='cityboss-ios-'+SCOPE+'-';
const CACHE=PREFIX+VERSION;
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const listResponse=await fetch(new URL('precache-manifest.json',SCOPE),{cache:'no-store'});
 if(!listResponse.ok)throw Error('Missing offline file list');
 const files=await listResponse.json();const cache=await caches.open(CACHE);
 for(const f of files){
   const u=new URL(f,SCOPE);if(u.origin!==location.origin||!u.href.startsWith(SCOPE))throw Error('Unexpected asset');
   const response=await fetch(u,{cache:'no-store'});if(!response.ok)throw Error('Offline download failed: '+f);
   await cache.put(u,response);
 }
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const c of await caches.keys())if(c.startsWith(PREFIX)&&c!==CACHE)await caches.delete(c);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(SCOPE))return;
 e.respondWith((async()=>{
 const c=await caches.open(CACHE);
 if(e.request.mode==='navigate'){const home=await c.match(new URL('index.html',SCOPE));if(home)return home;}
 const hit=await c.match(e.request);return hit||fetch(e.request);
 })());
});