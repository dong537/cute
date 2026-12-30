import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { JsonLd } from '@/components/json-ld';
import { breadcrumbSchema, collectionPageSchema, pageMetadata } from '@/lib/seo';
import { knowledgeArticleDescription, knowledgeArticlePath, knowledgeArticles } from '@/records/knowledge';

const title = '宠物科普与就诊指南';
const description = '按来源整理宠物日常照护、选购和就诊准备资料。文章列出参考来源，个体健康问题请咨询执业兽医。';

export const metadata = pageMetadata({
  title: `${title} | 宠医信源`,
  description,
  path: '/learn',
  indexable: true,
});

export default function KnowledgeIndexPage() {
  const entries = knowledgeArticles.map(article => ({ article, path: knowledgeArticlePath(article.id) }));
  return <main className="page-shell secondary-shell">
    <JsonLd value={breadcrumbSchema([
      { name: '首页', path: '/' },
      { name: title, path: '/learn' },
    ])} />
    <JsonLd value={collectionPageSchema({
      path: '/learn',
      name: title,
      description,
      items: entries.map(({ article, path }) => ({ name: article.title, path })),
    })} />
    <nav className="breadcrumb" aria-label="当前位置">
      <Link href="/">首页</Link>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{title}</span>
    </nav>
    <header className="secondary-heading">
      <h1>{title}</h1>
      <p>{description}</p>
    </header>
    <ol className="news-list knowledge-list">
      {entries.map(({ article, path }) => <li key={article.id}>
        <div>
          <p className="eyebrow">{article.category}<span className="dot" />{article.tag}</p>
          <h2><Link href={path} prefetch={false}>{article.title}<ArrowRight size={15} aria-hidden="true" /></Link></h2>
          <p>{knowledgeArticleDescription(article)}</p>
        </div>
      </li>)}
    </ol>
  </main>;
}
