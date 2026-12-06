const assert = require('node:assert/strict');
const fs = require('node:fs');
const {stripTypeScriptTypes} = require('node:module');
const {EgressClient, EncodingOptions, StreamOutput, StreamProtocol, TrackType} = require('livekit-server-sdk');
const source = fs.readFileSync('supabase/functions/_shared/rock-relay.ts','utf8')
  .replace(/^import .*;\r?\n/m,'').replace('export function roomRelay','function roomRelay');
const roomRelay = new Function('EncodingOptions','StreamOutput','StreamProtocol','TrackType',
  stripTypeScriptTypes(source)+'\nreturn roomRelay;')(EncodingOptions,StreamOutput,StreamProtocol,TrackType);

(async () => {
  const requests = [];
  const egress = new EgressClient('https://relay.test','test','test-secret');
  const states = new Map([['legacy','EGRESS_ACTIVE'],['finished','EGRESS_COMPLETE']]);
  let next = 0;
  egress.rpc.request = async (_, method, payload) => {
    requests.push({method,payload});
    if (method === 'StartTrackCompositeEgress') {
      const egressId = 'new-'+(++next);
      states.set(egressId,'EGRESS_ACTIVE');
      return {egressId,status:'EGRESS_ACTIVE'};
    }
    if (method === 'ListEgress') {
      return {items:[...states].map(([egressId,status])=>({egressId,status}))};
    }
    if (method === 'StopEgress') {
      if (states.get(payload.egressId)==='EGRESS_COMPLETE') throw Error('Already stopped');
      states.set(payload.egressId,'EGRESS_COMPLETE');
      return {egressId:payload.egressId,status:'EGRESS_COMPLETE'};
    }
    throw Error(method);
  };
  for (const [mode, dims, expected] of [
    ['tournament',{width:1920,height:1080},{width:1920,height:1080}],
    ['gameplay',{width:2560,height:1440},{width:1920,height:1080}],
    ['watchparty',{width:1080,height:1920},{width:1080,height:1920}]
  ]) {
    const room = 'existing-'+mode+'-output';
    const tracks = [
      {type:TrackType.AUDIO,sid:'mixed-audio-'+mode},
      {type:TrackType.VIDEO,sid:'composed-video-'+mode,...dims}
    ];
    let live=false;
    const rooms={listParticipants:async name=>{
      assert.equal(name,room);
      return [{identity:'cohost',tracks:[{type:TrackType.AUDIO,sid:'cohost-mic'}]},{identity:'output',tracks}];
    }};
    const relay=roomRelay(rooms,egress,room,async()=>live);
    const url='rtmps://ingest.test/live/test-key';
    assert.equal(await relay.ready(),false);
    await assert.rejects(relay.start(url),/Source unavailable/);
    live=true;
    assert.equal(await relay.ready(),true);
    assert.deepEqual(await relay.quality(),expected);
    await relay.start(url);
    const {method,payload}=requests.at(-1);
    assert.equal(method,'StartTrackCompositeEgress');
    assert.equal(payload.roomName,room);
    assert.equal(payload.audioTrackId,'mixed-audio-'+mode);
    assert.equal(payload.videoTrackId,'composed-video-'+mode);
    assert.deepEqual(payload.streamOutputs[0].urls,[url]);
    assert.equal(payload.advanced.width,expected.width);
    assert.equal(payload.advanced.height,expected.height);
    assert.equal(payload.advanced.framerate,30);
    await relay.stop('finished');
    await relay.stopAll('legacy');
    assert.equal(states.get('legacy'),'EGRESS_ACTIVE');
    assert.equal(states.get('new-'+next),'EGRESS_COMPLETE');
    tracks.pop();
    assert.equal(await relay.ready(),false);
  }
  console.log('PASS: pinned SDK payload uses only existing composed video and mixed audio for all three modes; portrait/landscape, preflight and teardown verified.');
})().catch(error=>{console.error(error);process.exitCode=1;});
