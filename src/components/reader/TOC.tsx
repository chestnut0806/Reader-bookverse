'use client';

import { useEffect, useState } from 'react';

interface TOCItem {
  label: string;
  href: string;
  subitems?: TOCItem[];
}

interface TxtChapter {
  index: number;
  title: string;
  startPos: number;
}

interface Props {
  bookId: string;
  isTxt?: boolean;
  txtChapters?: TxtChapter[];
  epubTOC?: TOCItem[];
  currentChapter?: number;
  onClose: () => void;
  onNavigate: (href: string) => void;
  onTxtNavigate?: (chapterIdx: number) => void;
}

export default function TOCSidebar({
  bookId,
  isTxt,
  txtChapters,
  epubTOC,
  currentChapter = 0,
  onClose,
  onNavigate,
  onTxtNavigate,
}: Props) {
  const [toc, setToc] = useState<TOCItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isTxt && txtChapters && txtChapters.length > 0) {
      setLoading(false);
      return;
    }
    if (epubTOC && epubTOC.length > 0) {
      setToc(epubTOC);
      setLoading(false);
      return;
    }
    if (!isTxt) {
      loadEpubTOC();
    }
  }, [bookId, isTxt, txtChapters, epubTOC]);

  async function loadEpubTOC() {
    try {
      const ePub = (await import('epubjs')).default;
      const book = ePub(`/api/books/${bookId}/file`);
      const nav = await book.loaded.navigation;
      if (nav?.toc) setToc(nav.toc);
    } catch {}
    setLoading(false);
  }

  return (
    <div className="fixed inset-0 z-50 flex" onClick={onClose}>
      <div className="absolute inset-0 bg-black/20" />
      <div className="relative w-72 max-w-[80vw] h-full bg-white shadow-xl overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="p-4 border-b border-slate-200">
          <h3 className="font-semibold text-slate-900">目录</h3>
        </div>
        <div className="p-2">
          {loading ? (
            <p className="text-sm text-slate-400 p-2">加载中...</p>
          ) : isTxt && txtChapters ? (
            txtChapters.length === 0 ? (
              <p className="text-sm text-slate-400 p-2">未检测到章节</p>
            ) : (
              txtChapters.map((ch, i) => (
                <button
                  key={i}
                  onClick={() => onTxtNavigate?.(ch.index)}
                  className={`w-full text-left px-3 py-2 text-sm rounded-md transition-colors truncate ${
                    i === currentChapter ? 'bg-blue-50 text-blue-700 font-medium' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {ch.title}
                </button>
              ))
            )
          ) : toc.length === 0 ? (
            <p className="text-sm text-slate-400 p-2">未找到目录</p>
          ) : (
            toc.map((item, i) => (
              <button
                key={i}
                onClick={() => onNavigate(item.href)}
                className={`w-full text-left px-3 py-2 text-sm rounded-md transition-colors truncate ${
                  i === currentChapter ? 'bg-blue-50 text-blue-700 font-medium' : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
