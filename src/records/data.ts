import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { getCatalog } from '@/lib/directory';
import { sourceNames } from '@/components/display';
import type { CatalogItem } from '@/lib/types';
import { changes, type ClinicEdit } from './editorial';
type Extra = {
  site: string;
  url: string;
  date: string;
  facts: [string, string][];
};
type Info = { hours: string[]; links: number; extras: Extra[] };
export type RecordRow = CatalogItem &
  Info & { edit?: ClinicEdit; tags: string[]; rank: number; conflict: boolean };
const rules: [string, RegExp][] = [
  ['急诊', /急诊/],
  ['24小时', /24\s*(?:小时|h)|全天|00:00[-至]24:00/i],
  ['猫科', /猫科|猫专科|猫医院/],
  ['异宠', /异宠/],
  ['骨科', /骨科/],
  ['眼科', /眼科/],
  ['口腔', /口腔|牙科/],
  ['皮肤科', /皮肤/],
  ['疫苗', /疫苗|免疫/],
  ['手术', /手术/],
  ['影像', /影像/],
  ['内科', /内科/],
  ['外科', /外科/],
];
export function hoursStatus(hours: string[]) {
  if (!hours.length) return '未列明';
  if (hours.every((t) => /^周一至周日$/.test(t.trim()))) return '仅列营业日';
  if (
    hours.every((t) =>
      /^(?:周一至周日\s*)?(?:(?:[01]?\d|2[0-3]):[0-5]\d\s*[-至–]\s*(?:(?:[01]?\d|2[0-3]):[0-5]\d|24:00)|全天|24小时)$/.test(
            t.trim(),
      ),
    )
  )
    return '时段已列明';
  return '时间待核对';
}
export function displayHours(hours: string[]) {
  const status = hoursStatus(hours);
  if (status === '未列明') return '';
  if (status === '时间待核对') return '原文时段待核对';
  return (
    hours.join(' / ').replace(/周日(?=\S)/g, '周日 ') +
    (status === '仅列营业日' ? ' · 时段未注明' : '')
  );
}
function count(values: string[]) {
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) || 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]);
}
function enrich(x:CatalogItem, info:Info): RecordRow {
  const text = [x.name, ...x.categories, ...x.services, ...info.hours].join(
    ' ',
  );
  const allDay =
    info.hours.length > 0 &&
    info.hours.every((t) =>
      /^(?:周一至周日\s*)?(?:全天|24小时|0?0:00[-至–]24:00)$/.test(
        t.trim(),
      ),
    );
  const conflict =
    !allDay &&
    /24\s*(?:小时|h)|全天/i.test([x.name, ...x.categories].join(' ')) &&
    hoursStatus(info.hours) === '时段已列明';
  const tags = rules
    .filter(([label, re]) => (label === '24小时' ? allDay : re.test(text)))
    .map(([name]) => name);
  const rank =
    Number(!!x.address) +
    Number(hoursStatus(info.hours) === '时段已列明') * 2 +
    Number(!!info.extras.length) +
    Number(!!tags.length) +
    Number(info.links > 1) +
    Number(!!x.district);
  return {...x, ...info, tags, rank: rank - Number(conflict), conflict};
}
async function load() {
  const index: Record<string, Info> = JSON.parse(
    gunzipSync(await readFile('data/hospital-index.json.gz')).toString(),
  );
  const rows: RecordRow[] = (await getCatalog())
    .filter((x) => x.type === '宠物医院')
    .map((x) => {
      const info = index[x.id] || { hours: [], links: 0, extras: [] };
      // Some source rows store Hangzhou's city, district and neighbourhood one level too high.
      const region = x.province === '杭州市' && x.city.endsWith('区')
        ? { province: '浙江省', city: '杭州市', district: x.city }
        : !x.province && x.city === '成都市' ? { province: '四川省' } : {};
      return enrich({...x,...region},info);
    })
    .sort((a, b) => b.rank - a.rank || b.asOf.localeCompare(a.asOf));
  return directoryIndex(rows);
}
function directoryIndex(rows:RecordRow[]) {
  return {
    rows,
    byId: new Map(rows.map((x) => [x.id, x])),
    cities: count(rows.map((x) => x.city)),
    sources: count(rows.flatMap((x) => x.sources)),
    tags: count(rows.flatMap((x) => x.tags)),
    hours: rows.filter((x) => hoursStatus(x.hours) === '时段已列明').length,
    extra: rows.filter((x) => x.extras.length).length,
  };
}
let cached: ReturnType<typeof load> | undefined;
export function baseRecords() {
  return (cached ??= load().catch((e) => {
    cached = undefined;
    throw e;
  }));
}
type Directory = Awaited<ReturnType<typeof load>>;
let edited: {key:string;directory:Directory} | undefined;
export async function records() {
  const base = await baseRecords();
  const {clinics} = changes();
  if(!Object.keys(clinics).length) return base;
  const key=JSON.stringify(clinics);
  if(edited?.key === key) return edited.directory;
  const rows = base.rows.map(row=>{
    const edit=clinics[row.id];
    if(!edit) return row;
    const merged={...row,...edit.info,edit};
    return edit.info ? enrich(merged,merged) : merged;
  });
  const directory = directoryIndex(rows.sort((a,b)=>b.rank-a.rank||b.asOf.localeCompare(a.asOf)));
  edited={key,directory};
  return directory;
}
export function cityName(name = '') {
  return name === '全国' ? '' : name;
}
export function queryRows(rows: RecordRow[], p: Record<string, string>) {
  const requested = cityName(p.city);
  const match = requested && rows.find(x => x.city === requested || x.city === requested + '市');
  const province = p.province || (match && match.province) || '';
  const within = province ? rows.filter(x => x.province === province) : rows;
  const cities = province ? count(within.map(x => x.city)) : [];
  const city = match && (!province || match.province === province) ? match.city
    : !requested && cities.length === 1 && cities[0][0] === province ? province : '';
  const region = city ? within.filter(x => x.city === city) : within;
  const area = city ? p.area || '' : '';
  const words = p.q?.toLowerCase().trim().split(/\s+/).filter(Boolean) ?? [];
  const result = region.filter(
    (x) =>
      (!area || area === x.district) &&
      (!p.times || hoursStatus(x.hours) === '时段已列明') &&
      (!p.source || x.sources.includes(p.source)) &&
      (!p.tag || x.tags.includes(p.tag)) &&
      (!p.more || x.extras.length) &&
      (!words.length ||
        words.every((w) =>
          [
            x.name,
            x.address,
            x.city,
            x.province,
            x.district,
            ...x.tags,
            ...x.categories,
            ...x.services,
            ...x.extras.flatMap((e) =>
              e.facts.filter((f) => f[0] === '商圈').map((f) => f[1]),
            ),
          ]
            .join(' ')
            .toLowerCase()
            .includes(w),
        )),
  );
  if (p.sort === 'new') result.sort((a, b) => b.asOf.localeCompare(a.asOf));
  const pages = Math.max(1, Math.ceil(result.length / 12)),
    n = Math.max(1, Math.min(pages, Math.floor(+p.n) || 1));
  return {
    province, city, area, cities,
    provinces: count(rows.map(x => x.province)).map(([name]) => name)
      .sort((a,b) => a.localeCompare(b, 'zh-CN')),
    areas: city ? count(region.map((x) => x.district)) : [],
    items: result.slice((n - 1) * 12, n * 12),
    n,
    pages,
    total: result.length,
  };
}
export function summarize(x: RecordRow) {
  return {
    id: x.id,
    name: x.name,
    place: [x.city || x.province, x.district, x.address]
      .filter((v, i) => v && (i === 2 || !x.address.includes(v)))
      .join(' · '),
    hours: displayHours(x.hours) + (x.conflict ? ' · 全天说法待核对' : ''),
    tags: x.tags,
    sources: x.sources.map((k) => sourceNames[k] || k).join('、'),
    date: x.asOf,
    city: x.city,
  };
}
export type Summary = ReturnType<typeof summarize>;
