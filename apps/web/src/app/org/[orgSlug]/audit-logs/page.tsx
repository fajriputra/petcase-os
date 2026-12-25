'use client';

import { ShieldAlert } from 'lucide-react';
import { useParams } from 'next/navigation';
import { Alert } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { WorkspaceShell } from '@/components/workspace-shell';

export default function OrgAuditLogsPage() {
  const params = useParams<{ orgSlug: string }>();
  return (
    <WorkspaceShell
      orgSlug={params.orgSlug}
      title="Log Audit Sistem"
      description="Pemantauan log audit teknis dikelola secara terpusat oleh Pemilik SaaS."
    >
      {() => (
        <Panel>
          <Alert tone="warn">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Akses Khusus Pemilik SaaS Pawsnora</p>
                <p className="mt-1 text-xs">
                  Menu Log Audit teknis telah dipindahkan ke Konsol Pemilik SaaS agar ruang kerja
                  bisnis tetap fokus pada operasional harian. Untuk riwayat akses rekam medis
                  pasien, gunakan menu <strong>Tata Kelola &amp; SOP → Riwayat Akses Medis</strong>.
                </p>
              </div>
            </div>
          </Alert>
        </Panel>
      )}
    </WorkspaceShell>
  );
}
