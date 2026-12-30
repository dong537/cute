import './globals.css';
import '../prototype/ui.css';
import '../records/records.css';
import '../records/experience.css';
import '../records/visit.css';
import '../records/interface.css';
import { JsonLd } from '@/components/json-ld';
import { robotsMetadata, siteMetadataBase, siteUrl } from '@/lib/seo';

export const metadata = {
  metadataBase: siteMetadataBase(),
  title: '宠医信源 · 全国宠物医院目录',
  description: '查询宠物医院公开资料、营业时间和原始出处。',
  robots: robotsMetadata(true),
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    siteName: '宠医信源',
    title: '宠医信源 · 全国宠物医院目录',
    description: '按地区查找宠物医院，查看公开资料、营业时间与原始出处，并核对信息采集时间。',
    url: siteUrl('/'),
    images: [{
      url: siteUrl('/social-preview.jpg'),
      width: 1200,
      height: 630,
      alt: '宠医信源宠物医院目录插画',
    }],
  },
  twitter: {
    card: 'summary_large_image',
    title: '宠医信源 · 全国宠物医院目录',
    description: '按地区查找宠物医院，查看公开资料、营业时间与原始出处，并核对信息采集时间。',
    images: [siteUrl('/social-preview.jpg')],
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <JsonLd value={{
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: '宠医信源',
          description: '全国宠物医院公开资料目录，保留出处、采集时间和待核实信息。',
          url: siteUrl('/'),
          inLanguage: 'zh-CN',
        }} />
        {children}
      </body>
    </html>
  );
}
