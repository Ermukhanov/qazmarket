// SQLite база (Node-тың кіріктірілген node:sqlite модулі — сыртқы тәуелділік жоқ).
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(path.join(DATA_DIR, 'media'), { recursive: true });

function open(file = path.join(DATA_DIR, 'mumkindik.db')) {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK (role IN ('student','parent','specialist')),
      sub TEXT CHECK (sub IN ('social','psych','teacher')),
      login TEXT NOT NULL UNIQUE COLLATE NOCASE,
      pass TEXT NOT NULL,
      name TEXT NOT NULL,
      grade TEXT,
      route_stage INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS parent_child (
      parent_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (parent_id, student_id)
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    );
    -- Оқушы өзі толтыратын бөлімдер (Менің парақшам, қабілеттерім, ...)
    CREATE TABLE IF NOT EXISTS sections (
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      section TEXT NOT NULL,
      data TEXT NOT NULL,
      updated_by INTEGER REFERENCES users(id),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (student_id, section)
    );
    CREATE TABLE IF NOT EXISTS moods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mood INTEGER NOT NULL CHECK (mood BETWEEN 1 AND 5),
      feeling TEXT, joy TEXT, need_help TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT,
      status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','doing','done')),
      due TEXT, answer TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS help_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_sub TEXT NOT NULL CHECK (to_sub IN ('social','psych','teacher')),
      kind TEXT, message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered')),
      reply TEXT, replied_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- Бірлескен қолдау алаңы: family — оқушы+ата-ана+мамандар, parent — ата-ана+мамандар, team — тек мамандар
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id),
      audience TEXT NOT NULL CHECK (audience IN ('family','parent','team')),
      text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- Даму картасы: 6 бағыт бойынша бағалау (маман немесе оқушының өзі)
    CREATE TABLE IF NOT EXISTS assessments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id),
      direction TEXT NOT NULL, score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100), note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- Жеке қолдау жоспары / даму маршрутының мақсаттары
    CREATE TABLE IF NOT EXISTS goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id),
      title TEXT NOT NULL, direction TEXT,
      actions TEXT NOT NULL DEFAULT '{}',
      deadline TEXT, status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','done')),
      result TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id),
      text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS meetings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL, title TEXT NOT NULL, with_sub TEXT, when_at TEXT,
      status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','scheduled','done','cancelled')),
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS diary (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL, text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- Мамандардың жазбалары. own — тек сол маман түріне (психолог/әлеуметтік педагог/мұғалім), team — барлық мамандарға
    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_id INTEGER NOT NULL REFERENCES users(id),
      sub TEXT NOT NULL, kind TEXT NOT NULL, text TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'own' CHECK (visibility IN ('own','team')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS gallery (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file TEXT NOT NULL, mime TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN ('image','video')),
      title TEXT, student_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      uploaded_by INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- Ақпаратты кім және қашан өзгерткенін тіркеу
    CREATE TABLE IF NOT EXISTS audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER, action TEXT NOT NULL, target TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  // Мектептер және тіркелу үшін қосымша бағандар (ескі базаларға да қосылады)
  db.exec(`CREATE TABLE IF NOT EXISTS schools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    norm TEXT NOT NULL UNIQUE, -- кіші әріппен, бос орынсыз: «Ақтөбе №21» = «ақтөбе  №21»
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  const ucols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  const addCol = (name, def) => { if (!ucols.includes(name)) db.exec(`ALTER TABLE users ADD COLUMN ${name} ${def}`); };
  addCol('email', 'TEXT COLLATE NOCASE');
  addCol('school_id', 'INTEGER REFERENCES schools(id)');
  addCol('status', "TEXT NOT NULL DEFAULT 'active'");
  addCol('subject', 'TEXT');
  addCol('invite_code', 'TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_email ON users(email) WHERE email IS NOT NULL');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_invite ON users(invite_code) WHERE invite_code IS NOT NULL');
  // Видеоға мұқаба (poster) бағаны — ескі базаларға да қосылады
  if (!db.prepare('PRAGMA table_info(gallery)').all().some((c) => c.name === 'poster')) db.exec('ALTER TABLE gallery ADD COLUMN poster TEXT');
  return db;
}

module.exports = { open, DATA_DIR };
