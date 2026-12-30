import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { robotsMetadata, siteUrl } from '@/lib/seo';
import { knowledgeArticleDescription, knowledgeArticlePath, knowledgeArticles } from '@/records/knowledge';

export const metadata: Metadata = {
  title: '宠物科普与就诊指南 | 宠医信源',
  description: '按来源整理宠物日常照护、选购和就诊准备资料。文章列出参考来源，个体健康问题请咨询执业兽医。',
  alternates: { canonical: siteUrl('/learn') },
  robots: robotsMetadata(true),
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    siteName: '宠医信源',
    title: '宠物科普与就诊指南 | 宠医信源',
    description: '按来源整理宠物日常照护、选购和就诊准备资料。',
    url: siteUrl('/learn'),
    images: [{
      url: siteUrl('/social-preview.jpg'),
      width: 1200,
      height: 630,
      alt: '宠医信源宠物知识资料',
    }],
  },
  twitter: {
    card: 'summary_large_image',
    title: '宠物科普与就诊指南 | 宠医信源',
    description: '按来源整理宠物日常照护、选购和就诊准备资料。',
    images: [siteUrl('/social-preview.jpg')],
  },
};

export default function KnowledgeIndexPage() {
  return <div className="page-shell secondary-shell">
    <header className="secondary-heading">
      <p className="eyebrow">有来源的宠物知识</p>
      <h1>宠物科普与就诊指南</h1>
      <p>按来源整理宠物日常照护、选购和就诊准备资料。具体健康问题请咨询执业兽医。</p>
    </header>
    <ol className="news-list knowledge-list">
      {knowledgeArticles.map(article => <li key={article.id}>
        <div>
          <p className="eyebrow">{article.category}<span className="dot" />{article.tag}</p>
          <h2><Link href={knowledgeArticlePath(article.id)}>{article.title}</Link></h2>
          <p>{knowledgeArticleDescription(article)}</p>
        </div>
        <Link className="text-link" href={knowledgeArticlePath(article.id)} aria-label={`阅读：${article.title}`}>
          阅读文章<ArrowRight size={15} aria-hidden="true" />
        </Link>
      </li>)}
    </ol>
  </div>;
}
