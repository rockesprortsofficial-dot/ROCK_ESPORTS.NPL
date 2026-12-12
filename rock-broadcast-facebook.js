(function () {
  'use strict';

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
    panel.innerHTML='<legend>Facebook Live · Owner</legend><button type="button" disabled>Connect Facebook</button> <button type="button" disabled title="Facebook LIVE relay is not yet enabled">Start Facebook LIVE</button><p class="lb-note">Sign in with a Facebook account that manages the configured ROCK Page. LIVE permission and relay activation are separate.</p><p role="status">Checking Facebook setup…</p>';
    anchor.after(panel);
    const button=panel.querySelector('button'),status=panel.querySelector('[role="status"]');
    const isCurrent=()=>panel.isConnected&&active();
    let cancel;
    const load=async()=>{
      if(!isCurrent())return;
      button.disabled=true;
      try{
        const details=await api('multistream-facebook-status');
        if(!isCurrent())return;
        button.disabled=!details.facebookLoginReady;
        status.textContent=details.facebookConnected?'Facebook Page authorized · LIVE relay not yet enabled.':
          details.facebookLoginReady?'Sign in to the configured Page you manage.':'Facebook Login is awaiting Meta app configuration.';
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

  window.RockFacebookBroadcast = {
    mount({anchor, mode, active}) {
      return mountFacebookAccount({anchor, active, api: async (action, body) => {
        const {data:{session}} = await sb.auth.getSession();
        if (!session) throw Error('Owner access required');
        const response = await fetch(SUPABASE_URL+'/functions/v1/rock-broadcast-facebook', {
          method:'POST', cache:'no-store', headers:{'Content-Type':'application/json',
            apikey:SUPABASE_KEY, Authorization:'Bearer '+session.access_token},
          body:JSON.stringify({...body, action, mode})
        });
        const data = await response.json();
        if (!response.ok) throw Error(data.error || 'Facebook connection unavailable');
        return data;
      }});
    }
  };
})();
