'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  MessagesSquare,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { RichTextEditor } from '@/components/rich-text/rich-text-editor';
import { RichTextRenderer } from '@/components/rich-text/rich-text-renderer';
import { plainTextToRichHtml, richTextHtmlToPlainText } from '@/components/rich-text/rich-text.utils';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Alert } from '@/components/ui/feedback';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Badge, Panel } from '@/components/ui/panel';
import { TabBar } from '@/components/ui/tab-bar';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { resolveCmsIcon } from '@/lib/cms-icon.registry';
import { toast } from '@/stores/toast.store';
import { buildRichBlock, DEFAULT_PAWRENT_APP_CONTENT } from './platform-cms-defaults';
import {
  PlatformCmsFeatureCardDrawer,
  PlatformCmsPillarDrawer,
  PlatformCmsStepCardDrawer,
} from './platform-cms-item-drawers';
import type {
  PlatformCmsTabProps,
  PlatformFeatureCardItem,
  PlatformMobileAboutPillar,
  PlatformPawrentAppConfig,
  PlatformStepCardItem,
} from './platform-console.types';
import { moveArrayItem } from './platform-console.utils';

type PawrentTabId = 'home_section' | 'app_page' | 'mobile_about' | 'account_deletion';

const PAWRENT_TABS: Array<{ id: PawrentTabId; label: string }> = [
  { id: 'home_section', label: 'Seksi Beranda (/#pet-parent)' },
  { id: 'app_page', label: 'Halaman /app (10 Fitur & 3 Langkah)' },
  { id: 'mobile_about', label: 'Tentang & Banner Mobile' },
  { id: 'account_deletion', label: 'Info Hapus Akun UU PDP' },
];

function hydratePawrent(
  source: PlatformPawrentAppConfig | undefined,
): PlatformPawrentAppConfig {
  const base = source ?? DEFAULT_PAWRENT_APP_CONTENT;
  return {
    ...DEFAULT_PAWRENT_APP_CONTENT,
    ...base,
    home_description_rich: buildRichBlock(base.home_description_rich, base.home_description),
    account_deletion_info_rich: buildRichBlock(
      base.account_deletion_info_rich,
      base.account_deletion_info,
    ),
    home_benefits: Array.isArray(base.home_benefits) ? [...base.home_benefits] : [],
    app_features: Array.isArray(base.app_features) ? base.app_features : [],
    app_steps: Array.isArray(base.app_steps) ? base.app_steps : [],
    mobile_about_pillars: Array.isArray(base.mobile_about_pillars)
      ? base.mobile_about_pillars
      : [],
  };
}

type PendingDeleteTarget =
  | { kind: 'home_benefits'; idx: number; label: string }
  | { kind: 'app_features'; idx: number; label: string }
  | { kind: 'app_steps'; idx: number; label: string }
  | { kind: 'mobile_about_pillars'; idx: number; label: string };

export function PlatformCmsPawrentsPanel({ settings }: PlatformCmsTabProps) {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<PawrentTabId>('home_section');
  const [pawrent, setPawrent] = useState<PlatformPawrentAppConfig>(() =>
    hydratePawrent(settings.pawrent_app_content),
  );
  const [baselineJson, setBaselineJson] = useState(() =>
    JSON.stringify(hydratePawrent(settings.pawrent_app_content)),
  );
  const [resetKey, setResetKey] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Drawers
  const [featureDrawer, setFeatureDrawer] = useState<{
    index: number | null;
    item: PlatformFeatureCardItem;
  } | null>(null);
  const [stepDrawer, setStepDrawer] = useState<{
    index: number | null;
    item: PlatformStepCardItem;
  } | null>(null);
  const [pillarDrawer, setPillarDrawer] = useState<{
    index: number | null;
    item: PlatformMobileAboutPillar;
  } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteTarget | null>(null);

  useEffect(() => {
    const next = hydratePawrent(settings.pawrent_app_content);
    setPawrent(next);
    setBaselineJson(JSON.stringify(next));
    setErrors({});
  }, [settings.pawrent_app_content]);

  const saveMutation = useMutation({
    mutationFn: (value: PlatformPawrentAppConfig) =>
      apiRequest('/platform/cms/settings/pawrent_app_content', {
        method: 'PUT',
        body: { value },
      }),
    onSuccess: () => {
      toast.success(
        'Konten Pawrents & Mobile App berhasil disimpan & otomatis tersinkron ke Web dan Aplikasi Mobile.',
      );
      void queryClient.invalidateQueries({ queryKey: ['platform', 'cms', 'settings'] });
      void queryClient.invalidateQueries({ queryKey: ['public', 'site-config'] });
    },
    onError: (err) =>
      toast.error(describeApiError(err, 'Gagal menyimpan Konten Pawrents & Mobile App.')),
  });

  const isDirty = JSON.stringify(pawrent) !== baselineJson;

  function handleSave() {
    const nextErrors: Record<string, string> = {};
    if (pawrent.home_headline.trim().length < 4) {
      nextErrors.home_headline = 'Judul seksi beranda Pawrents minimal 4 karakter.';
    }
    if (pawrent.home_description.trim().length < 10) {
      nextErrors.home_description = 'Deskripsi seksi beranda Pawrents minimal 10 karakter.';
    }
    if (pawrent.app_hero_headline.trim().length < 4) {
      nextErrors.app_hero_headline = 'Judul hero halaman /app minimal 4 karakter.';
    }
    if (pawrent.account_deletion_title.trim().length < 4) {
      nextErrors.account_deletion_title = 'Judul info hapus akun minimal 4 karakter.';
    }
    if (pawrent.account_deletion_info.trim().length < 10) {
      nextErrors.account_deletion_info = 'Penjelasan info hapus akun minimal 10 karakter.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error('Periksa kembali kolom Pawrents & Mobile App yang belum lengkap.');
      return;
    }

    setErrors({});
    saveMutation.mutate({
      ...pawrent,
      home_badge: pawrent.home_badge.trim(),
      home_headline: pawrent.home_headline.trim(),
      home_description: pawrent.home_description.trim(),
      home_benefits: pawrent.home_benefits.map((b) => b.trim()).filter(Boolean),
      home_portal_eyebrow: pawrent.home_portal_eyebrow.trim(),
      home_portal_title: pawrent.home_portal_title.trim(),
      home_portal_description: pawrent.home_portal_description.trim(),
      app_hero_badge: pawrent.app_hero_badge.trim(),
      app_hero_headline: pawrent.app_hero_headline.trim(),
      app_hero_description: pawrent.app_hero_description.trim(),
      app_features_title: pawrent.app_features_title.trim(),
      app_steps_title: pawrent.app_steps_title.trim(),
      mobile_home_community_badge: pawrent.mobile_home_community_badge.trim(),
      mobile_home_community_title: pawrent.mobile_home_community_title.trim(),
      mobile_home_community_subtitle: pawrent.mobile_home_community_subtitle.trim(),
      account_deletion_title: pawrent.account_deletion_title.trim(),
      account_deletion_info: pawrent.account_deletion_info.trim(),
    });
  }

  return (
    <Panel
      title="Pawrents & Aplikasi Mobile (/app & Mobile)"
      description="Kelola konten untuk pemilik hewan di Beranda, halaman /app, banner & pilar Tentang di Aplikasi Mobile, serta penjelasan penghapusan akun UU PDP."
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
            Simpan Konten Pawrents
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <TabBar tabs={PAWRENT_TABS} activeTab={activeTab} onChange={setActiveTab} />

        {/* TAB 1: SEKSI BERANDA (/#pet-parent) */}
        {activeTab === 'home_section' && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Label Badge Atas" htmlFor="pw-home-badge">
                <Input
                  id="pw-home-badge"
                  value={pawrent.home_badge}
                  onChange={(e) => setPawrent((p) => ({ ...p, home_badge: e.target.value }))}
                />
              </Field>
              <Field
                label="Judul Utama Seksi Pawrents"
                htmlFor="pw-home-head"
                required
                error={errors.home_headline}
              >
                <Input
                  id="pw-home-head"
                  value={pawrent.home_headline}
                  onChange={(e) => setPawrent((p) => ({ ...p, home_headline: e.target.value }))}
                />
              </Field>
            </div>

            <Field
              label="Deskripsi Seksi Pawrents"
              required
              hint="Mendukung cetak tebal, miring, garis bawah, dan tautan."
              error={errors.home_description}
            >
              <RichTextEditor
                key={`pw-home-desc-${resetKey}`}
                variant="inline"
                valueJson={pawrent.home_description_rich?.json ?? null}
                valueHtml={pawrent.home_description_rich?.html ?? ''}
                placeholder="Tulis penjelasan singkat manfaat Pawsnora bagi pemilik anabul…"
                onChange={({ json, html }) =>
                  setPawrent((p) => ({
                    ...p,
                    home_description: richTextHtmlToPlainText(html),
                    home_description_rich: { html, json },
                  }))
                }
              />
            </Field>

            {/* Daftar Poin Manfaat */}
            <div className="space-y-2.5 border-t border-line pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold text-ink">Daftar Poin Manfaat Beranda</p>
                  <Badge tone="neutral">{pawrent.home_benefits.length} poin</Badge>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={pawrent.home_benefits.length >= 12}
                  iconLeft={<Plus className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setPawrent((p) => ({ ...p, home_benefits: [...p.home_benefits, ''] }))
                  }
                >
                  Tambah Poin
                </Button>
              </div>
              <div className="space-y-2">
                {pawrent.home_benefits.map((benefit, idx) => (
                  <div key={`pw-ben-${idx}`} className="flex items-center gap-1.5">
                    <Input
                      value={benefit}
                      placeholder={`Poin manfaat #${idx + 1}…`}
                      onChange={(e) =>
                        setPawrent((p) => ({
                          ...p,
                          home_benefits: p.home_benefits.map((b, i) =>
                            i === idx ? e.target.value : b,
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
                      aria-label="Naikkan poin"
                      onClick={() =>
                        setPawrent((p) => ({
                          ...p,
                          home_benefits: moveArrayItem(p.home_benefits, idx, idx - 1),
                        }))
                      }
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={idx === pawrent.home_benefits.length - 1}
                      aria-label="Turunkan poin"
                      onClick={() =>
                        setPawrent((p) => ({
                          ...p,
                          home_benefits: moveArrayItem(p.home_benefits, idx, idx + 1),
                        }))
                      }
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label="Hapus poin"
                      onClick={() =>
                        setPendingDelete({
                          kind: 'home_benefits',
                          idx,
                          label: benefit.trim() || `Poin manfaat #${idx + 1}`,
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            {/* Kartu Portal Anabul */}
            <div className="space-y-3 rounded-xl border border-line bg-paper/35 p-4">
              <p className="text-xs font-semibold text-ink">Kartu Sorotan Portal Anabul</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Eyebrow Portal" htmlFor="pw-port-eye">
                  <Input
                    id="pw-port-eye"
                    value={pawrent.home_portal_eyebrow}
                    onChange={(e) =>
                      setPawrent((p) => ({ ...p, home_portal_eyebrow: e.target.value }))
                    }
                  />
                </Field>
                <Field label="Judul Kartu Portal" htmlFor="pw-port-title">
                  <Input
                    id="pw-port-title"
                    value={pawrent.home_portal_title}
                    onChange={(e) =>
                      setPawrent((p) => ({ ...p, home_portal_title: e.target.value }))
                    }
                  />
                </Field>
              </div>
              <Field label="Deskripsi Kartu Portal" htmlFor="pw-port-desc">
                <Textarea
                  id="pw-port-desc"
                  rows={2}
                  value={pawrent.home_portal_description}
                  onChange={(e) =>
                    setPawrent((p) => ({ ...p, home_portal_description: e.target.value }))
                  }
                />
              </Field>
            </div>
          </div>
        )}

        {/* TAB 2: HALAMAN /APP (10 FITUR & 3 LANGKAH) */}
        {activeTab === 'app_page' && (
          <div className="space-y-6">
            <div className="space-y-4">
              <p className="text-sm font-semibold text-ink">Hero Halaman /app</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Badge Hero /app" htmlFor="pw-app-badge">
                  <Input
                    id="pw-app-badge"
                    value={pawrent.app_hero_badge}
                    onChange={(e) => setPawrent((p) => ({ ...p, app_hero_badge: e.target.value }))}
                  />
                </Field>
                <Field
                  label="Judul Utama Hero /app"
                  htmlFor="pw-app-head"
                  required
                  error={errors.app_hero_headline}
                >
                  <Input
                    id="pw-app-head"
                    value={pawrent.app_hero_headline}
                    onChange={(e) =>
                      setPawrent((p) => ({ ...p, app_hero_headline: e.target.value }))
                    }
                  />
                </Field>
              </div>
              <Field label="Deskripsi Hero /app" htmlFor="pw-app-desc">
                <Textarea
                  id="pw-app-desc"
                  rows={3}
                  value={pawrent.app_hero_description}
                  onChange={(e) =>
                    setPawrent((p) => ({ ...p, app_hero_description: e.target.value }))
                  }
                />
              </Field>
            </div>

            {/* Daftar Fitur Utama /app */}
            <div className="space-y-3 border-t border-line pt-5">
              <Field label="Judul Seksi Daftar Fitur" htmlFor="pw-feat-title">
                <Input
                  id="pw-feat-title"
                  value={pawrent.app_features_title}
                  onChange={(e) =>
                    setPawrent((p) => ({ ...p, app_features_title: e.target.value }))
                  }
                />
              </Field>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold text-ink">Kartu Fitur Utama Pawrents</p>
                  <Badge tone="neutral">{pawrent.app_features.length}/16 fitur</Badge>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={pawrent.app_features.length >= 16}
                  iconLeft={<Plus className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setFeatureDrawer({
                      index: null,
                      item: {
                        id: `app-feat-${Date.now()}`,
                        badge: 'Gratis',
                        title: '',
                        description: '',
                        icon_key: 'HeartHandshake',
                      },
                    })
                  }
                >
                  Tambah Fitur
                </Button>
              </div>

              {pawrent.app_features.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line-strong bg-paper/30 px-4 py-6 text-center text-xs text-ink-mute">
                  Belum ada kartu fitur /app. Klik &ldquo;Tambah Fitur&rdquo; untuk menambahkan.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {pawrent.app_features.map((feat, idx) => {
                    const Icon = resolveCmsIcon(feat.icon_key);
                    return (
                      <div
                        key={feat.id || `af-${idx}`}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-paper/35 p-3.5"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                                <Icon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <span className="font-mono text-xs font-semibold text-forest-800">
                                #{idx + 1}
                              </span>
                              {feat.badge && <Badge tone="forest">{feat.badge}</Badge>}
                            </div>
                            <div className="flex items-center gap-0.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={idx === 0}
                                aria-label="Naikkan fitur"
                                onClick={() =>
                                  setPawrent((p) => ({
                                    ...p,
                                    app_features: moveArrayItem(p.app_features, idx, idx - 1),
                                  }))
                                }
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={idx === pawrent.app_features.length - 1}
                                aria-label="Turunkan fitur"
                                onClick={() =>
                                  setPawrent((p) => ({
                                    ...p,
                                    app_features: moveArrayItem(p.app_features, idx, idx + 1),
                                  }))
                                }
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </div>
                          <p className="text-sm font-semibold text-ink">{feat.title}</p>
                          <p className="line-clamp-3 text-xs leading-relaxed text-ink-soft">
                            {feat.description}
                          </p>
                        </div>
                        <div className="flex items-center justify-end gap-1.5 border-t border-line/70 pt-2.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            iconLeft={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => setFeatureDrawer({ index: idx, item: feat })}
                          >
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Hapus fitur ${feat.title}`}
                            onClick={() =>
                              setPendingDelete({
                                kind: 'app_features',
                                idx,
                                label: feat.title || `Fitur #${idx + 1}`,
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

            {/* 3 Langkah Memulai /app */}
            <div className="space-y-3 border-t border-line pt-5">
              <Field label="Judul Seksi Langkah Memulai" htmlFor="pw-steps-title">
                <Input
                  id="pw-steps-title"
                  value={pawrent.app_steps_title}
                  onChange={(e) => setPawrent((p) => ({ ...p, app_steps_title: e.target.value }))}
                />
              </Field>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold text-ink">Daftar Langkah Memulai</p>
                  <Badge tone="neutral">{pawrent.app_steps.length}/6 langkah</Badge>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={pawrent.app_steps.length >= 6}
                  iconLeft={<Plus className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setStepDrawer({
                      index: null,
                      item: {
                        step: String(pawrent.app_steps.length + 1).padStart(2, '0'),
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
              {pawrent.app_steps.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line-strong bg-paper/30 px-4 py-6 text-center text-xs text-ink-mute">
                  Belum ada langkah memulai. Klik &ldquo;Tambah Langkah&rdquo; untuk menambahkan.
                </p>
              ) : (
                <div className="grid gap-3 md:grid-cols-3">
                  {pawrent.app_steps.map((st, idx) => {
                    const Icon = resolveCmsIcon(st.icon_key);
                    return (
                      <div
                        key={`as-${st.step}-${idx}`}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-paper/35 p-3.5"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                              <Icon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="font-mono text-xs font-semibold text-forest-800">
                              {st.step}
                            </span>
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
                                kind: 'app_steps',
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

        {/* TAB 3: TENTANG & BANNER MOBILE */}
        {activeTab === 'mobile_about' && (
          <div className="space-y-6">
            <div className="space-y-4">
              <p className="text-sm font-semibold text-ink">
                Banner Komunitas di Beranda Aplikasi Mobile
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Badge Banner Komunitas" htmlFor="pw-mob-badge">
                  <Input
                    id="pw-mob-badge"
                    value={pawrent.mobile_home_community_badge}
                    onChange={(e) =>
                      setPawrent((p) => ({ ...p, mobile_home_community_badge: e.target.value }))
                    }
                  />
                </Field>
                <Field label="Judul Banner Komunitas" htmlFor="pw-mob-title">
                  <Input
                    id="pw-mob-title"
                    value={pawrent.mobile_home_community_title}
                    onChange={(e) =>
                      setPawrent((p) => ({ ...p, mobile_home_community_title: e.target.value }))
                    }
                  />
                </Field>
              </div>
              <Field label="Subjudul Banner Komunitas" htmlFor="pw-mob-sub">
                <Textarea
                  id="pw-mob-sub"
                  rows={2}
                  value={pawrent.mobile_home_community_subtitle}
                  onChange={(e) =>
                    setPawrent((p) => ({ ...p, mobile_home_community_subtitle: e.target.value }))
                  }
                />
              </Field>

              {/* Pratinjau Kartu Mobile */}
              <div className="rounded-2xl border border-forest-700/20 bg-forest-900 p-4 text-paper">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-forest-700 text-forest-100">
                    <MessagesSquare className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <span className="inline-flex rounded-full bg-paper/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-forest-200">
                      {pawrent.mobile_home_community_badge || 'Komunitas Anabul'}
                    </span>
                    <p className="text-sm font-semibold text-paper">
                      {pawrent.mobile_home_community_title}
                    </p>
                    <p className="text-xs text-paper/80">
                      {pawrent.mobile_home_community_subtitle}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Pilar Tentang Mobile */}
            <div className="space-y-3 border-t border-line pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-semibold text-ink">
                    Pilar Halaman Tentang di Aplikasi Mobile
                  </p>
                  <Badge tone="neutral">{pawrent.mobile_about_pillars.length}/8 pilar</Badge>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={pawrent.mobile_about_pillars.length >= 8}
                  iconLeft={<Plus className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setPillarDrawer({
                      index: null,
                      item: {
                        id: `pillar-${Date.now()}`,
                        title: '',
                        description: '',
                        description_rich: { html: '', json: null },
                        icon_key: 'HeartHandshake',
                      },
                    })
                  }
                >
                  Tambah Pilar
                </Button>
              </div>

              {pawrent.mobile_about_pillars.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line-strong bg-paper/30 px-4 py-6 text-center text-xs text-ink-mute">
                  Belum ada pilar Tentang Mobile. Klik &ldquo;Tambah Pilar&rdquo; untuk membuat.
                </p>
              ) : (
                <div className="space-y-3">
                  {pawrent.mobile_about_pillars.map((pillar, idx) => {
                    const Icon = resolveCmsIcon(pillar.icon_key);
                    const previewHtml = pillar.description_rich?.html?.trim()
                      ? pillar.description_rich.html
                      : plainTextToRichHtml(pillar.description);
                    return (
                      <div
                        key={pillar.id || `pil-${idx}`}
                        className="flex flex-col gap-3 rounded-xl border border-line bg-paper/35 p-3.5 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="text-sm font-semibold text-ink">{pillar.title}</p>
                            <div className="line-clamp-3 text-ink-soft">
                              <RichTextRenderer html={previewHtml} compact />
                            </div>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            disabled={idx === 0}
                            aria-label="Naikkan pilar"
                            onClick={() =>
                              setPawrent((p) => ({
                                ...p,
                                mobile_about_pillars: moveArrayItem(
                                  p.mobile_about_pillars,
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
                            disabled={idx === pawrent.mobile_about_pillars.length - 1}
                            aria-label="Turunkan pilar"
                            onClick={() =>
                              setPawrent((p) => ({
                                ...p,
                                mobile_about_pillars: moveArrayItem(
                                  p.mobile_about_pillars,
                                  idx,
                                  idx + 1,
                                ),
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
                            onClick={() => setPillarDrawer({ index: idx, item: pillar })}
                          >
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Hapus pilar ${pillar.title}`}
                            onClick={() =>
                              setPendingDelete({
                                kind: 'mobile_about_pillars',
                                idx,
                                label: pillar.title || `Pilar #${idx + 1}`,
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

        {/* TAB 4: INFO HAPUS AKUN UU PDP */}
        {activeTab === 'account_deletion' && (
          <div className="space-y-4">
            <Alert tone="info">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                Teks ini tampil di halaman <code>/account-deletion</code> dan layar Hapus Akun pada
                Aplikasi Mobile sesuai ketentuan hak subjek data UU No. 27/2022 (UU PDP).
              </span>
            </Alert>

            <Field
              label="Judul Informasi Penghapusan Akun"
              htmlFor="pw-del-title"
              required
              error={errors.account_deletion_title}
            >
              <Input
                id="pw-del-title"
                value={pawrent.account_deletion_title}
                onChange={(e) =>
                  setPawrent((p) => ({ ...p, account_deletion_title: e.target.value }))
                }
              />
            </Field>

            <Field
              label="Penjelasan Prosedur & Masa Tenggang Penghapusan Akun"
              required
              hint="Mendukung cetak tebal, miring, daftar poin, dan tautan kontak privasi."
              error={errors.account_deletion_info}
            >
              <RichTextEditor
                key={`pw-del-info-${resetKey}`}
                variant="mini"
                valueJson={pawrent.account_deletion_info_rich?.json ?? null}
                valueHtml={pawrent.account_deletion_info_rich?.html ?? ''}
                placeholder="Jelaskan langkah penghapusan akun, masa tenggang 14 hari, dan data yang dianonimkan…"
                onChange={({ json, html }) =>
                  setPawrent((p) => ({
                    ...p,
                    account_deletion_info: richTextHtmlToPlainText(html),
                    account_deletion_info_rich: { html, json },
                  }))
                }
              />
            </Field>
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
                setPawrent(hydratePawrent(settings.pawrent_app_content));
                setResetKey((k) => k + 1);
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
            Simpan Konten Pawrents &amp; Mobile
          </Button>
        </div>
      </div>

      {/* Drawers */}
      <PlatformCmsFeatureCardDrawer
        open={Boolean(featureDrawer)}
        title={
          featureDrawer?.index === null
            ? 'Tambah Fitur Aplikasi /app'
            : `Ubah Fitur Aplikasi #${(featureDrawer?.index ?? 0) + 1}`
        }
        initialItem={featureDrawer?.item ?? null}
        onClose={() => setFeatureDrawer(null)}
        onApply={(nextItem) => {
          if (!featureDrawer) return;
          const idx = featureDrawer.index;
          setPawrent((p) => ({
            ...p,
            app_features:
              idx === null
                ? [...p.app_features, nextItem]
                : p.app_features.map((f, i) => (i === idx ? nextItem : f)),
          }));
          setFeatureDrawer(null);
        }}
      />

      <PlatformCmsStepCardDrawer
        open={Boolean(stepDrawer)}
        title={
          stepDrawer?.index === null
            ? 'Tambah Langkah Memulai /app'
            : `Ubah Langkah Memulai #${(stepDrawer?.index ?? 0) + 1}`
        }
        initialItem={stepDrawer?.item ?? null}
        onClose={() => setStepDrawer(null)}
        onApply={(nextItem) => {
          if (!stepDrawer) return;
          const idx = stepDrawer.index;
          setPawrent((p) => ({
            ...p,
            app_steps:
              idx === null
                ? [...p.app_steps, nextItem]
                : p.app_steps.map((s, i) => (i === idx ? nextItem : s)),
          }));
          setStepDrawer(null);
        }}
      />

      <PlatformCmsPillarDrawer
        open={Boolean(pillarDrawer)}
        title={
          pillarDrawer?.index === null
            ? 'Tambah Pilar Tentang Mobile'
            : `Ubah Pilar Tentang Mobile #${(pillarDrawer?.index ?? 0) + 1}`
        }
        initialItem={pillarDrawer?.item ?? null}
        onClose={() => setPillarDrawer(null)}
        onApply={(nextItem) => {
          if (!pillarDrawer) return;
          const idx = pillarDrawer.index;
          setPawrent((p) => ({
            ...p,
            mobile_about_pillars:
              idx === null
                ? [...p.mobile_about_pillars, nextItem]
                : p.mobile_about_pillars.map((pl, i) => (i === idx ? nextItem : pl)),
          }));
          setPillarDrawer(null);
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        tone="danger"
        title="Hapus item ini?"
        description={`"${pendingDelete?.label ?? ''}" akan dihapus dari daftar (klik Simpan Konten Pawrents & Mobile untuk menerapkan).`}
        confirmLabel="Ya, hapus item"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) {
            const { kind, idx } = pendingDelete;
            setPawrent((p) => ({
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
