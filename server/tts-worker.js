// Дыбыс жасайтын жеке ағын (worker thread): негізгі сервер бұғатталмайды
const { parentPort, workerData } = require('node:worker_threads');
const sherpa = require('sherpa-onnx-node');

const d = workerData.dir + '/';
const tts = new sherpa.OfflineTts({
  model: { vits: { model: d + 'kk_KZ-issai-high.onnx', tokens: d + 'tokens.txt', dataDir: d + 'espeak-ng-data' }, numThreads: workerData.threads, provider: 'cpu', debug: false },
  maxNumSentences: 1,
});

parentPort.on('message', ({ id, text, file, speed }) => {
  try {
    const audio = tts.generate({ text, sid: workerData.speaker, speed: speed || 1.0 });
    sherpa.writeWave(file, { samples: audio.samples, sampleRate: audio.sampleRate });
    parentPort.postMessage({ id, ok: true });
  } catch (e) {
    parentPort.postMessage({ id, ok: false, error: e.message });
  }
});
