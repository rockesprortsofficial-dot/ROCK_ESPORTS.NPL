/* Local audio check only. A remote transport must explicitly publish the mixed track. */
(()=>{'use strict';class BroadcastAudio{
 constructor(){this.context=null;this.inputs=new Map();this.mic=null;this.screen=null;this.remote=new Map();this.monitoring=false;}
 async init(){if(!this.context){this.context=new AudioContext();this.destination=this.context.createMediaStreamDestination();this.master=this.context.createGain();this.master.gain.value=.8;this.limiter=this.context.createDynamicsCompressor();this.limiter.threshold.value=-6;this.limiter.knee.value=6;this.limiter.ratio.value=12;this.limiter.attack.value=.003;this.limiter.release.value=.15;this.master.connect(this.limiter);this.limiter.connect(this.destination);this.analyser=this.context.createAnalyser();this.limiter.connect(this.analyser);this.monitor=this.context.createGain();this.monitor.gain.value=0;this.monitor.connect(this.context.destination);}await this.context.resume();}
 async setScreen(stream){if(!stream){this.screen=null;if(this.context)this.rebuild();return false;}await this.init();this.screen=stream;this.rebuild();return stream?.getAudioTracks().length>0;}
 async enableMic(deviceId=''){await this.init();const mic=await navigator.mediaDevices.getUserMedia({video:false,audio:{...(deviceId?{deviceId:{exact:deviceId}}:{}),echoCancellation:true,noiseSuppression:true,autoGainControl:true}});this.mic?.getTracks().forEach(t=>t.stop());this.mic=mic;this.rebuild();}
 async setRemote(key,track){
  if(track){this.remote.set(key,new MediaStream([track]));await this.init();}
  else this.remote.delete(key);
  if(this.context)this.rebuild();
 }
 disconnectInput(key,input){
  input.source.disconnect();
  input.gain.disconnect();
  this.inputs.delete(key);
  this[key+'Gain']=null;
  if(key==='voice')this.micAnalyser=null;
 }
 rebuild(){
  const wanted=new Map([['game',this.screen],['voice',this.mic],...this.remote]);
  for(const [key,input] of this.inputs){
   if(wanted.get(key)?.getAudioTracks()[0]!==input.track)this.disconnectInput(key,input);
  }
  for(const [key,stream] of wanted){
   const track=stream?.getAudioTracks()[0];
   if(!track||this.inputs.has(key))continue;
   const source=this.context.createMediaStreamSource(new MediaStream([track]));
   const gain=this.context.createGain();
   gain.gain.value=this[key+'Volume']??.8;
   source.connect(gain);
   if(key==='voice'){
    this.micAnalyser=this.context.createAnalyser();
    source.connect(this.micAnalyser);
   }
   gain.connect(this.master);
   if(key==='game')gain.connect(this.monitor);
   this[key+'Gain']=gain;
   this.inputs.set(key,{track,source,gain});
  }
 }
 volume(key,value){this[key+'Volume']=value;if(this[key+'Gain'])this[key+'Gain'].gain.value=value;}
 monitorOn(on){this.monitoring=on;if(this.monitor)this.monitor.gain.value=on?1:0;}
 micLevel(){if(!this.micAnalyser)return 0;const a=new Uint8Array(this.micAnalyser.fftSize);this.micAnalyser.getByteTimeDomainData(a);return Math.max(...a.map(n=>Math.abs(n-128)))/128;}
 level(){if(!this.analyser)return 0;const a=new Uint8Array(this.analyser.fftSize);this.analyser.getByteTimeDomainData(a);return Math.max(...a.map(n=>Math.abs(n-128)))/128;}
 getMixedTrack(){return this.destination?.stream.getAudioTracks()[0]||null;}
 async stop(){for(const [key,input] of this.inputs)this.disconnectInput(key,input);this.mic?.getTracks().forEach(t=>t.stop());this.mic=null;this.screen=null;this.remote.clear();if(this.context)await this.context.close();this.context=null;this.analyser=null;this.micAnalyser=null;this.gameGain=this.voiceGain=null;this.destination=null;this.monitor=null;this.monitoring=false;}
}window.RockBroadcastAudio=BroadcastAudio;})();
