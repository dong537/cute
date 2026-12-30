import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BookOpen, CalendarDays, ChevronRight, MapPin, Stethoscope } from 'lucide-react';
import { records, summarize } from '@/records/data';
import { Shell } from '@/records/shared';
import { doctorPath, publicClinic, roster } from '@/records/visit-model';
import { days } from '@/prototype/model';
import { articles } from '@/records/editorial';
import { robotsMetadata, siteUrl } from '@/lib/seo';

type Params = { id: string; doctorId: string };
type Props = { params: Promise<Params> };

async function profile({id, doctorId}: Params) {
  const row = (await records()).byId.get(id);
  if (!row) notFound();
  const clinic = publicClinic(summarize(row),row.edit);
  const team = roster(clinic);
  const index = team.findIndex(d => String(d.id) === doctorId);
  if (index < 0) notFound();
  return { clinic, team, index, doctor: team[index], city: row.city };
}

export async function generateMetadata({params}: Props) {
  const route = await params;
  const {clinic, doctor} = await profile(route);
  return {
    title: doctor.name + ' · 模拟医生档案 | ' + clinic.name,
    description: `${clinic.name}的模拟医生资料页。医生身份、从业经历与排班均为演示数据，未由医院提供。`,
    alternates: { canonical: siteUrl(`/merchants/${encodeURIComponent(route.id)}/doctors/${encodeURIComponent(route.doctorId)}`) },
    robots: robotsMetadata(false),
  };
}

const interests: Record<string,string> = {
  全科门诊:'初诊问询、日常健康检查与复诊跟踪',
  猫科:'猫咪日常健康评估、饮食及行为变化咨询',
  犬科:'犬只健康管理、成长记录与常规体检',
  内科:'消化系统问题咨询与慢性病随访',
  口腔科:'牙齿与牙龈检查、口腔护理咨询',
  口腔:'口腔健康评估与日常护理咨询',
  皮肤科:'皮肤、被毛与耳部问题咨询',
  外科:'外科评估、术前沟通及术后复查',
  骨科:'关节活动评估与运动功能随访',
  眼科:'眼部检查和视力变化咨询',
  异宠:'异宠饲养管理与健康检查咨询',
};

export default async function DoctorProfile({params}: Props) {
  const {clinic, team, index, doctor, city} = await profile(await params);
  const base = '/merchants/' + clinic.id;
  const topicIds = [['4','14','12'],['9','5','6'],['13','15','11']][index];
  return <Shell page="doctors" city={city}>
    <div className="frame profile doctor-profile">
      <div className="crumb"><Link href="/">首页</Link> / <Link href={base+'#visit'}>{clinic.name}</Link> / 医生详情</div>
      <div className="columns clinic-directory">
        <div className="stack">
          <section className="panel stack overview">
            <div className="intro">
              <span className={'avatar tone'+index}>{doctor.name[0]}</span>
              <div>
                <div className="flexrow"><h1>{doctor.name}</h1><span className="sample">模拟医生</span></div>
                <p>从业 {doctor.years} 年 · {doctor.focus.join(' / ')}</p>
              </div>
            </div>
            <Link className="link" href={base}><MapPin size={16}/>{clinic.name}<ChevronRight size={15}/></Link>
            <small>医生身份、从业经历、排班均为模拟数据，未由医院提供。</small>
          </section>
          <section className="panel stack">
            <h2><Stethoscope size={20}/>接诊方向</h2>
            <dl>{doctor.focus.map(t=><div key={t}><dt>{t}</dt><dd>{interests[t]}</dd></div>)}</dl>
          </section>
          <section className="panel stack">
            <div className="head"><h2><CalendarDays size={20}/>每周出诊时间</h2><small>北京时间</small></div>
            <div className="doctor-week">{days.map((day,i)=><div key={day} className={doctor.days.includes(i)?'duty':''}>
              <b>{day}</b><span>{doctor.days.includes(i)?doctor.slot:'休诊'}</span>
            </div>)}</div>
            <div className="head"><Link className="link" href={base+'#charges'}>本院收费项目<ChevronRight size={15}/></Link></div>
          </section>
        </div>
        <aside className="stack">
          <section className="panel stack">
            <div className="head"><h2>同院医生</h2><Link href={base+'#visit'}>返回排班表<ChevronRight size={14}/></Link></div>
            {team.map((d,i)=>d.id!==doctor.id&&<Link className="colleague" key={d.id} href={doctorPath(clinic.id,d.id)}>
              <span className={'avatar tone'+i}>{d.name[0]}</span>
              <div><b>{d.name}</b><small>{d.focus.join(' · ')}</small></div><ChevronRight size={16}/>
            </Link>)}
          </section>
          <section className="panel stack">
            <h2><BookOpen size={20}/>相关科普</h2>
            {articles().filter(t=>topicIds.includes(t.id)).map(t=><Link className="neighbor" key={t.id} href={'/?page=learn&id='+t.id+'&hospital='+clinic.id+'&doctorId='+doctor.id}>{t.title}</Link>)}
          </section>
        </aside>
      </div>
    </div>
  </Shell>;
}
