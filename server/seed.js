// Алғашқы іске қосу: мамандар аккаунттары. DEMO_MODE=1 болса — көрсетуге арналған толық мысал деректер.
const crypto = require('node:crypto');
const { hashPassword, checkPassword } = require('./app');

const DEMO_PASSWORD = 'mumkindik';

function seed(db) {
  if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0) return;
  const demo = process.env.DEMO_MODE === '1';
  const add = (role, sub, login, name, grade, pw) =>
    Number(db.prepare('INSERT INTO users (role, sub, login, pass, name, grade) VALUES (?, ?, ?, ?, ?, ?)').run(role, sub, login, hashPassword(pw), name, grade).lastInsertRowid);

  const pw = () => (demo ? DEMO_PASSWORD : crypto.randomBytes(5).toString('hex'));
  const created = [];
  const mk = (sub, login, name) => { const p = pw(); created.push(`${login} / ${p}`); return add('specialist', sub, login, name, null, p); };
  const social = mk('social', 'aleumettik', 'Сәуле Ахметова');
  const psych = mk('psych', 'psixolog', 'Динара Серікқызы');
  const teacher = mk('teacher', 'mugalim', 'Асқар Төлегенұлы');
  console.log('Мамандар аккаунттары (бір рет көрсетіледі):\n  ' + created.join('\n  '));
  if (!demo) return;

  const s1 = add('student', null, 'oqushy', 'Айбек Нұрланұлы', '5', DEMO_PASSWORD);
  const s2 = add('student', null, 'aruzhan', 'Аружан Ермекқызы', '6', DEMO_PASSWORD);
  const p1 = add('parent', null, 'ata', 'Гүлнар Нұрланқызы', null, DEMO_PASSWORD);
  db.prepare('INSERT INTO parent_child (parent_id, student_id) VALUES (?, ?)').run(p1, s1);
  db.prepare('UPDATE users SET route_stage = 4 WHERE id = ?').run(s1);
  db.prepare('UPDATE users SET route_stage = 2 WHERE id = ?').run(s2);

  const sec = (sid, name, data) => db.prepare('INSERT INTO sections (student_id, section, data, updated_by) VALUES (?, ?, ?, ?)').run(sid, name, JSON.stringify(data), sid);
  sec(s1, 'page', { about: 'Мен Айбекпін, 5-сыныпта оқимын. Жануарларды және құрастыруды жақсы көремін.', motto: 'Бүгін кешегіден жақсырақ!', dream: 'Ветеринар болып, жануарларды емдегім келеді.', avatar: 'sky' });
  sec(s1, 'abilities', { good_at: 'Лего құрастырамын, сурет саламын', subjects: 'Бейнелеу өнері, Жаратылыстану', inclinations: 'Жануарларға күтім жасау', special: 'Есте сақтау қабілетім жақсы', creative: 'Пластилиннен мүсін жасаймын', social: 'Кіші балаларға көмектесемін' });
  sec(s1, 'interests', { favorite: 'Құрастыру, Табиғат', directions: 'Жануарлар әлемі, роботтар', free_time: 'Мысығыммен ойнаймын, мультфильм көремін', inspiration: 'Табиғат туралы фильмдер', try_new: 'Робототехника үйірмесі' });
  sec(s1, 'direction', { current: 'Өз бетімше тапсырманы бастай аламын', improve: 'Сыныпта көпшілік алдында сөйлеу', short_goals: 'Бір аптада сабақта 2 рет жауап беру', long_goals: 'Робототехника үйірмесіне қатысу', steps: 'Жауабымды алдын ала дайындаймын, психологпен жаттығамын' });
  sec(s1, 'achievements', { items: [
    { kind: 'Марапат немесе диплом', title: 'Мектепішілік сурет байқауы — 2-орын', date: '2026-10-15' },
    { kind: 'Мақтан тұтатын жұмыс', title: 'Лего-дан жасалған жануарлар бағы', date: '2026-11-20' },
  ] });
  sec(s2, 'page', { about: 'Мен Аружанмын, ән айтқанды ұнатамын.', motto: 'Мен істей аламын!', dream: 'Әнші болу', avatar: 'rose' });

  const at = (d) => `datetime('now','-${d} days')`;
  const assess = (sid, author, dir, score, days, note = '') =>
    db.prepare(`INSERT INTO assessments (student_id, author_id, direction, score, note, created_at) VALUES (?, ?, ?, ?, ?, ${at(days)})`).run(sid, author, dir, score, note);
  const first = { cognitive: 55, communication: 40, emotional: 45, social: 42, creative: 70, self: 50 };
  const now = { cognitive: 68, communication: 58, emotional: 60, social: 55, creative: 85, self: 62 };
  for (const [d, v] of Object.entries(first)) assess(s1, d === 'emotional' ? psych : d === 'cognitive' || d === 'creative' ? teacher : social, d, v, 60, 'Бастапқы бақылау');
  for (const [d, v] of Object.entries(now)) assess(s1, d === 'emotional' ? psych : d === 'cognitive' || d === 'creative' ? teacher : social, d, v, 3, 'Аралық нәтиже');

  db.prepare('INSERT INTO goals (student_id, author_id, title, direction, actions, deadline) VALUES (?, ?, ?, ?, ?, ?)').run(s1, social,
    'Мен достарыммен еркін сөйлескім келеді', 'communication', JSON.stringify({
      student: 'Әр күні бір сыныптасыммен сөйлесемін', social: 'Робототехника үйірмесіне бағыттау, сыныптағы топтық іс-шараларға қатыстыру',
      psych: 'Апта сайын қарым-қатынас дағдысын дамыту жаттығуы', teacher: 'Сабақта жұптық және топтық жұмыс ұйымдастыру', parent: 'Үйде күн сайын баламен диалог құру, бірлескен ойын',
    }), '2026-12-30');
  db.prepare('INSERT INTO goals (student_id, author_id, title, direction, actions, deadline, status, result) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(s1, teacher,
    'Шығармашылық жұмысты сыныпқа таныстыру', 'creative', JSON.stringify({ student: 'Лего бағын сыныпқа көрсетемін', teacher: 'Көрме сабағын ұйымдастыру' }), '2026-11-25', 'done', 'Айбек 3 минут сөйлеп, сұрақтарға жауап берді');

  const task = (sid, author, kind, title, body, status, due) => db.prepare('INSERT INTO tasks (student_id, author_id, kind, title, body, status, due) VALUES (?, ?, ?, ?, ?, ?, ?)').run(sid, author, kind, title, body, status, due);
  task(s1, psych, 'Психолог ұсынған тапсырма', '«Сезімдер дөңгелегі»', 'Күн сайын кешке бүгінгі сезіміңді дөңгелектен тауып, бір сөйлем жаз.', 'doing', '2026-12-20');
  task(s1, teacher, 'Шығармашылық жұмыс', 'Сүйікті жануарым туралы плакат', 'А4 парағына сүйікті жануарың туралы 5 қызық дерек жаз және сурет сал.', 'new', '2026-12-18');
  task(s1, social, 'Әлеуметтік дағды жаттығуы', 'Үзілісте сыныптасқа ойын ұсыну', 'Бір үзілісте сыныптасыңа бірге ойнауды ұсын. Не болғанын жаз.', 'done', '2026-12-05');

  const mood = (sid, m, f, days) => db.prepare(`INSERT INTO moods (student_id, mood, feeling, joy, created_at) VALUES (?, ?, ?, ?, ${at(days)})`).run(sid, m, f, '');
  [[3, 'Қалыпты', 6], [4, 'Сурет салдым', 4], [2, 'Достарым ойынға алмады', 3], [4, 'Үйірмеге бардым', 1], [5, 'Сурет байқауында марапат алдым!', 0]].forEach(([m, f, d]) => mood(s1, m, f, d));

  db.prepare('INSERT INTO help_requests (student_id, to_sub, kind, message) VALUES (?, ?, ?, ?)').run(s1, 'psych', 'Сөйлескім келеді', 'Сабақта сөйлеуге қорқамын, көмектесіңізші.');
  db.prepare("INSERT INTO messages (student_id, author_id, audience, text, created_at) VALUES (?, ?, 'family', ?, datetime('now','-2 days'))").run(s1, teacher, 'Айбек бүгін сабақта жұппен жақсы жұмыс істеді! Жарайсың!');
  db.prepare("INSERT INTO messages (student_id, author_id, audience, text, created_at) VALUES (?, ?, 'parent', ?, datetime('now','-1 days'))").run(s1, p1, 'Рақмет! Үйде де лего туралы көп айтып жүр.');
  db.prepare("INSERT INTO messages (student_id, author_id, audience, text) VALUES (?, ?, 'team', ?)").run(s1, psych, 'Әріптестер, Айбекпен қарым-қатынас жаттығулары жақсы жүріп жатыр. Сабақта жұптық жұмысты жалғастырайық.');
  db.prepare('INSERT INTO recommendations (student_id, author_id, text) VALUES (?, ?, ?)').run(s1, social, 'Балаңыздың өз бетінше шешім қабылдауына мүмкіндік беріңіз. Күнделікті тұрмыстық әрекеттер арқылы дербестігін дамытуға жағдай жасаңыз.');
  db.prepare('INSERT INTO recommendations (student_id, author_id, text) VALUES (?, ?, ?)').run(s1, psych, 'Кешкі уақытта баламен «Бүгін не қуантты?» деген сұрақпен 5 минут сөйлесіңіз.');
  db.prepare("INSERT INTO meetings (student_id, author_id, kind, title, with_sub, when_at, status) VALUES (?, ?, 'Жеке кеңес', 'Айбектің даму жоспары бойынша кеңес', 'social', ?, 'scheduled')").run(s1, social, '2026-12-16T15:00');
  db.prepare("INSERT INTO diary (student_id, author_id, kind, text) VALUES (?, ?, 'Үйде байқалған жетістік', ?)").run(s1, p1, 'Айбек өзі таңғы асын дайындады және бауырына көмектесті.');
  db.prepare("INSERT INTO diary (student_id, author_id, kind, text) VALUES (?, ?, 'Баланың жаңа қызығушылығы', ?)").run(s1, p1, 'Роботтар туралы видеолар көріп жүр, робот жасағысы келеді.');
  db.prepare("INSERT INTO notes (student_id, author_id, sub, kind, text, visibility) VALUES (?, ?, 'psych', 'Эмоциялық жағдай', ?, 'own')").run(s1, psych, 'Бастапқы бақылауда көпшілік алдында мазасыздық байқалды. Тыныс алу жаттығулары тиімді.');
  db.prepare("INSERT INTO notes (student_id, author_id, sub, kind, text, visibility) VALUES (?, ?, 'teacher', 'Шығармашылық қабілеті', ?, 'team')").run(s1, teacher, 'Кеңістіктік ойлау жоғары. Құрастыру тапсырмаларында көшбасшы.');
  db.prepare("INSERT INTO notes (student_id, author_id, sub, kind, text, visibility) VALUES (?, ?, 'social', 'Үйірме мен секцияға бағыттау', ?, 'team')").run(s1, social, 'Робототехника үйірмесіне жазылды, қаңтардан бастайды.');
  console.log(`Демо аккаунттар: oqushy, ata, aleumettik, psixolog, mugalim — құпиясөз: ${DEMO_PASSWORD}`);
}

// Демо аккаунттарды әр іске қосылғанда жөндейміз: бір мектепке, поштасы бар, құпиясөзі — mumkindik.
// Осылайша көрсетуге арналған кіру әрдайым жұмыс істейді. Нақты пайдаланушыларға тиіспейді.
const DEMO_SCHOOL = 'Өрле демо-мектебі';
const DEMO_EMAILS = { aleumettik: 'aleumettik@orle.kz', psixolog: 'psixolog@orle.kz', mugalim: 'mugalim@orle.kz', oqushy: 'oqushy@orle.kz', aruzhan: 'aruzhan@orle.kz', ata: 'ata@orle.kz' };
function ensureDemo(db) {
  if (process.env.DEMO_MODE !== '1') return;
  const key = DEMO_SCHOOL.toLocaleLowerCase('kk');
  db.prepare('INSERT OR IGNORE INTO schools (name, norm) VALUES (?, ?)').run(DEMO_SCHOOL, key);
  const school = db.prepare('SELECT id FROM schools WHERE norm = ?').get(key).id;
  const pass = hashPassword(DEMO_PASSWORD);
  for (const [login, email] of Object.entries(DEMO_EMAILS)) {
    db.prepare("UPDATE users SET email = ?, school_id = ?, status = 'active', pass = ? WHERE login = ?").run(email, school, pass, login);
  }
  // Демо мамандар қосқан оқушылар да демо-мектепте болсын
  db.prepare("UPDATE users SET school_id = ? WHERE school_id IS NULL AND role != 'parent'").run(school);
}

// Демо режим өшірілсе: көпшілікке белгілі «mumkindik» құпиясөзі бар аккаунттарға жаңа құпиясөз беріледі.
// Жаңа құпиясөздер бір рет серверлік журналға шығады (тек әкімшіге көрінеді).
function lockDemo(db) {
  if (process.env.DEMO_MODE === '1') return;
  const rows = db.prepare("SELECT id, login, pass FROM users").all().filter((u) => checkPassword(DEMO_PASSWORD, u.pass));
  if (!rows.length) return;
  const ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
  const out = [];
  for (const u of rows) {
    const pw = Array.from(crypto.randomBytes(10), (b) => ABC[b % ABC.length]).join('');
    db.prepare('UPDATE users SET pass = ? WHERE id = ?').run(hashPassword(pw), u.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    out.push(`${u.login} / ${pw}`);
  }
  console.log('Демо режим өшірілді. Жаңа құпиясөздер (бір рет көрсетіледі):\n  ' + out.join('\n  '));
}

module.exports = { seed, ensureDemo, lockDemo, DEMO_PASSWORD, DEMO_EMAILS };
