const QUEUE_KEY = 'limo_client_log_queue_v1';
const MAX_QUEUE = 80;
const BATCH_SIZE = 20;
const SECRET_KEYS = /password|passwd|token|secret|authorization|api.?key|service.?role|cookie|email|message.?text|attachment|payload|content|body/i;

function clip(value, max) {
  return String(value == null ? '' : value).slice(0, max);
}
function scrub(value, max = 1200) {
  let out = clip(value, max);
  out = out.replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [redacted]');
  out = out.replace(/\beyJ[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g, '[jwt-redacted]');
  out = out.replace(/\b(access_token|refresh_token|password|passwd|secret|api_key|apikey|authorization)\b\s*[:=]\s*["']?[^,\s"'&]+/gi, '$1=[redacted]');
  out = out.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email-redacted]');
  out = out.replace(/https?:\/\/[^\s"'<>]+/gi, function (url) {
    try { const parsed = new URL(url); return parsed.origin + parsed.pathname; } catch (_) { return '[url]'; }
  });
  return out;
}
function cleanDetails(value, depth = 0) {
  if (depth > 3 || value == null) return {};
  if (value instanceof Error) {
    return {
      name: clip(value.name || 'Error', 80),
      message: scrub(value.message, 700),
      stack: scrub(value.stack || '', 2400)
    };
  }
  if (typeof value === 'string') return { value: scrub(value, 700) };
  if (typeof value === 'number' || typeof value === 'boolean') return { value: value };
  if (Array.isArray(value)) return { items: value.slice(0, 8).map(item => cleanDetails(item, depth + 1)) };
  if (typeof value !== 'object') return {};
  const out = {};
  Object.keys(value).slice(0, 16).forEach(key => {
    if (SECRET_KEYS.test(key)) return;
    const item = value[key];
    if (item == null || typeof item === 'boolean' || typeof item === 'number') out[clip(key, 60)] = item;
    else if (typeof item === 'string') out[clip(key, 60)] = scrub(item, 600);
    else if (item instanceof Error) out[clip(key, 60)] = cleanDetails(item, depth + 1);
    else if (typeof item === 'object') out[clip(key, 60)] = cleanDetails(item, depth + 1);
  });
  try {
    while (JSON.stringify(out).length > 7000) {
      const key = Object.keys(out).pop();
      if (!key) break;
      delete out[key];
    }
  } catch (_) { return {}; }
  return out;
}
function readQueue() {
  try {
    const value = JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
    return Array.isArray(value) ? value.slice(-MAX_QUEUE) : [];
  } catch (_) { return []; }
}

export function installLimoLogger(options = {}) {
  if (typeof window !== 'undefined' && window.LimoLogger) return window.LimoLogger;
  const supabase = options.supabase;
  const getContext = typeof options.getContext === 'function' ? options.getContext : function () { return {}; };
  let authUserId = null;
  let queue = readQueue();
  let flushTask = null;
  let flushTimer = null;
  let installed = false;

  function persist() {
    try { localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-MAX_QUEUE))); } catch (_) {}
  }
  function context() {
    try { return getContext() || {}; } catch (_) { return {}; }
  }
  function makeId() {
    try { return crypto.randomUUID(); } catch (_) { return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }
  }
  function record(level, category, moduleName, message, details) {
    if (!['error', 'warn', 'info'].includes(level)) level = 'error';
    const ctx = context();
    const script = document.querySelector('script[src*="limo-core.js"]');
    let build = '';
    try { build = script ? new URL(script.src).searchParams.get('build') || '' : ''; } catch (_) {}
    const entry = {
      local_id: makeId(),
      user_id: authUserId || ctx.userId || null,
      level: level,
      category: clip(category || 'runtime', 80),
      module: clip(moduleName || 'app', 120),
      message: scrub(message || 'Unknown diagnostic event', 1100),
      details: Object.assign({ captured_at: new Date().toISOString() }, cleanDetails(details)),
      app_version: clip(ctx.appVersion || document.querySelector('meta[name="limo-version"]')?.content || '2.19.9', 40),
      build_id: clip(ctx.buildId || build || 'unknown', 80),
      page: clip(location.pathname || '/', 180),
      user_agent: clip(navigator.userAgent || '', 320)
    };
    queue.push(entry);
    if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
    persist();
    scheduleFlush(1800);
    return entry.local_id;
  }
  function capture(error, metadata = {}) {
    const isError = error instanceof Error;
    const message = isError ? error.message : (typeof error === 'string' ? error : 'Unhandled application error');
    const details = Object.assign({}, cleanDetails(isError ? error : error), cleanDetails(metadata));
    return record('error', metadata.category || 'runtime_error', metadata.module || 'runtime', message, details);
  }
  function scheduleFlush(delay = 1800) {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(function () {
      flushTimer = null;
      void flush();
    }, delay);
  }
  async function flush() {
    if (flushTask) return flushTask;
    if (!supabase || !authUserId || !navigator.onLine || !queue.length) return { sent: 0 };
    const batch = queue.filter(item => !item.user_id || item.user_id === authUserId).slice(0, BATCH_SIZE);
    if (!batch.length) return { sent: 0 };
    const localIds = new Set(batch.map(item => item.local_id));
    const rows = batch.map(item => ({
      user_id: authUserId,
      level: item.level,
      category: item.category,
      module: item.module,
      message: item.message,
      details: item.details || {},
      app_version: item.app_version,
      build_id: item.build_id,
      page: item.page,
      user_agent: item.user_agent
    }));
    flushTask = (async function () {
      try {
        const result = await supabase.from('limo_client_logs').insert(rows);
        if (result.error) throw result.error;
        queue = queue.filter(item => !localIds.has(item.local_id));
        persist();
        if (queue.some(item => !item.user_id || item.user_id === authUserId)) scheduleFlush(500);
        return { sent: rows.length };
      } catch (_) {
        // Keep the queue locally; a later online/auth event will retry.
        return { sent: 0, queued: batch.length };
      } finally {
        flushTask = null;
      }
    })();
    return flushTask;
  }
  function onResourceError(event) {
    const target = event && event.target;
    if (!target || target === window) {
      const error = event && (event.error || event.message);
      capture(error || 'Window error', {
        category: 'window_error',
        module: 'runtime',
        filename: event && event.filename ? clip(event.filename.split('?')[0], 180) : '',
        line: event && event.lineno ? event.lineno : 0,
        column: event && event.colno ? event.colno : 0
      });
      return;
    }
    const tag = String(target.tagName || '').toLowerCase();
    if (tag !== 'script' && tag !== 'link') return;
    let resourcePath = '';
    try { resourcePath = new URL(target.href || target.src, location.href).pathname; } catch (_) {}
    record('error', 'resource_load_failed', 'loader', 'بارگذاری منبع برنامه ناموفق بود', { tag: tag, path: resourcePath });
  }
  function onRejection(event) {
    capture(event && event.reason ? event.reason : 'Unhandled promise rejection', {
      category: 'unhandled_rejection',
      module: 'runtime'
    });
  }
  function onModuleLoad(event) {
    const detail = event && event.detail ? event.detail : {};
    if (detail.status === 'failed') {
      record('error', 'module_load_failed', detail.name || 'module', detail.error || 'Module import failed', {
        duration_ms: detail.durationMs || 0,
        module: detail.name || 'unknown'
      });
    } else if (detail.status === 'success' && Number(detail.durationMs) >= 3000) {
      record('warn', 'module_load_slow', detail.name || 'module', 'بارگذاری ماژول کند بود', {
        duration_ms: Number(detail.durationMs),
        module: detail.name || 'unknown'
      });
    }
  }
  function onLongTask(entry) {
    if (entry && entry.duration >= 1000) {
      record('warn', 'long_task', 'main-thread', 'مسدودشدن طولانی رشته اصلی رابط کاربری', {
        duration_ms: Math.round(entry.duration),
        start_time_ms: Math.round(entry.startTime)
      });
    }
  }

  if (!installed && typeof window !== 'undefined') {
    installed = true;
    window.addEventListener('error', onResourceError, true);
    window.addEventListener('unhandledrejection', onRejection);
    window.addEventListener('limo:module-load', onModuleLoad);
    window.addEventListener('online', function () { scheduleFlush(400); });
    window.addEventListener('pagehide', function () { void flush(); });
    try {
      if (typeof PerformanceObserver === 'function') {
        const observer = new PerformanceObserver(function (list) {
          list.getEntries().forEach(onLongTask);
        });
        observer.observe({ entryTypes: ['longtask'] });
      }
    } catch (_) {}
    if (supabase && supabase.auth && typeof supabase.auth.onAuthStateChange === 'function') {
      supabase.auth.onAuthStateChange(function (_event, session) {
        authUserId = session && session.user ? session.user.id : null;
        if (authUserId) setTimeout(function () { void flush(); }, 900);
      });
    }
    try {
      const startupKey = 'limo_diag_started_2_19_9';
      if (!sessionStorage.getItem(startupKey)) {
        sessionStorage.setItem(startupKey, '1');
        record('info', 'app_start', 'bootstrap', 'شروع نشست برنامه', {
          online: navigator.onLine,
          language: document.documentElement.lang || 'fa',
          direction: document.documentElement.dir || 'rtl'
        });
      }
    } catch (_) {}
  }

  const api = {
    log: record,
    capture: capture,
    flush: flush,
    pendingCount: function () { return queue.length; }
  };
  if (typeof window !== 'undefined') window.LimoLogger = api;
  return api;
}
