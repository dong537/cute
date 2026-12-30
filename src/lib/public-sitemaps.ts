import { listPublishedArticles, type ArticleCategory } from '@/lib/article-submissions';
import { getCatalog } from '@/lib/directory';
import { hospitalMeta } from '@/lib/hospitals';
import { siteUrl } from '@/lib/seo';
import { knowledgeArticlePath, knowledgeArticles } from '@/records/knowledge';

export const sitemapPageSize = 10_000;
const categories: ArticleCategory[] = ['merchant', 'education', 'consultation'];
const xmlHeader = '<?xml version="1.0" encoding="UTF-8"?>';
const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9';

function escapeXml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function sitemapXml(tag: 'sitemapindex' | 'urlset', entries: string[]) {
  return new Response(`${xmlHeader}\n<${tag} xmlns="${namespace}">\n${entries.join('\n')}\n</${tag}>`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  });
}

let hospitalIds: Promise<string[]> | undefined;
function getHospitalIds() {
  return hospitalIds ??= getCatalog().then(rows => rows.filter(row => row.type === '宠物医院').map(row => row.id))
    .catch(error => { hospitalIds = undefined; throw error; });
}

export async function sitemapIndexEntries() {
  const [catalog, hospitals, submissions] = await Promise.all([
    getCatalog(), getHospitalIds(), listPublishedArticles(1, 1),
  ]);
  const counts = {
    pages: 1,
    merchants: hospitals.length,
    articles: catalog.length,
    submissions: submissions.total,
  };
  return Object.entries(counts).flatMap(([group, count]) =>
    Array.from({ length: Math.ceil(count / sitemapPageSize) }, (_, index) =>
      `<sitemap><loc>${escapeXml(siteUrl(`/sitemap-${group}-${index + 1}.xml`))}</loc></sitemap>`,
    ),
  );
}

export async function sitemapUrlEntries(group: string, file: string) {
  if (!/^[1-9]\d*\.xml$/.test(file)) return [];
  const page = Number(file.slice(0, -4));
  const start = (page - 1) * sitemapPageSize;
  if (!Number.isSafeInteger(start + sitemapPageSize)) return [];

  if (group === 'pages' && page === 1) {
    const [all, categoryLists, hospitalManifest] = await Promise.all([
      listPublishedArticles(1, 1),
      Promise.all(categories.map(category => listPublishedArticles(1, 1, category))),
      hospitalMeta(),
    ]);
    const paths = [
      '/', '/demo', '/regions', '/methodology', '/learn', '/submissions', '/medical-sources',
      ...categories.map(category => `/submissions?category=${category}`),
      ...knowledgeArticles.map(article => knowledgeArticlePath(article.id)),
      ...hospitalManifest.provinces.map(province => `/regions/${encodeURIComponent(province.name)}`),
    ];
    const submissionPageCount = Math.ceil(all.total / 20);
    for (let page = 2; page <= submissionPageCount; page += 1) {
      paths.push(`/submissions?page=${page}`);
    }
    categories.forEach((category, index) => {
      const pageCount = Math.ceil(categoryLists[index].total / 20);
      for (let page = 2; page <= pageCount; page += 1) {
        paths.push(`/submissions?category=${category}&page=${page}`);
      }
    });
    return paths.map(path => urlEntry(path));
  }

  if (group === 'merchants' || group === 'articles') {
    const end = start + sitemapPageSize;
    const ids = group === 'merchants'
      ? (await getHospitalIds()).slice(start, end)
      : (await getCatalog()).slice(start, end).map(row => row.id);
    return ids.map(id => urlEntry(`/${group}/${encodeURIComponent(id)}`));
  }

  if (group === 'submissions') {
    const { articles } = await listPublishedArticles(page, sitemapPageSize);
    return articles.map(article => urlEntry(`/submissions/${article.id}`, article.publishedAt));
  }
  return [];
}

function urlEntry(path: string, date?: string) {
  const lastmod = date ? new Date(date) : null;
  return `<url><loc>${escapeXml(siteUrl(path))}</loc>${lastmod && Number.isFinite(lastmod.getTime()) ? `<lastmod>${lastmod.toISOString()}</lastmod>` : ''}</url>`;
}
