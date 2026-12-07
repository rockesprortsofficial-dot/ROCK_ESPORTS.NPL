(function () {
  'use strict';

  const names = {tiktok: 'TikTok', facebook: 'Facebook', youtube: 'YouTube'};

  async function authorizeFacebook(api, active, setCancel) {
        const popup = window.open('about:blank', '_blank', 'popup,width=620,height=730');
        if (!popup) throw Error('Allow pop-ups to connect Facebook.');
        try {
          const {url, state} = await api('multistream-facebook-login');
          if (!active()) return false;
          const login = new URL(url);
          if (login.origin !== 'https://www.facebook.com') throw Error('Invalid Facebook authorization URL.');
          const code = await new Promise((resolve,reject) => {
            const cleanup = () => {
              clearTimeout(timeout);
              window.removeEventListener('message', receive);
              setCancel(null);
            };
            const receive = event => {
              if (event.origin !== location.origin || event.source !== popup ||
                  event.data?.type !== 'rock-facebook-return' || event.data.state !== state) return;
              cleanup();
              if (typeof event.data.code === 'string' && event.data.code) resolve(event.data.code);
              else reject(Error('Facebook authorization was cancelled.'));
            };
            const cancel = () => { cleanup(); reject(Error('Facebook authorization was cancelled.')); };
            const timeout = setTimeout(cancel, 300000);
            setCancel(cancel);
            window.addEventListener('message', receive);
            popup.location.href = login.href;
          });
          if (!active()) return false;
          await api('multistream-facebook-complete',{state,code});
          if (!active()) return false;
          return true;
        } finally { popup.close(); }
  }

  function mountFacebookAccount({anchor,api,active}) {
    const panel=document.createElement('fieldset');
    panel.className='lb-panel';
    panel.innerHTML='<legend>Facebook Live · Owner</legend><button type="button" disabled>Connect Facebook</button> <p role="status">Checking Facebook setup…</p>';
    anchor.after(panel);
    const button=panel.querySelector('button'),status=panel.querySelector('p');
    const isCurrent=()=>panel.isConnected&&active();
    let cancel;
    const load=async()=>{
      if(!isCurrent())return;
      button.disabled=true;
      try{
        const details=await api('multistream-facebook-status');
        if(!isCurrent())return;
        button.disabled=!details.facebookLoginReady;
        status.textContent=details.facebookConnected?'Facebook Page authorized.':
          details.facebookLoginReady?'Connect the Page you manage.':'Facebook Login is awaiting Meta app configuration.';
      }catch(error){if(isCurrent())status.textContent=/unknown action|invalid action or mode/i.test(error.message)?'Facebook Login is awaiting server activation.':error.message;}
    };
    button.onclick=async()=>{
      if(!isCurrent())return;
      button.disabled=true;
      try{
        if(await authorizeFacebook(api,isCurrent,value=>{cancel=value;}))await load();
      }catch(error){if(isCurrent()){button.disabled=false;status.textContent=error.message;}}
    };
    load();
    return ()=>{cancel?.();panel.remove();};
  }

  window.RockMultistream = {
    mountFacebookAccount,
    mount({anchor, api, active, readSession, mode}) {
      const box = document.createElement('details');
      box.className = 'lb-panel';
      box.innerHTML = `<summary>ROCK Multistream</summary>
        <p class="lb-note">Start website output first. Save the platforms you want for this mode, then start them. Start selected applies the saved selection to the current output. With everything off, it keeps the stream on the website.</p>
        <p class="lb-note">Connect your YouTube channel and Facebook Page here. The server gets the streaming details for connected accounts. TikTok needs authorized LIVE access before it can start.</p>
        <fieldset disabled>
          <legend>Platforms for this mode</legend>
          <div class="lb-toolbar" data-facebook-login hidden>
            <button type="button" data-action="connect-facebook">Connect Facebook</button>
            <span data-facebook-connection></span>
          </div>
          ${Object.entries(names).map(([key, name]) => `<div class="lb-toolbar">
            <label><input type="checkbox" name="${key}"> ${name}</label>
            <span data-state="${key}"></span>
            ${key === 'youtube' && window.RockYouTubeBroadcast ? '<button type="button" data-action="youtube-settings">YouTube account settings</button>' : ''}
            <button type="button" data-action="start" data-platform="${key}">Start ${name}</button>
            <button type="button" data-action="stop" data-platform="${key}">Stop ${name}</button>
          </div>`).join('')}
          <div class="lb-toolbar">
            <button type="button" data-action="save">Save platform choices</button>
            <button type="button" data-action="start">Start selected</button>
            <button type="button" data-action="stop-selected">Stop selected</button>
            <button type="button" data-action="stop">Stop all platform outputs</button>
            <button type="button" data-action="status">Refresh status</button>
          </div>
        </fieldset>
        <p class="lb-note" data-quality></p>
        <p class="lb-note" role="status"></p>`;
      anchor.after(box);
      const fieldset = box.querySelector('fieldset');
      const status = box.querySelector('[role=status]');
      const quality = box.querySelector('[data-quality]');
      const inputs = [...box.querySelectorAll('input')];
      const youtubeConsent = () => window.RockYouTubeBroadcast?.multistreamConsent?.(mode);
      const platformSetup = name => {
        if (name === 'youtube' && youtubeConsent()) return 'YouTube account ready';
        if (configured[name]) return 'Ready to start';
        if (name === 'youtube') return 'Connect YouTube and complete its LIVE settings';
        if (name === 'facebook') return facebookCanConnect ? 'Connect your Facebook Page' : 'Facebook LIVE setup pending';
        return 'Awaiting TikTok LIVE access';
      };
      const syncYouTube = () => {
        if (!box.isConnected || !box.open || !active()) return;
        const ready = !!youtubeConsent();
        box.querySelector('[data-action=start][data-platform=youtube]').disabled = !ready && !configured.youtube;
        const label = box.querySelector('[data-state=youtube]');
        if (!label.dataset.relayState || label.dataset.relayState==='idle') label.textContent=platformSetup('youtube');
      };
      let generation = 0;
      let timer;
      let configured = {};
      let facebookCanConnect = false;
      let busy = false;
      let dirty = false;
      let cancelLogin;
      const valid = token => token === generation && box.isConnected && box.open && box.getClientRects().length > 0 && active();
      const reset = () => {
        generation++;
        cancelLogin?.();
        clearTimeout(timer);
        fieldset.disabled = true;
        inputs.forEach(input => { input.checked = false; });
        box.querySelectorAll('[data-state]').forEach(label => { label.textContent = ''; delete label.dataset.relayState; });
        quality.textContent = '';
        status.textContent = '';
        busy = false;
        dirty = false;
      };
      const showSettings = result => {
        configured = result.configured;
        facebookCanConnect = !!result.facebookLoginReady;
        box.querySelector('[data-facebook-login]').hidden = !result.facebookLoginReady;
        box.querySelector('[data-facebook-connection]').textContent = result.facebookConnected ? 'Facebook Page authorized' : 'Facebook Page authorization required';
        dirty = false;
        inputs.forEach(input => {
          input.checked = result.selected.includes(input.name);
          box.querySelector('[data-action=start][data-platform="'+input.name+'"]').disabled = !configured[input.name];
          box.querySelector('[data-state="'+input.name+'"]').textContent = platformSetup(input.name);
        });
        syncYouTube();
      };
      const refresh = async (token, id) => {
        if (!id || !valid(token)) return;
        const result = await api('multistream-status', {id});
        if (!valid(token) || busy) return;
        result.outputs.forEach(output => {
          const label = box.querySelector('[data-state="'+output.platform+'"]');
          label.dataset.relayState = output.state;
          label.textContent = output.state === 'idle' ? platformSetup(output.platform) : output.state;
        });
        quality.textContent = result.quality ?
          'Relay target · ' + result.quality.width + ' × ' + result.quality.height + ' · 30 FPS · 4 Mbps video' : 'Website source offline or reconnecting.';
      };
      const schedule = token => {
        clearTimeout(timer);
        if (!valid(token)) return;
        timer = setTimeout(async () => {
          if (!valid(token)) return;
          if (!busy && !document.hidden) {
            try { await refresh(token, await readSession()); } catch { /* Refresh status is available on demand. */ }
          }
          schedule(token);
        }, 8000);
      };
      const accountListener = () => {
        if (!box.isConnected) window.removeEventListener('rock-youtube-connection',accountListener);
        else syncYouTube();
      };
      window.addEventListener('rock-youtube-connection',accountListener);
      box.addEventListener('toggle', async () => {
        reset();
        const token = generation;
        if (!valid(token)) return;
        try {
          const result = await api('multistream-settings');
          if (!valid(token)) return;
          showSettings(result);
          fieldset.disabled = false;
          schedule(token);
          await refresh(token, await readSession());
        } catch (error) {
          if (valid(token)) status.textContent = error.message;
        }
      });
      fieldset.addEventListener('change', () => {
        dirty = true;
        status.textContent = 'Save platform choices to use the updated selection.';
      });
      async function connectFacebook(token) {
        if (!await authorizeFacebook(api,()=>valid(token),cancel=>{cancelLogin=cancel;})) return;
        const settings = await api('multistream-settings');
        if (!valid(token)) return;
        showSettings(settings);
        status.textContent = 'Facebook Page authorized.';
      }
      box.addEventListener('click', async event => {
        const button = event.target.closest('button[data-action]');
        const token = generation;
        if (!button || !valid(token) || busy || fieldset.disabled) return;
        const {action, platform} = button.dataset;
        if (action === 'youtube-settings') {
          window.RockYouTubeBroadcast?.focusControls?.(mode);
          return;
        }
        if (dirty && (action === 'start' || action === 'stop-selected')) {
          status.textContent = 'Save platform choices first.';
          return;
        }
        status.textContent = '';
        fieldset.disabled = true;
        busy = true;
        try {
          if (action === 'connect-facebook') {
            await connectFacebook(token);
          } else if (action === 'save') {
            const result = await api('multistream-save', {platforms: inputs.filter(input => input.checked).map(input => input.name)});
            if (valid(token)) {
              showSettings(result);
              status.textContent = 'Platform choices saved for this mode.';
            }
          } else {
            const id = await readSession();
            if (!valid(token)) return;
            if (!id) throw Error('Start the website broadcast first.');
            if (action !== 'status') {
              const youtube = action === 'start' && (!platform || platform === 'youtube') &&
                inputs.some(input=>input.name==='youtube'&&input.checked) ? youtubeConsent() : undefined;
              if (youtube && !window.confirm('Start '+youtube.privacy+' streaming on your connected YouTube channel?')) return;
              const result = await api('multistream-'+(action === 'stop-selected' ? 'stop' : action),
                {id, platform, selectedOnly: action === 'stop-selected', youtube});
              if (valid(token)) {
                const skipped = (result.skipped || []).map(key => names[key]);
                status.textContent = result.websiteOnly ? 'Website-only output.' :
                  action === 'start' ? 'Platform start requested. ' + (skipped.length
                    ? 'Awaiting platform setup: ' + skipped.join(', ') + '.'
                    : 'Check the relay status for each platform.') : 'Platform stop requested.';
              }
            }
            if (!valid(token)) return;
            busy = false;
            await refresh(token, id);
          }
        } catch (error) {
          if (valid(token)) status.textContent = error.message;
        } finally {
          if (valid(token)) {
            busy = false;
            fieldset.disabled = false;
          }
        }
      });
      return () => { box.open = false; reset(); };
    }
  };
}());
