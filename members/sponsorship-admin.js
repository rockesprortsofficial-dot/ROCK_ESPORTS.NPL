import {API} from "./config.js";
const $=id=>document.getElementById(id),BASE="/api/admin/sponsorship",MAX=2*1024*1024,types=["image/png","image/jpeg","image/webp"];
let token="",busy=false,qrBusy=false,pushBusy=false,listBusy=false,detailBusy=false,savedQr=null,draftQr=null,qrUrl="",record=null,cursor=null,list=[],attachmentUrls=[],pushDeviceId="";
function say(id,message,error=false){const el=$(id);el.textContent=message;el.classList.toggle("error",error)}
async function api(suffix="",method="GET",data){
 const binary=data instanceof Blob,response=await fetch(API+BASE+suffix,{method,credentials:"omit",cache:"no-store",headers:{Authorization:"Bearer "+token,...(data?{"Content-Type":binary?data.type:"application/json"}:{})},body:data?(binary?data:JSON.stringify(data)):undefined});
 if(!response.ok){let error;try{error=(await response.json()).error}catch{}throw Error(error||"Server error "+response.status)}
 return response;
}
const readJson=async(suffix="",method="GET",body)=>(await api(suffix,method,body)).json();
function qrControls(){$("saveQr").disabled=qrBusy||!draftQr;$("cancelQr").disabled=qrBusy||!draftQr;$("removeQr").disabled=qrBusy||!savedQr;$("qrFile").disabled=qrBusy}
function showQr(blob){if(qrUrl)URL.revokeObjectURL(qrUrl);qrUrl="";$("qrPreview").removeAttribute("src");$("qrPreview").hidden=!blob;$("qrEmpty").hidden=!!blob;if(blob){qrUrl=URL.createObjectURL(blob);$("qrPreview").src=qrUrl}}
async function loadQr(){const response=await api("/qr");savedQr=response.status===204?null:await response.blob();draftQr=null;showQr(savedQr);qrControls()}
function drawList(){const root=$("recordList");root.replaceChildren();if(!list.length){const p=document.createElement("p");p.className="small";p.textContent="No support forms received yet.";root.append(p)}
 for(const item of [...list].sort((a,b)=>b.createdAt.localeCompare(a.createdAt))){
  const button=document.createElement("button");button.type="button";button.className="record-button";
  const left=document.createElement("div"),title=document.createElement("strong"),info=document.createElement("small"),state=document.createElement("span");title.textContent=item.name;info.textContent=[item.kind==="support"?"Financial support":"Sponsorship",item.amount!=null?item.currency+" "+item.amount:"Amount not specified",new Date(item.createdAt).toLocaleString()].join(" · ");state.className="review-state";state.textContent=item.status.toUpperCase();left.append(title,info);button.append(left,state);button.onclick=()=>openRecord(item.id);root.append(button);
 }
 $("loadMore").hidden=!cursor;
}
async function loadRecords(more=false){
 if(listBusy)return;listBusy=true;$("refreshRecords").disabled=true;$("loadMore").disabled=true;say("listStatus","Loading submissions…");
 try{const data=await readJson(more&&cursor?"?cursor="+encodeURIComponent(cursor):"");list=more?[...list,...data.submissions]:data.submissions;cursor=data.cursor;drawList();say("listStatus",list.length+" received form(s). New forms may take a minute to appear everywhere.")}
 catch(error){say("listStatus",error.message,true)}
 finally{listBusy=false;$("refreshRecords").disabled=false;$("loadMore").disabled=false}
}
function clearDetails(){attachmentUrls.forEach(URL.revokeObjectURL);attachmentUrls=[];$("attachments").replaceChildren();$("recordDetails").replaceChildren();$("detail").hidden=true;record=null}
function displayRecord(data){
 clearDetails();record=data;$("recordName").textContent=data.organizationName||data.fullName;$("reference").textContent="Reference: "+data.id+" · "+new Date(data.createdAt).toLocaleString();
 const values={"Review status":data.status,"Support type":data.kind==="support"?"Financial support":"Sponsorship","Supporter":data.applicant==="organization"?"Company / Organization":"Individual","Contact person":data.fullName,"Company / Organization":data.organizationName,"Phone / WhatsApp":data.phone,"Email":data.email,"Country / Location":data.country,"Amount":data.amount==null?"Not specified":data.currency+" "+data.amount,"Payment status":data.paymentStatus==="paid"?"Reported paid — verify receipt":"Not paid yet","Purpose":data.purpose,"Message / remarks":data.message,"Reviewed at":data.reviewedAt?new Date(data.reviewedAt).toLocaleString():""};
 for(const [key,value] of Object.entries(values)){if(!value)continue;const wrapper=document.createElement("div"),dt=document.createElement("dt"),dd=document.createElement("dd");dt.textContent=key;dd.textContent=value;wrapper.append(dt,dd);$("recordDetails").append(wrapper)}
 for(const [label,file] of [[data.applicant==="organization"?"Company logo":"Personal photo",data.identity],["Payment receipt",data.receipt]]){
  if(!file)continue;const blob=new Blob([Uint8Array.from(atob(file.data),c=>c.charCodeAt(0))],{type:file.mime}),url=URL.createObjectURL(blob);attachmentUrls.push(url);
  const wrapper=document.createElement("div");wrapper.className="file-view";const heading=document.createElement("h3");heading.textContent=label;wrapper.append(heading);
  if(types.includes(file.mime)){const image=document.createElement("img");image.src=url;image.alt=label;wrapper.append(image)}
  const link=document.createElement("a");link.href=url;link.download=file.name;link.textContent="Download "+file.name;wrapper.append(link);$("attachments").append(wrapper);
 }
 $("detail").hidden=false;say("detailStatus","Review the information before updating the status.");$("detail").scrollIntoView({block:"start",behavior:"smooth"});
}
async function openRecord(id){if(detailBusy)return;detailBusy=true;say("listStatus","Opening private form…");try{displayRecord(await readJson("/record/"+encodeURIComponent(id)));say("listStatus","")}catch(error){say("listStatus",error.message,true)}finally{detailBusy=false}}
async function setStatus(status){if(!record||detailBusy)return;if(status==="approved"&&!confirm("Mark this form approved? This does not verify or transfer any payment."))return;detailBusy=true;for(const id of ["approve","pending","reject"])$(id).disabled=true;
 try{const data=await readJson("/record/"+record.id,"PUT",{status});list=list.map(x=>x.id===data.id?{...x,status:data.status}:x);drawList();displayRecord(data);say("detailStatus","Status updated: "+data.status.toUpperCase())}catch(error){say("detailStatus",error.message,true)}finally{detailBusy=false;for(const id of ["approve","pending","reject"])$(id).disabled=false}}
$("refreshRecords").onclick=()=>loadRecords();$("loadMore").onclick=()=>loadRecords(true);$("closeDetail").onclick=clearDetails;$("approve").onclick=()=>setStatus("approved");$("pending").onclick=()=>setStatus("pending");$("reject").onclick=()=>setStatus("rejected");
$("qrFile").onchange=async()=>{const f=$("qrFile").files[0];if(!f)return;qrBusy=true;qrControls();
 try{if(!types.includes(f.type)||!f.size||f.size>MAX)throw Error("Choose a PNG, JPEG or WebP up to 2 MB.");const url=URL.createObjectURL(f);try{const im=new Image();im.src=url;await im.decode()}finally{URL.revokeObjectURL(url)}draftQr=f;showQr(f);say("qrStatus","Preview only. Save & Publish to make this QR public.")}
 catch(error){draftQr=null;showQr(savedQr);$("qrFile").value="";say("qrStatus",error.message,true)}finally{qrBusy=false;qrControls()}};
$("cancelQr").onclick=()=>{draftQr=null;$("qrFile").value="";showQr(savedQr);say("qrStatus","Selection cancelled.");qrControls()};
$("saveQr").onclick=async()=>{if(qrBusy||!draftQr||!confirm("Publish this QR photo for sponsorship and support? Check the recipient first."))return;qrBusy=true;qrControls();
 try{await api("/qr","PUT",draftQr);savedQr=draftQr;draftQr=null;$("qrFile").value="";showQr(savedQr);say("qrStatus","QR published. Allow about a minute for updates to appear.")}catch(error){say("qrStatus","Not saved: "+error.message,true)}finally{qrBusy=false;qrControls()}};
$("removeQr").onclick=async()=>{if(qrBusy||!savedQr||!confirm("Remove the public sponsorship QR?"))return;qrBusy=true;qrControls();try{await api("/qr","POST");savedQr=draftQr=null;$("qrFile").value="";showQr(null);say("qrStatus","QR removed.")}catch(error){say("qrStatus",error.message,true)}finally{qrBusy=false;qrControls()}};
const b64bytes=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
const sameKey=(key,encoded)=>{if(!key)return false;const a=new Uint8Array(key),b=b64bytes(encoded);return a.length===b.length&&a.every((v,i)=>v===b[i])};
async function getRegistration(create=false){
 if(!("serviceWorker" in navigator)||!("PushManager" in window)||!("Notification" in window))throw Error("Web Push is not supported here. Open the installed ROCK ESPORTS app on a supported device.");
 const scope=new URL("./sponsor-owner-push/",location.href).href;
 let reg=await navigator.serviceWorker.getRegistration(scope);if(reg&&reg.scope!==scope)reg=null;
 if(!reg&&create)reg=await navigator.serviceWorker.register("./sponsor-push-sw.js?v=1",{scope:"./sponsor-owner-push/"});
 if(!reg)return null;
 if(!reg.active)await new Promise((resolve,reject)=>{const sw=reg.installing||reg.waiting;if(!sw){reject(Error("Notification worker is not active"));return}const timer=setTimeout(()=>reject(Error("Notification setup timed out. Try again.")),15000);function changed(){if(sw.state==="activated"){clearTimeout(timer);sw.removeEventListener("statechange",changed);resolve()}else if(sw.state==="redundant"){clearTimeout(timer);reject(Error("Notification worker could not install"))}}sw.addEventListener("statechange",changed);changed()});
 return reg;
}
async function currentDeviceId(){
 try{const reg=await getRegistration(),sub=await reg?.pushManager.getSubscription();if(!sub)return "";return [...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(sub.endpoint)))].map(v=>v.toString(16).padStart(2,"0")).join("")}catch{return ""}
}
async function refreshPush(){
 const data=await readJson("/push"),root=$("deviceList");root.replaceChildren();pushDeviceId=await currentDeviceId();if(!data.devices.some(d=>d.id===pushDeviceId))pushDeviceId="";
 $("testPush").disabled=!pushDeviceId||pushBusy;
 for(const device of data.devices){const li=document.createElement("li"),span=document.createElement("span"),button=document.createElement("button");span.textContent=device.label+(device.id===pushDeviceId?" (this device)":"");button.type="button";button.textContent="DISABLE";button.onclick=async()=>{if(!confirm("Stop sponsorship notifications on this Owner device?"))return;try{await readJson("/push","POST",{action:"disable",id:device.id});if(device.id===pushDeviceId){const reg=await getRegistration(),sub=await reg?.pushManager.getSubscription();await sub?.unsubscribe()}await refreshPush();say("pushStatus","Device disabled.")}catch(error){say("pushStatus",error.message,true)}};li.append(span,button);root.append(li)}
 if(!data.devices.length){const li=document.createElement("li");li.textContent="No Owner notification devices enabled yet.";root.append(li)}
}
$("enablePush").onclick=async()=>{
 if(pushBusy)return;pushBusy=true;$("enablePush").disabled=true;say("pushStatus","Enabling Owner notifications…");
 try{
  if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window))throw Error("Open the installed ROCK ESPORTS app on a supported device.");
  // Permission prompt occurs directly from the Owner's click. No existing subscription is replaced.
  const permission=await Notification.requestPermission();if(permission!=="granted")throw Error("Notification permission was not granted. Enable it in device settings.");
  const data=await readJson("/push","POST",{action:"init"}),reg=await getRegistration(true);let sub=await reg.pushManager.getSubscription();
  if(sub&&!sameKey(sub.options.applicationServerKey,data.publicKey)){await sub.unsubscribe();sub=null}
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64bytes(data.publicKey)});
  const result=await readJson("/push","POST",{action:"subscribe",subscription:sub.toJSON(),publicKey:data.publicKey,label:$("deviceLabel").value.trim()||"Owner device"});
  pushDeviceId=result.id;say("pushStatus","Owner notifications enabled on this device. Send a test to verify delivery.");
  await refreshPush();if(!pushDeviceId)pushDeviceId=result.id;
 }catch(error){say("pushStatus",error.message,true)}finally{pushBusy=false;$("enablePush").disabled=false;$("testPush").disabled=!pushDeviceId}
};
$("refreshPush").onclick=()=>refreshPush().catch(error=>say("pushStatus",error.message,true));
$("testPush").onclick=async()=>{if(pushBusy||!pushDeviceId)return;pushBusy=true;$("testPush").disabled=true;try{await readJson("/push","POST",{action:"test",id:pushDeviceId});say("pushStatus","Test accepted by the push service. Check your device notification.")}catch(error){say("pushStatus",error.message,true)}finally{pushBusy=false;$("testPush").disabled=!pushDeviceId}};
$("loginForm").onsubmit=async event=>{
 event.preventDefault();if(busy)return;busy=true;$("loginForm").querySelector("button").disabled=true;token=$("key").value.trim();say("loginStatus","Checking Owner Key…");
 try{await loadQr();$("key").value="";$("login").hidden=true;$("editor").hidden=false;say("loginStatus","");await Promise.allSettled([loadRecords(),refreshPush().catch(error=>say("pushStatus",error.message,true))])}
 catch(error){token="";say("loginStatus",error.message,true)}
 finally{busy=false;$("loginForm").querySelector("button").disabled=false}
};
$("lock").onclick=()=>{if(busy||qrBusy||pushBusy||detailBusy||listBusy)return;token="";clearDetails();list=[];cursor=null;drawList();savedQr=draftQr=null;showQr(null);$("qrFile").value="";$("deviceList").replaceChildren();pushDeviceId="";$("testPush").disabled=true;$("editor").hidden=true;$("login").hidden=false;$("key").value="";$("key").focus()};
qrControls();
