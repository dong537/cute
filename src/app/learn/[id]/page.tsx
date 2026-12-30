import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { Fragment } from 'react';
import { ArticleBookmark } from '@/components/article-bookmark';
import { JsonLd } from '@/components/json-ld';
import { breadcrumbSchema, knowledgeArticleSchema, pageMetadata, robotsMetadata } from '@/lib/seo';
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

  return pageMetadata({
    title: `${article.title} | 宠医信源`,
    description: knowledgeArticleDescription(article),
    path: knowledgeArticlePath(article.id),
    indexable: true,
    type: 'article',
  });
}

export default async function KnowledgeArticlePage({ params }: Props) {
  const article = findKnowledgeArticle((await params).id);
  if (!article) notFound();

  const description = knowledgeArticleDescription(article);
  const breadcrumbs = [
    { name: '首页', path: '/' },
    { name: '宠物科普与就诊指南', path: '/learn' },
    { name: article.title, path: knowledgeArticlePath(article.id) },
  ];
  return <main className="page-shell secondary-shell">
    <JsonLd value={breadcrumbSchema(breadcrumbs)} />
    <JsonLd value={knowledgeArticleSchema({
      id: article.id,
      category: article.category,
      title: article.title,
      description,
      citations: knowledgeArticleReferences(article),
    })} />
    <nav className="breadcrumb" aria-label="当前位置">
      {breadcrumbs.slice(0, -1).map(({ name, path }) => (
        <Fragment key={path}>
          <Link href={path}>{name}</Link>
          <span aria-hidden="true">/</span>
        </Fragment>
      ))}
      <span aria-current="page">{article.title}</span>
    </nav>
    <div className="stack">
      <div className="columns">
        <article className="panel prosepet stack">
          <div className="head knowledge-article-heading">
            <span className="badge">{article.category} · {article.tag}</span>
            <ArticleBookmark articleId={article.id} />
          </div>
          <h1>{article.title}</h1>
          <small><Link href="/methodology">宠医信源</Link>编辑整理</small>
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
  </main>;
}
