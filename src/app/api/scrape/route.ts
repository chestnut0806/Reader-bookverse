import { NextRequest, NextResponse } from 'next/server';
import { createBook } from '@/lib/books';
import { tryFetchWithFallback, parseCatalog, parseChapter } from '@/lib/scraper/fetcher';
import { fetchBqgCatalog, fetchBqgChapter } from '@/lib/scraper/bqg';
import { isBqgApi, matchAdapter } from '@/lib/scraper/registry';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';

const BLOCKED_DOMAINS = ['qidian.com', '起点', 'yuewen.com'];

interface ScrapeJob {
  id: string;
  status: 'running' | 'done' | 'error' | 'cancelled';
  progress: { current: number; total: number } | null;
  result: any | null;
  error: string | null;
  ac: AbortController;
}

const jobs = new Map<string, ScrapeJob>();

setInterval(() => {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [id, job] of jobs) {
    if (job.status !== 'running' && parseInt(id.split('-')[0]) < cutoff) {
      jobs.delete(id);
    }
  }
}, 60_000);

export async function POST(req: NextRequest) {
  const { url, alternatives } = await req.json();
  if (!url) return NextResponse.json({ error: 'URL is required' }, { status: 400 });

  const isBqg = isBqgApi(url);
  const jobId = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  const ac = new AbortController();

  const job: ScrapeJob = {
    id: jobId,
    status: 'running',
    progress: null,
    result: null,
    error: null,
    ac,
  };
  jobs.set(jobId, job);

  const emit = (data: Record<string, unknown>) => {
    if (ac.signal.aborted) return;
    if (data.type === 'progress') {
      job.progress = { current: data.current as number, total: data.total as number };
    } else if (data.type === 'result') {
      job.status = 'done';
      job.result = data.book;
    } else if (data.type === 'error') {
      job.status = 'error';
      job.error = data.message as string;
    }
  };

  if (isBqg) {
    scrapeBqg(url, emit, ac.signal);
  } else {
    scrapeGeneric(url, (alternatives as string[]) || [], emit, ac.signal);
  }

  return NextResponse.json({ jobId }, { status: 202 });
}

export async function GET(req: NextRequest) {
  const jobId = req.nextUrl.searchParams.get('jobId');
  if (!jobId) return NextResponse.json({ error: 'jobId is required' }, { status: 400 });

  const job = jobs.get(jobId);
  if (!job) return NextResponse.json({ error: 'job not found' }, { status: 404 });

  return NextResponse.json({
    status: job.status,
    progress: job.progress,
    result: job.result,
    error: job.error,
  });
}

export async function DELETE(req: NextRequest) {
  const { jobId } = await req.json();
  if (!jobId) return NextResponse.json({ error: 'jobId is required' }, { status: 400 });

  const job = jobs.get(jobId);
  if (!job) return NextResponse.json({ error: 'job not found' }, { status: 404 });

  if (job.status === 'running') {
    job.ac.abort();
    job.status = 'cancelled';
  }

  return NextResponse.json({ status: 'cancelled' });
}

async function scrapeBqg(
  url: string,
  emit: (data: Record<string, unknown>) => void,
  signal: AbortSignal,
) {
  try {
    const catalog = await fetchBqgCatalog(url);
    if (signal.aborted) return;

    if (catalog.chapters.length === 0) {
      emit({ type: 'error', message: '未找到章节列表' });
      return;
    }

    const MAX_CHAPTERS = 5000;
    const chapters = catalog.chapters.slice(0, MAX_CHAPTERS);

    const results: { index: number; title: string; body: string }[] = [];
    const CONCURRENCY = 20;
    let completed = 0;

    for (let i = 0; i < chapters.length; i += CONCURRENCY) {
      if (signal.aborted) return;

      const batch = chapters.slice(i, i + CONCURRENCY);
      const batchResults = await Promise.all(
        batch.map(async (ch, bi) => {
          const idx = i + bi;
          try {
            const { title, body } = await fetchBqgChapter(catalog.id, ch.id);
            return { index: idx, title: title || ch.title, body };
          } catch {
            return { index: idx, title: ch.title, body: '[抓取失败]' };
          }
        })
      );
      results.push(...batchResults);
      completed += batchResults.length;
      emit({ type: 'progress', current: completed, total: chapters.length });
    }

    if (signal.aborted) return;

    results.sort((a, b) => a.index - b.index);
    let allContent = `${catalog.title}\n作者：${catalog.author}\n\n`;
    let successCount = 0;
    for (const r of results) {
      allContent += `\n\n${r.title}\n\n${r.body}\n`;
      allContent += `\n${'─'.repeat(40)}\n`;
      if (r.body !== '[抓取失败]') successCount++;
    }

    const booksDir = path.join(process.cwd(), 'data', 'books');
    fs.mkdirSync(booksDir, { recursive: true });
    const fileName = `${randomUUID()}.txt`;
    fs.writeFileSync(path.join(booksDir, fileName), allContent, 'utf-8');

    const cover = await downloadCover(catalog.coverUrl);

    const book = createBook({
      title: catalog.title,
      author: catalog.author,
      cover,
      description: `来源: ${url}`,
      format: 'txt',
      filePath: `data/books/${fileName}`,
      totalChapters: chapters.length,
      source: 'scrape',
      sourceUrl: url,
    });

    emit({
      type: 'result',
      book: {
        ...book,
        wordCount: allContent.length,
        fetchedChapters: successCount,
        totalFound: chapters.length,
      },
    });
  } catch (e: any) {
    if (!signal.aborted) {
      emit({ type: 'error', message: `抓取失败: ${e.message}` });
    }
  }
}

async function scrapeGeneric(
  url: string,
  alternatives: string[],
  emit: (data: Record<string, unknown>) => void,
  signal: AbortSignal,
) {
  try {
    const baseUrl = new URL(url).origin;

    const catalogHtml = await tryFetchWithFallback(url);
    if (signal.aborted) return;

    const parsed = parseCatalog(catalogHtml, baseUrl);

    if (parsed.title === '未知书名' && parsed.chapters.length === 0) {
      emit({ type: 'error', message: '无法解析该页面。请确认粘贴的是小说目录页网址。' });
      return;
    }

    if (parsed.chapters.length === 0) {
      emit({ type: 'error', message: `已找到书名「${parsed.title}」但未找到章节列表。` });
      return;
    }

    const chapterHosts = new Set<string>();
    for (const ch of parsed.chapters.slice(0, 20)) {
      try { chapterHosts.add(new URL(ch.url).hostname); } catch {}
    }
    const blocked = [...chapterHosts].filter((h) => BLOCKED_DOMAINS.some((d) => h.includes(d)));
    if (blocked.length > 0) {
      emit({
        type: 'error',
        message: `已找到书名「${parsed.title}」（${parsed.chapters.length} 章），但章节在 ${blocked.join(', ')}，该站有反爬保护。`,
      });
      return;
    }

    const MAX_CHAPTERS = 5000;
    const chapters = parsed.chapters.slice(0, MAX_CHAPTERS);

    const results: { index: number; title: string; body: string }[] = [];
    const CONCURRENCY = 10;
    let completed = 0;

    for (let i = 0; i < chapters.length; i += CONCURRENCY) {
      if (signal.aborted) return;

      const batch = chapters.slice(i, i + CONCURRENCY);
      const batchResults = await Promise.all(
        batch.map(async (ch, bi) => {
          const idx = i + bi;
          try {
            const html = await fetchChapter(ch.url);
            const { title, body } = parseChapter(html);
            if (body.length > 50) {
              return { index: idx, title: title || ch.title, body };
            }
            return { index: idx, title: ch.title, body: '[内容过短]' };
          } catch {
            return { index: idx, title: ch.title, body: '[抓取失败]' };
          }
        })
      );
      results.push(...batchResults);
      completed += batchResults.length;
      emit({ type: 'progress', current: completed, total: chapters.length });
    }

    if (signal.aborted) return;

    results.sort((a, b) => a.index - b.index);

    let successCount = 0;
    let failCount = 0;
    for (const r of results) {
      if (r.body === '[抓取失败]' || r.body === '[内容过短]') {
        failCount++;
      } else {
        successCount++;
      }
    }

    if (failCount >= 3 && successCount === 0) {
      // Try first alternative source as complete fallback
      if (alternatives.length > 0) {
        emit({ type: 'progress', current: 0, total: chapters.length });
        await scrapeGeneric(alternatives[0], alternatives.slice(1), emit, signal);
        return;
      }
      emit({ type: 'error', message: '前几章全部抓取失败，该站点可能限制了自动访问。' });
      return;
    }

    // Multi-source fallback: re-fetch failed chapters from alternatives
    if (failCount > 0 && alternatives.length > 0 && signal.aborted === false) {
      const failedIndices = results
        .filter((r) => r.body === '[抓取失败]' || r.body === '[内容过短]')
        .map((r) => r.index);

      if (failedIndices.length > 0) {
        const altUrl = alternatives[0];
        try {
          const altBase = new URL(altUrl).origin;
          const altHtml = await tryFetchWithFallback(altUrl);
          if (!signal.aborted) {
            const altParsed = parseCatalog(altHtml, altBase);
            for (const idx of failedIndices) {
              if (idx < altParsed.chapters.length) {
                try {
                  const chHtml = await fetchChapter(altParsed.chapters[idx].url);
                  const { title, body } = parseChapter(chHtml);
                  if (body.length > 50) {
                    results[idx] = { index: idx, title: title || altParsed.chapters[idx].title, body };
                    failCount--;
                    successCount++;
                  }
                } catch {}
              }
            }
          }
        } catch {}
      }
    }

    // Build content string after fallback patches
    let allContent = `${parsed.title}\n作者：${parsed.author}\n\n`;
    for (const r of results) {
      allContent += `\n\n${r.title}\n\n${r.body}\n`;
      allContent += `\n${'─'.repeat(40)}\n`;
    }

    const booksDir = path.join(process.cwd(), 'data', 'books');
    fs.mkdirSync(booksDir, { recursive: true });
    const fileName = `${randomUUID()}.txt`;
    fs.writeFileSync(path.join(booksDir, fileName), allContent, 'utf-8');

    const cover = await downloadCover(parsed.coverUrl);

    const book = createBook({
      title: parsed.title,
      author: parsed.author,
      cover,
      description: parsed.description || `来源: ${url}`,
      format: 'txt',
      filePath: `data/books/${fileName}`,
      totalChapters: chapters.length,
      source: 'scrape',
      sourceUrl: url,
    });

    emit({
      type: 'result',
      book: {
        ...book,
        wordCount: allContent.length,
        fetchedChapters: successCount,
        totalFound: chapters.length,
      },
    });
  } catch (e: any) {
    // On catastrophic error, try alternative source
    if (alternatives.length > 0 && !signal.aborted) {
      emit({ type: 'progress', current: 0, total: 0 });
      await scrapeGeneric(alternatives[0], alternatives.slice(1), emit, signal);
      return;
    }
    if (!signal.aborted) {
      emit({ type: 'error', message: `抓取失败: ${e.message}` });
    }
  }
}

async function fetchChapter(url: string): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        'Accept': 'text/html',
        'Accept-Language': 'zh-CN,zh;q=0.9',
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timeout);
  }
}

async function downloadCover(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;

    const contentType = res.headers.get('content-type') || '';
    let ext = '.jpg';
    if (contentType.includes('png')) ext = '.png';
    else if (contentType.includes('webp')) ext = '.webp';
    else if (contentType.includes('gif')) ext = '.gif';

    const coverDir = path.join(process.cwd(), 'data', 'covers');
    fs.mkdirSync(coverDir, { recursive: true });
    const coverFile = `${randomUUID()}${ext}`;
    fs.writeFileSync(path.join(coverDir, coverFile), Buffer.from(await res.arrayBuffer()));
    return `/api/covers/${coverFile}`;
  } catch {
    return null;
  }
}
