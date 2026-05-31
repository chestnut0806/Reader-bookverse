'use client';

import type { ReaderSettings } from '@/types/book';

interface Props {
  settings: ReaderSettings;
  onChange: (s: ReaderSettings) => void;
  onClose: () => void;
}

const FONT_SIZES = [14, 16, 18, 20, 22, 24];
const LINE_HEIGHTS = [1.4, 1.6, 1.8, 2.0];
const THEMES: { key: ReaderSettings['theme']; label: string; bg: string; text: string }[] = [
  { key: 'light', label: '亮色', bg: '#faf9f7', text: '#1c1c1e' },
  { key: 'sepia', label: '护眼', bg: '#f4ecd8', text: '#5b4636' },
  { key: 'dark', label: '暗黑', bg: '#1c1c1e', text: '#d1d1d1' },
];

export default function ReaderSettingsPanel({ settings, onChange, onClose }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black/20" />
      <div className="relative w-full bg-white rounded-t-2xl p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-slate-900">阅读设置</h3>
          <button onClick={onClose} className="text-slate-400 text-lg">&times;</button>
        </div>

        {/* Theme */}
        <div className="mb-4">
          <p className="text-xs text-slate-500 mb-2">主题</p>
          <div className="flex gap-2">
            {THEMES.map((t) => (
              <button
                key={t.key}
                onClick={() => onChange({ ...settings, theme: t.key })}
                className={`w-16 h-10 rounded-lg text-xs border-2 transition-colors`}
                style={{
                  background: t.bg,
                  color: t.text,
                  borderColor: settings.theme === t.key ? '#2563eb' : '#e2e8f0',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Font Size */}
        <div className="mb-4">
          <p className="text-xs text-slate-500 mb-2">字号</p>
          <div className="flex gap-1">
            {FONT_SIZES.map((size) => (
              <button
                key={size}
                onClick={() => onChange({ ...settings, fontSize: size })}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                  settings.fontSize === size ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {size}
              </button>
            ))}
          </div>
        </div>

        {/* Line Height */}
        <div className="mb-4">
          <p className="text-xs text-slate-500 mb-2">行距</p>
          <div className="flex gap-1">
            {LINE_HEIGHTS.map((lh) => (
              <button
                key={lh}
                onClick={() => onChange({ ...settings, lineHeight: lh })}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                  settings.lineHeight === lh ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {lh}
              </button>
            ))}
          </div>
        </div>

        {/* Font Family */}
        <div className="mb-4">
          <p className="text-xs text-slate-500 mb-2">字体</p>
          <div className="flex gap-2">
            {[
              { key: 'serif' as const, label: '宋体' },
              { key: 'sans' as const, label: '黑体' },
              { key: 'mono' as const, label: '等宽' },
            ].map((f) => (
              <button
                key={f.key}
                onClick={() => onChange({ ...settings, fontFamily: f.key })}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                  settings.fontFamily === f.key ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mode */}
        <div>
          <p className="text-xs text-slate-500 mb-2">翻页模式</p>
          <div className="flex gap-2">
            {[
              { key: 'paginated' as const, label: '左右翻页' },
              { key: 'scroll' as const, label: '上下滚动' },
            ].map((m) => (
              <button
                key={m.key}
                onClick={() => onChange({ ...settings, mode: m.key })}
                className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                  settings.mode === m.key ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
