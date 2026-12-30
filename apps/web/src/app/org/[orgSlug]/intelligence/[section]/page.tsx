import { notFound } from 'next/navigation';
import {
  INTELLIGENCE_SECTION_META,
  type IntelligenceTabId,
} from '@/components/intelligence/intelligence.constants';
import { IntelligenceWorkspaceView } from '@/components/intelligence/intelligence-workspace-view';

function isIntelligenceSection(value: string): value is IntelligenceTabId {
  return value in INTELLIGENCE_SECTION_META;
}

export default async function IntelligenceSectionPage({
  params,
}: {
  params: Promise<{ orgSlug: string; section: string }>;
}) {
  const { orgSlug, section } = await params;
  if (!isIntelligenceSection(section)) {
    notFound();
  }
  return <IntelligenceWorkspaceView orgSlug={orgSlug} section={section} />;
}
