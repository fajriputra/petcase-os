'use client';

import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Archive, CheckCircle2, ImagePlus, Loader2, MessageSquare, Send } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { InfiniteScrollSentinel } from '@/components/shared/infinite-scroll-sentinel';
import { Button } from '@/components/ui/button';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerInfiniteList } from '@/hooks/use-server-infinite-list';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { readFileAsDataUrl, resolveSafeChatAttachmentUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import type { BranchChatInnerProps, ChatThreadDetailResponse, ChatThreadRow } from './chat.types';

export function BranchChatInner({ orgId, branchId, canManage }: BranchChatInnerProps) {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string>('');
  const [replyBody, setReplyBody] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSelectedId('');
    setReplyBody('');
  }, [branchId]);

  const threadsFeed = useServerInfiniteList<ChatThreadRow>({
    queryKey: ['chat', orgId, branchId, 'threads'],
    enabled: Boolean(branchId),
    pageSize: 10,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<ChatThreadRow[]>(
        `/chat/threads?page=${page}&page_size=${pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const activeId = selectedId || threadsFeed.items[0]?.id || '';

  const messagesQuery = useInfiniteQuery({
    queryKey: ['chat', orgId, branchId, 'messages', activeId],
    enabled: Boolean(branchId && activeId),
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const res = await apiRequest<ChatThreadDetailResponse>(
        `/chat/threads/${activeId}/messages?page=${Number(pageParam)}&page_size=20`,
        { organizationId: orgId, branchId },
      );
      return { data: res.data, meta: res.meta };
    },
    getNextPageParam: (lastPage) => {
      const meta = lastPage.meta;
      if (typeof meta?.page === 'number' && typeof meta?.total_pages === 'number') {
        return meta.page < meta.total_pages ? meta.page + 1 : undefined;
      }
      return undefined;
    },
  });

  const activeThreadFromList = threadsFeed.items.find((t) => t.id === activeId) ?? null;
  const activeThread = messagesQuery.data?.pages[0]?.data.thread ?? activeThreadFromList;
  const isActiveThreadArchived = activeThread?.status === 'ARCHIVED';
  const chronologicalMessages = useMemo(
    () =>
      [...(messagesQuery.data?.pages ?? [])].reverse().flatMap((page) => page.data.messages ?? []),
    [messagesQuery.data?.pages],
  );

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
    if (!file || !activeId || isActiveThreadArchived) return;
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

  if (threadsFeed.isLoading) return <Skeleton className="h-64 w-full" />;
  if (threadsFeed.isError) {
    return <ErrorState error={threadsFeed.error} onRetry={threadsFeed.refetch} />;
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.35fr)]">
      <Panel title={`Percakapan Masuk (${threadsFeed.totalItems})`}>
        {threadsFeed.items.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada chat masuk"
            description="Pesan pelanggan dan permintaan Tele-Triage dari Portal Anabul akan tampil di sini."
          />
        ) : (
          <div className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">
            {threadsFeed.items.map((t) => (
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
                    {formatEnumLabel(t.thread_type)}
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
            <InfiniteScrollSentinel
              hasNextPage={threadsFeed.hasNextPage}
              isFetchingNextPage={threadsFeed.isFetchingNextPage}
              onLoadMore={threadsFeed.fetchNextPage}
              totalLoaded={threadsFeed.items.length}
              totalItems={threadsFeed.totalItems}
              endLabel="Semua percakapan ditampilkan"
            />
          </div>
        )}
      </Panel>

      <Panel
        title={activeThread?.subject ?? 'Ruang Percakapan'}
        actions={
          canManage && activeId && activeThread?.status === 'OPEN' ? (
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
              {messagesQuery.hasNextPage && (
                <div className="flex justify-center pb-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={messagesQuery.isFetchingNextPage}
                    onClick={() => void messagesQuery.fetchNextPage()}
                  >
                    {messagesQuery.isFetchingNextPage ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        Memuat riwayat pesan…
                      </span>
                    ) : (
                      'Muat pesan sebelumnya'
                    )}
                  </Button>
                </div>
              )}
              {chronologicalMessages.map((m) => {
                const imgSrc = resolveSafeChatAttachmentUrl(m.attachment_url);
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
                      {m.sender_name} ({formatEnumLabel(m.sender_role)})
                    </p>
                    {imgSrc && (
                      <a
                        href={imgSrc}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 block"
                      >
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

            {isActiveThreadArchived ? (
              <div className="flex items-center gap-2 rounded-xl border border-line bg-paper-deep/60 px-4 py-3 text-xs text-ink-soft">
                <Archive className="h-4 w-4 shrink-0 text-ink-mute" aria-hidden="true" />
                <span>Percakapan ini telah diarsipkan dan tidak lagi menerima pesan baru.</span>
              </div>
            ) : (
              canManage && (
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
              )
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
