'use client';

import { useState, useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from 'react';
import type { ReaderSettings } from '@/types/book';

interface Chapter {
  index: number;
  title: string;
  startPos: number;
}

export interface TxtReaderHandle {
  goToChapter: (idx: number) => void;
  goPrevPage: () => void;
  goNextPage: () => void;
  totalPages: number;
  currentPage: number;
}

const CHARS_PER_PAGE = 800;

interface Props {
  bookId: string;
  settings: ReaderSettings;
  onChaptersReady?: (chapters: Chapter[]) => void;
  onChapterChange?: (index: number) => void;
  onPageChange?: (pageIndex: number) => void;
  initialChapter?: number;
  initialPage?: number;
}

const TxtReader = forwardRef<TxtReaderHandle, Props>(function TxtReader(
  { bookId, settings, onChaptersReady, onChapterChange, onPageChange, initialChapter, initialPage },
  ref
) {
  const [pages, setPages] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [currentChapter, setCurrentChapter] = useState(0);
  const [loading, setLoading] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const restoredRef = useRef(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/books/${bookId}/file`);
        const text = await res.text();
        const { chapters: detected, pages: allPages } = parseContent(text);
        setChapters(detected);
        setPages(allPages);
        onChaptersReady?.(detected);
      } catch {
        setPages(['无法加载内容']);
      }
      setLoading(false);
    }
    load();
  }, [bookId]);

  // Navigate to chapter
  const goToChapter = useCallback((idx: number) => {
    if (idx < 0 || idx >= chapters.length) return;
    restoredRef.current = true;
    setCurrentChapter(idx);
    setPage(chapters[idx].startPos);
    onChapterChange?.(idx);
  }, [chapters, onChapterChange]);

  const goPrevPage = useCallback(() => {
    setPage((p) => Math.max(0, p - 1));
  }, []);

  const goNextPage = useCallback(() => {
    setPage((p) => Math.min(pages.length - 1, p + 1));
  }, [pages.length]);

  useImperativeHandle(ref, () => ({
    goToChapter,
    goPrevPage,
    goNextPage,
    totalPages: pages.length,
    currentPage: page,
  }), [goToChapter, goPrevPage, goNextPage, pages.length, page]);

  // Detect chapter changes on page flip
  useEffect(() => {
    let newChapter = 0;
    for (let i = chapters.length - 1; i >= 0; i--) {
      if (page >= chapters[i].startPos) {
        newChapter = i;
        break;
      }
    }
    if (newChapter !== currentChapter) {
      setCurrentChapter(newChapter);
      onChapterChange?.(newChapter);
    }
    onPageChange?.(page);
  }, [page, chapters, currentChapter, onChapterChange, onPageChange]);

  // Navigate to initial chapter + page (position restore — fires once)
  useEffect(() => {
    if (restoredRef.current) return;
    if (chapters.length === 0 || pages.length === 0) return;

    const chapIdx = initialChapter !== undefined && initialChapter > 0 && initialChapter < chapters.length
      ? initialChapter : 0;
    const pgIdx = initialPage !== undefined && initialPage > 0 && initialPage < pages.length
      ? initialPage : 0;

    if (chapIdx > 0) {
      goToChapter(chapIdx);
    }
    if (pgIdx > chapters[chapIdx].startPos) {
      setPage(pgIdx);
    }

    restoredRef.current = true;
  }, [chapters.length, pages.length, initialChapter, initialPage]);

  const totalPages = pages.length;
  const chapterTitles = chapters.map((c) => c.title);

  const fontMap: Record<string, string> = {
    serif: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", serif',
    sans: '"PingFang SC", "Microsoft YaHei", sans-serif',
    mono: '"SF Mono", "Cascadia Code", monospace',
  };

  const themeStyles: Record<string, { bg: string; color: string }> = {
    light: { bg: '#faf9f7', color: '#1c1c1e' },
    sepia: { bg: '#f4ecd8', color: '#5b4636' },
    dark: { bg: '#1c1c1e', color: '#d1d1d1' },
  };

  const theme = themeStyles[settings.theme] || themeStyles.light;

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center" style={{ background: theme.bg }}>
        <p className="text-slate-400">加载中...</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="h-full overflow-y-auto px-6 py-8"
      style={{
        background: theme.bg,
        color: theme.color,
        fontSize: `${settings.fontSize}px`,
        lineHeight: settings.lineHeight,
        fontFamily: fontMap[settings.fontFamily] || fontMap.serif,
      }}
    >
      <div className="max-w-2xl mx-auto">
        {chapters.length > 0 && (
          <p className="text-center text-xs opacity-30 mb-4">
            {chapterTitles[currentChapter] || ''}
          </p>
        )}
        <pre
          className="whitespace-pre-wrap font-[inherit]"
          style={{ fontFamily: 'inherit' }}
        >
          {pages[page] || ''}
        </pre>
      </div>
    </div>
  );
});

export default TxtReader;

function parseContent(text: string): { chapters: Chapter[]; pages: string[] } {
  // Detect chapter headings: 第X章, Chapter X, 第X节, etc.
  const chapterPattern = /^(第[零一二三四五六七八九十百千\d]+[章节回]|Chapter\s+\d+|第\d+节|序[章言]?|前言|楔子|尾声|后记|番外)/;
  const lines = text.split('\n');
  const chapters: Chapter[] = [];
  let currentChapterBody = '';
  let chapterStartPage = 0;

  const allPages: string[] = [];
  let pageBuf = '';

  function flushPage(force = false) {
    if (pageBuf.trim() || force) {
      allPages.push(pageBuf);
      pageBuf = '';
    }
  }

  function appendToPages(content: string) {
    const paras = content.split('\n');
    for (const p of paras) {
      const trimmed = p.trim();
      if (!trimmed && !pageBuf) continue;
      if ((pageBuf + '\n' + trimmed).length > CHARS_PER_PAGE && pageBuf.trim()) {
        flushPage();
        pageBuf = trimmed;
      } else {
        pageBuf += (pageBuf ? '\n' : '') + (trimmed || '');
      }
    }
  }

  for (const line of lines) {
    const trimmed = line.trim();
    const match = trimmed.match(chapterPattern);
    if (match && trimmed.length < 80) {
      if (currentChapterBody || chapters.length === 0) {
        if (chapters.length > 0) {
          appendToPages(currentChapterBody);
          currentChapterBody = '';
        }
        chapters.push({
          index: chapters.length,
          title: trimmed,
          startPos: allPages.length,
        });
      } else {
        chapters.push({
          index: 0,
          title: trimmed,
          startPos: 0,
        });
      }
      continue;
    }
    currentChapterBody += (currentChapterBody ? '\n' : '') + line;
  }

  // Last chapter
  if (currentChapterBody) {
    appendToPages(currentChapterBody);
  }

  if (chapters.length === 0) {
    chapters.push({ index: 0, title: '正文', startPos: 0 });
  }

  flushPage();

  return { chapters, pages: allPages };
}
