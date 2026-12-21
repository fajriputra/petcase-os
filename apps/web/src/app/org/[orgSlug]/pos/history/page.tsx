import { PosSalesHistoryView } from '@/components/pos/pos-sales-history-view';

export default async function PosHistoryPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <PosSalesHistoryView orgSlug={orgSlug} />;
}
