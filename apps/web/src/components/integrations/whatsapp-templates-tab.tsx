'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Pencil, Plus, Search, ShieldCheck, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Drawer } from '@/components/ui/drawer';
import { Alert, EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { CheckboxField, Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Panel } from '@/components/ui/panel';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { toast } from '@/stores/toast.store';
import { NOTIFICATION_CHANNEL_OPTIONS, TEMPLATE_VARIABLE_CHIPS } from './integrations.constants';
import type { NotificationTemplateItem } from './integrations.types';

const TEMPLATE_FORM_ID = 'whatsapp-template-drawer-form';
const SOAP_TOKEN_PATTERN = /\{\{\s*(subjective|objective|assessment|plan|diagnosis)\s*\}\}/i;

const CHANNEL_FILTER_CHIPS = [
  { id: 'ALL', label: 'Semua Kanal' },
  { id: 'WHATSAPP', label: 'WhatsApp' },
  { id: 'EMAIL', label: 'Email' },
  { id: 'IN_APP', label: 'In-App' },
] as const;

export function WhatsappTemplatesTab({ orgId }: { orgId: string }) {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [channelFilter, setChannelFilter] = useState<string>('ALL');
  const debouncedSearch = useDebouncedValue(search, 350);
  const pagination = useServerPagination(10, `${debouncedSearch.trim()}|${channelFilter}`);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<NotificationTemplateItem | null>(null);
  const [pendingDelete, setPendingDelete] = useState<NotificationTemplateItem | null>(null);

  const [code, setCode] = useState('');
  const [channel, setChannel] = useState('WHATSAPP');
  const [locale, setLocale] = useState('id-ID');
  const [subject, setSubject] = useState('');
  const [bodyTemplate, setBodyTemplate] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const hasForbiddenSoap = channel !== 'IN_APP' && SOAP_TOKEN_PATTERN.test(bodyTemplate);

  const listQuery = useQuery({
    queryKey: [
      'notification-templates',
      orgId,
      debouncedSearch.trim(),
      channelFilter,
      pagination.page,
      pagination.pageSize,
    ],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const qs = new URLSearchParams({
        page: String(pagination.page),
        page_size: String(pagination.pageSize),
      });
      if (debouncedSearch.trim()) qs.set('q', debouncedSearch.trim());
      if (channelFilter !== 'ALL') qs.set('channel', channelFilter);
      const res = await apiRequest<NotificationTemplateItem[]>(
        `/notification-templates?${qs.toString()}`,
        { organizationId: orgId },
      );
      return { items: extractList<NotificationTemplateItem>(res.data), meta: res.meta };
    },
    retry: false,
  });

  function openCreate() {
    setEditing(null);
    setCode('');
    setChannel('WHATSAPP');
    setLocale('id-ID');
    setSubject('');
    setBodyTemplate(
      'Halo Kak {{customer_name}}, ini pengingat jadwal untuk {{pet_name}} di {{branch_name}} pada {{appointment_time}}.',
    );
    setIsActive(true);
    setFormError(null);
    setDrawerOpen(true);
  }

  function openEdit(tpl: NotificationTemplateItem) {
    setEditing(tpl);
    setCode(tpl.code);
    setChannel(tpl.channel);
    setLocale(tpl.locale);
    setSubject(tpl.subject ?? '');
    setBodyTemplate(tpl.body_template);
    setIsActive(tpl.is_active);
    setFormError(null);
    setDrawerOpen(true);
  }

  const saveMut = useMutation({
    mutationFn: async () => {
      if (editing) {
        return apiRequest(`/notification-templates/${editing.id}`, {
          method: 'PATCH',
          organizationId: orgId,
          body: {
            subject: subject.trim() || null,
            body_template: bodyTemplate.trim(),
            is_active: isActive,
          },
        });
      }
      return apiRequest('/notification-templates', {
        method: 'POST',
        organizationId: orgId,
        body: {
          code: code.trim().toUpperCase(),
          channel,
          locale: locale.trim() || 'id-ID',
          subject: subject.trim() || undefined,
          body_template: bodyTemplate.trim(),
        },
      });
    },
    onSuccess: async () => {
      toast.success(
        editing ? 'Templat pesan berhasil diperbarui.' : 'Templat pesan baru berhasil disimpan.',
      );
      setDrawerOpen(false);
      setEditing(null);
      await qc.invalidateQueries({ queryKey: ['notification-templates', orgId] });
    },
    onError: (err) => setFormError(describeApiError(err, 'Gagal menyimpan templat pesan.')),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/notification-templates/${id}`, {
        method: 'DELETE',
        organizationId: orgId,
      }),
    onSuccess: async () => {
      setPendingDelete(null);
      toast.success('Templat pesan berhasil dihapus.');
      await qc.invalidateQueries({ queryKey: ['notification-templates', orgId] });
    },
    onError: (err) => {
      setPendingDelete(null);
      toast.error(describeApiError(err, 'Gagal menghapus templat pesan.'));
    },
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!editing && code.trim().length < 2) {
      setFormError('Kode templat minimal 2 karakter (mis. APPT_REMINDER).');
      return;
    }
    if (bodyTemplate.trim().length < 3) {
      setFormError('Isi templat pesan wajib diisi.');
      return;
    }
    if (hasForbiddenSoap) {
      setFormError(
        'Templat eksternal tidak boleh memuat token klinis sensitif ({{subjective}}, {{objective}}, {{assessment}}, {{plan}}, {{diagnosis}}) sesuai ADR-0013.',
      );
      return;
    }
    setFormError(null);
    saveMut.mutate();
  }

  const items = listQuery.data?.items ?? [];
  const meta = pagination.resolveMeta(listQuery.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Templat Pesan Notifikasi (${meta.totalItems})`}
        description="Kelola templat pesan pengingat WhatsApp & email. Dilindungi kebijakan privasi ADR-0013 (bebas data klinis SOAP)."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-mute"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode atau isi templat…"
                className="h-9 pl-9"
              />
            </div>
            <Button
              type="button"
              size="sm"
              iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={openCreate}
            >
              Templat Baru
            </Button>
          </div>
        }
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {CHANNEL_FILTER_CHIPS.map((c) => {
              const active = channelFilter === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChannelFilter(c.id)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'border-forest-700 bg-forest-700 text-white'
                      : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                  )}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
          <Badge tone="ok">
            <ShieldCheck className="mr-1 h-3 w-3" aria-hidden="true" />
            Privasi ADR-0013 Aktif
          </Badge>
        </div>

        {listQuery.isError ? (
          <ErrorState error={listQuery.error} onRetry={() => void listQuery.refetch()} />
        ) : listQuery.isLoading && items.length === 0 ? (
          <Skeleton className="h-36 w-full" />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={<FileText className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada templat pesan"
            description="Buat templat pengingat janji temu, vaksinasi, atau sapaan pelanggan untuk kanal WhatsApp."
            action={
              <Button
                type="button"
                size="sm"
                iconLeft={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={openCreate}
              >
                Buat Templat Pertama
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {items.map((tpl) => {
                const isGlobal = tpl.organization_id === null;
                return (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-line bg-white p-3.5 transition-colors hover:border-line-strong"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-ink">
                            {tpl.code}
                          </span>
                          <Badge tone="forest">{tpl.channel}</Badge>
                          <Badge tone="neutral">{tpl.locale}</Badge>
                          {isGlobal ? (
                            <Badge tone="ochre">Standar Global</Badge>
                          ) : (
                            <Badge tone={tpl.is_active ? 'ok' : 'neutral'}>
                              {tpl.is_active ? 'Aktif' : 'Nonaktif'}
                            </Badge>
                          )}
                        </div>
                        {tpl.subject && (
                          <p className="mt-1 text-xs font-medium text-ink">{tpl.subject}</p>
                        )}
                        <p className="mt-1.5 whitespace-pre-wrap rounded-lg border border-line/70 bg-paper/45 p-2.5 text-xs leading-relaxed text-ink-soft">
                          {tpl.body_template}
                        </p>
                      </div>
                      {!isGlobal ? (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            iconLeft={<Pencil className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => openEdit(tpl)}
                          >
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-danger-600 hover:bg-danger-50 hover:text-danger-600"
                            iconLeft={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                            onClick={() => setPendingDelete(tpl)}
                          >
                            Hapus
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-ink-mute">Baca-saja</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                {...meta}
                pageSizeOptions={[10, 25, 50]}
                onPageChange={pagination.setPage}
                onPageSizeChange={pagination.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <Drawer
        open={drawerOpen}
        onClose={() => {
          if (!saveMut.isPending) {
            setDrawerOpen(false);
            setEditing(null);
          }
        }}
        size="md"
        title={editing ? 'Ubah Templat Pesan' : 'Buat Templat Pesan Baru'}
        description="Gunakan variabel dinamis agar pesan menyapa pelanggan secara personal."
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={saveMut.isPending}
              onClick={() => {
                setDrawerOpen(false);
                setEditing(null);
              }}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form={TEMPLATE_FORM_ID}
              loading={saveMut.isPending}
              disabled={hasForbiddenSoap}
            >
              Simpan Templat
            </Button>
          </>
        }
      >
        <form id={TEMPLATE_FORM_ID} noValidate onSubmit={handleSubmit} className="space-y-4">
          {formError && <Alert tone="danger">{formError}</Alert>}
          {hasForbiddenSoap && (
            <Alert tone="danger">
              Terdeteksi token klinis sensitif (SOAP/diagnosis). Sesuai ADR-0013, pesan eksternal
              tidak boleh memuat rincian rekam medis.
            </Alert>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kode templat" required>
              <Input
                value={code}
                disabled={Boolean(editing)}
                className="font-mono uppercase"
                placeholder="APPT_REMINDER"
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
            </Field>
            <Field label="Kanal notifikasi" required>
              <Select
                disabled={Boolean(editing)}
                value={channel}
                options={NOTIFICATION_CHANNEL_OPTIONS}
                onChange={(e) => setChannel(e.target.value)}
              />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Bahasa / Locale">
              <Input
                disabled={Boolean(editing)}
                value={locale}
                placeholder="id-ID"
                onChange={(e) => setLocale(e.target.value)}
              />
            </Field>
            <Field label="Judul / Subjek (opsional)">
              <Input
                value={subject}
                placeholder="Pengingat Janji Temu"
                onChange={(e) => setSubject(e.target.value)}
              />
            </Field>
          </div>

          <div className="space-y-2">
            <Field label="Isi templat pesan" required>
              <Textarea
                rows={5}
                value={bodyTemplate}
                onChange={(e) => setBodyTemplate(e.target.value)}
                placeholder="Halo Kak {{customer_name}}, …"
              />
            </Field>
            <div>
              <p className="mb-1.5 text-[11px] font-medium text-ink-mute">
                Sisipkan variabel cepat (klik untuk menambahkan):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {TEMPLATE_VARIABLE_CHIPS.map((chip) => (
                  <button
                    key={chip.token}
                    type="button"
                    onClick={() => setBodyTemplate((prev) => `${prev}${prev ? ' ' : ''}${chip.token}`)}
                    className="rounded-full border border-line bg-paper/60 px-2.5 py-1 font-mono text-[11px] text-forest-800 transition-colors hover:border-forest-700 hover:bg-forest-50"
                  >
                    + {chip.token}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-ok-600/20 bg-ok-50/70 p-3 text-xs text-forest-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok-600" aria-hidden="true" />
            <span>
              <strong>Penjaga Privasi ADR-0013:</strong> Token <code>{'{{subjective}}'}</code>,{' '}
              <code>{'{{objective}}'}</code>, <code>{'{{assessment}}'}</code>,{' '}
              <code>{'{{plan}}'}</code>, dan <code>{'{{diagnosis}}'}</code> diblokir otomatis pada
              kanal eksternal.
            </span>
          </div>

          {editing && (
            <CheckboxField
              name="tpl-active"
              label="Templat aktif"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
          )}
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus templat pesan ini?"
        description={`Templat "${pendingDelete?.code ?? ''}" akan dihapus permanen. Jika sudah digunakan pada riwayat pengiriman, penghapusan akan ditolak dan Anda dapat menonaktifkannya saja.`}
        confirmLabel="Ya, hapus templat"
        loading={deleteMut.isPending}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => pendingDelete && deleteMut.mutate(pendingDelete.id)}
      />
    </>
  );
}
