'use client';

import { MapPin } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Combobox } from '@/components/ui/combobox';
import { Field } from '@/components/ui/field';
import type { SelectOption } from '@/components/ui/select.types';
import { INDONESIA_REGION_PAGE_SIZE } from './indonesia-region-fields.constants';
import type {
  IndonesiaAreaSearchItem,
  IndonesiaPostalCodeItem,
  IndonesiaRegionFieldsProps,
  IndonesiaSubdistrictItem,
} from './indonesia-region-fields.types';
import { useIndonesiaRegionInfinite } from './use-indonesia-region-infinite';

/**
 * Pemilih wilayah Indonesia berjenjang penuh (38 Provinsi → 514 Kota/Kabupaten → 7.285 Kecamatan
 * → 83.762 Kelurahan/Desa → 10.632 Kode Pos) dengan server-side pagination, infinite scroll
 * lazy-load di seluruh 6 field, dan reset otomatis ke halaman 1 saat mencari.
 */
export function IndonesiaRegionFields({
  value,
  onChange,
  disabled = false,
  showAreaQuickSearch = true,
  idPrefix = 'reg',
}: IndonesiaRegionFieldsProps) {
  const [areasOpen, setAreasOpen] = useState(false);
  const [provincesOpen, setProvincesOpen] = useState(false);
  const [citiesOpen, setCitiesOpen] = useState(false);
  const [districtsOpen, setDistrictsOpen] = useState(false);
  const [subdistrictsOpen, setSubdistrictsOpen] = useState(false);
  const [postalOpen, setPostalOpen] = useState(false);

  const areasFeed = useIndonesiaRegionInfinite<IndonesiaAreaSearchItem>({
    level: 'areas',
    enabled: showAreaQuickSearch && areasOpen,
  });

  const provincesFeed = useIndonesiaRegionInfinite<string>({
    level: 'provinces',
    enabled: provincesOpen,
  });

  const citiesFeed = useIndonesiaRegionInfinite<string>({
    level: 'cities',
    province: value.province,
    enabled: citiesOpen && Boolean(value.province),
  });

  const districtsFeed = useIndonesiaRegionInfinite<string>({
    level: 'districts',
    province: value.province,
    city: value.city,
    enabled: districtsOpen && Boolean(value.city),
  });

  const subdistrictsFeed = useIndonesiaRegionInfinite<IndonesiaSubdistrictItem>({
    level: 'subdistricts',
    province: value.province,
    city: value.city,
    district: value.district,
    enabled: subdistrictsOpen && Boolean(value.city && value.district),
  });

  const postalCodesFeed = useIndonesiaRegionInfinite<IndonesiaPostalCodeItem>({
    level: 'postal_codes',
    province: value.province || undefined,
    city: value.city || undefined,
    district: value.district || undefined,
    subdistrict: value.subdistrict || undefined,
    enabled: postalOpen,
  });

  const { areaOptions, areaByKey } = useMemo(() => {
    const map = new Map<string, IndonesiaAreaSearchItem>();
    const opts: SelectOption[] = [];
    for (const item of areasFeed.items) {
      const key = [
        item.province,
        item.city,
        item.district,
        item.subdistrict ?? '',
        item.postal_code ?? '',
        item.area_id ?? '',
      ].join('|');
      if (map.has(key)) continue;
      map.set(key, item);
      opts.push({ value: key, label: item.label });
    }
    return { areaOptions: opts, areaByKey: map };
  }, [areasFeed.items]);

  const provinceOptions = useMemo<SelectOption[]>(() => {
    const seen = new Set<string>();
    const out: SelectOption[] = [];
    if (!provincesFeed.search && value.province) {
      seen.add(value.province);
      out.push({ value: value.province, label: value.province });
    }
    for (const name of provincesFeed.items) {
      if (seen.has(name)) continue;
      seen.add(name);
      out.push({ value: name, label: name });
    }
    return out;
  }, [provincesFeed.items, provincesFeed.search, value.province]);

  const cityOptions = useMemo<SelectOption[]>(() => {
    const seen = new Set<string>();
    const out: SelectOption[] = [];
    if (!citiesFeed.search && value.city) {
      seen.add(value.city);
      out.push({ value: value.city, label: value.city });
    }
    for (const name of citiesFeed.items) {
      if (seen.has(name)) continue;
      seen.add(name);
      out.push({ value: name, label: name });
    }
    return out;
  }, [citiesFeed.items, citiesFeed.search, value.city]);

  const districtOptions = useMemo<SelectOption[]>(() => {
    const seen = new Set<string>();
    const out: SelectOption[] = [];
    if (!districtsFeed.search && value.district) {
      seen.add(value.district);
      out.push({ value: value.district, label: value.district });
    }
    for (const name of districtsFeed.items) {
      if (seen.has(name)) continue;
      seen.add(name);
      out.push({ value: name, label: name });
    }
    return out;
  }, [districtsFeed.items, districtsFeed.search, value.district]);

  const subdistrictOptions = useMemo<SelectOption[]>(() => {
    const seen = new Set<string>();
    const out: SelectOption[] = [];
    for (const item of subdistrictsFeed.items) {
      if (seen.has(item.name)) continue;
      seen.add(item.name);
      out.push({
        value: item.name,
        label: item.postal_code ? `${item.name} (${item.postal_code})` : item.name,
      });
    }
    if (!subdistrictsFeed.search && value.subdistrict && !seen.has(value.subdistrict)) {
      out.unshift({
        value: value.subdistrict,
        label: value.postalCode ? `${value.subdistrict} (${value.postalCode})` : value.subdistrict,
      });
    }
    return out;
  }, [subdistrictsFeed.items, subdistrictsFeed.search, value.subdistrict, value.postalCode]);

  const { postalCodeOptions, postalByCode } = useMemo(() => {
    const map = new Map<string, IndonesiaPostalCodeItem>();
    const out: SelectOption[] = [];
    for (const item of postalCodesFeed.items) {
      if (map.has(item.postal_code)) continue;
      map.set(item.postal_code, item);
      out.push({ value: item.postal_code, label: item.label });
    }
    if (!postalCodesFeed.search && value.postalCode && !map.has(value.postalCode)) {
      out.unshift({ value: value.postalCode, label: value.postalCode });
    }
    if (
      postalCodesFeed.search &&
      /^\d{5}$/.test(postalCodesFeed.search) &&
      !map.has(postalCodesFeed.search)
    ) {
      out.push({
        value: postalCodesFeed.search,
        label: `${postalCodesFeed.search} (Gunakan kode pos ini)`,
      });
    }
    return { postalCodeOptions: out, postalByCode: map };
  }, [postalCodesFeed.items, postalCodesFeed.search, value.postalCode]);

  function handleQuickAreaPick(key: string) {
    const matched = areaByKey.get(key);
    if (!matched) return;
    onChange({
      province: matched.province || value.province,
      city: matched.city || value.city,
      district: matched.district || value.district,
      subdistrict: matched.subdistrict ?? '',
      postalCode: matched.postal_code ?? '',
      biteshipAreaId: matched.area_id ?? '',
    });
  }

  function handlePostalCodePick(nextPostal: string) {
    const matched = postalByCode.get(nextPostal);
    const hasHierarchy = Boolean(value.province || value.city || value.district);
    if (!hasHierarchy && matched) {
      onChange({
        province: matched.province,
        city: matched.city,
        district: matched.district,
        subdistrict: matched.subdistrict,
        postalCode: nextPostal,
        biteshipAreaId: '',
      });
      return;
    }
    onChange({
      ...value,
      postalCode: nextPostal,
      biteshipAreaId: nextPostal === value.postalCode ? value.biteshipAreaId : '',
    });
  }

  return (
    <div className="space-y-3">
      {showAreaQuickSearch && (
        <Field
          label="Cari cepat kelurahan / kecamatan / kode pos seluruh Indonesia"
          htmlFor={`${idPrefix}-quick-area`}
        >
          <Combobox
            id={`${idPrefix}-quick-area`}
            disabled={disabled}
            value=""
            pageSize={INDONESIA_REGION_PAGE_SIZE}
            placeholder="Pilih atau ketik kelurahan, kecamatan, kota, atau kode pos…"
            searchPlaceholder="Cari kelurahan, kecamatan, kota, atau kode pos…"
            emptyText="Wilayah tidak ditemukan."
            options={areaOptions}
            loading={areasFeed.loading}
            hasMore={areasFeed.hasMore}
            onOpenChange={setAreasOpen}
            onSearchChange={areasFeed.handleSearchChange}
            onLoadMore={areasFeed.loadMore}
            onValueChange={handleQuickAreaPick}
          />
          {value.biteshipAreaId && (
            <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-forest-700">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              <span>Area pengiriman terverifikasi (Kode Pos {value.postalCode || '-'})</span>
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
            pageSize={INDONESIA_REGION_PAGE_SIZE}
            placeholder="Pilih provinsi…"
            searchPlaceholder="Cari dari 38 provinsi…"
            emptyText="Provinsi tidak ditemukan."
            options={provinceOptions}
            loading={provincesFeed.loading}
            hasMore={provincesFeed.hasMore}
            onOpenChange={setProvincesOpen}
            onSearchChange={provincesFeed.handleSearchChange}
            onLoadMore={provincesFeed.loadMore}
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
            disabled={disabled || (!value.province && !value.city)}
            value={value.city}
            pageSize={INDONESIA_REGION_PAGE_SIZE}
            placeholder={
              value.province || value.city ? 'Pilih kota / kabupaten…' : 'Pilih provinsi dulu…'
            }
            searchPlaceholder="Cari kota atau kabupaten…"
            emptyText="Kota / kabupaten tidak ditemukan."
            options={cityOptions}
            loading={citiesFeed.loading}
            hasMore={citiesFeed.hasMore}
            onOpenChange={setCitiesOpen}
            onSearchChange={citiesFeed.handleSearchChange}
            onLoadMore={citiesFeed.loadMore}
            onValueChange={(nextCity) =>
              onChange({
                ...value,
                city: nextCity,
                district: nextCity === value.city ? value.district : '',
                subdistrict: nextCity === value.city ? value.subdistrict : '',
                postalCode: nextCity === value.city ? value.postalCode : '',
                biteshipAreaId: nextCity === value.city ? value.biteshipAreaId : '',
              })
            }
          />
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Kecamatan" htmlFor={`${idPrefix}-dist`}>
          <Combobox
            id={`${idPrefix}-dist`}
            disabled={disabled || !value.city}
            value={value.district}
            pageSize={INDONESIA_REGION_PAGE_SIZE}
            placeholder={value.city ? 'Pilih kecamatan…' : 'Pilih kota dulu…'}
            searchPlaceholder="Cari kecamatan…"
            emptyText="Kecamatan tidak ditemukan."
            options={districtOptions}
            loading={districtsFeed.loading}
            hasMore={districtsFeed.hasMore}
            onOpenChange={setDistrictsOpen}
            onSearchChange={districtsFeed.handleSearchChange}
            onLoadMore={districtsFeed.loadMore}
            onValueChange={(nextDist) =>
              onChange({
                ...value,
                district: nextDist,
                subdistrict: nextDist === value.district ? value.subdistrict : '',
                postalCode: nextDist === value.district ? value.postalCode : '',
                biteshipAreaId: nextDist === value.district ? value.biteshipAreaId : '',
              })
            }
          />
        </Field>

        <Field label="Kelurahan / Desa" htmlFor={`${idPrefix}-subdist`}>
          <Combobox
            id={`${idPrefix}-subdist`}
            disabled={disabled || !value.district}
            value={value.subdistrict}
            pageSize={INDONESIA_REGION_PAGE_SIZE}
            placeholder={value.district ? 'Pilih kelurahan / desa…' : 'Pilih kecamatan dulu…'}
            searchPlaceholder="Cari kelurahan / desa…"
            emptyText="Kelurahan / desa tidak ditemukan."
            options={subdistrictOptions}
            loading={subdistrictsFeed.loading}
            hasMore={subdistrictsFeed.hasMore}
            onOpenChange={setSubdistrictsOpen}
            onSearchChange={subdistrictsFeed.handleSearchChange}
            onLoadMore={subdistrictsFeed.loadMore}
            onValueChange={(nextSub) => {
              const matched = subdistrictsFeed.items.find((s) => s.name === nextSub);
              onChange({
                ...value,
                subdistrict: nextSub,
                postalCode: matched?.postal_code ?? '',
                biteshipAreaId: nextSub === value.subdistrict ? value.biteshipAreaId : '',
              });
            }}
          />
        </Field>

        <Field label="Kode Pos" htmlFor={`${idPrefix}-postal`}>
          <Combobox
            id={`${idPrefix}-postal`}
            disabled={disabled}
            value={value.postalCode}
            pageSize={INDONESIA_REGION_PAGE_SIZE}
            placeholder="Pilih / cari kode pos…"
            searchPlaceholder="Cari 5 digit kode pos atau kelurahan…"
            emptyText="Kode pos tidak ditemukan. Ketik 5 digit kode pos."
            options={postalCodeOptions}
            loading={postalCodesFeed.loading}
            hasMore={postalCodesFeed.hasMore}
            onOpenChange={setPostalOpen}
            onSearchChange={postalCodesFeed.handleSearchChange}
            onLoadMore={postalCodesFeed.loadMore}
            onValueChange={handlePostalCodePick}
          />
        </Field>
      </div>
    </div>
  );
}
