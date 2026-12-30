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
  const url = new URL(`${basePath}${normalizedPath}`, getSiteOrigin());
  const lastSegment = url.pathname.split('/').at(-1) || '';
  const isFile = /\.[a-z0-9]{1,8}$/i.test(lastSegment);
  if (basePath && !isFile && !url.pathname.endsWith('/')) url.pathname += '/';
  return url.toString();
}

export function siteMetadataBase() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
  return new URL(`${basePath}/`, getSiteOrigin());
}

export function robotsMetadata(indexable: boolean): Metadata['robots'] {
  return { index: indexable, follow: true };
}

export function pageMetadata({
  title, description, path, indexable, type = 'website',
}: {
  title: string;
  description: string;
  path: string;
  indexable: boolean;
  type?: 'website' | 'article';
}): Metadata {
  const canonical = siteUrl(path);
  const image = siteUrl('/social-preview.jpg');
  return {
    title,
    description,
    alternates: { canonical },
    robots: robotsMetadata(indexable),
    openGraph: {
      type,
      locale: 'zh_CN',
      siteName: '宠医信源',
      title,
      description,
      url: canonical,
      images: [{ url: image, width: 1200, height: 630, alt: '宠医信源宠物医院目录插画' }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  };
}

export function serializeStructuredData(value: unknown) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

type PageLink = { name: string; path: string };

export function breadcrumbSchema(items: PageLink[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map(({ name, path }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name,
      item: siteUrl(path),
    })),
  };
}

export function collectionPageSchema(page: PageLink & { description: string; items: PageLink[] }) {
  const url = siteUrl(page.path);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': url,
    url,
    name: page.name,
    description: page.description,
    inLanguage: 'zh-CN',
    isPartOf: { '@id': siteUrl('/#website') },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: page.items.length,
      itemListElement: page.items.map(({ name, path }, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name,
        url: siteUrl(path),
      })),
    },
  };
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
    inLanguage: 'zh-CN',
    publisher: { '@id': siteUrl('/#organization') },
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

export function knowledgeArticleSchema(article: {
  id: string;
  category: string;
  title: string;
  description: string;
  citations: { title: string; url: string }[];
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    articleSection: article.category,
    author: {
      '@type': 'Organization',
      '@id': siteUrl('/#organization'),
      name: '宠医信源',
      url: siteUrl('/'),
    },
    publisher: { '@id': siteUrl('/#organization') },
    mainEntityOfPage: siteUrl(`/learn/${encodeURIComponent(article.id)}`),
    isPartOf: { '@id': siteUrl('/learn') },
    inLanguage: 'zh-CN',
    citation: article.citations.map(citation => ({
      '@type': 'CreativeWork',
      name: citation.title,
      url: citation.url,
    })),
  };
}
