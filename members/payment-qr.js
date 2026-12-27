import {API} from "./config.js";
const section=document.getElementById("payment-qr"), image=document.getElementById("rockPaymentQrImage"), status=document.getElementById("rockPaymentQrStatus"), download=document.getElementById("rockPaymentQrDownload");
let active=null,displayUrl="";
function clearImage(){
  image.hidden=true;download.hidden=true;image.removeAttribute("src");download.removeAttribute("href");
  if(displayUrl)URL.revokeObjectURL(displayUrl);displayUrl="";
}
async function open(){
  const entering=section.hidden;
  section.hidden=false;
  if(entering)requestAnimationFrame(()=>section.scrollIntoView({block:"start"}));
  if(active)return;
  const controller=new AbortController();active=controller;
  clearImage();status.textContent="Loading payment QR…";
  try{
    const response=await fetch(API+"/api/payment-qr",{credentials:"omit",cache:"no-store",signal:controller.signal});
    if(response.status===204){status.textContent="Payment QR is not available yet. / भुक्तानी QR हाल उपलब्ध छैन।";return}
    if(!response.ok)throw Error("Unavailable");
    const blob=await response.blob();
    if(controller.signal.aborted)return;
    if(!["image/png","image/jpeg","image/webp"].includes(blob.type))throw Error("Invalid photo");
    displayUrl=URL.createObjectURL(blob);image.src=displayUrl;await image.decode();
    if(controller.signal.aborted)return;
    image.hidden=false;download.href=displayUrl;download.download="ROCK-ESPORTS-PAYMENT-QR."+({"image/png":"png","image/jpeg":"jpg","image/webp":"webp"}[blob.type]);download.hidden=false;
    status.textContent="Scan using your banking app. / आफ्नो बैंकिङ एपबाट स्क्यान गर्नुहोस्।";
  }catch(error){if(!controller.signal.aborted){clearImage();status.textContent="QR could not load. Select PAYMENT QR again to retry. / पुनः प्रयास गर्नुहोस्।"}}
  finally{if(active===controller)active=null}
}
function route(){
  if(location.hash==="#payment-qr")open();
  else{active?.abort();active=null;clearImage();section.hidden=true}
}
window.addEventListener("hashchange",route);
document.querySelector('a[href="#payment-qr"]')?.addEventListener("click",()=>{if(location.hash==="#payment-qr")open()});
route();
