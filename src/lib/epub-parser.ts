import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import AdmZip from 'adm-zip';

export interface EpubMetadata {
  title: string;
  author: string;
  cover: string | null;
  description: string;
  totalChapters: number;
}

export function extractEpubMetadata(filePath: string): EpubMetadata {
  const content = fs.readFileSync(filePath);
  const zip = new AdmZip(content);

  let title = 'Unknown Title';
  let author = 'Unknown';
  let description = '';
  let cover: string | null = null;
  let totalChapters = 0;

  try {
    const container = zip.readAsText('META-INF/container.xml');
    const opfMatch = container.match(/full-path="([^"]+)"/);
    const opfPath = opfMatch?.[1] || '';
    const opfDir = opfPath ? path.dirname(opfPath) : '';

    if (opfPath) {
      const opf = zip.readAsText(opfPath);

      title = opf.match(/<dc:title[^>]*>([^<]+)<\/dc:title>/)?.[1] || title;
      author = opf.match(/<dc:creator[^>]*>([^<]+)<\/dc:creator>/)?.[1] || author;
      description = opf.match(/<dc:description[^>]*>([^<]+)<\/dc:description>/)?.[1] || '';

      // Cover image
      const coverId = opf.match(/name="cover"[^>]*content="([^"]+)"/)?.[1] || '';
      if (coverId) {
        const coverRe = new RegExp(`id="${coverId}"[^>]*href="([^"]+)"`);
        const coverHref = opf.match(coverRe)?.[1];
        if (coverHref) {
          const coverFullPath = path.join(opfDir, coverHref);
          const coverData = zip.readFile(coverFullPath);
          if (coverData) {
            const coverDir = path.join(process.cwd(), 'data', 'covers');
            if (!fs.existsSync(coverDir)) fs.mkdirSync(coverDir, { recursive: true });
            const ext = path.extname(coverHref);
            const coverFile = `${randomUUID()}${ext}`;
            fs.writeFileSync(path.join(coverDir, coverFile), coverData);
            cover = `/api/covers/${coverFile}`;
          }
        }
      }

      // Count chapters
      const spineMatches = opf.matchAll(/<itemref[^>]*idref="([^"]+)"/g);
      totalChapters = [...spineMatches].length || 1;
    }
  } catch {
    totalChapters = 1;
  }

  return { title, author, cover, description, totalChapters };
}
