'use client';

import { useMutation } from '@tanstack/react-query';
import { ImagePlus, Trash2 } from 'lucide-react';
import { useRef } from 'react';
import { ProductThumbnail } from '@/components/shared/product-thumbnail';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { readFileAsDataUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import type { ProductImageFieldProps } from './inventory.types';

/**
 * Field unggah foto produk (JPG/PNG/WebP maks. 5 MB) + pratinjau langsung dan opsi URL HTTPS.
 */
export function ProductImageField({
  orgId,
  value,
  productName,
  error,
  onChange,
}: ProductImageFieldProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const dataUrl = await readFileAsDataUrl(file);
      return (
        await apiRequest<{ image_url: string }>('/products/upload-image', {
          method: 'POST',
          organizationId: orgId,
          body: { data_url: dataUrl },
        })
      ).data;
    },
    onSuccess: (res) => {
      onChange(res.image_url);
      toast.success('Foto produk berhasil diunggah.');
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal mengunggah foto produk.')),
  });

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran foto produk maksimal 5 MB.');
      return;
    }
    uploadMutation.mutate(file);
  }

  return (
    <Field
      label="Foto produk (opsional)"
      htmlFor="p-image-url"
      hint="Ditampilkan pada etalase toko online, belanja publik, dan kasir POS. Format JPG/PNG/WebP maks. 5 MB."
      error={error}
    >
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-paper/35 p-3.5 sm:flex-row sm:items-center">
        <ProductThumbnail
          imageUrl={value || null}
          alt={productName || 'Pratinjau foto produk'}
          className="h-20 w-20 shrink-0"
          iconClassName="h-6 w-6"
        />
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleFileChange}
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              loading={uploadMutation.isPending}
              loadingText="Mengunggah…"
              iconLeft={<ImagePlus className="h-3.5 w-3.5" />}
              onClick={() => fileInputRef.current?.click()}
            >
              Unggah Foto Produk
            </Button>
            {value && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                iconLeft={<Trash2 className="h-3.5 w-3.5 text-clay-600" />}
                onClick={() => onChange('')}
              >
                Hapus
              </Button>
            )}
          </div>
          <Input
            id="p-image-url"
            placeholder="Atau tempel tautan gambar HTTPS (opsional)"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      </div>
    </Field>
  );
}
