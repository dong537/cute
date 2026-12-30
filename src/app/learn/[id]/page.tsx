import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { ArticleBookmark } from '@/components/article-bookmark';
import { JsonLd } from '@/components/json-ld';
import { robotsMetadata, siteUrl, knowledgeArticleSchema } from '@/lib/seo';
import {
  findKnowledgeArticle,
  knowledgeArticleDescription,
  knowledgeArticleReferences,
  knowledgeArticles,
  knowledgeArticlePath,
  relatedKnowledgeArticles,
} from '@/records/knowledge';

export const dynamicParams = false;

type Props = { params: Promise<{ id: string }> };

export function generateStaticParams() {
  return knowledgeArticles.map(article => ({ id: article.id }));
}

function ArticleBody({ paragraphs }: { paragraphs: string[] }) {
  const sourceLine = /^\[(\d+)\] (.+) (https:\/\/\S+)$/;
  const references = new Map<string, { title: string; url: string }>();
  for (const line of paragraphs.join('\n').split(/\r?\n/)) {
    const match = line.match(sourceLine);
    if (match) references.set(match[1], { title: match[2], url: match[3] });
  }

  function cite(text: string) {
    return text.split(/(\[\d+\]|【\d+】)/).map((part, index) => {
      const reference = index % 2 ? references.get(part.slice(1, -1)) : undefined;
      if (!reference) return part;
      return (
        <sup key={index}>
          <a
            className="citation"
            href={reference.url}
            target="_blank"
            rel="noopener noreferrer"
            title={reference.title}
            aria-label={`参考资料${part} ${reference.title}（新标签页）`}
          >
            {part}
          </a>
        </sup>
      );
    });
  }

  return (
    <>
      <p className="soft">{cite(paragraphs[0])}</p>
      {paragraphs.slice(1).map((text, index) => (
        <section key={index}>
          {text.split(/\r?\n\s*\n/).map((block, blockIndex) => {
            if (block.startsWith('## ')) {
              return <h2 key={blockIndex}>{block.slice(3)}</h2>;
            }
            const source = block.match(sourceLine);
            if (source) {
              return (
                <p key={blockIndex}>
                  <a className="link" href={source[3]} target="_blank" rel="noopener noreferrer">
                    [{source[1]}] {source[2]} <ArrowRight size={15} aria-hidden="true" />
                  </a>
                </p>
              );
            }
            return <p key={blockIndex}>{cite(block)}</p>;
          })}
        </section>
      ))}
    </>
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = findKnowledgeArticle((await params).id);
  if (!article) return { title: '未找到科普文章', robots: robotsMetadata(false) };

  const description = knowledgeArticleDescription(article);
  const canonical = siteUrl(knowledgeArticlePath(article.id));
  return {
    title: `${article.title} | 宠医信源`,
    description,
    alternates: { canonical },
    robots: robotsMetadata(true),
    openGraph: {
      type: 'article',
      locale: 'zh_CN',
      siteName: '宠医信源',
      title: article.title,
      description,
      url: canonical,
      images: [{
        url: siteUrl('/social-preview.jpg'),
        width: 1200,
        height: 630,
        alt: '宠医信源宠物知识资料',
      }],
    },
    twitter: {
      card: 'summary_large_image',
      title: article.title,
      description,
      images: [siteUrl('/social-preview.jpg')],
    },
  };
}

export default async function KnowledgeArticlePage({ params }: Props) {
  const article = findKnowledgeArticle((await params).id);
  if (!article) notFound();

  const description = knowledgeArticleDescription(article);
  return <div className="page-shell secondary-shell">
    <JsonLd value={knowledgeArticleSchema({
      id: article.id,
      category: article.category,
      title: article.title,
      description,
      citations: knowledgeArticleReferences(article),
    })} />
    <div className="stack">
      <Link className="link" href="/learn">← 返回科普列表</Link>
      <div className="columns">
        <article className="panel prosepet stack">
          <div className="head knowledge-article-heading">
            <span className="badge">{article.category} · {article.tag}</span>
            <ArticleBookmark articleId={article.id} />
          </div>
          <h1>{article.title}</h1>
          <small><Link href="/methodology">宠医信源编辑整理</Link></small>
          <ArticleBody paragraphs={article.paragraphs} />
          <p className="soft">本文用于一般知识整理，不提供个体诊断或治疗意见。遇到具体健康问题请联系执业兽医。</p>
        </article>
        <aside className="stack">
          <section className="panel stack">
            <h2>相关阅读</h2>
            {relatedKnowledgeArticles(article).map(related => (
              <Link key={related.id} className="neighbor" href={knowledgeArticlePath(related.id)}>
                {related.title}
              </Link>
            ))}
          </section>
        </aside>
      </div>
    </div>
  </div>;
}
