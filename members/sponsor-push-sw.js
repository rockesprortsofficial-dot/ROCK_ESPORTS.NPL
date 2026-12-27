// Dedicated scope; does not replace ROCK ESPORTS' existing PWA service worker.
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
 let test=false;try{test=event.data?.json()?.type==="sponsorship-test"}catch{}
 event.waitUntil(self.registration.showNotification(test?"ROCK ESPORTS • Test notification":"ROCK ESPORTS • New support received",{
  body:test?"Owner notification is working.":"New sponsorship or support form received. Open Owner Control to review.",
  icon:new URL("../../assets/icons/rock-192.png",self.registration.scope).href,
  tag:test?"rock-sponsor-test":"rock-sponsor-"+Date.now(),
  data:{type:"rock-sponsorship-owner"}
 }));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const destination=new URL("../sponsorship-admin.html",self.registration.scope).href;
 event.waitUntil((async()=>{
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  for(const client of windows){if(client.url===destination){await client.focus();return}}
  const existing=windows.find(client=>new URL(client.url).origin===new URL(destination).origin);
  if(existing&&"navigate" in existing){try{await existing.navigate(destination);await existing.focus();return}catch{}}
  await self.clients.openWindow(destination);
 })());
});
