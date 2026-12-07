/* Studio Yuch PWA protocol 3: network-first navigation, scoped cache, exact build handshake. */
const YUCH_SW_PROTOCOL=3;
const VERSION="1.6";
const PREFIX='yuch:'+self.registration.scope+':';
const CACHE=PREFIX+VERSION;
const DOC=new URL('index.html',self.registration.scope).href;
const ROOT=new URL('./',self.registration.scope).href;
const REQUIRED=["./index.html"];
const OPTIONAL=["./yuch-icons/1.6/icon-192.png","./icon-192.png","./yuch-icons/1.6/icon-512.png","./icon-512.png","./yuch-icons/1.6/apple-touch-icon.png","./apple-touch-icon.png","./yuch-icons/1.6/favicon-32.png","./favicon-32.png","./yuch-icons/1.6/favicon-16.png","./favicon-16.png","./yuch-icons/1.6/favicon.ico","./favicon.ico","./yuch-icons/1.6/icon-maskable.png","./icon-maskable.png","./manifest.webmanifest"];
const absolute=p=>new URL(p,self.registration.scope).href;
const sameBuild=async response=>{
 if(!response||!response.ok)return false;
 const html=await response.clone().text();
 return html.includes('name="yuch-version" content="'+VERSION+'"');
};
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{
  const response=await fetch(DOC,{cache:'reload'});
  if(!await sameBuild(response))throw new Error('Wrong or unavailable release document');
  await cache.put(ROOT,response.clone());
  await cache.put(DOC,response);
  for(const path of REQUIRED){const url=absolute(path);if(url!==DOC){const r=await fetch(url,{cache:'reload'});if(!r.ok)throw new Error('Required resource '+path);await cache.put(url,r);}}
  await Promise.all(OPTIONAL.map(async path=>{try{const url=absolute(path);const r=await fetch(url,{cache:'reload'});if(r.ok)await cache.put(url,r);}catch(e){console.warn('Optional icon/manifest unavailable',path);}}));
  await self.skipWaiting();
 }catch(error){await caches.delete(CACHE);throw error;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('message',event=>{if(event.data==='YUCH_VERSION'&&event.ports[0])event.ports[0].postMessage({version:VERSION,cache:CACHE,protocol:YUCH_SW_PROTOCOL});});
self.addEventListener('fetch',event=>{
 const request=event.request;if(request.method!=='GET')return;
 const url=new URL(request.url);if(!url.href.startsWith(ROOT))return;
 if(request.mode==='navigate'){
  const path=url.origin+url.pathname;
  if(path!==ROOT&&path!==DOC)return; // do not replace arbitrary 404s with the game
  event.respondWith((async()=>{
   const cache=await caches.open(CACHE);
   // Never serve an old page first when online; never mix a new document into an old release cache.
   try{const response=await fetch(request,{cache:'no-store'});if(response.ok){if(await sameBuild(response))await cache.put(DOC,response.clone());return response;}if(response.status<500)return response;}catch(e){}
   return (await cache.match(DOC))||Response.error();
  })());return;
 }
 const known=[...REQUIRED,...OPTIONAL].map(absolute).includes(url.href);
 if(!known)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  // Network-first for ordinary resources as well; do not write newer resources into older release caches.
  try{const r=await fetch(request,{cache:'no-store'});if(r.ok||r.status<500)return r;}catch(e){}
  const hit=await cache.match(request,{ignoreVary:true});if(!hit)return Response.error();
  const range=request.headers.get('range');
  if(range){const match=/^bytes=(\d*)-(\d*)$/.exec(range);if(!match)return hit;const bytes=await hit.arrayBuffer();const total=bytes.byteLength;let start=match[1]?Number(match[1]):Math.max(0,total-Number(match[2]));let end=match[1]&&match[2]?Math.min(total-1,Number(match[2])):total-1;if(start>=total||end<start)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+total}});return new Response(bytes.slice(start,end+1),{status:206,headers:{'Content-Type':hit.headers.get('Content-Type')||'application/octet-stream','Content-Range':`bytes ${start}-${end}/${total}`,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});}
  return hit;
 })());
});
