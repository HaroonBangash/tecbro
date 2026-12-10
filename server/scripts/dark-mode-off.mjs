// Switches off "Dark mode for customers" (Page content › theme): the menu's
// moon button goes, and a visitor who chose dark before sees the light site.
// The owner asked for the button to be removed, Dec 2026. Same as unticking
// the box in the admin; tick it again there to bring the button back.
// node scripts/dark-mode-off.mjs data/tecbro.db [--write]
import { DatabaseSync } from 'node:sqlite';
const db = new DatabaseSync(process.argv[2]);
const write = process.argv.includes('--write');
const row = db.prepare('SELECT value FROM content WHERE key = ?').get('theme');
let theme = {}; try { theme = row ? JSON.parse(row.value) : {}; } catch { /* start clean */ }
console.log('now:', JSON.stringify(theme));
const next = { ...theme, customerDarkMode: false };
if (write) {
  db.prepare(`INSERT INTO content (key, value, updated_at) VALUES (?, ?, datetime('now'))
              ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).run('theme', JSON.stringify(next));
  console.log('saved:', JSON.stringify(next));
} else console.log('dry run: add --write; would save', JSON.stringify(next));
