import "./banner.js";
import {API} from "./config.js";
const $=id=>document.getElementById(id), $all=s=>[...document.querySelectorAll(s)];
const preview=$("preview");let token="",roster={version:"0",speed:5,rotation:20,members:[]},selected="",demo=false,busy=false,frame=null,frameReady=null;
const fields=$all("[data-field]");
const status=(text)=>$("status").textContent=text,photoStatus=text=>$("photoStatus").textContent=text;
const current=()=>roster.members.find(m=>m.id===selected);
const id=()=>crypto.randomUUID?.()||"m-"+Date.now()+"-"+Math.random().toString(36).slice(2);
const clone=x=>JSON.parse(JSON.stringify(x));
function blank(){return{id:id(),name:"",role:"",pubg:"",uid:"",joined:"",location:"",country:"NP",nationality:"NP",photo:"",hidden:false,zoom:1,x:0,y:0};}
const countries="AF AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR IO BN BG BF BI KH CM CA CV KY CF TD CL CN CO KM CG CD CK CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE ET FK FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GN GW GY HT HN HK HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW KN LC MF PM VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA SS ES LK SD SR SZ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UY UZ VU VA VE VN VG VI WF EH YE ZM ZW".split(" ");
const names=typeof Intl.DisplayNames==="function"?new Intl.DisplayNames(["en"],{type:"region"}):null;
for(const s of $all("select[data-field]")){s.append(new Option("None",""));for(const c of countries.sort((a,b)=>(names?.of(a)||a).localeCompare(names?.of(b)||b))){s.append(new Option(String.fromCodePoint(...[...c].map(x=>127397+x.charCodeAt(0)))+" "+(names?.of(c)||c),c));}}
async function api(path,options={}){
 const h={...(options.headers||{}),Authorization:"Bearer "+token};
 const response=await fetch(API+path,{...options,headers:h,credentials:"omit",cache:"no-store"});
 if(!response.ok){let err;try{err=(await response.json()).error}catch{}throw Error(err||"Server error "+response.status)}
 return response;
}
function setBusy(value){busy=value;for(const el of [$("add"),$("save"),$("backup"),$("restore"),$("delete"),$("logout"),$("photo"),$("cutout"),$("undo"),$("clearPhoto"),$("previewAll")])el.disabled=value;for(const f of fields)f.disabled=value;}
function showEditor(){ $("login").hidden=true;$("editor").hidden=false;$("demoNotice").hidden=!demo;$("save").textContent=demo?"SAVE DEMO (LOCAL ONLY)":"SAVE & PUBLISH";$("speed").value=roster.speed;$("rotation").value=roster.rotation;select(roster.members[0]?.id||"");}
function list(){
 const box=$("list");box.replaceChildren();$("count").textContent=roster.members.length;
 roster.members.forEach((m,i)=>{
   const row=document.createElement("div");row.className="member"+(m.id===selected?" active":"");
   const pick=document.createElement("button");pick.type="button";pick.className="pick";pick.textContent=m.name||"New member";
   const role=document.createElement("small");role.textContent=(m.role||"Set position")+(m.hidden?" · Hidden":"");pick.append(role);pick.onclick=()=>{if(!busy)select(m.id)};
   row.append(pick);
   for(const [symbol,delta] of [["↑",-1],["↓",1]]){const b=document.createElement("button");b.type="button";b.className="order";b.textContent=symbol;b.setAttribute("aria-label","Move member "+(delta<0?"up":"down"));b.disabled=i+delta<0||i+delta>=roster.members.length;b.onclick=()=>{if(busy)return;const j=i+delta;[roster.members[i],roster.members[j]]=[roster.members[j],roster.members[i]];list();status("Order changed. Save to publish.")};row.append(b)}
   box.append(row);
 });
}
function updatePreview(all=false){
 const m=current(), members=all?roster.members.filter(x=>!x.hidden):m?[{...m,hidden:false}]:[];
 preview.setRoster({speed:roster.speed,rotation:roster.rotation,demo,members:members.map(x=>({...x,name:x.name||"NEW MEMBER",role:x.role||"SET POSITION"}))});
}
async function readData(blob){return new Promise((resolve,reject)=>{let r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob);});}
async function ensurePhoto(m){
 if(!m||m.photoData||!m.photo||demo)return;
 try{const r=await api("/api/admin/portrait/"+m.photo);m.photoData=await readData(await r.blob());if(current()?.id===m.id)updatePreview();}
 catch{if(current()?.id===m.id)photoStatus("Stored portrait unavailable. Upload a replacement.");}
}
function select(value){
 selected=value;const m=current();$("form").hidden=!m;list();
 if(m){for(const el of fields){const v=m[el.dataset.field];if(el.type==="checkbox")el.checked=!!v;else el.value=v??"";}$("photo").value="";photoStatus("");ensurePhoto(m);}
 updatePreview();
}
for(const el of fields)el.addEventListener("input",()=>{const m=current();if(!m)return;const f=el.dataset.field;m[f]=el.type==="checkbox"?el.checked:el.type==="range"?Number(el.value):el.value;if(["name","role","hidden"].includes(f))list();updatePreview();status("Draft changed. Save to publish.");});
for(const f of ["speed","rotation"])$(f).addEventListener("change",()=>{let el=$(f);roster[f]=Math.min(Number(el.max),Math.max(Number(el.min),Number(el.value)||Number(el.min)));el.value=roster[f];updatePreview();status("Animation settings changed.");});
$("loginForm").addEventListener("submit",async e=>{e.preventDefault();if(!API){$("loginStatus").textContent="Cloudflare must be configured before owner access can be enabled.";return}token=$("key").value;$("key").value="";$("loginStatus").textContent="Checking owner access…";try{roster=await (await api("/api/admin")).json();showEditor()}catch(e){token="";$("loginStatus").textContent=e.message;}});
$("add").onclick=()=>{if(roster.members.length>=250){status("Roster limit: 250.");return;}const m=blank();roster.members.push(m);select(m.id);fields[0].focus();status("New member added to draft.");};
$("delete").onclick=()=>{const m=current();if(!m)return;if(!confirm("Remove "+(m.name||"this member")+" from the draft? Changes publish only after Save."))return;const i=roster.members.indexOf(m);roster.members.splice(i,1);select(roster.members[Math.min(i,roster.members.length-1)]?.id||"");status("Member removed from draft.");};
$("logout").onclick=()=>{token="";roster={version:"0",speed:5,rotation:20,members:[]};selected="";preview.setRoster({members:[]});$("editor").hidden=true;$("login").hidden=false;$("loginStatus").textContent="Owner control locked.";};
$("previewAll").onclick=()=>updatePreview(true);
function loadImage(src){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error("Unable to read image"));im.src=src;});}
async function compress(src){
 const image=await loadImage(src);let max=920;
 while(max>=220){
    const scale=Math.min(1,max/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext("2d");ctx.drawImage(image,0,0,canvas.width,canvas.height);
    for(const q of [.88,.76,.64,.5]){const b=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",q));if(b&&b.size<=230000){const s=await readData(b);canvas.width=canvas.height=1;return s}}
    canvas.width=canvas.height=1;max=Math.floor(max*.75);
 }
 throw Error("Photo couldn't be reduced to the upload limit. Use a smaller image.");
}
async function ensureFrame(){
 if(frameReady)return frameReady;
 frame=document.createElement("iframe");frame.hidden=true;frame.src=new URL("../roster/cutout.html",import.meta.url).href;frame.title="On-device portrait processing";
 const srcOrigin=location.origin;
 frameReady=new Promise((resolve,reject)=>{const t=setTimeout(()=>{window.removeEventListener("message",listen);frame.remove();frameReady=null;reject(Error("AI model unavailable."))},12000);function listen(e){if(e.source===frame.contentWindow&&e.origin===srcOrigin&&e.data?.type==="ROCK_CUTOUT_READY"){clearTimeout(t);window.removeEventListener("message",listen);resolve(frame)}}window.addEventListener("message",listen);document.body.append(frame)});
 return frameReady;
}
async function cutout(src){
 const f=await ensureFrame(),identifier=id();
 return new Promise((resolve,reject)=>{const tm=setTimeout(()=>{window.removeEventListener("message",listen);f.remove();frameReady=null;reject(Error("AI took too long. Original preserved."))},90000);function listen(e){if(e.source!==f.contentWindow||e.origin!==location.origin||e.data?.type!=="ROCK_CUTOUT_DONE"||e.data.id!==identifier)return;window.removeEventListener("message",listen);clearTimeout(tm);e.data.photo?resolve(e.data.photo):reject(Error(e.data.error||"AI cutout failed"))}window.addEventListener("message",listen);f.contentWindow.postMessage({type:"ROCK_CUTOUT",id:identifier,photo:src},location.origin)});
}
async function applyCutout(m){
 if(!m.photoData)return;
 if(!m.originalPhoto)m.originalPhoto=m.photoData;
 photoStatus("Removing background on device… First-use model download may take time.");
 try{m.photoData=await compress(await cutout(m.originalPhoto));m.dirtyPhoto=true;updatePreview();photoStatus("Background removed. Check the preview; restore original if needed.")}
 catch(e){photoStatus(e.message+" You can use the original or a transparent PNG.")}
}
$("photo").addEventListener("change",async e=>{
 const m=current(),file=e.target.files?.[0];if(!m||!file)return;
 if(file.size>30*1024*1024){photoStatus("Choose a photo under 30 MB.");return}
 setBusy(true);photoStatus("Preparing and compressing photo…");
 try{m.photoData=await compress(await readData(file));m.originalPhoto=m.photoData;m.dirtyPhoto=true;updatePreview();await applyCutout(m);status("Photo changed in draft.");}
 catch(e){photoStatus(e.message);}
 finally{setBusy(false);}
});
$("cutout").onclick=async()=>{const m=current();if(!m?.photoData){photoStatus("Upload a photo first.");return;}setBusy(true);try{await applyCutout(m)}finally{setBusy(false)}};
$("undo").onclick=()=>{const m=current();if(!m?.originalPhoto){photoStatus("No original available in this editing session.");return;}m.photoData=m.originalPhoto;m.dirtyPhoto=true;updatePreview();photoStatus("Original restored.")};
$("clearPhoto").onclick=()=>{const m=current();if(!m)return;delete m.photoData;delete m.originalPhoto;m.photo="";m.dirtyPhoto=false;updatePreview();photoStatus("Photo removed from draft.");};
function check(){for(const m of roster.members){if(!m.name.trim()||!m.role.trim())throw Error("Every member must have a name and position.");}}
function publicShape(m){const {photoData,originalPhoto,dirtyPhoto,...row}=m;return row}
$("save").onclick=async()=>{
 try{check();}catch(e){status(e.message);return}
 if(demo){status("Demo saved for this open page only. No request or publication made.");updatePreview(true);return}
 if(!confirm("Publish the visible member details and photos to the public website?"))return;
 setBusy(true);
 try{
    for(const [i,m] of roster.members.entries())if(m.dirtyPhoto&&m.photoData){
      status("Uploading compressed photo "+(i+1)+" / "+roster.members.length+"…");const blob=await (await fetch(m.photoData)).blob();
      const result=await (await api("/api/admin/photo",{method:"POST",body:blob,headers:{"Content-Type":blob.type}})).json();m.photo=result.photo;m.dirtyPhoto=false;}
    status("Saving member roster…");const saved=await (await api("/api/admin",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({...roster,members:roster.members.map(publicShape)})})).json();
    roster.version=saved.version;status("Published successfully. Allow about a minute for Cloudflare propagation/cache.");updatePreview(true);
 }catch(e){status("Not published: "+e.message+" Your draft remains open.");}finally{setBusy(false)}
};
$("backup").onclick=async()=>{
 setBusy(true);status("Preparing backup…");
 try{const members=[];for(const m of roster.members){await ensurePhoto(m);if(m.photo&&!m.photoData)throw Error("Missing photo: "+m.name);members.push({...publicShape(m),photoData:m.photoData||"",originalPhoto:m.originalPhoto||""})}
   const blob=new Blob([JSON.stringify({type:"rock-official-members",schema:1,...roster,members},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="ROCK_OFFICIAL_MEMBERS_BACKUP.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);status("Backup generated. Store it securely; it includes hidden members.");
 }catch(e){status("Backup failed: "+e.message)}finally{setBusy(false)}
};
$("restore").onchange=async e=>{
 const file=e.target.files?.[0];e.target.value="";if(!file)return;
 try{
  if(file.size>80*1024*1024)throw Error("Backup too large.");
  const data=JSON.parse(await file.text());if(data.type!=="rock-official-members"||data.schema!==1||!Array.isArray(data.members)||data.members.length>250)throw Error("Invalid backup file.");
  if(!confirm("Replace the current draft with this backup? The public site won't change until you publish."))return;
  const restored=[];
  for(const m of data.members){if(!m||typeof m.name!=="string"||typeof m.role!=="string")throw Error("Invalid member.");const row=blank();for(const [k,n] of Object.entries({name:72,role:70,pubg:60,uid:24,joined:10,location:60,country:2,nationality:2})){if(typeof m[k]==="string")row[k]=m[k].slice(0,n)}row.hidden=!!m.hidden;row.zoom=Math.min(2.5,Math.max(.5,Number(m.zoom)||1));row.x=Math.min(30,Math.max(-30,Number(m.x)||0));row.y=Math.min(30,Math.max(-30,Number(m.y)||0));if(m.photoData&&/^data:image\/(webp|png|jpeg);base64,[\w+/=]+$/.test(m.photoData)&&m.photoData.length<330000){row.photoData=m.photoData;row.dirtyPhoto=true;}restored.push(row);}
  roster={version:roster.version,speed:Math.min(60,Math.max(2,Number(data.speed)||5)),rotation:Math.min(30,Math.max(3,Number(data.rotation)||20)),members:restored};$("speed").value=roster.speed;$("rotation").value=roster.rotation;select(restored[0]?.id||"");status("Backup loaded as draft; not published.");
 }catch(e){status("Restore failed: "+e.message)}
};
// Explicitly invoked for a standalone, private design test. Never starts on
// the production admin page and cannot publish to any remote service.
export function startDemo(data){demo=true;token="";roster=clone(data);showEditor();}
if(!API)$("loginStatus").textContent="Setup pending: dedicated Cloudflare Worker must be deployed and its URL configured. No Supabase is used.";
