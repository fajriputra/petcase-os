'use client';

import { useParams } from 'next/navigation';
import { BranchStorefrontView } from '@/components/public/branch-storefront-view';

export default function BranchStorefrontPage() {
  const params = useParams<{ orgSlug: string; branchCode: string }>();
  return <BranchStorefrontView orgSlug={params.orgSlug} branchCode={params.branchCode} />;
}
