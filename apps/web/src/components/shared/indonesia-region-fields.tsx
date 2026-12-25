'use client';

import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Combobox } from '@/components/ui/combobox';
import { Field, Input } from '@/components/ui/field';
import type { SelectOption } from '@/components/ui/select.types';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { apiRequest } from '@/lib/api-client';
import type {
  IndonesiaAreaSearchItem,
  IndonesiaRegionFieldsProps,
} from './indonesia-region-fields.types';

/**
 * Pemilih wilayah Indonesia berjenjang (Provinsi → Kota/Kabupaten → Kecamatan → Kelurahan + Kode Pos)
 * dengan pencarian cepat terintegrasi Biteship Maps Area API (/v1/maps/areas) untuk akurasi SEO & ongkir kurir.
 */
export function IndonesiaRegionFields({
  value,
  onChange,
  disabled = false,
  showAreaQuickSearch = true,
  idPrefix = 'reg',
}: IndonesiaRegionFieldsProps) {
  const [areaQuery, setAreaQuery] = useState('');
  const debouncedAreaQuery = useDebouncedValue(areaQuery, 300);
  const debouncedDistrict = useDebouncedValue(value.district, 300);

  const areaSearchQuery = useQuery({
    queryKey: ['public', 'regions', 'indonesia', 'areas', debouncedAreaQuery],
    enabled: showAreaQuickSearch && debouncedAreaQuery.trim().length >= 2,
    staleTime: 10 * 60_000,
    queryFn: async () =>
      (
        await apiRequest<{ source: 'BITESHIP' | 'MASTER_ID'; items: IndonesiaAreaSearchItem[] }>(
          `/public/regions/indonesia?level=areas&q=${encodeURIComponent(debouncedAreaQuery.trim())}`,
        )
      ).data,
  });

  const provincesQuery = useQuery({
    queryKey: ['public', 'regions', 'indonesia', 'provinces'],
    staleTime: 30 * 60_000,
    queryFn: async () =>
      (await apiRequest<{ items: string[] }>('/public/regions/indonesia?level=provinces')).data
        .items,
  });

  const citiesQuery = useQuery({
    queryKey: ['public', 'regions', 'indonesia', 'cities', value.province],
    staleTime: 30 * 60_000,
    queryFn: async () => {
      const qs = value.province
        ? `?level=cities&province=${encodeURIComponent(value.province)}`
        : '?level=cities';
      return (await apiRequest<{ items: string[] }>(`/public/regions/indonesia${qs}`)).data.items;
    },
  });

  const districtsQuery = useQuery({
    queryKey: ['public', 'regions', 'indonesia', 'districts', value.city],
    enabled: Boolean(value.city),
    staleTime: 15 * 60_000,
    queryFn: async () =>
      (
        await apiRequest<{ items: string[] }>(
          `/public/regions/indonesia?level=districts&city=${encodeURIComponent(value.city)}`,
        )
      ).data.items,
  });

  const subdistrictsQuery = useQuery({
    queryKey: ['public', 'regions', 'indonesia', 'subdistricts', value.city, debouncedDistrict],
    enabled: Boolean(value.city && debouncedDistrict.trim()),
    staleTime: 15 * 60_000,
    queryFn: async () =>
      (
        await apiRequest<{ items: Array<{ name: string; postal_code: string }> }>(
          `/public/regions/indonesia?level=subdistricts&city=${encodeURIComponent(value.city)}&district=${encodeURIComponent(debouncedDistrict.trim())}`,
        )
      ).data.items,
  });

  const areaOptions = useMemo<SelectOption[]>(() => {
    return (areaSearchQuery.data?.items ?? []).map((item, idx) => ({
      value: `${idx}::${item.area_id ?? ''}`,
      label: item.label,
    }));
  }, [areaSearchQuery.data]);

  const provinceOptions = useMemo<SelectOption[]>(() => {
    const set = new Set<string>(provincesQuery.data ?? []);
    if (value.province) set.add(value.province);
    return Array.from(set).map((p) => ({ value: p, label: p }));
  }, [provincesQuery.data, value.province]);

  const cityOptions = useMemo<SelectOption[]>(() => {
    const set = new Set<string>(citiesQuery.data ?? []);
    if (value.city) set.add(value.city);
    return Array.from(set).map((c) => ({ value: c, label: c }));
  }, [citiesQuery.data, value.city]);

  const districtOptions = useMemo<SelectOption[]>(() => {
    const set = new Set<string>(districtsQuery.data ?? []);
    if (value.district) set.add(value.district);
    return Array.from(set).map((d) => ({ value: d, label: d }));
  }, [districtsQuery.data, value.district]);

  const subdistrictOptions = useMemo<SelectOption[]>(() => {
    const items = subdistrictsQuery.data ?? [];
    const out: SelectOption[] = items.map((s) => ({
      value: s.name,
      label: s.postal_code ? `${s.name} (${s.postal_code})` : s.name,
    }));
    if (value.subdistrict && !items.some((s) => s.name === value.subdistrict)) {
      out.unshift({ value: value.subdistrict, label: value.subdistrict });
    }
    return out;
  }, [subdistrictsQuery.data, value.subdistrict]);

  function handleQuickAreaPick(rawKey: string) {
    const idx = Number(rawKey.split('::')[0]);
    const matched = areaSearchQuery.data?.items?.[idx];
    if (!matched) return;
    onChange({
      province: matched.province || value.province,
      city: matched.city || value.city,
      district: matched.district || value.district,
      subdistrict: matched.subdistrict ?? value.subdistrict,
      postalCode: matched.postal_code ?? value.postalCode,
      biteshipAreaId: matched.area_id ?? value.biteshipAreaId,
    });
  }

  return (
    <div className="space-y-3">
      {showAreaQuickSearch && (
        <Field
          label="Cari cepat kecamatan / kelurahan / kode pos (otomatis cocok dengan Biteship)"
          htmlFor={`${idPrefix}-quick-area`}
        >
          <Combobox
            id={`${idPrefix}-quick-area`}
            disabled={disabled}
            value=""
            placeholder="Ketik min. 2 huruf, mis. Kemang / 12730 / Pondok Aren / Dago…"
            searchPlaceholder="Cari kecamatan, kota, atau kode pos…"
            options={areaOptions}
            loading={areaSearchQuery.isFetching}
            onSearchChange={setAreaQuery}
            onValueChange={handleQuickAreaPick}
          />
          {value.biteshipAreaId && (
            <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-forest-700">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              <span>Area Biteship terhubung (Kode Pos {value.postalCode || '-'})</span>
            </p>
          )}
        </Field>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Provinsi" htmlFor={`${idPrefix}-prov`}>
          <Combobox
            id={`${idPrefix}-prov`}
            disabled={disabled}
            value={value.province}
            placeholder="Pilih provinsi…"
            options={provinceOptions}
            onValueChange={(nextProv) =>
              onChange({
                province: nextProv,
                city: nextProv === value.province ? value.city : '',
                district: nextProv === value.province ? value.district : '',
                subdistrict: nextProv === value.province ? value.subdistrict : '',
                postalCode: nextProv === value.province ? value.postalCode : '',
                biteshipAreaId: '',
              })
            }
          />
        </Field>

        <Field label="Kota / Kabupaten" htmlFor={`${idPrefix}-city`}>
          <Combobox
            id={`${idPrefix}-city`}
            disabled={disabled}
            value={value.city}
            placeholder="Pilih kota / kabupaten…"
            options={cityOptions}
            onValueChange={(nextCity) =>
              onChange({
                ...value,
                city: nextCity,
                district: nextCity === value.city ? value.district : '',
                subdistrict: nextCity === value.city ? value.subdistrict : '',
                biteshipAreaId: nextCity === value.city ? value.biteshipAreaId : '',
              })
            }
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Kecamatan" htmlFor={`${idPrefix}-dist`}>
          {districtOptions.length > 0 ? (
            <Combobox
              id={`${idPrefix}-dist`}
              disabled={disabled}
              value={value.district}
              placeholder="Pilih kecamatan…"
              options={districtOptions}
              onValueChange={(nextDist) =>
                onChange({
                  ...value,
                  district: nextDist,
                  subdistrict: nextDist === value.district ? value.subdistrict : '',
                })
              }
            />
          ) : (
            <Input
              id={`${idPrefix}-dist`}
              disabled={disabled}
              placeholder="Nama kecamatan"
              value={value.district}
              onChange={(e) => onChange({ ...value, district: e.target.value })}
            />
          )}
        </Field>

        <Field label="Kelurahan / Desa" htmlFor={`${idPrefix}-subdist`}>
          {subdistrictOptions.length > 0 ? (
            <Combobox
              id={`${idPrefix}-subdist`}
              disabled={disabled}
              value={value.subdistrict}
              placeholder="Pilih kelurahan…"
              options={subdistrictOptions}
              onValueChange={(nextSub) => {
                const matched = (subdistrictsQuery.data ?? []).find((s) => s.name === nextSub);
                onChange({
                  ...value,
                  subdistrict: nextSub,
                  postalCode: matched?.postal_code || value.postalCode,
                });
              }}
            />
          ) : (
            <Input
              id={`${idPrefix}-subdist`}
              disabled={disabled}
              placeholder="Nama kelurahan"
              value={value.subdistrict}
              onChange={(e) => onChange({ ...value, subdistrict: e.target.value })}
            />
          )}
        </Field>

        <Field label="Kode Pos" htmlFor={`${idPrefix}-postal`}>
          <Input
            id={`${idPrefix}-postal`}
            disabled={disabled}
            placeholder="Contoh: 12730"
            value={value.postalCode}
            onChange={(e) => onChange({ ...value, postalCode: e.target.value })}
          />
        </Field>
      </div>
    </div>
  );
}
