// Сервердегі қазақ дауысы: Piper (ашық TTS) + ISSAI (Назарбаев Университеті) қазақ моделі.
// `npm install` кезінде бір рет жүктеледі (Railway build). Жүктелмесе — сайт браузер дауысына көшеді.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const VENDOR = path.join(__dirname, '..', 'vendor');
const PIPER_URL = 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_linux_x86_64.tar.gz';
const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/kk/kk_KZ/';
const VOICES = { 'kk_KZ-issai-high': 'issai/high/', 'kk_KZ-iseke-x_low': 'iseke/x_low/', 'kk_KZ-raya-x_low': 'raya/x_low/' };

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
  for (const [v, dir] of Object.entries(VOICES)) {
    for (const f of [v + '.onnx', v + '.onnx.json']) {
      const dest = path.join(VENDOR, 'voices', f);
      if (!fs.existsSync(dest)) await download(HF + dir + f, dest);
    }
    console.log('Қазақ дауысы дайын:', v);
  }
}

main().catch((e) => console.warn('Қазақ дауысы жүктелмеді (браузер дауысы қолданылады):', e.message));
