import { days } from '@/prototype/model';
import { records, summarize, type RecordRow } from './data';
import { publicClinic, roster, doctorPath } from './visit-model';

export function clinicDoctors(row: RecordRow) {
  const clinic = publicClinic(summarize(row),row.edit);
  return roster(clinic).map((d, index) => ({
    href: doctorPath(row.id, d.id),
    name: d.name, years: d.years, focus: d.focus,
    days: d.days.slice().sort(), slot: d.slot, index,
    hospital: row.id, branch: row.name, city: row.city, district: row.district,
  }));
}
export type Doctor = ReturnType<typeof clinicDoctors>[number];
const cached = new WeakMap<RecordRow[],Doctor[]>();
export async function doctorPage(p: Record<string,string>) {
  const data = await records();
  const all = cached.get(data.rows) ?? data.rows.flatMap(clinicDoctors);
  cached.set(data.rows,all);
  const words = (p.q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = all.filter(d =>
    (!p.city || d.city === p.city) &&
    (!p.hospital || d.hospital === p.hospital) &&
    (!p.dept || d.focus.includes(p.dept) || (p.dept==='口腔科' && d.focus.includes('口腔'))) &&
    (!p.pet || d.focus.some(t=>t.includes(p.pet))) &&
    (!p.weekday || d.days.includes(days.indexOf(p.weekday))) &&
    (!words.length || words.every(w=>[d.name,d.branch,d.city,d.district,...d.focus].join(' ').toLowerCase().includes(w)))
  );
  if (p.sort === 'years') rows.sort((a,b)=>b.years-a.years);
  const pages = Math.max(1,Math.ceil(rows.length/12));
  const n = Math.min(pages,Math.max(1,Math.floor(Number(p.n))||1));
  return {items: rows.slice((n-1)*12,n*12),total:rows.length,n,pages,
    branch: data.byId.get(p.hospital)?.name};
}
