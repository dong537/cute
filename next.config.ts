import type { NextConfig } from 'next';
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
const config: NextConfig = {
  basePath,
  trailingSlash: Boolean(basePath),
  devIndicators: false,
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: { root: process.cwd() },
  async rewrites() {
    return [{
      source: '/sitemap-:group(pages|merchants|articles|submissions)-:page(\\d+).xml',
      destination: '/sitemaps/:group/:page.xml',
    }];
  },
};
export default config;
