import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"https://xdevelopre.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json; charset=utf-8"};
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return Response.json({success:false,error:"Method not allowed"},{status:405,headers:cors});
 try{
  const authorization=req.headers.get("Authorization")||"",token=authorization.replace(/^Bearer\s+/i,"");
  if(!token||token===authorization)return Response.json({success:false,error:"نشست معتبر پیدا نشد."},{status:401,headers:cors});
  const url=Deno.env.get("SUPABASE_URL")||"",secretMap=Deno.env.get("SUPABASE_SECRET_KEYS");
  const secret=secretMap?JSON.parse(secretMap).default:Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!secret)throw new Error("Supabase server secret is not configured.");
  const admin=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:authData,error:authError}=await admin.auth.getUser(token);
  if(authError||!authData.user)return Response.json({success:false,error:"نشست منقضی یا نامعتبر است."},{status:401,headers:cors});
  const userId=authData.user.id,body=await req.json().catch(()=>({}));
  const {data:profile,error:profileError}=await admin.from("profiles").select("username").eq("id",userId).maybeSingle();
  if(profileError)throw profileError;
  if(!profile||String(body.confirm_username||"").toLowerCase()!==String(profile.username||"").toLowerCase())return Response.json({success:false,error:"تأیید آیدی با حساب واردشده مطابقت ندارد."},{status:403,headers:cors});
  const paths=new Set();
  for(const table of ["messages","global_messages"]){
   const {data,error}=await admin.from(table).select("image_path,attachment_path").eq("sender_id",userId);
   if(error)throw new Error("خواندن فایل‌های حساب ناموفق بود: "+error.message);
   for(const row of data||[]){if(row.image_path)paths.add(row.image_path);if(row.attachment_path)paths.add(row.attachment_path);}
  }
  for(const [table,column] of [["reports","target_uid"],["limo_contacts","linked_user_id"],["limo_group_invites","created_by"],["limo_notifications","actor_id"],["limo_space_tasks","assigned_to"]]){
   const {error}=await admin.from(table).update({[column]:null}).eq(column,userId);
   if(error)throw new Error("پاک‌سازی وابستگی "+table+" ناموفق بود: "+error.message);
  }
  if(paths.size){const {error}=await admin.storage.from("chat-media").remove([...paths]);if(error)console.warn("Account media cleanup:",error.message);}
  const {error:deleteError}=await admin.auth.admin.deleteUser(userId);
  if(deleteError)throw deleteError;
  return Response.json({success:true},{status:200,headers:cors});
 }catch(error){console.error("limo-delete-account:",error);return Response.json({success:false,error:error?.message||"حذف حساب ناموفق بود."},{status:500,headers:cors});}
});