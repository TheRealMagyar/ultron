import type { NextConfig } from 'next';

const config: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  outputFileTracingRoot: import.meta.dirname,
  // Small pictures for the phone app are made by the WebAssembly version of sharp, which runs on every platform.
  // Server actions are forms, files do not come through them.
  // Chat apps read the preview from the page head, so it must always be there.
  htmlLimitedBots: /.*/,
  experimental: { serverActions: { bodySizeLimit: '256kb' } },
  images: { unoptimized: true },
  outputFileTracingExcludes: { '*': ['node_modules/@img/sharp-l*/**', 'node_modules/@img/sharp-darwin*/**', 'node_modules/@img/sharp-win32*/**'] },
  outputFileTracingIncludes: { '/api/app/thumb': ['node_modules/@img/sharp-wasm32/**', 'node_modules/@emnapi/runtime/**'] },
  serverExternalPackages: ['pg', 'minio', 'nodemailer', 'sharp'],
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
