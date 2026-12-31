'use client';

import {
  AlertTriangle,
  AtSign,
  BookOpen,
  Heart,
  MapPin,
  Radio,
  Save,
  ShoppingBag,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useIndonesiaRegionInfinite } from '@/components/shared/use-indonesia-region-infinite';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { CheckboxField, Field, Input, type SelectOption } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useSocialNotificationPreferences,
  useUpdateSocialNotificationPreferences,
} from '@/hooks/use-social-notifications';
import { describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import {
  DEFAULT_SOCIAL_NOTIFICATION_PREFERENCES,
  POPULAR_LOST_PET_CITIES,
} from '@/lib/social-notifications.constants';
import type { UserSocialNotificationPreferences } from '@/lib/social-notifications.types';

export interface SocialNotificationPreferencesPanelProps {
  enabled: boolean;
  formId?: string;
  showInlineSubmit?: boolean;
  onSavingChange?: (saving: boolean) => void;
  onSaved?: (next: UserSocialNotificationPreferences) => void;
}

const QUICK_CITY_CHIPS = POPULAR_LOST_PET_CITIES.slice(0, 10);

export function SocialNotificationPreferencesPanel({
  enabled,
  formId = 'social-notification-preferences-form',
  showInlineSubmit = false,
  onSavingChange,
  onSaved,
}: SocialNotificationPreferencesPanelProps) {
  const prefsQuery = useSocialNotificationPreferences(enabled);
  const updateMutation = useUpdateSocialNotificationPreferences();

  const [draft, setDraft] = useState<UserSocialNotificationPreferences>(
    DEFAULT_SOCIAL_NOTIFICATION_PREFERENCES,
  );
  const [cityError, setCityError] = useState<string | null>(null);
  const [citiesOpen, setCitiesOpen] = useState(false);
  const syncedSignatureRef = useRef<string>('');

  const citiesFeed = useIndonesiaRegionInfinite<string>({
    level: 'cities',
    enabled: citiesOpen,
    pageSize: 15,
  });

  useEffect(() => {
    if (!prefsQuery.data) return;
    const signature = JSON.stringify(prefsQuery.data);
    if (syncedSignatureRef.current !== signature) {
      syncedSignatureRef.current = signature;
      setDraft(prefsQuery.data);
      setCityError(null);
    }
  }, [prefsQuery.data]);

  useEffect(() => {
    onSavingChange?.(updateMutation.isPending);
  }, [onSavingChange, updateMutation.isPending]);

  const cityOptions = useMemo<SelectOption[]>(() => {
    const seen = new Set<string>();
    const options: SelectOption[] = [];
    const pushUnique = (val: string, label?: string) => {
      const cleaned = val.trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      options.push({ value: cleaned, label: label ?? cleaned });
    };

    const currentCity = draft.lost_pet_city?.trim() ?? '';
    if (!citiesFeed.search && currentCity) {
      pushUnique(currentCity);
    }

    for (const cityName of citiesFeed.items) {
      pushUnique(cityName);
    }

    if (!citiesFeed.search) {
      for (const popular of POPULAR_LOST_PET_CITIES) {
        pushUnique(popular);
      }
    } else {
      const query = citiesFeed.search.trim();
      for (const popular of POPULAR_LOST_PET_CITIES) {
        if (popular.toLowerCase().includes(query.toLowerCase())) {
          pushUnique(popular);
        }
      }
      if (query.length >= 2 && !seen.has(query.toLowerCase())) {
        options.push({
          value: query,
          label: `Gunakan "${query}"`,
        });
      }
    }

    return options;
  }, [citiesFeed.items, citiesFeed.search, draft.lost_pet_city]);

  function setCityValue(nextCity: string) {
    setDraft((prev) => ({ ...prev, lost_pet_city: nextCity }));
    if (cityError && nextCity.trim().length > 0) {
      setCityError(null);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    const trimmedCity = (draft.lost_pet_city ?? '').trim();
    if (draft.lost_pet_alerts_enabled && trimmedCity.length === 0) {
      setCityError('Kota pilihan wajib diisi jika peringatan Hewan Hilang diaktifkan.');
      if (typeof document !== 'undefined') {
        const inputEl = document.getElementById('lost-pet-city-input');
        if (inputEl instanceof HTMLElement) {
          inputEl.focus();
        }
      }
      return;
    }

    setCityError(null);
    const payload = {
      in_app_mentions_replies: draft.in_app_mentions_replies,
      push_mentions_replies: draft.push_mentions_replies,
      in_app_reactions_follows: draft.in_app_reactions_follows,
      push_reactions_follows: draft.push_reactions_follows,
      in_app_following_posts: draft.in_app_following_posts,
      push_following_posts: draft.push_following_posts,
      in_app_articles: draft.in_app_articles,
      push_articles: draft.push_articles,
      email_article_moderation: draft.email_article_moderation,
      lost_pet_alerts_enabled: draft.lost_pet_alerts_enabled,
      lost_pet_push_enabled: draft.lost_pet_alerts_enabled ? draft.lost_pet_push_enabled : false,
      lost_pet_city: trimmedCity.length > 0 ? trimmedCity : null,
      push_transactional: draft.push_transactional,
    };

    updateMutation.mutate(payload, {
      onSuccess: (res) => {
        const nextPrefs = {
          ...DEFAULT_SOCIAL_NOTIFICATION_PREFERENCES,
          ...payload,
          ...(res.data ?? {}),
        };
        syncedSignatureRef.current = JSON.stringify(nextPrefs);
        setDraft(nextPrefs);
        onSaved?.(nextPrefs);
      },
    });
  }

  if (prefsQuery.isLoading) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Memuat pengaturan notifikasi">
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-44 w-full rounded-2xl" />
      </div>
    );
  }

  if (prefsQuery.isError) {
    return (
      <div className="space-y-3">
        <Alert tone="danger">
          <p className="font-medium">Gagal memuat pengaturan notifikasi.</p>
          <p className="mt-1 text-xs">
            {describeApiError(
              prefsQuery.error,
              'Terjadi kendala saat mengambil preferensi akun Anda.',
            )}
          </p>
        </Alert>
        <Button size="sm" variant="secondary" onClick={() => void prefsQuery.refetch()}>
          Coba Muat Ulang
        </Button>
      </div>
    );
  }

  return (
    <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-4">
      <Alert tone="info">
        Pengaturan ini berlaku serempak untuk pusat notifikasi web dan notifikasi push pada
        aplikasi mobile Pawsnora Anda.
      </Alert>

      {/* 1. Interaksi Langsung */}
      <section className="space-y-3 rounded-2xl border border-line bg-white p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
              <AtSign className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Interaksi Langsung (@mention, Balasan &amp; Jawaban Dokter)
              </h3>
              <p className="text-xs text-ink-mute">
                Aktivitas penting yang ditujukan langsung kepada Anda.
              </p>
            </div>
          </div>
          <Badge tone="forest">Prioritas</Badge>
        </div>

        <div className="space-y-2.5 border-t border-line/80 pt-3">
          <CheckboxField
            name="pref-in-app-mentions-replies"
            label="Notifikasi In-App"
            description="Tampilkan di lonceng notifikasi saat Anda disebut, dibalas, atau mendapat jawaban dokter hewan."
            checked={draft.in_app_mentions_replies}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, in_app_mentions_replies: e.target.checked }))
            }
          />
          <CheckboxField
            name="pref-push-mentions-replies"
            label="Notifikasi Push HP"
            description="Kirim pemberitahuan langsung ke ponsel agar balasan penting tidak terlewat."
            checked={draft.push_mentions_replies}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, push_mentions_replies: e.target.checked }))
            }
          />
        </div>
      </section>

      {/* 2. Postingan Akun/Cabang Diikuti */}
      <section className="space-y-3 rounded-2xl border border-line bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
            <Radio className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-ink">Postingan Akun/Cabang Diikuti</h3>
            <p className="text-xs text-ink-mute">
              Kabar terbaru dari sesama pemilik anabul, dokter, dan cabang yang Anda ikuti.
            </p>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-line/80 pt-3">
          <CheckboxField
            name="pref-in-app-following-posts"
            label="Notifikasi In-App"
            description="Tampilkan kabar postingan baru di daftar notifikasi aplikasi."
            checked={draft.in_app_following_posts}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, in_app_following_posts: e.target.checked }))
            }
          />
          <CheckboxField
            name="pref-push-following-posts"
            label="Notifikasi Push HP"
            description="Terima pemberitahuan di ponsel saat akun atau cabang favorit mengunggah postingan baru."
            checked={draft.push_following_posts}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, push_following_posts: e.target.checked }))
            }
          />
        </div>
      </section>

      {/* 3. Panduan & Moderasi Artikel (/guides) */}
      <section className="space-y-3 rounded-2xl border border-line bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-forest-50 text-forest-700">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Panduan &amp; Moderasi Artikel (/guides)
            </h3>
            <p className="text-xs text-ink-mute">
              Artikel panduan pilihan, tanda suka artikel, serta status peninjauan tulisan Anda.
            </p>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-line/80 pt-3">
          <CheckboxField
            name="pref-in-app-articles"
            label="Notifikasi In-App"
            description="Tampilkan artikel panduan baru, suka artikel, dan kabar moderasi di pusat notifikasi."
            checked={draft.in_app_articles}
            onChange={(e) => setDraft((prev) => ({ ...prev, in_app_articles: e.target.checked }))}
          />
          <CheckboxField
            name="pref-push-articles"
            label="Notifikasi Push HP"
            description="Kirim push ke ponsel untuk artikel panduan pilihan & status moderasi."
            checked={draft.push_articles}
            onChange={(e) => setDraft((prev) => ({ ...prev, push_articles: e.target.checked }))}
          />
          <CheckboxField
            name="pref-email-article-moderation"
            label="Email Hasil Moderasi"
            description="Kirim email pemberitahuan ketika artikel yang Anda ajukan disetujui atau diminta revisi."
            checked={draft.email_article_moderation}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, email_article_moderation: e.target.checked }))
            }
          />
        </div>
      </section>

      {/* 4. Reaksi, Repost & Pengikut Baru */}
      <section className="space-y-3 rounded-2xl border border-line bg-white p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <Heart className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-ink">
                Reaksi, Repost &amp; Pengikut Baru
              </h3>
              <p className="text-xs text-ink-mute">
                Apresiasi dari komunitas atas cerita dan tips yang Anda bagikan.
              </p>
            </div>
          </div>
          <Badge tone="neutral">Push nonaktif bawaan</Badge>
        </div>

        <div className="space-y-2.5 border-t border-line/80 pt-3">
          <CheckboxField
            name="pref-in-app-reactions-follows"
            label="Notifikasi In-App"
            description="Catat reaksi, bagikan ulang, dan pengikut baru di daftar notifikasi aplikasi."
            checked={draft.in_app_reactions_follows}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, in_app_reactions_follows: e.target.checked }))
            }
          />
          <CheckboxField
            name="pref-push-reactions-follows"
            label="Notifikasi Push HP"
            description="Nonaktif secara bawaan agar ponsel tidak berisik saat postingan Anda ramai."
            checked={draft.push_reactions_follows}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, push_reactions_follows: e.target.checked }))
            }
          />
        </div>
      </section>

      {/* 5. Transaksi & Chat Cabang (Push HP) */}
      <section className="space-y-3 rounded-2xl border border-line bg-white p-4">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-700">
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Transaksi &amp; Chat Cabang (Push HP)
            </h3>
            <p className="text-xs text-ink-mute">
              Pembaruan layanan langsung dari klinik, petshop, grooming, dan pet hotel.
            </p>
          </div>
        </div>

        <div className="border-t border-line/80 pt-3">
          <CheckboxField
            name="pref-push-transactional"
            label="Aktifkan Push HP untuk Chat, Order, Booking, Grooming & Pet Hotel"
            description="Dapatkan peringatan cepat untuk balasan chat cabang, konfirmasi jadwal, status pesanan, dan laporan anabul."
            checked={draft.push_transactional}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, push_transactional: e.target.checked }))
            }
          />
        </div>
      </section>

      {/* 6. Peringatan Hewan Hilang di Kota Saya (Opt-In) */}
      <section className="space-y-3.5 rounded-2xl border border-amber-300/90 bg-amber-50/75 p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800 ring-1 ring-amber-300/80">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-amber-950">
                🚨 Peringatan Hewan Hilang di Kota Saya
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-900/85">
                Bantu pemilik anabul di kota Anda menemukan hewan kesayangan lebih cepat. Fitur ini
                bersifat opt-in dan hanya mengirim peringatan sesuai kota pilihan Anda.
              </p>
            </div>
          </div>
          <Badge tone="warn">Opt-In</Badge>
        </div>

        <div className="space-y-3 border-t border-amber-200/90 pt-3">
          <CheckboxField
            name="pref-lost-pet-alerts-enabled"
            label="Aktifkan peringatan Hewan Hilang di kota saya"
            description="Terima pemberitahuan in-app setiap ada laporan hewan hilang baru di kota pilihan Anda."
            checked={draft.lost_pet_alerts_enabled}
            onChange={(e) => {
              const checked = e.target.checked;
              setDraft((prev) => ({
                ...prev,
                lost_pet_alerts_enabled: checked,
                lost_pet_push_enabled: checked ? prev.lost_pet_push_enabled : false,
              }));
              if (!checked) {
                setCityError(null);
              }
            }}
          />

          <CheckboxField
            name="pref-lost-pet-push-enabled"
            label="Kirim juga lewat Push HP"
            description="Dapatkan notifikasi instan di ponsel agar Anda bisa ikut memantau sekitar lokasi."
            disabled={!draft.lost_pet_alerts_enabled}
            checked={draft.lost_pet_alerts_enabled && draft.lost_pet_push_enabled}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, lost_pet_push_enabled: e.target.checked }))
            }
          />

          <div className="space-y-2.5 rounded-xl border border-amber-200/90 bg-white/90 p-3.5">
            <Field
              label="Kota Pilihan"
              htmlFor="lost-pet-city-input"
              required={draft.lost_pet_alerts_enabled}
              error={cityError ?? undefined}
              hint="Ketik langsung nama kota, klik kota populer, atau cari dari 514 kota/kabupaten Indonesia."
            >
              <div className="space-y-2">
                <div className="relative">
                  <MapPin
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-700"
                    aria-hidden="true"
                  />
                  <Input
                    id="lost-pet-city-input"
                    name="lost_pet_city"
                    maxLength={100}
                    invalid={Boolean(cityError)}
                    placeholder="Contoh: Jakarta Selatan, Bandung, Surabaya…"
                    value={draft.lost_pet_city ?? ''}
                    onChange={(e) => setCityValue(e.target.value)}
                    className="pl-9"
                  />
                </div>

                <Combobox
                  id="lost-pet-city-combobox"
                  value={draft.lost_pet_city ?? ''}
                  options={cityOptions}
                  pageSize={15}
                  placeholder="Cari dari daftar kota/kabupaten Indonesia…"
                  searchPlaceholder="Ketik nama kota atau kabupaten…"
                  emptyText="Kota tidak ditemukan. Ketik nama kota langsung di kolom atas."
                  loading={citiesFeed.loading}
                  hasMore={citiesFeed.hasMore}
                  onOpenChange={setCitiesOpen}
                  onSearchChange={citiesFeed.handleSearchChange}
                  onLoadMore={citiesFeed.loadMore}
                  onValueChange={(picked) => setCityValue(picked)}
                  aria-label="Pilih kota dari daftar wilayah Indonesia"
                />
              </div>
            </Field>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_CITY_CHIPS.map((city) => {
                const selected =
                  (draft.lost_pet_city ?? '').trim().toLowerCase() === city.toLowerCase();
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => setCityValue(city)}
                    className={cn(
                      'touch-press rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                      selected
                        ? 'border-amber-700 bg-amber-700 text-white'
                        : 'border-amber-200 bg-amber-50/70 text-amber-950 hover:bg-amber-100',
                    )}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {showInlineSubmit && (
        <div className="flex justify-end pt-1">
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={updateMutation.isPending}
            iconLeft={<Save className="h-4 w-4" aria-hidden="true" />}
          >
            Simpan Pengaturan
          </Button>
        </div>
      )}
    </form>
  );
}
