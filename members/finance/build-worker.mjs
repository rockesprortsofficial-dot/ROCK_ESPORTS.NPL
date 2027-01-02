// Generates one ES module for the Cloudflare dashboard. Does not deploy anything.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const ledger=read('./ledger.mjs').replace(/^export /gm,'');
const api=read('./api.mjs').replace(/^import .*?;\r?\n/,'').replace(/^export /gm,'');
const worker=read('../worker.mjs').replace(/^import .*?;\r?\n/,'');
const bundle='const __financeLedger=(()=>{\n'+ledger+'\nreturn {blank,rosterRows,syncRoster,change,today};\n})();\nconst __financeApi=(()=>{\nconst {blank,rosterRows,syncRoster,change,today}=__financeLedger;\n'+api+'\nreturn {financeRoute,syncPublishedRoster};\n})();\nconst {financeRoute,syncPublishedRoster}=__financeApi;\n'+worker;
const target=resolve(process.argv[2]||'finance-worker.bundle.mjs');writeFileSync(target,bundle);console.log(target);
