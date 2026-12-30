import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSiteOrigin,
  robotsMetadata,
  serializeStructuredData,
  siteMetadataBase,
  siteUrl,
  submissionArticleSchema,
} from '../src/lib/seo';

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
    assert.equal(siteUrl('/regions'), 'https://example.test/preview/regions');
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
