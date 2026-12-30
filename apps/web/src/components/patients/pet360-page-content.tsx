'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, PawPrint, Pencil } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { PrivateFilePreview } from '@/components/files/private-file-preview';
import { PrivateFileUploader } from '@/components/files/private-file-uploader';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { PetAllergyPanel } from '@/components/patients/pet-allergy-panel';
import { PetConditionPanel } from '@/components/patients/pet-condition-panel';
import { PetEditDrawer } from '@/components/patients/pet-edit-drawer';
import { PetOwnerTransferPanel } from '@/components/patients/pet-owner-transfer-panel';
import { PetTimelinePanel } from '@/components/patients/pet-timeline-panel';
import { PetWeightPanel } from '@/components/patients/pet-weight-panel';
import { PET_360_TABS, PET_GENDER_LABELS } from '@/components/patients/patients.constants';
import type { PetDetailPayload } from '@/components/patients/patients.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Panel } from '@/components/ui/panel';
import { TabBar } from '@/components/ui/tab-bar';
import { useAuthorizedTabs } from '@/components/ui/tab-bar.utils';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';

export function Pet360PageContent({
  orgId,
  orgSlug,
  branchId,
  petId,
  can,
}: {
  orgId: string;
  orgSlug: string;
  branchId: string | undefined;
  petId: string;
  can: (p: string) => boolean;
}) {
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const {
    visibleTabs,
    activeTab: tab,
    setActiveTab: setTab,
  } = useAuthorizedTabs(PET_360_TABS, can);

  const query = useQuery({
    queryKey: ['pets', orgId, 'detail', petId],
    queryFn: async () =>
      (await apiRequest<PetDetailPayload>(`/pets/${petId}`, { organizationId: orgId })).data,
  });

  const linkPhotoMutation = useMutation({
    mutationFn: (fileAssetId: string) =>
      apiRequest(`/pets/${petId}/photos`, {
        method: 'POST',
        organizationId: orgId,
        body: { file_asset_id: fileAssetId, is_primary: true },
      }),
    onSuccess: () => {
      toast.success('Foto profil pasien diperbarui.');
      void queryClient.invalidateQueries({ queryKey: ['pets', orgId] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menautkan foto pasien.')),
  });

  if (query.isLoading) {
    return <p className="text-sm text-ink-soft">Memuat profil Pasien 360...</p>;
  }
  const pet = query.data;
  if (!pet) {
    return <p className="text-sm text-ink-soft">Pasien hewan tidak ditemukan.</p>;
  }

  const activeAllergies = pet.allergies.filter((a) => a.is_active);
  const canManage = can('patient.manage');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/org/${orgSlug}/patients`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-soft hover:text-forest-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Kembali ke daftar pasien
        </Link>
        {canManage && (
          <Button size="sm" variant="secondary" onClick={() => setEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Ubah Data Pasien
          </Button>
        )}
      </div>

      {/* Header Pasien 360 Persisten */}
      <div className="rounded-xl border border-line bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {pet.primary_photo_file_asset_id ? (
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-line">
                <PrivateFilePreview
                  organizationId={orgId}
                  fileAssetId={pet.primary_photo_file_asset_id}
                  alt={pet.name}
                />
              </div>
            ) : (
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-dashed border-line bg-paper-deep/50 text-ink-muted">
                <PawPrint className="h-8 w-8" />
              </div>
            )}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-semibold text-ink">{pet.name}</h2>
                <Badge tone="forest">{pet.species_name}</Badge>
                {pet.breed_name && <Badge tone="neutral">{pet.breed_name}</Badge>}
                <Badge tone="neutral">{PET_GENDER_LABELS[pet.gender] ?? pet.gender}</Badge>
                {pet.is_neutered && <Badge tone="ok">Sudah Steril</Badge>}
              </div>
              <p className="text-xs text-ink-soft">
                Pemilik utama:{' '}
                <span className="font-medium text-ink">
                  {pet.primary_owner
                    ? `${pet.primary_owner.customer_name} (${pet.primary_owner.customer_phone ?? pet.primary_owner.customer_code})`
                    : '—'}
                </span>
              </p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                <span>Microchip: {pet.microchip_no ?? '—'}</span>
                <span>Warna: {pet.color ?? '—'}</span>
                <span>Lahir: {pet.birth_date ?? '—'}</span>
                <span>
                  Berat terakhir:{' '}
                  <strong className="font-mono text-ink">
                    {pet.latest_weight_kg ? `${Number(pet.latest_weight_kg).toFixed(2)} kg` : '—'}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {canManage && (
            <div className="w-full sm:w-64">
              <PrivateFileUploader
                organizationId={orgId}
                ownerResourceType="PET"
                ownerResourceId={pet.id}
                label="Unggah foto pasien"
                onUploaded={(file) => linkPhotoMutation.mutate(file.id)}
              />
            </div>
          )}
        </div>

        {activeAllergies.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-clay-300 bg-clay-50 px-3.5 py-2.5 text-xs text-clay-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-clay-700" />
            <span className="font-semibold">Alergi aktif:</span>
            {activeAllergies.map((a) => (
              <Badge key={a.id} tone="clay">
                {a.allergen_name} ({formatEnumLabel(a.severity)})
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* Navigasi Tab */}
      {tab ? <TabBar tabs={visibleTabs} activeTab={tab} onChange={setTab} /> : <TabAccessDenied />}

      {tab === 'overview' && (
        <div className="space-y-6">
          <PetAllergyPanel
            orgId={orgId}
            petId={pet.id}
            allergies={pet.allergies}
            canManage={canManage}
          />
          <PetConditionPanel
            orgId={orgId}
            petId={pet.id}
            conditions={pet.conditions}
            canManage={canManage}
          />
          <Panel title="Identifikasi & dokumen fisik">
            {pet.identifications.length === 0 ? (
              <EmptyState
                compact
                icon={<PawPrint className="h-5 w-5" aria-hidden="true" />}
                title="Belum ada identitas fisik"
                description="Catatan paspor hewan, mikrochip, atau tag akan tampil di sini."
              />
            ) : (
              <ul className="grid gap-2.5 sm:grid-cols-2">
                {pet.identifications.map((idItem) => (
                  <li
                    key={idItem.id}
                    className="rounded-lg border border-line bg-paper-deep/30 px-3.5 py-2.5 text-sm"
                  >
                    <span className="font-semibold">{idItem.type}:</span>{' '}
                    <span className="font-mono">{idItem.identifier}</span>
                    {idItem.issued_by && (
                      <p className="text-xs text-ink-muted">Penerbit: {idItem.issued_by}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}

      {tab === 'weights' && (
        <PetWeightPanel orgId={orgId} branchId={branchId} petId={pet.id} canManage={canManage} />
      )}

      {tab === 'owners' && (
        <PetOwnerTransferPanel
          orgId={orgId}
          petId={pet.id}
          owners={pet.owners}
          canManageOwner={can('patient.owner.manage')}
        />
      )}

      {tab === 'timeline' && <PetTimelinePanel orgId={orgId} branchId={branchId} petId={pet.id} />}

      <PetEditDrawer
        open={editOpen}
        onClose={() => setEditOpen(false)}
        orgId={orgId}
        pet={pet}
      />
    </div>
  );
}
