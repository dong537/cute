import type { Metadata } from 'next';

const defaultSiteOrigin = 'https://43.142.180.38';

export function getSiteOrigin(configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL) {
  const parsed = new URL(configuredOrigin || defaultSiteOrigin);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('NEXT_PUBLIC_SITE_URL must use HTTP or HTTPS.');
  }
  return parsed.origin;
}

export function siteUrl(path = '/') {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return new URL(`${basePath}${normalizedPath}`, getSiteOrigin()).toString();
}

export function siteMetadataBase() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
  return new URL(`${basePath}/`, getSiteOrigin());
}

export function robotsMetadata(indexable: boolean): Metadata['robots'] {
  return { index: indexable, follow: true };
}

export function serializeStructuredData(value: unknown) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function submissionArticleSchema(
  article: {
    id: string;
    category: string;
    publishedAt: string;
    title: string;
    summary: string;
    author: string;
    merchantId?: string;
    images?: { name: string }[];
  },
) {
  const categoryLabels: Record<string, string> = {
    merchant: '商家文章',
    education: '科普文章',
    consultation: '咨询文章',
  };
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.summary,
    datePublished: article.publishedAt,
    articleSection: categoryLabels[article.category] || article.category,
    mainEntityOfPage: siteUrl(`/submissions/${article.id}`),
    publisher: {
      '@type': 'Organization',
      name: '宠医信源',
      url: siteUrl('/'),
    },
  };
  if (article.author) schema.author = { '@type': 'Person', name: article.author };
  if (article.images?.length) {
    const articleOwner = article.category === 'merchant' ? article.merchantId : article.category;
    schema.image = article.images.map(image => siteUrl(
      `/article-media/${articleOwner}/${article.id}/${image.name}`,
    ));
  }
  return schema;
}
