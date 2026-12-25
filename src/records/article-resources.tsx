import Link from 'next/link';
import { ChevronRight, Stethoscope } from 'lucide-react';
import { days } from '@/prototype/model';
import type { ArticleLinks } from './related';

type Props = { data: NonNullable<ArticleLinks> };

export function RelatedClinics({data, schedule}: Props & {schedule?: boolean}) {
  const city = encodeURIComponent(data.city);
  return <section className="panel stack article-links">
    <div className="head">
      <h2><Stethoscope size={20}/>相关医院与医生</h2>
      <span className="badge">{data.city || '全国'}</span>
    </div>
    <small>医生及出诊信息为模拟数据。{data.urgent
      ? '急诊和 24 小时标签仅为资料线索，请先电话确认能否接诊。'
      : '医院按公开资料关键词和地区匹配，服务范围请向院方确认。'}</small>
    {data.clinics.map(({doctor:d,tag,origin})=>
      <div className="article-pair" key={d.hospital}>
        <Link href={'/merchants/'+d.hospital}>
          <b>{d.branch}</b>
          <small>{[d.city,d.district,origin?'来源医院':tag].filter(Boolean).join(' · ')}</small>
        </Link>
        <Link className="article-doctor" href={d.href}>
          <span className={'avatar tone'+d.index}>{d.name[0]}</span>
          <div><b>{d.name}</b><small>{d.focus.join(' · ')}</small>
            {schedule && <small>{d.days.map(i=>days[i]).join('、')}<br/>{d.slot}</small>}
          </div>
          <ChevronRight size={16}/>
        </Link>
      </div>
    )}
    {!data.clinics.length && <small>本地区暂无匹配记录，可在顶部切换城市。</small>}
    <div className="head">
      <Link className="link" href={'/?page=hospitals&city='+city+(data.urgent?'&tag=急诊':'')}>查找更多医院 →</Link>
      <Link className="link" href={'/?page=doctors&city='+city+'&dept='+encodeURIComponent(data.dept)}>查看{data.dept || "更多"}医生 →</Link>
    </div>
  </section>;
}
