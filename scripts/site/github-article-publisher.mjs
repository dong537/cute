import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import {
  articleMediaPath,
  articleRepositoryPath,
  createArticleFiles,
  merchantDetailMatchesCatalog,
  parseCatalog,
  resolveArticleCategory
} from './article-content.mjs';

const githubOrigin = 'https://api.github.com';
const repository = '/repos/dong537/cute';
const branch = 'main';
const mainRef = 'refs/heads/' + branch;
const git = repository + '/git';
const liveOrigin = 'https://43.142.180.38';
const localOrigin = 'http://127.0.0.1:3000';
const catalogPath = 'data/published/catalog.json.gz';
const manifestPath = 'data/published/manifest.json';
const gitSha = /^[a-f0-9]{40}$/;
const merchantId = /^(pet|funeral)_[a-f0-9]{24}$/;
const articleId = /^[a-f0-9]{32}$/;
const digest = /^[a-f0-9]{64}$/;
const imageName = /^0[1-8]\.(?:jpg|png|webp)$/;
const mib = 1024 * 1024;
const imageType = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export class PublicationError extends Error {
  constructor(code, message, { receipt, status } = {}) {
    super(message);
    this.name = 'PublicationError';
    this.code = code;
    if (receipt !== undefined) {
      this.receipt = receipt;
      this.commit = receipt.commit;
    }
    if (status !== undefined) this.status = status;
  }
}

function isStringMatching(value, pattern) {
  return typeof value === 'string' && pattern.test(value);
}

function invalidGitHubResponse() {
  return new PublicationError('github_invalid_response', 'GitHub 返回了无效响应，无法确认操作结果。');
}

function tokenFromEnv() {
  const token = process.env.GH_TOKEN;
  if (!token) throw new PublicationError('missing_token', '请在当前进程环境中设置 GH_TOKEN。');
  if (!/^github_pat_[A-Za-z0-9_]{20,}$/.test(token) || token.length > 255) {
    throw new PublicationError('invalid_token', 'GH_TOKEN 必须是格式有效的 GitHub fine-grained PAT。');
  }
  return token;
}

function githubHttpError(response, method, capabilityCheck) {
  const { status, headers } = response;
  const options = { status };
  if (status === 429 || (status === 403 && (headers.get('x-ratelimit-remaining') === '0' || headers.has('retry-after')))) {
    return new PublicationError('github_rate_limit', 'GitHub API 已限流，请稍后重试。', options);
  }
  if (status === 401) {
    return new PublicationError('github_authentication', 'GitHub 未接受当前凭据，请检查 GH_TOKEN 是否有效。', options);
  }
  if (capabilityCheck && (status === 403 || status === 404)) {
    return new PublicationError('github_contents_write', 'GitHub 拒绝 Contents 写入，请检查 token 的仓库范围和 Contents 读写权限。', options);
  }
  if (status === 408 || status >= 500) {
    return new PublicationError('github_unavailable', 'GitHub API 暂不可用。', options);
  }
  if (status === 403 || (method === 'PATCH' && (status === 404 || status === 409 || status === 422))) {
    return new PublicationError('github_policy', 'GitHub 拒绝本次操作，请检查仓库访问权限和 main 分支规则。', options);
  }
  return new PublicationError('github_rejected', 'GitHub API 拒绝本次操作。', options);
}

async function boundedBody(response, limit) {
  const length = Number(response.headers.get('content-length'));
  if (!response.body || length > limit) {
    await response.body?.cancel().catch(() => {});
    throw new Error('Invalid response body');
  }
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks, bytes);
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        throw new Error('Response body exceeds limit');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

function githubClient(token, fetchImpl) {
  return async (path, { method = 'GET', body, capabilityCheck = false } = {}) => {
    const url = new URL(path, githubOrigin);
    if (url.origin !== githubOrigin) throw invalidGitHubResponse();
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'cute-article-publisher',
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let response;
    try {
      response = await fetchImpl(url.href, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: 'manual',
        signal: AbortSignal.timeout(45_000)
      });
    } catch {
      throw new PublicationError('github_network', '连接 GitHub API 失败或请求超时。');
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw githubHttpError(response, method, capabilityCheck);
    }
    try {
      return JSON.parse((await boundedBody(response, 48 * mib)).toString('utf8'));
    } catch {
      throw invalidGitHubResponse();
    }
  };
}

async function mainHead(api) {
  const ref = await api(git + '/ref/heads/' + branch);
  if (ref?.ref !== mainRef || ref.object?.type !== 'commit' || !isStringMatching(ref.object.sha, gitSha)) {
    throw invalidGitHubResponse();
  }
  return ref.object.sha;
}

function objectSha(bytes) {
  return createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
}

async function readBlob(api, tree, path) {
  const entry = tree.get(path);
  if (entry?.type !== 'blob' || entry.mode !== '100644' || !isStringMatching(entry.sha, gitSha)) {
    throw new PublicationError('invalid_catalog', 'main 缺少完整的商家快照。');
  }
  const blob = await api(git + '/blobs/' + entry.sha);
  if (blob?.sha !== entry.sha || blob.encoding !== 'base64' || typeof blob.content !== 'string') {
    throw invalidGitHubResponse();
  }
  const content = blob.content.replace(/[\r\n]/g, '');
  const bytes = Buffer.from(content, 'base64');
  if (blob.size !== bytes.length || bytes.toString('base64') !== content || objectSha(bytes) !== entry.sha) {
    throw invalidGitHubResponse();
  }
  return bytes;
}

async function verifyMerchantDetail(api, tree, merchant) {
  const path = 'data/published/merchants/' + merchant.id.slice(-2) + '.json.gz';
  const bytes = await readBlob(api, tree, path);
  let detail;
  try {
    detail = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(
      gunzipSync(bytes, { maxOutputLength: 32 * mib })
    ))[merchant.id];
  } catch {
    throw new PublicationError('invalid_catalog', 'main 的商家详情分片无法读取或解压。');
  }
  if (!merchantDetailMatchesCatalog(detail, merchant)) {
    throw new PublicationError('invalid_catalog', 'main 的商家目录与详情分片不一致。');
  }
}

async function writeBlob(api, bytes, capabilityCheck = false) {
  const blob = await api(git + '/blobs', {
    method: 'POST',
    body: { content: bytes.toString('base64'), encoding: 'base64' },
    capabilityCheck
  });
  if (blob?.sha !== objectSha(bytes)) throw invalidGitHubResponse();
  return blob.sha;
}

function conflictingPath() {
  return new PublicationError('path_conflict', 'main 已存在相同文章 ID、媒体目录或冲突的文件路径。');
}

function assertNewPaths(tree, article, files) {
  const expected = new Set([articleRepositoryPath(article), ...article.images.map(image => 'public' + mediaPath(article, image))]);
  if (files.length !== expected.size) throw conflictingPath();
  const available = new Map();
  const existingArticleSuffix = '/' + article.id + '.json';
  const mediaDirectory = 'public' + mediaPath(article);
  for (const [path, entry] of tree) {
    const folded = path.toLowerCase();
    if ((folded.startsWith('data/articles/') && folded.endsWith(existingArticleSuffix)) ||
        folded === mediaDirectory || folded.startsWith(mediaDirectory + '/')) {
      throw conflictingPath();
    }
    const names = available.get(folded) ?? [];
    names.push(entry);
    available.set(folded, names);
  }
  for (const { path, bytes } of files) {
    if (!expected.delete(path) || !Buffer.isBuffer(bytes) || available.has(path.toLowerCase())) throw conflictingPath();
    const parts = path.split('/');
    while (parts.length > 1) {
      parts.pop();
      const ancestor = parts.join('/');
      const entries = available.get(ancestor);
      if (entries && (entries.length !== 1 || entries[0].path !== ancestor || entries[0].type !== 'tree')) {
        throw conflictingPath();
      }
    }
  }
}

function changedBranch() {
  return new PublicationError('branch_changed', 'main 在准备期间已经更新，请重新运行发布命令。');
}

async function includesCommit(api, commit, head) {
  const comparison = await api(repository + '/compare/' + commit + '...' + head);
  return comparison?.status === 'ahead' && comparison.merge_base_commit?.sha === commit;
}

async function reconcileUpdate(api, original, receipt, error) {
  const { commit } = receipt;
  const uncertain = ['github_network', 'github_unavailable', 'github_invalid_response'].includes(error.code);
  if (!uncertain && error.code !== 'github_policy') throw error;
  let head;
  try {
    head = await mainHead(api);
    if (head === commit) return;
    if (uncertain && head !== original && await includesCommit(api, commit, head)) return;
  } catch {
    // A follow-up read cannot establish the result of the ref update.
  }
  if (uncertain) {
    throw new PublicationError('ref_update_unknown', '无法确认 main 是否已更新，请用发布回执检查状态。', { receipt });
  }
  if (head && head !== original) throw changedBranch();
  throw error;
}

export async function publishArticle({ draft, confirmedMerchantId, baseDir, fetchImpl = globalThis.fetch }) {
  let category;
  try {
    category = resolveArticleCategory(draft?.category, Object.hasOwn(draft ?? {}, 'merchant'));
  } catch {
    throw new PublicationError('invalid_draft', '请在草稿中将 category 填为 merchant、education 或 consultation。');
  }
  const api = githubClient(tokenFromEnv(), fetchImpl);
  const user = await api('/user');
  if (!isStringMatching(user?.login, /^[a-z\d][a-z\d-]{0,38}$/i)) throw invalidGitHubResponse();
  const repo = await api(repository);
  if (repo?.full_name !== 'dong537/cute') throw invalidGitHubResponse();
  if (repo.permissions?.push !== true) {
    throw new PublicationError('github_contents_write', '当前 GitHub 身份没有 dong537/cute 的 push 权限。');
  }
  const original = await mainHead(api);
  const baseCommit = await api(git + '/commits/' + original);
  if (baseCommit?.sha !== original || !isStringMatching(baseCommit.tree?.sha, gitSha)) throw invalidGitHubResponse();
  const baseTree = baseCommit.tree.sha;
  const response = await api(git + '/trees/' + baseTree + '?recursive=1');
  if (response?.sha !== baseTree || !Array.isArray(response.tree)) throw invalidGitHubResponse();
  if (response.truncated !== false) {
    throw new PublicationError('tree_truncated', 'GitHub 未返回完整文件树，无法安全检查发布路径。');
  }
  const tree = new Map();
  for (const entry of response.tree) {
    if (typeof entry?.path !== 'string' || tree.has(entry.path)) throw invalidGitHubResponse();
    tree.set(entry.path, entry);
  }
  let catalog = [];
  if (category === 'merchant') {
    const [manifestBytes, catalogBytes] = await Promise.all([
      readBlob(api, tree, manifestPath),
      readBlob(api, tree, catalogPath)
    ]);
    try {
      catalog = parseCatalog(manifestBytes, catalogBytes);
    } catch {
      throw new PublicationError('invalid_catalog', 'main 的商家目录和清单校验失败。');
    }
  }
  let content;
  try {
    content = await createArticleFiles({ draft, catalog, confirmedMerchantId, baseDir });
  } catch (error) {
    const description = error.message ?? '';
    const reasons = [
      [/Merchant selector is ambiguous/, '存在多个符合条件的商家，请补充 ID 或地址。'],
      [/Merchant selector is not_found/, '商家目录中找不到匹配的记录，请检查名称、地区和 ID。'],
      [/Confirmed merchant ID/, '确认的商家 ID 与当前 main 中匹配的商家不一致。'],
      [/ENOENT|ENOTDIR|EACCES|regular file|regular directory/, '草稿目录或图片文件无法安全读取。'],
      [/image|PNG|JPEG|WebP/i, '请检查配图格式、尺寸、重复内容、相对路径和替代文字。'],
      [/exceeds|must contain/, '请检查文章各字段的必填内容和长度限制。']
    ];
    const reason = reasons.find(([pattern]) => pattern.test(description))?.[1];
    throw new PublicationError('invalid_draft', reason ?? '文章草稿校验失败，请检查字段和格式。');
  }
  const { article, files } = content;
  if (category === 'merchant') {
    const selectedMerchant = catalog.find(item => item.id === article.merchantId);
    if (!selectedMerchant) throw new PublicationError('invalid_catalog', 'main 的商家目录不包含已确认的商家。');
    await verifyMerchantDetail(api, tree, selectedMerchant);
  }
  assertArticleIdentity(article);
  assertNewPaths(tree, article, files);
  if (await mainHead(api) !== original) throw changedBranch();

  const entries = [];
  for (const file of files) {
    entries.push({
      path: file.path,
      mode: '100644',
      type: 'blob',
      sha: await writeBlob(api, file.bytes, entries.length === 0)
    });
  }
  const newTree = await api(git + '/trees', { method: 'POST', body: { base_tree: baseTree, tree: entries } });
  if (!isStringMatching(newTree?.sha, gitSha)) throw invalidGitHubResponse();
  const newCommit = await api(git + '/commits', {
    method: 'POST',
    body: { message: 'Publish article ' + article.id, tree: newTree.sha, parents: [original] }
  });
  if (!isStringMatching(newCommit?.sha, gitSha)) throw invalidGitHubResponse();
  const commit = newCommit.sha;
  const receipt = {
    commit,
    login: user.login,
    article: { id: article.id, category: article.category, ...(article.merchantId ? { merchantId: article.merchantId } : {}), images: article.images }
  };
  if (await mainHead(api) !== original) throw changedBranch();
  try {
    const ref = await api(git + '/refs/heads/' + branch, { method: 'PATCH', body: { sha: commit, force: false } });
    if (ref?.ref !== mainRef || ref.object?.type !== 'commit' || ref.object.sha !== commit) throw invalidGitHubResponse();
  } catch (error) {
    await reconcileUpdate(api, original, receipt, error);
  }
  return receipt;
}

function assertArticleIdentity(article) {
  let category;
  try {
    category = resolveArticleCategory(article?.category, typeof article?.merchantId === 'string');
  } catch {
    throw new PublicationError('invalid_receipt', '发布记录的文章类别无效。');
  }
  if (!isStringMatching(article?.id, articleId) ||
      (category === 'merchant' && !isStringMatching(article.merchantId, merchantId)) ||
      (category !== 'merchant' && article.merchantId !== undefined) ||
      !Array.isArray(article.images) || article.images.length > 8 ||
      article.images.some((image, index) => !isStringMatching(image?.name, imageName) ||
        Number(image.name.slice(0, 2)) !== index + 1 || !isStringMatching(image.sha256, digest))) {
    throw new PublicationError('invalid_receipt', '发布记录的文章、商家或图片标识无效。');
  }
}

function mediaPath(article, image) {
  return articleMediaPath(article, image?.name);
}

async function publicResponse(fetchImpl, origin, path, type, limit) {
  const response = await fetchImpl(origin + path, {
    headers: { Accept: type, 'Cache-Control': 'no-cache' },
    redirect: 'manual',
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000)
  });
  if (response.status !== 200 || response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== type) {
    await response.body?.cancel().catch(() => {});
    throw new Error('Invalid public response');
  }
  return boundedBody(response, limit);
}

async function servedCommit(fetchImpl, origin) {
  try {
    const bytes = await publicResponse(fetchImpl, origin, '/api/release', 'application/json', 4_096);
    const commit = JSON.parse(bytes.toString('utf8'))?.commit;
    return isStringMatching(commit, gitSha) ? { commit } : { reason: 'release_unavailable' };
  } catch {
    return { reason: 'release_unavailable' };
  }
}

function containsTag(html, name, attributes) {
  const tags = html.matchAll(new RegExp('<' + name + '\\b[^>]*>', 'gi'));
  const required = Object.entries(attributes).map(([key, value]) => {
    const literal = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('\\s' + key + '=(?:"' + literal + '"|\'' + literal + '\')(?=[\\s/>])');
  });
  return [...tags].some(([tag]) => required.every(attribute => attribute.test(tag)));
}

async function verifyArticleHttp(fetchImpl, origin, article) {
  const url = '/submissions/' + article.id;
  const category = resolveArticleCategory(article.category, Boolean(article.merchantId));
  let html;
  try {
    html = (await publicResponse(fetchImpl, origin, url, 'text/html', 8 * mib)).toString('utf8');
    const attributes = { 'data-published-article': article.id, 'data-article-category': category };
    if (category === 'merchant') attributes['data-merchant-id'] = article.merchantId;
    if (!containsTag(html, 'article', attributes)) {
      return 'article_not_verified';
    }
  } catch {
    return 'article_not_verified';
  }
  if (category === 'merchant') {
    try {
      const merchantHtml = (await publicResponse(fetchImpl, origin, '/merchants/' + article.merchantId, 'text/html', 8 * mib)).toString('utf8');
      if (!containsTag(merchantHtml, 'a', { 'data-published-article': article.id, href: url })) {
        return 'merchant_link_not_verified';
      }
    } catch {
      return 'merchant_link_not_verified';
    }
  } else {
    try {
      const listing = (await publicResponse(fetchImpl, origin, '/submissions?category=' + category, 'text/html', 8 * mib)).toString('utf8');
      if (!containsTag(listing, 'a', { 'data-published-article': article.id, href: url })) return 'category_link_not_verified';
    } catch {
      return 'category_link_not_verified';
    }
  }
  for (const image of article.images) {
    const path = mediaPath(article, image);
    if (!containsTag(html, 'img', { src: path })) return 'image_not_verified';
    try {
      const bytes = await publicResponse(fetchImpl, origin, path, imageType[image.name.split('.')[1]], 8 * mib);
      if (createHash('sha256').update(bytes).digest('hex') !== image.sha256) return 'image_not_verified';
    } catch {
      return 'image_not_verified';
    }
  }
  return null;
}

export async function verifyServedPublication({ origin, commit, articles, fetchImpl = globalThis.fetch }) {
  if (![localOrigin, liveOrigin].includes(origin) || !isStringMatching(commit, gitSha) || !Array.isArray(articles)) {
    throw new PublicationError('invalid_receipt', '发布地址或提交标识无效。');
  }
  for (const article of articles) assertArticleIdentity(article);
  const initialRelease = await servedCommit(fetchImpl, origin);
  if (!initialRelease.commit) return { ok: false, reason: initialRelease.reason };
  const observedCommit = initialRelease.commit;
  if (observedCommit !== commit) return { ok: false, reason: 'release_mismatch', observedCommit };
  for (const article of articles) {
    const reason = await verifyArticleHttp(fetchImpl, origin, article);
    if (reason) return { ok: false, reason, observedCommit };
  }
  const finalRelease = await servedCommit(fetchImpl, origin);
  if (finalRelease.commit !== commit) {
    return finalRelease.commit
      ? { ok: false, reason: 'release_mismatch', observedCommit: finalRelease.commit }
      : { ok: false, reason: finalRelease.reason };
  }
  return { ok: true, observedCommit };
}

async function failureDetails(api, id) {
  const steps = [
    'Check out', 'Set up Node.js', 'Install dependencies', 'Type-check', 'Run tests',
    'Validate repository articles', 'Build application', 'Validate deployment secrets', 'Configure SSH', 'Upload tracked release files',
    'Activate release with health check and rollback'
  ];
  try {
    const response = await api(repository + '/actions/runs/' + id + '/jobs');
    const job = response?.jobs?.find(item => ['verify', 'deploy'].includes(item?.name) && item.conclusion === 'failure');
    if (!job) return {};
    const step = job.steps?.find(item => item?.conclusion === 'failure' && steps.includes(item.name));
    return step ? { failedJob: job.name, failedStep: step.name } : { failedJob: job.name };
  } catch {
    return {};
  }
}

function checkedWorkflowRun(run) {
  if (!run) return null;
  if (!Number.isSafeInteger(run.id) || !isStringMatching(run.status, /^[a-z_]+$/) ||
      !(run.conclusion === null || isStringMatching(run.conclusion, /^[a-z_]+$/))) {
    throw invalidGitHubResponse();
  }
  return { id: run.id, status: run.status, conclusion: run.conclusion };
}

async function workflowForCommit(api, commit) {
  const query = new URLSearchParams({ branch, head_sha: commit, per_page: '10' });
  const response = await api(repository + '/actions/workflows/deploy.yml/runs?' + query);
  if (!Array.isArray(response?.workflow_runs)) throw invalidGitHubResponse();
  const latest = response.workflow_runs.find(run => run?.head_sha === commit && run.head_branch === branch);
  return checkedWorkflowRun(latest);
}

export async function checkArticlePublication({ receipt, fetchImpl = globalThis.fetch }) {
  const commit = receipt?.commit;
  if (!isStringMatching(commit, gitSha)) throw new PublicationError('invalid_receipt', '发布记录的提交标识无效。');
  assertArticleIdentity(receipt.article);
  const api = githubClient(undefined, fetchImpl);
  let workflow;
  try {
    workflow = await workflowForCommit(api, commit);
  } catch (error) {
    return { status: 'status_unavailable', reason: error.code };
  }
  const actions = workflow ? { workflow } : {};
  const release = await servedCommit(fetchImpl, liveOrigin);
  const observedCommit = release.commit;
  if (!observedCommit) {
    if (workflow?.status !== 'completed') return { status: 'workflow_pending', reason: release.reason, ...actions };
    if (workflow.conclusion !== 'success') {
      return { status: 'workflow_failed', ...actions, workflow: { ...workflow, ...await failureDetails(api, workflow.id) } };
    }
    return { status: 'deployment_unverified', reason: release.reason, ...actions };
  }

  // Actions concurrency may supersede a queued build. A newer deployment is
  // sufficient only after its own workflow succeeds and its content is verified.
  if (observedCommit !== commit) {
    try {
      if (!await includesCommit(api, commit, observedCommit)) {
        if (workflow?.status !== 'completed') return { status: 'workflow_pending', ...actions };
        if (workflow.conclusion !== 'success') {
          return { status: 'workflow_failed', ...actions, workflow: { ...workflow, ...await failureDetails(api, workflow.id) } };
        }
        return { status: 'deployment_unverified', ...actions, observedCommit, reason: 'release_mismatch' };
      }
    } catch (error) {
      return { status: 'status_unavailable', reason: error.code, ...actions, observedCommit };
    }
    let deploymentWorkflow;
    try {
      deploymentWorkflow = await workflowForCommit(api, observedCommit);
    } catch (error) {
      return { status: 'status_unavailable', reason: error.code, ...actions, observedCommit };
    }
    if (deploymentWorkflow?.status !== 'completed') {
      return { status: 'workflow_pending', ...actions, downstreamWorkflow: deploymentWorkflow, observedCommit };
    }
    if (deploymentWorkflow.conclusion !== 'success') {
      const failure = await failureDetails(api, deploymentWorkflow.id);
      return { status: 'workflow_failed', ...actions, downstreamWorkflow: { ...deploymentWorkflow, ...failure }, observedCommit };
    }
    actions.deploymentWorkflow = deploymentWorkflow;
  } else if (workflow?.status !== 'completed') {
    return { status: 'workflow_pending', ...actions, observedCommit };
  } else if (workflow.conclusion !== 'success') {
    return { status: 'workflow_failed', ...actions, workflow: { ...workflow, ...await failureDetails(api, workflow.id) }, observedCommit };
  }
  const { ok, ...verification } = await verifyServedPublication({
    origin: liveOrigin, commit: observedCommit, articles: [receipt.article], fetchImpl
  });
  return { status: ok ? 'deployed' : 'deployment_unverified', ...actions, ...verification };
}
