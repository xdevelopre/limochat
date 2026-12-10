import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const allowedOrigin = "https://xdevelopre.github.io";
const allowedOrigins = new Set([allowedOrigin, "http://localhost:5500", "http://127.0.0.1:5500"]);
const rate = new Map<string, { count: number; resetAt: number }>();
const jsonHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function cors(origin: string | null) {
  const accepted = origin && allowedOrigins.has(origin) ? origin : allowedOrigin;
  return {
    ...jsonHeaders,
    "Access-Control-Allow-Origin": accepted,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(status: number, body: Record<string, unknown>, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: cors(origin) });
}

function escapeXml(value: string) {
  return value.replace(/[<>&'"]/g, (char) => ({
    "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;",
  })[char]!);
}

function getSubject(token: string) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return String(JSON.parse(atob(payload)).sub || "");
  } catch {
    return "";
  }
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors(origin) });
  }
  if (request.method !== "POST") return json(405, { error: "روش درخواست پشتیبانی نمی‌شود." }, origin);
  if (origin && !allowedOrigins.has(origin)) return json(403, { error: "ORIGIN_NOT_ALLOWED" }, origin);

  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const subject = getSubject(token);
  if (!subject) return json(401, { error: "نشست معتبر نیست؛ دوباره وارد لیمو شو." }, origin);

  const now = Date.now();
  const bucket = rate.get(subject);
  if (bucket && bucket.resetAt > now && bucket.count >= 24) {
    return json(429, { error: "درخواست‌های صوتی زیاد است؛ کمی بعد دوباره تلاش کن." }, origin);
  }
  if (!bucket || bucket.resetAt <= now) rate.set(subject, { count: 1, resetAt: now + 60_000 });
  else bucket.count++;

  const key = Deno.env.get("AZURE_SPEECH_KEY") || "";
  const region = (Deno.env.get("AZURE_SPEECH_REGION") || "").trim().toLowerCase();
  if (!key || !/^[a-z0-9-]{2,32}$/.test(region)) {
    return json(503, {
      error: "سرویس صدای آنلاین هنوز پیکربندی نشده است. کلید و منطقه Azure Speech باید به‌صورت Secret روی سرور تنظیم شود.",
      code: "TTS_PROVIDER_NOT_CONFIGURED",
    }, origin);
  }

  let body: { text?: unknown; locale?: unknown; voice?: unknown };
  try { body = await request.json(); } catch {
    return json(400, { error: "درخواست صوتی نامعتبر است." }, origin);
  }
  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text || text.length > 1800) {
    return json(400, { error: "متن پاسخ خالی یا بیش از حد طولانی است." }, origin);
  }

  const locale = typeof body.locale === "string" ? body.locale : "fa-IR";
  const voices: Record<string, { female: string; male: string }> = {
    "fa-IR": { female: "fa-IR-DilaraNeural", male: "fa-IR-FaridNeural" },
    "en-US": { female: "en-US-JennyNeural", male: "en-US-GuyNeural" },
    "ar-SA": { female: "ar-SA-ZariyahNeural", male: "ar-SA-HamedNeural" },
  };
  const selectedLocale = voices[locale] ? locale : "fa-IR";
  const selectedVoice = voices[selectedLocale].female;
  const ssml = `<speak version="1.0" xml:lang="${selectedLocale}"><voice name="${selectedVoice}">${escapeXml(text)}</voice></speak>`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  try {
    const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": key,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "LimoChat-Voice/2.22.37",
      },
      body: ssml,
      signal: controller.signal,
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.error("Azure Speech request failed", response.status, detail.slice(0, 300));
      return json(502, {
        error: response.status === 401 || response.status === 403
          ? "کلید یا منطقه سرویس صدای آنلاین معتبر نیست."
          : "ساخت صدای آنلاین موقتاً ناموفق بود؛ دوباره تلاش کن.",
        code: "TTS_UPSTREAM_ERROR",
      }, origin);
    }
    const audio = await response.arrayBuffer();
    if (!audio.byteLength) return json(502, { error: "سرویس صوتی فایل خالی برگرداند." }, origin);
    return new Response(audio, {
      status: 200,
      headers: {
        ...cors(origin),
        "Content-Type": "audio/mpeg",
        "Content-Length": String(audio.byteLength),
        "Content-Disposition": 'inline; filename="limo-assistant.mp3"',
      },
    });
  } catch (error) {
    console.error("Limo TTS network failure", error instanceof Error ? error.name : "unknown");
    return json(504, { error: "ارتباط با موتور صدای آنلاین برقرار نشد؛ دوباره تلاش کن." }, origin);
  } finally {
    clearTimeout(timeout);
  }
});
