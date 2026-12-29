import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { ArrowLeft, CalendarDays } from 'lucide-react';
import { formatDate } from '@/components/display';
import { findPublishedArticle } from '@/lib/article-submissions';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };
const getArticle = cache(findPublishedArticle);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getArticle((await params).id);
  return article ? { title: article.title, description: article.summary } : { title: '未找到投稿文章' };
}

export default async function SubmissionPage({ params }: Props) {
  const article = await getArticle((await params).id);
  if (!article) notFound();
  return <div className="page-shell article-shell">
    <nav className="breadcrumb" aria-label="当前位置">
      <Link href="/submissions"><ArrowLeft size={15} aria-hidden="true" />返回投稿文章</Link>
    </nav>
    <article>
      <header className="article-heading">
        <h1>{article.title}</h1>
        <div className="article-byline">
          <span>{article.author || '未署名'}</span>
          <span><CalendarDays size={14} aria-hidden="true" /><time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time></span>
          <span>内容未经本站核验</span>
        </div>
        <p className="article-lead">{article.summary}</p>
      </header>
      <div className="article-content">
        {article.sections.map((section, index) => <section key={index}>
          <h2>{section.heading}</h2>
          {section.paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}
        </section>)}
      </div>
    </article>
  </div>;
}
