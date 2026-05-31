'use client';

import { useEffect } from 'react';
import { useBookStore } from '@/lib/store';
import BookCard from '@/components/BookCard';
import ImportDialog from '@/components/ImportDialog';
import SearchDialog from '@/components/SearchDialog';

export default function Home() {
  const { books, isLoading, viewMode, setViewMode, setBooks, setImportOpen, setSearchOpen } = useBookStore();

  useEffect(() => {
    fetch('/api/books')
      .then((r) => r.json())
      .then(setBooks)
      .catch(() => setBooks([]));
  }, [setBooks]);

  return (
    <div className="min-h-screen bg-[#f5f5f7]">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-[#f5f5f7]/90 backdrop-blur-xl border-b border-slate-200/60">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <h1 className="text-xl font-bold text-slate-900">书库</h1>
          <div className="flex items-center gap-2">
            {/* View toggle */}
            <div className="flex bg-slate-200/60 rounded-lg p-0.5">
              <button
                onClick={() => setViewMode('grid')}
                className={`px-3 py-1.5 text-xs rounded-md transition-colors ${viewMode === 'grid' ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}
              >
                网格
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`px-3 py-1.5 text-xs rounded-md transition-colors ${viewMode === 'list' ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}
              >
                列表
              </button>
            </div>
            <button
              onClick={() => setSearchOpen(true)}
              className="ml-2 px-4 py-2 bg-slate-700 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors"
            >
              搜索
            </button>
            <button
              onClick={() => setImportOpen(true)}
              className="px-4 py-2 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 transition-colors"
            >
              导入
            </button>
          </div>
        </div>
      </header>

      {/* Bookshelf */}
      <main className="max-w-6xl mx-auto px-6 py-8">
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <p className="text-slate-400">加载中...</p>
          </div>
        ) : books.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <div className="w-20 h-20 bg-slate-200 rounded-2xl mb-4 flex items-center justify-center">
              <svg className="w-10 h-10 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
              </svg>
            </div>
            <p className="text-slate-600 font-medium mb-1">书架是空的</p>
            <p className="text-slate-400 text-sm mb-4">导入你的第一本书开始阅读</p>
            <button
              onClick={() => setImportOpen(true)}
              className="px-4 py-2 bg-blue-500 text-white text-sm font-medium rounded-lg hover:bg-blue-600 transition-colors"
            >
              导入书籍
            </button>
          </div>
        ) : viewMode === 'list' ? (
          <div className="space-y-1">
            {books.map((book) => (
              <BookCard key={book.id} book={book} variant="list" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-5">
            {books.map((book) => (
              <BookCard key={book.id} book={book} />
            ))}
          </div>
        )}
      </main>

      <ImportDialog />
      <SearchDialog />
    </div>
  );
}
