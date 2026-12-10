// Мәтінді қазақша дауыстап оқу (Piper + ISSAI моделі).
// Бірнеше Piper процесі қатар жұмыс істейді (CPU санына қарай), әрқайсысы модельді бір рет жүктейді.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const VENDOR = path.join(__dirname, '..', 'vendor');
const BIN = path.join(VENDOR, 'piper', 'piper');
const VOICE = process.env.TTS_VOICE || 'kk_KZ-issai-high';
const modelPath = (v) => path.join(VENDOR, 'voices', v + '.onnx');
const MODEL = modelPath(VOICE);
const SPEAKER = Number(process.env.TTS_SPEAKER || 0);
const WORKERS = Math.max(1, Math.min(Number(process.env.TTS_WORKERS) || os.availableParallelism?.() || os.cpus().length, 6));

let workerNo = 0;
function worker(model = MODEL) {
  const no = workerNo++;
  let proc = null;
  let buf = '';
  let busy = false;
  let current = null;
  function start() {
    const args = ['--model', model, '--json-input', '--quiet', '--sentence_silence', '0.25'];
    // Әр процесті өз ядроларына бекітеміз: әйтпесе onnxruntime сервердің барлық ядросына ағын ашып, бір-біріне кедергі жасайды
    const pin = Number(process.env.TTS_PIN || 0);
    proc = pin ? spawn('taskset', ['-c', `${no * pin}-${no * pin + pin - 1}`, BIN, ...args], { stdio: ['pipe', 'pipe', 'pipe'] })
      : spawn(BIN, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let err = '';
    proc.stderr.on('data', (d) => { err = (err + d).slice(-500); });
    proc.on('exit', (code, sig) => { if (code || sig) console.error('piper', path.basename(model), code || sig, err); });
    proc.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) { buf = buf.slice(i + 1); const c = current; current = null; c?.resolve(); }
    });
    proc.on('exit', () => { proc = null; const c = current; current = null; c?.reject(new Error('piper stopped')); });
  }
  return {
    get busy() { return busy; },
    run(text, file) {
      busy = true;
      return new Promise((resolve, reject) => {
        if (!proc) start();
        const t = setTimeout(() => { proc?.kill(); }, 60000);
        current = { resolve: () => { clearTimeout(t); resolve(file); }, reject: (e) => { clearTimeout(t); reject(e); } };
        proc.stdin.write(JSON.stringify({ text, speaker_id: SPEAKER, output_file: file }) + '\n');
      }).finally(() => { busy = false; });
    },
  };
}

function createTTS(cacheDir) {
  const available = fs.existsSync(BIN) && fs.existsSync(MODEL);
  fs.mkdirSync(cacheDir, { recursive: true });
  const pool = available ? Array.from({ length: WORKERS }, worker) : [];
  const queue = [];
  const pending = new Map(); // бір мәтінді қатар сұраса — бір рет жасалады

  function pump() {
    for (const w of pool) {
      if (w.busy || !queue.length) continue;
      const job = queue.shift();
      w.run(job.text, job.tmp).then(() => { fs.renameSync(job.tmp, job.file); job.resolve(job.file); }, job.reject).finally(pump);
    }
  }

  function synth(text) {
    const key = crypto.createHash('sha1').update(SPEAKER + '|' + text).digest('hex');
    const file = path.join(cacheDir, key + '.wav');
    if (fs.existsSync(file) && fs.statSync(file).size > 44) return Promise.resolve(file);
    if (pending.has(key)) return pending.get(key);
    const p = new Promise((resolve, reject) => {
      queue.push({ text, file, tmp: file + '.' + process.pid + '.tmp.wav', resolve, reject });
      pump();
    }).finally(() => pending.delete(key));
    pending.set(key, p);
    return p;
  }

  // Модельдерді алдын ала жүктеп қою — бірінші тыңдаушы күтпеуі үшін
  if (available) setTimeout(() => pool.forEach((w, i) => w.run('Сәлем.', path.join(cacheDir, 'warm' + i + '.wav')).catch(() => {})), 2000);

  return { available, workers: WORKERS, voice: VOICE, synth };
}

module.exports = { createTTS };
