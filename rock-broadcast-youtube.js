(()=>{
'use strict';
const clientId='429933819916-qkauvpunvkskgs1sq1v9mpagqd9sabhe.apps.googleusercontent.com';
const scope='https://www.googleapis.com/auth/youtube.force-ssl';
const controls=new Set();
let token=null, expires=0, channel=null, identityScript=null, running=null, busy=false;

function loadIdentity(){
 if(window.google?.accounts?.oauth2)return Promise.resolve();
 if(!identityScript)identityScript=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='https://accounts.google.com/gsi/client';
  script.onload=resolve;
  script.onerror=()=>{script.remove();identityScript=null;reject(Error('Could not load Google sign-in.'));};
  document.head.append(script);
 });
 return identityScript;
}
async function youtube(resource,params={},body,method='GET'){
 if(!token||Date.now()>=expires)throw Error('Connect YouTube again.');
 const url=new URL('https://www.googleapis.com/youtube/v3/'+resource);
 url.search=new URLSearchParams(params);
 const res=await fetch(url,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const data=await res.json();
 if(!res.ok){
  const reason=data.error?.errors?.[0]?.reason||data.error?.status||res.status;
  throw Error('YouTube '+reason+'. Check channel live access and Google permissions.');
 }
 return data;
}
function connect(){
 return new Promise((resolve,reject)=>{
  const client=window.google.accounts.oauth2.initTokenClient({
   client_id:clientId,scope,include_granted_scopes:false,
   error_callback:()=>reject(Error('Google sign-in was closed or blocked.')),
   callback:async result=>{
    if(result.error||!result.access_token){reject(Error('YouTube permission was not granted.'));return;}
    token=result.access_token;
    expires=Date.now()+Number(result.expires_in)*1000-30000;
    try{
     const {items}=await youtube('channels',{part:'snippet',mine:'true',maxResults:'2'});
     if(items?.length!==1)throw Error('Choose the Google or Brand account that owns your YouTube channel.');
     channel=items[0];
     resolve(channel);
    }catch(error){token=null;channel=null;reject(error);}
   }
  });
  client.requestAccessToken({prompt:'select_account consent'});
 });
}
async function start({context,title,privacy,madeForKids,fps,startOutput,relay,stopOutput,active}){
 if(!channel||!token||Date.now()>=expires)throw Error('Connect YouTube first.');
 if(running&&!running.active())running=null;
 if(running){
  if(running.context!==context)throw Error('Stop YouTube in the mode where it was started.');
  return running;
 }
 const currentChannel=channel.id;
 const stream=await youtube('liveStreams',{part:'snippet,cdn,contentDetails'},{
  snippet:{title},cdn:{frameRate:fps===60?'60fps':'30fps',resolution:'1080p',ingestionType:'rtmp'},contentDetails:{isReusable:false}
 },'POST');
 const ingest=stream.cdn?.ingestionInfo;
 if(!ingest?.rtmpsIngestionAddress||!ingest.streamName)throw Error('YouTube did not provide a secure streaming destination.');
 const event=await youtube('liveBroadcasts',{part:'snippet,status,contentDetails'},{
  snippet:{title,scheduledStartTime:new Date().toISOString()},
  status:{privacyStatus:privacy,selfDeclaredMadeForKids:madeForKids},
  contentDetails:{enableAutoStart:true,enableAutoStop:true,monitorStream:{enableMonitorStream:false}}
 },'POST');
 if(event.snippet?.channelId!==currentChannel)throw Error('The event is on a different YouTube channel.');
 await youtube('liveBroadcasts/bind',{part:'id',id:event.id,streamId:stream.id},undefined,'POST');
 const alreadyActive=active();
 if(!alreadyActive)await startOutput();
 try{await relay({server:ingest.rtmpsIngestionAddress,key:ingest.streamName});}
 catch(error){if(!alreadyActive)await stopOutput().catch(()=>{});throw error;}
 running={context,id:event.id,active};
 return running;
}
function mount(after, options){
 const box=document.createElement('fieldset');
 box.className='lb-panel';
 box.innerHTML='<legend>YouTube Live · Owner</legend><button type="button" data-connect>Connect YouTube</button> <label>Title <input maxlength="100" required></label> <label>Visibility <select data-privacy><option value="private">Private</option><option value="unlisted">Unlisted</option><option value="public">Public</option></select></label> <label>Made for kids? <select data-kids><option value="">Choose</option><option value="no">No</option><option value="yes">Yes</option></select></label> <button type="button" data-start>Start on YouTube</button> <button type="button" data-status>Check YouTube</button> <button type="button" data-stop>Stop YouTube</button> <a target="_blank" rel="noopener noreferrer" hidden>Open on YouTube</a><p role="status"></p>';
 after.after(box);
 const query=s=>box.querySelector(s),status=query('p'),link=query('a'),title=query('input');
 const connectButton=query('[data-connect]');
 box.addEventListener('input',()=>window.dispatchEvent(new Event('rock-youtube-connection')));
 box.addEventListener('change',()=>window.dispatchEvent(new Event('rock-youtube-connection')));
 const perform=async task=>{
  if(busy)return;
  busy=true;
  try{await task();}catch(error){status.textContent=error.message;}
  finally{busy=false;}
 };
 const context=()=>options.context();
 controls.add({box,options,read:()=>({title:title.value.trim(),privacy:query('[data-privacy]').value,kids:query('[data-kids]').value})});
 function showLink(id){link.href='https://www.youtube.com/watch?v='+encodeURIComponent(id);link.hidden=false;}
 if(channel)status.textContent='Connected channel: '+channel.snippet.title;
 connectButton.onclick=()=>perform(async()=>{
  if(!options.isOwner())throw Error('Owner login required.');
  if(running?.active())throw Error('Stop the current website-managed YouTube relay before switching channels.');
  if(!window.google?.accounts?.oauth2){
   await loadIdentity();
   status.textContent='Google sign-in loaded. Press Connect YouTube again.';
   return;
  }
  const selected=await connect();
  status.textContent='Connected channel: '+selected.snippet.title;
  window.dispatchEvent(new Event('rock-youtube-connection'));
 });
 query('[data-start]').onclick=()=>perform(async()=>{
  if(!options.isOwner()||!channel)throw Error('Sign in as Owner and connect YouTube first.');
  const name=title.value.trim(),privacy=query('[data-privacy]').value,kids=query('[data-kids]').value;
  if(!name||!kids)throw Error('Enter the live title and choose whether it is made for kids.');
  const mode=context();
  await options.checkOutput();
  if(!confirm('Start '+privacy+' streaming on '+channel.snippet.title+'?'))return;
  const sameMode=()=>{if(!options.isOwner()||context()!==mode)throw Error('Return to the original broadcast mode.');};
  const active=await start({...options,context:mode,title:name,privacy,madeForKids:kids==='yes',fps:options.fps(),
   startOutput:()=>{sameMode();return options.startOutput();},
   relay:destination=>{sameMode();return options.relay(destination);}
  });
  showLink(active.id);
  status.textContent='Video relay started. Use Check YouTube to confirm when the channel is live.';
 });
 query('[data-status]').onclick=()=>perform(async()=>{
  if(!options.isOwner()||!running||running.context!==context())throw Error('No tracked YouTube broadcast in this mode.');
  const result=await youtube('liveBroadcasts',{part:'status',id:running.id});
  status.textContent='YouTube status: '+(result.items?.[0]?.status?.lifeCycleStatus||'unavailable');
  showLink(running.id);
 });
 query('[data-stop]').onclick=()=>perform(async()=>{
  if(!options.isOwner()||!running||running.context!==context())throw Error('No tracked YouTube broadcast in this mode.');
  if(!confirm('Stop sending this broadcast to YouTube?'))return;
  await options.stopYouTube();
  running=null;
  status.textContent='Video relay stopped. YouTube may take about a minute to end the event.';
 });
}
function multistreamControls(mode){
 for(const entry of controls){
  if(!entry.box.isConnected){controls.delete(entry);continue;}
  if(entry.options.context()===mode&&entry.options.isOwner())return entry;
 }
}
function multistreamConsent(mode){
 const entry=multistreamControls(mode);
 if(!entry||!channel||!token||Date.now()>=expires)return null;
 const fields=entry.read();
 if(!fields.title||!fields.kids)return null;
 return {token,channelId:channel.id,title:fields.title,privacy:fields.privacy,madeForKids:fields.kids==='yes'};
}
window.RockYouTubeBroadcast={mount,multistreamConsent,focusControls(mode){
 const entry=multistreamControls(mode);
 if(entry){entry.box.scrollIntoView({block:'center'});entry.box.querySelector('[data-connect]').focus();}
},clear(){token=null;channel=null;expires=0;},release(context){if(running?.context===context)running=null;}};
if(typeof sb!=='undefined')sb.auth.onAuthStateChange(event=>{if(event==='SIGNED_OUT')window.RockYouTubeBroadcast.clear();});
})();
