import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import sharp from 'sharp';
import {
  checkArticlePublication,
  PublicationError,
  publishArticle,
  verifyServedPublication
} from '../github-article-publisher.mjs';

const apiOrigin = 'https://api.github.com';
const repoPath = '/repos/dong537/cute';
const gitPath = repoPath + '/git';
const originalCommit = 'a'.repeat(40);
const baseTree = 'b'.repeat(40);
const publishedCommit = 'c'.repeat(40);
const downstreamCommit = 'd'.repeat(40);
const merchant = {
  id: 'pet_' + '1'.repeat(24),
  name: '北京示例宠物医院',
  province: '北京市',
  city: '北京市',
  district: '朝阳区',
  address: '示例路 1 号'
};
const secondMerchant = {
  ...merchant,
  id: 'pet_' + '2'.repeat(24),
  district: '海淀区',
  address: '示例路 2 号'
};
const draft = {
  merchant: { name: merchant.name, region: { district: merchant.district } },
  title: '就诊前的资料核对',
  summary: '供读者阅读的文章摘要。',
  author: '公开署名',
  sections: [{ heading: '准备资料', paragraphs: ['核对营业时间和服务范围。'] }]
};
const opaqueToken = 'github_pat_TestCredentialOpaque_012345678901234567890123456789';

function sha(bytes) {
  return createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
}

function response(body, status = 200, type = 'application/json') {
  const serialized = Buffer.isBuffer(body) ? body : typeof body === 'string' ? body : JSON.stringify(body);
  return new Response(serialized, {
    status,
    headers: { 'Content-Type': type }
  });
}

function blobEntry(path, bytes) {
  return { path, mode: '100644', type: 'blob', sha: sha(bytes), bytes };
}

function catalogFixture() {
  const catalog = [merchant, secondMerchant];
  const catalogBytes = gzipSync(JSON.stringify(catalog));
  const manifestBytes = Buffer.from(JSON.stringify({
    schemaVersion: 1,
    kind: 'pet',
    counts: { merchants: catalog.length },
    files: { 'catalog.json.gz': { bytes: catalogBytes.length, sha256: createHash('sha256').update(catalogBytes).digest('hex') } }
  }));
  const detailBytes = gzipSync(JSON.stringify({ [merchant.id]: { ...merchant, addresses: [merchant.address] } }));
  const secondDetailBytes = gzipSync(JSON.stringify({ [secondMerchant.id]: { ...secondMerchant, addresses: [secondMerchant.address] } }));
  return [
    blobEntry('data/published/catalog.json.gz', catalogBytes),
    blobEntry('data/published/manifest.json', manifestBytes),
    blobEntry('data/published/merchants/' + merchant.id.slice(-2) + '.json.gz', detailBytes),
    blobEntry('data/published/merchants/' + secondMerchant.id.slice(-2) + '.json.gz', secondDetailBytes)
  ];
}

function fakeGitHub(options = {}) {
  const calls = [];
  const entries = new Map(catalogFixture().map(entry => [entry.path, entry]));
  for (const entry of options.extraEntries ?? []) entries.set(entry.path, entry);
  const objects = new Map([...entries.values()].map(entry => [entry.sha, entry.bytes]));
  let head = options.head ?? originalCommit;
  let writeCount = 0;
  const fetchImpl = async (url, init = {}) => {
    const parsed = new URL(url);
    calls.push({ url: parsed.href, method: init.method ?? 'GET', headers: init.headers ?? {}, body: init.body });
    if (parsed.origin !== apiOrigin) throw new Error('Unexpected GitHub API origin');
    if (options.networkFailure?.(parsed.pathname, init.method ?? 'GET', calls)) {
      throw new Error('opaque transport detail');
    }
    if (options.authenticationFailure && parsed.pathname === '/user') {
      return response({ message: 'private authentication detail' }, 401);
    }
    if (options.rateLimit && parsed.pathname === '/user') {
      const limited = response({ message: 'opaque private detail' }, 403, 'application/json');
      limited.headers.set('X-RateLimit-Remaining', '0');
      return limited;
    }
    const method = init.method ?? 'GET';
    const path = parsed.pathname;
    if (path === '/user') return response({ login: 'ArticlePublisher7' });
    if (path === repoPath) return response({ full_name: 'dong537/cute', permissions: { push: options.push !== false } });
    if (path === gitPath + '/ref/heads/main') {
      if (options.refMissing) return response({ message: 'opaque' }, 404);
      return response({ ref: 'refs/heads/main', object: { type: 'commit', sha: head } });
    }
    if (path === gitPath + '/commits/' + originalCommit) {
      return response({ sha: originalCommit, tree: { sha: baseTree } });
    }
    if (path === gitPath + '/trees/' + baseTree) {
      const tree = [...entries.values()].map(({ path: entryPath, mode, type, sha: entrySha }) => ({
        path: entryPath, mode, type, sha: entrySha
      }));
      return response({ sha: baseTree, truncated: options.truncated ?? false, tree });
    }
    if (path === gitPath + '/blobs' && method === 'POST') {
      const payload = JSON.parse(init.body);
      assert.equal(payload.encoding, 'base64');
      const bytes = Buffer.from(payload.content, 'base64');
      writeCount++;
      if (options.rejectBlob) return response({ message: 'private GitHub detail' }, 403);
      if (writeCount === 1 && options.capabilityReject) return response({ message: 'private detail' }, 403);
      if (writeCount > 1 && options.rejectAfterFirst) return response({ message: 'opaque' }, 403);
      const objectId = sha(bytes);
      objects.set(objectId, bytes);
      return response({ sha: objectId });
    }
    if (path.startsWith(gitPath + '/blobs/')) {
      if (method === 'POST') {
        const payload = JSON.parse(init.body);
        assert.equal(payload.encoding, 'base64');
        const bytes = Buffer.from(payload.content, 'base64');
        writeCount++;
        if (options.rejectBlob) return response({ message: 'private GitHub detail' }, 403);
        if (writeCount === 1 && options.capabilityReject) return response({ message: 'private detail' }, 403);
        if (writeCount > 1 && options.rejectAfterFirst) return response({ message: 'opaque' }, 403);
        const objectId = sha(bytes);
        objects.set(objectId, bytes);
        return response({ sha: objectId });
      }
      const objectId = path.slice((gitPath + '/blobs/').length);
      const bytes = objects.get(objectId);
      if (!bytes) return response({ message: 'opaque' }, 404);
      return response({ sha: objectId, encoding: 'base64', size: bytes.length, content: bytes.toString('base64') });
    }
    if (path === gitPath + '/trees' && method === 'POST') return response({ sha: 'e'.repeat(40) });
    if (path === gitPath + '/commits' && method === 'POST') return response({ sha: publishedCommit });
    if (path === gitPath + '/refs/heads/main' && method === 'PATCH') {
      assert.equal(JSON.parse(init.body).force, false);
      if (options.ambiguousPatch) {
        if (options.ambiguousUnresolved) {
          options.networkFailure = requestPath => requestPath === gitPath + '/ref/heads/main';
        } else {
          head = publishedCommit;
        }
        throw new Error('opaque lost response');
      }
      if (options.racePatch) {
        head = downstreamCommit;
        return response({ message: 'non-fast-forward' }, 422);
      }
      if (options.patchReject) return response({ message: 'private detail' }, 403);
      head = publishedCommit;
      return response({ ref: 'refs/heads/main', object: { type: 'commit', sha: head } });
    }
    if (path === repoPath + '/compare/' + publishedCommit + '...' + head) {
      return response({ status: 'ahead', merge_base_commit: { sha: publishedCommit } });
    }
    return response({ message: 'unexpected route' }, 404);
  };
  return { fetchImpl, calls, entries, get head() { return head; } };
}

async function publish(fetchImpl) {
  return publishArticle({ draft, confirmedMerchantId: merchant.id, baseDir: process.cwd(), fetchImpl });
}

function categorizedDraft(category, overrides = {}) {
  return {
    category,
    title: '分类发布的文章',
    summary: '用于验证 GitHub 分类提交路径。',
    author: '测试作者',
    sections: [{ heading: '正文', paragraphs: ['验证分类目录和文章列表入口。'] }],
    ...overrides
  };
}

function committedPaths(fake) {
  const treeCall = fake.calls.find(call => call.method === 'POST' && call.url === apiOrigin + gitPath + '/trees');
  assert.ok(treeCall, 'publisher creates one Git tree');
  return JSON.parse(treeCall.body).tree.map(entry => entry.path);
}

async function withToken(value, callback) {
  const previous = process.env.GH_TOKEN;
  if (value === undefined) delete process.env.GH_TOKEN;
  else process.env.GH_TOKEN = value;
  try {
    return await callback();
  } finally {
    if (previous === undefined) delete process.env.GH_TOKEN;
    else process.env.GH_TOKEN = previous;
  }
}

test('publishes one deterministic article with a non-force single-ref update', async () => {
  const fake = fakeGitHub();
  const receipt = await withToken(opaqueToken, () => publish(fake.fetchImpl));
  assert.equal(receipt.login, 'ArticlePublisher7');
  assert.equal(receipt.commit, publishedCommit);
  assert.match(receipt.article.id, /^[a-f0-9]{32}$/);
  assert.equal(receipt.article.category, 'merchant');
  assert.equal(receipt.article.merchantId, merchant.id);
  assert.deepEqual(receipt.article.images, []);
  assert.equal(fake.head, publishedCommit);
  const methods = fake.calls.map(call => call.method);
  assert.deepEqual(methods.filter(method => method === 'PATCH'), ['PATCH']);
  assert.equal(methods.filter(method => method === 'POST').length, 3);
  assert.equal(fake.calls.at(-1).url, apiOrigin + gitPath + '/refs/heads/main');
  for (const call of fake.calls) {
    assert.equal(new URL(call.url).origin, apiOrigin);
    assert.equal(call.headers.Authorization, 'Bearer ' + opaqueToken);
  }
});

test('validates token format before network access and leaves no-token operation untouched', async () => {
  const fake = fakeGitHub();
  const missing = await withToken(undefined, () => assert.rejects(publish(fake.fetchImpl), error => error.code === 'missing_token'));
  assert.equal(missing, undefined);
  await withToken('github_pat_bad token', () => assert.rejects(publish(fake.fetchImpl), error => error.code === 'invalid_token'));
  assert.equal(fake.calls.length, 0);
});

test('reports auth, push permission, rate limit and network failures without exposing credentials or response bodies', async () => {
  const unauthorized = fakeGitHub({ authenticationFailure: true });
  await withToken(opaqueToken, () => assert.rejects(publish(unauthorized.fetchImpl), error => {
    assert.equal(error.code, 'github_authentication');
    assert.equal(error.message.includes(opaqueToken), false);
    assert.equal(error.message.includes('private authentication detail'), false);
    return true;
  }));

  const noPush = fakeGitHub({ push: false });
  await withToken(opaqueToken, () => assert.rejects(publish(noPush.fetchImpl), error => {
    assert.equal(error.code, 'github_contents_write');
    assert.equal(error.message.includes(opaqueToken), false);
    return true;
  }));
  assert.equal(noPush.calls.some(call => call.method === 'POST' || call.method === 'PATCH'), false);

  const limited = fakeGitHub({ rateLimit: true });
  await withToken(opaqueToken, () => assert.rejects(publish(limited.fetchImpl), error => error.code === 'github_rate_limit'));
  assert.equal(limited.calls.length, 1);

  const failed = fakeGitHub({ networkFailure: path => path === '/user' });
  await withToken(opaqueToken, () => assert.rejects(publish(failed.fetchImpl), error => {
    assert.equal(error.code, 'github_network');
    assert.equal(error.message.includes(opaqueToken), false);
    assert.equal(error.message.includes('opaque transport detail'), false);
    return true;
  }));
});

test('adds validated article image bytes to the same atomic tree and receipt', async t => {
  const baseDir = await mkdtemp(join(tmpdir(), 'cute-publisher-image-'));
  t.after(() => rm(baseDir, { recursive: true, force: true }));
  const imageBytes = await sharp({
    create: { width: 8, height: 8, channels: 3, background: '#739bc2' }
  }).png().toBuffer();
  await writeFile(join(baseDir, 'cover.png'), imageBytes);
  const fake = fakeGitHub();
  const receipt = await withToken(opaqueToken, () => publishArticle({
    draft: { ...draft, title: '配图随文章提交', images: [{ file: 'cover.png', alt: '门诊资料清单' }] },
    confirmedMerchantId: merchant.id,
    baseDir,
    fetchImpl: fake.fetchImpl
  }));
  assert.deepEqual(receipt.article.images, [{
    name: '01.png',
    alt: '门诊资料清单',
    sha256: createHash('sha256').update(imageBytes).digest('hex')
  }]);
  assert.equal(fake.calls.filter(call => call.method === 'PATCH').length, 1);
  assert.equal(fake.calls.filter(call => call.method === 'POST').length, 4);
});

test('commits education and consultation articles with media under category paths without merchant lookup', async t => {
  const baseDir = await mkdtemp(join(tmpdir(), 'cute-publisher-category-'));
  t.after(() => rm(baseDir, { recursive: true, force: true }));
  const imageBytes = await sharp({
    create: { width: 8, height: 8, channels: 3, background: '#739bc2' }
  }).png().toBuffer();
  await writeFile(join(baseDir, 'cover.png'), imageBytes);

  for (const category of ['education', 'consultation']) {
    const fake = fakeGitHub();
    const receipt = await withToken(opaqueToken, () => publishArticle({
      draft: categorizedDraft(category, { images: [{ file: 'cover.png', alt: category + ' 配图' }] }),
      baseDir,
      fetchImpl: fake.fetchImpl
    }));
    assert.equal(receipt.article.category, category);
    assert.equal(Object.hasOwn(receipt.article, 'merchantId'), false);
    assert.deepEqual(committedPaths(fake), [
      `data/articles/${category}/${receipt.article.id}.json`,
      `public/article-media/${category}/${receipt.article.id}/01.png`
    ]);
    assert.equal(fake.calls.some(call => call.method === 'GET' && call.url.startsWith(apiOrigin + gitPath + '/blobs/')), false);
    assert.equal(fake.calls.filter(call => call.method === 'PATCH').length, 1);
  }
});

test('rejects an article with a merchant selector in a non-merchant category before creating blobs', async () => {
  const fake = fakeGitHub();
  await withToken(opaqueToken, () => assert.rejects(publishArticle({
    draft: categorizedDraft('education', { merchant: draft.merchant }),
    baseDir: process.cwd(),
    fetchImpl: fake.fetchImpl
  }), error => error.code === 'invalid_draft'));
  assert.equal(fake.calls.some(call => call.method === 'POST' || call.method === 'PATCH'), false);
});

test('uses only the complete current main catalog, merchant detail and collision-free paths before writes', async () => {
  const truncated = fakeGitHub({ truncated: true });
  await withToken(opaqueToken, () => assert.rejects(publish(truncated.fetchImpl), error => error.code === 'tree_truncated'));
  assert.equal(truncated.calls.some(call => call.method === 'POST' || call.method === 'PATCH'), false);

  const wrongDetail = blobEntry('data/published/merchants/' + merchant.id.slice(-2) + '.json.gz', gzipSync('{}'));
  const mismatch = fakeGitHub({ extraEntries: [wrongDetail] });
  await withToken(opaqueToken, () => assert.rejects(publish(mismatch.fetchImpl), error => error.code === 'invalid_catalog'));
  assert.equal(mismatch.calls.some(call => call.method === 'POST' || call.method === 'PATCH'), false);

  const valid = await withToken(opaqueToken, () => publishArticle({
    draft: { ...draft, title: '路径冲突文章' },
    confirmedMerchantId: merchant.id,
    baseDir: process.cwd(),
    fetchImpl: fakeGitHub().fetchImpl
  }));
  const conflictFile = Buffer.from('existing');
  const conflict = fakeGitHub({
    extraEntries: [blobEntry('DATA/ARTICLES/' + merchant.id + '/' + valid.article.id + '.json', conflictFile)]
  });
  await withToken(opaqueToken, () => assert.rejects(publishArticle({
    draft: { ...draft, title: '路径冲突文章' },
    confirmedMerchantId: merchant.id,
    baseDir: process.cwd(),
    fetchImpl: conflict.fetchImpl
  }), error => error.code === 'path_conflict'));
  assert.equal(conflict.calls.some(call => call.method === 'POST' || call.method === 'PATCH'), false);
});

test('rejects ambiguous merchant matches and deterministic article ID reuse before all writes', async () => {
  const ambiguous = fakeGitHub();
  await withToken(opaqueToken, () => assert.rejects(publishArticle({
    draft: { ...draft, merchant: { name: merchant.name, region: { province: merchant.province } } },
    confirmedMerchantId: merchant.id,
    baseDir: process.cwd(),
    fetchImpl: ambiguous.fetchImpl
  }), error => error.code === 'invalid_draft' && error.message.includes('多个')));
  assert.equal(ambiguous.calls.some(call => call.method === 'POST' || call.method === 'PATCH'), false);

  const first = await withToken(opaqueToken, () => publishArticle({
    draft: { ...draft, title: '同 ID文章' },
    confirmedMerchantId: merchant.id,
    baseDir: process.cwd(),
    fetchImpl: fakeGitHub().fetchImpl
  }));
  const sameId = fakeGitHub({
    extraEntries: [blobEntry(
      'data/articles/' + merchant.id + '/' + first.article.id + '.json',
      Buffer.from('{}')
    )]
  });
  await withToken(opaqueToken, () => assert.rejects(publishArticle({
    draft: { ...draft, title: '同 ID文章', summary: '只改摘要不改变稳定 ID。' },
    confirmedMerchantId: merchant.id,
    baseDir: process.cwd(),
    fetchImpl: sameId.fetchImpl
  }), error => error.code === 'path_conflict'));
  assert.equal(sameId.calls.some(call => call.method === 'POST' || call.method === 'PATCH'), false);
});

test('handles capability rejection, denied writes, branch races and ambiguous ref outcomes', async t => {
  const capability = fakeGitHub({ capabilityReject: true });
  await withToken(opaqueToken, () => assert.rejects(publish(capability.fetchImpl), error => error.code === 'github_contents_write'));
  assert.equal(capability.calls.some(call => call.method === 'PATCH'), false);

  const baseDir = await mkdtemp(join(tmpdir(), 'cute-publisher-denied-image-'));
  t.after(() => rm(baseDir, { recursive: true, force: true }));
  const imageBytes = await sharp({
    create: { width: 8, height: 8, channels: 3, background: '#739bc2' }
  }).png().toBuffer();
  await writeFile(join(baseDir, 'cover.png'), imageBytes);
  const rejected = fakeGitHub({ rejectAfterFirst: true });
  await withToken(opaqueToken, () => assert.rejects(publishArticle({
    draft: { ...draft, title: '第二个 blob 被拒绝', images: [{ file: 'cover.png', alt: '门诊资料清单' }] },
    confirmedMerchantId: merchant.id,
    baseDir,
    fetchImpl: rejected.fetchImpl
  }), error => error.code === 'github_policy'));
  assert.equal(rejected.calls.some(call => call.method === 'PATCH'), false);

  const raced = fakeGitHub({ racePatch: true });
  await withToken(opaqueToken, () => assert.rejects(publish(raced.fetchImpl), error => error.code === 'branch_changed'));

  const resolved = fakeGitHub({ ambiguousPatch: true });
  const resolvedReceipt = await withToken(opaqueToken, () => publish(resolved.fetchImpl));
  assert.equal(resolvedReceipt.commit, publishedCommit);

  const unresolved = fakeGitHub({ ambiguousPatch: true, ambiguousUnresolved: true });
  await withToken(opaqueToken, () => assert.rejects(publish(unresolved.fetchImpl), error => {
    assert.equal(error.code, 'ref_update_unknown');
    assert.equal(error.receipt?.commit, publishedCommit);
    assert.equal(error.receipt?.article.merchantId, merchant.id);
    assert.equal(error.message.includes(opaqueToken), false);
    return true;
  }));
});

function publicArticle(article, imageBytes) {
  const category = article.category ?? (article.merchantId ? 'merchant' : undefined);
  const scope = category === 'merchant' ? article.merchantId : category;
  const imageTags = article.images.map(image =>
    '<img src="/article-media/' + scope + '/' + article.id + '/' + image.name + '">'
  ).join('');
  const categoryAttribute = ' data-article-category="' + category + '"';
  const merchantAttribute = category === 'merchant' ? ' data-merchant-id="' + article.merchantId + '"' : '';
  const articleHtml = '<article data-published-article="' + article.id + '"' + categoryAttribute + merchantAttribute + '>' + imageTags + '</article>';
  const merchantHtml = '<a href="/submissions/' + article.id + '" data-published-article="' + article.id + '">Article</a>';
  return async (url, init) => {
    const parsed = new URL(url);
    assert.equal(Object.hasOwn(init.headers, 'Authorization'), false);
    if (parsed.pathname === '/api/release') return response({ commit: publishedCommit });
    if (parsed.pathname === '/submissions/' + article.id) return response(articleHtml, 200, 'text/html');
    if (category === 'merchant' && parsed.pathname === '/merchants/' + article.merchantId) return response(merchantHtml, 200, 'text/html');
    if (category !== 'merchant' && parsed.pathname === '/submissions' && parsed.searchParams.get('category') === category) {
      return response(merchantHtml, 200, 'text/html');
    }
    const image = article.images.find(item => parsed.pathname.endsWith('/' + item.name));
    if (image) return response(imageBytes, 200, 'image/' + image.name.split('.')[1]);
    return response('missing', 404, 'text/plain');
  };
}

test('checks exact deployed commit, article, merchant link and image digest anonymously', async () => {
  const imageBytes = Buffer.from('known image content');
  const article = {
    id: 'f'.repeat(32),
    category: 'merchant',
    merchantId: merchant.id,
    images: [{ name: '01.png', alt: '核对资料', sha256: createHash('sha256').update(imageBytes).digest('hex') }]
  };
  const verified = await verifyServedPublication({
    origin: 'https://43.142.180.38',
    commit: publishedCommit,
    articles: [article],
    fetchImpl: publicArticle(article, imageBytes)
  });
  assert.deepEqual(verified, { ok: true, observedCommit: publishedCommit });

  const corrupt = await verifyServedPublication({
    origin: 'https://43.142.180.38',
    commit: publishedCommit,
    articles: [article],
    fetchImpl: publicArticle(article, Buffer.from('different bytes'))
  });
  assert.equal(corrupt.reason, 'image_not_verified');
});

test('verifies education and consultation detail pages, category listings and image URLs', async () => {
  const imageBytes = Buffer.from('known category image content');
  for (const category of ['education', 'consultation']) {
    const article = {
      id: category === 'education' ? 'e'.repeat(32) : 'c'.repeat(32),
      category,
      images: [{ name: '01.png', alt: '分类文章配图', sha256: createHash('sha256').update(imageBytes).digest('hex') }]
    };
    const verified = await verifyServedPublication({
      origin: 'https://43.142.180.38',
      commit: publishedCommit,
      articles: [article],
      fetchImpl: publicArticle(article, imageBytes)
    });
    assert.deepEqual(verified, { ok: true, observedCommit: publishedCommit });
  }
});

function publicationStatusFetch({ article, runs = [], deployedCommit, compare = true, failedJobs }) {
  const publicFetch = publicArticle(article, Buffer.from('unused'));
  return async (url, init = {}) => {
    const parsed = new URL(url);
    if (parsed.origin !== apiOrigin) {
      if (parsed.pathname === '/api/release') return response({ commit: deployedCommit });
      return publicFetch(url, init);
    }
    if (parsed.pathname === repoPath + '/actions/workflows/deploy.yml/runs') {
      const head = parsed.searchParams.get('head_sha');
      return response({ workflow_runs: runs.filter(run => run.head_sha === head) });
    }
    if (parsed.pathname === repoPath + '/compare/' + publishedCommit + '...' + downstreamCommit) {
      return compare
        ? response({ status: 'ahead', merge_base_commit: { sha: publishedCommit } })
        : response({ status: 'diverged', merge_base_commit: { sha: originalCommit } });
    }
    if (failedJobs && parsed.pathname.startsWith(repoPath + '/actions/runs/')) {
      return response({ jobs: [{ name: 'verify', conclusion: 'failure', steps: [{ name: failedJobs, conclusion: 'failure' }] }] });
    }
    return response({ message: 'unexpected' }, 404);
  };
}

const receipt = {
  commit: publishedCommit,
  login: 'ArticlePublisher7',
  article: { id: 'f'.repeat(32), category: 'merchant', merchantId: merchant.id, images: [] }
};

test('returns pending, failed and success only after matching workflow and deployed surface checks', async () => {
  const pending = await checkArticlePublication({
    receipt,
    fetchImpl: publicationStatusFetch({ article: receipt.article, deployedCommit: publishedCommit })
  });
  assert.equal(pending.status, 'workflow_pending', JSON.stringify(pending));

  const failed = await checkArticlePublication({
    receipt,
    fetchImpl: publicationStatusFetch({
      article: receipt.article,
      deployedCommit: publishedCommit,
      runs: [{ id: 21, head_sha: publishedCommit, head_branch: 'main', status: 'completed', conclusion: 'failure' }],
      failedJobs: 'Run tests'
    })
  });
  assert.equal(failed.status, 'workflow_failed');
  assert.equal(failed.workflow.failedStep, 'Run tests');

  const deployed = await checkArticlePublication({
    receipt,
    fetchImpl: publicationStatusFetch({
      article: receipt.article,
      deployedCommit: publishedCommit,
      runs: [{ id: 22, head_sha: publishedCommit, head_branch: 'main', status: 'completed', conclusion: 'success' }]
    })
  });
  assert.equal(deployed.status, 'deployed');
});

test('accepts a verified downstream release after concurrency cancellation only when its workflow succeeded', async () => {
  const successful = await checkArticlePublication({
    receipt,
    fetchImpl: publicationStatusFetch({
      article: receipt.article,
      deployedCommit: downstreamCommit,
      runs: [
        { id: 31, head_sha: publishedCommit, head_branch: 'main', status: 'completed', conclusion: 'cancelled' },
        { id: 32, head_sha: downstreamCommit, head_branch: 'main', status: 'completed', conclusion: 'success' }
      ]
    })
  });
  assert.equal(successful.status, 'deployed');
  assert.equal(successful.observedCommit, downstreamCommit);
  assert.equal(successful.deploymentWorkflow.id, 32);

  const pending = await checkArticlePublication({
    receipt,
    fetchImpl: publicationStatusFetch({
      article: receipt.article,
      deployedCommit: downstreamCommit,
      runs: [{ id: 33, head_sha: downstreamCommit, head_branch: 'main', status: 'in_progress', conclusion: null }]
    })
  });
  assert.equal(pending.status, 'workflow_pending');

  const unrelated = await checkArticlePublication({
    receipt,
    fetchImpl: publicationStatusFetch({
      article: receipt.article,
      deployedCommit: downstreamCommit,
      compare: false,
      runs: [{ id: 34, head_sha: publishedCommit, head_branch: 'main', status: 'completed', conclusion: 'success' }]
    })
  });
  assert.equal(unrelated.status, 'deployment_unverified');
});

test('surfaces unauthenticated API failure safely and preserves unavailable release state', async () => {
  const unavailableGitHub = await checkArticlePublication({
    receipt,
    fetchImpl: async () => { throw new Error(opaqueToken); }
  });
  assert.equal(unavailableGitHub.status, 'status_unavailable');
  assert.equal(JSON.stringify(unavailableGitHub).includes(opaqueToken), false);

  const unavailableRelease = await checkArticlePublication({
    receipt,
    fetchImpl: async url => {
      const parsed = new URL(url);
      if (parsed.origin === apiOrigin && parsed.pathname === repoPath + '/actions/workflows/deploy.yml/runs') {
        return response({ workflow_runs: [{ id: 42, head_sha: publishedCommit, head_branch: 'main', status: 'completed', conclusion: 'success' }] });
      }
      return response('not ready', 503, 'text/plain');
    }
  });
  assert.equal(unavailableRelease.status, 'deployment_unverified');
  assert.equal(unavailableRelease.reason, 'release_unavailable');
});
