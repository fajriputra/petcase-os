'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Star, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import type { BranchGalleryCategory, BranchGalleryPhoto } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { readFileAsDataUrl, resolveApiMediaUrl } from '@/lib/media-url';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { BRANCH_GALLERY_CATEGORY_OPTIONS } from './ecommerce.constants';

export function BranchGalleryManager({
  orgId,
  branchId,
  photos,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  photos: BranchGalleryPhoto[];
  canManage: boolean;
}) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [category, setCategory] = useState<BranchGalleryCategory>('EXTERIOR');
  const [caption, setCaption] = useState('');
  const [isCover, setIsCover] = useState(photos.length === 0);

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      if (file.size > 5 * 1024 * 1024) {
        throw new Error('Ukuran foto maksimal 5 MB.');
      }
      const dataUrl = await readFileAsDataUrl(file);
      return apiRequest<BranchGalleryPhoto>('/ecommerce/store-profile/gallery-photo', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          filename: file.name,
          mime_type: file.type || 'image/jpeg',
          data_url: dataUrl,
          category,
          caption: caption.trim() || undefined,
          is_cover: isCover,
        },
      });
    },
    onSuccess: () => {
      setCaption('');
      setIsCover(false);
      if (fileRef.current) fileRef.current.value = '';
      toast.success('Foto lokasi cabang berhasil diunggah dan tampil di halaman publik.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-profile'),
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengunggah foto lokasi.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (photoId: string) =>
      apiRequest(`/ecommerce/store-profile/gallery-photo/${photoId}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      toast.success('Foto dihapus dari galeri cabang.');
      void queryClient.invalidateQueries({
        queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-profile'),
      });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus foto.')),
  });

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    uploadMutation.mutate(file);
  }

  return (
    <Panel
      title={`Galeri Foto Lokasi Cabang (${photos.length}/12)`}
      description="Unggah foto tampak depan, ruang grooming, klinik, kamar pet hotel, dan rak produk. Foto terverifikasi dipindai antivirus otomatis dan dipakai untuk tampilan Google & OpenGraph."
    >
      <div className="space-y-5">
        {canManage && photos.length < 12 && (
          <div className="grid gap-3 rounded-xl border border-line bg-paper/45 p-4 md:grid-cols-12">
            <div className="md:col-span-4">
              <Field label="Sisi / Area Foto" htmlFor="gal-cat">
                <Select
                  id="gal-cat"
                  placeholder="Pilih kategori foto…"
                  value={category}
                  options={BRANCH_GALLERY_CATEGORY_OPTIONS}
                  onChange={(e) => setCategory(e.target.value as BranchGalleryCategory)}
                />
              </Field>
            </div>
            <div className="md:col-span-5">
              <Field label="Keterangan Singkat (opsional)" htmlFor="gal-caption">
                <Input
                  id="gal-caption"
                  placeholder="Contoh: Ruang grooming ber-AC dengan alat steril"
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                />
              </Field>
            </div>
            <div className="flex flex-col justify-end gap-2 md:col-span-3">
              <CheckboxField
                name="gal-cover"
                label="Jadikan foto sampul"
                checked={isCover}
                onChange={(e) => setIsCover(e.target.checked)}
              />
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleFileSelected}
              />
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={uploadMutation.isPending}
                iconLeft={<Upload className="h-3.5 w-3.5" />}
                onClick={() => fileRef.current?.click()}
              >
                Pilih & Unggah Foto
              </Button>
            </div>
          </div>
        )}

        {photos.length === 0 ? (
          <EmptyState
            icon={<ImagePlus className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada foto fasilitas cabang"
            description="Tambahkan minimal 3 foto (tampak depan, area dalam, dan ruang layanan) agar cabang lebih meyakinkan bagi pemilik hewan di halaman publik & Google."
            compact
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {photos.map((photo) => {
              const imgUrl = resolveApiMediaUrl(photo.url);
              const catLabel =
                BRANCH_GALLERY_CATEGORY_OPTIONS.find((o) => o.value === photo.category)?.label ??
                photo.category;
              return (
                <div
                  key={photo.id}
                  className="overflow-hidden rounded-xl border border-line bg-white"
                >
                  <div className="relative aspect-[4/3] bg-paper">
                    {imgUrl && (
                      <img
                        src={imgUrl}
                        alt={photo.caption || catLabel}
                        className="h-full w-full object-cover"
                      />
                    )}
                    {photo.is_cover && (
                      <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-warn-500 px-2 py-0.5 text-[10px] font-bold text-ink">
                        <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                        Sampul
                      </span>
                    )}
                  </div>
                  <div className="flex items-start justify-between gap-2 p-2.5">
                    <div className="min-w-0">
                      <Badge tone="neutral">{catLabel}</Badge>
                      {photo.caption && (
                        <p className="mt-1 line-clamp-2 text-xs text-ink-soft">{photo.caption}</p>
                      )}
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        aria-label="Hapus foto"
                        disabled={deleteMutation.isPending}
                        onClick={() => deleteMutation.mutate(photo.id)}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-mute hover:bg-danger-50 hover:text-danger-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Panel>
  );
}
