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
const { seed } = require('../server/seed');

let base, server;
test.before(async () => {
  const db = open(path.join(dir, 't.db'));
  seed(db);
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

test('wrong role is refused', async () => {
  const r = await fetch(base + '/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: 'oqushy', password: 'mumkindik', role: 'parent' }) });
  assert.equal(r.status, 403);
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
