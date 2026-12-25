import {API} from "./config.js";
import {applyAbout} from "./about-view.js?v=privacy1";
const DEMO=false;
const $=id=>document.getElementById(id);
const fields=["aboutText","visionTag","visionTitle","visionText"];
const blank=()=>({version:"0",profile:{aboutText:"",visionTag:"",visionTitle:"",visionText:""},rulesTitle:"RULES & REGULATIONS",rules:[]});
let saved=blank(),draft=blank(),token="",busy=false,dirty=false;
const copy=x=>JSON.parse(JSON.stringify(x));
const status=s=>$("status").textContent=s;
const input=k=>$(k+"Input");
async function request(method,body,suffix=""){
  const r=await fetch(API+"/api/admin/about"+suffix,{method,headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},body:body?JSON.stringify(body):undefined,credentials:"omit",cache:"no-store"});
  if(!r.ok){let err;try{err=(await r.json()).error}catch{}throw Error(err||"Server error "+r.status)}
  return r.json();
}
const audience=(r,i)=>r.visibility==="members"?"members":r.visibility==="public"?"public":i<4?"public":"members";
function preview(){const all=$("previewAudience").value==="members";const numbered=draft.rules.map((r,i)=>({...r,visibility:audience(r,i),number:i+1}));applyAbout($("aboutPreview"),{...draft,rules:all?numbered:numbered.filter(r=>r.visibility==="public")},{preview:true})}
$("previewAudience").onchange=preview;
function change(){dirty=true;preview();status("Draft changed. Save & Publish to update rules for their selected audience.")}
function rules(){
  const root=$("ruleList");root.replaceChildren();
  draft.rules.forEach((rule,i)=>{
    const card=document.createElement("article");card.className="about-rule-card";
    const bar=document.createElement("div");bar.className="toolbar";const n=document.createElement("strong");n.textContent="Rule "+(i+1);bar.append(n);
    for(const [symbol,delta] of [["↑",-1],["↓",1]]){const action=document.createElement("button");action.type="button";action.textContent=symbol;action.setAttribute("aria-label","Move rule "+(i+1)+(delta<0?" up":" down"));action.disabled=i+delta<0||i+delta>=draft.rules.length;action.onclick=()=>{if(busy)return;const j=i+delta;[draft.rules[i],draft.rules[j]]=[draft.rules[j],draft.rules[i]];rules();change()};bar.append(action)}
    const remove=document.createElement("button");remove.type="button";remove.className="danger";remove.textContent="Remove";remove.onclick=()=>{if(busy)return;draft.rules.splice(i,1);rules();change()};bar.append(remove);card.append(bar);
    for(const [key,title,max] of [["title","Rule heading (optional)",160],["body","Rule description",3000]]){const label=document.createElement("label");label.textContent=title;const el=document.createElement(key==="body"?"textarea":"input");el.maxLength=max;el.value=rule[key]||"";if(key==="body"){el.rows=3;el.required=true}el.oninput=()=>{rule[key]=el.value;change()};label.append(el);card.append(label)}
    const visibility=document.createElement("label");visibility.textContent="Visibility / Privacy";
    const select=document.createElement("select");select.setAttribute("aria-label","Rule "+(i+1)+" visibility");
    for(const [value,label] of [["public","🌐 Public — Everyone"],["members","🔒 Members Only — Approved devices"]]){const option=document.createElement("option");option.value=value;option.textContent=label;select.append(option)}
    rule.visibility=audience(rule,i);select.value=rule.visibility;select.onchange=()=>{rule.visibility=select.value;change()};visibility.append(select);card.append(visibility);
    root.append(card);
  });
  $("addRule").disabled=draft.rules.length>=100;
}
function render(){
  for(const k of fields)input(k).value=draft.profile[k]||"";
  input("rulesTitle").value=draft.rulesTitle||"RULES & REGULATIONS";rules();preview();
}
function showEditor(){
  $("login").hidden=true;$("editor").hidden=false;$("demoNotice").hidden=!DEMO;
  draft=copy(saved);dirty=false;render();void loadDevices();status(DEMO?"Preview mode — local only.":"Loaded. Existing website text is unchanged until you publish.");
}
function lock(){
  if(dirty&&!confirm("Discard unsaved changes and lock?"))return;
  token="";saved=blank();draft=blank();dirty=false;$("editor").hidden=true;$("login").hidden=false;$("deviceList").replaceChildren();$("deviceCode").value="";$("deviceLabel").value="";$("key").value="";$("loginStatus").textContent="Owner control locked.";
}
function setBusy(value){
  busy=value;for(const el of $("editor").querySelectorAll("input,textarea,select,button"))el.disabled=value;
  if(!value)rules();
}
$("loginForm").onsubmit=async e=>{e.preventDefault();if(busy)return;token=$("key").value;$("key").value="";$("loginStatus").textContent="Checking owner key…";busy=true;try{saved=await request("GET");showEditor()}catch(err){token="";$("loginStatus").textContent=err.message}finally{busy=false}};
for(const k of fields)input(k).oninput=()=>{draft.profile[k]=input(k).value;change()};
input("rulesTitle").oninput=()=>{draft.rulesTitle=input("rulesTitle").value;change()};
$("addRule").onclick=()=>{if(busy||draft.rules.length>=100)return;draft.rules.push({title:"",body:"",visibility:draft.rules.length<4?"public":"members"});rules();change();$("ruleList").lastElementChild?.querySelector("input")?.focus()};
$("logout").onclick=lock;
$("save").onclick=async()=>{
  if(busy)return;
  if(draft.rules.some(x=>!x.body.trim())){status("Please write each rule's description, or remove the empty rule.");return}
  if(new TextEncoder().encode(JSON.stringify(draft)).length>160000){status("Too much text. Shorten the rules.");return}
  setBusy(true);status(DEMO?"Saving preview…":"Publishing About & Rules…");
  try{saved=DEMO?copy(draft):await request("PUT",draft);draft=copy(saved);dirty=false;render();status(DEMO?"Preview updated for this session; nothing published.":"Published. Public rules are visible to everyone; private rules are served only to approved member devices.")}catch(err){status("Save failed: "+err.message)}finally{setBusy(false)}
};
$("reload").onclick=async()=>{if(busy||(dirty&&!confirm("Discard unsaved changes and reload?")))return;setBusy(true);try{if(!DEMO)saved=await request("GET");draft=copy(saved);dirty=false;render();status("Saved content loaded.")}catch(err){status("Reload failed: "+err.message)}finally{setBusy(false)}};
let deviceBusy=false;
const deviceStatus=s=>$("deviceStatus").textContent=s;
async function loadDevices(){
  if(DEMO||!token)return;const session=token;
  try{const data=await request("GET",undefined,"/devices");if(token!==session)return;
    const list=$("deviceList");list.replaceChildren();
    if(!data.devices.length){const p=document.createElement("p");p.className="small";p.textContent="No approved devices yet.";list.append(p)}
    for(const d of data.devices){const row=document.createElement("div");row.className="rule-device-row";const title=document.createElement("span");title.textContent=d.label;const revoke=document.createElement("button");revoke.type="button";revoke.className="danger";revoke.textContent="Revoke";revoke.onclick=()=>{if(confirm("Remove member rules access for "+d.label+"?"))void changeDevice("revoke",d.code)};row.append(title,revoke);list.append(row)}
  }catch(e){if(token===session)deviceStatus("Device list unavailable: "+e.message)}
}
async function changeDevice(action,code,label){
  if(deviceBusy||busy||!token)return;
  deviceBusy=true;deviceStatus(action==="approve"?"Approving device…":"Revoking access…");
  try{await request("POST",{action,code,label},"/devices");if(action==="approve"){$("deviceCode").value="";$("deviceLabel").value=""}deviceStatus(action==="approve"?"Device approved. Member can now open About without a password (allow up to a minute).":"Access revoked. Changes may take up to a minute to propagate.");await loadDevices()}
  catch(e){deviceStatus(e.message)}finally{deviceBusy=false}
}
$("approveDevice").onclick=()=>{const code=$("deviceCode").value.trim().toLowerCase(),label=$("deviceLabel").value.trim();if(!/^[a-f0-9]{64}$/.test(code)||!label){deviceStatus("Enter the member's copied device approval code and name/label.");return}void changeDevice("approve",code,label)};
$("refreshDevices").onclick=()=>void loadDevices();
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue=""}});
if(DEMO){saved={...blank(),rules:[{title:"Discipline & teamwork",body:"Example: Write your organization's own expectations for members here."},{title:"Fair play",body:"Example: Write your official competition rules here."}]};showEditor()}
