import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"https://xdevelopre.github.io","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Content-Type":"application/json; charset=utf-8"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:cors});
const alphabet="23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const randomText=(n:number)=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>alphabet[b%alphabet.length]).join("");
const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,"0")).join("");
const hash=async(s:string,c:string)=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s+":"+c)));
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({success:false,error:"Method not allowed"},405);
 try{
  const url=Deno.env.get("SUPABASE_URL")||"";
  const map=Deno.env.get("SUPABASE_SECRET_KEYS");
  const key=map?JSON.parse(map).default:Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key)throw new Error("Missing server secret");
  const db=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
  const body=await req.json().catch(()=>({}));
  if(body.action==="issue"){
   const auth=req.headers.get("Authorization")||"",token=auth.replace(/^Bearer\s+/i,"");
   if(!token||token===auth)return json({success:false,error:"نشست مدیر معتبر نیست."},401);
   const {data:{user:actor},error:authErr}=await db.auth.getUser(token);
   if(authErr||!actor)return json({success:false,error:"نشست مدیر معتبر نیست."},401);
   const {data:admin,error:adminErr}=await db.from("limo_admins").select("user_id").eq("user_id",actor.id).maybeSingle();
   if(adminErr)throw adminErr;if(!admin)return json({success:false,error:"دسترسی مدیر تأیید نشد."},403);
   const target=String(body.target_user_id||""),method=String(body.verification_method||"").trim().slice(0,180);
   if(!/^[0-9a-f-]{36}$/i.test(target)||body.identity_verified!==true||method.length<4)return json({success:false,error:"احراز هویت صاحب حساب و روش آن الزامی است."},400);
   const {data:profile,error:pe}=await db.from("profiles").select("id,username").eq("id",target).maybeSingle();
   if(pe)throw pe;if(!profile)return json({success:false,error:"حساب پیدا نشد."},404);
   const since=new Date(Date.now()-60000).toISOString();
   const {data:recent,error:re}=await db.from("limo_password_recovery_codes").select("id").eq("created_by",actor.id).gte("created_at",since).limit(5);
   if(re)throw re;if((recent||[]).length>=5)return json({success:false,error:"محدودیت صدور کد؛ یک دقیقه دیگر تلاش کنید."},429);
   const code=randomText(12),salt=randomText(20),now=new Date(),expires=new Date(now.getTime()+600000).toISOString();
   const {error:rev}=await db.from("limo_password_recovery_codes").update({revoked_at:now.toISOString()}).eq("user_id",target).is("used_at",null).is("revoked_at",null);
   if(rev)throw rev;
   const {error:ins}=await db.from("limo_password_recovery_codes").insert({user_id:target,created_by:actor.id,code_hash:await hash(salt,code),code_salt:salt,expires_at:expires});
   if(ins)throw ins;
   const {error:aud}=await db.from("limo_password_recovery_audit").insert({actor_user_id:actor.id,target_user_id:target,action:"issued",details:{verification_method:method,expires_at:expires}});
   if(aud)throw aud;
   return json({success:true,code,expires_at:expires,username:profile.username});
  }
  if(body.action==="redeem"){
   const username=String(body.username||"").trim().replace(/^@/,"").toLowerCase(),code=String(body.code||"").trim().toUpperCase().replace(/\s+/g,""),password=String(body.new_password||"");
   if(!/^[a-z0-9_.]{3,24}$/.test(username)||! /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/.test(code)||password.length<8||password.length>128)return json({success:false,error:"آیدی، کد یا رمز جدید معتبر نیست."},400);
   const {data:profile,error:pe}=await db.from("profiles").select("id,username").eq("username",username).maybeSingle();
   if(pe)throw pe;if(!profile)return json({success:false,error:"کد یا آیدی معتبر نیست."},400);
   const {data:rows,error:ce}=await db.from("limo_password_recovery_codes").select("id,code_hash,code_salt,expires_at,attempts,created_by").eq("user_id",profile.id).is("used_at",null).is("revoked_at",null).order("created_at",{ascending:false}).limit(1);
   if(ce)throw ce;const row=rows?.[0];
   if(!row||Date.parse(row.expires_at)<=Date.now()||Number(row.attempts)>=5)return json({success:false,error:"کد یا آیدی معتبر نیست یا مهلت کد پایان یافته است."},400);
   if(await hash(row.code_salt,code)!==row.code_hash){
    await db.from("limo_password_recovery_codes").update({attempts:Number(row.attempts)+1}).eq("id",row.id).is("used_at",null);
    await db.from("limo_password_recovery_audit").insert({target_user_id:profile.id,action:"failed",details:{reason:"wrong_code"}});
    return json({success:false,error:"کد یا آیدی معتبر نیست."},400);
   }
   const at=new Date().toISOString();
   const {data:used,error:ue}=await db.from("limo_password_recovery_codes").update({used_at:at}).eq("id",row.id).is("used_at",null).is("revoked_at",null).gt("expires_at",at).lt("attempts",5).select("id").maybeSingle();
   if(ue)throw ue;if(!used)return json({success:false,error:"کد قبلاً استفاده شده یا منقضی شده است."},400);
   const {error:passwordError}=await db.auth.admin.updateUserById(profile.id,{password});
   if(passwordError)throw passwordError;
   await db.from("limo_password_recovery_audit").insert({actor_user_id:row.created_by,target_user_id:profile.id,action:"redeemed",details:{method:"support_code",password_changed:true}});
   return json({success:true,message:"رمز با موفقیت تغییر کرد."});
  }
  return json({success:false,error:"درخواست نامعتبر است."},400);
 }catch(e){console.error("limo-password-recovery",e);return json({success:false,error:"عملیات بازیابی رمز انجام نشد."},500);}
});