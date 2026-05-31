import * as cheerio from 'cheerio';
import { chromium } from 'playwright';

let browserPromise: ReturnType<typeof chromium.launch> | null = null;

async function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({ headless: true });
  }
  return browserPromise;
}

export async function fetchHtml(url: string): Promise<string> {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setExtraHTTPHeaders({
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      'Accept-Language': 'zh-CN,zh;q=0.9',
    });
    await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 });

    // Scroll to trigger lazy-loaded content
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(1000);

    return await page.content();
  } finally {
    await page.close();
  }
}

export async function tryFetchWithFallback(url: string): Promise<string> {
  // Try Playwright first (handles SPAs), then fall back to direct fetch
  try {
    return await fetchHtml(url);
  } catch {
    // Fallback: direct fetch for simple static sites
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'zh-CN,zh;q=0.9',
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buffer = Buffer.from(await res.arrayBuffer());
    return decodeBuffer(buffer);
  }
}

async function decodeBuffer(buffer: Buffer): Promise<string> {
  const text = buffer.toString('utf-8');
  if (!text.includes('�')) return text;
  try {
    const iconv = await import('iconv-lite');
    return iconv.default.decode(buffer, 'gbk');
  } catch {
    return text;
  }
}

export interface ParsedBook {
  title: string;
  author: string;
  description: string;
  coverUrl: string | null;
  chapters: { index: number; title: string; url: string }[];
}

export function parseCatalog(html: string, baseUrl: string): ParsedBook {
  const $ = cheerio.load(html);

  const title =
    $('#info h1').first().text().trim() ||
    $('h1').first().text().trim() ||
    $('[class*="bookName"]').text().trim() ||
    $('[class*="book-name"]').text().trim() ||
    $('meta[property="og:novel:book_name"]').attr('content') ||
    $('meta[property="og:title"]').attr('content') ||
    '';

  const author =
    $('#info p').first().text().replace(/作\s*者[：:]\s*/, '').trim() ||
    $('[class*="author"]').first().text().replace(/作\s*者[：:]\s*/, '').trim() ||
    $('meta[property="og:novel:author"]').attr('content') ||
    '';

  const description =
    $('#intro').text().trim() ||
    $('.intro').text().trim() ||
    $('[class*="desc"]').first().text().trim() ||
    $('meta[name="description"]').attr('content') || '';

  let coverUrl: string | null = null;

  // Meta tags first
  coverUrl =
    $('meta[property="og:image"]').attr('content') ||
    $('meta[property="og:novel:cover"]').attr('content') ||
    $('meta[name="image"]').attr('content') ||
    null;

  // Try img elements near book info
  if (!coverUrl) {
    const coverSelectors = [
      '#fmimg img', '.book-img img', '.bookimg img', '.bookCover img',
      '.novel-cover img', '[class*="cover"] img', '[class*="bookImg"] img',
      '.pic img', '.book-info img', '.book_detail img', '#bookimg img',
      'img[src*="bookimg"]', 'img[src*="cover"]', 'img[src*="bookcover"]',
    ];
    for (const sel of coverSelectors) {
      const el = $(sel).first();
      if (el.length) {
        const src = el.attr('src') || el.attr('data-src') || el.attr('data-original');
        if (src) {
          coverUrl = src.startsWith('http') ? src : (src.startsWith('//') ? 'https:' + src : new URL(src, baseUrl).href);
          break;
        }
      }
    }
  }

  const chapters: { index: number; title: string; url: string }[] = [];
  const seen = new Set<string>();

  // Try many common chapter list selectors
  const selectors = [
    '#list dd a',
    '.chapterlist dd a',
    '#chapters a',
    '.catalog a',
    '[class*="chapter"] a',
    '.book-list a',
    '.volume-list a',
    'a[href*="chapter"]',
    'a[href*="/chapter/"]',
    'a[href*="/read/"]',
  ];

  for (const sel of selectors) {
    const links = $(sel);
    if (links.length > 0) {
      links.each((_i, el) => {
        const $a = $(el);
        const href = $a.attr('href') || '';
        const chapterTitle = $a.text().trim();
        if (chapterTitle && href && chapterTitle.length > 1 && !seen.has(href)) {
          seen.add(href);
          let fullUrl = href;
          if (!fullUrl.startsWith('http')) {
            try { fullUrl = new URL(href, baseUrl).href; } catch { return; }
          }
          chapters.push({ index: chapters.length, title: chapterTitle, url: fullUrl });
        }
      });
      break; // Use first matching selector
    }
  }

  return {
    title: cleanText(title) || '未知书名',
    author: cleanText(author) || '未知作者',
    description: cleanText(description),
    coverUrl,
    chapters,
  };
}

export function parseChapter(html: string): { title: string; body: string } {
  const $ = cheerio.load(html);

  const title =
    $('h1').first().text().trim() ||
    $('.bookname h1').text().trim() ||
    $('[class*="chapter-title"]').first().text().trim();

  const body =
    $('#content').text().trim() ||
    $('.box_con #content').text().trim() ||
    $('#chaptercontent').text().trim() ||
    $('.content').text().trim() ||
    $('[class*="chapter-content"]').text().trim() ||
    $('[class*="read-content"]').text().trim();

  const cleaned = body
    .replace(/本章未完.*?请点击下一页继续阅读/g, '')
    .replace(/一秒记住.*?免费阅读/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { title: cleanText(title), body: cleaned };
}

function cleanText(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

export async function closeBrowser() {
  if (browserPromise) {
    const b = await browserPromise;
    await b.close();
    browserPromise = null;
  }
}
