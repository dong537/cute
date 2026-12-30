'use client';

import { useSyncExternalStore } from 'react';
import { Bookmark } from 'lucide-react';

type SavedState = {
  [key: string]: unknown;
  books: string[];
};

const storageKey = 'pet-owner-journey-1';
const emptyState: SavedState = { books: [] };

function read() {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

function decode(raw: string | null): SavedState {
  try {
    const value = JSON.parse(raw || '{}') as Record<string, unknown>;
    return {
      ...emptyState,
      ...value,
      books: Array.isArray(value.books)
        ? value.books.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return emptyState;
  }
}

export function ArticleBookmark({ articleId }: { articleId: string }) {
  const state = decode(useSyncExternalStore(subscribe, read, () => null));
  const saved = state.books.includes(articleId);

  function toggleSaved() {
    try {
      const nextBooks = saved
        ? state.books.filter(id => id !== articleId)
        : [...state.books, articleId];
      localStorage.setItem(storageKey, JSON.stringify({ ...state, books: nextBooks }));
      window.dispatchEvent(new Event('storage'));
    } catch {
      alert('当前浏览器无法保存，请检查本地存储设置。');
    }
  }

  return (
    <button className="outline" aria-pressed={saved} onClick={toggleSaved}>
      <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
      {saved ? '取消收藏' : '收藏文章'}
    </button>
  );
}
