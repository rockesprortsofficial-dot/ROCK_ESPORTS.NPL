import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {createClient} from 'npm:@supabase/supabase-js@2.95.0';
import {AccessToken,TokenVerifier,RoomServiceClient,EgressClient,StreamOutput,StreamProtocol} from 'npm:livekit-server-sdk@2.13.3';
import {modes,actions,grant,digest,publicStatus,gameplayInviteHash,sealYoutubeSettings,openYoutubeSettings,platformStatus} from './policy.ts';
import {streamDestination} from './destinations.ts';
import {multistream, multistreamActions, multistreamEnabled, withMultistreamLease} from '../_shared/rock-multistream.ts';
import {roomRelay} from '../_shared/rock-relay.ts';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'};
const reply=(v:unknown,status=200)=>new Response(JSON.stringify(v),{status,headers:{...cors,'Content-Type':'application/json'}});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});if(req.method!=='POST')return reply({error:'POST only'},405);
 try{
 const text=await req.text();if(text.length>8192)return reply({error:'Request too large'},413);
 const b=JSON.parse(text),action=String(b.action||''),mode=String(b.mode||'');if((!actions.includes(action)&&!multistreamActions.includes(action))||!modes.includes(mode))return reply({error:'Invalid action or mode'},400);
 const url=Deno.env.get('SUPABASE_URL')||'',service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',anon=Deno.env.get('SUPABASE_ANON_KEY')||'',lk=Deno.env.get('ROCK_BROADCAST_LIVEKIT_URL')||Deno.env.get('LIVEKIT_URL')||'',key=Deno.env.get('LIVEKIT_API_KEY')||'',secret=Deno.env.get('LIVEKIT_API_SECRET')||'';
 const customMedia=!!Deno.env.get('ROCK_BROADCAST_LIVEKIT_URL');
 const mediaKey=customMedia?Deno.env.get('ROCK_BROADCAST_LIVEKIT_API_KEY'):key;
 const mediaSecret=customMedia?Deno.env.get('ROCK_BROADCAST_LIVEKIT_API_SECRET'):secret;
 if(!url||!service||!anon)return reply({error:'Broadcast call service is not configured'},503);
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const capacity=mode==='watchparty'?21:Math.min(500,Math.max(2,Number(Deno.env.get('BROADCAST_SOCIAL_MAX_PARTICIPANTS'))||100));
 const checked=async(q:any)=>{const r=await q;if(r.error)throw Error('DATABASE');return r.data;};
 const owner=async()=>{const jwt=(req.headers.get('Authorization')||'').replace(/^Bearer\s+/i,'');if(!jwt)throw Error('OWNER');const scoped=createClient(url,anon,{global:{headers:{Authorization:'Bearer '+jwt}},auth:{persistSession:false}});const {data,error}=await scoped.auth.getUser(jwt);if(error||!data.user||(await scoped.rpc('rock_broadcast_is_owner')).data!==true)throw Error('OWNER');return data.user.id;};
 const relayRequest={db,mode,action,body:b,env:(name:string)=>Deno.env.get(name),reply};
 if(action.startsWith('multistream-facebook-'))return multistream({...relayRequest,ownerId:await owner()});
 if(!lk||!key||!secret||!mediaKey||!mediaSecret)return reply({error:'Broadcast call service is not configured'},503);
 const endpoint=lk.replace(/^wss:/,'https:').replace(/^ws:/,'http:'),rooms=new RoomServiceClient(endpoint,mediaKey,mediaSecret),egress=new EgressClient(endpoint,mediaKey,mediaSecret);
 const latest=()=>checked(db.from('rock_broadcast_social_sessions').select('*').eq('mode',mode).eq('ended',false).gt('expires_at',new Date().toISOString()).order('created_at',{ascending:false}).limit(1).maybeSingle());
 if(action==='status'){
  const row=await latest(),status=publicStatus(row);
  let viewers:number|null=0;
  if(status.live){
   try{const participants=await rooms.listParticipants(grant('viewer',row.id).room);
    viewers=participants.filter(p=>p.identity.startsWith('viewer-')).length;
   }catch(_){viewers=null;}
  }
  return reply({...status,viewers});
 }
 if(action==='save-youtube'){
  if(mode!=='gameplay')return reply({error:'Gameplay only'},404);
  const ownerId=await owner();
  let destination:string;
  try{destination=streamDestination('youtube',b.destination);}catch(_){return reply({error:'Enter a valid YouTube RTMP server and stream key'},400);}
  const encrypted=await sealYoutubeSettings(secret,ownerId,destination);
  await checked(db.from('rock_gameplay_youtube_settings').upsert({owner_id:ownerId,encrypted}));
  return reply({saved:true});
 }
 if(action==='create'){
  const ownerId=await owner();
  const supplied=String(b.password||'');
  if(supplied&&(supplied.length<8||supplied.length>48))return reply({error:'Choose a password of 8 to 48 characters'},400);
  const active=await latest();
  if(active){
   if(!supplied)return reply({...publicStatus(active),existing:true,capacity});
   if(active.owner_id!==ownerId)return reply({error:'Owner access required'},403);
   const invite_hash=await gameplayInviteHash(secret,active.id,supplied);
   const updated=await checked(db.from('rock_broadcast_social_sessions').update({invite_hash,...(mode==='watchparty'?{watchparty_password_required:true}:{})}).eq('id',active.id).eq('ended',false).select('id').maybeSingle());
   if(!updated)return reply({error:'Gameplay call ended. Create a new call.'},409);
   return reply({...publicStatus(active),existing:true,capacity,password:supplied});
  }
  await checked(db.from('rock_broadcast_social_sessions').update({ended:true,live:false}).eq('mode',mode).eq('ended',false).lt('expires_at',new Date().toISOString()));
  const id=crypto.randomUUID(),password=supplied||Array.from(crypto.getRandomValues(new Uint8Array(24))).map(x=>x.toString(16).padStart(2,'0')).join('');
  await checked(db.from('rock_broadcast_social_sessions').insert({id,mode,owner_id:ownerId,invite_hash:mode==='gameplay'||supplied?await gameplayInviteHash(secret,id,password):await digest(id+':'+password),...(mode==='watchparty'&&supplied?{watchparty_password_required:true}:{})}));return reply({id,mode,password,capacity},201);
 }
 const relayEnabled=()=>multistreamEnabled(name=>Deno.env.get(name));
 if(action==='multistream-settings'||action==='multistream-save')return multistream({...relayRequest,ownerId:await owner()});
 let id=String(b.id||'');if(!id&&['member-token','watchparty-token','viewer-token'].includes(action))id=(await latest())?.id||'';
 if(!/^[0-9a-f-]{36}$/i.test(id))return reply({error:'Owner must start this mode first'},404);
 const row=await checked(db.from('rock_broadcast_social_sessions').select('*').eq('id',id).eq('mode',mode).maybeSingle());
 if(!row||row.ended||Date.parse(row.expires_at)<=Date.now())return reply({error:'This call has ended or expired'},404);
 if(action==='engagement'){
  const operation=String(b.operation||'');
  if(!['read','like','comment','approve','hide','block'].includes(operation))return reply({error:'Invalid interaction'},400);
  const moderating=['approve','hide','block'].includes(operation);
  const ownerId=moderating||b.moderator===true?await owner():null;
  if(ownerId&&ownerId!==row.owner_id)return reply({error:'Owner access required'},403);
  const visitor=String(b.visitor||'');
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(visitor))return reply({error:'Invalid visitor ID'},400);
  if(moderating&&(!Number.isSafeInteger(b.event)||b.event<=0))return reply({error:'Invalid comment'},400);
  const result=await checked(db.rpc('rock_gameplay_interact',{
   p_session:id,p_action:operation,p_visitor:visitor,
   p_name:operation==='comment'?String(b.name||'').trim():null,
   p_message:operation==='comment'?String(b.message||'').trim():null,
   p_event:moderating?b.event:null,p_owner:ownerId
  }));
  return reply(result,result.error?400:200);
 }
 const callRoom=grant('owner',id).room,outRoom=grant('output',id).room;
 const activeMember=async(memberId:string)=>checked(db.from('rock_meeting_members').select('id,real_name,is_active').eq('id',memberId).eq('team_slug','rock-esports').eq('is_active',true).maybeSingle());
 const token=async(role:string,identity:string,name:string,metadata:Record<string,boolean>={})=>{const t=new AccessToken(mediaKey,mediaSecret,{identity,name,ttl:'60s',metadata:JSON.stringify({rock_social:true,role,session:id,...metadata})});t.addGrant(grant(role,id));const ticket=new AccessToken(mediaKey,mediaSecret,{identity,name,ttl:'6h',metadata:JSON.stringify({rock_social:true,role,session:id,...metadata,purpose:'heartbeat'})});ticket.addGrant({room:grant('owner',id).room,roomJoin:false,canPublish:false,canSubscribe:false});return {id,mode,token:await t.toJwt(),renew_token:await ticket.toJwt(),server_url:lk,identity,role,name,capacity};};
 if(action==='viewer-token'){
  if(!row.live)return reply({error:'Website broadcast has not started'},409);
  const p=await rooms.listParticipants(outRoom).catch(()=>[]);if(!p.some(x=>x.identity==='output'&&x.tracks.some(t=>t.type===1)))return reply({error:'Broadcaster is reconnecting'},409);
  return reply(await token('viewer','viewer-'+crypto.randomUUID(),'Viewer'));
 }
 if(action==='watchparty-token'){
  if(mode!=='watchparty')return reply({error:'Watch Party only'},404);
  if(!row.join_open)return reply({error:'Owner has closed new entries'},403);
  if(!row.watchparty_password_required)return reply({error:'Ask the owner to set a Watch Party password first'},409);
  const password=String(b.password||''),visitor=String(b.visitor||'');
  if(b.login!=='ROCK'||password.length<8||password.length>48||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(visitor))
   return reply({error:'Enter ID ROCK and the owner’s Watch Party password'},403);
  if(!await checked(db.rpc('rock_watchparty_password_attempt',{p_session:id,p_member:id})))return reply({error:'Too many sign-in attempts. Try again in a minute.'},429);
  if(await gameplayInviteHash(secret,id,password)!==row.invite_hash)return reply({error:'Incorrect Watch Party password'},403);
  const identity='member-'+visitor.toLowerCase();
  if(row.blocked.includes(identity))return reply({error:'Owner has removed this participant'},403);
  const present=await rooms.listParticipants(callRoom).catch(()=>[]);
  if(present.filter(p=>p.identity!=='owner').length>=20&&!present.some(p=>p.identity===identity))return reply({error:'Watch Party already has 20 members'},409);
  const display=String(b.display_name||'Member').replace(/[<>\u0000-\u001f]/g,'').slice(0,40);
  return reply(await token('member',identity,display,{password_join:true}));
 }
 if(action==='member-token'||action==='cohost-token'){
  if(!row.join_open)return reply({error:'Owner has closed new entries'},403);
  let member:any=null,deviceSession:any=null;
  if(mode==='watchparty'||action==='member-token'){
   if(mode!=='watchparty')return reply({error:'Gameplay uses a private co-host invitation'},403);
   try{const claims=await new TokenVerifier(key,secret).verify(String(b.member_token||'')),meta=JSON.parse(String(claims.metadata||'{}'));
    if(meta.rock_private_member!==true||claims.video?.roomJoin!==true||!String(claims.video?.room||'').startsWith('rock-private-')||!claims.sub)throw Error();
    if(meta.device_session_id&&!(await checked(db.rpc('rock_member_session_valid',{p_id:meta.device_session_id,p_member:claims.sub}))))throw Error();
    deviceSession=meta.device_session_id||null;member=await activeMember(String(claims.sub));if(!member)throw Error();
   }catch(_){return reply({error:'Sign in through the existing ROCK ESPORTS Meeting Room. Active membership is required.'},403);}
  }
  if(mode==='watchparty'&&row.watchparty_password_required){
   const password=String(b.password||'');
   if(b.login!=='ROCK'||password.length<8||password.length>48)return reply({error:'Enter ID ROCK and the owner’s Watch Party password'},403);
   if(!await checked(db.rpc('rock_watchparty_password_attempt',{p_session:id,p_member:member.id})))return reply({error:'Too many sign-in attempts. Try again in a minute.'},429);
   if(await gameplayInviteHash(secret,id,password)!==row.invite_hash)return reply({error:'Incorrect Watch Party password'},403);
  }
  if(action==='cohost-token'&&mode==='gameplay'&&b.login!=='ROCK')return reply({error:'Invalid co-host invitation'},403);
  if(action==='cohost-token'){
   const password=String(b.password||'');
   if(mode==='gameplay'){
    if(password.length<8||password.length>48)return reply({error:'Invalid co-host invitation'},403);
    if(!await checked(db.rpc('rock_gameplay_cohost_attempt',{p_session:id})))return reply({error:'Too many sign-in attempts. Try again in a minute.'},429);
    const valid=await gameplayInviteHash(secret,id,password)===row.invite_hash||
     (/^[0-9a-f]{48}$/.test(password)&&await digest(id+':'+password)===row.invite_hash);
    if(!valid)return reply({error:'Invalid co-host invitation'},403);
   }else if(!row.watchparty_password_required&&(!/^[0-9a-f]{48}$/.test(password)||await digest(id+':'+password)!==row.invite_hash)){
    return reply({error:'Invalid co-host invitation'},403);
   }
  }
  const identity=action==='cohost-token'?'cohost':'member-'+member.id;
  if(row.blocked.includes(identity))return reply({error:'Owner has removed this participant'},403);
  const present=await rooms.listParticipants(callRoom).catch(()=>[]);if(present.length>=capacity&&!present.some(p=>p.identity===identity))return reply({error:'Call capacity reached. Owner can increase server capacity.'},409);
  const display=String(b.display_name||member?.real_name?.split(' ')[0]||'CO-HOST').replace(/[<>\u0000-\u001f]/g,'').slice(0,40);
  const result=await token(action==='cohost-token'?'cohost':'member',identity,display);
  // Membership identity is signed separately from the display name and co-host room identity.
  if(member){const t=new AccessToken(mediaKey,mediaSecret,{identity,name:display,ttl:'60s',metadata:JSON.stringify({rock_social:true,role:result.role,session:id,member_id:member.id})});t.addGrant(grant(result.role,id));result.token=await t.toJwt();const ticket=new AccessToken(mediaKey,mediaSecret,{identity,name:display,ttl:'6h',metadata:JSON.stringify({rock_social:true,role:result.role,session:id,member_id:member.id,device_session_id:deviceSession,purpose:'heartbeat'})});ticket.addGrant({room:callRoom,roomJoin:false,canPublish:false,canSubscribe:false});result.renew_token=await ticket.toJwt();}
  return reply(result);
 }
 const relay=()=>roomRelay(rooms,egress,outRoom,async()=>{
  const result=await db.from('rock_broadcast_social_sessions').select('live,ended').eq('id',id).maybeSingle();
  if(result.error)throw Error('Database unavailable');
  return !!result.data?.live&&!result.data.ended;
 });
 if(action==='leave'){
  try{const c=await new TokenVerifier(mediaKey,mediaSecret).verify(String(b.call_token||'')),meta=JSON.parse(String(c.metadata||'{}'));if(meta.rock_social!==true||meta.purpose!=='heartbeat'||meta.session!==id||c.video?.roomJoin!==false||c.video?.room!==callRoom||!['member','cohost','owner'].includes(meta.role))return reply({error:'Call access required'},403);
   if(meta.role==='owner'){
    const leaveOwner=async()=>{
     const current=relayEnabled()?await checked(db.from('rock_broadcast_social_sessions').select('egress_id').eq('id',id).maybeSingle()):row;
     await checked(db.from('rock_broadcast_social_sessions').update({live:false}).eq('id',id));
     if(relayEnabled())await relay().stopAll(current?.egress_id);
     if(current?.egress_id)await egress.stopEgress(current.egress_id);
     if((await rooms.listRooms([outRoom])).length)await rooms.deleteRoom(outRoom);
     await checked(db.from('rock_broadcast_social_sessions').update({egress_id:null,egress_state:'idle'}).eq('id',id));
     await rooms.removeParticipant(callRoom,String(c.sub)).catch(()=>{});
     return reply({ok:true});
    };
    return relayEnabled()?await withMultistreamLease(db,id,leaveOwner,reply):await leaveOwner();
   }
   try{await rooms.removeParticipant(callRoom,String(c.sub));}catch(_){}return reply({ok:true});
  }catch(_){return reply({error:'Could not confirm call/output cleanup'},403);}
 }
 if(action==='heartbeat'){
  try{const c=await new TokenVerifier(mediaKey,mediaSecret).verify(String(b.call_token||'')),meta=JSON.parse(String(c.metadata||'{}'));
   if(meta.rock_social!==true||meta.purpose!=='heartbeat'||c.video?.roomJoin!==false||meta.session!==id||c.video?.room!==callRoom||!['member','cohost','owner'].includes(meta.role)||row.blocked.includes(String(c.sub)))throw Error();
   if(meta.role!=='owner'&&mode==='watchparty'&&meta.password_join!==true&&(!meta.member_id||!await activeMember(meta.member_id)))throw Error();
   if(meta.device_session_id&&!(await checked(db.rpc('rock_member_session_valid',{p_id:meta.device_session_id,p_member:meta.member_id}))))throw Error();await rooms.getParticipant(callRoom,String(c.sub));
   const renewed=new AccessToken(mediaKey,mediaSecret,{identity:String(c.sub),name:String(c.name||'Member'),ttl:'60s',metadata:String(c.metadata)});renewed.addGrant(grant(meta.role,id));return reply({token:await renewed.toJwt(),join_open:row.join_open});
  }catch(_){return reply({error:'Call membership expired or revoked; sign in again'},403);}
 }
 const ownerId=await owner();if(ownerId!==row.owner_id)return reply({error:'Owner access required'},403);
 if(action.startsWith('multistream-'))return multistream({...relayRequest,ownerId,id,legacyId:async()=>{
  const latest=await db.from('rock_broadcast_social_sessions').select('egress_id').eq('id',id).maybeSingle();
  if(latest.error)throw Error('Database unavailable');
  return latest.data?.egress_id||null;
 },...(relayEnabled()?relay():{})});
 const handleOwnerAction=async()=>{
 if(relayEnabled()&&['pause','stop','simulcast','stop-simulcast','live'].includes(action)){
  const latest=await db.from('rock_broadcast_social_sessions').select('live,ended,egress_id').eq('id',id).maybeSingle();
  if(latest.error)throw Error('Database unavailable');
  if(!latest.data||latest.data.ended)return reply({error:'Broadcast has ended'},404);
  Object.assign(row,latest.data);
 }


 if(action==='watchparty-comment-host'){
  if(mode!=='watchparty')return reply({error:'Watch Party only'},404);
  const identity=String(b.identity||'');
  if(identity){
   if(!/^member-[0-9a-f-]{36}$/i.test(identity))return reply({error:'Choose a joined Watch Party member'},400);
   const participants=await rooms.listParticipants(callRoom);
   if(!participants.some(p=>p.identity===identity))return reply({error:'That member is no longer connected'},409);
  }
  await rooms.updateRoomMetadata(callRoom,JSON.stringify({watchPartyCommentHost:identity}));
  return reply({ok:true});
 }
 if(action==='cohost-background'){
  if(mode!=='gameplay')return reply({error:'Gameplay only'},404);
  const background=b.background;
  if(!['','rock','cyan','violet','red','warm'].includes(background))return reply({error:'Invalid background'},400);
  await rooms.updateRoomMetadata(callRoom,JSON.stringify({rockCohostBackground:background}));
  return reply({ok:true});
 }
 if(action==='platform-status'){
  if(!row.egress_id)return reply({state:row.egress_state==='starting'?'starting':'idle',destinations:[]});
  try{
   const result=(await egress.listEgress(outRoom)).find(entry=>entry.egressId===row.egress_id);
   return reply(result?platformStatus(result):{state:'not_found',destinations:[]});
  }catch(_){return reply({error:'The relay status is temporarily unavailable.'},502);}
 }
 if(action==='owner-token'){if(!(await rooms.listRooms([callRoom])).length)await rooms.createRoom({name:callRoom,maxParticipants:capacity,emptyTimeout:300});return reply(await token('owner','owner','HOST'));}
 if(action==='output-token')return reply(await token('output','output','Broadcast'));
 if(action==='lock'){await checked(db.from('rock_broadcast_social_sessions').update({join_open:!b.closed}).eq('id',id));return reply({join_open:!b.closed});}
 if(action==='remove'||action==='mute'){
  const identity=String(b.identity||'');if(!/^(cohost|member-[0-9a-f-]{36})$/.test(identity))return reply({error:'Choose a co-host/member'},400);
  if(action==='remove'){await checked(db.from('rock_broadcast_social_sessions').update({blocked:[...new Set([...row.blocked,identity])]}).eq('id',id));await rooms.removeParticipant(callRoom,identity);}
  else {const p=await rooms.getParticipant(callRoom,identity);for(const t of p.tracks)if(t.type===0)await rooms.mutePublishedTrack(callRoom,identity,t.sid,true);}
  return reply({ok:true});
 }
 if(action==='live'){const p=await rooms.listParticipants(outRoom);if(!p.some(x=>x.identity==='output'&&x.tracks.some(t=>t.type===1)&&x.tracks.some(t=>t.type===0)))return reply({error:'Publish composed video/audio first'},409);await checked(db.from('rock_broadcast_social_sessions').update({live:true}).eq('id',id));return reply({live:true});}
 if(action==='pause'||action==='stop'||action==='stop-simulcast'){
  // Mark website output unavailable before stopping any transport.
  if(action!=='stop-simulcast')await checked(db.from('rock_broadcast_social_sessions').update({live:false,egress_state:'stopping',...(action==='stop'?{join_open:false}:{})}).eq('id',id));
  let failed=false;if(relayEnabled()&&action!=='stop-simulcast')try{await relay().stopAll(row.egress_id);}catch(_){failed=true;}
  if(row.egress_id)try{await egress.stopEgress(row.egress_id);}catch(_){try{const entry=(await egress.listEgress(outRoom)).find(item=>item.egressId===row.egress_id);failed=!entry||![3,4,5,6].includes(entry.status);}catch(_){failed=true;}}
  if(action!=='stop-simulcast')for(const name of action==='stop'?[callRoom,outRoom]:[outRoom])try{if((await rooms.listRooms([name])).length)await rooms.deleteRoom(name);}catch(_){failed=true;}
  if(failed)return reply({error:'Could not confirm every stream stopped. Retry Stop.'},502);
  await checked(db.from('rock_broadcast_social_sessions').update({egress_id:null,egress_state:'idle',...(action==='stop'?{ended:true}:{})}).eq('id',id));return reply({ok:true});
 }
 if(action==='simulcast'){
    if(relayEnabled()&&(await relay().list()).some((job:any)=>job.status<3&&job.egressId!==row.egress_id))
      return reply({error:'Stop ROCK multistream outputs before using the legacy platform controls.'},409);
  const selected=Array.isArray(b.platforms)?[...new Set<string>(b.platforms)]:[];if(!selected.length||selected.some(p=>!['youtube','tiktok'].includes(p)))return reply({error:'Select YouTube/TikTok'},400);
  if(relayEnabled()){
      const prefs=await db.from('rock_multistream_preferences').select('platforms').eq('owner_id',ownerId)
        .eq('mode',mode).maybeSingle();
      if(prefs.error)throw Error('Database unavailable');
      if(selected.some((platform:string)=>!prefs.data?.platforms.includes(platform)))
        return reply({error:'Enable and save these platforms in ROCK Multistream first.'},409);
    }
    const youtubeOnly=b.youtube_only===true&&selected.length===1&&selected[0]==='youtube'&&!!b.destinations?.youtube;
  if(!row.live&&!youtubeOnly)return reply({error:'Start website output first'},409);
  if(youtubeOnly){
   const participants=await rooms.listParticipants(outRoom);
   if(!participants.some(p=>p.identity==='output'&&p.tracks.some(t=>t.type===0)&&p.tracks.some(t=>t.type===1)))return reply({error:'Connect broadcast video and audio first'},409);
  }
  let savedYoutube='';
  if(mode==='gameplay'&&selected.includes('youtube')&&!b.destinations?.youtube){
   const saved=await checked(db.from('rock_gameplay_youtube_settings').select('encrypted').eq('owner_id',ownerId).maybeSingle());
   if(saved)try{savedYoutube=await openYoutubeSettings(secret,ownerId,saved.encrypted);}
   catch(_){return reply({error:'Save your YouTube settings again before starting.'},409);}
  }
  let urls:string[];
  try{urls=selected.map(p=>b.destinations?.[p]?streamDestination(p,b.destinations[p]):
   (p==='youtube'?savedYoutube||Deno.env.get('BROADCAST_YOUTUBE_RTMP_URL'):Deno.env.get('BROADCAST_TIKTOK_RTMP_URL'))||'');}
  catch(_){return reply({error:'Invalid private platform RTMP settings'},400);}
  if(urls.some(u=>!/^rtmps?:\/\//.test(u)))return reply({error:'Enter platform RTMP server/key; a channel link is not a streaming destination'},503);
  const claim=await checked(db.from('rock_broadcast_social_sessions').update({egress_state:'starting'}).eq('id',id).eq('egress_state','idle').select('id').maybeSingle());if(!claim)return reply({error:'Platform output is already starting/running'},409);
  try{const result=await egress.startRoomCompositeEgress(outRoom,new StreamOutput({protocol:StreamProtocol.RTMP,urls}),{layout:'speaker'});
   let update=db.from('rock_broadcast_social_sessions').update({egress_id:result.egressId,egress_state:'running'}).eq('id',id).eq('ended',false).eq('egress_state','starting');
   if(!youtubeOnly)update=update.eq('live',true);
   const saved=await update.select('id').maybeSingle();
   if(saved.error||!saved.data){await egress.stopEgress(result.egressId).catch(()=>{});throw Error();}
   return reply({started:true,platforms:selected});
  }
  catch(_){await db.from('rock_broadcast_social_sessions').update({egress_state:'idle'}).eq('id',id).eq('egress_state','starting');return reply({error:'Platform streaming failed; check permissions and egress availability'},502);}
 }
 return reply({error:'Unknown action'},400);
 };
 if(relayEnabled()&&['pause','stop','simulcast','stop-simulcast','live'].includes(action))
   return await withMultistreamLease(db,id,handleOwnerAction,reply);
 return await handleOwnerAction();
 }catch(e){return reply({error:e instanceof Error&&e.message==='OWNER'?'Owner access required':'Broadcast call service unavailable'},e instanceof Error&&e.message==='OWNER'?403:500);}
});
