import { create } from 'zustand';
import type { Book } from '@/types/book';

interface BookStore {
  books: Book[];
  isLoading: boolean;
  viewMode: 'grid' | 'list';
  importOpen: boolean;
  searchOpen: boolean;

  setBooks: (books: Book[]) => void;
  addBook: (book: Book) => void;
  removeBook: (id: string) => void;
  setLoading: (v: boolean) => void;
  setViewMode: (mode: 'grid' | 'list') => void;
  setImportOpen: (v: boolean) => void;
  setSearchOpen: (v: boolean) => void;
}

export const useBookStore = create<BookStore>((set) => ({
  books: [],
  isLoading: true,
  viewMode: 'grid',
  importOpen: false,
  searchOpen: false,

  setBooks: (books) => set({ books, isLoading: false }),
  addBook: (book) => set((s) => ({ books: [book, ...s.books] })),
  removeBook: (id) => set((s) => ({ books: s.books.filter((b) => b.id !== id) })),
  setLoading: (v) => set({ isLoading: v }),
  setViewMode: (mode) => set({ viewMode: mode }),
  setImportOpen: (v) => set({ importOpen: v }),
  setSearchOpen: (v) => set({ searchOpen: v }),
}));
