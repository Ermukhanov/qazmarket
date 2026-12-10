// Галереяға алдын ала дайындалған фото/видео. Файлдар репозиторийде AES-256-GCM-мен шифрланған,
// кілт тек серверде (GALLERY_SEED_KEY), сондықтан балалардың суреттері ашық репозиторийде көрінбейді.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '..', 'seed', 'gallery');

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };

// Шифрланған файлды ашып, media қалтасына кездейсоқ атпен жазады
function unpack(key, name, iv, mime, mediaDir) {
  const blob = fs.readFileSync(path.join(DIR, path.basename(name)));
  const d = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'));
  d.setAuthTag(blob.subarray(blob.length - 16));
  const data = Buffer.concat([d.update(blob.subarray(0, blob.length - 16)), d.final()]);
  const file = crypto.randomBytes(12).toString('hex') + '.' + (EXT[mime] || 'bin');
  fs.writeFileSync(path.join(mediaDir, file), data);
  return file;
}

function importSeedGallery(db, mediaDir) {
  const hex = process.env.GALLERY_SEED_KEY;
  const manifestFile = path.join(DIR, 'manifest.json');
  if (!hex || !fs.existsSync(manifestFile)) return;
  db.exec('CREATE TABLE IF NOT EXISTS seed_imports (id TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')))');
  const key = Buffer.from(hex, 'hex');
  const owner = db.prepare("SELECT id FROM users WHERE role = 'specialist' ORDER BY id LIMIT 1").get();
  if (!owner || key.length !== 32) return;
  const done = db.prepare('SELECT 1 FROM seed_imports WHERE id = ?');
  let n = 0;
  for (const item of JSON.parse(fs.readFileSync(manifestFile, 'utf8'))) {
    if (done.get(item.id)) continue;
    try {
      const file = unpack(key, item.file, item.iv, item.mime, mediaDir);
      const poster = item.poster ? unpack(key, item.poster.file, item.poster.iv, item.poster.mime || 'image/jpeg', mediaDir) : null;
      db.prepare('INSERT INTO gallery (file, mime, kind, title, poster, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)').run(file, item.mime, item.kind, item.title || null, poster, owner.id);
      db.prepare('INSERT INTO seed_imports (id) VALUES (?)').run(item.id);
      n += 1;
    } catch (e) {
      console.error('Галереяға қосылмады:', item.id, e.message);
    }
  }
  if (n) console.log(`Галереяға ${n} жұмыс қосылды`);
}

module.exports = { importSeedGallery };
