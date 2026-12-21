'use client';

import Link from 'next/link';
import { Button } from './button';
import type { FormPageActionsProps } from './form-page-layout.types';

/**
 * Bilah aksi bawah standar untuk halaman Tambah / Ubah (Batal & Simpan).
 */
export function FormPageActions({
  cancelHref,
  cancelLabel = 'Batal',
  submitLabel = 'Simpan',
  loading = false,
  disabled = false,
  onCancel,
}: FormPageActionsProps) {
  return (
    <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5 border-t border-line pt-5">
      {onCancel ? (
        <Button type="button" variant="secondary" onClick={onCancel} disabled={loading}>
          {cancelLabel}
        </Button>
      ) : (
        <Link
          href={cancelHref}
          className="inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg border border-line-strong bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-paper-deep"
        >
          {cancelLabel}
        </Link>
      )}
      <Button type="submit" loading={loading} disabled={disabled}>
        {submitLabel}
      </Button>
    </div>
  );
}
