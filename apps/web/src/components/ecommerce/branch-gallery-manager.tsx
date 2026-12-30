'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ImagePlus, Pencil, Star, Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import type { BranchGalleryCategory, BranchGalleryPhoto } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/feedback';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { readFileAsDataUrl, resolveApiMediaUrl } from '@/lib/media-url';
import { tenantQueryKey } from '@/lib/query-keys';
import { toast } from '@/stores/toast.store';
import { BranchGalleryEditDrawer } from './branch-gallery-edit-drawer';
import { BRANCH_GALLERY_CATEGORY_OPTIONS } from './ecommerce.constants';

const ALLOWED_GALLERY_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_GALLERY_BYTES = 5 * 1024 * 1024;
const MAX_GALLERY_COUNT = 12;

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
  const [editingPhoto, setEditingPhoto] = useState<BranchGalleryPhoto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BranchGalleryPhoto | null>(null);

  const invalidateGallery = () => {
    void queryClient.invalidateQueries({
      queryKey: tenantQueryKey(orgId, branchId ?? null, 'ecommerce-profile'),
    });
    void queryClient.invalidateQueries({ queryKey: ['public'] });
  };

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!ALLOWED_GALLERY_MIME.has(file.type)) {
        throw new Error('Format foto harus JPG, PNG, atau WebP.');
      }
      if (file.size > MAX_GALLERY_BYTES) {
        throw new Error('Ukuran foto maksimal 5 MB.');
      }
      const dataUrl = await readFileAsDataUrl(file);
      return apiRequest<{ photo: BranchGalleryPhoto; gallery_photos: BranchGalleryPhoto[] }>(
        '/ecommerce/store-profile/gallery-photo',
        {
          method: 'POST',
          organizationId: orgId,
          branchId,
          body: {
            filename: file.name,
            mime_type: file.type,
            data_url: dataUrl,
            category,
            caption: caption.trim() || undefined,
            is_cover: isCover,
          },
        },
      );
    },
    onSuccess: () => {
      setCaption('');
      setIsCover(false);
      toast.success('Foto lokasi cabang berhasil diunggah dan tampil di halaman publik.');
      invalidateGallery();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengunggah foto lokasi.')),
    onSettled: () => {
      if (fileRef.current) fileRef.current.value = '';
    },
  });

  const updateMutation = useMutation({
    mutationFn: (payload: {
      photoId: string;
      category?: BranchGalleryCategory;
      caption?: string;
      is_cover?: boolean;
    }) =>
      apiRequest<{ photo: BranchGalleryPhoto; gallery_photos: BranchGalleryPhoto[] }>(
        `/ecommerce/store-profile/gallery-photo/${payload.photoId}`,
        {
          method: 'PATCH',
          organizationId: orgId,
          branchId,
          body: {
            category: payload.category,
            caption: payload.caption,
            is_cover: payload.is_cover,
          },
        },
      ),
    onSuccess: (_res, vars) => {
      setEditingPhoto(null);
      toast.success(
        vars.is_cover && vars.category === undefined
          ? 'Foto sampul utama cabang berhasil diperbarui.'
          : 'Detail foto galeri cabang berhasil diperbarui.',
      );
      invalidateGallery();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal memperbarui foto galeri.')),
  });

  const deleteMutation = useMutation({
    mutationFn: (photoId: string) =>
      apiRequest(`/ecommerce/store-profile/gallery-photo/${photoId}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      }),
    onSuccess: () => {
      setPendingDelete(null);
      toast.success('Foto dihapus dari galeri cabang.');
      invalidateGallery();
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menghapus foto.')),
  });

  function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_GALLERY_MIME.has(file.type)) {
      toast.error('Format foto tidak didukung. Gunakan file JPG, PNG, atau WebP.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_GALLERY_BYTES) {
      toast.error('Ukuran foto melebihi batas maksimal 5 MB.');
      e.target.value = '';
      return;
    }
    uploadMutation.mutate(file);
  }

  const isFull = photos.length >= MAX_GALLERY_COUNT;

  return (
    <Panel
      title={`4. Galeri Foto Cabang (${photos.length}/${MAX_GALLERY_COUNT})`}
      description="Unggah foto tampak depan, ruang grooming, klinik, kamar pet hotel, dan rak produk (JPG/PNG/WebP, maks. 5 MB). Dipindai antivirus otomatis."
      actions={
        <Badge tone={isFull ? 'warn' : photos.length >= 3 ? 'ok' : 'neutral'}>
          {isFull ? 'Kuota Penuh (12/12)' : `${photos.length}/12 Foto`}
        </Badge>
      }
    >
      <div className="space-y-5">
        {canManage && isFull && (
          <div className="flex items-start gap-2.5 rounded-xl border border-warn-500/40 bg-warn-50/75 px-4 py-3 text-xs text-warn-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-warn-600" aria-hidden="true" />
            <span>
              <strong>Galeri foto sudah mencapai batas maksimal (12/12).</strong> Hapus salah satu
              foto lama terlebih dahulu apabila ingin mengunggah foto baru.
            </span>
          </div>
        )}

        {canManage && !isFull && (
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
              <Field
                label="Keterangan Singkat (opsional)"
                htmlFor="gal-caption"
                hint={`${caption.length}/160 karakter`}
              >
                <Input
                  id="gal-caption"
                  maxLength={160}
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
                Pilih &amp; Unggah Foto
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
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {photos.map((photo) => {
              const imgUrl = resolveApiMediaUrl(photo.url);
              const catLabel =
                BRANCH_GALLERY_CATEGORY_OPTIONS.find((o) => o.value === photo.category)?.label ??
                photo.category;
              return (
                <div
                  key={photo.id}
                  className="group flex flex-col overflow-hidden rounded-xl border border-line bg-white shadow-2xs transition-shadow hover:shadow-sm"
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
                      <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-warn-500 px-2.5 py-0.5 text-[10.5px] font-bold text-ink shadow-xs">
                        <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                        Sampul
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
                    <div className="min-w-0">
                      <Badge tone="neutral">{catLabel}</Badge>
                      {photo.caption ? (
                        <p className="mt-1.5 line-clamp-2 text-xs text-ink-soft">{photo.caption}</p>
                      ) : (
                        <p className="mt-1.5 text-[11px] italic text-ink-mute">
                          Tanpa keterangan
                        </p>
                      )}
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-line/80 pt-2">
                        {!photo.is_cover ? (
                          <button
                            type="button"
                            disabled={updateMutation.isPending}
                            onClick={() =>
                              updateMutation.mutate({ photoId: photo.id, is_cover: true })
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-warn-500/40 bg-warn-50/70 px-2 py-1 text-[11px] font-semibold text-warn-800 transition-colors hover:bg-warn-100 disabled:opacity-50"
                          >
                            <Star className="h-3 w-3" aria-hidden="true" />
                            <span>Jadikan Sampul</span>
                          </button>
                        ) : (
                          <span className="text-[11px] font-medium text-forest-700">
                            Sampul Utama
                          </span>
                        )}

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Ubah foto"
                            disabled={updateMutation.isPending}
                            onClick={() => setEditingPhoto(photo)}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-paper/60 px-2 text-[11px] font-medium text-ink-soft hover:bg-paper-deep hover:text-ink"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>Ubah</span>
                          </button>
                          <button
                            type="button"
                            aria-label="Hapus foto"
                            disabled={deleteMutation.isPending}
                            onClick={() => setPendingDelete(photo)}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-mute hover:bg-danger-50 hover:text-danger-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <BranchGalleryEditDrawer
        photo={editingPhoto}
        saving={updateMutation.isPending}
        onClose={() => setEditingPhoto(null)}
        onSave={(payload) => updateMutation.mutate(payload)}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) deleteMutation.mutate(pendingDelete.id);
        }}
        loading={deleteMutation.isPending}
        tone="danger"
        title="Hapus foto galeri cabang?"
        description={
          pendingDelete
            ? `Foto "${pendingDelete.caption || BRANCH_GALLERY_CATEGORY_OPTIONS.find((o) => o.value === pendingDelete.category)?.label || pendingDelete.category}" akan dihapus permanen dari halaman publik cabang.`
            : null
        }
        confirmLabel="Ya, hapus foto"
      />
    </Panel>
  );
}
