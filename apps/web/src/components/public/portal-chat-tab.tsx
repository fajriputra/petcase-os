'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, ImagePlus, Loader2, MessageSquare, Send } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { InfiniteScrollSentinel } from '@/components/shared/infinite-scroll-sentinel';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Input, Select } from '@/components/ui/field';
import { useServerInfiniteList } from '@/hooks/use-server-infinite-list';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatEnumLabel } from '@/lib/format';
import { readFileAsDataUrl, resolveSafeChatAttachmentUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import { PORTAL_CHAT_TYPE_OPTIONS } from './portal.constants';
import type {
  PortalChatMessageItem,
  PortalChatTabProps,
  PortalChatThreadItem,
} from './portal.types';
import type { PublicDirectoryBranch } from './public.types';

export function PortalChatTab({ enabled }: PortalChatTabProps) {
  const qc = useQueryClient();
  const [selectedThreadId, setSelectedThreadId] = useState<string>('');
  const [replyBody, setReplyBody] = useState('');
  const [chatUploading, setChatUploading] = useState(false);
  const chatPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [newChatBranch, setNewChatBranch] = useState('');
  const [newChatType, setNewChatType] = useState('GENERAL');
  const [newChatSubject, setNewChatSubject] = useState('');
  const [newChatMessage, setNewChatMessage] = useState('');

  const threadsFeed = useServerInfiniteList<PortalChatThreadItem>({
    queryKey: ['portal', 'chat', 'threads'],
    enabled,
    pageSize: 10,
    fetchPage: async (page, pageSize) => {
      const res = await apiRequest<PortalChatThreadItem[]>(
        `/portal/chat/threads?page=${page}&page_size=${pageSize}`,
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const activeThreadId = selectedThreadId || threadsFeed.items[0]?.id || '';

  const messagesQuery = useInfiniteQuery({
    queryKey: ['portal', 'chat', 'messages', activeThreadId],
    enabled: enabled && Boolean(activeThreadId),
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const res = await apiRequest<{
        thread?: PortalChatThreadItem;
        messages: PortalChatMessageItem[];
      }>(
        `/portal/chat/threads/${activeThreadId}/messages?page=${Number(pageParam)}&page_size=20`,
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

  const activeThreadFromList = threadsFeed.items.find((t) => t.id === activeThreadId) ?? null;
  const activeThread = messagesQuery.data?.pages[0]?.data.thread ?? activeThreadFromList;
  const isActiveThreadArchived = activeThread?.status === 'ARCHIVED';

  const chronologicalMessages = useMemo(
    () =>
      [...(messagesQuery.data?.pages ?? [])].reverse().flatMap((page) => page.data.messages ?? []),
    [messagesQuery.data?.pages],
  );

  const branchesQuery = useQuery({
    queryKey: ['public', 'discover', 'chat-targets'],
    enabled,
    queryFn: async () =>
      (await apiRequest<PublicDirectoryBranch[]>('/public/discover?page=1&page_size=100')).data,
  });

  const createThreadMutation = useMutation({
    mutationFn: () => {
      const [orgSlug, branchCode] = newChatBranch.split('::');
      return apiRequest<{ thread: { id: string } }>('/portal/chat/threads', {
        method: 'POST',
        body: {
          org_slug: orgSlug,
          branch_code: branchCode,
          thread_type: newChatType,
          subject: newChatSubject.trim(),
          initial_message: newChatMessage.trim(),
        },
      });
    },
    onSuccess: (res) => {
      toast.success('Percakapan dengan cabang dimulai.');
      setSelectedThreadId(res.data.thread.id);
      setNewChatSubject('');
      setNewChatMessage('');
      void qc.invalidateQueries({ queryKey: ['portal', 'chat'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memulai chat.')),
  });

  const sendMsgMutation = useMutation({
    mutationFn: (payload: { body: string; attachment_url?: string }) =>
      apiRequest(`/portal/chat/threads/${activeThreadId}/messages`, {
        method: 'POST',
        body: payload,
      }),
    onSuccess: () => {
      setReplyBody('');
      void qc.invalidateQueries({ queryKey: ['portal', 'chat'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal mengirim pesan.')),
  });

  async function handlePortalPhotoSelect(file: File | undefined) {
    if (!file || !activeThreadId || isActiveThreadArchived) return;
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran foto maksimal 5 MB.');
      return;
    }
    try {
      setChatUploading(true);
      const dataUrl = await readFileAsDataUrl(file);
      const up = await apiRequest<{ attachment_url: string }>(
        `/portal/chat/threads/${activeThreadId}/photo`,
        {
          method: 'POST',
          body: {
            filename: file.name,
            mime_type: file.type || 'image/jpeg',
            data_url: dataUrl,
          },
        },
      );
      await sendMsgMutation.mutateAsync({
        body: replyBody.trim() || 'Mengirim lampiran foto',
        attachment_url: up.data.attachment_url,
      });
      toast.success('Foto berhasil dikirim.');
    } catch (e) {
      toast.error(describeApiError(e, 'Gagal mengunggah foto chat.'));
    } finally {
      setChatUploading(false);
      if (chatPhotoInputRef.current) {
        chatPhotoInputRef.current.value = '';
      }
    }
  }

  const branchOptions = (branchesQuery.data ?? []).map((b) => ({
    value: `${b.org_slug}::${b.branch_code}`,
    label: `${b.org_name} — ${b.branch_name}`,
  }));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)]">
      <div className="space-y-3">
        <div className="space-y-2 rounded-xl border border-line bg-paper/35 p-4">
          <p className="text-xs font-semibold uppercase text-ink-mute">
            Mulai Chat / Tele-Triage Baru
          </p>
          <Select
            value={newChatBranch}
            placeholder="Pilih cabang tujuan…"
            options={branchOptions}
            onChange={(e) => setNewChatBranch(e.target.value)}
          />
          <Select
            value={newChatType}
            placeholder="Pilih jenis percakapan…"
            options={PORTAL_CHAT_TYPE_OPTIONS}
            onChange={(e) => setNewChatType(e.target.value)}
          />
          <Input
            value={newChatSubject}
            onChange={(e) => setNewChatSubject(e.target.value)}
            placeholder="Topik pesan (mis. Konsultasi muntah ringan)"
          />
          <Input
            value={newChatMessage}
            onChange={(e) => setNewChatMessage(e.target.value)}
            placeholder="Tuliskan pesan pertama Anda…"
          />
          <Button
            type="button"
            size="sm"
            loading={createThreadMutation.isPending}
            disabled={!newChatBranch || !newChatSubject.trim() || !newChatMessage.trim()}
            onClick={() => createThreadMutation.mutate()}
          >
            Mulai Percakapan
          </Button>
        </div>

        <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {threadsFeed.items.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedThreadId(t.id)}
              className={cn(
                'w-full rounded-xl border p-3 text-left text-xs transition-colors',
                t.id === activeThreadId
                  ? 'border-forest-700 bg-forest-50/70'
                  : 'border-line bg-white hover:bg-paper/45',
              )}
            >
              <p className="font-semibold text-ink">{t.subject}</p>
              <p className="mt-0.5 text-ink-mute">
                {t.branch_name ?? 'Cabang'} · {formatEnumLabel(t.thread_type)}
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
      </div>

      <div className="flex flex-col justify-between rounded-xl border border-line bg-paper/30 p-4">
        {!activeThreadId ? (
          <EmptyState
            icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
            title="Pilih atau mulai percakapan"
            description="Chat dengan resepsionis atau dokter hewan cabang tampil di panel ini."
          />
        ) : (
          <>
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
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
                        Memuat pesan sebelumnya…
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
                      'rounded-xl px-3.5 py-2.5 text-xs',
                      m.sender_role === 'CUSTOMER'
                        ? 'ml-8 bg-forest-700 text-white'
                        : 'mr-8 border border-line bg-white text-ink',
                    )}
                  >
                    <p className="font-semibold opacity-80">{m.sender_name}</p>
                    {imgSrc && (
                      <a
                        href={imgSrc}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1.5 block"
                      >
                        <img
                          src={imgSrc}
                          alt="Lampiran foto chat"
                          className="max-h-48 rounded-lg border border-black/10 object-cover"
                        />
                      </a>
                    )}
                    <p className="mt-1">{m.body}</p>
                  </div>
                );
              })}
            </div>
            {isActiveThreadArchived ? (
              <div className="mt-3 flex items-center gap-2 rounded-lg border border-line bg-paper-deep/60 px-3.5 py-2.5 text-xs text-ink-soft">
                <Archive className="h-4 w-4 shrink-0 text-ink-mute" aria-hidden="true" />
                <span>Percakapan ini telah diarsipkan dan tidak lagi menerima pesan baru.</span>
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-2 border-t border-line pt-3">
                <input
                  ref={chatPhotoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => void handlePortalPhotoSelect(e.target.files?.[0])}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  loading={chatUploading}
                  iconLeft={<ImagePlus className="h-3.5 w-3.5" />}
                  onClick={() => chatPhotoInputRef.current?.click()}
                >
                  Foto
                </Button>
                <Input
                  value={replyBody}
                  onChange={(e) => setReplyBody(e.target.value)}
                  placeholder="Ketik balasan Anda…"
                />
                <Button
                  type="button"
                  size="sm"
                  loading={sendMsgMutation.isPending}
                  disabled={!replyBody.trim()}
                  iconLeft={<Send className="h-3.5 w-3.5" />}
                  onClick={() => sendMsgMutation.mutate({ body: replyBody.trim() })}
                >
                  Kirim
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
