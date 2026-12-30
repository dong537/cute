import { sitemapIndexEntries, sitemapXml } from '@/lib/public-sitemaps';

export async function GET() {
  return sitemapXml('sitemapindex', await sitemapIndexEntries());
}
