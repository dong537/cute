import { statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { validateArticleRepository } from '../../scripts/site/article-content.mjs';

interface PublishedArticleImage {
  name: string;
  alt: string;
  sha256: string;
}

export type ArticleCategory = 'merchant' | 'education' | 'consultation';

export interface PublishedArticle {
  id: string;
  category: ArticleCategory;
  publishedAt: string;
  title: string;
  summary: string;
  author: string;
  sections: { heading: string; paragraphs: string[] }[];
  merchantId?: string;
  images?: PublishedArticleImage[];
}

interface RepositoryArticle extends PublishedArticle {
  merchantId?: string;
  images: PublishedArticleImage[];
}

interface ArticleRow {
  id: string;
  published_at: string;
  content: string;
}

function openLegacyStore() {
  const file = process.env.ARTICLE_STORE_PATH ?? (process.env.NODE_ENV === 'production'
    ? '/opt/cute/shared/articles/published.sqlite'
    : join(process.cwd(), 'data', 'private', 'articles', 'published.sqlite'));

  if (!statSync(/*turbopackIgnore: true*/ file, { throwIfNoEntry: false })) return null;
  return new DatabaseSync(file, { readOnly: true });
}

function toArticle(row: ArticleRow): PublishedArticle {
  const { title, summary, author, sections } = JSON.parse(row.content) as PublishedArticle;
  return { id: row.id, category: 'merchant', publishedAt: row.published_at, title, summary, author, sections };
}

function compareArticles(a: PublishedArticle, b: PublishedArticle) {
  return b.publishedAt.localeCompare(a.publishedAt) || b.id.localeCompare(a.id);
}

async function loadRepository() {
  const articles: RepositoryArticle[] = await validateArticleRepository(process.cwd());
  const db = articles.length ? openLegacyStore() : null;
  if (db) {
    try {
      const exists = db.prepare('SELECT 1 FROM published_articles WHERE id = ?');
      const collision = articles.find(article => exists.get(article.id));
      if (collision) throw new Error('Release article ID matches a legacy article: ' + collision.id);
    } finally {
      db.close();
    }
  }
  articles.sort(compareArticles);
  return {
    articles,
    byId: new Map(articles.map(article => [article.id, article])),
    byMerchant: Map.groupBy(articles.filter(article => article.category === 'merchant'), article => article.merchantId),
  };
}

let repository: ReturnType<typeof loadRepository> | undefined;
function getRepository() {
  // A production process runs against an immutable release.
  if (process.env.NODE_ENV !== 'production') return loadRepository();
  return repository ??= loadRepository();
}

export async function listMerchantArticles(merchantId: string): Promise<RepositoryArticle[]> {
  return (await getRepository()).byMerchant.get(merchantId) ?? [];
}

export async function findPublishedArticle(id: string): Promise<PublishedArticle | null> {
  if (!/^[a-f0-9]{32}$/.test(id)) return null;
  const db = openLegacyStore();
  if (db) {
    try {
      const row = db.prepare('SELECT id, published_at, content FROM published_articles WHERE id = ?')
        .get(id) as ArticleRow | undefined;
      if (row) return toArticle(row);
    } finally {
      db.close();
    }
  }
  return (await getRepository()).byId.get(id) ?? null;
}

export async function listPublishedArticles(page: number, pageSize: number, category?: ArticleCategory) {
  const { articles } = await getRepository();
  const releaseArticles = category ? articles.filter(article => article.category === category) : articles;
  const offset = (page - 1) * pageSize;
  if (category && category !== 'merchant') {
    return { articles: releaseArticles.slice(offset, offset + pageSize), total: releaseArticles.length };
  }
  const db = openLegacyStore();
  if (!db) return { articles: releaseArticles.slice(offset, offset + pageSize), total: releaseArticles.length };

  try {
    const { total: legacyCount } = db.prepare('SELECT COUNT(*) AS total FROM published_articles').get() as { total: number };
    const total = legacyCount + releaseArticles.length;
    if (offset >= total) return { articles: [], total };

    // Even if all release articles come first, these legacy rows still precede the requested page.
    const legacyOffset = Math.max(0, offset - releaseArticles.length);
    const start = offset - legacyOffset;
    const rows = db.prepare(`
      SELECT id, published_at, content FROM published_articles
      ORDER BY published_at DESC, id DESC LIMIT ? OFFSET ?
    `).all(start + pageSize, legacyOffset) as unknown as ArticleRow[];

    const articles = [...releaseArticles, ...rows.map(toArticle)].sort(compareArticles);
    return { articles: articles.slice(start, start + pageSize), total };
  } finally {
    db.close();
  }
}
