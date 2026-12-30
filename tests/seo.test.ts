import test from 'node:test';
import assert from 'node:assert/strict';
import {
  breadcrumbSchema,
  collectionPageSchema,
  getSiteOrigin,
  knowledgeArticleSchema,
  pageMetadata,
  robotsMetadata,
  serializeStructuredData,
  siteMetadataBase,
  siteUrl,
  submissionArticleSchema,
} from '../src/lib/seo';
import { GET as sitemapIndex } from '../src/app/sitemap.xml/route';
import { GET as sitemapShard } from '../src/app/sitemaps/[group]/[file]/route';
import { GET as llms } from '../src/app/llms.txt/route';
import { getCatalog } from '../src/lib/directory';
import { generateMetadata as generateProvinceMetadata, generateStaticParams as provinceStaticParams } from '../src/app/regions/[province]/page';
import { sitemapPageSize, sitemapUrlEntries } from '../src/lib/public-sitemaps';
import {
  findKnowledgeArticle,
  knowledgeArticleDescription,
  knowledgeArticlePath,
  knowledgeArticleReferences,
  knowledgeArticles,
} from '../src/records/knowledge';
import { articles } from '../src/records/editorial';
import { generateMetadata as generateKnowledgeMetadata, generateStaticParams as knowledgeStaticParams } from '../src/app/learn/[id]/page';
import { generateMetadata as generateHomeMetadata } from '../src/app/page';
import { generateMetadata as generateSubmissionMetadata } from '../src/app/submissions/page';
import { metadata as demoMetadata } from '../src/app/demo/page';
import { generateMetadata as generateMedicalSourcesMetadata } from '../src/app/medical-sources/page';
import { relatedKnowledgeArticles } from '../src/records/knowledge';

function withEnvironment(values: Record<string, string | undefined>, run: () => void) {
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    run();
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test('site URLs use the configured HTTPS origin and base path', () => {
  withEnvironment({ NEXT_PUBLIC_SITE_URL: 'https://example.test/deploy/', NEXT_PUBLIC_BASE_PATH: '/preview' }, () => {
    assert.equal(getSiteOrigin(), 'https://example.test');
    assert.equal(siteUrl('/regions'), 'https://example.test/preview/regions/');
    assert.equal(siteUrl('/submissions?category=education'), 'https://example.test/preview/submissions/?category=education');
    assert.equal(siteUrl('/sitemap.xml'), 'https://example.test/preview/sitemap.xml');
    assert.equal(siteMetadataBase().toString(), 'https://example.test/preview/');
  });
});

test('site origin rejects non-web protocols', () => {
  assert.throws(() => getSiteOrigin('file:///tmp/site'), /must use HTTP or HTTPS/);
});

test('page metadata keeps canonical, social cards, title, and indexing policy aligned', () => {
  withEnvironment({ NEXT_PUBLIC_SITE_URL: 'https://example.test', NEXT_PUBLIC_BASE_PATH: '' }, () => {
    const metadata = pageMetadata({
      title: 'Region directory | Example',
      description: 'Browse source records for the selected region.',
      path: '/regions/example',
      indexable: true,
    });
    assert.equal(metadata.alternates?.canonical, 'https://example.test/regions/example');
    assert.equal(metadata.robots?.index, true);
    assert.equal(metadata.openGraph?.title, metadata.title);
    assert.equal(metadata.openGraph?.description, metadata.description);
    assert.equal(metadata.openGraph?.url, metadata.alternates?.canonical);
    assert.equal(metadata.twitter?.title, metadata.title);
    assert.equal(metadata.twitter?.description, metadata.description);
  });
});

test('home metadata permits indexing and keeps search states canonical to the landing page', async () => {
  const base = await generateHomeMetadata({ searchParams: Promise.resolve({}) });
  assert.equal(base.robots?.index, true);
  assert.equal(base.alternates?.canonical, siteUrl('/'));
  assert.equal(base.openGraph?.url, siteUrl('/'));

  const search = await generateHomeMetadata({ searchParams: Promise.resolve({ q: 'night clinic' }) });
  assert.equal(search.robots?.index, true);
  assert.equal(search.alternates?.canonical, siteUrl('/'));

  const campaign = await generateHomeMetadata({ searchParams: Promise.resolve({ utm_source: 'newsletter' }) });
  assert.equal(campaign.robots?.index, true);
});

test('empty submission categories and valid paginated submission URLs are indexable', async () => {
  const empty = await generateSubmissionMetadata({ searchParams: Promise.resolve({}) });
  assert.equal(empty.robots?.index, true);
  assert.equal(empty.alternates?.canonical, siteUrl('/submissions'));

  const pageTwo = await generateSubmissionMetadata({ searchParams: Promise.resolve({ category: 'education', page: '2' }) });
  assert.equal(pageTwo.robots?.index, true);
  assert.equal(pageTwo.alternates?.canonical, siteUrl('/submissions?category=education&page=2'));
  assert.equal(pageTwo.openGraph?.url, pageTwo.alternates?.canonical);
});

test('public demo and medical source pages are indexable with self canonicals', () => {
  assert.equal(demoMetadata.robots?.index, true);
  assert.equal(demoMetadata.alternates?.canonical, siteUrl('/demo'));

  const medicalSources = generateMedicalSourcesMetadata();
  assert.equal(medicalSources.robots?.index, true);
  assert.equal(medicalSources.alternates?.canonical, siteUrl('/medical-sources'));
});

test('page robots metadata makes exclusion explicit and still follows links', () => {
  assert.deepEqual(robotsMetadata(true), { index: true, follow: true });
  assert.deepEqual(robotsMetadata(false), { index: false, follow: true });
});

test('structured data escapes script-breaking characters and remains valid JSON', () => {
  const serialized = serializeStructuredData({ title: '</script>&\u2028safe' });
  assert.equal(serialized.includes('</script>'), false);
  assert.deepEqual(JSON.parse(serialized), { title: '</script>&\u2028safe' });
});

test('breadcrumb schema retains the visible order and canonical URLs under a base path', () => {
  withEnvironment({ NEXT_PUBLIC_SITE_URL: 'https://example.test', NEXT_PUBLIC_BASE_PATH: '/preview' }, () => {
    const article = knowledgeArticles[0];
    const schema = breadcrumbSchema([
      { name: 'Home', path: '/' },
      { name: 'Guides', path: '/learn' },
      { name: article.title, path: knowledgeArticlePath(article.id) },
    ]);

    assert.equal(schema['@type'], 'BreadcrumbList');
    assert.deepEqual(schema.itemListElement, [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://example.test/preview/' },
      { '@type': 'ListItem', position: 2, name: 'Guides', item: 'https://example.test/preview/learn/' },
      {
        '@type': 'ListItem',
        position: 3,
        name: article.title,
        item: `https://example.test/preview${knowledgeArticlePath(article.id)}/`,
      },
    ]);
  });
});

test('knowledge collection schema links to every guide in the displayed order', () => {
  withEnvironment({ NEXT_PUBLIC_SITE_URL: 'https://example.test', NEXT_PUBLIC_BASE_PATH: '/preview' }, () => {
    const schema = collectionPageSchema({
      name: 'Guides',
      description: 'A collection of sourced guides.',
      path: '/learn',
      items: knowledgeArticles.map(article => ({ name: article.title, path: knowledgeArticlePath(article.id) })),
    });

    assert.equal(schema['@type'], 'CollectionPage');
    assert.equal(schema['@id'], 'https://example.test/preview/learn/');
    assert.equal(schema.url, schema['@id']);
    assert.deepEqual(schema.isPartOf, { '@id': 'https://example.test/preview/#website' });
    assert.equal(schema.mainEntity['@type'], 'ItemList');
    assert.equal(schema.mainEntity.numberOfItems, knowledgeArticles.length);
    assert.deepEqual(schema.mainEntity.itemListElement, knowledgeArticles.map((article, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: article.title,
      url: `https://example.test/preview${knowledgeArticlePath(article.id)}/`,
    })));
  });
});

test('submission schema uses the visible article identity and validated image location', () => {
  withEnvironment({ NEXT_PUBLIC_SITE_URL: 'https://example.test', NEXT_PUBLIC_BASE_PATH: '' }, () => {
    const schema = submissionArticleSchema({
      id: 'a'.repeat(32),
      category: 'merchant',
      merchantId: 'clinic-42',
      publishedAt: '2026-12-28T00:00:00.000Z',
      title: '诊所公开服务介绍',
      summary: '根据投稿内容整理的摘要。',
      author: '投稿作者',
      images: [{ name: '01.webp' }],
    });
    assert.equal(schema['@type'], 'Article');
    assert.equal(schema.headline, '诊所公开服务介绍');
    assert.equal(schema.mainEntityOfPage, `https://example.test/submissions/${'a'.repeat(32)}`);
    assert.deepEqual(schema.image, [
      `https://example.test/article-media/clinic-42/${'a'.repeat(32)}/01.webp`,
    ]);
  });
});

test('sourced knowledge articles keep stable IDs and receive canonical detail paths', () => {
  assert.ok(knowledgeArticles.length > 0);
  assert.equal(new Set(knowledgeArticles.map(article => article.id)).size, knowledgeArticles.length);

  const siteStories = articles();
  for (const article of knowledgeArticles) {
    assert.equal(findKnowledgeArticle(article.id)?.title, article.title);
    assert.equal(knowledgeArticlePath(article.id), `/learn/${encodeURIComponent(article.id)}`);
    assert.equal(siteStories.find(story => story.id === article.id)?.href, knowledgeArticlePath(article.id));
    assert.ok(knowledgeArticleDescription(article).length > 0);
  }
  assert.equal(findKnowledgeArticle('missing-article-id'), undefined);
});

test('knowledge article detail pages expose only the current body and compact related links', () => {
  const article = knowledgeArticles[0];
  const params = knowledgeStaticParams();
  const related = relatedKnowledgeArticles(article);

  assert.equal(params.length, knowledgeArticles.length);
  assert.ok(params.some(param => param.id === article.id));
  assert.ok(related.length <= 4);
  assert.ok(related.every(item => item.paragraphs.length === 0));
  assert.ok(related.every(item => item.href === knowledgeArticlePath(item.id)));
});

test('knowledge article metadata has a unique title, summary, canonical and indexable robots directive', async () => {
  const article = knowledgeArticles[0];
  const metadata = await generateKnowledgeMetadata({ params: Promise.resolve({ id: article.id }) });
  assert.equal(metadata.title, `${article.title} | 宠医信源`);
  assert.equal(metadata.description, knowledgeArticleDescription(article));
  assert.equal(metadata.alternates?.canonical, siteUrl(knowledgeArticlePath(article.id)));
  assert.equal(metadata.robots?.index, true);
});

test('knowledge article schema matches the visible title and canonical URL without inventing a year', () => {
  withEnvironment({ NEXT_PUBLIC_SITE_URL: 'https://example.test', NEXT_PUBLIC_BASE_PATH: '' }, () => {
    const article = knowledgeArticles[0];
    const citations = knowledgeArticleReferences(article);
    const schema = knowledgeArticleSchema({
      id: article.id,
      category: article.category,
      title: article.title,
      description: knowledgeArticleDescription(article),
      citations,
    });
    assert.equal(schema['@type'], 'Article');
    assert.equal(schema.headline, article.title);
    assert.equal(schema.mainEntityOfPage, `https://example.test${knowledgeArticlePath(article.id)}`);
    assert.deepEqual(schema.isPartOf, { '@id': 'https://example.test/learn' });
    assert.deepEqual(schema.publisher, { '@id': 'https://example.test/#organization' });
    assert.deepEqual(schema.author['@id'], 'https://example.test/#organization');
    assert.equal(schema.author.url, schema.publisher['@id'].replace('#organization', ''));
    assert.deepEqual(schema.citation, citations.map(citation => ({
      '@type': 'CreativeWork',
      name: citation.title,
      url: citation.url,
    })));
    assert.equal('datePublished' in schema, false);
    assert.equal('dateModified' in schema, false);
  });
});

test('every knowledge article has resolvable citations for its inline reference markers', () => {
  for (const article of knowledgeArticles) {
    const references = knowledgeArticleReferences(article);
    const referenceNumbers = new Set(references.map(reference => reference.number));
    const articleBody = article.paragraphs.join('\n').split(/\n##\s*参考资料/)[0];
    const inlineNumbers = [...articleBody.matchAll(/\[(\d+)\]/g)].map(match => match[1]);

    assert.ok(references.length > 0, `${article.id} should include at least one reference`);
    assert.ok(references.every(reference => new URL(reference.url).protocol === 'https:'));
    assert.ok(inlineNumbers.every(number => referenceNumbers.has(number)));
  }
});

test('sitemap includes the knowledge hub and every sourced knowledge article', async () => {
  const entries = await sitemapUrlEntries('pages', '1.xml');
  assert.ok(entries.some(entry => entry.includes(`<loc>${siteUrl('/learn')}</loc>`)));
  for (const path of ['/demo', '/submissions', '/submissions?category=merchant', '/submissions?category=education', '/submissions?category=consultation', '/medical-sources']) {
    assert.ok(entries.some(entry => entry.includes(`<loc>${siteUrl(path)}</loc>`)));
  }
  for (const article of knowledgeArticles) {
    assert.ok(entries.some(entry => entry.includes(`<loc>${siteUrl(knowledgeArticlePath(article.id))}</loc>`)));
  }
});

test('sitemap index discovers all snapshot articles and hospital profiles in bounded shards', async () => {
  const response = await sitemapIndex();
  const index = await response.text();
  const catalog = await getCatalog();
  assert.match(index, /<sitemapindex\b/);
  assert.match(index, /sitemap-pages-1\.xml/);
  for (const [group, rows] of [['merchants', catalog.filter(row => row.type === '宠物医院')], ['articles', catalog]] as const) {
    const count = Math.ceil(rows.length / sitemapPageSize);
    const entries = [...index.matchAll(new RegExp(`/sitemap-${group}-(\\d+)\\.xml`, 'g'))];
    assert.equal(entries.length, count);
    const ids = new Set<string>();
    for (const [, page] of entries) {
      const batch = await sitemapUrlEntries(group, `${page}.xml`);
      assert.ok(batch.length > 0 && batch.length <= sitemapPageSize);
      for (const entry of batch) ids.add(entry);
    }
    assert.equal(ids.size, rows.length);
    assert.ok(rows.every(row => ids.has(`<url><loc>${siteUrl(`/${group}/${row.id}`)}</loc></url>`)));
    const invalid = await sitemapShard(new Request(siteUrl('/')), { params: Promise.resolve({ group, file: `${count + 1}.xml` }) });
    assert.equal(invalid.status, 404);
  }
});

test('llms discovery links use the configured canonical URLs', async () => {
  const response = llms();
  const body = await response.text();
  assert.match(response.headers.get('content-type') ?? '', /^text\/plain/);
  for (const path of ['/', '/regions', '/learn', '/methodology', '/sitemap.xml']) {
    assert.ok(body.includes(`](${siteUrl(path)})`));
  }
});

test('province directory pages are indexable, canonical, and present in the page sitemap', async () => {
  const provinces = await provinceStaticParams();
  assert.ok(provinces.length > 0);
  assert.equal(new Set(provinces.map(item => item.province)).size, provinces.length);
  const province = provinces[0].province;
  const metadata = await generateProvinceMetadata({ params: Promise.resolve({ province }) });
  const path = `/regions/${encodeURIComponent(province)}`;
  assert.equal(metadata.title, `${province}宠物医院目录 | 宠医信源`);
  assert.equal(metadata.alternates?.canonical, siteUrl(path));
  assert.equal(metadata.robots?.index, true);
  const encodedMetadata = await generateProvinceMetadata({ params: Promise.resolve({ province: encodeURIComponent(province) }) });
  assert.equal(encodedMetadata.title, metadata.title);
  const entries = await sitemapUrlEntries('pages', '1.xml');
  assert.ok(entries.some(entry => entry.includes(`<loc>${siteUrl(path)}</loc>`)));
  const missing = await generateProvinceMetadata({ params: Promise.resolve({ province: '不存在的地区' }) });
  assert.equal(missing.robots?.index, false);
});

test('page metadata uses the same page identity across canonical, Open Graph and Twitter', () => {
  withEnvironment({ NEXT_PUBLIC_SITE_URL: 'https://example.test', NEXT_PUBLIC_BASE_PATH: '/preview' }, () => {
    const metadata = pageMetadata({
      title: 'Public record',
      description: 'Original sources for this public record.',
      path: '/submissions?category=merchant',
      indexable: true,
      type: 'article',
    });
    assert.equal(metadata.alternates?.canonical, 'https://example.test/preview/submissions/?category=merchant');
    assert.equal(metadata.openGraph?.url, metadata.alternates.canonical);
    assert.equal(metadata.openGraph?.title, metadata.title);
    assert.equal(metadata.openGraph?.description, metadata.description);
    assert.equal(metadata.openGraph?.type, 'article');
    assert.equal(metadata.twitter?.title, metadata.title);
    assert.equal(metadata.twitter?.description, metadata.description);
    assert.deepEqual(metadata.robots, { index: true, follow: true });
  });
});

test('non-indexable content metadata keeps canonical and social identity while blocking indexing', () => {
  withEnvironment({ NEXT_PUBLIC_SITE_URL: 'https://example.test', NEXT_PUBLIC_BASE_PATH: '' }, () => {
    const metadata = pageMetadata({
      title: 'Verified medical sources',
      description: 'Only verified public source-license data appears here.',
      path: '/medical-sources',
      indexable: false,
    });
    assert.deepEqual(metadata.robots, { index: false, follow: true });
    assert.equal(metadata.alternates?.canonical, 'https://example.test/medical-sources');
    assert.equal(metadata.openGraph?.url, metadata.alternates.canonical);
    assert.equal(metadata.openGraph?.type, 'website');
  });
});
