/**
 * BQG (笔趣阁 SPA) scraper — uses API for chapters, Playwright for catalog
 *
 * Site: bqg128.xyz and similar
 * API:  apibi.cc/api/chapter?id=<bookId>&chapterid=<chapterNum>
 */

import { chromium } from 'playwright';

const API_BASE = 'https://apibi.cc/api';
const CHAPTER_API = `${API_BASE}/chapter`;

export interface BqgSearchResult {
  id: string;
  title: string;
  author: string;
  intro: string;
  chapterCount: number;
  coverUrl: string;
  sourceUrl: string;
}

export async function searchBqgApi(query: string): Promise<BqgSearchResult[]> {
  const searchUrl = `${API_BASE}/search?q=${encodeURIComponent(query)}`;
  const resp = await fetch(searchUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      'Accept-Language': 'zh-CN,zh;q=0.9',
    },
  });
  if (!resp.ok) return [];

  const data: any = await resp.json();
  const items: any[] = data?.data || [];
  if (items.length === 0) return [];

  const results: BqgSearchResult[] = [];
  const top = items.slice(0, 8);

  // Fetch book info in parallel for chapter counts
  const bookInfos = await Promise.all(
    top.map(async (item: any) => {
      try {
        const r = await fetch(`${API_BASE}/book?id=${item.id}`, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          },
        });
        if (!r.ok) return null;
        return await r.json();
      } catch {
        return null;
      }
    })
  );

  for (let i = 0; i < top.length; i++) {
    const item = top[i];
    const info = bookInfos[i];
    const chapterCount = info?.lastchapterid ? parseInt(info.lastchapterid) : 0;
    const bqgHost = 'www.bqg128.xyz';
    const coverUrl = `https://${bqgHost}/bookimg/${Math.floor(parseInt(item.id) / 1000)}/${item.id}.jpg`;
    results.push({
      id: item.id,
      title: item.title || info?.title || '',
      author: item.author || info?.author || '',
      intro: item.intro || '',
      chapterCount,
      coverUrl,
      sourceUrl: `https://${bqgHost}/#/book/${item.id}`,
    });
  }

  return results.filter((r) => r.title && r.chapterCount > 0);
}

export interface BqgBook {
  id: string;
  title: string;
  author: string;
  description: string;
  coverUrl: string | null;
  totalChapters: number;
  chapters: { id: number; title: string }[];
}

export async function fetchBqgCatalog(url: string): Promise<BqgBook> {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(2000);

    // Capture all XHR requests to find book API responses
    const bookInfo: any = {};
    page.on('response', async (resp) => {
      if (resp.url().includes('apibi.cc/api/chapter')) {
        try {
          const data = await resp.json();
          if (data.title) {
            bookInfo.title = data.title;
            bookInfo.author = data.author;
            bookInfo.totalChapters = parseInt(data.cs) || 0;
            bookInfo.id = data.id;
          }
        } catch {}
      }
    });

    // Scroll to trigger lazy loading
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(3000);

    // Extract chapter list and cover from rendered HTML
    const html = await page.content();

    // Cover image
    const coverMatch = html.match(/<img[^>]*src="([^"]*bookimg[^"]*\.(?:jpg|png|webp))"/i);
    const coverPath = coverMatch?.[1] || null;
    const coverUrl = coverPath
      ? (coverPath.startsWith('//') ? 'https:' + coverPath : coverPath.startsWith('/') ? `https://${new URL(url).hostname}${coverPath}` : coverPath)
      : null;

    // Chapter list
    const chapterLinks = html.matchAll(/href="\/#\/book\/\d+\/(\d+)\.html">([^<]+)<\/a>/g);
    const chapters: { id: number; title: string }[] = [];
    for (const m of chapterLinks) {
      chapters.push({ id: parseInt(m[1]), title: m[2].trim() });
    }

    // If we didn't capture book info from XHR, fetch from API
    if (!bookInfo.title && chapters.length > 0) {
      const firstId = chapters[0].id;
      try {
        const resp = await fetch(`${CHAPTER_API}?id=${extractBookId(url)}&chapterid=${firstId}`);
        const data: any = await resp.json();
        bookInfo.title = data.title;
        bookInfo.author = data.author;
        bookInfo.totalChapters = parseInt(data.cs) || chapters.length;
        bookInfo.id = data.id;
      } catch {}
    }

    return {
      id: bookInfo.id || extractBookId(url),
      title: bookInfo.title || '未知书名',
      author: bookInfo.author || '未知作者',
      description: '',
      coverUrl,
      totalChapters: bookInfo.totalChapters || chapters.length,
      chapters,
    };
  } finally {
    await page.close();
    await browser.close();
  }
}

export async function fetchBqgChapter(bookId: string, chapterId: number): Promise<{ title: string; body: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const resp = await fetch(`${CHAPTER_API}?id=${bookId}&chapterid=${chapterId}`, { signal: controller.signal });
    if (!resp.ok) throw new Error(`API ${resp.status}`);
    const data: any = await resp.json();

    return {
      title: data.chaptername || `第${chapterId}章`,
      body: (data.txt || '')
        .replace(/<br>/g, '\n')
        .replace(/&nbsp;/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim(),
    };
  } finally {
    clearTimeout(timeout);
  }
}

function extractBookId(url: string): string {
  const m = url.match(/\/book\/(\d+)/);
  return m?.[1] || '';
}
