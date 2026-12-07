const {createHmac} = require('node:crypto');

async function checkStaging(env, request = fetch) {
  const url = new URL(env.ROCK_BROADCAST_LIVEKIT_URL || '');
  const key = env.ROCK_BROADCAST_LIVEKIT_API_KEY;
  const secret = env.ROCK_BROADCAST_LIVEKIT_API_SECRET;
  if (url.protocol !== 'wss:' || url.username || url.password || url.search || url.hash || url.pathname !== '/' || !key || !secret) {
    throw Error('Set the staging WSS URL, API key and API secret before running the check.');
  }
  const now = Math.floor(Date.now()/1000);
  const encode = object => Buffer.from(JSON.stringify(object)).toString('base64url');
  const header = encode({alg:'HS256',typ:'JWT'});
  const roomName = 'rock-staging-connectivity-check';
  const checks = [
    {method:'RoomService/ListRooms', grant:{roomList:true}, body:{names:[roomName]}},
    {method:'Egress/ListEgress', grant:{roomRecord:true}, body:{roomName}}
  ];
  return await Promise.all(checks.map(async ({method,grant,body}) => {
    const claims = encode({iss:key,sub:'rock-staging-check',nbf:now-5,exp:now+30,video:grant});
    const message = header+'.'+claims;
    const signature = createHmac('sha256',secret).update(message).digest('base64url');
    let response;
    try {
      response = await request('https://'+url.host+'/twirp/livekit.'+method, {
        method:'POST',headers:{Authorization:'Bearer '+message+'.'+signature,'Content-Type':'application/json'},
        body:JSON.stringify(body),signal:AbortSignal.timeout(10000),redirect:'error'
      });
    } catch {
      return {method,ok:false,status:'unreachable'};
    }
    return {method,ok:response.ok,status:response.status};
  }));
}

if (require.main === module) {
  checkStaging(process.env).then(results => {
    for (const result of results) console.log(result.method, result.ok ? 'PASS' : 'FAILED', result.status);
    if (results.some(result=>!result.ok)) process.exitCode=1;
  }).catch(() => {
    console.error('Check the staging WSS URL, API key and API secret environment settings.');
    process.exitCode=1;
  });
}

module.exports = {checkStaging};
