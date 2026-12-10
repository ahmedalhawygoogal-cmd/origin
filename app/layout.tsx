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
};

export const viewport: Viewport = {
  themeColor: "#F7F4ED",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${plex.variable} ${cairo.variable} ${amiri.variable} ${arefRuqaa.variable} ${lalezar.variable} ${latin.variable}`}
    >
      <body>
        <DataProvider>{children}</DataProvider>
      </body>
    </html>
  );
}
