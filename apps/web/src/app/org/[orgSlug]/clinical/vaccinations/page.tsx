import { VaccinationsRegistryView } from '@/components/clinical/vaccinations-registry-view';

export default async function VaccinationsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  return <VaccinationsRegistryView orgSlug={orgSlug} />;
}
