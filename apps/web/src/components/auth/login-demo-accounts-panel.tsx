'use client';

import { DEV_DEMO_ACCOUNTS, DEV_DEMO_PASSWORD } from '@/lib/dev-demo-accounts';
import type { LoginDemoAccountsPanelProps } from './auth.types';

export function LoginDemoAccountsPanel({ onSelectEmail }: LoginDemoAccountsPanelProps) {
  return (
    <div className="mt-10 border-t border-line pt-6">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-mute">
        Akun uji multi-bisnis & peran · hanya lingkungan pengembangan
      </p>
      <ul className="mt-3 max-h-72 divide-y divide-line overflow-y-auto rounded-md border border-line bg-white">
        {DEV_DEMO_ACCOUNTS.map((acc) => (
          <li key={acc.email}>
            <button
              type="button"
              onClick={() => onSelectEmail(acc.email)}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-paper"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-ink">
                  {acc.role} · <span className="font-normal text-ink-soft">{acc.business}</span>
                </span>
                <span className="block truncate font-mono text-xs text-ink-mute">
                  {acc.email} · {acc.scope}
                </span>
              </span>
              <span className="shrink-0 text-xs font-medium text-forest-700">Isi form</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-ink-mute">
        Kata sandi semua akun contoh:{' '}
        <span className="font-mono text-ink-soft">{DEV_DEMO_PASSWORD}</span>
      </p>
    </div>
  );
}
