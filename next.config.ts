import type { NextConfig } from 'next';
const config: NextConfig = {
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
