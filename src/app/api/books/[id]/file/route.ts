import { NextRequest, NextResponse } from 'next/server';
import { getBookById } from '@/lib/books';
import fs from 'fs';
import path from 'path';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const book = getBookById(id);
  if (!book) return new NextResponse('Not Found', { status: 404 });

  const dataDir = path.join(process.cwd(), 'data');
  const filePath = path.join(dataDir, 'books', path.basename((book as any).file_path || ''));
  if (!fs.existsSync(filePath)) return new NextResponse('File Not Found', { status: 404 });

  const buffer = fs.readFileSync(filePath);
  return new NextResponse(buffer, {
    headers: {
      'Content-Type': 'application/epub+zip',
      'Content-Disposition': 'inline',
      'Cache-Control': 'public, max-age=86400',
    },
  });
}
