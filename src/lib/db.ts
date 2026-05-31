import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'data', 'bookverse.db');

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    initSchema(db);
  }
  return db;
}

function initSchema(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT 'Unknown',
      cover TEXT,
      description TEXT DEFAULT '',
      format TEXT NOT NULL DEFAULT 'epub',
      file_path TEXT NOT NULL,
      total_chapters INTEGER DEFAULT 0,
      current_chapter INTEGER DEFAULT 0,
      progress REAL DEFAULT 0,
      added_at TEXT DEFAULT (datetime('now')),
      last_read_at TEXT,
      source TEXT DEFAULT 'upload',
      source_url TEXT
    );

    CREATE TABLE IF NOT EXISTS reading_progress (
      book_id TEXT PRIMARY KEY,
      chapter_index INTEGER DEFAULT 0,
      chapter_progress REAL DEFAULT 0,
      cfi TEXT DEFAULT '',
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (book_id) REFERENCES books(id)
    );
  `);
}
