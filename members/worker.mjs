/* Dedicated Cloudflare Worker. Bind KV as MEMBERS and a high-entropy
   secret as OWNER_KEY. No dependency on the existing website backend. */
const SITE="https://rockesprortsofficial-dot.github.io", STORE="members-v1";
const ABOUT_STORE="about-rules-v1";
const MAX=250, MAX_IMAGE=240000, HASH=/^[a-f0-9]{64}$/, ID=/^[a-zA-Z0-9_-]{1,80}$/;
const empty=()=>({version:"0",speed:5,rotation:20,members:[]});
const emptyAbout=()=>({version:"0",profile:{aboutText:"",visionTag:"",visionTitle:"",visionText:""},rulesTitle:"RULES & REGULATIONS",rules:[]});
const aboutState=async env=>await env.MEMBERS.get(ABOUT_STORE,"json")||emptyAbout();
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
    return {title,body};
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
export default {async fetch(req,env){
  const url=new URL(req.url),p=url.pathname;
  if(req.method==="OPTIONS"){
    if(req.headers.get("Origin")!==SITE)return new Response(null,{status:403});
    return new Response(null,{status:204,headers:{...headers(req),"Access-Control-Allow-Methods":"GET,PUT,POST,OPTIONS","Access-Control-Allow-Headers":"Authorization,Content-Type","Access-Control-Max-Age":"600"}});
  }
  if(!env.MEMBERS)return json(req,{error:"Member storage not configured"},503);
  try{
    if(req.method==="GET"&&p==="/api/about")return json(req,await aboutState(env),200,"public, max-age=60");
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
    if(req.method==="GET"&&p==="/api/admin/about")return json(req,await aboutState(env));
    if(req.method==="PUT"&&p==="/api/admin/about"){
      if(Number(req.headers.get("Content-Length")||0)>160000)return json(req,{error:"About and rules too large"},413);
      const reader=req.body?.getReader();if(!reader)return json(req,{error:"Missing About content"},400);
      const decoder=new TextDecoder();let raw="",bytes=0;
      while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.length;if(bytes>160000){await reader.cancel();return json(req,{error:"About and rules too large"},413)}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();
      const draft=JSON.parse(raw),old=await aboutState(env);
      if(draft.version!==old.version)return json(req,{error:"About or rules changed. Reload before saving."},409);
      const next=validateAbout(draft);await env.MEMBERS.put(ABOUT_STORE,JSON.stringify(next));return json(req,next);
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
