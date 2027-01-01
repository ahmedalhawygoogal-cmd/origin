import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Origin — استوديو المانجا وبناء العوالم",
    short_name: "Origin",
    description:
      "استوديو عربي لبناء عالمك الخاص، وتأليف سيناريو فيلمك مشهدًا بمشهد، مع مساعدة كتابية وتخيّل بصري.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    dir: "rtl",
    lang: "ar",
    background_color: "#F8D3A0",
    theme_color: "#FAF7F2",
    icons: [
      {
        src: "/icon-192.png?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-maskable-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
