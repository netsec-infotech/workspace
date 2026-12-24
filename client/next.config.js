/** @type {import('next').NextConfig} */
const backendUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/$/, '');

const nextConfig = {
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${backendUrl}/api/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/employee/attendance',
        destination: '/hrms/attendance',
        permanent: false,
      },
      {
        source: '/employee',
        destination: '/',
        permanent: false,
      },
      {
        source: '/employee/my-tasks',
        destination: '/team/my-tasks',
        permanent: false,
      },
      {
        source: '/employee/my-projects',
        destination: '/projects',
        permanent: false,
      },
      {
        source: '/employee/my-calendar',
        destination: '/calendar',
        permanent: false,
      },
    ];
  },
};

module.exports = nextConfig;
