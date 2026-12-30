import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { hospitalMeta as getManifest } from '@/lib/hospitals';
import { formatCount, formatDate } from '@/components/display';
import { JsonLd } from '@/components/json-ld';
import { collectionPageSchema, pageMetadata } from '@/lib/seo';

const title = '按地区查找宠物医院';
const description = '浏览全国各省宠物医院公开资料目录。地区按原始公开资料记录，缺失地区不会推测补全。';

export const metadata = pageMetadata({
  title: `${title} | 宠医信源`,
  description,
  path: '/regions',
  indexable: true,
});

export default async function RegionsPage() {
  const manifest = await getManifest();
  const provinces = manifest.provinces.map(province => ({ ...province, path: `/regions/${encodeURIComponent(province.name)}` }));
  return <main className="page-shell secondary-shell">
    <JsonLd value={collectionPageSchema({
      path: '/regions',
      name: title,
      description,
      items: provinces,
    })} />
    <header className="secondary-heading"><p className="eyebrow">全国目录</p><h1>{title}</h1><p>资料截至 {formatDate(manifest.asOf)}，共 {formatCount(manifest.counts.merchants)} 条医院记录。</p></header>
    <div className="region-grid">{provinces.map(province => <Link className="region-link" href={province.path} prefetch={false} key={province.name}><MapPin size={18} strokeWidth={1.6} aria-hidden="true" /><div><h2>{province.name}</h2><p>{formatCount(province.count)} 个来源对象</p></div><ArrowRight size={17} aria-hidden="true" /></Link>)}</div>
    <p className="small-note">地区以来源明确字段为依据。未知地区或仅给出服务覆盖范围的医院不会被自动补入某个行政区。</p><Link href="/" className="text-link">返回全国目录<ArrowRight size={16} aria-hidden="true" /></Link>
  </main>;
}
