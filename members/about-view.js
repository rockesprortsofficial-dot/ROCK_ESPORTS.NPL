// Shared safe renderer for the public About section and the owner preview.
export const fallbackAbout={
  aboutText:"ROCK ESPORTS NEPAL is a PUBG MOBILE esports organization focused on competitive gaming, tournament management, team development and the esports community. We aim to create opportunities for talented players, build a strong team and grow the esports scene together.",
  visionTag:"ROCK ESPORTS",
  visionTitle:"Built for Competition.",
  visionText:"Discipline, teamwork, skill and long-term vision are at the heart of our organization."
};
export function applyAbout(root,data,{preview=false}={}){
  if(!root||!data)return;
  for(const k of Object.keys(fallbackAbout)){
    const el=root.querySelector("#"+k),value=data.profile?.[k];
    if(el&&typeof value==="string"&&value.trim())el.textContent=value;
    else if(el&&preview)el.textContent=fallbackAbout[k];
  }
  const rules=root.querySelector("#rock-rules"),heading=root.querySelector("#rockRulesTitle"),list=root.querySelector("#rockRulesList");
  if(!rules||!heading||!list)return;
  const items=Array.isArray(data.rules)?data.rules.map((x,i)=>({...x,number:x?.number||i+1})).filter(x=>x&&typeof x.body==="string"&&x.body.trim()):[];
  rules.hidden=items.length===0;
  heading.textContent=(typeof data.rulesTitle==="string"&&data.rulesTitle.trim())||"RULES & REGULATIONS";
  list.replaceChildren(...items.map(({title,body,number})=>{
    const li=document.createElement("li");li.value=number;li.setAttribute("data-rule-number",String(number).padStart(2,"0"));
    if(typeof title==="string"&&title.trim()){const h=document.createElement("h4");h.textContent=title;li.append(h)}
    const p=document.createElement("p");p.textContent=body;li.append(p);return li;
  }));
}
