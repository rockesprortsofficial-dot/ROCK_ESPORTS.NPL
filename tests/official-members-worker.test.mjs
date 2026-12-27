import assert from "node:assert/strict";
import worker from "../members/worker.mjs";
const map=new Map();
const env={OWNER_KEY:"test-only-not-a-real-secret-1234567890",MEMBERS:{
  async get(k,type){const x=map.get(k);if(!x)return null;return type==="json"?JSON.parse(x.value):x.value},
  async list({prefix}){return {list_complete:true,keys:[...map].filter(([k])=>k.startsWith(prefix)).map(([name,record])=>({name,metadata:record.metadata}))}},
  async delete(k){map.delete(k)},
  async getWithMetadata(k){return map.get(k)||{value:null,metadata:null}},
  async put(k,value,opts={}){map.set(k,{value:typeof value==="string"?value:value.buffer,metadata:opts.metadata})}
}};
const api=(path,method="GET",body,authed=false,origin="https://rockesprortsofficial-dot.github.io")=>worker.fetch(new Request("https://example.workers.dev"+path,{method,headers:{Origin:origin,...(authed?{Authorization:"Bearer "+env.OWNER_KEY}:{}),...(body?{"Content-Type":typeof body==="string"?"application/json":"image/png"}:{})},body}),env);
assert.equal((await api("/api/admin")).status,401);
assert.equal((await api("/api/admin","PUT",JSON.stringify({members:[]}))).status,401);
assert.equal((await api("/api/admin","GET",undefined,true,"https://evil.test")).status,403);
const initial=await (await api("/api/members")).json();
assert.deepEqual(initial.members,[]);assert.equal(initial.rotation,20);
const bytes=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,0]);const photo=await (await api("/api/admin/photo","POST",bytes,true)).json();assert.match(photo.photo,/^[a-f0-9]{64}$/);
assert.equal((await api("/api/portrait/"+photo.photo)).status,404);
assert.equal((await api("/api/admin/portrait/"+photo.photo,"GET",undefined,true)).status,200);
const newRoster={version:"0",speed:5,rotation:8,members:[{id:"demo",name:"Member",role:"Role",photo:photo.photo,hidden:false},{id:"hidden",name:"Hidden",role:"Member",hidden:true}]};
const saved=await api("/api/admin","PUT",JSON.stringify(newRoster),true);assert.equal(saved.status,200);
const stored=await saved.json();assert.equal(stored.members.length,2);
assert.equal((await api("/api/portrait/"+photo.photo)).status,200);
const publicly=await (await api("/api/members")).json();assert.equal(publicly.members.length,1);assert.equal(publicly.members[0].id,"demo");
assert.equal((await api("/api/admin","PUT",JSON.stringify(newRoster),true)).status,409);
await api("/api/admin","PUT",JSON.stringify({...stored,members:[]}),true);
assert.equal((await api("/api/portrait/"+photo.photo)).status,404);
console.log("PASS: independent API, unauthorized rejection, origin restriction, photo upload, private/public visibility, stale write rejection and removal.");

// Separate About/Rules content: never touches the member roster.
assert.equal((await api("/api/admin/about")).status,401);
assert.equal((await api("/api/admin/about","PUT",JSON.stringify({}),false)).status,401);
assert.equal((await api("/api/admin/about","GET",undefined,true,"https://evil.test")).status,403);
const originalAbout=await (await api("/api/about")).json();
assert.equal(originalAbout.version,"0");
assert.deepEqual(originalAbout.profile,{aboutText:"",visionTag:"",visionTitle:"",visionText:""});
assert.deepEqual(originalAbout.rules,[]);
const rosterBefore=await (await api("/api/admin","GET",undefined,true)).json();
const aboutDraft={version:"0",profile:{...originalAbout.profile,visionTitle:"Our Vision",visionText:"अनुशासन र एकता"},rulesTitle:"OFFICIAL RULES",rules:[{title:"Respect",body:"Respect all members.",visibility:"public"},{title:"नेपाली नियम",body:"आपसी समझदारी राख्ने।",visibility:"members"}]};
const aboutResult=await api("/api/admin/about","PUT",JSON.stringify(aboutDraft),true);
assert.equal(aboutResult.status,200);
const aboutPublished=await aboutResult.json();
assert.deepEqual(aboutPublished.rules,aboutDraft.rules.map((r,i)=>({...r,number:i+1})));
assert.equal((await (await api("/api/about")).json()).profile.visionTitle,"Our Vision");
assert.deepEqual(await (await api("/api/admin","GET",undefined,true)).json(),rosterBefore);
assert.equal((await api("/api/admin/about","PUT",JSON.stringify(aboutDraft),true)).status,409);
assert.equal((await api("/api/admin/about","PUT",JSON.stringify({...aboutPublished,rules:[{title:"Empty",body:"",visibility:"public"}]}),true)).status,400);
assert.equal((await api("/api/admin/about","PUT",JSON.stringify({...aboutPublished,profile:{...aboutPublished.profile,visionTitle:"x".repeat(161)}}),true)).status,400);
const resetAbout=await api("/api/admin/about","PUT",JSON.stringify({...originalAbout,version:aboutPublished.version}),true);
assert.equal(resetAbout.status,200);
assert.deepEqual((await (await api("/api/about")).json()).rules,[]);
assert.deepEqual(await (await api("/api/admin","GET",undefined,true)).json(),rosterBefore);
console.log("PASS: public About defaults, owner-only edits, Nepali rules, validation, stale write rejection, roster isolation, restoring original text.");

// Migration: existing records 1–4 are public and later records private, without rewriting them.
const legacy={...originalAbout,version:"legacy",rules:Array.from({length:7},(_,i)=>({title:"Rule "+(i+1),body:"Content "+(i+1)}))};
await env.MEMBERS.put("about-rules-v1",JSON.stringify(legacy));
const publicResponse=await api("/api/about");assert.equal(publicResponse.headers.get("Cache-Control"),"no-store");
const publicRules=await publicResponse.json();assert.deepEqual(publicRules.rules.map(x=>x.number),[1,2,3,4]);assert.ok(!JSON.stringify(publicRules).includes("Content 5"));
assert.equal((await api("/api/about/member")).status,401);
assert.equal((await api("/api/admin/about/devices")).status,401);
assert.equal((await api("/api/admin/about/devices","POST",JSON.stringify({action:"approve",code:"a".repeat(64),label:"Unapproved"}))).status,401);
const t="a".repeat(64),wrong="b".repeat(64),code=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t))),x=>x.toString(16).padStart(2,"0")).join("");
const getMember=(value,origin="https://rockesprortsofficial-dot.github.io")=>worker.fetch(new Request("https://example.workers.dev/api/about/member",{headers:{Authorization:"Bearer "+value,Origin:origin}}),env);
assert.equal((await getMember(t)).status,401);
assert.equal((await api("/api/admin/about/devices","POST",JSON.stringify({action:"approve",code,label:"Test phone"}),true)).status,200);
assert.equal((await getMember(wrong)).status,401);assert.equal((await getMember(code)).status,401);assert.equal((await getMember(t,"https://evil.test")).status,403);
const m=await getMember(t);assert.equal(m.status,200);assert.equal(m.headers.get("Cache-Control"),"no-store");assert.equal((await m.json()).rules.length,7);
assert.equal((await (await api("/api/admin/about/devices","GET",undefined,true)).json()).devices.length,1);
const adminRules=await (await api("/api/admin/about","GET",undefined,true)).json();assert.equal(adminRules.rules[4].visibility,"members");
const edit={...adminRules,rules:adminRules.rules.map((r,i)=>({...r,visibility:i===5?"public":r.visibility}))};
assert.equal((await api("/api/admin/about","PUT",JSON.stringify(edit),true)).status,200);
const visible=await (await api("/api/about")).json();assert.deepEqual(visible.rules.map(r=>r.number),[1,2,3,4,6]);assert.ok(!JSON.stringify(visible).includes("Content 5"));
const adminCurrent=await (await api("/api/admin/about","GET",undefined,true)).json();assert.equal((await api("/api/admin/about","PUT",JSON.stringify({...adminCurrent,rules:legacy.rules}),true)).status,400);
assert.equal((await api("/api/admin/about/devices","POST",JSON.stringify({action:"revoke",code}),true)).status,200);assert.equal((await getMember(t)).status,401);
assert.equal((await (await api("/api/admin/about/devices","GET",undefined,true)).json()).devices.length,0);
assert.deepEqual(await (await api("/api/admin","GET",undefined,true)).json(),rosterBefore);
console.log("PASS: legacy safe defaults, explicit public/private, server filtering, original numbering, no-store, owner-only device approvals, token hashing, unauthorized denial, revocation, invalid legacy writes.");

// Independent public payment QR: no member or About records touched.
const beforeQR=[...map.entries()];
assert.equal((await api("/api/payment-qr")).status,204);
assert.equal((await api("/api/admin/payment-qr")).status,401);
assert.equal((await api("/api/admin/payment-qr","PUT",bytes)).status,401);
assert.equal((await api("/api/admin/payment-qr","POST")).status,401);
assert.equal((await api("/api/admin/payment-qr","PUT",bytes,true,"https://evil.test")).status,403);
assert.equal((await api("/api/admin/payment-qr","PUT",new Uint8Array(12),true)).status,400);
assert.equal((await api("/api/admin/payment-qr","PUT",new Uint8Array(2*1024*1024+1),true)).status,413);
assert.equal((await api("/api/admin/payment-qr","PUT",bytes,true)).status,200);
assert.equal((await api("/api/payment-qr")).headers.get("Content-Type"),"image/png");
assert.deepEqual(new Uint8Array(await (await api("/api/payment-qr")).arrayBuffer()),bytes);
assert.deepEqual(new Uint8Array(await (await api("/api/admin/payment-qr","GET",undefined,true)).arrayBuffer()),bytes);
assert.equal((await api("/api/admin/payment-qr","POST",undefined,true)).status,200);
assert.equal((await api("/api/payment-qr")).status,204);
assert.deepEqual([...map.entries()],beforeQR);
console.log("PASS: Payment QR original bytes, owner-only upload and removal, public read, invalid/oversize rejection, independent storage.");
