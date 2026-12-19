const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const code=fs.readFileSync(__dirname+'/../meeting-room-chat.js','utf8');
const events=()=>{const m={};return {addEventListener:(k,f)=>(m[k] ||= []).push(f),dispatch:(k,e={})=>{for(const f of m[k]||[])f(e)}}};
class Node{
 constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.hidden=false;this.value='';this.style={};this.dataset={};this.classList={add(){},remove(){},toggle(){}};this.nodes={};}
 set innerHTML(s){for(const m of s.matchAll(/<([a-z]+)[^>]*?id="([^"]+)"([^>]*)>/g)){const n=new Node(m[1]);n.id=m[2];n.hidden=/\bhidden\b/.test(m[3]);this.nodes[m[2]]=n;}}
 querySelector(s){return this.nodes[s.slice(1)]||null;}
 append(...n){this.children.push(...n);}
 replaceChildren(...n){this.children=n;}
 setAttribute(){} replaceWith(n){this.replaced=n;} cloneNode(){return new Node('button');} before(){} remove(){this.removed=true;} focus(){}
}
const settle=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
(async()=>{
 const doc={...events(),visibilityState:'visible',documentElement:{style:{}},head:new Node('head'),body:new Node('body'),createElement:t=>new Node(t)};
 const nodes={rlJoin:new Node('button'),rlName:new Node('input'),rlCode:new Node('input'),rlPass:new Node('input'),rlStatus:new Node('p')};
 doc.getElementById=id=>nodes[id]||null;
 const win={...events()};win.dispatchEvent=e=>win.dispatch(e.type,e);
 const sw=events(),navigator={onLine:true,serviceWorker:sw};
 const requests=[],timers=new Map();let seq=0,now=Date.parse('2026-12-20T00:00:00Z'),invite=false;
 const ME='11111111-1111-4111-8111-111111111111',CALLER='22222222-2222-4222-8222-222222222222',CID='33333333-3333-4333-8333-333333333333';
 const storage=new Map([['rockMemberRememberedV1',JSON.stringify({refresh_token:'mock',expires_at:'2027-01-01'})]]);
 class Clock extends Date {constructor(...a){super(...(a.length?a:[now]));}static now(){return now;}}
 const set=(f,ms,repeat=false)=>{const id=++seq;timers.set(id,{f,at:now+ms,ms,repeat});return id;};
 const clear=id=>timers.delete(id);
 const advance=async ms=>{const until=now+ms;let rounds=0;while(true){await settle();const due=[...timers.entries()].filter(([id,x])=>x.at<=until).sort((a,b)=>a[1].at-b[1].at)[0];if(!due)break;if(++rounds>2000)throw Error('timer loop');const [id,x]=due;now=x.at;if(x.repeat)x.at+=x.ms;else timers.delete(id);x.f();}now=until;await settle();};
 const fetch=async(url,opt)=>{const b=JSON.parse(opt.body||'{}');requests.push(b.action);
  const calls=invite?{calls:[{id:CID,caller_id:CALLER,room_id:'44444444-4444-4444-8444-444444444444',mode:'audio',status:'ringing',created_at:new Clock().toISOString(),expires_at:new Clock(now+60000).toISOString()}],invites:[{call_id:CID,state:'ringing'}]}:{calls:[],invites:[]};
  let data;if(b.action==='resume')data={identity:ME,token:'mock',name:'Me',access_expires_at:'2027-01-01'};else if(b.action==='calls')data=calls;else if(b.action==='sync')data={rooms:{rooms:[]},calls,...(b.include_directory?{directory:{members:[{id:ME,real_name:'Me'},{id:CALLER,real_name:'Test Caller'}]}}:{})};else if(b.action==='revoke')data={ok:true};else throw Error('Unexpected API action '+b.action);return {ok:true,status:200,json:async()=>data};
 };
 const ctx={window:win,document:doc,navigator,location:{href:'https://test.invalid/',hash:''},history:{replaceState(){}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},crypto:require('node:crypto').webcrypto,URL,AbortSignal,Date:Clock,Event:class{constructor(t){this.type=t;}},CustomEvent:class{constructor(t,o){this.type=t;this.detail=o?.detail;}},fetch,setTimeout:(f,ms)=>set(f,ms),clearTimeout:clear,setInterval:(f,ms)=>set(f,ms,true),clearInterval:clear};
 vm.runInNewContext(code,ctx);
 await settle();const login=nodes.rlJoin.replaced;const app=doc.body.children.find(n=>n.id==='rpm');assert.ok(app);
 const count=a=>requests.filter(x=>x===a).length;
 assert.deepEqual(requests,['resume','calls']);assert.equal(app.hidden,true);
 await advance(14999);assert.equal(count('calls'),1);await advance(1);assert.equal(count('calls'),2);
 await login.onclick();assert.equal(count('sync'),1);await advance(3000);assert.equal(count('sync'),2);
 await app.nodes.rpmClose.onclick();const before=requests.length;await advance(4000);assert.equal(requests.length,before);
 doc.visibilityState='hidden';doc.dispatch('visibilitychange');await advance(29999);assert.equal(requests.length,before);await advance(1);assert.equal(count('calls'),3);
 invite=true;doc.visibilityState='visible';doc.dispatch('visibilitychange');await advance(1);
 assert.equal(app.nodes.rpmIncoming.hidden,false);assert.equal(app.nodes.rpmCallerName.textContent,'Test Caller');
 invite=false;await advance(3000);assert.equal(app.nodes.rpmIncoming.hidden,true);
 win.dispatch('pagehide');const stopped=requests.length;await advance(60000);assert.equal(requests.length,stopped);
 win.dispatch('pageshow',{persisted:true});await advance(1);assert.equal(requests.at(-1),'sync');assert.equal(requests.length,stopped+1);
 await app.nodes.rpmClose.onclick();
 invite=true;sw.dispatch('message',{data:{type:'ROCK_CALL_OPEN',call_id:CID}});await settle();assert.equal(app.nodes.rpmIncoming.hidden,false);assert.equal(app.nodes.rpmCallerName.textContent,'Test Caller');
 invite=false;await advance(3000);
 navigator.onLine=false;win.dispatch('offline');const off=requests.length;await advance(60000);assert.equal(requests.length,off);
 navigator.onLine=true;win.dispatch('online');await advance(1);assert.equal(requests.length,off+1);
 await app.nodes.rpmLogout.onclick();const out=requests.length;await advance(60000);assert.equal(requests.length,out);assert.equal(storage.has('rockMemberRememberedV1'),false);
 console.log('PASS: actual script in mocked DOM/clock and API; remembered login, 15s idle, 3s active, close, 30s hidden, call/name, pagehide/pageshow, push click, offline/online, logout. No network.');
})().catch(e=>{console.error(e);process.exitCode=1;});
