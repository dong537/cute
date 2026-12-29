import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { POST } from '../../../src/app/api/articles/route.ts';
import { findPublishedArticle, listPublishedArticles } from '../../../src/lib/article-submissions.ts';

const root = mkdtempSync(join(tmpdir(), 'cute-article-upload-'));
process.env.ARTICLE_STORE_PATH = join(root, 'articles.sqlite');
const keys = ['a'.repeat(48), 'b'.repeat(48), 'c'.repeat(48)];
for (const [index, key] of keys.entries()) {
  process.env[`ARTICLE_UPLOAD_KEY_${index + 1}_SHA256`] = createHash('sha256').update(key).digest('hex');
}
after(() => rmSync(root, { recursive: true, force: true }));

const article = {
  title: '宠物照护观察',
  summary: '来自投稿人的资料摘要。',
  author: '同事甲',
  sections: [{ heading: '观察内容', paragraphs: ['普通文本段落。', '第二段内容。'] }],
};

function request(body, key = keys[0], headers = {}, options = {}) {
  return new Request('http://localhost/api/articles', {
    method: 'POST',
    headers: {
      ...(key ? { authorization: `Bearer ${key}` } : {}),
      'content-type': 'application/json',
      ...headers,
    },
    body: JSON.stringify(body),
    ...options,
  });
}

test('each of the three credentials can publish and the articles can be read anonymously', async () => {
  const responses = await Promise.all(keys.map(key => POST(request(article, key))));
  const seen = new Set();
  for (const response of responses) {
    assert.equal(response.status, 201);
    const result = await response.json();
    seen.add(result.id);
    assert.equal(result.url, `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/submissions/${result.id}`);
    const stored = findPublishedArticle(result.id);
    assert.equal(stored?.title, article.title);
    assert.deepEqual(stored?.sections, article.sections);
  }
  assert.equal(seen.size, 3);
  assert.equal(listPublishedArticles(1, 2).total, 3);
  assert.equal(listPublishedArticles(2, 2).articles.length, 1);
  assert.equal(findPublishedArticle('../invalid'), null);
});

test('rejects invalid credentials, payloads and transport', async () => {
  assert.equal((await POST(request(article, null))).status, 401);
  assert.equal((await POST(request(article, 'z'.repeat(48)))).status, 401);
  assert.equal((await POST(request({ ...article, sections: [] }))).status, 400);
  assert.equal((await POST(request({ ...article, html: '<script>bad</script>' }))).status, 400);
  assert.equal((await POST(request(article, keys[0], { 'content-type': 'text/plain' }))).status, 415);

  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    assert.equal((await POST(request(article))).status, 403);
    assert.equal((await POST(request(article, null, { 'x-forwarded-proto': 'https' }))).status, 401);
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  }
});

test('enforces a byte limit even for streamed requests without Content-Length', async () => {
  const utf8Chunk = new TextEncoder().encode('医'.repeat(18_000));
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(utf8Chunk);
      controller.enqueue(utf8Chunk);
      controller.close();
    },
  });
  assert.equal((await POST(request(article, keys[0], { 'content-length': '100001' }))).status, 413);
  assert.equal((await POST(request(null, keys[0], {}, { body, duplex: 'half' }))).status, 413);
});

test('retries reuse the published URL and a changed article needs a new request key', async () => {
  const headers = { 'idempotency-key': 'article-1' };
  const responses = await Promise.all([POST(request(article, keys[0], headers)), POST(request(article, keys[0], headers))]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 201]);
  const [first, second] = await Promise.all(responses.map(response => response.json()));
  assert.deepEqual(first, second);
  assert.equal((await POST(request({ ...article, title: '新题目' }, keys[0], headers))).status, 409);
  assert.equal((await POST(request(article, keys[1], headers))).status, 201);
});

test('limits each credential separately and supports revoking one credential', async () => {
  for (let index = 0; index < 19; index++) {
    assert.equal((await POST(request({ ...article, title: `限速测试${index}` }, keys[2]))).status, 201);
  }
  const limited = await POST(request(article, keys[2]));
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get('retry-after')) > 0);
  delete process.env.ARTICLE_UPLOAD_KEY_3_SHA256;
  assert.equal((await POST(request(article, keys[2]))).status, 401);
  assert.equal((await POST(request(article, keys[1]))).status, 201);
});
