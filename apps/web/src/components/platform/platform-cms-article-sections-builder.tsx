'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import type { CmsArticleFaqDraft, CmsArticleSectionDraft } from './platform-console.types';
import { moveArrayItem } from './platform-console.utils';

interface PlatformCmsArticleSectionsBuilderProps {
  sections: CmsArticleSectionDraft[];
  faqs: CmsArticleFaqDraft[];
  errors: Record<string, string>;
  onChangeSections: (next: CmsArticleSectionDraft[]) => void;
  onChangeFaqs: (next: CmsArticleFaqDraft[]) => void;
}

export function PlatformCmsArticleSectionsBuilder({
  sections,
  faqs,
  errors,
  onChangeSections,
  onChangeFaqs,
}: PlatformCmsArticleSectionsBuilderProps) {
  function updateSection(idx: number, patch: Partial<CmsArticleSectionDraft>) {
    onChangeSections(sections.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }

  function addSection() {
    onChangeSections([
      ...sections,
      {
        id: `sec-${Date.now()}-${sections.length}`,
        heading: '',
        paragraphs: [''],
        checklist: [],
      },
    ]);
  }

  function removeSection(idx: number) {
    onChangeSections(sections.filter((_, i) => i !== idx));
  }

  function addFaq() {
    onChangeFaqs([
      ...faqs,
      {
        id: `faq-${Date.now()}-${faqs.length}`,
        question: '',
        answer: '',
      },
    ]);
  }

  function updateFaq(idx: number, patch: Partial<CmsArticleFaqDraft>) {
    onChangeFaqs(faqs.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  }

  return (
    <div className="space-y-6">
      {/* Structured Section Card Builder */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-ink">
              Struktur Bagian Artikel ({sections.length}/30)
            </p>
            <p className="text-xs text-ink-mute">
              Susun subjudul, paragraf penjelasan, dan poin checklist secara terstruktur.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={sections.length >= 30}
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={addSection}
          >
            Tambah Bagian
          </Button>
        </div>

        {errors.sections && (
          <p className="text-xs font-medium text-danger-600">{errors.sections}</p>
        )}

        <div className="space-y-3">
          {sections.map((sec, idx) => (
            <div
              key={sec.id}
              className="space-y-3 rounded-xl border border-line bg-paper/40 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-forest-800">
                  Bagian #{idx + 1}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={idx === 0}
                    aria-label={`Pindahkan bagian ${idx + 1} ke atas`}
                    onClick={() => onChangeSections(moveArrayItem(sections, idx, idx - 1))}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={idx === sections.length - 1}
                    aria-label={`Pindahkan bagian ${idx + 1} ke bawah`}
                    onClick={() => onChangeSections(moveArrayItem(sections, idx, idx + 1))}
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={sections.length <= 1}
                    aria-label={`Hapus bagian ${idx + 1}`}
                    onClick={() => removeSection(idx)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                  </Button>
                </div>
              </div>

              <Field
                label="Subjudul Bagian"
                htmlFor={`sec-heading-${sec.id}`}
                required
                error={errors[`sections.${idx}.heading`]}
              >
                <Input
                  id={`sec-heading-${sec.id}`}
                  placeholder="Contoh: Jadwal Vaksinasi Kucing (Kitten hingga Dewasa)"
                  value={sec.heading}
                  onChange={(e) => updateSection(idx, { heading: e.target.value })}
                />
              </Field>

              {/* Paragraf */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-ink-soft">
                    Paragraf ({sec.paragraphs.length})
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    iconLeft={<Plus className="h-3 w-3" />}
                    onClick={() =>
                      updateSection(idx, { paragraphs: [...sec.paragraphs, ''] })
                    }
                  >
                    Paragraf
                  </Button>
                </div>
                {sec.paragraphs.map((p, pIdx) => (
                  <div key={`${sec.id}-p-${pIdx}`} className="flex items-start gap-2">
                    <Textarea
                      rows={2}
                      placeholder={`Isi paragraf ke-${pIdx + 1}…`}
                      value={p}
                      onChange={(e) =>
                        updateSection(idx, {
                          paragraphs: sec.paragraphs.map((val, i) =>
                            i === pIdx ? e.target.value : val,
                          ),
                        })
                      }
                    />
                    {sec.paragraphs.length > 1 && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Hapus paragraf ${pIdx + 1} pada bagian ${idx + 1}`}
                        onClick={() =>
                          updateSection(idx, {
                            paragraphs: sec.paragraphs.filter((_, i) => i !== pIdx),
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                      </Button>
                    )}
                  </div>
                ))}
              </div>

              {/* Checklist / Bullet Points */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-ink-soft">
                    Daftar Poin / Checklist ({sec.checklist.length})
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    iconLeft={<Plus className="h-3 w-3" />}
                    onClick={() =>
                      updateSection(idx, { checklist: [...sec.checklist, ''] })
                    }
                  >
                    Tambah Poin
                  </Button>
                </div>
                {sec.checklist.map((item, cIdx) => (
                  <div key={`${sec.id}-c-${cIdx}`} className="flex items-center gap-2">
                    <Input
                      placeholder={`Poin checklist ke-${cIdx + 1}…`}
                      value={item}
                      onChange={(e) =>
                        updateSection(idx, {
                          checklist: sec.checklist.map((val, i) =>
                            i === cIdx ? e.target.value : val,
                          ),
                        })
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Hapus poin ${cIdx + 1} pada bagian ${idx + 1}`}
                      onClick={() =>
                        updateSection(idx, {
                          checklist: sec.checklist.filter((_, i) => i !== cIdx),
                        })
                      }
                    >
                      <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Structured FAQ Card Builder */}
      <div className="space-y-3 border-t border-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-ink">
              FAQ Artikel ({faqs.length}/20)
            </p>
            <p className="text-xs text-ink-mute">
              Ditampilkan di bawah artikel &amp; otomatis terindeks sebagai FAQ Schema SEO.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={faqs.length >= 20}
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={addFaq}
          >
            Tambah FAQ
          </Button>
        </div>

        {errors.faqs && <p className="text-xs font-medium text-danger-600">{errors.faqs}</p>}

        {faqs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-line-strong bg-paper/30 px-3.5 py-3 text-xs text-ink-mute">
            Belum ada FAQ khusus untuk artikel ini. Klik &ldquo;Tambah FAQ&rdquo; bila ingin
            menambahkan tanya jawab singkat.
          </p>
        ) : (
          <div className="space-y-3">
            {faqs.map((faq, idx) => (
              <div
                key={faq.id}
                className="space-y-2.5 rounded-xl border border-line bg-paper/40 p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-forest-800">
                    FAQ #{idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={idx === 0}
                      aria-label={`Pindahkan FAQ ${idx + 1} ke atas`}
                      onClick={() => onChangeFaqs(moveArrayItem(faqs, idx, idx - 1))}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={idx === faqs.length - 1}
                      aria-label={`Pindahkan FAQ ${idx + 1} ke bawah`}
                      onClick={() => onChangeFaqs(moveArrayItem(faqs, idx, idx + 1))}
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Hapus FAQ ${idx + 1}`}
                      onClick={() => onChangeFaqs(faqs.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-clay-600" />
                    </Button>
                  </div>
                </div>
                <Field
                  label="Pertanyaan"
                  htmlFor={`faq-q-${faq.id}`}
                  required
                  error={errors[`faqs.${idx}.question`]}
                >
                  <Input
                    id={`faq-q-${faq.id}`}
                    placeholder="Contoh: Bolehkah kucing dimandikan setelah vaksin?"
                    value={faq.question}
                    onChange={(e) => updateFaq(idx, { question: e.target.value })}
                  />
                </Field>
                <Field
                  label="Jawaban"
                  htmlFor={`faq-a-${faq.id}`}
                  required
                  error={errors[`faqs.${idx}.answer`]}
                >
                  <Textarea
                    id={`faq-a-${faq.id}`}
                    rows={2}
                    placeholder="Tulis jawaban ringkas & akurat…"
                    value={faq.answer}
                    onChange={(e) => updateFaq(idx, { answer: e.target.value })}
                  />
                </Field>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
