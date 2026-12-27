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

// Sponsorship form, identity/receipt validation and private owner review.
const sponsorDraft={kind:"support",applicant:"individual",fullName:"Preview individual",organizationName:"",phone:"+977 9800000000",email:"sample@example.test",country:"Nepal",currency:"NPR",amount:"100",paymentStatus:"paid",purpose:"Sample purpose",message:"Sample message",consent:true,website:"",identity:{name:"person.png",mime:"image/png",data:btoa(String.fromCharCode(...bytes))},receipt:{name:"proof.pdf",mime:"application/pdf",data:btoa("%PDF-1.4 test")}};
const beforeSponsor=[...map.entries()];
assert.equal((await api("/api/sponsorship/qr")).status,204);
assert.equal((await api("/api/admin/sponsorship/qr","PUT",bytes)).status,401);
assert.equal((await api("/api/admin/sponsorship/qr","PUT",bytes,true)).status,200);
assert.equal((await api("/api/payment-qr")).status,204);
assert.deepEqual(new Uint8Array(await (await api("/api/sponsorship/qr")).arrayBuffer()),bytes);
assert.equal((await api("/api/admin/sponsorship/qr","POST",undefined,true)).status,200);
assert.equal((await api("/api/admin/sponsorship")).status,401);
assert.equal((await api("/api/admin/sponsorship/push","POST",JSON.stringify({action:"init"}))).status,401);
assert.equal((await api("/api/sponsorship/submit","POST",JSON.stringify(sponsorDraft),false,"https://evil.test")).status,403);
assert.equal((await api("/api/sponsorship/submit","POST",JSON.stringify({...sponsorDraft,purpose:""}))).status,400);
assert.equal((await api("/api/sponsorship/submit","POST",JSON.stringify({...sponsorDraft,receipt:null}))).status,400);
assert.equal((await api("/api/sponsorship/submit","POST",JSON.stringify({...sponsorDraft,identity:{...sponsorDraft.identity,data:btoa("<html>bad</html>")}}))).status,400);
assert.equal((await api("/api/sponsorship/submit","POST",JSON.stringify({...sponsorDraft,consent:false}))).status,400);
const submit=await api("/api/sponsorship/submit","POST",JSON.stringify(sponsorDraft));
assert.equal(submit.status,201);const ref=(await submit.json()).reference;
assert.equal((await api("/api/sponsorship/record/"+ref)).status,404);
assert.equal((await api("/api/admin/sponsorship/record/"+ref)).status,401);
const summaries=(await (await api("/api/admin/sponsorship","GET",undefined,true)).json()).submissions;
assert.equal(summaries.length,1);assert.equal(summaries[0].status,"pending");assert.ok(!JSON.stringify(summaries).includes("sample@example.test"));
const detail=await (await api("/api/admin/sponsorship/record/"+ref,"GET",undefined,true)).json();
assert.equal(detail.phone,sponsorDraft.phone);assert.equal(detail.receipt.data,sponsorDraft.receipt.data);
assert.equal((await api("/api/admin/sponsorship/record/"+ref,"PUT",JSON.stringify({status:"approved"}))).status,401);
assert.equal((await (await api("/api/admin/sponsorship/record/"+ref,"PUT",JSON.stringify({status:"approved"}),true)).json()).status,"approved");
for(const [key,value] of beforeSponsor)assert.equal(map.get(key),value);
console.log("PASS: sponsor QR isolated, public form submission, required purpose/payment proof, origin/attachment/consent checks, private Owner details and review.");

// Web Push with local fake transport: generated cryptographic client keys,
// owner-only enrollment, decryption, and no personal data in notification.
const B64=bytes=>Buffer.from(bytes).toString("base64url"),unB64=s=>new Uint8Array(Buffer.from(s,"base64url"));
const vapid=(await (await api("/api/admin/sponsorship/push","POST",JSON.stringify({action:"init"}),true)).json());
assert.equal(unB64(vapid.publicKey).length,65);assert.equal(Object.keys(vapid).length,1);
const client=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
const clientPub=new Uint8Array(await crypto.subtle.exportKey("raw",client.publicKey)),auth=crypto.getRandomValues(new Uint8Array(16));
const subscription={endpoint:"https://fcm.googleapis.com/fcm/send/test-only",keys:{p256dh:B64(clientPub),auth:B64(auth)}};
const pushDraft={action:"subscribe",publicKey:vapid.publicKey,subscription,label:"Owner test"};
assert.equal((await api("/api/admin/sponsorship/push","POST",JSON.stringify({...pushDraft,subscription:{...subscription,endpoint:"https://evil.test/probe"}}),true)).status,400);
assert.equal((await api("/api/admin/sponsorship/push","POST",JSON.stringify(pushDraft))).status,401);
const pushResult=await api("/api/admin/sponsorship/push","POST",JSON.stringify(pushDraft),true);assert.equal(pushResult.status,200);const pushId=(await pushResult.json()).id;
const oldFetch=globalThis.fetch,pushRequests=[];
globalThis.fetch=async(url,options)=>{pushRequests.push({url,options});return new Response(null,{status:201})};
try{
 assert.equal((await api("/api/admin/sponsorship/push","POST",JSON.stringify({action:"test",id:pushId}),true)).status,200);
 const ctx={promises:[],waitUntil(p){this.promises.push(p)}};
 const second=await worker.fetch(new Request("https://example.workers.dev/api/sponsorship/submit",{method:"POST",headers:{Origin:"https://rockesprortsofficial-dot.github.io","Content-Type":"application/json","CF-Connecting-IP":"192.0.2.77"},body:JSON.stringify({...sponsorDraft,fullName:"Second sample"})}),env,ctx);
 assert.equal(second.status,201);await Promise.all(ctx.promises);assert.equal(pushRequests.length,2);
 const pushed=pushRequests[1].options;assert.equal(pushed.headers["Content-Encoding"],"aes128gcm");
 const [jwt,key]=pushed.headers.Authorization.replace("vapid t=","").split(", k=");assert.equal(key,vapid.publicKey);
 const jwtParts=jwt.split("."),verifyKey=await crypto.subtle.importKey("raw",unB64(key),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
 assert.equal(await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},verifyKey,unB64(jwtParts[2]),new TextEncoder().encode(jwtParts.slice(0,2).join("."))),true);
 const body=pushed.body,salt=body.slice(0,16),sender=body.slice(21,21+body[20]),cipher=body.slice(21+body[20]);assert.equal(new DataView(body.buffer,body.byteOffset).getUint32(16),4096);
 const serverPub=await crypto.subtle.importKey("raw",sender,{name:"ECDH",namedCurve:"P-256"},false,[]);
 const shared=new Uint8Array(await crypto.subtle.deriveBits({name:"ECDH",public:serverPub},client.privateKey,256));
 const utf=s=>new TextEncoder().encode(s),cat=(...args)=>new Uint8Array(Buffer.concat(args.map(x=>Buffer.from(x))));
 async function derive(ikm,salt,info,bits){const k=await crypto.subtle.importKey("raw",ikm,"HKDF",false,["deriveBits"]);return new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt,info},k,bits));}
 const ikm=await derive(shared,auth,cat(utf("WebPush: info\0"),clientPub,sender),256);
 const cek=await derive(ikm,salt,utf("Content-Encoding: aes128gcm\0"),128),nonce=await derive(ikm,salt,utf("Content-Encoding: nonce\0"),96);
 const aes=await crypto.subtle.importKey("raw",cek,"AES-GCM",false,["decrypt"]),plain=new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:nonce},aes,cipher));
 assert.equal(plain.at(-1),2);assert.deepEqual(JSON.parse(new TextDecoder().decode(plain.slice(0,-1))),{type:"sponsorship-received"});
 assert.equal((await api("/api/admin/sponsorship/push","POST",JSON.stringify({action:"disable",id:pushId}),true)).status,200);
 assert.equal((await (await api("/api/admin/sponsorship/push","GET",undefined,true)).json()).devices.length,0);
}finally{globalThis.fetch=oldFetch}
console.log("PASS: Owner-only device enrollment, HTTPS push provider restriction, valid VAPID signature, authenticated encrypted payload, notification after stored form, no private details, Owner device revocation.");
