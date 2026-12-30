'use client';

import { Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { BranchGalleryCategory, BranchGalleryPhoto } from '@/components/public/public.types';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { resolveApiMediaUrl } from '@/lib/media-url';
import { BRANCH_GALLERY_CATEGORY_OPTIONS } from './ecommerce.constants';

interface BranchGalleryEditDrawerProps {
  photo: BranchGalleryPhoto | null;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: {
    photoId: string;
    category: BranchGalleryCategory;
    caption: string;
    is_cover: boolean;
  }) => void;
}

export function BranchGalleryEditDrawer({
  photo,
  saving,
  onClose,
  onSave,
}: BranchGalleryEditDrawerProps) {
  const [category, setCategory] = useState<BranchGalleryCategory>('INTERIOR');
  const [caption, setCaption] = useState('');
  const [isCover, setIsCover] = useState(false);

  useEffect(() => {
    if (!photo) return;
    setCategory(photo.category);
    setCaption(photo.caption ?? '');
    setIsCover(photo.is_cover);
  }, [photo]);

  const imgUrl = photo ? resolveApiMediaUrl(photo.url) : null;

  return (
    <Drawer
      open={Boolean(photo)}
      title="Ubah Detail Foto Galeri"
      description="Perbarui kategori area, keterangan singkat, atau jadikan foto ini sebagai sampul utama cabang."
      onClose={onClose}
      size="sm"
      footer={
        <>
          <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>
            Batal
          </Button>
          <Button
            type="button"
            loading={saving}
            iconLeft={<Save className="h-4 w-4" />}
            onClick={() => {
              if (!photo) return;
              onSave({
                photoId: photo.id,
                category,
                caption: caption.trim(),
                is_cover: isCover,
              });
            }}
          >
            Simpan Perubahan
          </Button>
        </>
      }
    >
      {photo && (
        <div className="space-y-4">
          {imgUrl && (
            <div className="overflow-hidden rounded-xl border border-line bg-paper">
              <img
                src={imgUrl}
                alt={photo.caption || photo.category}
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          )}

          <Field label="Sisi / Area Foto" htmlFor="edit-gal-cat">
            <Select
              id="edit-gal-cat"
              value={category}
              options={BRANCH_GALLERY_CATEGORY_OPTIONS}
              onChange={(e) => setCategory(e.target.value as BranchGalleryCategory)}
            />
          </Field>

          <Field
            label="Keterangan Singkat (opsional)"
            htmlFor="edit-gal-caption"
            hint={`${caption.length}/160 karakter`}
          >
            <Input
              id="edit-gal-caption"
              maxLength={160}
              placeholder="Contoh: Ruang grooming ber-AC dengan alat steril"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
            />
          </Field>

          <div className="rounded-xl border border-line bg-paper/45 p-3.5">
            <CheckboxField
              name="edit-gal-cover"
              label="Jadikan foto sampul utama cabang"
              description="Foto sampul tampil paling depan di direktori publik & pratinjau Google."
              checked={isCover}
              onChange={(e) => setIsCover(e.target.checked)}
            />
          </div>
        </div>
      )}
    </Drawer>
  );
}
