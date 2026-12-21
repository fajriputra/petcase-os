'use client';

import { ShieldAlert } from 'lucide-react';
import { EmptyState } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';

export function TabAccessDenied() {
  return (
    <Panel>
      <EmptyState
        icon={<ShieldAlert className="h-5 w-5" aria-hidden="true" />}
        title="Tidak ada tab yang dapat diakses"
        description="Peran Anda pada cabang aktif belum memiliki izin untuk membuka tab pada halaman ini."
      />
    </Panel>
  );
}
