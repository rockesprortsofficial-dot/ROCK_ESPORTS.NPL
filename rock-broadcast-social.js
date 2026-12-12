/* Gameplay and members watch party are isolated from Tournament and Meeting Room calls. */
(()=>{'use strict';if(window.__rockSocialBroadcast)return;const root=document.getElementById('live-broadcast');if(!root)return;window.__rockSocialBroadcast=true;
const E=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tournament=document.createElement('div');tournament.id='lb-tournament-panel';while(root.firstChild)tournament.append(root.firstChild);root.append(tournament);
const tabs=document.createElement('div');tabs.className='rbs-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Broadcast modes');tabs.innerHTML=[['tournament','TOURNAMENT'],['gameplay','GAMEPLAY'],['watchparty','MEMBERS WATCH PARTY']].map(([id,label])=>`<button type="button" role="tab" id="rbs-tab-${id}" aria-selected="${id==='tournament'}" aria-controls="${id==='tournament'?'lb-tournament-panel':'rbs-panel'}" data-mode="${id}">${label}</button>`).join('');root.prepend(tabs);
tournament.setAttribute('role','tabpanel');tournament.setAttribute('aria-labelledby','rbs-tab-tournament');
const panel=document.createElement('div');panel.id='rbs-panel';panel.hidden=true;panel.setAttribute('role','tabpanel');panel.innerHTML=`<div class="rbs-screen" id="rbs-screen"><div class="rbs-title" id="rbs-title"></div><div class="rbs-shared"><span class="rbs-empty" id="rbs-empty">No website broadcast yet</span><video id="rbs-game" autoplay muted playsinline hidden></video><button id="rbs-game-fullscreen" type="button" aria-label="Fullscreen shared video" title="Fullscreen shared video" hidden>⛶</button></div><div class="rbs-logo" id="rbs-logo"><img alt="ROCK MONITORING"><span class="rbs-monitor-name"></span></div><div id="rbs-tiles"></div></div><div id="rbs-view-stage" hidden><video id="rbs-view" class="rbs-view" autoplay muted playsinline controls></video><button id="rbs-view-fullscreen" type="button" hidden>Fullscreen</button><button id="rbs-view-sound">Enable broadcast sound</button></div><div id="rbs-private" class="rbs-controls" hidden><p id="rbs-status" class="rbs-status" role="status" aria-live="polite"></p><div id="rbs-owner" hidden><div class="lb-toolbar"><button id="rbs-create">Create / reconnect this mode</button><button id="rbs-website">Start website output</button><button id="rbs-pause">Pause website output</button><button id="rbs-local-start">Connect ROCK local server</button><button id="rbs-local-stop">Stop local server output</button><span id="rbs-local-status" role="status" aria-live="polite">Local output off</span><button id="rbs-end">End this mode & streams</button><button id="rbs-lock">Close / reopen new entries</button></div><p class="lb-note">The call works on this website without YouTube/TikTok. Start website output to let visitors watch the composed video. Members/hosts joining consent to their display name, camera and voice appearing in website/platform output. Headphones are required for clean call audio.</p><div id="rbs-invite"></div><div class="lb-form"><label>Game/video source<select id="rbs-source"><option value="screen">App / browser tab / screen</option><option value="capture">USB / HDMI capture card</option></select></label><label>Capture video<select id="rbs-capture-video"></select></label><label>Capture sound<select id="rbs-capture-audio"></select></label></div><div class="lb-toolbar"><button id="rbs-share">Connect / replace game or video</button><button id="rbs-monitor">Game sound to headphones</button></div><details class="lb-panel" id="rbs-account-settings" open><summary>PLATFORM SIGN IN · YouTube / Facebook / TikTok</summary><p class="lb-note">Sign in with the account that owns your eligible channel or Page. You do not need to enter a stream key or RTMP address. Website LIVE remains separate. Platform permission and a working relay are required.</p><div class="lb-panel"><strong>TikTok LIVE · Owner</strong><p class="lb-note">TikTok LIVE account connection is awaiting official LIVE access. Signing in alone does not authorize external livestreaming.</p><button type="button" disabled>Sign in / Connect TikTok LIVE</button> <a href="https://www.tiktok.com/support" target="_blank" rel="noopener noreferrer">TikTok LIVE support</a></div><div hidden style="display:none!important"><div class="lb-form">${['youtube','tiktok'].map(p=>`<label><span><input type="checkbox" id="rbs-${p}-selected">${p==='youtube'?'YouTube':'TikTok'}</span>RTMP server<input id="rbs-${p}-server" type="url" autocomplete="off"></label><label>${p} stream key<input id="rbs-${p}-key" type="password" autocomplete="new-password"></label>`).join('')}</div><div class="lb-toolbar"><button id="rbs-platform-start">Start selected platforms</button><button id="rbs-platform-stop">Stop platform streams</button><button id="rbs-platform-status" type="button">Check platform stream</button></div></div></details><h3>Call participants</h3><div id="rbs-moderation" class="rbs-moderation"></div></div><div id="rbs-entry" hidden><p class="lb-note" id="rbs-member-note">Use your existing ROCK ESPORTS Meeting Room login. Your camera/display name and voice may be broadcast. No new member account is created here.</p><label>On-screen name<input id="rbs-name" maxlength="40" autocomplete="off"></label><label id="rbs-code-label" hidden>Private co-host invitation password<input id="rbs-code" type="password" autocomplete="off"></label><button id="rbs-join">Join with Meeting Room login</button></div><div id="rbs-call-controls" hidden><div class="lb-form"><label>Camera · built-in / USB<select id="rbs-camera-device"></select></label><label>Microphone · laptop / USB / headset<select id="rbs-mic-device"></select></label></div><div class="lb-toolbar"><button id="rbs-av" hidden>Enable camera and mic</button><button id="rbs-devices">Refresh media devices</button><button id="rbs-camera">Enable / switch camera</button><button id="rbs-mic">Enable / switch microphone</button><button id="rbs-mute">Mute / unmute my mic</button><button id="rbs-hide-camera">Hide / show my camera</button><button id="rbs-sound">Enable call sound</button><button id="rbs-leave">Leave call / stop my devices</button></div><p class="lb-note">Only your selected mic is sent as your voice. Share game audio excluding this call to prevent feedback. HDMI capture does not return a laptop microphone into PUBG on an iPhone. A 3.5mm headset needs a compatible microphone/combo input.</p></div></div>`;root.append(panel);
const $=id=>panel.querySelector('#'+id),query=new URLSearchParams(location.search);let invited=!!query.get('socialCohost');
let mode='tournament',owner=false,sessionId=null,role=null,joining=false,leaving=false,switching=false,epoch=0,source=null,camera=null,ticket=null,renewalBusy=false,viewerBusy=false,viewerId=null,joinOpen=true,frameState=null;
const gameplayOptions=document.createElement('fieldset');
gameplayOptions.id='rbs-gameplay-options';
gameplayOptions.className='lb-form';
gameplayOptions.hidden=true;
gameplayOptions.innerHTML=`<legend>Gameplay setup</legend>
 <label>Co-host password<input type="password" id="rbs-owner-password" maxlength="48" autocomplete="new-password" placeholder="8 to 48 characters"></label>
 <button type="button" id="rbs-set-cohost-password" hidden>Set co-host password</button>
 <button type="button" id="rbs-generate-password">Generate co-host password</button>
 <label>Gameplay framing<select id="rbs-game-fit"><option value="fit">Fit · show the entire game</option><option value="fill" selected>Fill · crop edges</option></select></label>
 <label>Broadcast frame rate<select id="rbs-game-fps"><option value="60">60 FPS target</option><option value="30">30 FPS target</option></select></label>
 <label>Shared video zoom <output id="rbs-game-zoom-value">100%</output><input type="range" id="rbs-game-zoom" min="100" max="175" step="1" value="100"></label>
 ${['owner','cohost'].map((id,i)=>`<label>${i?'Co-host':'Host'} camera filter<select id="rbs-filter-${id}">${Object.keys(RockBroadcastSocialLayout.filters).map(f=>`<option value="${f}">${f[0].toUpperCase()+f.slice(1)}</option>`).join('')}</select></label><label><span><input type="checkbox" id="rbs-mirror-${id}"> Flip ${i?'co-host':'host'} left / right</span></label><label>${i?'Co-host':'Host'} camera zoom <input type="range" id="rbs-camera-zoom-${id}" min="70" max="160" value="100"></label><label>${i?'Co-host':'Host'} background<select id="rbs-background-${id}">
 <option value="">Original room</option><option value="rock">ROCK LED Studio</option>
 <option value="cyan">Cyan Studio</option><option value="violet">Violet Studio</option>
 <option value="red">Red Arena</option><option value="warm">Warm Lounge</option>
 </select></label>`).join('')}`;
$('rbs-owner').prepend(gameplayOptions);
const framingByMode={gameplay:{fit:'fill',zoom:'100'},watchparty:{fit:'fill',zoom:'100'}};
const sharedFraming=document.createElement('fieldset');
sharedFraming.className='lb-form';
sharedFraming.innerHTML='<legend>Shared video framing</legend>';
for(const id of ['rbs-game-fit','rbs-game-zoom'])sharedFraming.append($(id).closest('label'));
gameplayOptions.before(sharedFraming);
sharedFraming.addEventListener('change',()=>{if(mode!=='tournament'&&owner)renderPeople();});
const watchpartyPassword=document.createElement('fieldset');
watchpartyPassword.className='lb-form';
watchpartyPassword.hidden=true;
watchpartyPassword.innerHTML='<legend>Watch Party sign-in</legend><label>Member ID<input value="ROCK" readonly></label><label>Member password<input id="rbs-watchparty-password" type="password" minlength="8" maxlength="48" autocomplete="new-password"></label><button type="button" id="rbs-save-watchparty-password" hidden>Set member password</button>';
$('rbs-owner').prepend(watchpartyPassword);
$('rbs-save-watchparty-password').onclick=run(async()=>{
 const gen=epoch;
 if(mode!=='watchparty'||role!=='owner'||!owner)throw Error('Connect the owner call first');
 const input=$('rbs-watchparty-password'),password=input.value.trim();
 if(password.length<8)throw Error('Enter a password with at least 8 characters');
 await api('create',{password});
 if(gen!==epoch||mode!=='watchparty')return;
 input.value='';
 say('Watch Party password set. Members use ID ROCK and this password.');
});
const captureProfile=document.createElement('label');
captureProfile.hidden=true;
captureProfile.innerHTML='<span>HDMI capture quality</span><select id="rbs-capture-profile"><option value="1080-30">1080p · 30 FPS</option><option value="720-30">720p · 30 FPS</option><option value="1080-60">1080p · 60 FPS</option></select>';
$('rbs-capture-video').closest('label').after(captureProfile);
function showCaptureProfile(){
 captureProfile.hidden=mode==='tournament'||$('rbs-source').value!=='capture';
}
$('rbs-source').addEventListener('change',showCaptureProfile);
for(const id of ['owner','cohost']){
 const flip=$('rbs-mirror-'+id);
 const key='rock-gameplay-camera-flip-'+id;
 try{flip.checked=localStorage.getItem(key)==='1';}catch(_){}
 flip.addEventListener('change',()=>{
  try{localStorage.setItem(key,flip.checked?'1':'0');}catch(_){}
 });
}
const gameplayClips=['Host video','Co-host video'].map((name,index)=>{
 const box=document.createElement('figure');
 box.className='rbs-tile rbs-clip';
 box.hidden=true;
 const video=document.createElement('video');
 video.muted=true;video.playsInline=true;video.loop=true;
 const caption=document.createElement('figcaption');
 caption.textContent=name;
 box.append(video,caption);
 $('rbs-screen').append(box);
 const control=document.createElement('div');
 control.className='lb-form';
 control.innerHTML=`<label>${name}<input type="file" accept="video/*"></label>
 <div class="lb-toolbar"><button type="button">Play / pause</button><button type="button">Remove</button></div>`;
 gameplayOptions.append(control);
 const input=control.querySelector('input'),[play,remove]=control.querySelectorAll('button');
 let url=null;
 const clear=()=>{
  video.pause();video.removeAttribute('src');video.load();
  if(url)URL.revokeObjectURL(url);
  url=null;input.value='';box.hidden=true;
 };
 input.onchange=()=>{
  const file=input.files[0];
  if(!file)return;
  clear();url=URL.createObjectURL(file);video.src=url;box.hidden=false;
  video.play().catch(()=>say('Could not play '+name+'. Try an MP4 that plays in this browser.',true));
 };
 play.onclick=()=>{
  if(!url)return;
  if(video.paused)video.play().catch(()=>say('Could not play '+name,true));
  else video.pause();
 };
 remove.onclick=clear;
 return {box,video,clear};
});
gameplayOptions.addEventListener('change',event=>{
 if(event.target.matches('[id^="rbs-background-"]')){
  const id=event.target.id.slice('rbs-background-'.length);
  const canvas=videoNodes.get(id)?.parentElement.querySelector('.rbs-camera-background');
  if(canvas)canvas.hidden=true;
 }
},true);
 gameplayOptions.addEventListener('input',event=>{
 if(event.target.matches('[id^="rbs-camera-zoom-"]')&&mode==='gameplay'&&owner)renderPeople();
});
const saveYoutube=document.createElement('button');
saveYoutube.type='button';
saveYoutube.id='rbs-save-youtube';
saveYoutube.textContent='Save YouTube settings';
saveYoutube.hidden=true;
$('rbs-platform-start').before(saveYoutube);
const youtubeNote=document.createElement('p');
youtubeNote.className='lb-note';
youtubeNote.textContent='Saved YouTube settings are used when the YouTube server and key fields are blank.';
youtubeNote.hidden=true;
saveYoutube.parentElement.after(youtubeNote);
saveYoutube.onclick=run(async()=>{
 const gen=epoch;
 await requireOwner();
 if(mode!=='gameplay'||gen!==epoch)throw Error('Open GAMEPLAY as owner.');
 const server=$('rbs-youtube-server').value.trim()||'rtmps://a.rtmps.youtube.com/live2';
 const key=$('rbs-youtube-key').value.trim();
 if(!key)throw Error('Enter your YouTube stream key');
 await api('save-youtube',{destination:{server,key}});
 if(mode!=='gameplay'||gen!==epoch)return;
 $('rbs-youtube-server').value='';
 $('rbs-youtube-key').value='';
 say('YouTube settings saved. Select YouTube and start platforms when ready.');
});
$('rbs-generate-password').onclick=()=>{
 $('rbs-owner-password').value=Array.from(crypto.getRandomValues(new Uint8Array(24)),byte=>byte.toString(16).padStart(2,'0')).join('');
};
const cohostEntry=document.createElement('button');
cohostEntry.type='button';
cohostEntry.id='rbs-open-cohost';
cohostEntry.hidden=true;
cohostEntry.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><path d="M2 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M15 5a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4m1-11v6m-3-3h6"/></svg> CO-HOST';
cohostEntry.setAttribute('aria-label','Join as co-host');
cohostEntry.setAttribute('aria-controls','rbs-cohost-dialog');
cohostEntry.setAttribute('aria-haspopup','dialog');
let cohostOpen=false;
cohostEntry.onclick=()=>{
 cohostOpen=!cohostOpen;
 renderAccess();
 if(cohostOpen)$('rbs-code').focus();
};
$('rbs-screen').before(cohostEntry);
const cohostDialog=document.createElement('dialog');
cohostDialog.id='rbs-cohost-dialog';
cohostDialog.setAttribute('aria-labelledby','rbs-cohost-heading');
cohostDialog.innerHTML='<div class="rbs-cohost-heading"><h3 id="rbs-cohost-heading">Join as co-host</h3><button type="button" id="rbs-close-cohost" aria-label="Close">×</button></div><p id="rbs-cohost-status" role="status"></p>';
panel.append(cohostDialog);
function closeCohost(){
 cohostOpen=false;
 $('rbs-code').value='';
 $('rbs-cohost-status').textContent='';
 renderAccess();
 if(!cohostEntry.hidden)cohostEntry.focus();
}
$('rbs-close-cohost').onclick=closeCohost;
cohostDialog.addEventListener('cancel',event=>{event.preventDefault();closeCohost();});
const cohostLogin=document.createElement('label');
cohostLogin.hidden=true;
cohostLogin.innerHTML='<span>Co-host ID</span><input id="rbs-cohost-login" maxlength="4" autocomplete="username" value="ROCK">';
$('rbs-code-label').before(cohostLogin);
const viewerCount=document.createElement('p');
viewerCount.hidden=true;
panel.insertBefore(viewerCount,$('rbs-private'));
const showViewers=status=>{
 if(mode==='tournament')return;
 viewerCount.hidden=false;
 viewerCount.textContent='Website viewers: '+(Number.isSafeInteger(status.viewers)?status.viewers:'—');
};
gameplayOptions.addEventListener('change',()=>{if(mode==='gameplay'&&owner)renderPeople();});
const engagement=document.createElement('section');
engagement.id='rbs-engagement';
engagement.className='lb-panel';
engagement.hidden=true;
engagement.innerHTML=`<h3>Live reactions</h3>
 <button type="button" id="rbs-like" aria-pressed="false">Like</button>
 <span id="rbs-live-counts"></span>
 <form id="rbs-comment-form" class="lb-form">
  <label>Display name<input id="rbs-guest-name" maxlength="32" required></label>
  <label>Comment<input id="rbs-comment" maxlength="240" required></label>
  <button id="rbs-send-comment">Submit for review</button>
 </form>
 <p id="rbs-engagement-status" role="status"></p>
 <ul id="rbs-comments"></ul>`;
viewerCount.after(engagement);

let feedId=null,feedChannel=null,feedRevision=0,guestId=null;
function visitorId(){
 if(guestId)return guestId;
 try{
  guestId=localStorage.getItem('rock-gameplay-visitor');
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(guestId||'')){
   guestId=crypto.randomUUID();
   localStorage.setItem('rock-gameplay-visitor',guestId);
  }
 }catch(_){guestId||=crypto.randomUUID();}
 return guestId;
}

// Local host preview only. This DOM element is never used by the video compositor.
function makeCommentNotice(stage, allowed){
 let key=null,seen=new Set(),node,timer;
 function clear(){clearTimeout(timer);node?.remove();node=null;}
 return (session,comments=[])=>{
  if(!session||!allowed()){clear();key=null;seen.clear();return;}
  const ids=new Set(comments.map(c=>String(c.id)));
  if(key!==session){clear();key=session;seen=ids;return;}
  const fresh=comments.filter(c=>!seen.has(String(c.id)));
  for(const id of ids)seen.add(id);
  if(!fresh.length)return;
  const target=stage();if(!target)return;
  const comment=fresh.reduce((latest,c)=>Date.parse(c.created_at||0)>Date.parse(latest.created_at||0)?c:latest);
  clear();
  if(getComputedStyle(target).position==='static')target.style.position='relative';
  node=document.createElement('aside');node.setAttribute('role','status');
  Object.assign(node.style,{position:'absolute',top:'12px',right:'12px',zIndex:'20',width:'min(300px, 76%)',padding:'10px 14px',background:'rgba(8, 18, 32, .94)',color:'#fff',border:'1px solid #38bdf8',borderRadius:'10px',pointerEvents:'none',overflowWrap:'anywhere',boxSizing:'border-box'});
  const label=document.createElement('strong');label.textContent='NEW COMMENT · HOST VIEW ONLY';label.style.color='#7dd3fc';
  const msg=document.createElement('div');msg.textContent=String(comment.name||'Viewer')+': '+String(comment.message||'').slice(0,300);
  node.append(label,msg);target.append(node);timer=setTimeout(clear,6500);
 };
}
let watchPartyCommentHost='';
const socialNotice=makeCommentNotice(()=>$('rbs-screen'),()=>mode!=='tournament'&&(owner||studio.room?.state==='connected'&&(role==='cohost'||mode==='watchparty'&&role==='member'&&watchPartyCommentHost===joinResponse?.identity)));
const watchHostLabel=document.createElement('label');
watchHostLabel.textContent='Watch Party comment co-host ';
const watchHostSelect=document.createElement('select');
watchHostSelect.setAttribute('aria-label','Watch Party comment co-host');
watchHostLabel.append(watchHostSelect);
$('rbs-owner').append(watchHostLabel);
function renderWatchHost(){
 watchHostLabel.hidden=mode!=='watchparty'||!owner||role!=='owner';
 const options=[new Option('Owner only','')];
 for(const p of studio.room?.remoteParticipants?.values()||[])if(/^member-[0-9a-f-]{36}$/i.test(p.identity))options.push(new Option(p.name||'Member',p.identity));
 watchHostSelect.replaceChildren(...options);
 watchHostSelect.value=watchPartyCommentHost;
}
watchHostSelect.onchange=async()=>{
 const id=sessionId, room=studio.room, identity=watchHostSelect.value;
 watchHostSelect.disabled=true;
 try{await api('watchparty-comment-host',{id,identity});}
 catch(e){say(e.message,true);}
 finally{watchHostSelect.disabled=false;if(studio.room===room)renderWatchHost();}
};
function connectWatchCommentHost(room){
 if(mode!=='watchparty')return;
 const update=value=>{
  if(studio.room!==room||mode!=='watchparty')return;
  let identity='';
  try{identity=JSON.parse(value||'{}').watchPartyCommentHost||'';}catch(_){}
  watchPartyCommentHost=identity;
  if(!owner&&identity!==joinResponse?.identity)socialNotice(null);
  renderWatchHost();
 };
 room.on(window.LivekitClient.RoomEvent.RoomMetadataChanged,update);
 room.on(window.LivekitClient.RoomEvent.ParticipantConnected,renderWatchHost);
 room.on(window.LivekitClient.RoomEvent.ParticipantDisconnected,renderWatchHost);
 update(room.metadata);
}
function closeFeed(){
 socialNotice(null);
 feedId=null;feedRevision++;
 if(feedChannel)sb.removeChannel(feedChannel).catch(()=>{});
 feedChannel=null;engagement.hidden=true;
 $('rbs-comment').value='';
 $('rbs-engagement-status').textContent='';
 $('rbs-comments').replaceChildren();
}
async function refreshFeed(){
 if(!feedId||mode==='tournament')return;
 const revision=++feedRevision,id=feedId;
 try{
  const data=await api('engagement',{id,operation:'read',visitor:visitorId(),moderator:owner});
  if(revision!==feedRevision||id!==feedId)return;
  if(!Array.isArray(data.comments))throw Error('Live reactions unavailable');
  engagement.hidden=false;
  $('rbs-live-counts').textContent=data.likes+' likes · '+data.comment_count+' comments';
  $('rbs-like').setAttribute('aria-pressed',String(data.liked));
  socialNotice(id,data.comments);
  const list=$('rbs-comments');
  list.replaceChildren(...data.comments.map(comment=>{
   const row=document.createElement('li');
   row.textContent=comment.name+': '+comment.message+(comment.state==='pending'?' (pending)':'');
   if(owner){
    for(const operation of comment.state==='pending'?['approve','hide','block']:['hide','block']){
     const button=document.createElement('button');
     button.type='button';button.textContent=operation[0].toUpperCase()+operation.slice(1);
     button.onclick=()=>sendReaction(button,operation,{event:comment.id});
     row.append(' ',button);
    }
   }
   return row;
  }));
 }catch(_){if(revision===feedRevision)engagement.hidden=true;}
}
function syncFeed(status){
 if(mode==='tournament')return;
 const id=status.live?status.id:null;
 if(id!==feedId){
  closeFeed();feedId=id;
  if(id&&typeof sb.channel==='function'){
   feedChannel=sb.channel('rock-gameplay-feed-'+id).on('postgres_changes',{
    event:'*',schema:'public',table:'rock_gameplay_feed',filter:'session_id=eq.'+id
   },refreshFeed).subscribe(state=>{if(state==='SUBSCRIBED')refreshFeed();});
  }
 }
 if(id)refreshFeed();
}
async function sendReaction(button,operation,fields={}){
 if(!feedId||mode==='tournament'||button.disabled)return;
 const id=feedId;
 button.disabled=true;
 try{
  await api('engagement',{id,operation,visitor:visitorId(),...fields});
  if(id!==feedId)return;
  if(operation==='comment')$('rbs-comment').value='';
  $('rbs-engagement-status').textContent=operation==='comment'?'Comment sent for owner review.':'';
  await refreshFeed();
 }catch(e){if(id===feedId)$('rbs-engagement-status').textContent=e.message;}
 finally{button.disabled=false;}
}
$('rbs-like').onclick=()=>sendReaction($('rbs-like'),'like');
$('rbs-comment-form').onsubmit=event=>{
 event.preventDefault();
 sendReaction($('rbs-send-comment'),'comment',{name:$('rbs-guest-name').value,message:$('rbs-comment').value});
};
$('rbs-game-zoom').oninput=()=>{if(mode!=='tournament'&&owner)renderPeople();};
const people=new Map(),videoNodes=new Map(),watchpartyFlips=new Set(),audio=new RockBroadcastAudio();
const say=(text,bad=false)=>{if(cohostDialog.open)$('rbs-cohost-status').textContent=text;$('rbs-status').textContent=text;$('rbs-status').classList.toggle('lb-danger',bad);};
async function api(action,body={}){const requestMode=mode;const {data:{session}}=await sb.auth.getSession();const response=await fetch(SUPABASE_URL+'/functions/v1/rock-broadcast-social',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',apikey:SUPABASE_KEY,...(session?.access_token?{Authorization:'Bearer '+session.access_token}:{})},body:JSON.stringify({action,mode:requestMode,...body})});const data=await response.json().catch(()=>({}));if(!response.ok)throw Error(data.error||'Broadcast call unavailable');return data;}
function showGameplayCamera(video,stream,track){
 video.hidden=!stream;
 video.parentElement.dataset.empty=String(!stream);
 if(!stream){video.srcObject=null;const canvas=video.parentElement.querySelector('.rbs-camera-background');if(canvas)canvas.hidden=true;return;}
 video.defaultMuted=true;
 video.muted=true;
 video.playsInline=true;
 if(track?.attach)track.attach(video);
 else video.srcObject=stream;
 if(mode==='watchparty'&&!video.srcObject?.getVideoTracks().some(item=>item.id===stream.getVideoTracks()[0]?.id))video.srcObject=stream;
 backgroundProcessor.update();
 video.play().catch(()=>{
  if(!video.hidden&&video.srcObject)video.addEventListener('loadeddata',()=>video.play().catch(()=>{}),{once:true});
 });
}
let cohostPreviewBackground='';
function cameraBackground(id){return role==='owner'?$('rbs-background-'+id).value:id==='cohost'&&role==='cohost'?cohostPreviewBackground:'';}
const backgroundProcessor=new RockGameplayBackground(()=>{
 if(mode!=='gameplay'||!['owner','cohost'].includes(role))return [];
 return ['owner','cohost'].flatMap((id,index)=>{
  const video=videoNodes.get(id);
  if(!video)return [];
  const canvas=video.parentElement.querySelector('.rbs-camera-background');
  const background=cameraBackground(id);
  const active=()=>!!background&&mode==='gameplay'&&video.isConnected&&!video.hidden&&cameraBackground(id)===background;
  const rect=RockBroadcastSocialLayout.cameraRect(RockBroadcastSocialLayout.layout(2,'gameplay').tiles[index]);
  return active()&&canvas?[{video,canvas,active,background,aspect:rect[2]/rect[3],style:{zoom:Number($('rbs-camera-zoom-'+id).value)/100,mirror:$('rbs-mirror-'+id).checked,filter:RockBroadcastSocialLayout.filters[$('rbs-filter-'+id).value]}}]:[];
 });
},()=>{
 if(role==='owner')for(const id of ['owner','cohost'])$('rbs-background-'+id).value='';
 cohostPreviewBackground='';
 renderPeople();
 say('LED background is unavailable on this browser. Original cameras are still on.',true);
});
let joinResponse=null;
async function shareCohostBackground(){
 if(mode==='gameplay'&&owner&&role==='owner'&&sessionId){
  await api('cohost-background',{id:sessionId,background:cameraBackground('cohost')});
 }
}
$('rbs-background-cohost').addEventListener('change',()=>{
 shareCohostBackground().catch(()=>say('Co-host preview background could not be updated. Try selecting it again.',true));
});
function connectCohostBackground(room){
 if(mode!=='gameplay')return;
 if(role==='owner'){
  if(cameraBackground('cohost'))shareCohostBackground().catch(()=>say('Co-host preview background could not be updated.',true));
  return;
 }
 if(role!=='cohost')return;
 const read=metadata=>{
  if(studio.room!==room||mode!=='gameplay'||role!=='cohost')return;
  let value='';
  try{value=JSON.parse(metadata||'{}').rockCohostBackground;}catch(_){}
  const next=['rock','cyan','violet','red','warm'].includes(value)?value:'';
  if(next===cohostPreviewBackground)return;
  cohostPreviewBackground=next;
  const canvas=videoNodes.get('cohost')?.parentElement.querySelector('.rbs-camera-background');
  if(canvas)canvas.hidden=true;
  renderPeople();
 };
 const event=window.LivekitClient.RoomEvent.RoomMetadataChanged;
 if(event)room.on(event,read);
 read(room.metadata);
}
const studio=new RockBroadcastSocialStudio({audio,getMode:()=>mode,api:(action,b)=>action==='cohost-token'&&joinResponse?Promise.resolve(joinResponse):api(action,b),onState:value=>{if(mode==='tournament')return;say('CALL · '+value);if(value==='disconnected'&&!joining&&!leaving&&role){const current=epoch;setTimeout(()=>{if(epoch===current&&!joining&&!leaving&&role)leave().catch(()=>{});},0);}},onTrack:(track,pub,p,added)=>{
 const S=window.LivekitClient.Track.Source;if(track.kind==='audio'&&role==='owner')audio.setRemote(track.sid,added?track.mediaStreamTrack:null).catch(()=>{});
 if(pub.source===S.ScreenShare&&track.kind==='video'){const v=$('rbs-game');v.srcObject=added?new MediaStream([track.mediaStreamTrack]):null;if(added&&track.attach)track.attach(v);v.hidden=!added;$('rbs-empty').hidden=added;updateSharedFullscreen();return;}
 if(track.kind==='video'){ensurePerson(p.identity,p.name||'Member');const v=videoNodes.get(p.identity);if(mode==='watchparty'&&!added&&v.srcObject?.getVideoTracks().some(item=>item.id!==track.mediaStreamTrack.id))return;const stream=added?new MediaStream([track.mediaStreamTrack]):null;showGameplayCamera(v,stream,track);}
 }});
let viewerVideo=null,viewerAudio=null;const viewer=new RockBroadcastSocialStudio({audio:null,api,onState:()=>{},onTrack:(track,pub,p,added)=>{if(track.kind==='video'){viewerVideo=added?track.mediaStreamTrack:null;if(added&&track.attach)track.attach($('rbs-view'));}if(track.kind==='audio'){track.detach().forEach(el=>el.remove());viewerAudio=added?track.mediaStreamTrack:null;}const tracks=[viewerVideo,viewerAudio].filter(Boolean);$('rbs-view').srcObject=tracks.length?new MediaStream(tracks):null;}});
function branding(){return window.RockTournamentBroadcast?.branding()||RockBroadcastCore.blank().branding;}
function ensurePerson(id,label){if(people.has(id)){people.get(id).label=label;return;}people.set(id,{id,label});const figure=document.createElement('figure');figure.className='rbs-tile';figure.dataset.empty='true';const v=document.createElement('video');v.autoplay=true;v.playsInline=true;v.muted=true;v.hidden=true;const caption=document.createElement('figcaption');figure.append(v,caption);$('rbs-tiles').append(figure);videoNodes.set(id,v);renderPeople();}
function ordered(){return [...people.values()].sort((a,b)=>(a.id==='owner'?-2:a.id==='cohost'?-1:0)-(b.id==='owner'?-2:b.id==='cohost'?-1:0)||a.id.localeCompare(b.id));}
function position(el,r){el.style.left=r[0]/19.2+'%';el.style.top=r[1]/10.8+'%';el.style.width=r[2]/19.2+'%';el.style.height=r[3]/10.8+'%';}
function renderPeople(){const list=ordered(),display=mode==='gameplay'?[{id:'owner',label:'HOST'},{id:'cohost',label:'CO-HOST'}]:list.length?list:[{id:'owner',label:'HOST'}];for(const p of display)if(!people.has(p.id)){people.set(p.id,p);const fig=document.createElement('figure');fig.className='rbs-tile';fig.dataset.empty='true';const v=document.createElement('video');v.autoplay=true;v.muted=true;v.playsInline=true;v.hidden=true;fig.append(v,document.createElement('figcaption'));$('rbs-tiles').append(fig);videoNodes.set(p.id,v);}
 const actual=mode==='gameplay'?display:ordered(),geo=RockBroadcastSocialLayout.layout(actual.length,mode);actual.forEach((p,i)=>{const v=videoNodes.get(p.id);position(v.parentElement,geo.tiles[i]);v.parentElement.querySelector('figcaption').textContent=p.label;v.parentElement.querySelector('figcaption').style.fontSize=Math.min(16,Math.max(5,geo.tiles[i][3]*.18))/19.2+'vw';});const [x,y,d]=geo.logo;position($('rbs-logo'),[x-d/2,y-d/2,d,d]);const brand=branding();$('rbs-logo').querySelector('img').src=brand.monitorLogo||'assets/icons/rock-192.png';$('rbs-logo').querySelector('span').textContent=brand.monitorName||'ROCK MONITORING';const title=$('rbs-title'),brandName=brand.headerName||'ROCK ESPORTS';
 if(title.dataset.brand!==brandName||title.dataset.mode!==mode){
 title.dataset.brand=brandName;title.dataset.mode=mode;
 title.innerHTML=E(brandName)+' · <span style="color:'+(mode==='gameplay'?'#12eaff':'#ff23b4')+'">'+(mode==='gameplay'?'GAMEPLAY':'MEMBERS WATCH PARTY')+'</span>';
 const text=document.createElement('strong');text.append(...title.childNodes);title.append(text);
 }
 const gameplay=mode==='gameplay';
 panel.dataset.mode=mode;
 gameplayOptions.hidden=!gameplay;
 showCaptureProfile();
 saveYoutube.hidden=!gameplay;youtubeNote.hidden=!gameplay;
 frameState={mode,branding:brand,people:actual};
 frameState.gameFit=$('rbs-game-fit').value;
  const zoom=$('rbs-game-zoom');
  zoom.disabled=frameState.gameFit!=='fill';
  frameState.gameZoom=zoom.disabled?1:Number(zoom.value)/100;
  $('rbs-game-zoom-value').textContent=Math.round(frameState.gameZoom*100)+'%';
  $('rbs-game').style.transform='scale('+frameState.gameZoom+')';
  $('rbs-game').style.objectFit=frameState.gameFit==='fill'?'cover':'contain';
 if(gameplay){
  frameState.cameraStyles=actual.map(({id})=>({mirror:$('rbs-mirror-'+id).checked,zoom:Number($('rbs-camera-zoom-'+id).value)/100,filter:$('rbs-filter-'+id).value}));
  gameplayClips.forEach(({box},i)=>position(box,geo.clips[i]));
  actual.forEach(({id},i)=>{
   const v=videoNodes.get(id),style=frameState.cameraStyles[i];
   v.style.objectFit='contain';
   v.style.transform='scale('+ (style.mirror?-style.zoom:style.zoom)+','+style.zoom+')';
   v.style.filter=RockBroadcastSocialLayout.filters[style.filter];
   let canvas=v.parentElement.querySelector('.rbs-camera-background');
   if(!canvas){
    canvas=document.createElement('canvas');canvas.className='rbs-camera-background';canvas.hidden=true;
    v.after(canvas);
   }
   if(!cameraBackground(id)||v.hidden)canvas.hidden=true;
  });
 }else{
  frameState.cameraStyles=actual.map(({id})=>({mirror:!watchpartyFlips.has(id)}));
  actual.forEach(({id},i)=>{videoNodes.get(id).style.transform=frameState.cameraStyles[i].mirror?'scaleX(-1)':'';});
 }
 backgroundProcessor.update();renderModeration();}
function renderModeration(){
 const list=$('rbs-moderation');
 list.replaceChildren();
 if(!owner)return;
 for(const person of ordered()){
  if(person.id==='owner'&&mode!=='watchparty')continue;
  const item=document.createElement('div');
  item.className='rbs-person';item.textContent=person.label;
  if(mode==='watchparty'){
   const flip=document.createElement('button');
   flip.type='button';flip.textContent='Flip left / right';
   flip.setAttribute('aria-pressed',String(!watchpartyFlips.has(person.id)));
   flip.onclick=()=>{
    if(watchpartyFlips.has(person.id))watchpartyFlips.delete(person.id);
    else watchpartyFlips.add(person.id);
    renderPeople();
   };
   item.append(flip);
  }
  if(person.id!=='owner')for(const action of ['mute','remove']){
   const button=document.createElement('button');
   button.textContent=action==='mute'?'Mute':'Remove';
   button.onclick=run(async()=>{
    await api(action,{id:sessionId,identity:person.id});
    say(action==='mute'?'Participant microphone muted.':'Participant removed from this call.');
   });
   item.append(button);
  }
  list.append(item);
 }
}
function renderAccess(){
 if(mode==='tournament')return;
 const gameplay=mode==='gameplay';
 const canOpen=!owner&&!role;
 const joinLabel=gameplay?'Join as co-host':'Join Watch Party';
 cohostEntry.lastChild.textContent=gameplay?' CO-HOST':' JOIN WATCH PARTY';
 cohostEntry.setAttribute('aria-label',joinLabel);
 $('rbs-cohost-heading').textContent=joinLabel;
 const expanded=cohostOpen;
 const entry=$('rbs-entry');
 if(entry.parentElement!==cohostDialog)cohostDialog.insertBefore(entry,$('rbs-cohost-status'));
 cohostEntry.hidden=!canOpen;
 cohostEntry.setAttribute('aria-expanded',String(canOpen&&expanded));
 if(canOpen&&expanded&&!cohostDialog.open)cohostDialog.showModal();
 if((!canOpen||!expanded)&&cohostDialog.open)cohostDialog.close();
 $('rbs-owner').hidden=!owner;
 renderWatchHost();
 $('rbs-entry').hidden=!canOpen||!expanded;
 $('rbs-private').hidden=!(owner||role);
 $('rbs-call-controls').hidden=!role;
 $('rbs-av').hidden=!((gameplay&&role==='cohost')||(!gameplay&&role==='member'));
 $('rbs-view-fullscreen').hidden=false;
 updateSharedFullscreen();
 $('rbs-set-cohost-password').hidden=!(gameplay&&role==='owner'&&owner);
 $('rbs-code-label').hidden=false;
 $('rbs-code-label').firstChild.textContent=gameplay?'Private co-host invitation password':'Watch Party password';
 cohostLogin.hidden=false;
 const login=$('rbs-cohost-login');login.readOnly=!gameplay;if(!gameplay)login.value='ROCK';
 watchpartyPassword.hidden=!(!gameplay&&owner);
 $('rbs-save-watchparty-password').hidden=!(mode==='watchparty'&&role==='owner');
 $('rbs-join').textContent=joinLabel;
 $('rbs-member-note').textContent=gameplay?
  'Enter the private password from the owner. Your camera and voice may appear in the broadcast.':
  'Use ID ROCK and enter the owner’s Watch Party password.';
}
let closeFacebook, facebookMode;
function refreshFacebook(){
 if(facebookMode===mode&&owner)return;
 closeFacebook?.();closeFacebook=null;facebookMode=null;
 if(!owner||mode==='tournament')return;
 const selected=mode;
 closeFacebook=window.RockFacebookBroadcast?.mount({anchor:$('rbs-platform-start').closest('details'),mode:selected,active:()=>owner&&mode===selected&&!panel.hidden&&!root.hidden});
 if(closeFacebook)facebookMode=mode;
}
async function access(){const wasOwner=owner;const {data:{session}}=await sb.auth.getSession();owner=!!session&&session.user.email?.toLowerCase()==='rockesprorts.official@gmail.com';if(role==='owner'&&!owner)await leave();if(!owner){$('rbs-owner-password').value='';$('rbs-watchparty-password').value='';for(const p of ['youtube','tiktok']){$('rbs-'+p+'-key').value='';$('rbs-'+p+'-server').value='';}$('rbs-invite').replaceChildren();}renderAccess();refreshFacebook();if(wasOwner!==owner&&feedId){$('rbs-comments').replaceChildren();refreshFeed();}if(mode!=='tournament')renderPeople();}
async function loadLocalOutputControl(){if(window.RockLocalOutputControl)return;await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='./rock-local-output-control.js?v=2';script.onload=resolve;script.onerror=()=>{script.remove();reject(Error('ROCK local output control unavailable'));};document.head.append(script);});if(!window.RockLocalOutputControl)throw Error('ROCK local output control unavailable');}
function run(fn){return async event=>{const b=event?.currentTarget;if(b?.disabled)return;if(b){b.disabled=true;b.setAttribute('aria-busy','true');}try{await fn();}catch(e){say(e.message||'Could not complete this action',true);}finally{if(b){b.disabled=false;b.removeAttribute('aria-busy');}}};}
async function requireOwner(){await access();if(!owner)throw Error('Owner login required');}
async function devices(){if(!navigator.mediaDevices?.enumerateDevices)return;const d=await navigator.mediaDevices.enumerateDevices();for(const [id,kind,label] of [['rbs-camera-device','videoinput','Default camera'],['rbs-mic-device','audioinput','Default microphone'],['rbs-capture-video','videoinput','Choose capture card'],['rbs-capture-audio','audioinput','Video only / no game audio']]){const select=$(id),selected=select.value;select.replaceChildren(new Option(label,''));d.filter(x=>x.kind===kind).forEach((x,i)=>select.append(new Option(x.label||kind+' '+(i+1),x.deviceId)));if(d.some(x=>x.deviceId===selected))select.value=selected;}}
function attachLocal(){if(!role)return;const id=role==='owner'?'owner':joinResponse?.identity;if(id){ensurePerson(id,role==='owner'?'HOST':$('rbs-name').value.trim()||joinResponse?.name||'Member');const v=videoNodes.get(id);showGameplayCamera(v,camera);}if(role==='owner'){$('rbs-game').srcObject=source;$('rbs-game').hidden=!source;$('rbs-empty').hidden=!!source;}}
async function join(asOwner=false){if(joining||leaving||role)return;joining=true;const start=epoch,startMode=mode;try{await access();if(asOwner){if(!owner)throw Error('Owner login required');const input=$(mode==='watchparty'?'rbs-watchparty-password':'rbs-owner-password');const password=input.value.trim();input.value='';const result=await api('create',password?{password}:{});if(start!==epoch||mode!==startMode)throw Error('Call cancelled');sessionId=result.id;joinOpen=result.join_open!==false;if(result.password&&mode==='gameplay')showInvite(result.password);joinResponse=null;role='owner';joinResponse=await studio.connect('owner',sessionId);}else{const status=await api('status');if(start!==epoch||mode!==startMode)throw Error('Call cancelled');sessionId=invited?query.get('socialStudio')||status.id:status.id;const cohost=mode==='gameplay';if(mode==='gameplay'&&!sessionId)throw Error('Ask the owner to start the GAMEPLAY call first');if(mode==='watchparty'&&!sessionId)throw Error('Ask the owner to start the Watch Party first');joinResponse=await api(cohost?'cohost-token':'watchparty-token',{id:sessionId,login:$('rbs-cohost-login').value.trim(),password:$('rbs-code').value.trim(),...(cohost?{}:{visitor:visitorId()}),display_name:$('rbs-name').value.trim()});role=cohost?'cohost':'member';await studio.connect('cohost',sessionId);$('rbs-code').value='';}
 if(start!==epoch)throw Error('Call cancelled');ticket=joinResponse.renew_token;const S=window.LivekitClient.RoomEvent;studio.room.on(S.ParticipantConnected,p=>ensurePerson(p.identity,p.name||'Member'));studio.room.on(S.ParticipantDisconnected,p=>{people.delete(p.identity);videoNodes.get(p.identity)?.parentElement.remove();videoNodes.delete(p.identity);renderPeople();});for(const p of studio.room.remoteParticipants?.values()||[])ensurePerson(p.identity,p.name||'Member');ensurePerson(joinResponse.identity,role==='owner'?'HOST':joinResponse.name);connectCohostBackground(studio.room);connectWatchCommentHost(studio.room);attachLocal();cohostOpen=false;renderAccess();await devices();await viewer.disconnect();viewerId=null;$('rbs-view-stage').hidden=true;$('rbs-screen').hidden=false;say(role!=='owner'?'Joined the call. Tap Enable camera and mic and allow both permissions.':'Joined website call. Enable your camera and microphone below. YouTube/TikTok are not required.');
 }catch(e){await leave();throw e;}finally{joining=false;}}
function showInvite(password){const url=new URL(location.pathname,location.origin);url.searchParams.set('broadcastMode',mode);url.searchParams.set('socialStudio',sessionId);url.searchParams.set('socialCohost','1');url.hash='live-broadcast';const area=$('rbs-invite');area.replaceChildren();const text=document.createElement('textarea');text.className='rbs-invite';text.readOnly=true;text.setAttribute('aria-label','Private co-host invitation');text.value='Join: '+url.href+(mode==='gameplay'?'\nID: ROCK':'')+'\nPassword: '+password+(mode==='watchparty'?'\nUse your existing approved Meeting Room login.':'');const copy=document.createElement('button');copy.textContent='COPY PRIVATE CO-HOST INVITATION';copy.onclick=run(async()=>{try{await navigator.clipboard.writeText(text.value);say('Private invitation copied; share only with your co-host.');}catch(_){text.focus();text.select();say('Invitation selected; copy and share privately.');}});area.append(text,copy);}
async function leave(){if(leaving)return;leaving=true;epoch++;try{if(role&&ticket&&!(mode==='watchparty'&&role==='member'))await api('leave',{id:sessionId,call_token:ticket}).catch(()=>{});await studio.disconnect();source?.getTracks().forEach(t=>t.stop());camera?.getTracks().forEach(t=>t.stop());source=camera=hdmiCaptureSource=null;await audio.stop();if(mode==='gameplay')gameplayClips.forEach(clip=>clip.clear());role=null;watchPartyCommentHost='';socialNotice(null);renderWatchHost();if(!joining)cohostOpen=false;cohostPreviewBackground='';ticket=null;joinResponse=null;people.clear();videoNodes.clear();$('rbs-tiles').replaceChildren();$('rbs-game').srcObject=null;$('rbs-game').hidden=true;$('rbs-empty').hidden=false;updateSharedFullscreen();renderPeople();renderAccess();}finally{leaving=false;}}
function gameplayCameraConstraints(deviceId){
 const camera=deviceId?{deviceId:{exact:deviceId}}:{facingMode:{ideal:'user'}};
 return {...camera,frameRate:{ideal:24,max:30},
  ...(navigator.mediaDevices.getSupportedConstraints?.().resizeMode?{resizeMode:{ideal:'none'}}:{})};
}
async function enableCohostMedia(){
 const activeRole=role;
 if(!(mode==='gameplay'&&activeRole==='cohost'||mode==='watchparty'&&activeRole==='member'))throw Error('Join the call first.');
 if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera and microphone access require a compatible browser on HTTPS.');
 const gen=epoch,videoId=$('rbs-camera-device').value,micId=$('rbs-mic-device').value;
 let media;
 try{
  media=await navigator.mediaDevices.getUserMedia({
   video:gameplayCameraConstraints(videoId),
   audio:{...(micId?{deviceId:{exact:micId}}:{}),echoCancellation:true,noiseSuppression:true,autoGainControl:true}
  });
 }catch(error){
  if(error.name==='NotAllowedError')throw Error('Allow Camera and Microphone in the app or browser permissions, then try again.');
  if(['NotFoundError','NotReadableError','OverconstrainedError'].includes(error.name))throw Error('Camera or mic unavailable. Select a different device or close other apps using it.');
  throw error;
 }
 if(gen!==epoch||role!==activeRole){media.getTracks().forEach(track=>track.stop());return;}
 const video=media.getVideoTracks()[0],mic=media.getAudioTracks()[0];
 if(!video||!mic){
  media.getTracks().forEach(track=>track.stop());
  throw Error('Both camera and microphone must be available. You can also enable them individually.');
 }
 // The co-host sends raw audio. Only the owner needs the audio mixing graph.
 camera?.getTracks().forEach(track=>track.stop());
 audio.mic?.getTracks().forEach(track=>track.stop());
 camera=new MediaStream([video]);
 audio.mic=new MediaStream([mic]);
 video.onended=()=>{
  if(camera?.getVideoTracks()[0]!==video)return;
  camera=null;attachLocal();studio.sync({camera,mic:audio.mic,screen:source}).catch(()=>{});
 };
 attachLocal();
 await studio.sync({camera,mic:audio.mic,screen:source});
 if(gen!==epoch)return;
 await devices();
 say('Camera and microphone are on.');
}
async function enableCamera(){if(!role)throw Error('Join the call first');const gen=epoch,id=$('rbs-camera-device').value;const next=await navigator.mediaDevices.getUserMedia({audio:false,video:(mode==='gameplay'||role==='member')?gameplayCameraConstraints(id):{...(id?{deviceId:{exact:id}}:{}),width:{ideal:640},height:{ideal:360},frameRate:{ideal:20,max:30},facingMode:'user'}});if(gen!==epoch||!role){next.getTracks().forEach(t=>t.stop());throw Error('Camera request cancelled');}camera?.getTracks().forEach(t=>t.stop());camera=next;camera.getVideoTracks()[0].onended=()=>{if(camera!==next)return;camera=null;attachLocal();};attachLocal();await studio.sync({camera,mic:audio.mic,screen:source});await devices();say('Camera connected.');}
async function enableMic(){if(!role)throw Error('Join the call first');const gen=epoch;await audio.enableMic($('rbs-mic-device').value);if(gen!==epoch||!role){await audio.stop();throw Error('Mic request cancelled');}await studio.sync({camera,mic:audio.mic,screen:source});await devices();say('Microphone connected to the website call.');}
async function shareGameplayWindow(){
 if(!owner||role!=='owner')throw Error('Create / reconnect this mode first');
 const devices=navigator.mediaDevices;
 if(typeof devices?.getDisplayMedia!=='function'){
  throw Error('Screen sharing is unavailable in this browser. Mirror the phone to a computer and share the mirroring window, or use a USB / HDMI capture card.');
 }
 const gen=epoch;
 let next;
 try{
  // Open the browser picker before awaiting any network or auth work.
  next=await devices.getDisplayMedia({video:{width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:60,max:60}},audio:true});
  if(gen!==epoch||role!=='owner'||mode!=='gameplay')return;
  const video=next.getVideoTracks()[0];
  if(!video||video.readyState!=='live')throw Error('The selected window sent no live video.');
  source?.getTracks().forEach(track=>track.stop());
  source=next;hdmiCaptureSource=null;
  video.onended=()=>{
   if(source!==next)return;
   source=null;
   next.getTracks().forEach(track=>track.stop());
   attachLocal();
   audio.setScreen(null).catch(()=>{});
   studio.sync({camera,mic:audio.mic,screen:null}).catch(()=>{});
   say('Screen sharing ended. Click Connect / replace game or video to share again.');
  };
  attachLocal();
  await audio.setScreen(next);
  await studio.sync({screen:next,camera,mic:audio.mic});
  if(gen!==epoch||source!==next)return;
  say(next.getAudioTracks().length?'Gameplay video and sound connected.':'Gameplay video connected without shared sound.');
 }catch(error){
  if(gen!==epoch)return;
  if(error.name==='NotAllowedError')throw Error('Screen sharing was cancelled or blocked. Click Connect again and choose the phone mirroring window.');
  if(error.name==='InvalidStateError')throw Error('Open GAMEPLAY in an active browser window, then click Connect again.');
  throw error;
 }finally{
  if(next&&source!==next)next.getTracks().forEach(track=>track.stop());
 }
}
let hdmiCaptureSource=null;
async function releaseHDMICapture(){
 const previous=source;
 if(!previous||hdmiCaptureSource!==previous)return;
 source=null;hdmiCaptureSource=null;
 previous.getTracks().forEach(track=>track.stop());
 attachLocal();
 await audio.setScreen(null);
 await studio.sync({camera,mic:audio.mic,screen:null});
}
async function share(){
 if(mode==='gameplay'&&$('rbs-source').value==='screen')return shareGameplayWindow();
await requireOwner();if(role!=='owner')throw Error('Create / reconnect this mode first');const gen=epoch;let next;try{if($('rbs-source').value==='capture'){const id=$('rbs-capture-video').value;if(!id)throw Error('Select the capture card video device');if(hdmiCaptureSource&&hdmiCaptureSource===source){await releaseHDMICapture();if(gen!==epoch||role!=='owner')return;}const [height,fps]=$('rbs-capture-profile').value.split('-').map(Number);const width=height===720?1280:1920;next=await navigator.mediaDevices.getUserMedia({video:{deviceId:{exact:id},width:{ideal:width},height:{ideal:height},frameRate:{ideal:fps,max:fps}},audio:false});const aid=$('rbs-capture-audio').value;if(aid){const sound=await navigator.mediaDevices.getUserMedia({video:false,audio:{deviceId:{exact:aid},echoCancellation:false,noiseSuppression:false,autoGainControl:false,sampleRate:{ideal:48000},channelCount:{ideal:2}}});sound.getAudioTracks().forEach(t=>next.addTrack(t));}}else next=await navigator.mediaDevices.getDisplayMedia({video:{width:{ideal:1920},height:{ideal:1080},frameRate:{ideal:60,max:60}},audio:true});if(gen!==epoch||role!=='owner')throw Error('Source request cancelled');source?.getTracks().forEach(t=>t.stop());source=next;hdmiCaptureSource=$('rbs-source').value==='capture'?next:null;await audio.setScreen(source);source.getVideoTracks()[0].onended=()=>{if(source!==next)return;source=null;audio.setScreen(null);attachLocal();studio.sync({camera,mic:audio.mic,screen:null}).catch(()=>{});};attachLocal();await studio.sync({screen:source,camera,mic:audio.mic});const settings=source.getVideoTracks()[0].getSettings();const info=$('rbs-source').value==='capture'&&settings.width&&settings.height?('HDMI input: '+settings.width+' × '+settings.height+(settings.frameRate?' · '+Math.round(settings.frameRate)+' FPS. ':'. ')):'';say(info+(source.getAudioTracks().length?'Game/video and its audio shared with the call.':'Video shared without game audio. Select capture audio or share tab audio to include game sound.'));}catch(e){if(next!==source)next?.getTracks().forEach(t=>t.stop());throw e;}}
async function syncViewer(){if(viewerBusy||mode==='tournament')return;viewerBusy=true;const gen=epoch;try{const video=$('rbs-view');if((document.hidden&&!video.webkitDisplayingFullscreen&&!document.fullscreenElement)||location.hash!=='#live-broadcast'){await viewer.disconnect();viewerId=null;closeFeed();return;}const status=await api('status');if(gen!==epoch)return;showViewers(status);syncFeed(status);if(role)return;if(!status.live){showExpandedVideo(false);if(viewer.role)await viewer.disconnect();viewerId=null;$('rbs-view-stage').hidden=true;$('rbs-screen').hidden=false;return;}if(viewerId!==status.id||!viewer.room||viewer.room.state==='disconnected'){await viewer.connect('viewer',status.id);if(gen!==epoch||role){await viewer.disconnect();return;}viewerId=status.id;}$('rbs-view-stage').hidden=false;$('rbs-screen').hidden=true;}catch(_){/* Quiet public retry; visitors never get member/admin controls. */}finally{viewerBusy=false;}}
async function select(next){if(switching||next===mode)return;switching=true;tabs.querySelectorAll('button').forEach(b=>b.disabled=true);try{if(mode==='tournament')await window.RockTournamentBroadcast?.suspend();else{if(studio.output)await studio.stopOutput(true);await leave();await viewer.disconnect();viewerId=null;}for(const p of ['youtube','tiktok']){$('rbs-'+p+'-key').value='';$('rbs-'+p+'-server').value='';}$('rbs-invite').replaceChildren();closeFeed();gameplayClips.forEach(clip=>clip.clear());showExpandedVideo(false);cohostOpen=false;cohostDialog.close();cohostEntry.hidden=true;$('rbs-code').value='';if(framingByMode[mode])framingByMode[mode]={fit:$('rbs-game-fit').value,zoom:$('rbs-game-zoom').value};mode=next;if(mode==='tournament')refreshFacebook();if(framingByMode[mode]){$('rbs-game-fit').value=framingByMode[mode].fit;$('rbs-game-zoom').value=framingByMode[mode].zoom;}$('rbs-watchparty-password').value='';$('rbs-capture-profile').value=next==='watchparty'?'1080-60':'1080-30';viewerCount.hidden=true;$('rbs-owner-password').value='';invited=query.get('broadcastMode')===mode&&!!query.get('socialCohost');cohostOpen=mode!=='tournament'&&invited;window.rockBroadcastSelectedMode=mode;tournament.hidden=mode!=='tournament';panel.hidden=mode==='tournament';panel.setAttribute('aria-labelledby','rbs-tab-'+mode);tabs.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.mode===mode)));const u=new URL(location.href);if(!invited){u.searchParams.delete('socialCohost');u.searchParams.delete('socialStudio');}if(mode==='tournament')u.searchParams.delete('broadcastMode');else u.searchParams.set('broadcastMode',mode);history.replaceState(null,'',u);if(mode!=='tournament'){renderPeople();await access();await syncViewer();}window.dispatchEvent(new Event('rock-broadcast-mode-changed'));}catch(e){say(e.message,true);}finally{switching=false;tabs.querySelectorAll('button').forEach(b=>b.disabled=false);}}
tabs.querySelectorAll('button').forEach(b=>b.onclick=()=>select(b.dataset.mode));
$('rbs-set-cohost-password').onclick=run(async()=>{
 const password=$('rbs-owner-password').value.trim(),gen=epoch;
 if(mode!=='gameplay'||role!=='owner'||!owner)throw Error('Connect the owner call first');
 if(password.length<8)throw Error('Enter a password with at least 8 characters');
 const result=await api('create',{password});
 if(gen!==epoch||mode!=='gameplay')return;
 $('rbs-owner-password').value='';
 showInvite(result.password);
 say('Co-host password updated for new sign-ins.');
});
$('rbs-create').onclick=run(()=>join(true));$('rbs-join').onclick=run(()=>join(false));$('rbs-leave').onclick=run(async()=>{if(studio.output)await studio.stopOutput(true);await leave();say('Left the call; local devices stopped.');});$('rbs-av').onclick=run(enableCohostMedia);$('rbs-camera').onclick=run(enableCamera);$('rbs-mic').onclick=run(enableMic);$('rbs-share').onclick=run(share);$('rbs-devices').onclick=run(devices);$('rbs-sound').onclick=run(()=>studio.resumeAudio());$('rbs-monitor').onclick=run(async()=>{if(role!=='owner')throw Error('Owner call required');await audio.init();audio.monitorOn(!audio.monitoring);say(audio.monitoring?'Game-only headphone sound ON. Own mic is excluded.':'Game headphone sound OFF.');});
$('rbs-mute').onclick=run(async()=>{if(!audio.mic)throw Error('Enable your microphone first');const muted=audio.mic.getAudioTracks()[0].enabled;audio.mic.getAudioTracks().forEach(t=>t.enabled=!muted);studio.mute('mic',muted);say(muted?'Your mic is muted.':'Your mic is enabled.');});$('rbs-hide-camera').onclick=run(async()=>{if(!camera)throw Error('Enable your camera first');const hidden=camera.getVideoTracks()[0].enabled;camera.getVideoTracks().forEach(t=>t.enabled=!hidden);studio.mute('camera',hidden);});
$('rbs-local-start').onclick=run(async()=>{await requireOwner();await loadLocalOutputControl();const selected=mode;const status=value=>{const el=$('rbs-local-status');if(el)el.textContent=value;};await window.RockLocalOutputControl({mode:selected,studio,ownerSession:async()=>{await requireOwner();return (await sb.auth.getSession()).data.session;},valid:()=>owner&&mode===selected,status});});
$('rbs-local-stop').onclick=run(async()=>{await requireOwner();await window.RockStopLocalOutput?.(mode);const el=$('rbs-local-status');if(el)el.textContent='Local output off · website unaffected';});
$('rbs-website').onclick=run(async()=>{await requireOwner();if(!source)throw Error('Connect game/video first');if(document.hidden)throw Error('Keep this page visible while composing video');if(studio.output&&!studio.website){await studio.showOnWebsite();say('Website output is now live.');return;}const fps=mode==='gameplay'&&$('rbs-game-fps').value==='60'?60:30;await studio.startOutput(new RockBroadcastSocialCompositor(()=>frameState,()=>({game:$('rbs-game'),people:frameState.people.map(p=>{const video=videoNodes.get(p.id);const canvas=video?.parentElement.querySelector('.rbs-camera-background');return canvas&&!canvas.hidden?canvas:video;}),clips:gameplayClips.map(clip=>clip.video)})),fps);say(mode==='gameplay'?'Website output started at 1080p with a '+fps+' FPS target. Actual frame rate depends on the source and connection.':'Website output started. Visitors can watch only; YouTube/TikTok are still separate.');});$('rbs-pause').onclick=run(async()=>{await requireOwner();await studio.stopOutput(true);say('Website/platform output paused. The private call remains connected.');});$('rbs-end').onclick=run(async()=>{await requireOwner();const id=sessionId||(await api('status')).id;if(!id)throw Error('No active call');await api('stop',{id});await leave();sessionId=null;$('rbs-invite').replaceChildren();say('This mode ended; its calls and streams stopped. Tournament is unchanged.');});$('rbs-lock').onclick=run(async()=>{await requireOwner();if(!sessionId)throw Error('Start this mode first');const r=await api('lock',{id:sessionId,closed:joinOpen});joinOpen=r.join_open;say(joinOpen?'New verified member/co-host entries OPEN.':'New entries CLOSED; existing call continues.');});
$('rbs-platform-start').onclick=run(async()=>{await requireOwner();const platforms=['youtube','tiktok'].filter(p=>$('rbs-'+p+'-selected').checked);if(!platforms.length)throw Error('Select YouTube/TikTok');const destinations={};for(const p of platforms){const server=$('rbs-'+p+'-server').value.trim(),key=$('rbs-'+p+'-key').value.trim();if(server||key){if(!server||!key)throw Error('Enter both RTMP server and stream key for '+p);destinations[p]={server,key};}}await api('simulcast',{id:sessionId,platforms,destinations});for(const p of platforms)$('rbs-'+p+'-key').value='';say('Platform start requested. Use Check platform stream to see whether the relay connected.');});const platformStatusButton=$('rbs-platform-status');
const platformStatusNote=document.createElement('p');
platformStatusNote.className='lb-note';
platformStatusNote.setAttribute('role','status');
platformStatusNote.setAttribute('aria-live','polite');
platformStatusButton.parentElement.after(platformStatusNote);
platformStatusButton.onclick=async()=>{
 if(platformStatusButton.disabled)return;
 platformStatusButton.disabled=true;
 platformStatusNote.textContent='Checking platform stream…';
 try{
  await requireOwner();
  const id=sessionId||(await api('status')).id;
  if(!id)throw Error('No active call');
  const result=await api('platform-status',{id});
  const outputs=result.destinations.map(entry=>entry.platform+': '+entry.status+(entry.hint?' — '+entry.hint:''));
  const note=result.state==='active'?'Confirm reception in YouTube Studio.':'';
  platformStatusNote.textContent='Relay: '+result.state+'. '+[...outputs,result.hint,note].filter(Boolean).join(' ');
 }catch(error){platformStatusNote.textContent='Relay check: '+(error.message||'Status unavailable');}
 finally{platformStatusButton.disabled=false;}
};
$('rbs-platform-stop').onclick=run(async()=>{await requireOwner();await api('stop-simulcast',{id:sessionId});window.RockYouTubeBroadcast?.release(mode);say('Platform streams stopped; website call/output continues.');});const view=$('rbs-view'),viewStage=$('rbs-view-stage'),viewFullscreen=$('rbs-view-fullscreen');
window.RockYouTubeBroadcast?.mount($('rbs-account-settings'),{
 isOwner:()=>owner,
 context:()=>mode,
 active:()=>!!studio.output,
 fps:()=>mode==='gameplay'&&$('rbs-game-fps').value==='60'?60:30,
 async checkOutput(){
  await requireOwner();
  if(!source||document.hidden)throw Error('Connect game/video and keep the broadcast tab visible.');
  if(role!=='owner'||!sessionId||!studio.room)throw Error('Connect this studio first.');
   await loadLocalOutputControl();await window.RockLocalYouTubeReady();
 },
 startOutput:()=>studio.startOutput(new RockBroadcastSocialCompositor(()=>frameState,()=>({
  game:$('rbs-game'),
  people:frameState.people.map(p=>{const video=videoNodes.get(p.id);const canvas=video?.parentElement.querySelector('.rbs-camera-background');return canvas&&!canvas.hidden?canvas:video;}),
  clips:gameplayClips.map(clip=>clip.video)
 })),mode==='gameplay'&&$('rbs-game-fps').value==='60'?60:30,{website:false}),
 relay:async destination=>{await loadLocalOutputControl();const selected=mode;return window.RockStartLocalYouTube({mode:selected,studio,ownerSession:async()=>{await requireOwner();return (await sb.auth.getSession()).data.session;},valid:()=>owner&&mode===selected,status:value=>{const el=$('rbs-local-status');if(el)el.textContent=value;}},destination);},
 relayStatus:()=>window.RockLocalYouTubeStatus?.(mode),
 stopYouTube:async()=>{await window.RockStopLocalYouTube?.(mode);if(!studio.website)await studio.stopOutput(true);},
 stopOutput:()=>studio.stopOutput(true)
});
const sharedVideo=$('rbs-game'),sharedStage=sharedVideo.parentElement,sharedFullscreen=$('rbs-game-fullscreen');
function expandSharedVideo(expanded){
 sharedStage.classList.toggle('rbs-game-expanded',expanded);
 const label=expanded?'Exit fullscreen':'Fullscreen shared video';
 sharedFullscreen.setAttribute('aria-label',label);sharedFullscreen.title=label;
 sharedFullscreen.textContent=expanded?'×':'⛶';
}
function updateSharedFullscreen(){
 const available=mode==='watchparty'&&role&&role!=='owner'&&!sharedVideo.hidden&&sharedVideo.srcObject?.getVideoTracks().length;
 sharedFullscreen.hidden=!available;
 if(!available)expandSharedVideo(false);
}
async function openVideoFullscreen(video){
 video.play().catch(()=>{});
 try{
  if(typeof video.webkitEnterFullscreen==='function'&&video.webkitSupportsFullscreen){video.webkitEnterFullscreen();return true;}
  if(document.fullscreenEnabled&&video.requestFullscreen){await video.requestFullscreen();return true;}
 }catch(_){/* Use the in-page player when the browser declines native fullscreen. */}
 return false;
}
sharedFullscreen.onclick=async()=>{
 if(sharedStage.classList.contains('rbs-game-expanded')){expandSharedVideo(false);return;}
 if(sharedFullscreen.hidden)return;
 if(!await openVideoFullscreen(sharedVideo))expandSharedVideo(true);
};
function showExpandedVideo(expanded){
 viewStage.classList.toggle('rbs-view-expanded',expanded);
 viewFullscreen.textContent=expanded?'Exit fullscreen':'Fullscreen';
}
viewFullscreen.onclick=async()=>{
 if(viewStage.classList.contains('rbs-view-expanded')){showExpandedVideo(false);return;}
 if(!view.srcObject?.getVideoTracks().length)return;
 if(!await openVideoFullscreen(view))showExpandedVideo(true);
};
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'){showExpandedVideo(false);expandSharedVideo(false);}
});
$('rbs-view-sound').onclick=run(async()=>{await viewer.resumeAudio();$('rbs-view').muted=false;await $('rbs-view').play();});
window.addEventListener('rock-member-session',()=>access().catch(()=>{}));window.addEventListener('rock-member-logout',()=>access().catch(()=>{}));sb.auth.onAuthStateChange(()=>setTimeout(()=>access().catch(()=>{}),0));window.addEventListener('hashchange',syncViewer);window.addEventListener('pagehide',()=>{closeFeed();leave();viewer.disconnect();});
document.addEventListener('visibilitychange',()=>{if(mode==='gameplay')syncViewer();});navigator.mediaDevices?.addEventListener?.('devicechange',()=>devices().catch(()=>{}));setInterval(()=>{if(mode!=='tournament'){access().catch(()=>{});syncViewer();}},15000);
setInterval(async()=>{if(!role||!ticket||renewalBusy)return;renewalBusy=true;try{await api('heartbeat',{id:sessionId,call_token:ticket});}catch(e){await leave();say(e.message,true);}finally{renewalBusy=false;}},20000);
window.RockBroadcastSocial={select,get mode(){return mode;}};
const requested=query.get('broadcastMode');if(['gameplay','watchparty'].includes(requested))select(requested);
})();
