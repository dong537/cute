import './globals.css';
import '../prototype/ui.css';
import '../records/records.css';
import '../records/experience.css';
import '../records/visit.css';
import '../records/interface.css';
export const metadata = {
  title: '宠医信源 · 全国宠物医院目录',
  description: '查询宠物医院公开资料、营业时间和原始出处。',
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
