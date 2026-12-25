const ROCK_APP_CACHE='rock-esports-pwa-shell-v2';
const ROCK_MEDIA_CACHE='rock-esports-startup-media-v1';
const ROCK_APP_SHELL=['offline.html','manifest.webmanifest','assets/icons/rock-192.png','assets/icons/rock-512.png','assets/icons/rock-180.png','assets/icons/rock-maskable-512.png'];
self.addEventListener('install',event=>{event.waitUntil((async()=>{try{const cache=await caches.open(ROCK_APP_CACHE);await cache.addAll(ROCK_APP_SHELL.map(file=>new URL(file,self.registration.scope).href));}catch(_){}await self.skipWaiting();})());});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('rock-esports-pwa-shell-')&&key!==ROCK_APP_CACHE)await caches.delete(key);await self.clients.claim();})());});
self.addEventListener('fetch', (event) => {
  const requested=new URL(event.request.url);const shell=new Set(ROCK_APP_SHELL.map(file=>new URL(file,self.registration.scope).href));const clean=new URL(requested);clean.search='';
  if(event.request.method==='GET'&&shell.has(clean.href)){event.respondWith(fetch(event.request).catch(async()=>await caches.match(clean.href)||Response.error()));return;}
  // The extracted artwork is content-addressed and public; never cache backend or user media.
  const mediaBase=new URL('assets/startup-media/',self.registration.scope);
  if(event.request.method==='GET'&&requested.origin===mediaBase.origin&&requested.pathname.startsWith(mediaBase.pathname)&&/^[a-f0-9]{20}\.(jpeg|png|webp)$/.test(requested.pathname.slice(mediaBase.pathname.length))&&!requested.search){
    event.respondWith((async()=>{const cache=await caches.open(ROCK_MEDIA_CACHE);const hit=await cache.match(event.request);if(hit)return hit;const response=await fetch(event.request);if(response.ok)try{await cache.put(event.request,response.clone())}catch(_){}return response;})());return;
  }
  if (event.request.mode !== 'navigate' || requested.origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      const response = await fetch(event.request);
      const type = response.headers.get('content-type') || '';
      if (!response.ok || !type.includes('text/html')) return response;
      // Independent member/Rules administration must not inject legacy Supabase scripts.
      if (requested.pathname.startsWith(new URL('members/', self.registration.scope).pathname)) return response;
      let html = await response.text();
      const insertBeforeBodyClose = (source, snippet) => {
        const index = source.toLowerCase().lastIndexOf("</body>");
        return index < 0 ? source + snippet : source.slice(0, index) + snippet + source.slice(index);
      };
      html = html.replaceAll('rock-community-feed.js', 'rock-community-feed-v2.js?media=global-nav-20261201');
      html = html.replace('rock-wow.js?v=1','rock-wow.js?v=4').replace('rock-wow.css?v=1','rock-wow.css?v=4');
      html = html.replace('rock-pwa.js?pwa=call-device-check-20261031b','rock-pwa.js?pwa=notice-read-v1');
      for (const file of ['meeting-room-chat.js', 'meeting-room-guest.js', 'rock-community-feed-v2.js', 'rock-connect.js', 'rock-meeting-100.js']) {
        if (!html.includes(file)) {
          const scriptUrl = new URL(file === 'rock-community-feed-v2.js' ? file + '?media=global-nav-20261201' : file === 'rock-connect.js' ? file + '?connect=messenger-v5-lean' : file === 'rock-meeting-100.js' ? file + '?meeting=20261029a' : file, self.registration.scope).href;
          const script = '<script src="' + scriptUrl + '" defer><\/script>';
          html = insertBeforeBodyClose(html, script);
        }
      }
      if (!html.includes("rock-admin-icon-fix")) {
        const adminFix = '<script>/* rock-admin-icon-fix */(function(){function moveAdmin(){var nav=document.querySelector(".nav-inner"),button=nav&&nav.querySelector("#adminNavButton");if(!nav||!button)return;button.textContent="🔐";button.setAttribute("aria-label","ADMIN / EDIT");button.title="ADMIN / EDIT";button.classList.add("rock-admin-icon");if(nav.lastElementChild!==button)nav.append(button)}var style=document.createElement("style");style.textContent="#adminNavButton.rock-admin-icon{display:inline-flex!important;align-items:center;justify-content:center;width:28px!important;height:28px!important;min-width:28px!important;box-sizing:border-box;padding:0!important;margin-left:4px;font-size:13px!important;line-height:1;border-radius:50%;opacity:.68;flex:0 0 28px}#adminNavButton.rock-admin-icon:hover,#adminNavButton.rock-admin-icon:focus-visible{opacity:1}";document.head.appendChild(style);moveAdmin();var nav=document.querySelector(".nav-inner");if(nav)new MutationObserver(moveAdmin).observe(nav,{childList:true})})();<\/script>';
        html = insertBeforeBodyClose(html, adminFix);
      }
      const headers = new Headers(response.headers);
      headers.delete('content-length');
      headers.delete('content-encoding');
      headers.delete('transfer-encoding');
      return new Response(html, { status: response.status, statusText: response.statusText, headers });
    } catch (_) {
      const offline=await caches.match(new URL('offline.html',self.registration.scope).href);return offline||new Response('<h1>ROCK ESPORTS</h1><p>Offline. Connect to the internet and retry.</p>',{headers:{'Content-Type':'text/html; charset=utf-8'}});
    }
  })());
});

// Only the small public App shell is cached. Backend/auth/media requests pass through uncached.
self.addEventListener('push',event=>{
 let payload={};try{payload=event.data?event.data.json():{};}catch(_){}
 const connect=payload?.data;
 if(connect?.audience==='connect'){
  const call=connect.kind==='call';
  const id=call?connect.call_id:connect.message_id;
  if(!validConnectId(connect.room_id)||!validConnectId(id)||(!call&&connect.kind!=='message'))return;
  const expired=call&&!(Date.parse(connect.expires_at)>Date.now());
  event.waitUntil(self.registration.showNotification(
   expired?'ROCK CONNECT • Call invitation expired':String(payload.title||'ROCK CONNECT').slice(0,120),
   {body:expired?'Open CONNECT to check your call history.':String(payload.body||'Open CONNECT.').slice(0,160),
    icon:new URL('assets/icons/rock-192.png',self.registration.scope).href,
    tag:'rock-connect-'+connect.kind+'-'+id,silent:expired,data:connect}
  ));
  return;
 }
  const ownerRegistration=payload?.data;
  if(ownerRegistration?.audience==='owner-registration'){
    const registrationId=ownerRegistration.registration_id;
    if(!validConnectId(registrationId))return;
    event.waitUntil(self.registration.showNotification(String(payload.title||'ROCK ESPORTS · New registration').slice(0,120),{
      body:String(payload.body||'New registration. Open the Owner dashboard.').slice(0,240),
      icon:new URL('assets/icons/rock-192.png',self.registration.scope).href,
      tag:'rock-owner-registration-'+registrationId,
      data:{audience:'owner-registration',section:'registration'}
    }));
    return;
  }
 const allowed=new Set(['home','about','management','members','statements','contact','tournament','registration','group-division','tdm-group-division','live-draw','connect','jersey-preview','meeting','rock-meeting-room','notifications']);
 const audience=payload?.data?.audience==='members'?'members':'public';const section=audience==='members'?'rock-meeting-room':allowed.has(payload?.data?.section)?payload.data.section:'notifications';
 const isCall=audience==='members'&&payload?.data?.kind==='call'&&/^[0-9a-f-]{36}$/i.test(payload?.data?.call_id||'');const expired=isCall&&Date.parse(payload.data.expires_at)<=Date.now();
 const deviceTest=payload?.data?.kind==='device-test'&&/^[0-9a-f-]{36}$/i.test(payload?.data?.test_id||'')?payload.data.test_id:null;
 const notice=String(payload?.data?.notice_id||'');const id=/^[0-9a-f-]{36}$/i.test(notice)?notice:'';
 event.waitUntil(self.registration.showNotification(String(expired?'ROCK ESPORTS • Missed call / छुटेको कल':payload.title||'ROCK ESPORTS').slice(0,120),{body:String(payload.body||'A new update is available.').slice(0,1200),icon:new URL('assets/icons/rock-192.png',self.registration.scope).href,tag:deviceTest?'rock-device-test-'+deviceTest:isCall?'rock-call-'+payload.data.call_id:'rock-app-'+audience+'-'+(id||section),renotify:!expired,silent:!!expired,...(isCall?{actions:[{action:'open-call',title:'Open call / कल खोल्नुहोस्'}]}:{}),data:{audience,section,notice_id:id,...(deviceTest?{kind:'device-test',test_id:deviceTest}:{}),...(isCall?{kind:'call',call_id:payload.data.call_id,expires_at:payload.data.expires_at}:{})}}).then(async()=>{if(deviceTest){const windows=await clients.matchAll({type:'window',includeUncontrolled:true});for(const client of windows){const u=new URL(client.url),scope=new URL(self.registration.scope);if(u.origin===scope.origin&&u.pathname.startsWith(scope.pathname))client.postMessage({type:'ROCK_DEVICE_TEST_RECEIVED',test_id:deviceTest});}}}));
});
const validConnectId=id=>typeof id==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
self.addEventListener('notificationclick',event=>{
 const owner=event.notification.data;
 if(owner?.audience==='owner-registration'){
   event.notification.close();
   const destination=new URL('./',self.registration.scope);destination.hash='registration';
   event.waitUntil((async()=>{const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of windows){const current=new URL(client.url);if(current.origin===destination.origin&&(current.pathname===destination.pathname||current.pathname===destination.pathname+'index.html')){await client.focus();client.postMessage({type:'ROCK_NOTICE_OPEN',section:'registration'});return;}}return self.clients.openWindow(destination.href);})());
   return;
 }
 const connect=event.notification.data;
 if(connect?.audience==='connect'){
  event.notification.close();
  if(!validConnectId(connect.room_id))return;
  const destination=new URL('./',self.registration.scope);
  destination.hash='connect';
  destination.searchParams.set('connect_room',connect.room_id);
  if(connect.kind==='call'&&validConnectId(connect.call_id))destination.searchParams.set('connect_call',connect.call_id);
  event.waitUntil((async()=>{
   const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
   const app=windows.find(client=>{
    const url=new URL(client.url);
    return url.origin===destination.origin&&(url.pathname===destination.pathname||url.pathname===destination.pathname+'index.html');
   });
   if(app){
    await app.focus();
    app.postMessage({type:'ROCK_CONNECT_OPEN',room_id:connect.room_id,call_id:connect.call_id});
   }else await self.clients.openWindow(destination.href);
  })());
  return;
 }
 event.notification.close();const data=event.notification.data||{};const destination=new URL('./',self.registration.scope);destination.hash=data.audience==='members'?'rock-meeting-room':data.section||'notifications';const callId=data.kind==='call'&&/^[0-9a-f-]{36}$/i.test(data.call_id||'')?data.call_id:null;if(callId)destination.searchParams.set('call',callId);else if(data.audience==='members'&&data.notice_id)destination.searchParams.set('notice',data.notice_id);
 event.waitUntil((async()=>{const windows=await clients.matchAll({type:'window',includeUncontrolled:true});for(const client of windows){const current=new URL(client.url),scope=new URL(self.registration.scope);if(current.origin===scope.origin&&current.pathname.startsWith(scope.pathname)){await client.focus();client.postMessage({type:data.kind==='device-test'?'ROCK_DEVICE_TEST_OPEN':callId?'ROCK_CALL_OPEN':'ROCK_NOTICE_OPEN',...data});return;}}return clients.openWindow(destination.href);})());
});

