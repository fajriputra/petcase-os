'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ImagePlus, MessageSquare, Send } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime } from '@/lib/format';
import { readFileAsDataUrl, resolveApiMediaUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';

interface ThreadRow {
  id: string;
  subject: string;
  thread_type: string;
  status: string;
  portal_user_name: string | null;
  customer_name: string | null;
  last_message_preview: string | null;
  unread_count: number;
  last_message_at: string;
}

interface MessageRow {
  id: string;
  sender_role: string;
  sender_name: string;
  body: string;
  attachment_url?: string | null;
  created_at: string;
}

export function BranchChatInner({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string>('');
  const [replyBody, setReplyBody] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const threadsQuery = useQuery({
    queryKey: ['chat', orgId, branchId, 'threads'],
    enabled: Boolean(branchId),
    queryFn: async () =>
      (await apiRequest<ThreadRow[]>('/chat/threads', { organizationId: orgId, branchId })).data,
  });

  const activeId = selectedId || threadsQuery.data?.[0]?.id || '';

  const messagesQuery = useQuery({
    queryKey: ['chat', orgId, branchId, 'messages', activeId],
    enabled: Boolean(branchId && activeId),
    queryFn: async () =>
      (
        await apiRequest<{ thread: ThreadRow; messages: MessageRow[] }>(
          `/chat/threads/${activeId}/messages`,
          { organizationId: orgId, branchId },
        )
      ).data,
  });

  const sendMutation = useMutation({
    mutationFn: (payload: { body: string; attachment_url?: string }) =>
      apiRequest(`/chat/threads/${activeId}/messages`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: payload,
      }),
    onSuccess: () => {
      setReplyBody('');
      void qc.invalidateQueries({ queryKey: ['chat', orgId, branchId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mengirim pesan.')),
  });

  async function handleBranchPhotoSelect(file: File | undefined) {
    if (!file || !activeId) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran foto maksimal 5 MB.');
      return;
    }
    try {
      setUploadingPhoto(true);
      const dataUrl = await readFileAsDataUrl(file);
      const up = await apiRequest<{ attachment_url: string }>(`/chat/threads/${activeId}/photo`, {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          filename: file.name,
          mime_type: file.type || 'image/jpeg',
          data_url: dataUrl,
        },
      });
      await sendMutation.mutateAsync({
        body: replyBody.trim() || 'Mengirim lampiran foto',
        attachment_url: up.data.attachment_url,
      });
      toast.success('Foto berhasil dikirim ke pelanggan.');
    } catch (e) {
      toast.error(describeApiError(e, 'Gagal mengunggah foto chat.'));
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
    }
  }

  const resolveMutation = useMutation({
    mutationFn: () =>
      apiRequest(`/chat/threads/${activeId}/status`, {
        method: 'PATCH',
        organizationId: orgId,
        branchId,
        body: { status: 'RESOLVED' },
      }),
    onSuccess: () => {
      toast.success('Percakapan ditandai selesai.');
      void qc.invalidateQueries({ queryKey: ['chat', orgId, branchId] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memperbarui status chat.')),
  });

  if (threadsQuery.isLoading) return <Skeleton className="h-64 w-full" />;
  if (threadsQuery.isError) {
    return <ErrorState error={threadsQuery.error} onRetry={() => void threadsQuery.refetch()} />;
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.35fr)]">
      <Panel title={`Percakapan Masuk (${(threadsQuery.data ?? []).length})`}>
        {(threadsQuery.data ?? []).length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada chat masuk"
            description="Pesan pelanggan dan permintaan Tele-Triage dari Portal Anabul akan tampil di sini."
          />
        ) : (
          <div className="space-y-2">
            {(threadsQuery.data ?? []).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedId(t.id)}
                className={cn(
                  'w-full rounded-xl border p-3.5 text-left transition-colors',
                  t.id === activeId
                    ? 'border-forest-700 bg-forest-50/70'
                    : 'border-line bg-white hover:bg-paper/45',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-semibold text-ink">{t.subject}</p>
                  <Badge tone={t.thread_type === 'TELE_TRIAGE' ? 'danger' : 'forest'}>
                    {t.thread_type}
                  </Badge>
                </div>
                <p className="mt-1 truncate text-xs text-ink-soft">
                  {t.customer_name ?? t.portal_user_name ?? 'Pemilik Hewan'} ·{' '}
                  {t.last_message_preview ?? '—'}
                </p>
                <p className="mt-1 text-[11px] text-ink-mute">
                  {formatDateTime(t.last_message_at)}
                </p>
              </button>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        title={messagesQuery.data?.thread.subject ?? 'Ruang Percakapan'}
        actions={
          canManage && activeId && messagesQuery.data?.thread.status === 'OPEN' ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              iconLeft={<CheckCircle2 className="h-3.5 w-3.5" />}
              onClick={() => resolveMutation.mutate()}
            >
              Tandai Selesai
            </Button>
          ) : null
        }
      >
        {!activeId ? (
          <EmptyState
            icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
            title="Pilih percakapan di samping"
            description="Balas pertanyaan pelanggan atau berikan arahan Tele-Triage dokter hewan."
          />
        ) : (
          <div className="space-y-4">
            <div className="max-h-96 space-y-2.5 overflow-y-auto rounded-xl border border-line bg-paper/35 p-4">
              {(messagesQuery.data?.messages ?? []).map((m) => {
                const imgSrc = resolveApiMediaUrl(m.attachment_url);
                return (
                  <div
                    key={m.id}
                    className={cn(
                      'rounded-xl px-4 py-2.5 text-sm',
                      m.sender_role === 'CUSTOMER'
                        ? 'mr-10 border border-line bg-white text-ink'
                        : 'ml-10 bg-forest-700 text-white',
                    )}
                  >
                    <p className="text-xs font-semibold opacity-80">
                      {m.sender_name} ({m.sender_role})
                    </p>
                    {imgSrc && (
                      <a href={imgSrc} target="_blank" rel="noreferrer" className="mt-2 block">
                        <img
                          src={imgSrc}
                          alt="Lampiran foto percakapan"
                          className="max-h-56 rounded-lg border border-black/10 object-cover"
                        />
                      </a>
                    )}
                    <p className="mt-1">{m.body}</p>
                    <p className="mt-1 text-[10px] opacity-70">{formatDateTime(m.created_at)}</p>
                  </div>
                );
              })}
            </div>

            {canManage && (
              <div className="flex items-center gap-2">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handleBranchPhotoSelect(e.target.files?.[0])}
                />
                <Button
                  type="button"
                  variant="secondary"
                  loading={uploadingPhoto}
                  iconLeft={<ImagePlus className="h-4 w-4" />}
                  onClick={() => photoInputRef.current?.click()}
                >
                  Foto
                </Button>
                <Input
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Tulis balasan untuk pemilik hewan…"
                />
                <Button
                  type="button"
                  loading={sendMutation.isPending}
                  disabled={!replyBody.trim()}
                  iconLeft={<Send className="h-4 w-4" />}
                  onClick={() => sendMutation.mutate({ body: replyBody.trim() })}
                >
                  Kirim Balasan
                </Button>
              </div>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
