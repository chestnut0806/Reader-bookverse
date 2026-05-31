'use client';

interface ReaderControlsProps {
  title: string;
  onBack: () => void;
  onTOC: () => void;
  onSettings: () => void;
  chapterIndex: number;
  totalChapters: number;
}

export default function ReaderControls({
  title,
  onBack,
  onTOC,
  onSettings,
  chapterIndex,
  totalChapters,
}: ReaderControlsProps) {
  return (
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-slate-200/60">
      <div className="h-12 flex items-center justify-between px-4">
        <button onClick={onBack} className="text-sm text-blue-500 font-medium hover:text-blue-600">
          书库
        </button>
        <div className="text-center">
          <p className="text-sm font-medium text-slate-900 truncate max-w-[200px]">{title}</p>
          {totalChapters > 0 && (
            <p className="text-xs text-slate-400">
              第 {chapterIndex + 1} / {totalChapters} 章
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={onTOC} className="text-sm text-slate-500 hover:text-slate-900 px-2 py-1">
            目录
          </button>
          <button onClick={onSettings} className="text-sm text-slate-500 hover:text-slate-900 px-2 py-1">
            设置
          </button>
        </div>
      </div>
    </header>
  );
}
