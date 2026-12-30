'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import { INCIDENT_TYPE_OPTIONS, SEVERITY_OPTIONS } from './governance.constants';
import type { ClinicalIncidentItem, GovernancePetOption } from './governance.types';
import { toDateTimeLocalValue } from './governance.utils';

export function IncidentFormDrawer({
  open,
  editing,
  orgId,
  branchId,
  onClose,
}: {
  open: boolean;
  editing: ClinicalIncidentItem | null;
  orgId: string;
  branchId: string | undefined;
  onClose: () => void;
}) {
  const qc = useQueryClient();

  const [incidentType, setIncidentType] = useState<
    'MEDICATION_ERROR' | 'SURGERY_COMPLICATION' | 'BOARDING_INCIDENT' | 'SAFETY'
  >('SAFETY');
  const [severity, setSeverity] = useState<'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL'>(
    'MODERATE',
  );
  const [petId, setPetId] = useState('');
  const [occurredAt, setOccurredAt] = useState('');
  const [description, setDescription] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTouched(false);
    if (editing) {
      setIncidentType(editing.incident_type);
      setSeverity(editing.severity);
      setPetId(editing.pet_id ?? '');
      setOccurredAt(toDateTimeLocalValue(editing.occurred_at));
      setDescription(editing.description);
    } else {
      setIncidentType('SAFETY');
      setSeverity('MODERATE');
      setPetId('');
      setOccurredAt(toDateTimeLocalValue());
      setDescription('');
    }
  }, [open, editing]);

  const petsQuery = useQuery({
    queryKey: ['governance', orgId, branchId, 'incident-pets'],
    enabled: open && Boolean(branchId),
    staleTime: 60_000,
    queryFn: async () =>
      extractList<GovernancePetOption>(
        (
          await apiRequest<GovernancePetOption[]>('/clinical-incidents/pet-options', {
            organizationId: orgId,
            branchId,
          })
        ).data,
      ),
  });

  const petOptions = useMemo(
    () => [
      { value: '', label: 'Tidak terkait pasien tertentu' },
      ...(petsQuery.data ?? []).map((p) => ({
        value: p.id,
        label: p.species_name ? `${p.name} (${p.species_name})` : p.name,
      })),
    ],
    [petsQuery.data],
  );

  const trimmedDesc = description.trim();
  const occurredDate = occurredAt ? new Date(occurredAt) : null;
  const futureOccurredError =
    occurredDate && !Number.isNaN(occurredDate.getTime()) && occurredDate.getTime() > Date.now()
      ? 'Waktu kejadian tidak boleh di masa depan.'
      : null;

  const isValid = trimmedDesc.length >= 5 && !futureOccurredError && Boolean(branchId);

  const saveMutation = useMutation({
    mutationFn: () => {
      const occurredIso =
        occurredDate && !Number.isNaN(occurredDate.getTime())
          ? occurredDate.toISOString()
          : undefined;

      if (editing) {
        return apiRequest(`/clinical-incidents/${editing.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            incident_type: incidentType,
            severity,
            pet_id: petId || null,
            occurred_at: occurredIso,
            description: trimmedDesc,
          },
        });
      }

      return apiRequest('/clinical-incidents', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          incident_type: incidentType,
          severity,
          pet_id: petId || undefined,
          occurred_at: occurredIso,
          description: trimmedDesc,
        },
      });
    },
    onSuccess: async () => {
      toast.success(
        editing ? 'Laporan insiden berhasil diperbarui.' : 'Laporan insiden berhasil dikirim.',
      );
      onClose();
      await qc.invalidateQueries({ queryKey: ['clinical-incidents', orgId, branchId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyimpan laporan insiden.')),
  });

  return (
    <Drawer
      open={open}
      onClose={() => !saveMutation.isPending && onClose()}
      size="md"
      title={editing ? 'Ubah Laporan Insiden' : 'Laporkan Kejadian / Insiden'}
      description="Catat kejadian keselamatan, klinis, atau layanan agar segera diinvestigasi dan ditindaklanjuti."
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
            disabled={!branchId}
            iconLeft={<Save className="h-4 w-4" />}
            onClick={() => {
              setTouched(true);
              if (!isValid) return;
              saveMutation.mutate();
            }}
          >
            {editing ? 'Simpan Perubahan' : 'Kirim Laporan'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Kategori Kejadian" htmlFor="inc-type" required>
          <Select
            id="inc-type"
            value={incidentType}
            options={INCIDENT_TYPE_OPTIONS}
            onChange={(e) =>
              setIncidentType(
                e.target.value as
                  | 'MEDICATION_ERROR'
                  | 'SURGERY_COMPLICATION'
                  | 'BOARDING_INCIDENT'
                  | 'SAFETY',
              )
            }
          />
        </Field>

        <Field label="Tingkat Dampak" htmlFor="inc-sev" required>
          <Select
            id="inc-sev"
            value={severity}
            options={SEVERITY_OPTIONS}
            onChange={(e) =>
              setSeverity(e.target.value as 'MILD' | 'MODERATE' | 'SEVERE' | 'CRITICAL')
            }
          />
        </Field>

        <Field label="Pasien Hewan Terkait (Opsional)" htmlFor="inc-pet">
          <Select
            id="inc-pet"
            value={petId}
            options={petOptions}
            onChange={(e) => setPetId(e.target.value)}
          />
        </Field>

        <Field
          label="Waktu Kejadian"
          htmlFor="inc-occurred"
          hint="Kosongkan untuk memakai waktu saat ini. Tidak boleh melebihi waktu sekarang."
          error={touched ? (futureOccurredError ?? undefined) : undefined}
        >
          <Input
            id="inc-occurred"
            type="datetime-local"
            max={toDateTimeLocalValue()}
            hasError={touched && Boolean(futureOccurredError)}
            value={occurredAt}
            onChange={(e) => setOccurredAt(e.target.value)}
          />
        </Field>

        <Field
          label="Kronologi Kejadian"
          htmlFor="inc-desc"
          required
          hint={`${description.length} / 4.000 karakter`}
          error={
            touched && trimmedDesc.length < 5 ? 'Kronologi kejadian minimal 5 karakter.' : undefined
          }
        >
          <Textarea
            id="inc-desc"
            rows={5}
            maxLength={4000}
            hasError={touched && trimmedDesc.length < 5}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan kronologi kejadian, pihak terlibat, serta tindakan awal yang sudah dilakukan…"
          />
        </Field>
      </div>
    </Drawer>
  );
}
