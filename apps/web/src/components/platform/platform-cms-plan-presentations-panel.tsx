'use client';

import { ArrowDown, ArrowUp, Plus, Save, Star, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { CheckboxField, Field, Input } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { toast } from '@/stores/toast.store';
import { normalizePlanPresentations } from './platform-cms-defaults';
import type {
  CanonicalPlanCode,
  PlatformPlanEntry,
  PlatformPlanPresentationItem,
  PlatformPlanPresentationsConfig,
} from './platform-console.types';
import { moveArrayItem } from './platform-console.utils';

interface PlatformCmsPlanPresentationsPanelProps {
  plans: PlatformPlanEntry[];
  presentations: PlatformPlanPresentationsConfig | undefined;
  saving: boolean;
  onSave: (next: PlatformPlanPresentationsConfig) => void;
}

const PLAN_FALLBACK_NAMES: Record<CanonicalPlanCode, string> = {
  PETSHOP_STARTER: 'Petshop & Grooming Starter',
  CLINIC_PRO: 'Klinik Hewan Pro',
  HOSPITAL_ENTERPRISE: 'Rumah Sakit & Jaringan',
};

export function PlatformCmsPlanPresentationsPanel({
  plans,
  presentations,
  saving,
  onSave,
}: PlatformCmsPlanPresentationsPanelProps) {
  const [items, setItems] = useState<PlatformPlanPresentationItem[]>(
    () => normalizePlanPresentations(presentations).items,
  );
  const [baselineJson, setBaselineJson] = useState(() =>
    JSON.stringify(normalizePlanPresentations(presentations).items),
  );
  const [pendingDeleteBullet, setPendingDeleteBullet] = useState<{
    code: CanonicalPlanCode;
    idx: number;
    text: string;
  } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const normalized = normalizePlanPresentations(presentations).items;
    setItems(normalized);
    setBaselineJson(JSON.stringify(normalized));
    setErrors({});
  }, [presentations]);

  const planNameByCode = new Map(plans.map((p) => [p.code, p.name]));
  const isDirty = JSON.stringify(items) !== baselineJson;

  function updateItem(
    code: CanonicalPlanCode,
    updater: (prev: PlatformPlanPresentationItem) => PlatformPlanPresentationItem,
  ) {
    setItems((prev) => prev.map((it) => (it.code === code ? updater(it) : it)));
  }

  function handleSave() {
    const nextErrors: Record<string, string> = {};
    const cleanedItems: PlatformPlanPresentationItem[] = items.map((item) => {
      const cleanedFeatures = item.features.map((f) => f.trim()).filter(Boolean);
      if (cleanedFeatures.length === 0) {
        nextErrors[`${item.code}.features`] = 'Minimal 1 poin fitur harus diisi pada paket ini.';
      }
      if (item.hardware_tier_label.trim().length < 2) {
        nextErrors[`${item.code}.hardware`] = 'Label dukungan perangkat wajib diisi.';
      }
      return {
        code: item.code,
        popular: item.popular,
        hardware_tier_label: item.hardware_tier_label.trim(),
        features: cleanedFeatures,
      };
    });

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Periksa kembali daftar fitur atau label perangkat yang belum lengkap.');
      return;
    }

    setErrors({});
    onSave({ items: cleanedItems });
  }

  return (
    <Panel
      title="Presentasi Kartu Paket & Daftar Fitur (/)"
      description="Atur lencana Paling Populer, label dukungan perangkat (hardware), dan daftar poin fitur utama yang tampil pada kartu harga Beranda dan Checkout."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {isDirty && <Badge tone="warn">Belum disimpan</Badge>}
        </div>
      }
    >
      <div className="space-y-4">
        {items.map((item) => {
          const displayName = planNameByCode.get(item.code) ?? PLAN_FALLBACK_NAMES[item.code];
          const featuresErr = errors[`${item.code}.features`];
          const hardwareErr = errors[`${item.code}.hardware`];

          return (
            <div
              key={item.code}
              className="space-y-4 rounded-xl border border-line bg-paper/35 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-ink">{displayName}</span>
                  <span className="font-mono text-xs text-forest-800">{item.code}</span>
                  {item.popular && (
                    <Badge tone="forest">
                      <Star className="mr-1 inline h-3 w-3" aria-hidden="true" />
                      Paling Populer
                    </Badge>
                  )}
                </div>
                <CheckboxField
                  name={`plan-popular-${item.code}`}
                  label="Tandai Paling Populer"
                  checked={item.popular}
                  onChange={(e) =>
                    updateItem(item.code, (prev) => ({ ...prev, popular: e.target.checked }))
                  }
                />
              </div>

              <Field
                label="Label Dukungan Perangkat / Hardware"
                htmlFor={`plan-hw-${item.code}`}
                required
                error={hardwareErr}
              >
                <Input
                  id={`plan-hw-${item.code}`}
                  placeholder="Contoh: Printer Thermal 58/80mm & Scanner Barcode"
                  value={item.hardware_tier_label}
                  onChange={(e) =>
                    updateItem(item.code, (prev) => ({
                      ...prev,
                      hardware_tier_label: e.target.value,
                    }))
                  }
                />
              </Field>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">
                    Daftar Poin Fitur Kartu Paket ({item.features.length})
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={item.features.length >= 25}
                    iconLeft={<Plus className="h-3.5 w-3.5" />}
                    onClick={() =>
                      updateItem(item.code, (prev) => ({
                        ...prev,
                        features: [...prev.features, ''],
                      }))
                    }
                  >
                    Tambah Poin Fitur
                  </Button>
                </div>

                {featuresErr && (
                  <p className="text-xs font-medium text-danger-600">{featuresErr}</p>
                )}

                {item.features.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-line-strong bg-white/70 px-3 py-4 text-center text-xs text-ink-mute">
                    Belum ada poin fitur. Klik &ldquo;Tambah Poin Fitur&rdquo; untuk menambahkan.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {item.features.map((bullet, idx) => (
                      <div key={`${item.code}-f-${idx}`} className="flex items-center gap-1.5">
                        <span className="w-6 shrink-0 text-center font-mono text-[11px] text-ink-mute">
                          {idx + 1}.
                        </span>
                        <Input
                          value={bullet}
                          placeholder="Tulis keunggulan singkat fitur paket…"
                          onChange={(e) =>
                            updateItem(item.code, (prev) => ({
                              ...prev,
                              features: prev.features.map((f, i) =>
                                i === idx ? e.target.value : f,
                              ),
                            }))
                          }
                          className="flex-1"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={idx === 0}
                          aria-label={`Naikkan poin fitur ${idx + 1}`}
                          onClick={() =>
                            updateItem(item.code, (prev) => ({
                              ...prev,
                              features: moveArrayItem(prev.features, idx, idx - 1),
                            }))
                          }
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={idx === item.features.length - 1}
                          aria-label={`Turunkan poin fitur ${idx + 1}`}
                          onClick={() =>
                            updateItem(item.code, (prev) => ({
                              ...prev,
                              features: moveArrayItem(prev.features, idx, idx + 1),
                            }))
                          }
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Hapus poin fitur ${idx + 1}`}
                          onClick={() =>
                            setPendingDeleteBullet({
                              code: item.code,
                              idx,
                              text: bullet.trim() || `Poin #${idx + 1}`,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        <div className="flex justify-end gap-2 pt-1">
          {isDirty && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setItems(normalizePlanPresentations(presentations).items);
                setErrors({});
              }}
            >
              Batalkan Perubahan
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saving}
            onClick={handleSave}
          >
            Simpan Presentasi Kartu Paket
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDeleteBullet)}
        tone="danger"
        title="Hapus poin fitur paket ini?"
        description={`Poin "${pendingDeleteBullet?.text ?? ''}" akan dihapus dari daftar fitur (klik Simpan Presentasi Kartu Paket untuk menerapkan).`}
        confirmLabel="Ya, hapus poin"
        onCancel={() => setPendingDeleteBullet(null)}
        onConfirm={() => {
          if (pendingDeleteBullet) {
            updateItem(pendingDeleteBullet.code, (prev) => ({
              ...prev,
              features: prev.features.filter((_, i) => i !== pendingDeleteBullet.idx),
            }));
          }
          setPendingDeleteBullet(null);
        }}
      />
    </Panel>
  );
}
