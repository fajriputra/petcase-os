'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Pill, Plus } from 'lucide-react';
import { useState } from 'react';
import type { ProductItem } from '@/components/inventory/inventory.types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { CheckboxField, Field, Input, Select } from '@/components/ui/field';
import { Panel } from '@/components/ui/panel';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { toast } from '@/stores/toast.store';

interface DrugProfileItem {
  id: string;
  product_id: string;
  product_name: string;
  generic_name: string;
  dosage_form: string;
  strength_description: string | null;
  is_prescription_required: boolean;
  is_controlled_substance: boolean;
}

interface DrugInteractionItem {
  id: string;
  drug_a_generic_name: string;
  drug_b_generic_name: string;
  severity: string;
  clinical_guidance: string;
  requires_override: boolean;
}

const SEVERITY_OPTIONS = [
  { value: 'LOW', label: 'Ringan (Low)' },
  { value: 'MODERATE', label: 'Sedang (Moderate)' },
  { value: 'HIGH', label: 'Tinggi (High)' },
  { value: 'CRITICAL', label: 'Kritis / Kontraindikasi' },
] as const;

export function PharmacyDrugCatalogTab({ orgId }: { orgId: string }) {
  const qc = useQueryClient();
  const [productId, setProductId] = useState('');
  const [genericName, setGenericName] = useState('');
  const [dosageForm, setDosageForm] = useState('Tablet');
  const [strength, setStrength] = useState('');
  const [isControlled, setIsControlled] = useState(false);

  const [drugAId, setDrugAId] = useState('');
  const [drugBId, setDrugBId] = useState('');
  const [severity, setSeverity] = useState('HIGH');
  const [guidance, setGuidance] = useState('');

  const profilesQuery = useQuery({
    queryKey: ['pharmacy', orgId, 'drug-profiles'],
    queryFn: async () =>
      (
        await apiRequest<{ items: DrugProfileItem[] }>('/pharmacy/drug-profiles', {
          organizationId: orgId,
        })
      ).data.items,
  });

  const interactionsQuery = useQuery({
    queryKey: ['pharmacy', orgId, 'drug-interactions'],
    queryFn: async () =>
      (
        await apiRequest<{ items: DrugInteractionItem[] }>('/pharmacy/drug-interactions', {
          organizationId: orgId,
        })
      ).data.items,
  });

  const productsQuery = useQuery({
    queryKey: ['products', orgId],
    queryFn: async () =>
      (await apiRequest<{ items: ProductItem[] }>('/products', { organizationId: orgId })).data
        .items,
  });

  const createProfileMut = useMutation({
    mutationFn: () =>
      apiRequest('/pharmacy/drug-profiles', {
        method: 'POST',
        organizationId: orgId,
        body: {
          product_id: productId,
          generic_name: genericName.trim(),
          dosage_form: dosageForm.trim(),
          strength_description: strength.trim() || undefined,
          is_prescription_required: true,
          is_controlled_substance: isControlled,
        },
      }),
    onSuccess: () => {
      toast.success('Profil obat berhasil disimpan.');
      setProductId('');
      setGenericName('');
      setStrength('');
      setIsControlled(false);
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, 'drug-profiles'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyimpan profil obat.')),
  });

  const createInteractionMut = useMutation({
    mutationFn: () =>
      apiRequest('/pharmacy/drug-interactions', {
        method: 'POST',
        organizationId: orgId,
        body: {
          drug_profile_a_id: drugAId,
          drug_profile_b_id: drugBId,
          severity,
          clinical_guidance: guidance.trim(),
          requires_override: severity === 'HIGH' || severity === 'CRITICAL',
        },
      }),
    onSuccess: () => {
      toast.success('Aturan interaksi obat berhasil ditambahkan.');
      setDrugAId('');
      setDrugBId('');
      setGuidance('');
      void qc.invalidateQueries({ queryKey: ['pharmacy', orgId, 'drug-interactions'] });
    },
    onError: (e) => toast.error(describeApiError(e, 'Gagal menyimpan aturan interaksi.')),
  });

  const profileOptions = (profilesQuery.data ?? []).map((p) => ({
    value: p.id,
    label: `${p.generic_name} (${p.product_name})`,
  }));

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Panel
        title="Profil Obat & Penanda Narkotika"
        description="Tautkan produk inventaris ke nama generik, bentuk sediaan, dan status obat terkontrol."
      >
        <div className="mb-4 space-y-3 rounded-xl border border-line bg-paper/45 p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Produk Inventaris" htmlFor="dp-prod" required>
              <Select
                id="dp-prod"
                value={productId}
                options={(productsQuery.data ?? []).map((p) => ({ value: p.id, label: p.name }))}
                placeholder="Pilih produk obat…"
                onChange={(e) => setProductId(e.target.value)}
              />
            </Field>
            <Field label="Nama Generik" htmlFor="dp-gen" required>
              <Input
                id="dp-gen"
                value={genericName}
                placeholder="Amoxicillin / Meloxicam"
                onChange={(e) => setGenericName(e.target.value)}
              />
            </Field>
            <Field label="Bentuk Sediaan" htmlFor="dp-form" required>
              <Input
                id="dp-form"
                value={dosageForm}
                placeholder="Tablet / Injeksi / Sirup"
                onChange={(e) => setDosageForm(e.target.value)}
              />
            </Field>
            <Field label="Kekuatan Dosis" htmlFor="dp-str">
              <Input
                id="dp-str"
                value={strength}
                placeholder="50 mg / 10 mg/mL"
                onChange={(e) => setStrength(e.target.value)}
              />
            </Field>
          </div>
          <CheckboxField
            name="dp-ctrl"
            label="Obat Terkontrol / Psikotropika (wajib tercatat di buku besar obat terkontrol)"
            checked={isControlled}
            onChange={(e) => setIsControlled(e.target.checked)}
          />
          <Button
            size="sm"
            type="button"
            loading={createProfileMut.isPending}
            disabled={!productId || !genericName.trim() || !dosageForm.trim()}
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={() => createProfileMut.mutate()}
          >
            Simpan Profil Obat
          </Button>
        </div>

        {(profilesQuery.data ?? []).length === 0 ? (
          <EmptyState
            compact
            icon={<Pill className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada profil obat"
            description="Daftarkan profil obat generik untuk mengaktifkan pemeriksaan interaksi resep."
          />
        ) : (
          <ul className="divide-y divide-line text-sm">
            {(profilesQuery.data ?? []).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                <div>
                  <p className="font-semibold text-ink">
                    {p.generic_name}{' '}
                    <span className="font-normal text-ink-soft">({p.dosage_form})</span>
                  </p>
                  <p className="text-xs text-ink-mute">
                    {p.product_name}
                    {p.strength_description ? ` · ${p.strength_description}` : ''}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {p.is_controlled_substance && <Badge tone="clay">Terkontrol</Badge>}
                  <Badge tone="forest">Resep</Badge>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Aturan Interaksi Antar-Obat"
        description="Sistem memberi peringatan klinis otomatis saat dua obat berisiko diresepkan bersamaan."
      >
        <div className="mb-4 space-y-3 rounded-xl border border-line bg-paper/45 p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Obat A" htmlFor="di-a" required>
              <Select
                id="di-a"
                value={drugAId}
                options={profileOptions}
                placeholder="Pilih obat pertama…"
                onChange={(e) => setDrugAId(e.target.value)}
              />
            </Field>
            <Field label="Obat B" htmlFor="di-b" required>
              <Select
                id="di-b"
                value={drugBId}
                options={profileOptions}
                placeholder="Pilih obat kedua…"
                onChange={(e) => setDrugBId(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Tingkat Keparahan" htmlFor="di-sev">
            <Select
              id="di-sev"
              value={severity}
              options={SEVERITY_OPTIONS}
              placeholder="Pilih tingkat…"
              onChange={(e) => setSeverity(e.target.value)}
            />
          </Field>
          <Field label="Panduan Klinis" htmlFor="di-guide" required>
            <Input
              id="di-guide"
              value={guidance}
              placeholder="Risiko tukak lambung jika NSAID diberikan bersama kortikosteroid"
              onChange={(e) => setGuidance(e.target.value)}
            />
          </Field>
          <Button
            size="sm"
            type="button"
            loading={createInteractionMut.isPending}
            disabled={!drugAId || !drugBId || drugAId === drugBId || !guidance.trim()}
            iconLeft={<Plus className="h-3.5 w-3.5" />}
            onClick={() => createInteractionMut.mutate()}
          >
            Tambah Aturan Interaksi
          </Button>
        </div>

        {(interactionsQuery.data ?? []).length === 0 ? (
          <EmptyState
            compact
            icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
            title="Belum ada aturan interaksi obat"
            description="Tambahkan pasangan obat yang tidak boleh diberikan bersamaan."
          />
        ) : (
          <div className="space-y-2.5">
            {(interactionsQuery.data ?? []).map((rule) => (
              <div key={rule.id} className="rounded-xl border border-line bg-white p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-ink">
                    {rule.drug_a_generic_name} × {rule.drug_b_generic_name}
                  </p>
                  <Badge
                    tone={
                      rule.severity === 'CRITICAL' || rule.severity === 'HIGH' ? 'clay' : 'ochre'
                    }
                  >
                    {rule.severity}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-ink-soft">{rule.clinical_guidance}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
}
