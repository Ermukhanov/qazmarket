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
function landing() {
  document.title = 'MÜMKINDIK — Мүмкіндіктер картасы';
  const feats = [
    ['users', 'Үш рөл — бір мақсат', 'Оқушы, маман және ата-ана жеке кабинет арқылы бір баланың әлеуетін дамытуға қатысады.'],
    ['sparkle', 'Мәселеден емес, мүмкіндіктен бастау', 'Баланың күшті жақтары, қызығушылықтары және жеке ресурстары басты орында.'],
    ['route', 'Жеке даму маршруты', 'Әр балаға оның ерекшелігіне сай мақсат, әрекет және қолдау жүйесі.'],
    ['compass', 'Мамандар ынтымақтастығы', 'Әлеуметтік педагог, психолог және пән мұғалімі ортақ кеңістікте жұмыс істейді.'],
    ['chart', 'Даму динамикасының дәлелі', 'Баланың өзгерісі мен жеке ілгерілеуі жүйелі түрде тіркеледі.'],
  ];
  fill(root,
    h('div', { class: 'landing' },
      h('header', { class: 'land-top' }, brand(), h('div', { class: 'land-tools' }, a11yButtons())),
      h('main', { id: 'main' },
        h('section', { class: 'land-hero' },
          h('div', { class: 'land-copy' },
            h('p', { class: 'eyebrow' }, 'Мүмкіндіктер картасы'),
            h('h1', null, 'Әр баланың ', h('span', { class: 'hl' }, 'өз мүмкіндігі'), ' бар!'),
            h('p', { class: 'lead' }, 'Бала әлеуетін таны. Мүмкіндігін дамыт. Болашағына жол аш.'),
            h('p', { class: 'steps-line' }, ['Байқау', 'Анықтау', 'Дамыту', 'Қолдау', 'Нәтиже'].join(' · '))),
          h('div', { class: 'land-art', 'aria-hidden': 'true' }, heroArt())),
        h('section', { class: 'role-pick', 'aria-labelledby': 'rp' },
          h('h2', { id: 'rp' }, 'Жеке кабинетке кіру'),
          h('div', { class: 'role-cards' }, Object.entries(ROLES).map(([k, r]) => h('a', { class: 'role-card rc-' + k, href: '#/login/' + k },
            h('span', { class: 'rc-ic' }, icon(r.icon)), h('b', null, r.title), h('small', null, r.sub), h('p', null, r.text), h('span', { class: 'rc-go' }, 'Кіру', icon('arrow-right')))))),
        h('section', { class: 'land-route' }, h('h2', null, 'Жеке әлеуетті дамыту маршруты'),
          h('ol', { class: 'route-line' }, app.schema.ROUTE.map((s, i) => h('li', null, h('span', null, i + 1), h('b', null, s.title), h('small', null, s.text)))))),
      h('footer', { class: 'land-foot' }, h('p', null, 'MÜMKINDIK — баланың жеке әлеуетін анықтау, дамыту және жүзеге асыруға арналған үшжақты цифрлық экожүйе.'))));
}

// Нақты интерфейстің үлгісі (сурет емес): оқушы карточкасы қалай көрінетінін көрсетеді
function heroArt() {
  const rows = [['Шығармашылық', 85, 15, '#c04bd6'], ['Танымдық қабілет', 68, 13, '#6d5ce8'], ['Қарым-қатынас', 58, 18, '#2f8fe6'], ['Эмоциялық даму', 60, 15, '#e5484d']];
  return h('div', { class: 'preview' },
    h('div', { class: 'pv-card' },
      h('div', { class: 'pv-head' }, h('span', { class: 'pv-ava' }, 'АН'), h('div', null, h('b', null, 'Айбек, 5 сынып'), h('small', null, 'Даму жолы: Қолдау')), h('span', { class: 'pv-tag' }, '+15 апта сайын')),
      h('div', { class: 'pv-bars' }, rows.map(([t, v, d, c]) => h('div', { class: 'pv-row' },
        h('span', null, t), h('div', { class: 'pv-bar' }, h('i', { style: { width: v + '%', background: c } })), h('b', null, v + '%', h('em', null, '+' + d))))),
      h('div', { class: 'pv-next' }, icon('flag'), h('span', null, h('small', null, 'Ортақ мақсат'), h('b', null, 'Достарыммен еркін сөйлесу')))),
    h('div', { class: 'pv-chip c1' }, icon('heart'), 'Психологтан ұсыныс'),
    h('div', { class: 'pv-chip c2' }, icon('check'), 'Тапсырма орындалды'));
}

function brand(href = '#/') {
  return h('a', { class: 'brand', href }, h('span', { class: 'brand-mark' }, icon('logo')), h('span', null, h('b', null, 'MÜMKINDIK'), h('small', null, 'Мүмкіндіктер картасы')));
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
    'speechSynthesis' in window ? h('button', { class: 'icon-btn speak', type: 'button', 'aria-label': 'Бетті дауыстап оқу', title: 'Дауыстап оқу', onclick: speak }, icon('volume')) : null,
  ];
}
let speaking = false;
function speak() {
  if (speaking) return stopSpeech();
  const main = document.getElementById('main');
  const text = (main?.innerText || '').replace(/\s+/g, ' ').slice(0, 4000);
  if (!text) return;
  const u = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  const v = voices.find((x) => /^kk/i.test(x.lang)) || voices.find((x) => /^ru/i.test(x.lang));
  if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'kk-KZ';
  u.rate = 0.95;
  u.onend = stopSpeech;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
  speaking = true;
  document.querySelectorAll('.speak').forEach((b) => b.classList.add('on'));
  toast('Дауыстап оқылуда. Тоқтату үшін қайта басыңыз');
}
function stopSpeech() {
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  speaking = false;
  document.querySelectorAll('.speak').forEach((b) => b.classList.remove('on'));
}

boot();
