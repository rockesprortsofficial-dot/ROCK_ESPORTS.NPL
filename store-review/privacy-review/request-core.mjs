export const MARKER = "rock_account_deletion_request_v1";
const OWNER="rockesprorts.official@gmail.com";
const isOwner = u => Boolean(u?.email_confirmed_at && u.email?.toLowerCase()===OWNER);
const validRequest = m => m && m.status==="pending" && typeof m.requested_at==="string";
export async function handleAccountRequest({action,confirm,page,targetId}, user, admin, now=()=>new Date().toISOString()){
 if(!user?.id||!user.email_confirmed_at) return {status:401,error:"Verified account required"};
 const meta=user.app_metadata||{};
 if(action==="status")return {status:200,request:validRequest(meta[MARKER])?meta[MARKER]:null};
 if(action==="request"){
  if(isOwner(user))return {status:403,error:"Owner account protected; contact support"};
  if(confirm!=="DELETE MY ACCOUNT")return {status:400,error:"Explicit confirmation required"};
  if(validRequest(meta[MARKER]))return {status:200,request:meta[MARKER]};
  const request={status:"pending",requested_at:now()};
  await admin.updateUser(user.id,{...meta,[MARKER]:request});
  return {status:200,request};
 }
 if(action==="cancel"){
  if(!validRequest(meta[MARKER]))return {status:200,request:null};
  await admin.updateUser(user.id,{...meta,[MARKER]:null});
  return {status:200,request:null};
 }
 if(action==="owner-inventory"){
  if(!isOwner(user))return {status:403,error:"Owner only"};
  if(typeof targetId!=="string"||!/^([a-f0-9]{8}-){1}[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(targetId))return {status:400,error:"Invalid account ID"};
  const target=await admin.getUser(targetId);
  if(!target||isOwner(target)||!validRequest(target.app_metadata?.[MARKER]))return {status:404,error:"No pending verified deletion request"};
  return {status:200,inventory:await admin.inventory(targetId),manual_review_required:true};
 }
 if(action==="owner-list"){
  if(!isOwner(user))return {status:403,error:"Owner only"};
  if(!Number.isInteger(page)||page<1||page>10000)return {status:400,error:"Invalid page"};
  const users=await admin.listUsers(page,50);
  return {status:200,requests:users.filter(u=>validRequest(u.app_metadata?.[MARKER])).map(u=>({id:u.id,email:u.email,request:u.app_metadata[MARKER]})),has_more:users.length===50};
 }
 return {status:400,error:"Unknown action"};
}
