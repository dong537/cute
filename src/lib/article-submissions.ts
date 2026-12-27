import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface PublishedArticleInput {
  title: string;
  summary: string;
  author: string;
  sections: { heading: string; paragraphs: string[] }[];
}

export interface PublishedArticle extends PublishedArticleInput {
  id: string;
  publishedAt: string;
}

interface ArticleRow {
  id: string;
  published_at: string;
  content: string;
}

function openStore() {
  const file = process.env.ARTICLE_STORE_PATH ?? (process.env.NODE_ENV === 'production'
    ? '/opt/cute/shared/articles/published.sqlite'
    : join(process.cwd(), 'data', 'private', 'articles', 'published.sqlite'));

  mkdirSync(dirname(file), { recursive: true, mode: 0o750 });
  const db = new DatabaseSync(file);
  try {
    db.exec(`
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS published_articles (
        id TEXT PRIMARY KEY,
        published_at TEXT NOT NULL,
        content TEXT NOT NULL,
        request_key TEXT UNIQUE
      ) STRICT;
      CREATE INDEX IF NOT EXISTS published_articles_by_date ON published_articles (published_at DESC, id DESC);
    `);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

function toArticle(row: ArticleRow): PublishedArticle {
  const input = JSON.parse(row.content) as PublishedArticleInput;
  return { ...input, id: row.id, publishedAt: row.published_at };
}

export function createPublishedArticle(input: PublishedArticleInput, requestKey: string | null) {
  const id = randomUUID().replaceAll('-', '');
  const publishedAt = new Date().toISOString();
  const content = JSON.stringify(input);
  const db = openStore();
  try {
    const result = db.prepare(`
      INSERT INTO published_articles (id, published_at, content, request_key)
      VALUES (?, ?, ?, ?) ON CONFLICT(request_key) DO NOTHING
    `).run(id, publishedAt, content, requestKey);
    if (result.changes === 1) return { status: 'created', article: { ...input, id, publishedAt } } as const;

    const existing = db.prepare('SELECT id, published_at, content FROM published_articles WHERE request_key = ?')
      .get(requestKey) as ArticleRow | undefined;
    if (!existing) throw new Error('Article retry record is missing');
    if (existing.content !== content) return { status: 'conflict' } as const;
    return { status: 'existing', article: toArticle(existing) } as const;
  } finally {
    db.close();
  }
}

export function findPublishedArticle(id: string): PublishedArticle | null {
  if (!/^[a-f0-9]{32}$/.test(id)) return null;
  const db = openStore();
  try {
    const row = db.prepare('SELECT id, published_at, content FROM published_articles WHERE id = ?')
      .get(id) as ArticleRow | undefined;
    return row ? toArticle(row) : null;
  } finally {
    db.close();
  }
}

export function listPublishedArticles(page: number, pageSize: number) {
  const db = openStore();
  try {
    const { total } = db.prepare('SELECT COUNT(*) AS total FROM published_articles').get() as { total: number };
    const rows = db.prepare(`
      SELECT id, published_at, content FROM published_articles
      ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?
    `).all(pageSize, (page - 1) * pageSize) as unknown as ArticleRow[];
    return { articles: rows.map(toArticle), total };
  } finally {
    db.close();
  }
}
