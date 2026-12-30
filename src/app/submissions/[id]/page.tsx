import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache, Fragment } from 'react';
import { CalendarDays } from 'lucide-react';
import { formatDate } from '@/components/display';
import { findPublishedArticle } from '@/lib/article-submissions';
import { JsonLd } from '@/components/json-ld';
import { breadcrumbSchema, pageMetadata, robotsMetadata, submissionArticleSchema } from '@/lib/seo';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };
const getArticle = cache(findPublishedArticle);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params).id;
  const article = await getArticle(id);
  return article ? pageMetadata({
    title: article.title,
    description: article.summary,
    path: `/submissions/${encodeURIComponent(id)}`,
    indexable: true,
    type: 'article',
  }) : {
    title: '未找到投稿文章',
    robots: robotsMetadata(false),
  };
}

export default async function SubmissionPage({ params }: Props) {
  const article = await getArticle((await params).id);
  if (!article) notFound();
  const category = { merchant: '商家文章', education: '科普文章', consultation: '咨询文章' }[article.category];
  const categoryPath = category ? `/submissions?category=${article.category}` : '/submissions';
  const breadcrumbs = [
    { name: '首页', path: '/' },
    { name: '投稿文章', path: '/submissions' },
    ...(category ? [{ name: category, path: categoryPath }] : []),
    { name: article.title, path: `/submissions/${article.id}` },
  ];
  return <div className="page-shell article-shell">
    <JsonLd value={submissionArticleSchema(article)} />
    <JsonLd value={breadcrumbSchema(breadcrumbs)} />
    <nav className="breadcrumb" aria-label="当前位置">
      {breadcrumbs.slice(0, -1).map(({ name, path }) => (
        <Fragment key={path}>
          <Link href={path}>{name}</Link>
          <span aria-hidden="true">/</span>
        </Fragment>
      ))}
      <span aria-current="page">{article.title}</span>
    </nav>
    <article
      data-published-article={article.id}
      data-article-category={article.category}
      data-merchant-id={article.category === 'merchant' ? article.merchantId : undefined}
    >
      <header className="article-heading">
        <h1>{article.title}</h1>
        <div className="article-byline">
          <span>{article.author || '未署名'}</span>
          <span><CalendarDays size={14} aria-hidden="true" /><time dateTime={article.publishedAt}>{formatDate(article.publishedAt)}</time></span>
          <span>内容未经本站核验</span>
        </div>
        {article.category === 'merchant' && article.merchantId && <Link className="text-link" href={`/merchants/${article.merchantId}`}>查看关联商家档案</Link>}
        <p className="article-lead">{article.summary}</p>
      </header>
      <div className="article-content">
        {article.sections.map((section, index) => <section key={index}>
          <h2>{section.heading}</h2>
          {section.paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}
        </section>)}
        {article.images && article.images.length > 0 && <section>
          <h2>文章配图</h2>
          <div className="article-images">
            {article.images.map(image => <img
              key={image.name}
              src={`/article-media/${article.category === 'merchant' ? article.merchantId : article.category}/${article.id}/${image.name}`}
              alt={image.alt}
              loading="lazy"
              decoding="async"
            />)}
          </div>
        </section>}
      </div>
    </article>
  </div>;
}
