'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicSpeciesOptionItem } from '@/components/public/public.types';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { extractList } from '@/lib/extract-list';
import type {
  PetMergeSuggestion,
  PortalCheckinQrCreatePayload,
  PortalCheckinQrToken,
  PortalPersonalPet,
  PortalPersonalPetPayload,
  PortalPersonalPetPhotoUploadResponse,
  PortalSelfVaccinePayload,
  PortalSelfWeightPayload,
  PortalUnifiedPetItem,
  UnifiedPetPassport,
} from '@/lib/portal-pets.types';
import { getUnifiedPetPassportPath } from '@/lib/portal-pets.utils';
import { toast } from '@/stores/toast.store';

export const PORTAL_PETS_QUERY_KEYS = {
  root: ['portal', 'me'] as const,
  unifiedPets: ['portal', 'me', 'pets'] as const,
  personalPets: ['portal', 'me', 'personal-pets'] as const,
  mergeSuggestions: ['portal', 'me', 'pet-merge-suggestions'] as const,
  passport: (petKey: string) => ['portal', 'me', 'passport', petKey] as const,
};

export function usePortalUnifiedPets(enabled: boolean) {
  return useQuery<PortalUnifiedPetItem[]>({
    queryKey: PORTAL_PETS_QUERY_KEYS.unifiedPets,
    enabled,
    queryFn: async () => {
      const res = await apiRequest<unknown>('/portal/me/pets');
      return extractList<PortalUnifiedPetItem>(res.data);
    },
  });
}

export function usePortalPersonalPets(enabled: boolean) {
  return useQuery<PortalPersonalPet[]>({
    queryKey: PORTAL_PETS_QUERY_KEYS.personalPets,
    enabled,
    queryFn: async () => {
      const res = await apiRequest<unknown>('/portal/me/personal-pets');
      return extractList<PortalPersonalPet>(res.data);
    },
  });
}

export function usePortalUnifiedPassport(pet: PortalUnifiedPetItem | null, enabled: boolean) {
  const passportKey = pet ? (pet.user_pet_id ?? pet.primary_clinic_pet_id ?? pet.id) : '';
  return useQuery<UnifiedPetPassport>({
    queryKey: PORTAL_PETS_QUERY_KEYS.passport(passportKey),
    enabled: enabled && Boolean(pet && passportKey),
    queryFn: async () => {
      const path = getUnifiedPetPassportPath(pet!);
      return (await apiRequest<UnifiedPetPassport>(path)).data;
    },
  });
}

export function usePetMergeSuggestions(enabled: boolean) {
  return useQuery<PetMergeSuggestion[]>({
    queryKey: PORTAL_PETS_QUERY_KEYS.mergeSuggestions,
    enabled,
    retry: false,
    queryFn: async () => {
      try {
        const res = await apiRequest<unknown>('/portal/me/pet-merge-suggestions');
        return extractList<PetMergeSuggestion>(res.data);
      } catch {
        return [];
      }
    },
  });
}

export function usePublicSpeciesOptions(enabled = true) {
  return useQuery<PublicSpeciesOptionItem[]>({
    queryKey: ['public', 'species'],
    enabled,
    staleTime: 30 * 60_000,
    queryFn: async () => {
      try {
        const res = await apiRequest<unknown>('/public/species');
        return extractList<PublicSpeciesOptionItem>(res.data);
      } catch {
        return [];
      }
    },
  });
}

export function useUploadPersonalPetPhoto() {
  return useMutation({
    mutationFn: async (dataUrl: string) =>
      (
        await apiRequest<PortalPersonalPetPhotoUploadResponse>(
          '/portal/me/personal-pets/upload-photo',
          {
            method: 'POST',
            body: { data_url: dataUrl },
          },
        )
      ).data,
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengunggah foto anabul.')),
  });
}

export function useCreatePersonalPet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: PortalPersonalPetPayload) =>
      (
        await apiRequest<PortalPersonalPet>('/portal/me/personal-pets', {
          method: 'POST',
          body: payload,
        })
      ).data,
    onSuccess: (pet) => {
      toast.success(`Profil anabul "${pet.name}" berhasil ditambahkan!`);
      void qc.invalidateQueries({ queryKey: PORTAL_PETS_QUERY_KEYS.root });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menambahkan profil anabul.')),
  });
}

export function useUpdatePersonalPet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      payload,
    }: {
      id: string;
      payload: Partial<PortalPersonalPetPayload>;
    }) =>
      (
        await apiRequest<PortalPersonalPet>(`/portal/me/personal-pets/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: payload,
        })
      ).data,
    onSuccess: (pet) => {
      toast.success(`Perubahan profil "${pet.name}" berhasil disimpan.`);
      void qc.invalidateQueries({ queryKey: PORTAL_PETS_QUERY_KEYS.root });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui profil anabul.')),
  });
}

export function useDeletePersonalPet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiRequest(`/portal/me/personal-pets/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      toast.success('Profil pribadi anabul berhasil dihapus.');
      void qc.invalidateQueries({ queryKey: PORTAL_PETS_QUERY_KEYS.root });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus profil anabul.')),
  });
}

export function useCreatePersonalWeightLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userPetId,
      payload,
    }: {
      userPetId: string;
      payload: PortalSelfWeightPayload;
    }) =>
      (
        await apiRequest(`/portal/me/personal-pets/${encodeURIComponent(userPetId)}/weights`, {
          method: 'POST',
          body: payload,
        })
      ).data,
    onSuccess: () => {
      toast.success('Catatan berat badan mandiri berhasil disimpan.');
      void qc.invalidateQueries({ queryKey: PORTAL_PETS_QUERY_KEYS.root });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan catatan berat badan.')),
  });
}

export function useDeletePersonalWeightLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userPetId, logId }: { userPetId: string; logId: string }) => {
      await apiRequest(
        `/portal/me/personal-pets/${encodeURIComponent(userPetId)}/weights/${encodeURIComponent(logId)}`,
        { method: 'DELETE' },
      );
    },
    onSuccess: () => {
      toast.success('Catatan berat badan mandiri berhasil dihapus.');
      void qc.invalidateQueries({ queryKey: PORTAL_PETS_QUERY_KEYS.root });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus catatan berat badan.')),
  });
}

export function useCreatePersonalVaccineLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userPetId,
      payload,
    }: {
      userPetId: string;
      payload: PortalSelfVaccinePayload;
    }) =>
      (
        await apiRequest(`/portal/me/personal-pets/${encodeURIComponent(userPetId)}/vaccines`, {
          method: 'POST',
          body: payload,
        })
      ).data,
    onSuccess: () => {
      toast.success('Catatan vaksin / perawatan mandiri berhasil disimpan.');
      void qc.invalidateQueries({ queryKey: PORTAL_PETS_QUERY_KEYS.root });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan catatan vaksin mandiri.')),
  });
}

export function useDeletePersonalVaccineLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userPetId, logId }: { userPetId: string; logId: string }) => {
      await apiRequest(
        `/portal/me/personal-pets/${encodeURIComponent(userPetId)}/vaccines/${encodeURIComponent(logId)}`,
        { method: 'DELETE' },
      );
    },
    onSuccess: () => {
      toast.success('Catatan vaksin / perawatan mandiri berhasil dihapus.');
      void qc.invalidateQueries({ queryKey: PORTAL_PETS_QUERY_KEYS.root });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus catatan vaksin mandiri.')),
  });
}

export function useLinkClinicPet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userPetId,
      organizationId,
      clinicPetId,
    }: {
      userPetId: string;
      organizationId: string;
      clinicPetId: string;
    }) =>
      (
        await apiRequest(
          `/portal/me/personal-pets/${encodeURIComponent(userPetId)}/link-clinic-pet`,
          {
            method: 'POST',
            body: {
              organization_id: organizationId,
              clinic_pet_id: clinicPetId,
            },
          },
        )
      ).data,
    onSuccess: () => {
      toast.success('Profil anabul berhasil digabungkan ke Health Passport terpadu!');
      void qc.invalidateQueries({ queryKey: PORTAL_PETS_QUERY_KEYS.root });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menggabungkan profil anabul.')),
  });
}

export function useUnlinkClinicPet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userPetId,
      clinicPetId,
    }: {
      userPetId: string;
      clinicPetId: string;
    }) => {
      await apiRequest(
        `/portal/me/personal-pets/${encodeURIComponent(userPetId)}/link-clinic-pet/${encodeURIComponent(clinicPetId)}`,
        { method: 'DELETE' },
      );
    },
    onSuccess: () => {
      toast.success('Tautan profil klinik berhasil dilepas.');
      void qc.invalidateQueries({ queryKey: PORTAL_PETS_QUERY_KEYS.root });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal melepas tautan profil klinik.')),
  });
}

export function useCreateCheckinQrToken() {
  return useMutation({
    mutationFn: async (payload: PortalCheckinQrCreatePayload) =>
      (
        await apiRequest<PortalCheckinQrToken>('/portal/me/checkin-qr', {
          method: 'POST',
          body: payload,
        })
      ).data,
    onError: (err) => toast.error(describeApiError(err, 'Gagal membuat kode QR check-in.')),
  });
}

export function useRevokeCheckinQrToken() {
  return useMutation({
    mutationFn: async (tokenId: string) => {
      await apiRequest(`/portal/me/checkin-qr/${encodeURIComponent(tokenId)}`, {
        method: 'DELETE',
      });
    },
    onSuccess: () => {
      toast.info('Kode QR check-in sebelumnya telah dibatalkan.');
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membatalkan kode QR check-in.')),
  });
}
