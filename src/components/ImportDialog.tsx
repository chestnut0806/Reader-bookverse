'use client';

import { useState, useRef, useCallback } from 'react';
import { useBookStore } from '@/lib/store';

interface ScrapeProgress {
  current: number;
  total: number;
}

export default function ImportDialog() {
  const { importOpen, setImportOpen, addBook } = useBookStore();
  const [tab, setTab] = useState<'file' | 'url'>('file');
  const [url, setUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<ScrapeProgress | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const jobIdRef = useRef<string | null>(null);

  const handleCancel = useCallback(async () => {
    abortRef.current?.abort();
    // Tell server to cancel the scrape
    if (jobIdRef.current) {
      try { await fetch('/api/scrape', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jobId: jobIdRef.current }) }); } catch {}
      jobIdRef.current = null;
    }
    setUploading(false);
    setStatus('');
    setProgress(null);
  }, []);

  if (!importOpen) return null;

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setStatus('解析文件中...');
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch('/api/upload', { method: 'POST', body: formData });
      if (res.ok) {
        const book = await res.json();
        addBook(book);
        setImportOpen(false);
      } else {
        const err = await res.json();
        setError(err.error || '导入失败');
      }
    } catch {
      setError('网络错误，请重试');
    }
    setUploading(false);
    setStatus('');
  }

  async function handleUrlImport() {
    if (!url.trim()) return;
    setUploading(true);
    setError('');
    setProgress(null);
    setStatus('正在抓取目录...');

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      // Start the scrape job
      const startRes = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
        signal: controller.signal,
      });

      if (!startRes.ok) {
        const err = await startRes.json();
        setError(err.error || '抓取失败');
        setUploading(false);
        abortRef.current = null;
        return;
      }

      const { jobId } = await startRes.json();
      jobIdRef.current = jobId;

      // Poll for progress
      while (true) {
        if (controller.signal.aborted) break;

        await new Promise((r) => setTimeout(r, 500));

        if (controller.signal.aborted) break;

        const pollRes = await fetch(`/api/scrape?jobId=${jobId}`);
        if (!pollRes.ok) continue;

        const job = await pollRes.json();

        if (job.progress) {
          setProgress(job.progress);
          setStatus('正在抓取章节…');
        }

        if (job.status === 'done' && job.result) {
          addBook(job.result);
          setImportOpen(false);
          setUrl('');
          setProgress(null);
          break;
        }

        if (job.status === 'cancelled') {
          setError('已取消抓取');
          break;
        }

        if (job.status === 'error') {
          setError(job.error || '抓取失败');
          break;
        }
      }
    } catch (e: any) {
      if (e.name === 'AbortError') {
        setError('已取消抓取');
      } else {
        setError('网络错误，请重试');
      }
    }
    setUploading(false);
    abortRef.current = null;
    jobIdRef.current = null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setImportOpen(false)}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 mx-4" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold text-slate-900 mb-4">导入书籍</h2>

        <div className="flex gap-1 bg-slate-100 rounded-lg p-1 mb-4">
          <button
            className={`flex-1 py-2 text-sm rounded-md transition-colors ${tab === 'file' ? 'bg-white shadow text-slate-900 font-medium' : 'text-slate-500'}`}
            onClick={() => setTab('file')}
          >
            本地文件
          </button>
          <button
            className={`flex-1 py-2 text-sm rounded-md transition-colors ${tab === 'url' ? 'bg-white shadow text-slate-900 font-medium' : 'text-slate-500'}`}
            onClick={() => setTab('url')}
          >
            网页链接
          </button>
        </div>

        {tab === 'file' ? (
          <div
            className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center hover:border-blue-400 transition-colors cursor-pointer"
            onClick={() => fileRef.current?.click()}
          >
            <input ref={fileRef} type="file" accept=".epub,.txt" className="hidden" onChange={handleFileUpload} />
            {uploading ? (
              <div>
                <div className="animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-2" />
                <p className="text-slate-500">{status}</p>
              </div>
            ) : (
              <>
                <p className="text-slate-600 text-sm">点击选择文件</p>
                <p className="text-slate-400 text-xs mt-1">支持 EPUB、TXT 格式</p>
              </>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div>
              <input
                type="url"
                value={url}
                onChange={(e) => { setUrl(e.target.value); setError(''); }}
                placeholder="粘贴小说的目录页网址..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={uploading}
              />
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                粘贴小说网站的<b>目录页</b>链接（包含所有章节列表的页面），不是正文页面
              </p>
            </div>
            {uploading ? (
              <div className="text-center py-3">
                {progress ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span>{progress.current} / {progress.total}</span>
                      <span>{Math.round((progress.current / progress.total) * 100)}%</span>
                    </div>
                    <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-500 rounded-full transition-all duration-300"
                        style={{ width: `${(progress.current / progress.total) * 100}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-400">{status}</p>
                  </div>
                ) : (
                  <div>
                    <div className="animate-spin w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-2" />
                    <p className="text-sm text-slate-500">{status}</p>
                  </div>
                )}
                <button
                  onClick={handleCancel}
                  className="mt-3 px-4 py-1.5 text-xs text-red-500 border border-red-200 rounded-lg hover:bg-red-50 transition-colors"
                >
                  取消抓取
                </button>
              </div>
            ) : (
              <button
                onClick={handleUrlImport}
                disabled={!url.trim()}
                className="w-full py-2 bg-blue-500 text-white rounded-lg text-sm font-medium hover:bg-blue-600 disabled:opacity-50 transition-colors"
              >
                开始抓取
              </button>
            )}
            {error && (
              <p className="text-sm text-red-500 bg-red-50 rounded-lg p-2">{error}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
