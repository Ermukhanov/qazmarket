// 2-профиль: МАМАН — «Даму және қолдау орталығы» (әлеуметтік педагог, педагог-психолог, пән мұғалімі)
import { h, fill, icon, api, toast, busy, modal, field, input, textarea, select, formData, when, dateOnly, empty , firstName } from './ui.js';
import { app } from './state.js';
import { avatar, devMap, trajectory, mapData, routeStepper, thread, pageHead, galleryPage, aiPage, authorLabel, subName, hub, onboarding } from './parts.js';
import { settings } from './parent.js';

export const SPECIALIST_NAV = [
  ['', 'Басты', 'home'], ['students', 'Оқушылар', 'users'], ['requests', 'Сұраулар', 'hand'], ['analytics', 'Аналитика', 'chart'],
  ['gallery', 'Галерея', 'image'], ['ai', 'ЖИ-көмекші', 'sparkle'], ['settings', 'Баптаулар', 'settings'],
];
export const SPECIALIST_TABS = [['', 'Басты', 'home'], ['students', 'Оқушылар', 'users'], ['requests', 'Сұраулар', 'hand'], ['gallery', 'Галерея', 'image']];

const SUB_INFO = {
  social: { tag: 'Негізгі үйлестіруші', notes: 'Әлеуметтік диагностика', text: 'Платформаның әлеуметтік қолдау және оқушының жеке ресурстарын анықтау бағыттарын басқарасыз.' },
  psych: { tag: 'Психологиялық қолдау', notes: 'Психологиялық бақылау', text: 'Баланың эмоционалдық жағдайын, психологиялық ресурстарын, қарым-қатынас ерекшеліктерін және өзін-өзі реттеу дағдыларын зерделейсіз.' },
  teacher: { tag: 'Оқу әлеуеті', notes: 'Оқу әлеуеті мен жетістіктері', text: 'Оқушының оқу үдерісіндегі қабілеттерін, қызығушылықтарын, жетістіктері мен жеке ерекшеліктерін бақылайсыз.' },
};

export async function specialistView(root, route) {
  const [page, id, tab] = route;
  if (page === 'gallery') return galleryPage(root);
  if (page === 'ai') return aiPage(root, {});
  if (page === 'settings') return settings(root);
  if (page === 'students') return studentsPage(root);
  if (page === 'student' && id) return studentCard(root, Number(id), tab || 'overview');
  if (page === 'requests' || page === 'help' || page === 'meetings') {
    const tab = page === 'requests' ? (route[1] || 'help') : page;
    const body = hub(root, { title: 'Сұраулар', sub: 'Оқушылардың көмек сұраулары және ата-аналардың кездесуге жазылуы.', base: 'requests', active: tab, tabs: [['help', 'Көмек сұраулары', 'hand'], ['meetings', 'Кездесулер', 'calendar']] });
    return tab === 'meetings' ? meetingsPage(body) : helpPage(body);
  }
  if (page === 'analytics' || page === 'audit') {
    const tab = page === 'audit' ? 'audit' : (route[1] || 'stats');
    const body = hub(root, { title: 'Аналитика', sub: 'Топтық көрсеткіштер және өзгерістер журналы.', base: 'analytics', active: tab, tabs: [['stats', 'Даму аналитикасы', 'chart'], ['team', 'Мамандар', 'users'], ['audit', 'Өзгерістер журналы', 'shield']] });
    return tab === 'audit' ? auditPage(body) : tab === 'team' ? staffPage(body) : analyticsPage(body);
  }
  return home(root);
}

function goalBanner() {
  return h('section', { class: 'goal-banner' }, h('span', { class: 'gb-ic' }, icon('target')), h('div', null, h('b', null, 'Платформаның мақсаты'), h('p', null, app.schema.GOAL_TEXT.replace(/^Мақсаты:\s*/, ''))));
}

async function home(root) {
  const [students, help, meetings, stats] = await Promise.all([api('/students'), api('/help'), api('/meetings'), api('/analytics')]);
  const info = SUB_INFO[app.me.sub];
  const open = help.filter((x) => x.status === 'open');
  const mine = open.filter((x) => x.to_sub === app.me.sub);
  const active = stats.goals.find((g) => g.status === 'active')?.n || 0;
  fill(root,
    h('section', { class: 'hello' }, avatar(app.me.name, 'violet', 56),
      h('div', null, h('h1', { tabindex: '-1' }, 'Қош келдіңіз, ' + firstName(app.me.name) + '!'), h('p', { class: 'mut' }, subName(app.me.sub) + ' · ' + info.tag))),
    goalBanner(),
    app.me.pending_staff ? h('a', { class: 'next-card', href: '#/analytics/team' }, h('span', { class: 'next-ic' }, icon('user-plus')), h('span', null, h('small', null, 'Жаңа маман'), h('b', null, app.me.pending_staff + ' маман растауды күтуде'), h('span', { class: 'mut' }, 'Әріптесіңізді танысаңыз — растаңыз.')), icon('arrow-right')) : null,
    onboarding('specialist', [['Оқушы қосып, ата-анасына аккаунт ашыңыз', '#/students'], ['Оқушы картасынан оның жазғанын қараңыз', students[0] ? '#/student/' + students[0].id + '/filled' : '#/students'], ['Даму картасына бағалау енгізіңіз', students[0] ? '#/student/' + students[0].id + '/growth' : '#/students']]),
    h('div', { class: 'stats' },
      stat('users', students.length, 'Оқушылар', '#/students'),
      stat('hand', mine.length, 'Маған көмек сұрауы', '#/requests/help', mine.length ? 'hot' : ''),
      stat('calendar', meetings.length, 'Кездесулер', '#/requests/meetings'),
      stat('flag', active, 'Белсенді мақсаттар', '#/analytics')),
    h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Назар аударатын оқушылар'), h('a', { class: 'link', href: '#/students' }, 'Барлығы')),
      students.length ? h('ul', { class: 'list' }, students.slice().sort((a, b) => (b.open_help - a.open_help) || ((a.last_mood || 3) - (b.last_mood || 3))).slice(0, 5).map(studentRow)) : empty('Оқушы әлі қосылмаған.', 'users')));
}
function stat(ic, n, label, href, cls = '') {
  return h('a', { class: 'stat ' + cls, href }, h('span', { class: 'stat-ic' }, icon(ic)), h('b', null, n), h('small', null, label));
}
const MOOD_T = () => app.schema.MOODS;
function studentRow(s) {
  return h('li', null, h('a', { href: '#/student/' + s.id }, avatar(s.name, null, 40),
    h('span', null, h('b', null, s.name), h('small', null, [s.grade && s.grade + ' сынып', 'Маршрут: ' + app.schema.ROUTE[s.route_stage - 1].title].filter(Boolean).join(' · '))),
    h('span', { class: 'row-tags' },
      s.open_help ? h('span', { class: 'pill st-new' }, icon('hand'), s.open_help) : null,
      s.last_mood ? h('span', { class: 'mood-dot m' + s.last_mood, title: 'Соңғы көңіл күйі: ' + MOOD_T()[s.last_mood] }, icon('mood-' + s.last_mood)) : null)));
}

async function studentsPage(root) {
  const students = await api('/students');
  const search = input('q', '', { type: 'search', placeholder: 'Аты-жөні немесе сынып бойынша іздеу…', 'aria-label': 'Іздеу' });
  const list = h('ul', { class: 'list big-list' });
  const draw = () => {
    const q = search.value.toLowerCase();
    const shown = students.filter((s) => !q || s.name.toLowerCase().includes(q) || String(s.grade || '').includes(q));
    fill(list, shown.length ? shown.map(studentRow) : h('li', null, empty('Оқушы табылмады.', 'users')));
  };
  search.addEventListener('input', draw);
  fill(root, pageHead('Оқушылар базасы', 'Оқушылар тізімі, жеке профильдер мен даму карталары.', h('button', { class: 'btn primary', type: 'button', onclick: addStudent }, icon('plus'), 'Оқушы қосу')),
    h('section', { class: 'card' }, search, list));
  draw();
}

function credsBox(title, c) {
  return h('div', { class: 'creds' }, h('b', null, title), h('div', null, 'Логин: ', h('code', null, c.login)), h('div', null, 'Құпиясөз: ', h('code', null, c.password)));
}
function addStudent() {
  const name = input('name', '', { required: true, placeholder: 'Айбек Нұрланұлы' });
  const grade = input('grade', '', { placeholder: '5' });
  const parent = input('parentName', '', { placeholder: 'Гүлнар Нұрланқызы' });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, icon('plus'), 'Қосу');
  const form = h('form', { class: 'form', onsubmit: (e) => {
    e.preventDefault();
    busy(btn, async () => {
      const r = await api('/students', { body: formData(form) });
      fill(m.panel.querySelector('.modal-body'),
        h('p', null, 'Аккаунттар дайын. Деректерді жазып алыңыз немесе басып шығарыңыз — құпиясөз қайта көрсетілмейді.'),
        credsBox('Оқушы: ' + name.value, r.student), r.parent ? credsBox('Ата-ана: ' + parent.value, r.parent) : null,
        h('div', { class: 'row' }, h('button', { class: 'btn ghost', type: 'button', onclick: () => window.print() }, icon('print'), 'Басып шығару'), h('a', { class: 'btn primary', href: '#/student/' + r.student.id, onclick: () => m.close() }, 'Оқушы картасына өту')));
    });
  } }, field('Оқушының аты-жөні', name), field('Сыныбы', grade), field('Ата-анасының аты-жөні', parent, 'Толтырсаңыз, ата-анаға да жеке аккаунт ашылады'), btn);
  const m = modal('Жаңа оқушы', form);
}

// ---------- Оқушы картасы ----------
const TABS = [
  ['overview', 'Шолу', 'eye'], ['filled', 'Оқушы жазғаны', 'pen'], ['growth', 'Даму және жоспар', 'map'],
  ['care', 'Тапсырма және көңіл күй', 'list'], ['family', 'Отбасы', 'home'], ['notes', 'Жазбалар', 'lock'], ['chat', 'Хабарлар', 'chat'],
];
async function studentCard(root, id, tab) {
  const data = await api('/student/' + id);
  const reload = () => studentCard(root, id, tab);
  const st = data.student, p = data.sections.page || {};
  const tabs = h('nav', { class: 'tabs', 'aria-label': 'Оқушы картасының бөлімдері' }, TABS.map(([k, t, i]) => h('a', { href: `#/student/${id}/${k}`, 'aria-current': k === ({ map: 'growth', plan: 'growth', tasks: 'care', mood: 'care' }[tab] || tab) ? 'page' : null }, icon(i), h('span', null, k === 'notes' ? SUB_INFO[app.me.sub].notes : t))));
  const body = h('div', { class: 'tab-body' });
  fill(root,
    h('a', { class: 'back', href: '#/students' }, icon('arrow-left'), 'Оқушылар базасы'),
    h('section', { class: 'student-head card' }, avatar(st.name, p.avatar, 64),
      h('div', null, h('h1', { tabindex: '-1' }, st.name), h('p', { class: 'mut' }, [st.grade && st.grade + ' сынып', 'Логин: ' + st.login, data.parents?.length ? 'Ата-ана: ' + data.parents.map((x) => x.name).join(', ') : 'Ата-ана аккаунты жоқ'].filter(Boolean).join(' · ')), p.motto ? h('p', { class: 'motto' }, '«' + p.motto + '»') : null),
      h('button', { class: 'btn ghost', type: 'button', onclick: () => import('./parts.js').then((m) => m.openAI({ studentId: id })) }, icon('sparkle'), 'ЖИ-дан кеңес')),
    tabs, body);
  const alias = { map: 'growth', plan: 'growth', tasks: 'care', mood: 'care' };
  const key = alias[tab] || tab;
  if (key === 'growth') { const a = h('div'), b = h('div'); body.append(a, b); map(a, data, reload); plan(b, data, reload); return; }
  if (key === 'care') { const a = h('div'), b = h('div'); body.append(a, b); mood(a, data, reload); tasks(b, data, reload); return; }
  const T = { overview, filled, family, notes, chat }[key] || overview;
  T(body, data, reload);
}

function overview(el, data, reload) {
  const st = data.student;
  const lastMood = data.moods?.[0];
  const openHelp = (data.help || []).filter((x) => x.status === 'open');
  fill(el,
    h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Жеке әлеуетті дамыту маршруты'), h('small', { class: 'mut' }, 'Кезеңді басып өзгертуге болады')),
      routeStepper(st.route_stage, async (n) => { await api(`/student/${st.id}/route`, { method: 'PATCH', body: { stage: n } }); toast('Маршрут кезеңі: ' + app.schema.ROUTE[n - 1].title); reload(); })),
    h('div', { class: 'stats' },
      stat('smile', lastMood ? MOOD_T()[lastMood.mood] : '—', 'Соңғы көңіл күйі', `#/student/${st.id}/care`),
      stat('hand', openHelp.length, 'Ашық көмек сұрауы', `#/student/${st.id}/care`, openHelp.length ? 'hot' : ''),
      stat('list', data.tasks.filter((t) => t.status !== 'done').length, 'Орындалмаған тапсырма', `#/student/${st.id}/care`),
      stat('flag', data.goals.filter((g) => g.status === 'active').length, 'Белсенді мақсат', `#/student/${st.id}/growth`)),
    devMap(data.assessments, { title: 'Жеке әлеует картасы', center: 'Оқушының әлеуеті' }));
}

function filled(el, data) {
  const S = app.schema.STUDENT_SECTIONS;
  const read = (k) => {
    const def = S[k], cur = data.sections[k];
    if (!cur) return empty('Оқушы бұл бөлімді әлі толтырмаған.', 'pen');
    if (def.list) return cur.items?.length ? h('ul', { class: 'list' }, cur.items.map((it) => h('li', null, h('span', { class: 'li' }, icon('trophy'), h('span', null, h('b', null, it.title), h('small', null, [it.kind, it.date && dateOnly(it.date)].filter(Boolean).join(' · '))))))) : empty('Жетістік жоқ.', 'trophy');
    const rows = def.fields.filter((f) => cur[f.key]);
    return [h('dl', { class: 'kv' }, rows.map((f) => [h('dt', null, f.label), h('dd', null, cur[f.key])])), h('small', { class: 'mut' }, 'Жаңартылды: ' + when(cur._updated))];
  };
  fill(el, h('p', { class: 'note' }, icon('info'), 'Бұл бөлімдерді оқушы өз кабинетінде толтырады. Оқушының өз пікірі мен таңдауы — жеке әлеуетті анықтаудың негізі.'),
    h('div', { class: 'grid-2' }, Object.keys(S).map((k) => h('section', { class: 'card' }, h('h3', null, icon(S[k].icon), ' ', S[k].title), read(k)))));
}

function map(el, data, reload) {
  const dirs = app.schema.DIRECTIONS;
  const md = mapData(data.assessments);
  const dir = select('direction', Object.entries(dirs).map(([k, d]) => [k, d.title]), app.me.sub === 'psych' ? 'emotional' : app.me.sub === 'teacher' ? 'cognitive' : 'social');
  const score = h('input', { type: 'range', name: 'score', min: 0, max: 100, step: 5, value: 50 });
  const out = h('output', { class: 'range-out' }, '50%');
  const syncScore = () => { const v = md[dir.value].last; if (v != null) score.value = v; out.textContent = score.value + '%'; };
  score.addEventListener('input', () => { out.textContent = score.value + '%'; });
  dir.addEventListener('change', syncScore); syncScore();
  const note = input('note', '', { placeholder: 'Мысалы: Аралық бақылау, топтық жұмыста белсенді' });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, icon('check'), 'Бағалауды сақтау');
  const form = h('form', { class: 'form card', onsubmit: (e) => {
    e.preventDefault();
    busy(btn, async () => { await api(`/student/${data.student.id}/assess`, { body: { direction: dir.value, score: Number(score.value), note: note.value } }); toast('Даму картасы жаңартылды'); reload(); });
  } }, h('h3', null, 'Бағалау енгізу'), h('div', { class: 'grid-2' }, field('Бағыт', dir), h('div', { class: 'field' }, h('label', null, 'Деңгей'), h('div', { class: 'range' }, score, out))), field('Түсініктеме', note), btn);
  fill(el, devMap(data.assessments, { title: 'Жеке әлеует картасы', center: 'Оқушының әлеуеті' }), form,
    h('section', { class: 'card' }, h('h3', null, 'Даму траекториясы'), trajectory(data.assessments)),
    h('section', { class: 'card' }, h('h3', null, 'Бағалау тарихы'), data.assessments.length ? h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, ['Күні', 'Бағыт', 'Деңгей', 'Кім', 'Түсініктеме'].map((t) => h('th', null, t)))),
      h('tbody', null, data.assessments.slice().reverse().map((a) => h('tr', null, h('td', null, when(a.created_at)), h('td', null, dirs[a.direction].title), h('td', null, a.score + '%'), h('td', null, authorLabel(a.author)), h('td', null, a.note || '')))))) : empty('Әзірге бағалау жоқ.', 'chart')));
}

function plan(el, data, reload) {
  const R = app.schema.GOAL_ROLES;
  const title = input('title', '', { required: true, placeholder: 'Мысалы: Мен достарыммен еркін сөйлескім келеді' });
  const dir = select('direction', [['', '— Бағыт —'], ...Object.entries(app.schema.DIRECTIONS).map(([k, d]) => [k, d.title])], '');
  const deadline = input('deadline', '', { type: 'date' });
  const acts = Object.fromEntries(Object.entries(R).map(([k, t]) => [k, textarea('a_' + k, '', { rows: 2, placeholder: t + ' не істейді?' })]));
  const btn = h('button', { class: 'btn primary', type: 'submit' }, icon('plus'), 'Мақсат қосу');
  const form = h('form', { class: 'form card', onsubmit: (e) => {
    e.preventDefault();
    busy(btn, async () => {
      await api(`/student/${data.student.id}/goals`, { body: { title: title.value, direction: dir.value, deadline: deadline.value, actions: Object.fromEntries(Object.entries(acts).map(([k, t]) => [k, t.value])) } });
      toast('Мақсат қосылды. Оны оқушы мен ата-ана да көреді'); reload();
    });
  } }, h('h3', null, 'Жаңа ортақ мақсат'), h('p', { class: 'mut' }, 'Бір мақсат — әр қатысушының өз әрекеті. Оқушы өз әрекетін, ата-ана өзінікін көреді.'),
  field('Мақсат (оқушының қатысуымен)', title), h('div', { class: 'grid-2' }, field('Даму бағыты', dir), field('Орындау мерзімі', deadline)),
  h('div', { class: 'grid-2' }, Object.entries(acts).map(([k, t]) => field(R[k], t))), btn);
  fill(el,
    h('section', { class: 'card' }, h('h3', null, 'Мақсаттар және әрекеттер'), data.goals.length ? data.goals.map((g) => goalCard(g, reload)) : empty('Әзірге мақсат жоқ.', 'flag')),
    form);
}
function goalCard(g, reload) {
  const R = app.schema.GOAL_ROLES;
  const result = textarea('result', g.result, { rows: 2, placeholder: 'Нәтижені бағалау…' });
  return h('article', { class: 'goal ' + g.status },
    h('div', { class: 'task-top' }, h('b', null, g.title), h('span', { class: 'pill ' + (g.status === 'done' ? 'st-done' : 'st-doing') }, g.status === 'done' ? 'Орындалды' : 'Белсенді')),
    h('small', { class: 'mut' }, [g.direction && app.schema.DIRECTIONS[g.direction].title, g.deadline && dateOnly(g.deadline) + ' дейін', authorLabel(g.author)].filter(Boolean).join(' · ')),
    h('table', { class: 'acts' }, h('tbody', null, Object.entries(g.actions).map(([k, v]) => h('tr', null, h('th', null, R[k]), h('td', null, v))))),
    g.status === 'active' ? h('div', { class: 'row' }, result, h('button', { class: 'btn primary', type: 'button', onclick: (e) => busy(e.currentTarget, async () => { await api('/goals/' + g.id, { method: 'PATCH', body: { status: 'done', result: result.value } }); toast('Мақсат орындалды деп белгіленді'); reload(); }) }, icon('check'), 'Орындалды'))
      : g.result ? h('p', { class: 'answer' }, icon('trophy'), g.result) : null);
}

function tasks(el, data, reload) {
  const kind = select('kind', app.schema.TASK_KINDS, app.me.sub === 'psych' ? 'Психолог ұсынған тапсырма' : app.me.sub === 'teacher' ? 'Деңгейлік тапсырма' : 'Әлеуметтік дағды жаттығуы');
  const title = input('title', '', { required: true });
  const body = textarea('body', '', { rows: 3, placeholder: 'Тапсырманы оқушыға түсінікті, қысқа сөйлеммен жазыңыз' });
  const due = input('due', '', { type: 'date' });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, icon('plus'), 'Тапсырма беру');
  const form = h('form', { class: 'form card', onsubmit: (e) => {
    e.preventDefault();
    busy(btn, async () => { await api(`/student/${data.student.id}/tasks`, { body: { kind: kind.value, title: title.value, body: body.value, due: due.value } }); toast('Тапсырма берілді'); reload(); });
  } }, h('h3', null, 'Жеке даму тапсырмасы'), h('div', { class: 'grid-2' }, field('Түрі', kind), field('Мерзімі', due)), field('Атауы', title), field('Сипаттамасы', body), btn);
  const ST = { new: 'Жаңа', doing: 'Орындап жатыр', done: 'Орындалды' };
  fill(el, form, h('section', { class: 'card' }, h('h3', null, 'Берілген тапсырмалар'), data.tasks.length ? data.tasks.map((t) => h('article', { class: 'task' },
    h('div', { class: 'task-top' }, h('b', null, t.title), h('span', { class: 'pill st-' + t.status }, ST[t.status])),
    h('small', { class: 'mut' }, [t.kind, authorLabel(t.author), t.due && dateOnly(t.due) + ' дейін'].filter(Boolean).join(' · ')),
    t.body ? h('p', null, t.body) : null, t.answer ? h('p', { class: 'answer' }, icon('chat'), h('span', null, h('b', null, 'Оқушының жауабы: '), t.answer)) : null)) : empty('Тапсырма жоқ.', 'list')));
}

function mood(el, data, reload) {
  const moods = data.moods || [];
  const M = MOOD_T();
  fill(el,
    h('section', { class: 'card' }, h('h3', null, 'Эмоциялық жағдай динамикасы'), moods.length ? [
      h('div', { class: 'mood-hist' }, moods.slice(0, 21).reverse().map((m) => h('div', { class: 'mh m' + m.mood, title: M[m.mood] }, icon('mood-' + m.mood), h('small', null, when(m.created_at))))),
      h('ul', { class: 'list' }, moods.filter((m) => m.feeling || m.joy || m.need_help).slice(0, 8).map((m) => h('li', null, h('span', { class: 'li' }, icon('mood-' + m.mood), h('span', null, h('b', null, M[m.mood] + ' · ' + when(m.created_at)), h('small', null, [m.feeling, m.joy && 'Қуаныш: ' + m.joy, m.need_help && 'Көмек: ' + m.need_help].filter(Boolean).join(' · '))))))),
    ] : empty('Оқушы әлі көңіл күйін жазбаған.', 'smile')),
    h('section', { class: 'card' }, h('h3', null, 'Көмек сұраулары'), (data.help || []).length ? data.help.map((r) => helpItem(r, reload)) : empty('Сұрау жоқ.', 'hand')));
}
function helpItem(r, reload, withName) {
  const reply = textarea('reply', '', { rows: 2, placeholder: 'Оқушыға жауап…' });
  return h('article', { class: 'req ' + r.status },
    h('div', { class: 'task-top' }, h('b', null, (withName ? r.student_name + ' · ' : '') + (r.kind || 'Сұрау') + ' → ' + subName(r.to_sub)), h('span', { class: 'pill ' + (r.status === 'open' ? 'st-new' : 'st-done') }, r.status === 'open' ? 'Ашық' : 'Жауап берілді')),
    h('p', null, r.message), h('small', { class: 'mut' }, when(r.created_at)),
    r.reply ? h('p', { class: 'answer' }, icon('chat'), r.reply)
      : h('div', { class: 'row' }, reply, h('button', { class: 'btn primary', type: 'button', onclick: (e) => busy(e.currentTarget, async () => { await api('/help/' + r.id, { method: 'PATCH', body: { reply: reply.value } }); toast('Жауап жіберілді'); reload(); }) }, icon('send'), 'Жауап беру')),
    withName ? h('a', { class: 'link', href: '#/student/' + r.student_id + '/care' }, 'Оқушы картасы →') : null);
}

function family(el, data, reload) {
  const st = data.student;
  const rec = textarea('text', '', { rows: 3, placeholder: 'Мысалы: Баланың өз бетінше шешім қабылдауына мүмкіндік беріңіз…' });
  const rbtn = h('button', { class: 'btn primary', type: 'submit' }, icon('send'), 'Ұсыныс жіберу');
  const kind = select('kind', app.schema.MEETING_KINDS, app.schema.MEETING_KINDS[0]);
  const when_at = input('when_at', '', { type: 'datetime-local', required: true });
  const mtitle = input('title', '', { placeholder: 'Кездесу тақырыбы' });
  const mbtn = h('button', { class: 'btn primary', type: 'submit' }, icon('calendar'), 'Кездесу белгілеу');
  const ST = { requested: ['Ата-ана сұрады', 'st-new'], scheduled: ['Бекітілді', 'st-doing'], done: ['Өтті', 'st-done'], cancelled: ['Болдырмады', 'st-off'] };
  fill(el,
    h('div', { class: 'grid-2' },
      h('form', { class: 'form card', onsubmit: (e) => { e.preventDefault(); busy(rbtn, async () => { await api(`/student/${st.id}/recommend`, { body: { text: rec.value } }); toast('Ұсыныс ата-анаға жіберілді'); reload(); }); } },
        h('h3', null, 'Отбасылық қолдау ұсынысы'), field('Ұсыныс', rec), rbtn),
      h('form', { class: 'form card', onsubmit: (e) => { e.preventDefault(); busy(mbtn, async () => { await api(`/student/${st.id}/meetings`, { body: { kind: kind.value, when_at: when_at.value, title: mtitle.value } }); toast('Кездесу белгіленді'); reload(); }); } },
        h('h3', null, 'Кездесу кестесі'), h('div', { class: 'grid-2' }, field('Түрі', kind), field('Уақыты', when_at)), field('Тақырыбы', mtitle), mbtn)),
    h('section', { class: 'card' }, h('h3', null, 'Кездесулер'), data.meetings?.length ? data.meetings.map((m) => h('article', { class: 'meet' },
      h('div', { class: 'task-top' }, h('b', null, m.title), h('span', { class: 'pill ' + ST[m.status][1] }, ST[m.status][0])),
      h('small', { class: 'mut' }, [m.kind, m.with_sub && subName(m.with_sub), m.when_at && dateOnly(m.when_at), authorLabel(m.author)].filter(Boolean).join(' · ')), m.note ? h('p', null, m.note) : null,
      meetActions(m, reload))) : empty('Кездесу жоқ.', 'calendar')),
    h('div', { class: 'grid-2' },
      h('section', { class: 'card' }, h('h3', null, 'Отбасылық даму күнделігі'), data.diary?.length ? h('div', { class: 'timeline' }, data.diary.map((d) => h('article', null, h('span', { class: 'tl-dot' }), h('div', null, h('small', { class: 'mut' }, d.kind + ' · ' + when(d.created_at)), h('p', null, d.text))))) : empty('Ата-ана әлі жазба қалдырмаған.', 'book')),
      h('section', { class: 'card' }, h('h3', null, 'Жіберілген ұсыныстар'), data.recommendations?.length ? data.recommendations.map((r) => h('article', { class: 'rec-item' }, h('p', null, r.text), h('small', { class: 'mut' }, authorLabel(r.author) + ' · ' + when(r.created_at)))) : empty('Ұсыныс жоқ.', 'heart'))),
    h('section', { class: 'card' }, h('h3', null, 'Аккаунттар'), h('p', { class: 'mut' }, 'Оқушы немесе ата-ана құпиясөзін ұмытса, жаңасын жасаңыз.'),
      h('div', { class: 'row wrap' }, resetBtn(st.id, 'Оқушы: ' + st.name), (data.parents || []).map((p) => resetBtn(p.id, 'Ата-ана: ' + p.name)))));
}
function meetActions(m, reload) {
  const set = (status) => (e) => busy(e.currentTarget, async () => { await api('/meetings/' + m.id, { method: 'PATCH', body: { status, when_at: picker?.value } }); reload(); });
  const picker = m.status === 'requested' ? input('when_at', '', { type: 'datetime-local', 'aria-label': 'Уақыты' }) : null;
  if (m.status === 'requested') return h('div', { class: 'row' }, picker, h('button', { class: 'btn primary small', type: 'button', onclick: set('scheduled') }, 'Бекіту'), h('button', { class: 'btn ghost small', type: 'button', onclick: set('cancelled') }, 'Бас тарту'));
  if (m.status === 'scheduled') return h('div', { class: 'row' }, h('button', { class: 'btn ghost small', type: 'button', onclick: set('done') }, icon('check'), 'Өтті'), h('button', { class: 'btn ghost small', type: 'button', onclick: set('cancelled') }, 'Болдырмау'));
  return null;
}
function resetBtn(uid, label) {
  return h('button', { class: 'btn ghost', type: 'button', onclick: (e) => {
    if (!confirm(label + ' — жаңа құпиясөз жасаймыз ба? Ескісі жұмыс істемей қалады.')) return;
    busy(e.currentTarget, async () => { const r = await api(`/users/${uid}/reset`, { body: {} }); modal('Жаңа құпиясөз', credsBox(label, r)); });
  } }, icon('key'), label);
}

function notes(el, data, reload) {
  const K = app.schema.NOTE_KINDS[app.me.sub];
  const kind = select('kind', K.kinds, K.kinds[0]);
  const text = textarea('text', '', { rows: 4 });
  const vis = select('visibility', [['own', 'Тек ' + subName(app.me.sub).toLowerCase() + 'ке (құпия)'], ['team', 'Барлық мамандарға']], K.visibility);
  const btn = h('button', { class: 'btn primary', type: 'submit' }, icon('lock'), 'Жазбаны сақтау');
  const form = h('form', { class: 'form card', onsubmit: (e) => {
    e.preventDefault();
    busy(btn, async () => { await api(`/student/${data.student.id}/notes`, { body: { kind: kind.value, text: text.value, visibility: vis.value } }); toast('Жазба сақталды'); reload(); });
  } }, h('h3', null, SUB_INFO[app.me.sub].notes), h('div', { class: 'grid-2' }, field('Жазба түрі', kind), field('Кім көреді?', vis)), field('Мазмұны', text), btn);
  fill(el, h('p', { class: 'note warn' }, icon('lock'), 'Психологиялық диагностика, отбасылық жағдай және жеке кеңес жазбалары тек тиісті маманға қолжетімді. Оқушы мен ата-ана жазбаларды көрмейді.'), form,
    h('section', { class: 'card' }, h('h3', null, 'Жазбалар'), data.notes?.length ? h('div', { class: 'timeline' }, data.notes.map((n) => h('article', null, h('span', { class: 'tl-dot' }),
      h('div', null, h('small', { class: 'mut' }, [n.kind, authorLabel(n.author), when(n.created_at)].join(' · '), ' ', h('span', { class: 'tag' }, n.visibility === 'own' ? icon('lock') : icon('users'), n.visibility === 'own' ? 'құпия' : 'командаға')), h('p', null, n.text))))) : empty('Жазба жоқ.', 'lock')));
}

function chat(el, data, reload) {
  fill(el, h('p', { class: 'note' }, icon('eye'), '«Тек мамандар» хабарламасын оқушы мен ата-ана көрмейді. «Ата-ана және мамандар» — оқушы көрмейді.'), h('section', { class: 'card' }, thread(data.student.id, data.messages, reload)));
}

// ---------- басқа беттер ----------
async function helpPage(root) {
  const list = await api('/help');
  const reload = () => helpPage(root);
  const open = list.filter((r) => r.status === 'open');
  fill(root, pageHead('Көмек сұраулары', 'Оқушылардың «Маған қолдау керек» бөлімінен келген сұраулары. Алдымен сізге жіберілгендері.'),
    h('section', { class: 'card' }, h('h3', null, 'Ашық', h('span', { class: 'count' }, open.length)), open.length ? open.map((r) => helpItem(r, reload, true)) : empty('Ашық сұрау жоқ. Керемет!', 'check')),
    h('section', { class: 'card' }, h('h3', null, 'Жауап берілген'), list.filter((r) => r.status !== 'open').slice(0, 30).map((r) => helpItem(r, reload, true))));
}

async function meetingsPage(root) {
  const list = await api('/meetings');
  const reload = () => meetingsPage(root);
  fill(root, pageHead('Кездесулер', 'Ата-аналардың кездесуге сұраулары және бекітілген кездесулер.'),
    h('section', { class: 'card' }, list.length ? list.map((m) => h('article', { class: 'meet' },
      h('div', { class: 'task-top' }, h('b', null, m.student_name + ' · ' + m.title), h('span', { class: 'pill ' + (m.status === 'requested' ? 'st-new' : 'st-doing') }, m.status === 'requested' ? 'Сұрау' : 'Бекітілді')),
      h('small', { class: 'mut' }, [m.kind, m.with_sub && subName(m.with_sub), m.when_at && dateOnly(m.when_at)].filter(Boolean).join(' · ')), m.note ? h('p', null, m.note) : null,
      meetActions(m, reload), h('a', { class: 'link', href: `#/student/${m.student_id}/family` }, 'Оқушы картасы →'))) : empty('Жоспарланған кездесу жоқ.', 'calendar')));
}

async function analyticsPage(root) {
  const a = await api('/analytics');
  const dirs = app.schema.DIRECTIONS;
  const first = Object.fromEntries(a.first.map((x) => [x.direction, Math.round(x.avg)]));
  const last = Object.fromEntries(a.latest.map((x) => [x.direction, Math.round(x.avg)]));
  const moodTotal = a.moods.reduce((s, m) => s + m.n, 0) || 1;
  const M = MOOD_T();
  const n = (arr, k, v) => arr.find((x) => x[k] === v)?.n || 0;
  fill(root, pageHead('Даму аналитикасы', 'Топтық көрсеткіштер. Топтық есептерде жеке деректер ашылмайды.', h('button', { class: 'btn ghost', type: 'button', onclick: () => window.print() }, icon('print'), 'Есепті басып шығару')),
    h('div', { class: 'stats' },
      stat('users', a.students, 'Оқушылар', '#/students'),
      stat('flag', n(a.goals, 'status', 'done') + ' / ' + (n(a.goals, 'status', 'done') + n(a.goals, 'status', 'active')), 'Орындалған мақсаттар', '#/students'),
      stat('list', n(a.tasks, 'status', 'done') + ' / ' + a.tasks.reduce((s, t) => s + t.n, 0), 'Орындалған тапсырмалар', '#/students'),
      stat('hand', a.help, 'Ашық көмек сұрауы', '#/requests/help', a.help ? 'hot' : '')),
    h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Бағыттар бойынша орташа деңгей'), h('div', { class: 'legend' }, h('span', { class: 'lg first' }, 'Бастапқы'), h('span', { class: 'lg last' }, 'Қазір'))),
      Object.keys(last).length ? h('div', { class: 'bars dual' }, Object.entries(dirs).map(([k, d]) => h('div', { class: 'bar-row' }, h('span', null, d.title),
        h('div', { class: 'bar two' }, h('i', { class: 'f', style: { width: (first[k] || 0) + '%' } }), h('i', { style: { width: (last[k] || 0) + '%' } })),
        h('b', null, last[k] != null ? last[k] + '%' : '—', first[k] != null && last[k] != null && last[k] !== first[k] ? h('span', { class: 'delta ' + (last[k] > first[k] ? 'up' : 'down') }, (last[k] > first[k] ? '+' : '') + (last[k] - first[k])) : null)))) : empty('Бағалау әлі енгізілмеген.', 'chart')),
    h('div', { class: 'grid-2' },
      h('section', { class: 'card' }, h('h3', null, 'Көңіл күй (соңғы 14 күн)'), a.moods.length ? h('div', { class: 'bars' }, [5, 4, 3, 2, 1].map((v) => h('div', { class: 'bar-row' }, h('span', { class: 'li' }, icon('mood-' + v), M[v]), h('div', { class: 'bar mood' + v }, h('i', { style: { width: Math.round(n(a.moods, 'mood', v) / moodTotal * 100) + '%' } })), h('b', null, n(a.moods, 'mood', v))))) : empty('Дерек жоқ.', 'smile')),
      h('section', { class: 'card' }, h('h3', null, 'Маршрут кезеңдері'), h('div', { class: 'bars' }, app.schema.ROUTE.map((r, i) => h('div', { class: 'bar-row' }, h('span', null, (i + 1) + '. ' + r.title), h('div', { class: 'bar' }, h('i', { style: { width: Math.round(n(a.route, 'stage', i + 1) / Math.max(1, a.students) * 100) + '%' } })), h('b', null, n(a.route, 'stage', i + 1))))))));
}

async function staffPage(root) {
  const list = await api('/staff');
  const reload = async () => { app.me = await api('/me'); staffPage(root); };
  const pending = list.filter((x) => x.status === 'pending');
  const active = list.filter((x) => x.status === 'active');
  const who = (x) => h('span', null, h('b', null, x.name), h('small', { class: 'mut' }, subName(x.sub) + (x.subject ? ' · ' + x.subject : '') + ' · ' + x.email));
  fill(root, pageHead('Мектеп мамандары', (app.me.school || '') + ' — платформадағы әріптестеріңіз.'),
    h('section', { class: 'card' }, h('h3', null, icon('user-plus'), 'Растауды күтуде'),
      pending.length ? h('ul', { class: 'list' }, pending.map((x) => h('li', { class: 'staff-row' }, avatar(x.name, 'sky', 40), who(x),
        h('div', { class: 'row' },
          h('button', { class: 'btn primary small', type: 'button', onclick: (e) => busy(e.currentTarget, async () => { await api(`/staff/${x.id}/approve`, { body: {} }); toast(x.name + ' расталды'); reload(); }) }, icon('check'), 'Растау'),
          h('button', { class: 'btn ghost small danger', type: 'button', onclick: (e) => { if (confirm(x.name + ' өтінішін қабылдамау керек пе?')) busy(e.currentTarget, async () => { await api(`/staff/${x.id}`, { method: 'DELETE' }); toast('Өтініш қабылданбады'); reload(); }); } }, icon('x'), 'Қабылдамау'))))) : empty('Жаңа өтініш жоқ.', 'check'),
      h('p', { class: 'note' }, icon('shield'), 'Тек өзіңіз танитын әріптесті растаңыз: расталған маман мектептің барлық оқушысының деректерін көреді.')),
    h('section', { class: 'card' }, h('h3', null, icon('users'), 'Белсенді мамандар'),
      h('ul', { class: 'list' }, active.map((x) => h('li', { class: 'staff-row' }, avatar(x.name, 'violet', 40), who(x))))));
}

async function auditPage(root) {
  const list = await api('/audit');
  const ROLE = { student: 'оқушы', parent: 'ата-ана', specialist: 'маман' };
  fill(root, pageHead('Өзгерістер журналы', 'Ақпаратты кім және қашан өзгерткенін тіркеу (соңғы 100 әрекет).'),
    h('section', { class: 'card' }, h('div', { class: 'table-wrap' }, h('table', null, h('thead', null, h('tr', null, ['Уақыты', 'Кім', 'Әрекет'].map((t) => h('th', null, t)))),
      h('tbody', null, list.map((r) => h('tr', null, h('td', null, when(r.created_at)), h('td', null, (r.name || '—') + (r.role ? ' (' + ROLE[r.role] + ')' : '')), h('td', null, h('code', null, r.action)))))))));
}
