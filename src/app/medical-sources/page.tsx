import type { Metadata } from 'next';
import { ArrowUpRight, Database, ExternalLink } from 'lucide-react';
import { getPublicMedicalSources } from '@/lib/medical-sources';
import { robotsMetadata, siteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const hasVerifiedSources = (await getPublicMedicalSources()).length > 0;
  return {
    title: '宠物医疗信源与许可信息',
    description: '查看已核验可公开的宠物医疗资料来源、许可依据和公开范围。',
    alternates: { canonical: siteUrl('/medical-sources') },
    robots: robotsMetadata(hasVerifiedSources),
  };
}

export default async function MedicalSourcesPage() {
  const sources = await getPublicMedicalSources();
  const recordTotal = sources.reduce((total, source) => total + (source.recordCount ?? 0), 0);

  return <div className="page-shell">
    <section className="medical-intro">
      <div>
        <p className="eyebrow">许可核验 · 来源可追溯</p>
        <h1>宠物医疗信源</h1>
        <p className="medical-intro-copy">仅展示已核验可公开的来源信息和聚合统计。逐条采集内容保存在受控的数据目录中。</p>
      </div>
      <div className="medical-summary" aria-label="公开信源统计">
        <span><strong>{sources.length.toLocaleString('zh-CN')}</strong> 个已公开来源</span>
        {sources.some(source => source.recordCount !== undefined) && <span><strong>{recordTotal.toLocaleString('zh-CN')}</strong> 条获准公开统计</span>}
      </div>
    </section>

    {sources.length ? <ul className="medical-source-list">
      {sources.map(source => <li className="medical-source-card" key={source.sourceId}>
        <div className="medical-source-heading">
          <div>
            <p className="medical-source-site">{source.sourceSite}</p>
            <h2>{source.displayName || source.sourceSite}</h2>
          </div>
          {source.recordCount !== undefined && <span className="medical-source-count"><Database size={14} aria-hidden="true" />{source.recordCount.toLocaleString('zh-CN')} 条</span>}
        </div>
        <dl className="medical-license-details">
          <div><dt>许可依据</dt><dd>{source.license.name}</dd></div>
          <div><dt>核验日期</dt><dd>{source.license.verifiedAt}</dd></div>
          {source.lastObservedAt && <div><dt>最近观察</dt><dd>{source.lastObservedAt.slice(0, 10)}</dd></div>}
        </dl>
        {source.license.restrictions.length > 0 && <p className="medical-source-restrictions">{source.license.restrictions.join('；')}</p>}
        <div className="medical-source-links">
          <a href={source.license.url} target="_blank" rel="noreferrer">查看许可依据<ExternalLink size={13} aria-hidden="true" /></a>
          {source.officialUrl && <a href={source.officialUrl} target="_blank" rel="noreferrer">打开来源网站<ArrowUpRight size={13} aria-hidden="true" /></a>}
        </div>
      </li>)}
    </ul> : <section className="medical-empty-state">
      <Database size={28} strokeWidth={1.5} aria-hidden="true" />
      <h2>尚无已核验可公开的信源</h2>
      <p>来源许可核验完成后，这里会展示公开范围、许可依据和获准发布的统计信息。</p>
    </section>}
  </div>;
}
