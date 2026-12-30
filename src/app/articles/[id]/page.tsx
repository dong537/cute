import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, CalendarDays } from 'lucide-react';
import { Fragment } from 'react';
import { getMerchant } from '@/lib/directory';
import { ArticleClaimSources, ArticleSections, ReviewNotice, SourceList } from '@/components/merchant-parts';
import { formatDate } from '@/components/display';
import { JsonLd } from '@/components/json-ld';
import { breadcrumbSchema, pageMetadata, robotsMetadata, siteUrl } from '@/lib/seo';
import { baseRecords } from '@/records/data';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params).id;
  const merchant = await getMerchant(id);
  if (!merchant) return { title: '未找到资料文章', robots: robotsMetadata(false) };
  return pageMetadata({
    title: merchant.article.title,
    description: merchant.article.lead,
    path: `/articles/${encodeURIComponent(id)}`,
    indexable: true,
    type: 'article',
  });
}

export default async function ArticlePage({ params }: Props) {
  const merchant = await getMerchant((await params).id);
  if (!merchant) notFound();
  const profile = (await baseRecords()).byId.has(merchant.id);
  const parent = profile
    ? { name: merchant.name, path: `/merchants/${merchant.id}` }
    : { name: '资料来源与整理方法', path: '/methodology' };
  const path = `/articles/${merchant.id}`;
  const breadcrumbs = [
    { name: '首页', path: '/' },
    parent,
    { name: merchant.article.title, path },
  ];
  return <main className="page-shell article-shell">
    <JsonLd value={breadcrumbSchema(breadcrumbs)} />
    <JsonLd value={{
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: merchant.article.title,
      description: merchant.article.lead,
      mainEntityOfPage: siteUrl(path),
      inLanguage: 'zh-CN',
      publisher: { '@id': siteUrl('/#organization') },
      citation: [...new Set(merchant.sourceEvidence.map(source => source.url))],
    }} />
    <nav className="breadcrumb" aria-label="当前位置">
      {breadcrumbs.slice(0, -1).map(({ name, path }) => (
        <Fragment key={path}>
          <Link href={path}>{name}</Link>
          <span aria-hidden="true">/</span>
        </Fragment>
      ))}
      <span aria-current="page">{merchant.article.title}</span>
    </nav>
    <article><header className="article-heading"><p className="eyebrow">商家资料解读</p><h1>{merchant.article.title}</h1><div className="article-byline"><span>资料整理：本站数据整理流程</span><span><CalendarDays size={14} aria-hidden="true" />数据截至 {formatDate(merchant.article.dataAsOf)}</span><span>待人工复核</span></div><p className="article-lead">{merchant.article.lead}</p></header>
      <ReviewNotice /><ArticleSections merchant={merchant} /><ArticleClaimSources merchant={merchant} />
      <section className="article-method"><h2>本文如何整理</h2><p>本文依据下方公开来源与清洗后的结构化事实自动整理。未进行实地探访或独立资质核验，不包含未经证实的体验、排名或推荐。缺失信息保持缺失，资料可能与当前经营情况不同。</p><Link href="/methodology">查看完整整理方法<ArrowRight size={15} aria-hidden="true" /></Link></section>
      <SourceList merchant={merchant} />
    </article><Link className="article-back-link" href={parent.path}>{profile ? `返回${merchant.name}的完整档案` : '查看本站资料整理方法'}<ArrowRight size={17} aria-hidden="true" /></Link>
  </main>;
}
