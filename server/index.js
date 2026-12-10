// Іске қосу: node server/index.js  (PORT, DATA_DIR, DEEPSEEK_API_KEY, ADMIN_LOGIN/ADMIN_PASSWORD, DEMO_MODE)
const path = require('node:path');
const { open, DATA_DIR } = require('./db');
const { createApp } = require('./app');
const { seed, ensureDemo, lockDemo } = require('./seed');
const { importSeedGallery } = require('./seed-gallery');

const db = open();
seed(db);
ensureDemo(db);
lockDemo(db);
importSeedGallery(db, path.join(DATA_DIR, 'media'));
const app = createApp(db, { mediaDir: path.join(DATA_DIR, 'media') });
const port = Number(process.env.PORT || 3000);
app.listen(port, '0.0.0.0', () => {
  console.log(`Өрле: http://localhost:${port}`);
  console.log(`ЖИ-көмекші: ${(process.env.ANTHROPIC_API_KEY || process.env.DEEPSEEK_API_KEY) ? 'қосулы' : 'кілт жоқ (DEEPSEEK_API_KEY)'}`);
});
