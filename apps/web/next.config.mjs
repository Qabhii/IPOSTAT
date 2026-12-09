/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Browser tests build and serve from their own output folder
  // (NEXT_DIST_DIR=.next-e2e) so they never share `.next` with a running
  // `next dev`, which rewrites it and breaks a concurrent `next start`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  transpilePackages: ["@ipo-stat/ui", "@ipo-stat/contracts"],
};

export default nextConfig;
