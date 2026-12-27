import Link from 'next/link';
import { ArrowUpRight, Leaf, PawPrint } from 'lucide-react';
import { getConfig } from '@/lib/directory';

export function SiteHeader() {
  const config = getConfig();
  const Mark = config.kind === 'pet' ? PawPrint : Leaf;
  return <header className="site-header">
    <div className="header-inner">
      <Link href="/" className="brand" aria-label={config.name + '首页'}>
        <span className="brand-mark"><Mark size={24} strokeWidth={1.7} aria-hidden="true" /></span>
        <span><strong>{config.name}</strong><small>{config.kind === 'pet' ? '宠物商家信源目录' : '殡葬行业信源目录'}</small></span>
      </Link>
      <nav className="primary-nav" aria-label="主导航">
        <Link href="/">商家目录</Link><Link href="/regions">地区索引</Link>
        {config.kind === 'pet' && <Link href="/medical-sources">医疗信源</Link>}
        {config.kind === 'funeral' && <><Link href="/products">产品目录</Link><Link href="/news">行业资讯</Link></>}
        <Link href="/submissions">投稿文章</Link>
        <Link href="/methodology">资料说明<ArrowUpRight size={13} aria-hidden="true" /></Link>
      </nav>
    </div>
  </header>;
}

export function SiteFooter() {
  const config = getConfig();
  return <footer className="site-footer"><div className="footer-inner">
    <div><strong>{config.name}</strong><p>来源可查，事实有据。</p></div>
    <p className="footer-note">第三方公开资料的时间快照。商家经营状态、服务范围及资质请向原始来源与商家核实。</p>
    <Link href="/methodology">来源与纠错<ArrowUpRight size={14} aria-hidden="true" /></Link>
  </div></footer>;
}
