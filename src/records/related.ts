import { scenes } from './scenes';
import { records } from './data';
import { clinicDoctors } from './doctors';

type Topic = { tags: string[]; dept: string };
const topics: Record<string, Topic> = {
  '1': { tags: ['急诊','24小时'], dept: '猫科' },
  '2': { tags: ['猫科'], dept: '猫科' },
  '3': { tags: [], dept: '全科门诊' },
  '4': { tags: [], dept: '全科门诊' },
  '5': { tags: ['猫科','内科'], dept: '猫科' },
  '6': { tags: ['猫科'], dept: '猫科' },
  '7': { tags: ['疫苗'], dept: '全科门诊' },
  '8': { tags: ['急诊','24小时'], dept: '全科门诊' },
  '9': { tags: ['口腔','猫科'], dept: '口腔科' },
  '10': { tags: ['疫苗'], dept: '全科门诊' },
  '11': { tags: ['疫苗'], dept: '犬科' },
  '12': { tags: ['影像'], dept: '全科门诊' },
  '13': { tags: ['皮肤科'], dept: '犬科' },
  '14': { tags: ['疫苗'], dept: '全科门诊' },
  '15': { tags: [], dept: '犬科' },
  '16': { tags: [], dept: '全科门诊' },
};

export async function articleLinks(p: Record<string,string>) {
  const guide = scenes.find(s => 'guide-'+s.id === p.id);
  if (guide) return relatedLinks(topics[guide.articles[0]], p, guide.id === 'doctor');
  const topic = Object.hasOwn(topics,p.id) && topics[p.id];
  if (!topic && p.id?.startsWith('local-')) return relatedLinks(topics['4'],p);
  if (!topic) return;
  return relatedLinks(topic, p);
}

async function relatedLinks(topic: Topic, p: Record<string,string>, varied = false) {
  const data = await records();
  const origin = data.byId.get(p.hospital);
  const city = origin?.city || p.city || '';
  const selected = new Set(origin ? [origin] : []);
  // Prefer topic matches in directory order. Never infer emergency care from an unrelated listing.
  const urgent = topic.tags.includes('急诊');
  for (const tag of [...topic.tags, ...(urgent ? [] : [''])]) {
    for (const row of data.rows) {
      if (selected.size >= 3) break;
      if ((!city || row.city === city) && (!tag || row.tags.includes(tag))) selected.add(row);
    }
  }
  const clinics = Array.from(selected, (row,index) => {
    const team = clinicDoctors(row);
    const doctor = (row === origin && team.find(d=>d.href.endsWith('/'+p.doctorId))) ||
      (varied && team[index]) || team.find(d=>d.focus.includes(topic.dept)) || team[0];
    return {doctor, tag: topic.tags.find(t=>row.tags.includes(t)), origin:row===origin};
  });
  return {city, clinics, dept:varied ? '' : topic.dept, urgent};
}
export type ArticleLinks = Awaited<ReturnType<typeof articleLinks>>;
