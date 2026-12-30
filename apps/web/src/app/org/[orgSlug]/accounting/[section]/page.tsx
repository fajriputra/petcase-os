import { notFound } from 'next/navigation';
import {
  ACCOUNTING_SECTION_META,
  type AccountingTabId,
} from '@/components/accounting/accounting.constants';
import { AccountingWorkspaceView } from '@/components/accounting/accounting-workspace-view';

function isAccountingSection(value: string): value is AccountingTabId {
  return value in ACCOUNTING_SECTION_META;
}

export default async function AccountingSectionPage({
  params,
}: {
  params: Promise<{ orgSlug: string; section: string }>;
}) {
  const { orgSlug, section } = await params;
  if (!isAccountingSection(section)) {
    notFound();
  }
  return <AccountingWorkspaceView orgSlug={orgSlug} section={section} />;
}
