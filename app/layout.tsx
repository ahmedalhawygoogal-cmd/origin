import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import "./globals.css";
import { DataProvider } from "@/lib/data";

const arabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-arabic",
  display: "swap",
});

const latin = Inter({
  subsets: ["latin"],
  variable: "--font-latin",
  display: "swap",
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
  themeColor: "#07080b",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      className={`${arabic.variable} ${latin.variable}`}
    >
      <body>
        <DataProvider>{children}</DataProvider>
      </body>
    </html>
  );
}
