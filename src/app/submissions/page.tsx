import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatCount, formatDate } from '@/components/display';
import { listPublishedArticles } from '@/lib/article-submissions';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '投稿文章' };

const pageSize = 20;

function pageHref(page: number) {
  return page === 1 ? '/submissions' : `/submissions?page=${page}`;
}

export default async function SubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const requested = (await searchParams).page;
  const pageNumber = typeof requested === 'string' && /^\d+$/.test(requested) ? Number(requested) : 1;
  const page = Number.isSafeInteger(pageNumber) && pageNumber > 0 ? pageNumber : 1;
  const { articles, total } = await listPublishedArticles(page, pageSize);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (page > pages) redirect(pageHref(pages));

  return <div className="page-shell secondary-shell">
    <header className="secondary-heading">
      <h1>投稿文章</h1>
      {total > 0 && <p>共 {formatCount(total)} 篇文章，内容由投稿人提供。</p>}
    </header>
    {articles.length > 0 ? <ol className="news-list">
      {articles.map(article => <li key={article.id}>
        <div>
          <p className="eyebrow">
            {article.author || '未署名'}<span className="dot" /><time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time>
          </p>
          <h2><Link href={`/submissions/${article.id}`}>{article.title}</Link></h2>
          <p>{article.summary}</p>
        </div>
      </li>)}
    </ol> : <p>暂无已发布的投稿文章。</p>}
    {pages > 1 && <nav className="pagination" aria-label="投稿文章分页">
      <span>第 {page} / {pages} 页</span>
      <div>
        {page > 1 && <Link href={pageHref(page - 1)} className="page-arrow" aria-label="上一页">
          <ChevronLeft size={17} aria-hidden="true" />
        </Link>}
        <span className="page-number current" aria-current="page">{page}</span>
        {page < pages && <Link href={pageHref(page + 1)} className="page-arrow" aria-label="下一页">
          <ChevronRight size={17} aria-hidden="true" />
        </Link>}
      </div>
    </nav>}
  </div>;
}
