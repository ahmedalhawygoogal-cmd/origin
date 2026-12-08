import { StudioShell } from "@/components/studio/studio-shell";

export default async function ProjectLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  return <StudioShell projectId={projectId}>{children}</StudioShell>;
}
