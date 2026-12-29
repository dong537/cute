import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateArticleRepository } from './article-content.mjs';
import { verifyServedPublication } from './github-article-publisher.mjs';

export async function changedArticles(articles, root, previousRoot) {
  if (!previousRoot || previousRoot === root) return articles;
  const changed = [];
  for (const article of articles) {
    const path = join('data', 'articles', article.merchantId, article.id + '.json');
    let previous;
    try {
      previous = await readFile(join(previousRoot, path));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (!previous || !previous.equals(await readFile(join(root, path)))) changed.push(article);
  }
  return changed;
}

async function main([command, commit, previousRoot, ...rest]) {
  if (rest.length || (command === 'verify' ? commit !== undefined : command !== 'check-live' || !/^[a-f0-9]{40}$/.test(commit))) {
    throw new Error('Usage: release-articles.mjs verify | check-live <commit> [previous-release]');
  }
  const root = process.cwd();
  const articles = await validateArticleRepository(root);
  if (command === 'verify') {
    console.log(`Validated ${articles.length} repository articles and their merchant and image references.`);
    return;
  }
  const changed = await changedArticles(articles, root, previousRoot);
  const result = await verifyServedPublication({ origin: 'http://127.0.0.1:3000', commit, articles: changed });
  if (!result.ok) throw new Error(`Release check failed: ${result.reason}`);
  console.log(`Verified release ${commit} and ${changed.length} new or changed articles on the server.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
