/* ROCK Official Team Roster: independent static assets and local drafts only. */
(function(){
"use strict";
const section=document.getElementById("official-team-roster");
const panel=document.getElementById("rr-admin");
if(!section||!panel)return;
const q=s=>panel.querySelector(s)||section.querySelector(s);
const URLBASE=new URL("./roster/",location.href);
const MASTER=new URL("blank.webp",URLBASE).href;
const PUBLISHED=new URL("published.json",URLBASE).href;
const UPLOAD="https://github.com/rockesprortsofficial-dot/ROCK_ESPORTS.NPL/upload/main/roster";
const W=1536,H=866;
const initialTitle="ROAD TO PMNC 2027";
const defaults=[
["YAKTAL GURUNG","ROCKxYaktal","5142098736","CAPTAIN"],
["AASHISH THAPA","ROCKxAashish","5234876190","IGL"],
["BIKRAM KARKI","ROCKxKiller","5176984321","ASSAULTER"],
["SUJAN MAGAR","ROCKxZen","5301749652","SUPPORT"],
["NIRAJ SHRESTHA","ROCKxNano","5156374928","FRAGGER"],
["AMIT YANGSOBA","ROCKxAmit","5866088553","OPTIONAL"]
];
// Coordinates are measured against the supplied, unmodified 1536 x 866 master.
const cards=[
{l:29,r:275,head:[103,210],role:[128,234],name:[48,256],pubg:[78,262],uid:[60,256],color:"#ffce36"},
{l:283,r:521,head:[345,451],role:[399,474],name:[299,507],pubg:[327,509],uid:[311,507],color:"#37dfff"},
{l:528,r:764,head:[590,699],role:[625,734],name:[543,750],pubg:[571,752],uid:[553,751],color:"#37dfff"},
{l:776,r:1014,head:[841,949],role:[868,978],name:[792,999],pubg:[817,1001],uid:[800,1001],color:"#37dfff"},
{l:1023,r:1262,head:[1086,1199],role:[1112,1232],name:[1036,1249],pubg:[1065,1250],uid:[1048,1249],color:"#37dfff"},
{l:1275,r:1516,head:[1338,1454],role:[1369,1483],name:[1291,1500],pubg:[1317,1503],uid:[1300,1501],color:"#d771ff"}
];
function today(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}
function validDate(d){if(typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;const v=new Date(d+"T00:00:00Z");return Number.isFinite(v.getTime())&&v.toISOString().slice(0,10)===d;}
const dateFile=d=>"roster-"+d+".json";
const emptyPlayer=i=>({name:"",pubg:"",uid:"",role:defaults[i][3],photo:null,zoom:1,x:0,y:0});
const blank=(date=today())=>({version:2,date,title:initialTitle,players:defaults.map((_,i)=>emptyPlayer(i))});
const hasDetails=p=>!!(p.photo||p.name.trim()||p.pubg.trim()||p.uid.trim());
const complete=p=>!!(p.photo&&p.name.trim()&&p.pubg.trim()&&/^\d{5,24}$/.test(p.uid.trim())&&p.role.trim());
function historyManifest(raw){
 if(!raw||typeof raw!=="object")throw Error("Invalid publication index");
 if(raw.version===1){if(raw.sample===true)return {version:2,records:[]};if(raw.sample===false&&imageOK(raw.image))return {version:2,records:[],legacy:raw.image};throw Error("Invalid previous publication");}
 if(raw.version!==2||!Array.isArray(raw.records))throw Error("Invalid history index");
 const seen=new Set(),records=[];
 for(const rec of raw.records){if(!rec||!validDate(rec.date)||rec.file!==dateFile(rec.date)||seen.has(rec.date))throw Error("Invalid or duplicate history date");seen.add(rec.date);records.push({date:rec.date,file:rec.file});}
 records.sort((a,b)=>b.date.localeCompare(a.date));
 const out={version:2,records};if(raw.legacy!==undefined){if(!imageOK(raw.legacy))throw Error("Invalid older publication");out.legacy=raw.legacy;}return out;
}
function addHistory(manifest,date){if(!validDate(date))throw Error("Invalid roster date");const out=historyManifest(manifest);out.records=out.records.filter(x=>x.date!==date);out.records.push({date,file:dateFile(date)});out.records.sort((a,b)=>b.date.localeCompare(a.date));return out;}

let state=blank(),active=0,master=null,photos=Array(6).fill(null),beforeCutout=Array(6).fill(null),cutoutBusy=false,editing=false,ready=false,restored=false,loadSerial=0,photoBusy=0,switching=false,pending=null,revision=0,autoTimer=null,saveQueue=Promise.resolve();
const canvas=q("#rr-canvas"),pub=q("#rr-public"),status=q("#rr-status"),ui=q("#rr-editor");
const say=(text)=>{status.textContent=text};
const owner=()=>{const b=document.getElementById("adminNavButton");return !!b&&!b.hidden};
const loadImage=src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error("Image could not be opened"));im.src=src;});
const imageOK=s=>typeof s==="string"&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)&&s.length<7000000;
function ownerChanged(){
 if(!owner()&&editing){clearTimeout(autoTimer);autoTimer=null;editing=false;ui.hidden=true;canvas.hidden=true;loadSerial++;state=blank();photos.fill(null);beforeCutout.fill(null);restored=false;resetPending();say("Owner sign-in required.");}
}
const admin=document.getElementById("adminNavButton");
if(admin)new MutationObserver(ownerChanged).observe(admin,{attributes:true,attributeFilter:["hidden"]});
ownerChanged();
let publicLoading=null,manifest={version:2,records:[]},publicSerial=0;
async function fetchManifest(){const resp=await fetch(PUBLISHED,{cache:"no-cache"});if(!resp.ok)throw Error("Could not load publication history");return historyManifest(await resp.json());}
function emptyPublic(message="No roster published yet • Empty slots"){pub.src=MASTER;q("#rr-caption").textContent=message;}
async function selectPublic(date){
 const serial=++publicSerial;
 if(!date){emptyPublic();return;}
 q("#rr-caption").textContent="Loading roster…";
 try{
  let uri;
  if(date==="legacy"){uri=manifest.legacy;if(!uri)throw Error();}
  else {
   const rec=manifest.records.find(r=>r.date===date);if(!rec)throw Error();
   const res=await fetch(new URL(rec.file,URLBASE),{cache:"no-cache"});
   if(!res.ok)throw Error("Roster file unavailable");
   const raw=await res.json();if(raw.version!==2||raw.date!==date||!imageOK(raw.image))throw Error("Invalid roster file");
   uri=raw.image;
  }
  await loadImage(uri);if(serial!==publicSerial)return;
  pub.src=uri;q("#rr-caption").textContent=date==="legacy"?"Earlier official roster • date not recorded":"Official team roster • "+date;
 }catch(_){if(serial===publicSerial)emptyPublic("Selected roster is unavailable. Choose another date or refresh after deployment.");}
}
async function publicLoad(){
 ++publicSerial;
 try{
  manifest=await fetchManifest();
  const select=q("#rr-public-date");select.replaceChildren();
  for(const [i,rec] of manifest.records.entries()){const opt=new Option((i===0?"Latest • ":"")+rec.date,rec.date);select.add(opt);}
  if(manifest.legacy)select.add(new Option("Earlier roster (undated)","legacy"));
  const selected=manifest.records[0]?.date||(manifest.legacy?"legacy":"");
  q("#rr-public-history").hidden=!selected;
  if(selected){select.value=selected;await selectPublic(selected);}else emptyPublic();
 }catch(_){q("#rr-public-history").hidden=true;emptyPublic("Publication history unavailable • empty template");}
}
q("#rr-public-date").addEventListener("change",e=>selectPublic(e.target.value));
window.rockRosterPublicLoad=()=>{if(!publicLoading)publicLoading=publicLoad().finally(()=>{publicLoading=null});return publicLoading;};
function db(){return new Promise((res,rej)=>{const req=indexedDB.open("rock-official-roster-v1",1);req.onupgradeneeded=()=>req.result.createObjectStore("drafts");req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error);});}
async function getDraftKey(key){const d=await db();try{return await new Promise((res,rej)=>{const r=d.transaction("drafts","readonly").objectStore("drafts").get(key);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}finally{d.close()}}
async function draftRead(date){const saved=await getDraftKey("owner:"+date);return saved||null;}
async function allDraftDates(){const d=await db();try{return await new Promise((res,rej)=>{const r=d.transaction("drafts","readonly").objectStore("drafts").getAllKeys();r.onsuccess=()=>res(r.result.filter(k=>typeof k==="string"&&k.startsWith("owner:")).map(k=>k.slice(6)).filter(validDate).sort((a,b)=>b.localeCompare(a)));r.onerror=()=>rej(r.error);});}finally{d.close();}}
async function refreshDraftDates(){const select=q("#rr-draft-dates");if(!owner())return;let dates=[];try{dates=await allDraftDates()}catch(_){}select.replaceChildren(new Option("Choose saved date",""));for(const date of dates)select.add(new Option(date,date));if(dates.includes(state.date))select.value=state.date;}
async function draftSave(notify=true){
 if(!owner()||!editing)return;
 clearTimeout(autoTimer);autoTimer=null;
 const snapshot=JSON.parse(JSON.stringify(state)),version=revision;
 const work=saveQueue.catch(()=>{}).then(async()=>{
  const d=await db();try{await new Promise((res,rej)=>{const t=d.transaction("drafts","readwrite");t.objectStore("drafts").put(snapshot,"owner:"+snapshot.date);t.oncomplete=res;t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error);});}finally{d.close()}
 });
 saveQueue=work;await work;
 if(owner()&&editing&&state.date===snapshot.date&&version===revision){await refreshDraftDates();if(notify)say("Draft saved for "+snapshot.date+" on this device.");}
}
function noteEdit(){
 revision++;resetPending();
 clearTimeout(autoTimer);
 autoTimer=setTimeout(()=>{autoTimer=null;draftSave(false).catch(()=>{if(owner()&&editing)say("Autosave failed. Use Save Draft or Download Backup.");});},400);
}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&owner()&&editing&&autoTimer)draftSave(false).catch(()=>{});});
const bounded=(v,min,max,fallback)=>Number.isFinite(+v)?Math.min(max,Math.max(min,+v)):fallback;
function validate(s,dateHint=state.date){
 if(!s||![1,2].includes(s.version)||!Array.isArray(s.players)||s.players.length!==6)throw new Error("Invalid roster backup");
 const safe=(v,n)=>typeof v==="string"?v.slice(0,n):"";
 const date=s.version===2?s.date:dateHint;if(!validDate(date))throw Error("Invalid roster date");
 return {version:2,date,title:safe(s.title,70)||initialTitle,players:s.players.map((p,i)=>{
  if(!p||p.empty===true)return emptyPlayer(i);
  const name=safe(p.name,60),pubg=safe(p.pubg,60),uid=safe(p.uid,24);
  return {name:s.version===1&&name===defaults[i][0]?"":name,pubg:s.version===1&&pubg===defaults[i][1]?"":pubg,uid:s.version===1&&uid===defaults[i][2]?"":uid,role:safe(p.role,24)||defaults[i][3],photo:imageOK(p.photo)?p.photo:null,zoom:bounded(p.zoom,0.45,3,1),x:bounded(p.x,-160,160,0),y:bounded(p.y,-180,180,0)};
 })};
}
async function restore(s,dateHint=state.date){const serial=loadSerial,next=validate(s,dateHint);const imgs=await Promise.all(next.players.map(async p=>{if(!p.photo)return null;try{return await loadImage(p.photo)}catch(e){p.photo=null;return null}}));if(!editing||!owner()||serial!==loadSerial)return;state=next;photos=imgs;beforeCutout.fill(null);active=0;sync();draw();}
async function oldDraftForToday(){
 if(await getDraftKey("legacy-migrated"))return null;
 const dates=await allDraftDates();if(dates.length)return null;
 const d=await getDraftKey("owner");if(!d)return null;
 const clean=validate(d,today());return clean.players.some(hasDetails)||clean.title!==initialTitle?clean:null;
}
async function markLegacyMigrated(){const d=await db();try{await new Promise((res,rej)=>{const t=d.transaction("drafts","readwrite");t.objectStore("drafts").put(true,"legacy-migrated");t.oncomplete=res;t.onerror=()=>rej(t.error);});}finally{d.close()}}
function resetPending(){pending=null;for(const id of ["rr-download-date","rr-download-index","rr-upload"])q("#"+id).hidden=true;}
async function switchDate(date){
 if(!owner()||!editing||switching||cutoutBusy)return;
 if(!validDate(date)){say("Choose a valid roster date.");return;}
 if(date===state.date){q("#rr-date").value=date;say("Editing roster for "+date);return;}
 switching=true;q("#rr-open-date").disabled=true;q("#rr-today").disabled=true;q("#rr-draft-dates").disabled=true;
 try{
  ++loadSerial;++photoBusy;
  await draftSave(false);if(!editing||!owner())return;
  const saved=await draftRead(date);if(!editing||!owner())return;
  resetPending();await restore(saved||blank(date),date);await refreshDraftDates();
  say(saved?"Opened saved draft for "+date:"New empty roster for "+date+". Previous draft kept.");
 }catch(_){say("Could not save/switch dates. Download a backup before trying again.");q("#rr-date").value=state.date;}
 finally{switching=false;q("#rr-open-date").disabled=false;q("#rr-today").disabled=false;q("#rr-draft-dates").disabled=false;}
}
q("#rr-open-date").onclick=()=>switchDate(q("#rr-date").value);
q("#rr-today").onclick=()=>{q("#rr-date").value=today();switchDate(today());};
q("#rr-draft-dates").onchange=e=>{if(e.target.value){q("#rr-date").value=e.target.value;switchDate(e.target.value);}};
function patch(c,x,y,w,h,top="#07101c",bottom="#02070d"){const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,top);g.addColorStop(1,bottom);c.fillStyle=g;c.fillRect(x,y,w,h);}
function type(c,value,x,y,w,h,{size=30,color="#fff",italic=true,outline=true,stretch=1,metal=false}={}){
 c.save();c.translate(x+w/2,y+h/2);c.textAlign="center";c.textBaseline="middle";c.font=(italic?"italic ":"")+"700 "+size+"px RosterCondensed, Arial, sans-serif";
 const tw=Math.max(1,c.measureText(value).width);c.scale(Math.min(stretch,(w-4)/tw),1);
 if(outline){c.strokeStyle="#03070b";c.lineWidth=2.4;c.lineJoin="round";c.strokeText(value,0,0);}
 if(metal){const g=c.createLinearGradient(0,-h/2,0,h/2);g.addColorStop(0,"#fff8ab");g.addColorStop(.42,"#fff44b");g.addColorStop(.55,"#e8a909");g.addColorStop(1,"#eb7d00");c.fillStyle=g;}else c.fillStyle=color;c.fillText(value,0,0);c.restore();
}
function photo(c,p,k,i){
 const im=photos[i];if(!im)return;
 const l=k.l,r=k.r,m=(l+r)/2;
 c.save();c.beginPath();c.moveTo(l+8,397);c.lineTo(l+34,373);c.lineTo(r-29,373);c.lineTo(r-8,397);c.lineTo(r-8,628);c.lineTo(r-22,628);c.lineTo(r-45,601);c.lineTo(l+50,601);c.lineTo(l+25,628);c.lineTo(l+8,628);c.closePath();c.clip();
 const zoom=Math.max((r-l-16)/im.width,227/im.height)*p.zoom;const iw=im.width*zoom,ih=im.height*zoom;
 c.drawImage(im,m-iw/2+p.x,486-ih/2+p.y,iw,ih);c.restore();
}
function drawTo(c,width,height){
 c.setTransform(width/W,0,0,height/H,0,0);c.clearRect(0,0,W,H);c.drawImage(master,0,0,W,H);
 if(state.title!==initialTitle){
 const isYearOnly=/^ROAD TO PMNC \d{4}$/.test(state.title);
 const start=isYearOnly?992:326,w=isYearOnly?229:900;
 for(let y=218;y<305;y++){const opacity=Math.min(1,(y-218)/7,(305-y)/6),v=Math.round(35-(y-218)*.19),g=c.createLinearGradient(start-5,0,start+w+5,0),col="rgba(6,"+v+",45,"+opacity+")";g.addColorStop(0,"rgba(6,"+v+",45,0)");g.addColorStop(.025,col);g.addColorStop(.975,col);g.addColorStop(1,"rgba(6,"+v+",45,0)");c.fillStyle=g;c.fillRect(start-5,y,w+10,1);}
 type(c,isYearOnly?state.title.slice(-4):state.title,start+2,226,w-4,70,{size:77,metal:true,stretch:isYearOnly?1.65:1.3});
 }
 state.players.forEach((p,i)=>{
 const k=cards[i],a=defaults[i];if(photos[i])photo(c,p,k,i);
 if(p.role!==a[3]){const b=k.role;patch(c,b[0],608,b[1]-b[0],26,i===0?"#ffd340":i===5?"#7d149a":"#075180",i===0?"#e4ad17":"#061d3c");type(c,p.role,b[0],608,b[1]-b[0],26,{size:22,color:i===0?"#171000":"#fff",outline:i!==0});}
 if(p.name.trim()){const b=k.name;patch(c,b[0],645,b[1]-b[0],32,"#132737","#050c15");type(c,p.name,b[0],645,b[1]-b[0],32,{size:30});}
 if(p.pubg.trim()){const b=k.pubg;patch(c,b[0],699,b[1]-b[0],28,"#08121d","#02070d");type(c,"PUBG NAME : "+p.pubg,b[0],699,b[1]-b[0],28,{size:18});}
 if(p.uid.trim()){const b=k.uid;patch(c,b[0],735,b[1]-b[0],28,"#06131c","#02070d");type(c,"UID : "+p.uid,b[0],735,b[1]-b[0],28,{size:24,italic:false});}
 });
 c.setTransform(1,0,0,1,0,0);
}
function draw(){if(!master||!editing||!owner())return;drawTo(canvas.getContext("2d"),W,H);}
function sync(){
 const p=state.players[active];q("#rr-title").value=state.title;q("#rr-date").value=state.date;
 for(const k of ["name","pubg","uid","role","zoom","x","y"])q("#rr-"+k).value=p[k];
 q("#rr-file").value="";
 q("#rr-photo-note").textContent=p.photo?"Player photo selected":"EMPTY — upload a real player photo";
 q("#rr-remove-bg").disabled=!p.photo||cutoutBusy;
 q("#rr-remove-plain").disabled=!p.photo||cutoutBusy;
 q("#rr-undo-bg").disabled=!beforeCutout[active]||cutoutBusy;
 q("#rr-tabs").querySelectorAll("button").forEach((b,i)=>b.setAttribute("aria-selected",String(i===active)));
}
q("#rr-tabs").innerHTML=defaults.map((r,i)=>'<button type="button" role="tab" aria-selected="false" data-slot="'+i+'">'+(i+1)+". "+r[3]+"</button>").join("");
q("#rr-tabs").addEventListener("click",e=>{const b=e.target.closest("[data-slot]");if(b&&editing&&owner()&&!switching){active=+b.dataset.slot;sync();}});
window.rockRosterOpenEditor=async()=>{
 if(!owner()||!document.getElementById("adminOverlay").classList.contains("open"))return;const serial=++loadSerial;
 say("Loading roster editor…");
 try{
  if(!master)master=await loadImage(MASTER);
  if(document.fonts){try{await Promise.all([document.fonts.load("700 30px RosterCondensed"),document.fonts.load("italic 700 30px RosterCondensed")]);}catch(_){}}
  if(serial!==loadSerial||!owner())return;
  editing=true;ui.hidden=false;canvas.hidden=false;
  if(!restored){restored=true;try{const stored=await draftRead(state.date);const saved=stored||await oldDraftForToday();if(saved&&serial===loadSerial&&owner()){await restore(saved);await draftSave(false);if(!stored)await markLegacyMigrated();}}catch(_){}}
  sync();draw();await refreshDraftDates();say("Editing roster for "+state.date+". Choose any date to open or create its own draft.");
 }catch(e){say("Could not load the original poster. Please retry.");}

};
q("#rr-close").onclick=async()=>{if(!owner()||!editing||switching)return;try{await draftSave(false)}catch(_){if(!confirm("Local autosave failed. Return to the public view anyway? Download Backup to keep this draft."))return;}editing=false;loadSerial++;ui.hidden=true;canvas.hidden=true;if(typeof closeAdmin==="function")closeAdmin();location.hash="official-team-roster";window.rockRosterPublicLoad();};
for(const k of ["name","pubg","uid","role","zoom","x","y"])q("#rr-"+k).addEventListener("input",e=>{if(!owner()||!editing||switching)return;state.players[active][k]=["zoom","x","y"].includes(k)?+e.target.value:e.target.value;noteEdit();draw();});
q("#rr-title").oninput=e=>{if(owner()&&editing&&!switching){state.title=e.target.value;noteEdit();draw()}};
q("#rr-file").onchange=async e=>{
 if(!owner()||!editing||switching)return;
 const f=e.target.files[0],i=active,serial=loadSerial;if(!f)return;
 if(f.size>30*1024*1024){say("Please use an image smaller than 30 MB.");return}
 const p=state.players[i],ticket=++photoBusy;const url=URL.createObjectURL(f);
 try{
 const im=await loadImage(url);if(serial!==loadSerial||!owner()||!editing||ticket!==photoBusy)return;
 const cv=document.createElement("canvas");const scale=Math.min(1,1100/Math.max(im.width,im.height));cv.width=Math.max(1,Math.round(im.width*scale));cv.height=Math.max(1,Math.round(im.height*scale));
 const cx=cv.getContext("2d");cx.drawImage(im,0,0,cv.width,cv.height);
 // PNG keeps transparent cutouts; other photos are compact JPEG.
 const data=cv.toDataURL(f.type==="image/png"?"image/png":"image/jpeg",.88);const local=await loadImage(data);
 if(serial!==loadSerial||!owner()||!editing||ticket!==photoBusy)return;
 beforeCutout[i]=null;p.photo=data;p.zoom=1;p.x=0;p.y=0;photos[i]=local;if(i===active)sync();noteEdit();draw();say("Photo updated in the live poster.");
 }catch(e){say("This image format could not be opened. Try JPG or PNG (iPhone: use Most Compatible camera format).");}
 finally{URL.revokeObjectURL(url);}
};
/* Only the sandboxed cutout frame loads the AI runtime. The main site never imports third-party code. */
let cutoutFrame=null,frameReady=null;
function readyCutoutFrame(){
 if(frameReady)return frameReady;
 frameReady=new Promise((resolve,reject)=>{
  const frame=document.createElement("iframe");frame.setAttribute("sandbox","allow-scripts");frame.setAttribute("aria-hidden","true");frame.hidden=true;frame.src=new URL("cutout.html",URLBASE).href;
  cutoutFrame=frame;
  const clean=()=>{clearTimeout(timer);window.removeEventListener("message",listen);};
  const listen=e=>{if(e.source===frame.contentWindow&&e.origin==="null"&&e.data?.type==="ROCK_CUTOUT_READY"){clean();resolve(frame);}};
  const timer=setTimeout(()=>{clean();frame.remove();cutoutFrame=null;frameReady=null;reject(Error("AI cutout unavailable"));},12000);
  window.addEventListener("message",listen);document.body.append(frame);
 });
 return frameReady;
}
async function aiCutout(data){
 const frame=await readyCutoutFrame();const id=String(Date.now())+"-"+Math.random();
 return new Promise((resolve,reject)=>{
  const clean=()=>{clearTimeout(timer);window.removeEventListener("message",listen);};
  const listen=e=>{if(e.source!==frame.contentWindow||e.origin!=="null"||e.data?.type!=="ROCK_CUTOUT_DONE"||e.data.id!==id)return;clean();if(imageOK(e.data.photo))resolve(e.data.photo);else reject(Error("AI could not isolate the person."));};
  const timer=setTimeout(()=>{clean();frame.remove();cutoutFrame=null;frameReady=null;reject(Error("AI model timed out"));},90000);
  window.addEventListener("message",listen);frame.contentWindow.postMessage({type:"ROCK_CUTOUT",id,photo:data},"*");
 });
}
/* Offline fallback: remove a dominant, edge-connected, approximately solid backdrop. */
function plainCutout(im){
 const cv=document.createElement("canvas");cv.width=im.width;cv.height=im.height;const cx=cv.getContext("2d");cx.drawImage(im,0,0);
 const w=cv.width,h=cv.height,n=w*h,frame=cx.getImageData(0,0,w,h),d=frame.data;
 const pts=[[2,2],[w-3,2],[2,h-3],[w-3,h-3],[Math.round(w/2),2],[2,Math.round(h/2)],[w-3,Math.round(h/2)]].map(([x,y])=>{const j=(Math.max(0,Math.min(h-1,y))*w+Math.max(0,Math.min(w-1,x)))*4;return [d[j],d[j+1],d[j+2]]});
 const dist=(r,g,b,c)=>Math.sqrt((r-c[0])**2+(g-c[1])**2+(b-c[2])**2);
 const cluster=pts.map(p=>({p,near:pts.filter(q=>dist(q[0],q[1],q[2],p)<55)})).sort((a,b)=>b.near.length-a.near.length)[0];
 if(cluster.near.length<3)throw Error("Background is not plain enough. Try AI removal.");
 const color=[0,1,2].map(i=>cluster.near.reduce((a,p)=>a+p[i],0)/cluster.near.length);
 const visited=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0;
 const add=i=>{if(i<0||i>=n||visited[i])return;visited[i]=1;const k=i*4;if(d[k+3]<15||dist(d[k],d[k+1],d[k+2],color)<65)queue[tail++]=i;};
 for(let x=0;x<w;x++){add(x);add((h-1)*w+x)}for(let y=0;y<h;y++){add(y*w);add(y*w+w-1)}
 while(head<tail){const i=queue[head++],x=i%w;if(x>0)add(i-1);if(x<w-1)add(i+1);add(i-w);add(i+w);}
 if(tail/n<.06||tail/n>.88)throw Error("Background could not be isolated safely. Try AI removal.");
 for(let k=0;k<tail;k++)d[queue[k]*4+3]=0;
 cx.putImageData(frame,0,0);const data=cv.toDataURL("image/png");cv.width=cv.height=1;return data;
}
async function removeBackground(useAI){
 if(!owner()||!editing||cutoutBusy||switching)return;
 const i=active,p=state.players[i],im=photos[i],initial=p.photo,serial=loadSerial,ticket=++photoBusy;if(!initial||!im)return;
 cutoutBusy=true;sync();say(useAI?"Preparing AI cutout. First use downloads the vision runtime; no photo upload.":"Removing plain background on this device…");
 try{
  const data=useAI?await aiCutout(initial):plainCutout(im);
  const next=await loadImage(data);
  if(!owner()||!editing||serial!==loadSerial||ticket!==photoBusy||state.players[i]!==p||p.photo!==initial)return;
  if(!beforeCutout[i])beforeCutout[i]=initial;
  p.photo=data;photos[i]=next;noteEdit();draw();say("Background removed. Check the preview and use Undo if necessary.");
 }catch(e){say(useAI?"AI cutout unavailable or could not recognize a person. Try Remove Plain Background or upload a transparent PNG.":e.message);}
 finally{cutoutBusy=false;if(owner()&&editing)sync();}
}
q("#rr-remove-bg").onclick=()=>removeBackground(true);
q("#rr-remove-plain").onclick=()=>removeBackground(false);
q("#rr-undo-bg").onclick=async()=>{if(!owner()||!editing||cutoutBusy||switching)return;const i=active,old=beforeCutout[i],p=state.players[i],serial=loadSerial,ticket=++photoBusy;if(!old)return;try{const im=await loadImage(old);if(!owner()||!editing||serial!==loadSerial||ticket!==photoBusy||state.players[i]!==p)return;p.photo=old;photos[i]=im;beforeCutout[i]=null;sync();noteEdit();draw();say("Original photo restored.");}catch(_){say("Please upload the original photo again.");}};
q("#rr-reset").onclick=()=>{if(!owner()||!editing||switching)return;photoBusy++;state.players[active]=emptyPlayer(active);photos[active]=null;beforeCutout[active]=null;sync();noteEdit();draw();};

q("#rr-save").onclick=()=>draftSave().catch(()=>say("Local draft could not be saved. Use Download Backup instead."));
function download(blob,name){const a=document.createElement("a");const url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
q("#rr-backup").onclick=()=>{if(owner()&&editing)download(new Blob([JSON.stringify(state)],{type:"application/json"}),"rock-roster-draft-"+state.date+".json")};
q("#rr-restore").onchange=async e=>{if(!owner()||!editing||switching||cutoutBusy)return;try{const f=e.target.files[0];if(!f)return;if(f.size>35*1024*1024)throw Error();const incoming=validate(JSON.parse(await f.text()));if((incoming.date===state.date||await draftRead(incoming.date))&&!confirm("Replace the saved draft for "+incoming.date+" with this backup?"))return;await draftSave(false);++loadSerial;++photoBusy;await restore(incoming);await draftSave(false);resetPending();say("Draft backup restored for "+state.date+".")}catch(_){say("Invalid roster backup file.")}finally{e.target.value=""}};
function output(width){const out=document.createElement("canvas");out.width=width;out.height=width===1920?1080:width===3840?2160:Math.round(width*H/W);drawTo(out.getContext("2d"),out.width,out.height);return out;}
for(const b of ui.querySelectorAll("[data-export]"))b.onclick=()=>{if(!owner()||!editing||!master)return;const [w,kind]=b.dataset.export.split(":");const cv=output(+w);cv.toBlob(blob=>{if(blob&&owner()&&editing)download(blob,"ROCK-ROSTER-"+state.date+"-"+w+"."+kind);else say("Export failed. Try Full HD.");cv.width=cv.height=1;},kind==="jpg"?"image/jpeg":"image/png",.94);};
q("#rr-publish").onclick=async()=>{
 if(!owner()||!editing||switching||cutoutBusy)return;
 const populated=state.players.filter(hasDetails);
 if(!populated.length){say("Add at least one complete player before publishing.");return;}
 if(populated.some(p=>!complete(p))){say("Complete photo, real name, PUBG name and numeric UID for each filled slot, or clear incomplete slots. Empty slots remain EMPTY.");return;}
 if(!state.title.trim()||!validDate(state.date)){say("Enter a title and valid roster date.");return;}
 const serial=loadSerial,date=state.date,version=revision;const button=q("#rr-publish");button.disabled=true;
 try{
  const current=await fetchManifest();if(!owner()||!editing||serial!==loadSerial||version!==revision)return;
  const replace=current.records.some(x=>x.date===date);
  if(!confirm(replace?"Replace the published roster for "+date+" only? Every other date stays available.":"Publish approved player photos and details for "+date+"? Earlier dates stay available."))return;
  const out=output(1536),image=out.toDataURL("image/jpeg",.9);out.width=out.height=1;
  pending={date,image,index:addHistory(current,date)};
  await draftSave(false).catch(()=>{});
  if(!owner()||!editing||serial!==loadSerial||version!==revision||!pending)return;
  for(const id of ["rr-download-date","rr-download-index","rr-upload"])q("#"+id).hidden=false;
  say("Prepared "+date+". Download the Dated Roster and History Index, then upload both to GitHub in one commit. After deployment, open Public View to check.");
 }catch(_){say("Could not safely read publication history. Refresh and retry; older records were not changed.");}
 finally{button.disabled=false;}
};
q("#rr-download-date").onclick=()=>{if(owner()&&editing&&pending)download(new Blob([JSON.stringify({version:2,date:pending.date,image:pending.image})],{type:"application/json"}),dateFile(pending.date));};
q("#rr-download-index").onclick=()=>{if(owner()&&editing&&pending)download(new Blob([JSON.stringify(pending.index)],{type:"application/json"}),"published.json");};
q("#rr-upload").href=UPLOAD;
})();
