// Reuse the server-verified, Owner-approved device gate for ROCK ESPORTS FORM.
// The member report API independently checks the device and the published report.
// The menu must not depend on whether the financial report has been published yet.
const nav=document.getElementById("rockFinanceTransparencyNav");
const official=document.getElementById("rockOfficialRecordNav");
function sync(){
 if(nav)nav.hidden=!official||official.hidden||document.hidden;
}
if(nav&&official){
 new MutationObserver(sync).observe(official,{attributes:true,attributeFilter:["hidden"]});
 document.addEventListener("visibilitychange",sync);
 window.addEventListener("pagehide",()=>{nav.hidden=true});
 sync();
}
