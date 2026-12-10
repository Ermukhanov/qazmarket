// 3-профиль: АТА-АНА — «Баламның дамуы»
import { h, fill, icon, api, toast, busy, field, input, textarea, select, when, dateOnly, empty } from './ui.js';
import { app } from './state.js';
import { avatar, devMap, trajectory, mapData, routeStepper, thread, pageHead, galleryPage, aiPage, authorLabel, subName, hub, onboarding, groupCard } from './parts.js';
import { linkChildForm, inviteCard } from './auth.js';

const GROUPS = {
  child: { title: 'Балам', sub: 'Баланың өзі толтырған парақшасы және даму динамикасы.', tabs: [['about', 'Балам туралы', 'user'], ['dynamics', 'Даму динамикасы', 'chart']] },
  support: { title: 'Қолдау', sub: 'Мамандардың ұсыныстары және отбасылық даму күнделігі.', tabs: [['help', 'Қалай көмектесемін?', 'heart'], ['diary', 'Отбасылық күнделік', 'book']] },
  contact: { title: 'Байланыс', sub: 'Мамандармен хабарласу және кездесулер.', tabs: [['feedback', 'Кері байланыс', 'chat'], ['meetings', 'Кездесулер', 'calendar']] },
};
export const PARENT_NAV = [['', 'Басты', 'home'], ['child', 'Балам', 'user'], ['support', 'Қолдау', 'heart'], ['contact', 'Байланыс', 'chat'], ['gallery', 'Галерея', 'image'], ['ai', 'ЖИ-көмекші', 'sparkle'], ['settings', 'Баптаулар', 'settings']];
export const PARENT_TABS = [['', 'Басты', 'home'], ['child', 'Балам', 'user'], ['support', 'Қолдау', 'heart'], ['gallery', 'Галерея', 'image']];

function childId() {
  const kids = app.me.children || [];
  const saved = Number(localStorage.getItem('mk_child'));
  return (kids.find((k) => k.id === saved) || kids[0])?.id;
}

export async function parentView(root, route) {
  const [page] = route;
  if (page === 'gallery') return galleryPage(root);
  if (page === 'settings') return settings(root);
  const id = childId();
  if (!id) return fill(root, pageHead('Сәлеметсіз бе!', 'Балаңыздың дамуын көру үшін алдымен оны аккаунтыңызға қосыңыз.'),
    linkChildForm(() => parentView(root, route)),
    h('section', { class: 'card' }, h('h3', null, icon('info'), 'Шақыру кодын қайдан табамын?'),
      h('p', { class: 'mut' }, 'Балаңыз «Өрле»-ге кіріп, басты бетіндегі «Ата-анаңды шақыр» бөлімінен 6 таңбалы кодты немесе WhatsApp сілтемесін жібереді. Бала әлі тіркелмесе — алдымен оны оқушы ретінде тіркеңіз.')));
  if (page === 'ai') return aiPage(root, { studentId: id });
  const data = await api('/student/' + id);
  const reload = () => parentView(root, route);
  const ALIAS = { dynamics: ['child', 'dynamics'], diary: ['support', 'diary'], feedback: ['contact', 'feedback'], meetings: ['contact', 'meetings'] };
  const [group, aliasTab] = ALIAS[page] || [page];
  if (!GROUPS[group]) return home(root, data);
  const tab = aliasTab || route[1] || GROUPS[group].tabs[0][0];
  const body = hub(root, { ...GROUPS[group], base: group, active: tab });
  const views = { about: child, dynamics, help: support, diary, feedback, meetings };
  return (views[tab] || child)(body, data, reload);
}

function childSwitch() {
  const kids = app.me.children || [];
  if (kids.length < 2) return null;
  const s = h('select', { 'aria-label': 'Баланы таңдау', onchange: () => { localStorage.setItem('mk_child', s.value); location.reload(); } }, kids.map((k) => h('option', { value: k.id, selected: k.id === childId() }, k.name)));
  return h('label', { class: 'child-switch' }, icon('users'), s);
}

function home(root, data) {
  const st = data.student, p = data.sections.page || {};
  const md = mapData(data.assessments);
  const dirs = app.schema.DIRECTIONS;
  const rec = data.recommendations?.[0];
  const next = data.meetings?.find((m) => m.status === 'scheduled');
  const hasMap = Object.keys(dirs).some((k) => md[k].last != null);
  fill(root,
    h('section', { class: 'hello' }, avatar(st.name, p.avatar, 56),
      h('div', null, h('h1', { tabindex: '-1' }, st.name), h('p', { class: 'mut' }, (st.grade ? st.grade + ' сынып · ' : '') + 'Даму жолы: ' + app.schema.ROUTE[st.route_stage - 1].title)), childSwitch()),
    onboarding('parent', [['Балаңыздың парақшасын қараңыз', '#/child/about'], ['Мамандардың ұсынысын оқыңыз', '#/support/help'], ['Мамандарға жазыңыз', '#/contact/feedback']]),
    rec ? h('section', { class: 'card rec-card' }, h('small', { class: 'label' }, icon('heart'), ' Мамандардан ұсыныс'), h('p', { class: 'rec' }, rec.text), h('small', { class: 'mut' }, authorLabel(rec.author))) : null,
    h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Баланың дамуы'), h('a', { class: 'link', href: '#/child/dynamics' }, 'Толығырақ')),
      hasMap ? h('div', { class: 'bars' }, Object.entries(dirs).map(([k, d]) => md[k].last == null ? null : h('div', { class: 'bar-row' },
        h('span', null, d.title), h('div', { class: 'bar' }, h('i', { style: { width: md[k].last + '%' } })), h('b', null, md[k].last + '%')))) : empty('Мамандар бағалау енгізгенде мұнда көрсеткіштер шығады.', 'chart'),
      h('p', { class: 'note' }, icon('info'), 'Тек өз балаңыздың жеке дамуы көрсетіледі — басқа балалармен салыстыру жоқ.')),
    next ? h('a', { class: 'next-card', href: '#/contact/meetings' }, h('span', { class: 'next-ic' }, icon('calendar')), h('span', null, h('small', null, 'Жақын кездесу'), h('b', null, next.title), h('span', { class: 'mut' }, dateOnly(next.when_at) + (next.with_sub ? ' · ' + subName(next.with_sub) : ''))), icon('arrow-right')) : null,
    h('div', { class: 'gcards' },
      groupCard('#/child', 'user', 'Балам', 'Парақшасы, жетістіктері, даму динамикасы', 'violet'),
      groupCard('#/support', 'heart', 'Қолдау', 'Ұсыныстар және отбасылық күнделік', 'pink', data.recommendations?.length ? data.recommendations.length + ' ұсыныс' : null),
      groupCard('#/contact', 'chat', 'Байланыс', 'Мамандарға жазу, кездесуге жазылу', 'blue'),
      groupCard('#/gallery', 'image', 'Галерея', 'Оқушылардың шығармашылық жұмыстары', 'green')));
}

function readSection(def, cur) {
  if (!cur) return empty('Бала бұл бөлімді әлі толтырмаған.', 'pen');
  if (def.list) return cur.items?.length ? h('ul', { class: 'list' }, cur.items.map((it) => h('li', null, h('span', { class: 'li' }, icon('trophy'), h('span', null, h('b', null, it.title), h('small', null, [it.kind, it.date && dateOnly(it.date)].filter(Boolean).join(' · ')))))) ) : empty('Әзірге жетістік жоқ.', 'trophy');
  const rows = def.fields.filter((f) => cur[f.key]);
  return rows.length ? h('dl', { class: 'kv' }, rows.map((f) => [h('dt', null, f.label), h('dd', null, cur[f.key])])) : empty('Бала бұл бөлімді әлі толтырмаған.', 'pen');
}

function child(root, data) {
  const S = app.schema.STUDENT_SECTIONS;
  fill(root,
    h('div', { class: 'grid-2' }, ['page', 'abilities', 'interests', 'achievements', 'direction'].map((k) => h('section', { class: 'card' }, h('h3', null, icon(S[k].icon), ' ', S[k].title), readSection(S[k], data.sections[k])))),
    data.gallery?.length ? h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Баланың жұмыстары'), h('a', { class: 'link', href: '#/gallery' }, 'Галерея')),
      h('div', { class: 'gallery small' }, data.gallery.slice(0, 8).map((g) => h('a', { class: 'g-item', href: '#/gallery' }, g.kind === 'video' ? h('video', { src: '/media/' + g.file, muted: true, preload: 'metadata' }) : h('img', { src: '/media/' + g.file, alt: g.title || '', loading: 'lazy' }))))) : null);
}

function dynamics(root, data) {
  const done = data.goals.filter((g) => g.status === 'done');
  const active = data.goals.filter((g) => g.status === 'active');
  const doneTasks = data.tasks.filter((t) => t.status === 'done');
  fill(root, pageHead('Даму динамикасы', 'Баланың жеке дамуындағы өзгерістер, жетілдірілген дағдылар және келесі қадамдар.', null, '#/'),
    devMap(data.assessments, { title: 'Баланың даму картасы', center: 'Баланың әлеуеті' }),
    h('section', { class: 'card' }, h('h3', null, 'Даму траекториясы'), trajectory(data.assessments)),
    h('section', { class: 'card' }, h('h3', null, 'Даму жолы'), routeStepper(data.student.route_stage)),
    h('div', { class: 'grid-2' },
      h('section', { class: 'card' }, h('h3', null, 'Орындалған мақсаттар'), done.length ? h('ul', { class: 'list' }, done.map((g) => h('li', null, h('span', { class: 'li' }, icon('check'), h('span', null, h('b', null, g.title), g.result ? h('small', null, g.result) : null))))) : empty('Әзірге жоқ.', 'flag'),
        doneTasks.length ? h('p', { class: 'mut' }, `Орындалған тапсырмалар: ${doneTasks.length}`) : null),
      h('section', { class: 'card' }, h('h3', null, 'Келесі даму қадамдары'), active.length ? h('ul', { class: 'list' }, active.map((g) => h('li', null, h('span', { class: 'li' }, icon('flag'), h('span', null, h('b', null, g.title), g.deadline ? h('small', null, dateOnly(g.deadline) + ' дейін') : null))))) : empty('Жаңа мақсаттар мамандармен бірге қойылады.', 'flag'))));
}

function support(root, data) {
  const parentActs = data.goals.filter((g) => g.status === 'active' && g.actions.parent);
  const together = data.tasks.filter((t) => t.kind === 'Ата-анамен бірге орындау' && t.status !== 'done');
  fill(root, pageHead('Балаға қалай көмектесемін?', 'Мамандардың ұсыныстары, үй жағдайында қолдау және бірлесіп орындауға арналған тапсырмалар.', null, '#/'),
    h('section', { class: 'card' }, h('h3', null, 'Ортақ мақсаттағы менің рөлім'), parentActs.length ? parentActs.map((g) => h('article', { class: 'goal' },
      h('b', null, g.title), h('p', null, h('span', { class: 'pill st-doing' }, 'Ата-ана'), ' ', g.actions.parent),
      h('details', null, h('summary', null, 'Басқалар не істейді?'), h('ul', { class: 'list tight' }, Object.entries(g.actions).filter(([k]) => k !== 'parent').map(([k, v]) => h('li', null, h('b', null, app.schema.GOAL_ROLES[k] + ': '), v)))))) : empty('Ортақ мақсаттар қойылғанда мұнда сіздің рөліңіз көрсетіледі.', 'flag')),
    h('section', { class: 'card' }, h('h3', null, 'Мамандардың ұсыныстары'), data.recommendations?.length ? data.recommendations.map((r) => h('article', { class: 'rec-item' }, h('p', null, r.text), h('small', { class: 'mut' }, authorLabel(r.author) + ' · ' + when(r.created_at)))) : empty('Әзірге ұсыныс жоқ.', 'heart')),
    together.length ? h('section', { class: 'card' }, h('h3', null, 'Бірлесіп орындауға арналған тапсырмалар'), together.map((t) => h('article', { class: 'task' }, h('b', null, t.title), t.body ? h('p', null, t.body) : null))) : null,
    h('section', { class: 'card tips' }, h('h3', null, 'Күнделікті қолдаудың 4 қағидасы'),
      h('div', { class: 'grid-2' }, [
        ['star', 'Күшті жағынан бастаңыз', 'Баланың не жақсы шығатынын жиі атап, мақтаңыз.'],
        ['user', 'Дербестікке мүмкіндік', 'Таңдау жасауға, өз бетінше шешім қабылдауға жағдай жасаңыз.'],
        ['chat', 'Күнде 5 минут әңгіме', '«Бүгін не қуантты?» деп сұрап, мұқият тыңдаңыз.'],
        ['heart', 'Қызығушылықты қолдау', 'Баланың сүйікті ісімен бірге айналысыңыз.'],
      ].map(([i, t, d]) => h('div', { class: 'tip' }, icon(i), h('div', null, h('b', null, t), h('small', null, d)))))));
}

function feedback(root, data, reload) {
  fill(root, pageHead('Кері байланыс', 'Мұғалім, әлеуметтік педагог және психологпен хабарласу. Мамандарға сұрақ қойыңыз.', null, '#/'),
    h('section', { class: 'card' }, thread(data.student.id, data.messages, reload)));
}

function meetings(root, data, reload) {
  const kind = select('kind', app.schema.MEETING_KINDS, app.schema.MEETING_KINDS[0]);
  const withSub = select('with_sub', Object.entries(app.schema.SUBS), 'social');
  const note = textarea('note', '', { rows: 2, placeholder: 'Не туралы сөйлескіңіз келеді?' });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, icon('calendar'), 'Кездесуге жазылу');
  const form = h('form', { class: 'form card', onsubmit: (e) => {
    e.preventDefault();
    busy(btn, async () => { await api(`/student/${data.student.id}/meetings`, { body: { kind: kind.value, with_sub: withSub.value, note: note.value } }); toast('Сұрау жіберілді. Маман уақытты бекітеді'); reload(); });
  } }, h('h3', null, 'Кездесуге жазылу'), h('div', { class: 'grid-2' }, field('Түрі', kind), field('Кіммен?', withSub)), field('Түсініктеме', note), btn);
  const ST = { requested: ['Сұралды', 'st-new'], scheduled: ['Бекітілді', 'st-doing'], done: ['Өтті', 'st-done'], cancelled: ['Болдырмады', 'st-off'] };
  fill(root, pageHead('Кездесулер мен іс-шаралар', 'Жеке кеңес беру кестесі, ата-аналар жиналысы, мектеп іс-шаралары.', null, '#/'), form,
    h('section', { class: 'card' }, h('h3', null, 'Менің кездесулерім'), data.meetings?.length ? data.meetings.map((m) => h('article', { class: 'meet' },
      h('div', { class: 'task-top' }, h('b', null, m.title), h('span', { class: 'pill ' + ST[m.status][1] }, ST[m.status][0])),
      h('small', { class: 'mut' }, [m.kind, m.with_sub && subName(m.with_sub), m.when_at && dateOnly(m.when_at)].filter(Boolean).join(' · ')),
      m.note ? h('p', null, m.note) : null,
      m.status === 'requested' || m.status === 'scheduled' ? h('button', { class: 'btn ghost small', type: 'button', onclick: (e) => busy(e.currentTarget, async () => { await api('/meetings/' + m.id, { method: 'PATCH', body: { status: 'cancelled' } }); reload(); }) }, 'Болдырмау') : null)) : empty('Кездесу жоқ.', 'calendar')));
}

function diary(root, data, reload) {
  const kind = select('kind', app.schema.DIARY_KINDS, app.schema.DIARY_KINDS[0]);
  const text = textarea('text', '', { rows: 3, placeholder: 'Мысалы: Бүгін өзі таңғы асын дайындады…' });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, icon('plus'), 'Жазу');
  const form = h('form', { class: 'form card', onsubmit: (e) => {
    e.preventDefault();
    busy(btn, async () => { await api(`/student/${data.student.id}/diary`, { body: { kind: kind.value, text: text.value } }); toast('Күнделікке жазылды. Мамандар мұны көреді'); reload(); });
  } }, h('h3', null, 'Жаңа жазба'), field('Не туралы?', kind), field('Жазба', text), btn);
  fill(root, pageHead('Отбасылық даму күнделігі', 'Үйде байқалған жетістіктер, жаңа қызығушылықтар, бірге орындаған жұмыстар.', null, '#/'), form,
    h('section', { class: 'card' }, h('h3', null, 'Жазбалар'), data.diary?.length ? h('div', { class: 'timeline' }, data.diary.map((d) => h('article', null, h('span', { class: 'tl-dot' }), h('div', null, h('small', { class: 'mut' }, d.kind + ' · ' + when(d.created_at)), h('p', null, d.text))))) : empty('Әзірге жазба жоқ.', 'book')));
}

export function settings(root) {
  const old = input('old', '', { type: 'password', autocomplete: 'current-password', required: true });
  const pw = input('password', '', { type: 'password', autocomplete: 'new-password', minlength: 6, required: true });
  const btn = h('button', { class: 'btn primary', type: 'submit' }, 'Құпиясөзді өзгерту');
  const big = h('input', { type: 'checkbox', checked: document.documentElement.classList.contains('big') });
  const calm = h('input', { type: 'checkbox', checked: document.documentElement.classList.contains('calm') });
  const toggle = (cls, el) => el.addEventListener('change', () => { document.documentElement.classList.toggle(cls, el.checked); localStorage.setItem('mk_' + cls, el.checked ? '1' : ''); });
  toggle('big', big); toggle('calm', calm);
  fill(root, pageHead('Жеке баптаулар', 'Жеке деректер, құпиясөз және қолжетімділік параметрлері.'),
    h('section', { class: 'card' }, h('h3', null, 'Жеке деректер'), h('dl', { class: 'kv' }, h('dt', null, 'Аты-жөні'), h('dd', null, app.me.name), h('dt', null, 'Электрондық пошта'), h('dd', null, app.me.email),
      app.me.school ? [h('dt', null, 'Мектеп'), h('dd', null, app.me.school)] : null,
      app.me.children?.length ? [h('dt', null, 'Балаларым'), h('dd', null, app.me.children.map((c) => c.name).join(', '))] : null)),
    app.me.role === 'parent' ? linkChildForm(() => settings(root)) : null,
    app.me.role === 'student' ? inviteCard() : null,
    h('section', { class: 'card' }, h('h3', null, 'Қолжетімділік'),
      h('label', { class: 'switch' }, big, h('span', null, 'Ірі қаріп')),
      h('label', { class: 'switch' }, calm, h('span', null, 'Тыныш режим (анимациясыз, жұмсақ түстер)'))),
    h('form', { class: 'form card', onsubmit: (e) => {
      e.preventDefault();
      busy(btn, async () => { await api('/me/password', { method: 'PUT', body: { old: old.value, password: pw.value } }); old.value = ''; pw.value = ''; toast('Құпиясөз өзгертілді'); });
    } }, h('h3', null, 'Құпиясөзді өзгерту'), h('div', { class: 'grid-2' }, field('Ескі құпиясөз', old), field('Жаңа құпиясөз', pw, 'Кемінде 6 таңба')), btn));
}
