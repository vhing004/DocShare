/** @type {import('next').NextConfig} */
const nextConfig = {
  // Proxy API calls sang Django trong dev — tránh CORS
  async rewrites() {
    return [
      {
        source: '/api/backend/:path*',
        destination: `${process.env.API_INTERNAL_URL || 'http://api:8000'}/api/:path*`,
      },
    ]
  },

  // Cho phép load ảnh từ MinIO và Cloudflare R2
  images: {
    remotePatterns: [
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '9000',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: '*.r2.cloudflarestorage.com',
        pathname: '/**',
      },
    ],
  },

  typescript: {
    ignoreBuildErrors: false,
  },

  eslint: {
    ignoreDuringBuilds: false,
  },
}

export default nextConfig
