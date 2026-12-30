'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Clock, Stethoscope, Zap } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo } from 'react';
import { Field, Select } from '@/components/ui/field';
import { FormPageActions } from '@/components/ui/form-page-actions';
import { FormPageLayout } from '@/components/ui/form-page-layout';
import { usePetCombobox } from '@/hooks/use-entity-comboboxes';
import { ApiClientError, apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import {
  QUEUE_SERVICE_OPTIONS,
  QUEUE_TICKET_CREATE_INITIAL,
  QUEUE_TRIAGE_LEVELS,
  type QueueTriageLevel,
} from './scheduling.constants';
import { createQueueTicketSchema, type CreateQueueTicketValues } from './scheduling.schemas';
import type {
  OrgServiceItem,
  QueueTicketCreateFormProps,
  QueueTicketItem,
} from './scheduling.types';
import { getLocalIsoDate, mapCategoryToQueueServiceType } from './scheduling.utils';

function TriageLevelIcon({
  levelKey,
  className,
}: {
  levelKey: QueueTriageLevel['key'];
  className?: string;
}) {
  switch (levelKey) {
    case 'CRITICAL':
      return <AlertTriangle className={className} aria-hidden="true" />;
    case 'URGENT':
      return <Zap className={className} aria-hidden="true" />;
    case 'REGULAR':
      return <Stethoscope className={className} aria-hidden="true" />;
    default:
      return <Clock className={className} aria-hidden="true" />;
  }
}

export function QueueTicketCreateForm({
  orgId,
  orgSlug,
  branchId,
  embedded = false,
  formId,
  hideFooter = false,
  onSubmittingChange,
  onSuccess,
  onCancel,
}: QueueTicketCreateFormProps & {
  embedded?: boolean;
  formId?: string;
  hideFooter?: boolean;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: () => void;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const backHref = `/org/${orgSlug}/queues`;
  const form = useZodForm(createQueueTicketSchema, QUEUE_TICKET_CREATE_INITIAL);

  const petCombo = usePetCombobox(orgId);

  const servicesQuery = useQuery({
    queryKey: ['catalogs', orgId, 'services-for-queue'],
    staleTime: 5 * 60_000,
    queryFn: async () =>
      (await apiRequest<OrgServiceItem[]>('/catalogs/services', { organizationId: orgId })).data,
  });

  const serviceOptions = useMemo(() => {
    const activeServices = (servicesQuery.data ?? []).filter((s) => s.is_active);
    if (activeServices.length === 0) {
      return QUEUE_SERVICE_OPTIONS;
    }
    const usedTypes = new Set<string>(
      activeServices.map((s) => mapCategoryToQueueServiceType(s.category)),
    );
    usedTypes.add('PHARMACY');
    usedTypes.add('WALK_IN');
    return QUEUE_SERVICE_OPTIONS.filter((opt) => usedTypes.has(opt.value));
  }, [servicesQuery.data]);

  const mutation = useMutation({
    mutationFn: (values: CreateQueueTicketValues) =>
      apiRequest<QueueTicketItem>('/queues', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          ...values,
          queue_date: getLocalIsoDate(),
        },
      }),
    onSuccess: (res) => {
      toast.success(`Tiket antrean ${res.data.ticket_number} berhasil diterbitkan.`);
      void queryClient.invalidateQueries({ queryKey: ['queues', orgId, branchId] });
      if (onSuccess) {
        onSuccess();
      } else {
        router.push(backHref);
      }
    },
    onError: (err) => {
      if (err instanceof ApiClientError && err.details.length > 0) {
        for (const detail of err.details) {
          if (
            detail.message &&
            (detail.field === 'pet_id' ||
              detail.field === 'service_type' ||
              detail.field === 'priority')
          ) {
            form.setFieldError(detail.field, detail.message);
          }
        }
      }
      toast.error(describeApiError(err, 'Gagal menerbitkan tiket antrean.'));
    },
  });

  useEffect(() => {
    onSubmittingChange?.(mutation.isPending);
    return () => onSubmittingChange?.(false);
  }, [mutation.isPending, onSubmittingChange]);

  const formBody = (
    <form
      id={formId}
      noValidate
      onSubmit={form.handleSubmit((v) => mutation.mutate(v))}
      className="space-y-5"
    >
        <Field label="Pasien hewan" htmlFor="pet_id" required error={form.errors.pet_id}>
          <Select
            placeholder="Pilih pasien hewan…"
            id="pet_id"
            invalid={Boolean(form.errors.pet_id)}
            value={form.values.pet_id}
            {...petCombo.selectProps}
            onChange={(e) => form.setValue('pet_id', e.target.value)}
          />
        </Field>

        <Field label="Jenis layanan antrean" htmlFor="service_type" error={form.errors.service_type}>
          <Select
            placeholder="Pilih jenis layanan…"
            id="service_type"
            value={form.values.service_type}
            onChange={(e) =>
              form.setValue(
                'service_type',
                e.target.value as CreateQueueTicketValues['service_type'],
              )
            }
            options={serviceOptions}
          />
        </Field>

        <Field
          label="Tingkat Triase & Prioritas Antrean"
          htmlFor="priority"
          required
          error={form.errors.priority}
          hint="Pasien darurat dan prioritas tinggi otomatis ditempatkan di urutan panggilan teratas."
        >
          <div id="priority" role="radiogroup" aria-label="Tingkat Triase" className="grid gap-3 sm:grid-cols-2">
            {QUEUE_TRIAGE_LEVELS.map((tier) => {
              const selected = form.values.priority === tier.priority;
              return (
                <button
                  key={tier.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => form.setValue('priority', tier.priority)}
                  className={cn(
                    'relative flex flex-col gap-1.5 overflow-hidden rounded-xl border p-3.5 pl-4 text-left transition-all',
                    selected
                      ? tier.cardActiveClass
                      : 'border-line bg-white hover:border-line-strong hover:bg-paper/60',
                  )}
                >
                  <span
                    className={cn('absolute inset-y-0 left-0 w-1.5', tier.stripeClass)}
                    aria-hidden="true"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                      <TriageLevelIcon levelKey={tier.key} className={cn('h-4 w-4', tier.iconClass)} />
                      {tier.label}
                    </span>
                    <span
                      className={cn(
                        'h-4 w-4 shrink-0 rounded-full border-2 transition-colors',
                        selected
                          ? 'border-forest-700 bg-forest-700 ring-2 ring-forest-700/20'
                          : 'border-line-strong bg-white',
                      )}
                      aria-hidden="true"
                    />
                  </div>
                  <p className="text-xs leading-relaxed text-ink-soft">{tier.description}</p>
                </button>
              );
            })}
          </div>
        </Field>

        {!hideFooter && (
          <FormPageActions
            cancelHref={backHref}
            onCancel={onCancel}
            submitLabel="Terbitkan tiket"
            loading={mutation.isPending}
            disabled={!branchId}
          />
        )}
      </form>
  );

  if (embedded) return formBody;

  return (
    <FormPageLayout
      backHref={backHref}
      backLabel="Kembali ke papan antrean"
      title="Buat tiket antrean walk-in"
      description="Nomor antrean dibuat berurutan otomatis berdasarkan layanan aktif dan tingkat triase cabang Anda."
    >
      {formBody}
    </FormPageLayout>
  );
}
