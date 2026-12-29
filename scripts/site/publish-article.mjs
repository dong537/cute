import { open, lstat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createArticleFiles, loadCatalog, matchMerchant, resolveArticleCategory } from './article-content.mjs';
import { checkArticlePublication, PublicationError, publishArticle } from './github-article-publisher.mjs';

const repositoryRoot = fileURLToPath(new URL('../../', import.meta.url));
const merchantId = /^(?:pet|funeral)_[a-f0-9]{24}$/;
const maxDisplayedCandidates = 30;
const usage = [
  'node scripts/site/publish-article.mjs match --draft <file>',
  'node scripts/site/publish-article.mjs submit --draft <file> [--confirm <merchantId>]',
  'node scripts/site/publish-article.mjs status --receipt <file>'
].join('\n');

function usageError() {
  return new PublicationError('invalid_command', usage);
}

function optionsFor(command, args) {
  const names = {
    match: ['draft'],
    submit: ['draft', 'confirm'],
    status: ['receipt']
  };
  if (!Object.hasOwn(names, command)) throw usageError();
  const options = Object.fromEntries(names[command].map(name => [name, { type: 'string' }]));
  let parsed;
  try {
    parsed = parseArgs({ args, options });
  } catch {
    throw usageError();
  }
  if (parsed.positionals.length || (command === 'status' ? !parsed.values.receipt : !parsed.values.draft) ||
      (command === 'submit' && parsed.values.confirm && !merchantId.test(parsed.values.confirm))) {
    throw usageError();
  }
  return parsed.values;
}

async function readJson(path, limit) {
  try {
    if (!(await lstat(path)).isFile()) throw new Error();
    const file = await open(path, 'r');
    try {
      const stat = await file.stat();
      if (!stat.isFile() || stat.size > limit) throw new Error();
      const bytes = Buffer.alloc(stat.size + 1);
      let offset = 0;
      while (offset < bytes.length) {
        const { bytesRead } = await file.read(bytes, offset, bytes.length - offset, offset);
        if (!bytesRead) break;
        offset += bytesRead;
      }
      if (offset !== stat.size) throw new Error();
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, offset)));
    } finally {
      await file.close();
    }
  } catch {
    throw new PublicationError('invalid_json_file', '无法读取 JSON，请检查文件是否存在、大小是否符合限制，并使用 UTF-8。');
  }
}

function candidate({ id, name, province, city, district, address }) {
  return { id, name, province, city, district, address, url: '/merchants/' + id };
}

function print(result) {
  console.log(JSON.stringify(result, null, 2));
}

async function main([command, ...args]) {
  if (command === '--help' && !args.length) {
    console.log(usage);
    return;
  }
  const options = optionsFor(command, args);
  if (command === 'status') {
    const receipt = await readJson(options.receipt, 16 * 1024);
    const result = await checkArticlePublication({ receipt });
    print(result);
    if (result.status !== 'deployed') process.exitCode = result.status === 'workflow_pending' ? 2 : 1;
    return;
  }
  const draftPath = resolve(options.draft);
  const draft = await readJson(draftPath, 512 * 1024);
  if (command === 'submit') {
    let category;
    try {
      category = resolveArticleCategory(draft?.category, Object.hasOwn(draft ?? {}, 'merchant'));
    } catch {
      throw new PublicationError('invalid_draft', '请在草稿中将 category 填为 merchant、education 或 consultation。');
    }
    if (category === 'merchant' && options.confirm && !merchantId.test(options.confirm)) throw usageError();
    if (category !== 'merchant' && options.confirm) {
      throw new PublicationError('invalid_draft', '科普和咨询文章不需要机构确认 ID。');
    }
    const receipt = await publishArticle({ draft, confirmedMerchantId: options.confirm, baseDir: dirname(draftPath) });
    print({ status: 'committed', ...receipt });
    return;
  }
  let category;
  try {
    category = resolveArticleCategory(draft?.category, Object.hasOwn(draft ?? {}, 'merchant'));
  } catch {
    throw new PublicationError('invalid_draft', '请在草稿中将 category 填为 merchant、education 或 consultation。');
  }
  if (category !== 'merchant') {
    try {
      await createArticleFiles({ draft, catalog: [], baseDir: dirname(draftPath) });
    } catch {
      throw new PublicationError('invalid_draft', '请检查文章字段、分类和图片引用。');
    }
    print({ status: 'ready', category, message: '该类别不需要机构匹配，可以进入 submit。' });
    return;
  }
  const catalog = await loadCatalog(repositoryRoot).catch(() => {
    throw new PublicationError('invalid_catalog', '本地已发布机构目录不可读或未通过校验，请检查当前仓库检出。');
  });
  let result;
  try {
    result = matchMerchant(catalog, draft?.merchant);
  } catch {
    throw new PublicationError('invalid_merchant_selector', '请填写机构名称、至少一项地区，并检查所填机构 ID 或地址。');
  }
  if (result.status === 'matched') {
    print({ status: result.status, merchant: candidate(result.merchant) });
    return;
  }
  const candidates = result.candidates.slice(0, maxDisplayedCandidates);
  const truncated = candidates.length < result.candidates.length;
  print({
    status: result.status,
    message: result.status === 'ambiguous'
      ? truncated
        ? '候选机构较多，当前结果已截断。请在草稿中补充城市、区县、机构 ID 或更具体地址后重新匹配。'
        : '请核对候选机构的地区和地址，在草稿中填写确认的机构 ID 后重新匹配。'
      :
      '未找到与所填名称、地区及其他条件一致的机构。',
    total: result.candidates.length,
    shown: candidates.length,
    truncated,
    candidates: candidates.map(candidate)
  });
  process.exitCode = 2;
}

main(process.argv.slice(2)).catch(error => {
  const known = error instanceof PublicationError;
  if (known && error.receipt) print({ status: 'commit_unverified', ...error.receipt });
  console.error(JSON.stringify({
    code: known ? error.code : 'publication_error',
    message: known ? error.message : '发布工具遇到错误，未取得可确认的结果。'
  }));
  process.exitCode = 1;
});
