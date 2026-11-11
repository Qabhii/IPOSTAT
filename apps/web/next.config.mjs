/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@ipo-stat/ui", "@ipo-stat/contracts"],
};

export default nextConfig;
