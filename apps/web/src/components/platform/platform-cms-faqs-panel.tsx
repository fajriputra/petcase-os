'use client';

import { Plus, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import type {
  PlatformCmsSettingsSectionProps,
  PlatformHomeFaqEntry,
} from './platform-console.types';

export function PlatformCmsFaqsPanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const [faqs, setFaqs] = useState<PlatformHomeFaqEntry[]>(settings.home_faqs);

  return (
    <Panel
      title="FAQ Beranda (/#faq)"
      actions={
        <Button
          size="sm"
          variant="secondary"
          iconLeft={<Plus className="h-3.5 w-3.5" />}
          onClick={() =>
            setFaqs((prev) => [...prev, { id: `faq-${Date.now()}`, question: '', answer: '' }])
          }
        >
          Tambah Pertanyaan
        </Button>
      }
    >
      <div className="space-y-3">
        {faqs.map((item, idx) => (
          <div key={item.id} className="space-y-2 rounded-xl border border-line bg-paper/35 p-3">
            <div className="flex items-center gap-2">
              <Input
                placeholder="Pertanyaan FAQ…"
                value={item.question}
                onChange={(e) =>
                  setFaqs((prev) =>
                    prev.map((row, i) => (i === idx ? { ...row, question: e.target.value } : row)),
                  )
                }
              />
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setFaqs((prev) => prev.filter((_, i) => i !== idx))}
              >
                <Trash2 className="h-3.5 w-3.5 text-clay-600" />
              </Button>
            </div>
            <Textarea
              rows={2}
              placeholder="Jawaban singkat & jelas…"
              value={item.answer}
              onChange={(e) =>
                setFaqs((prev) =>
                  prev.map((row, i) => (i === idx ? { ...row, answer: e.target.value } : row)),
                )
              }
            />
          </div>
        ))}
        <div className="flex justify-end">
          <Button
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saving}
            onClick={() =>
              onSaveSetting(
                'home_faqs',
                faqs.filter((f) => f.question.trim() && f.answer.trim()),
              )
            }
          >
            Simpan Daftar FAQ
          </Button>
        </div>
      </div>
    </Panel>
  );
}
