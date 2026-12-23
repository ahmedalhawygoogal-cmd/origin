import type { ReactNode } from "react";
import type { Viewport } from "next";

export const viewport: Viewport = {
  viewportFit: "cover",
};

export default function AgentLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  return <>{children}</>;
}
