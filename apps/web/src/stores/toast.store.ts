'use client';

import { create } from 'zustand';

export type ToastTone = 'ok' | 'danger' | 'info';

export interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

interface ToastState {
  items: ToastItem[];
  push: (tone: ToastTone, message: string) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;

export const useToastStore = create<ToastState>((set, get) => ({
  items: [],
  push: (tone, message) => {
    const id = nextId++;
    set((s) => ({ items: [...s.items.slice(-3), { id, tone, message }] }));
    // Pesan galat tampil lebih lama agar sempat dibaca
    const ttl = tone === 'danger' ? 8000 : 4500;
    setTimeout(() => get().dismiss(id), ttl);
  },
  dismiss: (id) => set((s) => ({ items: s.items.filter((t) => t.id !== id) })),
}));

/** Pemanggilan imperatif dari mana saja (handler mutation, dsb.). */
export const toast = {
  success: (message: string) => useToastStore.getState().push('ok', message),
  error: (message: string) => useToastStore.getState().push('danger', message),
  info: (message: string) => useToastStore.getState().push('info', message),
};
