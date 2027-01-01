import type { Metadata, Viewport } from "next";
import {
  Amiri,
  Aref_Ruqaa,
  Cairo,
  IBM_Plex_Sans_Arabic,
  Inter,
  Lalezar,
} from "next/font/google";
import "./globals.css";
import { DataProvider } from "@/lib/data";
import PwaRegister from "@/components/pwa-register";
import { PageTransition } from "@/components/page-transition";
import { SettingsApplier } from "@/components/settings-applier";
import { FloatingActionPocket } from "@/components/agent/floating-action-pocket";

/* Primary UI face: the only Arabic family that preloads, so the first paint is
   never blocked by calligraphy files. */
const plex = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  /* Two weights only: every extra weight is one more forced font download. */
  weight: ["400", "700"],
  variable: "--font-plex",
  display: "swap",
  preload: true,
});

/* Modern UI face, used as the default script font. Loaded on first use. */
const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  variable: "--font-cairo",
  display: "swap",
  preload: false,
});

/* Literary naskh, for prose and dialogue. */
const amiri = Amiri({
  subsets: ["arabic"],
  weight: ["400"],
  variable: "--font-amiri",
  display: "swap",
  preload: false,
});

/* Calligraphic ruqaa. */
const arefRuqaa = Aref_Ruqaa({
  subsets: ["arabic"],
  weight: ["400"],
  variable: "--font-aref",
  display: "swap",
  preload: false,
});

/* Bold manga lettering for headings and narration. */
const lalezar = Lalezar({
  subsets: ["arabic"],
  weight: "400",
  variable: "--font-lalezar",
  display: "swap",
  preload: false,
});

const latin = Inter({
  subsets: ["latin"],
  variable: "--font-latin",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: "Origin — استوديو بناء العوالم",
    template: "%s · Origin",
  },
  description:
    "استوديو عربي لبناء عالمك الخاص، وتأليف سيناريو فيلمك مشهدًا بمشهد، مع مساعدة كتابية وتخيّل بصري.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Origin",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", sizes: "any" },
      { url: "/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png?v=2", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico?v=2",
    apple: [
      { url: "/icons/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FAF7F2" },
    { media: "(prefers-color-scheme: dark)", color: "#141312" },
  ],
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const settingsBootScript = `(() => {
  try {
    var raw = window.localStorage.getItem("origin:app-settings");
    var saved = raw ? JSON.parse(raw) : null;
    var s = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    var root = document.documentElement;
    var themeMap = { gold: "gold", crimson: "crimson", blue: "blue", dark: "dark", warm: "gold", crisp: "gold" };
    var theme = themeMap[s.theme] || "gold";
    root.setAttribute("data-theme", theme);
    var style = s.uiStyle === "comic" ? "comic" : "soft";
    root.setAttribute("data-style", style);
    var motion = (s.motionStrength === "none" || s.motionStrength === "medium" || s.motionStrength === "extra")
      ? s.motionStrength
      : (s.reduceMotion === true ? "none" : "medium");
    root.setAttribute("data-motion", motion);
    var motionType = (s.motionType === "slide" || s.motionType === "fade" || s.motionType === "zoom" || s.motionType === "spring")
      ? s.motionType
      : "slide";
    root.setAttribute("data-motion-type", motionType);
    root.setAttribute("data-wide-landscape", s.wideLandscape === true ? "true" : "false");
    var nativeVp = window.screen.width < 768 ? "mobile" : "desktop";
    var vp = (s.viewportMode === "mobile" || s.viewportMode === "desktop") ? s.viewportMode : nativeVp;
    root.setAttribute("data-viewport-mode", vp);
    root.setAttribute("data-viewport-forced", vp !== nativeVp ? "true" : "false");
    var vpMeta = document.querySelector('meta[name="viewport"]');
    if (vpMeta) {
      // Keep viewport-fit=cover when the route asks for it (e.g. /agent), so
      // safe-area env() values stay valid on phones with gesture bars.
      var vpFit = /viewport-fit=cover/.test(vpMeta.getAttribute("content") || "")
        ? ", viewport-fit=cover"
        : "";
      if (vp === "desktop" && nativeVp === "mobile") {
        var scale = Math.min(1, window.screen.width / 1024).toFixed(3);
        vpMeta.setAttribute("content", "width=1024, initial-scale=" + scale + vpFit);
      } else {
        vpMeta.setAttribute("content", "width=device-width, initial-scale=1" + vpFit);
      }
    }
    root.removeAttribute("data-reduce-motion");
    var fonts = {
      modern: "var(--font-cairo)",
      literary: "var(--font-amiri)",
      ruqaa: "var(--font-aref)",
      manga: "var(--font-lalezar)",
      plex: "var(--font-plex)"
    };
    var sizes = { small: "14px", normal: "15.5px", large: "18px" };
    var heights = { compact: "24px", comfortable: "27px" };
    root.style.setProperty("--notebook-font", fonts[s.notebookFont] || fonts.modern);
    root.style.setProperty("--notebook-font-size", sizes[s.notebookFontSize] || sizes.normal);
    root.style.setProperty("--notebook-line-height", heights[s.notebookLineSpacing] || heights.comfortable);
    root.style.setProperty("--notebook-ruled", s.notebookRuledLines === false ? "0" : "1");
  } catch (e) {}
})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${plex.variable} ${cairo.variable} ${amiri.variable} ${arefRuqaa.variable} ${lalezar.variable} ${latin.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: settingsBootScript }} />
      </head>
      <body>
        <DataProvider>
          <PageTransition>{children}</PageTransition>
        </DataProvider>
        <SettingsApplier />
        <FloatingActionPocket />
        <PwaRegister />
      </body>
    </html>
  );
}
