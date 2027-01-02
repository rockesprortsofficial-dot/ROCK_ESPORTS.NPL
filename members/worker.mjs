import {financeRoute,syncPublishedRoster} from './finance/api.mjs';
/* Dedicated Cloudflare Worker. Bind KV as MEMBERS and a high-entropy
   secret as OWNER_KEY. No dependency on the existing website backend. */
const SITE="https://rockesprortsofficial-dot.github.io", STORE="members-v1";
const ABOUT_STORE="about-rules-v1", DEVICE_PREFIX="rules-device:";
const PAYMENT_QR_STORE="payment-qr-v1", MAX_QR=2*1024*1024;
const MAX=250, MAX_IMAGE=240000, HASH=/^[a-f0-9]{64}$/, ID=/^[a-zA-Z0-9_-]{1,80}$/;
const empty=()=>({version:"0",speed:5,rotation:20,members:[]});
const emptyAbout=()=>({version:"0",profile:{aboutText:"",visionTag:"",visionTitle:"",visionText:""},rulesTitle:"RULES & REGULATIONS",rules:[]});
const aboutState=async env=>await env.MEMBERS.get(ABOUT_STORE,"json")||emptyAbout();
// Older saved rules did not have an audience. Preserve 1–4 as public and
// fail closed for all later rules until the owner explicitly selects Public.
const visibility=(rule,i)=>rule.visibility==="public"?"public":rule.visibility==="members"?"members":rule.visibility===undefined&&i<4?"public":"members";
const audienceView=(data,includePrivate)=>({...data,rules:data.rules.map((r,i)=>({title:r.title,body:r.body,visibility:visibility(r,i),number:i+1})).filter(r=>includePrivate||r.visibility==="public")});
const approvedDevice=async(req,env)=>{
  const offered=req.headers.get("Authorization")||"";
  if(!/^Bearer [a-f0-9]{64}$/.test(offered))return false;
  const digest=hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(offered.slice(7))));
  const record=await env.MEMBERS.get(DEVICE_PREFIX+digest,"json");
  return record?.approved===true;
};
async function deviceList(env){
  let cursor,devices=[];
  do{const page=await env.MEMBERS.list({prefix:DEVICE_PREFIX,limit:1000,...(cursor?{cursor}:{})});
    for(const item of page.keys){if(item.metadata?.approved===true)devices.push({code:item.name.slice(DEVICE_PREFIX.length),label:item.metadata.label,approvedAt:item.metadata.approvedAt})}
    cursor=page.list_complete?null:page.cursor;
  }while(cursor);
  return devices.sort((a,b)=>String(a.label).localeCompare(String(b.label)));
}
const cors=(req)=>req.headers.get("Origin")===SITE?{"Access-Control-Allow-Origin":SITE,"Vary":"Origin"}:{};
const headers=(req,cache="no-store")=>({...cors(req),"Cache-Control":cache,"X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"});
const json=(req,value,status=200,cache="no-store")=>new Response(JSON.stringify(value),{status,headers:{...headers(req,cache),"Content-Type":"application/json; charset=utf-8"}});
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
async function owner(req,env){
  if(typeof env.OWNER_KEY!=="string"||env.OWNER_KEY.length<32)return false;
  const offered=req.headers.get("Authorization")||"";
  if(!offered.startsWith("Bearer ")||offered.length>512)return false;
  const encoder=new TextEncoder(), [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",encoder.encode(offered.slice(7))),crypto.subtle.digest("SHA-256",encoder.encode(env.OWNER_KEY))]);
  let diff=0;for(let i=0;i<32;i++)diff|=new Uint8Array(a)[i]^new Uint8Array(b)[i];return diff===0;
}
const state=async env=>await env.MEMBERS.get(STORE,"json")||empty();
const string=(x,n)=>typeof x==="string"?x.trim().slice(0,n):"";
const number=(n,min,max,d)=>Number.isFinite(Number(n))?Math.min(max,Math.max(min,Number(n))):d;
const code=v=>/^[A-Z]{2}$/.test(v||"")?v:"";
function validate(data){
  if(!Array.isArray(data.members)||data.members.length>MAX)throw Error("Invalid roster (up to 250 members).");
  const seen=new Set(), members=data.members.map(m=>{
    if(!m||!ID.test(m.id||"")||seen.has(m.id)||!string(m.name,72)||!string(m.role,70))throw Error("Each member requires a unique ID, name and position.");
    seen.add(m.id);
    if(m.photo&&!HASH.test(m.photo))throw Error("Invalid portrait ID.");
    return {id:m.id,name:string(m.name,72),role:string(m.role,70),pubg:string(m.pubg,60),uid:string(m.uid,24),joined:/^\d{4}-\d{2}-\d{2}$/.test(m.joined||"")?m.joined:"",location:string(m.location,60),country:code(m.country),nationality:code(m.nationality)||"NP",photo:m.photo||"",hidden:m.hidden===true,zoom:number(m.zoom,.5,2.5,1),x:number(m.x,-30,30,0),y:number(m.y,-30,30,0)};
  });
  return {version:crypto.randomUUID(),speed:number(data.speed,2,60,5),rotation:number(data.rotation,3,30,20),members};
}
function validateAbout(data){
  if(!data||typeof data!=="object"||!data.profile||typeof data.profile!=="object"||Array.isArray(data.profile)||!Array.isArray(data.rules)||data.rules.length>100)throw Error("Invalid About or rules (maximum 100).");
  const limits={aboutText:6000,visionTag:80,visionTitle:160,visionText:4000};
  const bounded=(value,max)=>{if(typeof value!=="string"||value.length>max)throw Error("Text exceeds its allowed length.");return value.trim()};
  const profile={};for(const [key,max] of Object.entries(limits))profile[key]=bounded(data.profile[key]??"",max);
  const rulesTitle=bounded(data.rulesTitle??"",120)||"RULES & REGULATIONS";
  const rules=data.rules.map(rule=>{
    if(!rule||typeof rule!=="object"||Array.isArray(rule))throw Error("Invalid rule.");
    const title=bounded(rule.title??"",160),body=bounded(rule.body??"",3000);
    if(!body)throw Error("Each rule needs a description.");
    if(!["public","members"].includes(rule.visibility))throw Error("Rule audience missing. Reload the updated editor before saving.");
    return {title,body,visibility:rule.visibility};
  });
  return {version:crypto.randomUUID(),profile,rulesTitle,rules};
}
function detect(bytes){
  if(bytes.length<12)return null;
  if([137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))return "image/png";
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return "image/jpeg";
  if(String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP")return "image/webp";
  return null;
}
async function portrait(req,env,id,admin){
  if(!HASH.test(id))return json(req,{error:"Not found"},404);
  if(!admin){const s=await state(env);if(!s.members.some(m=>!m.hidden&&m.photo===id))return json(req,{error:"Not found"},404);}
  const file=await env.MEMBERS.getWithMetadata("photo:"+id,"arrayBuffer");
  if(!file.value)return json(req,{error:"Not found"},404);
  return new Response(file.value,{headers:{...headers(req,admin?"no-store":"public, max-age=300"),"Content-Type":file.metadata?.mime||"application/octet-stream"}});
}
// Payment QR uses one independent KV record. Original pixels are preserved.
async function paymentQr(req,env,key=PAYMENT_QR_STORE){
  const file=await env.MEMBERS.getWithMetadata(key,"arrayBuffer");
  if(!file.value)return new Response(null,{status:204,headers:headers(req)});
  return new Response(file.value,{headers:{...headers(req),"Content-Type":file.metadata.mime}});
}
async function savePaymentQr(req,env,key=PAYMENT_QR_STORE){
  if(Number(req.headers.get("Content-Length")||0)>MAX_QR)return json(req,{error:"QR photo must be 2 MB or smaller"},413);
  const reader=req.body?.getReader();
  if(!reader)return json(req,{error:"Choose a QR photo"},400);
  const chunks=[];let size=0;
  while(true){
    const {value,done}=await reader.read();if(done)break;
    size+=value.length;
    if(size>MAX_QR){await reader.cancel();return json(req,{error:"QR photo must be 2 MB or smaller"},413)}
    chunks.push(value);
  }
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  const mime=detect(bytes);
  if(!mime)return json(req,{error:"Only PNG, JPEG or WebP photos are accepted"},400);
  await env.MEMBERS.put(key,bytes,{metadata:{mime,updatedAt:new Date().toISOString()}});
  return json(req,{ok:true});
}
// Sponsorship data is separate from members, About, and the existing payment QR.
const SPONSOR_QR="sponsor-payment-qr-v1", SPONSOR_PREFIX="sponsor-support:", SPONSOR_RATE="sponsor-rate:";
const SPONSOR_LIMIT=2*1024*1024, SPONSOR_BODY=6*1024*1024, UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
async function sponsorJSON(req,max){
  if(Number(req.headers.get("Content-Length")||0)>max)throw Error("Request too large");
  const reader=req.body?.getReader();if(!reader)throw Error("Missing request");
  let total=0,raw="";const decoder=new TextDecoder();
  while(true){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>max){await reader.cancel();throw Error("Request too large")}raw+=decoder.decode(value,{stream:true})}
  return JSON.parse(raw+decoder.decode());
}
function sponsorText(value,max,required=false){
  if(typeof value!=="string"||value.length>max)throw Error("Invalid or oversized form field");
  const t=value.trim();if(required&&!t)throw Error("Complete all required fields");return t;
}
function sponsorAttachment(file,receipt=false){
  if(file==null)return null;
  if(typeof file!=="object"||Array.isArray(file)||typeof file.data!=="string")throw Error("Invalid attachment");
  if(file.data.length>Math.ceil(SPONSOR_LIMIT/3)*4||!(/^[A-Za-z0-9+/]+={0,2}$/).test(file.data)||file.data.length%4)throw Error("Attachment must be at most 2 MB");
  const decoded=atob(file.data);if(!decoded.length||decoded.length>SPONSOR_LIMIT)throw Error("Attachment must be at most 2 MB");
  const bytes=Uint8Array.from(decoded.slice(0,16),c=>c.charCodeAt(0));
  const mime=detect(bytes)||(receipt&&decoded.startsWith("%PDF-")?"application/pdf":null);
  if(!mime||file.mime!==mime)throw Error(receipt?"Receipt must be PNG, JPEG, WebP or PDF":"Photo/logo must be PNG, JPEG or WebP");
  const fileName=sponsorText(file.name??"",120).replace(/[\x00-\x1f\x7f/\\]/g,"_")||"attachment";
  return {name:fileName,mime,data:file.data};
}
function sponsorValidate(data){
  if(!data||typeof data!=="object"||Array.isArray(data))throw Error("Invalid form");
  if(data.website)throw Error("Unable to submit form");
  if(!["sponsor","support"].includes(data.kind)||!["individual","organization"].includes(data.applicant)||!["planned","paid"].includes(data.paymentStatus))throw Error("Choose a support type and payment status");
  const fullName=sponsorText(data.fullName,120,true),organizationName=data.applicant==="organization"?sponsorText(data.organizationName,150,true):"";
  const phone=sponsorText(data.phone,40,true),email=sponsorText(data.email??"",160);
  if(phone.length<5||!/[0-9]/.test(phone)||!/^[-+0-9().\s]+$/.test(phone))throw Error("Enter a valid contact number");
  if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error("Enter a valid email");
  const country=sponsorText(data.country,100,true),purpose=sponsorText(data.purpose,1000,true),message=sponsorText(data.message??"",1500);
  if(!["NPR","JPY","KRW","MYR","USD"].includes(data.currency))throw Error("Choose a supported currency");
  const amount=data.amount===""||data.amount==null?null:Number(data.amount);
  if((amount===null&&(data.kind==="support"||data.paymentStatus==="paid"))||(amount!==null&&(!Number.isFinite(amount)||amount<=0||amount>100000000)))throw Error("Enter a valid positive amount");
  if(data.consent!==true)throw Error("Please confirm the information and privacy notice");
  const identity=sponsorAttachment(data.identity),receipt=sponsorAttachment(data.receipt,true);
  if(data.paymentStatus==="paid"&&!receipt)throw Error("Attach the payment receipt");
  return {kind:data.kind,applicant:data.applicant,fullName,organizationName,phone,email,country,currency:data.currency,amount,paymentStatus:data.paymentStatus,purpose,message,identity,receipt};
}
const sponsorSummary=r=>({id:r.id,createdAt:r.createdAt,status:r.status,kind:r.kind,applicant:r.applicant,name:r.organizationName||r.fullName,currency:r.currency,amount:r.amount,paymentStatus:r.paymentStatus});
async function sponsorSubmit(req,env,ctx){
  if(req.headers.get("Origin")!==SITE)return json(req,{error:"Origin not allowed"},403);
  if(!env.OWNER_KEY||env.OWNER_KEY.length<32)return json(req,{error:"Service unavailable"},503);
  if(!(req.headers.get("Content-Type")||"").toLowerCase().startsWith("application/json"))return json(req,{error:"Invalid content type"},415);
  // Best-effort short-lived IP throttle; never stores a raw IP address.
  const hour=Math.floor(Date.now()/3600000),ip=req.headers.get("CF-Connecting-IP")||"unknown";
  const digest=hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(env.OWNER_KEY+"|sponsor|"+hour+"|"+ip)));
  const rateKey=SPONSOR_RATE+digest,count=Number(await env.MEMBERS.get(rateKey)||0);
  if(count>=5)return json(req,{error:"Too many submissions. Please try later."},429);
  const data=sponsorValidate(await sponsorJSON(req,SPONSOR_BODY));
  const record={id:crypto.randomUUID(),createdAt:new Date().toISOString(),status:"pending",...data};
  await env.MEMBERS.put(rateKey,String(count+1),{expirationTtl:3600});
  await env.MEMBERS.put(SPONSOR_PREFIX+record.id,JSON.stringify(record),{metadata:sponsorSummary(record)});
  if(ctx?.waitUntil)ctx.waitUntil(notifySponsorOwners(env).catch(()=>{}));
  return json(req,{ok:true,reference:record.id},201);
}
async function sponsorList(req,env){
  const cursor=new URL(req.url).searchParams.get("cursor");
  if(cursor&&cursor.length>2048)return json(req,{error:"Invalid cursor"},400);
  const page=await env.MEMBERS.list({prefix:SPONSOR_PREFIX,limit:30,...(cursor?{cursor}:{})});
  const submissions=page.keys.filter(x=>x.metadata&&UUID.test(x.name.slice(SPONSOR_PREFIX.length))).map(x=>x.metadata).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  return json(req,{submissions,cursor:page.list_complete?null:page.cursor});
}
async function sponsorRecord(req,env,id){
  if(!UUID.test(id))return json(req,{error:"Not found"},404);
  const key=SPONSOR_PREFIX+id,record=await env.MEMBERS.get(key,"json");
  if(!record)return json(req,{error:"Not found"},404);
  if(req.method==="GET")return json(req,record);
  if(req.method==="PUT"){
    const update=await sponsorJSON(req,2048);
    if(!["pending","approved","rejected"].includes(update.status))return json(req,{error:"Invalid status"},400);
    record.status=update.status;record.reviewedAt=new Date().toISOString();
    await env.MEMBERS.put(key,JSON.stringify(record),{metadata:sponsorSummary(record)});
    return json(req,record);
  }
  return json(req,{error:"Not found"},404);
}

const PUSH_KEYS="sponsor-owner-vapid-v1", PUSH_PREFIX="sponsor-owner-push:";
const utf8=s=>new TextEncoder().encode(s);
const b64u=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
function unb64u(s){if(typeof s!=="string"||!/^[A-Za-z0-9_-]+$/.test(s)||s.length>2048)throw Error("Invalid push key");return Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0))}
function joinBytes(...arrays){const result=new Uint8Array(arrays.reduce((n,a)=>n+a.length,0));let at=0;for(const a of arrays){result.set(a,at);at+=a.length}return result}
let keyPromise;
async function pushKeys(env,create=false){
 const current=await env.MEMBERS.get(PUSH_KEYS,"json");if(current||!create)return current;
 if(!keyPromise)keyPromise=(async()=>{const keys=/** @type {CryptoKeyPair} */ (await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]));const record={publicKey:b64u(/** @type {ArrayBuffer} */ (await crypto.subtle.exportKey("raw",keys.publicKey))),privateKey:await crypto.subtle.exportKey("jwk",keys.privateKey)};await env.MEMBERS.put(PUSH_KEYS,JSON.stringify(record));return record})().finally(()=>{keyPromise=null});
 return keyPromise;
}
function validatePush(subscription){
 if(!subscription||typeof subscription.endpoint!=="string"||subscription.endpoint.length>2000)throw Error("Invalid push endpoint");
 const u=new URL(subscription.endpoint),h=u.hostname;
 if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash||!(h==="fcm.googleapis.com"||h==="android.googleapis.com"||h==="updates.push.services.mozilla.com"||h.endsWith(".push.services.mozilla.com")||h==="web.push.apple.com"||h.endsWith(".push.apple.com")||h.endsWith(".notify.windows.com")||h.endsWith(".wns.windows.com")))throw Error("Unsupported push provider");
 const key=unb64u(subscription.keys?.p256dh),auth=unb64u(subscription.keys?.auth);
 if(key.length!==65||key[0]!==4||auth.length!==16)throw Error("Invalid push subscription keys");
 return {endpoint:u.href,keys:{p256dh:subscription.keys.p256dh,auth:subscription.keys.auth}};
}
async function pushId(sub){return hex(await crypto.subtle.digest("SHA-256",utf8(sub.endpoint)))}
async function hkdf(ikm,salt,info,length){const key=await crypto.subtle.importKey("raw",ikm,"HKDF",false,["deriveBits"]);return new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt,info},key,length*8))}
async function encryptPush(sub,payload){
 const client=unb64u(sub.keys.p256dh),auth=unb64u(sub.keys.auth),ephemeral=/** @type {CryptoKeyPair} */ (await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]));
 const server=new Uint8Array(/** @type {ArrayBuffer} */ (await crypto.subtle.exportKey("raw",ephemeral.publicKey))),publicKey=await crypto.subtle.importKey("raw",client,{name:"ECDH",namedCurve:"P-256"},false,[]);
 // Web Crypto ECDH parameters use public (CryptoKey). Keep this as a named object for structural typing.
 const ecdhParams={name:"ECDH",public:publicKey};
 const secret=new Uint8Array(await crypto.subtle.deriveBits(ecdhParams,ephemeral.privateKey,256));
 const ikm=await hkdf(secret,auth,joinBytes(utf8("WebPush: info\0"),client,server),32),salt=crypto.getRandomValues(new Uint8Array(16));
 const cek=await hkdf(ikm,salt,utf8("Content-Encoding: aes128gcm\0"),16),nonce=await hkdf(ikm,salt,utf8("Content-Encoding: nonce\0"),12);
 const aes=await crypto.subtle.importKey("raw",cek,"AES-GCM",false,["encrypt"]),cipher=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce},aes,joinBytes(utf8(payload),new Uint8Array([2]))));
 const header=new Uint8Array(21);header.set(salt);new DataView(header.buffer).setUint32(16,4096);header[20]=server.length;
 return joinBytes(header,server,cipher);
}
async function sendOwnerPush(subscription,keys,test=false){
 const sub=validatePush(subscription),aud=new URL(sub.endpoint).origin,now=Math.floor(Date.now()/1000);
 const claim=b64u(utf8(JSON.stringify({typ:"JWT",alg:"ES256"})))+"."+b64u(utf8(JSON.stringify({aud,exp:now+3600,sub:SITE+"/ROCK_ESPORTS.NPL/"})));
 const signingKey=await crypto.subtle.importKey("jwk",keys.privateKey,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]),signature=b64u(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},signingKey,utf8(claim)));
 const body=await encryptPush(sub,JSON.stringify({type:test?"sponsorship-test":"sponsorship-received"}));
 return fetch(sub.endpoint,{method:"POST",redirect:"error",headers:{Authorization:"vapid t="+claim+"."+signature+", k="+keys.publicKey,"Content-Type":"application/octet-stream","Content-Encoding":"aes128gcm",TTL:"1800",Urgency:"normal"},body});
}
async function notifySponsorOwners(env){
 const keys=await pushKeys(env);if(!keys)return;
 const page=await env.MEMBERS.list({prefix:PUSH_PREFIX,limit:10});
 await Promise.allSettled(page.keys.map(async entry=>{
  const saved=await env.MEMBERS.get(entry.name,"json");if(!saved)return;
  const response=await sendOwnerPush(saved.subscription,keys);
  if([404,410].includes(response.status))await env.MEMBERS.delete(entry.name);
 }));
}
async function sponsorPushAdmin(req,env){
 if(req.method==="GET"){const keys=await pushKeys(env),page=await env.MEMBERS.list({prefix:PUSH_PREFIX,limit:10});return json(req,{publicKey:keys?.publicKey||"",devices:page.keys.map(x=>({id:x.name.slice(PUSH_PREFIX.length),label:x.metadata?.label||"Owner device",createdAt:x.metadata?.createdAt||""}))});}
 if(req.method!=="POST")return json(req,{error:"Not found"},404);
 const data=await sponsorJSON(req,8192);
 if(data.action==="init"){const keys=await pushKeys(env,true);return json(req,{publicKey:keys.publicKey})}
 if(data.action==="subscribe"){
  const keys=await pushKeys(env);if(!keys||data.publicKey!==keys.publicKey)return json(req,{error:"Initialize notification setup first"},409);
  const subscription=validatePush(data.subscription),id=await pushId(subscription),label=sponsorText(data.label??"Owner device",60)||"Owner device";
  const page=await env.MEMBERS.list({prefix:PUSH_PREFIX,limit:10});if(page.keys.length>=10&&!page.keys.some(x=>x.name===PUSH_PREFIX+id))return json(req,{error:"Owner device limit reached"},409);
  const record={subscription,label,createdAt:new Date().toISOString()};await env.MEMBERS.put(PUSH_PREFIX+id,JSON.stringify(record),{metadata:{label,createdAt:record.createdAt}});return json(req,{id,ok:true});
 }
 if(!HASH.test(data.id||""))return json(req,{error:"Invalid owner device"},400);
 const key=PUSH_PREFIX+data.id;
 if(data.action==="disable"){await env.MEMBERS.delete(key);return json(req,{ok:true})}
 if(data.action==="test"){
  const saved=await env.MEMBERS.get(key,"json"),keys=await pushKeys(env);if(!saved||!keys)return json(req,{error:"Enable this device first"},404);
  const response=await sendOwnerPush(saved.subscription,keys,true);if([404,410].includes(response.status))await env.MEMBERS.delete(key);
  if(!response.ok)return json(req,{error:"Push provider did not accept the test ("+response.status+"). Enable again if expired."},502);
  return json(req,{ok:true});
 }
 return json(req,{error:"Invalid action"},400);
}

/* Private official record. Never expose the source/baseline or editor state
   to a member; members receive only the current published document pages. */
const RECORD_STORE="official-record-form-v1", RECORD_MAX=12*1024*1024;
const recordState=async env=>await env.MEMBERS.get(RECORD_STORE,"json")||{revision:"0",record:null};
function recordImage(value,max,required=false){
 if(!value&&!required)return null;
 if(typeof value!=="string"||value.length>max||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))throw Error("Invalid record image");
 return value;
}
function validateRecordModel(model){
 if(!model||!Array.isArray(model.officers)||!Array.isArray(model.members)||model.officers.length>80||model.members.length>250||!model.org||!model.cert)throw Error("Invalid record data");
 const str=(x,n=125)=>{if(typeof x!=="string"||x.length>n)throw Error("Invalid record text");return x};
 const sign=(s)=>!s?null:/^(off:[0-6]|mem:[0-3]|cert|stamp)$/.test(s)?s:recordImage(s,450000);
 const row=(x,management)=>{if(!x||!ID.test(x.id)||!(x.reference===null||Number.isInteger(x.reference)&&x.reference>=0&&x.reference<(management?7:5)))throw Error("Invalid record row");const r={id:x.id,reference:x.reference,name:str(x.name),phone:str(x.phone),email:str(x.email),signature:sign(x.signature)};if(management){r.role=str(x.role);r.roleNp=str(x.roleNp)}return r};
 const officers=model.officers.map(x=>row(x,true)),members=model.members.map(x=>row(x,false));
 if(new Set([...officers,...members].map(x=>x.id)).size!==officers.length+members.length)throw Error("Duplicate row identifier");
 const org={};for(const k of ["name","date","address","phone","email"])org[k]=str(model.org[k],k==="address"?200:125);
 const c=model.cert,cert={declaration:str(c.declaration,500),linked:c.linked===true,name:str(c.name),date:str(c.date),signature:sign(c.signature),stamp:sign(c.stamp),applied:c.applied===true};
 const history=Array.isArray(model.history)?model.history.slice(0,50).map(h=>({at:str(h.at,60),action:str(h.action,120)})):[];
 return {officers,members,org,cert,history};
}
async function recordWrite(req,env,ctx){
 if(Number(req.headers.get("Content-Length")||0)>RECORD_MAX)return json(req,{error:"Record too large"},413);
 const reader=req.body?.getReader();if(!reader)return json(req,{error:"Missing record"},400);
 const dec=new TextDecoder();let raw="",bytes=0;
 while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.length;if(bytes>RECORD_MAX){await reader.cancel();return json(req,{error:"Record too large"},413)}raw+=dec.decode(value,{stream:true})}raw+=dec.decode();
 const x=JSON.parse(raw),old=await recordState(env);
 if(x.revision!==old.revision)return json(req,{error:"Form updated in another session. Reload before publishing."},409);
 if(!Array.isArray(x.pages)||x.pages.length<1||x.pages.length>32)throw Error("Invalid published pages");
 const record={source:recordImage(x.source,1000000,true),initial:validateRecordModel(x.initial),data:validateRecordModel(x.data),pages:x.pages.map(p=>recordImage(p,1500000,true))};
 const next={revision:crypto.randomUUID(),previousRevision:old.revision,publishedAt:new Date().toISOString(),record};await env.MEMBERS.put(RECORD_STORE,JSON.stringify(next));
 // Finance is opt-in. A finance database issue must never prevent the official form from being published.
 if(env.FINANCE&&ctx?.waitUntil)ctx.waitUntil((async()=>{await syncPublishedRoster(env,old);await syncPublishedRoster(env,next)})().catch(()=>console.error("Finance roster sync delayed; Owner reconciliation required")));
 return json(req,{revision:next.revision});
}

export default {async fetch(req,env,ctx){
  const url=new URL(req.url),p=url.pathname;
  if(req.method==="OPTIONS"){
    if(req.headers.get("Origin")!==SITE)return new Response(null,{status:403});
    return new Response(null,{status:204,headers:{...headers(req),"Access-Control-Allow-Methods":"GET,PUT,POST,OPTIONS","Access-Control-Allow-Headers":"Authorization,Content-Type","Access-Control-Max-Age":"600"}});
  }
  if(!env.MEMBERS)return json(req,{error:"Member storage not configured"},503);
  try{
    if(p.startsWith("/api/finance/"))return await financeRoute(req,env,{owner,approvedDevice,recordState});
    if(req.method==="GET"&&p==="/api/sponsorship/qr")return await paymentQr(req,env,SPONSOR_QR);
    if(req.method==="POST"&&p==="/api/sponsorship/submit")return await sponsorSubmit(req,env,ctx);
    if(req.method==="GET"&&p==="/api/payment-qr")return paymentQr(req,env);
    if(req.method==="GET"&&p==="/api/about")return json(req,audienceView(await aboutState(env),false));
    if(req.method==="GET"&&(p==="/api/record-form/access"||p==="/api/record-form/member")){
      const origin=req.headers.get("Origin");if(origin&&origin!==SITE)return json(req,{error:"Origin not allowed"},403);
      if(!(await approvedDevice(req,env)))return json(req,{error:"This device is not approved"},401);
      if(p.endsWith("/access"))return json(req,{approved:true});
      const current=await recordState(env);return json(req,{revision:current.revision,pages:current.record?.pages||[]});
    }
    if(req.method==="GET"&&p==="/api/about/member"){
      const origin=req.headers.get("Origin");if(origin&&origin!==SITE)return json(req,{error:"Origin not allowed"},403);
      if(!(await approvedDevice(req,env)))return json(req,{error:"This device is not approved"},401);
      return json(req,audienceView(await aboutState(env),true));
    }
    if(req.method==="GET"&&p==="/api/members"){
      const s=await state(env);return json(req,{...s,members:s.members.filter(m=>!m.hidden)},200,"public, max-age=60");
    }
    if(req.method==="GET"&&p.startsWith("/api/portrait/"))return portrait(req,env,p.slice(14),false);
    if(p==="/health")return json(req,{ok:true,service:"official-members",ownerConfigured:typeof env.OWNER_KEY==="string"&&env.OWNER_KEY.length>=32});
    if(!p.startsWith("/api/admin"))return json(req,{error:"Not found"},404);
    // Never use the legacy site's authentication. Only the independent secret
    // configured in this Worker authorizes reads of hidden members or writes.
    const origin=req.headers.get("Origin");if(origin&&origin!==SITE)return json(req,{error:"Origin not allowed"},403);
    if(!(await owner(req,env)))return json(req,{error:"Owner authorization required"},401);
    if(p==="/api/admin/record-form"){
      if(req.method==="GET")return json(req,await recordState(env));
      if(req.method==="PUT")return await recordWrite(req,env,ctx);
    }

    if(p==="/api/admin/sponsorship/push")return await sponsorPushAdmin(req,env);
    if(p==="/api/admin/sponsorship/qr"){
      if(req.method==="GET")return await paymentQr(req,env,SPONSOR_QR);
      if(req.method==="PUT")return await savePaymentQr(req,env,SPONSOR_QR);
      if(req.method==="POST"){await env.MEMBERS.delete(SPONSOR_QR);return json(req,{ok:true})}
    }
    if(p==="/api/admin/sponsorship"&&req.method==="GET")return await sponsorList(req,env);
    if(p.startsWith("/api/admin/sponsorship/record/"))return await sponsorRecord(req,env,p.slice("/api/admin/sponsorship/record/".length));
    if(p==="/api/admin/payment-qr"){
      if(req.method==="GET")return paymentQr(req,env);
      if(req.method==="PUT")return savePaymentQr(req,env);
      if(req.method==="POST"){await env.MEMBERS.delete(PAYMENT_QR_STORE);return json(req,{ok:true})}
    }
    if(req.method==="GET"&&p==="/api/admin/about")return json(req,audienceView(await aboutState(env),true));
    if(req.method==="GET"&&p==="/api/admin/about/devices")return json(req,{devices:await deviceList(env)});
    if(req.method==="POST"&&p==="/api/admin/about/devices"){
      if(Number(req.headers.get("Content-Length")||0)>2048)return json(req,{error:"Request too large"},413);
      const raw=await req.text();if(raw.length>2048)return json(req,{error:"Request too large"},413);
      const data=JSON.parse(raw),code=data.code,label=string(data.label,100);
      if(typeof code!=="string"||!HASH.test(code))return json(req,{error:"Invalid device approval code"},400);
      let record;
      if(data.action==="approve"&&label){record={approved:true,label,approvedAt:new Date().toISOString()}}
      else if(data.action==="revoke"){record={approved:false,label:"",approvedAt:""}}
      else return json(req,{error:"Enter a device label and choose a valid action"},400);
      await env.MEMBERS.put(DEVICE_PREFIX+code,JSON.stringify(record),{metadata:record});
      return json(req,{ok:true});
    }
    if(req.method==="PUT"&&p==="/api/admin/about"){
      if(Number(req.headers.get("Content-Length")||0)>160000)return json(req,{error:"About and rules too large"},413);
      const reader=req.body?.getReader();if(!reader)return json(req,{error:"Missing About content"},400);
      const decoder=new TextDecoder();let raw="",bytes=0;
      while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.length;if(bytes>160000){await reader.cancel();return json(req,{error:"About and rules too large"},413)}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();
      const draft=JSON.parse(raw),old=await aboutState(env);
      if(draft.version!==old.version)return json(req,{error:"About or rules changed. Reload before saving."},409);
      const next=validateAbout(draft);await env.MEMBERS.put(ABOUT_STORE,JSON.stringify(next));return json(req,audienceView(next,true));
    }
    if(req.method==="GET"&&p==="/api/admin")return json(req,await state(env));
    if(req.method==="GET"&&p.startsWith("/api/admin/portrait/"))return portrait(req,env,p.slice(20),true);
    if(req.method==="POST"&&p==="/api/admin/photo"){
      const length=Number(req.headers.get("Content-Length")||0);
      if(length>MAX_IMAGE)return json(req,{error:"Photo too large"},413);
      const reader=req.body?.getReader();if(!reader)return json(req,{error:"No photo"},400);
      let chunks=[],size=0;while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>MAX_IMAGE){await reader.cancel();return json(req,{error:"Photo too large"},413)}chunks.push(value);}
      const bytes=new Uint8Array(size);let at=0;for(const c of chunks){bytes.set(c,at);at+=c.length;}
      const mime=detect(bytes);if(!mime)return json(req,{error:"Only PNG, JPEG or WebP images"},400);
      const id=hex(await crypto.subtle.digest("SHA-256",bytes));if(!(await env.MEMBERS.get("photo:"+id,"arrayBuffer")))await env.MEMBERS.put("photo:"+id,bytes,{metadata:{mime}});
      return json(req,{photo:id},201);
    }
    if(req.method==="PUT"&&p==="/api/admin"){
      if(Number(req.headers.get("Content-Length")||0)>256000)return json(req,{error:"Roster too large"},413);
      const raw=await req.text();if(raw.length>256000)return json(req,{error:"Roster too large"},413);
      const data=JSON.parse(raw),old=await state(env);
      if(data.version!==old.version)return json(req,{error:"Roster changed. Back up your draft and reload before publishing."},409);
      const next=validate(data);await env.MEMBERS.put(STORE,JSON.stringify(next));
      return json(req,next);
    }
    return json(req,{error:"Not found"},404);
  }catch(e){return json(req,{error:e instanceof SyntaxError?"Invalid JSON":String(e.message||"Request failed").slice(0,200)},400);}
}};
