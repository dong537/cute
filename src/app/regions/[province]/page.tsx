import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, MapPin } from 'lucide-react';
import { url } from '@/records/shared';
import { formatCount, formatDate, sourceNames } from '@/components/display';
import { JsonLd } from '@/components/json-ld';
import { hospitalMeta, hospitals } from '@/lib/hospitals';
import { breadcrumbSchema, collectionPageSchema, pageMetadata, robotsMetadata } from '@/lib/seo';

type Props = { params: Promise<{ province: string }> };

async function provinceData(params: Props['params']) {
  const { province: rawProvince } = await params;
  let requested = rawProvince;
  try {
    requested = decodeURIComponent(rawProvince);
  } catch {
    return null;
  }
  const manifest = await hospitalMeta();
  const province = manifest.provinces.find(row => row.name === requested);
  if (!province) return null;
  const results = await hospitals({ province: province.name, page: '1' });
  return { manifest, province, results };
}

export async function generateStaticParams() {
  const manifest = await hospitalMeta();
  return manifest.provinces.map(province => ({ province: province.name }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await provinceData(params);
  if (!data) return { title: '地区目录未收录', robots: robotsMetadata(false) };
  const path = `/regions/${encodeURIComponent(data.province.name)}`;
  return pageMetadata({
    title: `${data.province.name}宠物医院目录 | 宠医信源`,
    description: `浏览${data.province.name} ${formatCount(data.province.count)} 条宠物医院来源记录，查看公开地址、营业时间线索和原始资料。记录可能重复或过期，就诊前请向机构核实。`,
    path,
    indexable: true,
  });
}

export default async function ProvincePage({ params }: Props) {
  const data = await provinceData(params);
  if (!data) notFound();

  const path = `/regions/${encodeURIComponent(data.province.name)}`;
  const items = data.results.items.map(row => ({ name: row.name, path: `/merchants/${row.id}` }));
  return <main className="page-shell secondary-shell">
    <JsonLd value={breadcrumbSchema([
      { name: '首页', path: '/' },
      { name: '地区目录', path: '/regions' },
      { name: data.province.name, path },
    ])} />
    <JsonLd value={collectionPageSchema({
      path,
      name: `${data.province.name}宠物医院目录`,
      description: `目录记录 ${formatCount(data.province.count)} 条来源对象，来源对象不等同于独立在营机构。`,
      items,
    })} />
    <nav className="breadcrumb" aria-label="当前位置">
      <Link href="/">首页</Link><span aria-hidden="true">/</span>
      <Link href="/regions">地区目录</Link><span aria-hidden="true">/</span>
      <span aria-current="page">{data.province.name}</span>
    </nav>
    <header className="secondary-heading">
      <p className="eyebrow"><MapPin size={15} aria-hidden="true" />地区公开资料</p>
      <h1>{data.province.name}宠物医院目录</h1>
      <p>资料截至 {formatDate(data.manifest.asOf)}，记录 {formatCount(data.province.count)} 条来源对象。不同来源可能记录同一家机构，部分内容也可能过期。</p>
    </header>
    <section aria-labelledby="hospital-records">
      <div className="head"><h2 id="hospital-records">公开档案</h2><Link className="text-link" href={url({ page: 'hospitals', province: data.province.name })}>查看全部 {formatCount(data.province.count)} 条<ArrowRight size={16} aria-hidden="true" /></Link></div>
      <ol className="news-list">{data.results.items.map(row => <li key={row.id}>
        <div>
          <p className="eyebrow">{row.kind}<span className="dot" />{row.city}{row.district ? ` · ${row.district}` : ''}</p>
          <h2><Link href={`/merchants/${encodeURIComponent(row.id)}`} prefetch={false}>{row.name}<ArrowRight size={15} aria-hidden="true" /></Link></h2>
          <p>{row.address || '来源未列出完整地址'}</p>
          <p className="small-note">来源 {row.sources.map(source => sourceNames[source] ?? source).join('、') || '未注明'} · 资料采集于 {formatDate(row.asOf)}</p>
        </div>
      </li>)}</ol>
    </section>
  </main>;
}
