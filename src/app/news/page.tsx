import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { getConfig, getNews } from '@/lib/directory';
import { formatCount, formatDate } from '@/components/display';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '行业资讯索引', robots: { index: false, follow: true } };
export default async function NewsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  if (getConfig().kind !== 'funeral') notFound();
  const news = await getNews();
  const pages = Math.max(1, Math.ceil(news.length / 30)); const requested = Number((await searchParams).page);
  const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, pages) : 1;
  const visibleNews = news.slice((page - 1) * 30, page * 30);
  return <div className="page-shell secondary-shell"><header className="secondary-heading"><p className="eyebrow">原文索引</p><h1>行业资讯</h1><p>{formatCount(news.length)} 条来源标题索引。查看详情将打开原始网站，发布时间与陈述以原文为准。</p></header><ol className="news-list">{visibleNews.map(item => <li key={item.id}><div><p className="eyebrow">{item.categories.join(' · ') || '行业资讯'}<span className="dot" />{formatDate(item.publishedAt)}</p><h2>{item.sourceUrls[0] ? <a href={item.sourceUrls[0]} target="_blank" rel="noopener noreferrer">{item.title}<ArrowUpRight size={18} aria-hidden="true" /></a> : item.title}</h2></div><span>原始来源</span></li>)}</ol>
    {pages > 1 && <nav className="pagination" aria-label="资讯分页"><span>第 {page} / {pages} 页</span><div>{page > 1 && <Link href={'/news?page=' + (page - 1)} className="page-arrow" aria-label="上一页资讯"><ChevronLeft size={17} /></Link>}<span className="page-number current" aria-current="page">{page}</span>{page < pages && <Link href={'/news?page=' + (page + 1)} className="page-arrow" aria-label="下一页资讯"><ChevronRight size={17} /></Link>}</div></nav>}
  </div>;
}
