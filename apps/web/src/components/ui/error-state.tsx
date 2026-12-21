import { AlertCircle, LockKeyhole, RefreshCw } from 'lucide-react';
import { ApiClientError } from '@/lib/api-client';
import { Button } from './button';

/**
 * Status galat yang membedakan "tidak punya izin" (403) dari kegagalan lain,
 * agar pengguna tahu apakah perlu menghubungi admin atau mencoba ulang.
 */
export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const forbidden = error instanceof ApiClientError && error.isForbidden;
  return (
    <div className="rounded-xl border border-line bg-white px-6 py-10 text-center">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-paper-deep text-ink-soft">
        {forbidden ? <LockKeyhole className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
      </div>
      <p className="font-display text-lg text-ink">
        {forbidden ? 'Anda tidak memiliki akses ke bagian ini' : 'Data belum dapat dimuat'}
      </p>
      <p className="mx-auto mt-1.5 max-w-sm text-sm text-ink-mute">
        {forbidden
          ? 'Hubungi pemilik atau manajer bisnis bila Anda memerlukan izin tambahan.'
          : error instanceof ApiClientError
            ? error.message
            : 'Periksa koneksi Anda lalu coba lagi.'}
      </p>
      {!forbidden && onRetry && (
        <div className="mt-5 flex justify-center">
          <Button
            variant="secondary"
            size="sm"
            iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={onRetry}
          >
            Coba lagi
          </Button>
        </div>
      )}
    </div>
  );
}
