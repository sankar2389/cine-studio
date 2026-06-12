const { composePlugins, withNx } = require("@nx/next");
const withPWA = require("next-pwa")({
  dest: "public",
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === "development",
});

/** @type {import('@nx/next/plugins/with-nx').WithNxOptions} */
const nextConfig = {
  reactStrictMode: true,
  nx: { svgr: false },
  images: {
    remotePatterns: [
      { protocol: "http", hostname: "localhost" },
      { protocol: "https", hostname: "**" },
    ],
  },
  experimental: { serverActions: { bodySizeLimit: "50mb" } },
};

module.exports = composePlugins(withNx)(withPWA(nextConfig));
