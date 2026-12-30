'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import { APPROVAL_TARGET_TYPE_OPTIONS } from './governance.constants';
import type { ApprovalWorkflowItem, GovernanceRoleOption } from './governance.types';

interface StepDraft {
  key: string;
  approver_role_id: string;
  min_amount_threshold: string;
}

function makeStepKey(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ApprovalWorkflowDrawer({
  open,
  editing,
  orgId,
  onClose,
}: {
  open: boolean;
  editing: ApprovalWorkflowItem | null;
  orgId: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [targetType, setTargetType] = useState<
    'PURCHASE_ORDER' | 'STOCK_COUNT' | 'REFUND' | 'STOCK_TRANSFER'
  >('PURCHASE_ORDER');
  const [isActive, setIsActive] = useState(true);
  const [steps, setSteps] = useState<StepDraft[]>([
    { key: 'initial-1', approver_role_id: '', min_amount_threshold: '' },
  ]);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTouched(false);
    if (editing) {
      setCode(editing.code);
      setName(editing.name);
      setTargetType(editing.target_type);
      setIsActive(editing.is_active);
      setSteps(
        editing.steps.length > 0
          ? [...editing.steps]
              .sort((a, b) => a.step_order - b.step_order)
              .map((s) => ({
                key: s.id || makeStepKey(),
                approver_role_id: s.approver_role_id,
                min_amount_threshold: s.min_amount_threshold
                  ? String(Number(s.min_amount_threshold))
                  : '',
              }))
          : [{ key: makeStepKey(), approver_role_id: '', min_amount_threshold: '' }],
      );
    } else {
      setCode('');
      setName('');
      setTargetType('PURCHASE_ORDER');
      setIsActive(true);
      setSteps([{ key: makeStepKey(), approver_role_id: '', min_amount_threshold: '' }]);
    }
  }, [open, editing]);

  const rolesQuery = useQuery({
    queryKey: ['governance', orgId, 'approval-roles'],
    enabled: open,
    staleTime: 60_000,
    queryFn: async () =>
      extractList<GovernanceRoleOption>(
        (
          await apiRequest<GovernanceRoleOption[]>('/approval-workflows/roles', {
            organizationId: orgId,
          })
        ).data,
      ),
  });

  const roleOptions = useMemo(
    () =>
      (rolesQuery.data ?? []).map((r) => ({
        value: r.id,
        label: `${r.name} (${r.code})`,
      })),
    [rolesQuery.data],
  );

  const codeTrimmed = code.trim();
  const nameTrimmed = name.trim();
  const invalidThresholdIndex = steps.findIndex(
    (s) =>
      s.min_amount_threshold.trim() !== '' &&
      !/^\d{1,16}(?:\.\d{1,4})?$/.test(s.min_amount_threshold.trim()),
  );
  const missingRoleIndex = steps.findIndex((s) => !s.approver_role_id);

  const formValid =
    codeTrimmed.length >= 2 &&
    nameTrimmed.length >= 2 &&
    steps.length >= 1 &&
    missingRoleIndex === -1 &&
    invalidThresholdIndex === -1;

  const saveMutation = useMutation({
    mutationFn: () => {
      const normalizedSteps = steps.map((s, idx) => ({
        step_order: idx + 1,
        approver_role_id: s.approver_role_id,
        min_amount_threshold: s.min_amount_threshold.trim() || null,
      }));

      if (editing) {
        return apiRequest(`/approval-workflows/${editing.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            code: codeTrimmed.toUpperCase(),
            name: nameTrimmed,
            target_type: targetType,
            is_active: isActive,
            steps: normalizedSteps,
          },
        });
      }

      return apiRequest('/approval-workflows', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: codeTrimmed.toUpperCase(),
          name: nameTrimmed,
          target_type: targetType,
          steps: normalizedSteps,
        },
      });
    },
    onSuccess: () => {
      toast.success(
        editing
          ? 'Alur persetujuan berjenjang berhasil diperbarui.'
          : 'Alur persetujuan berjenjang berhasil ditambahkan.',
      );
      onClose();
      void qc.invalidateQueries({ queryKey: ['approval-workflows', orgId] });
      void qc.invalidateQueries({ queryKey: ['approvals', orgId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyimpan alur persetujuan.')),
  });

  function addStep() {
    setSteps((prev) => [
      ...prev,
      { key: makeStepKey(), approver_role_id: '', min_amount_threshold: '' },
    ]);
  }

  function removeStep(idx: number) {
    setSteps((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  }

  function moveStep(idx: number, dir: -1 | 1) {
    setSteps((prev) => {
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const item = copy[idx]!;
      copy[idx] = copy[nextIdx]!;
      copy[nextIdx] = item;
      return copy;
    });
  }

  function updateStep(idx: number, patch: Partial<StepDraft>) {
    setSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }

  return (
    <Drawer
      open={open}
      onClose={() => !saveMutation.isPending && onClose()}
      size="lg"
      title={editing ? 'Ubah Alur Persetujuan' : 'Tambah Alur Persetujuan'}
      description="Tentukan urutan peran penyetuju berjenjang dan batas nominal minimum untuk setiap tahap."
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            disabled={saveMutation.isPending}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="button"
            loading={saveMutation.isPending}
            iconLeft={<Save className="h-4 w-4" />}
            onClick={() => {
              setTouched(true);
              if (!formValid) return;
              saveMutation.mutate();
            }}
          >
            {editing ? 'Simpan Perubahan' : 'Simpan Alur'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Kode Alur"
            htmlFor="wf-code"
            required
            error={touched && codeTrimmed.length < 2 ? 'Kode minimal 2 karakter.' : undefined}
          >
            <Input
              id="wf-code"
              maxLength={60}
              hasError={touched && codeTrimmed.length < 2}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Mis. WF-PO-BESAR"
            />
          </Field>

          <Field label="Target Transaksi" htmlFor="wf-target" required>
            <Select
              id="wf-target"
              value={targetType}
              options={APPROVAL_TARGET_TYPE_OPTIONS}
              onChange={(e) =>
                setTargetType(
                  e.target.value as 'PURCHASE_ORDER' | 'STOCK_COUNT' | 'REFUND' | 'STOCK_TRANSFER',
                )
              }
            />
          </Field>
        </div>

        <Field
          label="Nama Alur Persetujuan"
          htmlFor="wf-name"
          required
          error={touched && nameTrimmed.length < 2 ? 'Nama alur minimal 2 karakter.' : undefined}
        >
          <Input
            id="wf-name"
            maxLength={150}
            hasError={touched && nameTrimmed.length < 2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Mis. Persetujuan PO Pengadaan Obat > Rp 5 Juta"
          />
        </Field>

        {editing && (
          <CheckboxField
            name="wf_is_active"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
            label="Alur persetujuan aktif"
            description="Nonaktifkan alur jika tidak lagi dipakai untuk pengajuan baru."
          />
        )}

        {/* Builder Tahapan Berjenjang */}
        <div className="space-y-3 border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-ink">
                Tahapan Penyetuju Berjenjang ({steps.length})
              </p>
              <p className="text-xs text-ink-mute">
                Urutan tahap selalu dimulai dari 1 secara berurutan. Pemohon tidak dapat menyetujui
                pengajuannya sendiri.
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<Plus className="h-3.5 w-3.5" />}
              onClick={addStep}
            >
              Tambah Tahap
            </Button>
          </div>

          <div className="space-y-3">
            {steps.map((step, idx) => {
              const roleError = touched && !step.approver_role_id;
              const thresholdError =
                touched &&
                step.min_amount_threshold.trim() !== '' &&
                !/^\d{1,16}(?:\.\d{1,4})?$/.test(step.min_amount_threshold.trim());

              return (
                <div
                  key={step.key}
                  className="rounded-xl border border-line bg-paper/35 p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-forest-800">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-forest-700 font-mono text-[11px] text-white">
                        {idx + 1}
                      </span>
                      Tahap {idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={idx === 0}
                        aria-label={`Naikkan tahap ${idx + 1}`}
                        onClick={() => moveStep(idx, -1)}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={idx === steps.length - 1}
                        aria-label={`Turunkan tahap ${idx + 1}`}
                        onClick={() => moveStep(idx, 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={steps.length <= 1}
                        aria-label={`Hapus tahap ${idx + 1}`}
                        onClick={() => removeStep(idx)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-danger-600" />
                      </Button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field
                      label="Peran Penyetuju"
                      htmlFor={`wf-step-role-${idx}`}
                      required
                      error={roleError ? 'Pilih peran penyetuju.' : undefined}
                    >
                      <Select
                        id={`wf-step-role-${idx}`}
                        value={step.approver_role_id}
                        options={roleOptions}
                        placeholder="Pilih peran…"
                        hasError={roleError}
                        onChange={(e) => updateStep(idx, { approver_role_id: e.target.value })}
                      />
                    </Field>
                    <Field
                      label="Ambang Nominal Min. (Opsional)"
                      htmlFor={`wf-step-threshold-${idx}`}
                      hint="Kosongkan jika berlaku untuk semua nominal."
                      error={
                        thresholdError
                          ? 'Isi angka positif valid (mis. 5000000).'
                          : undefined
                      }
                    >
                      <Input
                        id={`wf-step-threshold-${idx}`}
                        inputMode="decimal"
                        hasError={thresholdError}
                        value={step.min_amount_threshold}
                        onChange={(e) =>
                          updateStep(idx, { min_amount_threshold: e.target.value })
                        }
                        placeholder="Mis. 5000000"
                      />
                    </Field>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </Drawer>
  );
}
