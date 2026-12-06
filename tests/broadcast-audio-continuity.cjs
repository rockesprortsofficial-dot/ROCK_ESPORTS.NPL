const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true,args:['--autoplay-policy=no-user-gesture-required']});
  try {
    const page = await browser.newPage();
    await page.addScriptTag({path:path.resolve('rock-broadcast-audio.js')});
    const result = await page.evaluate(async () => {
      const mixer = new RockBroadcastAudio();
      await mixer.init();
      const context = mixer.context;
      const tones = [];
      function tone(frequency) {
        const oscillator = context.createOscillator();
        oscillator.frequency.value = frequency;
        const gain = context.createGain(), destination = context.createMediaStreamDestination();
        gain.gain.value = .1;
        oscillator.connect(gain).connect(destination);
        oscillator.start();
        tones.push(oscillator);
        return destination.stream;
      }
      const firstGame = tone(375), secondGame = tone(750), voice = tone(1500), cohost = tone(2250);
      await mixer.setScreen(firstGame);
      mixer.mic = voice;
      mixer.rebuild();
      const gameGain = mixer.gameGain, micGain = mixer.voiceGain, output = mixer.getMixedTrack();
      const analyser = context.createAnalyser();
      analyser.fftSize = 8192;
      const silent = context.createGain();
      silent.gain.value = .000001;
      context.createMediaStreamSource(new MediaStream([output])).connect(analyser).connect(silent).connect(context.destination);
      await mixer.setRemote('cohost',cohost.getAudioTracks()[0]);
      const unchangedOnJoin = mixer.gameGain === gameGain && mixer.voiceGain === micGain;
      await mixer.setRemote('cohost',null);
      const unchangedOnLeave = mixer.gameGain === gameGain && mixer.voiceGain === micGain;
      await mixer.setScreen(null);
      const voiceDuringGap = mixer.voiceGain === micGain && mixer.getMixedTrack() === output && output.readyState === 'live';
      await mixer.setScreen(secondGame);
      const samePublishedTrack = mixer.getMixedTrack() === output;
      const bins = new Float32Array(analyser.frequencyBinCount);
      const power = f => bins[Math.round(f/context.sampleRate*analyser.fftSize)];
      for (let attempt=0;attempt<25;attempt++) {
        await new Promise(resolve=>setTimeout(resolve,120));
        analyser.getFloatFrequencyData(bins);
        if (power(1500)>-50 && power(750)>-50 && power(375)<power(750)-35 && power(2250)<power(1500)-35) break;
      }
      const values = {unchangedOnJoin,unchangedOnLeave,voiceDuringGap,samePublishedTrack,
        host:power(1500),game:power(750),oldGame:power(375),cohost:power(2250)};
      tones.forEach(oscillator=>oscillator.stop());
      await mixer.stop();
      return values;
    });
    assert.equal(result.unchangedOnJoin,true);
    assert.equal(result.unchangedOnLeave,true);
    assert.equal(result.voiceDuringGap,true);
    assert.equal(result.samePublishedTrack,true);
    assert.ok(result.host>-50,JSON.stringify(result));
    assert.ok(result.game>-50,JSON.stringify(result));
    assert.ok(result.oldGame<result.game-35);
    assert.ok(result.cohost<result.host-35);
    console.log('PASS: game and host paths stay connected during cohost changes, game replacement retains host and the published track, and both sources reach the output mix.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
