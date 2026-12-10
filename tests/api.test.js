// Рөлдік қолжетімділікті тексеру: node --test tests/
process.env.TTS_OFF = '1'; // тесттерде дауыс моделі жүктелмейді
const test = require('node:test');
const assert = require('node:assert');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mk-'));
process.env.DATA_DIR = dir;
process.env.DEMO_MODE = '1';
const { open } = require('../server/db');
const { createApp } = require('../server/app');
const { seed, ensureDemo } = require('../server/seed');

let base, server;
test.before(async () => {
  const db = open(path.join(dir, 't.db'));
  seed(db);
  ensureDemo(db);
  server = createApp(db, { mediaDir: path.join(dir, 'media') }).listen(0);
  await new Promise((r) => server.on('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
test.after(() => server.close());

async function login(login, role) {
  const r = await fetch(base + '/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login, password: 'mumkindik', role }) });
  assert.equal(r.status, 200);
  const cookie = r.headers.get('set-cookie').split(';')[0];
  return (p, opts = {}) => fetch(base + p, { ...opts, headers: { cookie, 'content-type': 'application/json', ...(opts.headers || {}) } });
}

test('wrong password is refused, email login works', async () => {
  const r = await fetch(base + '/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: 'oqushy@orle.kz', password: 'wrong1' }) });
  assert.equal(r.status, 401);
  await login('OQUSHY@orle.kz');
});

async function register(body) {
  const r = await fetch(base + '/register', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'secret1', password2: 'secret1', ...body }) });
  const data = await r.json();
  const cookie = r.headers.get('set-cookie')?.split(';')[0];
  return { status: r.status, data, call: (p, opts = {}) => fetch(base + p, { ...opts, headers: { cookie, 'content-type': 'application/json', ...(opts.headers || {}) } }) };
}

test('registration: validation, parent invite, school isolation, staff approval', async () => {
  assert.equal((await register({ role: 'student', name: 'Тест Оқушы', email: 'bad', school: 'Сынақ мектебі', grade: '5' })).status, 400);
  assert.equal((await register({ role: 'student', name: 'Тест Оқушы', email: 'a@b.kz', password2: 'other1', school: 'Сынақ мектебі', grade: '5' })).status, 400);
  const st = await register({ role: 'student', name: 'Тест Оқушы', email: 'test.student@mail.kz', school: 'Сынақ  мектебі', grade: '5 Ә' });
  assert.equal(st.status, 200);
  assert.equal((await register({ role: 'student', name: 'Тест Оқушы', email: 'TEST.student@mail.kz', school: 'x x x', grade: '5' })).status, 409);
  const me = await (await st.call('/me')).json();
  assert.match(me.invite_code, /^[A-Z0-9]{6}$/);

  const parent = await register({ role: 'parent', name: 'Тест Ата-ана', email: 'test.parent@mail.kz', code: me.invite_code.toLowerCase() });
  assert.equal(parent.data.child, 'Тест Оқушы');
  assert.equal((await parent.call('/student/' + me.id)).status, 200);
  const lone = await register({ role: 'parent', name: 'Басқа Ата-ана', email: 'other.parent@mail.kz' });
  assert.equal((await lone.call('/me/children', { method: 'POST', body: JSON.stringify({ child: 'тест оқушы', childPassword: 'nope11' }) })).status, 400);
  assert.equal((await lone.call('/me/children', { method: 'POST', body: JSON.stringify({ child: 'тест оқушы', childPassword: 'secret1' }) })).status, 200);

  // Мектептің алғашқы маманы белсенді, екіншісі — растауды күтеді. Атауы әр түрлі жазылса да бір мектеп
  const t1 = await register({ role: 'specialist', sub: 'teacher', subject: 'Математика', name: 'Бірінші Маман', email: 'first.sp@mail.kz', school: 'сынақ мектебі' });
  assert.equal(t1.data.status, 'active');
  const list = await (await t1.call('/students')).json();
  assert.deepEqual(list.map((x) => x.name), ['Тест Оқушы']);
  const t2 = await register({ role: 'specialist', sub: 'psych', name: 'Екінші Маман', email: 'second.sp@mail.kz', school: 'Сынақ мектебі' });
  assert.equal(t2.data.status, 'pending');
  assert.equal((await t2.call('/students')).status, 403);
  const staff = await (await t1.call('/staff')).json();
  const pending = staff.find((x) => x.status === 'pending');
  assert.equal((await t1.call(`/staff/${pending.id}/approve`, { method: 'POST', body: '{}' })).status, 200);
  assert.equal((await t2.call('/students')).status, 200);

  // Басқа мектептің маманы бұл оқушыны көрмейді
  const demo = await login('aleumettik@orle.kz');
  assert.equal((await demo('/student/' + me.id)).status, 403);
  assert.ok(!(await (await demo('/students')).json()).some((x) => x.id === me.id));
});

test('student sees only self and no confidential data', async () => {
  const s = await login('oqushy', 'student');
  const me = await (await s('/me')).json();
  const own = await (await s('/student/' + me.id)).json();
  assert.ok(!('notes' in own) && !('recommendations' in own) && !('diary' in own));
  assert.ok(own.messages.every((m) => m.audience === 'family'));
  assert.equal((await s('/student/' + (me.id + 1))).status, 403);
  assert.equal((await s('/students')).status, 403);
});

test('parent sees own child but not moods, help or notes', async () => {
  const p = await login('ata', 'parent');
  const me = await (await p('/me')).json();
  const kid = me.children[0].id;
  const d = await (await p('/student/' + kid)).json();
  assert.ok(!('moods' in d) && !('help' in d) && !('notes' in d));
  assert.ok(d.messages.every((m) => m.audience !== 'team'));
  assert.equal((await p('/student/' + (kid + 1))).status, 403);
});

test('specialist sees own-confidential notes only for own sub', async () => {
  const t = await login('mugalim', 'specialist');
  const d = await (await t('/student/4')).json();
  assert.ok(d.notes.every((n) => n.visibility === 'team' || n.sub === 'teacher'));
  const ps = await login('psixolog', 'specialist');
  const d2 = await (await ps('/student/4')).json();
  assert.ok(d2.notes.some((n) => n.sub === 'psych' && n.visibility === 'own'));
});

test('student-filled section is visible to specialist', async () => {
  const s = await login('oqushy', 'student');
  await s('/student/4/section/interests', { method: 'PUT', body: JSON.stringify({ favorite: 'Шахмат' }) });
  const t = await login('aleumettik', 'specialist');
  const d = await (await t('/student/4')).json();
  assert.equal(d.sections.interests.favorite, 'Шахмат');
});

test('cross-site POST is blocked', async () => {
  const s = await login('oqushy', 'student');
  const r = await s('/student/4/mood', { method: 'POST', headers: { origin: 'https://evil.example' }, body: JSON.stringify({ mood: 3 }) });
  assert.equal(r.status, 403);
});
