import { getCatalog, getManifest } from './directory';
import type { CatalogItem } from './types';
import { sourceNames } from '@/components/display';
export type Params = Record<string, string | undefined>;
const services = [
  ['24小时', '24\\s*(小时|h)'],
  ['急诊', '急诊'],
  ['疫苗接种', '疫苗|免疫'],
  ['手术', '手术'],
  ['猫科', '猫科|猫专科|猫医院'],
  ['异宠', '异宠'],
  ['骨科', '骨科'],
];
function project(row: CatalogItem) {
  const text = [row.name, ...row.categories, ...row.services].join(' ');
  const tags = services
    .filter(([, pattern]) => new RegExp(pattern, 'i').test(text))
    .map(([name]) => name);
  const kind = /诊所|诊疗所|门诊/.test(row.name)
    ? '动物诊所'
    : /医院/.test(row.name)
      ? '动物医院'
      : '其他诊疗机构';
  return {
    ...row,
    kind,
    tags,
    text: [
      text,
      ...tags,
      kind,
      row.province,
      row.city,
      row.district,
      row.address,
    ]
      .join(' ')
      .toLowerCase(),
  };
}
function counts(values: string[]) {
  const map = new Map<string, number>();
  for (const v of values) if (v) map.set(v, (map.get(v) ?? 0) + 1);
  return Array.from(map, ([name, count]) => ({ name, count })).sort(
    (a, b) => b.count - a.count,
  );
}
async function snapshot() {
  const [all, manifest] = await Promise.all([getCatalog(), getManifest()]);
  const rows = all.filter((r) => r.type === '宠物医院').map(project);
  const provinces = counts(rows.map((r) => r.province || '地区未注明'));
  const cities = counts(rows.map((r) => r.city));
  const sources = counts(rows.flatMap((r) => r.sources)).map((s) => ({
    ...s,
    id: s.name,
    name: sourceNames[s.name] || s.name,
  }));
  const groups = [
    { key: 'kind', label: '机构类型', values: counts(rows.map((r) => r.kind)) },
    {
      key: 'tag',
      label: '服务标签',
      values: counts(rows.flatMap((r) => r.tags)),
    },
    {
      key: 'source',
      label: '资料来源',
      values: sources.map(({ name, count }) => ({ name, count })),
    },
  ];
  return {
    rows,
    meta: {
      ...manifest,
      counts: { ...manifest.counts, merchants: rows.length },
      provinces,
      cities,
      sources,
      groups,
    },
  };
}
let data: ReturnType<typeof snapshot> | undefined;
const load = () =>
  (data ??= snapshot().catch((err) => {
    data = undefined;
    throw err;
  }));
export async function hospitalMeta() {
  return (await load()).meta;
}
export async function hospitals(params: Params) {
  const { rows, meta } = await load();
  const q = params.q?.trim().toLowerCase() || '';
  const chosen = (key: string) => params[key]?.split(',').filter(Boolean) || [];
  const kinds = chosen('kind'),
    tags = chosen('tag'),
    sources = chosen('source');
  const filtered = rows.filter(
    (r) =>
      (!q || r.text.includes(q)) &&
      (!params.city || params.city === r.city) &&
      (!params.province || params.province === (r.province || '地区未注明')) &&
      (!kinds.length || kinds.includes(r.kind)) &&
      (!tags.length || tags.some((t) => r.tags.includes(t))) &&
      (!sources.length ||
        r.sources.some((s) => sources.includes(sourceNames[s] || s))),
  );
  if (params.sort === 'new')
    filtered.sort((a, b) => b.asOf.localeCompare(a.asOf));
  if (params.sort === 'name')
    filtered.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  const pages = Math.max(1, Math.ceil(filtered.length / 16));
  const page = Math.max(
    1,
    Math.min(pages, Math.floor(Number(params.page)) || 1),
  );
  const items = filtered
    .slice((page - 1) * 16, page * 16)
    .map(
      ({
        id,
        name,
        city,
        district,
        province,
        address,
        asOf,
        kind,
        tags,
        sources,
      }) => ({
        id,
        name,
        city,
        district,
        province,
        address,
        asOf,
        kind,
        tags,
        sources,
      }),
    );
  return {
    items,
    total: filtered.length,
    pages,
    page,
    groups: meta.groups,
    cities: meta.cities,
    provinces: meta.provinces,
  };
}
export type Results = Awaited<ReturnType<typeof hospitals>>;
