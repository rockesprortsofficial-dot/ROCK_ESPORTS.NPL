import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import {createClient} from 'npm:@supabase/supabase-js@2.95.0';
import {multistream} from '../_shared/rock-multistream.ts';

const modes = new Set(['tournament', 'gameplay', 'watchparty']);
const actions = new Set(['multistream-facebook-status', 'multistream-facebook-login', 'multistream-facebook-complete']);
const headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store','Content-Type':'application/json'};
const reply = (body:unknown,status=200) => new Response(JSON.stringify(body),{status,headers});
const env = (name:string) => Deno.env.get(name);

Deno.serve(async request => {
  if (request.method==='OPTIONS') return new Response(null,{status:204,headers});
  if (request.method!=='POST') return reply({error:'POST only'},405);
  try {
    const token=request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) return reply({error:'Owner access required'},403);
    const text=await request.text();
    if (text.length>8192) return reply({error:'Request too large'},413);
    const body=JSON.parse(text);
    const {action,mode}=body??{};
    if (!actions.has(action)||!modes.has(mode)) return reply({error:'Invalid Facebook action or mode'},400);
    const url=env('SUPABASE_URL'), anon=env('SUPABASE_ANON_KEY'), service=env('SUPABASE_SERVICE_ROLE_KEY');
    if (!url||!anon||!service) return reply({error:'Facebook connection unavailable'},503);
    const scoped=createClient(url,anon,{auth:{persistSession:false},global:{headers:{Authorization:'Bearer '+token}}});
    const {data:user,error}=await scoped.auth.getUser(token);
    if (error||!user.user||(await scoped.rpc('rock_broadcast_is_owner')).data!==true) return reply({error:'Owner access required'},403);
    const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
    return await multistream({db,ownerId:user.user.id,mode,action,body,env,reply});
  } catch {
    return reply({error:'Facebook connection request failed'},500);
  }
});
