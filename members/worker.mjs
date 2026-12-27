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
async function paymentQr(req,env){
  const file=await env.MEMBERS.getWithMetadata(PAYMENT_QR_STORE,"arrayBuffer");
  if(!file.value)return new Response(null,{status:204,headers:headers(req)});
  return new Response(file.value,{headers:{...headers(req),"Content-Type":file.metadata.mime}});
}
async function savePaymentQr(req,env){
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
  await env.MEMBERS.put(PAYMENT_QR_STORE,bytes,{metadata:{mime,updatedAt:new Date().toISOString()}});
  return json(req,{ok:true});
}
export default {async fetch(req,env){
  const url=new URL(req.url),p=url.pathname;
  if(req.method==="OPTIONS"){
    if(req.headers.get("Origin")!==SITE)return new Response(null,{status:403});
    return new Response(null,{status:204,headers:{...headers(req),"Access-Control-Allow-Methods":"GET,PUT,POST,OPTIONS","Access-Control-Allow-Headers":"Authorization,Content-Type","Access-Control-Max-Age":"600"}});
  }
  if(!env.MEMBERS)return json(req,{error:"Member storage not configured"},503);
  try{
    if(req.method==="GET"&&p==="/api/payment-qr")return paymentQr(req,env);
    if(req.method==="GET"&&p==="/api/about")return json(req,audienceView(await aboutState(env),false));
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
