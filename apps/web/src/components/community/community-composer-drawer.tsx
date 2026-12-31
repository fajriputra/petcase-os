'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  BarChart3,
  Building2,
  EyeOff,
  Film,
  ImagePlus,
  Loader2,
  MapPin,
  MessageSquareOff,
  PawPrint,
  Plus,
  Repeat2,
  Send,
  ShieldCheck,
  Smile,
  Stethoscope,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { apiRequest, describeApiError, hasBrowserSessionHint } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { extractList } from '@/lib/extract-list';
import { readFileAsDataUrl, resolveApiMediaUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import {
  COMMUNITY_ADOPTION_GENDER_OPTIONS,
  COMMUNITY_CATEGORY_LIST,
  COMMUNITY_CATEGORY_MAP,
  COMMUNITY_SPECIES_OPTIONS,
} from './community.constants';
import type {
  CommunityCategory,
  CommunityCommentsPolicy,
  CommunityComposerIdentityOption,
  CommunityCreatePostPayload,
  CommunityIdentitiesResponse,
  CommunityPortalPetOption,
  CommunityPostMediaInput,
  CommunityPostView,
  CommunityUpdatePostPayload,
  CommunityUploadedImageResponse,
} from './community.types';
import {
  formatDurationSeconds,
  MAX_COMMUNITY_IMAGE_BYTES,
  MAX_COMMUNITY_VIDEO_BYTES,
  MAX_COMMUNITY_VIDEO_DURATION_SECONDS,
  probeVideoDurationSeconds,
  uploadCommunityVideoBinary,
} from './community.utils';
import { CommunityMentionTextarea } from './community-mention-textarea';
import { CommunityStickerEmojiPicker } from './community-sticker-emoji-picker';

const QUICK_CITY_CHIPS = [
  'Jakarta Selatan',
  'Bandung',
  'Surabaya',
  'Yogyakarta',
  'Tangerang Selatan',
  'Bekasi',
  'Denpasar',
] as const;

export interface CommunityComposerDrawerProps {
  open: boolean;
  onClose: () => void;
  /** Mode Repost / Kutip Postingan. */
  repostOf?: CommunityPostView | null;
  /** Mode Edit Postingan milik sendiri. */
  editPost?: CommunityPostView | null;
  /** Kategori awal saat dibuka dari pintasan cepat. */
  initialCategory?: CommunityCategory;
  /** Buka langsung panel Polling bila pengguna klik pintasan Polling. */
  initialPollOpen?: boolean;
  onSuccess?: (post: CommunityPostView) => void;
}

/**
 * Drawer fixed-footer untuk membuat postingan baru, Repost/Kutip, atau mengedit postingan
 * di Komunitas Pawsnora — lengkap dengan pengalih identitas ganda, 6 foto + 1 video <30s,
 * polling, form terstruktur Hewan Hilang/Adopsi, tag anabul, dan sensor medis.
 */
export function CommunityComposerDrawer({
  open,
  onClose,
  repostOf = null,
  editPost = null,
  initialCategory = 'MOMEN_LUCU',
  initialPollOpen = false,
  onSuccess,
}: CommunityComposerDrawerProps) {
  const qc = useQueryClient();
  const isEditMode = Boolean(editPost);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  // Core post fields
  const [selectedIdentityKey, setSelectedIdentityKey] = useState<string>('PERSONAL');
  const [category, setCategory] = useState<CommunityCategory>(initialCategory);
  const [content, setContent] = useState('');
  const [cityLabel, setCityLabel] = useState('');
  const [isSensitiveMedical, setIsSensitiveMedical] = useState(false);
  const [commentsPolicy, setCommentsPolicy] = useState<CommunityCommentsPolicy>('EVERYONE');

  // Media state
  const [media, setMedia] = useState<CommunityPostMediaInput[]>([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  // Poll state
  const [showPoll, setShowPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollDurationDays, setPollDurationDays] = useState<number>(3);

  // Pet tag state
  const [petTagMode, setPetTagMode] = useState<'none' | 'portal' | 'manual'>('none');
  const [selectedPortalPetId, setSelectedPortalPetId] = useState<string>('');
  const [manualPetName, setManualPetName] = useState('');
  const [manualPetSpecies, setManualPetSpecies] = useState('Kucing');
  const [manualPetBreed, setManualPetBreed] = useState('');
  const [manualPetAge, setManualPetAge] = useState('');

  // Structured meta state (HEWAN_HILANG / ADOPSI)
  const [lastSeenArea, setLastSeenArea] = useState('');
  const [lastSeenDate, setLastSeenDate] = useState('');
  const [petTraits, setPetTraits] = useState('');
  const [contactNote, setContactNote] = useState('');
  const [adoptionAge, setAdoptionAge] = useState('');
  const [adoptionGender, setAdoptionGender] = useState('Belum diketahui');
  const [adoptionSterilized, setAdoptionSterilized] = useState(false);
  const [adoptionVaccinated, setAdoptionVaccinated] = useState(false);

  // Fetch composer identities (Personal vs Business/Branch)
  const identitiesQuery = useQuery<CommunityIdentitiesResponse>({
    queryKey: ['community', 'me', 'identities'],
    enabled: open && !isEditMode,
    staleTime: 60_000,
    queryFn: async () => (await apiRequest<CommunityIdentitiesResponse>('/community/me/identities')).data,
  });

  // Fetch user's unified portal pets (personal + clinic-linked; zero 401 calls for guests)
  const portalPetsQuery = useQuery<CommunityPortalPetOption[]>({
    queryKey: ['portal', 'me', 'pets', 'community-tag'],
    enabled: open && !isEditMode && hasBrowserSessionHint(),
    retry: false,
    staleTime: 2 * 60_000,
    queryFn: async () => {
      try {
        const res = await apiRequest<unknown>('/portal/me/pets?page=1&page_size=50');
        return extractList<CommunityPortalPetOption>(res.data);
      } catch {
        return [];
      }
    },
  });

  const identities = identitiesQuery.data?.identities ?? [];
  const portalPets = portalPetsQuery.data ?? [];

  const identityKeyOf = (opt: CommunityComposerIdentityOption) =>
    opt.identity === 'BUSINESS' ? `BUSINESS:${opt.branch_id ?? ''}` : 'PERSONAL';

  const selectedIdentity = useMemo(
    () => identities.find((i) => identityKeyOf(i) === selectedIdentityKey) ?? identities[0] ?? null,
    [identities, selectedIdentityKey],
  );

  // Sync initial form state whenever drawer opens
  useEffect(() => {
    if (!open) return;
    if (editPost) {
      setCategory(editPost.category);
      setContent(editPost.content);
      setCityLabel(editPost.city_label ?? '');
      setIsSensitiveMedical(editPost.is_sensitive_medical);
      setCommentsPolicy(editPost.comments_policy);
      setMedia([]);
      setShowPoll(false);
      setPetTagMode('none');
      return;
    }

    setSelectedIdentityKey('PERSONAL');
    setCategory(repostOf ? repostOf.category : initialCategory);
    setContent('');
    setCityLabel('');
    setIsSensitiveMedical(false);
    setCommentsPolicy('EVERYONE');
    setMedia([]);
    setShowPoll(Boolean(initialPollOpen && !repostOf));
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollDurationDays(3);
    setPetTagMode('none');
    setSelectedPortalPetId('');
    setManualPetName('');
    setManualPetSpecies('Kucing');
    setManualPetBreed('');
    setManualPetAge('');
    setLastSeenArea('');
    setLastSeenDate('');
    setPetTraits('');
    setContactNote('');
    setAdoptionAge('');
    setAdoptionGender('Belum diketahui');
    setAdoptionSterilized(false);
    setAdoptionVaccinated(false);
  }, [open, editPost, repostOf, initialCategory, initialPollOpen]);

  const hasVideo = media.some((m) => m.media_type === 'VIDEO');
  const remainingMediaSlots = Math.max(0, 6 - media.length);

  const insertEmojiAtCursor = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      setContent((prev) => `${prev}${emoji}`.slice(0, 3000));
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const next = `${content.slice(0, start)}${emoji}${content.slice(end)}`.slice(0, 3000);
    setContent(next);
    window.requestAnimationFrame(() => {
      const pos = Math.min(next.length, start + emoji.length);
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  };

  const handleImageFilesChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const slots = 6 - media.length;
    if (slots <= 0) {
      toast.error('Maksimal 6 media (foto/video) per postingan.');
      return;
    }

    const toProcess = files.slice(0, slots);
    if (files.length > slots) {
      toast.info(`Hanya ${slots} foto pertama yang diunggah agar tidak melebihi batas 6 media.`);
    }

    setUploadingImage(true);
    try {
      const uploadedItems: CommunityPostMediaInput[] = [];
      for (const file of toProcess) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          toast.error(`Format "${file.name}" harus JPG, PNG, atau WebP.`);
          continue;
        }
        if (file.size > MAX_COMMUNITY_IMAGE_BYTES) {
          toast.error(`Ukuran foto "${file.name}" melebihi batas 5 MB.`);
          continue;
        }
        const dataUrl = await readFileAsDataUrl(file);
        const res = await apiRequest<CommunityUploadedImageResponse>(
          '/community/media/upload-image',
          {
            method: 'POST',
            body: { data_url: dataUrl, purpose: 'POST' },
          },
        );
        uploadedItems.push({
          media_type: 'IMAGE',
          url: res.data.url,
          mime_type: res.data.mime_type,
          alt_text: file.name.replace(/\.[^.]+$/, '').slice(0, 120),
        });
      }
      if (uploadedItems.length > 0) {
        setMedia((prev) => [...prev, ...uploadedItems].slice(0, 6));
      }
    } catch (err) {
      toast.error(describeApiError(err, 'Gagal mengunggah foto. Silakan coba lagi.'));
    } finally {
      setUploadingImage(false);
    }
  };

  const handleVideoFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (hasVideo) {
      toast.error('Maksimal 1 video pendek per postingan.');
      return;
    }
    if (media.length >= 6) {
      toast.error('Slot media penuh (maksimal 6 media per postingan).');
      return;
    }
    const mime = file.type.split(';')[0]?.trim().toLowerCase() ?? '';
    if (mime !== 'video/mp4' && mime !== 'video/webm') {
      toast.error('Format video pendek harus MP4 atau WebM.');
      return;
    }
    if (file.size > MAX_COMMUNITY_VIDEO_BYTES) {
      toast.error('Ukuran video melebihi batas maksimum 20 MB.');
      return;
    }

    setUploadingVideo(true);
    try {
      const durationSeconds = await probeVideoDurationSeconds(file);
      if (durationSeconds > MAX_COMMUNITY_VIDEO_DURATION_SECONDS) {
        toast.error(
          `Durasi video ${Math.ceil(durationSeconds)} detik melebihi batas 30 detik. Potong video terlebih dahulu.`,
        );
        return;
      }
      const uploaded = await uploadCommunityVideoBinary(file, durationSeconds);
      setMedia((prev) =>
        [
          ...prev,
          {
            media_type: 'VIDEO' as const,
            url: uploaded.url,
            mime_type: uploaded.mime_type,
            duration_seconds:
              uploaded.duration_seconds ?? Number(Math.min(30, durationSeconds).toFixed(2)),
          },
        ].slice(0, 6),
      );
      toast.success('Video pendek berhasil diunggah!');
    } catch (err) {
      toast.error(describeApiError(err, 'Gagal mengunggah video pendek.'));
    } finally {
      setUploadingVideo(false);
    }
  };

  const createMutation = useMutation({
    mutationFn: (payload: CommunityCreatePostPayload) =>
      apiRequest<CommunityPostView>('/community/posts', { method: 'POST', body: payload }),
    onSuccess: (res) => {
      toast.success(
        repostOf ? 'Berhasil membagikan ulang postingan!' : 'Postingan komunitas berhasil diterbitkan!',
      );
      void qc.invalidateQueries({ queryKey: ['public', 'community'] });
      onSuccess?.(res.data);
      onClose();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menerbitkan postingan komunitas.'));
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: CommunityUpdatePostPayload }) =>
      apiRequest<CommunityPostView>(`/community/posts/${id}`, {
        method: 'PATCH',
        body: payload,
      }),
    onSuccess: (res) => {
      toast.success('Perubahan postingan berhasil disimpan.');
      void qc.invalidateQueries({ queryKey: ['public', 'community'] });
      onSuccess?.(res.data);
      onClose();
    },
    onError: (err) => {
      toast.error(describeApiError(err, 'Gagal menyimpan perubahan postingan.'));
    },
  });

  const isBusy =
    createMutation.isPending || updateMutation.isPending || uploadingImage || uploadingVideo;

  const handleSubmit = () => {
    if (isBusy) return;

    if (editPost) {
      updateMutation.mutate({
        id: editPost.id,
        payload: {
          content: content.trim(),
          city_label: cityLabel.trim(),
          is_sensitive_medical: isSensitiveMedical,
          comments_policy: commentsPolicy,
        },
      });
      return;
    }

    const trimmedContent = content.trim();
    const cleanedPollOptions = pollOptions.map((o) => o.trim()).filter(Boolean);
    const hasValidPoll = showPoll && pollQuestion.trim().length >= 4 && cleanedPollOptions.length >= 2;

    if (showPoll && !hasValidPoll) {
      toast.error('Isi pertanyaan polling (minimal 4 karakter) dan minimal 2 pilihan jawaban.');
      return;
    }

    if (!trimmedContent && media.length === 0 && !hasValidPoll && !repostOf) {
      toast.error('Tulis cerita, unggah foto/video, atau tambahkan polling terlebih dahulu.');
      return;
    }

    // Pet tag payload (zero sensitive medical data)
    let petTagPayload: CommunityCreatePostPayload['pet_tag'] = undefined;
    if (petTagMode === 'portal' && selectedPortalPetId) {
      const picked = portalPets.find((p) => p.id === selectedPortalPetId);
      if (picked) {
        petTagPayload = {
          pet_id: picked.primary_clinic_pet_id ?? picked.user_pet_id ?? picked.id,
          name: picked.name,
          species: picked.species_label ?? picked.species_name,
          breed: picked.breed_name || undefined,
          photo_url: picked.photo_url || undefined,
        };
      }
    } else if (petTagMode === 'manual' && manualPetName.trim()) {
      petTagPayload = {
        name: manualPetName.trim(),
        species: manualPetSpecies.trim() || 'Hewan Peliharaan',
        breed: manualPetBreed.trim() || undefined,
        age_label: manualPetAge.trim() || undefined,
      };
    }

    // Structured meta payload
    let structuredMeta: CommunityCreatePostPayload['structured_meta'] = undefined;
    if (category === 'HEWAN_HILANG') {
      const hasAny =
        lastSeenArea.trim() || lastSeenDate.trim() || petTraits.trim() || contactNote.trim();
      if (hasAny) {
        structuredMeta = {
          last_seen_area: lastSeenArea.trim() || undefined,
          last_seen_date: lastSeenDate.trim() || undefined,
          pet_traits: petTraits.trim() || undefined,
          contact_note: contactNote.trim() || undefined,
        };
      }
    } else if (category === 'ADOPSI') {
      structuredMeta = {
        adoption_age: adoptionAge.trim() || undefined,
        adoption_gender: adoptionGender.trim() || undefined,
        adoption_sterilized: adoptionSterilized,
        adoption_vaccinated: adoptionVaccinated,
        contact_note: contactNote.trim() || undefined,
      };
    }

    const payload: CommunityCreatePostPayload = {
      author_identity: selectedIdentity?.identity ?? 'PERSONAL',
      organization_id:
        selectedIdentity?.identity === 'BUSINESS' ? selectedIdentity.organization_id : null,
      branch_id: selectedIdentity?.identity === 'BUSINESS' ? selectedIdentity.branch_id : null,
      category,
      content: trimmedContent,
      city_label: cityLabel.trim() || undefined,
      pet_tag: petTagPayload,
      structured_meta: structuredMeta,
      is_sensitive_medical: isSensitiveMedical,
      comments_policy: commentsPolicy,
      repost_of_post_id: repostOf?.id ?? null,
      media: media.length > 0 ? media : undefined,
      poll: hasValidPoll
        ? {
            question: pollQuestion.trim(),
            options: cleanedPollOptions.slice(0, 4),
            duration_days: pollDurationDays,
          }
        : undefined,
    };

    createMutation.mutate(payload);
  };

  const title = isEditMode
    ? 'Edit Postingan Komunitas'
    : repostOf
      ? 'Kutip & Bagikan Ulang'
      : 'Buat Postingan Baru';
  const description = isEditMode
    ? 'Perbarui caption, kota, sensor medis, atau kebijakan komentar postingan Anda.'
    : repostOf
      ? 'Tambahkan komentar atau catatan Anda sebelum membagikan ulang postingan ini.'
      : 'Bagikan momen lucu anabul, ajukan pertanyaan ke dokter hewan, atau bantu info hewan hilang & adopsi.';

  return (
    <Drawer
      open={open}
      onClose={() => !isBusy && onClose()}
      title={title}
      description={description}
      size="lg"
      footer={
        <>
          <Button variant="secondary" disabled={isBusy} onClick={onClose}>
            Batal
          </Button>
          <Button
            variant="primary"
            loading={createMutation.isPending || updateMutation.isPending}
            disabled={uploadingImage || uploadingVideo}
            loadingText={isEditMode ? 'Menyimpan…' : 'Menerbitkan…'}
            iconLeft={<Send className="h-4 w-4" aria-hidden="true" />}
            onClick={handleSubmit}
          >
            {isEditMode ? 'Simpan Perubahan' : repostOf ? 'Bagikan Ulang' : 'Terbitkan Postingan'}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* Pengalih Identitas Ganda (Personal vs Akun Resmi Bisnis/Cabang) */}
        {!isEditMode && identities.length > 1 && (
          <section className="space-y-2 rounded-2xl border border-forest-200/80 bg-forest-50/45 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-forest-800">
                Terbitkan Sebagai
              </p>
              <span className="text-[11px] text-forest-700">Pengalih identitas 1-klik</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {identities.map((opt) => {
                const key = identityKeyOf(opt);
                const active = selectedIdentity ? identityKeyOf(selectedIdentity) === key : false;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedIdentityKey(key)}
                    className={cn(
                      'flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-all',
                      active
                        ? 'border-forest-700 bg-white shadow-xs ring-2 ring-forest-600/20'
                        : 'border-line bg-white/75 hover:border-forest-300 hover:bg-white',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                        opt.identity === 'BUSINESS'
                          ? 'bg-sky-100 text-sky-800'
                          : 'bg-forest-100 text-forest-800',
                      )}
                    >
                      {opt.identity === 'BUSINESS' ? (
                        <Building2 className="h-4 w-4" aria-hidden="true" />
                      ) : opt.is_verified_vet ? (
                        <Stethoscope className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <User className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <p className="truncate text-xs font-semibold text-ink">{opt.label}</p>
                        {opt.is_verified_business && (
                          <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />
                        )}
                        {opt.is_verified_vet && (
                          <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-forest-700" aria-hidden="true" />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-ink-soft">{opt.subtitle}</p>
                      <p className="truncate text-[11px] text-ink-mute">@{opt.handle}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Pilihan 6 Kategori */}
        {!isEditMode && (
          <section className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
              Kategori Postingan
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {COMMUNITY_CATEGORY_LIST.map((cat) => {
                const active = category === cat.code;
                return (
                  <button
                    key={cat.code}
                    type="button"
                    onClick={() => setCategory(cat.code)}
                    className={cn(
                      'touch-press flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-all',
                      active
                        ? 'border-forest-700 bg-forest-50 text-forest-900 shadow-2xs ring-1 ring-forest-600/25'
                        : 'border-line bg-white text-ink-soft hover:border-line-strong hover:bg-paper/60 hover:text-ink',
                    )}
                  >
                    <span className="text-base leading-none">{cat.emoji}</span>
                    <span className="truncate">{cat.label}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-ink-mute">{COMMUNITY_CATEGORY_MAP[category].description}</p>
          </section>
        )}

        {/* Caption + Autocomplete @mention + Sisip Emoji */}
        <section className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold uppercase tracking-wide text-ink-mute">
              Cerita atau Pertanyaan Anda
            </label>
            <CommunityStickerEmojiPicker
              showStickers={false}
              onSelectEmoji={insertEmojiAtCursor}
              align="end"
              side="bottom"
              trigger={
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper/70 px-2.5 py-1 text-xs font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink"
                >
                  <Smile className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  <span>Sisipkan Emoji</span>
                </button>
              }
            />
          </div>

          <CommunityMentionTextarea
            textareaRef={textareaRef}
            value={content}
            onChange={setContent}
            rows={4}
            maxLength={3000}
            ariaLabel="Isi postingan komunitas"
            placeholder={
              category === 'TANYA_DOKTER'
                ? 'Jelaskan usia, spesies, dan gejala ringan anabul Anda (gunakan #tanyadokter atau @mention)…'
                : category === 'HEWAN_HILANG'
                  ? 'Ceritakan kronologi hilangnya anabul agar warga sekitar bisa segera membantu…'
                  : category === 'ADOPSI'
                    ? 'Ceritakan sifat anabul, riwayat perawatan, dan syarat calon adopter yang ramah…'
                    : 'Ceritakan momen gemas anabul Anda hari ini! Ketik #hashtag atau @mention teman…'
            }
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-mute">
            <span>
              Tips: gunakan <strong className="text-clay-600">#hashtag</strong> agar mudah ditemukan
              dan <strong className="text-forest-700">@username</strong> untuk menyebut pengguna atau
              mitra.
            </span>
            <span className="tabular-nums">{content.length}/3000</span>
          </div>
        </section>

        {/* Preview Kutipan Repost */}
        {repostOf && !isEditMode && (
          <section className="rounded-2xl border border-line bg-paper/55 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-forest-800">
              <Repeat2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mengutip postingan dari {repostOf.author_name}</span>
              <span className="font-normal text-ink-mute">@{repostOf.author_handle}</span>
            </div>
            <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-ink-soft">
              {repostOf.content || 'Postingan media anabul'}
            </p>
          </section>
        )}

        {/* Unggah Media: hingga 6 Foto + 1 Video Pendek <= 30 detik */}
        {!isEditMode && (
          <section className="space-y-3 rounded-2xl border border-line bg-paper/35 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-ink">
                  Foto & Video Pendek
                </p>
                <p className="text-[11px] text-ink-mute">
                  Maks 6 foto (JPG/PNG/WebP ≤ 5 MB) & maks 1 video pendek (MP4/WebM ≤ 30 detik, ≤ 20 MB).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={handleImageFilesChange}
                />
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/mp4,video/webm"
                  className="hidden"
                  onChange={handleVideoFileChange}
                />

                <Button
                  size="sm"
                  variant="secondary"
                  loading={uploadingImage}
                  loadingText="Mengunggah…"
                  disabled={remainingMediaSlots <= 0 || uploadingVideo}
                  iconLeft={<ImagePlus className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />}
                  onClick={() => imageInputRef.current?.click()}
                >
                  Tambah Foto ({media.length}/6)
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  loading={uploadingVideo}
                  loadingText="Memeriksa…"
                  disabled={remainingMediaSlots <= 0 || hasVideo || uploadingImage}
                  iconLeft={<Film className="h-3.5 w-3.5 text-clay-600" aria-hidden="true" />}
                  onClick={() => videoInputRef.current?.click()}
                >
                  Video &lt;30 dtk
                </Button>
              </div>
            </div>

            {media.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {media.map((item, idx) => {
                  const resolvedUrl = resolveApiMediaUrl(item.url);
                  if (!resolvedUrl) return null;
                  return (
                    <div
                      key={`${item.url}-${idx}`}
                      className="group relative overflow-hidden rounded-xl border border-line bg-white shadow-2xs"
                    >
                      {item.media_type === 'VIDEO' ? (
                        <div className="relative aspect-video bg-ink">
                          <video
                            src={resolvedUrl}
                            controls
                            playsInline
                            preload="metadata"
                            className="h-full w-full object-contain"
                          />
                          {item.duration_seconds && (
                            <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-ink/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                              {formatDurationSeconds(item.duration_seconds)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div className="aspect-square overflow-hidden bg-paper-deep">
                          <img
                            src={resolvedUrl}
                            alt={item.alt_text ?? `Foto ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setMedia((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label="Hapus media"
                        className="absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-ink/75 text-white shadow-sm transition-colors hover:bg-danger-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Form Terstruktur Otomatis: HEWAN_HILANG */}
        {!isEditMode && category === 'HEWAN_HILANG' && (
          <section className="space-y-3 rounded-2xl border border-danger-200 bg-danger-50/45 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-danger-600">
              🚨 Detail Terstruktur Hewan Hilang
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Area Terakhir Terlihat
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={lastSeenArea}
                  onChange={(e) => setLastSeenArea(e.target.value)}
                  placeholder="Contoh: Kemang Timur dekat Taman Kota"
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">
                  Tanggal Terakhir Terlihat
                </label>
                <input
                  type="date"
                  value={lastSeenDate}
                  onChange={(e) => setLastSeenDate(e.target.value)}
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink focus:border-forest-600 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Ciri-Ciri Khusus Anabul
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={petTraits}
                  onChange={(e) => setPetTraits(e.target.value)}
                  placeholder="Contoh: Bulu calico putih oranye, kalung biru lonceng, ekor agak bengkok"
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Catatan Kontak Aman
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={contactNote}
                  onChange={(e) => setContactNote(e.target.value)}
                  placeholder="Contoh: Balas komentar ini atau hubungi WA 08xx-xxxx (hindari alamat rumah lengkap)"
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none"
                />
              </div>
            </div>
          </section>
        )}

        {/* Form Terstruktur Otomatis: ADOPSI */}
        {!isEditMode && category === 'ADOPSI' && (
          <section className="space-y-3 rounded-2xl border border-orange-200 bg-clay-50/55 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-clay-600">
              🏡 Informasi Terstruktur Adopsi
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Perkiraan Usia</label>
                <input
                  type="text"
                  maxLength={60}
                  value={adoptionAge}
                  onChange={(e) => setAdoptionAge(e.target.value)}
                  placeholder="Contoh: 5 bulan / 1,5 tahun"
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink">Jenis Kelamin</label>
                <select
                  value={adoptionGender}
                  onChange={(e) => setAdoptionGender(e.target.value)}
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink focus:border-forest-600 focus:outline-none"
                >
                  {COMMUNITY_ADOPTION_GENDER_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-white px-3 py-2.5 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={adoptionSterilized}
                  onChange={(e) => setAdoptionSterilized(e.target.checked)}
                  className="h-4 w-4 accent-forest-700"
                />
                <span>Sudah Steril / Kebiri</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-white px-3 py-2.5 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={adoptionVaccinated}
                  onChange={(e) => setAdoptionVaccinated(e.target.checked)}
                  className="h-4 w-4 accent-forest-700"
                />
                <span>Sudah Vaksin Dasar</span>
              </label>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink">
                  Catatan Kontak Adopter <span className="font-normal text-ink-mute">(opsional)</span>
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={contactNote}
                  onChange={(e) => setContactNote(e.target.value)}
                  placeholder="Contoh: DM atau balas komentar untuk screening calon adopter (hindari alamat rumah lengkap)"
                  className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none"
                />
              </div>
            </div>
          </section>
        )}

        {/* Toggle Polling Interaktif */}
        {!isEditMode && (
          <section className="rounded-2xl border border-line bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-forest-700" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-wide text-ink">
                  Polling Interaktif
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowPoll((v) => !v)}
                className={cn(
                  'rounded-full px-3 py-1 text-xs font-semibold transition-colors',
                  showPoll
                    ? 'bg-danger-50 text-danger-600 hover:bg-danger-100'
                    : 'bg-forest-50 text-forest-800 hover:bg-forest-100',
                )}
              >
                {showPoll ? 'Hapus Polling' : '+ Tambah Polling'}
              </button>
            </div>

            {showPoll && (
              <div className="mt-3.5 space-y-3 border-t border-line pt-3.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-ink">
                    Pertanyaan Polling
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Contoh: Pakan basah favorit kucing kalian apa?"
                    className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-ink">
                    Pilihan Jawaban (2–4 opsi)
                  </label>
                  {pollOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={80}
                        value={opt}
                        onChange={(e) =>
                          setPollOptions((prev) =>
                            prev.map((item, i) => (i === idx ? e.target.value : item)),
                          )
                        }
                        placeholder={`Pilihan ${idx + 1}`}
                        className="flex-1 rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none"
                      />
                      {pollOptions.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Hapus pilihan ${idx + 1}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line text-ink-mute hover:bg-danger-50 hover:text-danger-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  {pollOptions.length < 4 && (
                    <button
                      type="button"
                      onClick={() => setPollOptions((prev) => [...prev, ''])}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-forest-700 hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tambah pilihan</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <label htmlFor="poll-duration" className="text-xs font-medium text-ink">
                    Durasi Polling:
                  </label>
                  <select
                    id="poll-duration"
                    value={pollDurationDays}
                    onChange={(e) => setPollDurationDays(Number(e.target.value))}
                    className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink focus:border-forest-600 focus:outline-none"
                  >
                    {[1, 2, 3, 5, 7].map((d) => (
                      <option key={d} value={d}>
                        {d} hari
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Tag Anabul (Portal Pets atau Manual — Nol Data Medis Sensitif) */}
        {!isEditMode && (
          <section className="space-y-3 rounded-2xl border border-line bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PawPrint className="h-4 w-4 text-clay-600" aria-hidden="true" />
                <span className="text-xs font-semibold uppercase tracking-wide text-ink">
                  Tandai Anabul
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPetTagMode('none')}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                    petTagMode === 'none'
                      ? 'bg-ink text-white'
                      : 'bg-paper text-ink-soft hover:bg-paper-deep',
                  )}
                >
                  Tanpa Tag
                </button>
                {portalPets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPetTagMode('portal');
                      if (!selectedPortalPetId && portalPets[0]) {
                        setSelectedPortalPetId(portalPets[0].id);
                      }
                    }}
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                      petTagMode === 'portal'
                        ? 'bg-forest-700 text-white'
                        : 'bg-paper text-ink-soft hover:bg-paper-deep',
                    )}
                  >
                    Dari Profil Anabul ({portalPets.length})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPetTagMode('manual')}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors',
                    petTagMode === 'manual'
                      ? 'bg-forest-700 text-white'
                      : 'bg-paper text-ink-soft hover:bg-paper-deep',
                  )}
                >
                  Isi Manual
                </button>
              </div>
            </div>

            {petTagMode === 'portal' && portalPets.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {portalPets.map((pet) => {
                    const active = selectedPortalPetId === pet.id;
                    const petSpecies = pet.species_label ?? pet.species_name;
                    const sourceBadge =
                      pet.source === 'PERSONAL_ONLY'
                        ? 'Profil Pribadi'
                        : pet.source === 'UNIFIED'
                          ? 'Terpadu'
                          : null;
                    return (
                      <button
                        key={pet.id}
                        type="button"
                        onClick={() => setSelectedPortalPetId(pet.id)}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all',
                          active
                            ? 'border-forest-700 bg-forest-50 text-forest-900'
                            : 'border-line bg-white text-ink-soft hover:bg-paper',
                        )}
                      >
                        <span>🐾</span>
                        <span>{pet.name}</span>
                        <span className="font-normal text-ink-mute">
                          · {petSpecies}
                          {pet.breed_name ? ` ${pet.breed_name}` : ''}
                          {sourceBadge ? ` · ${sourceBadge}` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="inline-flex items-center gap-1.5 text-[11px] text-forest-700">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hanya nama, spesies, & ras yang tampil publik — data medis tetap privat.</span>
                </p>
              </div>
            )}

            {petTagMode === 'manual' && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  maxLength={80}
                  value={manualPetName}
                  onChange={(e) => setManualPetName(e.target.value)}
                  placeholder="Nama anabul (mis. Milo)"
                  className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none"
                />
                <select
                  value={manualPetSpecies}
                  onChange={(e) => setManualPetSpecies(e.target.value)}
                  className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink focus:border-forest-600 focus:outline-none"
                >
                  {COMMUNITY_SPECIES_OPTIONS.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  maxLength={80}
                  value={manualPetBreed}
                  onChange={(e) => setManualPetBreed(e.target.value)}
                  placeholder="Ras (opsional, mis. Persia / Golden)"
                  className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none"
                />
                <input
                  type="text"
                  maxLength={40}
                  value={manualPetAge}
                  onChange={(e) => setManualPetAge(e.target.value)}
                  placeholder="Usia (opsional, mis. 2 tahun)"
                  className="rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none"
                />
              </div>
            )}
          </section>
        )}

        {/* Lokasi Kota */}
        <section className="space-y-2 rounded-2xl border border-line bg-white p-4">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-forest-700" aria-hidden="true" />
            <label
              htmlFor="composer-city-input"
              className="text-xs font-semibold uppercase tracking-wide text-ink"
            >
              Lokasi Kota <span className="font-normal normal-case text-ink-mute">(opsional)</span>
            </label>
          </div>
          <input
            id="composer-city-input"
            type="text"
            maxLength={100}
            value={cityLabel}
            onChange={(e) => setCityLabel(e.target.value)}
            placeholder="Contoh: Jakarta Selatan, Bandung, Surabaya…"
            className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-mute focus:border-forest-600 focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5">
            {QUICK_CITY_CHIPS.map((city) => (
              <button
                key={city}
                type="button"
                onClick={() => setCityLabel(city)}
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                  cityLabel.toLowerCase() === city.toLowerCase()
                    ? 'bg-forest-700 text-white'
                    : 'bg-paper text-ink-soft hover:bg-paper-deep hover:text-ink',
                )}
              >
                {city}
              </button>
            ))}
          </div>
        </section>

        {/* Pengaturan Privasi & Keamanan Konten */}
        <section className="grid gap-3 sm:grid-cols-2">
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-paper/45 p-3.5 transition-colors hover:bg-paper">
            <input
              type="checkbox"
              checked={isSensitiveMedical}
              onChange={(e) => setIsSensitiveMedical(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-forest-700"
            />
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <EyeOff className="h-3.5 w-3.5 text-clay-600" aria-hidden="true" />
                <span>Sensor / Blur Foto Medis</span>
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-ink-soft">
                Aktifkan bila foto/video menampilkan luka, darah, atau kondisi klinis sensitif.
              </p>
            </div>
          </label>

          <div className="rounded-2xl border border-line bg-paper/45 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <MessageSquareOff className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
              <span>Kebijakan Komentar</span>
            </p>
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                onClick={() => setCommentsPolicy('EVERYONE')}
                className={cn(
                  'flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                  commentsPolicy === 'EVERYONE'
                    ? 'border-forest-700 bg-forest-700 text-white'
                    : 'border-line bg-white text-ink-soft hover:bg-paper-deep',
                )}
              >
                Semua Orang
              </button>
              <button
                type="button"
                onClick={() => setCommentsPolicy('DISABLED')}
                className={cn(
                  'flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                  commentsPolicy === 'DISABLED'
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-white text-ink-soft hover:bg-paper-deep',
                )}
              >
                Nonaktifkan
              </button>
            </div>
          </div>
        </section>

        {(uploadingImage || uploadingVideo) && (
          <div className="flex items-center gap-2 rounded-xl border border-forest-200 bg-forest-50 px-3.5 py-2.5 text-xs font-medium text-forest-800">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>
              {uploadingVideo
                ? 'Sedang memvalidasi durasi & mengunggah video pendek…'
                : 'Sedang mengunggah foto ke server Pawsnora…'}
            </span>
          </div>
        )}
      </div>
    </Drawer>
  );
}
