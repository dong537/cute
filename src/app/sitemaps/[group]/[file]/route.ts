import { sitemapUrlEntries, sitemapXml } from '@/lib/public-sitemaps';

export async function GET(_request: Request, { params }: { params: Promise<{ group: string; file: string }> }) {
  const { group, file } = await params;
  const entries = await sitemapUrlEntries(group, file);
  return entries.length ? sitemapXml('urlset', entries) : new Response(null, { status: 404 });
}
