import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';
import { parseCatalog } from '@/lib/scraper/fetcher';
import { matchAdapter, qualityScore, qualityTier, type QualityTier } from '@/lib/scraper/registry';
import { searchBqgApi } from '@/lib/scraper/bqg';

const BLOCKED_DOMAINS = ['qidian.com', '起点', 'yuewen.com', 'yunqi.qq.com'];

interface SearchResult {
  title: string;
  author: string;
  sourceUrl: string;
  sourceName: string;
  chapterCount: number;
  hasAdapter: boolean;
  adapterName: string | null;
  accessible: boolean;
  coverUrl: string | null;
  score: number;
  tier: QualityTier;
  alternatives: string[];
}

export async function POST(req: NextRequest) {
  const { query } = await req.json();
  if (!query || !query.trim()) {
    return NextResponse.json({ error: '请输入书名' }, { status: 400 });
  }

  try {
    const searchQuery = `"${query.trim()}" 小说`;

    // Search Bing and BQG API in parallel
    const [bingUrls, bqgResults] = await Promise.all([
      searchBing(searchQuery),
      searchBqgApi(query.trim()),
    ]);

    // Probe Bing URLs for novel content
    const bingProbed = bingUrls.length > 0 ? await probeUrls(bingUrls) : [];

    // Convert BQG API results to SearchResult format
    const bqgSearchResults: SearchResult[] = bqgResults.map((r) => ({
      title: r.title,
      author: r.author,
      sourceUrl: r.sourceUrl,
      sourceName: 'bqg128.xyz',
      chapterCount: r.chapterCount,
      hasAdapter: true,
      adapterName: '笔趣阁 SPA',
      accessible: true,
      coverUrl: r.coverUrl,
      score: 0,
      tier: 'high' as QualityTier,
      alternatives: [],
    }));

    // Merge all results
    const allResults = [...bqgSearchResults, ...bingProbed];

    // Group by title+author for multi-source aggregation
    const grouped = groupByBook(allResults);

    // Score and sort
    const scored = grouped.map((group) => {
      const best = group[0];
      const adapter = matchAdapter(best.sourceUrl);
      return {
        ...best,
        hasAdapter: best.hasAdapter || !!adapter,
        adapterName: best.adapterName || adapter?.name || null,
        score: qualityScore(best),
        tier: qualityTier(best),
        alternatives: group.slice(1).map((r) => r.sourceUrl),
      };
    });

    scored.sort((a, b) => b.score - a.score);

    return NextResponse.json({ results: scored });
  } catch (e: any) {
    return NextResponse.json({ error: `搜索失败: ${e.message}` }, { status: 500 });
  }
}

async function searchBing(query: string): Promise<string[]> {
  const bingUrl = `https://cn.bing.com/search?q=${encodeURIComponent(query)}`;

  const res = await fetch(bingUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
      'Accept': 'text/html',
      'Accept-Language': 'zh-CN,zh;q=0.9',
    },
  });

  if (!res.ok) throw new Error(`Bing returned ${res.status}`);

  const html = await res.text();
  const $ = cheerio.load(html);

  const urls: string[] = [];
  const seen = new Set<string>();

  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href) return;

    if (
      !href.startsWith('http') ||
      href.includes('bing.com') ||
      href.includes('microsoft.com') ||
      href.includes('go.microsoft.com') ||
      href.includes('miit.gov.cn')
    ) return;

    try {
      const u = new URL(href);
      const host = u.hostname.toLowerCase();
      const path = u.pathname.toLowerCase();

      if (
        host.includes('baike.baidu.com') ||
        host.includes('zhuanlan.zhihu.com') ||
        host.includes('hanyu') ||
        host.includes('zidian') ||
        host.includes('hancibao') ||
        host.includes('hgcha.com') ||
        host.includes('youjihao') ||
        host.includes('qq.com')
      ) return;

      const key = u.origin + u.pathname;
      if (!seen.has(key)) {
        seen.add(key);
        urls.push(href);
      }
    } catch {}
  });

  return urls.slice(0, 15);
}

async function probeUrls(urls: string[]): Promise<SearchResult[]> {
  const results: SearchResult[] = [];

  const probePromises = urls.map(async (url) => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);

      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          'Accept': 'text/html',
          'Accept-Language': 'zh-CN,zh;q=0.9',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) return;

      const html = await res.text();
      const parsed = parseCatalog(html, new URL(url).origin);

      if (parsed.chapters.length > 0 && parsed.title !== '未知书名') {
        const hostname = new URL(url).hostname;
        const isBlocked = BLOCKED_DOMAINS.some((d) => hostname.includes(d));

        if (!isBlocked) {
          const adapter = matchAdapter(url);
          results.push({
            title: parsed.title,
            author: parsed.author,
            sourceUrl: url,
            sourceName: hostname.replace('www.', ''),
            chapterCount: parsed.chapters.length,
            hasAdapter: !!adapter,
            adapterName: adapter?.name || null,
            accessible: true,
            coverUrl: parsed.coverUrl,
            score: 0,
            tier: 'low',
            alternatives: [],
          });
        }
      }
    } catch {
      // Skip unreachable URLs
    }
  });

  await Promise.all(probePromises);
  return results;
}

function groupByBook(results: SearchResult[]): SearchResult[][] {
  const groups: SearchResult[][] = [];
  const used = new Set<number>();

  for (let i = 0; i < results.length; i++) {
    if (used.has(i)) continue;
    const group: SearchResult[] = [results[i]];
    used.add(i);

    for (let j = i + 1; j < results.length; j++) {
      if (used.has(j)) continue;
      if (results[i].title === results[j].title && results[i].author === results[j].author) {
        group.push(results[j]);
        used.add(j);
      }
    }

    groups.push(group);
  }

  return groups;
}
