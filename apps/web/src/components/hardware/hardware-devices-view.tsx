'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Cpu,
  History,
  MapPin,
  Network,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { TabBar, type TabItem } from '@/components/ui/tab-bar';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { formatDateTime, formatRelativeTime } from '@/lib/format';
import { toast } from '@/stores/toast.store';
import {
  HARDWARE_CATEGORY_META,
  HARDWARE_CONNECTION_MODE_META,
  HARDWARE_DEVICE_CATEGORIES,
  HARDWARE_LIVE_STATUS_META,
  summarizeDeviceConfig,
} from './hardware.constants';
import type {
  BranchHardwareDevice,
  HardwareDeviceCategory,
  HardwareDevicesListResponse,
  HardwareDeviceTestResult,
} from './hardware.types';
import { HardwareBridgeModal } from './hardware-bridge-modal';
import { HardwareDeviceDrawer } from './hardware-device-drawer';
import { HardwareDeviceLogsDrawer } from './hardware-device-logs-drawer';
import { HardwarePovPreviewTab } from './hardware-pov-preview-tab';
import { HardwareTestResultDrawer } from './hardware-test-result-drawer';

interface HardwareDevicesViewProps {
  orgId: string;
  branchId: string | undefined;
  orgName?: string;
  branchName?: string;
  canManage: boolean;
  hasClinicalModule?: boolean;
  hasHospitalModule?: boolean;
}

type HardwareSubTab = 'devices' | 'pov';

const SUB_TABS: readonly TabItem<HardwareSubTab>[] = [
  { id: 'devices', label: 'Perangkat Terpasang' },
  { id: 'pov', label: 'Pratinjau Alur Live (POV)' },
];

export function HardwareDevicesView({
  orgId,
  branchId,
  orgName,
  branchName,
  canManage,
  hasClinicalModule = true,
  hasHospitalModule = true,
}: HardwareDevicesViewProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<HardwareSubTab>('devices');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | HardwareDeviceCategory>('ALL');

  const [deviceDrawerOpen, setDeviceDrawerOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<BranchHardwareDevice | null>(null);
  const [defaultCategory, setDefaultCategory] = useState<HardwareDeviceCategory | undefined>(
    undefined,
  );
  const [bridgeModalOpen, setBridgeModalOpen] = useState(false);
  const [logsDevice, setLogsDevice] = useState<BranchHardwareDevice | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BranchHardwareDevice | null>(null);
  const [testingDeviceId, setTestingDeviceId] = useState<string | null>(null);
  const [testResultState, setTestResultState] = useState<{
    device: BranchHardwareDevice;
    result: HardwareDeviceTestResult;
  } | null>(null);

  const devicesQuery = useQuery({
    queryKey: ['hardware-devices', orgId, branchId],
    enabled: Boolean(orgId && branchId),
    queryFn: async () => {
      const res = await apiRequest<HardwareDevicesListResponse>('/hardware/devices', {
        organizationId: orgId,
        branchId,
      });
      return res.data;
    },
  });

  const testMutation = useMutation({
    mutationFn: async (device: BranchHardwareDevice) => {
      setTestingDeviceId(device.id);
      const res = await apiRequest<HardwareDeviceTestResult>(
        `/hardware/devices/${device.id}/test`,
        {
          method: 'POST',
          organizationId: orgId,
          branchId,
        },
      );
      return { device, result: res.data };
    },
    onSuccess: ({ device, result }) => {
      toast.success(result.summary);
      setTestResultState({ device, result });
      void queryClient.invalidateQueries({ queryKey: ['hardware-devices', orgId, branchId] });
      void queryClient.invalidateQueries({
        queryKey: ['hardware-device-events', orgId, branchId, device.id],
      });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menjalankan pengujian perangkat.'));
    },
    onSettled: () => {
      setTestingDeviceId(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (deviceId: string) => {
      await apiRequest(`/hardware/devices/${deviceId}`, {
        method: 'DELETE',
        organizationId: orgId,
        branchId,
      });
    },
    onSuccess: () => {
      toast.success('Perangkat berhasil dihapus dari cabang.');
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['hardware-devices', orgId, branchId] });
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menghapus perangkat cabang.'));
    },
  });

  const devices = useMemo(() => devicesQuery.data?.devices ?? [], [devicesQuery.data?.devices]);
  const bridgeTokens = useMemo(
    () => devicesQuery.data?.bridge_tokens ?? [],
    [devicesQuery.data?.bridge_tokens],
  );
  const summary = devicesQuery.data?.summary ?? {
    total: 0,
    online_or_ready: 0,
    offline: 0,
    active_bridges: 0,
  };

  const countByCategory = useMemo(() => {
    const counts: Partial<Record<HardwareDeviceCategory, number>> = {};
    for (const dev of devices) {
      counts[dev.category] = (counts[dev.category] ?? 0) + 1;
    }
    return counts;
  }, [devices]);

  const filteredDevices = useMemo(() => {
    if (categoryFilter === 'ALL') return devices;
    return devices.filter((d) => d.category === categoryFilter);
  }, [devices, categoryFilter]);

  const allowedCategories = useMemo<HardwareDeviceCategory[]>(() => {
    if (
      Array.isArray(devicesQuery.data?.allowed_categories) &&
      devicesQuery.data.allowed_categories.length > 0
    ) {
      return devicesQuery.data.allowed_categories;
    }
    return HARDWARE_DEVICE_CATEGORIES.filter((cat) => {
      const req = HARDWARE_CATEGORY_META[cat].requiredEntitlement;
      if (req === 'module.clinical') return hasClinicalModule;
      if (req === 'module.hospital') return hasHospitalModule;
      return true;
    });
  }, [devicesQuery.data?.allowed_categories, hasClinicalModule, hasHospitalModule]);

  const allowedCategorySet = useMemo(() => new Set(allowedCategories), [allowedCategories]);

  function openCreateDrawer(presetCategory?: HardwareDeviceCategory) {
    if (presetCategory && !allowedCategorySet.has(presetCategory)) {
      const meta = HARDWARE_CATEGORY_META[presetCategory];
      toast.info(
        `Kategori "${meta.shortLabel}" tersedia mulai paket ${meta.requiredPlanLabel ?? 'lebih tinggi'}. Silakan upgrade paket langganan terlebih dahulu.`,
      );
      return;
    }
    setEditingDevice(null);
    setDefaultCategory(presetCategory);
    setDeviceDrawerOpen(true);
  }

  function openEditDrawer(device: BranchHardwareDevice) {
    setEditingDevice(device);
    setDefaultCategory(undefined);
    setDeviceDrawerOpen(true);
  }

  if (!branchId) {
    return (
      <EmptyState
        framed
        icon={<Cpu className="h-5 w-5" />}
        title="Pilih cabang aktif terlebih dahulu"
        description="Konfigurasi perangkat fisik & alat medis bersifat spesifik per cabang. Pilih cabang pada bilah atas untuk mulai mengatur perangkat."
      />
    );
  }

  if (devicesQuery.isError) {
    return <ErrorState error={devicesQuery.error} onRetry={() => void devicesQuery.refetch()} />;
  }

  return (
    <div className="space-y-6">
      {/* 4 Kartu Ringkasan KPI */}
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-line bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-mute">Total Perangkat Terdaftar</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-paper-deep text-ink-soft">
              <Cpu className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-ink">
            {devicesQuery.isLoading ? '—' : summary.total}
          </p>
          <p className="mt-0.5 text-xs text-ink-mute">
            Cabang {branchName || 'Aktif'} · 7 kategori didukung
          </p>
        </div>

        <div className="rounded-xl border border-line bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-mute">Online & Siap Pakai</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ok-50 text-ok-600">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-ok-600">
            {devicesQuery.isLoading ? '—' : summary.online_or_ready}
          </p>
          <p className="mt-0.5 text-xs text-ink-mute">
            Terhubung Bridge atau siap langsung di browser
          </p>
        </div>

        <div className="rounded-xl border border-line bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-mute">Offline / Nonaktif</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-warn-50 text-warn-600">
              <WifiOff className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 font-display text-2xl font-semibold tabular-nums text-ink">
            {devicesQuery.isLoading ? '—' : summary.offline}
          </p>
          <p className="mt-0.5 text-xs text-ink-mute">
            Perangkat dinonaktifkan atau belum mengirim sinyal
          </p>
        </div>

        <div className="rounded-xl border border-line bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-mute">Bridge LAN Aktif</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
              <Network className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-display text-2xl font-semibold tabular-nums text-forest-800">
              {devicesQuery.isLoading ? '—' : summary.active_bridges}
            </p>
            <button
              type="button"
              onClick={() => setBridgeModalOpen(true)}
              className="text-xs font-medium text-forest-700 underline-offset-2 hover:underline"
            >
              Kelola Bridge →
            </button>
          </div>
          <p className="mt-0.5 text-xs text-ink-mute">
            {bridgeTokens.filter((t) => t.is_active).length} token cabang terdaftar
          </p>
        </div>
      </div>

      {/* Sub-Tab & Tombol Aksi Utama */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <TabBar tabs={SUB_TABS} activeTab={activeTab} onChange={setActiveTab} />

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={devicesQuery.isFetching && !devicesQuery.isLoading}
            iconLeft={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void devicesQuery.refetch()}
          >
            Segarkan
          </Button>
          <Button
            variant="secondary"
            size="sm"
            iconLeft={<Network className="h-3.5 w-3.5" />}
            onClick={() => setBridgeModalOpen(true)}
          >
            Setup Bridge LAN
          </Button>
          {canManage && (
            <Button
              size="sm"
              iconLeft={<Plus className="h-4 w-4" />}
              onClick={() => openCreateDrawer()}
            >
              Tambah Perangkat
            </Button>
          )}
        </div>
      </div>

      {/* Konten Tab */}
      {activeTab === 'pov' ? (
        <HardwarePovPreviewTab
          devices={devices}
          orgName={orgName}
          branchName={branchName}
          canManage={canManage}
          onOpenBridgeModal={() => setBridgeModalOpen(true)}
          onQuickAddCategory={(cat) => {
            setActiveTab('devices');
            openCreateDrawer(cat);
          }}
        />
      ) : (
        <div className="space-y-4">
          {/* Filter Pil Kategori */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCategoryFilter('ALL')}
              className={cn(
                'touch-press shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                categoryFilter === 'ALL'
                  ? 'border-forest-700 bg-forest-700 text-white'
                  : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
              )}
            >
              Semua Kategori ({devices.length})
            </button>

            {HARDWARE_DEVICE_CATEGORIES.map((cat) => {
              const meta = HARDWARE_CATEGORY_META[cat];
              const Icon = meta.icon;
              const count = countByCategory[cat] ?? 0;
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={cn(
                    'touch-press inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                    active
                      ? 'border-forest-700 bg-forest-700 text-white'
                      : 'border-line bg-white text-ink-soft hover:bg-paper-deep hover:text-ink',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{meta.shortLabel}</span>
                  {count > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.2 font-mono text-[10px]',
                        active ? 'bg-white/20 text-white' : 'bg-paper-deep text-ink-soft',
                      )}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Daftar Kartu Perangkat */}
          {devicesQuery.isLoading ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <Skeleton className="h-48 w-full rounded-xl" />
              <Skeleton className="h-48 w-full rounded-xl" />
            </div>
          ) : filteredDevices.length === 0 ? (
            <EmptyState
              framed
              icon={<Cpu className="h-5 w-5" />}
              title={
                categoryFilter === 'ALL'
                  ? 'Belum ada perangkat cabang terdaftar'
                  : `Belum ada ${HARDWARE_CATEGORY_META[categoryFilter].label}`
              }
              description={
                categoryFilter === 'ALL'
                  ? 'Daftarkan printer struk thermal, scanner barcode, printer etiket obat, timbangan digital, lab analyzer HL7, atau mesin radiologi DICOM cabang ini.'
                  : HARDWARE_CATEGORY_META[categoryFilter].setupTip
              }
              action={
                <>
                  {canManage && (
                    <Button
                      iconLeft={<Plus className="h-4 w-4" />}
                      onClick={() =>
                        openCreateDrawer(categoryFilter === 'ALL' ? undefined : categoryFilter)
                      }
                    >
                      Tambah Perangkat
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => setActiveTab('pov')}>
                    Lihat Pratinjau Alur Live (POV)
                  </Button>
                </>
              }
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {filteredDevices.map((dev) => {
                const catMeta = HARDWARE_CATEGORY_META[dev.category];
                const modeMeta = HARDWARE_CONNECTION_MODE_META[dev.connection_mode];
                const liveMeta = HARDWARE_LIVE_STATUS_META[dev.live_status];
                const Icon = catMeta.icon;
                const configChips = summarizeDeviceConfig(
                  dev.category,
                  dev.connection_mode,
                  dev.config,
                );
                const isTestingThis = testingDeviceId === dev.id;

                return (
                  <article
                    key={dev.id}
                    className={cn(
                      'flex flex-col justify-between rounded-xl border bg-white p-4 shadow-xs transition-colors sm:p-5',
                      dev.is_active ? 'border-line' : 'border-line/70 bg-paper/40 opacity-85',
                    )}
                  >
                    <div className="space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-forest-50 text-forest-700 ring-1 ring-forest-700/15">
                            <Icon className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="truncate font-display text-base font-semibold text-ink">
                                {dev.name}
                              </h3>
                              {dev.is_default_for_category && <Badge tone="forest">Utama</Badge>}
                              {!dev.is_active && <Badge tone="neutral">Nonaktif</Badge>}
                            </div>
                            <p className="mt-0.5 text-xs text-ink-mute">
                              {catMeta.label} ·{' '}
                              <span className="font-mono text-ink-soft">{dev.code}</span>
                            </p>
                          </div>
                        </div>

                        <Badge tone={liveMeta.tone} className="gap-1.5">
                          <span
                            aria-hidden="true"
                            className={cn('h-1.5 w-1.5 rounded-full', liveMeta.dotClass)}
                          />
                          {liveMeta.label}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-soft">
                        <span className="inline-flex items-center gap-1 font-medium text-ink">
                          <Network className="h-3.5 w-3.5 text-ink-mute" />
                          {modeMeta.label}
                        </span>
                        {dev.station_label && (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-ink-mute" />
                            {dev.station_label}
                          </span>
                        )}
                        {dev.vendor_model && (
                          <span className="text-ink-mute">Model: {dev.vendor_model}</span>
                        )}
                      </div>

                      {configChips.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {configChips.map((chip) => (
                            <span
                              key={chip}
                              className="inline-flex items-center rounded-md border border-line bg-paper/60 px-2 py-0.5 text-[11px] font-medium text-ink-soft"
                            >
                              {chip}
                            </span>
                          ))}
                        </div>
                      )}

                      {(dev.last_test_at || dev.last_heartbeat_at) && (
                        <div className="rounded-lg border border-line/70 bg-paper/35 px-3 py-2 text-xs text-ink-mute">
                          {dev.last_test_result && (
                            <p className="line-clamp-2 text-ink-soft">{dev.last_test_result}</p>
                          )}
                          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                            {dev.last_test_at && (
                              <span>Terakhir diuji: {formatDateTime(dev.last_test_at)}</span>
                            )}
                            {dev.last_heartbeat_at && (
                              <span>Heartbeat: {formatRelativeTime(dev.last_heartbeat_at)}</span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line/80 pt-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {canManage && (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={isTestingThis}
                            loadingText="Menguji…"
                            iconLeft={<Play className="h-3.5 w-3.5 text-forest-700" />}
                            onClick={() => testMutation.mutate(dev)}
                          >
                            {catMeta.testActionLabel}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          iconLeft={<History className="h-3.5 w-3.5" />}
                          onClick={() => setLogsDevice(dev)}
                        >
                          Riwayat Log
                        </Button>
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            iconLeft={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => openEditDrawer(dev)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Hapus ${dev.name}`}
                            className="text-danger-600 hover:bg-danger-50 hover:text-danger-600"
                            iconLeft={<Trash2 className="h-3.5 w-3.5" />}
                            onClick={() => setDeleteTarget(dev)}
                          >
                            Hapus
                          </Button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Drawer Tambah / Edit Perangkat */}
      <HardwareDeviceDrawer
        open={deviceDrawerOpen}
        orgId={orgId}
        branchId={branchId}
        editingDevice={editingDevice}
        defaultCategory={defaultCategory}
        allowedCategories={allowedCategories}
        onClose={() => {
          setDeviceDrawerOpen(false);
          setEditingDevice(null);
          setDefaultCategory(undefined);
        }}
      />

      {/* Drawer Setup Pawsnora Local Device Bridge (LAN) */}
      <HardwareBridgeModal
        open={bridgeModalOpen}
        orgId={orgId}
        branchId={branchId}
        bridgeTokens={bridgeTokens}
        canManage={canManage}
        onClose={() => setBridgeModalOpen(false)}
      />

      {/* Drawer Riwayat Log Perangkat */}
      <HardwareDeviceLogsDrawer
        device={logsDevice}
        orgId={orgId}
        branchId={branchId}
        onClose={() => setLogsDevice(null)}
      />

      {/* Drawer Hasil Uji & Pratinjau Perangkat */}
      <HardwareTestResultDrawer
        device={testResultState?.device ?? null}
        result={testResultState?.result ?? null}
        onClose={() => setTestResultState(null)}
      />

      {/* Dialog Konfirmasi Hapus Perangkat */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        tone="danger"
        title="Hapus Perangkat Cabang?"
        description={
          <p>
            Perangkat <strong>{deleteTarget?.name}</strong> (kode{' '}
            <code className="font-mono">{deleteTarget?.code}</code>) beserta riwayat lognya pada
            cabang ini akan dihapus secara permanen.
          </p>
        }
        confirmLabel="Ya, Hapus Perangkat"
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
