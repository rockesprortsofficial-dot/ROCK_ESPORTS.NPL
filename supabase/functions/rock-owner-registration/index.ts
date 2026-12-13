import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from 'npm:@supabase/supabase-js@2.95.0';
import webpush from 'npm:web-push@3.6.7';
import {createECDH} from 'node:crypto';
import {Buffer} from 'node:buffer';
function pushConfig(){let stage="private-key-format";
const clean=(value:string)=>{let s=value.trim();try{const parsed=JSON.parse(s);if(typeof parsed==='string')s=parsed;else if(parsed&&typeof parsed.privateKey==='string')s=parsed.privateKey;}catch(_){}return s.replace(/^[\s"']+|[\s"',]+$/g,'');};
try{const raw=clean(Deno.env.get('VAPID_PRIVATE_KEY')||'');if(!/^[A-Za-z0-9_-]{43}=?$/.test(raw))throw Error('Invalid signing key');stage='private-key-bytes';const bytes=Buffer.from(raw,'base64url');if(bytes.length!==32)throw Error('Invalid signing key');stage='public-key-derivation';const ec=createECDH('prime256v1');ec.setPrivateKey(bytes);let subject=clean(Deno.env.get('VAPID_SUBJECT')||'');try{if(!['mailto:','https:'].includes(new URL(subject).protocol))throw Error();}catch(_){subject='mailto:rockesprorts.official@gmail.com';}return {publicKey:ec.getPublicKey().toString('base64url'),privateKey:bytes.toString('base64url'),subject,configured:true};}catch(_){return {publicKey:'',privateKey:'',subject:'',configured:false,configuration_error:stage};}
}

const cors={'Access-Control-Allow-Origin':'https://rockesprortsofficial-dot.github.io','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
const ownerEmail='rockesprorts.official@gmail.com';
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
const uuid=(s:unknown)=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(v=>v.toString(16).padStart(2,'0')).join('');
function pushEndpoint(value:unknown){try{const u=new URL(String(value));return u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&u.href.length<=4096&&(u.hostname==='fcm.googleapis.com'||u.hostname==='android.googleapis.com'||u.hostname==='updates.push.services.mozilla.com'||u.hostname.endsWith('.push.services.mozilla.com')||u.hostname==='web.push.apple.com'||u.hostname.endsWith('.push.apple.com')||u.hostname.endsWith('.notify.windows.com'));}catch(_){return false;}}
function pushKeys(sub:any){try{const decode=(s:string)=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));if(!/^[\w-]+={0,2}$/.test(sub?.keys?.p256dh||'')||!/^[\w-]+={0,2}$/.test(sub?.keys?.auth||''))return false;const p=decode(sub.keys.p256dh),a=decode(sub.keys.auth);return p.length===65&&p[0]===4&&a.length===16;}catch(_){return false;}}

const allowedTypes=new Set(['TDM','CLASSIC','WOW']);
const shortName=(value:unknown)=>String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,60).replace(/[\uD800-\uDBFF]$/,'')||'—';
function equal(a:string,b:string){if(a.length!==b.length)return false;let different=0;for(let i=0;i<a.length;i++)different|=a.charCodeAt(i)^b.charCodeAt(i);return different===0;}
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return json({error:'POST only'},405);
 try{
  const raw=await req.text();
  if(raw.length>8192)return json({error:'Request too large'},413);
  const b=JSON.parse(raw),action=b?.action;
  const url=Deno.env.get('SUPABASE_URL')||'',service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
  if(!url||!service)return json({error:'Service unavailable'},503);
  const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const checked=async(q:any)=>{const r=await q;if(r.error)throw r.error;return r.data;};
  if(action==='dispatch'){
   const secret=Deno.env.get('ROCK_CONNECT_PUSH_SECRET')||'';
   const supplied=req.headers.get('x-rock-registration-secret')||'';
   if(!secret||!equal(supplied,await hash('rock-owner-registration-v1:'+secret)))return json({error:'Forbidden'},403);
   if(!uuid(b.id))return json({error:'Invalid registration'},400);
   const row=await checked(db.from('rock_esports_registrations').select('id,tournament_type,created_at,trashed_at,real_full_name,team_name,pubg_player_name').eq('id',b.id).maybeSingle());
   const type=String(row?.tournament_type||'').trim().toUpperCase();
   if(!row||row.trashed_at||!allowedTypes.has(type)||!Number.isFinite(Date.parse(row.created_at))||Date.now()-Date.parse(row.created_at)>3600000)return json({sent:0});
   const configuration=pushConfig();if(!configuration.configured)return json({error:'Push unavailable'},503);
   const links=await checked(db.from('rock_owner_registration_devices').select('owner_id,device_id,rock_app_devices(endpoint,p256dh,auth)').limit(50));
   const verified=new Map<string,boolean>();let sent=0,failed=0;
   webpush.setVapidDetails(configuration.subject,configuration.publicKey,configuration.privateKey);
   const payload=JSON.stringify({title:'ROCK ESPORTS · New '+type+' registration',body:'Real Name: '+shortName(row.real_full_name)+'\nTeam: '+shortName(row.team_name)+'\nPUBG: '+shortName(row.pubg_player_name),data:{audience:'owner-registration',section:'registration',registration_id:row.id}});
   for(const link of links||[]){
    if(!verified.has(link.owner_id)){const {data,error}=await db.auth.admin.getUserById(link.owner_id);verified.set(link.owner_id,!error&&data.user?.email?.toLowerCase()===ownerEmail&&!!data.user.email_confirmed_at);}
    if(!verified.get(link.owner_id))continue;
    const d=link.rock_app_devices;
    if(!d||!pushEndpoint(d.endpoint)||!pushKeys({keys:{p256dh:d.p256dh,auth:d.auth}})){failed++;continue;}
    try{await webpush.sendNotification({endpoint:d.endpoint,keys:{p256dh:d.p256dh,auth:d.auth}},payload,{TTL:3600,urgency:'high',timeout:8000});sent++;}
    catch(error:any){failed++;if([404,410].includes(error?.statusCode))await checked(db.from('rock_owner_registration_devices').delete().eq('device_id',link.device_id).eq('owner_id',link.owner_id));}
   }
   return json({sent,failed});
  }
  if(!['link','unlink','status','test'].includes(action))return json({error:'Unknown action'},400);
  const jwt=req.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if(!jwt)return json({error:'Owner login required'},401);
  const {data:auth,error}=await db.auth.getUser(jwt);
  if(error||auth.user?.email?.toLowerCase()!==ownerEmail||!auth.user.email_confirmed_at)return json({error:'Verified ROCK Owner only'},403);
  if(!pushEndpoint(b.endpoint)||typeof b.device_token!=='string'||!/^[0-9a-f]{64}$/.test(b.device_token))return json({error:'Invalid device'},400);
  const device=await checked(db.from('rock_app_devices').select('id,endpoint,p256dh,auth,manage_hash').eq('endpoint',b.endpoint).eq('manage_hash',await hash(b.device_token)).maybeSingle());
  if(!device)return json({error:'Enable notifications on this device first'},404);
  if(action==='link'){
   if(!pushConfig().configured||!Deno.env.get('ROCK_CONNECT_PUSH_SECRET'))return json({error:'Notification setup unavailable'},503);
   const existing=await checked(db.from('rock_owner_registration_devices').select('device_id').eq('owner_id',auth.user.id).eq('device_id',device.id).maybeSingle());
   if(!existing){const count=await db.from('rock_owner_registration_devices').select('device_id',{count:'exact',head:true}).eq('owner_id',auth.user.id);if(count.error||Number(count.count)>=20)return json({error:'Disable an older owner device before adding another'},409);}
   await checked(db.from('rock_owner_registration_devices').upsert({device_id:device.id,owner_id:auth.user.id},{onConflict:'device_id'}));
   return json({linked:true});
  }
  if(action==='unlink'){await checked(db.from('rock_owner_registration_devices').delete().eq('device_id',device.id).eq('owner_id',auth.user.id));return json({linked:false});}
  const linked=await checked(db.from('rock_owner_registration_devices').select('device_id').eq('device_id',device.id).eq('owner_id',auth.user.id).maybeSingle());
  if(action==='status')return json({linked:!!linked});
  if(!linked)return json({error:'Enable owner alerts first'},409);
  const configuration=pushConfig();if(!configuration.configured)return json({error:'Push unavailable'},503);
  webpush.setVapidDetails(configuration.subject,configuration.publicKey,configuration.privateKey);
  await webpush.sendNotification({endpoint:device.endpoint,keys:{p256dh:device.p256dh,auth:device.auth}},JSON.stringify({title:'ROCK ESPORTS · Owner alert test',body:'यो परीक्षण मात्र हो। नयाँ दर्ता भएको छैन।',data:{audience:'owner-registration',section:'registration',registration_id:crypto.randomUUID()}}),{TTL:300,urgency:'high',timeout:8000});
  return json({linked:true,sent:true});
 }catch(_){return json({error:'Owner registration notification request failed'},500);}
});
