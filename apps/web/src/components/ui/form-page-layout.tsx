'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { FormPageLayoutProps } from './form-page-layout.types';
import { Panel } from './panel';

/**
 * Tata letak standar untuk halaman Tambah / Ubah (Create / Edit).
 * Menyediakan navigasi kembali ke daftar utama dan kartu formulir responsif.
 */
export function FormPageLayout({
  backHref,
  backLabel = 'Kembali ke daftar',
  title,
  description,
  children,
  maxWidthClass = 'max-w-6xl',
}: FormPageLayoutProps) {
  return (
    <div className={`mx-auto w-full ${maxWidthClass} space-y-5`}>
      <div>
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>
      </div>

      <Panel>
        {(title || description) && (
          <div className="mb-5 border-b border-line pb-4">
            {title && <h2 className="font-display text-lg font-medium text-ink">{title}</h2>}
            {description && <p className="mt-1 text-sm text-ink-mute">{description}</p>}
          </div>
        )}
        {children}
      </Panel>
    </div>
  );
}
