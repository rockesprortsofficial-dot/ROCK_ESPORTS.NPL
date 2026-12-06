type Config = { app: string; secret: string; redirect: string; page: string };
const version = 'v27.0';
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decode = (value: string) => Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')), character=>character.charCodeAt(0));
const bytes = (value: string) => new TextEncoder().encode(value);

export function facebookLoginConfig(env: (name: string)=>string|undefined): Config | null {
  const app=env('ROCK_FACEBOOK_APP_ID')||'', secret=env('ROCK_FACEBOOK_APP_SECRET')||'';
  const redirect=env('ROCK_FACEBOOK_REDIRECT_URL')||'', page=env('ROCK_FACEBOOK_PAGE_ID')||'';
  try {
    const url=new URL(redirect);
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||!url.pathname.endsWith('/facebook-connect-callback.html')) return null;
  } catch { return null; }
  return /^\d+$/.test(app)&&/^\d+$/.test(page)&&secret ? {app,secret,redirect,page} : null;
}

async function stateKey(config: Config) {
  return crypto.subtle.importKey('raw',bytes(config.secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}

export async function facebookAuthorization(config: Config, ownerId: string, mode: string) {
  const payload=encode(bytes(JSON.stringify({ownerId,mode,page:config.page,until:Date.now()+300000,nonce:crypto.randomUUID()})));
  const signature=encode(new Uint8Array(await crypto.subtle.sign('HMAC',await stateKey(config),bytes('facebook-login:'+payload))));
  const url=new URL('https://www.facebook.com/'+version+'/dialog/oauth');
  url.search=new URLSearchParams({client_id:config.app,redirect_uri:config.redirect,response_type:'code',
    scope:'pages_show_list,pages_read_engagement,pages_manage_posts,publish_video',state:payload+'.'+signature}).toString();
  return {url:url.href,state:payload+'.'+signature};
}

export async function facebookPageToken(config: Config, ownerId: string, mode: string, state: string, code: string, request: typeof fetch) {
  const [payload,signature,...extra]=state.split('.');
  if(!payload||!signature||extra.length||!code||state.length>2000||code.length>3000)throw Error('Invalid login response');
  if(!await crypto.subtle.verify('HMAC',await stateKey(config),decode(signature),bytes('facebook-login:'+payload)))throw Error('Invalid login state');
  const claims=JSON.parse(new TextDecoder().decode(decode(payload)));
  if(claims.ownerId!==ownerId||claims.mode!==mode||claims.page!==config.page||claims.until<Date.now())throw Error('Expired or mismatched login state');
  const graph='https://graph.facebook.com/'+version+'/';
  const tokenUrl=new URL(graph+'oauth/access_token');
  tokenUrl.search=new URLSearchParams({client_id:config.app,client_secret:config.secret,redirect_uri:config.redirect,code}).toString();
  const options={redirect:'error' as const,signal:AbortSignal.timeout(8000)};
  const result=await request(tokenUrl,options);
  const token=await result.json();
  if(!result.ok||typeof token.access_token!=='string')throw Error('Facebook refused the authorization code');
  const pageUrl=new URL(graph+config.page);
  pageUrl.searchParams.set('fields','id,access_token');
  const response=await request(pageUrl,{...options,headers:{Authorization:'Bearer '+token.access_token}});
  const page=await response.json();
  if(!response.ok||page.id!==config.page||typeof page.access_token!=='string')throw Error('Sign in with an account that manages the configured Facebook Page');
  return page.access_token as string;
}

async function encryptionKey(config: Config, ownerId: string) {
  const key=await crypto.subtle.digest('SHA-256',bytes('rock-facebook-token:'+ownerId+':'+config.app+':'+config.page+':'+config.secret));
  return crypto.subtle.importKey('raw',key,'AES-GCM',false,['encrypt','decrypt']);
}

export async function sealFacebookToken(config: Config, ownerId: string, token: string) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await encryptionKey(config,ownerId),bytes(token)));
  return encode(iv)+'.'+encode(ciphertext);
}

export async function openFacebookToken(config: Config, ownerId: string, sealed: string) {
  const [iv,data]=sealed.split('.');
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv)},await encryptionKey(config,ownerId),decode(data)));
}
