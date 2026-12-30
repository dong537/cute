import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Database, FileCheck2, Link2 } from 'lucide-react';
import { hospitalMeta as getManifest } from '@/lib/hospitals';
import { getConfig } from '@/lib/directory';
import { formatCount, formatDate } from '@/components/display';
import { robotsMetadata, siteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: '资料来源与整理方法',
  description: '了解宠医信源目录的数据来源、公开范围、整理方式与核对限制。',
  alternates: { canonical: siteUrl('/methodology') },
  robots: robotsMetadata(true),
};
export default async function MethodologyPage() {
  const config = getConfig(); const manifest = await getManifest();
  return <div className="page-shell secondary-shell method-shell"><header className="secondary-heading"><p className="eyebrow">透明的资料记录</p><h1>资料从哪里来，如何整理</h1><p>{config.name}将公开目录中的商业事实按来源整理，帮助使用者核对信息，而非代替商家认证或专业判断。</p></header>
    <section className="method-section"><div className="method-icon"><Database size={22} aria-hidden="true" /></div><div><h2>范围与数据日期</h2><p>目录仅收录原始分类为「宠物医院」的记录。机构类型按名称中的医院、诊所或门诊等字样归类，服务标签提取自名称、来源分类和服务字段，均需另行核实。本次目录包含 {formatCount(manifest.counts.merchants)} 条宠物医院来源记录。数据截至 {formatDate(manifest.asOf)}，整理构建时间为 {formatDate(manifest.generatedAt)}。采集完成不代表全国覆盖完整，来源对象数量也不等同于独立在营企业数量。</p><div className="method-source-table"><div><strong>来源平台</strong><strong>来源对象</strong></div>{manifest.sources.map(source => <div key={source.id}><span>{source.name}</span><span>{formatCount(source.count)}</span></div>)}</div></div></section>
    <section className="method-section"><div className="method-icon"><FileCheck2 size={22} aria-hidden="true" /></div><div><h2>清洗与资料文章</h2><p>同名商家不会仅凭名称自动合并。地址、地区与主体出现冲突时保留待核查状态；没有提供的字段不会填成零或推断成确定事实。</p><p>商家资料文章由公开来源中的结构化事实自动整理，并标注未经商家确认、待人工复核。文章不编造探店经历、作者资质、独立推荐、认证结果或当前价格。来源平台的评分、经营范围与资质陈述不等于本站的核验结果。</p><p>个人或疑似家庭寄养对象已与医院目录隔离。网页不发布个人联系人、法定代表人、私人联系方式、精确坐标和原始采集日志；来源资讯仅提供标题和链接索引，不复制全文。</p></div></section>
    <section className="method-section"><div className="method-icon"><FileCheck2 size={22} aria-hidden="true" /></div><div><h2>科普文章与引用</h2><p>宠物科普文章由宠医信源编辑整理，并在正文中列出参考资料链接。页面内容用于一般知识了解，不提供个体诊断或治疗意见，具体健康问题请联系执业兽医。</p><Link href="/learn" className="text-link">浏览科普文章<ArrowRight size={16} aria-hidden="true" /></Link></div></section>
    <section className="method-section"><div className="method-icon"><Link2 size={22} aria-hidden="true" /></div><div><h2>核对与纠错</h2><p>请先打开商家详情下的“资料来源”，对照原始页面核查。反馈资料时，保留商家名称、资料编号、原始来源网址、错误字段与可核实依据；资料编号可以在商家档案侧栏复制。</p><p>本站暂未提供在线提交或商家认领服务。出现价格、地址或营业状态差异时，以商家当前可核实信息为准。{config.kind === 'pet' ? '宠物诊疗资质、急诊安排及具体医疗问题，请向持证机构与执业兽医确认。' : '服务机构许可、费用明细、合同主体与当地政策，请向实际机构及有关部门核实。'}</p><Link href="/" className="text-link">回到医院目录<ArrowRight size={16} aria-hidden="true" /></Link></div></section>
  </div>;
}
