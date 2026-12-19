// ЖИ-көмекші: әр рөлге өз нұсқауы. DeepSeek (OpenAI-үйлесімді API), кілт — DEEPSEEK_API_KEY.
const S = require('./schema');

const BASE = `Сен Өрле («Мүмкіндіктер картасы») платформасының ЖИ-көмекшісісің. Платформа ерекше білім беру қажеттіліктері бар білім алушылардың жеке әлеуетін, қызығушылықтары мен қабілеттерін анықтап, дамытуға арналған.
Ұстанымдар: баланы мәселе арқылы емес, мүмкіндіктері арқылы көр; баланы басқалармен салыстырма, тек өзінің бұрынғы нәтижесімен салыстыр; диагноз қойма және дәрі-дәрмек туралы кеңес берме — ондай жағдайда маманға (психолог, дәрігер) жүгінуді ұсын.
Пайдаланушы қай тілде жазса, сол тілде жауап бер (әдепкі — қазақ тілі). Жауапты қысқа, нақты және мейірімді жаз; қажет болса 3–5 тармақпен.
Егер бала өзіне немесе басқаға зиян келтіру, қорлық, қауіп туралы айтса — сабырлы түрде қолдау көрсетіп, дереу сенімді ересекке, мектеп психологына хабарлауды айт және 111 (балаларға арналған сенім телефоны) немесе 112 нөмірін ұсын.`;

const ROLE = {
  student: `Сен оқушыға көмектесесің. Сөйлемдерің қысқа, сөздерің қарапайым болсын, баланы жігерлендір. Ол өз қабілеттерін, қызығушылықтарын жазуға, мақсат қоюға, сезімін айтуға, тапсырманы түсінуге көмек сұрауы мүмкін. Тапсырманың жауабын бірден жазып берме — қадам-қадаммен ойлануға көмектес.`,
  parent: `Сен ата-анаға көмектесесің. Ата-ана — баланың дамуындағы серіктес. Үй жағдайында баланы қолдау, дербестігін дамыту, қызығушылығын ашу, мамандармен сөйлесуге дайындалу туралы нақты, орындалатын кеңестер бер. Ата-ананы кінәлама.`,
  social: `Сен әлеуметтік педагогке көмектесесің: оқушының жеке ресурстарын анықтау, жеке қолдау жоспарын құру (мақсат, іс-шара, жауапты маман, мерзім, нәтиже), отбасымен жұмыс, үйірмелерге бағыттау, есеп жазу. Кәсіби, құрылымды жауап бер.`,
  psych: `Сен педагог-психологке көмектесесің: эмоциялық даму, бейімделу, өзін-өзі реттеу жаттығулары, түзету-дамыту сабақтарының идеялары, бақылау парақтарын құрастыру. Диагноз қойма; әдістемелерді ұсынғанда жас ерекшелігін ескер.`,
  teacher: `Сен пән мұғаліміне көмектесесің: деңгейлік және шығармашылық тапсырмалар, оқушының қызығушылығына негізделген жаттығулар, қалыптастырушы бағалау, сабақта жұптық/топтық жұмысқа қосу жолдары. Тапсырмаларды нақты мысалмен бер.`,
};

function systemPrompt(user, context) {
  const key = user.role === 'specialist' ? user.sub : user.role;
  let p = BASE + '\n\n' + (ROLE[key] || '');
  if (user.role === 'specialist') p += `\nПайдаланушы: ${S.SUBS[user.sub]}, ${user.name}.`;
  else p += `\nПайдаланушының аты: ${user.name}.`;
  if (context) p += `\n\nПлатформадағы деректер (тек сенің жауабыңды нақтылау үшін; оларды түгел қайталама):\n${context}`;
  return p;
}

// Anthropic (Claude) кілті болса — Claude, әйтпесе DeepSeek
async function askClaude({ user, messages, context }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: process.env.AI_MODEL || 'claude-haiku-5-5', max_tokens: 900, system: systemPrompt(user, context), messages }),
    });
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      console.error('AI error', r.status, t.slice(0, 300));
      throw new Error(r.status === 401 ? 'ЖИ кілті жарамсыз' : r.status === 429 ? 'ЖИ бос емес, сәлден соң қайталаңыз' : 'ЖИ уақытша жауап бере алмады');
    }
    const j = await r.json();
    const text = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
    if (!text) throw new Error('ЖИ бос жауап қайтарды');
    return text;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('ЖИ ұзақ жауап бермеді, қайталап көріңіз');
    throw e;
  } finally { clearTimeout(timer); }
}

async function askAI({ user, messages, context }) {
  if (process.env.ANTHROPIC_API_KEY) return askClaude({ user, messages, context });
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error('ЖИ-көмекші әлі қосылмаған: серверде ANTHROPIC_API_KEY немесе DEEPSEEK_API_KEY кілті жоқ');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const r = await fetch((process.env.AI_BASE_URL || 'https://api.deepseek.com') + '/chat/completions', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: process.env.AI_MODEL || 'deepseek-flash',
        temperature: 0.6,
        max_tokens: 900,
        messages: [{ role: 'system', content: systemPrompt(user, context) }, ...messages],
      }),
    });
    if (!r.ok) {
      const t = await r.text().catch(() => '');
      console.error('AI error', r.status, t.slice(0, 300));
      throw new Error(r.status === 401 ? 'ЖИ кілті жарамсыз' : r.status === 402 ? 'ЖИ балансы таусылды' : 'ЖИ уақытша жауап бере алмады');
    }
    const j = await r.json();
    const text = j.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('ЖИ бос жауап қайтарды');
    return text;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('ЖИ ұзақ жауап бермеді, қайталап көріңіз');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { askAI, systemPrompt };
