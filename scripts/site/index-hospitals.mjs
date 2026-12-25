import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
const read = (path) => gunzipSync(readFileSync(path)).toString();
const folder = 'data/published/merchants/';
const index = {};
const links = new Map();
const normalize = (s) => s.normalize('NFKC').replace(/\s/g, '');
const key = (site, url, name) => JSON.stringify([site, url, normalize(name)]);
for (const file of readdirSync(folder).filter((v) => v.endsWith('.json.gz'))) {
  for (const x of Object.values(JSON.parse(read(folder + file)))) {
    if (x.type !== '宠物医院') continue;
    index[x.id] = {
      hours: x.hours,
      links: x.sourceEvidence.length,
      extras: [],
    };
    for (const e of x.sourceEvidence) {
      const k = key(e.site, e.url, x.name);
      links.set(k, links.has(k) ? null : x.id);
    }
  }
}
const allowed = new Set([
  '资质名称',
  '发证机关',
  '发证日期',
  '诊疗范围',
  '业务范围',
  '企业名称',
  '登记状态',
  '商圈',
  '综合',
  '服务',
  '性价比',
  '评价数',
  '百度评分',
  '百度评论',
]);
for (const line of read('datasets/pet-merchants/2026-11-26/merchants.jsonl.gz')
  .trim()
  .split('\n')) {
  const x = JSON.parse(line);
  const id = links.get(key(x.source_site, x.merchant_url, x.name));
  if (!id) continue;
  const facts = [];
  if (x.rating_text && /^\d+(\.\d+)?\s*\/\s*5$/.test(x.rating_text))
    facts.push(['来源评分', x.rating_text]);
  for (const { label, value } of x.public_fields.detail_facts ?? []) {
    if (
      allowed.has(label) &&
      value &&
      !facts.some(([k, v]) => label === k && value === v)
    )
      facts.push([label, value]);
  }
  if (facts.length)
    index[id].extras.push({
      site: x.source_site,
      url: x.merchant_url,
      date: x.fetched_at,
      facts,
    });
}
writeFileSync(
  'data/hospital-index.json.gz',
  gzipSync(JSON.stringify(index), { level: 9 }),
);
const rows = Object.values(index);
console.log(
  rows.length,
  rows.filter((r) => r.extras.length).length,
  rows.filter((r) => r.hours.length).length,
);
