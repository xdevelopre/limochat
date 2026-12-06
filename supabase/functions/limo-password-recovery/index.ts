import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://xdevelopre.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const randomText = (n: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(n)), b => alphabet[b % alphabet.length]).join("");
const hex = (b: ArrayBuffer) =>
  Array.from(new Uint8Array(b), v => v.toString(16).padStart(2, "0")).join("");
const hash = async (s: string, c: string) =>
  hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s + ":" + c)));

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL") || "";
    const secretMap = Deno.env.get("SUPABASE_SECRET_KEYS");
    const serviceKey = secretMap ? JSON.parse(secretMap).default : Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const publicKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    if (!url || !serviceKey || !publicKey) throw new Error("Missing Supabase server configuration");

    const adminDb = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const body = await req.json().catch(() => ({}));

    if (body.action === "issue") {
      const auth = req.headers.get("Authorization") || "";
      const bearer = auth.replace(/^Bearer\s+/i, "");
      if (!bearer || bearer === auth) return json({ success: false, error: "نشست مدیر معتبر نیست." }, 401);

      const { data: authData, error: authError } = await adminDb.auth.getUser(bearer);
      if (authError || !authData.user) return json({ success: false, error: "نشست مدیر معتبر نیست." }, 401);
      const actor = authData.user;

      const { data: admin, error: adminError } = await adminDb
        .from("limo_admins").select("user_id").eq("user_id", actor.id).maybeSingle();
      if (adminError) throw adminError;
      if (!admin) return json({ success: false, error: "دسترسی مدیر تأیید نشد." }, 403);

      const target = String(body.target_user_id || "");
      const method = String(body.verification_method || "").trim().slice(0, 180);
      if (!/^[0-9a-f-]{36}$/i.test(target) || body.identity_verified !== true || method.length < 4) {
        return json({ success: false, error: "احراز هویت صاحب حساب و روش آن الزامی است." }, 400);
      }

      const { data: profile, error: profileError } = await adminDb
        .from("profiles").select("id,username").eq("id", target).maybeSingle();
      if (profileError) throw profileError;
      if (!profile?.username) return json({ success: false, error: "حساب پیدا نشد." }, 404);

      const { data: targetAuth, error: targetAuthError } = await adminDb.auth.admin.getUserById(target);
      if (targetAuthError || !targetAuth.user?.email) {
        return json({ success: false, error: "شناسه ورود داخلی این حساب پیدا نشد." }, 400);
      }
      const expectedEmail = String(profile.username).trim().toLowerCase() + "@limochat.app";
      if (targetAuth.user.email.toLowerCase() !== expectedEmail) {
        return json({ success: false, error: "این حساب از الگوی ورود داخلی لیموچت استفاده نمی‌کند." }, 400);
      }

      const since = new Date(Date.now() - 60000).toISOString();
      const { data: recent, error: recentError } = await adminDb
        .from("limo_password_recovery_codes").select("id")
        .eq("created_by", actor.id).gte("created_at", since).limit(5);
      if (recentError) throw recentError;
      if ((recent || []).length >= 5) {
        return json({ success: false, error: "محدودیت صدور کد؛ یک دقیقه دیگر تلاش کنید." }, 429);
      }

      // Generate a genuine Supabase magic-link token without sending an email.
      // The app uses synthetic @limochat.app identities, not real mailboxes.
      const { data: linkData, error: linkError } = await adminDb.auth.admin.generateLink({
        type: "magiclink",
        email: targetAuth.user.email,
      });
      if (linkError) throw linkError;
      const tokenHash = linkData?.properties?.hashed_token;
      if (!tokenHash) throw new Error("Supabase did not return a magic-link token");

      const code = randomText(12);
      const salt = randomText(20);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 600000).toISOString();

      const { error: revokeError } = await adminDb.from("limo_password_recovery_codes")
        .update({ revoked_at: now.toISOString(), auth_token_hash: null })
        .eq("user_id", target).is("used_at", null).is("revoked_at", null);
      if (revokeError) throw revokeError;

      const { error: insertError } = await adminDb.from("limo_password_recovery_codes").insert({
        user_id: target,
        created_by: actor.id,
        code_hash: await hash(salt, code),
        code_salt: salt,
        auth_token_hash: tokenHash,
        expires_at: expiresAt,
      });
      if (insertError) throw insertError;

      const { error: auditError } = await adminDb.from("limo_password_recovery_audit").insert({
        actor_user_id: actor.id,
        target_user_id: target,
        action: "issued",
        details: { method: "one_time_login", verification_method: method, expires_at: expiresAt },
      });
      if (auditError) throw auditError;

      return json({ success: true, code, expires_at: expiresAt, username: profile.username });
    }

    if (body.action === "redeem") {
      const username = String(body.username || "").trim().replace(/^@/, "").toLowerCase();
      const code = String(body.code || "").trim().toUpperCase().replace(/\s+/g, "");
      if (!/^[a-z0-9_.]{3,24}$/.test(username) || !/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/.test(code)) {
        return json({ success: false, error: "آیدی یا کد معتبر نیست." }, 400);
      }

      const { data: profile, error: profileError } = await adminDb
        .from("profiles").select("id,username").eq("username", username).maybeSingle();
      if (profileError) throw profileError;
      if (!profile) return json({ success: false, error: "کد یا آیدی معتبر نیست." }, 400);

      const { data: rows, error: codeError } = await adminDb.from("limo_password_recovery_codes")
        .select("id,code_hash,code_salt,auth_token_hash,expires_at,attempts,created_by")
        .eq("user_id", profile.id).is("used_at", null).is("revoked_at", null)
        .order("created_at", { ascending: false }).limit(1);
      if (codeError) throw codeError;
      const row = rows?.[0];
      if (!row || !row.auth_token_hash || Date.parse(row.expires_at) <= Date.now() || Number(row.attempts) >= 5) {
        return json({ success: false, error: "کد یا آیدی معتبر نیست یا مهلت کد پایان یافته است." }, 400);
      }

      if (await hash(row.code_salt, code) !== row.code_hash) {
        await adminDb.from("limo_password_recovery_codes")
          .update({ attempts: Number(row.attempts) + 1 }).eq("id", row.id).is("used_at", null);
        await adminDb.from("limo_password_recovery_audit").insert({
          target_user_id: profile.id, action: "failed", details: { reason: "wrong_code" },
        });
        return json({ success: false, error: "کد یا آیدی معتبر نیست." }, 400);
      }

      const at = new Date().toISOString();
      // Atomic consume: only one request can claim the token, and the stored
      // magic-link hash is erased before it is exchanged for a Supabase session.
      const { data: consumed, error: consumeError } = await adminDb.from("limo_password_recovery_codes")
        .update({ used_at: at, auth_token_hash: null })
        .eq("id", row.id).is("used_at", null).is("revoked_at", null)
        .not("auth_token_hash", "is", null).gt("expires_at", at).lt("attempts", 5)
        .select("id").maybeSingle();
      if (consumeError) throw consumeError;
      if (!consumed) return json({ success: false, error: "کد قبلاً استفاده شده یا منقضی شده است." }, 400);

      const loginDb = createClient(url, publicKey, { auth: { autoRefreshToken: false, persistSession: false } });
      const { data: loginData, error: loginError } = await loginDb.auth.verifyOtp({
        token_hash: row.auth_token_hash,
        type: "magiclink",
      });
      if (loginError || !loginData.session) {
        await adminDb.from("limo_password_recovery_audit").insert({
          actor_user_id: row.created_by, target_user_id: profile.id,
          action: "failed", details: { reason: "magic_link_exchange_failed" },
        });
        return json({ success: false, error: "نشست ورود ایجاد نشد؛ از پشتیبانی کد تازه دریافت کنید." }, 400);
      }

      await adminDb.from("limo_password_recovery_audit").insert({
        actor_user_id: row.created_by,
        target_user_id: profile.id,
        action: "redeemed",
        details: { method: "one_time_login", password_changed: false },
      });

      const session = loginData.session;
      return json({
        success: true,
        session: {
          access_token: session.access_token,
          refresh_token: session.refresh_token,
          expires_at: session.expires_at,
          token_type: session.token_type,
        },
      });
    }

    return json({ success: false, error: "درخواست نامعتبر است." }, 400);
  } catch (error) {
    console.error("limo-password-recovery", error);
    return json({ success: false, error: "ورود یک‌باره انجام نشد؛ تنظیمات احراز هویت را بررسی کنید." }, 500);
  }
});
