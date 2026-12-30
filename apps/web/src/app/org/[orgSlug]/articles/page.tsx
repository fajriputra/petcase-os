'use client';

import { useParams } from 'next/navigation';
import { BusinessArticlesView } from '@/components/articles/business-articles-view';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function OrgArticlesPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Artikel & Edukasi"
      permission="content.article.write"
      description={(label) =>
        `Publikasikan artikel edukasi perawatan hewan atas nama ${label.toLowerCase()} ke portal publik /guides untuk menarik pemilik anabul baru.`
      }
    >
      {({ org, user, activeBranchId }) => (
        <BusinessArticlesView org={org} user={user} activeBranchId={activeBranchId} />
      )}
    </WorkspaceShell>
  );
}
