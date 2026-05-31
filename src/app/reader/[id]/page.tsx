'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import type { Book } from '@/types/book';
import type { ReaderSettings, ReadingProgress } from '@/types/book';
import { loadProgress, saveProgress, loadSettings, saveSettings } from '@/lib/progress';
import ReaderSettingsPanel from '@/components/reader/ReaderSettings';
import TOCSidebar from '@/components/reader/TOC';
import TxtReader, { type TxtReaderHandle } from '@/components/reader/TxtReader';

interface TxtChapter {
  index: number;
  title: string;
  startPos: number;
}

export default function ReaderPage() {
  const params = useParams();
  const bookId = params.id as string;

  const [book, setBook] = useState<Book | null>(null);
  const [loading, setLoading] = useState(true);
  const [rendition, setRendition] = useState<any>(null);
  const [epubBook, setEpubBook] = useState<any>(null);
  const [currentChapter, setCurrentChapter] = useState(0);
  const [totalChapters, setTotalChapters] = useState(0);
  const [epubTOC, setEpubTOC] = useState<any[]>([]);
  const tocRef = useRef<any[]>([]);
  const [showControls, setShowControls] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showTOC, setShowTOC] = useState(false);
  const [settings, setSettings] = useState<ReaderSettings>(loadSettings());
  const [txtChapters, setTxtChapters] = useState<TxtChapter[]>([]);
  const [txtPageIndex, setTxtPageIndex] = useState(0);
  const [savedProgress, setSavedProgress] = useState<ReadingProgress | null>(null);
  const [viewerSize, setViewerSize] = useState({ width: 0, height: 0 });
  const txtReaderRef = useRef<TxtReaderHandle>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const viewerContainerRef = useRef<HTMLDivElement>(null);
  const cancelledRef = useRef(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track viewer container size for fixed EPUB page dimensions
  useEffect(() => {
    const el = viewerContainerRef.current;
    if (!el || book?.format !== 'epub') return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        setViewerSize({ width, height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [book?.format]);

  // Auto-hide controls after 3s of inactivity
  const resetAutoHide = useCallback(() => {
    setShowControls(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => setShowControls(false), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, []);

  useEffect(() => {
    fetch('/api/books')
      .then((r) => r.json())
      .then((books: Book[]) => {
        const b = books.find((b) => b.id === bookId);
        if (b) setBook(b);
      })
      .finally(() => setLoading(false));

    // Load saved progress for position restore
    const saved = loadProgress(bookId);
    if (saved) setSavedProgress(saved);
  }, [bookId]);

  // EPUB init
  useEffect(() => {
    if (!book || book.format !== 'epub' || !viewerRef.current) return;

    cancelledRef.current = false;

    async function initReader() {
      const ePub = (await import('epubjs')).default;
      const bookUrl = `/api/books/${book!.id}/file`;

      const eb = ePub(bookUrl);
      setEpubBook(eb);

      const r = eb.renderTo(viewerRef.current!, {
        width: '100%',
        height: '100%',
        spread: 'none',
        flow: settings.mode === 'scroll' ? 'scrolled-doc' : 'paginated',
      });

      if (cancelledRef.current) return;

      const saved = loadProgress(bookId);
      try {
        await r.display(saved?.cfi || undefined);
      } catch {
        await r.display();
      }

      if (cancelledRef.current) return;

      setRendition(r);
      eb.loaded.navigation.then((nav: any) => {
        if (nav?.toc) {
          tocRef.current = nav.toc;
          setEpubTOC(nav.toc);
          setTotalChapters(nav.toc.length);
        }
      });

      r.on('relocated', (location: any) => {
        const href = location.start?.href || '';
        const toc = tocRef.current;
        const tocIdx = toc.length > 0
          ? toc.findIndex((item: any) => item.href === href)
          : -1;
        const idx = tocIdx >= 0 ? tocIdx : (location.start?.index ?? 0);
        setCurrentChapter(idx);
        saveProgress({
          bookId,
          chapterIndex: idx,
          chapterProgress: location.start?.percentage || 0,
          cfi: location.start?.cfi || '',
          updatedAt: new Date().toISOString(),
        });
      });
    }

    initReader();
    return () => {
      cancelledRef.current = true;
      if (rendition) rendition.destroy();
    };
  }, [book, bookId]);

  // Theme/font updates
  useEffect(() => {
    if (!rendition) return;
    const themes: Record<string, any> = {
      light: { body: { background: '#faf9f7', color: '#1c1c1e' } },
      sepia: { body: { background: '#f4ecd8', color: '#5b4636' } },
      dark: { body: { background: '#1c1c1e', color: '#d1d1d1' } },
    };
    rendition.themes.register('custom', themes[settings.theme] || themes.light);
    rendition.themes.select('custom');
  }, [settings.theme, rendition]);

  useEffect(() => {
    if (!rendition) return;
    rendition.themes.fontSize(`${settings.fontSize}px`);
  }, [settings.fontSize, rendition]);

  useEffect(() => {
    if (!rendition) return;
    rendition.flow(settings.mode === 'scroll' ? 'scrolled-doc' : 'paginated');
  }, [settings.mode, rendition]);

  // Chapter navigation (EPUB)
  const goPrevChapterEpub = useCallback(() => {
    if (!rendition) return;
    const toc = tocRef.current;
    if (toc.length === 0) return;
    const prevIdx = Math.max(0, currentChapter - 1);
    setCurrentChapter(prevIdx);
    rendition.display(toc[prevIdx].href);
  }, [rendition, currentChapter]);

  const goNextChapterEpub = useCallback(() => {
    if (!rendition) return;
    const toc = tocRef.current;
    if (toc.length === 0) return;
    const nextIdx = Math.min(toc.length - 1, currentChapter + 1);
    setCurrentChapter(nextIdx);
    rendition.display(toc[nextIdx].href);
  }, [rendition, currentChapter]);

  // Chapter navigation (TXT)
  const goPrevChapterTxt = useCallback(() => {
    const prevIdx = Math.max(0, currentChapter - 1);
    setCurrentChapter(prevIdx);
    txtReaderRef.current?.goToChapter(prevIdx);
  }, [currentChapter]);

  const goNextChapterTxt = useCallback(() => {
    const nextIdx = Math.min(txtChapters.length - 1, currentChapter + 1);
    setCurrentChapter(nextIdx);
    txtReaderRef.current?.goToChapter(nextIdx);
  }, [currentChapter, txtChapters.length]);

  const handleSettingsChange = useCallback((s: ReaderSettings) => {
    setSettings(s);
    saveSettings(s);
  }, []);

  const handleNavigateTOC = useCallback((href: string) => {
    rendition?.display(href);
    const tocIdx = tocRef.current.findIndex((item: any) => item.href === href);
    if (tocIdx >= 0) setCurrentChapter(tocIdx);
    setShowTOC(false);
  }, [rendition]);

  const handleTxtNavigate = useCallback((chapterIdx: number) => {
    if (chapterIdx < 0 || chapterIdx >= txtChapters.length) return;
    setCurrentChapter(chapterIdx);
    // Sync txtPageIndex to the target chapter's start page
    setTxtPageIndex(txtChapters[chapterIdx].startPos);
    txtReaderRef.current?.goToChapter(chapterIdx);
    setShowTOC(false);
  }, [txtChapters]);

  const handleTxtPageChange = useCallback((pageIndex: number) => {
    setTxtPageIndex(pageIndex);
  }, []);

  // Save TXT progress on chapter/page change
  useEffect(() => {
    if (book?.format !== 'txt' || txtChapters.length === 0) return;
    saveProgress({
      bookId,
      chapterIndex: currentChapter,
      chapterProgress: 0,
      cfi: '',
      pageIndex: txtPageIndex,
      updatedAt: new Date().toISOString(),
    });
  }, [bookId, currentChapter, txtPageIndex, book?.format, txtChapters.length]);

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#faf9f7]">
        <p className="text-slate-400">加载中...</p>
      </div>
    );
  }

  if (!book) {
    return (
      <div className="h-screen flex items-center justify-center bg-[#faf9f7]">
        <p className="text-slate-400">未找到书籍</p>
      </div>
    );
  }

  const themeBg = settings.theme === 'dark' ? '#1c1c1e' : settings.theme === 'sepia' ? '#f4ecd8' : '#faf9f7';
  const isEpub = book.format === 'epub';
  const isTxt = book.format === 'txt';
  const hasChapters = isEpub ? totalChapters > 0 : txtChapters.length > 0;
  const chapterCount = isEpub ? totalChapters : txtChapters.length;
  const goPrevChapter = isEpub ? goPrevChapterEpub : goPrevChapterTxt;
  const goNextChapter = isEpub ? goNextChapterEpub : goNextChapterTxt;
  const goPrevPage = isEpub ? () => rendition?.prev() : () => txtReaderRef.current?.goPrevPage();
  const goNextPage = isEpub ? () => rendition?.next() : () => txtReaderRef.current?.goNextPage();

  // Current chapter title
  const currentChapterTitle = isEpub
    ? (epubTOC[currentChapter]?.label || '')
    : (txtChapters[currentChapter]?.title || '');

  // Page within current chapter (TXT only)
  const txtPageInChapter = txtChapters.length > 0 && currentChapter < txtChapters.length
    ? txtPageIndex - txtChapters[currentChapter].startPos + 1
    : 0;
  const txtTotalPagesInChapter = txtChapters.length > 0 && currentChapter < txtChapters.length
    ? (currentChapter + 1 < txtChapters.length
        ? txtChapters[currentChapter + 1].startPos - txtChapters[currentChapter].startPos
        : Math.max(1, (txtReaderRef.current?.totalPages || 0) - txtChapters[currentChapter].startPos))
    : 0;

  return (
    <div
      className="h-screen flex flex-col"
      style={{ background: themeBg }}
      onMouseMove={resetAutoHide}
      onTouchStart={resetAutoHide}
    >
      {/* Top bar */}
      <div
        className={`sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-slate-200/60 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="h-11 flex items-center justify-between px-4">
          <button onClick={() => window.history.back()} className="text-sm text-blue-500 font-medium">
            书库
          </button>
          <div className="text-center flex-1 mx-4">
            <p className="text-xs text-slate-400 truncate">{book.title}</p>
            {currentChapterTitle && (
              <p className="text-sm font-medium text-slate-900 truncate">{currentChapterTitle}</p>
            )}
          </div>
          <div className="flex items-center gap-3">
            {hasChapters && (
              <button onClick={() => setShowTOC(!showTOC)} className="text-sm text-slate-500">
                目录
              </button>
            )}
            <button onClick={() => setShowSettings(!showSettings)} className="text-sm text-slate-500">
              设置
            </button>
          </div>
        </div>
      </div>

      {/* Reading area */}
      <div ref={viewerContainerRef} className="flex-1 relative overflow-hidden">
        {isEpub ? (
          <div
            ref={viewerRef}
            style={
              viewerSize.width > 0
                ? { width: viewerSize.width, height: viewerSize.height }
                : { width: '100%', height: '100%' }
            }
          />
        ) : (
          <TxtReader
            ref={txtReaderRef}
            bookId={bookId}
            settings={settings}
            onChaptersReady={setTxtChapters}
            onChapterChange={setCurrentChapter}
            onPageChange={handleTxtPageChange}
            initialChapter={savedProgress?.chapterIndex}
            initialPage={savedProgress?.pageIndex}
          />
        )}
      </div>

      {/* Bottom bar */}
      <div
        className={`fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-xl border-t border-slate-200/60 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="h-12 flex items-center justify-between px-4 max-w-lg mx-auto">
          {hasChapters ? (
            <button
              onClick={goPrevChapter}
              className="px-3 py-1.5 text-xs text-blue-500 hover:text-blue-600 disabled:opacity-30"
              disabled={currentChapter <= 0}
            >
              ← 上一章
            </button>
          ) : (
            <div />
          )}
          <button onClick={goPrevPage} className="px-3 py-1.5 text-sm text-slate-600 hover:text-slate-900">
            上一页
          </button>
          <span className="text-xs text-slate-400 text-center">
            {isTxt && txtPageInChapter > 0 && txtTotalPagesInChapter > 0
              ? `${currentChapter + 1}/${chapterCount} 章 · ${txtPageInChapter}/${txtTotalPagesInChapter} 页`
              : `${currentChapter + 1}${chapterCount > 0 ? ` / ${chapterCount}` : ''}`
            }
          </span>
          <button onClick={goNextPage} className="px-3 py-1.5 text-sm text-slate-600 hover:text-slate-900">
            下一页
          </button>
          {hasChapters ? (
            <button
              onClick={goNextChapter}
              className="px-3 py-1.5 text-xs text-blue-500 hover:text-blue-600 disabled:opacity-30"
              disabled={currentChapter >= chapterCount - 1}
            >
              下一章 →
            </button>
          ) : (
            <div />
          )}
        </div>
      </div>

      {/* Overlays */}
      {showSettings && (
        <ReaderSettingsPanel
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showTOC && (
        <TOCSidebar
          bookId={bookId}
          isTxt={isTxt}
          txtChapters={txtChapters}
          epubTOC={epubTOC}
          currentChapter={currentChapter}
          onClose={() => setShowTOC(false)}
          onNavigate={handleNavigateTOC}
          onTxtNavigate={handleTxtNavigate}
        />
      )}
    </div>
  );
}
