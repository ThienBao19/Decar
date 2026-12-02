/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co' },
      { protocol: 'https', hostname: '**.r2.cloudflarestorage.com' },
      { protocol: 'https', hostname: '**.amazonaws.com' },
      { protocol: 'https', hostname: 'avatars.githubusercontent.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: 'cdn.imagin.studio' },
    ],
  },
  // 3D assets are linked with ?v=<output hash> (scripts/models/lib.mjs), so a versioned
  // URL never changes content and browsers and the CDN can keep it for a year
  // The procedural builder was retired for Builder 2.0
  async redirects() {
    return [{ source: '/builder/classic', destination: '/builder', permanent: true }]
  },
  async headers() {
    const immutable = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }]
    const versioned = [{ type: 'query', key: 'v' }]
    return [
      { source: '/models/:file*', has: versioned, headers: immutable },
      { source: '/environments/:file*', has: versioned, headers: immutable },
    ]
  },
}

export default nextConfig
