export interface ChapterMeta {
  index: number;
  title: string;
  url: string;
}

export interface ChapterContent {
  title: string;
  body: string;
  wordCount: number;
}

export interface BookMetadata {
  title: string;
  author: string;
  description: string;
  coverUrl: string | null;
}

export interface SourceAdapter {
  name: string;
  domain: string;
  supports(url: string): boolean;
  parseCatalog(html: string): ChapterMeta[];
  parseChapter(html: string): ChapterContent;
  extractMetadata(html: string): BookMetadata;
}
