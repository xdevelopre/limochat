// Limo Chat local Persian TTS bridge. Model assets are fetched once and cached in this browser.
const WORKER_URL = new URL('./limo-persian-tts-worker.js?build=22400-limo-voice-stability-r1', import.meta.url);
let worker = null;
let sequence = 0;
let activeId = null;
let activeRequest = null;
let audioContext = null;
let nextPlayTime = 0;
let isSpeaking = false;
let prepareTask = null;
const activeSources = new Set();
let voiceAnalyser = null;
let voiceMeterFrame = 0;
let voiceMeterIdleFrames = 0;
const MODEL_CACHE_NAME = "limo-persian-tts-v1-cfc21c2f";
const MODEL_ASSET_ROOT = "https://raw.githubusercontent.com/mallahyari/tiny-ava/cfc21c2fda8c5808096db5e5fbb6d10ff36adbbf/demo/assets/";
const MODEL_ASSETS = [
  MODEL_ASSET_ROOT + "g2p/g2p_encoder.onnx",
  MODEL_ASSET_ROOT + "g2p/g2p_decoder.onnx",
  MODEL_ASSET_ROOT + "lexicon_en.tsv",
  MODEL_ASSET_ROOT + "tiny-ava-v2.onnx"
];

function settlePrepare(task, value, error = null) {
  if (!task || prepareTask !== task) return;
  prepareTask = null;
  if (error) task.reject(error); else task.resolve(value || { ok:true });
}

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
function ensureVoiceAnalyser(context) {
  if (voiceAnalyser && voiceAnalyser.context === context) return voiceAnalyser;
  voiceAnalyser = context.createAnalyser();
  voiceAnalyser.fftSize = 256;
  voiceAnalyser.smoothingTimeConstant = 0.78;
  voiceAnalyser.connect(context.destination);
  return voiceAnalyser;
}
function resetVoiceEnergy() {
  const orb = document.getElementById('limo-ai-assistant-orb');
  if (orb) { orb.style.setProperty('--voice-scale', '1'); orb.style.setProperty('--voice-opacity', '.58'); }
}
function updateVoiceEnergy() {
  if (!voiceAnalyser) { voiceMeterFrame = 0; return; }
  const values = new Uint8Array(voiceAnalyser.fftSize);
  voiceAnalyser.getByteTimeDomainData(values);
  let sum = 0;
  for (let i = 0; i < values.length; i++) { const sample = (values[i] - 128) / 128; sum += sample * sample; }
  const rms = Math.sqrt(sum / values.length);
  const energy = Math.max(0, Math.min(1, rms * 4.2));
  const orb = document.getElementById('limo-ai-assistant-orb');
  if (orb) { orb.style.setProperty('--voice-scale', (1 + energy * .18).toFixed(3)); orb.style.setProperty('--voice-opacity', (.5 + energy * .48).toFixed(3)); }
  if (activeSources.size === 0 && energy < .012) voiceMeterIdleFrames++; else voiceMeterIdleFrames = 0;
  if (voiceMeterIdleFrames > 10) { voiceMeterFrame = 0; voiceMeterIdleFrames = 0; resetVoiceEnergy(); return; }
  voiceMeterFrame = window.requestAnimationFrame(updateVoiceEnergy);
}
function startVoiceEnergyMeter() {
  if (voiceMeterFrame || !voiceAnalyser) return;
  voiceMeterIdleFrames = 0;
  voiceMeterFrame = window.requestAnimationFrame(updateVoiceEnergy);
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
    worker = null;
    if (prepareTask) settlePrepare(prepareTask, null, error);
    rejectActive(error);
  };
  worker.onmessageerror = () => {
    const error = new Error('پاسخ موتور گفتار قابل خواندن نبود.');
    worker = null;
    if (prepareTask) settlePrepare(prepareTask, null, error);
    rejectActive(error);
  };
  return worker;
}

function stopSources(request) {
  for (const source of request?.sources || []) {
    try { source.stop(); } catch (_) {}
    activeSources.delete(source);
  }
  if (request) request.sources.clear();
  if (activeSources.size === 0) { voiceMeterIdleFrames = 11; if (voiceMeterFrame) { window.cancelAnimationFrame(voiceMeterFrame); voiceMeterFrame = 0; } resetVoiceEnergy(); }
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
  source.connect(ensureVoiceAnalyser(context));
  const now = context.currentTime;
  const startAt = Math.max(now + 0.015, nextPlayTime);
  source.start(startAt);
  nextPlayTime = startAt + buffer.duration + 0.10;
  request.sourceCount++;
  request.sources.add(source);
  activeSources.add(source);
  startVoiceEnergyMeter();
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
    const callback = request?.onStatus || prepareTask?.onStatus;
    callback?.(String(message.text || 'در حال آماده‌سازی صدای فارسی…'), message.progress ?? null);
    return;
  }
  if (message.type === 'ready') {
    request?.onStatus?.('موتور گفتار فارسی آماده شد.', 1);
    if (prepareTask) settlePrepare(prepareTask, { ok:true });
    return;
  }
  if (message.type === 'cancelled') { if(prepareTask)settlePrepare(prepareTask,null,new DOMException('Voice model download cancelled','AbortError')); return; }
  if (message.type === 'error') {
    const error = new Error(String(message.message || 'ساخت صدای فارسی ناموفق بود.'));
    if (prepareTask) settlePrepare(prepareTask, null, error);
    if (request && message.id === request.id) rejectActive(error);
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
  }
}

export async function checkCache() {
  try {
    const store = await caches.open(MODEL_CACHE_NAME);
    const entries = await Promise.all(MODEL_ASSETS.map(url => store.match(url)));
    return entries.every(Boolean);
  } catch (_) {
    return false;
  }
}

export function prepare(options = {}) {
  if (prepareTask) return prepareTask.promise;
  const instance = ensureWorker();
  const task = {
    resolve:null, reject:null, promise:null,
    onStatus:typeof options.onStatus === 'function' ? options.onStatus : null
  };
  task.promise = new Promise((resolve,reject) => { task.resolve=resolve; task.reject=reject; });
  prepareTask = task;
  void (async () => {
    try {
      try { if (navigator.storage?.persist) await navigator.storage.persist(); } catch (_) {}
      if (prepareTask === task) instance.postMessage({ type:'load' });
    } catch (error) { settlePrepare(task, null, error); }
  })();
  return task.promise;
}

export function cancelPrepare() { const task=prepareTask;if(!task)return false;try{worker?.postMessage({type:'cancel_download'});}catch(_){}settlePrepare(task,null,new DOMException('Voice model download cancelled','AbortError'));return true; }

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
