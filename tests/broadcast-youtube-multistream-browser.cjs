const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const path = require('node:path');

(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try {
    const page=await browser.newPage();
    page.on('dialog',dialog=>dialog.accept());
    const id='UC'+'x'.repeat(22);
    await page.route('https://www.googleapis.com/youtube/v3/channels*',route=>route.fulfill({
      headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},
      json:{items:[{id,snippet:{title:'ROCK test channel'}}]}
    }));
    await page.setContent('<section><p id="account">YouTube</p><p id="relay">Relay</p></section>');
    await page.addScriptTag({path:path.resolve('rock-broadcast-youtube.js')});
    await page.addScriptTag({path:path.resolve('rock-broadcast-multistream.js')});
    await page.evaluate(()=>{
      window.google={accounts:{oauth2:{initTokenClient({callback}){
        return {requestAccessToken(){callback({access_token:'test-google-consent-token',expires_in:1800});}};
      }}}};
      window.RockYouTubeBroadcast.mount(document.getElementById('account'),{isOwner:()=>true,context:()=> 'tournament'});
      window.sent=null;
      let selected=[];
      window.RockMultistream.mount({
        anchor:document.getElementById('relay'),mode:'tournament',active:()=>true,readSession:async()=> 'session',
        api:async(action,body)=>{
          if(action==='multistream-save')selected=body.platforms;
          if(action==='multistream-start'){window.sent=body;return {requested:['youtube']};}
          if(action==='multistream-status')return {outputs:[]};
          return {selected,configured:{}};
        }
      });
    });
    await page.getByRole('button',{name:'Connect YouTube',exact:true}).click();
    await page.getByText('Connected channel: ROCK test channel').waitFor();
    const account=page.getByRole('group',{name:'YouTube Live · Owner'});
    await account.getByLabel('Title',{exact:true}).fill('Announced live');
    await account.getByLabel('Visibility').selectOption('unlisted');
    await account.getByLabel('Made for kids?').selectOption('no');
    await page.getByText('ROCK Multistream',{exact:true}).click();
    await page.getByLabel('YouTube',{exact:true}).check();
    await page.getByRole('button',{name:'Save platform choices'}).click();
    await page.getByText('Platform choices saved for this mode.').waitFor();
    await page.getByRole('button',{name:'Start selected'}).click();
    await page.waitForFunction(()=>!!window.sent);
    assert.deepEqual(await page.evaluate(()=>window.sent.youtube),
      {channelId:id,token:'test-google-consent-token',title:'Announced live',privacy:'unlisted',madeForKids:false});
    assert.equal(await page.evaluate(()=>JSON.stringify(window.sent).includes('streamKey')),false);
    console.log('PASS: connected YouTube channel, title and privacy flow to Multistream Start selected without a manually entered key.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
