import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.95.0";
import { handleAccountRequest } from "./request-core.mjs";
const origin="https://rockesprortsofficial-dot.github.io";
const cors={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"authorization,apikey,content-type","Access-Control-Allow-Methods":"POST,OPTIONS","Content-Type":"application/json","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="POST")return reply({error:"POST only"},405);
 if(Deno.env.get("ROCK_ACCOUNT_PRIVACY_REQUESTS_ENABLED")!=="true")return reply({error:"Account deletion request processing not yet enabled"},503);
 try{
  const raw=await req.text();if(raw.length>1024)return reply({error:"Request too large"},413);
  const body=JSON.parse(raw);const token=req.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if(!token)return reply({error:"Sign in first"},401);
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await db.auth.getUser(token);if(error||!data.user)return reply({error:"Sign in again"},401);
  const admin={
   updateUser:async(id:string,metadata:Record<string,unknown>)=>{const {error}=await db.auth.admin.updateUserById(id,{app_metadata:metadata});if(error)throw Error("Unable to save request");},
   listUsers:async(page:number,perPage:number)=>{const {data,error}=await db.auth.admin.listUsers({page,perPage});if(error)throw Error("Unable to load queue");return data.users;}
  };
  const result=await handleAccountRequest(body,data.user,admin);const {status,...payload}=result;return reply(payload,status);
 }catch{return reply({error:"Request unavailable; try again later"},500);}
});
