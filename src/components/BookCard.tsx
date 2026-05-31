'use client';

import { useState } from 'react';
import type { Book } from '@/types/book';
import Link from 'next/link';
import { useBookStore } from '@/lib/store';

interface BookCardProps {
  book: Book;
  variant?: 'grid' | 'list';
}

export default function BookCard({ book, variant = 'grid' }: BookCardProps) {
  const [confirming, setConfirming] = useState(false);
  const { removeBook } = useBookStore();

  async function handleDelete(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (confirming) {
      await fetch('/api/books', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: book.id }),
      });
      removeBook(book.id);
    } else {
      setConfirming(true);
      setTimeout(() => setConfirming(false), 3000);
    }
  }

  const deleteBtn = (
    <button
      onClick={handleDelete}
      className={`absolute top-2 right-2 z-10 rounded-full w-6 h-6 flex items-center justify-center text-xs transition-all ${
        confirming
          ? 'bg-red-500 text-white'
          : 'bg-black/40 text-white opacity-0 group-hover:opacity-100 hover:bg-red-500'
      }`}
      title={confirming ? '确认删除' : '删除'}
    >
      {confirming ? '!' : '×'}
    </button>
  );

  if (variant === 'list') {
    return (
      <div className="relative group">
        <Link
          href={`/reader/${book.id}`}
          className="flex items-center gap-4 p-3 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <div className="w-12 h-16 bg-slate-200 rounded overflow-hidden flex-shrink-0">
            {book.cover ? (
              <img src={book.cover} alt={book.title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">无封面</div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-medium text-sm text-slate-900 truncate">{book.title}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{book.author}</p>
            {book.progress > 0 && (
              <div className="mt-1.5 h-1 bg-slate-200 rounded-full overflow-hidden w-24">
                <div className="h-full bg-blue-500 rounded-full" style={{ width: `${book.progress}%` }} />
              </div>
            )}
          </div>
        </Link>
        {deleteBtn}
      </div>
    );
  }

  return (
    <div className="relative group">
      <Link href={`/reader/${book.id}`} className="block">
        <div className="aspect-[3/4] bg-slate-200 rounded-lg overflow-hidden shadow-sm group-hover:shadow-md transition-shadow">
          {book.cover ? (
            <img src={book.cover} alt={book.title} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-gradient-to-b from-slate-700 to-slate-900">
              <h3 className="text-white font-medium text-sm text-center leading-tight line-clamp-3">
                {book.title}
              </h3>
              <p className="text-slate-400 text-xs mt-2">{book.author}</p>
            </div>
          )}
        </div>
        <div className="mt-2">
          <h3 className="text-sm font-medium text-slate-900 truncate">{book.title}</h3>
          <p className="text-xs text-slate-500 truncate">{book.author}</p>
          {book.progress > 0 && (
            <div className="mt-1.5 h-1 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-full bg-blue-500 rounded-full transition-all" style={{ width: `${book.progress}%` }} />
            </div>
          )}
        </div>
      </Link>
      {deleteBtn}
    </div>
  );
}
