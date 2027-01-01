import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Рендеры главной (эмаль, золото) отдаются с качеством 90: при стандартных 75 на градиентах видна «лесенка».
  images: { qualities: [75, 90] },
  // Портфолио ArtStudio — отдельная статичная страница в public/artdevstudio, с сервисом не связана.
  async rewrites() {
    // uniMUNs на своём поддомене (mun.unihelper.net): адреса без /muns ведут на страницы /muns/…
    // Служебные пути (_next, api, вход, ассеты) и уже полные /muns/… не трогаем.
    const munHost = [{ type: "host" as const, value: "mun\\.unihelper\\.net" }];
    return {
      beforeFiles: [
        { source: "/", has: munHost, destination: "/muns" },
        { source: "/:path((?!muns(?:/|$)|_next/|api/|login|auth/|quiz|dashboard|events|assistant|activities|privacy|icon|apple-icon|favicon|opengraph-image|robots|sitemap|landing/|flags/|e/|[^?]*\\.[a-z0-9]{2,5}$).*)", has: munHost, destination: "/muns/:path" },
      ],
      afterFiles: [{ source: "/artdevstudio", destination: "/artdevstudio/index.html" }],
      fallback: [],
    };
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
