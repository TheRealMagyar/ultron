import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  outputFileTracingRoot: import.meta.dirname,
  // Pictures are not resized on the server, so the platform-specific sharp can be left out of the package.
  // Server actions are forms, files do not come through them.
  // Chat apps read the preview from the page head, so it must always be there.
  htmlLimitedBots: /.*/,
  experimental: { serverActions: { bodySizeLimit: '256kb' } },
  images: { unoptimized: true },
  outputFileTracingExcludes: { '*': ['node_modules/sharp/**', 'node_modules/@img/**'] },
  serverExternalPackages: ['pg', 'minio', 'nodemailer'],
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
      ],
    }];
  },
};

export default config;
