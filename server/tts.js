// Мәтінді қазақша дауыстап оқу: ISSAI қазақ моделі (sherpa-onnx), бөлек процесте, тек керек кезде.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { fork } = require('node:child_process');

const DIR = path.join(__dirname, '..', 'vendor', 'vits-piper-kk_KZ-issai-high');
const SPEAKER = Number(process.env.TTS_SPEAKER || 0);
const WORKERS = Math.max(1, Math.min(Number(process.env.TTS_WORKERS) || 2, 4));
const THREADS = Math.max(1, Math.min(Number(process.env.TTS_THREADS) || 2, 4));
const IDLE_MS = Number(process.env.TTS_IDLE_MS) || 120000;

function createTTS(cacheDir) {
  let available = !process.env.TTS_OFF && fs.existsSync(path.join(DIR, 'tokens.txt'));
  try { require.resolve('sherpa-onnx-node'); } catch { available = false; }
  fs.mkdirSync(cacheDir, { recursive: true });

  const pool = [];
  const queue = [];
  const pending = new Map();
  let seq = 0;

  // Дауыс моделі жадта көп орын алады. Сондықтан ол тек сұраныс келгенде жүктеледі,
  // ал IDLE_MS бойы ешкім тыңдамаса, процесс жабылып, жад толық босайды.
  function spawnWorker() {
    const w = fork(path.join(__dirname, 'tts-worker.js'), [], {
      env: { ...process.env, TTS_DIR: DIR, TTS_THREADS: String(THREADS), TTS_SPEAKER: String(SPEAKER) },
      stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
    });
    const slot = { w, job: null, idle: null };
    w.on('message', (m) => {
      const job = slot.job; slot.job = null;
      if (job && m.id === job.id) {
        if (m.ok) { fs.renameSync(job.tmp, job.file); job.resolve(job.file); } else job.reject(new Error(m.error));
      }
      pump();
      if (!slot.job) sleepLater(slot);
    });
    w.on('error', (e) => { console.error('TTS worker:', e.message); drop(slot); });
    w.on('exit', () => drop(slot));
    w.unref(); w.channel?.unref(); // сервер тоқтағанда процесті ұстап тұрмасын
    pool.push(slot);
    return slot;
  }

  function drop(slot) {
    clearTimeout(slot.idle);
    const i = pool.indexOf(slot);
    if (i >= 0) pool.splice(i, 1);
    const job = slot.job; slot.job = null;
    job?.reject(new Error('worker stopped'));
    pump();
  }

  function sleepLater(slot) {
    clearTimeout(slot.idle);
    slot.idle = setTimeout(() => {
      if (slot.job) return;
      const i = pool.indexOf(slot);
      if (i >= 0) pool.splice(i, 1);
      slot.w.kill();
    }, IDLE_MS);
    slot.idle.unref();
  }

  function pump() {
    while (queue.length) {
      const slot = pool.find((x) => !x.job) || (pool.length < WORKERS ? spawnWorker() : null);
      if (!slot) return;
      clearTimeout(slot.idle);
      slot.job = queue.shift();
      slot.w.send({ id: slot.job.id, text: slot.job.text, file: slot.job.tmp }, (e) => { if (e) drop(slot); });
    }
  }

  function synth(text) {
    const key = crypto.createHash('sha1').update(SPEAKER + '|' + text).digest('hex');
    const file = path.join(cacheDir, key + '.wav');
    if (fs.existsSync(file) && fs.statSync(file).size > 44) return Promise.resolve(file);
    if (pending.has(key)) return pending.get(key);
    const p = new Promise((resolve, reject) => {
      queue.push({ id: ++seq, text, file, tmp: file + '.' + seq + '.tmp.wav', resolve, reject });
      pump();
    }).finally(() => pending.delete(key));
    pending.set(key, p);
    return p;
  }

  return { available, workers: WORKERS, threads: THREADS, synth };
}

module.exports = { createTTS };
