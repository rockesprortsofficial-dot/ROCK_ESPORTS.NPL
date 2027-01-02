import {API} from '../config.js';
import {monthly,totals,formerMembers,publicSnapshot,today} from './ledger.mjs';
const $=id=>document.getElementById(id),app=$('app'),dialog=$('editor'),mode=document.body.dataset.mode;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=x=>x===null||x===undefined?'—':'रु. '+(x/100).toLocaleString('en-IN',{maximumFractionDigits:2});
const num=x=>x===null||x===undefined?'':String(x/100);
const amount=x=>{if(!/^\d+(\.\d{1,2})?$/.test(x))throw Error('Enter a valid NPR amount (up to two decimals)');return Math.round(Number(x)*100)};
const monthNow=()=>today().slice(0,7);
let key='',rev=0,state=null,actor='',tab=mode==='owner'?'owner-admin':'members',month=monthNow(),filter='ALL',report=null,scope='all',levyRows=[],offset=0,nextOffset=null,levyLoaded=false,busy=false;
const allowedActor=mode==='owner'?'owner':'treasurer';
const nav=[['members','MEMBER RECORD'],['levy-view','LEVY VIEW'],['levy','LEVY VERIFICATION'],['income','INCOME RECORD'],['expense','EXPENSE CONTROL'],['out','MEMBER OUT RECORD'],['monthly','MONTHLY REPORT'],['annual','ANNUAL REPORT'],['history','EDIT & PUBLISH HISTORY']];
function message(t,err=false){$('status').textContent=t;$('status').classList.toggle('error',err)}
async function request(path,options={}){
 const token=key;if(!token)throw Error('Authorization required');
 const res=await fetch(API+'/api/finance/'+path,{...options,headers:{Authorization:'Bearer '+token,...options.headers},cache:'no-store',credentials:'omit',redirect:'error'});
 if(!res.ok){let r=await res.json().catch(()=>({}));throw Object.assign(Error(r.error||'Service unavailable: '+res.status),{status:res.status})}
 return res;
}
function deviceKey(){try{if(localStorage.getItem('rockAppPrivateWanted')==='false'||localStorage.getItem('rockAppUnlinkPending')==='true')return '';return localStorage.getItem('rockRulesDeviceCredentialV1')||''}catch{return ''}}
function badge(s){return '<span class="pill '+esc(s.toLowerCase().replaceAll(' ','-'))+'">'+esc(s)+(s==='PAID'?' ✓':'')+'</span>'}
const metric=(label,x,cls='')=>'<div class="metric"><span>'+esc(label)+'</span><strong class="'+cls+'">'+esc(x)+'</strong></div>';
const count=(label,n,cls='')=>'<div><strong class="'+cls+'">'+esc(n)+'</strong><span>'+esc(label)+'</span></div>';
const btn=(label,action,attrs='',style='outline')=>'<button class="'+style+'" data-action="'+action+'" '+attrs+'>'+esc(label)+'</button>';
function table(headers,rows){if(!rows.length)return '<div class="empty">कुनै विवरण छैन। / No records</div>';return '<div class="table-wrap"><table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
const panel=(title,body)=>'<section class="panel"><h2>'+esc(title)+'</h2>'+body+'</section>';
const line=(name,amt,cls='')=>'<div class="lineitem"><span>'+esc(name)+'</span><strong class="'+cls+'">'+esc(fmt(amt))+'</strong></div>';
function summaries(t,due){return '<div class="summary">'+metric('कुल आम्दानी · Total income',fmt(t.income),'good')+metric('कुल खर्च · Total expense',fmt(t.expense),'bad')+metric('वास्तविक मौज्दात · Balance',fmt(t.balance),t.balance<0?'bad':'good')+metric('उठ्न बाँकी · Levy due',due===null?'Rate required':fmt(due),'warning')+'</div>'}
const sumDue=rows=>rows.some(r=>r.remaining===null)?null:rows.reduce((n,r)=>n+r.remaining,0);
function monthRows(s,m){return monthly(s,m).filter(r=>m!==monthNow()||r.active)}
function memberTable(rows){return table(['नाम / Member','तिर्नुपर्ने','प्रमाणित रकम','बाँकी','स्थिति','भुक्तानी मिति'],rows.map(r=>[esc(r.name)+(!r.active?' <small>Former</small>':'')+'<br><small>'+esc(r.role)+'</small>',esc(fmt(r.due)),esc(fmt(r.paid)),esc(fmt(r.remaining)),badge(r.status),esc(r.date||'—')]))}
function quickMemberRecords(rows){
 if(!rows.length)return '<div class="empty">कुनै सदस्य छैन। / No members</div>';
 return '<div class="quick-list">'+rows.map(r=>{
  const attrs='data-id="'+esc(r.id)+'"';
  const transactions=state.payments.filter(p=>p.memberId===r.id&&p.month===month);
  const rateOptions=[opt('','दर छान्नुहोस् / Select rate',r.due===null),opt(25000,'नेपाल · रु. 250',r.due===25000),opt(100000,'विदेश · रु. 1,000',r.due===100000)].join('');
  return '<article class="quick-member" data-member="'+esc(r.id)+'"><div class="quick-name"><strong>'+esc(r.name)+'</strong><small>'+esc(r.role)+(r.active?'':' · Former member')+'</small>'+badge(r.status)+'</div><div class="quick-rate"><label>मासिक दर<select data-quick-rate="'+esc(r.id)+'" aria-label="'+esc(r.name)+' levy rate">'+rateOptions+'</select></label></div><div class="quick-money"><span>तिरेको <strong class="good">'+esc(fmt(r.paid))+'</strong></span><span>बाँकी <strong>'+esc(fmt(r.remaining))+'</strong></span></div><div class="quick-buttons">'+btn('✓ PAID','quick-paid',attrs+(r.due===null||r.remaining===0?' disabled':''),'publish')+btn('✗ UNPAID','quick-unpaid',attrs+(!transactions.some(p=>p.status!=='void')?' disabled':''),'quick-unpaid')+'</div><details class="quick-details"><summary>विवरण / Correction</summary>'+transactions.map(p=>'<div class="lineitem"><span>'+esc(fmt(p.amount))+' · '+esc(p.date)+' · '+esc(p.status)+'</span>'+btn('Edit','payment','data-id="'+esc(p.id)+'"')+'</div>').join('')+btn('Historical / partial payment','add-payment',attrs)+'</details></article>';
 }).join('')+'</div>';
}
function formPaymentButtons(row,existing){
 const attrs='data-id="'+esc(row.id)+'"';
 return '<div class="quick-form-actions">'+(existing?.status==='verified'?badge('PAID'):btn('✓ PAID','quick-form-paid',attrs,'publish'))+(existing?.status==='void'||existing?.status==='rejected'?badge('UNPAID'):btn('✗ UNPAID','quick-form-unpaid',attrs,'quick-unpaid'))+btn('Details / correction','review',attrs)+'</div>';
}
function monthlyCounts(rows){const paid=rows.filter(r=>r.status==='PAID').length;const un=rows.filter(r=>['UNPAID','REJECTED','PARTIAL PAID'].includes(r.status)).length;const pending=rows.filter(r=>r.status==='PENDING').length;const needs=rows.length-paid-un-pending;return '<div class="counts">'+count('सदस्य / Members',rows.length)+count('तिरेका / Paid',paid,'good')+count('तिर्न बाँकी / Due',un,'bad')+count('जाँच / Pending',pending,'warning')+'</div>'+(needs?'<div class="notice alert">'+needs+' सदस्यको लेभी दर तोक्न बाँकी छ।</div>':'')+'<div class="progress" aria-label="Payment progress"><i style="width:'+ (rows.length?paid/rows.length*100:0)+'%"></i></div>'}
function monthPicker(){return '<label>महिना / Month<input type="month" id="month" value="'+esc(month)+'"></label>'}
function renderControl(){
 if(!state)return;const rows=monthRows(state,month),t=totals(state),active=state.members.filter(m=>m.active).length;
 const last=state.published?.publishedAt||'अझै प्रकाशित छैन';
 let body=summaries(t,sumDue(rows))+'<div class="panel published"><div><b>'+active+' / 28</b> सक्रिय सदस्य · '+(28-active)+' खाली स्थान<br><small>Last publish: '+esc(last)+'</small></div><div class="controls">'+btn('Refresh','refresh')+btn('Preview report','preview')+btn('PUBLISH FINANCIAL REPORT','publish','','publish')+'</div></div>';
 const visibleNav=actor==='owner'?[['owner-admin','OWNER ADMIN / EDIT CONTROL'],['owner-website','WEBSITE ADMIN / EDIT'],...nav]:nav;
 body+='<nav class="tabs" aria-label="Finance departments">'+visibleNav.map(([k,title])=>'<button data-action="tab" data-id="'+k+'" class="'+(tab===k?'active ':'')+(k==='out'?'out':'')+'">'+esc(title)+'</button>').join('')+'</nav>';
 if(tab==='members'){
  const filtered=filter==='ALL'?rows:rows.filter(r=>r.status===filter);
  body+=panel('MEMBER RECORD — आधिकारिक सूची','<div class="notice"><b>सिधै ✓ PAID / ✗ UNPAID</b> — बैंकमा रकम आएको जाँच गरेर मात्र PAID थिच्नुहोस्। बाँकी लेभी स्वतः जोडिन्छ। आजको नेपाल मिति भुक्तानी मिति हुन्छ; पुरानो मिति वा आंशिक रकमका लागि Correction खोल्नुहोस्। दर एकपटक छान्नुहोस्। नाम ROCK ESPORTS FORM बाट आउँछ।</div><div class="toolbar">'+monthPicker()+'<label>स्थिति / Filter<select id="filter">'+['ALL','PAID','UNPAID','PENDING','PARTIAL PAID','REJECTED','RATE REQUIRED'].map(s=>'<option'+(filter===s?' selected':'')+'>'+s+'</option>').join('')+'</select></label></div>'+monthlyCounts(rows)+quickMemberRecords(filtered));

 }
 if(actor==='owner'&&tab==='owner-admin'){
  body+=panel('OWNER ADMIN / EDIT CONTROL','<div class="controls" style="margin-bottom:14px"><a class="button outline" href="../../?owner=1#finance-management">OPEN EXISTING FINANCE ADMIN / EDIT</a>'+btn('OPEN WEBSITE ADMIN / EDIT PANEL','tab','data-id="owner-website"','publish')+'</div><div class="notice alert">पुरानो आर्थिक हिसाब पूर्ण रूपमा सुरक्षित र जाँच नगरेसम्म वास्तविक रिपोर्ट Publish नगर्नुहोस्।</div>'+btn('Set existing Treasurer login','treasurer-setup')+' '+btn('Set verified opening balance','opening')+' '+btn('Private ledger backup (JSON)','backup')+table(['सदस्य','Start date','Historical correction'],state.members.map(m=>[esc(m.name),esc(m.periods[0].start),btn('Correct start date','membership-start','data-id="'+esc(m.id)+'"')])));
 }
 if(tab==='levy-view'){
  body+=panel('MONTHLY LEVY · VIEW ONLY', '<div class="notice">पुरानै आधिकारिक LEVY FORM बाट आएका विवरण। यो पढ्न मात्र मिल्ने View हो। वित्तीय हिसाबमा रकम जोड्न LEVY VERIFICATION मा बैंक जाँच गरेर प्रमाणित गर्नुहोस्।</div><div class="toolbar">'+btn('Refresh LEVY VIEW','levy-refresh')+btn('Open verification','tab','data-id="levy"','publish')+'<a class="button outline" href="../../#finance-management" target="_blank" rel="noopener noreferrer">Original Finance Archive / LEVY VIEW</a></div>'+(levyLoaded?table(['फारमको नाम','रकम','महिना','Bank payment date','Submitted at','Transaction reference','रसिद','Recorded status'],levyRows.map(r=>{const existing=state.payments.find(p=>p.sourceId===r.id);return[esc(r.name),esc(fmt(r.amount)),esc(r.month||'—'),esc(r.date||'—'),esc(r.receivedAt),esc(r.reference||'—'),esc(r.receiptCount?'Protected receipt ('+r.receiptCount+')':'No receipt'),badge(existing?(existing.status==='verified'?'VERIFIED':existing.status.toUpperCase()):'NOT VERIFIED')]})):'<div class="empty">Loading official LEVY VIEW…</div>')+'<div class="pagination">'+btn('Previous','levy-prev',offset===0?'disabled':'')+btn('Next','levy-next',nextOffset===null?'disabled':'')+'</div>');
 }
 if(tab==='levy'){
  body+=panel('LEVY FORM — Payment verification','<div class="toolbar"><p class="muted">पुरानै LEVY VIEW बाट आएको विवरण। रकम र reference सही भए सिधै PAID थिच्नुहोस्। UNPAID ले यो submission को प्रमाणित रकम सच्याउँछ; सदस्यको अन्य भुक्तानी सुरक्षित रहन्छ। व्यक्तिगत रसिद मूल सुरक्षित खातामा मात्र हेर्न मिल्छ।</p>'+btn('Refresh LEVY FORM','levy-refresh')+'<a class="button outline" href="../../#finance-management" target="_blank" rel="noopener noreferrer">Existing LEVY VIEW</a>'+btn('Historical / partial correction','add-payment')+'</div>'+(levyLoaded?table(['फारमको नाम','रकम','महिना','बुझाएको मिति','रसिद','Check'],levyRows.map(r=>{const existing=state.payments.find(p=>p.sourceId===r.id);return [esc(r.name),esc(fmt(r.amount)),esc(r.month||'—'),esc(r.receivedAt),r.receiptCount?'<span class="pill pending">'+esc('Protected receipt ('+r.receiptCount+')')+'</span>':'No receipt',formPaymentButtons(r,existing)]})):'<div class="empty">Loading official LEVY FORM…</div>')+'<div class="pagination">'+btn('Previous','levy-prev',offset===0?'disabled':'')+btn('Next','levy-next',nextOffset===null?'disabled':'')+'</div>');
  body+=panel('Recorded levy transactions',table(['सदस्य','महिना','रकम','मिति','स्थिति','Edit'],state.payments.map(p=>[esc(state.members.find(m=>m.id===p.memberId)?.name),esc(p.month),esc(fmt(p.amount)),esc(p.date),badge(p.status==='verified'?'PAID':p.status.toUpperCase()),btn('Edit','payment','data-id="'+esc(p.id)+'"')])));
 }
 if(tab==='income'||tab==='expense'){
  const direction=tab,entries=state.entries.filter(e=>e.direction===direction);
  const heading=direction==='income'?'INCOME RECORD':'EXPENSE CONTROL';
  body+=panel(heading,'<div class="toolbar">'+(direction==='income'?'<span>प्रमाणित लेभी स्वतः जोडिन्छ: <b>'+esc(fmt(t.current+t.former))+'</b></span>':'<span>खर्च: <b>'+esc(fmt(t.expense))+'</b></span>')+btn('Add '+direction,'entry','data-id="'+direction+'"','publish')+'</div>'+table(['Date','Title','Category','Amount','Status','Receipt','Edit'],entries.map(e=>[esc(e.date),esc(e.title),esc(e.category),esc(fmt(e.amount)),badge(e.status),e.receipt?btn('View receipt','receipt','data-id="'+esc(e.receipt)+'"'):'—',btn('Edit','edit-entry','data-id="'+esc(e.id)+'"')])));
 }
 if(tab==='out')body+=panel('MEMBER OUT RECORD — पूर्व सदस्य',formerPanel(formerMembers(state)));
 if(tab==='monthly'||tab==='annual'){
  const snap=publicSnapshot(state);
  body+=panel(tab==='monthly'?'MONTHLY REPORT':'ANNUAL REPORT','<div class="notice">Draft report — नयाँ विवरण Publish गरेपछि मात्र सदस्यहरूले हेर्न पाउँछन्।</div><div class="controls">'+btn('Preview report','preview')+btn('PDF / Print','print')+btn('Excel report','excel')+'</div>'+reportUI(snap,tab==='monthly'?month:month.slice(0,4),true));
 }
 if(tab==='history'){
  body+=panel('PUBLISH HISTORY',table(['Published at','By','Income','Expense','Balance','Archive'],[...state.publishHistory].reverse().map(h=>[esc(h.publishedAt),esc(h.publishedBy),esc(fmt(h.totals.income)),esc(fmt(h.totals.expense)),esc(fmt(h.totals.balance)),h.revision?btn('View copy','publication','data-id="'+esc(h.revision)+'"'):'—'])));
  body+=panel('EDIT HISTORY',table(['Date','Actor','Action','Previous','Updated'],[...state.history].reverse().map(h=>[esc(h.at),esc(h.actor),esc(h.action),'<small>'+esc(JSON.stringify(h.previous))+'</small>','<small>'+esc(JSON.stringify(h.current))+'</small>'])));
 }
 app.innerHTML=body;
 if(mode==='owner')syncWebsiteAdmin();
}
// Use the original website editor itself, not a second implementation or data copy.
// No iframe is created before Owner authentication or before opening this tab.
let websiteAdminFrame=null;
function closeWebsiteAdmin(){
 const panel=$('websiteAdminPanel'),host=$('websiteAdminFrameHost');
 if(panel)panel.hidden=true;
 if(websiteAdminFrame){websiteAdminFrame.remove();websiteAdminFrame=null}
 if(host)host.replaceChildren();
}
function leaveWebsiteAdmin(){
 if(tab==='owner-website'&&websiteAdminFrame&&!window.confirm('Save any changes in the website editor before leaving. Close the editor?'))return;
 tab='owner-admin';closeWebsiteAdmin();renderControl();
}
function syncWebsiteAdmin(){
 const panel=$('websiteAdminPanel'),host=$('websiteAdminFrameHost');
 if(!panel||!host)return;
 if(mode!=='owner'||actor!=='owner'||!key||tab!=='owner-website'){closeWebsiteAdmin();return}
 panel.hidden=false;
 if(websiteAdminFrame)return;
 const frame=document.createElement('iframe');
 frame.title='ROCK ESPORTS — original Owner Admin / Edit';
 frame.referrerPolicy='no-referrer';
 frame.style.cssText='display:block;width:100%;height:calc(100vh - 120px);min-height:540px;border:1px solid #285170;border-radius:12px;background:#06101c';
 frame.addEventListener('load',()=>{
  try{
   // Original Admin/Edit links can open their existing independent controls inside
   // the frame. If its Finance link is used, return to this same dashboard instead
   // of nesting another finance system.
   const path=frame.contentWindow.location.pathname;
   if(path.endsWith('/members/finance/owner-control.html')){
    tab='owner-admin';closeWebsiteAdmin();renderControl();return;
   }
   const doc=frame.contentDocument;
   if(!doc?.getElementById('adminOverlay'))return;
   // Layout styling is limited to the embedded copy; the original website stays unchanged.
   if(!doc.getElementById('rockFinanceEmbedStyles')){
    const style=doc.createElement('style');style.id='rockFinanceEmbedStyles';
    style.textContent='body::before{content:"";position:fixed;inset:0;background:#06101c;z-index:99;pointer-events:none}#adminOverlay.open{padding:0;background:#06101c}#adminOverlay.open>.modal{width:100%;max-width:none;height:100%;max-height:100%;border-radius:0}#loginOverlay.open{background:#06101c}#rockAiChatRoot,#rockIntroSequence{display:none!important}';
    doc.head.append(style);
   }
   doc.querySelectorAll('#adminOverlay button[onclick="closeAdmin()"],#loginOverlay button[onclick="closeLogin()"]').forEach(button=>{
    button.addEventListener('click',()=>{tab='owner-admin';closeWebsiteAdmin();renderControl()},{once:true});
   });
  }catch{/* External sign-in and independent admin pages keep their existing behavior. */}
 });
 frame.src='../../?owner=1';
 websiteAdminFrame=frame;host.append(frame);
}
function formerPanel(former,period='all'){
 if(period!=='all')former=former.map(m=>{const rows=m.rows.filter(r=>r.date.startsWith(period));return {...m,rows,total:rows.reduce((a,r)=>a+r.amount,0)}});
 const sum=former.reduce((n,r)=>n+r.total,0);return '<div class="counts">'+count('पूर्व सदस्य / Former members',former.length)+count('कुल योगदान / Included contribution',fmt(sum),'good')+'</div><div class="notice">पूर्व सदस्यको योगदान कुल आम्दानीभित्रै समावेश छ; यो अतिरिक्त रकम होइन।<br>Former member contributions are already included in total income. Do not add them again.</div>'+ (former.length?former.map(r=>'<details><summary>'+esc(r.name)+' · '+esc(fmt(r.total))+' <small>OUT '+esc(r.outAt)+'</small></summary>'+table(['Month','Payment date','Amount'],r.rows.map(x=>[esc(x.month),esc(x.date),esc(fmt(x.amount))]))+'</details>').join(''):'<div class="empty">अहिले पूर्व सदस्य छैनन्।</div>');
}
function reportUI(snap,period='all',draft=false){
 const m=/^\d{4}-\d{2}$/.test(period),year=/^\d{4}$/.test(period);
 const t=m?snap.months[period]?.totals:year?snap.years[period]:snap.totals;
 if(!t)return '<div class="empty">यस अवधिको रिपोर्ट छैन।</div>';
 const reportMonth=m?period:year?Object.keys(snap.months).filter(x=>x.startsWith(period)).sort().at(-1):snap.currentMonth;
 let rows=snap.months[reportMonth]?.members||[];
 if(reportMonth===snap.currentMonth)rows=rows.filter(r=>r.active);
 const unpaid=rows.filter(r=>r.status!=='PAID'),paid=rows.filter(r=>r.status==='PAID');
 const incomes=t.income? [t.current,t.former,t.other].map(x=>x/t.income*100):[0,0,0];
 const entries=snap.entries.filter(e=>period==='all'||e.date.startsWith(period));
 const incomeEntries=entries.filter(e=>e.direction==='income'),expenseEntries=entries.filter(e=>e.direction==='expense');
 return summaries(t,sumDue(rows))+'<section class="panel"><div class="toolbar"><h2>आम्दानीको वर्गीकरण</h2><span class="subtle">'+esc(period==='all'?'All recorded periods':period)+'</span></div><div class="bar">'+incomes.map(p=>'<i style="width:'+p+'%"></i>').join('')+'</div>'+line('वर्तमान सदस्यको योगदान',t.current)+line('पूर्व सदस्यको योगदान (समावेश)',t.former)+line('अन्य आम्दानी',t.other)+line('कुल आम्दानी',t.income,'good')+line('सुरुवाती मौज्दात',t.opening)+line('कुल खर्च',t.expense,'bad')+line('वास्तविक मौज्दात',t.balance,'good')+'</section><section class="panel"><h2>MONTHLY LEVY STATUS · '+esc(reportMonth||'—')+'</h2>'+monthlyCounts(rows)+'<h3 class="bad">UNPAID / PENDING MEMBERS — '+unpaid.length+'</h3>'+memberTable(unpaid)+'<div class="lineitem"><b>उठ्न बाँकी कुल रकम</b><strong class="bad">'+esc(fmt(sumDue(rows)))+'</strong></div><h3 class="good">PAID MEMBERS — '+paid.length+'</h3>'+memberTable(paid)+'</section><div class="report-grid">'+panel('आम्दानीको विवरण',line('प्रमाणित लेभी',t.current+t.former)+table(['Date','Title','Amount'],incomeEntries.map(e=>[esc(e.date),esc(e.title),esc(fmt(e.amount))])))+panel('खर्चको विवरण',table(['Date','Title','Amount'],expenseEntries.map(e=>[esc(e.date),esc(e.title),esc(fmt(e.amount))])))+'</div>'+panel('MEMBER OUT – FINANCIAL RECORD · '+(period==='all'?'All recorded periods':period),formerPanel(snap.former,period))+(!draft?'<div class="panel published"><b>Published by '+esc(snap.publishedBy)+'</b><small>'+esc(new Date(snap.publishedAt).toLocaleString('en-GB',{timeZone:'Asia/Kathmandu'}))+' Nepal time</small></div>':'');
}
function renderMember(){
 if(!report){app.innerHTML='<section class="panel empty">अहिलेसम्म प्रकाशित आर्थिक रिपोर्ट छैन। / No published report yet.</section>';return}
 let opts='<option value="all">All recorded periods</option>'+Object.keys(report.years).reverse().map(y=>'<option value="'+y+'" '+(scope===y?'selected':'')+'>'+y+' — Annual</option>').join('')+Object.keys(report.months).reverse().map(m=>'<option value="'+m+'" '+(scope===m?'selected':'')+'>'+m+' — Monthly</option>').join('');
 app.innerHTML='<div class="toolbar panel"><b>Published Financial Report</b><label>अवधि / Report period<select id="scope">'+opts+'</select></label></div>'+reportUI(report,scope);
}
async function refresh(){
 const data=await (await request('draft')).json();if(data.actor!==allowedActor)throw Error('This account is not authorized for this control panel.');rev=data.rev;state=data.state;actor=data.actor;renderControl();
}
// Member UI is fail-closed. Only the backend-verified device can reveal it.
let memberGeneration=0,memberRequest=null,memberCheckPending=false;
function lockMember(title='PRIVATE ACCESS',detail='Owner बाट अनुमति प्राप्त डिभाइसमा मात्र प्रवेश गर्न मिल्छ।'){
 memberGeneration++;memberRequest?.abort();memberRequest=null;
 report=null;key='';app.replaceChildren();$('memberDashboard').hidden=true;
 $('memberGate').hidden=false;$('gateTitle').textContent=title;$('gateStatus').textContent=detail;
 document.title='ROCK ESPORTS | Private access';
}
function showMember(){
 $('memberDashboard').hidden=false;$('memberGate').hidden=true;document.title='ROCK ESPORTS | Financial Transparency';
}
async function loadMember(){
 lockMember('CHECKING PERMISSION','डिभाइसको अनुमति जाँच हुँदैछ…');
 if(document.hidden)return;
 const token=deviceKey();
 if(!/^[a-f0-9]{64}$/.test(token)){lockMember('ACCESS RESTRICTED','यो डिभाइसमा प्रवेश अनुमति छैन। / Owner-approved member devices only.');return}
 key=token;
 const generation=memberGeneration,controller=typeof AbortController==='function'?new AbortController():null;
 memberRequest=controller;
 const current=()=>generation===memberGeneration&&token===deviceKey()&&!document.hidden;
 try{
  const data=await(await request('member',controller?{signal:controller.signal}:{})).json();
  if(!current())return;
  report=data.report;message('');renderMember();showMember();
 }catch(e){
  if(!current())return;
  // The API returns this exact readiness status only AFTER device approval.
  if(e.status===503&&e.message==='Financial reports are not live yet'){
   message('');app.innerHTML='<section class="panel empty">आर्थिक रिपोर्ट सदस्यका लागि अझै उपलब्ध छैन। प्रकाशित भएपछि यहाँ देखिनेछ। / The financial report will appear here when publication is enabled.</section>';showMember();
  }else if(e.status===401||e.status===403){lockMember('ACCESS RESTRICTED','यो डिभाइसमा प्रवेश अनुमति छैन। / Owner-approved member devices only.')}
  else lockMember('PERMISSION CHECK UNAVAILABLE','अनुमति जाँच हुन सकेन। फेरि जाँच गर्नुहोस्। / Check again.');
 }finally{if(generation===memberGeneration)memberRequest=null}
}
async function recheckMember(){
 // Revalidate while the dashboard is visible, without downloading any ledger.
 if(memberCheckPending||document.hidden||$('memberDashboard').hidden)return;
 const token=deviceKey(),generation=memberGeneration;
 if(!/^[a-f0-9]{64}$/.test(token)||token!==key){lockMember('ACCESS RESTRICTED');return}
 memberCheckPending=true;
 const controller=typeof AbortController==='function'?new AbortController():null;
 const timer=setTimeout(()=>controller?.abort(),10000);
 try{
  const r=await fetch(API+'/api/record-form/access',{headers:{Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',redirect:'error',...(controller?{signal:controller.signal}:{})});
  const allowed=r.ok&&(await r.json()).approved===true;
  if(generation===memberGeneration&&!document.hidden&&(!allowed||token!==deviceKey()))lockMember('ACCESS RESTRICTED','यो डिभाइसमा प्रवेश अनुमति छैन। / Owner-approved member devices only.');
 }catch{
  if(generation===memberGeneration&&!document.hidden)lockMember('PERMISSION CHECK UNAVAILABLE','अनुमति जाँच हुन सकेन। फेरि जाँच गर्नुहोस्। / Check again.');
 }finally{clearTimeout(timer);memberCheckPending=false}
}

async function saveActions(actions){
 if(busy)throw Error('Please wait');busy=true;
 let completed=0;
 try{
  for(const action of actions){
   const data=await(await request('action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rev,action})})).json();
   rev=data.rev;state=data.state;actor=data.actor;completed++;
  }
  renderControl();message('Saved successfully · सुरक्षित भयो।');
 }catch(err){
  if(completed){renderControl();throw Error(completed+' / '+actions.length+' records saved. Refresh and review remaining records. '+err.message)}
  throw err;
 }finally{busy=false}
}
const save=action=>saveActions([action]);
const QUICK_REF='MANUAL-CHECK-';
const manualCheck=p=>String(p?.reference||'').startsWith(QUICK_REF)||String(p?.note||'').startsWith('Manual PAID verification by authorized finance user');
const memberMonth=(memberId,m)=>monthly(state,m).find(r=>r.id===memberId);
function assertNoManualDuplicate(memberId,m,amount,paymentId){
 const row=memberMonth(memberId,m);
 const other=state.payments.filter(p=>p.memberId===memberId&&p.month===m&&p.id!==paymentId&&p.status==='verified');
 if(row?.due!=null&&(other.some(manualCheck)||manualCheck(state.payments.find(p=>p.id===paymentId)))&&other.reduce((n,p)=>n+p.amount,0)+amount>row.due)throw Error('यो महिनाको लेभी पहिले नै PAID भएको हुन सक्छ। पहिले manual record सच्याउनुहोस्; दोहोरो रकम नजोड्नुहोस्।');
}
async function quickPaid(memberId){
 const r=memberMonth(memberId,month);
 if(!r||r.due===null)throw Error('पहिले सही मासिक दर छान्नुहोस्।');
 if(!r.remaining)return;
 const id=crypto.randomUUID();
 await save({type:'payment',id,memberId,month,date:today(),amount:r.remaining,status:'verified',sourceId:'',reference:QUICK_REF+id,note:'Manual PAID verification by authorized finance user; internal check ID, not bank transaction reference. Date recorded as Nepal verification date.'});
 message(r.name+' · PAID ✓ · '+fmt(r.remaining)+' added. Draft saved.');
}
async function quickUnpaid(memberId){
 const r=memberMonth(memberId,month);
 if(!r)return;
 const records=state.payments.filter(p=>p.memberId===memberId&&p.month===month&&p.status!=='void');
 if(!records.length)return;
 if(!window.confirm(r.name+' — '+month+' लाई UNPAID बनाउने? '+fmt(r.paid)+' प्रमाणित रकम कुल हिसाबबाट हट्छ। पुरानो रेकर्ड र Edit History सुरक्षित रहन्छ।'))return;
 await saveActions(records.map(p=>({...p,type:'payment',status:'void',note:((p.note||'')+' | Corrected to UNPAID').slice(0,500)})));
 message(r.name+' · UNPAID · correction saved. पुरानो रेकर्ड सुरक्षित छ।');
}
function formCandidate(row,existing){
 if(!row)throw Error('LEVY FORM record unavailable. Refresh.');
 if(existing)return {...existing};
 const matches=state.members.filter(m=>m.name.normalize('NFC').trim()===String(row.name||'').normalize('NFC').trim());
 if(matches.length!==1||!/^\d{4}-(0[1-9]|1[0-2])$/.test(row.month||'')||!/^\d{4}-\d{2}-\d{2}$/.test(row.date||'')||!Number.isSafeInteger(row.amount)||row.amount<=0)throw Error('फारमको नाम, महिना, मिति वा रकम अस्पष्ट छ। Details / correction बाट सही विवरण मिलाउनुहोस्।');
 return {id:crypto.randomUUID(),memberId:matches[0].id,month:row.month,date:row.date,amount:row.amount,sourceId:row.id,reference:row.reference||'',note:''};
}
async function quickForm(rowId,paid){
 const row=levyRows.find(r=>r.id===rowId),existing=state.payments.find(p=>p.sourceId===rowId),candidate=formCandidate(row,existing);
 if(paid){
  if(existing?.status==='verified')return;
  if(!candidate.reference.trim())throw Error('फारममा बैंकको transaction reference छैन। Member Record बाट रकम पुष्टि गरी PAID लगाउनुहोस् वा Details प्रयोग गर्नुहोस्।');
  const item=memberMonth(candidate.memberId,candidate.month);
  if(!item||item.due===null)throw Error('MEMBER RECORD मा पहिले सदस्यको सही लेभी दर तोक्नुहोस्।');
  if(candidate.amount>item.remaining)throw Error('लेभी पहिले नै प्रमाणित भएको हुन सक्छ। दोहोरो रकम नजोडिने गरी Details / correction जाँच्नुहोस्।');
  assertNoManualDuplicate(candidate.memberId,candidate.month,candidate.amount,candidate.id);
  await save({...candidate,type:'payment',status:'verified',note:((candidate.note||'')+' | Verified directly from official LEVY FORM').slice(0,500)});
 }else{
  if(existing?.status==='verified'&&!window.confirm('यो प्रमाणित रकम '+fmt(existing.amount)+' कुल हिसाबबाट हटाउने? पुरानो रेकर्ड सुरक्षित रहन्छ।'))return;
  await save({...candidate,type:'payment',status:'void',note:((candidate.note||'')+' | Marked UNPAID / not verified').slice(0,500)});
 }
 message('Saved successfully · '+(paid?'PAID ✓':'UNPAID')+' · Draft saved.');
}
async function loadLevy(o=0){
 try{const data=await(await request('levy?offset='+o)).json();levyRows=data.rows;offset=o;nextOffset=data.nextOffset;levyLoaded=true;message('Existing LEVY VIEW · '+levyRows.length+' submissions');}catch(e){levyRows=[];levyLoaded=true;message(e.message,true)}if(tab==='levy'||tab==='levy-view')renderControl();
}
function openForm(title,html,submit){
 dialog.innerHTML='<div class="toolbar"><h2 style="margin:0">'+esc(title)+'</h2><button type="button" class="outline" id="close-editor">Close</button></div><form id="editor-form"><div class="fields">'+html+'</div><p id="editor-status" role="status" class="error"></p><button type="submit" class="publish" style="width:100%">SAVE</button></form>';
 $('close-editor').onclick=()=>dialog.close();
 $('editor-form').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('[type=submit]');if(button.disabled)return;button.disabled=true;$('editor-status').textContent='Saving…';try{await submit(new FormData(e.target));dialog.close()}catch(err){$('editor-status').textContent=err.message}finally{button.disabled=false}};
 if(!dialog.open)dialog.showModal();
}
const fld=(label,name,type,value='',attrs='')=>'<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+attrs+'></label>';
const opt=(value,label,selected)=>'<option value="'+esc(value)+'" '+(selected?'selected':'')+'>'+esc(label)+'</option>';
const sel=(label,name,options)=>'<label>'+esc(label)+'<select name="'+name+'" required>'+options.join('')+'</select></label>';
const area=(label,name,value='')=>'<label class="wide">'+esc(label)+'<textarea name="'+name+'">'+esc(value)+'</textarea></label>';
function rate(id){
 const m=state.members.find(x=>x.id===id),row=monthly(state,month).find(x=>x.id===id);
 openForm('Levy rate — '+m.name,fld('Effective month','month','month',month,'required')+sel('नेपाल / विदेश','rate',[opt('','Select',row?.due==null),opt(25000,'Nepal — NPR 250',row?.due===25000),opt(100000,'Overseas — NPR 1,000',row?.due===100000)]),f=>save({type:'rate',memberId:id,month:f.get('month'),rate:Number(f.get('rate'))}));
}
function payment(p={},row=null,initial=''){
 const sourceId=p.sourceId||row?.id||'',same=row?state.members.filter(m=>m.name.normalize('NFC').trim()===row.name.normalize('NFC').trim()):[];
 const selected=p.memberId||initial||(same.length===1?same[0].id:'');
 const status=p.status||'pending';
 const proposedMonth=p.month||(/^\d{4}-(0[1-9]|1[0-2])$/.test(row?.month||'')?row.month:row?'':month);
 const proposedDate=p.date||(/^\d{4}-\d{2}-\d{2}$/.test(row?.date||'')?row.date:row?'':today());
 const note=row?'<div class="wide notice">LEVY FORM: '+esc(row.name)+' · '+esc(row.receivedAt)+' · '+esc(row.month||'month not recognised')+'. Confirm the member and bank record before verification.</div>':'';
 openForm('LEVY PAYMENT VERIFICATION',note+sel('Official member','memberId',[opt('','Select member',!selected),...state.members.map(m=>opt(m.id,m.name+(m.active?'':' — Member Out'),selected===m.id))])+fld('Levy month','month','month',proposedMonth,'required')+fld('Bank payment date','date','date',proposedDate,'required')+fld('Amount (NPR)','amount','number',num(p.amount??row?.amount),'required min="0" step="0.01"')+fld(manualCheck(p)?'Internal verification ID (not bank reference)':'Bank transaction reference','reference','text',p.reference||row?.reference||'','maxlength="125"')+sel('Payment state','status',[['pending','Pending'],['verified','Verified / PAID'],['rejected','Rejected'],['void','Void / correction']].map(([v,l])=>opt(v,l,status===v)))+area('Internal note','note',p.note||'')+'<label class="wide check"><input type="checkbox" name="checked"> बैंकमा रकम आएको र transaction reference सही भएको पुष्टि गरेँ।</label>',async f=>{
  if(f.get('status')==='verified'&&!f.get('checked'))throw Error('Bank verification tick is required');
  if(f.get('status')==='verified')assertNoManualDuplicate(f.get('memberId'),f.get('month'),amount(f.get('amount')),p.id);
  await save({type:'payment',id:p.id||crypto.randomUUID(),memberId:f.get('memberId'),month:f.get('month'),date:f.get('date'),amount:amount(f.get('amount')),status:f.get('status'),sourceId,reference:f.get('reference'),note:f.get('note')});
 });
}
const cats={income:['Sponsorship','Donation','Tournament Income','Other Income'],expense:['Jersey Printing','Tournament','Website','Other Expense']};
function entry(direction,e={}){
 openForm((e.id?'Edit ':'Add ')+direction,sel('Category','category',cats[direction].map(c=>opt(c,c,e.category===c)))+fld('Date','date','date',e.date||today(),'required')+fld('Title','title','text',e.title||'','required maxlength="150"')+fld('Amount (NPR)','amount','number',num(e.amount),'required min="0.01" step="0.01"')+fld('Payee / Payer','payer','text',e.payer||'','maxlength="125"')+sel('Status','status',[opt('active','Active',e.status!=='void'),opt('void','Void / correction',e.status==='void')])+area('Description','note',e.note||'')+'<label class="wide">Receipt (PNG/JPG/WebP/PDF, max 1 MB) '+(e.receipt?'· Saved receipt retained unless replaced':'')+'<input name="file" type="file" accept="image/png,image/jpeg,image/webp,application/pdf"></label>',async f=>{
  let receipt=e.receipt||'',file=f.get('file');if(file?.size){const data=await(await request('receipt',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:file})).json();receipt=data.id}
  await save({type:'entry',id:e.id||crypto.randomUUID(),direction,category:f.get('category'),title:f.get('title'),date:f.get('date'),amount:amount(f.get('amount')),payer:f.get('payer'),note:f.get('note'),status:f.get('status'),receipt});
 });
}
async function viewProof(path){
 const b=await(await request(path)).blob(),u=URL.createObjectURL(b);
 dialog.innerHTML='<div class="toolbar"><h2>Payment proof</h2><button class="outline" id="close-editor">Close</button></div>';
 const node=document.createElement(b.type.startsWith('image/')?'img':'iframe');node.src=u;node.style.cssText='width:100%;max-height:65vh;object-fit:contain';if(node.tagName==='IFRAME'){node.setAttribute('sandbox','');node.style.height='60vh'}dialog.append(node);$('close-editor').onclick=()=>dialog.close();dialog.addEventListener('close',()=>URL.revokeObjectURL(u),{once:true});if(!dialog.open)dialog.showModal();
}
function download(data,type,name){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),3000)}
function excel(snap,period){
 const totalsFor=period==='all'?snap.totals:period.length===7?snap.months[period]?.totals:snap.years[period];if(!totalsFor)throw Error('No report for period');
 const rows=[['ROCK ESPORTS Financial Report',period],['Income NPR',totalsFor.income/100],['Expenses NPR',totalsFor.expense/100],['Opening NPR',totalsFor.opening/100],['Balance NPR',totalsFor.balance/100],['Current member contribution',totalsFor.current/100],['Former member contribution (already included)',totalsFor.former/100],['Other income',totalsFor.other/100],['Member','Due NPR','Paid NPR','Outstanding NPR','Status','Date'],...(snap.months[period.length===7?period:snap.currentMonth]?.members||[]).map(r=>[r.name,r.due===null?'':r.due/100,r.paid/100,r.remaining===null?'':r.remaining/100,r.status,r.date]),['Date','Direction','Title','Category','NPR'],...snap.entries.filter(e=>period==='all'||e.date.startsWith(period)).map(e=>[e.date,e.direction,e.title,e.category,e.amount/100]),['Former members','Total NPR (already included)','Date out'],...snap.former.map(r=>[r.name,r.total/100,r.outAt])];
 const xml=rows.map(r=>'<Row>'+r.map(v=>'<Cell><Data ss:Type="'+(typeof v==='number'?'Number':'String')+'">'+esc(v)+'</Data></Cell>').join('')+'</Row>').join('');
 download('<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Finance"><Table>'+xml+'</Table></Worksheet></Workbook>','application/xml','ROCK_finance_'+period+'.xml');
}
app.addEventListener('change',async e=>{
 const memberId=e.target.dataset?.quickRate;
 if(memberId){const rate=Number(e.target.value);if(![25000,100000].includes(rate)){renderControl();return}
  const current=memberMonth(memberId,month);if(current?.due===rate)return;
  if(current?.due!=null&&!window.confirm('यस महिनादेखि '+current.name+' को लेभी दर '+fmt(rate)+' बनाउने?')){renderControl();return}
  e.target.disabled=true;try{await save({type:'rate',memberId,month,rate})}catch(err){renderControl();message(err.message,true)}return;
 }
 if(e.target.id==='month'){month=e.target.value||monthNow();renderControl()}
 if(e.target.id==='filter'){filter=e.target.value;renderControl()}
 if(e.target.id==='scope'){scope=e.target.value;renderMember()}
});
app.addEventListener('click',async e=>{
 const b=e.target.closest('button[data-action]');if(!b||b.disabled)return;const a=b.dataset.action,id=b.dataset.id;
 if(['treasurer-setup','opening','membership-start','backup'].includes(a)&&actor!=='owner')return;
 try{
  if(a==='tab'){if(!nav.some(([k])=>k===id)&&!(actor==='owner'&&['owner-admin','owner-website'].includes(id)))return;if(tab==='owner-website'&&id!==tab&&websiteAdminFrame&&!window.confirm('Save any changes in the website editor before leaving. Close the editor?'))return;tab=id;filter='ALL';renderControl();if((tab==='levy'||tab==='levy-view')&&!levyLoaded)await loadLevy();return}
  if(a==='refresh'){await refresh();return}
  if(a==='quick-paid'||a==='quick-unpaid'||a==='quick-form-paid'||a==='quick-form-unpaid'){
   if(busy)return;b.disabled=true;
   try{if(a==='quick-paid')return await quickPaid(id);if(a==='quick-unpaid')return await quickUnpaid(id);return await quickForm(id,a==='quick-form-paid')}finally{b.disabled=false}
  }
  if(a==='rate')return rate(id);
  if(a==='add-payment')return payment({},null,id);
  if(a==='payment')return payment(state.payments.find(p=>p.id===id));
  if(a==='review'){const row=levyRows.find(r=>r.id===id),p=state.payments.find(p=>p.sourceId===id);return payment(p||{},row)}
  if(a==='entry')return entry(id);
  if(a==='edit-entry'){const p=state.entries.find(e=>e.id===id);return entry(p.direction,p)}
  if(a==='levy-refresh')return await loadLevy(0);
  if(a==='levy-prev')return await loadLevy(Math.max(0,offset-100));
  if(a==='levy-next'&&nextOffset!==null)return await loadLevy(nextOffset);
  if(a==='receipt')return await viewProof('receipt?id='+encodeURIComponent(id));
  if(a==='jf-receipt'){const row=levyRows.find(r=>r.id===id);if(row.receiptCount>1){openForm('Choose payment receipt',sel('Receipt','index',Array.from({length:row.receiptCount},(_,i)=>opt(i,'Receipt '+(i+1),i===0))),async f=>{dialog.close();setTimeout(()=>viewProof('levy-receipt?id='+encodeURIComponent(id)+'&index='+f.get('index')).catch(e=>message(e.message,true)),0)});return}return await viewProof('levy-receipt?id='+encodeURIComponent(id))}
  if(a==='treasurer-setup')return openForm('Connect existing Treasurer Meeting Room Login','<div class="notice wide">Owner: use the already assigned name, four-digit ID and password, without sharing them in chat. This only configures Finance Login; it does not change Meeting Room or any other member login.</div>'+fld('Meeting Room Name','name','text','','required maxlength="125"')+fld('Meeting Room ID','code','text','','required inputmode="numeric" pattern="[0-9]{4}" maxlength="4"')+fld('Meeting Room Password','password','password','','required maxlength="256"'),async f=>{await request('treasurer-setup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:f.get('name'),code:f.get('code'),password:f.get('password')})});message('Existing Treasurer login safely connected; previous Finance sessions revoked.')});
  if(a==='opening')return openForm('Verified opening balance',fld('Date','date','date',state.openingDate||today(),'required')+fld('Amount NPR','amount','number',num(state.opening),'required min="0" step="0.01"'),f=>save({type:'opening',date:f.get('date'),amount:amount(f.get('amount'))}));
  if(a==='membership-start'){const m=state.members.find(m=>m.id===id);return openForm('Historical start — '+m.name,fld('Verified start date','date','date',m.periods[0].start,'required'),f=>save({type:'membership-start',memberId:id,date:f.get('date')}))}
  if(a==='backup')return download(JSON.stringify(state,null,2),'application/json','ROCK_finance_PRIVATE_backup.json');
  if(a==='publication'){const data=await(await request('publication?rev='+encodeURIComponent(id))).json();dialog.innerHTML='<div class="toolbar"><h2>Published archive</h2><button class="outline" id="close-editor">Close</button></div>'+reportUI(data.report,'all');$('close-editor').onclick=()=>dialog.close();dialog.showModal();return}
  if(a==='preview'){dialog.innerHTML='<div class="toolbar"><h2>PREVIEW — Draft only</h2><button class="outline" id="close-editor">Close</button></div>'+reportUI(publicSnapshot(state),'all',true);$('close-editor').onclick=()=>dialog.close();dialog.showModal();return}
  if(a==='publish'){openForm('Publish financial report','<div class="wide notice">यो रिपोर्ट प्रमाणित ROCK ESPORTS सदस्यहरूले हेर्न पाउनेछन्। गलत विवरण भए सच्याएर मात्र Publish गर्नुहोस्।</div><label class="wide check"><input name="confirm" type="checkbox" required> सबै हिसाब जाँच गरेको छु।</label>',async()=>{await save({type:'publish'});message('Published successfully · सदस्यहरूले अब हेर्न पाउँछन्।')});return}
  if(a==='print')return window.print();
  if(a==='excel')return excel(publicSnapshot(state),tab==='annual'?month.slice(0,4):month);
 }catch(err){message(err.message,true)}
});
if(mode==='control'||mode==='owner'){
 if(mode==='owner'&&$('closeWebsiteAdmin'))$('closeWebsiteAdmin').onclick=leaveWebsiteAdmin;
 async function signedIn(){tab=mode==='owner'?'owner-admin':'members';await refresh();$('login').hidden=true;app.hidden=false;$('logout').hidden=false;message(actor==='owner'?'Secure Owner Finance Control':'Secure Treasurer Finance Control')}
 $('login-form')?.addEventListener('submit',async e=>{
  e.preventDefault();const f=new FormData(e.target),button=e.target.querySelector('button');button.disabled=true;message('Signing in…');
  try{
   const r=await fetch(API+'/api/finance/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:f.get('name'),code:f.get('code'),password:f.get('password')}),cache:'no-store',credentials:'omit',redirect:'error'});
   const data=await r.json();if(!r.ok||!/^f_[a-f0-9]{64}$/.test(data.token||''))throw Error(data.error||'Login not accepted');key=data.token;await signedIn();
  }catch(err){key='';state=null;message(err.message,true)}finally{e.target.elements.password.value='';button.disabled=false}
 });
 $('owner-login-form')?.addEventListener('submit',async e=>{e.preventDefault();key=e.target.elements.key.value.trim();e.target.elements.key.value='';message('Signing in…');try{await signedIn()}catch(err){key='';state=null;message(err.message,true)}});
 $('logout').onclick=async()=>{try{if(key)await request('logout',{method:'POST'})}catch{}finally{if(mode==='owner')closeWebsiteAdmin();key='';state=null;actor='';tab=mode==='owner'?'owner-admin':'members';levyRows=[];levyLoaded=false;app.replaceChildren();app.hidden=true;$('login').hidden=false;$('logout').hidden=true;message('Logged out')}};
 window.addEventListener('pagehide',()=>{if(mode==='owner')closeWebsiteAdmin();key='';state=null;actor='';app.replaceChildren();app.hidden=true;$('login').hidden=false;$('logout').hidden=true});
}else{
 $('reload').onclick=loadMember;$('memberRetry').onclick=loadMember;
 window.addEventListener('storage',e=>{if(e.key===null||['rockRulesDeviceCredentialV1','rockAppPrivateWanted','rockAppUnlinkPending'].includes(e.key))loadMember()});
 window.addEventListener('rock-member-session',loadMember);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)lockMember();else loadMember()});
 window.addEventListener('pagehide',()=>lockMember());
 window.addEventListener('pageshow',e=>{if(e.persisted)loadMember()});
 // Tiny device-only check, only while the member dashboard is open.
 setInterval(recheckMember,60000);
 loadMember();
}
