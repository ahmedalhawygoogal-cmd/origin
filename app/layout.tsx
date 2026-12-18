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
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#FAF7F2",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

const settingsBootScript = `(() => {
  try {
    var raw = window.localStorage.getItem("origin:app-settings");
    var saved = raw ? JSON.parse(raw) : null;
    var s = saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
    var root = document.documentElement;
    var theme = (s.theme === "crimson" || s.theme === "blue" || s.theme === "dark" || s.theme === "obsidian" || s.theme === "custom")
      ? s.theme
      : "gold";
    function normHex(v, f) {
      if (typeof v !== "string") return f;
      var m = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(v.trim());
      if (!m) return f;
      var d = m[1].toLowerCase();
      if (d.length === 3) d = d[0] + d[0] + d[1] + d[1] + d[2] + d[2];
      return "#" + d;
    }
    function hexRgb(h) {
      return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    }
    function lin(c) {
      c = c / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    function lum(h) {
      var c = hexRgb(h);
      return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    }
    function cr(a, b) {
      var x = lum(a), y = lum(b);
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    }
    function mixc(a, b, w) {
      var A = hexRgb(a), B = hexRgb(b), out = "#";
      for (var i = 0; i < 3; i++) {
        var v = Math.max(0, Math.min(255, Math.round(A[i] + (B[i] - A[i]) * w)));
        out += (v < 16 ? "0" : "") + v.toString(16);
      }
      return out;
    }
    var tone = theme;
    var custom = null;
    if (theme === "obsidian") tone = "dark";
    if (theme === "custom") {
      var bg = normHex(s.customBg, "#141210");
      var acc = normHex(s.customAccent, "#C9A063");
      var darkInk = "#f7f1e6", lightInk = "#1c1917";
      var ink = cr(bg, darkInk) >= cr(bg, lightInk) ? darkInk : lightInk;
      var isDark = ink === darkInk;
      var surface = isDark ? mixc(bg, "#ffffff", 0.055) : mixc(bg, "#ffffff", 0.55);
      var paper2 = isDark ? mixc(bg, ink, 0.08) : mixc(bg, ink, 0.045);
      var surface2 = mixc(surface, ink, 0.035);
      var surface3 = mixc(surface, ink, 0.1);
      var line = mixc(bg, ink, isDark ? 0.16 : 0.12);
      var inkSoft = mixc(ink, bg, 0.24);
      var muted = inkSoft;
      var weights = [0.4, 0.34, 0.28, 0.22, 0.16, 0.1];
      for (var j = 0; j < weights.length; j++) {
        var cand = mixc(ink, bg, weights[j]);
        if (cr(cand, bg) >= 4.5 && cr(cand, surface) >= 4.5) {
          muted = cand;
          break;
        }
      }
      var accentFg = cr(acc, "#171410") >= cr(acc, "#fffdf9") ? "#171410" : "#fffdf9";
      tone = isDark ? "dark" : "gold";
      custom = {
        "--paper": bg,
        "--paper-2": paper2,
        "--bg": bg,
        "--surface": surface,
        "--surface-2": surface2,
        "--surface-3": surface3,
        "--ink": ink,
        "--ink-soft": inkSoft,
        "--line": line,
        "--line-strong": ink,
        "--fg": ink,
        "--muted": muted,
        "--accent": acc,
        "--accent-2": acc,
        "--accent-fg": accentFg,
        "--gold": acc,
        "--gold-bright": accentFg
      };
    }
    root.setAttribute("data-theme", tone);
    root.setAttribute("data-theme-preset", theme);
    if (custom) {
      for (var key in custom) {
        root.style.setProperty(key, custom[key]);
      }
    }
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
      if (vp === "desktop" && nativeVp === "mobile") {
        var scale = Math.min(1, window.screen.width / 1024).toFixed(3);
        vpMeta.setAttribute("content", "width=1024, initial-scale=" + scale);
      } else {
        vpMeta.setAttribute("content", "width=device-width, initial-scale=1");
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
        <PwaRegister />
      </body>
    </html>
  );
}
