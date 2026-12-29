import { createHash, timingSafeEqual } from 'node:crypto';
import { createPublishedArticle, type PublishedArticleInput } from '@/lib/article-submissions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const maximumBodyBytes = 100_000;
const maximumTextLength = 40_000;
const rateLimitWindowMs = 60 * 60 * 1000;
const rateLimitPerCredential = 20;
const credentials = [1, 2, 3];
const rateLimits = new Map<number, { resetsAt: number; count: number }>();
const textControls = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/;

function response(status: number, body: Record<string, unknown>, headers?: Record<string, string>) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

function configuredCredentials() {
  return credentials.flatMap(slot => {
    const hash = process.env[`ARTICLE_UPLOAD_KEY_${slot}_SHA256`];
    return hash && /^[a-f0-9]{64}$/.test(hash) ? [{ slot, digest: Buffer.from(hash, 'hex') }] : [];
  });
}

function authenticate(request: Request, keys: ReturnType<typeof configuredCredentials>) {
  const authorization = request.headers.get('authorization') ?? '';
  const match = /^Bearer ([A-Za-z0-9_-]{40,100})$/i.exec(authorization);
  if (!match) return null;
  const digest = createHash('sha256').update(match[1]).digest();
  return keys.find(key => timingSafeEqual(digest, key.digest))?.slot ?? null;
}

function validText(value: unknown, maximum: number, required: boolean): value is string {
  return typeof value === 'string' && value.length <= maximum && !textControls.test(value) && (!required || Boolean(value.trim()));
}

function parseArticle(value: unknown): PublishedArticleInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !['title', 'summary', 'author', 'sections'].includes(key))) return null;
  if (!validText(input.title, 160, true) || !validText(input.summary, 500, true)
    || !(input.author === undefined || validText(input.author, 80, false))
    || !Array.isArray(input.sections) || input.sections.length < 1 || input.sections.length > 12) return null;
  let textLength = input.title.length + input.summary.length + (typeof input.author === 'string' ? input.author.length : 0);
  const sections: PublishedArticleInput['sections'] = [];
  for (const rawSection of input.sections) {
    if (!rawSection || typeof rawSection !== 'object' || Array.isArray(rawSection)) return null;
    const section = rawSection as Record<string, unknown>;
    if (Object.keys(section).some(key => !['heading', 'paragraphs'].includes(key))
      || !validText(section.heading, 100, true)
      || !Array.isArray(section.paragraphs) || section.paragraphs.length < 1 || section.paragraphs.length > 12
      || !section.paragraphs.every(paragraph => validText(paragraph, 5000, true))) return null;
    textLength += section.heading.length + section.paragraphs.reduce((length, paragraph) => length + paragraph.length, 0);
    sections.push({ heading: section.heading.trim(), paragraphs: section.paragraphs.map(paragraph => paragraph.trim()) });
  }
  if (textLength > maximumTextLength) return null;
  return { title: input.title.trim(), summary: input.summary.trim(), author: typeof input.author === 'string' ? input.author.trim() : '', sections };
}

function retryAfter(slot: number) {
  const now = Date.now();
  const current = rateLimits.get(slot);
  if (!current || now >= current.resetsAt) {
    rateLimits.set(slot, { resetsAt: now + rateLimitWindowMs, count: 1 });
    return 0;
  }
  if (current.count >= rateLimitPerCredential) return Math.ceil((current.resetsAt - now) / 1000);
  current.count++;
  return 0;
}

async function readJson(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError('Request body is missing');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return { oversized: false, value: JSON.parse(text + decoder.decode()) } as const;
      bytes += value.byteLength;
      if (bytes > maximumBodyBytes) return { oversized: true } as const;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    // Error responses should not wait for the caller to finish an abandoned upload.
    void reader.cancel().catch(() => undefined);
  }
}

export async function POST(request: Request) {
  // The production Node listener is loopback-only. The reverse proxy sets this header from the actual connection.
  if (process.env.NODE_ENV === 'production' && request.headers.get('x-forwarded-proto') !== 'https') {
    return response(403, { error: 'Article uploads require HTTPS' });
  }
  const keys = configuredCredentials();
  if (!keys.length) return response(503, { error: 'Article upload is not configured' });
  const slot = authenticate(request, keys);
  if (slot === null) return response(401, { error: 'A valid bearer credential is required' }, { 'WWW-Authenticate': 'Bearer' });
  const wait = retryAfter(slot);
  if (wait) return response(429, { error: 'Upload limit exceeded. Try again later.' }, { 'Retry-After': String(wait) });
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return response(415, { error: 'Content-Type must be application/json' });
  }
  const requestKey = request.headers.get('idempotency-key');
  if (requestKey !== null && !/^[A-Za-z0-9._-]{1,128}$/.test(requestKey)) {
    return response(400, { error: 'Idempotency-Key must contain 1 to 128 URL-safe characters or periods' });
  }
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > maximumBodyBytes) return response(413, { error: 'Article payload is too large' });
  let value: unknown;
  try {
    const body = await readJson(request);
    if (body.oversized) return response(413, { error: 'Article payload is too large' });
    value = body.value;
  } catch {
    return response(400, { error: 'A JSON article payload is required' });
  }
  const article = parseArticle(value);
  if (!article) return response(400, { error: 'Article fields do not match the upload format' });
  try {
    const published = createPublishedArticle(article, requestKey === null ? null : `${slot}:${requestKey}`);
    if (published.status === 'conflict') return response(409, { error: 'Idempotency-Key already has different content' });
    const { id, publishedAt } = published.article;
    return response(published.status === 'created' ? 201 : 200, { id, publishedAt, url: `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/submissions/${id}` });
  } catch (error) {
    console.error('Article store write failed', error instanceof Error ? error.message : 'Unknown error');
    return response(503, { error: 'Article could not be stored. Try again later.' });
  }
}
