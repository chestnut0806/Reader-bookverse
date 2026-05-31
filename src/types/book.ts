export interface Book {
  id: string;
  title: string;
  author: string;
  cover: string | null;
  description: string;
  format: 'epub' | 'txt';
  filePath: string;
  totalChapters: number;
  currentChapter: number;
  progress: number; // 0-100
  addedAt: string;
  lastReadAt: string | null;
  source: 'upload' | 'scrape';
  sourceUrl: string | null;
}

export interface Chapter {
  index: number;
  title: string;
  href: string;
}

export interface ReadingProgress {
  bookId: string;
  chapterIndex: number;
  chapterProgress: number; // 0-1 within chapter
  cfi: string; // EPUB CFI location
  pageIndex?: number; // TXT page index
  updatedAt: string;
}

export interface ReaderSettings {
  fontSize: number; // 14-24
  lineHeight: number; // 1.4-2.0
  fontFamily: 'serif' | 'sans' | 'mono';
  theme: 'light' | 'sepia' | 'dark';
  mode: 'paginated' | 'scroll';
}
