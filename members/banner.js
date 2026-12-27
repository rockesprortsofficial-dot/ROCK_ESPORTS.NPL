import { API } from "./config.js";
const css = new URL("./banner.css?v=snowzoom1", import.meta.url).href;
const stage = new URL("./stage.webp", import.meta.url).href;
const safePhoto = (value) => typeof value === "string" && (/^data:image\/(webp|png|jpeg);base64,[\w+/=]+$/.test(value) || (API && value.startsWith(API + "/api/portrait/")));
const flag = code => /^[A-Z]{2}$/.test(code || "") ? String.fromCodePoint(...[...code].map(c=>127397+c.charCodeAt(0))) : "";
const iconMarkup = [
  '<svg viewBox="0 0 24 24"><path d="M7 7h10c3 0 5 4 5 8 0 2-2 3-4 2l-3-3H9l-3 3c-2 1-4 0-4-2 0-4 2-8 5-8Z"/><path d="M8 9v5M5.5 11.5h5M16 10h.1M19 13h.1" stroke="#071325" stroke-width="2" stroke-linecap="round"/></svg>',
  '<span class="uid-icon">UID</span>',
  '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="17" rx="3"/><path d="M7 2v7M17 2v7M2 11h20M7 15h2m3 0h2m3 0h2M7 18h2m3 0h2m3 0h2" stroke="#071325" stroke-width="2" stroke-linecap="round" fill="none"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M12 1a8 8 0 0 0-8 8c0 6 8 14 8 14s8-8 8-14a8 8 0 0 0-8-8Z"/><circle cx="12" cy="9" r="3.2" fill="#071325"/></svg>'
];
export class RockOfficialMembers extends HTMLElement {
  constructor(){
    super(); this.attachShadow({mode:"open"});
    this.items=[];this.index=0;this.timer=null;this.playing=true;this.visible=true;this.speed=5;this.rotation=20;this.zoomed=false;
  }
  connectedCallback(){
    if(this.rootReady)return;
    this.rootReady=true;
    this.shadowRoot.innerHTML=`<link rel="stylesheet" href="${css}">
      <section class="wrap" aria-label="ROCK ESPORTS official members" hidden>
        <div class="scene" role="region" aria-label="Official members carousel">
          <img class="stage" src="${stage}" alt="" width="1672" height="941" decoding="async">
          <div class="mountain-snow" aria-hidden="true"><span class="snow-layer snow-far"></span><span class="snow-layer snow-mid"></span><span class="snow-layer snow-near"></span></div>
          <span class="led led-ring" aria-hidden="true"></span><span class="led-orbit led-orbit-blue" aria-hidden="true"></span><span class="led-orbit led-orbit-white" aria-hidden="true"></span><span class="led led-panel" aria-hidden="true"></span>
          <span class="led led-platform" aria-hidden="true"></span><span class="led-scan" aria-hidden="true"></span>
          <div class="dynamic portrait-area"><span class="portrait-fallback" aria-hidden="true">♟</span><img class="portrait" alt="" hidden></div>
          <div class="dynamic namebox metallic"><span class="member-name"></span><span class="nationality" aria-label="Nationality"></span></div>
          <div class="dynamic role-gold"><span class="member-role"></span></div>
          <div class="dynamic role-base metallic"><span class="base-role"></span></div>
          <dl class="dynamic fields">${["PUBG","UID","JOINED","LOCATION"].map((label,i)=>`<div class="detail"><dt>${iconMarkup[i]}<span>${label}</span></dt><dd class="detail-${i}"></dd></div>`).join("")}</dl>
          <div class="base-clip" aria-hidden="true"><div class="base-perspective"><div class="base-spin">${Array.from({length:6},(_,i)=>`<span class="base-text" style="--angle:${i*60}deg">ROCK ESPORTS</span>`).join("")}</div></div></div>
          <button type="button" class="zoom-trigger" aria-label="Enlarge current member banner" title="Click to enlarge member banner" hidden></button>
          <div class="controls"><button type="button" class="pause" aria-label="Pause member slideshow">Ⅱ</button><div class="dots" role="group" aria-label="Choose member"></div><span class="counter"></span></div>
          <span class="demo-label" hidden>DESIGN PREVIEW · ILLUSTRATIVE PORTRAIT</span>
        </div>
        <div class="mobile-details" aria-hidden="true"><strong class="mobile-name"></strong><span class="mobile-role"></span><div class="mobile-grid"></div></div>
      </section>
      <dialog class="zoom-dialog" aria-label="Enlarged member banner">
        <div class="zoom-toolbar"><button type="button" class="zoom-close" aria-label="Close enlarged member banner" autofocus>×</button></div>
        <div class="zoom-content"></div>
      </dialog>`;
    this.wrap=this.shadowRoot.querySelector(".wrap");this.scene=this.shadowRoot.querySelector(".scene");
    this.$=s=>this.shadowRoot.querySelector(s);
    this.$(".pause").onclick=()=>{this.playing=!this.playing;this.updatePause();this.schedule()};
    this.dialog=this.$(".zoom-dialog");
    this.zoomTrigger=this.$(".zoom-trigger");
    this.mobileDetails=this.$(".mobile-details");
    this.zoomTrigger.hidden=this.hasAttribute("manual")||typeof this.dialog.showModal!=="function";
    this.zoomTrigger.onclick=()=>this.openZoom();
    this.$(".zoom-close").onclick=()=>this.closeZoom();
    this.dialog.addEventListener("cancel",e=>{e.preventDefault();this.closeZoom()});
    this.dialog.addEventListener("close",()=>{if(!this.dialog.open)this.restoreZoom()});
    this.dialog.addEventListener("click",e=>{if(e.target===this.dialog)this.closeZoom()});
    this.scene.addEventListener("keydown",e=>{if(!this.zoomed&&(e.key==="ArrowLeft"||e.key==="ArrowRight")){e.preventDefault();this.go(e.key==="ArrowLeft"?-1:1)}});
    this.observer=new IntersectionObserver(([e])=>{this.visible=e.isIntersecting;this.scene.classList.toggle("offscreen",!this.visible&&!this.zoomed);this.schedule()},{threshold:.05});
    this.observer.observe(this.scene);
    this.fitRole=()=>this.fitLabels();
    if(typeof ResizeObserver==="function"){this.roleObserver=new ResizeObserver(this.fitRole);this.roleObserver.observe(this.$(".role-base"));}
    this.$("link").addEventListener("load",this.fitRole);
    document.fonts?.addEventListener("loadingdone",this.fitRole);
    document.fonts?.ready.then(this.fitRole);
    this.visibilityChanged=()=>this.schedule();document.addEventListener("visibilitychange",this.visibilityChanged);
    this.motion=matchMedia("(prefers-reduced-motion: reduce)");this.playing=!this.motion.matches;
    this.updatePause();if(this.pending){this.setRoster(this.pending);this.pending=null;} else if(API && !this.hasAttribute("manual"))this.load();
  }
  disconnectedCallback(){if(this.zoomed)this.closeZoom(false);clearTimeout(this.timer);this.observer?.disconnect();this.roleObserver?.disconnect();document.fonts?.removeEventListener("loadingdone",this.fitRole);document.removeEventListener("visibilitychange",this.visibilityChanged);}
  openZoom(){
    if(this.zoomed||!this.items.length||this.zoomTrigger.hidden)return;
    this.zoomed=true;
    this.schedule();
    // Keep the original page space and move the live scene, not a second roster/photo.
    this.wrap.style.minHeight=this.wrap.getBoundingClientRect().height+"px";
    this.zoomTrigger.hidden=true;
    this.$(".controls").inert=true;
    this.mobileDetails.removeAttribute("aria-hidden");
    this.$(".zoom-content").append(this.scene,this.mobileDetails);
    this.scene.classList.remove("offscreen");
    try{this.dialog.showModal();}catch{this.restoreZoom();return;}
    this.$(".zoom-close").focus({preventScroll:true});
    this.fitLabels();
  }
  closeZoom(restoreFocus=true){
    if(!this.zoomed)return;
    if(this.dialog.open)this.dialog.close();
    this.restoreZoom(restoreFocus);
  }
  restoreZoom(restoreFocus=true){
    if(!this.zoomed)return;
    this.wrap.append(this.scene,this.mobileDetails);
    this.wrap.style.minHeight="";
    this.mobileDetails.setAttribute("aria-hidden","true");
    this.$(".controls").inert=false;
    this.zoomTrigger.hidden=false;
    this.zoomed=false;
    this.scene.classList.toggle("offscreen",!this.visible);
    this.fitLabels();
    this.schedule();
    if(restoreFocus&&this.isConnected)this.zoomTrigger.focus({preventScroll:true});
  }
  async load(){
    try{
      const r=await fetch(API+"/api/members",{credentials:"omit",cache:"default",signal:AbortSignal.timeout?AbortSignal.timeout(9000):undefined});
      if(!r.ok)throw Error("Roster unavailable");
      this.setRoster(await r.json());
    }catch(e){console.warn("Official members temporarily unavailable.");}
  }
  setRoster(data){
    if(!this.rootReady){this.pending=data;return;}
    if(this.zoomed)this.closeZoom(false);
    this.items=(Array.isArray(data?.members)?data.members:[]).filter(x=>x && !x.hidden && typeof x.name==="string" && x.name.trim());
    this.index=0;this.speed=Math.min(60,Math.max(2,Number(data?.speed)||5));this.rotation=Math.min(30,Math.max(3,Number(data?.rotation)||20));
    this.scene.style.setProperty("--rotation",this.rotation+"s");this.wrap.hidden=!this.items.length;
    this.$(".demo-label").hidden=!data?.demo;
    this.renderDots();this.show();this.schedule();
  }
  renderDots(){
    const dots=this.$(".dots");dots.replaceChildren();
    if(this.items.length<=10)this.items.forEach((m,i)=>{const b=document.createElement("button");b.type="button";b.className="dot";b.setAttribute("aria-label","Show "+m.name);b.onclick=()=>{this.index=i;this.show();this.schedule()};dots.append(b)});
  }
  updatePause(){const b=this.$(".pause");b.textContent=this.playing?"Ⅱ":"▶";b.setAttribute("aria-label",this.playing?"Pause member slideshow":"Resume member slideshow");b.setAttribute("aria-pressed",String(!this.playing));}
  fitLabel(boxSelector,labelSelector,wrap=false){
    const box=this.$(boxSelector),label=this.$(labelSelector);
    if(!box.clientWidth||!box.clientHeight||!label.textContent)return;
    label.style.fontSize="";
    const style=getComputedStyle(box);
    const width=box.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-1;
    const height=box.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom)-1;
    if(width<=0||height<=0)return;
    for(let pass=0;pass<5;pass++){
      const size=parseFloat(getComputedStyle(label).fontSize),bounds=label.getBoundingClientRect();
      if(!bounds.width||!bounds.height||!Number.isFinite(size))return;
      const widthRatio=wrap?(label.scrollWidth>label.clientWidth+1?label.clientWidth/label.scrollWidth:1):width/bounds.width;
      const ratio=Math.min(1,widthRatio,height/bounds.height);
      if(ratio>=.999)return;
      label.style.fontSize=(size*ratio*.985)+"px";
    }
  }
  fitLabels(){
    this.fitLabel(".namebox",".member-name",true);
    this.fitLabel(".role-base",".base-role");
    this.fitLabel(".role-gold",".member-role");
  }
  show(){
    if(!this.items.length)return;const m=this.items[this.index], role=m.role||"MEMBER";
    const put=(s,t)=>this.$(s).textContent=t||"—";
    put(".member-name",m.name);put(".member-role",role);put(".base-role",role);put(".nationality",flag(m.nationality)||"🇳🇵");
    const fields=[m.pubg,m.uid,m.joined,(m.location||"")+(flag(m.country)?" "+flag(m.country):"")];
    fields.forEach((v,i)=>put(".detail-"+i,v));
    put(".mobile-name",m.name);put(".mobile-role",role);
    this.$(".mobile-grid").replaceChildren(...fields.map((v,i)=>{let d=document.createElement("div"),l=document.createElement("small"),b=document.createElement("strong");l.textContent=["PUBG","UID","JOINED","LOCATION"][i];b.textContent=v||"—";d.append(l,b);return d}));
    const img=this.$(".portrait"), fallback=this.$(".portrait-fallback"), photo=m.photoData||(m.photo && API?API+"/api/portrait/"+m.photo:"");
    img.hidden=true;fallback.hidden=false;img.alt="Portrait of "+m.name;
    if(safePhoto(photo)){
      img.onload=()=>{img.hidden=false;fallback.hidden=true;};img.onerror=()=>{img.hidden=true;fallback.hidden=false;};
      img.src=photo;
      if(img.complete && img.naturalWidth)img.onload();
    }else img.removeAttribute("src");
    img.style.setProperty("--zoom",Math.max(.5,Math.min(2.5,Number(m.zoom)||1)));
    img.style.setProperty("--px",Math.max(-30,Math.min(30,Number(m.x)||0))+"%");
    img.style.setProperty("--py",Math.max(-30,Math.min(30,Number(m.y)||0))+"%");
    this.$(".namebox").style.setProperty("--name-size",m.name.length>28?"3.45cqw":m.name.length>19?"3.8cqw":"4.35cqw");
    this.fitLabels();
    this.$(".counter").textContent=(this.index+1)+"/"+this.items.length;
    [...this.$(".dots").children].forEach((d,i)=>{d.classList.toggle("selected",i===this.index);d.setAttribute("aria-pressed",String(i===this.index))});
    for(const el of this.shadowRoot.querySelectorAll(".dynamic")){el.classList.remove("arrive");void el.offsetWidth;el.classList.add("arrive")}
    const next=this.items[(this.index+1)%this.items.length];if(next!==m&&API&&next.photo){const preload=new Image();preload.src=API+"/api/portrait/"+next.photo;}
  }
  go(delta){if(!this.zoomed&&this.items.length){this.index=(this.index+delta+this.items.length)%this.items.length;this.show();this.schedule()}}
  schedule(){clearTimeout(this.timer);if(!this.zoomed&&this.playing&&this.visible&&!document.hidden&&this.items.length>1)this.timer=setTimeout(()=>this.go(1),this.speed*1000)}
}
customElements.define("rock-official-members",RockOfficialMembers);
