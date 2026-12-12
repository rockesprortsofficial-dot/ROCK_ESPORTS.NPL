/* Owner-only local relay transport. Never sends media to Supabase. */
(() => {
  'use strict';
  const endpoint = 'http://127.0.0.1:17881';

  class RockLocalRelay {
    constructor(sdk) {
      this.sdk = sdk;
      this.room = null;
      this.clones = [];
      this.starting = false;
      this.generation = 0;
    }

    async health() {
      const response = await fetch(endpoint + '/health', {cache:'no-store', signal:AbortSignal.timeout(6000)});
      if (!response.ok) throw Error('ROCK local connector unavailable.');
      return (await response.json()).ready === true;
    }

    async start({mode, ownerAccessToken, video, audio}) {
      if (this.starting || this.room) throw Error('ROCK local output is already connected.');
      if (video?.kind !== 'video' || audio?.kind !== 'audio' || video.readyState !== 'live' || audio.readyState !== 'live') {
        throw Error('Connect the composed video and mixed audio first.');
      }
      this.starting = true;
      const generation = ++this.generation;
      let room;
      try {
        const response = await fetch(endpoint + '/session', {
          method:'POST', cache:'no-store', signal:AbortSignal.timeout(15000),
          headers:{Authorization:'Bearer '+ownerAccessToken,'Content-Type':'application/json'},
          body:JSON.stringify({mode})
        });
        if (!response.ok) throw Error('ROCK local connector requires verified Owner access.');
        const grant = await response.json();
        if (grant.server_url !== 'ws://127.0.0.1:17880' || !grant.token) throw Error('Invalid local relay grant.');
        if (generation !== this.generation) throw Error('Local output cancelled.');
        room = new this.sdk.Room({dynacast:true});
        this.room = room;
        await room.connect(grant.server_url,grant.token,{autoSubscribe:false});
        if (generation !== this.generation) throw Error('Local output cancelled.');
        const composed = video.clone();
        const mixed = audio.clone();
        this.clones.push(composed,mixed);
        await room.localParticipant.publishTrack(composed,{source:this.sdk.Track.Source.ScreenShare,name:'broadcast-composite',simulcast:false,videoEncoding:{maxBitrate:2500000,maxFramerate:30}});
        await room.localParticipant.publishTrack(mixed,{source:this.sdk.Track.Source.ScreenShareAudio,name:'broadcast-mix',audioPreset:{maxBitrate:128000},dtx:false,forceStereo:true});
        if (generation !== this.generation) throw Error('Local output cancelled.');
        return {room:grant.room,connected:true};
      } catch (error) {
        if (this.room === room) await this.stop();
        else await room?.disconnect();
        throw error;
      } finally {
        this.starting = false;
      }
    }

    async stop() {
      this.generation++;
      const room = this.room;
      this.room = null;
      try { await room?.disconnect(); }
      finally {
        this.clones.forEach(track=>track.stop());
        this.clones = [];
      }
    }
  }

  window.RockLocalRelay = RockLocalRelay;
})();

/* Explicit owner-only local output. Website output is independent. */
(()=>{
'use strict';
let active;
window.RockLocalOutputControl = async function({mode,studio,ownerSession,valid,status}){
 if(active)throw Error('Stop the existing local output first.');
 const relay=new window.RockLocalRelay(window.LivekitClient), entry={relay,studio,mode,status};
 active=entry;
 const finish=async(message)=>{
  if(active!==entry)return;
  clearInterval(entry.poll);
  try{await relay.stop();}finally{if(active===entry)active=null;status(message);}
 };
 entry.finish=finish;
 try{
  const source=studio.output;
  if(!source||!valid())throw Error('Start the composed website output first.');
  const tracks=(map)=>[...map.values()].map(pub=>pub.track?.mediaStreamTrack).filter(Boolean);
  const video=tracks(source.localParticipant.videoTrackPublications)[0],audio=tracks(source.localParticipant.audioTrackPublications)[0];
  if(!video||!audio)throw Error('Composed video and mixed audio are not ready.');
  if(!await relay.health())throw Error('ROCK local server is not ready.');
  const session=await ownerSession();
  if(!session?.access_token||!valid()||studio.output!==source||active!==entry)throw Error('Local output cancelled.');
  await relay.start({mode,ownerAccessToken:session.access_token,video,audio});
  if(!valid()||studio.output!==source||active!==entry)throw Error('Local output cancelled.');
  status('ROCK local server CONNECTED · composed video + mixed audio · no external platform LIVE');
  const sdk=window.LivekitClient;
  relay.room.on(sdk.RoomEvent.Reconnecting,()=>{if(active===entry)status('ROCK local server reconnecting…');});
  relay.room.on(sdk.RoomEvent.Reconnected,()=>{if(active===entry)status('ROCK local server CONNECTED · no external platform LIVE');});
  relay.room.on(sdk.RoomEvent.Disconnected,()=>{if(active===entry&&!entry.stopping){entry.stopping=true;finish('ROCK local server disconnected').catch(()=>{});}});
  entry.poll=setInterval(()=>{if(!valid()||studio.output!==source||video.readyState!=='live'||audio.readyState!=='live'){if(!entry.stopping){entry.stopping=true;finish('ROCK local output stopped with source').catch(()=>{});}}},1000);
 }catch(error){entry.stopping=true;await finish('ROCK local output stopped');throw error;}
};
window.RockStopLocalOutput=async function(mode){
 if(!active||active.mode!==mode)return;
 const entry=active;if(entry.stopping)return;entry.stopping=true;
 await entry.finish('ROCK local output stopped · website unaffected');
};
})();
