'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowRight, ArrowUp, Pencil, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import { plainTextToRichHtml } from '@/components/rich-text/rich-text.utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { TabBar } from '@/components/ui/tab-bar';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { resolveCmsIcon } from '@/lib/cms-icon.registry';
import { toast } from '@/stores/toast.store';
import { DEFAULT_HOME_LANDING_SECTIONS } from './platform-cms-defaults';
import {
  PlatformCmsFeatureCardDrawer,
  PlatformCmsModuleTabDrawer,
  PlatformCmsStepCardDrawer,
} from './platform-cms-item-drawers';
import type {
  PlatformCmsTabProps,
  PlatformFeatureCardItem,
  PlatformHomeLandingConfig,
  PlatformHomeModuleTabItem,
  PlatformStepCardItem,
} from './platform-console.types';
import { moveArrayItem } from './platform-console.utils';

type LandingTabId = 'modules' | 'advantages' | 'trust' | 'bottom_cta';

const LANDING_TABS: Array<{ id: LandingTabId; label: string }> = [
  { id: 'modules', label: '6 Tab Modul Showcase' },
  { id: 'advantages', label: '12 Kartu Keunggulan' },
  { id: 'trust', label: 'Kepercayaan & Onboarding' },
  { id: 'bottom_cta', label: 'Banner CTA Bawah' },
];

function hydrateLanding(
  source: PlatformHomeLandingConfig | undefined,
): PlatformHomeLandingConfig {
  const base = source ?? DEFAULT_HOME_LANDING_SECTIONS;
  return {
    ...DEFAULT_HOME_LANDING_SECTIONS,
    ...base,
    modules: Array.isArray(base.modules) ? base.modules : [],
    advantages: Array.isArray(base.advantages) ? base.advantages : [],
    trust_cards: Array.isArray(base.trust_cards) ? base.trust_cards : [],
    onboarding_steps: Array.isArray(base.onboarding_steps) ? base.onboarding_steps : [],
  };
}

type PendingDeleteTarget =
  | { kind: 'modules'; idx: number; label: string }
  | { kind: 'advantages'; idx: number; label: string }
  | { kind: 'trust_cards'; idx: number; label: string }
  | { kind: 'onboarding_steps'; idx: number; label: string };

export function PlatformCmsLandingPanel({ settings }: PlatformCmsTabProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<LandingTabId>('modules');
  const [landing, setLanding] = useState<PlatformHomeLandingConfig>(() =>
    hydrateLanding(settings.home_landing_sections),
  );
  const [baselineJson, setBaselineJson] = useState(() =>
    JSON.stringify(hydrateLanding(settings.home_landing_sections)),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Drawer states
  const [moduleDrawer, setModuleDrawer] = useState<{
    index: number | null;
    item: PlatformHomeModuleTabItem;
  } | null>(null);
  const [featureDrawer, setFeatureDrawer] = useState<{
    group: 'advantages' | 'trust_cards';
    index: number | null;
    item: PlatformFeatureCardItem;
  } | null>(null);
  const [stepDrawer, setStepDrawer] = useState<{
    index: number | null;
    item: PlatformStepCardItem;
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteTarget | null>(null);

  useEffect(() => {
    const next = hydrateLanding(settings.home_landing_sections);
    setLanding(next);
    setBaselineJson(JSON.stringify(next));
    setErrors({});
  }, [settings.home_landing_sections]);

  const saveMutation = useMutation({
    mutationFn: (value: PlatformHomeLandingConfig) =>
      apiRequest('/platform/cms/settings/home_landing_sections', {
        method: 'PUT',
        body: { value },
      }),
    onSuccess: () => {
      toast.success('Konten Beranda B2B berhasil disimpan & langsung aktif di halaman Beranda.');
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'site-config'] });
    },
    onError: (err) => toast.error(describeApiError(err, 'Gagal menyimpan Konten Beranda B2B.')),
  });

  const isDirty = JSON.stringify(landing) !== baselineJson;

  function handleSave() {
    const nextErrors: Record<string, string> = {};
    if (landing.modules_headline.trim().length < 4) {
      nextErrors.modules_headline = 'Judul seksi Modul Showcase minimal 4 karakter.';
    }
    if (landing.advantages_headline.trim().length < 4) {
      nextErrors.advantages_headline = 'Judul seksi Kartu Keunggulan minimal 4 karakter.';
    }
    if (landing.trust_headline.trim().length < 4) {
      nextErrors.trust_headline = 'Judul seksi Kepercayaan minimal 4 karakter.';
    }
    if (landing.onboarding_headline.trim().length < 4) {
      nextErrors.onboarding_headline = 'Judul seksi Onboarding minimal 4 karakter.';
    }
    if (landing.bottom_cta_headline.trim().length < 4) {
      nextErrors.bottom_cta_headline = 'Judul Banner CTA Bawah minimal 4 karakter.';
    }
    if (landing.bottom_cta_description.trim().length < 10) {
      nextErrors.bottom_cta_description = 'Deskripsi Banner CTA Bawah minimal 10 karakter.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Lengkapi judul dan deskripsi seksi Beranda B2B sebelum menyimpan.');
      return;
    }

    setErrors({});
    saveMutation.mutate({
      ...landing,
      modules_eyebrow: landing.modules_eyebrow.trim(),
      modules_headline: landing.modules_headline.trim(),
      modules_subheadline: landing.modules_subheadline.trim(),
      advantages_eyebrow: landing.advantages_eyebrow.trim(),
      advantages_headline: landing.advantages_headline.trim(),
      trust_eyebrow: landing.trust_eyebrow.trim(),
      trust_headline: landing.trust_headline.trim(),
      onboarding_eyebrow: landing.onboarding_eyebrow.trim(),
      onboarding_headline: landing.onboarding_headline.trim(),
      bottom_cta_eyebrow: landing.bottom_cta_eyebrow.trim(),
      bottom_cta_headline: landing.bottom_cta_headline.trim(),
      bottom_cta_description: landing.bottom_cta_description.trim(),
    });
  }

  function renderFeatureCardList(
    group: 'advantages' | 'trust_cards',
    list: PlatformFeatureCardItem[],
    labelSingular: string,
    maxItems: number,
  ) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold text-ink">Daftar {labelSingular}</p>
            <Badge tone="neutral">
              {list.length}/{maxItems} kartu
            </Badge>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={list.length >= maxItems}
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={() =>
              setFeatureDrawer({
                group,
                index: null,
                item: {
                  id: `${group}-${Date.now()}`,
                  badge: '',
                  title: '',
                  description: '',
                  icon_key: 'Sparkles',
                },
              })
            }
          >
            Tambah {labelSingular}
          </Button>
        </div>

        {list.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong bg-paper/30 px-4 py-6 text-center text-xs text-ink-mute">
            Belum ada kartu pada seksi ini. Klik tombol Tambah untuk membuat kartu baru.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {list.map((card, idx) => {
              const Icon = resolveCmsIcon(card.icon_key);
              return (
                <div
                  key={card.id || `${group}-${idx}`}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-paper/35 p-3.5"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-xs font-semibold text-forest-800">
                          #{idx + 1}
                        </span>
                        {card.badge && <Badge tone="forest">{card.badge}</Badge>}
                      </div>
                      <div className="flex items-center gap-0.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={idx === 0}
                          aria-label={`Naikkan urutan ${idx + 1}`}
                          onClick={() =>
                            setLanding((p) => ({
                              ...p,
                              [group]: moveArrayItem(p[group], idx, idx - 1),
                            }))
                          }
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={idx === list.length - 1}
                          aria-label={`Turunkan urutan ${idx + 1}`}
                          onClick={() =>
                            setLanding((p) => ({
                              ...p,
                              [group]: moveArrayItem(p[group], idx, idx + 1),
                            }))
                          }
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                    <p className="text-sm font-semibold text-ink">{card.title}</p>
                    <p className="line-clamp-3 text-xs leading-relaxed text-ink-soft">
                      {card.description}
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-1.5 border-t border-line/70 pt-2.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      iconLeft={<Pencil className="h-3.5 w-3.5" />}
                      onClick={() =>
                        setFeatureDrawer({
                          group,
                          index: idx,
                          item: card,
                        })
                      }
                    >
                      Ubah
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Hapus ${card.title}`}
                      onClick={() =>
                        setPendingDelete({
                          kind: group,
                          idx,
                          label: card.title || `${labelSingular} #${idx + 1}`,
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                    </Button>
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
      title="Konten Beranda B2B (/)"
      description="Kelola 6 Tab Modul Showcase, 12 Kartu Keunggulan, Kartu Kepercayaan, Langkah Onboarding, dan Banner CTA Bawah di halaman utama."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {isDirty && <Badge tone="warn">Belum disimpan</Badge>}
          <Button
            type="button"
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saveMutation.isPending}
            onClick={handleSave}
          >
            Simpan Beranda B2B
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <TabBar tabs={LANDING_TABS} activeTab={activeTab} onChange={setActiveTab} />

        {/* TAB 1: 6 TAB MODUL SHOWCASE */}
        {activeTab === 'modules' && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Eyebrow Seksi Modul" htmlFor="ld-mod-eye">
                <Input
                  id="ld-mod-eye"
                  value={landing.modules_eyebrow}
                  onChange={(e) => setLanding((p) => ({ ...p, modules_eyebrow: e.target.value }))}
                />
              </Field>
              <Field
                label="Judul Seksi Modul"
                htmlFor="ld-mod-head"
                required
                error={errors.modules_headline}
              >
                <Input
                  id="ld-mod-head"
                  value={landing.modules_headline}
                  onChange={(e) => setLanding((p) => ({ ...p, modules_headline: e.target.value }))}
                />
              </Field>
            </div>
            <Field label="Subjudul Seksi Modul" htmlFor="ld-mod-sub">
              <Textarea
                id="ld-mod-sub"
                rows={2}
                value={landing.modules_subheadline}
                onChange={(e) => setLanding((p) => ({ ...p, modules_subheadline: e.target.value }))}
              />
            </Field>

            <div className="space-y-3 border-t border-line pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold text-ink">Daftar Tab Modul Showcase</p>
                  <Badge tone="neutral">{landing.modules.length}/10 tab</Badge>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={landing.modules.length >= 10}
                  iconLeft={<Plus className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setModuleDrawer({
                      index: null,
                      item: {
                        id: `mod-${Date.now()}`,
                        label: '',
                        icon_key: 'Store',
                        headline: '',
                        summary: '',
                        summary_rich: { html: '', json: null },
                        bullets: [''],
                        preview_title: '',
                        preview_badge: 'Live',
                        preview_metrics: [{ label: '', value: '' }],
                        preview_rows: [{ title: '', detail: '', status: 'Aktif' }],
                      },
                    })
                  }
                >
                  Tambah Tab Modul
                </Button>
              </div>

              {landing.modules.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line-strong bg-paper/30 px-4 py-6 text-center text-xs text-ink-mute">
                  Belum ada tab modul showcase. Klik &ldquo;Tambah Tab Modul&rdquo; untuk membuat.
                </p>
              ) : (
                <div className="space-y-3">
                  {landing.modules.map((mod, idx) => {
                    const Icon = resolveCmsIcon(mod.icon_key);
                    const summaryHtml = mod.summary_rich?.html?.trim()
                      ? mod.summary_rich.html
                      : plainTextToRichHtml(mod.summary);
                    return (
                      <div
                        key={mod.id || `mod-${idx}`}
                        className="flex flex-col gap-3 rounded-xl border border-line bg-paper/35 p-4 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-forest-800">
                                Tab #{idx + 1}
                              </span>
                              <Badge tone="forest">{mod.label}</Badge>
                              <Badge tone="neutral">{mod.bullets.length} poin</Badge>
                              <Badge tone="neutral">{mod.preview_metrics.length} metrik</Badge>
                            </div>
                            <p className="text-sm font-semibold text-ink">{mod.headline}</p>
                            <div className="line-clamp-2 text-ink-soft">
                              <RichTextRenderer html={summaryHtml} compact />
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={idx === 0}
                            aria-label={`Naikkan modul ${mod.label}`}
                            onClick={() =>
                              setLanding((p) => ({
                                ...p,
                                modules: moveArrayItem(p.modules, idx, idx - 1),
                              }))
                            }
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={idx === landing.modules.length - 1}
                            aria-label={`Turunkan modul ${mod.label}`}
                            onClick={() =>
                              setLanding((p) => ({
                                ...p,
                                modules: moveArrayItem(p.modules, idx, idx + 1),
                              }))
                            }
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            iconLeft={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => setModuleDrawer({ index: idx, item: mod })}
                          >
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Hapus modul ${mod.label}`}
                            onClick={() =>
                              setPendingDelete({
                                kind: 'modules',
                                idx,
                                label: mod.label || `Modul #${idx + 1}`,
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: 12 KARTU KEUNGGULAN */}
        {activeTab === 'advantages' && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Eyebrow Seksi Keunggulan" htmlFor="ld-adv-eye">
                <Input
                  id="ld-adv-eye"
                  value={landing.advantages_eyebrow}
                  onChange={(e) =>
                    setLanding((p) => ({ ...p, advantages_eyebrow: e.target.value }))
                  }
                />
              </Field>
              <Field
                label="Judul Seksi Keunggulan"
                htmlFor="ld-adv-head"
                required
                error={errors.advantages_headline}
              >
                <Input
                  id="ld-adv-head"
                  value={landing.advantages_headline}
                  onChange={(e) =>
                    setLanding((p) => ({ ...p, advantages_headline: e.target.value }))
                  }
                />
              </Field>
            </div>
            <div className="border-t border-line pt-4">
              {renderFeatureCardList('advantages', landing.advantages, 'Kartu Keunggulan', 16)}
            </div>
          </div>
        )}

        {/* TAB 3: KEPERCAYAAN & ONBOARDING */}
        {activeTab === 'trust' && (
          <div className="space-y-6">
            <div className="space-y-4">
              <p className="text-sm font-semibold text-ink">Bagian A: Kartu Kepercayaan &amp; Arsitektur</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Eyebrow Kepercayaan" htmlFor="ld-tr-eye">
                  <Input
                    id="ld-tr-eye"
                    value={landing.trust_eyebrow}
                    onChange={(e) => setLanding((p) => ({ ...p, trust_eyebrow: e.target.value }))}
                  />
                </Field>
                <Field
                  label="Judul Seksi Kepercayaan"
                  htmlFor="ld-tr-head"
                  required
                  error={errors.trust_headline}
                >
                  <Input
                    id="ld-tr-head"
                    value={landing.trust_headline}
                    onChange={(e) => setLanding((p) => ({ ...p, trust_headline: e.target.value }))}
                  />
                </Field>
              </div>
              {renderFeatureCardList('trust_cards', landing.trust_cards, 'Kartu Kepercayaan', 8)}
            </div>

            <div className="space-y-4 border-t border-line pt-6">
              <p className="text-sm font-semibold text-ink">Bagian B: Langkah Onboarding Mitra</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Eyebrow Onboarding" htmlFor="ld-ob-eye">
                  <Input
                    id="ld-ob-eye"
                    value={landing.onboarding_eyebrow}
                    onChange={(e) =>
                      setLanding((p) => ({ ...p, onboarding_eyebrow: e.target.value }))
                    }
                  />
                </Field>
                <Field
                  label="Judul Seksi Onboarding"
                  htmlFor="ld-ob-head"
                  required
                  error={errors.onboarding_headline}
                >
                  <Input
                    id="ld-ob-head"
                    value={landing.onboarding_headline}
                    onChange={(e) =>
                      setLanding((p) => ({ ...p, onboarding_headline: e.target.value }))
                    }
                  />
                </Field>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold text-ink">Daftar Langkah Onboarding</p>
                  <Badge tone="neutral">{landing.onboarding_steps.length}/8 langkah</Badge>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={landing.onboarding_steps.length >= 8}
                  iconLeft={<Plus className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setStepDrawer({
                      index: null,
                      item: {
                        step: String(landing.onboarding_steps.length + 1).padStart(2, '0'),
                        title: '',
                        description: '',
                        icon_key: 'Sparkles',
                      },
                    })
                  }
                >
                  Tambah Langkah
                </Button>
              </div>

              {landing.onboarding_steps.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line-strong bg-paper/30 px-4 py-6 text-center text-xs text-ink-mute">
                  Belum ada langkah onboarding. Klik &ldquo;Tambah Langkah&rdquo; untuk membuat.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-3">
                  {landing.onboarding_steps.map((st, idx) => {
                    const Icon = resolveCmsIcon(st.icon_key);
                    return (
                      <div
                        key={`ob-${st.step}-${idx}`}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-paper/35 p-3.5"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                              <Icon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <div className="flex items-center gap-1">
                              <span className="font-mono text-xs font-semibold text-forest-800">
                                {st.step}
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={idx === 0}
                                aria-label="Naikkan langkah"
                                onClick={() =>
                                  setLanding((p) => ({
                                    ...p,
                                    onboarding_steps: moveArrayItem(
                                      p.onboarding_steps,
                                      idx,
                                      idx - 1,
                                    ),
                                  }))
                                }
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={idx === landing.onboarding_steps.length - 1}
                                aria-label="Turunkan langkah"
                                onClick={() =>
                                  setLanding((p) => ({
                                    ...p,
                                    onboarding_steps: moveArrayItem(
                                      p.onboarding_steps,
                                      idx,
                                      idx + 1,
                                    ),
                                  }))
                                }
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                          <p className="text-sm font-semibold text-ink">{st.title}</p>
                          <p className="text-xs leading-relaxed text-ink-soft">{st.description}</p>
                        </div>
                        <div className="flex items-center justify-end gap-1.5 border-t border-line/70 pt-2.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            iconLeft={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => setStepDrawer({ index: idx, item: st })}
                          >
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Hapus langkah ${st.step}`}
                            onClick={() =>
                              setPendingDelete({
                                kind: 'onboarding_steps',
                                idx,
                                label: `${st.step} — ${st.title}`,
                              })
                            }
                          >
                            <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: BANNER CTA BAWAH */}
        {activeTab === 'bottom_cta' && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Label Atas (Eyebrow)" htmlFor="ld-cta-eye">
                <Input
                  id="ld-cta-eye"
                  value={landing.bottom_cta_eyebrow}
                  onChange={(e) =>
                    setLanding((p) => ({ ...p, bottom_cta_eyebrow: e.target.value }))
                  }
                />
              </Field>
              <Field
                label="Judul Utama Banner CTA"
                htmlFor="ld-cta-head"
                required
                error={errors.bottom_cta_headline}
              >
                <Input
                  id="ld-cta-head"
                  value={landing.bottom_cta_headline}
                  onChange={(e) =>
                    setLanding((p) => ({ ...p, bottom_cta_headline: e.target.value }))
                  }
                />
              </Field>
            </div>
            <Field
              label="Deskripsi Banner CTA"
              htmlFor="ld-cta-desc"
              required
              error={errors.bottom_cta_description}
            >
              <Textarea
                id="ld-cta-desc"
                rows={3}
                value={landing.bottom_cta_description}
                onChange={(e) =>
                  setLanding((p) => ({ ...p, bottom_cta_description: e.target.value }))
                }
              />
            </Field>

            {/* Live CTA Preview */}
            <div className="rounded-2xl bg-forest-950 p-5 text-paper sm:p-6">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-paper/15 bg-paper/10 px-3 py-1 text-[11px] font-semibold text-forest-200">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>{landing.bottom_cta_eyebrow || 'Siap Naik Kelas?'}</span>
              </span>
              <h3 className="mt-3 font-display text-xl text-paper sm:text-2xl">
                {landing.bottom_cta_headline}
              </h3>
              <p className="mt-2 max-w-2xl text-xs leading-relaxed text-paper/80 sm:text-sm">
                {landing.bottom_cta_description}
              </p>
              <div className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-forest-500 px-4 py-2 text-xs font-semibold text-white">
                <span>Mulai Uji Coba Gratis 14 Hari</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 border-t border-line pt-4">
          {isDirty && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={saveMutation.isPending}
              onClick={() => {
                setLanding(hydrateLanding(settings.home_landing_sections));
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
            loading={saveMutation.isPending}
            onClick={handleSave}
          >
            Simpan Konten Beranda B2B
          </Button>
        </div>
      </div>

      {/* Drawers */}
      <PlatformCmsModuleTabDrawer
        open={Boolean(moduleDrawer)}
        title={
          moduleDrawer?.index === null
            ? 'Tambah Tab Modul Showcase'
            : `Ubah Tab Modul #${(moduleDrawer?.index ?? 0) + 1}`
        }
        initialItem={moduleDrawer?.item ?? null}
        onClose={() => setModuleDrawer(null)}
        onApply={(nextItem) => {
          if (!moduleDrawer) return;
          const idx = moduleDrawer.index;
          setLanding((p) => ({
            ...p,
            modules:
              idx === null
                ? [...p.modules, nextItem]
                : p.modules.map((m, i) => (i === idx ? nextItem : m)),
          }));
          setModuleDrawer(null);
        }}
      />

      <PlatformCmsFeatureCardDrawer
        open={Boolean(featureDrawer)}
        title={
          featureDrawer
            ? featureDrawer.index === null
              ? featureDrawer.group === 'advantages'
                ? 'Tambah Kartu Keunggulan'
                : 'Tambah Kartu Kepercayaan'
              : featureDrawer.group === 'advantages'
                ? `Ubah Kartu Keunggulan #${featureDrawer.index + 1}`
                : `Ubah Kartu Kepercayaan #${featureDrawer.index + 1}`
            : ''
        }
        initialItem={featureDrawer?.item ?? null}
        onClose={() => setFeatureDrawer(null)}
        onApply={(nextItem) => {
          if (!featureDrawer) return;
          const { group, index } = featureDrawer;
          setLanding((p) => ({
            ...p,
            [group]:
              index === null
                ? [...p[group], nextItem]
                : p[group].map((c, i) => (i === index ? nextItem : c)),
          }));
          setFeatureDrawer(null);
        }}
      />

      <PlatformCmsStepCardDrawer
        open={Boolean(stepDrawer)}
        title={
          stepDrawer?.index === null
            ? 'Tambah Langkah Onboarding'
            : `Ubah Langkah Onboarding #${(stepDrawer?.index ?? 0) + 1}`
        }
        initialItem={stepDrawer?.item ?? null}
        onClose={() => setStepDrawer(null)}
        onApply={(nextItem) => {
          if (!stepDrawer) return;
          const idx = stepDrawer.index;
          setLanding((p) => ({
            ...p,
            onboarding_steps:
              idx === null
                ? [...p.onboarding_steps, nextItem]
                : p.onboarding_steps.map((s, i) => (i === idx ? nextItem : s)),
          }));
          setStepDrawer(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus item ini?"
        description={`"${pendingDelete?.label ?? ''}" akan dihapus dari daftar (klik Simpan Konten Beranda B2B untuk menerapkan).`}
        confirmLabel="Ya, hapus item"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            const { kind, idx } = pendingDelete;
            setLanding((p) => ({
              ...p,
              [kind]: p[kind].filter((_, i) => i !== idx),
            }));
          }
          setPendingDelete(null);
        }}
      />
    </Panel>
  );
}
