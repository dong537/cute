import Link from 'next/link';
import { ArrowDownRight, ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, FileText, MapPin, Search, SlidersHorizontal } from 'lucide-react';
import { getConfig, getManifest, searchMerchants } from '@/lib/directory';
import { directoryUrl, formatCount, formatDate, sourceNames, typeLabel } from '@/components/display';

export const dynamic = 'force-dynamic';

type SearchParams = { q?: string | string[]; province?: string | string[]; type?: string | string[]; page?: string | string[] };
const first = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default async function DirectoryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const [manifest, result] = await Promise.all([getManifest(), searchMerchants({
    q: first(params.q), province: first(params.province), type: first(params.type), page: first(params.page),
  })]);
  const config = getConfig();
  const query = result.query;
  const pageNumbers = Array.from({ length: Math.min(result.pages, 5) }, (_, i) => Math.max(1, Math.min(result.page - 2, result.pages - 4)) + i);
  return <div className="page-shell">
    <section className="directory-intro">
      <div><p className="eyebrow">全国商家资料 · 来源可追溯</p><h1>{config.kind === 'pet' ? '找到身边的宠物服务' : '查找殡葬企业与服务机构'}</h1></div>
      <p className="snapshot-note">{formatCount(manifest.counts.merchants)} 个商家与机构对象<br /><span>资料截至 {formatDate(manifest.asOf)}</span></p>
    </section>
    <form action="/" method="get" className="directory-search" role="search" aria-label="商家检索">
      <div className="search-input-wrap"><Search size={20} aria-hidden="true" /><label className="sr-only" htmlFor="merchant-search">商家名称或关键词</label><input id="merchant-search" name="q" type="search" maxLength={100} defaultValue={query.q} placeholder={config.kind === 'pet' ? '搜索店名、医院或服务关键词' : '搜索企业、陵园或服务关键词'} /></div>
      <div className="search-select"><label htmlFor="province">地区</label><select id="province" name="province" defaultValue={query.province}><option value="">全国</option>{manifest.provinces.map(province => <option key={province.name} value={province.name}>{province.name}（{formatCount(province.count)}）</option>)}</select></div>
      <div className="search-select"><label htmlFor="type">类型</label><select id="type" name="type" defaultValue={query.type}><option value="">全部类型</option>{manifest.types.map(type => <option key={type.name} value={type.name}>{typeLabel(type.name)}</option>)}</select></div>
      <button type="submit" className="primary-button"><Search size={17} aria-hidden="true" />查找商家</button>
    </form>
    <div className="directory-layout">
      <aside className="directory-sidebar" aria-label="目录索引">
        <div className="sidebar-heading"><SlidersHorizontal size={17} aria-hidden="true" /><h2>按地区浏览</h2></div>
        <ul className="region-shortlist"><li><Link className={!query.province ? 'selected' : ''} href={directoryUrl({ ...query, province: '' })}><span>全国</span><small>{formatCount(manifest.counts.merchants)}</small></Link></li>{manifest.provinces.slice(0, 9).map(province => <li key={province.name}><Link className={query.province === province.name ? 'selected' : ''} href={directoryUrl({ ...query, province: province.name })}><span>{province.name}</span><small>{formatCount(province.count)}</small></Link></li>)}</ul>
        <Link href="/regions" className="sidebar-all-link">全部地区<ArrowRight size={15} aria-hidden="true" /></Link>
        <figure className="directory-photo"><img src="/directory-photo.jpg" alt={config.kind === 'pet' ? '宠物主题配图，非商家实拍' : '园林主题配图，非机构实拍'} width={480} height={360} /><figcaption>{config.kind === 'pet' ? '陪伴的日常，从认真选择开始。' : '每一份选择，都值得认真核对。'}<span>行业主题配图</span></figcaption></figure>
        <div className="sidebar-source"><span className="eyebrow">本次来源</span>{manifest.sources.map(source => <p key={source.id}><span>{source.name || sourceNames[source.id] || source.id}</span><small>{formatCount(source.count)}</small></p>)}<Link href="/methodology">了解资料整理方法<ArrowDownRight size={14} aria-hidden="true" /></Link></div>
      </aside>
      <section className="directory-results" aria-label="商家搜索结果">
        <div className="results-heading"><div><h2>{query.q ? '“' + query.q + '”的查询结果' : query.province ? query.province + '商家目录' : '全国商家目录'}</h2><p>共 <strong>{formatCount(result.total)}</strong> 个来源对象{query.type ? ' · ' + typeLabel(query.type) : ''}</p></div>{(query.q || query.province || query.type) && <Link className="clear-link" href="/">清除筛选</Link>}</div>
        <div className="list-column-heading" aria-hidden="true"><span>商家与地址</span><span>类别 / 来源</span><span>查看资料</span></div>
        {result.items.length ? <ol className="merchant-list">{result.items.map(item => <li key={item.id} className="merchant-row">
          <div className="merchant-row-main"><span className="row-type">{typeLabel(item.type)}</span><h3><Link href={'/merchants/' + item.id}>{item.name}</Link></h3><p className="row-address"><MapPin size={14} aria-hidden="true" />{item.address || [item.province, item.city, item.district].filter(Boolean).join(' · ') || '地址待补充'}</p></div>
          <div className="merchant-row-support"><span>{item.categories.slice(0, 2).join(' / ') || '分类未注明'}</span><small>{item.sources.map(site => sourceNames[site] ?? site).join(' · ')}</small></div>
          <div className="merchant-row-links"><Link href={'/merchants/' + item.id} className="row-detail-link" aria-label={'查看' + item.name + '资料'}><ArrowRight size={20} aria-hidden="true" /></Link><Link href={'/articles/' + item.id} className="row-article-link"><FileText size={13} aria-hidden="true" />资料文章</Link></div>
        </li>)}</ol> : <div className="empty-state"><Search size={32} strokeWidth={1.4} aria-hidden="true" /><h3>没有找到匹配的商家</h3><p>试试更短的店名，或移除地区与类型筛选。</p><Link href="/" className="text-link">查看全部商家<ArrowRight size={16} aria-hidden="true" /></Link></div>}
        {result.pages > 1 && <nav className="pagination" aria-label="结果分页"><span>第 {result.page} / {formatCount(result.pages)} 页</span><div>{result.page > 1 ? <Link className="page-arrow" href={directoryUrl({ ...query, page: result.page - 1 })} aria-label="上一页"><ChevronLeft size={17} /></Link> : <span className="page-arrow disabled" aria-disabled="true"><ChevronLeft size={17} /></span>}{pageNumbers.map(page => <Link key={page} className={page === result.page ? 'page-number current' : 'page-number'} href={directoryUrl({ ...query, page })} aria-current={page === result.page ? 'page' : undefined}>{page}</Link>)}{result.page < result.pages ? <Link className="page-arrow" href={directoryUrl({ ...query, page: result.page + 1 })} aria-label="下一页"><ChevronRight size={17} /></Link> : <span className="page-arrow disabled" aria-disabled="true"><ChevronRight size={17} /></span>}</div></nav>}
        <p className="results-note">目录顺序不代表推荐排名；来源对象可能存在跨站重复或资料过期。</p>
      </section>
    </div>
  </div>;
}
