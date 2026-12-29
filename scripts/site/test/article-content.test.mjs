import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import { createArticleFiles, loadCatalog, matchMerchant, parseCatalog, validateArticleRepository } from '../article-content.mjs';

const merchant = {
  id: 'pet_' + '1'.repeat(24),
  name: 'ABC 宠物医院',
  province: '北京市',
  city: '北京市',
  district: '朝阳区',
  address: '示例路 1 号'
};
const secondMerchant = { ...merchant, id: 'pet_' + '2'.repeat(24), district: '海淀区', address: '示例路 2 号' };
const timestamp = '2026-12-28T15:00:00.000Z';

function draft(overrides = {}) {
  return {
    merchant: { name: 'ＡＢＣ 宠物医院', region: { city: '北京', district: '朝阳' } },
    title: '  就诊前的资料核对  ',
    summary: '给读者看的文章摘要。',
    author: '公开署名',
    sections: [{ heading: '准备资料', paragraphs: ['段落第一行。\n第二行。'] }],
    ...overrides
  };
}

function categorizedDraft(category, overrides = {}) {
  return {
    category,
    title: '按类别发布的文章',
    summary: '用于测试分类路径的文章摘要。',
    author: '测试作者',
    sections: [{ heading: '正文', paragraphs: ['用于验证目录分流的正文内容。'] }],
    ...overrides
  };
}

function prepareArticle(overrides = {}, baseDir) {
  return createArticleFiles({ draft: draft(overrides), catalog: [merchant, secondMerchant], baseDir, publishedAt: timestamp });
}

function catalogFiles(catalog) {
  const compressed = gzipSync(JSON.stringify(catalog));
  const manifest = {
    schemaVersion: 1,
    kind: 'pet',
    counts: { merchants: catalog.length },
    files: { 'catalog.json.gz': { bytes: compressed.length, sha256: createHash('sha256').update(compressed).digest('hex') } }
  };
  return { manifest, compressed };
}

async function write(root, path, bytes) {
  const target = join(root, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

async function fixture(t, catalog = [merchant, secondMerchant]) {
  const root = await mkdtemp(join(tmpdir(), 'cute-article-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { manifest, compressed } = catalogFiles(catalog);
  await write(root, 'data/published/manifest.json', JSON.stringify(manifest));
  await write(root, 'data/published/catalog.json.gz', compressed);
  for (const row of catalog) {
    await write(root, 'data/published/merchants/' + row.id.slice(-2) + '.json.gz', gzipSync(JSON.stringify({
      [row.id]: { ...row, addresses: row.address ? [row.address] : [] }
    })));
  }
  return root;
}

function image(format = 'png') {
  return sharp({ create: { width: 4, height: 6, channels: 3, background: '#7fa55a' } }).toFormat(format).toBuffer();
}

async function saveArticle(root, release) {
  for (const { path, bytes } of release.files) await write(root, path, bytes);
}

test('matches normalized exact name and declared region, and exposes homonyms for disambiguation', () => {
  const catalog = [merchant, secondMerchant, { ...merchant, id: 'pet_' + '3'.repeat(24), name: merchant.name + '旗舰店' }];
  const selector = { name: '  ＡＢＣ　宠物医院  ', region: { province: '北京' } };
  assert.deepEqual(matchMerchant(catalog, selector), { status: 'ambiguous', candidates: [merchant, secondMerchant] });
  assert.deepEqual(matchMerchant(catalog, { ...selector, address: merchant.address }), { status: 'matched', merchant });
  assert.deepEqual(matchMerchant(catalog, { ...selector, id: secondMerchant.id }), { status: 'matched', merchant: secondMerchant });
  assert.deepEqual(matchMerchant(catalog, { ...selector, id: secondMerchant.id, region: { district: '朝阳区' } }), { status: 'not_found', candidates: [] });
  assert.throws(() => matchMerchant(catalog, { name: merchant.name, region: {} }), /requires a province/);
  assert.throws(() => matchMerchant(catalog, { name: merchant.name, region: { district: '　' } }), /plain-text/);
  assert.deepEqual(matchMerchant(catalog, { ...selector, region: { district: '朝阳县' } }), { status: 'not_found', candidates: [] });
});

test('catalog accepts the correct manifest and rejects mismatched bytes, counts and duplicate merchants', async t => {
  const root = await fixture(t);
  assert.deepEqual(await loadCatalog(root), [merchant, secondMerchant]);
  const { manifest, compressed } = catalogFiles([merchant]);
  assert.deepEqual(parseCatalog(Buffer.from(JSON.stringify(manifest)), compressed), [merchant]);
  for (const changed of [{ ...manifest, counts: { merchants: 2 } }, { ...manifest, files: { 'catalog.json.gz': { bytes: 42 } } }]) {
    assert.throws(() => parseCatalog(Buffer.from(JSON.stringify(changed)), compressed), /does not agree/);
  }
  const duplicate = catalogFiles([merchant, merchant]);
  assert.throws(() => parseCatalog(Buffer.from(JSON.stringify(duplicate.manifest)), duplicate.compressed), /duplicate merchant/);
});

test('automatically binds a unique directory match and rejects a mismatched optional merchant ID', async () => {
  const first = await prepareArticle();
  const second = await prepareArticle({ title: '就诊前的资料核对', summary: '另一版摘要' });
  assert.match(first.article.id, /^[a-f0-9]{32}$/);
  assert.equal(first.article.id, second.article.id);
  assert.equal(first.article.title, '就诊前的资料核对');
  assert.equal(first.article.category, 'merchant');
  assert.equal(first.article.merchantId, merchant.id);
  assert.equal(first.article.publishedAt, timestamp);
  assert.equal(first.files[0].path, 'data/articles/' + merchant.id + '/' + first.article.id + '.json');
  assert.deepEqual(JSON.parse(first.files[0].bytes), first.article);
  await assert.rejects(createArticleFiles({ draft: draft(), catalog: [merchant], confirmedMerchantId: secondMerchant.id }), /Confirmed merchant ID/);
  await assert.rejects(prepareArticle({ author: '' }), /author/);
  await assert.rejects(prepareArticle({ sections: [{ heading: '小节', paragraphs: ['内容'], url: 'https://example.com' }] }), /unexpected field/);
  await assert.rejects(prepareArticle({ sections: [{ heading: '小节', paragraphs: Array(9).fill('中'.repeat(5000)) }] }), /combined 40,000/);
  const secretShape = 'ghp_' + 'a'.repeat(36);
  await assert.rejects(prepareArticle({ summary: 'Credential: ' + secretShape }), error => {
    assert.match(error.message, /summary/);
    assert.ok(!error.message.includes(secretShape));
    return true;
  });
});

test('routes education and consultation articles to category directories without merchant matching', async t => {
  const root = await fixture(t);
  const imageBytes = await image();
  await write(root, 'cover.png', imageBytes);
  const releases = [];

  for (const category of ['education', 'consultation']) {
    const release = await createArticleFiles({
      draft: categorizedDraft(category, { images: [{ file: 'cover.png', alt: category + ' 配图' }] }),
      catalog: [],
      baseDir: root,
      publishedAt: timestamp
    });
    releases.push(release);
    assert.equal(release.article.category, category);
    assert.equal(Object.hasOwn(release.article, 'merchantId'), false);
    assert.equal(release.files[0].path, `data/articles/${category}/${release.article.id}.json`);
    assert.equal(release.files[1].path, `public/article-media/${category}/${release.article.id}/01.png`);
    assert.equal(JSON.parse(release.files[0].bytes).category, category);
    await saveArticle(root, release);
  }

  assert.notEqual(releases[0].article.id, releases[1].article.id);
  const articles = await validateArticleRepository(root);
  assert.equal(articles.length, 2);
  for (const release of releases) {
    assert.ok(articles.some(article => article.id === release.article.id && article.category === release.article.category));
  }
});

test('requires merchant selectors only for merchant articles and rejects category/path mismatches', async t => {
  const root = await fixture(t);
  const release = await createArticleFiles({
    draft: categorizedDraft('education'),
    catalog: [],
    baseDir: root,
    publishedAt: timestamp
  });
  await assert.rejects(createArticleFiles({
    draft: categorizedDraft('education', { merchant: draft().merchant }),
    catalog: [merchant],
    confirmedMerchantId: merchant.id,
    baseDir: root,
    publishedAt: timestamp
  }), /Non-merchant articles must not contain a merchant selector/);
  await assert.rejects(createArticleFiles({
    draft: categorizedDraft('unsupported'),
    catalog: [],
    baseDir: root,
    publishedAt: timestamp
  }), /Article category must be merchant, education or consultation/);

  await write(root, `data/articles/consultation/${release.article.id}.json`, release.files[0].bytes);
  await assert.rejects(validateArticleRepository(root), /category does not agree with its repository path/);
});

test('reads legacy merchant article JSON without a category field', async t => {
  const root = await fixture(t);
  const release = await prepareArticle();
  const legacyArticle = { ...release.article };
  delete legacyArticle.category;
  await write(root, release.files[0].path, JSON.stringify(legacyArticle));

  const articles = await validateArticleRepository(root);
  assert.equal(articles.length, 1);
  assert.equal(articles[0].id, release.article.id);
  assert.equal(articles[0].category, 'merchant');
  assert.equal(articles[0].merchantId, merchant.id);
});

test('maps PNG, JPEG and WebP to validated canonical image references regardless of draft file extension', async t => {
  const root = await fixture(t);
  const files = ['photo.bin', 'folder/配图.jpeg', 'third.webp'];
  const formats = ['png', 'jpeg', 'webp'];
  for (const [index, path] of files.entries()) await write(root, path, await image(formats[index]));
  const release = await prepareArticle({ images: files.map(file => ({ file, alt: '配图说明' })) }, root);
  assert.deepEqual(release.article.images.map(item => item.name), ['01.png', '02.jpg', '03.webp']);
  assert.ok(release.article.images.every(item => /^[a-f0-9]{64}$/.test(item.sha256)));
  await saveArticle(root, release);
  assert.deepEqual(await validateArticleRepository(root), [release.article]);
});

test('rejects unsafe paths, symlinked parents, invalid bytes and duplicate images', async t => {
  const root = await fixture(t);
  const input = file => prepareArticle({ images: [{ file, alt: '配图' }] }, root);
  for (const path of ['../test.png', 'nested/../test.png', 'C:\\test.png', '\\\\server\\file.png', '/test.png', 'file.png:private', 'con.png', 'parent. /file.png', 'test.png ']) {
    await assert.rejects(input(path), /Unsafe draft image path/);
  }
  await write(root, 'actual/source.png', await image());
  await symlink(join(root, 'actual'), join(root, 'alias'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(input('alias/source.png'), /regular directory/);
  const realDraftRoot = join(root, 'real-drafts', 'draft');
  await mkdir(realDraftRoot, { recursive: true });
  await writeFile(join(realDraftRoot, 'source.png'), await image());
  await symlink(join(root, 'real-drafts'), join(root, 'draft-alias'), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(
    createArticleFiles({
      draft: draft({ images: [{ file: 'source.png', alt: '配图' }] }),
      catalog: [merchant, secondMerchant],
      confirmedMerchantId: merchant.id,
      baseDir: join(root, 'draft-alias', 'draft'),
      publishedAt: timestamp
    }),
    /regular directory/
  );
  await write(root, 'signature-only.png', Buffer.from('89504e470d0a1a0a', 'hex'));
  await assert.rejects(input('signature-only.png'), /could not be decoded/);
  await write(root, 'fake.png', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  await assert.rejects(input('fake.png'), /Use PNG, JPEG or WebP/);
  await write(root, 'too-wide.png', await sharp({ create: { width: 8193, height: 1, channels: 3, background: 'white' } }).png().toBuffer());
  await assert.rejects(input('too-wide.png'), /could not be decoded/);
  await write(root, 'oversized.png', Buffer.alloc(8 * 1024 * 1024 + 1));
  await assert.rejects(input('oversized.png'), /exceeds the allowed size/);
  await assert.rejects(prepareArticle({ images: [{ file: 'actual/source.png', alt: '甲' }, { file: 'actual/source.png', alt: '乙' }] }, root), /Duplicate article image/);
});

test('rejects missing and extra media, a changed image and an unsafe repository directory', async t => {
  const root = await fixture(t);
  assert.deepEqual(await validateArticleRepository(root), []);
  await write(root, 'photo.png', await image());
  const release = await prepareArticle({ images: [{ file: 'photo.png', alt: '配图说明' }] }, root);
  const [article, media] = release.files;
  await write(root, article.path, article.bytes);
  await assert.rejects(validateArticleRepository(root), /Missing article media/);
  await write(root, media.path, await image('jpeg'));
  await assert.rejects(validateArticleRepository(root), /stored hash or format/);
  await write(root, media.path, media.bytes);
  const extra = media.path.replace('01.png', '02.png');
  await write(root, extra, media.bytes);
  await assert.rejects(validateArticleRepository(root), /Orphan article media/);
  await rm(join(root, extra));
  await symlink(join(root, dirname(media.path)), join(root, 'public/article-media', secondMerchant.id), process.platform === 'win32' ? 'junction' : 'dir');
  await assert.rejects(validateArticleRepository(root), /Unexpected article path/);
});

test('rejects duplicate IDs, unknown merchants, missing merchant details and noncanonical identity', async t => {
  const root = await fixture(t, [secondMerchant]);
  const release = await prepareArticle();
  const [{ path, bytes }] = release.files;
  await write(root, path, bytes);
  await assert.rejects(validateArticleRepository(root), /unknown merchant/);
  const { manifest, compressed } = catalogFiles([merchant, secondMerchant]);
  await write(root, 'data/published/manifest.json', JSON.stringify(manifest));
  await write(root, 'data/published/catalog.json.gz', compressed);
  await write(root, 'data/published/merchants/11.json.gz', gzipSync('{}'));
  await assert.rejects(validateArticleRepository(root), /missing or inconsistent merchant detail/);
  await write(root, 'data/published/merchants/11.json.gz', gzipSync(JSON.stringify({
    [merchant.id]: { ...merchant, district: '西城区', addresses: [merchant.address] }
  })));
  await assert.rejects(validateArticleRepository(root), /missing or inconsistent merchant detail/);
  await write(root, 'data/published/merchants/11.json.gz', gzipSync(JSON.stringify({
    [merchant.id]: { ...merchant, addresses: [merchant.address] }
  })));
  await write(root, path.replace(merchant.id, secondMerchant.id), bytes);
  await assert.rejects(validateArticleRepository(root), /Duplicate published article ID/);
  await rm(join(root, 'data', 'articles', secondMerchant.id), { recursive: true });
  await write(root, path, JSON.stringify({ ...release.article, title: '被替换的标题' }));
  await assert.rejects(validateArticleRepository(root), /identity does not agree/);
  await write(root, path, JSON.stringify({ ...release.article, extra: true }));
  await assert.rejects(validateArticleRepository(root), /unexpected field/);
});
