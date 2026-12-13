import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from 'npm:@supabase/supabase-js@2.95.0';
const OWNER='rockesprorts.official@gmail.com',ROOT='/rock-result-archive',MODES=['tdm','classic','wow'];
const cors={'Access-Control-Allow-Origin':'https://rockesprortsofficial-dot.github.io','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Content-Type':'application/json'};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const uuid=(s:unknown)=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);
const text=(v:unknown,n=120)=>String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,n);
const hash=async(v:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)))).map(x=>x.toString(16).padStart(2,'0')).join('');
const env=(k:string)=>Deno.env.get(k)||'';
const checked=async(q:any)=>{const x=await q;if(x.error)throw Error('Database request failed');return x.data;};
function config(){const key=env('ROCK_IMAGEKIT_PRIVATE_KEY'),endpoint=env('ROCK_IMAGEKIT_URL_ENDPOINT').replace(/\/$/,'');if(!key||!/^https:\/\/ik\.imagekit\.io\/[A-Za-z0-9_-]+(?:\/[^?#]*)?$/.test(endpoint))throw Error('ImageKit archive setup unavailable');return {key,endpoint};}
function ownedUrl(url:string){try{const c=config(),base=new URL(c.endpoint+'/'),u=new URL(url);return u.origin===base.origin&&u.pathname.startsWith(base.pathname)&&!u.username&&!u.password&&!u.search&&!u.hash;}catch{return false;}}
async function api(path:string,method='GET'){const {key}=config();const r=await fetch('https://api.imagekit.io/v1/'+path,{method,headers:{Authorization:'Basic '+btoa(key+':')},redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('ImageKit archive request failed');return method==='DELETE'?null:await r.json();}
async function files(folder:string,limit=100,skip=0,name?:string){const q=new URLSearchParams({path:folder,limit:String(limit),skip:String(skip),sort:'DESC_CREATED',type:'file'});if(name)q.set('name',name);const data=await api('files?'+q);if(!Array.isArray(data))throw Error('Invalid ImageKit archive list');return data.filter((f:any)=>typeof f.filePath==='string'&&f.filePath.startsWith(folder+'/')&&f.filePath.slice(folder.length+1).indexOf('/')<0);}
async function find(folder:string,name:string){const exact=(f:any)=>f.filePath===folder+'/'+name;return (await files(folder,100,0,name)).find(exact)||(await files(folder,100)).find(exact)||null;}
async function waitFind(folder:string,name:string){for(let attempt=0;attempt<15;attempt++){const item=await find(folder,name);if(item)return item;await new Promise(r=>setTimeout(r,1000));}return null;}
function fileUrl(asset:any){const p=asset?.filePath;if(typeof p!=='string'||!/^\/rock-result-archive\/[a-z0-9_./-]+$/i.test(p)||p.includes('..'))throw Error('Invalid archived file location');return config().endpoint+p;}
async function upload(folder:string,name:string,blob:Blob,overwrite=false){const {key}=config(),body=new FormData();body.set('file',blob,name);body.set('fileName',name);body.set('folder',folder);body.set('useUniqueFileName','false');body.set('overwriteFile',String(overwrite));body.set('isPrivateFile','false');const r=await fetch('https://upload.imagekit.io/api/v1/files/upload',{method:'POST',headers:{Authorization:'Basic '+btoa(key+':')},body,redirect:'error',signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('ImageKit archive upload failed');const item=await r.json();if(item.filePath!==folder+'/'+name||!item.fileId)throw Error('Unexpected ImageKit upload location');fileUrl(item);return item;}
async function readRecord(asset:any){const u=new URL(fileUrl(asset));u.searchParams.set('v',String(asset.updatedAt||asset.versionInfo?.id||asset.createdAt||asset.fileId)+'-'+Date.now());const r=await fetch(u,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error('Result file unavailable');const raw=await r.text();if(raw.length>32000)throw Error('Invalid archived result');return JSON.parse(raw);}
function dataImage(value:unknown){if(typeof value!=='string'||value.length>500000)return null;const m=value.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);if(!m)return null;const bytes=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0));if(!bytes.length||bytes.length>380000)return null;const jpg=bytes[0]===255&&bytes[1]===216,png=bytes[0]===137&&bytes[1]===80,webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';if((m[1]==='jpeg'&&!jpg)||(m[1]==='png'&&!png)||(m[1]==='webp'&&!webp))return null;return {mime:'image/'+m[1],ext:m[1]==='jpeg'?'jpg':m[1],bytes};}
async function archiveImage(value:unknown,mediaFolder=ROOT+'/media'){
 if(!value)return '';
 if(typeof value==='string'&&ownedUrl(value)){
   if(value.includes(mediaFolder+'/')||value.includes('/rock-site/'))return value;
   throw Error('Use a permanent public ImageKit result image or upload an image.');
 }
 const image=dataImage(value);if(!image)throw Error('Result image is not supported or exceeds the size limit.');
 const digest=await hash(String(value)),name=digest+'.'+image.ext,folder=mediaFolder;let item=await find(folder,name);
 if(!item){try{item=await upload(folder,name,new Blob([image.bytes],{type:image.mime}));}catch(error){item=await waitFind(folder,name);if(!item)throw error;}}
 return fileUrl(item);
}
function completedTdm(row:any){
 const s=row?.state,n=s?.participants?.length,g=s?.bracket;if(![8,16,24,32].includes(n)||!Array.isArray(g)||!g.length||!s.results||!g.every((m:any)=>s.results[m.id]))throw Error('Finish all TDM matches first.');
 const byId=new Map(g.map((m:any)=>[m.id,m]));
 function resolve(ref:any,depth=0):number|null {
  if(depth>60||!ref)return null;
  if(Number.isInteger(ref.slot))return ref.slot>=0&&ref.slot<n&&s.revealed>ref.slot?ref.slot:null;
  const m:any=byId.get(ref.match),r=s.results[ref.match];if(!m||!r)return null;
  const a=resolve(m.a,depth+1),b=resolve(m.b,depth+1);if(a===null||b===null||a===b||![a,b].includes(r.winner))return null;
  return ref.out==='lose'?(r.winner===a?b:a):r.winner;
 }
 const ranks=[resolve({match:'GF',out:'win'}),resolve({match:'GF',out:'lose'}),resolve({match:'TP',out:'win'}),resolve({match:'FP',out:'win'})];
 if(ranks.some(v=>v===null)||new Set(ranks).size!==4)throw Error('Final TOP 4 is not complete.');
 return {id:row.id,mode:'tdm',source:'tdm-auto',tournament_name:text(s.title)||'ROCK ESPORTS TDM',tournament_date:String(s.results.GF.at||s.createdAt||row.updated_at).slice(0,10),tournament_format:'1V1 TDM',participant_count:n,maps:'',winners:ranks.map((p:any,i)=>{const player=s.participants[p];return {name:text(player.name),photo:player.photo||'',logo:player.logo||'',group:'GROUP '+String.fromCharCode(65+Math.floor(p/(n===8?2:4))),prize:text(s.prizes?.[i],80)};}),mvp:null};
}
async function normalizeEntry(entry:any,image:(value:unknown)=>Promise<string>){if(!entry||!text(entry.name))throw Error('Enter all four winner names.');const [photo,logo]=await Promise.all([image(entry.photo),image(entry.logo)]);return {name:text(entry.name),group:text(entry.group,40),prize:text(entry.prize,80),photo,logo};}
async function makeRecord(body:any,source:string,mediaFolder=ROOT+'/media'){if(!uuid(body.id)||!MODES.includes(body.mode)||!text(body.tournament_name)||!/^\d{4}-\d{2}-\d{2}$/.test(body.tournament_date||'')||!Array.isArray(body.winners)||body.winners.length!==4||body.winners.some((w:any)=>!text(w?.name)))throw Error('Tournament title, date and four winner names are required.');const tasks=new Map<unknown,Promise<string>>();const image=(value:unknown)=>{if(!tasks.has(value))tasks.set(value,archiveImage(value,mediaFolder));return tasks.get(value)!;};const winners=await Promise.all(body.winners.map((entry:any)=>normalizeEntry(entry,image))),mvp=body.mvp?await normalizeEntry(body.mvp,image):null;return {id:body.id,stage:'results',mode:body.mode,source,tournament_name:text(body.tournament_name),tournament_date:body.tournament_date,tournament_format:text(body.tournament_format,40),participant_count:Number.isInteger(body.participant_count)&&body.participant_count>0&&body.participant_count<=9999?body.participant_count:null,maps:text(body.maps,100),winners,mvp,updated_at:new Date().toISOString()};}
const folder=(mode:string)=>ROOT+'/records/'+mode;
async function saveRecord(record:any,overwrite:boolean,f=folder(record.mode)){const name=record.id+'.json';try{const saved=await upload(f,name,new Blob([JSON.stringify(record)],{type:'application/json'}),overwrite);const read=await readRecord(saved);if(read.id!==record.id||read.updated_at!==record.updated_at||!!read.deleted!==!!record.deleted)throw Error('Archive verification failed');if(!await waitFind(f,name))throw Error('Result stored; waiting for ImageKit listing. Retry before deleting the tournament.');return read;}catch(e){if(!overwrite){const existing=await waitFind(f,name);if(existing){const verified=await readRecord(existing);if(verified.id===record.id&&verified.mode===record.mode)return verified;}}throw e;}}
async function markTdm(db:any,id:string,status:string){await checked(db.from('rock_tdm_tournaments').update({result_archive_status:status}).eq('id',id));}
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});if(req.method!=='POST')return json({error:'POST only'},405);
 try{
  const raw=await req.text();if(raw.length>4500000)return json({error:'Request too large'},413);const b=JSON.parse(raw),action=b?.action;
  const db=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});
  if(action==='list'){
   if(!MODES.includes(b.mode)||!Number.isInteger(b.page)||b.page<0||b.page>10000)return json({error:'Invalid result page'},400);
   const assets=await files(folder(b.mode),5,b.page*4),records=await Promise.all(assets.slice(0,4).filter((a:any)=>/^[0-9a-f-]{36}\.json$/i.test(a.name)).map(readRecord));
   return json({results:records.filter((r:any)=>!r.deleted&&r.mode===b.mode&&uuid(r.id)),has_more:assets.length>4});
  }
  const special=action==='auto-archive'||action==='probe';
  if(special){const secret=env('ROCK_CONNECT_PUSH_SECRET');if(!secret||req.headers.get('x-rock-result-secret')!==await hash('rock-result-archive-v1:'+secret))return json({error:'Forbidden'},403);}
  else{const jwt=req.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];if(!jwt)return json({error:'Owner login required'},401);const {data,error}=await db.auth.getUser(jwt);if(error||data.user?.email?.toLowerCase()!==OWNER||!data.user.email_confirmed_at)return json({error:'Verified Owner only'},403);}
  if(action==='probe'){
   const name=crypto.randomUUID()+'.json',dir=ROOT+'/probe';let item;
   for(const orphan of await files(dir,100)){if(/^[0-9a-f-]{36}\.json$/i.test(orphan.name)){try{const record=await readRecord(orphan);if(record.test===true&&record.id===orphan.name)await api('files/'+encodeURIComponent(orphan.fileId),'DELETE');}catch{/* leave unverified files alone */}}}
   try{item=await upload(dir,name,new Blob([JSON.stringify({id:name,test:true})],{type:'application/json'}));let listed;for(let attempt=0;attempt<5&&!listed;attempt++){await new Promise(r=>setTimeout(r,1000));listed=await find(dir,name);}if(!listed||listed.fileId!==item.fileId)throw Error('Archive list probe failed');const result=await readRecord(listed);if(!result.test||result.id!==name)throw Error('Result archive probe failed');return json({ok:true});}finally{if(item?.fileId)await api('files/'+encodeURIComponent(item.fileId),'DELETE');}
  }
  if(action==='auto-archive'||action==='archive-tdm'){
   if(!uuid(b.id))return json({error:'Invalid TDM ID'},400);
   const row=await checked(db.from('rock_tdm_tournaments').select('id,state,updated_at,result_archive_status').eq('id',b.id).maybeSingle());
   if(!row)return json({error:'Tournament not found'},404);
   const existing=await find(folder('tdm'),b.id+'.json');
   if(existing){const record=await readRecord(existing);await markTdm(db,b.id,record.deleted?'removed':'saved');return json({saved:true,removed:!!record.deleted});}
   if(row.result_archive_status==='removed')return json({saved:true,removed:true});
   const record=await makeRecord(completedTdm(row),'tdm-auto');const stored=await saveRecord(record,false);await markTdm(db,b.id,stored.deleted?'removed':'saved');return json({saved:true,removed:!!stored.deleted});
  }
  if(action==='publish'){
   if(!uuid(b.result?.id)||!MODES.includes(b.result?.mode))return json({error:'Invalid result'},400);
   const existing=await find(folder(b.result.mode),b.result.id+'.json');let prior=existing?await readRecord(existing):null;if(prior?.deleted)return json({error:'This result was deleted. Create a new result instead.'},409);
   if(prior&&b.expected_updated_at!==prior.updated_at)return json({error:'Result changed. Reopen it before saving.'},409);
   const record=await makeRecord(b.result,prior?.source||'manual');return json({result:await saveRecord(record,!!existing)});
  }
  if(action==='delete'){
   if(!uuid(b.id)||!MODES.includes(b.mode))return json({error:'Invalid result'},400);
   const existing=await find(folder(b.mode),b.id+'.json');if(!existing)return json({error:'Result not found'},404);
   const prior=await readRecord(existing);if(!prior.deleted){await saveRecord({id:b.id,mode:b.mode,source:prior.source,deleted:true,updated_at:new Date().toISOString()},true);}
   if(prior.source==='tdm-auto')await markTdm(db,b.id,'removed');return json({deleted:true});
  }
  return json({error:'Invalid action'},400);
 }catch(error:any){return json({error:typeof error?.message==='string'&&error.message.length<160?error.message:'Result archive unavailable'},500);}
});