import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Tirpin",
    short_name: "Tirpin",
    description: "둘이 함께 만드는 여행 일정",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    icons: [
      { src: "/home-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/home-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/home-icon/512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
