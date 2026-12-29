import { guides } from '@/prototype/model';

export const scenes = [
  { id: 'first', checklist: guides[0], articles: ['4','14','6'] },
  { id: 'emergency', checklist: guides[1], articles: ['8','1','16'] },
  { id: 'fees', checklist: guides[2], articles: ['12','7','4'] },
  { id: 'doctor', checklist: guides[3], articles: ['16','5','13'] },
  { id: 'vaccine', checklist: [
    '疫苗接种', '带宠物接种疫苗前要核对什么？',
    '带上免疫记录，整理上次接种的日期与疫苗名称',
    '向医生说明近期健康变化和既往接种反应',
    '确认单针价格、留观安排和下次接种时间',
  ], articles: ['10','14','11'] },
  { id: 'dental', checklist: [
    '口腔就诊', '带宠物看牙前要准备什么？',
    '记录进食变化，整理既往口腔检查资料',
    '确认接诊医生、院区和检查时间',
    '问清洁牙、麻醉、影像和拔牙是否分别收费',
  ], articles: ['9','5','4'] },
];

export function sceneForArticle(id: string) {
  return (scenes.find(s=>s.articles[0]===id) ??
    scenes.find(s=>s.articles.includes(id)) ?? scenes[0]).id;
}
