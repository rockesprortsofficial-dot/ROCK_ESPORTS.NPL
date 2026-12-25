import {API} from "./config.js";
import {applyAbout} from "./about-view.js?v=privacy1";
const STORAGE="rockRulesDeviceCredentialV1";
const HEX=/^[a-f0-9]{64}$/;
let publicData=null,memberData=null,access=null,busy=false,again=false,epoch=0;
const root=()=>document.getElementById("about");
const token=()=>{try{return localStorage.getItem(STORAGE)||""}catch{return ""}};
const hex=bytes=>Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,"0")).join("");
const signal=()=>AbortSignal.timeout?AbortSignal.timeout(9000):undefined;
window.rockApplyIndependentAbout=()=>{if(publicData)applyAbout(root(),memberData||publicData)};
function resetPrivate(){memberData=null;window.rockApplyIndependentAbout()}
// A notification permission or browser flag is NOT proof of membership.
// Only an owner-approved cryptographic device credential can read private rules.
async function eligible(){
  try{
    if(window.Notification?.permission!=="granted"||localStorage.getItem("rockAppPrivateWanted")==="false"||localStorage.getItem("rockAppUnlinkPending")==="true")return false;
    const registration=await navigator.serviceWorker?.getRegistration();
    return !!(await registration?.pushManager?.getSubscription());
  }catch{return false}
}
function ensureAccess(){
  if(access)return access;
  const host=root()?.querySelector("#rock-rules")?.parentElement;if(!host)return null;
  const box=document.createElement("div");box.className="rock-member-rule-access";box.hidden=true;
  const button=document.createElement("button");button.type="button";button.textContent="Member device access";
  const status=document.createElement("p");status.setAttribute("role","status");
  const code=document.createElement("input");code.type="text";code.readOnly=true;code.hidden=true;code.setAttribute("aria-label","Device approval code");
  const copy=document.createElement("button");copy.type="button";copy.textContent="Copy approval code";copy.hidden=true;
  const check=document.createElement("button");check.type="button";check.textContent="Check approval";check.hidden=true;
  box.append(button,status,code,copy,check);host.append(box);access={box,button,status,code,copy,check};
  copy.onclick=async()=>{try{await navigator.clipboard.writeText(code.value);status.textContent="Code copied. Send it to the Owner once for approval."}catch{code.focus();code.select();status.textContent="Copy the selected code and send it to the Owner."}};
  check.onclick=()=>void refreshMember();
  button.onclick=async()=>{
    if(!(await eligible())){status.textContent="Enable notifications on this device first.";return}
    try{
      let value=token();if(!HEX.test(value)){value=hex(crypto.getRandomValues(new Uint8Array(32)));localStorage.setItem(STORAGE,value);if(token()!==value)throw Error("This browser cannot remember the approved device.")}
      code.value=hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
      code.hidden=copy.hidden=check.hidden=false;status.textContent="Send this one-time approval code to the Owner. No member ID or password is needed. / यो कोड एकपटक Owner लाई पठाउनुहोस्।";
    }catch(e){status.textContent=e.message||"Device storage unavailable."}
  };
  return access;
}
async function refreshMember(){
  if(busy){again=true;return}busy=true;const current=++epoch;
  try{
    const ok=await eligible();const a=ok?ensureAccess():access;
    if(current!==epoch||document.hidden)return;
    if(a)a.box.hidden=!ok;
    const value=token();
    if(!ok||!HEX.test(value)){resetPrivate();return}
    // Only credentials created for the independent Rules service are sent here.
    const r=await fetch(API+"/api/about/member",{headers:{Authorization:"Bearer "+value},credentials:"omit",cache:"no-store",signal:signal()});
    if(current!==epoch||document.hidden)return;
    if(!r.ok){resetPrivate();if(a){a.button.hidden=false;a.check.hidden=false;a.status.textContent=r.status===401?"Device not approved yet. Tap Member device access to copy your approval code.":"Member access temporarily unavailable."}return}
    const data=await r.json();if(current!==epoch||document.hidden)return;
    memberData=data;window.rockApplyIndependentAbout();if(a){a.button.hidden=a.code.hidden=a.copy.hidden=a.check.hidden=true;a.status.textContent="✓ Verified member device";}
  }catch{resetPrivate();if(access){access.button.hidden=false;access.status.textContent="Could not verify member access. Please try again."}}
  finally{busy=false;if(again){again=false;void refreshMember()}}
}
async function load(){
  if(!API)return;
  try{
    const r=await fetch(API+"/api/about",{credentials:"omit",cache:"no-store",signal:signal()});
    if(r.ok){publicData=await r.json();window.rockApplyIndependentAbout()}
  }catch{ /* Original About remains if Cloudflare is unavailable. */ }
  if(!document.hidden)void refreshMember();
}
// Clear protected text before leaving; revalidate whenever the member returns.
window.addEventListener("pagehide",()=>{++epoch;resetPrivate()});
window.addEventListener("pageshow",e=>{if(e.persisted)void refreshMember()});
document.addEventListener("visibilitychange",()=>{if(document.hidden){++epoch;resetPrivate()}else void refreshMember()});
window.addEventListener("hashchange",()=>{if(location.hash==="#about")void refreshMember()});
window.addEventListener("rock-connect-push-ready",()=>{if(location.hash==="#about")void refreshMember()});
window.addEventListener("rock-member-session",()=>{if(location.hash==="#about")void refreshMember()});
window.addEventListener("storage",e=>{if(e.key===STORAGE||e.key==="rockAppPrivateWanted"||e.key==="rockAppUnlinkPending")void refreshMember()});
load();
// A deliberate opt-out hides member content immediately on this browser.
// Server-side access remains under Owner approval/revocation.
document.addEventListener("change",e=>{
  if(e.target?.id==="rockAppMembers"&&!e.target.checked){++epoch;resetPrivate();if(access)access.box.hidden=true;}
});
