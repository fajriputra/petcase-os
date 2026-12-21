import { HospitalAdvancedView } from '@/components/hospital-advanced/hospital-advanced-view';

export default async function HospitalAdvancedPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  return <HospitalAdvancedView orgSlug={orgSlug} />;
}
