// Мәтінді қазақша дауыстап оқу: ISSAI қазақ моделі (sherpa-onnx), бірнеше worker thread-те.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');

const DIR = path.join(__dirname, '..', 'vendor', 'vits-piper-kk_KZ-issai-high');
const SPEAKER = Number(process.env.TTS_SPEAKER || 0);
const WORKERS = Math.max(1, Math.min(Number(process.env.TTS_WORKERS) || 2, 4));
const THREADS = Math.max(1, Math.min(Number(process.env.TTS_THREADS) || 2, 4));

function createTTS(cacheDir) {
  let available = !process.env.TTS_OFF && fs.existsSync(path.join(DIR, 'tokens.txt'));
  try { require.resolve('sherpa-onnx-node'); } catch { available = false; }
  fs.mkdirSync(cacheDir, { recursive: true });

  const pool = [];
  const queue = [];
  const pending = new Map();
  let seq = 0;

  function spawnWorker() {
    const w = new Worker(path.join(__dirname, 'tts-worker.js'), { workerData: { dir: DIR, threads: THREADS, speaker: SPEAKER } });
    const slot = { w, job: null };
    w.on('message', (m) => {
      const job = slot.job; slot.job = null;
      if (job && m.id === job.id) {
        if (m.ok) { fs.renameSync(job.tmp, job.file); job.resolve(job.file); } else job.reject(new Error(m.error));
      }
      pump();
    });
    w.unref(); // сервер тоқтағанда процесті ұстап тұрмасын
    w.on('error', (e) => console.error('TTS worker:', e.message));
    w.on('exit', () => {
      const i = pool.indexOf(slot);
      if (i >= 0) pool.splice(i, 1);
      slot.job?.reject(new Error('worker stopped'));
      if (available) setTimeout(() => { pool.push(spawnWorker()); pump(); }, 1000);
    });
    return slot;
  }

  function pump() {
    for (const slot of pool) {
      if (slot.job || !queue.length) continue;
      slot.job = queue.shift();
      slot.w.postMessage({ id: slot.job.id, text: slot.job.text, file: slot.job.tmp });
    }
  }

  let started = false;
  function startPool() {
    if (started || !available) return;
    started = true;
    for (let i = 0; i < WORKERS; i++) pool.push(spawnWorker());
  }

  function synth(text) {
    startPool();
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

  // Модельді сервер іске қосылғаннан кейін алдын ала жүктейміз
  setTimeout(startPool, 3000).unref();
  return { available, workers: WORKERS, threads: THREADS, synth };
}

module.exports = { createTTS };
