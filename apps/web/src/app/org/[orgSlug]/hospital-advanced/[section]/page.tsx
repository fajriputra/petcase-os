import { notFound } from 'next/navigation';
import {
  HOSPITAL_ADVANCED_SECTION_META,
  type HospitalAdvancedTabId,
} from '@/components/hospital-advanced/hospital-advanced.constants';
import { HospitalAdvancedView } from '@/components/hospital-advanced/hospital-advanced-view';

function isHospitalAdvancedSection(value: string): value is HospitalAdvancedTabId {
  return value in HOSPITAL_ADVANCED_SECTION_META;
}

export default async function HospitalAdvancedSectionPage({
  params,
}: {
  params: Promise<{ orgSlug: string; section: string }>;
}) {
  const { orgSlug, section } = await params;
  if (!isHospitalAdvancedSection(section)) {
    notFound();
  }
  return <HospitalAdvancedView orgSlug={orgSlug} section={section} />;
}
