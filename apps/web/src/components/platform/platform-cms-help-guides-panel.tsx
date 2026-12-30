'use client';

import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { toast } from '@/stores/toast.store';
import type {
  PlatformCmsSettingsSectionProps,
  PlatformHelpGuidesContent,
} from './platform-console.types';
import { moveArrayItem } from './platform-console.utils';

type HelpGroupKey = 'business_guides' | 'pawrent_guides';

export function PlatformCmsHelpGuidesPanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const [help, setHelp] = useState<PlatformHelpGuidesContent>(settings.help_guides);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pendingDelete, setPendingDelete] = useState<{
    group: HelpGroupKey;
    idx: number;
    label: string;
  } | null>(null);

  useEffect(() => {
    setHelp(settings.help_guides);
    setErrors({});
  }, [settings.help_guides]);

  const isDirty = JSON.stringify(help) !== JSON.stringify(settings.help_guides);

  function updateGroupItem(
    group: HelpGroupKey,
    idx: number,
    patch: Partial<{ title: string; detail: string }>,
  ) {
    setHelp((prev) => ({
      ...prev,
      [group]: prev[group].map((row, i) => (i === idx ? { ...row, ...patch } : row)),
    }));
  }

  function moveGroupItem(group: HelpGroupKey, fromIdx: number, toIdx: number) {
    setErrors({});
    setHelp((prev) => ({
      ...prev,
      [group]: moveArrayItem(prev[group], fromIdx, toIdx),
    }));
  }

  function handleSave() {
    const nextErrors: Record<string, string> = {};
    if (help.headline.trim().length < 3) {
      nextErrors.headline = 'Judul utama Pusat Bantuan minimal 3 karakter.';
    }
    const validateGroup = (group: HelpGroupKey) => {
      help[group].forEach((row, idx) => {
        if (row.title.trim().length < 2) {
          nextErrors[`${group}.${idx}.title`] = 'Judul panduan wajib diisi (minimal 2 karakter).';
        }
        if (row.detail.trim().length < 5) {
          nextErrors[`${group}.${idx}.detail`] =
            'Penjelasan singkat panduan wajib diisi (minimal 5 karakter).';
        }
      });
    };
    validateGroup('business_guides');
    validateGroup('pawrent_guides');

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Lengkapi atau hapus kartu panduan bantuan yang masih kosong sebelum menyimpan.');
      return;
    }

    setErrors({});
    onSaveSetting('help_guides', {
      headline: help.headline.trim(),
      business_guides: help.business_guides.map((g) => ({
        title: g.title.trim(),
        detail: g.detail.trim(),
      })),
      pawrent_guides: help.pawrent_guides.map((g) => ({
        title: g.title.trim(),
        detail: g.detail.trim(),
      })),
    });
  }

  function renderGuideGroup(group: HelpGroupKey, heading: string) {
    const list = help[group];
    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold text-ink">{heading}</p>
            <Badge tone="neutral">{list.length} panduan</Badge>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={list.length >= 30}
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              setErrors({});
              setHelp((prev) => ({
                ...prev,
                [group]: [...prev[group], { title: '', detail: '' }],
              }));
            }}
          >
            Tambah Panduan
          </Button>
        </div>

        {list.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line-strong bg-paper/30 px-3.5 py-4 text-center text-xs text-ink-mute">
            Belum ada panduan pada kelompok ini.
          </p>
        ) : (
          <div className="space-y-2.5">
            {list.map((g, idx) => {
              const titleErr = errors[`${group}.${idx}.title`];
              const detailErr = errors[`${group}.${idx}.detail`];
              return (
                <div
                  key={`${group}-${idx}`}
                  className="space-y-2 rounded-xl border border-line bg-paper/35 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-forest-800">
                      #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={idx === 0}
                        aria-label={`Naikkan ${heading} urutan ${idx + 1}`}
                        onClick={() => moveGroupItem(group, idx, idx - 1)}
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={idx === list.length - 1}
                        aria-label={`Turunkan ${heading} urutan ${idx + 1}`}
                        onClick={() => moveGroupItem(group, idx, idx + 1)}
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Hapus ${heading} urutan ${idx + 1}`}
                        onClick={() =>
                          setPendingDelete({
                            group,
                            idx,
                            label: g.title.trim() || `${heading} #${idx + 1}`,
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                      </Button>
                    </div>
                  </div>

                  <div>
                    <Input
                      placeholder="Judul panduan…"
                      aria-invalid={Boolean(titleErr)}
                      value={g.title}
                      onChange={(e) => updateGroupItem(group, idx, { title: e.target.value })}
                    />
                    {titleErr && (
                      <p className="mt-1 text-xs font-medium text-danger-600">{titleErr}</p>
                    )}
                  </div>

                  <div>
                    <Textarea
                      rows={2}
                      placeholder="Langkah singkat…"
                      aria-invalid={Boolean(detailErr)}
                      value={g.detail}
                      onChange={(e) => updateGroupItem(group, idx, { detail: e.target.value })}
                    />
                    {detailErr && (
                      <p className="mt-1 text-xs font-medium text-danger-600">{detailErr}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <Panel
      title="Panduan Pusat Bantuan (/help)"
      description="Kelola panduan langkah cepat bagi pemilik bisnis dan pemilik hewan."
      actions={
        <div className="flex items-center gap-2">
          <Badge tone="neutral">
            {help.business_guides.length + help.pawrent_guides.length} total
          </Badge>
          {isDirty && <Badge tone="warn">Belum disimpan</Badge>}
        </div>
      }
    >
      <div className="space-y-5">
        <Field
          label="Judul Utama Pusat Bantuan"
          htmlFor="hlp-head"
          required
          error={errors.headline}
        >
          <Input
            id="hlp-head"
            value={help.headline}
            onChange={(e) => setHelp({ ...help, headline: e.target.value })}
          />
        </Field>

        <div className="space-y-6">
          {renderGuideGroup('business_guides', 'Panduan Pemilik Bisnis')}
          {renderGuideGroup('pawrent_guides', 'Panduan Pemilik Hewan')}
        </div>

        <div className="flex justify-end gap-2">
          {isDirty && (
            <Button
              size="sm"
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setHelp(settings.help_guides);
                setErrors({});
              }}
            >
              Batalkan Perubahan
            </Button>
          )}
          <Button
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saving}
            onClick={handleSave}
          >
            Simpan Pusat Bantuan
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus panduan bantuan ini?"
        description={`Panduan "${pendingDelete?.label ?? ''}" akan dihapus dari daftar (klik Simpan Pusat Bantuan untuk menerapkan).`}
        confirmLabel="Ya, hapus panduan"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            setHelp((prev) => ({
              ...prev,
              [pendingDelete.group]: prev[pendingDelete.group].filter(
                (_, i) => i !== pendingDelete.idx,
              ),
            }));
            setErrors({});
          }
          setPendingDelete(null);
        }}
      />
    </Panel>
  );
}
