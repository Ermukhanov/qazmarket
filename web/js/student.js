// 1-профиль: ОҚУШЫ — «Менің мүмкіндіктерім»
import { h, fill, icon, api, toast, busy, field, input, textarea, select, hints, formData, when, dateOnly, empty } from './ui.js';
import { app } from './state.js';
import { avatar, AVATAR_KEYS, devMap, routeStepper, thread, pageHead, galleryPage, aiPage, authorLabel, subName } from './parts.js';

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
export const STUDENT_NAV = [['', 'Басты', 'home'], ...TILES.map(([k, t, i]) => [k, t, i]), ['gallery', 'Галерея', 'image'], ['ai', 'ЖИ-көмекші', 'sparkle']];

const MOOD_ICONS = { 1: 'mood-1', 2: 'mood-2', 3: 'mood-3', 4: 'mood-4', 5: 'mood-5' };

export async function studentView(root, route) {
  const id = app.me.id;
  const [page] = route;
  if (page === 'gallery') return galleryPage(root);
  if (page === 'ai') return aiPage(root, { studentId: id });
  const data = await api('/student/' + id);
  const reload = () => studentView(root, route);
  const S = app.schema;
  if (!page) return home(root, data);
  if (S.STUDENT_SECTIONS[page]) return section(root, data, page);
  if (page === 'mood') return mood(root, data, reload);
  if (page === 'tasks') return tasks(root, data, reload);
  if (page === 'help') return help(root, data, reload);
  if (page === 'map') return mapPage(root, data);
  if (page === 'messages') return fill(root, pageHead('Хабарламалар', 'Мұғалім, психолог, әлеуметтік педагог және ата-анаңмен сөйлесу.', null, '#/'), h('section', { class: 'card' }, thread(id, data.messages, reload)));
  return home(root, data);
}

function home(root, data) {
  const p = data.sections.page || {};
  const lastMood = data.moods?.[0];
  const todayDone = !!lastMood && new Date(lastMood.created_at.replace(' ', 'T') + 'Z').toDateString() === new Date().toDateString();
  const openTasks = data.tasks.filter((t) => t.status !== 'done');
  const goals = data.goals.filter((g) => g.status === 'active');
  fill(root,
    h('section', { class: 'hero role-student' },
      h('div', { class: 'hero-main' },
        avatar(app.me.name, p.avatar, 72),
        h('div', null,
          h('p', { class: 'eyebrow' }, 'Менің мүмкіндіктерім'),
          h('h1', { tabindex: '-1' }, 'Сәлем, ' + app.me.name.split(' ')[0] + '!'),
          p.motto ? h('p', { class: 'motto' }, '«' + p.motto + '»') : h('a', { class: 'link', href: '#/page' }, 'Өз ұраныңды жаз →'))),
      h('div', { class: 'mood-quick' },
        h('b', null, todayDone ? 'Рақмет! Көңіл күйің жазылды' : 'Бүгін көңіл күйің қалай?'),
        h('div', { class: 'mood-row' }, Object.entries(app.schema.MOODS).map(([v, t]) => h('a', { class: 'mood-btn m' + v, href: '#/mood?m=' + v, 'aria-label': t, title: t }, icon(MOOD_ICONS[v])))))),
    h('div', { class: 'grid-2' },
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'Менің тапсырмаларым'), h('a', { class: 'link', href: '#/tasks' }, 'Барлығы')),
        openTasks.length ? h('ul', { class: 'list' }, openTasks.slice(0, 3).map((t) => h('li', null, h('a', { href: '#/tasks' }, icon('list'), h('span', null, h('b', null, t.title), h('small', null, t.kind + (t.due ? ' · ' + dateOnly(t.due) + ' дейін' : ''))), statusPill(t.status))))) : empty('Барлық тапсырма орындалды. Жарайсың!', 'check')),
      h('section', { class: 'card' },
        h('div', { class: 'card-head' }, h('h3', null, 'Менің мақсаттарым'), h('a', { class: 'link', href: '#/map' }, 'Даму картам')),
        goals.length ? h('ul', { class: 'list' }, goals.slice(0, 3).map((g) => h('li', null, h('span', { class: 'li' }, icon('flag'), h('span', null, h('b', null, g.title), g.actions.student ? h('small', null, 'Мен: ' + g.actions.student) : null))))) : empty('Мақсаттарыңды мамандармен бірге қоясың.', 'flag'))),
    h('h2', { class: 'section-title' }, 'Менің бөлімдерім'),
    h('div', { class: 'tiles' }, TILES.map(([k, t, i, sub]) => h('a', { class: 'tile t-' + k, href: '#/' + k }, h('span', { class: 'tile-ic' }, icon(i)), h('b', null, t), h('small', null, sub)))),
    h('section', { class: 'card' }, h('div', { class: 'card-head' }, h('h3', null, 'Менің даму жолым')), routeStepper(data.student.route_stage)));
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
      location.hash = '#/mood'; reload();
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
