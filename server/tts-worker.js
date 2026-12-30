// Дыбыс жасайтын жеке процесс: негізгі сервер бұғатталмайды
const sherpa = require('sherpa-onnx-node');

const d = process.env.TTS_DIR + '/';
const tts = new sherpa.OfflineTts({
  model: { vits: { model: d + 'kk_KZ-issai-high.onnx', tokens: d + 'tokens.txt', dataDir: d + 'espeak-ng-data' }, numThreads: Number(process.env.TTS_THREADS), provider: 'cpu', debug: false },
  maxNumSentences: 1,
});

process.on('message', ({ id, text, file, speed }) => {
  try {
    const audio = tts.generate({ text, sid: Number(process.env.TTS_SPEAKER), speed: speed || 1.0 });
    sherpa.writeWave(file, { samples: audio.samples, sampleRate: audio.sampleRate });
    process.send({ id, ok: true });
  } catch (e) {
    process.send({ id, ok: false, error: e.message });
  }
});

process.on('disconnect', () => process.exit(0));
