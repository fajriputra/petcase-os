'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, MonitorCog, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { EmptyState, ErrorState } from '@/components/ui/feedback';
import { Field, Input, Select, Textarea } from '@/components/ui/field';
import { TablePagination } from '@/components/ui/pagination';
import { Badge, Panel } from '@/components/ui/panel';
import { useServerPagination } from '@/hooks/use-server-pagination';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { formatDateTime, formatEnumLabel } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import { LAB_PROTOCOL_OPTIONS } from './hospital-advanced.constants';
import type { LabDeviceMsgItem } from './hospital-advanced.types';

const DEFAULT_HL7_SAMPLE =
  'OBX|1|NM|WBC^White Blood Cell||11.4|10^9/L|5.5-19.5|N\nOBX|2|NM|HGB^Hemoglobin||13.2|g/dL|9.3-15.3|N';

export function Hl7IngestPanel({
  orgId,
  branchId,
  canManage,
}: {
  orgId: string;
  branchId: string | undefined;
  canManage: boolean;
}) {
  const qc = useQueryClient();
  const pag = useServerPagination(10);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [deviceName, setDeviceName] = useState('');
  const [protocol, setProtocol] = useState('HL7');
  const [rawPayload, setRawPayload] = useState('');

  const openIngestDrawer = () => {
    setDeviceName('');
    setProtocol('HL7');
    setRawPayload('');
    setDrawerOpen(true);
  };

  const hl7Query = useQuery({
    queryKey: ['hospital-advanced', orgId, branchId, 'hl7', pag.page, pag.pageSize],
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const res = await apiRequest<LabDeviceMsgItem[]>(
        `/hospital-advanced/lab-device/messages?page=${pag.page}&page_size=${pag.pageSize}`,
        { organizationId: orgId, branchId },
      );
      return { items: res.data ?? [], meta: res.meta };
    },
  });

  const ingestMutation = useMutation({
    mutationFn: () =>
      apiRequest<LabDeviceMsgItem>('/hospital-advanced/lab-device/ingest', {
        method: 'POST',
        organizationId: orgId,
        branchId,
        body: {
          device_name: deviceName.trim(),
          protocol,
          raw_payload: rawPayload.trim(),
        },
      }),
    onSuccess: (res) => {
      toast.success(
        `Berhasil memparsing ${res.data.parsed_results.length} parameter dari alat lab.`,
      );
      setDeviceName('');
      setRawPayload('');
      setDrawerOpen(false);
      void qc.invalidateQueries({ queryKey: ['hospital-advanced', orgId, branchId, 'hl7'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal memparsing pesan HL7/ASTM.')),
  });

  const items = hl7Query.data?.items ?? [];
  const meta = pag.resolveMeta(hl7Query.data?.meta, items.length);

  return (
    <>
      <Panel
        title={`Ingesti Pesan Perangkat Laboratorium (${meta.totalItems})`}
        description="Parsing otomatis payload mentah HL7 (segmen OBX) atau ASTM (frame R|) dari alat analyzer."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral" className="gap-1">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Log Klinis Permanen (Audit Trail)
            </Badge>
            {canManage && (
              <Button
                type="button"
                size="sm"
                onClick={openIngestDrawer}
                disabled={!branchId}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Ingesti Pesan HL7/ASTM
              </Button>
            )}
          </div>
        }
      >
        {hl7Query.isError ? (
          <ErrorState error={hl7Query.error} onRetry={() => void hl7Query.refetch()} />
        ) : items.length === 0 && !hl7Query.isLoading ? (
          <EmptyState
            compact
            icon={<MonitorCog className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada pesan perangkat lab"
            description="Ingesti payload HL7 atau ASTM dari alat lab hematologi/kimia untuk parsing otomatis."
            action={
              canManage ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={openIngestDrawer}
                  disabled={!branchId}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Ingesti Pesan HL7/ASTM
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="space-y-2.5">
              {items.map((msg) => (
                <div key={msg.id} className="rounded-xl border border-line bg-white p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-ink">
                        {msg.device_name} ({msg.protocol})
                      </p>
                      <p className="text-ink-mute">Diterima: {formatDateTime(msg.received_at)}</p>
                    </div>
                    <Badge tone="ok">{msg.parsed_results.length} parameter terbaca</Badge>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {msg.parsed_results.map((r, i) => (
                      <span
                        key={`${msg.id}-${i}`}
                        className="rounded-md border border-line bg-paper/50 px-2 py-0.5 font-mono"
                      >
                        {r.parameter_code}: {r.result_value} {r.unit ?? ''} (
                        {formatEnumLabel(r.flag)})
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-white">
              <TablePagination
                currentPage={meta.currentPage}
                pageSize={meta.pageSize}
                totalItems={meta.totalItems}
                totalPages={meta.totalPages}
                onPageChange={pag.setPage}
                onPageSizeChange={pag.setPageSize}
              />
            </div>
          </div>
        )}
      </Panel>

      <Drawer
        open={drawerOpen}
        onClose={() => {
          if (!ingestMutation.isPending) setDrawerOpen(false);
        }}
        title="Ingesti Pesan Analyzer Lab (HL7 / ASTM)"
        description="Tempelkan payload mentah HL7 (OBX) atau ASTM (R|) untuk parsing otomatis dan pencatatan audit permanen."
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              disabled={ingestMutation.isPending}
              onClick={() => setDrawerOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="hl7-ingest-drawer-form"
              loading={ingestMutation.isPending}
              disabled={!deviceName.trim() || !rawPayload.trim()}
            >
              Parse &amp; Simpan Pesan
            </Button>
          </>
        }
      >
        <form
          id="hl7-ingest-drawer-form"
          noValidate
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            ingestMutation.mutate();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama Perangkat Analyzer" htmlFor="hl7-dev" required>
              <Input
                id="hl7-dev"
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder="Mis. IDEXX Catalyst One / Mindray BC-2800Vet"
              />
            </Field>
            <Field label="Protokol" htmlFor="hl7-proto" required>
              <Select
                id="hl7-proto"
                value={protocol}
                options={LAB_PROTOCOL_OPTIONS}
                placeholder="Pilih protokol…"
                onChange={(e) => setProtocol(e.target.value)}
              />
            </Field>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="hl7-raw" className="text-[13px] font-medium text-ink">
                Payload Mentah HL7 / ASTM <span className="text-danger-600">*</span>
              </label>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setRawPayload(DEFAULT_HL7_SAMPLE);
                  if (!deviceName.trim()) setDeviceName('IDEXX Catalyst One');
                }}
              >
                Muat Contoh Payload
              </Button>
            </div>
            <Textarea
              id="hl7-raw"
              rows={6}
              value={rawPayload}
              onChange={(e) => setRawPayload(e.target.value)}
              placeholder={DEFAULT_HL7_SAMPLE}
              className="font-mono text-xs"
            />
          </div>
        </form>
      </Drawer>
    </>
  );
}
