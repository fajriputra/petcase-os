import { notFound } from 'next/navigation';
import {
  type PlatformCmsSectionId,
  PlatformCmsView,
} from '@/components/platform/platform-cms-view';

const VALID_CMS_SECTIONS: ReadonlySet<string> = new Set<PlatformCmsSectionId>([
  'articles',
  'profile',
  'landing',
  'pawrents',
  'faqs',
  'legal',
  'payments',
  'plans',
  'site',
]);

function isPlatformCmsSection(value: string): value is PlatformCmsSectionId {
  return VALID_CMS_SECTIONS.has(value);
}

export default async function PlatformCmsSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  if (!isPlatformCmsSection(section)) {
    notFound();
  }
  return <PlatformCmsView section={section} />;
}
