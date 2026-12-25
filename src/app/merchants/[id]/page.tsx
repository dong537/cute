import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowUpRight, FileText } from 'lucide-react';
import { getMerchant, getConfig } from '@/lib/directory';
import { FactGroup, MerchantArticleLink, MerchantHeading, QualityFlags, ReviewNotice, SourceList } from '@/components/merchant-parts';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const merchant = await getMerchant((await params).id);
  return { title: merchant ? merchant.name + '公开资料' : '未找到商家', description: merchant?.summary,
    robots: { index: false, follow: true } };
}

export default async function MerchantPage({ params }: Props) {
  const merchant = await getMerchant((await params).id);
  if (!merchant) notFound();
  const config = getConfig();
  return <div className="page-shell detail-shell">
    <nav className="breadcrumb" aria-label="当前位置"><Link href="/"><ArrowLeft size={15} aria-hidden="true" />商家目录</Link><span>/</span><span>商家档案</span></nav>
    <MerchantHeading merchant={merchant} /><ReviewNotice />
    <div className="detail-layout"><div className="detail-main">
      <section className="content-section"><div className="section-heading"><h2>基础资料</h2><span>来源陈述</span></div>
        <dl className="facts-grid"><FactGroup label="商业地址" values={merchant.addresses} /><FactGroup label="类别与服务" values={[...new Set([...merchant.categories, ...merchant.services])]} /><FactGroup label="营业时间" values={merchant.hours} /><FactGroup label="登记日期" values={merchant.registeredDates} /><FactGroup label="注册资本" values={merchant.registeredCapitals} /><FactGroup label="经营 / 许可业务范围" values={merchant.scopes} /></dl>
      </section>
      <QualityFlags merchant={merchant} />
      <MerchantArticleLink merchant={merchant} />
      {config.kind === 'funeral' && merchant.relatedProductIds.length > 0 && <section className="content-section"><div className="section-heading"><h2>相关产品</h2><span>{merchant.relatedProductIds.length} 项来源关联</span></div><p>来源页面明确关联了该机构与产品。产品价格和供货状态请向来源核实。</p><Link href={'/products?business=' + encodeURIComponent(merchant.id)} className="text-link">查看关联产品<ArrowUpRight size={15} aria-hidden="true" /></Link></section>}
      <SourceList merchant={merchant} />
    </div><aside className="detail-aside"><div className="aside-toc"><h2>本页资料</h2><a href="#sources">原始来源<ArrowUpRight size={14} aria-hidden="true" /></a><Link href={'/articles/' + merchant.id}>资料解读<FileText size={14} aria-hidden="true" /></Link><Link href="/methodology">整理方法<ArrowUpRight size={14} aria-hidden="true" /></Link></div><div className="record-reference"><span className="eyebrow">资料编号</span><code>{merchant.id}</code><p>核对或反馈资料时，请同时保留本编号与原始来源网址。</p></div></aside></div>
  </div>;
}
