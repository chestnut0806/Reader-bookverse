/**
 * Adapter Registry — maps site patterns to optimized adapters.
 * Extend this to add new source sites.
 */

export interface AdapterEntry {
  name: string;
  domains: string[];
  urlPatterns: string[];
  type: 'api' | 'html';
  concurrency: number;
  /** Relative speed: higher = faster scraping */
  speedScore: number;
  /** Historical reliability: 0-1 */
  reliability: number;
}

const REGISTRY: AdapterEntry[] = [
  {
    name: '笔趣阁 SPA',
    domains: ['apibi.cc', 'bqg'],
    urlPatterns: ['#/book/'],
    type: 'api',
    concurrency: 20,
    speedScore: 10,
    reliability: 0.95,
  },
  {
    name: '笔趣阁 静态',
    domains: ['biquge', 'bqg'],
    urlPatterns: [],
    type: 'html',
    concurrency: 10,
    speedScore: 6,
    reliability: 0.85,
  },
];

export function matchAdapter(url: string): AdapterEntry | null {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    for (const entry of REGISTRY) {
      const domainMatch = entry.domains.some((d) => hostname.includes(d));
      if (!domainMatch) continue;
      if (entry.urlPatterns.length > 0) {
        const patternMatch = entry.urlPatterns.some((p) => url.includes(p));
        if (!patternMatch) continue;
      }
      return entry;
    }
  } catch {}
  return null;
}

export function isBqgApi(url: string): boolean {
  const adapter = matchAdapter(url);
  return adapter?.type === 'api' && adapter.name === '笔趣阁 SPA';
}

export function qualityScore(result: {
  chapterCount: number;
  hasAdapter: boolean;
  accessible: boolean;
}): number {
  if (!result.accessible) return -1;
  let score = result.chapterCount;
  if (result.hasAdapter) score = Math.round(score * 1.5);
  return score;
}

export type QualityTier = 'high' | 'medium' | 'low';

export function qualityTier(result: {
  chapterCount: number;
  hasAdapter: boolean;
  accessible: boolean;
}): QualityTier {
  if (!result.accessible) return 'low';
  const score = qualityScore(result);
  if (result.hasAdapter && result.chapterCount >= 500) return 'high';
  if (score >= 500) return 'medium';
  return 'low';
}
