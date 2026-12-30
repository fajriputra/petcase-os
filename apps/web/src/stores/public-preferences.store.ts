'use client';

import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { HomeQuickFilter } from '@/components/home/home.types';
import type { StorefrontCartEntry } from '@/components/public/public.types';

const noopStorage: StateStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
};

const safeBrowserStorage = createJSONStorage(() =>
  typeof window !== 'undefined' && window.localStorage ? window.localStorage : noopStorage,
);

export interface GeoCoords {
  lat: number;
  lng: number;
}

export type LocationSource = 'gps' | 'manual' | null;

export interface ActiveStorefrontOrderRef {
  orderNumber: string;
  totalAmount: string;
  deliveryMethod: 'PICKUP' | 'BRANCH_COURIER' | 'THIRD_PARTY_COURIER';
  paymentMethod: 'QRIS_DYNAMIC' | 'QRIS_STATIC' | 'PAY_ON_DELIVERY';
  voucherCode?: string | null;
  discountAmount?: string | null;
  savedAt: number;
}

interface PublicPreferencesState {
  coords: GeoCoords | null;
  gpsEnabled: boolean;
  gpsUpdatedAt: number | null;
  locationSource: LocationSource;
  locationLabel: string | null;
  locationAccuracyM: number | null;
  discoverRadiusKm: string;
  productsRadiusKm: string;
  homeQuickFilter: HomeQuickFilter['id'];
  pricingAnnual: boolean;
  storefrontCarts: Record<string, StorefrontCartEntry[]>;
  activeStorefrontOrders: Record<string, ActiveStorefrontOrderRef>;
  setCoords: (coords: GeoCoords, meta?: { accuracyM?: number | null; label?: string | null }) => void;
  setManualLocation: (coords: GeoCoords, label: string) => void;
  setLocationLabel: (label: string | null) => void;
  clearGps: () => void;
  setDiscoverRadiusKm: (radius: string) => void;
  setProductsRadiusKm: (radius: string) => void;
  setHomeQuickFilter: (filter: HomeQuickFilter['id']) => void;
  setPricingAnnual: (annual: boolean) => void;
  setBranchCart: (branchKey: string, items: StorefrontCartEntry[]) => void;
  clearBranchCart: (branchKey: string) => void;
  setActiveStorefrontOrder: (branchKey: string, order: ActiveStorefrontOrderRef) => void;
  clearActiveStorefrontOrder: (branchKey: string) => void;
}

/**
 * Preferensi UX publik yang persisten di localStorage agar pengguna tidak perlu
 * menyalakan ulang GPS, radius filter, tab promo/harga, atau mengisi ulang keranjang setelah refresh/pindah halaman.
 */
export const usePublicPreferencesStore = create<PublicPreferencesState>()(
  persist(
    (set) => ({
      coords: null,
      gpsEnabled: false,
      gpsUpdatedAt: null,
      locationSource: null,
      locationLabel: null,
      locationAccuracyM: null,
      discoverRadiusKm: '',
      productsRadiusKm: '15',
      homeQuickFilter: 'all',
      pricingAnnual: true,
      storefrontCarts: {},
      activeStorefrontOrders: {},
      setCoords: (coords, meta) =>
        set((state) => {
          const movedSignificantly =
            !state.coords ||
            state.locationSource === 'manual' ||
            Math.abs(state.coords.lat - coords.lat) > 0.002 ||
            Math.abs(state.coords.lng - coords.lng) > 0.002;
          return {
            coords,
            gpsEnabled: true,
            gpsUpdatedAt: Date.now(),
            locationSource: 'gps',
            locationAccuracyM: meta?.accuracyM ?? state.locationAccuracyM,
            locationLabel:
              meta?.label !== undefined
                ? meta.label
                : movedSignificantly
                  ? null
                  : state.locationLabel,
          };
        }),
      setManualLocation: (coords, label) =>
        set({
          coords,
          gpsEnabled: true,
          gpsUpdatedAt: Date.now(),
          locationSource: 'manual',
          locationLabel: label,
          locationAccuracyM: null,
        }),
      setLocationLabel: (locationLabel) => set({ locationLabel }),
      clearGps: () =>
        set({
          coords: null,
          gpsEnabled: false,
          gpsUpdatedAt: null,
          locationSource: null,
          locationLabel: null,
          locationAccuracyM: null,
        }),
      setDiscoverRadiusKm: (discoverRadiusKm) => set({ discoverRadiusKm }),
      setProductsRadiusKm: (productsRadiusKm) => set({ productsRadiusKm }),
      setHomeQuickFilter: (homeQuickFilter) => set({ homeQuickFilter }),
      setPricingAnnual: (pricingAnnual) => set({ pricingAnnual }),
      setBranchCart: (branchKey, items) =>
        set((state) => ({
          storefrontCarts: {
            ...state.storefrontCarts,
            [branchKey]: items,
          },
        })),
      clearBranchCart: (branchKey) =>
        set((state) => {
          const next = { ...state.storefrontCarts };
          delete next[branchKey];
          return { storefrontCarts: next };
        }),
      setActiveStorefrontOrder: (branchKey, order) =>
        set((state) => ({
          activeStorefrontOrders: {
            ...state.activeStorefrontOrders,
            [branchKey]: order,
          },
        })),
      clearActiveStorefrontOrder: (branchKey) =>
        set((state) => {
          const next = { ...state.activeStorefrontOrders };
          delete next[branchKey];
          return { activeStorefrontOrders: next };
        }),
    }),
    {
      name: 'pawsnora_public_prefs_v1',
      storage: safeBrowserStorage,
      partialize: (state) => ({
        coords: state.coords,
        gpsEnabled: state.gpsEnabled,
        gpsUpdatedAt: state.gpsUpdatedAt,
        locationSource: state.locationSource,
        locationLabel: state.locationLabel,
        locationAccuracyM: state.locationAccuracyM,
        discoverRadiusKm: state.discoverRadiusKm,
        productsRadiusKm: state.productsRadiusKm,
        homeQuickFilter: state.homeQuickFilter,
        pricingAnnual: state.pricingAnnual,
        storefrontCarts: state.storefrontCarts,
      }),
    },
  ),
);
