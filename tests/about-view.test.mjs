import assert from "node:assert/strict";
import {applyAbout,fallbackAbout} from "../members/about-view.js";
class Node{
  constructor(tag){this.tag=tag;this.textContent="";this.children=[];this.hidden=false}
  setAttribute(name,value){this[name]=value}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.children=nodes}
}
const ids=["aboutText","visionTag","visionTitle","visionText","rock-rules","rockRulesTitle","rockRulesList"];
const table=Object.fromEntries(ids.map(k=>["#"+k,new Node(k)]));
globalThis.document={createElement:tag=>new Node(tag)};
const root={querySelector:s=>table[s]};
for(const k of Object.keys(fallbackAbout))table["#"+k].textContent="Existing "+k;
applyAbout(root,{profile:{},rules:[]});
assert.equal(table["#aboutText"].textContent,"Existing aboutText");
assert.equal(table["#visionTitle"].textContent,"Existing visionTitle");
assert.equal(table["#rock-rules"].hidden,true);
applyAbout(root,{profile:{visionTitle:"Our Vision"},rulesTitle:"Our rules",rules:[{title:"सम्मान",body:"Be respectful. <script>alert(1)</script>"}]});
assert.equal(table["#aboutText"].textContent,"Existing aboutText");
assert.equal(table["#visionTitle"].textContent,"Our Vision");
assert.equal(table["#rock-rules"].hidden,false);
assert.equal(table["#rockRulesTitle"].textContent,"Our rules");
const [rule]=table["#rockRulesList"].children;
assert.equal(rule.tag,"li");assert.equal(rule.children[1].textContent,"Be respectful. <script>alert(1)</script>");
applyAbout(root,{profile:{},rules:[]},{preview:true});assert.equal(table["#visionTitle"].textContent,fallbackAbout.visionTitle);
applyAbout(root,{profile:{},rules:[{title:"Rule 6",body:"Public sixth",number:6}]});
assert.equal(table["#rockRulesList"].children[0]["data-rule-number"],"06");
console.log("PASS: old content retained, optional field overrides, numbered list, public visibility, safe text and empty preview.");
