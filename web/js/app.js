// Қосымшаның қаңқасы: басты бет, кіру, рөлдік кабинеттер, навигация, қолжетімділік.
import { h, fill, icon, api, toast, busy, field, input } from './ui.js';
import { app } from './state.js';
import { studentView, STUDENT_NAV, STUDENT_TABS } from './student.js';
import { parentView, PARENT_NAV, PARENT_TABS } from './parent.js';
import { specialistView, SPECIALIST_NAV, SPECIALIST_TABS } from './specialist.js';
import { avatar, subName, openAI } from './parts.js';

const ROLES = {
  student: { title: 'Оқушы', sub: 'Менің мүмкіндіктерім', icon: 'star', text: 'Қабілеттерің, қызығушылықтарың, жетістіктерің және арманың.' },
  specialist: { title: 'Маман', sub: 'Даму мен қолдау', icon: 'compass', text: 'Әлеуметтік педагог, педагог-психолог және пән мұғалімі.' },
  parent: { title: 'Ата-ана', sub: 'Отбасылық қолдау', icon: 'heart', text: 'Балаңыздың дамуы, ұсыныстар және мамандармен байланыс.' },
};
const root = document.getElementById('app');

// Қолжетімділік баптауларын қалпына келтіру
for (const cls of ['big', 'calm']) if (localStorage.getItem('mk_' + cls)) document.documentElement.classList.add(cls);

async function boot() {
  try {
    [app.schema, app.demo] = await Promise.all([api('/schema'), api('/demo')]);
  } catch {
    fill(root, h('div', { class: 'boot-err' }, 'Серверге қосыла алмадық. Бетті жаңартып көріңіз.'));
    return;
  }
  try { app.me = await api('/me'); } catch { app.me = null; }
  if (app.me === undefined) app.me = null;
  window.addEventListener('hashchange', render);
  render();
}

function parts() {
  const [path] = location.hash.replace(/^#\/?/, '').split('?');
  return path.split('/').filter(Boolean).map(decodeURIComponent);
}

let shell = null;
async function render() {
  const p = parts();
  if (!app.me) { shell = null; return p[0] === 'login' && ROLES[p[1]] ? loginPage(p[1]) : landing(); }
  if (p[0] === 'login') { location.hash = '#/'; return; }
  if (!shell) shell = buildShell();
  markNav(p[0] || '');
  const main = shell.main;
  main.setAttribute('aria-busy', 'true');
  try {
    const view = app.me.role === 'student' ? studentView : app.me.role === 'parent' ? parentView : specialistView;
    await view(main, p);
  } catch (e) {
    if (e.status === 401) { app.me = null; shell = null; return render(); }
    fill(main, h('div', { class: 'card' }, h('p', null, e.message || 'Қате шықты'), h('a', { class: 'btn ghost', href: '#/' }, 'Басты бетке')));
  }
  main.removeAttribute('aria-busy');
  window.scrollTo(0, 0);
  main.querySelector('h1')?.focus({ preventScroll: true });
  stopSpeech();
}

// ---------- Басты бет (кіруге дейін) ----------
// Басты бет — тапсырыс берушінің макеті бойынша (Өрле бренді)
const AUDIENCE = [
  ['student', 'grad', 'Балаға', 'Қызығушылығыңды анықта, қабілетіңді дамыт, жетістігіңді бақыла.', 'teal'],
  ['parent', 'users', 'Ата-анаға', 'Балаңның әлеуетін таны, дамуына бағыт беретін қолдау мен ұсыныстар.', 'gold'],
  ['specialist', 'board', 'Педагогке', 'Әр баланың мүмкіндігін картографиялап, жеке даму бағытын жоспарла.', 'sky'],
  ['specialist', 'user-plus', 'Маманға', 'Кәсіби сүйемелдеу, диагностика және бірлескен қолдау жүйесі.', 'violet'],
];

function landing() {
  document.title = 'Өрле — Мүмкіндіктер картасы';
  const go = (id) => (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const links = [['Басты бет', '#/', true], ...AUDIENCE.map(([r, , t]) => [t, '#/login/' + r])];
  const menu = h('details', { class: 'lp-menu' }, h('summary', { 'aria-label': 'Мәзір' }, icon('menu')),
    h('nav', null, links.map(([t, href]) => h('a', { href }, t))));
  fill(root,
    h('div', { class: 'lp' },
      h('header', { class: 'lp-top' },
        brand(),
        h('nav', { class: 'lp-nav', 'aria-label': 'Негізгі мәзір' }, links.map(([t, href, on]) => h('a', { href, class: on ? 'on' : null }, t))),
        h('div', { class: 'lp-tools' }, a11yButtons(), h('a', { class: 'lp-user', href: '#roles', 'aria-label': 'Кабинетке кіру', onclick: go('roles') }, icon('user')), menu)),
      h('main', { id: 'main' },
        h('section', { class: 'lp-hero' },
          h('div', { class: 'lp-copy' },
            h('h1', null, 'Әр баланың бойында — шексіз мүмкіндік бар'),
            h('span', { class: 'lp-swoosh', 'aria-hidden': 'true' }),
            h('p', { class: 'lp-lead' }, 'Әр баланың әлеуетін тануға, қолдауға және жан-жақты дамытуға арналған ортақ цифрлық кеңістік.'),
            h('div', { class: 'lp-cta' },
              h('a', { class: 'btn primary big', href: '#roles', onclick: go('roles') }, 'Мүмкіндіктер әлеміне өту', icon('arrow-right')),
              h('a', { class: 'btn outline big', href: '#about', onclick: go('about') }, icon('play'), 'Платформамен танысу'))),
          h('div', { class: 'lp-art' }, h('img', { src: '/img/hero.jpg', alt: 'Мұғалім, ата-аналар мен балалар мүмкіндіктер картасын бірге қарап отыр', width: 1120, height: 910, fetchpriority: 'high' }))),
        h('section', { class: 'lp-goal', id: 'roles', 'aria-labelledby': 'goal-h' },
          h('h2', { id: 'goal-h', class: 'lp-h2' }, 'Бір мақсат — ортақ қолдау'),
          h('div', { class: 'lp-cards' }, AUDIENCE.map(([role, ic, title, text, tone]) => h('a', { class: 'lp-card t-' + tone, href: '#/login/' + role },
            h('span', { class: 'lp-ic' }, icon(ic)),
            h('b', null, title, icon('chevron')),
            h('p', null, text),
            h('span', { class: 'lp-orn', 'aria-hidden': 'true' }))))),
        h('section', { class: 'lp-about', id: 'about', 'aria-labelledby': 'about-h' },
          h('h2', { id: 'about-h', class: 'lp-h2' }, 'Жеке әлеуетті дамыту маршруты'),
          h('ol', { class: 'lp-route' }, app.schema.ROUTE.map((s, i) => h('li', null, h('span', null, i + 1), h('b', null, s.title), h('small', null, s.text)))))),
      h('footer', { class: 'lp-foot' },
        h('div', { class: 'lp-steppe', 'aria-hidden': 'true' }),
        h('div', { class: 'lp-foot-in' }, brand(), h('p', null, 'Мүмкіндігіңді аш. Биікке өрле.')))));
}

function brand(href = '#/') {
  return h('a', { class: 'brand', href, 'aria-label': 'Өрле — басты бет' },
    h('img', { class: 'brand-logo', src: '/img/emblem.png', alt: '', width: 48, height: 48 }),
    h('span', null, h('b', null, 'ÓRLE'), h('small', null, 'Мүмкіндіктер картасы')));
}

function loginPage(role) {
  const r = ROLES[role];
  const login = input('login', '', { autocomplete: 'username', required: true, autocapitalize: 'none', spellcheck: 'false' });
  const pw = input('password', '', { type: 'password', autocomplete: 'current-password', required: true });
  const btn = h('button', { class: 'btn primary big', type: 'submit' }, 'Кіру', icon('arrow-right'));
  const form = h('form', { class: 'login-card rc-' + role, onsubmit: (e) => {
    e.preventDefault();
    busy(btn, async () => {
      await api('/login', { body: { login: login.value, password: pw.value, role } });
      app.me = await api('/me');
      location.hash = '#/';
      render();
    });
  } },
  h('a', { class: 'back', href: '#/' }, icon('arrow-left'), 'Рөлді өзгерту'),
  h('span', { class: 'rc-ic' }, icon(r.icon)),
  h('h1', null, r.title), h('p', { class: 'mut' }, r.sub),
  field('Логин', login), field('Құпиясөз', pw), btn,
  h('p', { class: 'mut small' }, role === 'specialist' ? 'Логин мен құпиясөзді мектеп әкімшілігі береді.' : 'Логин мен құпиясөзді мектептің әлеуметтік педагогі береді.'),
  app.demo?.demo ? h('div', { class: 'demo' }, h('b', null, 'Көрсетуге арналған аккаунттар'),
    h('div', { class: 'chips' }, app.demo.accounts[role].map((l) => h('button', { type: 'button', class: 'chip', onclick: () => { login.value = l; pw.value = app.demo.password; } }, l))),
    h('small', null, 'Құпиясөз: ', h('code', null, app.demo.password))) : null);
  fill(root, h('div', { class: 'login-page' }, h('header', { class: 'land-top' }, brand(), h('div', { class: 'land-tools' }, a11yButtons())), h('main', { id: 'main' }, form)));
  login.focus();
}

// ---------- Кабинет қаңқасы ----------
function navFor() {
  return app.me.role === 'student' ? STUDENT_NAV : app.me.role === 'parent' ? PARENT_NAV : SPECIALIST_NAV;
}
function buildShell() {
  const role = app.me.role;
  const nav = navFor();
  const roleLabel = role === 'specialist' ? subName(app.me.sub) : ROLES[role].title;
  const side = h('aside', { class: 'side' }, brand(),
    h('div', { class: 'me' }, avatar(app.me.name, role === 'specialist' ? 'violet' : role === 'parent' ? 'mint' : 'sun', 40), h('span', null, h('b', null, app.me.name), h('small', null, roleLabel))),
    h('nav', { class: 'side-nav', 'aria-label': 'Бөлімдер' }, nav.map(([k, t, i]) => h('a', { href: '#/' + k, 'data-nav': k }, icon(i), h('span', null, t)))),
    h('button', { class: 'side-out', type: 'button', onclick: logout }, icon('logout'), 'Шығу'));
  const top = h('header', { class: 'topbar' },
    h('div', { class: 'top-brand' }, brand()),
    h('span', { class: 'role-badge r-' + role }, icon(ROLES[role].icon), roleLabel),
    h('div', { class: 'top-tools' }, a11yButtons(), h('button', { class: 'icon-btn ai-btn', type: 'button', 'aria-label': 'ЖИ-көмекші', title: 'ЖИ-көмекші', onclick: () => openAI({ studentId: role === 'student' ? app.me.id : undefined }) }, icon('sparkle'))));
  const main = h('main', { id: 'main', class: 'main', tabindex: '-1' });
  const tabsKeys = role === 'student' ? STUDENT_TABS : role === 'parent' ? PARENT_TABS : SPECIALIST_TABS;
  const bottom = h('nav', { class: 'bottom', 'aria-label': 'Негізгі мәзір' }, tabsKeys.map(([k, t, i]) => h('a', { href: '#/' + k, 'data-nav': k }, icon(i), h('span', null, t))),
    h('button', { type: 'button', onclick: openMenu }, icon('menu'), h('span', null, 'Тағы')));
  fill(root, h('div', { class: 'shell role-' + role }, side, h('div', { class: 'content' }, top, main), bottom));
  return { main };
}
function openMenu() {
  const nav = navFor();
  const sheet = h('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === sheet) sheet.remove(); } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-label': 'Мәзір' }, h('span', { class: 'grab' }),
      h('div', { class: 'me' }, avatar(app.me.name, 'violet', 44), h('span', null, h('b', null, app.me.name), h('small', null, app.me.role === 'specialist' ? subName(app.me.sub) : ROLES[app.me.role].title))),
      h('nav', { class: 'sheet-nav' }, nav.map(([k, t, i]) => h('a', { href: '#/' + k, onclick: () => sheet.remove() }, icon(i), h('span', null, t)))),
      h('button', { class: 'btn ghost danger wide', type: 'button', onclick: logout }, icon('logout'), 'Шығу')));
  document.body.append(sheet);
}
function markNav(key) {
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const k = a.getAttribute('data-nav');
    const on = k === key || (key === 'student' && k === 'students');
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}
async function logout() {
  await api('/logout', { body: {} }).catch(() => {});
  app.me = null; shell = null;
  document.querySelector('.sheet-wrap')?.remove();
  location.hash = '#/';
  render();
}

// ---------- Қолжетімділік: ірі қаріп, дауыстап оқу ----------
function a11yButtons() {
  return [
    h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Қаріпті үлкейту', title: 'Ірі қаріп', 'aria-pressed': String(document.documentElement.classList.contains('big')), onclick: (e) => {
      const on = document.documentElement.classList.toggle('big');
      localStorage.setItem('mk_big', on ? '1' : '');
      e.currentTarget.setAttribute('aria-pressed', String(on));
    } }, icon('text-size')),
    h('button', { class: 'icon-btn speak', type: 'button', 'aria-label': 'Бетті дауыстап оқу', title: 'Дауыстап оқу', onclick: speak }, icon('volume')),
  ];
}
let speaking = false;
// Дауыстап оқу: алдымен сервердегі қазақ дауысы (Piper + ISSAI), болмаса браузер дауысы
let speechRun = 0;
let audio = null;
function chunks(text) {
  const parts = (text.match(/[^.!?…:;\n]+[.!?…:;]*/g) || [text]).map((x) => x.trim()).filter(Boolean);
  const out = [];
  let cur = '';
  for (const p of parts) {
    // Бірінші бөлік қысқа — дауыс тез басталсын; қалғаны ~200 таңба
    const max = out.length ? 160 : 60;
    if (cur && (cur + ' ' + p).length > max) { out.push(cur); cur = p; } else cur = cur ? cur + ' ' + p : p;
    while (cur.length > 260) { const k = cur.lastIndexOf(' ', 220); out.push(cur.slice(0, k > 0 ? k : 220)); cur = cur.slice(k > 0 ? k + 1 : 220); }
  }
  if (cur) out.push(cur);
  return out;
}
async function fetchVoice(text) {
  const r = await fetch('/api/tts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
  if (!r.ok) throw new Error(String(r.status));
  return URL.createObjectURL(await r.blob());
}
async function speak() {
  if (speaking) return stopSpeech();
  const main = document.getElementById('main');
  const text = (main?.innerText || '').replace(/[ \t]+/g, ' ').slice(0, 6000);
  if (!text.trim()) return;
  speaking = true;
  const run = ++speechRun;
  document.querySelectorAll('.speak').forEach((b) => b.classList.add('on'));
  toast('Дауыстап оқылуда. Тоқтату үшін қайта басыңыз');
  const list = chunks(text);
  try {
    // Алдағы 6 бөлікті алдын ала дайындаймыз — оқу үзілмейді
    const ready = [];
    const want = (i) => { if (i < list.length && !ready[i]) { ready[i] = fetchVoice(list[i]); ready[i].catch(() => {}); } };
    for (let i = 0; i < list.length; i++) {
      for (let k = i; k <= i + 6; k++) want(k);
      const url = await ready[i];
      if (run !== speechRun) return URL.revokeObjectURL(url);
      await new Promise((resolve, reject) => {
        audio = new Audio(url);
        audio.onended = resolve;
        audio.onerror = reject;
        audio.play().catch(reject);
      });
      URL.revokeObjectURL(url);
      if (run !== speechRun) return;
    }
    stopSpeech();
  } catch {
    if (run !== speechRun) return;
    audio = null;
    browserSpeak(text); // сервер дауысы жоқ болса
  }
}
function browserSpeak(text) {
  if (!('speechSynthesis' in window)) return stopSpeech();
  const u = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  const v = voices.find((x) => /^kk/i.test(x.lang)) || voices.find((x) => /^ru/i.test(x.lang));
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'kk-KZ';
  u.rate = 0.95;
  u.onend = stopSpeech;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
function stopSpeech() {
  speechRun++;
  if (audio) { audio.pause(); audio = null; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  speaking = false;
  document.querySelectorAll('.speak').forEach((b) => b.classList.remove('on'));
}

boot();
