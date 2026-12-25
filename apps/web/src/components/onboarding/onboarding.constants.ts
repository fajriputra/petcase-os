import { Building2, Hospital, Layers, Stethoscope, Store } from 'lucide-react';
import type { SelectOption } from '@/components/ui/select.types';
import type { OnboardingValues } from '@/lib/forms/schemas';
import type { OnboardingBusinessOption } from './onboarding.types';

export const ONBOARDING_INITIAL_VALUES: OnboardingValues = {
  businessType: 'VETERINARY_CLINIC',
  name: '',
  city: '',
  slug: '',
  countryCode: 'ID',
  timezone: 'Asia/Jakarta',
  currencyCode: 'IDR',
  branchName: 'Cabang Utama',
};

export const ONBOARDING_BUSINESS_OPTIONS: readonly OnboardingBusinessOption[] = [
  {
    value: 'PETSHOP',
    title: 'Petshop, grooming & boarding',
    desc: 'Kasir POS, stok ritel, jadwal grooming, dan penitipan.',
    plan: 'Starter · Rp 299 rb/bln',
    icon: Store,
  },
  {
    value: 'VETERINARY_PRACTICE',
    title: 'Praktik dokter hewan',
    desc: 'Rekam medis SOAP, vaksinasi, resep, dan tagihan mandiri.',
    plan: 'Klinik Pro · Rp 799 rb/bln',
    icon: Stethoscope,
  },
  {
    value: 'VETERINARY_CLINIC',
    title: 'Klinik hewan',
    desc: 'Poliklinik multi-dokter, farmasi terjadwal kedaluwarsa, inventaris, dan pengadaan.',
    plan: 'Klinik Pro · Rp 799 rb/bln',
    icon: Building2,
  },
  {
    value: 'ANIMAL_HOSPITAL',
    title: 'Rumah sakit hewan',
    desc: 'Rawat inap, IGD 24 jam, bedah, dan multi-cabang.',
    plan: 'RS & Jaringan · Rp 1,99 jt/bln',
    icon: Hospital,
  },
  {
    value: 'MIXED',
    title: 'Grup multi-layanan',
    desc: 'Gabungan petshop, grooming, klinik, dan rumah sakit.',
    plan: 'RS & Jaringan · Rp 1,99 jt/bln',
    icon: Layers,
  },
];

export const ONBOARDING_PLAN_TO_BUSINESS_TYPE: Record<string, OnboardingValues['businessType']> = {
  PETSHOP_STARTER: 'PETSHOP',
  CLINIC_PRO: 'VETERINARY_CLINIC',
  HOSPITAL_ENTERPRISE: 'ANIMAL_HOSPITAL',
};

export const ONBOARDING_BUSINESS_TYPE_TO_DEFAULT_PLAN: Record<
  OnboardingValues['businessType'],
  'PETSHOP_STARTER' | 'CLINIC_PRO' | 'HOSPITAL_ENTERPRISE'
> = {
  PETSHOP: 'PETSHOP_STARTER',
  VETERINARY_PRACTICE: 'CLINIC_PRO',
  VETERINARY_CLINIC: 'CLINIC_PRO',
  ANIMAL_HOSPITAL: 'HOSPITAL_ENTERPRISE',
  MIXED: 'HOSPITAL_ENTERPRISE',
};

export const ONBOARDING_TRIAL_PLANS: ReadonlyArray<{
  code: 'PETSHOP_STARTER' | 'CLINIC_PRO' | 'HOSPITAL_ENTERPRISE';
  name: string;
  monthlyPrice: number;
  branchText: string;
  staffText: string;
  highlight: string;
  popular?: boolean;
}> = [
  {
    code: 'PETSHOP_STARTER',
    name: 'Petshop & Grooming Starter',
    monthlyPrice: 299000,
    branchText: '1 cabang',
    staffText: 'Maks 5 staf',
    highlight: 'Kasir POS, grooming, pet hotel, stok FEFO & toko online.',
  },
  {
    code: 'CLINIC_PRO',
    name: 'Klinik Hewan Pro',
    monthlyPrice: 799000,
    branchText: 'Hingga 3 cabang',
    staffText: 'Maks 25 staf',
    highlight: 'Semua fitur Starter + Rekam Medis SOAP, farmasi, lab & pengadaan.',
    popular: true,
  },
  {
    code: 'HOSPITAL_ENTERPRISE',
    name: 'Rumah Sakit & Jaringan',
    monthlyPrice: 1999000,
    branchText: 'Hingga 25 cabang',
    staffText: 'Maks 200 staf',
    highlight: 'Semua fitur Pro + Rawat Inap ICU, IGD 24 jam, bedah & akuntansi.',
  },
];

export const ONBOARDING_COUNTRY_OPTIONS: readonly SelectOption[] = [
  { value: 'ID', label: 'Indonesia' },
  { value: 'SG', label: 'Singapura' },
  { value: 'MY', label: 'Malaysia' },
];

export const ONBOARDING_TIMEZONE_OPTIONS: readonly SelectOption[] = [
  { value: 'Asia/Jakarta', label: 'WIB (Asia/Jakarta)' },
  { value: 'Asia/Makassar', label: 'WITA (Asia/Makassar)' },
  { value: 'Asia/Jayapura', label: 'WIT (Asia/Jayapura)' },
  { value: 'Asia/Singapore', label: 'SGT (Asia/Singapore)' },
  { value: 'Asia/Kuala_Lumpur', label: 'MYT (Asia/Kuala_Lumpur)' },
];

export const ONBOARDING_CURRENCY_OPTIONS: readonly SelectOption[] = [
  { value: 'IDR', label: 'IDR — Rupiah' },
  { value: 'SGD', label: 'SGD — Singapore Dollar' },
  { value: 'MYR', label: 'MYR — Ringgit' },
  { value: 'USD', label: 'USD — US Dollar' },
];

export const ONBOARDING_COUNTRY_DEFAULTS: Record<
  string,
  { timezone: string; currencyCode: string }
> = {
  ID: { timezone: 'Asia/Jakarta', currencyCode: 'IDR' },
  SG: { timezone: 'Asia/Singapore', currencyCode: 'SGD' },
  MY: { timezone: 'Asia/Kuala_Lumpur', currencyCode: 'MYR' },
};
