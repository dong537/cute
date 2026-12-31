import Link from 'next/link';
import { CalendarDays, ReceiptText, BookOpen, ChevronRight } from 'lucide-react';
import { days, money, services } from '@/prototype/model';
import { articles } from '@/records/editorial';
import { doctorPath, prices, roster, type Clinic } from './visit-model';

export function ClinicDirectory({ clinic }: { clinic: Clinic }) {
  const doctors = roster(clinic);
  const fees = prices(clinic);
  const topics = new Set(['4', '12', '16']);
  if (clinic.tags.some(t => ['急诊', '24小时'].includes(t))) topics.add('8');
  if (clinic.tags.includes('猫科')) topics.add('6');
  if (clinic.tags.includes('口腔')) topics.add('9');
  return (
    <div className="columns clinic-directory">
      <div className="stack">
        <section id="visit" className="panel stack">
          <div className="head">
            <h2><CalendarDays size={20}/>医生与出诊排班</h2>
            <span className="sample">模拟数据</span>
          </div>
          <Link className="link" href={'/?page=doctors&hospital='+clinic.id}>查看本院医生列表<ChevronRight size={15}/></Link>
          <small>以下医生和每周排班仅用于展示，实际出诊以院方公布为准。</small>
          {doctors.map((doctor, index) => (
            <Link className="roster-row" key={doctor.id}
              href={doctorPath(clinic.id,doctor.id)}
              aria-label={`查看${doctor.name}的医生详情`}>
              <span className={'avatar tone' + index}>{doctor.name[0]}</span>
              <div>
                <h3>{doctor.name} <small>从业 {doctor.years} 年</small></h3>
                <div className="tags">{doctor.focus.map(t => <span className="badge" key={t}>{t}</span>)}</div>
              </div>
              <div className="roster-time">
                <b>{doctor.days.slice().sort().map(n => days[n]).join('、')}</b>
                <div>{doctor.slot}</div>
              </div>
              <ChevronRight className="roster-arrow" size={18} aria-hidden />
            </Link>
          ))}
        </section>
        <section id="charges" className="panel stack">
          <div className="head">
            <h2><ReceiptText size={20}/>收费项目</h2>
            <span className="sample">模拟价格</span>
          </div>
          <small>下列项目和单价区间为示例，具体服务范围及费用请向医院核实。</small>
          {services.map((v, k) => (
            <div id={`fee-${k}`} className="charge-row" key={v.name}>
              <span className="badge">{v.group}</span>
              <div><b>{v.name}</b><small>{v.note}</small></div>
              <strong>{money(fees[k])}</strong>
            </div>
          ))}
        </section>
      </div>
      <aside className="panel stack" id="reading">
        <div className="head">
          <h2><BookOpen size={20}/>相关科普</h2>
          <Link href="/?page=learn" aria-label="浏览更多宠物健康科普文章">浏览更多科普文章<ChevronRight size={14}/></Link>
        </div>
        {articles().filter(t => topics.has(t.id)).map(t => (
          <Link className="neighbor" href={'/?page=learn&id=' + t.id + '&hospital=' + clinic.id} key={t.id}>
            <small>{t.category} · {t.tag}</small>
            <b>{t.title}</b>
          </Link>
        ))}
      </aside>
    </div>
  );
}
