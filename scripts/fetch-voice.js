// Сервердегі қазақ дауысы: ISSAI (Назарбаев Университеті) қазақ моделі, sherpa-onnx арқылы.
// `npm install` кезінде бір рет жүктеледі (Railway build). Жүктелмесе — сайт браузер дауысына көшеді.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const VENDOR = path.join(__dirname, '..', 'vendor');
const NAME = 'vits-piper-kk_KZ-issai-high';
const URL = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${NAME}.tar.bz2`;

async function main() {
  if (process.env.SKIP_VOICE) return;
  const dir = path.join(VENDOR, NAME);
  if (fs.existsSync(path.join(dir, 'tokens.txt'))) return console.log('Қазақ дауысы бар:', NAME);
  fs.mkdirSync(VENDOR, { recursive: true });
  const res = await fetch(URL, { redirect: 'follow' });
  if (!res.ok) throw new Error(URL + ' → ' + res.status);
  const bz = path.join(VENDOR, NAME + '.tar.bz2');
  fs.writeFileSync(bz, Buffer.from(await res.arrayBuffer()));
  try {
    execFileSync('tar', ['xjf', bz, '-C', VENDOR], { stdio: 'ignore' });
  } catch {
    // Серверде bzip2 болмаса — JS арқылы ашамыз
    const tarFile = path.join(VENDOR, NAME + '.tar');
    fs.writeFileSync(tarFile, require('seek-bzip').decode(fs.readFileSync(bz)));
    execFileSync('tar', ['xf', tarFile, '-C', VENDOR]);
    fs.rmSync(tarFile);
  }
  fs.rmSync(bz);
  console.log('Қазақ дауысы дайын:', NAME);
}

main().catch((e) => console.warn('Қазақ дауысы жүктелмеді (браузер дауысы қолданылады):', e.message));
