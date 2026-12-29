import type { NextConfig } from 'next';
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';
const config: NextConfig = {
  basePath,
  trailingSlash: Boolean(basePath),
  async redirects() {
    return [
      {
        source:
          '/:area(articles|methodology|regions|news|products)/:path*',
        destination: '/',
        permanent: false,
      },
    ];
  },
  devIndicators: false,
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: { root: process.cwd() },
};
export default config;
