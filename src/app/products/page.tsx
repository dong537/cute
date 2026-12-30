import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, ChevronLeft, ChevronRight, ExternalLink, PackageOpen } from 'lucide-react';
import { getConfig, getProducts } from '@/lib/directory';
import { formatCount } from '@/components/display';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '产品目录', robots: { index: false, follow: true } };
export default async function ProductsPage({ searchParams }: { searchParams: Promise<{ business?: string; page?: string }> }) {
  if (getConfig().kind !== 'funeral') notFound();
  const { business, page: pageInput } = await searchParams; const all = await getProducts();
  const products = business ? all.filter(product => product.businessIds.includes(business)) : all;
  const pages = Math.max(1, Math.ceil(products.length / 24));
  const requested = Number(pageInput); const page = Number.isSafeInteger(requested) && requested > 0 ? Math.min(requested, pages) : 1;
  const visibleProducts = products.slice((page - 1) * 24, page * 24);
  const href = (next: number) => { const query = new URLSearchParams(); if (business) query.set('business', business); if (next > 1) query.set('page', String(next)); return '/products' + (query.size ? '?' + query.toString() : ''); };
  return <div className="page-shell secondary-shell"><header className="secondary-heading"><p className="eyebrow">来源产品资料</p><h1>{business ? '商家关联产品' : '殡葬用品与产品目录'}</h1><p>{formatCount(products.length)} 条产品来源记录。标价不代表当前报价或可用库存。</p></header>
    {business && <Link href="/products" className="text-link">查看全部产品<ArrowRight size={16} aria-hidden="true" /></Link>}
    <div className="product-list">{visibleProducts.map(product => <article className="product-row" key={product.id}><div className="product-symbol"><PackageOpen size={23} strokeWidth={1.5} aria-hidden="true" /></div><div><h2>{product.name}</h2><dl className="product-parameters">{Object.entries(product.parameters).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p className="product-price">{product.prices.join(' / ') || '来源未提供价格'}</p><div className="product-links">{product.businessIds.map(id => <Link href={'/merchants/' + id} key={id}>关联商家<ArrowRight size={13} aria-hidden="true" /></Link>)}{product.sourceUrls.map((url, i) => <a key={url} href={url} target="_blank" rel="noopener noreferrer">来源{product.sourceUrls.length > 1 ? i + 1 : ''}<ExternalLink size={13} aria-hidden="true" /></a>)}</div></div></article>)}</div>
    {pages > 1 && <nav className="pagination" aria-label="产品分页"><span>第 {page} / {pages} 页</span><div>{page > 1 && <Link href={href(page - 1)} className="page-arrow" aria-label="上一页产品"><ChevronLeft size={17} /></Link>}<span className="page-number current" aria-current="page">{page}</span>{page < pages && <Link href={href(page + 1)} className="page-arrow" aria-label="下一页产品"><ChevronRight size={17} /></Link>}</div></nav>}
    {!products.length && <div className="empty-state"><PackageOpen size={30} aria-hidden="true" /><h2>尚无匹配的产品记录</h2><Link href="/products">返回全部产品</Link></div>}
  </div>;
}
