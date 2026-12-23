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

interface PublicPreferencesState {
  coords: GeoCoords | null;
  gpsEnabled: boolean;
  gpsUpdatedAt: number | null;
  discoverRadiusKm: string;
  productsRadiusKm: string;
  homeQuickFilter: HomeQuickFilter['id'];
  pricingAnnual: boolean;
  storefrontCarts: Record<string, StorefrontCartEntry[]>;
  setCoords: (coords: GeoCoords) => void;
  clearGps: () => void;
  setDiscoverRadiusKm: (radius: string) => void;
  setProductsRadiusKm: (radius: string) => void;
  setHomeQuickFilter: (filter: HomeQuickFilter['id']) => void;
  setPricingAnnual: (annual: boolean) => void;
  setBranchCart: (branchKey: string, items: StorefrontCartEntry[]) => void;
  clearBranchCart: (branchKey: string) => void;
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
      discoverRadiusKm: '',
      productsRadiusKm: '15',
      homeQuickFilter: 'all',
      pricingAnnual: true,
      storefrontCarts: {},
      setCoords: (coords) =>
        set({
          coords,
          gpsEnabled: true,
          gpsUpdatedAt: Date.now(),
        }),
      clearGps: () =>
        set({
          coords: null,
          gpsEnabled: false,
          gpsUpdatedAt: null,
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
    }),
    {
      name: 'pawsnora_public_prefs_v1',
      storage: safeBrowserStorage,
      partialize: (state) => ({
        coords: state.coords,
        gpsEnabled: state.gpsEnabled,
        gpsUpdatedAt: state.gpsUpdatedAt,
        discoverRadiusKm: state.discoverRadiusKm,
        productsRadiusKm: state.productsRadiusKm,
        homeQuickFilter: state.homeQuickFilter,
        pricingAnnual: state.pricingAnnual,
        storefrontCarts: state.storefrontCarts,
      }),
    },
  ),
);
