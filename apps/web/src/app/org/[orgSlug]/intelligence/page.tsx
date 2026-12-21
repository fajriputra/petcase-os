import { IntelligenceWorkspaceView } from '@/components/intelligence/intelligence-workspace-view';

export default async function IntelligencePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  return <IntelligenceWorkspaceView orgSlug={orgSlug} />;
}
