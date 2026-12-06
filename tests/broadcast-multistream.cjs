const assert = require('node:assert/strict');
const fs = require('node:fs');
const {PGlite} = require('@electric-sql/pglite');
const {multistream, configuredDestination} = require('../supabase/functions/_shared/rock-multistream.ts');

(async () => {
  const sql = new PGlite();
  try {
    await sql.exec('create role anon; create role authenticated; create role service_role bypassrls');
    await sql.exec(fs.readFileSync('supabase/rock-multistream.sql', 'utf8'));
    for (const role of ['anon', 'authenticated']) {
      await sql.exec('set role '+role);
      await assert.rejects(sql.query('select * from rock_multistream_preferences'), /permission denied/);
      await assert.rejects(sql.query('select * from rock_multistream_leases'), /permission denied/);
      await assert.rejects(sql.query('select * from rock_multistream_facebook'), /permission denied/);
      await sql.exec('reset role');
    }
    await sql.exec('set role service_role');

    function from(table) {
      const filters = [];
      let command = 'select', value;
      const where = params => filters.length ? ' where '+filters.map(([column, operator, v]) => {
        params.push(v);
        return column+operator+'$'+params.length;
      }).join(' and ') : '';
      async function execute(one) {
        const params = Object.values(value || {});
        const keys = Object.keys(value || {});
        const slots = keys.map((_, i) => '$'+(i+1));
        let query;
        if (command === 'select' || command === 'delete') query = command+' '+(command==='select'?'* ':'')+'from '+table+where(params);
        if (command === 'update') query = 'update '+table+' set '+keys.map((k,i)=>k+'='+slots[i]).join(',')+where(params)+' returning *';
        if (command === 'insert' || command === 'upsert') query = 'insert into '+table+' ('+keys.join(',')+') values ('+slots.join(',')+')'+
          (command==='upsert'?(table==='rock_multistream_facebook'?' on conflict (owner_id) do update set sealed_token=excluded.sealed_token':' on conflict (owner_id,mode) do update set platforms=excluded.platforms'):'');
        try {
          const {rows} = await sql.query(query, params);
          return {data:one?rows[0]||null:rows};
        } catch (error) { return {error}; }
      }
      const builder = {select:()=>builder, maybeSingle:()=>execute(true), eq:(k,v)=>{filters.push([k,'=',v]);return builder;},
        lt:(k,v)=>{filters.push([k,'<',v]);return builder;}, then:(resolve,reject)=>execute(false).then(resolve,reject)};
      for (const op of ['insert','upsert','update','delete']) builder[op]=data=>{command=op;value=data;return builder;};
      return builder;
    }
    const env = {
      ROCK_MULTISTREAM_ENABLED:'true',
      ROCK_BROADCAST_LIVEKIT_URL:'wss://staging.example.test',
      BROADCAST_TIKTOK_RTMP_URL:'rtmps://ingest.tiktok.com/live/TEST_TIKTOK',
      BROADCAST_YOUTUBE_RTMP_URL:'rtmps://a.rtmps.youtube.com/live2/TEST_YOUTUBE',
      ROCK_GAMEPLAY_FACEBOOK_RTMP_URL:'rtmps://live-api-s.facebook.com:443/rtmp/TEST_FACEBOOK'
    };
    assert.equal(configuredDestination('rtmp://live-api-s.facebook.com/rtmp/test','facebook'), '');
    assert.equal(configuredDestination('rtmps://live-api-s.facebook.com.example.org/rtmp/test','facebook'), '');
    const jobs = [];
    let videoReady = true, failure = '', blockStart, legacy = null;
    const graph = [];
    const google = [];
    const consent = {channelId:'UC'+'x'.repeat(22),token:'test-google-consent-token',title:'ROCK broadcast test',privacy:'private',madeForKids:false};
    const request = async (url, options) => {
      url=String(url);
      if(url.startsWith('https://www.googleapis.com/youtube/v3/')){
        assert.equal(options.headers.Authorization,'Bearer '+consent.token);
        const resource=new URL(url).pathname.split('/v3/')[1];
        google.push([resource,options.method,options.body?JSON.parse(options.body):null]);
        if(options.method==='DELETE')return new Response(null,{status:204});
        if(resource==='channels')return Response.json({items:[{id:consent.channelId}]});
        if(resource==='liveStreams')return Response.json({id:'new-stream',cdn:{ingestionInfo:{rtmpsIngestionAddress:'rtmps://a.rtmps.youtube.com/live2',streamName:'TEST_YOUTUBE_AUTO'}}});
        if(resource==='liveBroadcasts')return Response.json({id:'new-event',snippet:{channelId:consent.channelId}});
        return Response.json({id:'new-event'});
      }
      if(url.includes('/oauth/access_token?')){
        assert.equal(new URL(url).searchParams.get('redirect_uri'),env.ROCK_FACEBOOK_REDIRECT_URL);
        return Response.json({access_token:'TEST_USER_TOKEN'});
      }
      if(url.endsWith('/12345?fields=id%2Caccess_token')){
        assert.equal(options.headers.Authorization,'Bearer TEST_USER_TOKEN');
        return Response.json({id:'12345',access_token:'TEST_PAGE_TOKEN'});
      }
      graph.push([url,JSON.parse(options.body)]);
      assert.equal(options.headers.Authorization,'Bearer TEST_PAGE_TOKEN');
      return Response.json(url.endsWith('/live_videos')
        ? {id:'67890',secure_stream_url:'rtmps://live-api-s.facebook.com:443/rtmp/TEST_FACEBOOK_AUTO'} : {success:true});
    };
    const call = async (action, body={}, mode='gameplay') => {
      const reply = (data, status=200) => Response.json(data, {status});
      const response = await multistream({db:{from}, action:'multistream-'+action, body, mode, reply, request,
        id:'e01e9e5a-9ffa-48fb-832a-e8eeadcd907d',ownerId:'317e2421-652c-4842-b4ec-e38d1470e506',env:key=>env[key],
        ready: async()=>videoReady, list:async()=>jobs, quality:async()=>({width:1080,height:1920}),legacyId:async()=>legacy,
        start:async url=>{
          if (blockStart) await blockStart;
          if (failure && url.includes(failure)) throw Error(url);
          jobs.push({egressId:'job-'+jobs.length,status:1,streamResults:[{url,status:0}]});
        },
        stop:async id=>{jobs.find(job=>job.egressId===id).status=3;}});
      const result = await response.json();
      assert.doesNotMatch(JSON.stringify(result), /TEST_(FACEBOOK|TIKTOK|YOUTUBE)|test-google-consent-token/);
      return {status:response.status,...result};
    };

    assert.deepEqual((await call('settings')).selected, []);
    assert.equal((await call('save',{platforms:['invalid']})).status,400);
    assert.equal((await call('start')).websiteOnly,true);
    await call('save',{platforms:['tiktok','facebook','youtube']});
    await call('save',{platforms:['tiktok']},'watchparty');
    await call('save',{platforms:['youtube']},'tournament');
    assert.deepEqual((await call('settings',{},'watchparty')).selected,['tiktok']);
    assert.deepEqual((await call('settings',{},'tournament')).selected,['youtube']);
    assert.deepEqual((await call('settings')).selected,['tiktok','facebook','youtube']);
    videoReady=false;
    assert.equal((await call('start')).status,409);
    videoReady=true;
    legacy='older-job';
    assert.equal((await call('start')).status,409);
    legacy=null;
    failure='TEST_FACEBOOK';
    assert.equal((await call('start')).status,502);
    assert.equal(jobs.filter(job=>job.status===1).length,2);
    failure='';
    await call('start',{platform:'facebook'});
    assert.equal(jobs.filter(job=>job.status===1).length,3);
    await call('stop',{platform:'youtube'});
    assert.equal(jobs.filter(job=>job.status===1).length,2);
    assert.equal((await call('status')).outputs.find(out=>out.platform==='facebook').state,'sending to ingest');
    await call('save',{platforms:['facebook']});
    await call('stop',{selectedOnly:true});
    assert.deepEqual(jobs.filter(job=>job.status===1).map(job=>job.egressId),['job-0']);
    await call('save',{platforms:[]});
    assert.equal((await call('start')).websiteOnly,true);
    assert.equal(jobs.filter(job=>job.status===1).length,0);
    assert.equal((await call('start',{platform:'youtube'})).status,409);
    await call('save',{platforms:['youtube']});
    let release;
    blockStart=new Promise(resolve=>{release=resolve;});
    const pending=call('start');
    while(!(await sql.query('select token from rock_multistream_leases')).rows.length) await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal((await call('stop')).status,409);
    release();
    assert.equal((await pending).status,200);
    await call('stop');
    assert.equal(jobs.filter(job=>job.status===1).length,0);
    delete env.BROADCAST_TIKTOK_RTMP_URL;
    await call('save',{platforms:['tiktok','youtube']});
    const available = await call('start');
    assert.deepEqual(available.requested,['youtube']);
    assert.deepEqual(available.skipped,['tiktok']);
    assert.equal(jobs.filter(job=>job.status===1).length,1);
    await call('stop');
    await call('save',{platforms:['tiktok']});
    assert.equal((await call('start')).status,409);
    assert.equal(jobs.filter(job=>job.status===1).length,0);
    delete env.ROCK_GAMEPLAY_FACEBOOK_RTMP_URL;
    env.ROCK_FACEBOOK_PAGE_ID='12345';
    env.ROCK_FACEBOOK_PAGE_ACCESS_TOKEN='TEST_PAGE_TOKEN';
    await call('save',{platforms:['facebook']});
    failure='TEST_FACEBOOK_AUTO';
    assert.equal((await call('start')).status,502);
    assert.deepEqual(graph.at(-1),['https://graph.facebook.com/v27.0/67890',{end_live_video:true}]);
    failure='';
    assert.deepEqual((await call('start')).requested,['facebook']);
    assert.equal(graph.at(-1)[0],'https://graph.facebook.com/v27.0/12345/live_videos');
    assert.equal(graph.at(-1)[1].stop_on_delete_stream,true);
    await call('stop');
    delete env.ROCK_FACEBOOK_PAGE_ACCESS_TOKEN;
    env.ROCK_FACEBOOK_APP_ID='123';
    env.ROCK_FACEBOOK_APP_SECRET='sandbox-app-secret';
    env.ROCK_FACEBOOK_REDIRECT_URL='https://rock-staging.test/facebook-connect-callback.html';
    env.ROCK_MULTISTREAM_ENABLED='false';
    const login=await call('facebook-login');
    assert.equal(new URL(login.url).hostname,'www.facebook.com');
    assert.equal(new URL(login.url).searchParams.get('state'),login.state);
    assert.equal(new URL(login.url).searchParams.get('scope'),'pages_show_list,pages_read_engagement,pages_manage_posts');
    assert.equal((await call('facebook-complete',{state:login.state+'x',code:'fake-code'})).status,409);
    assert.equal((await call('facebook-complete',{state:login.state,code:'fake-code'},'tournament')).status,409);
    assert.equal((await call('facebook-complete',{state:login.state,code:'fake-code'})).connected,true);
    assert.equal((await call('facebook-status',{},'watchparty')).facebookConnected,true);
    env.ROCK_MULTISTREAM_ENABLED='true';
    const connection=(await sql.query('select sealed_token from rock_multistream_facebook')).rows[0];
    assert.ok(connection.sealed_token);
    assert.doesNotMatch(connection.sealed_token,/TEST_PAGE_TOKEN/);
    assert.deepEqual((await call('start')).requested,['facebook']);
    await call('stop');
    delete env.BROADCAST_YOUTUBE_RTMP_URL;
    await call('save',{platforms:['youtube','tiktok']});
    assert.deepEqual((await call('start',{youtube:consent})).requested,['youtube']);
    assert.deepEqual(google.map(step=>step[0]),['channels','liveStreams','liveBroadcasts','liveBroadcasts/bind']);
    assert.deepEqual(google[1][2].cdn,{frameRate:'variable',resolution:'variable',ingestionType:'rtmp'});
    assert.equal(google[2][2].status.privacyStatus,'private');
    assert.equal(google[2][2].status.selfDeclaredMadeForKids,false);
    assert.equal(google[2][2].contentDetails.enableAutoStop,true);
    await call('stop');
    failure='TEST_YOUTUBE_AUTO';
    assert.equal((await call('start',{youtube:consent})).status,502);
    assert.deepEqual(google.slice(-2).map(step=>step.slice(0,2)),[['liveBroadcasts','DELETE'],['liveStreams','DELETE']]);
    console.log('PASS: three-mode preferences, grants, validated server destinations, independent outputs, partial failures, lease exclusion and website-only transition.');
  } finally { await sql.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
