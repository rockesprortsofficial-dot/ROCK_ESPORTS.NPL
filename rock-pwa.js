/* TDM extension: does not change App/notifications behavior. */
(()=>{const s=document.createElement("script");s.src=new URL("rock-tdm.js?tdm=20261213archive",document.baseURI).href;s.async=false;document.head.appendChild(s);})();
(()=>{'use strict';if(window.__rockPwaApp)return;window.__rockPwaApp=true;
const API='https://pokdcjqvyjddbixqaktj.supabase.co/functions/v1/rock-app-notifications',KEY='sb_publishable_jK4Pnt8Ou9lZOmQ2AEB60w_YFytJcbp',base=new URL('./',document.baseURI),L=(a,b)=>a+' / '+b;
let deviceQueue=Promise.resolve();const queueDevice=job=>(deviceQueue=deviceQueue.catch(()=>{}).then(job));let config=null,registration=null,subscription=null,memberSession=null,memberLinked=false,installEvent=null,deviceBusy=false,publication=null,pendingNotice=new URL(location.href).searchParams.get('notice'),ownerBusy=false,subscriptionConflict=false,pendingDeviceTest=null,receivedDeviceTest=null;
const store={get(k,fallback){try{return localStorage.getItem(k)??fallback;}catch(_){return fallback;}},set(k,v){try{localStorage.setItem(k,v);}catch(_){}}};
// Read state for the public website feed, shared by tabs in this browser.
const noticeBadge=document.getElementById('rockNotificationCount');
const noticeList=document.getElementById('rockNotificationList');
if(noticeBadge&&noticeList&&typeof window.rockRenderNotifications==='function'){
 const readKey='rockPublicNoticeReadIds';
 const readSaved=()=>{
  try{const saved=JSON.parse(store.get(readKey,'[]'));return Array.isArray(saved)?saved:[];}catch(_){return [];}
 };
 let readIds=new Set(readSaved()),noticeIds=[];
 function refreshNoticeBadge(){
  if(!document.hidden&&location.hash==='#notifications'&&noticeIds.length){
   for(const id of readSaved())readIds.add(id);
   const newReads=noticeIds.filter(id=>!readIds.has(id));
   if(newReads.length){
    const recent=[...readIds,...newReads].slice(-500);
    readIds=new Set(recent);
    store.set(readKey,JSON.stringify(recent));
   }
  }
  const unread=noticeIds.filter(id=>!readIds.has(id)).length;
  noticeBadge.textContent=String(unread);
  noticeBadge.hidden=unread===0;
  noticeBadge.style.display=unread===0?'none':'';
 }
 const renderNotices=window.rockRenderNotifications;
 window.rockRenderNotifications=function(rows){
  renderNotices(rows);
  noticeIds=Array.isArray(rows)?Array.from(new Set(rows.filter(row=>row?.id!=null).map(row=>String(row.id)))):[];
  refreshNoticeBadge();
 };
 window.addEventListener('hashchange',refreshNoticeBadge);
 document.addEventListener('visibilitychange',refreshNoticeBadge);
 window.addEventListener('storage',event=>{
  if(event.key===readKey){
   for(const id of readSaved())readIds.add(id);
   refreshNoticeBadge();
  }
 });
 refreshNoticeBadge();
 if(noticeList.querySelector('.rock-notification-card'))window.rockLoadNotifications();
}
let deviceToken=store.get('rockAppDeviceToken','');if(!/^[0-9a-f]{64}$/.test(deviceToken)){deviceToken=Array.from(crypto.getRandomValues(new Uint8Array(32))).map(v=>v.toString(16).padStart(2,'0')).join('');store.set('rockAppDeviceToken',deviceToken);}
const style=document.createElement('style');style.textContent=`#rockAppDialog[hidden]{display:none!important}#rockAppDialog{position:fixed;inset:0;z-index:1000100;background:#010812dd;display:grid;place-items:center;padding:12px;color:#edf7ff;font:14px system-ui}#rockAppDialog *{box-sizing:border-box}#rockAppDialog [hidden]{display:none!important}#rockAppCard{width:min(560px,100%);max-height:94dvh;overflow:auto;background:#081b2c;border:1px solid #2b6793;border-radius:20px;padding:20px}#rockAppCard header{display:flex;align-items:center;gap:12px;margin-bottom:14px}#rockAppCard header img{width:58px;height:58px;border-radius:13px}#rockAppCard header strong{flex:1;font-size:18px}#rockAppCard button{cursor:pointer;border:1px solid #28618b;border-radius:10px;background:#0a78bb;color:#fff;padding:10px 13px;font:inherit;margin:4px 3px 4px 0}#rockAppCard button:disabled{opacity:.5;cursor:wait}#rockAppCard p{line-height:1.65;color:#bad0e2}#rockAppCard label{display:flex;align-items:center;gap:9px;padding:10px 0;line-height:1.5}#rockAppCard input[type=checkbox]{width:20px;height:20px;flex:0 0 20px}#rockAppCard input[readonly]{width:100%;background:#102c43;color:#cee8fa;border:1px solid #356b91;border-radius:9px;padding:10px}#rockAppPrivateList article{border:1px solid #285575;background:#0d263c;border-radius:12px;padding:12px;margin:10px 0;overflow-wrap:anywhere}#rockAppPrivateList article p{white-space:pre-wrap;margin:7px 0}#rockAppPrivateList small{color:#9bb8cd}#rockAppCard .app-divider{border-top:1px solid #24506f;margin-top:14px;padding-top:14px}#rockAppCard #rockAppClose{background:#17374e}#rockAppStatus{min-height:22px}#rockAppOwnerAudience{width:100%;padding:11px;border-radius:9px;border:1px solid #39718e;background:#071e31;color:white}#rockAppOwnerPreview{margin:10px 0}.rock-app-card{border:1px solid #23649a;border-radius:14px;background:#081f34;padding:14px;margin:14px 0}.rock-app-card p{color:#b6cee2;line-height:1.6}.rock-app-card button{cursor:pointer;border:0;border-radius:9px;background:#0878bd;color:white;padding:11px 15px;font-weight:700}@media(max-width:500px){#rockAppCard{padding:15px}#rockAppCard header strong{font-size:16px}}`;document.head.append(style);
const modal=document.createElement('div');modal.id='rockAppDialog';modal.hidden=true;modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','ROCK ESPORTS App and notifications');modal.innerHTML=`<section id="rockAppCard"><header><img src="${new URL('assets/icons/rock-192.png',base)}" alt="ROCK ESPORTS logo"><strong>ROCK ESPORTS App</strong><button id="rockAppClose" aria-label="Close App settings">✕</button></header><button id="rockAppInstall">📲 Install / App थप्नुहोस्</button><button id="rockAppCopyLink">🔗 Install link</button><input id="rockAppInstallLink" readonly hidden aria-label="App install link"><div id="rockAppInstructions" hidden><p><b>Android / PC:</b> Chrome वा Edge को menu → Install app / Add to Home screen.</p><p><b>iPhone:</b> Safari → Share → Add to Home Screen → Add. त्यसपछि Home Screen को ROCK ESPORTS खोल्नुहोस्। Push का लागि iOS 16.4 वा नयाँ चाहिन्छ।</p><p><b>Mac:</b> समर्थित Chrome/Edge बाट Install, वा Safari को File → Add to Dock प्रयोग गर्नुहोस्।</p></div><div class="app-divider"><h3>🔔 सूचना / Notifications</h3><p>यो device मा सूचना खोल्नुहोस्: सार्वजनिक पोस्ट, गोप्य सूचना र सदस्यका incoming call। / Enable public announcements, private notices and incoming-call alerts on this device.</p><button id="rockAppEnable" disabled>🔔 सूचना खोल्नुहोस् / Enable notifications</button><label><input id="rockAppPublic" type="checkbox">सबैका लागि सार्वजनिक सूचना / Public announcements</label><label><input id="rockAppMembers" type="checkbox" disabled>यो device का गोप्य सदस्य सूचना / Private member alerts on this device</label><p id="rockAppMemberStatus">गोप्य सूचनाका लागि यही device मा Meeting Room login गर्नुहोस्। / Sign in to Meeting Room on this device for private alerts.</p><button id="rockAppMemberLogin">🔐 Meeting Room login</button><button id="rockAppPrivateInbox">📩 गोप्य सूचना पढ्नुहोस् / Private notices</button><button id="rockAppTestDevice" disabled>🧪 यही device जाँच / Test only this device</button><p id="rockAppStatus" role="status"></p></div><section class="app-divider" id="rockOwnerRegistrationAlerts" hidden><h3>🔔 OWNER ONLY · नयाँ Registration</h3><p>TDM, Classic वा WOW दर्ता भएपछि Owner को Notification अनुमति भएका व्यक्तिगत डिभाइसमा सूचना आउँछ। यो डिभाइसमा अनुमति पहिले नै खुलेको भए स्वतः जोडिन्छ; चाहनु भए Disable गर्न सकिन्छ। सार्वजनिक वा सदस्य सूचना होइन। वेबसाइट बन्द हुँदा पनि काम गर्छ।</p><button type="button" id="rockOwnerRegEnable">Enable owner registration alerts</button><button type="button" id="rockOwnerRegDisable" disabled>Disable on this device</button><button type="button" id="rockOwnerRegTest" disabled>Test only this owner device</button><p id="rockOwnerRegStatus" role="status"></p></section><section class="app-divider" id="rockAppPrivateSection" hidden><h3>🔒 सदस्यका गोप्य सूचना / Private member notices</h3><div id="rockAppPrivateList"></div></section></section>`;document.body.append(modal);
const $=id=>document.getElementById(id),say=t=>{$('rockAppStatus').textContent=t||'';},asBytes=s=>Uint8Array.from(atob((s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function request(action,body={},token){const r=await fetch(API,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(action==='publish'?110000:8000),headers:{apikey:KEY,Authorization:'Bearer '+(token||KEY),'Content-Type':'application/json'},body:JSON.stringify({action,...body})});const data=await r.json().catch(()=>({}));if(!r.ok){const error=Error(data.error||L('पुनः प्रयास गर्नुहोस्','Please try again'));error.status=r.status;throw error;}return data;}

const ownerRegApi=API.replace(/rock-app-notifications$/,'rock-owner-registration');
let ownerRegLinked=false,ownerRegBusy=false,ownerRegGeneration=0,ownerRegAutoEndpoint='';
const ownerRegStatus=text=>$('rockOwnerRegStatus').textContent=text;
async function ownerRegSession(){if(typeof getAdminSession!=='function')return null;const session=await getAdminSession();if(session?.user?.email?.toLowerCase()!=='rockesprorts.official@gmail.com')return null;return session;}
async function ownerRegRequest(action,session){if(!subscription||!session?.access_token)throw Error('Owner login and device subscription required.');const response=await fetch(ownerRegApi,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(20000),headers:{apikey:KEY,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,endpoint:subscription.endpoint,device_token:deviceToken})});const result=await response.json().catch(()=>({}));if(!response.ok){const error=Error(result.error||'Owner notification unavailable');error.status=response.status;throw error;}return result;}
function ownerRegControls(){ $('rockOwnerRegEnable').disabled=ownerRegBusy||ownerRegLinked||!config?.configured||!registration||!window.PushManager||!window.Notification;$('rockOwnerRegDisable').disabled=ownerRegBusy||!ownerRegLinked;$('rockOwnerRegTest').disabled=ownerRegBusy||!ownerRegLinked; }
async function refreshOwnerRegistration(){
 const generation=++ownerRegGeneration;let session;
 try{session=await ownerRegSession();if(generation!==ownerRegGeneration)return;$('rockOwnerRegistrationAlerts').hidden=!session;if(!session){ownerRegLinked=false;return;}if(ownerRegBusy)return;ownerRegLinked=false;if(subscription){try{ownerRegLinked=!!(await ownerRegRequest('status',session)).linked;}catch(e){if(e.status!==404)throw e;}}if(generation!==ownerRegGeneration)return;ownerRegStatus(ownerRegLinked?'✓ Owner registration alerts ON — this device only.':'Owner registration alerts are OFF on this device.');}catch(e){if(generation===ownerRegGeneration)ownerRegStatus(e.message);}
 finally{if(generation===ownerRegGeneration)ownerRegControls();}
}

async function autoLinkOwnerRegistration(){
 if((subscription?.endpoint&&ownerRegAutoEndpoint===subscription.endpoint)||ownerRegBusy||store.get('rockOwnerRegOptOut','false')==='true'||!subscription||window.Notification?.permission!=='granted')return;
 ownerRegBusy=true;ownerRegControls();
 try{
  const session=await ownerRegSession();if(!session)return;
  ownerRegAutoEndpoint=subscription.endpoint;
  await queueDevice(async()=>{
   const device=await request('status',{endpoint:subscription.endpoint,device_token:deviceToken});
   if(!device.registered)await request('register',{subscription:subscription.toJSON(),device_token:deviceToken,public_opt_in:store.get('rockAppPublic','false')==='true'});
   const status=await ownerRegRequest('status',session);
   if(!status.linked)await ownerRegRequest('link',session);
   ownerRegLinked=true;
  });
  ownerRegStatus('✓ Owner registration alerts ON — this device only.');
 }catch(e){ownerRegAutoEndpoint='';ownerRegStatus(e.message);}
 finally{ownerRegBusy=false;ownerRegControls();}
}
$('rockOwnerRegEnable').onclick=async()=>{
 if(ownerRegBusy)return;ownerRegBusy=true;ownerRegControls();
 try{
  if(!registration||!config?.configured||!window.PushManager||!window.Notification)throw Error('Install ROCK ESPORTS App or use a supported browser.');
  if(Notification.permission==='denied')throw Error('Allow notification permission in browser settings.');
  if(!subscription){subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:asBytes(config.public_key)});}
  const session=await ownerRegSession();if(!session)throw Error('Owner login required.');
  await queueDevice(async()=>{
    const status=await request('status',{endpoint:subscription.endpoint,device_token:deviceToken});
    if(!status.registered)await request('register',{subscription:subscription.toJSON(),device_token:deviceToken,public_opt_in:store.get('rockAppPublic','false')==='true'});
    const result=await ownerRegRequest('link',session);ownerRegLinked=result.linked;store.set('rockOwnerRegOptOut','false');ownerRegAutoEndpoint=subscription.endpoint;
  });
  ownerRegStatus('✓ Owner registration alerts ON — this device only.');await deviceStatus();
 }catch(e){ownerRegStatus(e.message);}finally{ownerRegBusy=false;ownerRegControls();}
};
$('rockOwnerRegDisable').onclick=async()=>{
 if(ownerRegBusy)return;ownerRegBusy=true;ownerRegControls();try{const session=await ownerRegSession();if(!session)throw Error('Owner login required.');await ownerRegRequest('unlink',session);store.set('rockOwnerRegOptOut','true');ownerRegAutoEndpoint='';ownerRegLinked=false;ownerRegStatus('Owner registration alerts disabled on this device.');}catch(e){ownerRegStatus(e.message);}finally{ownerRegBusy=false;ownerRegControls();}
};
$('rockOwnerRegTest').onclick=async()=>{
 if(ownerRegBusy)return;ownerRegBusy=true;ownerRegControls();try{const session=await ownerRegSession();if(!session)throw Error('Owner login required.');await ownerRegRequest('test',session);ownerRegStatus('✓ Test notification sent to this owner device.');}catch(e){ownerRegStatus(e.message);}finally{ownerRegBusy=false;ownerRegControls();}
};


const connectDeviceKey='rockConnectPushDevice';
function connectDevice(){
 try{return JSON.parse(store.get(connectDeviceKey,'null'));}catch(_){return null;}
}
window.rockConnectPush=async(session,enable=false)=>{
 if(!enable)await pwaReady;
 if(enable){
  if(!window.Notification||!window.PushManager||!registration)throw Error(L('समर्थित डिभाइसमा App खोल्नुहोस्।','Open the App on a supported device.'));
  if(Notification.permission!=='granted'&&await Notification.requestPermission()!=='granted')throw Error(L('सूचना अनुमति दिइएन।','Notification permission was not granted.'));
 }
 return queueDevice(async()=>{
  const saved=connectDevice(),user=session?.user?.id;
  const current=await registration?.pushManager?.getSubscription();
  if(saved&&(!user||user!==saved.user||current?.endpoint!==saved.endpoint||window.Notification?.permission!=='granted')){
   await request('connect_unlink',{endpoint:saved.endpoint,user_id:saved.user,device_token:deviceToken});
   store.set(connectDeviceKey,'null');
  }
  if(!user)return false;
  if(!registration||window.Notification?.permission!=='granted')return false;
  if(!config?.configured)config=await request('config');
  if(!config?.configured)throw Error(L('Push सेटअप बाँकी छ।','Push setup is incomplete.'));
  const active=current||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:asBytes(config.public_key)});
  await request('connect_link',{subscription:active.toJSON(),device_token:deviceToken},session.access_token);
  store.set(connectDeviceKey,JSON.stringify({endpoint:active.endpoint,user}));
  subscription=active;
  await deviceStatus();
  return true;
 });
};
function open(){modal.hidden=false;syncControls();$('rockAppClose').focus();void autoLinkOwnerRegistration().then(()=>refreshOwnerRegistration());}window.rockAppOpen=open;
function close(){modal.hidden=true;clearPrivate();}function clearPrivate(){$('rockAppPrivateSection').hidden=true;$('rockAppPrivateList').replaceChildren();}
$('rockAppClose').onclick=close;modal.onclick=e=>{if(e.target===modal)close();};document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!modal.hidden)close();});
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installEvent=event;syncControls();});window.addEventListener('appinstalled',()=>{installEvent=null;syncControls();say(L('App थपियो','App installed'));});
$('rockAppInstall').onclick=async()=>{if(installEvent){const event=installEvent;installEvent=null;await event.prompt();await event.userChoice;syncControls();}else $('rockAppInstructions').hidden=!$('rockAppInstructions').hidden;};
$('rockAppCopyLink').onclick=async()=>{const link=new URL('./?install=1#home',base).href;$('rockAppInstallLink').value=link;$('rockAppInstallLink').hidden=false;try{await navigator.clipboard.writeText(link);say(L('Install link कपी भयो','Install link copied'));}catch(_){$('rockAppInstallLink').select();}};
function syncControls(){const allowed=window.Notification&&Notification.permission==='granted';$('rockAppEnable').disabled=!config?.configured||!registration||!window.PushManager||!window.Notification;$('rockAppTestDevice').disabled=!subscription||!memberSession||!memberLinked||deviceBusy;$('rockAppPublic').disabled=!subscription||!allowed||deviceBusy;$('rockAppMembers').disabled=!subscription||!allowed||deviceBusy||(!memberSession&&!memberLinked);$('rockAppPublic').checked=store.get('rockAppPublic','true')==='true'&&!!subscription;$('rockAppMembers').checked=memberLinked;$('rockAppInstall').textContent=matchMedia('(display-mode: standalone)').matches||navigator.standalone?L('App चलिरहेको छ','App mode active'):installEvent?'📲 '+L('App Install गर्नुहोस्','Install App'):'📲 '+L('App कसरी थप्ने','Install instructions');$('rockAppMemberStatus').textContent=memberLinked?L('यो device गोप्य सदस्य सूचनासँग जोडिएको छ।','Private notices are enabled for this device.'):memberSession?L('Login प्रमाणित छ। सूचना अनुमति दिएर निजी alerts खोल्नुहोस्।','Member verified. Enable notifications for private alerts.'):L('यही device मा Meeting Room login चाहिन्छ।','Sign in to Meeting Room on this device for private alerts.');}
async function deviceStatus(){if(!subscription)return;try{const data=await request('status',{endpoint:subscription.endpoint,device_token:deviceToken});if(data.registered){memberLinked=data.member_linked;store.set('rockAppPublic',String(data.public_opt_in));}subscriptionConflict=false;syncControls();}catch(e){if(e.status===403)subscriptionConflict=true;say(subscriptionConflict?L('पुरानो notification सम्बन्ध Reset गर्न Enable थिच्नुहोस्; त्यसपछि फेरि Enable गर्नुहोस्।','Press Enable to reset the old notification connection, then Enable again.'):e.message);}}
async function registerDevice(){if(!subscription)return;const verifiedSession=memberSession;const wantsPrivate=!!verifiedSession&&store.get('rockAppPrivateWanted','true')==='true';const data=await queueDevice(()=>request('register',{subscription:subscription.toJSON(),device_token:deviceToken,public_opt_in:store.get('rockAppPublic','true')==='true',...(wantsPrivate?{member_opt_in:true}:{})},wantsPrivate?verifiedSession.token:null));memberLinked=data.member_linked;syncControls();void autoLinkOwnerRegistration();}
$('rockAppEnable').onclick=async()=>{if(deviceBusy)return;if(!window.Notification||!window.PushManager||!registration){say(L('पहिले Home Screen मा App थप्नुहोस् वा समर्थित browser प्रयोग गर्नुहोस्।','Add the App to your Home Screen or use a supported browser first.'));$('rockAppInstructions').hidden=false;return;}if(Notification.permission==='denied'){say(L('Browser वा device settings मा ROCK ESPORTS को notification अनुमति खोल्नुहोस्।','Allow ROCK ESPORTS notifications in browser/device settings.'));return;}if(!config?.configured){say(L('Owner ले push setup पूरा गर्नुपर्छ।','Push setup is not ready.'));return;}deviceBusy=true;syncControls();try{if(subscriptionConflict&&subscription){const removed=await subscription.unsubscribe();if(!removed)throw Error('Reset failed. Check browser notification settings.');subscription=null;memberLinked=false;subscriptionConflict=false;say(L('सम्बन्ध Reset भयो। फेरि Enable थिचेर अनुमति दिनुहोस्।','Connection reset. Press Enable again to reconnect notifications.'));return;}const promise=subscription?Promise.resolve(subscription):registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:asBytes(config.public_key)});subscription=await promise;await registerDevice();say(L('यो device मा सूचना खोलियो।','Notifications enabled on this device.'));}catch(e){if(e.status===403)subscriptionConflict=true;say(e.message);}finally{deviceBusy=false;syncControls();}};
$('rockAppPublic').onchange=async()=>{const wanted=$('rockAppPublic').checked;deviceBusy=true;syncControls();try{await queueDevice(()=>request('preferences',{endpoint:subscription.endpoint,device_token:deviceToken,public_opt_in:wanted}));store.set('rockAppPublic',String(wanted));say(L('सार्वजनिक सूचनाको छनोट सुरक्षित भयो।','Public notification preference saved.'));}catch(e){say(e.message);}finally{deviceBusy=false;syncControls();}};
$('rockAppMembers').onchange=async()=>{const wanted=$('rockAppMembers').checked;if(wanted&&!memberSession){say(L('पहिले यही device मा login गर्नुहोस्।','Sign in on this device first.'));syncControls();return;}deviceBusy=true;syncControls();try{const verifiedToken=memberSession?.token;await queueDevice(()=>request('preferences',{endpoint:subscription.endpoint,device_token:deviceToken,member_opt_in:wanted},verifiedToken));memberLinked=wanted;store.set('rockAppPrivateWanted',String(wanted));say(L('यो device को गोप्य सूचनाको छनोट सुरक्षित भयो।','Private alert preference saved for this device.'));}catch(e){say(e.message);}finally{deviceBusy=false;syncControls();}};
$('rockAppMemberLogin').onclick=()=>{close();location.hash='#rock-meeting-room';$('rlName')?.focus();};
async function loadPrivate(){clearPrivate();if(!memberSession){say(L('गोप्य सूचना पढ्न यही device मा Meeting Room login गर्नुहोस्।','Sign in to Meeting Room on this device to read private notices.'));return;}const current=memberSession;try{const data=await request('private_inbox',{},current.token);if(memberSession!==current)return;const list=$('rockAppPrivateList');for(const notice of data.notices){const article=document.createElement('article'),title=document.createElement('strong'),text=document.createElement('p'),time=document.createElement('small');title.textContent=notice.title;text.textContent=notice.message;time.textContent=new Date(notice.created_at).toLocaleString();article.append(title,text,time);if(notice.id===pendingNotice)article.style.borderColor='#6ac0ff';list.append(article);}if(!list.children.length)list.textContent=L('अहिले कुनै गोप्य सूचना छैन।','No private notices yet.');$('rockAppPrivateSection').hidden=false;pendingNotice=null;}catch(e){say(e.message);}}
$('rockAppTestDevice').onclick=async()=>{if(deviceBusy||!memberSession)return;deviceBusy=true;pendingDeviceTest=crypto.randomUUID();syncControls();say(L('यही device मा परीक्षण पठाउँदै…','Sending a test only to this device…'));try{await request('test_device',{device_token:deviceToken,endpoint:subscription.endpoint,test_id:pendingDeviceTest},memberSession.token);if(receivedDeviceTest!==pendingDeviceTest)say(L('Push सेवाले स्वीकार गर्‍यो। Browser मा प्राप्त भएको पुष्टि पर्खँदै…','Push provider accepted. Waiting for browser receipt…'));}catch(e){say(e.message);}finally{deviceBusy=false;syncControls();}};
$('rockAppPrivateInbox').onclick=()=>{open();loadPrivate();};
window.addEventListener('rock-member-session',event=>{memberSession=event.detail;syncControls();if(subscription&&window.Notification&&Notification.permission==='granted'&&store.get('rockAppPrivateWanted','true')==='true')registerDevice().then(()=>{syncControls();}).catch(e=>say(e.message));if(pendingNotice){open();loadPrivate();}});
window.rockAppMemberLogout=async()=>{memberSession=null;memberLinked=false;clearPrivate();syncControls();if(subscription){store.set('rockAppUnlinkPending','true');try{await queueDevice(()=>request('preferences',{endpoint:subscription.endpoint,device_token:deviceToken,member_opt_in:false}));memberLinked=false;syncControls();store.set('rockAppUnlinkPending','false');}catch(_){}}if(registration?.getNotifications)registration.getNotifications().then(items=>items.filter(n=>n.data?.audience==='members').forEach(n=>n.close())).catch(()=>{});};
function routeNotice(data){if(data.audience==='members'){pendingNotice=data.notice_id;location.hash='#rock-meeting-room';open();loadPrivate();}else if(/^[a-z0-9-]+$/.test(data.section||''))location.hash='#'+data.section;}
navigator.serviceWorker?.addEventListener('message',event=>{if(event.data?.type==='ROCK_DEVICE_TEST_RECEIVED'&&event.data.test_id===pendingDeviceTest){receivedDeviceTest=event.data.test_id;say(L('सफल: यही browser ले परीक्षण सूचना प्राप्त गर्‍यो।','Success: this browser received the test notification.'));}else if(event.data?.type==='ROCK_DEVICE_TEST_OPEN'){open();say(L('सफल: परीक्षण सूचना खोलेर App मा आउनुभयो।','Success: test notification opened in the App.'));}else if(event.data?.type==='ROCK_CALL_OPEN'){close();location.hash='#rock-meeting-room';}else if(event.data?.type==='ROCK_NOTICE_OPEN'&&event.data?.kind!=='call')routeNotice(event.data);});
const nav=document.querySelector('.nav-inner');if(nav){const b=document.createElement('button');b.type='button';b.id='rockAppNav';b.textContent='📲 APP';b.setAttribute('aria-label','Install App and notification settings');b.onclick=open;const admin=$('adminNavButton');nav.insertBefore(b,admin||null);}
for(const id of ['notifications']){const target=document.querySelector('#'+id+' .container');if(target){const card=document.createElement('div');card.className='rock-app-card';const text=document.createElement('p');text.textContent=L('ROCK ESPORTS App थप्नुहोस् र यो device मा सूचना खोल्नुहोस्।','Install ROCK ESPORTS and enable notifications on this device.');const b=document.createElement('button');b.type='button';b.textContent='📲 '+L('App र सूचना','App & notifications');b.onclick=open;card.append(text,b);const head=target.querySelector('.head');if(head)head.after(card);else target.prepend(card);}}
const oldPush=$('rockEnablePushBtn');if(oldPush){const button=oldPush.cloneNode(true);oldPush.replaceWith(button);button.textContent='🔔 '+L('यो device को App सूचना','App notifications on this device');button.onclick=open;}
const observer=new MutationObserver(()=>{const header=document.querySelector('#rpmSide .rpmTools');if(header&&!$('rpmAppSettings')){const b=document.createElement('button');b.id='rpmAppSettings';b.type='button';b.textContent='🔔';b.title='App notifications / App सूचना';b.onclick=open;header.append(b);}});observer.observe(document.body,{childList:true,subtree:true});
// The existing owner login is reused; public/private publication is server-authorized.
const oldPublish=$('rockPublishNoticeBtn');if(oldPublish){const label=document.createElement('label');label.textContent=L('कसलाई सूचना पठाउने?','Who receives this notice?');const select=document.createElement('select');select.id='rockAppOwnerAudience';for(const [value,text] of [['public',L('सार्वजनिक — अनुमति दिएका सबै device','Public — all subscribed devices')],['members',L('गोप्य — login गरेका device मात्र','Private — verified member devices only')]])select.append(new Option(text,value));label.append(select);oldPublish.before(label);const button=oldPublish.cloneNode(true);button.removeAttribute('onclick');button.textContent='📢 '+L('पोस्ट र सूचना पठाउनुहोस्','Publish & notify');oldPublish.replaceWith(button);const preview=document.createElement('button');preview.id='rockAppOwnerPreview';preview.type='button';preview.className='module-btn';preview.textContent=L('पठाउनु अघि device संख्या जाँच','Check audience — no notification sent');button.before(preview);const hints=button.parentElement.querySelectorAll('.hint,.setup-warning');for(const hint of hints)if(hint.id!=='rockNotificationAdminStatus')hint.textContent=L('सार्वजनिक पोस्ट सबैको feed मा देखिन्छ। गोप्य पोस्ट login गरेका सदस्यले मात्र पढ्न सक्छन्; push त्यही verified device मा जान्छ।','Public posts enter the public feed. Private posts remain member-only and push only to verified devices.');
async function ownerSession(){const s=await getAdminSession();if(!s)throw Error(L('Owner login चाहिन्छ।','Sign in with the existing Owner account.'));return s;}
preview.onclick=async()=>{const status=$('rockNotificationAdminStatus');preview.disabled=true;try{const s=await ownerSession(),data=await request('preview',{},s.access_token);status.textContent=L('कुनै सूचना पठाइएको छैन।','No notification sent.')+' Public: '+data.counts.public+' • Private member devices: '+data.counts.members+(data.configured?'':' • Push configuration incomplete');}catch(e){status.textContent=e.message;}finally{preview.disabled=false;}};
select.onchange=()=>{publication=null;};
const manager=document.createElement('fieldset');
manager.className='rock-app-card';
manager.innerHTML='<legend>Manage published notifications</legend><label>Audience <select><option value="public">Public</option><option value="members">Private</option></select></label><div data-notice-list></div><button type="button" data-prev>Previous</button> <button type="button" data-next>Next</button> <button type="button" data-refresh>Refresh</button> <button type="button" data-delete>Delete selected</button><p role="status"></p>';
$('rockNotificationsAdmin').append(manager);
const manageAudience=manager.querySelector('select');
const noticeList=manager.querySelector('[data-notice-list]');
const previous=manager.querySelector('[data-prev]');
const next=manager.querySelector('[data-next]');
const refresh=manager.querySelector('[data-refresh]');
const remove=manager.querySelector('[data-delete]');
const manageStatus=manager.querySelector('[role="status"]');
let noticePage=0,hasMoreNotices=false,manageBusy=false;
function selectedNotices(){return Array.from(noticeList.querySelectorAll('input:checked'),box=>box.value);}
function syncManageControls(){
 manageAudience.disabled=refresh.disabled=manageBusy;
 previous.disabled=manageBusy||noticePage===0;
 next.disabled=manageBusy||!hasMoreNotices;
 remove.disabled=manageBusy||!selectedNotices().length;
}
async function loadOwnerNotices(page=0){
 const session=await ownerSession();
 const data=await request('list_notices',{audience:manageAudience.value,page},session.access_token);
 if(!data.notices.length&&page>0)return loadOwnerNotices(page-1);
 noticePage=page;
 hasMoreNotices=data.has_more;
 noticeList.replaceChildren();
 for(const notice of data.notices){
  const row=document.createElement('label');
  row.style.display='block';
  const checkbox=document.createElement('input');
  checkbox.type='checkbox';
  checkbox.value=notice.id;
  row.append(checkbox,' '+notice.title+' · '+new Date(notice.created_at).toLocaleString());
  noticeList.append(row);
 }
 if(!data.notices.length)noticeList.textContent=L('सूचना छैन।','No notifications.');
}
async function manageNotices(task){
 if(manageBusy)return;
 manageBusy=true;
 manageStatus.textContent='';
 syncManageControls();
 try{await task();}catch(error){manageStatus.textContent=error.message;}
 finally{manageBusy=false;syncManageControls();}
}
function refreshOwnerNotices(page=0){
 return manageNotices(async()=>{
  noticeList.replaceChildren();
  noticePage=0;
  hasMoreNotices=false;
  await loadOwnerNotices(page);
 });
}
window.rockLoadNotificationsAdmin=()=>refreshOwnerNotices();
function refreshVisiblePublicNotices(){
 if(!document.hidden&&location.hash==='#notifications'&&typeof rockLoadNotifications==='function')void rockLoadNotifications();
}
window.addEventListener('hashchange',refreshVisiblePublicNotices);
document.addEventListener('visibilitychange',refreshVisiblePublicNotices);
manageAudience.onchange=()=>refreshOwnerNotices();
refresh.onclick=()=>refreshOwnerNotices(noticePage);
previous.onclick=()=>refreshOwnerNotices(noticePage-1);
next.onclick=()=>refreshOwnerNotices(noticePage+1);
noticeList.onchange=syncManageControls;
remove.onclick=()=>{
 const ids=selectedNotices(),audience=manageAudience.value;
 if(!ids.length||manageBusy)return;
 const group=audience==='public'?'Public':'Private';
 if(!confirm(group+' · '+ids.length+' — '+L('छानिएका सूचना वेबसाइटबाट हटाउने? फोनमा पुगिसकेका अलर्ट त्यहीँ रहन सक्छन्।','Delete the selected notices from the website? Alerts already delivered may remain on devices.')))return;
 void manageNotices(async()=>{
  const session=await ownerSession();
  const result=await request('delete_notices',{audience,ids},session.access_token);
  noticeList.replaceChildren();
  hasMoreNotices=false;
  if(audience==='public'&&typeof rockLoadNotifications==='function')void rockLoadNotifications();
  if(audience==='members'&&!$('rockAppPrivateSection').hidden)void loadPrivate();
  await loadOwnerNotices(noticePage);
  manageStatus.textContent=L('हटाइएका सूचना','Notifications deleted')+' — '+result.removed;
 });
};
syncManageControls();
button.onclick=async()=>{if(ownerBusy)return;const status=$('rockNotificationAdminStatus'),title=$('rockNoticeTitle').value.trim(),message=$('rockNoticeMessage').value.trim(),audience=select.value,section=audience==='members'?'rock-meeting-room':$('rockNoticeTarget').value;if(!title||!message){status.textContent=L('शीर्षक र सन्देश लेख्नुहोस्।','Enter a title and message.');return;}const key=JSON.stringify({title,message,audience,section});if(!publication||publication.key!==key)publication={key,id:crypto.randomUUID()};if(!confirm(audience==='members'?L('यो गोप्य पोस्ट login गरेका device मा मात्र पठाउने?','Send this private post only to verified member devices?'):L('यो सार्वजनिक पोस्ट अनुमति दिएका सबै device मा पठाउने?','Publish this public post for all subscribed devices?')))return;ownerBusy=true;button.disabled=true;preview.disabled=true;try{const session=await ownerSession();let result,batches=0;do{status.textContent=L('प्रकाशन र सूचना पठाउँदै…','Publishing and sending…');result=await request('publish',{notification_id:publication.id,title,message,audience,section},session.access_token);batches++;}while(result.has_more&&batches<100);status.textContent=(audience==='members'?L('गोप्य पोस्ट सुरक्षित प्रकाशित भयो।','Private post published; public feed unchanged.'):L('सार्वजनिक पोस्ट प्रकाशित भयो।','Public post published.'))+' Sent: '+result.sent+' • Failed: '+result.failed+' • Pending: '+result.pending+(result.has_more?' • '+L('बाँकी device का लागि यही पोस्ट पुनः पठाउनुहोस्।','Press publish again to finish remaining devices.'):'');if(!result.has_more){$('rockNoticeTitle').value='';$('rockNoticeMessage').value='';publication=null;}if(audience==='public'&&typeof rockLoadNotifications==='function')await rockLoadNotifications();}catch(e){status.textContent=e.message+' '+L('यही पोस्ट पुनः प्रयास गर्दा दोहोरिँदैन।','Retry the same post to resume without duplicates.');}finally{ownerBusy=false;button.disabled=false;preview.disabled=false;}};
}
const pwaReady=(async()=>{try{config=await request('config');}catch(e){say(e.message);}try{if('serviceWorker' in navigator){registration=await navigator.serviceWorker.register(new URL('service-worker.js',base).href,{scope:base.pathname,updateViaCache:'none'});await navigator.serviceWorker.ready;subscription=await registration.pushManager?.getSubscription();if(subscription&&store.get('rockAppUnlinkPending','false')==='true'){try{await request('preferences',{endpoint:subscription.endpoint,device_token:deviceToken,member_opt_in:false});store.set('rockAppUnlinkPending','false');}catch(_){}}await deviceStatus();if(memberSession&&subscription&&window.Notification&&Notification.permission==='granted')await registerDevice();}}catch(e){say(e.message);}syncControls();if(!window.PushManager||!window.Notification)say(L('सूचनाका लागि समर्थित browser वा iPhone Home Screen App प्रयोग गर्नुहोस्।','For notifications use a supported browser or iPhone Home Screen App.'));else if(!config?.configured)say(L('Push setup अझै उपलब्ध छैन।','Push configuration is unavailable.'));if(new URL(location.href).searchParams.get('install')==='1'){open();$('rockAppInstructions').hidden=false;}if(pendingNotice){location.hash='#rock-meeting-room';open();loadPrivate();}})();
pwaReady.then(()=>{window.dispatchEvent(new Event('rock-connect-push-ready'));void autoLinkOwnerRegistration().then(()=>{if(!modal.hidden)void refreshOwnerRegistration();});
 try{if(typeof sb!=='undefined'&&sb?.auth)sb.auth.onAuthStateChange(event=>setTimeout(()=>{if(event==='SIGNED_IN'||event==='INITIAL_SESSION')void autoLinkOwnerRegistration().then(()=>{if(!modal.hidden)void refreshOwnerRegistration();});else if(!modal.hidden)void refreshOwnerRegistration();else ownerRegGeneration++;},0));}catch(_){}
 try{const host=$('registrationAdmin');if(host&&!host.querySelector('[data-rock-owner-reg-launch]')){const launch=document.createElement('button');launch.type='button';launch.className='module-btn';launch.dataset.rockOwnerRegLaunch='';launch.textContent='🔔 OWNER REGISTRATION ALERTS';launch.onclick=()=>open();host.prepend(launch);}}catch(_){}
});
if($('connect')&&!document.querySelector('script[src*="rock-connect.js"]')){
 const script=document.createElement('script');
 script.src=new URL('rock-connect.js?connect=messenger-v5-lean',base).href;
 document.head.append(script);
}
})();
// Publication notifications are separate from TDM, WOW and private calls.
(()=>{const s=document.createElement('script');s.src=new URL('rock-event-notifications.js?v=1',document.baseURI).href;document.head.appendChild(s);})();
// Classic team selection uses the existing Tournament group editor and saved groups.
(()=>{const s=document.createElement('script');s.src=new URL('rock-classic-groups.js?v=3',document.baseURI).href;document.head.appendChild(s);})();
// Classic registration keeps the existing TDM form and uses local image compression.
(()=>{const s=document.createElement('script');s.src=new URL('rock-classic-registration.js?v=2',document.baseURI).href;document.head.appendChild(s);})();
