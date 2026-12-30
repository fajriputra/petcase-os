'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { CORE_AUTOPOST_ACCOUNT_CODES, GL_ACCOUNT_TYPE_OPTIONS } from './accounting.constants';
import { coaCreateSchema, coaUpdateSchema } from './accounting.schemas';
import type { GlAccountItem, GlAccountsMeta, GlAccountType } from './accounting.types';

interface CoaFormDrawerProps {
  open: boolean;
  orgId: string;
  account: GlAccountItem | null;
  meta: GlAccountsMeta | undefined;
  onClose: () => void;
}

export function CoaFormDrawer({ open, orgId, account, meta, onClose }: CoaFormDrawerProps) {
  const qc = useQueryClient();
  const isEdit = Boolean(account);

  const [accountType, setAccountType] = useState<GlAccountType>('EXPENSE');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [errors, setErrors] = useState<{ code?: string; name?: string }>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (account) {
      setAccountType((account.account_type as GlAccountType) || 'EXPENSE');
      setCode(account.code);
      setName(account.name);
      setIsActive(account.is_active);
    } else {
      setAccountType('EXPENSE');
      setCode('');
      setName('');
      setIsActive(true);
    }
  }, [open, account]);

  const isCoreProtectedSystem = Boolean(
    account?.is_system &&
      (CORE_AUTOPOST_ACCOUNT_CODES as readonly string[]).includes(account.code),
  );

  const nextSuggestedCode = meta?.next_suggested_codes?.[accountType] ?? '';

  const createMutation = useMutation({
    mutationFn: (payload: { account_type: GlAccountType; code?: string; name: string }) =>
      apiRequest<GlAccountItem>('/accounting/accounts', {
        method: 'POST',
        organizationId: orgId,
        body: {
          account_type: payload.account_type,
          code: payload.code || undefined,
          name: payload.name,
          normal_balance:
            payload.account_type === 'ASSET' || payload.account_type === 'EXPENSE'
              ? 'DEBIT'
              : 'CREDIT',
        },
      }),
    onSuccess: (res) => {
      toast.success(`Akun ${res.data.code} — ${res.data.name} berhasil ditambahkan.`);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId, 'accounts'] });
      onClose();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambah akun COA.')),
  });

  const updateMutation = useMutation({
    mutationFn: (payload: { id: string; name: string; is_active: boolean }) =>
      apiRequest<GlAccountItem>(`/accounting/accounts/${payload.id}`, {
        method: 'PATCH',
        organizationId: orgId,
        body: {
          name: payload.name,
          is_active: payload.is_active,
        },
      }),
    onSuccess: (res) => {
      toast.success(`Akun ${res.data.code} — ${res.data.name} berhasil diperbarui.`);
      void qc.invalidateQueries({ queryKey: ['accounting', orgId, 'accounts'] });
      onClose();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui akun COA.')),
  });

  const isPending = createMutation.isPending || updateMutation.isPending;

  function handleSubmit() {
    if (isEdit && account) {
      const parsed = coaUpdateSchema.safeParse({ name, is_active: isActive });
      if (!parsed.success) {
        const fieldErrors = parsed.error.flatten().fieldErrors;
        setErrors({ name: fieldErrors.name?.[0] });
        return;
      }
      setErrors({});
      updateMutation.mutate({
        id: account.id,
        name: parsed.data.name,
        is_active: parsed.data.is_active,
      });
      return;
    }

    const parsed = coaCreateSchema.safeParse({
      account_type: accountType,
      code,
      name,
    });
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      setErrors({
        code: fieldErrors.code?.[0],
        name: fieldErrors.name?.[0],
      });
      return;
    }
    setErrors({});
    createMutation.mutate({
      account_type: parsed.data.account_type,
      code: parsed.data.code || undefined,
      name: parsed.data.name,
    });
  }

  return (
    <Drawer
      open={open}
      onClose={() => !isPending && onClose()}
      size="md"
      title={isEdit ? 'Ubah Akun Bagan Akun (COA)' : 'Tambah Akun Bagan Akun (COA)'}
      description={
        isEdit
          ? 'Perbarui nama atau status aktif akun buku besar.'
          : 'Pilih tipe akun PSAK — kode akun akan dibuat otomatis jika dikosongkan.'
      }
      footer={
        <>
          <Button type="button" variant="secondary" disabled={isPending} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="button"
            loading={isPending}
            disabled={name.trim().length < 2}
            iconLeft={isEdit ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            onClick={handleSubmit}
          >
            {isEdit ? 'Simpan Perubahan' : 'Simpan Akun'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {isEdit && account ? (
          <div className="rounded-xl border border-line bg-paper/50 p-3.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-mute">
                  Kode &amp; Klasifikasi Akun
                </p>
                <p className="mt-0.5 font-mono text-base font-semibold text-forest-800">
                  {account.code}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone="neutral">
                  {formatEnumLabel(account.account_type)} · {formatEnumLabel(account.normal_balance)}
                </Badge>
                {account.is_system && <Badge tone="forest">Sistem</Badge>}
              </div>
            </div>
          </div>
        ) : (
          <>
            <Field label="Tipe Akun" htmlFor="coa-type" required>
              <Select
                id="coa-type"
                value={accountType}
                options={GL_ACCOUNT_TYPE_OPTIONS}
                onChange={(e) => setAccountType(e.target.value as GlAccountType)}
              />
            </Field>

            <Field
              label="Kode Akun (Opsional — otomatis sesuai PSAK)"
              htmlFor="coa-code"
              error={errors.code}
              hint={
                nextSuggestedCode
                  ? `Kosongkan untuk mengisi otomatis kode berikutnya: ${nextSuggestedCode}. Atau isi manual format 3–6 digit (mis. 5205 atau 5205.01).`
                  : 'Kosongkan untuk generate otomatis sesuai seri PSAK, atau isi manual 3–6 digit diawali 1–5.'
              }
            >
              <Input
                id="coa-code"
                value={code}
                invalid={Boolean(errors.code)}
                onChange={(e) => {
                  setCode(e.target.value);
                  if (errors.code) setErrors((prev) => ({ ...prev, code: undefined }));
                }}
                placeholder={nextSuggestedCode ? `Otomatis: ${nextSuggestedCode}` : 'Otomatis PSAK'}
                className="font-mono"
              />
            </Field>
          </>
        )}

        <Field label="Nama Akun" htmlFor="coa-name" required error={errors.name}>
          <Input
            id="coa-name"
            value={name}
            invalid={Boolean(errors.name)}
            onChange={(e) => {
              setName(e.target.value);
              if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
            }}
            placeholder="Mis. Beban Listrik & Air"
          />
        </Field>

        {isEdit && (
          <div className="rounded-xl border border-line bg-paper/40 p-3.5">
            <CheckboxField
              name="coa-is-active"
              label="Status Akun Aktif"
              description={
                isCoreProtectedSystem
                  ? 'Akun sistem inti (1101, 1103, 2102, 4101, 5201) wajib aktif karena digunakan oleh fitur Auto-Post Faktur & Biaya.'
                  : 'Akun nonaktif tetap tersimpan pada riwayat laporan tetapi tidak dapat dipilih untuk jurnal baru.'
              }
              checked={isActive}
              disabled={isCoreProtectedSystem}
              onChange={(e) => setIsActive(e.target.checked)}
            />
          </div>
        )}
      </div>
    </Drawer>
  );
}
