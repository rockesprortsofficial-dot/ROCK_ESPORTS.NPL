const assert = require('node:assert/strict');
const {chromium} = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const context = await browser.newContext();
    const origin = 'https://rock-login.test';
    const callback = fs.readFileSync(path.resolve('facebook-connect-callback.html'),'utf8');
    let nextCode = 'demo-code';
    await context.route(origin+'/**',route=>route.fulfill({
      contentType:'text/html',
      body:new URL(route.request().url()).pathname==='/facebook-connect-callback.html' ? callback :
        '<!doctype html><title>ROCK Owner Live Control</title><section id="owner"><p id="anchor">Live Control</p></section>'
    }));
    await context.route('https://www.facebook.com/v27.0/dialog/oauth*',route=>{
      const request = new URL(route.request().url());
      const returned = new URL(request.searchParams.get('redirect_uri'));
      assert.equal(returned.origin,origin);
      returned.searchParams.set('state',request.searchParams.get('state'));
      if(nextCode) returned.searchParams.set('code',nextCode);
      else returned.searchParams.set('error','access_denied');
      return route.fulfill({contentType:'text/html',body:'<script>location.replace('+JSON.stringify(returned.href)+')</script>'});
    });

    const page = await context.newPage();
    await page.goto(origin+'/');
    await page.addScriptTag({path:path.resolve('rock-broadcast-multistream.js')});
    await page.evaluate(origin=>{
      window.actions=[];
      let connected=false;
      const state='mock-signed-state';
      window.RockMultistream.mount({
        anchor:document.getElementById('anchor'), active:()=>true, readSession:async()=>null,
        api:async (action,body)=>{
          window.actions.push({action,body});
          if(action==='multistream-facebook-login'){
            const url=new URL('https://www.facebook.com/v27.0/dialog/oauth');
            url.searchParams.set('state',state);
            url.searchParams.set('redirect_uri',origin+'/facebook-connect-callback.html');
            return {url:url.href,state};
          }
          if(action==='multistream-facebook-complete') {
            if(body.state!==state||body.code!=='demo-code')throw Error('Invalid credential');
            connected=true;
            return {connected};
          }
          return {selected:[],configured:{facebook:connected},facebookLoginReady:true,facebookConnected:connected};
        }
      });
    },origin);

    await page.getByText('ROCK Multistream',{exact:true}).click();
    const start=page.getByRole('button',{name:'Start Facebook',exact:true});
    const connect=page.getByRole('button',{name:'Connect Facebook',exact:true});
    const status=page.getByRole('status');
    await connect.waitFor({state:'visible'});
    assert.ok(await start.isDisabled());
    await connect.click();
    await status.filter({hasText:'Facebook Page authorized.'}).waitFor({timeout:8000}).catch(async error=>{ console.log('preview:',await status.textContent(),await page.evaluate(()=>window.actions),context.pages().map(tab=>tab.url())); throw error; });
    assert.ok(await start.isEnabled());

    nextCode=null;
    await connect.click();
    await status.filter({hasText:'Facebook authorization was cancelled.'}).waitFor({timeout:8000});
    const requests=await page.evaluate(()=>window.actions);
    assert.deepEqual(requests.filter(entry=>entry.action==='multistream-facebook-complete').map(entry=>entry.body),
      [{state:'mock-signed-state',code:'demo-code'}]);
    assert.ok(await start.isEnabled());
    console.log('PASS: Owner Facebook popup returns authorization to ROCK, enables Facebook, and preserves connection when reconnection is cancelled.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
