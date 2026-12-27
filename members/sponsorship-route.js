const section=document.getElementById("sponsorship-support"),frame=document.getElementById("rockSponsorshipFrame");
function route(){
 const selected=location.hash==="#sponsorship-support";
 section.hidden=!selected;
 if(selected&&!frame.hasAttribute("src"))frame.src=new URL("./members/sponsorship.html",document.baseURI).href;
}
window.addEventListener("message",event=>{
 if(event.origin!==location.origin||event.source!==frame.contentWindow||event.data?.type!=="rock-sponsorship-size")return;
 const height=Number(event.data.height);if(Number.isFinite(height)&&height>=300&&height<=10000)frame.style.height=Math.ceil(height)+"px";
});
window.addEventListener("hashchange",route);route();
