import {API} from "./config.js";
import {applyAbout} from "./about-view.js";
let published=null;
window.rockApplyIndependentAbout=()=>{
  if(published)applyAbout(document.getElementById("about"),published);
};
async function load(){
  if(!API)return;
  try{
    const r=await fetch(API+"/api/about",{credentials:"omit",cache:"default",signal:AbortSignal.timeout?AbortSignal.timeout(9000):undefined});
    if(!r.ok)return;
    published=await r.json();
    window.rockApplyIndependentAbout();
  }catch{ /* The original About text remains intact if the new service is unavailable. */ }
}
load();
