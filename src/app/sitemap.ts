import type { MetadataRoute } from 'next';
import { getPublicMedicalSources } from '@/lib/medical-sources';
import { listPublishedArticles, type ArticleCategory } from '@/lib/article-submissions';
import { siteUrl } from '@/lib/seo';
import { knowledgeArticlePath, knowledgeArticles } from '@/records/knowledge';

export const dynamic = 'force-dynamic';

const sitemapLimit = 50_000;
const categories: ArticleCategory[] = ['merchant', 'education', 'consultation'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const results: MetadataRoute.Sitemap = [];
  const [all, categoryResults, medicalSources] = await Promise.all([
    listPublishedArticles(1, sitemapLimit),
    Promise.all(categories.map(category => listPublishedArticles(1, 1, category))),
    getPublicMedicalSources(),
  ]);

  results.push(
    { url: siteUrl('/') },
    { url: siteUrl('/regions') },
    { url: siteUrl('/methodology') },
    { url: siteUrl('/learn') },
  );
  results.push(...knowledgeArticles.map(article => ({
    url: siteUrl(knowledgeArticlePath(article.id)),
  })));
  if (all.total > 0) results.push({ url: siteUrl('/submissions') });
  categories.forEach((category, index) => {
    if (categoryResults[index].total > 0) {
      results.push({ url: siteUrl(`/submissions?category=${category}`) });
    }
  });
  if (medicalSources.length > 0) results.push({ url: siteUrl('/medical-sources') });

  if (results.length + all.total > sitemapLimit) {
    throw new Error(`The public sitemap exceeds the ${sitemapLimit}-URL limit and must be split.`);
  }
  results.push(...all.articles.map(article => ({
    url: siteUrl(`/submissions/${article.id}`),
    lastModified: new Date(article.publishedAt),
  })));
  return results;
}
