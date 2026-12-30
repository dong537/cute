import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSiteOrigin,
  knowledgeArticleSchema,
  robotsMetadata,
  serializeStructuredData,
  siteMetadataBase,
  siteUrl,
  submissionArticleSchema,
} from '../src/lib/seo';
import sitemap from '../src/app/sitemap';
import {
  findKnowledgeArticle,
  knowledgeArticleDescription,
  knowledgeArticlePath,
  knowledgeArticleReferences,
  knowledgeArticles,
} from '../src/records/knowledge';
import { articles } from '../src/records/editorial';
import { generateMetadata as generateKnowledgeMetadata, generateStaticParams as knowledgeStaticParams } from '../src/app/learn/[id]/page';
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

test('page robots metadata makes exclusion explicit and still follows links', () => {
  assert.deepEqual(robotsMetadata(true), { index: true, follow: true });
  assert.deepEqual(robotsMetadata(false), { index: false, follow: true });
});

test('structured data escapes script-breaking characters and remains valid JSON', () => {
  const serialized = serializeStructuredData({ title: '</script>&\u2028safe' });
  assert.equal(serialized.includes('</script>'), false);
  assert.deepEqual(JSON.parse(serialized), { title: '</script>&\u2028safe' });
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
  const entries = await sitemap();
  const urls = new Set(entries.map(entry => entry.url));
  assert.ok(urls.has(siteUrl('/learn')));
  for (const article of knowledgeArticles) {
    assert.ok(urls.has(siteUrl(knowledgeArticlePath(article.id))));
  }
});
