'use client';

import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Badge } from '@/components/ui/panel';
import { auditActionLabel, formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import type { PlatformGlobalAuditEntry } from './platform-console.types';

interface PlatformAuditLogDetailDrawerProps {
  entry: PlatformGlobalAuditEntry | null;
  onClose: () => void;
}

export function PlatformAuditLogDetailDrawer({
  entry,
  onClose,
}: PlatformAuditLogDetailDrawerProps) {
  async function copyText(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} disalin ke papan klip.`);
    } catch {
      toast.error(`Gagal menyalin ${label}.`);
    }
  }

  return (
    <Drawer
      open={Boolean(entry)}
      onClose={onClose}
      title="Detail Forensik Log Audit"
      description={
        entry ? `${auditActionLabel(entry.action)} · ${formatDateTime(entry.created_at)}` : undefined
      }
      size="lg"
      footer={
        entry ? (
          <>
            {entry.correlation_id && (
              <Button
                type="button"
                variant="secondary"
                iconLeft={<Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => void copyText('Correlation ID', entry.correlation_id!)}
              >
                Salin Correlation ID
              </Button>
            )}
            <Button type="button" variant="primary" onClick={onClose}>
              Tutup
            </Button>
          </>
        ) : undefined
      }
    >
      {entry && (
        <div className="space-y-5 text-xs">
          {/* Ringkasan Status & Aktivitas */}
          <div className="rounded-xl border border-line bg-paper/45 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  tone={
                    entry.outcome === 'SUCCESS'
                      ? 'ok'
                      : entry.outcome === 'DENIED'
                        ? 'warn'
                        : 'danger'
                  }
                >
                  {formatEnumLabel(entry.outcome)}
                </Badge>
                <Badge tone="forest">{formatEnumLabel(entry.actor_type)}</Badge>
                {!entry.organization_id && <Badge tone="ochre">Sistem Global</Badge>}
              </div>
              <span className="font-mono text-[11px] text-ink-mute">
                {formatDateTime(entry.created_at)}
              </span>
            </div>
            <p className="mt-2.5 text-sm font-semibold text-ink">
              {auditActionLabel(entry.action)}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-ink-mute">{entry.action}</p>
          </div>

          {/* Grid Metadata Forensik */}
          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-line bg-white p-3">
              <dt className="text-[11px] font-medium text-ink-mute">Organisasi</dt>
              <dd className="mt-1 font-medium text-ink">
                {entry.organization_name ?? 'Sistem Global (Platform Admin)'}
              </dd>
              {entry.organization_id && (
                <dd className="mt-0.5 break-all font-mono text-[11px] text-ink-mute">
                  {entry.organization_id}
                </dd>
              )}
            </div>

            <div className="rounded-lg border border-line bg-white p-3">
              <dt className="text-[11px] font-medium text-ink-mute">Pelaku (Actor)</dt>
              <dd className="mt-1 font-medium text-ink">
                {entry.actor_name ?? formatEnumLabel(entry.actor_type)}
              </dd>
              {entry.actor_email && (
                <dd className="mt-0.5 break-all font-mono text-[11px] text-ink-mute">
                  {entry.actor_email}
                </dd>
              )}
              {entry.actor_user_id && (
                <dd className="mt-0.5 break-all font-mono text-[11px] text-ink-mute">
                  UID: {entry.actor_user_id}
                </dd>
              )}
            </div>

            <div className="rounded-lg border border-line bg-white p-3">
              <dt className="text-[11px] font-medium text-ink-mute">Sumber Daya &amp; Resource ID</dt>
              <dd className="mt-1 font-medium text-ink">{formatEnumLabel(entry.resource_type)}</dd>
              <dd className="mt-0.5 break-all font-mono text-[11px] text-ink-mute">
                {entry.resource_id ?? '—'}
              </dd>
            </div>

            <div className="rounded-lg border border-line bg-white p-3">
              <dt className="text-[11px] font-medium text-ink-mute">Branch ID</dt>
              <dd className="mt-1 break-all font-mono text-[11px] text-ink">
                {entry.branch_id ?? '— (Cakupan Organisasi / Global)'}
              </dd>
            </div>

            <div className="rounded-lg border border-line bg-white p-3">
              <dt className="text-[11px] font-medium text-ink-mute">Alamat IP</dt>
              <dd className="mt-1 font-mono text-xs text-ink">{entry.ip_address ?? '—'}</dd>
            </div>

            <div className="rounded-lg border border-line bg-white p-3">
              <dt className="text-[11px] font-medium text-ink-mute">Correlation ID</dt>
              <dd className="mt-1 break-all font-mono text-[11px] text-ink">
                {entry.correlation_id ?? '—'}
              </dd>
            </div>
          </dl>

          {/* Payload JSON Metadata */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
                Payload Metadata (JSON)
              </h3>
              {entry.metadata && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  iconLeft={<Copy className="h-3 w-3" />}
                  onClick={() =>
                    void copyText('Metadata JSON', JSON.stringify(entry.metadata, null, 2))
                  }
                >
                  Salin JSON
                </Button>
              )}
            </div>
            {entry.metadata && Object.keys(entry.metadata).length > 0 ? (
              <pre className="max-h-72 overflow-auto rounded-xl border border-line bg-ink px-4 py-3 font-mono text-[11px] leading-relaxed text-paper">
                {JSON.stringify(entry.metadata, null, 2)}
              </pre>
            ) : (
              <p className="rounded-xl border border-dashed border-line-strong bg-paper/35 px-4 py-3 text-xs text-ink-mute">
                Tidak ada metadata tambahan yang tercatat pada log audit ini.
              </p>
            )}
          </div>
        </div>
      )}
    </Drawer>
  );
}
