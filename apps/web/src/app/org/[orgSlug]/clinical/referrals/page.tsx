import { ReferralsRegistryView } from '@/components/clinical/referrals-registry-view';

export default async function ReferralsPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <ReferralsRegistryView orgSlug={orgSlug} />;
}
