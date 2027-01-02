import {blank,rosterRows,syncRoster,change,today} from './ledger.mjs';
const MAX_STATE=1_750_000, MAX_RECEIPT=1_000_000;
const site='https://rockesprortsofficial-dot.github.io';
const response=(req,value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...(req.headers.get('Origin')===site?{'Access-Control-Allow-Origin':site,'Vary':'Origin'}:{})}});
function binary(req,bytes,mime){return new Response(bytes,{headers:{'Content-Type':mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Referrer-Policy':'no-referrer','Access-Control-Allow-Origin':site,'Vary':'Origin'}})}
const statusError=(msg,status)=>Object.assign(Error(msg),{status});
async function read(db){
 const row=await db.prepare('SELECT rev,payload FROM finance_state WHERE id=1').first();
 return row?{rev:row.rev,state:JSON.parse(row.payload)}:{rev:0,state:blank()};
}
async function save(db,rev,state,publishing=false){
 const raw=JSON.stringify(state);if(new TextEncoder().encode(raw).length>MAX_STATE)throw statusError('Finance storage limit; Owner must archive safely before continuing',507);
 if(publishing&&rev>0){
  const archive=db.prepare('INSERT INTO finance_publications(rev,published_at,payload) SELECT ?,?,? FROM finance_state WHERE id=1 AND rev=?').bind(rev+1,state.published.publishedAt,JSON.stringify(state.published),rev);
  const write=db.prepare('UPDATE finance_state SET rev=rev+1,payload=? WHERE id=1 AND rev=?').bind(raw,rev);
  const results=await db.batch([archive,write]);return results[1].meta.changes===1;
 }
 const r=rev===0?await db.prepare('INSERT OR IGNORE INTO finance_state (id,rev,payload) VALUES (1,1,?)').bind(raw).run():await db.prepare('UPDATE finance_state SET rev=rev+1,payload=? WHERE id=1 AND rev=?').bind(raw,rev).run();
 return r.meta.changes===1;
}
export async function syncPublishedRoster(env,record){
 if(!env.FINANCE||!record?.record)return;
 const rows=rosterRows(record.record);
 for(let attempt=0;attempt<4;attempt++){
  const {rev,state}=await read(env.FINANCE);
  if(state.seenRevisions.includes(record.revision))return;
  // Previously seen revisions must never undo a later roster. If an event was missed, the current published record repairs the roster when finance is opened.
  if(state.rosterRevision&&record.previousRevision!==state.rosterRevision){
   // A newer official publish can repair a missed event. An older KV read cannot undo it.
   if(!record.publishedAt||(state.rosterPublishedAt&&record.publishedAt<=state.rosterPublishedAt))return;
  }
  const publishDate=record.publishedAt?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kathmandu',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(record.publishedAt)):today();
  if(!syncRoster(state,rows,record.revision,publishDate))return;
  state.rosterPublishedAt=record.publishedAt||null;
  if(await save(env.FINANCE,rev,state))return;
 }
 throw statusError('Membership changed concurrently; retry',409);
}
async function synced(env,recordState){
 const record=await recordState(env);
 if(!record?.record)throw statusError('Official ROCK ESPORTS FORM is not published',409);
 await syncPublishedRoster(env,record);
 return read(env.FINANCE);
}
const hex=bytes=>Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
const hash=async value=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0}
async function proof(env,fields){
 const pepper=env.FINANCE_LOGIN_PEPPER;
 if(typeof pepper!=='string'||pepper.length<32)throw statusError('Owner must configure Finance login securely',503);
 const enc=new TextEncoder(),h=await crypto.subtle.importKey('raw',enc.encode(pepper),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',h,enc.encode(JSON.stringify(fields))));
}
function credentials(a){
 if(!a||typeof a.name!=='string'||!a.name.trim()||a.name.length>125||typeof a.code!=='string'||!/^\d{4}$/.test(a.code)||typeof a.password!=='string'||!a.password||a.password.length>256)throw statusError('Check Meeting Room name, four-digit ID and password',400);
 return [a.name.trim().normalize('NFC'),a.code,a.password];
}
async function loginAttempt(env,bucket,max){
 const now=Date.now(),until=now+20*60*1000;
 const row=await env.FINANCE.prepare('INSERT INTO finance_login_attempts(bucket,tries,until_ms) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET tries=CASE WHEN until_ms<=? THEN 1 ELSE tries+1 END,until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END RETURNING tries').bind(bucket,until,now,now).first();
 if(!row||row.tries>max)throw statusError('Too many attempts. Try again after 20 minutes.',429);
}
async function treasurerToken(req,env){
 const offered=req.headers.get('Authorization')||'';
 if(!/^Bearer f_[a-f0-9]{64}$/.test(offered))return false;
 const h=await hash(offered.slice(7)),row=await env.FINANCE.prepare('SELECT expires_at FROM finance_sessions WHERE token_hash=?').bind(h).first();
 return Boolean(row&&row.expires_at>Date.now());
}
async function treasurerLogin(req,env){
 const fields=credentials(JSON.parse(new TextDecoder().decode(await limitedBody(req,4096))));
 const configured=await env.FINANCE.prepare('SELECT proof FROM finance_treasurer_auth WHERE id=1').first();
 if(!configured)throw statusError('Owner must connect the existing Treasurer login first.',503);
 // Cloudflare sets CF-Connecting-IP; hash IP before storing a short-lived attempt bucket.
 const bucket=await hash('finance-login:'+String(req.headers.get('CF-Connecting-IP')||'unknown'));
 await loginAttempt(env,bucket,5);await loginAttempt(env,'global-finance-login',20);
 const entered=await proof(env,fields);
 if(!equal(entered,configured.proof))throw statusError('Meeting Room sign-in was not accepted. Check your login details.',401);
 await env.FINANCE.prepare('DELETE FROM finance_login_attempts WHERE bucket=?').bind(bucket).run();
 await env.FINANCE.prepare('DELETE FROM finance_sessions WHERE expires_at<=?').bind(Date.now()).run();
 const token='f_'+hex(crypto.getRandomValues(new Uint8Array(32))),expiresAt=Date.now()+4*60*60*1000;
 await env.FINANCE.prepare('INSERT INTO finance_sessions(token_hash,expires_at) VALUES (?,?)').bind(await hash(token),expiresAt).run();
 return response(req,{token,expiresAt});
}
async function setupTreasurer(req,env){
 const fields=credentials(JSON.parse(new TextDecoder().decode(await limitedBody(req,4096))));
 const digest=await proof(env,fields);
 await env.FINANCE.batch([
  env.FINANCE.prepare('INSERT INTO finance_treasurer_auth(id,proof,updated_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET proof=excluded.proof,updated_at=excluded.updated_at').bind(digest,new Date().toISOString()),
  env.FINANCE.prepare('DELETE FROM finance_sessions'),
  env.FINANCE.prepare('DELETE FROM finance_login_attempts')
 ]);
 return response(req,{ok:true});
}
// Existing private LEVY VIEW service receives the official Jotform webhook
// and stores submissions in its own D1. Do not create another form or request
// Jotform/Supabase credentials here. This secret is server-to-server only.
const LEVY_RELAY='https://rock-esports-levy-access.royalbull19.chatgpt.site';
async function relay(env,path){
 if(!/^[0-9a-f]{64}$/.test(env.FINANCE_RELAY_KEY||''))throw statusError('Existing LEVY VIEW bridge not configured yet',503);
 const r=await fetch(LEVY_RELAY+'/api/finance/levy'+path,{headers:{Authorization:'Bearer '+env.FINANCE_RELAY_KEY,Accept:'application/json'},redirect:'error',cf:{cacheEverything:false,cacheTtlByStatus:{'100-599':-1}}});
 if(!r.ok)throw statusError('Existing LEVY VIEW service unavailable ('+r.status+')',502);
 return await r.json();
}
function amountPaisa(raw){const n=String(raw).replace(/,/g,'').trim();if(!/^\d+(\.\d{1,2})?$/.test(n))return null;const p=Math.round(Number(n)*100);return Number.isSafeInteger(p)?p:null}
const rowId=/^\d{6,30}$/;
function relayRow(row){
 if(!rowId.test(String(row.id))||!row.values)return null;
 const value=key=>String(row.values[key]?.text||'');
 const receipts=row.values['10']?.files;
 // The existing service deliberately strips original Jotform receipt URLs.
 return {id:String(row.id),name:value('2'),amount:amountPaisa(value('6')),month:value('4'),date:value('7'),receivedAt:String(row.submittedAt||''),receiptCount:Array.isArray(receipts)?receipts.length:0,reference:value('9')};
}
function b64(bytes){let out='';for(let i=0;i<bytes.length;i+=8192)out+=String.fromCharCode(...bytes.slice(i,i+8192));return btoa(out)}
function decode64(value){return Uint8Array.from(atob(value),x=>x.charCodeAt(0))}
function detectMime(bytes){if(bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71)return 'image/png';if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';if(String.fromCharCode(...bytes.slice(0,4))==='%PDF')return 'application/pdf';if(String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'image/webp';return null}
async function limitedBody(req,max){
 if(Number(req.headers.get('Content-Length')||0)>max)throw statusError('File or request too large',413);
 const reader=req.body?.getReader();if(!reader)throw statusError('Missing body',400);
 let n=0;const chunks=[];
 while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>max){await reader.cancel();throw statusError('File or request too large',413)}chunks.push(value)}
 const bytes=new Uint8Array(n);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}return bytes;
}
export async function financeRoute(req,env,deps){
 const url=new URL(req.url),p=url.pathname;
 if(!p.startsWith('/api/finance/'))return null;
 try{
  const origin=req.headers.get('Origin');if(origin&&origin!==site)return response(req,{error:'Origin not allowed'},403);
  if(!env.FINANCE)return response(req,{error:'Finance is not configured'},503);
  if(p==='/api/finance/access'||p==='/api/finance/member'){
   if(req.method!=='GET')return response(req,{error:'Method not allowed'},405);
   if(!await deps.approvedDevice(req,env))return response(req,{error:'This device is not approved'},401);
   if(env.FINANCE_READY!=='1')return response(req,{error:'Financial reports are not live yet'},503);
   if(p.endsWith('/access'))return response(req,{approved:true});
   const {state}=await read(env.FINANCE);return response(req,{report:state.published});
  }
  if(p==='/api/finance/login'&&req.method==='POST')return await treasurerLogin(req,env);
  const actor=await deps.owner(req,env)?'owner':await treasurerToken(req,env)?'treasurer':null;
  if(!actor)return response(req,{error:'Owner or Treasurer authorization required'},401);
  if(p==='/api/finance/treasurer-setup'&&req.method==='POST'){
   if(actor!=='owner')return response(req,{error:'Owner only'},403);
   return await setupTreasurer(req,env);
  }
  if(p==='/api/finance/logout'&&req.method==='POST'){
   if(actor==='treasurer')await env.FINANCE.prepare('DELETE FROM finance_sessions WHERE token_hash=?').bind(await hash(req.headers.get('Authorization').slice(7))).run();
   return response(req,{ok:true});
  }
  if(p==='/api/finance/draft'&&req.method==='GET'){const {rev,state}=await synced(env,deps.recordState);return response(req,{rev,state,actor})}
  if(p==='/api/finance/action'&&req.method==='POST'){
   const a=JSON.parse(new TextDecoder().decode(await limitedBody(req,25000)));
   const {rev,state}=await synced(env,deps.recordState);
   if(a.rev!==rev)throw statusError('Record changed. Refresh and review before saving.',409);
   if(a.action?.type==='entry'&&a.action.receipt){
    const file=await env.FINANCE.prepare('SELECT id FROM finance_receipts WHERE id=?').bind(a.action.receipt).first();if(!file)throw Error('Receipt does not exist');
   }
   if(a.action?.type==='payment'&&a.action.sourceId&&!state.payments.some(p=>p.sourceId===a.action.sourceId)){
    if(!rowId.test(a.action.sourceId))throw Error('Invalid official submission identifier');
    const result=await relay(env,'/submission?submission='+encodeURIComponent(a.action.sourceId));
    if(String(result.row?.id)!==a.action.sourceId)throw Error('Submission does not belong to the official LEVY FORM');
   }
   const publishing=a.action?.type==='publish';
   if(publishing&&env.FINANCE_READY!=='1')throw statusError('Owner must complete migration and enable financial publishing first',409);
   change(state,actor,a.action);
   if(publishing)state.publishHistory.at(-1).revision=rev+1;
   if(!await save(env.FINANCE,rev,state,publishing))throw statusError('Record changed. Refresh and review before saving.',409);
   return response(req,{rev:rev+1,state,actor});
  }
  if(p==='/api/finance/publication'&&req.method==='GET'){
   const revision=Number(url.searchParams.get('rev'));if(!Number.isSafeInteger(revision)||revision<1)throw Error('Invalid publication');
   const r=await env.FINANCE.prepare('SELECT payload FROM finance_publications WHERE rev=?').bind(revision).first();if(!r)return response(req,{error:'Publication not found'},404);
   return response(req,{report:JSON.parse(r.payload)});
  }
  if(p==='/api/finance/levy'&&req.method==='GET'){
   const offset=Number(url.searchParams.get('offset')||0);
   if(!Number.isSafeInteger(offset)||offset<0||offset>100000)throw Error('Invalid page');
   const data=await relay(env,'?offset='+offset);
   if(!Array.isArray(data.rows))throw statusError('Invalid LEVY VIEW response',502);
   return response(req,{rows:data.rows.map(relayRow).filter(Boolean),nextOffset:data.nextOffset??null});
  }
  if(p==='/api/finance/levy-receipt'&&req.method==='GET'){
   // Existing Levy View intentionally doesn't expose original private Jotform uploads.
   return response(req,{error:'Receipt is protected in the existing LEVY FORM. Check the authorized original receipt and bank transaction before verifying.'},403);
  }
  if(p==='/api/finance/receipt'&&req.method==='POST'){
   const bytes=await limitedBody(req,MAX_RECEIPT),mime=detectMime(bytes);if(!mime)throw Error('Upload PNG, JPG, WebP or PDF under 1 MB');
   const id=crypto.randomUUID();await env.FINANCE.prepare('INSERT INTO finance_receipts(id,mime,payload,created_at) VALUES(?,?,?,?)').bind(id,mime,b64(bytes),new Date().toISOString()).run();return response(req,{id});
  }
  if(p==='/api/finance/receipt'&&req.method==='GET'){
   const id=url.searchParams.get('id')||'';if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid receipt ID');
   const r=await env.FINANCE.prepare('SELECT mime,payload FROM finance_receipts WHERE id=?').bind(id).first();if(!r)return response(req,{error:'Receipt not found'},404);return binary(req,decode64(r.payload),r.mime);
  }
  return response(req,{error:'Not found'},404);
 }catch(e){return response(req,{error:e.status?e.message:(e instanceof SyntaxError?'Invalid request':String(e.message||'Finance operation failed').slice(0,180))},e.status||400)}
}
