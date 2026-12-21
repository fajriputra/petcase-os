'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { apiRequest } from '@/lib/api-client';
import { SURGERY_STATUS_META, SURGERY_STEPS } from './surgery.constants';
import type { SurgeryDetailItem } from './surgery.types';
import { SurgeryAnesthesiaCard } from './surgery-anesthesia-card';
import { SurgeryNotesRecoveryCard } from './surgery-notes-recovery-card';

export function SurgeryDetailWorkspace({
  orgId,
  branchId,
  surgeryId,
  canManage,
  canOperate,
  canAnesthesia,
}: {
  orgId: string;
  branchId: string | undefined;
  surgeryId: string;
  canManage: boolean;
  canOperate: boolean;
  canAnesthesia: boolean;
}) {
  const qc = useQueryClient();
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['surgery-detail', orgId, surgeryId],
    queryFn: async () =>
      (
        await apiRequest<SurgeryDetailItem>(`/surgeries/${surgeryId}`, {
          organizationId: orgId,
          branchId,
        })
      ).data,
  });

  const refresh = async () => {
    setErrMsg(null);
    await qc.invalidateQueries({ queryKey: ['surgery-detail', orgId, surgeryId] });
  };

  const preOpChecklistMut = useMutation({
    mutationFn: async () => {
      await apiRequest(`/surgeries/${surgeryId}/checklists`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          phase: 'PRE_OP',
          items_json: { fasting_confirmed: true, identity_verified: true, equipment_ready: true },
        },
      });
    },
    onSuccess: refresh,
    onError: (e: Error) => setErrMsg(e.message),
  });

  const startMut = useMutation({
    mutationFn: async (version: number) => {
      await apiRequest(`/surgeries/${surgeryId}/start`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version },
      });
    },
    onSuccess: refresh,
    onError: (e: Error) => setErrMsg(e.message),
  });

  const completeMut = useMutation({
    mutationFn: async (version: number) => {
      await apiRequest(`/surgeries/${surgeryId}/complete`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: { version },
      });
    },
    onSuccess: refresh,
    onError: (e: Error) => setErrMsg(e.message),
  });

  const s = detailQuery.data;
  if (detailQuery.isLoading || !s) {
    return <p className="text-sm text-ink-soft">Memuat detail pembedahan…</p>;
  }

  const meta = SURGERY_STATUS_META[s.status] ?? { label: s.status, tone: 'neutral' as const };
  const isFrozen = s.status === 'COMPLETED' || s.status === 'CANCELLED';

  return (
    <div className="space-y-6">
      {errMsg && <Alert tone="danger">{errMsg}</Alert>}

      <Panel
        title={`${s.procedure_name} — ${s.pet_name ?? s.pet_id}`}
        description={`Daftar periksa: ${s.checklists.length} · Persetujuan ditandatangani: ${s.signed_consents_count ?? 0}`}
        actions={
          <>
            <Badge tone={meta.tone}>{meta.label}</Badge>
            {isFrozen && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-forest-700">
                <Lock className="h-3.5 w-3.5" /> Catatan Terkunci
              </span>
            )}
          </>
        }
      >
        <div className="mb-4 flex flex-wrap gap-1.5">
          {SURGERY_STEPS.map((label) => (
            <span
              key={label}
              className="rounded-full border border-line bg-paper-deep/70 px-3 py-1 text-xs text-ink-soft"
            >
              {label}
            </span>
          ))}
        </div>

        {!isFrozen && (
          <div className="flex flex-wrap gap-2">
            {canManage && ['REQUESTED', 'SCHEDULED', 'PREPARATION'].includes(s.status) && (
              <Button
                size="sm"
                variant="secondary"
                loading={preOpChecklistMut.isPending}
                onClick={() => preOpChecklistMut.mutate()}
              >
                Lengkapi Periksa Pra-Op
              </Button>
            )}
            {canOperate && ['REQUESTED', 'SCHEDULED', 'PREPARATION'].includes(s.status) && (
              <Button
                size="sm"
                loading={startMut.isPending}
                onClick={() => startMut.mutate(s.version)}
              >
                Mulai Pembedahan
              </Button>
            )}
            {canOperate && ['IN_PROGRESS', 'RECOVERY'].includes(s.status) && (
              <Button
                size="sm"
                loading={completeMut.isPending}
                onClick={() => completeMut.mutate(s.version)}
              >
                Selesaikan & Kunci Catatan
              </Button>
            )}
          </div>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SurgeryAnesthesiaCard
          surgery={s}
          orgId={orgId}
          branchId={branchId}
          canAnesthesia={canAnesthesia}
          isFrozen={isFrozen}
          onSaved={refresh}
          onError={setErrMsg}
        />
        <SurgeryNotesRecoveryCard
          surgery={s}
          orgId={orgId}
          branchId={branchId}
          canOperate={canOperate}
          isFrozen={isFrozen}
          onSaved={refresh}
          onError={setErrMsg}
        />
      </div>
    </div>
  );
}
