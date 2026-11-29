import Link from 'next/link';
import { ArrowLeft, FileSearch } from 'lucide-react';

export default function NotFound() {
  return <div className="page-shell error-page"><FileSearch size={44} strokeWidth={1.4} aria-hidden="true" /><span className="eyebrow">404</span><h1>没有找到这份资料</h1><p>地址可能已经变化，或这个商家尚未收录。可以返回目录重新查找。</p><Link href="/" className="primary-button"><ArrowLeft size={16} aria-hidden="true" />返回商家目录</Link></div>;
}
