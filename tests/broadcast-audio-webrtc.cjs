const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
  try {
    const page = await browser.newPage();
    await page.addScriptTag({path:path.resolve('rock-broadcast-audio.js')});
    const readings = await page.evaluate(async () => {
      const mixer = new RockBroadcastAudio();
      await mixer.init();
      const context = mixer.context;
      const tones = [];
      const sender = new RTCPeerConnection();
      const viewer = new RTCPeerConnection();
      const pause = ms => new Promise(resolve=>setTimeout(resolve,ms));
      function track(frequency) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        const destination = context.createMediaStreamDestination();
        oscillator.frequency.value = frequency;
        gain.gain.value = .12;
        oscillator.connect(gain).connect(destination);
        oscillator.start();
        tones.push(oscillator);
        return destination.stream;
      }
      const ice = peer => new Promise((resolve,reject) => {
        if(peer.iceGatheringState==='complete') return resolve();
        const timer=setTimeout(()=>reject(Error('ICE gathering timeout')),8000);
        peer.addEventListener('icegatheringstatechange',()=>{
          if(peer.iceGatheringState==='complete'){clearTimeout(timer);resolve();}
        });
      });
      try {
        const game = track(375), host = track(1500);
        mixer.mic = host;
        await mixer.setScreen(game);
        const mixed = mixer.getMixedTrack();
        sender.addTrack(mixed, new MediaStream([mixed]));
        const received = new Promise(resolve=>viewer.addEventListener('track',event=>resolve(event.track),{once:true}));
        await sender.setLocalDescription(await sender.createOffer());
        await ice(sender);
        await viewer.setRemoteDescription(sender.localDescription);
        await viewer.setLocalDescription(await viewer.createAnswer());
        await ice(viewer);
        await sender.setRemoteDescription(viewer.localDescription);
        const remoteTrack = await received;
        const playback = document.createElement('audio');
        playback.srcObject = new MediaStream([remoteTrack]);
        document.body.append(playback);
        const mute = context.createGain();
        mute.gain.value = .000001;
        context.createMediaElementSource(playback).connect(mute).connect(context.destination);
        await playback.play();
        const stats = async () => [...(await viewer.getStats()).values()]
          .find(report=>report.type==='inbound-rtp'&&report.kind==='audio');
        const sample = async () => {
          const start = await stats();
          await pause(800);
          const end = await stats();
          return {energy:(end?.totalAudioEnergy||0)-(start?.totalAudioEnergy||0),
            packets:(end?.packetsReceived||0)-(start?.packetsReceived||0)};
        };
        let first;
        for(let i=0;i<8;i++){
          first=await sample();
          if(first.energy>0.001)break;
        }
        await mixer.setScreen(null);
        await pause(300);
        const during = await sample();
        await mixer.setScreen(track(750));
        await pause(300);
        const after = await sample();
        return {first,during,after,sameTrack:mixer.getMixedTrack()===mixed&&remoteTrack.readyState==='live'};
      } finally {
        sender.close();
        viewer.close();
        tones.forEach(oscillator=>oscillator.stop());
        await mixer.stop();
      }
    });
    for(const phase of ['first','during','after']){
      assert.ok(readings[phase].energy>.001 && readings[phase].packets>10,JSON.stringify(readings));
    }
    assert.ok(readings.sameTrack,JSON.stringify(readings));
    console.log('PASS: a separate local WebRTC receiver gets non-silent audio before, during and after game source replacement, on the original track.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
