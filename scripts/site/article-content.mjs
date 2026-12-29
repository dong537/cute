import { createHash } from 'node:crypto';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

const merchantIdPattern = /^(?:pet|funeral)_[a-f0-9]{24}$/;
const articleCategories = ['merchant', 'education', 'consultation'];
const nonMerchantCategories = ['education', 'consultation'];
const articleIdPattern = /^[a-f0-9]{32}$/;
const mediaNamePattern = /^(?:0[1-8])\.(?:jpg|png|webp)$/;
const hashPattern = /^[a-f0-9]{64}$/;
const invalidText = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\p{Cs}\u202A-\u202E\u2066-\u2069]/u;
const githubCredential = /github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{20,}/i;
const maxImageBytes = 8 * 1024 * 1024;
const maxCombinedImageBytes = 24 * 1024 * 1024;
const maxImagePixels = 16_000_000;
const maxImageDimension = 8192;
const maxArticleBytes = 512 * 1024;
const maxCatalogBytes = 64 * 1024 * 1024;
const maxManifestBytes = 2 * 1024 * 1024;
const sha256 = value => createHash('sha256').update(value).digest('hex');
const normalize = value => value.normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/\s+/gu, ' ').trim();

function object(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(label + ' must be an object');
}

function keys(value, label, required, optional = []) {
  object(value, label);
  for (const key of required) {
    if (!Object.hasOwn(value, key)) throw new Error(label + ' is missing ' + key);
  }
  for (const key of Object.keys(value)) {
    if (!required.includes(key) && !optional.includes(key)) throw new Error(label + ' has an unexpected field');
  }
}

function plainText(value, label, limit) {
  if (typeof value !== 'string' || value.length > limit || invalidText.test(value) || githubCredential.test(value.normalize('NFKC')) || !value.trim()) {
    throw new Error(label + ' must contain 1–' + limit + ' plain-text characters');
  }
  return value.trim();
}

function array(value, label, min, max) {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    throw new Error(label + ' must contain ' + min + '–' + max + ' entries');
  }
  return value;
}

function articleFields({ title, summary, author, sections }) {
  const content = {
    title: plainText(title, 'Article title', 160),
    summary: plainText(summary, 'Article summary', 500),
    author: plainText(author, 'Article author', 80),
    sections: array(sections, 'Article sections', 1, 12).map(section => {
      keys(section, 'Article section', ['heading', 'paragraphs']);
      return {
        heading: plainText(section.heading, 'Section heading', 100),
        paragraphs: array(section.paragraphs, 'Section paragraphs', 1, 12)
          .map(paragraph => plainText(paragraph, 'Article paragraph', 5000))
      };
    })
  };
  let length = title.length + summary.length + author.length;
  for (const section of sections) {
    length += section.heading.length;
    for (const paragraph of section.paragraphs) length += paragraph.length;
  }
  if (length > 40_000) throw new Error('Article text exceeds the combined 40,000 character limit');
  return content;
}

export function resolveArticleCategory(value, hasMerchant = false) {
  const category = value ?? (hasMerchant ? 'merchant' : undefined);
  if (!articleCategories.includes(category)) throw new Error('Article category must be merchant, education or consultation');
  return category;
}

export function articleRepositoryPath(article) {
  const category = resolveArticleCategory(article.category, Boolean(article.merchantId));
  const directory = category === 'merchant' ? article.merchantId : category;
  if (category === 'merchant' && !merchantIdPattern.test(directory)) throw new Error('Invalid merchant article identity');
  return ['data', 'articles', directory, article.id + '.json'].join('/');
}

export function articleMediaPath(article, imageName) {
  const category = resolveArticleCategory(article.category, Boolean(article.merchantId));
  const directory = category === 'merchant' ? article.merchantId : category;
  if (category === 'merchant' && !merchantIdPattern.test(directory)) throw new Error('Invalid merchant article identity');
  return '/article-media/' + directory + '/' + article.id + (imageName ? '/' + imageName : '');
}

function articleId(category, merchantId, title) {
  const identity = category === 'merchant' ? merchantId : category;
  return sha256(identity + '\0' + normalize(title)).slice(0, 32);
}

function json(bytes, label) {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new Error('Invalid UTF-8 JSON in ' + label);
  }
}

export function parseCatalog(manifestBytes, catalogBytes) {
  if (manifestBytes.length > maxManifestBytes || catalogBytes.length > maxCatalogBytes) {
    throw new Error('Published catalog input exceeds the allowed size');
  }
  const manifest = json(manifestBytes, 'published manifest');
  const file = manifest?.files?.['catalog.json.gz'];
  const kind = manifest?.kind;
  const count = manifest?.counts?.merchants;
  if (manifest?.schemaVersion !== 1 || !['pet', 'funeral'].includes(kind) ||
      !Number.isSafeInteger(count) || count < 0 || !file || file.bytes !== catalogBytes.length ||
      (Object.hasOwn(file, 'sha256') && file.sha256 !== sha256(catalogBytes))) {
    throw new Error('Published catalog does not agree with its manifest');
  }
  const catalog = json(gunzipSync(catalogBytes, { maxOutputLength: 160 * 1024 * 1024 }), 'published catalog');
  if (!Array.isArray(catalog) || catalog.length !== count) throw new Error('Published catalog count does not agree with its manifest');
  const ids = new Set();
  for (const item of catalog) {
    if (typeof item?.id !== 'string' || !merchantIdPattern.test(item.id) || !item.id.startsWith(kind + '_') || ids.has(item.id) ||
        typeof item.name !== 'string' || !item.name.trim() ||
        ['province', 'city', 'district', 'address'].some(field => typeof item[field] !== 'string')) {
      throw new Error('Published catalog contains a malformed or duplicate merchant');
    }
    ids.add(item.id);
  }
  return catalog;
}

async function statOrMissing(path, optional) {
  try {
    return await lstat(path);
  } catch (error) {
    if (optional && error.code === 'ENOENT') return null;
    throw error;
  }
}

async function directories(root, parts, optional = false) {
  let path = root;
  for (const part of parts) {
    path = join(path, part);
    const info = await statOrMissing(path, optional);
    if (info === null) return null;
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Expected a regular directory: ' + path);
  }
  return path;
}

async function regularBytes(path, maxBytes) {
  const info = await lstat(path);
  if (!info.isFile() || info.isSymbolicLink()) throw new Error('Expected a regular file: ' + path);
  if (info.size > maxBytes) throw new Error('File exceeds the allowed size: ' + path);
  const bytes = await readFile(path);
  if (bytes.length > maxBytes) throw new Error('File exceeds the allowed size: ' + path);
  return bytes;
}

async function regularDirectoryPath(path) {
  const ancestors = [];
  let current = resolve(path);
  while (true) {
    ancestors.push(current);
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  for (const ancestor of ancestors.reverse()) {
    const info = await lstat(ancestor);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Expected a regular directory: ' + ancestor);
  }
}

export async function loadCatalog(root) {
  const directory = await directories(resolve(root), ['data', 'published']);
  const [manifest, catalog] = await Promise.all([
    regularBytes(join(directory, 'manifest.json'), maxManifestBytes),
    regularBytes(join(directory, 'catalog.json.gz'), maxCatalogBytes)
  ]);
  return parseCatalog(manifest, catalog);
}

const regionSuffixes = {
  province: /(?:特别行政区|壮族自治区|回族自治区|维吾尔自治区|自治区|省|市)$/,
  city: /(?:自治州|地区|盟|市)$/,
  district: /(?:自治县|自治旗|林区|新区|特区|区|县|市|旗)$/
};

function sameRegion(actual, expected, field) {
  const value = normalize(actual);
  return value === expected || (!regionSuffixes[field].test(expected) && value.replace(regionSuffixes[field], '') === expected);
}

export function matchMerchant(catalog, selector) {
  keys(selector, 'Merchant selector', ['name', 'region'], ['id', 'address']);
  const name = normalize(plainText(selector.name, 'Merchant name', 400));
  keys(selector.region, 'Merchant region', [], Object.keys(regionSuffixes));
  const region = Object.entries(selector.region).map(([field, value]) => [
    field, normalize(plainText(value, 'Merchant ' + field, 80))
  ]);
  if (!region.length) throw new Error('Merchant region requires a province, city or district');
  if (Object.hasOwn(selector, 'id') && (typeof selector.id !== 'string' || !merchantIdPattern.test(selector.id))) {
    throw new Error('Invalid merchant selector ID');
  }
  const address = Object.hasOwn(selector, 'address') ? normalize(plainText(selector.address, 'Merchant address', 600)) : null;
  const candidates = catalog.filter(merchant =>
    normalize(merchant.name) === name &&
    region.every(([field, expected]) => sameRegion(merchant[field], expected, field)) &&
    (!selector.id || merchant.id === selector.id) &&
    (address === null || normalize(merchant.address) === address)
  );
  if (candidates.length === 1) return { status: 'matched', merchant: candidates[0] };
  return { status: candidates.length ? 'ambiguous' : 'not_found', candidates };
}

export function merchantDetailMatchesCatalog(detail, merchant) {
  if (!detail || typeof detail !== 'object' || Array.isArray(detail)) return false;
  const sharedFields = ['id', 'name', 'province', 'city', 'district', 'type', 'categories', 'services', 'asOf'];
  if (sharedFields.some(field => JSON.stringify(detail[field]) !== JSON.stringify(merchant[field]))) return false;
  return !merchant.address || (Array.isArray(detail.addresses) && detail.addresses.includes(merchant.address));
}

function imageFormat(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return { format: 'png', extension: 'png' };
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return { format: 'jpeg', extension: 'jpg' };
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    return { format: 'webp', extension: 'webp' };
  }
  throw new Error('Unsupported article image. Use PNG, JPEG or WebP');
}

async function validateImage(bytes) {
  if (bytes.length > maxImageBytes) throw new Error('Article image exceeds the 8 MiB limit');
  const { format, extension } = imageFormat(bytes);
  const { default: sharp } = await import('sharp');
  try {
    const image = sharp(bytes, { failOn: 'warning', limitInputPixels: maxImagePixels });
    const metadata = await image.metadata();
    const { width, height, pages = 1 } = metadata;
    if (metadata.format !== format || pages !== 1 || !width || !height ||
        width > maxImageDimension || height > maxImageDimension || width * height > maxImagePixels) {
      throw new Error('Unexpected image format, dimensions or frame count');
    }
    await image.raw().toBuffer();
  } catch (error) {
    throw new Error('Article image could not be decoded as a supported single-frame image', { cause: error });
  }
  return extension;
}

function relativeImageParts(value) {
  const path = plainText(value, 'Draft image path', 500);
  if (path !== value) throw new Error('Unsafe draft image path');
  const parts = path.split(/[\\/]/u);
  if (parts.some(part => !part || part === '.' || part === '..' || /[<>:"|?*\p{Cc}]|[. ]$/u.test(part) ||
      /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/iu.test(part))) {
    throw new Error('Unsafe draft image path');
  }
  return parts;
}

function assertTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) {
    throw new Error('Invalid article publish timestamp');
  }
}

export async function createArticleFiles({ draft, catalog, confirmedMerchantId, baseDir, publishedAt = new Date().toISOString() }) {
  keys(draft, 'Article draft', ['title', 'summary', 'author', 'sections'], ['category', 'merchant', 'images']);
  const category = resolveArticleCategory(draft.category, Object.hasOwn(draft, 'merchant'));
  let merchantId;
  if (category === 'merchant') {
    if (!Object.hasOwn(draft, 'merchant')) throw new Error('Merchant article requires a merchant selector');
    const result = matchMerchant(catalog, draft.merchant);
    if (result.status !== 'matched') throw new Error('Merchant selector is ' + result.status);
    if (confirmedMerchantId !== undefined && confirmedMerchantId !== result.merchant.id) {
      throw new Error('Confirmed merchant ID does not match the selected merchant');
    }
    merchantId = result.merchant.id;
  } else if (Object.hasOwn(draft, 'merchant') || confirmedMerchantId) {
    throw new Error('Non-merchant articles must not contain a merchant selector');
  }
  const content = articleFields(draft);
  assertTimestamp(publishedAt);
  const id = articleId(category, merchantId, content.title);
  const files = [];
  const images = [];
  const hashes = new Set();
  let combinedImageBytes = 0;
  const draftImages = Object.hasOwn(draft, 'images') ? array(draft.images, 'Draft images', 0, 8) : [];
  const inputPath = draftImages.length ? resolve(baseDir) : null;
  if (inputPath) await regularDirectoryPath(inputPath);
  for (const image of draftImages) {
    keys(image, 'Draft image', ['file', 'alt']);
    const alt = plainText(image.alt, 'Article image description', 160);
    const parts = relativeImageParts(image.file);
    const directory = await directories(inputPath, parts.slice(0, -1));
    const bytes = await regularBytes(join(/*turbopackIgnore: true*/ directory, parts.at(-1)), maxImageBytes);
    combinedImageBytes += bytes.length;
    if (combinedImageBytes > maxCombinedImageBytes) throw new Error('Article images exceed the combined 24 MiB limit');
    const digest = sha256(bytes);
    if (hashes.has(digest)) throw new Error('Duplicate article image');
    const extension = await validateImage(bytes);
    hashes.add(digest);
    const name = String(images.length + 1).padStart(2, '0') + '.' + extension;
    images.push({ name, alt, sha256: digest });
    files.push({ path: ['public', 'article-media', category === 'merchant' ? merchantId : category, id, name].join('/'), bytes });
  }
  const article = { id, category, ...(merchantId ? { merchantId } : {}), publishedAt, ...content, images };
  const bytes = Buffer.from(JSON.stringify(article, null, 2) + '\n');
  if (bytes.length > maxArticleBytes) throw new Error('Article JSON exceeds the allowed size');
  files.unshift({ path: articleRepositoryPath(article), bytes });
  return { article, files };
}

function validateArticle(value, directory, id) {
  keys(value, 'Published article', ['id', 'publishedAt', 'title', 'summary', 'author', 'sections', 'images'], ['category', 'merchantId']);
  const category = resolveArticleCategory(value.category, typeof value.merchantId === 'string');
  const merchantId = category === 'merchant' ? directory : undefined;
  if ((category === 'merchant' && (!merchantIdPattern.test(merchantId) || value.merchantId !== merchantId)) ||
      (category !== 'merchant' && (directory !== category || value.merchantId !== undefined))) {
    throw new Error('Article category does not agree with its repository path: ' + id);
  }
  const content = articleFields(value);
  if (value.id !== id || id !== articleId(category, merchantId, content.title)) {
    throw new Error('Article identity does not agree with its filename, title and category: ' + id);
  }
  assertTimestamp(value.publishedAt);
  const hashes = new Set();
  const images = array(value.images, 'Published images', 0, 8).map((image, index) => {
    keys(image, 'Published image', ['name', 'alt', 'sha256']);
    if (typeof image.name !== 'string' || !mediaNamePattern.test(image.name) || Number(image.name.slice(0, 2)) !== index + 1 ||
        typeof image.sha256 !== 'string' || !hashPattern.test(image.sha256) || hashes.has(image.sha256)) {
      throw new Error('Invalid or duplicate article image reference: ' + id);
    }
    hashes.add(image.sha256);
    return { name: image.name, alt: plainText(image.alt, 'Article image description', 160), sha256: image.sha256 };
  });
  return { id, category, ...(merchantId ? { merchantId } : {}), publishedAt: value.publishedAt, ...content, images };
}

async function entries(path, pattern, directory) {
  const children = await readdir(path, { withFileTypes: true });
  for (const child of children) {
    const hasType = directory ? child.isDirectory() : child.isFile();
    if (!hasType || child.isSymbolicLink() || !pattern.test(child.name)) throw new Error('Unexpected article path under ' + path);
  }
  return children.map(child => child.name).sort();
}

async function readArticles(dataPath) {
  const found = new Map();
  if (!dataPath) return found;
  const directoriesByCategory = await readdir(dataPath, { withFileTypes: true });
  for (const directory of directoriesByCategory) {
    if (!directory.isDirectory() || directory.isSymbolicLink() ||
        (!merchantIdPattern.test(directory.name) && !nonMerchantCategories.includes(directory.name))) {
      throw new Error('Unexpected article path under ' + dataPath);
    }
    const categoryDirectory = directory.name;
    const folder = join(dataPath, categoryDirectory);
    const names = await entries(folder, /^[a-f0-9]{32}\.json$/, false);
    if (!names.length) throw new Error('Empty article directory: ' + categoryDirectory);
    for (const name of names) {
      const id = name.slice(0, -5);
      if (found.has(id)) throw new Error('Duplicate published article ID: ' + id);
      const path = join(folder, name);
      const value = json(await regularBytes(path, maxArticleBytes), path);
      found.set(id, validateArticle(value, categoryDirectory, id));
    }
  }
  return found;
}

async function validateRepositoryMedia(mediaPath, articles) {
  const required = new Map();
  for (const article of articles.values()) {
    const scope = article.category === 'merchant' ? article.merchantId : article.category;
    for (const image of article.images) required.set([scope, article.id, image.name].join('/'), image.sha256);
  }
  if (mediaPath) {
    const scopes = await readdir(mediaPath, { withFileTypes: true });
    for (const scopeEntry of scopes) {
      const scope = scopeEntry.name;
      if (!scopeEntry.isDirectory() || scopeEntry.isSymbolicLink() ||
          (!merchantIdPattern.test(scope) && !nonMerchantCategories.includes(scope))) {
        throw new Error('Unexpected article path under ' + mediaPath);
      }
      const scopePath = join(mediaPath, scope);
      const ids = await entries(scopePath, articleIdPattern, true);
      if (!ids.length) throw new Error('Empty article media directory: ' + scope);
      for (const id of ids) {
        const path = join(scopePath, id);
        const names = await entries(path, mediaNamePattern, false);
        if (!names.length) throw new Error('Empty article media directory: ' + id);
        let combinedImageBytes = 0;
        for (const name of names) {
          const key = [scope, id, name].join('/');
          if (!required.has(key)) throw new Error('Orphan article media: ' + key);
          const bytes = await regularBytes(join(path, name), maxImageBytes);
          combinedImageBytes += bytes.length;
          if (combinedImageBytes > maxCombinedImageBytes) throw new Error('Article images exceed the combined 24 MiB limit: ' + id);
          if (sha256(bytes) !== required.get(key) || !name.endsWith('.' + await validateImage(bytes))) {
            throw new Error('Article media does not match its stored hash or format: ' + key);
          }
          required.delete(key);
        }
      }
    }
  }
  if (required.size) throw new Error('Missing article media: ' + required.keys().next().value);
}

async function validateMerchantReferences(root, articles) {
  const catalog = await loadCatalog(root);
  const merchants = new Map(catalog.map(merchant => [merchant.id, merchant]));
  const shards = new Map();
  for (const article of articles.values()) {
    if (article.category !== 'merchant') continue;
    const id = article.merchantId;
    if (!merchants.has(id)) throw new Error('Article references an unknown merchant: ' + id);
    const key = id.slice(-2);
    if (!shards.has(key)) shards.set(key, new Set());
    shards.get(key).add(id);
  }
  const shardDirectory = await directories(root, ['data', 'published', 'merchants']);
  for (const [key, ids] of shards) {
    const label = 'merchant detail shard ' + key;
    const bytes = await regularBytes(join(shardDirectory, key + '.json.gz'), 16 * 1024 * 1024);
    const detail = json(gunzipSync(bytes, { maxOutputLength: 64 * 1024 * 1024 }), label);
    object(detail, label);
    for (const id of ids) {
      const merchant = merchants.get(id);
      if (!merchantDetailMatchesCatalog(detail[id], merchant)) {
        throw new Error('Article references a missing or inconsistent merchant detail: ' + id);
      }
    }
  }
}

export async function validateArticleRepository(root) {
  root = resolve(root);
  const [dataPath, mediaPath] = await Promise.all([
    directories(root, ['data', 'articles'], true),
    directories(root, ['public', 'article-media'], true)
  ]);
  const articles = await readArticles(dataPath);
  if ([...articles.values()].some(article => article.category === 'merchant')) await validateMerchantReferences(root, articles);
  await validateRepositoryMedia(mediaPath, articles);
  return [...articles.values()].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.id.localeCompare(b.id));
}
