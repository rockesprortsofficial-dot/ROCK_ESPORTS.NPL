import {API} from "./config.js";
const nav=document.getElementById("rockOfficialRecordNav");
const button=document.getElementById("rockSiteMenuToggle");
let sequence=0;
async function verify(){
 const id=++sequence;if(nav)nav.hidden=true;
 let key="";try{if(localStorage.getItem("rockAppPrivateWanted")==="false"||localStorage.getItem("rockAppUnlinkPending")==="true")return;key=localStorage.getItem("rockRulesDeviceCredentialV1")||""}catch{return}
 if(!/^[a-f0-9]{64}$/.test(key))return;
 try{const r=await fetch(API+"/api/record-form/access",{headers:{Authorization:"Bearer "+key},credentials:"omit",cache:"no-store"});if(id===sequence&&r.ok&&(await r.json()).approved===true&&!document.hidden)nav.hidden=false}catch{}
}
button?.addEventListener("click",verify);
window.addEventListener("storage",e=>{if(["rockRulesDeviceCredentialV1","rockAppPrivateWanted","rockAppUnlinkPending"].includes(e.key))verify()});
window.addEventListener("rock-member-session",verify);
window.addEventListener("pagehide",()=>{sequence++;if(nav)nav.hidden=true});
document.addEventListener("visibilitychange",()=>{if(document.hidden){sequence++;if(nav)nav.hidden=true}else verify()});
verify();
