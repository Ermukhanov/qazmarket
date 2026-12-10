// Өрле — сервер: авторизация, рөлдік қолжетімділік, деректер, галерея, ЖИ-көмекші.
const express = require('express');
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const Busboy = require('busboy');
const S = require('./schema');
const { askAI } = require('./ai');
const { createTTS } = require('./tts');

const SESSION_DAYS = 30;
const MAX_UPLOAD = Number(process.env.MAX_UPLOAD_MB || 200) * 1024 * 1024;

// ---------- құпиясөз ----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}
function checkPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(pw, salt, 32);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}

// ---------- кішкентай көмекшілер ----------
const str = (v, max = 4000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const bad = (res, code, msg) => res.status(code).json({ error: msg });

function createApp(db, { mediaDir }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false);
  app.use(express.json({ limit: '1mb' }));

  // Қауіпсіздік тақырыптары
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'same-origin');
    res.set('X-Frame-Options', 'SAMEORIGIN');
    next();
  });

  const q = {
    userByLogin: db.prepare('SELECT * FROM users WHERE login = ? OR email = ? ORDER BY email = ? DESC LIMIT 1'),
    userByEmail: db.prepare('SELECT * FROM users WHERE email = ? OR login = ?'),
    userById: db.prepare('SELECT id, role, sub, login, name, grade, route_stage, school_id, status FROM users WHERE id = ?'),
    session: db.prepare('SELECT u.id, u.role, u.sub, u.login, u.email, u.name, u.grade, u.school_id, u.status, u.subject, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?'),
    school: db.prepare('SELECT id, name FROM schools WHERE id = ?'),
    children: db.prepare(`SELECT u.id, u.name, u.grade, u.route_stage FROM parent_child pc JOIN users u ON u.id = pc.student_id WHERE pc.parent_id = ? ORDER BY u.name`),
    parents: db.prepare(`SELECT u.id, u.name, u.login FROM parent_child pc JOIN users u ON u.id = pc.parent_id WHERE pc.student_id = ?`),
    isParentOf: db.prepare('SELECT 1 FROM parent_child WHERE parent_id = ? AND student_id = ?'),
    audit: db.prepare('INSERT INTO audit (user_id, action, target) VALUES (?, ?, ?)'),
  };
  const log = (user, action, target) => q.audit.run(user ? user.id : null, action, target == null ? null : String(target));

  // ---------- сессия ----------
  function cookieToken(req) {
    const m = /(?:^|;\s*)mk_session=([a-f0-9]{64})/.exec(req.headers.cookie || '');
    return m ? m[1] : null;
  }
  app.use((req, res, next) => {
    const token = cookieToken(req);
    if (token) {
      const row = q.session.get(token);
      if (row && row.expires_at > Date.now()) { req.user = row; req.token = token; }
    }
    next();
  });
  function setSession(res, req, userId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, Date.now() + SESSION_DAYS * 864e5);
    const secure = req.secure || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    res.set('Set-Cookie', `mk_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`);
  }
  const auth = (...roles) => (req, res, next) => {
    if (!req.user) return bad(res, 401, 'Жүйеге кіріңіз');
    if (req.user.status === 'pending') return bad(res, 403, 'Тіркелуіңізді мектептегі маман әлі растаған жоқ');
    if (roles.length && !roles.includes(req.user.role)) return bad(res, 403, 'Бұл әрекет сіздің рөліңізге қолжетімсіз');
    next();
  };
  // Сұранымдардың басқа сайттан келмеуі (CSRF): JSON және өзгертетін сұраулар тек өз доменнен
  app.use('/api', (req, res, next) => {
    if (req.method === 'GET') return next();
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== req.headers.host) return bad(res, 403, 'Рұқсат етілмеген көз');
    next();
  });

  // Оқушыға қолжетімділік: оқушы — өзі, ата-ана — өз баласы, маман — өз мектебінің оқушылары
  const sameSchool = db.prepare("SELECT 1 FROM users WHERE id = ? AND role = 'student' AND school_id IS ?");
  function canSee(user, studentId) {
    if (!user || user.status === 'pending') return false;
    if (user.role === 'specialist') return !!sameSchool.get(studentId, user.school_id);
    if (user.role === 'student') return user.id === studentId;
    if (user.role === 'parent') return !!q.isParentOf.get(user.id, studentId);
    return false;
  }
  function studentParam(req, res) {
    const id = Number(req.params.id);
    const st = q.userById.get(id);
    if (!st || st.role !== 'student') { bad(res, 404, 'Оқушы табылмады'); return null; }
    if (!canSee(req.user, id)) { bad(res, 403, 'Бұл оқушының деректеріне рұқсат жоқ'); return null; }
    return st;
  }

  // ---------- рате-лимит (кіру және ЖИ) ----------
  const buckets = new Map();
  function limited(key, perMin) {
    const now = Date.now();
    const b = buckets.get(key) || { n: 0, t: now };
    if (now - b.t > 60000) { b.n = 0; b.t = now; }
    b.n += 1; buckets.set(key, b);
    if (buckets.size > 5000) buckets.clear();
    return b.n > perMin;
  }

  // ---------- жалпы ----------
  app.get('/api/health', (req, res) => res.json({ ok: true, ai: !!(process.env.ANTHROPIC_API_KEY || process.env.DEEPSEEK_API_KEY) }));
  app.get('/api/schema', (req, res) => res.json(S));
  app.get('/api/demo', (req, res) => res.json(process.env.DEMO_MODE === '1' ? {
    demo: true, password: 'mumkindik',
    accounts: { student: ['oqushy@orle.kz'], parent: ['ata@orle.kz'], specialist: ['aleumettik@orle.kz', 'psixolog@orle.kz', 'mugalim@orle.kz'] },
  } : { demo: false }));

  app.post('/api/login', (req, res) => {
    if (limited('login:' + req.ip, 20)) return bad(res, 429, 'Тым көп әрекет. Бір минуттан кейін қайталаңыз');
    const login = str(req.body.login || req.body.email, 120).toLowerCase(), password = String(req.body.password || '');
    const u = q.userByLogin.get(login, login, login);
    if (!u || !checkPassword(password, u.pass)) return bad(res, 401, 'Пошта немесе құпиясөз қате');
    setSession(res, req, u.id);
    log(u, 'login');
    res.json({ ok: true });
  });
  app.post('/api/logout', (req, res) => {
    if (req.token) db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
    res.set('Set-Cookie', 'mk_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    res.json({ ok: true });
  });
  app.get('/api/me', (req, res) => {
    if (!req.user) return res.json(null);
    const u = req.user;
    const me = { id: u.id, role: u.role, sub: u.sub, login: u.login, email: u.email || u.login, name: u.name, grade: u.grade, status: u.status, subject: u.subject, school: u.school_id ? q.school.get(u.school_id)?.name : null };
    if (u.role === 'parent') me.children = q.children.all(u.id);
    if (u.role === 'student') {
      me.invite_code = inviteCodeFor(u.id);
      me.parents = q.parents.all(u.id).map((p) => ({ name: p.name }));
    }
    if (u.role === 'specialist' && u.status === 'active') me.pending_staff = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'specialist' AND status = 'pending' AND school_id IS ?").get(u.school_id).n;
    res.json(me);
  });
  app.put('/api/me/password', auth(), (req, res) => {
    const row = db.prepare('SELECT pass FROM users WHERE id = ?').get(req.user.id);
    if (!checkPassword(String(req.body.old || ''), row.pass)) return bad(res, 400, 'Ескі құпиясөз қате');
    const pw = String(req.body.password || '');
    if (pw.length < 6) return bad(res, 400, 'Жаңа құпиясөз кемінде 6 таңба болсын');
    db.prepare('UPDATE users SET pass = ? WHERE id = ?').run(hashPassword(pw), req.user.id);
    log(req.user, 'password');
    res.json({ ok: true });
  });

  // ---------- Тіркелу ----------
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function newInviteCode() {
    for (;;) {
      const code = Array.from(crypto.randomBytes(6), (b) => CODE_ABC[b % CODE_ABC.length]).join('');
      if (!db.prepare('SELECT 1 FROM users WHERE invite_code = ?').get(code)) return code;
    }
  }
  function inviteCodeFor(studentId) {
    const row = db.prepare('SELECT invite_code FROM users WHERE id = ?').get(studentId);
    if (row?.invite_code) return row.invite_code;
    const code = newInviteCode();
    db.prepare('UPDATE users SET invite_code = ? WHERE id = ?').run(code, studentId);
    return code;
  }
  // Қазақ әріптерін де ескеретін салыстыру (SQLite NOCASE тек латынға жұмыс істейді)
  const norm = (v) => String(v || '').toLocaleLowerCase('kk').replace(/[«»"'`]/g, '').replace(/\s+/g, ' ').trim();
  function schoolId(name) {
    const clean = str(name, 120).replace(/\s+/g, ' ');
    if (clean.length < 3) return null;
    const row = db.prepare('SELECT id FROM schools WHERE norm = ?').get(norm(clean));
    return row ? row.id : Number(db.prepare('INSERT INTO schools (name, norm) VALUES (?, ?)').run(clean, norm(clean)).lastInsertRowid);
  }
  // Ата-ананы баласымен байланыстыру: шақыру коды немесе баланың поштасы/аты-жөні + құпиясөзі
  function findChild(body) {
    const code = str(body.code, 12).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code) {
      const st = db.prepare("SELECT id, name FROM users WHERE role = 'student' AND invite_code = ?").get(code);
      return st || { error: 'Шақыру коды табылмады. Баладан кодты қайта сұраңыз' };
    }
    const who = str(body.child, 120).replace(/\s+/g, ' ');
    const pw = String(body.childPassword || '');
    if (!who && !pw) return null;
    if (!who || !pw) return { error: 'Баланың поштасын (немесе аты-жөнін) және құпиясөзін жазыңыз' };
    const rows = who.includes('@')
      ? db.prepare("SELECT id, name, pass FROM users WHERE role = 'student' AND (email = ? OR login = ?)").all(who.toLowerCase(), who.toLowerCase())
      : db.prepare("SELECT id, name, pass FROM users WHERE role = 'student'").all().filter((r) => norm(r.name) === norm(who)).slice(0, 20);
    const st = rows.find((r) => checkPassword(pw, r.pass));
    return st ? { id: st.id, name: st.name } : { error: 'Бала табылмады немесе құпиясөзі қате' };
  }
  function linkChild(parentId, childId) {
    db.prepare('INSERT OR IGNORE INTO parent_child (parent_id, student_id) VALUES (?, ?)').run(parentId, childId);
  }

  app.get('/api/schools', (req, res) => {
    const term = str(req.query.q, 60);
    res.json(db.prepare(`SELECT name FROM schools WHERE norm LIKE ? ORDER BY name LIMIT 30`).all('%' + norm(term) + '%').map((r) => r.name));
  });

  app.post('/api/register', (req, res) => {
    if (limited('register:' + req.ip, 10)) return bad(res, 429, 'Тым көп әрекет. Бір минуттан кейін қайталаңыз');
    const b = req.body || {};
    const role = ['student', 'parent', 'specialist'].includes(b.role) ? b.role : null;
    if (!role) return bad(res, 400, 'Рөлді таңдаңыз');
    const name = str(b.name, 100).replace(/\s+/g, ' ');
    const email = str(b.email, 120).toLowerCase();
    const pw = String(b.password || ''), pw2 = String(b.password2 || '');
    if (name.split(' ').length < 2 || name.length < 5) return bad(res, 400, 'Аты-жөніңізді толық жазыңыз (тегі және аты)');
    if (!EMAIL_RE.test(email)) return bad(res, 400, 'Электрондық пошта дұрыс емес');
    if (pw.length < 6) return bad(res, 400, 'Құпиясөз кемінде 6 таңба болсын');
    if (pw !== pw2) return bad(res, 400, 'Құпиясөздер сәйкес келмейді');
    if (q.userByEmail.get(email, email)) return bad(res, 409, 'Бұл поштамен аккаунт бар. Кіру бетіне өтіңіз');

    let school = null, grade = null, sub = null, subject = null, status = 'active', child = null;
    if (role === 'student' || role === 'specialist') {
      school = schoolId(b.school);
      if (!school) return bad(res, 400, 'Мектепті жазыңыз');
    }
    if (role === 'student') {
      grade = str(b.grade, 12).replace(/\s+/g, ' ');
      if (!/^(0|[1-9]|1[0-2])( ?[А-ЯӘҒҚҢӨҰҮҺІA-Z])?$/iu.test(grade)) return bad(res, 400, 'Сыныпты таңдаңыз');
    }
    if (role === 'specialist') {
      sub = ['social', 'psych', 'teacher'].includes(b.sub) ? b.sub : null;
      if (!sub) return bad(res, 400, 'Лауазымыңызды таңдаңыз');
      subject = sub === 'teacher' ? str(b.subject, 80) || null : null;
      // Мектептің алғашқы маманы бірден белсенді, қалғандарын әріптесі растайды
      const hasActive = db.prepare("SELECT 1 FROM users WHERE role = 'specialist' AND status = 'active' AND school_id = ?").get(school);
      status = hasActive ? 'pending' : 'active';
    }
    if (role === 'parent') {
      child = findChild(b);
      if (child?.error) return bad(res, 400, child.error);
    }
    const id = Number(db.prepare('INSERT INTO users (role, sub, login, email, pass, name, grade, school_id, status, subject) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(role, sub, email, email, hashPassword(pw), name, grade, school, status, subject).lastInsertRowid);
    if (role === 'student') inviteCodeFor(id);
    if (child) linkChild(id, child.id);
    log({ id }, 'register.' + role, id);
    setSession(res, req, id);
    res.json({ ok: true, status, child: child ? child.name : null });
  });

  // Ата-ана кейін баласын қосады
  app.post('/api/me/children', auth('parent'), (req, res) => {
    if (limited('link:' + req.user.id, 6)) return bad(res, 429, 'Тым көп әрекет. Бір минуттан кейін қайталаңыз');
    const child = findChild(req.body || {});
    if (!child) return bad(res, 400, 'Шақыру кодын немесе баланың деректерін жазыңыз');
    if (child.error) return bad(res, 400, child.error);
    linkChild(req.user.id, child.id);
    log(req.user, 'parent.link', child.id);
    res.json({ ok: true, child: child.name });
  });
  app.post('/api/me/invite', auth('student'), (req, res) => {
    const code = newInviteCode();
    db.prepare('UPDATE users SET invite_code = ? WHERE id = ?').run(code, req.user.id);
    res.json({ code });
  });

  // Мектеп мамандары: жаңа маманды растау
  app.get('/api/staff', auth('specialist'), (req, res) => {
    res.json(db.prepare("SELECT id, name, email, sub, subject, status, created_at FROM users WHERE role = 'specialist' AND school_id IS ? ORDER BY status = 'active', name").all(req.user.school_id));
  });
  function staffParam(req, res) {
    const u = db.prepare("SELECT id, status FROM users WHERE id = ? AND role = 'specialist' AND school_id IS ?").get(Number(req.params.uid), req.user.school_id);
    if (!u) { bad(res, 404, 'Маман табылмады'); return null; }
    return u;
  }
  app.post('/api/staff/:uid/approve', auth('specialist'), (req, res) => {
    const u = staffParam(req, res); if (!u) return;
    db.prepare("UPDATE users SET status = 'active' WHERE id = ?").run(u.id);
    log(req.user, 'staff.approve', u.id);
    res.json({ ok: true });
  });
  app.delete('/api/staff/:uid', auth('specialist'), (req, res) => {
    const u = staffParam(req, res); if (!u) return;
    if (u.status !== 'pending') return bad(res, 400, 'Тек расталмаған өтінішті қабылдамауға болады');
    db.prepare('DELETE FROM users WHERE id = ?').run(u.id);
    log(req.user, 'staff.reject', u.id);
    res.json({ ok: true });
  });

  // ---------- оқушылар базасы (маман) ----------
  app.get('/api/students', auth('specialist'), (req, res) => {
    const rows = db.prepare(`
      SELECT u.id, u.name, u.grade, u.login, u.route_stage,
        (SELECT mood FROM moods m WHERE m.student_id = u.id ORDER BY id DESC LIMIT 1) AS last_mood,
        (SELECT COUNT(*) FROM help_requests h WHERE h.student_id = u.id AND h.status = 'open') AS open_help,
        (SELECT COUNT(*) FROM tasks t WHERE t.student_id = u.id AND t.status != 'done') AS open_tasks,
        (SELECT COUNT(*) FROM goals g WHERE g.student_id = u.id AND g.status = 'active') AS active_goals
      FROM users u WHERE u.role = 'student' AND u.school_id IS ? ORDER BY u.grade, u.name`).all(req.user.school_id);
    res.json(rows);
  });

  function genPassword() { return crypto.randomInt(100000, 999999).toString(); }
  function uniqueLogin(base) {
    const clean = base.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user';
    let login = clean, i = 1;
    while (q.userByLogin.get(login)) login = clean + (++i);
    return login;
  }
  app.post('/api/students', auth('specialist'), (req, res) => {
    const name = str(req.body.name, 80), grade = str(req.body.grade, 20);
    const parentName = str(req.body.parentName, 80);
    if (!name) return bad(res, 400, 'Оқушының аты-жөнін жазыңыз');
    const slug = translit(name.split(/\s+/)[0]);
    const studentLogin = uniqueLogin(str(req.body.login, 32) || slug);
    const sPass = genPassword();
    const sid = db.prepare('INSERT INTO users (role, login, pass, name, grade, school_id) VALUES (?, ?, ?, ?, ?, ?)').run('student', studentLogin, hashPassword(sPass), name, grade, req.user.school_id).lastInsertRowid;
    const out = { student: { id: Number(sid), login: studentLogin, password: sPass } };
    if (parentName) {
      const parentLogin = uniqueLogin('ata' + slug);
      const pPass = genPassword();
      const pid = db.prepare('INSERT INTO users (role, login, pass, name) VALUES (?, ?, ?, ?)').run('parent', parentLogin, hashPassword(pPass), parentName).lastInsertRowid;
      db.prepare('INSERT INTO parent_child (parent_id, student_id) VALUES (?, ?)').run(pid, sid);
      out.parent = { id: Number(pid), login: parentLogin, password: pPass };
    }
    log(req.user, 'student.create', sid);
    res.json(out);
  });
  // Құпиясөзді қалпына келтіру (оқушы немесе ата-ана ұмытып қалса)
  app.post('/api/users/:uid/reset', auth('specialist'), (req, res) => {
    const u = q.userById.get(Number(req.params.uid));
    if (!u || u.role === 'specialist') return bad(res, 404, 'Пайдаланушы табылмады');
    // Тек өз мектебінің оқушысы немесе сол оқушының ата-анасы
    const ok = u.role === 'student' ? canSee(req.user, u.id)
      : db.prepare('SELECT student_id FROM parent_child WHERE parent_id = ?').all(u.id).some((r) => canSee(req.user, r.student_id));
    if (!ok) return bad(res, 403, 'Бұл пайдаланушыға рұқсат жоқ');
    const pw = genPassword();
    db.prepare('UPDATE users SET pass = ? WHERE id = ?').run(hashPassword(pw), u.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(u.id);
    log(req.user, 'password.reset', u.id);
    res.json({ login: u.login, password: pw });
  });

  // ---------- бір оқушының толық деректері (рөлге қарай сүзілген) ----------
  const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
  const authorName = db.prepare('SELECT name, role, sub FROM users WHERE id = ?');
  const withAuthor = (rows) => rows.map((r) => {
    const a = r.author_id ? authorName.get(r.author_id) : null;
    return { ...r, author: a ? { name: a.name, role: a.role, sub: a.sub } : null };
  });

  app.get('/api/student/:id', auth(), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const u = req.user, id = st.id;
    const sections = {};
    for (const r of db.prepare('SELECT section, data, updated_at FROM sections WHERE student_id = ?').all(id)) sections[r.section] = { ...parse(r.data, {}), _updated: r.updated_at };
    const out = { student: { id: st.id, name: st.name, grade: st.grade, route_stage: st.route_stage }, sections };
    out.assessments = withAuthor(db.prepare('SELECT * FROM assessments WHERE student_id = ? ORDER BY created_at, id').all(id));
    out.goals = withAuthor(db.prepare('SELECT * FROM goals WHERE student_id = ? ORDER BY status, id DESC').all(id)).map((g) => ({ ...g, actions: parse(g.actions, {}) }));
    out.tasks = withAuthor(db.prepare('SELECT * FROM tasks WHERE student_id = ? ORDER BY status = \'done\', id DESC').all(id));
    const audiences = u.role === 'student' ? ['family'] : u.role === 'parent' ? ['family', 'parent'] : ['family', 'parent', 'team'];
    out.messages = withAuthor(db.prepare(`SELECT * FROM messages WHERE student_id = ? AND audience IN (${audiences.map(() => '?').join(',')}) ORDER BY id`).all(id, ...audiences));
    out.gallery = db.prepare('SELECT id, file, kind, title, created_at FROM gallery WHERE student_id = ? ORDER BY id DESC').all(id);
    if (u.role !== 'parent') {
      out.moods = db.prepare('SELECT * FROM moods WHERE student_id = ? ORDER BY id DESC LIMIT 60').all(id);
      out.help = withAuthor(db.prepare('SELECT * FROM help_requests WHERE student_id = ? ORDER BY id DESC').all(id).map((h) => ({ ...h, author_id: h.replied_by })));
    }
    if (u.role !== 'student') {
      out.recommendations = withAuthor(db.prepare('SELECT * FROM recommendations WHERE student_id = ? ORDER BY id DESC').all(id));
      out.meetings = withAuthor(db.prepare('SELECT * FROM meetings WHERE student_id = ? ORDER BY COALESCE(when_at, created_at) DESC').all(id));
      out.diary = withAuthor(db.prepare('SELECT * FROM diary WHERE student_id = ? ORDER BY id DESC').all(id));
    }
    if (u.role === 'specialist') {
      // Құпия жазбалар: тек сол маман түріне немесе бүкіл командаға ашық
      out.notes = withAuthor(db.prepare(`SELECT * FROM notes WHERE student_id = ? AND (visibility = 'team' OR sub = ?) ORDER BY id DESC`).all(id, u.sub));
      out.parents = q.parents.all(id);
      out.student.login = st.login;
    }
    res.json(out);
  });

  // Оқушының өз бөлімдері: оны тек оқушының өзі толтырады (маман тек көреді)
  app.put('/api/student/:id/section/:sec', auth('student'), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const def = S.STUDENT_SECTIONS[req.params.sec];
    if (!def) return bad(res, 400, 'Белгісіз бөлім');
    let data = {};
    if (def.list) {
      const items = Array.isArray(req.body.items) ? req.body.items.slice(0, 100) : [];
      data.items = items.map((it) => ({ kind: str(it.kind, 60), title: str(it.title, 300), date: str(it.date, 20) })).filter((it) => it.title);
    } else {
      for (const f of def.fields) data[f.key] = str(req.body[f.key], 2000);
      if (req.params.sec === 'page') data.avatar = str(req.body.avatar, 20);
    }
    db.prepare(`INSERT INTO sections (student_id, section, data, updated_by, updated_at) VALUES (?, ?, ?, ?, datetime('now'))
      ON CONFLICT(student_id, section) DO UPDATE SET data = excluded.data, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
      .run(st.id, req.params.sec, JSON.stringify(data), req.user.id);
    log(req.user, 'section.' + req.params.sec, st.id);
    res.json({ ok: true });
  });

  app.post('/api/student/:id/mood', auth('student'), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const mood = Number(req.body.mood);
    if (!(mood >= 1 && mood <= 5)) return bad(res, 400, 'Көңіл күйді таңдаңыз');
    db.prepare('INSERT INTO moods (student_id, mood, feeling, joy, need_help) VALUES (?, ?, ?, ?, ?)').run(st.id, mood, str(req.body.feeling, 1000), str(req.body.joy, 1000), str(req.body.need_help, 1000));
    log(req.user, 'mood', st.id);
    res.json({ ok: true });
  });

  app.post('/api/student/:id/help', auth('student'), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const to = str(req.body.to, 10);
    if (!S.SUBS[to]) return bad(res, 400, 'Кімге жазатыныңызды таңдаңыз');
    const message = str(req.body.message, 2000);
    if (!message) return bad(res, 400, 'Хабарлама жазыңыз');
    db.prepare('INSERT INTO help_requests (student_id, to_sub, kind, message) VALUES (?, ?, ?, ?)').run(st.id, to, str(req.body.kind, 60), message);
    log(req.user, 'help', st.id);
    res.json({ ok: true });
  });
  app.patch('/api/help/:hid', auth('specialist'), (req, res) => {
    const h = db.prepare('SELECT * FROM help_requests WHERE id = ?').get(Number(req.params.hid));
    if (!h) return bad(res, 404, 'Сұрау табылмады');
    const reply = str(req.body.reply, 2000);
    if (!reply) return bad(res, 400, 'Жауап жазыңыз');
    db.prepare("UPDATE help_requests SET reply = ?, replied_by = ?, status = 'answered' WHERE id = ?").run(reply, req.user.id, h.id);
    log(req.user, 'help.reply', h.id);
    res.json({ ok: true });
  });
  app.get('/api/help', auth('specialist'), (req, res) => {
    res.json(db.prepare(`SELECT h.*, u.name AS student_name, u.grade FROM help_requests h JOIN users u ON u.id = h.student_id
      WHERE u.school_id IS ? ORDER BY h.status = 'answered', h.to_sub = ? DESC, h.id DESC LIMIT 200`).all(req.user.school_id, req.user.sub));
  });

  // Тапсырмалар: маман береді, оқушы мәртебесін өзгертеді
  app.post('/api/student/:id/tasks', auth('specialist'), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const title = str(req.body.title, 200);
    if (!title) return bad(res, 400, 'Тапсырма атауын жазыңыз');
    db.prepare('INSERT INTO tasks (student_id, author_id, kind, title, body, due) VALUES (?, ?, ?, ?, ?, ?)').run(st.id, req.user.id, str(req.body.kind, 60) || S.TASK_KINDS[0], title, str(req.body.body, 3000), str(req.body.due, 20) || null);
    log(req.user, 'task.create', st.id);
    res.json({ ok: true });
  });
  app.patch('/api/tasks/:tid', auth('student', 'specialist'), (req, res) => {
    const t = db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(req.params.tid));
    if (!t || !canSee(req.user, t.student_id)) return bad(res, 404, 'Тапсырма табылмады');
    const status = str(req.body.status, 10);
    if (!['new', 'doing', 'done'].includes(status)) return bad(res, 400, 'Мәртебе қате');
    db.prepare('UPDATE tasks SET status = ?, answer = COALESCE(?, answer) WHERE id = ?').run(status, req.body.answer != null ? str(req.body.answer, 3000) : null, t.id);
    log(req.user, 'task.' + status, t.id);
    res.json({ ok: true });
  });

  // Бірлескен қолдау алаңы — хабарламалар
  app.post('/api/student/:id/messages', auth(), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const text = str(req.body.text, 3000);
    if (!text) return bad(res, 400, 'Хабарлама бос');
    const allowed = req.user.role === 'student' ? ['family'] : req.user.role === 'parent' ? ['family', 'parent'] : ['family', 'parent', 'team'];
    const audience = allowed.includes(req.body.audience) ? req.body.audience : allowed[0];
    db.prepare('INSERT INTO messages (student_id, author_id, audience, text) VALUES (?, ?, ?, ?)').run(st.id, req.user.id, audience, text);
    log(req.user, 'message', st.id);
    res.json({ ok: true });
  });

  // Даму картасы — бағалау (маман; оқушы өзін-өзі бағалай алады)
  app.post('/api/student/:id/assess', auth('specialist', 'student'), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const dir = str(req.body.direction, 20), score = Math.round(Number(req.body.score));
    if (!S.DIRECTIONS[dir]) return bad(res, 400, 'Бағыт қате');
    if (!(score >= 0 && score <= 100)) return bad(res, 400, 'Балл 0–100 аралығында болсын');
    db.prepare('INSERT INTO assessments (student_id, author_id, direction, score, note) VALUES (?, ?, ?, ?, ?)').run(st.id, req.user.id, dir, score, str(req.body.note, 1000));
    log(req.user, 'assess', st.id);
    res.json({ ok: true });
  });

  // Жеке қолдау жоспары / маршрут мақсаттары
  function cleanActions(a) {
    const out = {};
    for (const k of Object.keys(S.GOAL_ROLES)) if (a && typeof a[k] === 'string' && a[k].trim()) out[k] = str(a[k], 1000);
    return out;
  }
  app.post('/api/student/:id/goals', auth('specialist'), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const title = str(req.body.title, 300);
    if (!title) return bad(res, 400, 'Мақсатты жазыңыз');
    const dir = S.DIRECTIONS[req.body.direction] ? req.body.direction : null;
    db.prepare('INSERT INTO goals (student_id, author_id, title, direction, actions, deadline) VALUES (?, ?, ?, ?, ?, ?)').run(st.id, req.user.id, title, dir, JSON.stringify(cleanActions(req.body.actions)), str(req.body.deadline, 20) || null);
    log(req.user, 'goal.create', st.id);
    res.json({ ok: true });
  });
  app.patch('/api/goals/:gid', auth('specialist'), (req, res) => {
    const g = db.prepare('SELECT * FROM goals WHERE id = ?').get(Number(req.params.gid));
    if (!g) return bad(res, 404, 'Мақсат табылмады');
    const status = req.body.status === 'done' ? 'done' : 'active';
    db.prepare('UPDATE goals SET status = ?, result = COALESCE(?, result) WHERE id = ?').run(status, req.body.result != null ? str(req.body.result, 2000) : null, g.id);
    log(req.user, 'goal.' + status, g.id);
    res.json({ ok: true });
  });
  app.patch('/api/student/:id/route', auth('specialist'), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const stage = Math.round(Number(req.body.stage));
    if (!(stage >= 1 && stage <= S.ROUTE.length)) return bad(res, 400, 'Кезең қате');
    db.prepare('UPDATE users SET route_stage = ? WHERE id = ?').run(stage, st.id);
    log(req.user, 'route', st.id);
    res.json({ ok: true });
  });

  // Ата-анаға ұсыныстар
  app.post('/api/student/:id/recommend', auth('specialist'), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const text = str(req.body.text, 3000);
    if (!text) return bad(res, 400, 'Ұсынысты жазыңыз');
    db.prepare('INSERT INTO recommendations (student_id, author_id, text) VALUES (?, ?, ?)').run(st.id, req.user.id, text);
    log(req.user, 'recommend', st.id);
    res.json({ ok: true });
  });

  // Кездесулер: ата-ана жазылады, маман бекітеді
  app.post('/api/student/:id/meetings', auth('specialist', 'parent'), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const kind = S.MEETING_KINDS.includes(req.body.kind) ? req.body.kind : S.MEETING_KINDS[0];
    const title = str(req.body.title, 200) || kind;
    const status = req.user.role === 'specialist' && req.body.when_at ? 'scheduled' : 'requested';
    const withSub = S.SUBS[req.body.with_sub] ? req.body.with_sub : (req.user.role === 'specialist' ? req.user.sub : null);
    db.prepare('INSERT INTO meetings (student_id, author_id, kind, title, with_sub, when_at, status, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(st.id, req.user.id, kind, title, withSub, str(req.body.when_at, 30) || null, status, str(req.body.note, 1000));
    log(req.user, 'meeting.create', st.id);
    res.json({ ok: true });
  });
  app.patch('/api/meetings/:mid', auth('specialist', 'parent'), (req, res) => {
    const m = db.prepare('SELECT * FROM meetings WHERE id = ?').get(Number(req.params.mid));
    if (!m || !canSee(req.user, m.student_id)) return bad(res, 404, 'Кездесу табылмады');
    const allowed = req.user.role === 'parent' ? ['cancelled'] : ['scheduled', 'done', 'cancelled'];
    const status = allowed.includes(req.body.status) ? req.body.status : null;
    if (!status) return bad(res, 400, 'Мәртебе қате');
    db.prepare('UPDATE meetings SET status = ?, when_at = COALESCE(?, when_at) WHERE id = ?').run(status, str(req.body.when_at, 30) || null, m.id);
    log(req.user, 'meeting.' + status, m.id);
    res.json({ ok: true });
  });
  app.get('/api/meetings', auth('specialist'), (req, res) => {
    res.json(db.prepare(`SELECT m.*, u.name AS student_name, u.grade FROM meetings m JOIN users u ON u.id = m.student_id
      WHERE m.status IN ('requested','scheduled') AND u.school_id IS ? ORDER BY m.status = 'scheduled', COALESCE(m.when_at, m.created_at)`).all(req.user.school_id));
  });

  // Отбасылық даму күнделігі
  app.post('/api/student/:id/diary', auth('parent'), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const text = str(req.body.text, 3000);
    if (!text) return bad(res, 400, 'Жазба бос');
    const kind = S.DIARY_KINDS.includes(req.body.kind) ? req.body.kind : S.DIARY_KINDS[0];
    db.prepare('INSERT INTO diary (student_id, author_id, kind, text) VALUES (?, ?, ?, ?)').run(st.id, req.user.id, kind, text);
    log(req.user, 'diary', st.id);
    res.json({ ok: true });
  });

  // Мамандардың жазбалары (диагностика, бақылау)
  app.post('/api/student/:id/notes', auth('specialist'), (req, res) => {
    const st = studentParam(req, res); if (!st) return;
    const kinds = S.NOTE_KINDS[req.user.sub];
    const kind = kinds.kinds.includes(req.body.kind) ? req.body.kind : kinds.kinds[0];
    const text = str(req.body.text, 5000);
    if (!text) return bad(res, 400, 'Жазба бос');
    const visibility = req.body.visibility === 'team' ? 'team' : req.body.visibility === 'own' ? 'own' : kinds.visibility;
    db.prepare('INSERT INTO notes (student_id, author_id, sub, kind, text, visibility) VALUES (?, ?, ?, ?, ?, ?)').run(st.id, req.user.id, req.user.sub, kind, text, visibility);
    log(req.user, 'note', st.id);
    res.json({ ok: true });
  });

  // Даму аналитикасы (топтық — жеке деректерсіз)
  app.get('/api/analytics', auth('specialist'), (req, res) => {
    const sc = req.user.school_id;
    const mine = "student_id IN (SELECT id FROM users WHERE role = 'student' AND school_id IS ?)";
    const students = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'student' AND school_id IS ?").get(sc).n;
    const latest = db.prepare(`SELECT direction, AVG(score) AS avg FROM assessments a
      WHERE id IN (SELECT MAX(id) FROM assessments WHERE ${mine} GROUP BY student_id, direction) GROUP BY direction`).all(sc);
    const first = db.prepare(`SELECT direction, AVG(score) AS avg FROM assessments a
      WHERE id IN (SELECT MIN(id) FROM assessments WHERE ${mine} GROUP BY student_id, direction) GROUP BY direction`).all(sc);
    const moods = db.prepare(`SELECT mood, COUNT(*) AS n FROM moods WHERE created_at >= datetime('now','-14 days') AND ${mine} GROUP BY mood`).all(sc);
    const route = db.prepare("SELECT route_stage AS stage, COUNT(*) AS n FROM users WHERE role = 'student' AND school_id IS ? GROUP BY route_stage").all(sc);
    const tasks = db.prepare(`SELECT status, COUNT(*) AS n FROM tasks WHERE ${mine} GROUP BY status`).all(sc);
    const help = db.prepare(`SELECT COUNT(*) AS n FROM help_requests WHERE status = 'open' AND ${mine}`).get(sc).n;
    const goals = db.prepare(`SELECT status, COUNT(*) AS n FROM goals WHERE ${mine} GROUP BY status`).all(sc);
    res.json({ students, latest, first, moods, route, tasks, help, goals });
  });
  app.get('/api/audit', auth('specialist'), (req, res) => {
    // Тек өз мектебінің пайдаланушыларының әрекеттері
    res.json(db.prepare(`SELECT a.action, a.target, a.created_at, u.name, u.role FROM audit a JOIN users u ON u.id = a.user_id
      WHERE u.school_id IS ? OR u.id IN (SELECT pc.parent_id FROM parent_child pc JOIN users st ON st.id = pc.student_id WHERE st.school_id IS ?)
      ORDER BY a.id DESC LIMIT 100`).all(req.user.school_id, req.user.school_id));
  });

  // ---------- Галерея (ортақ) ----------
  const ALLOWED = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
  app.get('/api/gallery', auth(), (req, res) => {
    res.json(db.prepare(`SELECT g.id, g.file, g.kind, g.title, g.poster, g.created_at, g.student_id, g.uploaded_by, s.name AS student_name, s.grade, u.name AS uploader
      FROM gallery g LEFT JOIN users s ON s.id = g.student_id JOIN users u ON u.id = g.uploaded_by ORDER BY g.id DESC`).all());
  });
  app.post('/api/gallery', auth('specialist', 'student'), (req, res) => {
    let bb;
    try { bb = Busboy({ headers: req.headers, limits: { files: 1, fileSize: MAX_UPLOAD, fields: 5 } }); } catch { return bad(res, 400, 'Файл жіберілмеді'); }
    const fields = {}; let saved = null, failed = null, tooBig = false;
    bb.on('field', (k, v) => { fields[k] = v; });
    bb.on('file', (name, stream, info) => {
      const ext = ALLOWED[info.mimeType];
      if (!ext) { failed = 'Тек фото (JPG, PNG, WEBP) немесе видео (MP4, WEBM, MOV)'; stream.resume(); return; }
      const file = crypto.randomBytes(12).toString('hex') + '.' + ext;
      const dest = path.join(mediaDir, file);
      const out = fs.createWriteStream(dest);
      stream.on('limit', () => { tooBig = true; });
      stream.pipe(out);
      out.on('finish', () => { if (tooBig) fs.rm(dest, () => {}); });
      saved = { file, mime: info.mimeType, kind: info.mimeType.startsWith('video') ? 'video' : 'image', dest, done: new Promise((r) => out.on('close', r)) };
    });
    bb.on('close', async () => {
      if (failed) return bad(res, 400, failed);
      if (!saved) return bad(res, 400, 'Файлды таңдаңыз');
      await saved.done;
      if (tooBig) return bad(res, 413, `Файл тым үлкен (ең көбі ${Math.round(MAX_UPLOAD / 1048576)} МБ)`);
      let studentId = req.user.role === 'student' ? req.user.id : (Number(fields.student_id) || null);
      if (studentId && q.userById.get(studentId)?.role !== 'student') studentId = null;
      const id = db.prepare('INSERT INTO gallery (file, mime, kind, title, student_id, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)').run(saved.file, saved.mime, saved.kind, str(fields.title, 200), studentId, req.user.id).lastInsertRowid;
      log(req.user, 'gallery.upload', id);
      res.json({ ok: true, id: Number(id) });
    });
    req.pipe(bb);
  });
  app.delete('/api/gallery/:gid', auth('specialist', 'student'), (req, res) => {
    const g = db.prepare('SELECT * FROM gallery WHERE id = ?').get(Number(req.params.gid));
    if (!g) return bad(res, 404, 'Табылмады');
    if (req.user.role === 'student' && g.uploaded_by !== req.user.id) return bad(res, 403, 'Тек өз жұмысыңызды өшіре аласыз');
    db.prepare('DELETE FROM gallery WHERE id = ?').run(g.id);
    fs.rm(path.join(mediaDir, g.file), () => {});
    if (g.poster) fs.rm(path.join(mediaDir, path.basename(g.poster)), () => {});
    log(req.user, 'gallery.delete', g.id);
    res.json({ ok: true });
  });
  // Медиа тек жүйеге кірген пайдаланушыларға (балалардың жұмыстары ашық интернетте жатпайды)
  app.get('/media/:file', auth(), (req, res) => {
    const file = path.basename(req.params.file);
    if (!/^[a-f0-9]{24}\.[a-z0-9]{3,4}$/.test(file)) return res.status(404).end();
    res.set('Cache-Control', 'private, max-age=86400');
    res.sendFile(path.join(mediaDir, file), (err) => { if (err && !res.headersSent) res.status(404).end(); });
  });

  // ---------- ЖИ-көмекші ----------
  // ---------- Дауыстап оқу (сервердегі қазақ дауысы) ----------
  const tts = createTTS(path.join(path.dirname(mediaDir), 'tts-cache'));
  app.get('/api/tts', (req, res) => res.json({ available: tts.available, workers: tts.workers, threads: tts.threads }));
  app.post('/api/tts', async (req, res) => {
    if (!tts.available) return bad(res, 503, 'Дауыс қолжетімсіз');
    if (limited('tts:' + req.ip, 60)) return bad(res, 429, 'Тым жиі, сәл күтіңіз');
    const text = String(req.body?.text || '').replace(/\s+/g, ' ').trim().slice(0, 400);
    if (!text) return bad(res, 400, 'Мәтін жоқ');
    try {
      const file = await tts.synth(text);
      res.set('Cache-Control', 'private, max-age=86400');
      res.type('audio/wav').sendFile(file);
    } catch (e) {
      console.error('TTS:', e.message);
      bad(res, 500, 'Дауыс шықпады');
    }
  });

  app.post('/api/ai', auth(), async (req, res) => {
    if (limited('ai:' + req.user.id, 12)) return bad(res, 429, 'Тым жиі сұрап жатырсыз, бір минут күтіңіз');
    const history = Array.isArray(req.body.messages) ? req.body.messages.slice(-12) : [];
    const msgs = history.map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: str(m.content, 2000) })).filter((m) => m.content);
    if (!msgs.length) return bad(res, 400, 'Сұрақ жазыңыз');
    // Контекст: оқушыға — өз деректері, ата-анаға — баласы, маманға — таңдалған оқушы (құпия жазбаларсыз)
    let context = '';
    const sid = Number(req.body.studentId) || (req.user.role === 'student' ? req.user.id : null);
    if (sid && canSee(req.user, sid)) context = studentSummary(db, sid);
    try {
      const answer = await askAI({ user: req.user, messages: msgs, context });
      log(req.user, 'ai', sid);
      res.json({ answer });
    } catch (e) {
      bad(res, 502, e.message || 'ЖИ уақытша жауап бере алмады');
    }
  });

  // ---------- статикалық файлдар ----------
  const web = path.join(__dirname, '..', 'web');
  app.use(express.static(web, { extensions: ['html'], setHeaders: (res) => res.set('Cache-Control', 'no-cache') }));
  app.use('/api', (req, res) => bad(res, 404, 'Табылмады'));
  app.use((req, res) => res.sendFile(path.join(web, 'index.html')));
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => { console.error(err); bad(res, err.status || 500, err.status === 413 ? 'Сұрау тым үлкен' : 'Сервер қатесі'); });
  return app;
}

// ЖИ-ге берілетін қысқа мәлімет (құпия жазбалар, отбасылық жағдай жоқ)
function studentSummary(db, id) {
  const st = db.prepare('SELECT name, grade, route_stage FROM users WHERE id = ?').get(id);
  if (!st) return '';
  const lines = [`Оқушы: ${st.name}${st.grade ? ', ' + st.grade + ' сынып' : ''}. Маршрут кезеңі: ${S.ROUTE[st.route_stage - 1]?.title}.`];
  for (const r of db.prepare('SELECT section, data FROM sections WHERE student_id = ?').all(id)) {
    const def = S.STUDENT_SECTIONS[r.section]; if (!def) continue;
    let d; try { d = JSON.parse(r.data); } catch { continue; }
    if (def.list) { if (d.items?.length) lines.push(`${def.title}: ` + d.items.map((i) => i.title).join('; ')); continue; }
    const parts = def.fields.filter((f) => d[f.key]).map((f) => `${f.label} ${d[f.key]}`);
    if (parts.length) lines.push(`${def.title}: ${parts.join(' | ')}`);
  }
  const latest = db.prepare('SELECT direction, score FROM assessments WHERE id IN (SELECT MAX(id) FROM assessments WHERE student_id = ? GROUP BY direction)').all(id);
  if (latest.length) lines.push('Даму картасы: ' + latest.map((a) => `${S.DIRECTIONS[a.direction].title} ${a.score}%`).join(', '));
  const goals = db.prepare("SELECT title FROM goals WHERE student_id = ? AND status = 'active'").all(id);
  if (goals.length) lines.push('Белсенді мақсаттар: ' + goals.map((g) => g.title).join('; '));
  return lines.join('\n').slice(0, 4000);
}

// Аты-жөнінен логин жасау үшін латынға аудару
function translit(s) {
  const map = { а: 'a', ә: 'a', б: 'b', в: 'v', г: 'g', ғ: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i', к: 'k', қ: 'q', л: 'l', м: 'm', н: 'n', ң: 'n', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ұ: 'u', ү: 'u', ф: 'f', х: 'h', һ: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'y', і: 'i', ь: '', э: 'e', ю: 'iu', я: 'ia' };
  return String(s || '').toLowerCase().split('').map((c) => (map[c] !== undefined ? map[c] : c)).join('').replace(/[^a-z0-9]/g, '');
}

module.exports = { createApp, hashPassword, checkPassword, translit };
