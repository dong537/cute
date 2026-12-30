import { siteUrl } from '@/lib/seo';

export function GET() {
  const pages = [
    ['宠物医院目录', '/', '按名称、地区和服务类型查找公开资料。'],
    ['地区索引', '/regions', '按地区浏览医院目录。'],
    ['宠物科普与就诊指南', '/learn', '阅读正文和对应参考资料。'],
    ['资料来源与整理方法', '/methodology', '了解数据范围、整理流程和核对限制。'],
    ['站点地图', '/sitemap.xml', '发现公开档案和文章的规范网址。'],
  ];
  return new Response([
    '# 宠医信源',
    '',
    '> 面向养宠人与编辑的宠物医院公开资料目录，保留来源、数据日期和待核实说明。',
    '',
    '## 主要页面',
    '',
    ...pages.map(([name, path, description]) => `- [${name}](${siteUrl(path)}): ${description}`),
    '',
    '## 使用限制',
    '',
    '- 目录为第三方公开资料快照，可能有重复、缺项或过期。引用机构资料时请保留采集时间和原始出处。',
    '- 模拟医生、排班及费用是演示内容。真实接诊、资质和个体健康问题以机构或执业兽医确认为准。',
    '- 引用科普时保留原文对应的参考链接，勿将科普表述为个体诊断。',
    '',
  ].join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });
}
