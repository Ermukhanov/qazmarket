// Мәтінді қазақша дауыстап оқу (Piper + ISSAI моделі). Piper бір рет іске қосылып, жолдарды кезекпен өңдейді.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const VENDOR = path.join(__dirname, '..', 'vendor');
const BIN = path.join(VENDOR, 'piper', 'piper');
const MODEL = path.join(VENDOR, 'voices', 'kk_KZ-issai-high.onnx');
const SPEAKER = Number(process.env.TTS_SPEAKER || 0);

function createTTS(cacheDir) {
  const available = fs.existsSync(BIN) && fs.existsSync(MODEL);
  fs.mkdirSync(cacheDir, { recursive: true });
  let proc = null;
  let buf = '';
  const waiting = [];

  function start() {
    proc = spawn(BIN, ['--model', MODEL, '--json-input', '--quiet', '--sentence_silence', '0.25', '--length_scale', '1.05'], { stdio: ['pipe', 'pipe', 'ignore'] });
    proc.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        buf = buf.slice(i + 1);
        waiting.shift()?.resolve();
      }
    });
    proc.on('exit', () => { proc = null; while (waiting.length) waiting.shift().reject(new Error('piper stopped')); });
  }

  // Бір уақытта бір жол — Piper нәтижені кезекпен шығарады
  let chain = Promise.resolve();
  function synth(text) {
    const key = crypto.createHash('sha1').update(SPEAKER + '|' + text).digest('hex');
    const file = path.join(cacheDir, key + '.wav');
    if (fs.existsSync(file)) return Promise.resolve(file);
    const job = chain.then(() => new Promise((resolve, reject) => {
      if (!proc) start();
      const t = setTimeout(() => reject(new Error('timeout')), 30000);
      waiting.push({ resolve: () => { clearTimeout(t); resolve(file); }, reject: (e) => { clearTimeout(t); reject(e); } });
      proc.stdin.write(JSON.stringify({ text, speaker_id: SPEAKER, output_file: file }) + '\n');
    }));
    chain = job.catch(() => {});
    return job;
  }

  return { available, synth };
}

module.exports = { createTTS };
