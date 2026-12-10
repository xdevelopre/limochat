// Limo Chat local Persian TTS bridge. Model assets are fetched once and cached in this browser.
const WORKER_URL = new URL('./limo-persian-tts-worker.js?build=22240-limo-voice-cache-safe-r1', import.meta.url);
let worker = null;
let sequence = 0;
let activeId = null;
let activeRequest = null;
let audioContext = null;
let nextPlayTime = 0;
let isSpeaking = false;
const activeSources = new Set();

function getAudioContext() {
  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextCtor) throw new Error('مرورگر از پخش صدای داخلی پشتیبانی نمی‌کند.');
  if (!audioContext || audioContext.state === 'closed') {
    const shared = window.__limoAssistantAudioContext;
    audioContext = shared && shared.state !== 'closed' ? shared : new AudioContextCtor({ sampleRate: 24000 });
    window.__limoAssistantAudioContext = audioContext;
    nextPlayTime = audioContext.currentTime;
  }
  return audioContext;
}

export function unlock() {
  try {
    const context = getAudioContext();
    if (context.state === 'suspended') return context.resume().then(() => context.state === 'running');
    return Promise.resolve(context.state === 'running');
  } catch (error) {
    return Promise.reject(error);
  }
}

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(WORKER_URL, { type: 'classic', name: 'limo-persian-tts' });
  worker.onmessage = event => handleWorkerMessage(event.data || {});
  worker.onerror = event => {
    const error = new Error(event?.message || 'موتور گفتار فارسی بارگذاری نشد.');
    rejectActive(error);
  };
  worker.onmessageerror = () => rejectActive(new Error('پاسخ موتور گفتار قابل خواندن نبود.'));
  return worker;
}

function stopSources(request) {
  for (const source of request?.sources || []) {
    try { source.stop(); } catch (_) {}
    activeSources.delete(source);
  }
  if (request) request.sources.clear();
}

function resolveWhenFinished(request) {
  if (!request || !request.done || request.ended < request.sourceCount) return;
  if (activeRequest === request) {
    activeRequest = null;
    activeId = null;
    isSpeaking = false;
  }
  request.resolve({ ok: true, chunks: request.sourceCount });
}

function rejectActive(error) {
  if (!activeRequest) return;
  const request = activeRequest;
  stopSources(request);
  activeRequest = null;
  activeId = null;
  isSpeaking = false;
  request.reject(error instanceof Error ? error : new Error(String(error)));
}

function queueChunk(request, message) {
  const context = getAudioContext();
  if (context.state === 'suspended') {
    throw new Error('پخش صدا هنوز فعال نشده است؛ یک بار دکمهٔ میکروفون یا پاسخ صوتی را لمس کن.');
  }
  const samples = message.audio instanceof Float32Array
    ? message.audio
    : new Float32Array(message.audio || []);
  if (!samples.length) return;
  const sampleRate = Number(message.sampleRate) || 24000;
  const buffer = context.createBuffer(1, samples.length, sampleRate);
  buffer.getChannelData(0).set(samples);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  const now = context.currentTime;
  const startAt = Math.max(now + 0.015, nextPlayTime);
  source.start(startAt);
  nextPlayTime = startAt + buffer.duration + 0.10;
  request.sourceCount++;
  request.sources.add(source);
  activeSources.add(source);
  source.onended = () => {
    request.sources.delete(source);
    activeSources.delete(source);
    request.ended++;
    resolveWhenFinished(request);
  };
}

function handleWorkerMessage(message) {
  const request = activeRequest;
  if (message.type === 'status') {
    request?.onStatus?.(String(message.text || 'در حال آماده‌سازی صدای فارسی…'), message.progress ?? null);
    return;
  }
  if (message.type === 'ready') {
    request?.onStatus?.('موتور گفتار فارسی آماده شد.', 1);
    return;
  }
  if (!request || message.id !== request.id) return;
  if (message.type === 'chunk') {
    try {
      request.onChunk?.(message);
      queueChunk(request, message);
    } catch (error) {
      rejectActive(error);
    }
    return;
  }
  if (message.type === 'done') {
    request.done = true;
    resolveWhenFinished(request);
    return;
  }
  if (message.type === 'error') {
    rejectActive(new Error(String(message.message || 'ساخت صدای فارسی ناموفق بود.')));
  }
}

export function speak(text, options = {}) {
  const value = String(text || '').trim();
  if (!value) return Promise.resolve({ ok: true, chunks: 0 });
  if (activeRequest) stop();
  const instance = ensureWorker();
  const id = ++sequence;
  nextPlayTime = getAudioContext().currentTime;
  const promise = new Promise((resolve, reject) => {
    activeRequest = {
      id, resolve, reject, done: false, sourceCount: 0, ended: 0,
      onStatus: typeof options.onStatus === 'function' ? options.onStatus : null,
      onChunk: typeof options.onChunk === 'function' ? options.onChunk : null,
      sources: new Set()
    };
    activeId = id;
    isSpeaking = true;
    instance.postMessage({
      type: 'speak',
      id,
      text: value.slice(0, 3600),
      voice: options.voice === 'mana' ? 'mana' : 'parisa',
      speed: Math.max(0.75, Math.min(1.25, Number(options.speed) || 0.96)),
      pitchShift: 0,
      pitchRange: 1.05
    });
  });
  return promise;
}

export function stop() {
  if (activeId !== null && worker) {
    try { worker.postMessage({ type: 'cancel', id: activeId }); } catch (_) {}
  }
  if (activeRequest) {
    const request = activeRequest;
    stopSources(request);
    activeRequest = null;
    activeId = null;
    request.reject(new DOMException('Speech cancelled', 'AbortError'));
  }
  for (const source of [...activeSources]) {
    try { source.stop(); } catch (_) {}
    activeSources.delete(source);
  }
  nextPlayTime = audioContext?.currentTime || 0;
  isSpeaking = false;
}

export function status() {
  return { workerReady: !!worker, audioUnlocked: audioContext?.state === 'running', speaking: isSpeaking };
}
