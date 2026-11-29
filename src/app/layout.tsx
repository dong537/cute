import type { Metadata } from 'next';
import { getConfig } from '@/lib/directory';
import { SiteFooter, SiteHeader } from '@/components/site-shell';
import './globals.css';

export function generateMetadata(): Metadata {
  const config = getConfig();
  return { title: { default: config.name, template: '%s | ' + config.name }, description: config.description,
    robots: { index: false, follow: true } };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const config = getConfig();
  return <html lang="zh-CN"><body data-kind={config.kind}>
    <a className="skip-link" href="#main-content">跳到主要内容</a>
    <SiteHeader /><main id="main-content">{children}</main><SiteFooter />
  </body></html>;
}
