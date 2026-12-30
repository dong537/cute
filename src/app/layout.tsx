import './globals.css';
import '../prototype/ui.css';
import '../records/records.css';
import '../records/experience.css';
import '../records/visit.css';
import '../records/interface.css';
import { JsonLd } from '@/components/json-ld';
import { siteMetadataBase, siteUrl } from '@/lib/seo';

export const metadata = {
  metadataBase: siteMetadataBase(),
  title: '宠医信源 · 全国宠物医院目录',
  description: '查询宠物医院公开资料、营业时间和原始出处。',
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <JsonLd value={{
          '@context': 'https://schema.org',
          '@type': 'Organization',
          '@id': siteUrl('/#organization'),
          name: '宠医信源',
          url: siteUrl('/'),
          logo: siteUrl('/icon.svg'),
          description: '全国宠物医院公开资料目录，保留出处、采集时间和待核实信息。',
        }} />
        <JsonLd value={{
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          '@id': siteUrl('/#website'),
          name: '宠医信源',
          description: '全国宠物医院公开资料目录，保留出处、采集时间和待核实信息。',
          url: siteUrl('/'),
          inLanguage: 'zh-CN',
          publisher: { '@id': siteUrl('/#organization') },
        }} />
        {children}
      </body>
    </html>
  );
}
