import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Портфолио ArtStudio — отдельная статичная страница в public/artdevstudio, с сервисом не связана.
  async rewrites() {
    return [{ source: "/artdevstudio", destination: "/artdevstudio/index.html" }];
  },
  async headers() {
    return [
      {
        source: "/artdevstudio/:dir(img|models|js|fonts|voice)/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
};

export default nextConfig;
