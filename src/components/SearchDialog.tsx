'use client';

import { useState, useRef, useEffect } from 'react';
import { useBookStore } from '@/lib/store';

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
  tier: 'high' | 'medium' | 'low';
  alternatives: string[];
}

interface ImportProgress {
  current: number;
  total: number;
}

export default function SearchDialog() {
  const { searchOpen, setSearchOpen } = useBookStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [importing, setImporting] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const jobIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    } else {
      setQuery('');
      setResults([]);
      setError('');
      setStatus('');
      setImportProgress(null);
    }
  }, [searchOpen]);

  if (!searchOpen) return null;

  async function handleSearch() {
    if (!query.trim()) return;
    setSearching(true);
    setError('');
    setStatus('搜索中...');
    setResults([]);

    try {
      const res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: query.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setResults(data.results || []);
        setStatus(data.results?.length ? `找到 ${data.results.length} 个可用源` : '未找到可用源');
      } else {
        setError(data.error || '搜索失败');
      }
    } catch {
      setError('网络错误');
    }
    setSearching(false);
  }

  async function handleImport(result: SearchResult) {
    setImporting(result.sourceUrl);
    setError('');
    setImportProgress(null);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: result.sourceUrl, alternatives: result.alternatives }),
        signal: controller.signal,
      });
      if (!res.ok) {
        setError('导入失败');
        setImporting(null);
        return;
      }

      const { jobId } = await res.json();
      jobIdRef.current = jobId;

      while (true) {
        if (controller.signal.aborted) break;
        await new Promise((r) => setTimeout(r, 500));
        if (controller.signal.aborted) break;

        const pollRes = await fetch(`/api/scrape?jobId=${jobId}`);
        if (!pollRes.ok) continue;
        const job = await pollRes.json();

        if (job.progress) {
          setImportProgress(job.progress);
        }

        if (job.status === 'done' && job.result) {
          useBookStore.getState().addBook(job.result);
          setSearchOpen(false);
          break;
        }
        if (job.status === 'cancelled') {
          setError('已取消抓取');
          break;
        }
        if (job.status === 'error') {
          setError(job.error || '导入失败');
          break;
        }
      }
    } catch {
      setError('导入失败');
    }
    setImporting(null);
    setImportProgress(null);
    abortRef.current = null;
    jobIdRef.current = null;
  }

  async function handleCancel() {
    abortRef.current?.abort();
    if (jobIdRef.current) {
      try { await fetch('/api/scrape', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId: jobIdRef.current }) }); } catch {}
      jobIdRef.current = null;
    }
    setImporting(null);
    setImportProgress(null);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 bg-black/40" onClick={() => setSearchOpen(false)}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg mx-4 max-h-[80vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        {/* Search input */}
        <div className="p-4 border-b border-slate-200">
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setError(''); }}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(); }}
              placeholder="输入书名搜索..."
              className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              disabled={searching}
            />
            <button
              onClick={handleSearch}
              disabled={!query.trim() || searching}
              className="px-4 py-2 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 disabled:opacity-50 transition-colors"
            >
              搜索
            </button>
          </div>
          <p className="text-xs text-slate-400 mt-1.5">
            在互联网上搜索可用的免费小说源
          </p>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-4">
          {searching ? (
            <div className="text-center py-8">
              <div className="animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-2" />
              <p className="text-sm text-slate-500">{status}</p>
            </div>
          ) : error ? (
            <p className="text-sm text-red-500 bg-red-50 rounded-lg p-3">{error}</p>
          ) : results.length > 0 ? (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">{status}</p>
              {results.map((r, i) => {
                const isImporting = importing === r.sourceUrl;
                return (
                  <div key={i} className={`p-3 rounded-xl border transition-colors ${isImporting ? 'border-blue-300 bg-blue-50/50' : r.tier === 'high' ? 'border-green-200 hover:border-green-300' : 'border-slate-200 hover:border-blue-300'}`}>
                    <div className="flex items-start gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-medium text-slate-900 truncate">{r.title}</h4>
                          {r.tier === 'high' && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-700 rounded font-medium">优质源</span>
                          )}
                          {r.hasAdapter && r.tier !== 'high' && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded">适配</span>
                          )}
                          {r.tier === 'medium' && !r.hasAdapter && (
                            <span className="text-[10px] px-1.5 py-0.5 bg-yellow-100 text-yellow-700 rounded">可用</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">{r.author}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[11px] text-slate-400">{r.sourceName}</span>
                          <span className="text-[11px] text-slate-400">{r.chapterCount} 章</span>
                          {r.adapterName && (
                            <span className="text-[10px] text-green-600" title={r.adapterName}>⚡{r.adapterName}</span>
                          )}
                          {r.alternatives.length > 0 && (
                            <span className="text-[10px] text-slate-400">+{r.alternatives.length} 备选</span>
                          )}
                        </div>
                      </div>
                      {isImporting ? (
                        <button
                          onClick={handleCancel}
                          className="flex-shrink-0 px-3 py-1.5 text-xs font-medium text-red-500 border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
                        >
                          取消
                        </button>
                      ) : (
                        <button
                          onClick={() => handleImport(r)}
                          disabled={importing !== null}
                          className="flex-shrink-0 px-3 py-1.5 text-xs font-medium rounded-lg bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-40 transition-colors"
                        >
                          导入
                        </button>
                      )}
                    </div>
                    {isImporting && importProgress && (
                      <div className="mt-3 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>{importProgress.current} / {importProgress.total} 章</span>
                          <span>{Math.round((importProgress.current / importProgress.total) * 100)}%</span>
                        </div>
                        <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-500 rounded-full transition-all duration-300"
                            style={{ width: `${(importProgress.current / importProgress.total) * 100}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : status ? (
            <p className="text-center text-sm text-slate-400 py-8">{status}</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
