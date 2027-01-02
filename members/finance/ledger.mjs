// Pure accounting model. Currency represented in integer paisa.
export const MONTH=/^\d{4}-(0[1-9]|1[0-2])$/;
export const DATE=/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const ID=/^[a-zA-Z0-9_-]{1,100}$/;
const money=x=>{if(!Number.isSafeInteger(x)||x<0||x>1000000000000)throw Error('Invalid amount in paisa');return x};
const validDate=x=>typeof x==='string'&&DATE.test(x)&&!Number.isNaN(Date.parse(x))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const txt=(x,max=200)=>{if(typeof x!=='string'||x.length>max)throw Error('Invalid text');return x};
const required=(x,max)=>{const s=txt(x,max);if(!s.trim())throw Error('Required text');return s};
const id=x=>{if(!ID.test(x||''))throw Error('Invalid identifier');return x};
export const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kathmandu',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const blank=()=>({rosterRevision:null,seenRevisions:[],members:[],payments:[],entries:[],history:[],published:null,publishHistory:[],opening:0,openingDate:null});
const log=(s,actor,action,previous,current)=>s.history.push({at:new Date().toISOString(),actor,action,previous,current});
export function rosterRows(record){
 if(!record?.data||!Array.isArray(record.data.officers)||!Array.isArray(record.data.members))throw Error('Official roster not published');
 const rows=[...record.data.officers.map(m=>({...m,role:m.roleNp||m.role||'Officer'})),...record.data.members.map(m=>({...m,role:'Member'}))].filter(m=>typeof m.name==='string'&&m.name.trim());
 if(rows.length>28)throw Error('Official roster exceeds 28 active members. Correct the original form.');
 const ids=new Set();
 return rows.map(m=>{const key=id(m.id);if(ids.has(key))throw Error('Duplicate official member ID');ids.add(key);return {id:key,name:required(m.name,125),role:txt(m.role,125)}});
}
export function syncRoster(s,rows,revision,date=today()){
 if(!revision||s.seenRevisions.includes(revision))return false;
 const map=new Map(rows.map(r=>[r.id,r]));
 for(const m of s.members){
  const row=map.get(m.id);
  if(m.active&&!row){m.active=false;m.outAt=date;m.periods.at(-1).end=date;}
  if(row){m.name=row.name;m.role=row.role;if(!m.active){m.active=true;m.outAt=null;m.periods.push({start:date,end:null});}map.delete(m.id);}
 }
 for(const row of map.values())s.members.push({...row,active:true,outAt:null,periods:[{start:date,end:null}],rates:[]});
 s.rosterRevision=revision;s.seenRevisions.push(revision);
 log(s,'system','roster-sync',null,{revision,active:rows.length});return true;
}
function member(s,key){const m=s.members.find(x=>x.id===key);if(!m)throw Error('Unknown official member');return m}
function activeFor(m,month){return m.periods.some(p=>p.start.slice(0,7)<=month&&(!p.end||p.end.slice(0,7)>=month))}
function rateFor(m,month){return [...m.rates].sort((a,b)=>b.month.localeCompare(a.month)).find(r=>r.month<=month)?.rate??null}
function upsert(list,entry){const idx=list.findIndex(e=>e.id===entry.id);if(idx>=0){const before=list[idx];list[idx]=entry;return before}list.push(entry);return null}
export function change(s,actor,a){
 if(!a||typeof a!=='object')throw Error('Invalid action');
 if(a.type==='membership-start'){
  if(actor!=='owner'||!validDate(a.date))throw Error('Only Owner can set historical start date');
  const m=member(s,id(a.memberId)),first=m.periods[0];if(a.date>first.start)throw Error('Historical start must not be later than original start');
  const before=first.start;first.start=a.date;log(s,actor,'historical-membership-start',before,{memberId:m.id,date:a.date});return;
 }
 if(a.type==='rate'){
  const m=member(s,id(a.memberId));if(!MONTH.test(a.month)||![25000,100000].includes(a.rate))throw Error('Select Nepal or overseas rate and month');
  const before=m.rates.find(r=>r.month===a.month)||null;m.rates=m.rates.filter(r=>r.month!==a.month);const current={month:a.month,rate:a.rate};m.rates.push(current);log(s,actor,'rate',before,{memberId:m.id,...current});return;
 }
 if(a.type==='payment'){
  const m=member(s,id(a.memberId));if(!MONTH.test(a.month)||!validDate(a.date)||!['pending','verified','rejected','void'].includes(a.status))throw Error('Invalid payment');
  if(s.openingDate&&a.date<s.openingDate)throw Error('Payment predates verified opening balance');
  const existing=s.payments.find(p=>p.id===a.id);
  const sourceId=a.sourceId?required(a.sourceId,100):'',reference=txt(a.reference||'',125).trim().normalize('NFC').toUpperCase();
  if(existing&&existing.sourceId!==sourceId)throw Error('Submission identity is immutable');
  if(sourceId&&s.payments.some(p=>p.id!==a.id&&p.sourceId===sourceId))throw Error('Submission already recorded');
  if(a.status==='verified'&&!reference)throw Error('Enter verified bank transaction reference');
  if(a.status==='verified'&&s.payments.some(p=>p.id!==a.id&&p.status==='verified'&&p.reference===reference))throw Error('Duplicate bank transaction reference');
  const entry={id:id(a.id),memberId:m.id,month:a.month,date:a.date,amount:money(a.amount),status:a.status,sourceId,reference,note:txt(a.note||'',500)};
  if(entry.amount===0&&entry.status==='verified')throw Error('Amount must be positive');
  const before=upsert(s.payments,entry);log(s,actor,'payment',before,entry);return;
 }
 if(a.type==='entry'){
  if(!validDate(a.date)||!['income','expense'].includes(a.direction)||!['active','void'].includes(a.status))throw Error('Invalid entry');
  if(s.openingDate&&a.date<s.openingDate)throw Error('Entry predates verified opening balance');
  const categories=a.direction==='income'?['Sponsorship','Donation','Tournament Income','Other Income']:['Jersey Printing','Tournament','Website','Other Expense'];
  if(!categories.includes(a.category))throw Error('Invalid category');
  const entry={id:id(a.id),direction:a.direction,category:a.category,date:a.date,amount:money(a.amount),title:required(a.title,150),note:txt(a.note||'',500),payer:txt(a.payer||'',125),receipt:txt(a.receipt||'',250),status:a.status};
  if(!entry.amount)throw Error('Amount must be positive');
  const before=upsert(s.entries,entry);log(s,actor,'entry',before,entry);return;
 }
 if(a.type==='opening'){
  if(actor!=='owner'||!validDate(a.date))throw Error('Only Owner can set verified opening balance');
  if([...s.payments,...s.entries].some(e=>e.date<a.date))throw Error('Opening date cannot follow recorded transactions');
  const before={amount:s.opening,date:s.openingDate};s.opening=money(a.amount);s.openingDate=a.date;log(s,actor,'opening',before,{amount:s.opening,date:s.openingDate});return;
 }
 if(a.type==='publish'){
  if(s.members.some(m=>m.active&&rateFor(m,today().slice(0,7))===null))throw Error('Set every active member levy rate before publishing');
  const report=publicSnapshot(s);s.published={...report,publishedAt:new Date().toISOString(),publishedBy:actor==='owner'?'Owner':'Treasurer'};
  s.publishHistory.push({publishedAt:s.published.publishedAt,publishedBy:s.published.publishedBy,totals:s.published.totals});log(s,actor,'publish',null,{at:s.published.publishedAt});return;
 }
 throw Error('Unknown action');
}
export function totals(s,period=''){
 if(period&&!MONTH.test(period)&&!/^\d{4}$/.test(period))throw Error('Invalid report period');
 const within=d=>!period||d.startsWith(period);
 const verified=s.payments.filter(p=>p.status==='verified'&&(!s.openingDate||p.date>=s.openingDate));
 const entries=s.entries.filter(e=>e.status==='active'&&(!s.openingDate||e.date>=s.openingDate));
 const paid=verified.filter(p=>within(p.date)), scoped=entries.filter(e=>within(e.date));
 const sum=list=>list.reduce((a,x)=>a+x.amount,0);
 const current=sum(paid.filter(p=>s.members.find(m=>m.id===p.memberId)?.active));
 const former=sum(paid.filter(p=>!s.members.find(m=>m.id===p.memberId)?.active));
 const other=sum(scoped.filter(e=>e.direction==='income')),expense=sum(scoped.filter(e=>e.direction==='expense'));
 const opening=period?(s.openingDate&&s.openingDate.slice(0,period.length)>=period?0:s.opening)+sum(verified.filter(p=>p.date.slice(0,period.length)<period))+sum(entries.filter(e=>e.direction==='income'&&e.date.slice(0,period.length)<period))-sum(entries.filter(e=>e.direction==='expense'&&e.date.slice(0,period.length)<period)):s.opening;
 const initialInPeriod=period&&s.openingDate&&within(s.openingDate)?s.opening:0;
 return {current,former,other,income:current+former+other,expense,opening:opening+initialInPeriod,balance:opening+initialInPeriod+current+former+other-expense};
}
export function monthly(s,month){
 if(!MONTH.test(month))throw Error('Invalid month');
 return s.members.filter(m=>activeFor(m,month)).map(m=>{
  const records=s.payments.filter(p=>p.memberId===m.id&&p.month===month);
  const verified=records.filter(p=>p.status==='verified'),paid=verified.reduce((n,p)=>n+p.amount,0),due=rateFor(m,month);
  return {id:m.id,name:m.name,role:m.role,active:m.active,due,paid,remaining:due===null?null:Math.max(0,due-paid),date:verified.map(p=>p.date).sort().at(-1)||'',status:due===null?'RATE REQUIRED':paid>=due?'PAID':paid>0?'PARTIAL PAID':records.some(p=>p.status==='pending')?'PENDING':records.some(p=>p.status==='rejected')?'REJECTED':'UNPAID'};
 });
}
export function formerMembers(s){
 return s.members.filter(m=>!m.active).map(m=>{const rows=s.payments.filter(p=>p.memberId===m.id&&p.status==='verified').map(p=>({month:p.month,date:p.date,amount:p.amount}));return {id:m.id,name:m.name,outAt:m.outAt,rows,total:rows.reduce((a,p)=>a+p.amount,0)}});
}
export function publicSnapshot(s){
 const dates=[...s.members.flatMap(m=>m.periods.map(p=>p.start.slice(0,7))),...(s.openingDate?[s.openingDate.slice(0,7)]:[]),...s.payments.map(p=>p.month),...s.payments.map(p=>p.date.slice(0,7)),...s.entries.map(e=>e.date.slice(0,7)),today().slice(0,7)];
 const start=dates.sort()[0],end=dates.at(-1),months={};
 let [y,m]=start.split('-').map(Number);
 for(let i=0;i<600;i++){const key=y+'-'+String(m).padStart(2,'0');if(key>end)break;months[key]={totals:totals(s,key),members:monthly(s,key)};if(++m>12){m=1;y++}}
 const years={};for(const month of Object.keys(months)){const y=month.slice(0,4);years[y]=totals(s,y)}
 // Published member view excludes receipt references, account details, raw form payload and audit trail.
 const entries=s.entries.filter(e=>e.status==='active').map(({direction,category,date,amount,title})=>({direction,category,date,amount,title}));
 return {totals:totals(s),months,years,entries,former:formerMembers(s),currentMonth:today().slice(0,7),activeCount:s.members.filter(m=>m.active).length};
}
