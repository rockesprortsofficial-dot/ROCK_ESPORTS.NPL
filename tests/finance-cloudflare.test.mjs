import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../members/worker.mjs';
import {today,monthly,totals} from '../members/finance/ledger.mjs';
const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../members/finance/schema.sql',import.meta.url),'utf8'));
const D1={async batch(stmts){db.exec('BEGIN');try{const result=[];for(const stmt of stmts)result.push(await stmt.run());db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}},prepare(sql){const stmt=db.prepare(sql);let args=[];return {bind(...a){args=a;return this},async first(){return stmt.get(...args)||null},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}}}}}};
const kv=new Map(),ctx={jobs:[],waitUntil(p){this.jobs.push(p)}};
const env={FINANCE_READY:'1',OWNER_KEY:'owner-TEST-ONLY-'.repeat(4),FINANCE_KEY:'treasurer-TEST-ONLY-'.repeat(3),FINANCE:D1,MEMBERS:{async get(k,t){return kv.has(k)?t==='json'?JSON.parse(kv.get(k)):kv.get(k):null},async put(k,v){kv.set(k,v)}}};
const device='b'.repeat(64),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(device)))].map(b=>b.toString(16).padStart(2,'0')).join('');
const origin='https://rockesprortsofficial-dot.github.io';
const req=(p,token='',method='GET',body,requestOrigin=origin)=>worker.fetch(new Request('https://example.workers.dev'+p,{method,headers:{Origin:requestOrigin,...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})}),env,ctx);
const get=async(p,token)=>{const r=await req('/api/finance/'+p,token);assert.equal(r.status,200,await r.clone().text());return r.json()};
const r=await req('/api/finance/member',device);assert.equal(r.status,401);
await env.MEMBERS.put('rules-device:'+hash,JSON.stringify({approved:true}));
assert.equal((await req('/api/finance/draft',device)).status,401);
assert.equal((await req('/api/finance/member',device,'GET',undefined,'https://evil.invalid')).status,403);
assert.equal((await get('member',device)).report,null);
const mk=(id,name)=>({id,reference:null,name,phone:'private-phone',email:'private-email',signature:null});
const people=Array.from({length:21},(_,i)=>mk('m'+i,'नमुना सदस्य '+(i+1)));
const model=rows=>({officers:rows.slice(0,8).map(m=>({...m,role:'Officer',roleNp:'पदाधिकारी'})),members:rows.slice(8),org:{name:'ROCK ESPORTS',date:'date',address:'address',phone:'phone',email:'email'},cert:{declaration:'Test',linked:true,name:'Test',date:'Date',signature:'cert',stamp:'stamp',applied:true},history:[]});
const image='data:image/png;base64,iVBORw0KGgo=';
let recordRev='0';
async function publishRoster(rows){
 const data=model(rows);
 const response=await req('/api/admin/record-form',env.OWNER_KEY,'PUT',{revision:recordRev,source:image,initial:data,data,pages:[image]});
 assert.equal(response.status,200);recordRev=(await response.json()).revision;
 await Promise.all(ctx.jobs.splice(0));
}
await publishRoster(people);
let current=await get('draft',env.FINANCE_KEY);
assert.equal(current.state.members.length,21);assert.equal(current.state.members[0].name,people[0].name);assert(!JSON.stringify(current.state).includes('private-phone'));
assert.equal((await req('/api/admin/record-form',env.FINANCE_KEY)).status,401);
assert.equal((await req('/api/finance/action',device,'POST',{rev:current.rev,action:{type:'publish'}})).status,401);
const month=today().slice(0,7);
async function action(a,expected=200,token=env.FINANCE_KEY,revision=current.rev){
 const res=await req('/api/finance/action',token,'POST',{rev:revision,action:a});
 assert.equal(res.status,expected,await res.clone().text());if(expected===200)current=await res.json();return res;
}
await action({type:'publish'},400);
for(const p of people)await action({type:'rate',memberId:p.id,month,rate:p.id==='m1'?25000:100000});
await action({type:'payment',id:'p1',memberId:'m0',month,date:today(),amount:100000,status:'pending',reference:'BANK-111'});
assert.equal(totals(current.state).income,0);assert.equal(monthly(current.state,month)[0].status,'PENDING');
const oldRev=current.rev;
await action({type:'payment',id:'p1',memberId:'m0',month,date:today(),amount:100000,status:'verified',reference:'BANK-111'});
await action({type:'payment',id:'dup',memberId:'m1',month,date:today(),amount:25000,status:'verified',reference:'bank-111'},400);
await action({type:'payment',id:'p2',memberId:'m1',month,date:today(),amount:10000,status:'verified',reference:'BANK-222'});
assert.equal(monthly(current.state,month)[1].status,'PARTIAL PAID');
await action({type:'entry',id:'e1',direction:'expense',category:'Tournament',title:'Test Expense',date:today(),amount:50000,note:'private expense note',payer:'private payer',status:'active'});
assert.equal(totals(current.state).income,110000);assert.equal(totals(current.state).balance,60000);
assert.equal((await get('member',device)).report,null);
await action({type:'publish'});
let published=(await get('member',device)).report;
assert.equal(published.totals.balance,60000);assert(!JSON.stringify(published).includes('BANK-111'));assert(!JSON.stringify(published).includes('private expense note'));
await action({type:'payment',id:'p2',memberId:'m1',month,date:today(),amount:25000,status:'verified',reference:'BANK-222'});
assert.equal((await get('member',device)).report.totals.balance,60000);
assert.equal(totals(current.state).balance,75000);
await action({type:'entry',id:'e1',direction:'expense',category:'Tournament',title:'Test Expense',date:today(),amount:50000,status:'active'},409,env.FINANCE_KEY,oldRev);
const before=totals(current.state);
await publishRoster([...people.slice(1),mk('m-new','नयाँ सदस्य')]);
current=await get('draft',env.FINANCE_KEY);
assert.equal(current.state.members.filter(m=>m.active).length,21);assert.equal(current.state.members.find(m=>m.id==='m0').active,false);
assert.equal(current.state.members.find(m=>m.id==='m-new').name,'नयाँ सदस्य');
assert.equal(totals(current.state).income,before.income);assert.equal(totals(current.state).balance,before.balance);assert.equal(totals(current.state).former,100000);
assert.equal((await get('member',device)).report.former.length,0);
await action({type:'rate',memberId:'m-new',month,rate:100000});
await action({type:'publish'});
published=(await get('member',device)).report;
assert.equal(published.former[0].total,100000);assert.equal(published.totals.income,125000);assert.equal(published.totals.current+published.totals.former+published.totals.other,published.totals.income);
assert.equal(published.activeCount,21);assert.equal(published.totals.balance,75000);
assert.equal((await req('/api/finance/levy',env.FINANCE_KEY)).status,503);
// Fake Jotform transport: no production form, secrets, or finance data are read.
env.JOTFORM_READ_KEY='TEST_ONLY_NOT_REAL';
env.JOTFORM_FORM_ID='123456789012345';
env.JOTFORM_FIELDS=JSON.stringify({name:'1',amount:'2',month:'3',receipt:'4',reference:'5'});
const sourceRow={id:'111111111111111',form_id:env.JOTFORM_FORM_ID,status:'ACTIVE',created_at:'2027-01-02 10:00:00',answers:{1:{answer:people[2].name},2:{answer:'1,000'},3:{answer:month},4:{answer:['https://uploads.jotform.com/test.png']},5:{answer:'BANK-JF'}}};
const originalFetch=globalThis.fetch;
globalThis.fetch=async (url,opts)=>{
 const u=new URL(url);
 if(u.hostname==='api.jotform.com'){assert.equal(opts.headers.APIKEY,env.JOTFORM_READ_KEY);return Response.json({responseCode:200,content:u.pathname.startsWith('/form/')?[sourceRow]:sourceRow})}
 assert.equal(u.hostname,'uploads.jotform.com');assert.equal(opts.headers,undefined);
 return new Response(new Uint8Array([137,80,78,71,13,10,26,10]));
};
try{
 const incoming=await get('levy',env.FINANCE_KEY);assert.equal(incoming.rows[0].amount,100000);assert.equal(incoming.rows[0].name,people[2].name);
 assert.equal((await req('/api/finance/levy',device)).status,401);
 const proof=await req('/api/finance/levy-receipt?id='+sourceRow.id,env.FINANCE_KEY);assert.equal(proof.status,200);assert.equal(proof.headers.get('content-type'),'image/png');
 await action({type:'payment',id:'from-jf',memberId:'m2',month,date:today(),amount:100000,status:'verified',reference:'BANK-JF',sourceId:sourceRow.id});
 await action({type:'payment',id:'duplicate-jf',memberId:'m3',month,date:today(),amount:100000,status:'verified',reference:'BANK-DIFFERENT',sourceId:sourceRow.id},400);
 assert.equal((await get('member',device)).report.totals.income,125000);
}finally{globalThis.fetch=originalFetch}

assert.equal((await req('/api/finance/receipt?id=bad',device)).status,401);
assert.equal((await req('/api/finance/member',device)).headers.get('Cache-Control'),'no-store');
await env.MEMBERS.put('rules-device:'+hash,JSON.stringify({approved:false}));
assert.equal((await req('/api/finance/member',device)).status,401);assert.equal((await req('/api/finance/access',device)).status,401);
console.log('PASS 21 names, read-only roles, manual verification, partial amounts, duplicate bank references, edit, stale-write rejection, draft isolation, publishing, member OUT archive, no double-counting, device revocation, no Jotform credential fallback.');
