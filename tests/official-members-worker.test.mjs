import assert from "node:assert/strict";
import worker from "../members/worker.mjs";
const map=new Map();
const env={OWNER_KEY:"test-only-not-a-real-secret-1234567890",MEMBERS:{
  async get(k,type){const x=map.get(k);if(!x)return null;return type==="json"?JSON.parse(x.value):x.value},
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
