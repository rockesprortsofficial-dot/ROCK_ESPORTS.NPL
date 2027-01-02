import {API} from "../config.js";
const nav=document.getElementById("rockFinanceTransparencyNav");
let serial=0;
async function verify(){
 const t=++serial;if(nav)nav.hidden=true;if(!nav||document.hidden)return;
 let key;try{if(localStorage.getItem("rockAppPrivateWanted")==="false"||localStorage.getItem("rockAppUnlinkPending")==="true")return;key=localStorage.getItem("rockRulesDeviceCredentialV1")}catch{return}
 if(!/^[a-f0-9]{64}$/.test(key||""))return;
 try{const r=await fetch(API+"/api/finance/access",{headers:{Authorization:"Bearer "+key},credentials:"omit",cache:"no-store"});if(t===serial&&!document.hidden&&r.ok&&(await r.json()).approved===true)nav.hidden=false}catch{}
}
document.getElementById("rockSiteMenuToggle")?.addEventListener("click",verify);
window.addEventListener("rock-member-session",verify);
window.addEventListener("storage",e=>{if(["rockRulesDeviceCredentialV1","rockAppPrivateWanted","rockAppUnlinkPending"].includes(e.key))verify()});
window.addEventListener("pagehide",()=>{serial++;if(nav)nav.hidden=true});
document.addEventListener("visibilitychange",verify);
verify();
