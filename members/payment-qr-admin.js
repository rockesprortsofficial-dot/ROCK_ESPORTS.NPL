import {API} from "./config.js";
const $=id=>document.getElementById(id);
const MAX=2*1024*1024,types=["image/png","image/jpeg","image/webp"];
let token="",published=null,draft=null,url="",busy=false;
const status=message=>{$("status").textContent=message};
function controls(){
  $("publish").disabled=busy||!draft;$("cancel").disabled=busy||!draft;$("remove").disabled=busy||!published;$("file").disabled=busy;$("logout").disabled=busy;
}
function show(blob){
  if(url)URL.revokeObjectURL(url);url="";
  $("preview").removeAttribute("src");$("preview").hidden=!blob;$("empty").hidden=!!blob;
  if(blob){url=URL.createObjectURL(blob);$("preview").src=url}
}
async function request(method,body){
  const response=await fetch(API+"/api/admin/payment-qr",{method,headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":body.type}:{})},body,credentials:"omit",cache:"no-store"});
  if(!response.ok){let message;try{message=(await response.json()).error}catch{}throw Error(message||"Server error "+response.status)}
  return response;
}
$("loginForm").addEventListener("submit",async event=>{
  event.preventDefault();if(busy)return;
  busy=true;$("loginForm").querySelector("button").disabled=true;token=$("key").value.trim();$("loginStatus").textContent="Checking Owner Key…";
  try{
    const response=await request("GET");published=response.status===204?null:await response.blob();draft=null;
    $("key").value="";$("loginStatus").textContent="";$("login").hidden=true;$("editor").hidden=false;show(published);status(published?"Current public QR photo.":"No QR published. Choose the official payment QR photo.");
  }catch(error){token="";$("loginStatus").textContent=error.message}
  finally{busy=false;$("loginForm").querySelector("button").disabled=false;controls()}
});
$("file").addEventListener("change",async()=>{
  const file=$("file").files[0];if(!file)return;
  draft=null;busy=true;controls();
  try{
    if(!types.includes(file.type)||!file.size||file.size>MAX)throw Error("Choose a PNG, JPEG or WebP photo up to 2 MB.");
    const candidate=URL.createObjectURL(file);
    try{const img=new Image();img.src=candidate;await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error("Invalid photo")}finally{URL.revokeObjectURL(candidate)}
    draft=file;show(draft);status("Preview only. Save & Publish QR to make this photo public.");
  }catch(error){$("file").value="";show(published);status(error.message)}
  finally{busy=false;controls()}
});
$("cancel").onclick=()=>{draft=null;$("file").value="";show(published);status("Selection cancelled. Public photo unchanged.");controls()};
$("publish").onclick=async()=>{
  if(busy||!draft)return;
  if(!confirm("Publish this QR to the public website? Please confirm the payment recipient is correct."))return;
  busy=true;controls();status("Saving QR photo…");
  try{await request("PUT",draft);published=draft;draft=null;$("file").value="";show(published);status("QR saved and published. Updates may take about a minute to appear everywhere.")}
  catch(error){status("Not saved: "+error.message)}
  finally{busy=false;controls()}
};
$("remove").onclick=async()=>{
  if(busy||!published||!confirm("Remove the public payment QR photo?"))return;
  busy=true;controls();
  try{await request("POST");published=null;draft=null;$("file").value="";show(null);status("QR removed. Updates may take about a minute to appear everywhere.")}
  catch(error){status("Not removed: "+error.message)}
  finally{busy=false;controls()}
};
$("logout").onclick=()=>{if(busy)return;token="";draft=null;published=null;show(null);$("file").value="";$("editor").hidden=true;$("login").hidden=false;$("key").value="";$("key").focus();controls()};
controls();
