import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { employeeSeed } from './employees.js';

const defaultPath = fileURLToPath(new URL('../../../data/inference-attack.sqlite', import.meta.url));

export function openInferenceDatabase(databasePath = defaultPath) {
  if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true });

  const db = new Database(databasePath);
  try {
    db.transaction(() => {
      db.exec(`CREATE TABLE IF NOT EXISTS zamestnanci (
        id INTEGER PRIMARY KEY,
        meno TEXT NOT NULL,
        oddelenie TEXT NOT NULL,
        vek INTEGER NOT NULL CHECK (vek BETWEEN 18 AND 100),
        plat INTEGER NOT NULL CHECK (plat > 0)
      ) STRICT`);

      if (db.prepare('SELECT 1 FROM zamestnanci LIMIT 1').get()) return;

      const insert = db.prepare(
        'INSERT INTO zamestnanci (id, meno, oddelenie, vek, plat) VALUES (?, ?, ?, ?, ?)',
      );
      for (const employee of employeeSeed) insert.run(...employee);
    }).immediate();
    db.pragma('query_only = ON');
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
