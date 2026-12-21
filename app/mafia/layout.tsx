import type { Viewport } from "next";

export const viewport: Viewport = {
  themeColor: "#070B12",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function MafiaLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <div className="min-h-dvh w-full bg-[#070B12]">{children}</div>;
}
