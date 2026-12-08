const createNextIntlPlugin = require('next-intl/plugin');

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/**
 * Hosts that serve stored files (BUNNY_CDN_BASE, the library base, the media Worker), so
 * next/image accepts them when they are not *.b-cdn.net (e.g. the HostBrr public site).
 */
const storageImageHosts = [
  process.env.BUNNY_CDN_BASE,
  process.env.NEXT_PUBLIC_BUNNY_CDN_BASE,
  process.env.BUNNY_LIBRARY_CDN_BASE,
  process.env.NEXT_PUBLIC_BUNNY_LIBRARY_CDN_BASE,
  process.env.NEXT_PUBLIC_MEDIA_BASE_URL,
]
  .map((value) => {
    try {
      return value ? new URL(value) : null;
    } catch {
      return null;
    }
  })
  .filter((url) => url && url.protocol === 'https:' && !url.hostname.endsWith('.b-cdn.net'))
  .map((url) => url.hostname)
  .filter((hostname, i, all) => all.indexOf(hostname) === i)
  .map((hostname) => ({ protocol: 'https', hostname, port: '' }));

/** Legacy `/admin/dashboard/*` (+ bare `/dashboard/*`) → SPA `/admin?view=…`. MFA setup stays a real page. */
const adminSpaRedirects = [
  { source: '/admin/dashboard', destination: '/admin?view=dashboard', permanent: false },
  { source: '/admin/dashboard/channel-requests', destination: '/admin?view=channel-reviews', permanent: false },
  { source: '/admin/dashboard/business-pages', destination: '/admin?view=business-pages', permanent: false },
  { source: '/admin/dashboard/ads-reviews', destination: '/admin?view=ads-reviews', permanent: false },
  {
    source: '/admin/dashboard/ads-analytics',
    destination: '/admin?view=ads-reviews&tab=analytics',
    permanent: false,
  },
  { source: '/admin/dashboard/ads-advertisers', destination: '/admin?view=ads-advertisers', permanent: false },
  { source: '/admin/dashboard/admin-users', destination: '/admin?view=administrators', permanent: false },
  { source: '/admin/dashboard/sessions', destination: '/admin?view=sessions', permanent: false },
  { source: '/admin/dashboard/audit-logs', destination: '/admin?view=audit', permanent: false },
  // Bare /dashboard/* dead ends from the old layout (missing /admin prefix)
  { source: '/dashboard', destination: '/admin?view=dashboard', permanent: false },
  { source: '/dashboard/channel-requests', destination: '/admin?view=channel-reviews', permanent: false },
  { source: '/dashboard/business-pages', destination: '/admin?view=business-pages', permanent: false },
  { source: '/dashboard/ads-reviews', destination: '/admin?view=ads-reviews', permanent: false },
  {
    source: '/dashboard/ads-analytics',
    destination: '/admin?view=ads-reviews&tab=analytics',
    permanent: false,
  },
  { source: '/dashboard/ads-advertisers', destination: '/admin?view=ads-advertisers', permanent: false },
  { source: '/dashboard/admin-users', destination: '/admin?view=administrators', permanent: false },
  { source: '/dashboard/sessions', destination: '/admin?view=sessions', permanent: false },
  { source: '/dashboard/audit-logs', destination: '/admin?view=audit', permanent: false },
  { source: '/dashboard/mfa-setup', destination: '/admin/dashboard/mfa-setup', permanent: false },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  async redirects() {
    return adminSpaRedirects;
  },

  // Optional local-development proxy. Keep browser calls relative (/api/*) so
  // cookies remain same-origin while requests are forwarded to the remote API.
  async rewrites() {
    const apiProxyOrigin = process.env.API_PROXY_ORIGIN?.replace(/\/$/, '');

    if (!apiProxyOrigin) return [];

    return {
      beforeFiles: [
        {
          source: '/api/:path*',
          destination: `${apiProxyOrigin}/api/:path*`,
        },
      ],
    };
  },

  // Enable headers for WASM and model files
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,PATCH,DELETE,OPTIONS' },
          { key: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization, X-Requested-With' },
          { key: 'Access-Control-Max-Age', value: '86400' },
        ],
      },
      {
        source: '/models/:path*',
        headers: [
          {
            key: 'Cross-Origin-Embedder-Policy',
            value: 'require-corp',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/onnx/:path*',
        headers: [
          {
            key: 'Cross-Origin-Embedder-Policy',
            value: 'require-corp',
          },
          {
            key: 'Cross-Origin-Opener-Policy',
            value: 'same-origin',
          },
        ],
      },
    ];
  },
  experimental: {
    scrollRestoration: true,
  },
  serverExternalPackages: [
    '@xenova/transformers',
    'onnxruntime-node',
    'sharp',
    '@tensorflow/tfjs',
    '@tensorflow/tfjs-backend-cpu',
    'nsfwjs',
    'fluent-ffmpeg',
    'ffmpeg-static',
    'ffprobe-static',
    '@prisma/client',
    'ssh2-sftp-client',
    'ssh2',
  ],
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals.push({
        '@xenova/transformers': 'commonjs @xenova/transformers',
        'onnxruntime-node': 'commonjs onnxruntime-node',
        sharp: 'commonjs sharp',
        '@tensorflow/tfjs': 'commonjs @tensorflow/tfjs',
        '@tensorflow/tfjs-backend-cpu': 'commonjs @tensorflow/tfjs-backend-cpu',
        nsfwjs: 'commonjs nsfwjs',
        'fluent-ffmpeg': 'commonjs fluent-ffmpeg',
        'ffmpeg-static': 'commonjs ffmpeg-static',
        'ffprobe-static': 'commonjs ffprobe-static',
        'ssh2-sftp-client': 'commonjs ssh2-sftp-client',
        ssh2: 'commonjs ssh2',
      });
    }

    config.module.rules.push({
      test: /\.node$/,
      use: 'node-loader',
    });

    config.module.rules.push({
      test: /\.html$/,
      loader: 'ignore-loader',
    });

    // Tested reducing this to allow parallel dev compiles (both unlimited and a
    // moderate value of 4): on this machine's available RAM it made cold route
    // compiles slower (37-47s vs 19s), not faster, from swap thrashing. Keep it
    // serial in both dev and prod until more memory headroom is confirmed.
    config.parallelism = 1;

    return config;
  },
  excludeDefaultMomentLocales: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
    dirs: ['src', 'app', 'pages', 'components', 'lib', 'hooks'],
  },
  serverRuntimeConfig: {
    maxFileSize: 10 * 1024 * 1024,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.b-cdn.net',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
        port: '',
      },
      {
        protocol: 'https',
        hostname: 'platform-lookaside.fbsbx.com',
        port: '',
      },
      ...storageImageHosts,
    ],
  },
};

module.exports = withNextIntl(nextConfig);
