import { DischargesRegistryView } from '@/components/clinical/discharges-registry-view';

export default async function DischargesPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <DischargesRegistryView orgSlug={orgSlug} />;
}
