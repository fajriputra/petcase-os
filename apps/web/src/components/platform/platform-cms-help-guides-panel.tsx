'use client';

import { Plus, Save } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import type {
  PlatformCmsSettingsSectionProps,
  PlatformHelpGuidesContent,
} from './platform-console.types';

export function PlatformCmsHelpGuidesPanel({
  settings,
  saving,
  onSaveSetting,
}: PlatformCmsSettingsSectionProps) {
  const [help, setHelp] = useState<PlatformHelpGuidesContent>(settings.help_guides);

  return (
    <Panel title="Panduan Pusat Bantuan (/help)">
      <div className="space-y-4">
        <Field label="Judul Utama Pusat Bantuan" htmlFor="hlp-head">
          <Input
            id="hlp-head"
            value={help.headline}
            onChange={(e) => setHelp({ ...help, headline: e.target.value })}
          />
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-ink">Panduan Pemilik Bisnis</p>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setHelp({
                    ...help,
                    business_guides: [...help.business_guides, { title: '', detail: '' }],
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
            {help.business_guides.map((g, idx) => (
              <div key={idx} className="space-y-1.5 rounded-lg border border-line p-2.5">
                <Input
                  placeholder="Judul panduan…"
                  value={g.title}
                  onChange={(e) =>
                    setHelp({
                      ...help,
                      business_guides: help.business_guides.map((row, i) =>
                        i === idx ? { ...row, title: e.target.value } : row,
                      ),
                    })
                  }
                />
                <Textarea
                  rows={2}
                  placeholder="Langkah singkat…"
                  value={g.detail}
                  onChange={(e) =>
                    setHelp({
                      ...help,
                      business_guides: help.business_guides.map((row, i) =>
                        i === idx ? { ...row, detail: e.target.value } : row,
                      ),
                    })
                  }
                />
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-ink">Panduan Pemilik Hewan</p>
              <Button
                size="sm"
                variant="ghost"
                onClick={() =>
                  setHelp({
                    ...help,
                    pawrent_guides: [...help.pawrent_guides, { title: '', detail: '' }],
                  })
                }
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </div>
            {help.pawrent_guides.map((g, idx) => (
              <div key={idx} className="space-y-1.5 rounded-lg border border-line p-2.5">
                <Input
                  placeholder="Judul panduan…"
                  value={g.title}
                  onChange={(e) =>
                    setHelp({
                      ...help,
                      pawrent_guides: help.pawrent_guides.map((row, i) =>
                        i === idx ? { ...row, title: e.target.value } : row,
                      ),
                    })
                  }
                />
                <Textarea
                  rows={2}
                  placeholder="Langkah singkat…"
                  value={g.detail}
                  onChange={(e) =>
                    setHelp({
                      ...help,
                      pawrent_guides: help.pawrent_guides.map((row, i) =>
                        i === idx ? { ...row, detail: e.target.value } : row,
                      ),
                    })
                  }
                />
              </div>
            ))}
          </div>
        </div>
        <div className="flex justify-end">
          <Button
            size="sm"
            iconLeft={<Save className="h-3.5 w-3.5" />}
            loading={saving}
            onClick={() => onSaveSetting('help_guides', help)}
          >
            Simpan Pusat Bantuan
          </Button>
        </div>
      </div>
    </Panel>
  );
}
