/* ROCK Official Team Roster: independent static assets and local drafts only. */
(function(){
"use strict";
const section=document.getElementById("official-team-roster");
const panel=document.getElementById("rr-admin");
if(!section||!panel)return;
const q=s=>panel.querySelector(s)||section.querySelector(s);
const URLBASE=new URL("./roster/",location.href);
const MASTER=new URL("master.webp",URLBASE).href;
const PATCH=new URL("chest-patch.webp",URLBASE).href;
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
const blank=()=>({version:1,title:initialTitle,players:defaults.map(a=>({name:a[0],pubg:a[1],uid:a[2],role:a[3],photo:null,empty:false,zoom:1,x:0,y:0}))});
let state=blank(),active=0,master=null,photos=Array(6).fill(null),beforeCutout=Array(6).fill(null),cutoutBusy=false,editing=false,ready=false,restored=false,loadSerial=0,photoBusy=0;
const canvas=q("#rr-canvas"),pub=q("#rr-public"),status=q("#rr-status"),ui=q("#rr-editor");
const say=(text)=>{status.textContent=text};
const owner=()=>{const b=document.getElementById("adminNavButton");return !!b&&!b.hidden};
const loadImage=src=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error("Image could not be opened"));im.src=src;});
const imageOK=s=>typeof s==="string"&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s)&&s.length<7000000;
function ownerChanged(){
 if(!owner()&&editing){editing=false;ui.hidden=true;canvas.hidden=true;loadSerial++;state=blank();photos.fill(null);beforeCutout.fill(null);restored=false;say("Owner sign-in required.");}
}
const admin=document.getElementById("adminNavButton");
if(admin)new MutationObserver(ownerChanged).observe(admin,{attributes:true,attributeFilter:["hidden"]});
ownerChanged();
let publicLoading=null;
async function publicLoad(){
 pub.src=MASTER;const overlay=q("#rr-chest-patch");overlay.src=PATCH;overlay.hidden=false;q("#rr-caption").textContent="Design preview • Example player details";
 try{
   const resp=await fetch(PUBLISHED,{cache:"no-cache"});
   if(!resp.ok)throw new Error("Could not load publication");
   const data=await resp.json();
   if(data.version===1&&data.sample===false&&imageOK(data.image)){
     await loadImage(data.image);pub.src=data.image;overlay.hidden=true;q("#rr-caption").textContent="Official published team roster";
   }
 }catch(e){q("#rr-caption").textContent="Design preview • Official publication unavailable";}
}
window.rockRosterPublicLoad=()=>{if(!publicLoading)publicLoading=publicLoad().finally(()=>{publicLoading=null});return publicLoading;};
function db(){return new Promise((res,rej)=>{const req=indexedDB.open("rock-official-roster-v1",1);req.onupgradeneeded=()=>req.result.createObjectStore("drafts");req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error);});}
async function draftRead(){const d=await db();try{return await new Promise((res,rej)=>{const r=d.transaction("drafts","readonly").objectStore("drafts").get("owner");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}finally{d.close()}}
async function draftSave(){if(!owner()||!editing)return;const d=await db();try{await new Promise((res,rej)=>{const t=d.transaction("drafts","readwrite");t.objectStore("drafts").put(state,"owner");t.oncomplete=res;t.onerror=()=>rej(t.error);t.onabort=()=>rej(t.error);});say("Draft saved on this device. Public roster is unchanged.")}finally{d.close()}}
const bounded=(v,min,max,fallback)=>Number.isFinite(+v)?Math.min(max,Math.max(min,+v)):fallback;
function validate(s){
 if(!s||s.version!==1||!Array.isArray(s.players)||s.players.length!==6)throw new Error("Invalid roster backup");
 const safe=(v,n)=>typeof v==="string"?v.slice(0,n):"";
 return {version:1,title:safe(s.title,70)||initialTitle,players:s.players.map(p=>({name:safe(p.name,60),pubg:safe(p.pubg,60),uid:safe(p.uid,24),role:safe(p.role,24),photo:imageOK(p.photo)?p.photo:null,empty:p.empty===true,zoom:bounded(p.zoom,0.45,3,1),x:bounded(p.x,-160,160,0),y:bounded(p.y,-180,180,0)}))};
}
async function restore(s){const next=validate(s);const imgs=await Promise.all(next.players.map(async p=>{if(!p.photo)return null;try{return await loadImage(p.photo)}catch(e){p.photo=null;return null}}));if(!editing||!owner())return;state=next;photos=imgs;beforeCutout.fill(null);sync();draw();}
function patch(c,x,y,w,h,top="#07101c",bottom="#02070d"){const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,top);g.addColorStop(1,bottom);c.fillStyle=g;c.fillRect(x,y,w,h);}
function type(c,value,x,y,w,h,{size=30,color="#fff",italic=true,outline=true,stretch=1,metal=false}={}){
 c.save();c.translate(x+w/2,y+h/2);c.textAlign="center";c.textBaseline="middle";c.font=(italic?"italic ":"")+"700 "+size+"px RosterCondensed, Arial, sans-serif";
 const tw=Math.max(1,c.measureText(value).width);c.scale(Math.min(stretch,(w-4)/tw),1);
 if(outline){c.strokeStyle="#03070b";c.lineWidth=2.4;c.lineJoin="round";c.strokeText(value,0,0);}
 if(metal){const g=c.createLinearGradient(0,-h/2,0,h/2);g.addColorStop(0,"#fff8ab");g.addColorStop(.42,"#fff44b");g.addColorStop(.55,"#e8a909");g.addColorStop(1,"#eb7d00");c.fillStyle=g;}else c.fillStyle=color;c.fillText(value,0,0);c.restore();
}
function photo(c,p,k,i){
 // Replace only the portrait area, preserve the six original frame outlines and role/name plaques.
 const l=k.l,r=k.r,m=(l+r)/2,top=368;
 // Remove the old head visible above the frame, retaining adjacent background.
 const a=k.head[0],b=k.head[1];
 c.save();
 // Blend the replacement into the sky instead of leaving a rectangular mask.
 for(let y=330;y<369;y++){const opacity=Math.min(1,(y-330)/8),g=c.createLinearGradient(a-8,0,b+8,0),v=Math.round(22+(y-330)*.3);
 const col="rgba(5,"+v+",48,"+opacity+")";g.addColorStop(0,"rgba(5,"+v+",48,0)");g.addColorStop(.07,col);g.addColorStop(.93,col);g.addColorStop(1,"rgba(5,"+v+",48,0)");c.fillStyle=g;c.fillRect(a-8,y,b-a+16,1);}
 c.restore();
 // Restore the gap in the original glowing top edge where the sample head was located.
 c.save();c.strokeStyle=k.color;c.shadowColor=k.color;c.shadowBlur=12;c.lineWidth=4;c.beginPath();c.moveTo(a,top);c.lineTo(b,top);c.stroke();
 c.lineWidth=1.5;c.strokeStyle="#fff";c.stroke();c.restore();
 // Keep the bevel corners/outer edge as supplied.
 c.save();c.beginPath();c.moveTo(l+8,397);c.lineTo(l+34,373);c.lineTo(r-29,373);c.lineTo(r-8,397);c.lineTo(r-8,628);c.lineTo(r-22,628);c.lineTo(r-45,601);c.lineTo(l+50,601);c.lineTo(l+25,628);c.lineTo(l+8,628);c.closePath();c.clip();
 const bg=c.createRadialGradient(m,478,8,m,478,170);bg.addColorStop(0,"#0c3354");bg.addColorStop(1,"#020b18");c.fillStyle=bg;c.fillRect(l,370,r-l,261);
 c.fillStyle="#0b79b5";c.globalAlpha=.38;
 for(const side of [-1,1]){c.save();c.translate(m,0);c.scale(side,1);c.beginPath();c.moveTo(107,407);c.lineTo(30,485);c.lineTo(61,473);c.lineTo(4,550);c.lineTo(89,459);c.lineTo(65,470);c.closePath();c.fill();c.restore();}
 c.globalAlpha=1;
 const im=photos[i];
 if(im&&!p.empty){const zoom=Math.max((r-l-16)/im.width,227/im.height)*p.zoom;const iw=im.width*zoom,ih=im.height*zoom;c.drawImage(im,m-iw/2+p.x,486-ih/2+p.y,iw,ih);}
 else {c.fillStyle="#adc9dc";type(c,"OPTIONAL",l+20,460,r-l-40,47,{size:30,color:"#d8eafa"});}
 c.restore();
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
 const k=cards[i],a=defaults[i];if(photos[i]||p.empty)photo(c,p,k,i);
 if(p.role!==a[3]||p.empty){const b=k.role;patch(c,b[0],608,b[1]-b[0],26,i===0?"#ffd340":i===5?"#7d149a":"#075180",i===0?"#e4ad17":"#061d3c");type(c,p.empty?"OPTIONAL":p.role,b[0],608,b[1]-b[0],26,{size:22,color:i===0?"#171000":"#fff",outline:i!==0});}
 if(p.name!==a[0]||p.empty){const b=k.name;patch(c,b[0],645,b[1]-b[0],32,"#132737","#050c15");type(c,p.empty?"RESERVE SLOT":p.name,b[0],645,b[1]-b[0],32,{size:30});}
 if(p.pubg!==a[1]||p.empty){const b=k.pubg;patch(c,b[0],700,b[1]-b[0],26,"#08121d","#02070d");type(c,p.empty?"PUBG NAME : —":"PUBG NAME : "+p.pubg,b[0],700,b[1]-b[0],26,{size:18});}
 if(p.uid!==a[2]||p.empty){const b=k.uid;patch(c,b[0],736,b[1]-b[0],26,"#06131c","#02070d");type(c,p.empty?"UID : —":"UID : "+p.uid,b[0],736,b[1]-b[0],26,{size:24,italic:false});}
 });
 c.setTransform(1,0,0,1,0,0);
}
function draw(){if(!master||!editing||!owner())return;drawTo(canvas.getContext("2d"),W,H);}
function sync(){
 const p=state.players[active];q("#rr-title").value=state.title;
 for(const k of ["name","pubg","uid","role","zoom","x","y"])q("#rr-"+k).value=p[k];
 q("#rr-file").value="";
 q("#rr-photo-note").textContent=p.empty?"Optional slot is empty":p.photo?"Custom photo selected":"Original example photo";
 q("#rr-clear").hidden=active!==5;
 q("#rr-remove-bg").disabled=!p.photo||cutoutBusy;
 q("#rr-remove-plain").disabled=!p.photo||cutoutBusy;
 q("#rr-undo-bg").disabled=!beforeCutout[active]||cutoutBusy;
 q("#rr-tabs").querySelectorAll("button").forEach((b,i)=>b.setAttribute("aria-selected",String(i===active)));
}
q("#rr-tabs").innerHTML=defaults.map((r,i)=>'<button type="button" role="tab" aria-selected="false" data-slot="'+i+'">'+(i+1)+". "+r[3]+"</button>").join("");
q("#rr-tabs").addEventListener("click",e=>{const b=e.target.closest("[data-slot]");if(b&&editing&&owner()){active=+b.dataset.slot;sync();}});
window.rockRosterOpenEditor=async()=>{
 if(!owner()||!document.getElementById("adminOverlay").classList.contains("open"))return;const serial=++loadSerial;
 say("Loading roster editor…");
 try{
  if(!master){const [base,patch]=await Promise.all([loadImage(MASTER),loadImage(PATCH)]);master=document.createElement("canvas");master.width=W;master.height=H;const ctx=master.getContext("2d");ctx.drawImage(base,0,0,W,H);ctx.drawImage(patch,0,0,W,H);}
  if(document.fonts){try{await Promise.all([document.fonts.load("700 30px RosterCondensed"),document.fonts.load("italic 700 30px RosterCondensed")]);}catch(_){}}
  if(serial!==loadSerial||!owner())return;
  editing=true;ui.hidden=false;canvas.hidden=false;
  if(!restored){restored=true;try{const saved=await draftRead();if(saved&&serial===loadSerial&&owner())await restore(saved)}catch(_){}}
  sync();draw();say("Live editing ready. Select a player and upload their photograph.");
 }catch(e){say("Could not load the original poster. Please retry.");}

};
q("#rr-close").onclick=()=>{editing=false;loadSerial++;ui.hidden=true;canvas.hidden=true;if(typeof closeAdmin==="function")closeAdmin();location.hash="official-team-roster";window.rockRosterPublicLoad();};
for(const k of ["name","pubg","uid","role","zoom","x","y"])q("#rr-"+k).addEventListener("input",e=>{if(!owner()||!editing)return;state.players[active][k]=["zoom","x","y"].includes(k)?+e.target.value:e.target.value;draw();});
q("#rr-title").oninput=e=>{if(owner()&&editing){state.title=e.target.value;draw()}};
q("#rr-file").onchange=async e=>{
 if(!owner()||!editing)return;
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
 beforeCutout[i]=null;p.photo=data;p.empty=false;p.zoom=1;p.x=0;p.y=0;photos[i]=local;if(i===active)sync();draw();say("Photo updated in the live poster.");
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
 if(!owner()||!editing||cutoutBusy)return;
 const i=active,p=state.players[i],im=photos[i],initial=p.photo,serial=loadSerial,ticket=++photoBusy;if(!initial||!im)return;
 cutoutBusy=true;sync();say(useAI?"Preparing AI cutout. First use downloads the vision runtime; no photo upload.":"Removing plain background on this device…");
 try{
  const data=useAI?await aiCutout(initial):plainCutout(im);
  const next=await loadImage(data);
  if(!owner()||!editing||serial!==loadSerial||ticket!==photoBusy||state.players[i]!==p||p.photo!==initial)return;
  if(!beforeCutout[i])beforeCutout[i]=initial;
  p.photo=data;photos[i]=next;draw();say("Background removed. Check the preview and use Undo if necessary.");
 }catch(e){say(useAI?"AI cutout unavailable or could not recognize a person. Try Remove Plain Background or upload a transparent PNG.":e.message);}
 finally{cutoutBusy=false;if(owner()&&editing)sync();}
}
q("#rr-remove-bg").onclick=()=>removeBackground(true);
q("#rr-remove-plain").onclick=()=>removeBackground(false);
q("#rr-undo-bg").onclick=async()=>{if(!owner()||!editing||cutoutBusy)return;const i=active,old=beforeCutout[i],p=state.players[i],serial=loadSerial,ticket=++photoBusy;if(!old)return;try{const im=await loadImage(old);if(!owner()||!editing||serial!==loadSerial||ticket!==photoBusy||state.players[i]!==p)return;p.photo=old;photos[i]=im;beforeCutout[i]=null;sync();draw();say("Original photo restored.");}catch(_){say("Please upload the original photo again.");}};
q("#rr-reset").onclick=()=>{if(!owner()||!editing)return;photoBusy++;state.players[active]=blank().players[active];photos[active]=null;beforeCutout[active]=null;sync();draw();};
q("#rr-clear").onclick=()=>{if(!owner()||!editing||active!==5)return;photoBusy++;state.players[5]={name:"",pubg:"",uid:"",role:"OPTIONAL",photo:null,empty:true,zoom:1,x:0,y:0};photos[5]=null;beforeCutout[5]=null;sync();draw();};
q("#rr-save").onclick=()=>draftSave().catch(()=>say("Local draft could not be saved. Use Download Backup instead."));
function download(blob,name){const a=document.createElement("a");const url=URL.createObjectURL(blob);a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
q("#rr-backup").onclick=()=>{if(owner()&&editing)download(new Blob([JSON.stringify(state)],{type:"application/json"}),"rock-roster-draft.json")};
q("#rr-restore").onchange=async e=>{if(!owner()||!editing)return;try{const f=e.target.files[0];if(!f)return;if(f.size>35*1024*1024)throw Error();await restore(JSON.parse(await f.text()));say("Draft backup restored.")}catch(_){say("Invalid roster backup file.")}finally{e.target.value=""}};
function output(width){const out=document.createElement("canvas");out.width=width;out.height=width===1920?1080:width===3840?2160:Math.round(width*H/W);drawTo(out.getContext("2d"),out.width,out.height);return out;}
for(const b of ui.querySelectorAll("[data-export]"))b.onclick=()=>{if(!owner()||!editing||!master)return;const [w,kind]=b.dataset.export.split(":");const cv=output(+w);cv.toBlob(blob=>{if(blob&&owner()&&editing)download(blob,"ROCK-ROSTER-"+w+"."+kind);else say("Export failed. Try Full HD.");cv.width=cv.height=1;},kind==="jpg"?"image/jpeg":"image/png",.94);};
q("#rr-publish").onclick=()=>{
 if(!owner()||!editing)return;
 const incomplete=state.players.some((p,i)=>!(i===5&&p.empty)&&(!p.photo||!p.name.trim()||!p.pubg.trim()||!/^\d{5,24}$/.test(p.uid.trim())||!p.role.trim()||p.uid===defaults[i][2]));
 if(incomplete){say("Replace all 5 player photos and details with real information. Replace or clear OPTIONAL before publishing.");return}
 if(!state.title.trim()){say("Enter the poster title.");return}
 if(!confirm("Confirm these player photographs and details are approved for public display. This creates the publication file; upload it to GitHub to publish."))return;
 const out=output(1536),image=out.toDataURL("image/jpeg",.9);
 download(new Blob([JSON.stringify({version:1,sample:false,image})],{type:"application/json"}),"published.json");
 out.width=out.height=1;q("#rr-upload").hidden=false;say("Publication file downloaded. Open GitHub, upload published.json into roster/ and commit. No Supabase upload.");
};
q("#rr-upload").href=UPLOAD;
})();
