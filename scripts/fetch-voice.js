// Сервердегі қазақ дауысы: Piper (ашық TTS) + ISSAI (Назарбаев Университеті) қазақ моделі.
// `npm install` кезінде бір рет жүктеледі (Railway build). Жүктелмесе — сайт браузер дауысына көшеді.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const VENDOR = path.join(__dirname, '..', 'vendor');
const PIPER_URL = 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_linux_x86_64.tar.gz';
const VOICE = 'kk_KZ-issai-high';
const VOICE_BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/issai/high/';

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(url + ' → ' + res.status);
  fs.writeFileSync(dest + '.part', Buffer.from(await res.arrayBuffer()));
  fs.renameSync(dest + '.part', dest);
}

async function main() {
  if (process.platform !== 'linux' || process.arch !== 'x64' || process.env.SKIP_VOICE) return;
  fs.mkdirSync(path.join(VENDOR, 'voices'), { recursive: true });
  if (!fs.existsSync(path.join(VENDOR, 'piper', 'piper'))) {
    const tgz = path.join(VENDOR, 'piper.tgz');
    await download(PIPER_URL, tgz);
    execFileSync('tar', ['xzf', tgz, '-C', VENDOR]);
    fs.rmSync(tgz);
  }
  for (const f of [VOICE + '.onnx', VOICE + '.onnx.json']) {
    const dest = path.join(VENDOR, 'voices', f);
    if (!fs.existsSync(dest)) await download(VOICE_BASE + f, dest);
  }
  console.log('Қазақ дауысы дайын:', VOICE);
}

main().catch((e) => console.warn('Қазақ дауысы жүктелмеді (браузер дауысы қолданылады):', e.message));
