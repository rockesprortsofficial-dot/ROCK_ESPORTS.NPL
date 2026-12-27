import {API} from "./config.js";
const $=id=>document.getElementById(id),form=$("supportForm"),kind=form.elements.kind,amount=$("amount"),MAX=2*1024*1024;
let busy=false,qrUrl="";
function updateKind(){
 const support=kind.value==="support",paid=$("paymentStatus").value==="paid";
 amount.required=support||paid;$("amountRequired").hidden=!amount.required;
 $("amountHint").textContent=amount.required?"Enter the contribution amount.":"Optional for sponsorship enquiries.";
 $("receipt").required=paid;$("receiptRequired").hidden=!paid;
 $("receiptHint").textContent=paid?"Attach payment proof for Owner review (up to 2 MB). Do not include passwords or PINs.":"Optional until paid. Up to 2 MB. No passwords or PINs.";
 $("submitButton").textContent=support?"SUBMIT SUPPORT FORM":"SUBMIT SPONSORSHIP REQUEST";
}
function updateApplicant(){
 const org=form.elements.applicant.value==="organization";
 $("organizationField").hidden=!org;$("organizationName").disabled=!org;$("organizationName").required=org;
 $("logoField").hidden=!org;$("companyLogo").disabled=!org;$("personPhotoField").hidden=org;$("personPhoto").disabled=org;
 if(org)$("personPhoto").value="";else{$("organizationName").value="";$("companyLogo").value=""}
 $("nameTitle").textContent=org?"Contact person’s full name *":"Full name *";$("nameHint").textContent=org?"सम्पर्क व्यक्तिको पूरा नाम":"पूरा नाम";$("fullName").placeholder=org?"Authorized contact person":"Your full name";
}
form.addEventListener("change",event=>{updateKind();if(event.target.name==="applicant")updateApplicant()});
function readAttachment(file,receipt=false){
 if(!file||!file.size)return Promise.resolve(null);
 if(file.size>MAX)return Promise.reject(Error("Each attachment must be 2 MB or smaller."));
 const types=["image/png","image/jpeg","image/webp",...(receipt?["application/pdf"]:[])];
 if(!types.includes(file.type))return Promise.reject(Error("Unsupported file format."));
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve({name:file.name,mime:file.type,data:String(reader.result).split(",")[1]});reader.onerror=()=>reject(Error("Could not read attachment."));reader.readAsDataURL(file)});
}
function status(message,ok=false){const el=$("submitStatus");el.textContent=message;el.hidden=false;el.style.borderColor=ok?"#357d6a":"#af7857";el.style.background=ok?"#14362e":"#35291f";el.style.color=ok?"#b6f4d7":"#ffdfb0"}
form.addEventListener("submit",async event=>{
 event.preventDefault();if(busy)return;busy=true;$("submitButton").disabled=true;status("Submitting your details… / विवरण पठाउँदै…");
 try{
  const data=new FormData(form),org=data.get("applicant")==="organization";
  const identity=await readAttachment(data.get(org?"logo":"personPhoto")),receipt=await readAttachment(data.get("receipt"),true);
  const draft={...Object.fromEntries([...data].filter(([,value])=>typeof value==="string")),identity,receipt,consent:data.get("consent")==="on"};
  const response=await fetch(API+"/api/sponsorship/submit",{method:"POST",credentials:"omit",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify(draft)});
  const result=await response.json();if(!response.ok||!result.ok)throw Error(result.error||"Unable to submit.");
  form.reset();updateKind();updateApplicant();
  status("Thank you! Your form was received for Owner review. / धन्यवाद! तपाईंको फारम प्राप्त भयो। Reference: "+result.reference.slice(0,8).toUpperCase()+". Payment, if reported, is not yet verified.",true);
 }catch(error){status("Not confirmed: "+error.message+" Your entries are retained. / पुनः प्रयास गर्नुहोस्।")}
 finally{busy=false;$("submitButton").disabled=false}
});
async function loadQr(){
 try{
  const response=await fetch(API+"/api/sponsorship/qr",{cache:"no-store",credentials:"omit"});
  if(response.status===204){$("qrNote").textContent="Payment QR is not available yet. / QR हाल उपलब्ध छैन।";return}
  if(!response.ok)throw Error("QR unavailable");
  const blob=await response.blob();if(!["image/png","image/jpeg","image/webp"].includes(blob.type))throw Error("Invalid QR");
  qrUrl=URL.createObjectURL(blob);$("qrImage").src=qrUrl;await $("qrImage").decode();$("placeholder").hidden=true;$("qrImage").hidden=false;$("qrNote").textContent="Scan in your mobile banking app. / मोबाइल बैंकिङबाट स्क्यान गर्नुहोस्।";
  $("download").href=qrUrl;$("download").download="ROCK-ESPORTS-SUPPORT-QR."+({"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[blob.type]);$("download").hidden=false;
 }catch{$("qrNote").textContent="QR could not load. Reopen this form to retry."}
}
function reportSize(){if(parent!==window)parent.postMessage({type:"rock-sponsorship-size",height:Math.ceil(document.querySelector("main").getBoundingClientRect().height)+12},location.origin)}
new ResizeObserver(reportSize).observe(document.querySelector("main"));updateKind();updateApplicant();loadQr();reportSize();
