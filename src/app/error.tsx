'use client';
import Link from 'next/link';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="page-shell error-page"><AlertCircle size={42} strokeWidth={1.4} aria-hidden="true" /><h1>这份资料暂时无法读取</h1><p>请重新加载。如果仍无法打开，可以返回目录查询其他商家。</p><div className="error-actions"><button className="primary-button" onClick={reset}><RefreshCw size={16} aria-hidden="true" />重新加载</button><Link href="/" className="text-link">返回商家目录</Link></div></div>;
}
