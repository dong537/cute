import Link from 'next/link';
import { ArrowRight, CalendarDays, ExternalLink, MapPin, ShieldAlert } from 'lucide-react';
import { formatDate, sourceNames, typeLabel } from './display';

type Merchant = Awaited<ReturnType<typeof import('@/lib/directory').getMerchant>>;

export function MerchantHeading({ merchant }: { merchant: NonNullable<Merchant> }) {
  return <div className="merchant-heading">
    <div className="eyebrow">{typeLabel(merchant.type)}<span className="dot" />{[merchant.province, merchant.city, merchant.district].filter(Boolean).join(' · ') || '地区待补充'}</div>
    <h1>{merchant.name}</h1>
    <div className="heading-meta"><span><MapPin size={15} aria-hidden="true" />{merchant.addresses[0] || '来源未提供完整地址'}</span>
      <span><CalendarDays size={15} aria-hidden="true" />资料截至 {formatDate(merchant.asOf)}</span></div>
    {merchant.summary && <p className="merchant-summary">{merchant.summary}</p>}
  </div>;
}

export function ReviewNotice() {
  return <div className="review-notice"><ShieldAlert size={18} aria-hidden="true" /><p><strong>资料整理，未经商家确认</strong><span>来源陈述尚未独立核验，不构成商家推荐、资质认证或服务承诺。</span></p></div>;
}

export function SourceList({ merchant }: { merchant: NonNullable<Merchant> }) {
  return <section className="content-section" id="sources">
    <div className="section-heading"><h2>资料来源</h2><span>{merchant.sourceEvidence.length} 条来源</span></div>
    <ul className="source-list">{merchant.sourceEvidence.map((source, i) => <li key={source.url + '-' + i}>
      <div><span className="source-number">{String(i + 1).padStart(2, '0')}</span><div><strong>{sourceNames[source.site] ?? source.site}</strong><a href={source.url} target="_blank" rel="noopener noreferrer">{source.url}<ExternalLink size={13} aria-hidden="true" /></a></div></div>
      <span>原始资料</span>
    </li>)}</ul>
    {!merchant.sourceEvidence.length && <p className="muted">尚无可公开的来源链接。</p>}
    <p className="small-note">来源页面可能已变化。本站保留的是采集时点的资料，当前价格、营业状态和资质有效性请另行核实。</p>
  </section>;
}

export function FactGroup({ label, values }: { label: string; values: string[] }) {
  return <div className="fact-group"><dt>{label}</dt><dd>{values.length ? values.map((value, i) => <span key={i}>{value}</span>) : <span className="not-provided">来源未提供</span>}</dd></div>;
}

const qualityFlagLabels: Record<string, string> = {
  missing_description: '缺少简介',
  missing_public_phone: '未提供公开电话',
  registration_or_license_claims_unverified: '登记或许可信息未核验',
  merchant_name_removed_from_category: '类别字段含商家名称，已移出分类',
  locality_missing_merge_rejected: '地区信息不足，未合并重复对象',
  region_conflict_merge_rejected: '地区信息冲突，未合并重复对象',
  phone_missing_area_code: '电话缺少区号',
  same_site_distinct_urls_not_merged: '同站点不同网址未合并',
  missing_address: '缺少地址',
  mislabeled_phone_field: '电话字段标记异常',
  hotline_ownership_unverified: '热线归属未核验',
  invalid_or_masked_phone: '电话无效或已隐藏',
  detail_failed: '详情页采集失败',
  address_contains_hours: '地址字段包含营业时间',
  phone_embedded_in_address: '电话信息出现在地址字段',
};

export function QualityFlags({ merchant }: { merchant: NonNullable<Merchant> }) {
  const flags = [...new Set(merchant.qualityFlags)];
  return <section className="content-section quality-section" aria-labelledby="quality-title">
    <div className="section-heading"><h2 id="quality-title">资料完整性</h2><span>{flags.length ? `${flags.length} 项提示` : '暂无提示'}</span></div>
    {flags.length ? <ul className="quality-list">{flags.map(flag => <li key={flag} className="quality-flag"><strong>{qualityFlagLabels[flag] ?? flag}</strong><span>{flag === 'registration_or_license_claims_unverified' ? '来源页面有相关陈述，本站未独立核验。' : flag === 'detail_failed' ? '当前公开详情未成功获取。' : '该字段在公开来源中缺失或需要进一步核对。'}</span></li>)}</ul> : <p className="muted">当前对象未发现额外的结构化完整性提示。</p>}
    <p className="small-note">完整性提示来自公开资料清洗结果，不代表对商家经营状态或资质的判断。</p>
  </section>;
}

export function ArticleSections({ merchant }: { merchant: NonNullable<Merchant> }) {
  return <div className="article-content">{merchant.article.sections.map((section, i) => <section key={i}>
    <h2>{section.heading}</h2>{section.paragraphs.map((paragraph, n) => <p key={n}>{paragraph}</p>)}
  </section>)}</div>;
}

export function ArticleClaimSources({ merchant }: { merchant: NonNullable<Merchant> }) {
  return <section className="content-section" aria-labelledby="claim-sources-title">
    <div className="section-heading"><h2 id="claim-sources-title">文中事实与对应出处</h2></div>
    <p className="small-note">以下为来源页面中的陈述。提供出处便于复查，不代表本站已核实其真实性或当前有效性。</p>
    <dl className="claim-list">{merchant.article.claims.map((claim, i) => <div key={i}>
      <dt>{claim.label}</dt><dd><p>{claim.value}</p><div className="claim-links">{claim.sources.length ? claim.sources.map((source, n) => <a key={source.url + n} href={source.url} target="_blank" rel="noopener noreferrer">{sourceNames[source.site] ?? source.site} · 对应来源 {n + 1}<ExternalLink size={12} aria-hidden="true" /></a>) : <span className="muted">此字段暂无可公开的对应来源链接</span>}</div></dd>
    </div>)}</dl>
  </section>;
}

export function MerchantArticleLink({ merchant }: { merchant: NonNullable<Merchant> }) {
  return <section className="article-entry"><div><span className="eyebrow">商家资料解读</span><h2><Link href={'/articles/' + merchant.id}>{merchant.article.title}</Link></h2><p>{merchant.article.lead}</p></div>
    <Link href={'/articles/' + merchant.id} className="text-link">阅读资料文章<ArrowRight size={17} aria-hidden="true" /></Link></section>;
}
