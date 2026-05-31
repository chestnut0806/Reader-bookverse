import { getDb } from './db';
import type { Book } from '@/types/book';
import { randomUUID } from 'crypto';

export function getAllBooks(): Book[] {
  const db = getDb();
  return db.prepare('SELECT * FROM books ORDER BY last_read_at DESC NULLS LAST, added_at DESC').all() as Book[];
}

export function getBookById(id: string): Book | undefined {
  const db = getDb();
  return db.prepare('SELECT * FROM books WHERE id = ?').get(id) as Book | undefined;
}

export function createBook(book: Omit<Book, 'id' | 'addedAt' | 'lastReadAt' | 'currentChapter' | 'progress'>): Book {
  const db = getDb();
  const id = randomUUID();
  db.prepare(`
    INSERT INTO books (id, title, author, cover, description, format, file_path, total_chapters, source, source_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, book.title, book.author, book.cover, book.description, book.format, book.filePath, book.totalChapters, book.source, book.sourceUrl);
  return getBookById(id)!;
}

export function updateBookProgress(id: string, currentChapter: number, progress: number): void {
  const db = getDb();
  db.prepare(`
    UPDATE books SET current_chapter = ?, progress = ?, last_read_at = datetime('now') WHERE id = ?
  `).run(currentChapter, progress, id);
}

export function deleteBook(id: string): void {
  const db = getDb();
  db.prepare('DELETE FROM books WHERE id = ?').run(id);
  db.prepare('DELETE FROM reading_progress WHERE book_id = ?').run(id);
}
