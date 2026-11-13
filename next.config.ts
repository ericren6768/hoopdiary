import type { NextConfig } from "next";
import { version } from './package.json';
import withPWA from '@ducanh2912/next-pwa';

const nextConfig: NextConfig = {
  compress: false,
  allowedDevOrigins: process.env.DEV_ALLOWED_ORIGINS?.split(',').map(origin => origin.trim()).filter(Boolean) ?? [],
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
        pathname: '/vi/**',
      },
      {
        protocol: 'https',
        hostname: new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://example.supabase.co').hostname,
        pathname: '/storage/v1/object/public/avatars/**',
      },
    ],
  },
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
  },
  turbopack: {},
};

const pwaConfig = {
  dest: 'public',
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: false,
  reloadOnOnline: false,
  workboxOptions: {
    disableDevLogs: true,
    // Cache Next.js static assets aggressively (content-hashed, safe to cache forever)
    runtimeCaching: [
      {
        urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
        handler: 'CacheFirst' as const,
        options: { cacheName: 'google-fonts', expiration: { maxEntries: 10, maxAgeSeconds: 365 * 24 * 60 * 60 } },
      },
      {
        urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|ico)$/i,
        handler: 'CacheFirst' as const,
        options: { cacheName: 'images', expiration: { maxEntries: 64, maxAgeSeconds: 30 * 24 * 60 * 60 } },
      },
    ],
  },
};

export default process.env.NODE_ENV === 'development' ? nextConfig : withPWA(pwaConfig)(nextConfig);
