// 1-профиль: ОҚУШЫ — «Менің мүмкіндіктерім»
import { h, fill, icon, api, toast, busy, field, input, textarea, select, hints, formData, when, dateOnly, empty , firstName } from './ui.js';
import { app } from './state.js';
import { avatar, AVATAR_KEYS, devMap, routeStepper, thread, pageHead, galleryPage, aiPage, authorLabel, subName, hub, onboarding, groupCard } from './parts.js';
import { inviteCard } from './auth.js';
import { settings } from './parent.js';

const TILES = [
  ['page', 'Менің парақшам', 'user', 'Мен туралы, ұраным, арманым'],
  ['abilities', 'Менің қабілеттерім', 'star', 'Не жақсы істеймін?'],
  ['interests', 'Менің қызығушылықтарым', 'heart', 'Не ұнайды?'],
  ['direction', 'Менің даму бағытым', 'route', 'Мақсаттарым мен қадамдарым'],
  ['achievements', 'Менің жетістіктерім', 'trophy', 'Марапаттар мен жұмыстар'],
  ['mood', 'Менің көңіл күйім', 'smile', 'Бүгін қалайсың?'],
  ['tasks', 'Менің тапсырмаларым', 'list', 'Мұғалім мен психологтан'],
  ['help', 'Маған қолдау керек', 'hand', 'Көмек сұрау'],
  ['map', 'Менің даму картам', 'map', 'Менің әлеуетім'],
  ['messages', 'Хабарламалар', 'chat', 'Мамандар мен ата-анаммен'],
];
// Бөлімдер 4 топқа біріктірілген: алғаш кірген бала адаспайды
const GROUPS = {
  me: { title: 'Мен', sub: 'Өзің туралы: парақшаң, қабілеттерің, қызығушылықтарың, жетістіктерің.', tabs: [['page', 'Парақшам', 'user'], ['abilities', 'Қабілеттерім', 'star'], ['interests', 'Қызығушылықтарым', 'heart'], ['achievements', 'Жетістіктерім', 'trophy']] },
  grow: { title: 'Дамуым', sub: 'Даму картаң, мақсаттарың және даму бағытың.', tabs: [['map', 'Даму картам', 'map'], ['direction', 'Даму бағытым', 'route']] },
  day: { title: 'Менің күнім', sub: 'Көңіл күйің мен тапсырмаларың.', tabs: [['mood', 'Көңіл күйім', 'smile'], ['tasks', 'Тапсырмаларым', 'list']] },
  talk: { title: 'Байланыс', sub: 'Мамандар мен ата-анаңа жаз немесе көмек сұра.', tabs: [['help', 'Маған қолдау керек', 'hand'], ['messages', 'Хабарламалар', 'chat']] },
};
const GROUP_OF = Object.fromEntries(Object.entries(GROUPS).flatMap(([g, d]) => d.tabs.map(([k]) => [k, g])));
export const STUDENT_NAV = [['', 'Басты', 'home'], ['me', 'Мен', 'user'], ['grow', 'Дамуым', 'map'], ['day', 'Менің күнім', 'smile'], ['talk', 'Байланыс', 'chat'], ['gallery', 'Галерея', 'image'], ['ai', 'ЖИ-көмекші', 'sparkle'], ['settings', 'Баптаулар', 'settings']];
export const STUDENT_TABS = [['', 'Басты', 'home'], ['me', 'Мен', 'user'], ['grow', 'Дамуым', 'map'], ['gallery', 'Галерея', 'image']];

const MOOD_ICONS = { 1: 'mood-1', 2: 'mood-2', 3: 'mood-3', 4: 'mood-4', 5: 'mood-5' };

export async function studentView(root, route) {
  const id = app.me.id;
  const [page] = route;
  if (page === 'gallery') return galleryPage(root);
  if (page === 'ai') return aiPage(root, { studentId: id });
  if (page === 'settings') return settings(root);
  const data = await api('/student/' + id);
  const reload = () => studentView(root, route);
  const S = app.schema;
  if (!page || (!GROUPS[page] && !GROUP_OF[page])) return home(root, data);
  const group = GROUPS[page] ? page : GROUP_OF[page];
  const tab = GROUPS[page] ? (route[1] || GROUPS[page].tabs[0][0]) : page;
  const body = hub(root, { ...GROUPS[group], base: group, active: tab });
  if (S.STUDENT_SECTIONS[tab]) return section(body, data, tab);
  if (tab === 'mood') return mood(body, data, reload);
  if (tab === 'tasks') return tasks(body, data, reload);
  if (tab === 'help') return help(body, data, reload);
  if (tab === 'map') return mapPage(body, data);
  if (tab === 'messages') return fill(body, h('section', { class: 'card' }, thread(id, data.messages, reload)));
}

function home(root, data) {
  const p = data.sections.page || {};
  const lastMood = data.moods?.[0];
  const todayDone = !!lastMood && new Date(lastMood.created_at.replace(' ', 'T') + 'Z').toDateString() === new Date().toDateString();
  const openTasks = data.tasks.filter((t) => t.status !== 'done');
  const openHelp = (data.help || []).filter((x) => x.reply && x.status === 'answered').length;
  const filled = Object.keys(app.schema.STUDENT_SECTIONS).filter((k) => data.sections[k]).length;
  // Бір ғана «келесі қадам»: бала не істеу керегін бірден көреді
  let next = null;
  if (!data.sections.page) next = ['Өзің туралы жаз', 'Парақшаңды толтыр: ұраның мен арманың.', '#/me/page', 'user'];
  else if (openTasks.length) next = [openTasks[0].title, openTasks[0].kind + (openTasks[0].due ? ' · ' + dateOnly(openTasks[0].due) + ' дейін' : ''), '#/day/tasks', 'list'];
  else if (filled < 4) next = ['Қабілеттеріңді жаз', 'Не жақсы істейтініңді айт.', '#/me/abilities', 'star'];
  fill(root,
    h('section', { class: 'hello' },
      avatar(app.me.name, p.avatar, 56),
      h('div', null, h('h1', { tabindex: '-1' }, 'Сәлем, ' + firstName(app.me.name) + '!'), h('p', { class: 'mut' }, p.motto ? '«' + p.motto + '»' : 'Бүгін не жасаймыз?'))),
    onboarding('student', [['Өзің туралы жаз — «Мен»', '#/me/page'], ['Көңіл күйіңді белгіле', '#/day/mood'], ['Даму картаңды қара', '#/grow/map']]),
    h('section', { class: 'card mood-card' },
      h('b', null, todayDone ? 'Рақмет! Бүгінгі көңіл күйің жазылды' : 'Бүгін көңіл күйің қалай?'),
      h('div', { class: 'mood-row' }, Object.entries(app.schema.MOODS).map(([v, t]) => h('a', { class: 'mood-btn m' + v, href: '#/day/mood?m=' + v, 'aria-label': t, title: t }, icon(MOOD_ICONS[v]))))),
    next ? h('a', { class: 'next-card', href: next[2] }, h('span', { class: 'next-ic' }, icon(next[3])), h('span', null, h('small', null, 'Келесі қадам'), h('b', null, next[0]), h('span', { class: 'mut' }, next[1])), icon('arrow-right')) : null,
    !app.me.parents?.length ? inviteCard() : null,
    h('div', { class: 'gcards' },
      groupCard('#/me', 'user', 'Мен', 'Парақшам, қабілеттерім, қызығушылықтарым', 'violet', filled ? filled + '/5' : null),
      groupCard('#/grow', 'map', 'Дамуым', 'Даму картам және мақсаттарым', 'blue'),
      groupCard('#/day', 'smile', 'Менің күнім', 'Көңіл күйім мен тапсырмаларым', 'green', openTasks.length ? openTasks.length + ' тапсырма' : null),
      groupCard('#/talk', 'hand', 'Байланыс', 'Көмек сұрау және хабарламалар', 'pink', openHelp ? openHelp + ' жауап' : null)),
    h('a', { class: 'strip', href: '#/gallery' }, icon('image'), h('span', null, 'Галерея — барлық оқушылардың жұмыстары'), icon('arrow-right')));
}

function statusPill(s) {
  const t = { new: 'Жаңа', doing: 'Орындап жатырмын', done: 'Орындалды' }[s];
  return h('span', { class: 'pill st-' + s }, t);
}

function section(root, data, key) {
  const def = app.schema.STUDENT_SECTIONS[key];
  const cur = data.sections[key] || {};
  if (def.list) return achievements(root, data, def, cur);
  const save = h('button', { class: 'btn primary big', type: 'submit' }, icon('check'), 'Сақтау');
  const avatarPick = key === 'page' ? avatarPicker(cur.avatar) : null;
  const form = h('form', { class: 'form card', onsubmit: (e) => {
    e.preventDefault();
    busy(save, async () => {
      const body = formData(form);
      if (avatarPick) body.avatar = avatarPick.value();
      await api(`/student/${app.me.id}/section/${key}`, { method: 'PUT', body });
      toast('Сақталды! Мамандарың мұны көре алады');
    });
  } },
  avatarPick ? avatarPick.el : null,
  key === 'page' ? h('div', { class: 'readonly' }, h('span', null, 'Аты-жөнім: ', h('b', null, app.me.name)), app.me.grade ? h('span', null, 'Сыныбым: ', h('b', null, app.me.grade)) : null) : null,
  def.fields.map((f) => {
    const ctl = f.type === 'textarea' ? textarea(f.key, cur[f.key]) : input(f.key, cur[f.key]);
    return h('div', null, field(f.label, ctl), hints(ctl, f.hints));
  }),
  h('div', { class: 'form-foot' }, save, cur._updated ? h('span', { class: 'mut' }, 'Соңғы өзгеріс: ' + when(cur._updated)) : null));
  fill(root, pageHead(def.title, 'Өзің туралы еркін жаз. Дайын нұсқаларды басып қосуға болады.', null, '#/'), form);
}

function avatarPicker(value) {
  let cur = value || 'violet';
  const row = h('div', { class: 'avatar-pick', role: 'radiogroup', 'aria-label': 'Аватар түсі' }, AVATAR_KEYS.map((k) => {
    const b = h('button', { type: 'button', role: 'radio', 'aria-checked': k === cur ? 'true' : 'false', 'aria-label': k, onclick: () => {
      cur = k; row.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', 'false')); b.setAttribute('aria-checked', 'true');
    } }, avatar(app.me.name, k, 52));
    return b;
  }));
  return { el: h('div', { class: 'field' }, h('label', null, 'Менің аватарым'), row), value: () => cur };
}

function achievements(root, data, def, cur) {
  let items = [...(cur.items || [])];
  const listEl = h('div', { class: 'ach-list' });
  async function persist() {
    await api(`/student/${app.me.id}/section/achievements`, { method: 'PUT', body: { items } });
  }
  function draw() {
    fill(listEl, items.length ? items.map((it, i) => h('div', { class: 'ach' },
      h('span', { class: 'ach-ic' }, icon('trophy')),
      h('div', null, h('b', null, it.title), h('small', null, [it.kind, it.date && dateOnly(it.date)].filter(Boolean).join(' · '))),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Өшіру', onclick: async (e) => { await busy(e.currentTarget, async () => { items.splice(i, 1); await persist(); draw(); }); } }, icon('trash')))) : empty('Әзірге жетістік жоқ — бірінші жетістігіңді қос!', 'trophy'));
  }
  const kind = select('kind', def.kinds, def.kinds[0]);
  const title = input('title', '', { placeholder: 'Мысалы: Сурет байқауында 2-орын', required: true });
  const date = input('date', '', { type: 'date' });
  const add = h('button', { class: 'btn primary', type: 'submit' }, icon('plus'), 'Қосу');
  const form = h('form', { class: 'form card', onsubmit: (e) => {
    e.preventDefault();
    busy(add, async () => { items.unshift({ kind: kind.value, title: title.value, date: date.value }); await persist(); title.value = ''; date.value = ''; draw(); toast('Жетістік қосылды!'); });
  } }, h('h3', null, 'Жаңа жетістік'), h('div', { class: 'grid-3' }, field('Түрі', kind), field('Атауы', title), field('Күні', date)), add);
  fill(root, pageHead(def.title, 'Марапаттар, дипломдар, орындалған тапсырмалар, мақтан тұтатын жұмыстарың.', null, '#/'), form, h('section', { class: 'card' }, listEl),
    data.gallery?.length ? h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Галереядағы жұмыстарым'), h('a', { class: 'link', href: '#/gallery' }, 'Галерея')), h('div', { class: 'gallery small' }, data.gallery.slice(0, 6).map((g) => h('a', { class: 'g-item', href: '#/gallery' }, g.kind === 'video' ? h('video', { src: '/media/' + g.file, muted: true, preload: 'metadata' }) : h('img', { src: '/media/' + g.file, alt: g.title || '', loading: 'lazy' }))))) : null);
  draw();
}

function mood(root, data, reload) {
  const pre = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('m')) || 0;
  let val = pre;
  const picker = h('div', { class: 'mood-row big', role: 'radiogroup', 'aria-label': 'Бүгінгі көңіл күйім' }, Object.entries(app.schema.MOODS).map(([v, t]) => {
    const b = h('button', { type: 'button', role: 'radio', class: 'mood-btn m' + v, 'aria-checked': String(Number(v) === val), onclick: () => {
      val = Number(v); picker.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', 'false')); b.setAttribute('aria-checked', 'true');
    } }, icon(MOOD_ICONS[v]), h('span', null, t));
    return b;
  }));
  const feeling = textarea('feeling', '', { placeholder: 'Мысалы: тыныш, қуанышты, шаршадым…' });
  const joy = textarea('joy', '', { placeholder: 'Маған бүгін не қуаныш сыйлады?' });
  const need = textarea('need_help', '', { placeholder: 'Қандай жағдайда көмек қажет?' });
  const save = h('button', { class: 'btn primary big', type: 'submit' }, icon('check'), 'Сақтау');
  const form = h('form', { class: 'form card', onsubmit: (e) => {
    e.preventDefault();
    if (!val) return toast('Көңіл күйіңді таңда', 'err');
    busy(save, async () => {
      await api(`/student/${app.me.id}/mood`, { body: { mood: val, feeling: feeling.value, joy: joy.value, need_help: need.value } });
      toast('Рақмет! Сезіміңді айтқаның — керемет');
      location.hash = '#/day/mood'; reload();
    });
  } }, h('h3', null, 'Бүгінгі көңіл күйім'), picker, field('Өзімді қалай сезінемін?', feeling), field('Маған не қуаныш сыйлайды?', joy), field('Өз сезімімді білдіру / көмек қажет пе?', need), save);
  const hist = data.moods || [];
  fill(root, pageHead('Менің көңіл күйім', 'Сезіміңді айту — күштіліктің белгісі. Мұны тек мамандар көреді.', null, '#/'), form,
    h('section', { class: 'card' }, h('h3', null, 'Соңғы күндер'), hist.length ? h('div', { class: 'mood-hist' }, hist.slice(0, 14).reverse().map((m) => h('div', { class: 'mh m' + m.mood, title: app.schema.MOODS[m.mood] + (m.feeling ? ': ' + m.feeling : '') }, icon(MOOD_ICONS[m.mood]), h('small', null, when(m.created_at))))) : empty('Әзірге жазба жоқ.', 'smile')));
}

function tasks(root, data, reload) {
  const groups = [['new', 'Жаңа тапсырмалар'], ['doing', 'Орындап жатырмын'], ['done', 'Орындалды']];
  fill(root, pageHead('Менің тапсырмаларым', 'Мұғалім, психолог және әлеуметтік педагог берген жеке даму тапсырмалары.', null, '#/'),
    data.tasks.length ? groups.map(([s, t]) => {
      const list = data.tasks.filter((x) => x.status === s);
      if (!list.length) return null;
      return h('section', { class: 'card' }, h('h3', null, t, h('span', { class: 'count' }, list.length)), list.map((x) => taskCard(x, reload)));
    }) : h('section', { class: 'card' }, empty('Әзірге тапсырма жоқ.', 'list')));
}
function taskCard(t, reload) {
  const set = (status) => (e) => busy(e.currentTarget, async () => {
    await api('/tasks/' + t.id, { method: 'PATCH', body: { status, answer: ans.value } });
    toast(status === 'done' ? 'Тамаша! Тапсырма орындалды' : 'Сақталды'); reload();
  });
  const ans = textarea('answer', t.answer, { rows: 2, placeholder: 'Не істегенімді жазамын…' });
  return h('article', { class: 'task' },
    h('div', { class: 'task-top' }, h('b', null, t.title), statusPill(t.status)),
    h('small', { class: 'mut' }, [t.kind, t.author ? authorLabel(t.author) : null, t.due ? dateOnly(t.due) + ' дейін' : null].filter(Boolean).join(' · ')),
    t.body ? h('p', null, t.body) : null,
    t.status !== 'done' ? h('div', null, field('Менің жауабым', ans), h('div', { class: 'row' },
      t.status === 'new' ? h('button', { class: 'btn ghost', type: 'button', onclick: set('doing') }, icon('play'), 'Бастадым') : null,
      h('button', { class: 'btn primary', type: 'button', onclick: set('done') }, icon('check'), 'Орындадым'))) : t.answer ? h('p', { class: 'answer' }, icon('check'), t.answer) : null);
}

function help(root, data, reload) {
  let to = '';
  const who = h('div', { class: 'who-pick', role: 'radiogroup', 'aria-label': 'Кімге жазамын?' }, [['teacher', 'Мұғалімге', 'book'], ['psych', 'Психологқа', 'heart'], ['social', 'Әлеуметтік педагогке', 'users']].map(([k, t, i]) => {
    const b = h('button', { type: 'button', role: 'radio', 'aria-checked': 'false', onclick: () => { to = k; who.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', 'false')); b.setAttribute('aria-checked', 'true'); } }, icon(i), h('span', null, t));
    return b;
  }));
  const kind = select('kind', app.schema.HELP_KINDS, app.schema.HELP_KINDS[0]);
  const msg = textarea('message', '', { rows: 4, placeholder: 'Не болғанын немесе не керегін жаз…' });
  const send = h('button', { class: 'btn primary big', type: 'submit' }, icon('hand'), 'Көмек сұрау');
  const form = h('form', { class: 'form card help-card', onsubmit: (e) => {
    e.preventDefault();
    if (!to) return toast('Кімге жазатыныңды таңда', 'err');
    busy(send, async () => { await api(`/student/${app.me.id}/help`, { body: { to, kind: kind.value, message: msg.value } }); toast('Жіберілді! Маман жақын арада жауап береді'); reload(); });
  } }, h('h3', null, 'Кімге жазамын?'), who, field('Қолдау түрі', kind), field('Хабарлама', msg), send);
  fill(root, pageHead('Маған қолдау керек', 'Көмек сұрау — қалыпты нәрсе. Мамандар саған міндетті түрде жауап береді.', null, '#/'), form,
    h('section', { class: 'card' }, h('h3', null, 'Менің сұрауларым'), (data.help || []).length ? data.help.map((r) => h('article', { class: 'req ' + r.status },
      h('div', { class: 'task-top' }, h('b', null, (r.kind || 'Сұрау') + ' → ' + subName(r.to_sub)), h('span', { class: 'pill ' + (r.status === 'open' ? 'st-new' : 'st-done') }, r.status === 'open' ? 'Күтуде' : 'Жауап бар')),
      h('p', null, r.message), r.reply ? h('p', { class: 'answer' }, icon('chat'), h('span', null, h('b', null, authorLabel(r.author) + ': '), r.reply)) : null,
      h('small', { class: 'mut' }, when(r.created_at)))) : empty('Әзірге сұрау жоқ.', 'hand')));
}

function mapPage(root, data) {
  const goals = data.goals;
  fill(root, pageHead('Менің даму картам', 'Менің қабілеттерім мен мүмкіндіктерімнің орталығы.', null, '#/'),
    devMap(data.assessments),
    h('section', { class: 'card' }, h('h3', null, 'Менің даму жолым'), routeStepper(data.student.route_stage)),
    h('section', { class: 'card' }, h('h3', null, 'Менің мақсаттарым'), goals.length ? goals.map((g) => h('article', { class: 'goal ' + g.status },
      h('div', { class: 'task-top' }, h('b', null, g.title), h('span', { class: 'pill ' + (g.status === 'done' ? 'st-done' : 'st-doing') }, g.status === 'done' ? 'Орындалды' : 'Жүріп жатыр')),
      g.actions.student ? h('p', null, h('b', null, 'Мен не істеймін: '), g.actions.student) : null,
      g.result ? h('p', { class: 'answer' }, icon('trophy'), g.result) : null)) : empty('Мақсаттар әлі қойылмаған.', 'flag')));
}
