// Limo Chat device session registry: user-owned registration with trusted edge IP capture.
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGIN = "https://xdevelopre.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{
  status,headers:{...corsHeaders,"Content-Type":"application/json; charset=utf-8"},
});

Deno.serve(async(req:Request)=>{
  const origin=req.headers.get("Origin");
  if(origin&&origin!==ALLOWED_ORIGIN)return json({error:"Origin not allowed"},403);
  if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
  if(req.method!=="POST")return json({error:"Method not allowed"},405);

  try{
    const authHeader=req.headers.get("Authorization")||"";
    if(!authHeader.startsWith("Bearer "))return json({error:"Unauthorized"},401);
    const url=Deno.env.get("SUPABASE_URL")||"";
    const secretMapRaw=Deno.env.get("SUPABASE_SECRET_KEYS");
    const secretMap=secretMapRaw?JSON.parse(secretMapRaw):null;
    const service=secretMap?.default||Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||Deno.env.get("SUPABASE_SECRET_KEY");
    if(!url||!service)return json({error:"Server configuration missing"},500);

    const admin=createClient(url,service,{auth:{autoRefreshToken:false,persistSession:false}});
    const userClient=createClient(url,service,{
      global:{headers:{Authorization:authHeader}},
      auth:{autoRefreshToken:false,persistSession:false},
    });
    const {data:{user},error:userError}=await userClient.auth.getUser();
    if(userError||!user)return json({error:"Unauthorized"},401);

    const body=await req.json().catch(()=>({}));
    if(body.action!=="register")return json({error:"Unsupported action"},400);
    const sessionId=String(body.session_id||"");
    const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if(!uuid.test(sessionId))return json({error:"Invalid session id"},400);

    const deviceLabel=String(body.device_label||"دستگاه ناشناس").trim().slice(0,120)||"دستگاه ناشناس";
    const userAgent=String(body.user_agent||req.headers.get("user-agent")||"").slice(0,500);
    const {error:registerError}=await userClient.rpc("limo_register_device_session",{
      p_session_id:sessionId,
      p_device_label:deviceLabel,
      p_user_agent:userAgent,
    });
    if(registerError)return json({error:registerError.message},403);

    // Supabase's hosted API gateway is behind Cloudflare. cf-connecting-ip is
    // the trusted source address; do not trust a client-supplied X-Forwarded-For.
    const ip=(req.headers.get("cf-connecting-ip")||"").trim();
    let ipRecorded=false;
    if(ip){
      const {error:ipError}=await admin.from("limo_device_sessions")
        .update({ip_address:ip})
        .eq("id",sessionId).eq("user_id",user.id).is("revoked_at",null);
      if(ipError)throw ipError;
      ipRecorded=true;
    }
    return json({ok:true,ip_recorded:ipRecorded});
  }catch(error){
    console.error("limo-session-manager:",error);
    return json({error:error instanceof Error?error.message:"Internal error"},500);
  }
});
