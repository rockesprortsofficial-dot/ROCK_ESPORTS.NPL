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
async function secretMatch(offered,secret){
 if(typeof secret!=='string'||secret.length<32||!offered||offered.length>512)return false;
 const enc=new TextEncoder(),dig=async s=>new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s)));
 const [a,b]=await Promise.all([dig(offered),dig(secret)]);let q=0;for(let i=0;i<32;i++)q|=a[i]^b[i];return q===0;
}
function jfConfig(env){
 if(!env.JOTFORM_READ_KEY||!/^\d{10,25}$/.test(env.JOTFORM_FORM_ID||''))throw statusError('Official LEVY FORM connection is not configured',503);
 let fields;try{fields=JSON.parse(env.JOTFORM_FIELDS||'{}')}catch{throw statusError('LEVY field mapping is invalid',503)}
 if(!['name','amount','month','receipt'].every(k=>/^\d+$/.test(fields[k]||'')))throw statusError('Confirm official LEVY FORM field mapping first',503);
 const base=env.JOTFORM_REGION==='EU'?'https://eu-api.jotform.com':'https://api.jotform.com';
 return {base,fields};
}
async function jf(env,path){
 const {base}=jfConfig(env);
 const r=await fetch(base+path,{headers:{APIKEY:env.JOTFORM_READ_KEY,Accept:'application/json'},redirect:'error'});
 if(!r.ok)throw statusError('LEVY FORM service unavailable ('+r.status+')',502);
 const j=await r.json();if(Number(j.responseCode)!==200)throw statusError('LEVY FORM service rejected request',502);return j.content;
}
function answer(row,n){
 const a=row.answers?.[n]?.answer;
 if(typeof a==='string'||typeof a==='number')return String(a);
 if(a&&typeof a==='object'&&!Array.isArray(a))return [a.first,a.middle,a.last].filter(Boolean).join(' ')||[a.year,a.month,a.day].filter(Boolean).join('-');
 return '';
}
const files=(row,n)=>{const a=row.answers?.[n]?.answer;return Array.isArray(a)?a.filter(x=>typeof x==='string'):typeof a==='string'&&a.startsWith('https://')?[a]:[]};
function safeFile(u){try{const x=new URL(u);return x.protocol==='https:'&&['www.jotform.com','jotform.com','uploads.jotform.com','www.jotformeu.com','jotformeu.com','uploads.jotformeu.com'].includes(x.hostname)&&!x.username&&!x.password?x:null}catch{return null}}
function amountPaisa(raw){const n=String(raw).replace(/,/g,'').trim();if(!/^\d+(\.\d{1,2})?$/.test(n))return null;const p=Math.round(Number(n)*100);return Number.isSafeInteger(p)?p:null}
const rowId=/^\d{10,30}$/;
function jfRow(row,fields){
 if(!rowId.test(String(row.id))||String(row.status).toUpperCase()==='DELETED')return null;
 const receipt=files(row,fields.receipt).filter(safeFile);
 return {id:String(row.id),name:answer(row,fields.name),amount:amountPaisa(answer(row,fields.amount)),month:answer(row,fields.month),date:fields.date?answer(row,fields.date):'',receivedAt:String(row.created_at||''),receiptCount:receipt.length,reference:fields.reference?answer(row,fields.reference):''};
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
  const auth=req.headers.get('Authorization')||'';
  const actor=await deps.owner(req,env)?'owner':auth.startsWith('Bearer ')&&await secretMatch(auth.slice(7),env.FINANCE_KEY)?'treasurer':null;
  if(!actor)return response(req,{error:'Finance authorization required'},401);
  if(p==='/api/finance/draft'&&req.method==='GET'){const {rev,state}=await synced(env,deps.recordState);return response(req,{rev,state,actor})}
  if(p==='/api/finance/action'&&req.method==='POST'){
   const a=JSON.parse(new TextDecoder().decode(await limitedBody(req,25000)));
   const {rev,state}=await synced(env,deps.recordState);
   if(a.rev!==rev)throw statusError('Record changed. Refresh and review before saving.',409);
   if(a.action?.type==='entry'&&a.action.receipt){
    const file=await env.FINANCE.prepare('SELECT id FROM finance_receipts WHERE id=?').bind(a.action.receipt).first();if(!file)throw Error('Receipt does not exist');
   }
   if(a.action?.type==='payment'&&a.action.sourceId&&!state.payments.some(p=>p.sourceId===a.action.sourceId)){
    const row=await jf(env,'/submission/'+encodeURIComponent(a.action.sourceId));
    if(String(row.form_id)!==env.JOTFORM_FORM_ID)throw Error('Submission does not belong to the official LEVY FORM');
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
   const {fields}=jfConfig(env),offset=Number(url.searchParams.get('offset')||0);
   if(!Number.isSafeInteger(offset)||offset<0||offset>100000)throw Error('Invalid page');
   const rows=await jf(env,'/form/'+env.JOTFORM_FORM_ID+'/submissions?limit=50&offset='+offset+'&orderby=created_at');
   if(!Array.isArray(rows))throw statusError('Invalid LEVY FORM response',502);
   return response(req,{rows:rows.map(r=>jfRow(r,fields)).filter(Boolean),nextOffset:rows.length===50?offset+50:null});
  }
  if(p==='/api/finance/levy-receipt'&&req.method==='GET'){
   const {fields}=jfConfig(env),id=url.searchParams.get('id'),index=Number(url.searchParams.get('index')||0);
   if(!rowId.test(id||'')||!Number.isInteger(index)||index<0||index>20)throw Error('Invalid receipt');
   const row=await jf(env,'/submission/'+id);
   if(String(row.form_id)!==env.JOTFORM_FORM_ID)throw Error('Unknown submission');
   const source=safeFile(files(row,fields.receipt).filter(safeFile)[index]);if(!source)throw Error('Receipt file not found');
   // Never send the Jotform API key to a file host or a redirect.
   const r=await fetch(source.href,{redirect:'error'});if(!r.ok)throw statusError('Private receipt requires separate Jotform access; do not verify without checking the bank',502);
   const bytes=await limitedBody(r,5_000_000),mime=detectMime(bytes);if(!mime)throw Error('Unsupported receipt type');return binary(req,bytes,mime);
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
