import { OrgOverviewView } from '@/components/overview/org-overview-view';

export default async function OrgOverviewPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  return <OrgOverviewView orgSlug={orgSlug} />;
}
