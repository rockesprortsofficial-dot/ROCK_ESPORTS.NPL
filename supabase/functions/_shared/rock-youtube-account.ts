type Consent = {token: string; title: string; privacy: string; madeForKids: boolean; channelId: string};

export function youtubeConsent(value: any): Consent | null {
  if (!value || typeof value.token !== 'string' || !/^[A-Za-z0-9._~-]{20,2048}$/.test(value.token) ||
      typeof value.title !== 'string' || !value.title.trim() || value.title.length > 100 ||
      !['private','unlisted','public'].includes(value.privacy) || typeof value.madeForKids !== 'boolean' ||
      typeof value.channelId !== 'string' || !/^UC[A-Za-z0-9_-]{22}$/.test(value.channelId)) return null;
  return value;
}

export async function startYouTubeAccount(consent: Consent, start: (url: string)=>Promise<unknown>,
  validate: (url: string)=>string, request: typeof fetch) {
  const api = async (resource: string, query: Record<string,string>, body?: unknown, method='POST') => {
    const url=new URL('https://www.googleapis.com/youtube/v3/'+resource);
    url.search=new URLSearchParams(query).toString();
    const response=await request(url,{method,headers:{Authorization:'Bearer '+consent.token,
      ...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,
      signal:AbortSignal.timeout(8000),redirect:'error'});
    if(!response.ok)throw Error('YouTube channel authorization or LIVE setup failed.');
    return response.status===204 ? {} : await response.json();
  };
  const channel=await api('channels',{part:'id',mine:'true',maxResults:'2'},undefined,'GET');
  if(channel.items?.length!==1 || channel.items[0].id!==consent.channelId)throw Error('YouTube account does not match the selected channel.');
  const stream=await api('liveStreams',{part:'snippet,cdn,contentDetails'},{
    snippet:{title:consent.title},cdn:{frameRate:'variable',resolution:'variable',ingestionType:'rtmp'},contentDetails:{isReusable:false}
  });
  let eventId='';
  try {
    const info=stream.cdn?.ingestionInfo;
    const destination=typeof info?.rtmpsIngestionAddress==='string'&&info.rtmpsIngestionAddress.startsWith('rtmps://')&&typeof info?.streamName==='string'&&
      /^[\w-]{8,160}$/.test(info.streamName) ? validate(info.rtmpsIngestionAddress.replace(/\/$/,'')+'/'+info.streamName) : '';
    if(!stream.id||!destination)throw Error('YouTube did not return a valid secure ingest.');
    const event=await api('liveBroadcasts',{part:'snippet,status,contentDetails'},{
      snippet:{title:consent.title,scheduledStartTime:new Date().toISOString()},
      status:{privacyStatus:consent.privacy,selfDeclaredMadeForKids:consent.madeForKids},
      contentDetails:{enableAutoStart:true,enableAutoStop:true,monitorStream:{enableMonitorStream:false}}
    });
    eventId=event.id||'';
    if(!eventId || event.snippet?.channelId!==consent.channelId)throw Error('YouTube event is on a different channel.');
    await api('liveBroadcasts/bind',{part:'id',id:eventId,streamId:stream.id});
    await start(destination);
  } catch (error) {
    if(eventId)await api('liveBroadcasts',{id:eventId},undefined,'DELETE').catch(()=>{});
    if(stream.id)await api('liveStreams',{id:stream.id},undefined,'DELETE').catch(()=>{});
    throw error;
  }
}
