import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { POST } from '../../../src/app/api/articles/route.ts';
import { GET } from '../../../src/app/api/release/route.ts';
import { findPublishedArticle, listPublishedArticles } from '../../../src/lib/article-submissions.ts';
import { articleRepositoryPath, createArticleFiles, loadCatalog } from '../article-content.mjs';
import { changedArticles } from '../release-articles.mjs';

async function tempRoot(t) {
  const root = await mkdtemp(join(tmpdir(), 'cute-release-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test('the former write API is closed and historical SQLite articles still resolve', async t => {
  const root = await tempRoot(t);
  const path = join(root, 'articles.sqlite');
  const id = 'f'.repeat(32);
  const publishedAt = '2026-11-29T12:00:00.000Z';
  const article = {
    title: '历史投稿',
    summary: '来自投稿人的资料摘要。',
    author: '同事甲',
    sections: [{ heading: '观察内容', paragraphs: ['普通文本段落。'] }]
  };
  const db = new DatabaseSync(path);
  try {
    db.exec('CREATE TABLE published_articles (id TEXT PRIMARY KEY, published_at TEXT NOT NULL, content TEXT NOT NULL, request_key TEXT UNIQUE) STRICT');
    db.prepare('INSERT INTO published_articles (id, published_at, content) VALUES (?, ?, ?)')
      .run(id, publishedAt, JSON.stringify(article));
  } finally {
    db.close();
  }
  const previousStore = process.env.ARTICLE_STORE_PATH;
  process.env.ARTICLE_STORE_PATH = path;
  try {
    assert.equal(POST().status, 410);
    const stored = await findPublishedArticle(id);
    assert.deepEqual(stored, { ...article, id, category: 'merchant', publishedAt });
    const page = await listPublishedArticles(1, 100);
    assert.ok(page.articles.some(entry => entry.id === id));
    assert.equal(await findPublishedArticle('../invalid'), null);
  } finally {
    if (previousStore === undefined) delete process.env.ARTICLE_STORE_PATH;
    else process.env.ARTICLE_STORE_PATH = previousStore;
  }
});

test('the public release marker fails closed and serves only a full commit SHA', async t => {
  const root = await tempRoot(t);
  const cwd = process.cwd();
  process.chdir(root);
  try {
    assert.equal((await GET()).status, 503);
    const marker = join(root, '.release-commit');
    await writeFile(marker, 'short\n');
    assert.equal((await GET()).status, 503);
    const commit = '1'.repeat(40);
    await writeFile(marker, commit + '\n');
    const response = await GET();
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), { commit });
  } finally {
    process.chdir(cwd);
  }
});

test('server activation checks articles added or changed since the active release', async t => {
  const root = await tempRoot(t);
  const old = await tempRoot(t);
  const merchantId = 'pet_' + '1'.repeat(24);
  const articles = [
    { category: 'merchant', merchantId, id: 'a'.repeat(32) },
    { category: 'education', id: 'b'.repeat(32) },
    { category: 'consultation', id: 'c'.repeat(32) }
  ];
  for (const [index, article] of articles.entries()) {
    const path = articleRepositoryPath(article);
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), 'current');
    if (index < 2) {
      await mkdir(dirname(join(old, path)), { recursive: true });
      await writeFile(join(old, path), index === 0 ? 'current' : 'previous');
    }
  }
  assert.deepEqual(await changedArticles(articles, root, old), articles.slice(1));
  assert.deepEqual(await changedArticles(articles, root, ''), articles);
});

test('repository article readers expose education and consultation in their own category lists', async t => {
  const root = await tempRoot(t);
  const cwd = process.cwd();
  process.chdir(root);
  try {
    const categories = ['education', 'consultation'];
    const published = [];
    for (const category of categories) {
      const result = await createArticleFiles({
        draft: {
          category,
          title: '分类阅读测试',
          summary: '测试文章应当只出现在自己的类别列表。',
          author: '测试',
          sections: [{ heading: '发布内容', paragraphs: ['文章正文。'] }]
        },
        catalog: [],
        publishedAt: '2026-12-28T15:00:00.000Z'
      });
      for (const file of result.files) {
        const path = join(root, file.path);
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, file.bytes);
      }
      published.push(result.article);
    }

    for (const article of published) {
      assert.equal((await findPublishedArticle(article.id))?.category, article.category);
      const listing = await listPublishedArticles(1, 20, article.category);
      assert.deepEqual(listing.articles.map(item => item.id), [article.id]);
    }
    assert.equal((await listPublishedArticles(1, 20, 'merchant')).total, 0);
  } finally {
    process.chdir(cwd);
  }
});

test('the local CLI returns catalog-backed candidates and refuses submission without GH_TOKEN', async t => {
  const root = await tempRoot(t);
  const merchant = (await loadCatalog(process.cwd()))[0];
  const draft = {
    merchant: { name: merchant.name, id: merchant.id, region: { province: merchant.province } },
    title: '本地 CLI 集成测试',
    summary: '只测试本地机构匹配。',
    author: '测试',
    sections: [{ heading: '测试内容', paragraphs: ['不会提交到远程仓库。'] }]
  };
  const draftPath = join(root, 'draft.json');
  await writeFile(draftPath, JSON.stringify(draft));
  const cli = join(process.cwd(), 'scripts', 'site', 'publish-article.mjs');
  const match = spawnSync(process.execPath, [cli, 'match', '--draft', draftPath], { encoding: 'utf8' });
  assert.equal(match.status, 0, match.stderr);
  assert.equal(JSON.parse(match.stdout).merchant.id, merchant.id);

  const env = { ...process.env };
  delete env.GH_TOKEN;
  const submit = spawnSync(process.execPath, [cli, 'submit', '--draft', draftPath, '--confirm', merchant.id], {
    encoding: 'utf8',
    env
  });
  assert.equal(submit.status, 1);
  assert.deepEqual(JSON.parse(submit.stderr), {
    code: 'missing_token',
    message: '请在当前进程环境中设置 GH_TOKEN。'
  });
  assert.equal(submit.stdout, '');

  const educationDraft = {
    category: 'education',
    title: '安全的知识科普测试',
    summary: '检查科普草稿能否按类别完成本地校验。',
    author: '测试',
    sections: [{ heading: '核对内容', paragraphs: ['发布工具不需要对科普文章匹配机构。'] }]
  };
  await writeFile(draftPath, JSON.stringify(educationDraft));
  const educationMatch = spawnSync(process.execPath, [cli, 'match', '--draft', draftPath], { encoding: 'utf8' });
  assert.equal(educationMatch.status, 0, educationMatch.stderr);
  assert.deepEqual(JSON.parse(educationMatch.stdout), {
    status: 'ready',
    category: 'education',
    message: '该类别不需要机构匹配，可以进入 submit。'
  });
  const educationSubmit = spawnSync(process.execPath, [cli, 'submit', '--draft', draftPath], {
    encoding: 'utf8',
    env
  });
  assert.equal(educationSubmit.status, 1);
  assert.deepEqual(JSON.parse(educationSubmit.stderr), {
    code: 'missing_token',
    message: '请在当前进程环境中设置 GH_TOKEN。'
  });

  await writeFile(draftPath, JSON.stringify({ ...educationDraft, category: 'unknown' }));
  const unknownCategory = spawnSync(process.execPath, [cli, 'match', '--draft', draftPath], { encoding: 'utf8' });
  assert.equal(unknownCategory.status, 1);
  assert.equal(JSON.parse(unknownCategory.stderr).code, 'invalid_draft');
});
