import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const ORIGIN = "https://xdevelopre.github.io";
const CORS = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
const encoder = new TextEncoder();
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: CORS });
const hex = (input: ArrayBuffer) =>
  Array.from(new Uint8Array(input), value => value.toString(16).padStart(2, "0")).join("");
const randomBytes = (size: number) => crypto.getRandomValues(new Uint8Array(size));
const randomHex = (size: number) => hex(randomBytes(size).buffer);
const CONNECT_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randomConnectCode = () =>
  Array.from(randomBytes(12), value => CONNECT_ALPHABET[value % CONNECT_ALPHABET.length]).join("");
const normalizeDigits = (value: string) =>
  String(value || "")
    .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/\D/g, "");
const normalizeE164 = (value: string) => {
  let text = String(value || "").trim()
    .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[\s().-]/g, "");
  if (text.startsWith("00")) text = "+" + text.slice(2);
  if (!/^\+[1-9]\d{7,14}$/.test(text)) return null;
  return text;
};
const safeUsername = (value: string) => {
  const username = String(value || "").trim().replace(/^@/, "").toLowerCase();
  return /^[a-z0-9_.]{3,24}$/.test(username) ? username : null;
};
const toDigits = (phone: string) => normalizeDigits(phone);
let cachedAdmin: ReturnType<typeof createClient> | null = null;
let cachedBotProfile: { username: string; webhookUrl: string } | null = null;

function getBotToken() {
  return (Deno.env.get("BALE_BOT_TOKEN") || "").trim();
}
function getAdmin() {
  if (cachedAdmin) return cachedAdmin;
  const url = Deno.env.get("SUPABASE_URL") || "";
  const secretMap = Deno.env.get("SUPABASE_SECRET_KEYS");
  let serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  if (!serviceKey && secretMap) {
    try { serviceKey = JSON.parse(secretMap).default || ""; } catch { serviceKey = ""; }
  }
  if (!url || !serviceKey) throw new Error("SUPABASE_SERVER_CONFIG_MISSING");
  cachedAdmin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return cachedAdmin;
}
async function keyedHash(label: string, value: string) {
  const token = getBotToken();
  if (!token) throw new Error("BALE_BOT_TOKEN_MISSING");
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(token), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(label + ":" + value)));
}
async function baleCall(method: string, payload: Record<string, unknown> = {}) {
  const token = getBotToken();
  if (!token) throw new Error("BALE_BOT_TOKEN_MISSING");
  const response = await fetch("https://tapi.bale.ai/bot" + token + "/" + method, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) {
    const error = new Error("BALE_API_ERROR");
    Object.assign(error, { status: response.status, baleCode: result?.error_code || null });
    throw error;
  }
  return result;
}
async function ensureBotAndWebhook() {
  const admin = getAdmin();
  const projectUrl = Deno.env.get("SUPABASE_URL") || "";
  const profile = await baleCall("getMe");
  const username = String(profile?.result?.username || "").replace(/^@/, "");
  if (!username) throw new Error("BALE_BOT_USERNAME_MISSING");

  const hookSecret = (await keyedHash("webhook-path", projectUrl)).slice(0, 40);
  const webhookUrl = projectUrl.replace(/\/$/, "") +
    "/functions/v1/limo-bale-phone-auth/webhook/" + hookSecret;
  const info = await baleCall("getWebhookInfo");
  const currentUrl = String(info?.result?.url || "");
  if (currentUrl && currentUrl !== webhookUrl) {
    throw new Error("BALE_WEBHOOK_CONFLICT");
  }
  if (!currentUrl) {
    await baleCall("setWebhook", { url: webhookUrl });
    const verify = await baleCall("getWebhookInfo");
    if (String(verify?.result?.url || "") !== webhookUrl) {
      throw new Error("BALE_WEBHOOK_SETUP_FAILED");
    }
  }
  cachedBotProfile = { username, webhookUrl };
  return cachedBotProfile;
}
async function sendBaleMessage(chatId: string | number, text: string, replyMarkup?: unknown) {
  const payload: Record<string, unknown> = { chat_id: chatId, text };
  if (replyMarkup) payload.reply_markup = replyMarkup;
  return baleCall("sendMessage", payload);
}
function statusExpiry(status: string) {
  return ["created", "awaiting_contact", "sending_code", "otp_sent"].includes(status);
}
async function handleWebhook(req: Request, url: URL) {
  const token = getBotToken();
  if (!token) return new Response("not configured", { status: 503 });
  const expected = (await keyedHash("webhook-path", Deno.env.get("SUPABASE_URL") || "")).slice(0, 40);
  const supplied = url.pathname.split("/webhook/")[1]?.split("/")[0] || "";
  if (!supplied || supplied !== expected) return new Response("not found", { status: 404 });

  const update = await req.json().catch(() => null);
  const message = update?.message;
  if (!message || message.chat?.type !== "private" || !message.chat?.id || !message.from?.id) {
    return new Response("ok", { status: 200 });
  }
  const admin = getAdmin();
  const chatId = String(message.chat.id);
  const senderId = String(message.from.id);
  const text = String(message.text || "").trim();

  const startPayload = text.replace(/^\/start(?:@\w+)?\s*/i, "").trim().toUpperCase();
  if (/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{12}$/.test(startPayload)) {
    const connectHash = await keyedHash("connect", startPayload);
    const { data: challenge, error } = await admin.from("limo_bale_phone_challenges")
      .select("id,status,expires_at")
      .eq("connect_code_hash", connectHash)
      .eq("status", "created")
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (error) throw error;
    if (!challenge) {
      await sendBaleMessage(chatId, "کد اتصال معتبر نیست یا مهلتش تمام شده است. از صفحه ثبت‌نام لیمو یک کد تازه بگیر.");
      return new Response("ok", { status: 200 });
    }
    const { error: updateError } = await admin.from("limo_bale_phone_challenges")
      .update({
        status: "awaiting_contact",
        chat_id: chatId,
        bale_user_id: senderId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", challenge.id)
      .eq("status", "created");
    if (updateError) throw updateError;
    await sendBaleMessage(
      chatId,
      "برای ادامه ثبت‌نام لیمو چت، فقط شماره‌ای را ارسال کن که در فرم ثبت‌نام وارد کرده‌ای. لطفاً دکمه زیر را بزن و شماره خودت را به‌صورت Contact به اشتراک بگذار.",
      {
        keyboard: [[{ text: "اشتراک‌گذاری شماره تلفن من", request_contact: true }]],
        resize_keyboard: true,
        one_time_keyboard: true,
      },
    );
    return new Response("ok", { status: 200 });
  }

  if (message.contact) {
    const contact = message.contact;
    const { data: pendingRows, error } = await admin.from("limo_bale_phone_challenges")
      .select("id,phone_e164,status,expires_at")
      .eq("chat_id", chatId)
      .eq("bale_user_id", senderId)
      .eq("status", "awaiting_contact")
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1);
    if (error) throw error;
    const pending = pendingRows?.[0];
    if (!pending) {
      await sendBaleMessage(chatId, "درخواست ثبت‌نام فعالی پیدا نشد. ابتدا از صفحه ثبت‌نام لیمو یک کد اتصال تازه بگیر.");
      return new Response("ok", { status: 200 });
    }

    const contactUserId = contact.user_id == null ? "" : String(contact.user_id);
    let sameAccount = false;
    try {
      const senderNumeric = BigInt(senderId);
      const contactNumeric = BigInt(contactUserId);
      // Bale's Message.from.id may be 52-bit, while Contact.user_id is documented as 32-bit.
      // For larger sender IDs, compare the documented 32-bit representation.
      sameAccount = !!contactUserId &&
        (senderNumeric === contactNumeric ||
          (senderNumeric > 0xffffffffn && (senderNumeric & 0xffffffffn) === contactNumeric));
    } catch { sameAccount = false; }
    const sharedPhone = normalizeE164(String(contact.phone_number || ""));
    if (!sameAccount || !sharedPhone || sharedPhone !== pending.phone_e164) {
      await sendBaleMessage(
        chatId,
        !sameAccount
          ? "شماره باید از دکمه «اشتراک‌گذاری شماره تلفن من» ارسال شود؛ ارسال مخاطب ذخیره‌شده یا شماره شخص دیگر پذیرفته نیست."
          : "شماره ارسال‌شده با شماره فرم ثبت‌نام مطابقت ندارد. شماره درست را در لیمو وارد کن و دوباره درخواست کد بده.",
        {
          keyboard: [[{ text: "اشتراک‌گذاری شماره تلفن من", request_contact: true }]],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      );
      return new Response("ok", { status: 200 });
    }

    let otpValue = 0;
    do { otpValue = crypto.getRandomValues(new Uint32Array(1))[0]; } while (otpValue >= 4294000000);
    const otp = String(otpValue % 1000000).padStart(6, "0");
    const otpHash = await keyedHash("otp:" + pending.id, otp);
    const otpExpires = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    const { data: sending, error: reserveError } = await admin.from("limo_bale_phone_challenges")
      .update({
        status: "sending_code",
        contact_verified_at: new Date().toISOString(),
        otp_hash: otpHash,
        otp_expires_at: otpExpires,
        attempts: 0,
        updated_at: new Date().toISOString(),
      })
      .eq("id", pending.id)
      .eq("status", "awaiting_contact")
      .select("id")
      .maybeSingle();
    if (reserveError) throw reserveError;
    if (!sending) return new Response("ok", { status: 200 });

    try {
      await sendBaleMessage(
        chatId,
        "کد تأیید ثبت‌نام Limo Chat:\n\n" + otp +
          "\n\nاین کد فقط ۵ دقیقه اعتبار دارد و حداکثر ۵ بار می‌توان آن را امتحان کرد. کد را در صفحه ثبت‌نام وارد کن و با کسی به اشتراک نگذار.",
        { remove_keyboard: true },
      );
      const { error: sentError } = await admin.from("limo_bale_phone_challenges")
        .update({ status: "otp_sent", updated_at: new Date().toISOString() })
        .eq("id", pending.id)
        .eq("status", "sending_code");
      if (sentError) throw sentError;
    } catch (sendError) {
      await admin.from("limo_bale_phone_challenges")
        .update({ status: "failed", otp_hash: null, updated_at: new Date().toISOString() })
        .eq("id", pending.id)
        .eq("status", "sending_code");
      throw sendError;
    }
    return new Response("ok", { status: 200 });
  }

  if (/^\/start(?:@\w+)?$/i.test(text) || !text) {
    await sendBaleMessage(chatId, "برای تأیید شماره ثبت‌نام Limo Chat، صفحه ثبت‌نام را باز کن، شماره را وارد کن و کد اتصال نمایش‌داده‌شده را همین‌جا بفرست.");
  } else {
    await sendBaleMessage(chatId, "پیام دریافت شد. برای تأیید ثبت‌نام، کد اتصال صفحه لیمو را بفرست یا دکمه اشتراک‌گذاری شماره را پس از اتصال لمس کن.");
  }
  return new Response("ok", { status: 200 });
}

async function startChallenge(body: Record<string, unknown>) {
  if (!getBotToken()) return json({ success: false, error: "ربات بله هنوز در Secrets سرور تنظیم نشده است." }, 503);
  const phone = normalizeE164(String(body.phone_e164 || ""));
  const username = safeUsername(String(body.username || ""));
  if (!phone) return json({ success: false, error: "شماره را با پیش‌شماره کشور و قالب بین‌المللی وارد کن؛ نمونه: ‎+98912xxxxxxx" }, 400);
  if (!username) return json({ success: false, error: "آیدی باید ۳ تا ۲۴ حرف انگلیسی، عدد، نقطه یا زیرخط باشد." }, 400);

  const admin = getAdmin();
  const now = new Date();
  const since = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const { data: recent, error: recentError } = await admin.from("limo_bale_phone_challenges")
    .select("id")
    .eq("phone_e164", phone)
    .gte("created_at", since)
    .limit(3);
  if (recentError) throw recentError;
  if ((recent || []).length >= 3) {
    return json({ success: false, error: "برای این شماره درخواست‌های زیادی ثبت شده است؛ یک ساعت دیگر دوباره تلاش کن." }, 429);
  }

  const { data: existingUsername, error: existingUsernameError } = await admin.from("profiles")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (existingUsernameError) throw existingUsernameError;
  if (existingUsername) return json({ success: false, error: "این آیدی قبلاً استفاده شده است." }, 409);

  const { data: existingPhone, error: existingPhoneError } = await admin.from("limo_verified_phone_numbers")
    .select("user_id")
    .eq("phone_e164", phone)
    .maybeSingle();
  if (existingPhoneError) throw existingPhoneError;
  if (existingPhone) return json({ success: false, error: "این شماره قبلاً به یک حساب لیمو متصل شده است." }, 409);

  let bot: { username: string; webhookUrl: string };
  try {
    bot = await ensureBotAndWebhook();
  } catch (error) {
    const reason = String((error as Error)?.message || error);
    if (reason === "BALE_WEBHOOK_CONFLICT") {
      return json({ success: false, error: "این ربات در حال حاضر وب‌هوک دیگری دارد؛ برای حفظ قابلیت‌های قبلی، اتصال ثبت‌نام را بدون هماهنگی جایگزین نکردم." }, 409);
    }
    if (reason === "BALE_BOT_TOKEN_MISSING") {
      return json({ success: false, error: "توکن تازه ربات بله در Supabase Secrets ثبت نشده است." }, 503);
    }
    throw error;
  }

  const connectCode = randomConnectCode();
  const pollToken = randomHex(32);
  const challengeId = crypto.randomUUID();
  const [connectHash, pollHash] = await Promise.all([
    keyedHash("connect", connectCode),
    keyedHash("poll", pollToken),
  ]);

  const { error: expireError } = await admin.from("limo_bale_phone_challenges")
    .update({ status: "expired", otp_hash: null, updated_at: now.toISOString() })
    .eq("phone_e164", phone)
    .in("status", ["created", "awaiting_contact", "sending_code", "otp_sent", "verified"]);
  if (expireError) throw expireError;

  const { error: insertError } = await admin.from("limo_bale_phone_challenges").insert({
    id: challengeId,
    phone_e164: phone,
    requested_username: username,
    connect_code_hash: connectHash,
    poll_token_hash: pollHash,
    status: "created",
    expires_at: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
  });
  if (insertError) throw insertError;

  return json({
    success: true,
    challenge_id: challengeId,
    poll_token: pollToken,
    connect_code: connectCode,
    bot_username: bot.username,
    bot_url: "https://ble.ir/" + bot.username,
    expires_in_seconds: 600,
  });
}

async function loadChallenge(body: Record<string, unknown>) {
  const id = String(body.challenge_id || "");
  const pollToken = String(body.poll_token || "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !/^[0-9a-f]{64}$/i.test(pollToken)) return null;
  const pollHash = await keyedHash("poll", pollToken);
  const { data, error } = await getAdmin().from("limo_bale_phone_challenges")
    .select("id,status,expires_at,otp_expires_at,verified_until,otp_hash,attempts")
    .eq("id", id)
    .eq("poll_token_hash", pollHash)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}
async function statusChallenge(body: Record<string, unknown>) {
  const challenge = await loadChallenge(body);
  if (!challenge) return json({ success: false, error: "درخواست پیدا نشد یا معتبر نیست." }, 404);
  let status = String(challenge.status);
  const now = Date.now();
  if (statusExpiry(status) && Date.parse(challenge.expires_at) <= now) {
    await getAdmin().from("limo_bale_phone_challenges")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("id", challenge.id)
      .in("status", ["created", "awaiting_contact", "sending_code", "otp_sent"]);
    status = "expired";
  }
  if (status === "otp_sent" && Number(challenge.attempts) >= 5) {
    const { error } = await getAdmin().from("limo_bale_phone_challenges")
      .update({ status: "expired", otp_hash: null, updated_at: new Date().toISOString() })
      .eq("id", challenge.id)
      .eq("status", "otp_sent");
    if (error) throw error;
    status = "expired";
  }
  if (status === "otp_sent" && challenge.otp_expires_at && Date.parse(challenge.otp_expires_at) <= now) {
    await getAdmin().from("limo_bale_phone_challenges")
      .update({ status: "expired", otp_hash: null, updated_at: new Date().toISOString() })
      .eq("id", challenge.id)
      .eq("status", "otp_sent");
    status = "expired";
  }
  return json({
    success: true,
    status,
    otp_expires_at: challenge.otp_expires_at || null,
    verified_until: challenge.verified_until || null,
    attempts: Number(challenge.attempts || 0),
  });
}
async function verifyChallenge(body: Record<string, unknown>) {
  const challenge = await loadChallenge(body);
  if (!challenge) return json({ success: false, error: "کد یا درخواست معتبر نیست." }, 400);
  const status = String(challenge.status);
  if (status === "verified" && challenge.verified_until && Date.parse(challenge.verified_until) > Date.now()) {
    return json({ success: true, verified: true });
  }
  if (status !== "otp_sent" || !challenge.otp_hash || !challenge.otp_expires_at ||
      Date.parse(challenge.otp_expires_at) <= Date.now() || Number(challenge.attempts) >= 5) {
    return json({ success: false, error: "کد منقضی شده یا تعداد تلاش‌ها تمام شده است؛ دوباره درخواست کد بده." }, 400);
  }
  const code = String(body.code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return json({ success: false, error: "کد باید دقیقاً ۶ رقم باشد." }, 400);
  const expected = await keyedHash("otp:" + challenge.id, code);
  if (expected !== challenge.otp_hash) {
    const { data: bumped, error } = await getAdmin().from("limo_bale_phone_challenges")
      .update({ attempts: Number(challenge.attempts) + 1, updated_at: new Date().toISOString() })
      .eq("id", challenge.id)
      .eq("status", "otp_sent")
      .eq("attempts", Number(challenge.attempts))
      .select("attempts")
      .maybeSingle();
    if (error) throw error;
    if (!bumped) return json({ success: false, error: "کد منقضی شده یا تعداد تلاش‌ها تمام شده است." }, 400);
    return json({ success: false, error: Number(bumped.attempts) >= 5 ? "تعداد تلاش‌ها تمام شد؛ دوباره کد درخواست بده." : "کد واردشده صحیح نیست." }, 400);
  }

  const verifiedUntil = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const { data: consumed, error } = await getAdmin().from("limo_bale_phone_challenges")
    .update({
      status: "verified",
      verified_until: verifiedUntil,
      otp_hash: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", challenge.id)
    .eq("status", "otp_sent")
    .eq("otp_hash", expected)
    .gt("otp_expires_at", new Date().toISOString())
    .eq("attempts", Number(challenge.attempts))
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!consumed) return json({ success: false, error: "کد منقضی شده یا قبلاً استفاده شده است." }, 400);
  return json({ success: true, verified: true });
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  if (url.pathname.includes("/webhook/")) {
    try { return await handleWebhook(req, url); }
    catch (error) {
      console.error("limo-bale-phone-auth webhook", String((error as Error)?.message || error));
      return new Response("ok", { status: 200 });
    }
  }
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method === "GET") {
    return json({ success: true, configured: !!getBotToken(), service: "limo-bale-phone-auth" });
  }
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  try {
    if (!getBotToken()) return json({ success: false, error: "ربات بله هنوز در Secrets سرور تنظیم نشده است." }, 503);
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    if (action === "start") return await startChallenge(body);
    if (action === "status") return await statusChallenge(body);
    if (action === "verify") return await verifyChallenge(body);
    return json({ success: false, error: "درخواست نامعتبر است." }, 400);
  } catch (error) {
    console.error("limo-bale-phone-auth", String((error as Error)?.message || error));
    return json({ success: false, error: "عملیات تأیید شماره انجام نشد؛ اتصال یا تنظیمات ربات را بررسی کن." }, 500);
  }
});
