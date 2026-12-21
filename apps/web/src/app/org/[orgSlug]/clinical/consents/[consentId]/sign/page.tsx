import { ConsentSignCanvasView } from '@/components/clinical/consent-sign-canvas-view';

export default async function ConsentSignPage({
  params,
}: {
  params: Promise<{ orgSlug: string; consentId: string }>;
}) {
  const { orgSlug, consentId } = await params;
  return <ConsentSignCanvasView orgSlug={orgSlug} consentId={consentId} />;
}
