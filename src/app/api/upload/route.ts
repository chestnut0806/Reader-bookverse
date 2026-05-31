import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { extractEpubMetadata } from '@/lib/epub-parser';
import { createBook } from '@/lib/books';

export async function POST(req: NextRequest) {
  const formData = await req.formData();
  const file = formData.get('file') as File | null;
  const sourceUrl = formData.get('sourceUrl') as string | null;

  if (!file) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const ext = path.extname(file.name).toLowerCase();

  // Save file
  const booksDir = path.join(process.cwd(), 'data', 'books');
  if (!fs.existsSync(booksDir)) fs.mkdirSync(booksDir, { recursive: true });

  const fileName = `${randomUUID()}${ext}`;
  const filePath = path.join(booksDir, fileName);
  fs.writeFileSync(filePath, buffer);

  // Parse metadata
  let title = file.name.replace(ext, '');
  let author = 'Unknown';
  let cover: string | null = null;
  let totalChapters = 1;

  if (ext === '.epub') {
    const meta = extractEpubMetadata(filePath);
    title = meta.title;
    author = meta.author;
    cover = meta.cover;
    totalChapters = meta.totalChapters;
  }

  const book = createBook({
    title,
    author,
    cover,
    description: '',
    format: ext === '.epub' ? 'epub' : 'txt',
    filePath: `data/books/${fileName}`,
    totalChapters,
    source: sourceUrl ? 'scrape' : 'upload',
    sourceUrl: sourceUrl || null,
  });

  return NextResponse.json(book, { status: 201 });
}
