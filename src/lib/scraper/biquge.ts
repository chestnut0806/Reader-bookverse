import type { SourceAdapter, ChapterMeta, ChapterContent, BookMetadata } from './adapter';
import * as cheerio from 'cheerio';

export class BiqugeAdapter implements SourceAdapter {
  name = '笔趣阁';
  domain = 'biquge';

  supports(url: string): boolean {
    return url.includes('biquge') || url.includes('bqg');
  }

  parseCatalog(html: string): ChapterMeta[] {
    const $ = cheerio.load(html);
    const chapters: ChapterMeta[] = [];
    $('#list dd a').each((i, el) => {
      const $a = $(el);
      const href = $a.attr('href') || '';
      chapters.push({
        index: i,
        title: $a.text().trim(),
        url: href.startsWith('http') ? href : '',
      });
    });
    return chapters;
  }

  parseChapter(html: string): ChapterContent {
    const $ = cheerio.load(html);
    const title = $('h1').first().text().trim() || $('.bookname h1').text().trim();
    const body = $('#content').text().trim().replace(/\s+/g, '\n');
    return { title, body, wordCount: body.length };
  }

  extractMetadata(html: string): BookMetadata {
    const $ = cheerio.load(html);
    const title = $('#info h1').text().trim();
    const author = $('#info p').first().text().replace('作者：', '').trim();
    const description = $('#intro').text().trim();
    const coverUrl = $('#fmimg img').attr('src') || null;
    return { title, author, description, coverUrl };
  }
}
