import { AccountingWorkspaceView } from '@/components/accounting/accounting-workspace-view';

export default async function AccountingPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <AccountingWorkspaceView orgSlug={orgSlug} />;
}
