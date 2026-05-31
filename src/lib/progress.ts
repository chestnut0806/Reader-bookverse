import type { ReadingProgress, ReaderSettings } from '@/types/book';

const PROGRESS_PREFIX = 'bookverse_progress_';
const SETTINGS_KEY = 'bookverse_settings';

export function loadProgress(bookId: string): ReadingProgress | null {
  try {
    const data = localStorage.getItem(PROGRESS_PREFIX + bookId);
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
}

export function saveProgress(progress: ReadingProgress): void {
  progress.updatedAt = new Date().toISOString();
  localStorage.setItem(PROGRESS_PREFIX + progress.bookId, JSON.stringify(progress));
}

export function loadSettings(): ReaderSettings {
  try {
    const data = localStorage.getItem(SETTINGS_KEY);
    return data ? JSON.parse(data) : getDefaultSettings();
  } catch {
    return getDefaultSettings();
  }
}

export function saveSettings(settings: ReaderSettings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

function getDefaultSettings(): ReaderSettings {
  return {
    fontSize: 16,
    lineHeight: 1.6,
    fontFamily: 'serif',
    theme: 'light',
    mode: 'paginated',
  };
}
