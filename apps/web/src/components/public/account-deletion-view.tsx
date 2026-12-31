'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Alert, Skeleton } from '@/components/ui/feedback';
import { Field, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { usePublicSiteConfig } from '@/hooks/use-public-site-config';
import {
  ApiClientError,
  apiRequest,
  describeApiError,
  hasBrowserSessionHint,
} from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { toast } from '@/stores/toast.store';
import { accountDeletionSchema } from './public.schemas';
import type { AccountDeletionRequestItem } from './public.types';
import { PublicNavbar } from './public-navbar';

export function AccountDeletionView() {
  const queryClient = useQueryClient();
  const siteConfig = usePublicSiteConfig();
  const pawrent = siteConfig.data?.pawrent_app_content;
  const deletionTitle =
    pawrent?.account_deletion_title?.trim() || 'Permintaan Penghapusan Akun Mandiri';
  const deletionInfoHtml = pawrent?.account_deletion_info_rich?.html?.trim() ?? '';
  const deletionInfoPlain =
    pawrent?.account_deletion_info?.trim() ||
    'Sesuai prinsip perlindungan data pribadi, Anda dapat mengajukan penghapusan akun pribadi Anda. Rekam medis historis dan faktur yang terikat kewajiban hukum akan dipseudonimisasi tanpa merusak integritas catatan klinis/keuangan.';

  const [confirmOpen, setConfirmOpen] = useState(false);
  const form = useZodForm(accountDeletionSchema, { reason: '' });

  const [sessionState, setSessionState] = useState<'checking' | 'guest' | 'authenticated'>(
    'checking',
  );

  useEffect(() => {
    setSessionState(hasBrowserSessionHint() ? 'authenticated' : 'guest');
  }, []);

  const hasSession = sessionState === 'authenticated';

  const statusQuery = useQuery({
    queryKey: ['me', 'account-deletion'],
    enabled: hasSession,
    queryFn: async () =>
      (await apiRequest<AccountDeletionRequestItem | null>('/me/account-deletion')).data,
    retry: false,
  });

  const requestMutation = useMutation({
    mutationFn: (reason: string) =>
      apiRequest<AccountDeletionRequestItem>('/me/account-deletion', {
        method: 'POST',
        body: { reason },
      }),
    onSuccess: () => {
      setConfirmOpen(false);
      form.reset({ reason: '' });
      toast.success('Permintaan penghapusan akun dijadwalkan dengan masa tenggang 14 hari.');
      void queryClient.invalidateQueries({ queryKey: ['me', 'account-deletion'] });
    },
    onError: (err) => {
      setConfirmOpen(false);
      toast.error(describeApiError(err, 'Gagal mengajukan penghapusan akun.'));
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => apiRequest('/me/account-deletion', { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Permintaan penghapusan akun berhasil dibatalkan.');
      void queryClient.invalidateQueries({ queryKey: ['me', 'account-deletion'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal membatalkan permintaan.')),
  });

  const isUnauth =
    sessionState === 'guest' ||
    (statusQuery.error instanceof ApiClientError && statusQuery.error.isUnauthenticated);

  return (
    <div className="min-h-screen bg-paper">
      <PublicNavbar />
      <main className="mx-auto max-w-2xl space-y-6 px-4 py-10 sm:px-6">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.12em] text-danger-600">
            Hak Privasi Pengguna · UU PDP
          </p>
          <h1 className="mt-1.5 font-display text-3xl tracking-tight text-ink">{deletionTitle}</h1>
          {deletionInfoHtml ? (
            <div className="mt-3 rounded-xl border border-line bg-white p-4">
              <RichTextRenderer
                html={deletionInfoHtml}
                className="!text-sm !leading-relaxed !text-ink-soft [&>*+*]:!mt-2"
              />
            </div>
          ) : (
            <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{deletionInfoPlain}</p>
          )}
        </div>

        {sessionState === 'checking' || statusQuery.isLoading ? (
          <Skeleton className="h-44 w-full" />
        ) : isUnauth ? (
          <Panel
            title="Masuk terlebih dahulu untuk verifikasi identitas"
            description="Demi keamanan, permintaan penghapusan akun hanya dapat diajukan oleh pemilik akun yang sedang login."
          >
            <Link
              href="/auth/login"
              className="inline-flex h-10 items-center rounded-lg bg-forest-700 px-4 text-sm font-medium text-white hover:bg-forest-800"
            >
              Masuk ke Akun Anda
            </Link>
          </Panel>
        ) : statusQuery.data ? (
          <Panel title="Status Permintaan Penghapusan Akun">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium text-ink">Jadwal eksekusi permanen</span>
                <Badge tone="warn">Menunggu Masa Tenggang 14 Hari</Badge>
              </div>
              <Alert tone="warn">
                Akun Anda dijadwalkan dihapus/dipseudonimisasi pada{' '}
                <strong>{formatDateTime(statusQuery.data.scheduled_purge_at)}</strong>. Anda masih
                dapat membatalkan permintaan ini sebelum tanggal tersebut.
              </Alert>
              {statusQuery.data.reason && (
                <p className="text-xs text-ink-soft">Alasan tercatat: {statusQuery.data.reason}</p>
              )}
              <Button
                variant="secondary"
                loading={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate()}
              >
                Batalkan Penghapusan
              </Button>
            </div>
          </Panel>
        ) : (
          <Panel
            title="Ajukan Penghapusan Akun"
            description="Setelah diajukan, akun memasuki masa tenggang 14 hari sebelum data pribadi dihapus."
          >
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (form.validate()) setConfirmOpen(true);
              }}
              className="space-y-4"
            >
              <Field
                label="Alasan penghapusan akun"
                htmlFor="del-reason"
                required
                error={form.errors.reason}
              >
                <Textarea
                  id="del-reason"
                  rows={3}
                  placeholder="Tuliskan alasan singkat Anda mengajukan penghapusan akun…"
                  invalid={Boolean(form.errors.reason)}
                  value={form.values.reason}
                  onChange={(e) => form.setValue('reason', e.target.value)}
                />
              </Field>
              <Button type="submit" variant="danger" iconLeft={<Trash2 className="h-4 w-4" />}>
                Ajukan Hapus Akun
              </Button>
            </form>
          </Panel>
        )}

        <ConfirmDialog
          open={confirmOpen}
          tone="danger"
          title="Jadwalkan penghapusan akun Anda?"
          description={
            <span className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger-600" aria-hidden="true" />
              <span>
                Permintaan ini akan dicatat di log audit keamanan dan dijadwalkan dalam 14 hari.
                Anda tetap dapat membatalkannya sebelum tanggal eksekusi.
              </span>
            </span>
          }
          confirmLabel="Ya, jadwalkan penghapusan"
          loading={requestMutation.isPending}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => requestMutation.mutate(form.values.reason)}
        />
      </main>
    </div>
  );
}
