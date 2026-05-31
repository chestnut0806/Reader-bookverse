import { NextRequest, NextResponse } from 'next/server';
import { getAllBooks, createBook, deleteBook } from '@/lib/books';
import { extractEpubMetadata } from '@/lib/epub-parser';

export async function GET() {
  const books = getAllBooks();
  // Map DB fields to camelCase for frontend
  const mapped = books.map((b: any) => ({
    id: b.id,
    title: b.title,
    author: b.author,
    cover: b.cover,
    description: b.description,
    format: b.format,
    filePath: b.file_path,
    totalChapters: b.total_chapters,
    currentChapter: b.current_chapter,
    progress: b.progress,
    addedAt: b.added_at,
    lastReadAt: b.last_read_at,
    source: b.source,
    sourceUrl: b.source_url,
  }));
  return NextResponse.json(mapped);
}

export async function POST(req: NextRequest) {
  const { title, author, cover, description, format, filePath, totalChapters, source, sourceUrl } = await req.json();
  const book = createBook({ title, author, cover, description, format, filePath, totalChapters, source, sourceUrl });
  return NextResponse.json(book, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const { id } = await req.json();
  deleteBook(id);
  return NextResponse.json({ success: true });
}
