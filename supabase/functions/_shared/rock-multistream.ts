import {startYouTubeAccount, youtubeConsent} from './rock-youtube-account.ts';
import {facebookAuthorization, facebookLoginConfig, facebookPageToken, openFacebookToken, sealFacebookToken} from './rock-facebook-login.ts';

export function multistreamEnabled(env: (name: string) => string | undefined) {
  return env('ROCK_MULTISTREAM_ENABLED') === 'true' && !!env('ROCK_BROADCAST_LIVEKIT_URL');
}

export const multistreamActions = ['multistream-settings', 'multistream-save', 'multistream-status',
  'multistream-start', 'multistream-stop', 'multistream-facebook-login', 'multistream-facebook-complete', 'multistream-facebook-status'];

const platforms = ['tiktok', 'facebook', 'youtube'] as const;
type Platform = typeof platforms[number];
type Job = {egressId: string; status: number; streamResults?: {url: string; status: number}[]};
const ongoing = (job: Job) => job.status < 3;
const state = (status: number) => ['starting', 'sending', 'stopping', 'finished', 'failed', 'aborted', 'limit reached'][status] || 'unknown';

export function destinationPlatform(value: string): Platform | undefined {
  let host: string;
  try { host = new URL(value).hostname.toLowerCase(); } catch { return undefined; }
  if (/^(?:[a-z0-9-]+\.)?(?:rtmp|rtmps)\.youtube\.com$/.test(host)) return 'youtube';
  if (host === 'live-api-s.facebook.com') return 'facebook';
  if (['tiktok.com', 'tiktokcdn.com', 'tiktokv.com'].some(base => host === base || host.endsWith('.'+base))) return 'tiktok';
}

export function configuredDestination(value: string, platform: Platform) {
  if (destinationPlatform(value) !== platform) return '';
  const url = new URL(value);
  if (!['rtmp:', 'rtmps:'].includes(url.protocol) || (platform === 'facebook' && url.protocol !== 'rtmps:') ||
      url.username || url.password || url.hash || (url.port && !['443', '1935'].includes(url.port)) ||
      !/^\/[^/]+\/.+/.test(url.pathname)) return '';
  return value;
}

export async function withMultistreamLease(db: any, id: string, action: () => Promise<Response>, reply: (value: unknown, status?: number) => Response) {
  const token = crypto.randomUUID();
  const now = Date.now();
  const lease = {session_id: id, token, expires_at: new Date(now + 180000).toISOString()};
  const table = () => db.from('rock_multistream_leases');
  const inserted = await table().insert(lease);
  if (inserted.error) {
    if (inserted.error.code !== '23505') return reply({error: 'Relay control is unavailable.'}, 503);
    const takeover = await table().update(lease).eq('session_id', id).lt('expires_at', new Date(now).toISOString()).select('session_id').maybeSingle();
    if (takeover.error || !takeover.data) return reply({error: 'Another relay command is in progress. Retry shortly.'}, 409);
  }
  try { return await action(); }
  finally { await table().delete().eq('session_id', id).eq('token', token); }
}

type FacebookPage = {id: string; token: string};

async function facebookGraph(path: string, token: string, body: unknown, request: typeof fetch) {
  const response = await request('https://graph.facebook.com/v27.0/' + path, {
    method: 'POST', headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
    body: JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(8000)
  });
  const data = await response.json();
  if (!response.ok || data.error) throw Error('Facebook LIVE permission or connection failed.');
  return data;
}

async function startFacebookPage(page: FacebookPage, mode: string, start: (url: string) => Promise<unknown>, request: typeof fetch) {
  const titles: Record<string, string> = {tournament: 'Tournament', gameplay: 'Gameplay', watchparty: 'Member Watch Party'};
  const title = titles[mode] || 'LIVE';
  const video = await facebookGraph(page.id + '/live_videos', page.token, {
    status: 'LIVE_NOW', title: 'ROCK ESPORTS · ' + title, stop_on_delete_stream: true
  }, request);
  const videoId = typeof video.id === 'string' && /^\d+$/.test(video.id) ? video.id : '';
  try {
    const destination = configuredDestination(typeof video.secure_stream_url === 'string' ? video.secure_stream_url : '', 'facebook');
    if (!videoId || !destination) throw Error('Facebook did not return a valid secure ingest.');
    await start(destination);
  } catch (error) {
    if (videoId) await facebookGraph(videoId, page.token, {end_live_video: true}, request).catch(() => {});
    throw error;
  }
}

type RelayOptions = {
  db: any; ownerId: string; mode: string; action: string; body: any; id?: string;
  ready?: () => Promise<boolean>;
  list?: () => Promise<Job[]>;
  start?: (url: string) => Promise<unknown>;
  stop?: (id: string) => Promise<unknown>;
  legacyId?: () => Promise<string | null>;
  quality?: () => Promise<{width: number; height: number} | null>;
  env: (name: string) => string | undefined;
  reply: (value: unknown, status?: number) => Response;
  request?: typeof fetch;
};

export async function multistream(options: RelayOptions) {
  const {db, ownerId, mode, action, body, id, ready, list, start, stop, env, reply, legacyId, quality, request = fetch} = options;
  const login = facebookLoginConfig(env);
  const facebookTokens = () => db.from('rock_multistream_facebook');
  if (action === 'multistream-facebook-login' || action === 'multistream-facebook-complete') {
    if (!login) return reply({error:'Facebook Login is awaiting Meta app configuration.'}, 503);
    try {
      if (action === 'multistream-facebook-login') return reply(await facebookAuthorization(login,ownerId,mode));
      if (typeof body.state !== 'string' || typeof body.code !== 'string') return reply({error:'Invalid Facebook authorization.'},400);
      const pageToken = await facebookPageToken(login,ownerId,mode,body.state,body.code,request);
      const result = await facebookTokens().upsert({owner_id:ownerId,sealed_token:await sealFacebookToken(login,ownerId,pageToken)});
      if (result.error) throw Error('Could not save connection');
      return reply({connected:true});
    } catch { return reply({error:'Facebook authorization failed. Verify the Page permission and reconnect.'},409); }
  }
  const preferences = () => db.from('rock_multistream_preferences');
  const destinations = Object.fromEntries(platforms.map(p => [p, configuredDestination(
    env('ROCK_' + mode.toUpperCase() + '_' + p.toUpperCase() + '_RTMP_URL') ||
    env('BROADCAST_' + p.toUpperCase() + '_RTMP_URL') || '', p)])) as Record<Platform, string>;
  const pageId = env('ROCK_FACEBOOK_PAGE_ID') || '';
  let pageToken = env('ROCK_FACEBOOK_PAGE_ACCESS_TOKEN') || '';
  let facebookConnected = false;
  if(login){
    try{
      const saved = await facebookTokens().select('sealed_token').eq('owner_id',ownerId).maybeSingle();
      if(saved.data?.sealed_token){pageToken=await openFacebookToken(login,ownerId,saved.data.sealed_token);facebookConnected=true;}
    }catch { /* Reconnect after an app secret rotation. */ }
  }
  if (action === 'multistream-facebook-status') {
    return reply({facebookLoginReady:!!login, facebookConnected});
  }
  if (!multistreamEnabled(env)) return reply({error:'ROCK relay is awaiting server activation.'},503);
  const facebookPage = /^\d+$/.test(pageId) && pageToken ? {id: pageId, token: pageToken} : null;
  const youtube = action === 'multistream-start' ? youtubeConsent(body.youtube) : null;
  const available = (p: Platform) => !!destinations[p] || (p === 'facebook' && !!facebookPage) || (p === 'youtube' && !!youtube);
  const configured = Object.fromEntries(platforms.map(p => [p, available(p)]));
  try {
    if (action === 'multistream-save') {
      const selected = body.platforms;
      if (!Array.isArray(selected) || selected.some(p => !platforms.includes(p))) return reply({error: 'Invalid platforms.'}, 400);
      const result = await preferences().upsert({owner_id: ownerId, mode, platforms: [...new Set(selected)]});
      if (result.error) throw Error();
    }
    const saved = await preferences().select('platforms').eq('owner_id', ownerId).eq('mode', mode).maybeSingle();
    if (saved.error) throw Error();
    const selected: Platform[] = saved.data?.platforms || [];
    if (action === 'multistream-settings' || action === 'multistream-save') return reply({selected, configured, facebookLoginReady:!!login, facebookConnected});
    if (!id || !ready || !list || !start || !stop) return reply({error: 'Start the website broadcast first.'}, 409);

    const jobsFor = async (legacy: string | null) => (await list()).filter(job => job.egressId !== legacy);
    const platformFor = (job: Job) => destinationPlatform(job.streamResults?.[0]?.url || '');
    if (action === 'multistream-status') {
      const jobs = await jobsFor(await legacyId?.() || null);
      return reply({quality: await quality?.().catch(() => null), outputs: platforms.map(platform => {
        const matches = jobs.filter(job => platformFor(job) === platform);
        const job = matches.find(ongoing) || matches.at(-1);
        const result = job?.streamResults?.[0];
        return {platform, state: !job ? 'idle' : job.status === 1 ? (result?.status === 0 ? 'sending to ingest' : result?.status === 2 ? 'failed' : 'connecting') : state(job.status)};
      })});
    }

    if (body.platform !== undefined && !platforms.includes(body.platform)) return reply({error: 'Invalid platform.'}, 400);
    return await withMultistreamLease(db, id, async () => {
      const legacy = await legacyId?.() || null;
      const jobs = (await jobsFor(legacy)).filter(ongoing);
      const unknown = jobs.some(job => !platformFor(job));
      const stopJobs = async (matches: Job[]) => {
        const results = await Promise.allSettled(matches.map(job => stop(job.egressId)));
        return results.every(result => result.status === 'fulfilled');
      };
      if (action === 'multistream-stop') {
        if (unknown && (body.platform || body.selectedOnly)) return reply({error: 'An output is connecting. Refresh its status and retry.'}, 409);
        const matches = jobs.filter(job => {
          const platform = platformFor(job);
          if (body.platform) return platform === body.platform;
          return !body.selectedOnly || (platform && selected.includes(platform));
        });
        if (!await stopJobs(matches)) return reply({error: 'Could not confirm every output stopped. Retry Stop.'}, 502);
        return reply({stopped: true});
      }
      const targets: Platform[] = body.platform ? [body.platform] : selected;
      if (targets.some(p => !selected.includes(p))) return reply({error: 'Save this platform as enabled first.'}, 409);
      if (!await ready()) return reply({error: 'Start the website broadcast first.'}, 409);
      if (legacy) return reply({error: 'Stop the existing platform relay before starting these outputs.'}, 409);
      const configuredTargets = targets.filter(available);
      const skipped = targets.filter(p => !available(p));
      if (targets.length && !configuredTargets.length) {
        return reply({error: 'Configure an authorized RTMP destination for at least one selected platform.'}, 409);
      }
      if (unknown && targets.length) return reply({error: 'An output is connecting. Refresh its status and retry.'}, 409);
      if (!body.platform) {
        const unselected = jobs.filter(job => !targets.some(p => p === platformFor(job)));
        if (!await stopJobs(unselected)) return reply({error: 'Could not stop an unselected output. Retry Stop.'}, 502);
      }
      if (!targets.length) return reply({websiteOnly: true});
      const pending = configuredTargets.filter(p => !jobs.some(job => platformFor(job) === p));
      const results = await Promise.allSettled(pending.map(p =>
        p === 'facebook' && facebookPage ? startFacebookPage(facebookPage, mode, start, request) :
          p === 'youtube' && youtube ? startYouTubeAccount(youtube, start, url => configuredDestination(url,'youtube'), request) :
          start(destinations[p])));
      const failed = pending.filter((_, i) => results[i].status === 'rejected');
      if (failed.length) return reply({error: 'Could not start: ' + failed.join(', ') + '. Check relay capacity and platform permissions.'}, 502);
      return reply({requested: configuredTargets, skipped});
    }, reply);
  } catch {
    return reply({error: 'ROCK relay is temporarily unavailable.'}, 502);
  }
}
