import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatCount, formatDate } from '@/components/display';
import { listPublishedArticles, type ArticleCategory } from '@/lib/article-submissions';
import { JsonLd } from '@/components/json-ld';
import { breadcrumbSchema, collectionPageSchema, pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

const pageSize = 20;

const categories: { id: ArticleCategory; label: string }[] = [
  { id: 'merchant', label: '商家文章' },
  { id: 'education', label: '科普文章' },
  { id: 'consultation', label: '咨询文章' },
];

function pageHref(page: number, category?: ArticleCategory) {
  const query = new URLSearchParams();
  if (category) query.set('category', category);
  if (page > 1) query.set('page', String(page));
  const search = query.toString();
  return search ? `/submissions?${search}` : '/submissions';
}

function parseCategory(value: string | string[] | undefined): ArticleCategory | undefined {
  return typeof value === 'string' && categories.some(item => item.id === value)
    ? value as ArticleCategory
    : undefined;
}

function parsePage(value: string | string[] | undefined) {
  const pageNumber = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : 1;
  return Number.isSafeInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[]; category?: string | string[] }>;
}): Promise<Metadata> {
  const params = await searchParams;
  const category = parseCategory(params.category);
  const page = parsePage(params.page);
  const validCategory = params.category === undefined || category !== undefined;
  const validPage = params.page === undefined || (
    typeof params.page === 'string' && /^\d+$/.test(params.page) && Number(params.page) > 0
  );
  const validQuery = Object.keys(params).every(key =>
    key === 'page' || key === 'category' || key.startsWith('utm_') || key === 'gclid' || key === 'fbclid',
  );
  const indexable = validCategory && validPage && validQuery;
  const canonicalPath = pageHref(page, category);
  const label = categories.find(item => item.id === category)?.label ?? '投稿文章';
  return pageMetadata({
    title: `${label} | 宠医信源`,
    description: '浏览由投稿人提交并通过格式与资源校验的宠物行业文章。文章内容由投稿人提供，未经本站事实核验。',
    path: canonicalPath,
    indexable,
  });
}

export default async function SubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[]; category?: string | string[] }>;
}) {
  const params = await searchParams;
  const requested = params.page;
  const categoryParam = params.category;
  const category = parseCategory(categoryParam);
  const page = parsePage(requested);
  const { articles, total } = await listPublishedArticles(page, pageSize, category);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (page > pages) redirect(pageHref(pages, category));
  const title = categories.find(item => item.id === category)?.label ?? '投稿文章';
  const breadcrumbs = [
    { name: '首页', path: '/' },
    ...(category ? [{ name: '投稿文章', path: '/submissions' }] : []),
    { name: title, path: pageHref(1, category) },
  ];

  return <div className="page-shell secondary-shell">
    <JsonLd value={breadcrumbSchema(breadcrumbs)} />
    {articles.length > 0 && <JsonLd value={collectionPageSchema({
      path: pageHref(page, category),
      name: page === 1 ? title : `${title} · 第 ${page} 页`,
      description: '由投稿人提交的宠物行业文章列表。文章内容由投稿人提供，未经本站事实核验。',
      items: articles.map(article => ({ name: article.title, path: `/submissions/${article.id}` })),
    })} />}
    <header className="secondary-heading">
      <h1>{title}</h1>
      {total > 0 && <p>共 {formatCount(total)} 篇文章，内容由投稿人提供。</p>}
    </header>
    <nav className="article-category-nav" aria-label="文章类别">
      <Link href="/submissions" aria-current={!category ? 'page' : undefined}>全部</Link>
      {categories.map(item => <Link key={item.id} href={pageHref(1, item.id)} aria-current={category === item.id ? 'page' : undefined}>{item.label}</Link>)}
    </nav>
    {articles.length > 0 ? <ol className="news-list">
      {articles.map(article => <li key={article.id}>
        <div>
          <p className="eyebrow">
            {categories.find(item => item.id === article.category)?.label}<span className="dot" />{article.author || '未署名'}<span className="dot" /><time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>
          </p>
          <h2><Link href={`/submissions/${article.id}`} data-published-article={article.id}>{article.title}</Link></h2>
          <p>{article.summary}</p>
        </div>
      </li>)}
    </ol> : <p>暂无已发布的投稿文章。</p>}
    {pages > 1 && <nav className="pagination" aria-label="投稿文章分页">
      <span>第 {page} / {pages} 页</span>
      <div>
        {page > 1 && <Link href={pageHref(page - 1, category)} className="page-arrow" aria-label="上一页">
          <ChevronLeft size={17} aria-hidden="true" />
        </Link>}
        <span className="page-number current" aria-current="page">{page}</span>
        {page < pages && <Link href={pageHref(page + 1, category)} className="page-arrow" aria-label="下一页">
          <ChevronRight size={17} aria-hidden="true" />
        </Link>}
      </div>
    </nav>}
  </div>;
}
