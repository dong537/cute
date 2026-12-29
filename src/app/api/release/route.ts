import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  try {
    const commit = (await readFile(join(process.cwd(), '.release-commit'), 'utf8')).trim();
    if (/^[a-f0-9]{40}$/.test(commit)) return Response.json({ commit }, { headers });
  } catch {
    // A server without a readable marker cannot attest to a release.
  }
  return Response.json({ error: 'Release marker unavailable' }, { status: 503, headers });
}
