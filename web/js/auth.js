// Кіру, тіркелу, ата-ананы шақыру және баланы қосу беттері (барлығы қазақша)
import { h, fill, icon, api, toast, busy, field, input } from './ui.js';
import { app } from './state.js';

export const REG_ROLES = {
  student: { title: 'Оқушы', icon: 'grad', text: 'Қабілетіңді анықта, арманыңа жол аш.' },
  parent: { title: 'Ата-ана', icon: 'users', text: 'Балаңыздың дамуын бақылап, мамандармен байланысыңыз.' },
  teacher: { title: 'Мұғалім', icon: 'board', text: 'Пән мұғалімі: оқушылардың мүмкіндігін бағалап, қолдау көрсетіңіз.' },
  specialist: { title: 'Маман', icon: 'user-plus', text: 'Әлеуметтік педагог немесе педагог-психолог.' },
};
const LETTERS = ['', 'А', 'Ә', 'Б', 'В', 'Г', 'Ғ', 'Д', 'Е', 'Ж', 'З'];

function pwInput(name, autocomplete) {
  const el = input(name, '', { type: 'password', autocomplete, minlength: 6, required: true });
  const eye = h('button', { type: 'button', class: 'pw-eye', 'aria-label': 'Құпиясөзді көрсету', onclick: () => {
    el.type = el.type === 'password' ? 'text' : 'password';
    eye.classList.toggle('on', el.type === 'text');
  } }, icon('eye'));
  return { el, box: h('div', { class: 'pw-box' }, el, eye) };
}
function fieldBox(label, box, control, hint) {
  const f = field(label, control, hint); // field() басқаруды өз ішіне көшіреді
  f.replaceChild(box, control);
  box.prepend(control);
  return f;
}

// Мектеп атауы: бұрын тіркелген мектептерден ұсыныс
function schoolInput() {
  const listId = 'schools-' + Math.random().toString(36).slice(2, 7);
  const el = input('school', '', { required: true, list: listId, autocomplete: 'off', placeholder: 'Мысалы: Ақтөбе қ., №21 мектеп-лицей' });
  const dl = h('datalist', { id: listId });
  let t = 0;
  el.addEventListener('input', () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      if (el.value.trim().length < 2) return;
      const names = await api('/schools?q=' + encodeURIComponent(el.value.trim())).catch(() => []);
      fill(dl, names.map((n) => h('option', { value: n })));
    }, 250);
  });
  return { el, box: h('div', null, el, dl) };
}

function segmented(items, value, onChange, label) {
  const wrap = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
  const draw = (v) => fill(wrap, items.map(([k, t, ic]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === v), class: k === v ? 'on' : null, onclick: () => { draw(k); onChange(k); } }, ic ? icon(ic) : null, t)));
  draw(value);
  return wrap;
}

function authShell(root, header, ...kids) {
  fill(root, h('div', { class: 'auth-page' }, header(), h('main', { id: 'main' }, ...kids)));
}

// ---------- Кіру ----------
export function loginPage(root, { header, done }) {
  document.title = 'Кіру — Өрле';
  const email = input('email', '', { type: 'email', autocomplete: 'username', required: true, autocapitalize: 'none', spellcheck: 'false', inputmode: 'email' });
  const pw = pwInput('password', 'current-password');
  const btn = h('button', { class: 'btn primary big wide', type: 'submit' }, 'Кіру', icon('arrow-right'));
  const demo = app.demo?.demo ? h('details', { class: 'demo' }, h('summary', null, icon('info'), 'Көрсетуге арналған аккаунттар'),
    h('div', { class: 'chips' }, [['student', 'Оқушы'], ['parent', 'Ата-ана'], ['specialist', 'Маман']].flatMap(([r, t]) => app.demo.accounts[r].map((l) =>
      h('button', { type: 'button', class: 'chip', onclick: () => { email.value = l; pw.el.value = app.demo.password; } }, t + ': ' + l)))),
    h('small', null, 'Құпиясөз: ', h('code', null, app.demo.password))) : null;
  const form = h('form', { class: 'auth-card', onsubmit: (e) => {
    e.preventDefault();
    busy(btn, async () => {
      await api('/login', { body: { login: email.value, password: pw.el.value } });
      await done();
    });
  } },
  h('img', { class: 'auth-logo', src: '/img/emblem.png', alt: '', width: 64, height: 64 }),
  h('h1', null, 'Қош келдіңіз!'), h('p', { class: 'mut' }, 'Электрондық пошта мен құпиясөзді жазыңыз.'),
  field('Электрондық пошта', email), fieldBox('Құпиясөз', pw.box, pw.el), btn,
  h('p', { class: 'auth-alt' }, 'Аккаунтыңыз жоқ па? ', h('a', { href: '#/register' }, 'Тіркелу')),
  h('p', { class: 'mut small' }, 'Құпиясөзді ұмытсаңыз, мектептің әлеуметтік педагогіне хабарласыңыз — ол жаңа құпиясөз береді.'),
  demo);
  authShell(root, header, form);
  email.focus();
}

// ---------- Тіркелу ----------
export function registerPage(root, { header, done }, startRole = 'student', code = '') {
  document.title = 'Тіркелу — Өрле';
  let role = REG_ROLES[startRole] ? startRole : 'student';
  const name = input('name', '', { required: true, autocomplete: 'name', placeholder: 'Тегі, аты, әкесінің аты' });
  const email = input('email', '', { type: 'email', required: true, autocomplete: 'email', autocapitalize: 'none', spellcheck: 'false', inputmode: 'email', placeholder: 'atyngyz@mail.kz' });
  const pw = pwInput('password', 'new-password');
  const pw2 = pwInput('password2', 'new-password');
  const school = schoolInput();
  const gradeNum = h('select', { name: 'grade', required: true, 'aria-label': 'Сынып' }, h('option', { value: '' }, 'Сынып'), Array.from({ length: 11 }, (_, i) => h('option', { value: i + 1 }, (i + 1) + ' сынып')));
  const gradeLet = h('select', { name: 'letter', 'aria-label': 'Сынып литері' }, LETTERS.map((l) => h('option', { value: l }, l || '—')));
  const subject = input('subject', '', { placeholder: 'Мысалы: Математика' });
  const sub = h('select', { name: 'sub' }, h('option', { value: 'social' }, 'Әлеуметтік педагог'), h('option', { value: 'psych' }, 'Педагог-психолог'));
  const consent = h('input', { type: 'checkbox', required: true });

  // Ата-ана: баласын қосу тәсілі
  let linkMode = code ? 'code' : 'code';
  const codeIn = input('code', code, { placeholder: 'Мысалы: K7M2QX', autocapitalize: 'characters', maxlength: 8, class: 'code-in' });
  const childIn = input('child', '', { placeholder: 'Баланың поштасы немесе аты-жөні' });
  const childPw = pwInput('childPassword', 'off');
  childPw.el.removeAttribute('required');
  const linkBody = h('div', { class: 'link-body' });
  const drawLink = () => fill(linkBody,
    linkMode === 'code' ? field('Шақыру коды', codeIn, 'Балаңыздың кабинетінде «Ата-анаңды шақыр» бөлімінде тұр.')
      : linkMode === 'data' ? [field('Баланың поштасы немесе аты-жөні', childIn), fieldBox('Баланың құпиясөзі', childPw.box, childPw.el, 'Бала өз аккаунтына кіретін құпиясөз.')]
        : h('p', { class: 'mut small' }, 'Баланы кейін «Баптаулар» бөлімінде қосасыз.'));
  drawLink();

  const parts = h('div', { class: 'reg-role-fields' });
  const title = h('h1');
  const lead = h('p', { class: 'mut' });
  function drawRole() {
    const r = REG_ROLES[role];
    title.textContent = r.title + ' ретінде тіркелу';
    lead.textContent = r.text;
    if (role === 'student') {
      fill(parts, fieldBox('Мектеп', school.box, school.el), h('div', { class: 'field' }, h('label', null, 'Сынып'), h('div', { class: 'grade-row' }, gradeNum, gradeLet)));
    } else if (role === 'parent') {
      fill(parts, h('fieldset', { class: 'link-child' }, h('legend', null, icon('users'), 'Балаңызды қосу'),
        segmented([['code', 'Шақыру коды'], ['data', 'Баланың деректері'], ['later', 'Кейін']], linkMode, (k) => { linkMode = k; drawLink(); }, 'Баланы қосу тәсілі'),
        linkBody));
    } else if (role === 'teacher') {
      fill(parts, fieldBox('Мектеп', school.box, school.el), field('Пәні', subject),
        h('p', { class: 'note' }, icon('shield'), 'Мектептің алғашқы маманы бірден кіреді. Келесі мамандарды мектептегі әріптесі растайды — балалардың деректері қорғалуы үшін.'));
    } else {
      fill(parts, field('Лауазымы', sub), fieldBox('Мектеп', school.box, school.el),
        h('p', { class: 'note' }, icon('shield'), 'Мектептің алғашқы маманы бірден кіреді. Келесі мамандарды мектептегі әріптесі растайды — балалардың деректері қорғалуы үшін.'));
    }
    history.replaceState(null, '', '#/register/' + role + (role === 'parent' && codeIn.value ? '/' + codeIn.value : ''));
  }

  const btn = h('button', { class: 'btn primary big wide', type: 'submit' }, 'Тіркелу', icon('arrow-right'));
  const form = h('form', { class: 'auth-card wide', novalidate: false, onsubmit: (e) => {
    e.preventDefault();
    if (pw.el.value !== pw2.el.value) { pw2.el.setCustomValidity('Құпиясөздер сәйкес келмейді'); pw2.el.reportValidity(); return; }
    const body = { name: name.value, email: email.value, password: pw.el.value, password2: pw2.el.value };
    if (role === 'student') Object.assign(body, { role: 'student', school: school.el.value, grade: gradeNum.value ? gradeNum.value + (gradeLet.value ? ' ' + gradeLet.value : '') : '' });
    if (role === 'teacher') Object.assign(body, { role: 'specialist', sub: 'teacher', school: school.el.value, subject: subject.value });
    if (role === 'specialist') Object.assign(body, { role: 'specialist', sub: sub.value, school: school.el.value });
    if (role === 'parent') {
      body.role = 'parent';
      if (linkMode === 'code') body.code = codeIn.value;
      if (linkMode === 'data') Object.assign(body, { child: childIn.value, childPassword: childPw.el.value });
    }
    if (role === 'student' && !gradeNum.value) { gradeNum.setCustomValidity('Сыныпты таңдаңыз'); gradeNum.reportValidity(); return; }
    busy(btn, async () => {
      const r = await api('/register', { body });
      if (r.child) toast(r.child + ' — балаңыз қосылды');
      await done(role === 'student' ? 'welcome' : null);
    });
  } },
  h('img', { class: 'auth-logo', src: '/img/emblem.png', alt: '', width: 64, height: 64 }),
  title, lead,
  segmented(Object.entries(REG_ROLES).map(([k, r]) => [k, r.title, r.icon]), role, (k) => { role = k; drawRole(); }, 'Кім ретінде тіркелесіз?'),
  field('Аты-жөні (ТАӘ)', name),
  field('Электрондық пошта', email, 'Осы поштамен сайтқа кіресіз.'),
  h('div', { class: 'grid-2' }, fieldBox('Құпиясөз', pw.box, pw.el, 'Кемінде 6 таңба'), fieldBox('Құпиясөзді қайталаңыз', pw2.box, pw2.el)),
  parts,
  h('label', { class: 'consent' }, consent, h('span', null, 'Жеке деректерімді «Өрле» платформасында өңдеуге келісемін. Деректер тек мектеп мамандары мен ата-анаға көрінеді.')),
  btn,
  h('p', { class: 'auth-alt' }, 'Аккаунтыңыз бар ма? ', h('a', { href: '#/login' }, 'Кіру')));
  for (const el of [pw.el, pw2.el, gradeNum]) el.addEventListener('input', () => el.setCustomValidity(''));
  drawRole();
  authShell(root, header, form);
  name.focus();
}

// ---------- Маман расталуын күту ----------
export function pendingPage(root, { header, logout, refresh }) {
  authShell(root, header, h('section', { class: 'auth-card' },
    h('span', { class: 'pending-ic' }, icon('shield')),
    h('h1', null, 'Тіркелуіңіз расталуын күтуде'),
    h('p', null, h('b', null, app.me.school), ' мектебінде басқа мамандар бар. Балалардың деректерін қорғау үшін жаңа маманды мектептегі әріптесі растайды.'),
    h('p', { class: 'mut' }, 'Әріптесіңізге хабарласыңыз: ол «Аналитика → Мамандар» бөлімінде сізді растайды.'),
    h('button', { class: 'btn primary wide', type: 'button', onclick: refresh }, 'Тексеру'),
    h('button', { class: 'btn ghost wide', type: 'button', onclick: logout }, icon('logout'), 'Шығу')));
}

// ---------- Оқушы: ата-ананы шақыру ----------
export function inviteCard({ compact = false } = {}) {
  const code = app.me.invite_code;
  if (!code) return null;
  const link = location.origin + '/#/register/parent/' + code;
  const text = `Сәлеметсіз бе! Мен «Өрле» платформасына тіркелдім. Менің дамуымды бірге бақылау үшін осы сілтеме арқылы тіркеліңіз: ${link} (шақыру коды: ${code})`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); toast('Сілтеме көшірілді'); } catch { toast('Кодты қолмен жазып беріңіз: ' + code); }
  };
  return h('section', { class: 'card invite-card' + (compact ? ' compact' : '') },
    h('div', { class: 'card-head' }, h('h3', null, icon('users'), 'Ата-анаңды шақыр')),
    h('p', { class: 'mut' }, 'Ата-анаң сенің жетістіктеріңді көріп, мамандармен бірге қолдау көрсетеді. Оларға сілтемені немесе кодты жібер.'),
    h('div', { class: 'invite-code', 'aria-label': 'Шақыру коды' }, code.split('').map((c) => h('span', null, c))),
    h('div', { class: 'row wrap' },
      h('a', { class: 'btn primary', href: 'https://wa.me/?text=' + encodeURIComponent(text), target: '_blank', rel: 'noopener' }, icon('send'), 'WhatsApp арқылы жіберу'),
      h('button', { class: 'btn ghost', type: 'button', onclick: copy }, icon('pen'), 'Сілтемені көшіру')),
    app.me.parents?.length ? h('p', { class: 'note' }, icon('check'), 'Қосылған: ' + app.me.parents.map((p) => p.name).join(', ')) : null);
}

// ---------- Ата-ана: баланы қосу ----------
export function linkChildForm(onDone) {
  let mode = 'code';
  const codeIn = input('code', '', { placeholder: 'Мысалы: K7M2QX', autocapitalize: 'characters', maxlength: 8, class: 'code-in' });
  const childIn = input('child', '', { placeholder: 'Баланың поштасы немесе аты-жөні' });
  const childPw = pwInput('childPassword', 'off');
  const body = h('div', { class: 'link-body' });
  const draw = () => fill(body, mode === 'code' ? field('Шақыру коды', codeIn, 'Балаңыздың кабинетінде «Ата-анаңды шақыр» бөлімінде тұр.')
    : [field('Баланың поштасы немесе аты-жөні', childIn), fieldBox('Баланың құпиясөзі', childPw.box, childPw.el)]);
  draw();
  const btn = h('button', { class: 'btn primary', type: 'submit' }, icon('plus'), 'Баланы қосу');
  return h('form', { class: 'form card', onsubmit: (e) => {
    e.preventDefault();
    busy(btn, async () => {
      const r = await api('/me/children', { body: mode === 'code' ? { code: codeIn.value } : { child: childIn.value, childPassword: childPw.el.value } });
      toast(r.child + ' — балаңыз қосылды');
      app.me = await api('/me');
      onDone?.();
    });
  } },
  h('h3', null, icon('users'), 'Балаңызды қосу'),
  segmented([['code', 'Шақыру коды'], ['data', 'Баланың деректері']], mode, (k) => { mode = k; draw(); }, 'Баланы қосу тәсілі'),
  body, btn);
}
