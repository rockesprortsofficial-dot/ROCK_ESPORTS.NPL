const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const page = await browser.newPage();
    await page.setContent('<section id="owner"><div id="anchor"></div></section>');
    await page.addScriptTag({path:path.resolve('rock-broadcast-multistream.js')});
    await page.evaluate(() => {
      window.selected = {tournament:[],gameplay:[],watchparty:[]};
      window.requests = [];
      window.owner = true;
      window.mount = mode => {
        window.closePanel?.();
        document.querySelector('#anchor + details')?.remove();
        window.closePanel = window.RockMultistream.mount({
          anchor:document.querySelector('#anchor'), active:()=>window.owner, readSession:async()=>mode+'-session',
          api:async(action,body)=>{
            window.requests.push({action,body,mode});
            if (action === 'multistream-save') window.selected[mode] = body.platforms;
            if (action === 'multistream-status') return {outputs:[{platform:'youtube',state:'sending to ingest'}],quality:{width:1280,height:720}};
            if (action === 'multistream-start') return {websiteOnly:!window.selected[mode].length};
            if (action === 'multistream-stop') return {stopped:true};
            return {selected:window.selected[mode],configured:{youtube:true,tiktok:mode!=='watchparty',facebook:true}};
          }
        });
      };
    });
    const open = async mode => {
      await page.evaluate(mode=>window.mount(mode),mode);
      await page.getByText('ROCK Multistream',{exact:true}).click();
      await page.waitForFunction(()=>!document.querySelector('fieldset').disabled);
    };
    const action = name => page.getByRole('button',{name,exact:true});
    await open('tournament');
    await page.getByLabel('YouTube',{exact:true}).check();
    await action('Start selected').click();
    assert.match(await page.getByRole('status').textContent(),/Save platform choices/);
    await action('Save platform choices').click();
    await action('Start YouTube').click();
    await action('Stop YouTube').click();
    await action('Stop selected').click();
    await action('Refresh status').click();
    assert.match(await page.locator('[data-quality]').textContent(),/1280 × 720/);
    await open('gameplay');
    assert.equal(await page.getByLabel('YouTube',{exact:true}).isChecked(),false);
    await page.getByLabel('Facebook',{exact:true}).check();
    await action('Save platform choices').click();
    await open('watchparty');
    assert.ok(await action('Start TikTok').isDisabled());
    assert.equal(await page.locator('[data-state=tiktok]').textContent(),'Awaiting TikTok LIVE access');
    assert.equal(await page.getByLabel('Facebook',{exact:true}).isChecked(),false);
    await action('Start selected').click();
    assert.match(await page.getByRole('status').textContent(),/Website-only/);
    await open('tournament');
    assert.equal(await page.getByLabel('YouTube',{exact:true}).isChecked(),true);
    const requests = await page.evaluate(()=>window.requests.filter(r=>r.action==='multistream-start'||r.action==='multistream-stop'));
    assert.deepEqual(requests.map(r=>[r.mode,r.action,r.body.platform,r.body.selectedOnly]),[
      ['tournament','multistream-start','youtube',false],['tournament','multistream-stop','youtube',false],
      ['tournament','multistream-stop',undefined,true],['watchparty','multistream-start',undefined,false]]);
    const count = await page.evaluate(()=>{window.owner=false;window.closePanel();return window.requests.length;});
    await page.getByText('ROCK Multistream',{exact:true}).click();
    assert.ok(await page.locator('fieldset').evaluate(el=>el.disabled));
    assert.equal(await page.evaluate(()=>window.requests.length),count);
    console.log('PASS: browser platform choices per mode, individual/selected controls, quality, website-only feedback and owner-session cleanup.');
    const entry = await browser.newPage();
    const saved = {tournament:[],gameplay:[],watchparty:[]};
    const commands = [];
    await entry.route('https://rock-staging.test/**', async route => {
      const {action, mode = 'tournament', platforms} = route.request().postDataJSON();
      if (action.startsWith('multistream-')) commands.push({action, mode, auth:route.request().headers().authorization});
      if (action === 'multistream-save') saved[mode] = platforms;
      const result = action.startsWith('multistream-') ? {selected:saved[mode], configured:{facebook:true,youtube:true,tiktok:true}} : {id:null,live:false};
      await route.fulfill({json:result, headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}});
    });
    await entry.setContent('<nav class="nav-inner"><a href="#existing">Existing tab</a></nav><section id="group-division"></section>');
    await entry.evaluate(() => {
      window.SUPABASE_URL = 'https://rock-staging.test';
      window.SUPABASE_KEY = 'mock-key';
      window.authCallbacks = [];
      window.isOwner = true;
      window.sb = {
        auth:{
          getSession:async()=>({data:{session:window.isOwner ? {user:{email:'rockesprorts.official@gmail.com'},access_token:'owner-test'} : null}}),
          onAuthStateChange:fn=>window.authCallbacks.push(fn)
        },
        from:()=>{
          const query = new Proxy({}, {get:(_,name)=>name==='then' ? resolve=>resolve({data:null}) : ()=>query});
          return query;
        }
      };
    });
    for (const file of ['rock-broadcast-core.js','rock-broadcast-audio.js','rock-broadcast-compositor.js',
      'rock-broadcast-studio.js','rock-broadcast-multistream.js','rock-live-broadcast.js','rock-broadcast-social-layout.js',
      'rock-broadcast-social-compositor.js','rock-gameplay-background.js','rock-broadcast-social.js']) {
      await entry.addScriptTag({path:path.resolve(file)});
    }
    const openEntry = async mode => {
      let panel;
      if (mode === 'tournament') {
        await entry.locator('#lb-owner-open').click();
        panel = entry.locator('#lb-owner-content details').filter({has:entry.getByText('ROCK Multistream',{exact:true})});
      } else {
        await entry.locator('#rbs-tab-'+mode).click();
        panel = entry.locator('details[data-multistream="'+mode+'"]');
      }
      await panel.locator('summary').click();
      await panel.locator('fieldset:not([disabled])').waitFor();
      return panel;
    };
    for (const [mode, platform] of [['tournament','youtube'],['gameplay','facebook'],['watchparty','tiktok']]) {
      const panel = await openEntry(mode);
      assert.equal(await panel.locator('input:checked').count(),0);
      await panel.locator('input[name="'+platform+'"]').check();
      await panel.getByRole('button',{name:'Save platform choices'}).click();
      await panel.getByRole('status').filter({hasText:'Platform choices saved'}).waitFor();
    }
    assert.deepEqual(saved,{tournament:['youtube'],gameplay:['facebook'],watchparty:['tiktok']});
    assert.ok(commands.every(command=>command.auth==='Bearer owner-test'));
    await entry.evaluate(()=>{window.isOwner=false;window.authCallbacks.forEach(callback=>callback());});
    await entry.locator('#rbs-owner').waitFor({state:'hidden'});
    assert.equal(await entry.locator('a[href="#existing"]').textContent(),'Existing tab');
    await entry.close();
    console.log('PASS: actual Tournament, Gameplay and Watch Party entry points route owner requests to the correct mode.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
