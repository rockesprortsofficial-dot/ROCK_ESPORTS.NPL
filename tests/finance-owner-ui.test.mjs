import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as ledger from '../members/finance/ledger.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const appSource=read('members/finance/app.mjs').replace(/^import.*\n/gm,'');
assert(!read('members/finance/control.html').includes('owner-login-form'));
assert(read('members/finance/owner-control.html').includes('owner-login-form'));
const state=ledger.blank();
ledger.syncRoster(state,[{id:'sample',name:'TEST MEMBER',role:'Member'}],'sample');
async function login(mode,returnedActor){
 const e={};for(const id of ['login','app','status','editor','logout',...(mode==='owner'?['owner-login-form','websiteAdminPanel','websiteAdminFrameHost','closeWebsiteAdmin']:['login-form'])]){
  e[id]={hidden:true,innerHTML:'',textContent:'',handlers:{},classList:{toggle(){}},addEventListener(name,cb){this.handlers[name]=cb},replaceChildren(){this.innerHTML='';this.child=null},append(node){this.child=node}};
 }
 const form=e[mode==='owner'?'owner-login-form':'login-form'];
 form.elements={key:{value:'TEST'.repeat(12)},password:{value:'test'}};form.querySelector=()=>({});
 const ctx=vm.createContext({...ledger,API:'https://mock.invalid',document:{body:{dataset:{mode}},getElementById:id=>e[id],createElement(tag){assert.equal(tag,'iframe');return {style:{},handlers:{},addEventListener(name,cb){this.handlers[name]=cb},remove(){this.removed=true}}}},window:{addEventListener(){},confirm(){return true}},fetch:async url=>({ok:true,json:async()=>url.endsWith('login')?{token:'f_'+'a'.repeat(64)}:{rev:1,state,actor:returnedActor}}),FormData:class{get(){return 'mock'}}});
 vm.runInContext(appSource,ctx);
 await form.handlers.submit({target:form,preventDefault(){}});
 return e;
}
const owner=await login('owner','owner');
assert(!owner.app.hidden);
assert.match(owner.app.innerHTML,/data-id="owner-admin" class="active /);
assert.match(owner.app.innerHTML,/OPEN EXISTING FINANCE ADMIN \/ EDIT/);
assert.match(owner.app.innerHTML,/OPEN WEBSITE ADMIN \/ EDIT/);
assert.match(owner.app.innerHTML,/Set existing Treasurer login/);
assert(owner.websiteAdminPanel.hidden);
assert(!owner.websiteAdminFrameHost.child);
const choose=(app,id)=>app.handlers.click({target:{closest(){return {disabled:false,dataset:{action:'tab',id}}}}});
await choose(owner.app,'owner-website');
assert(!owner.websiteAdminPanel.hidden);
const embedded=owner.websiteAdminFrameHost.child;
assert.equal(embedded.src,'../../?owner=1');
await choose(owner.app,'owner-website');
assert.equal(owner.websiteAdminFrameHost.child,embedded);
await choose(owner.app,'owner-admin');
assert(embedded.removed);
assert(owner.websiteAdminPanel.hidden);
assert(!owner.websiteAdminFrameHost.child);

const treasurer=await login('control','treasurer');
assert(!treasurer.app.hidden);
assert.match(treasurer.app.innerHTML,/MEMBER RECORD/);
assert(!treasurer.app.innerHTML.includes('owner-admin'));
assert(!treasurer.app.innerHTML.includes('OPEN WEBSITE ADMIN'));
assert(!treasurer.app.innerHTML.includes('Set existing Treasurer login'));
assert(!treasurer.app.innerHTML.includes('owner-website'));
await choose(treasurer.app,'owner-website');
assert(!treasurer.app.innerHTML.includes('owner-website'));
assert((await login('owner','treasurer')).app.hidden);
assert((await login('control','owner')).app.hidden);
const index=read('index.html');
assert.match(index,/financeLink\.href=visible\?"\.\/members\/finance\/owner-control\.html":"\.\/members\/finance\/control\.html"/);
const oldAdmin=read('rock-wow.js');
assert.match(oldAdmin,/ownerFinance\.href = '\.\/members\/finance\/owner-control\.html'/);
console.log('PASS: original full website editor embedded only on authenticated Owner tab, on-demand mount, no reload on same tab, unload on leaving, no Treasurer controls, both original entrances retained.');
