'use client';

import { AlertCircle, CheckSquare, EyeOff, Layers, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { CheckboxField } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import {
  collectMenuCodes,
  collectTabCodes,
  filterRolePermissionMatrix,
} from './role-permissions-matrix.utils';
import type { RoleMenuPermissionGroup } from './role-permissions-matrix.types';
import type { PermissionItem } from './settings.types';

const SECTION_ORDER: readonly RoleMenuPermissionGroup['section'][] = [
  'Operasional',
  'Klinis & Medis',
  'Bisnis & Pengaturan',
  'Tata Kelola & Lainnya',
];

export function RolePermissionMatrixPicker({
  allPermissions,
  selectedCodes,
  onChange,
  can,
  hasEntitlement,
  error,
}: {
  allPermissions: readonly PermissionItem[];
  selectedCodes: readonly string[];
  onChange: (nextCodes: string[]) => void;
  can: (code: string) => boolean;
  hasEntitlement: (featureCode: string | undefined) => boolean;
  error?: string;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);

  const visibleMenus = useMemo(
    () =>
      filterRolePermissionMatrix({
        allPermissions,
        hasEntitlement,
        can,
        searchQuery,
      }),
    [allPermissions, hasEntitlement, can, searchQuery],
  );

  const menusBySection = useMemo(() => {
    return SECTION_ORDER.map((section) => ({
      section,
      menus: visibleMenus.filter((m) => m.section === section),
    })).filter((g) => g.menus.length > 0);
  }, [visibleMenus]);

  function toggleOne(code: string, checked: boolean) {
    const next = new Set(selectedCodes);
    if (checked) next.add(code);
    else next.delete(code);
    onChange(Array.from(next));
  }

  function toggleGroup(codes: readonly string[], checked: boolean) {
    const next = new Set(selectedCodes);
    for (const c of codes) {
      if (checked) next.add(c);
      else next.delete(c);
    }
    onChange(Array.from(next));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper/45 px-4 py-3">
        <div className="space-y-0.5">
          <p className="text-sm font-semibold text-ink">
            Atur Hak Akses Menu & Tab ({selectedCodes.length} aktif)
          </p>
          <p className="text-xs text-ink-soft">
            Hanya menu sesuai paket langganan bisnis Anda yang ditampilkan. Menu atau tab tanpa
            centangan otomatis disembunyikan dari layar staf.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-mute"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari menu, tab, atau hak akses…"
            className="h-9 w-full rounded-lg border border-line-strong bg-white pl-8 pr-3 text-xs text-ink focus:border-forest-600 focus:outline-none"
          />
        </div>
      </div>

      {menusBySection.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line bg-paper/35 p-6 text-center text-sm text-ink-soft">
          Tidak ditemukan menu atau hak akses yang cocok dengan pencarian Anda.
        </div>
      ) : (
        <div className="space-y-6">
          {menusBySection.map(({ section, menus }) => (
            <div key={section} className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-forest-800">
                {section}
              </p>

              <div className="space-y-3">
                {menus.map((menu) => {
                  const menuCodes = collectMenuCodes(menu);
                  const activeCount = menuCodes.filter((c) => selectedSet.has(c)).length;
                  const allChecked = menuCodes.length > 0 && activeCount === menuCodes.length;
                  const hasAnyAccess = activeCount > 0;

                  return (
                    <div
                      key={menu.id}
                      className={cn(
                        'rounded-xl border bg-white p-4 transition-colors',
                        hasAnyAccess ? 'border-forest-700/35 shadow-2xs' : 'border-line',
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <CheckboxField
                              name={`menu-${menu.id}`}
                              label={menu.label}
                              checked={allChecked}
                              onChange={(e) => toggleGroup(menuCodes, e.target.checked)}
                            />
                            {menu.tabs && menu.tabs.length > 0 && (
                              <Badge tone="neutral">
                                <Layers className="mr-1 h-3 w-3" aria-hidden="true" />
                                {menu.tabs.length} Tab
                              </Badge>
                            )}
                          </div>
                          <p className="mt-1 pl-6 text-xs text-ink-soft">{menu.description}</p>
                        </div>

                        <div className="shrink-0">
                          {hasAnyAccess ? (
                            <Badge tone="forest">
                              <CheckSquare className="mr-1 h-3 w-3" aria-hidden="true" />
                              {activeCount}/{menuCodes.length} aktif
                            </Badge>
                          ) : (
                            <Badge tone="neutral">
                              <EyeOff className="mr-1 h-3 w-3" aria-hidden="true" />
                              Menu disembunyikan
                            </Badge>
                          )}
                        </div>
                      </div>

                      {menu.tabs && menu.tabs.length > 0 ? (
                        <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                          {menu.tabs.map((tab) => {
                            const tabCodes = collectTabCodes(tab);
                            const tabActiveCount = tabCodes.filter((c) =>
                              selectedSet.has(c),
                            ).length;
                            const tabAllChecked =
                              tabCodes.length > 0 && tabActiveCount === tabCodes.length;
                            const tabVisible = tabActiveCount > 0;

                            return (
                              <div
                                key={tab.id}
                                className={cn(
                                  'rounded-lg border p-3 transition-colors',
                                  tabVisible
                                    ? 'border-forest-200 bg-forest-50/35'
                                    : 'border-line/80 bg-paper/35',
                                )}
                              >
                                <div className="flex items-center justify-between gap-2 border-b border-line/70 pb-2">
                                  <CheckboxField
                                    name={`tab-${menu.id}-${tab.id}`}
                                    label={tab.label}
                                    checked={tabAllChecked}
                                    onChange={(e) => toggleGroup(tabCodes, e.target.checked)}
                                  />
                                  <span
                                    className={cn(
                                      'shrink-0 text-[11px] font-medium',
                                      tabVisible ? 'text-forest-800' : 'text-ink-mute',
                                    )}
                                  >
                                    {tabVisible ? 'Tab tampil' : 'Tab disembunyikan'}
                                  </span>
                                </div>
                                <div className="mt-2.5 space-y-2 pl-1">
                                  {tab.actions.map((action) => (
                                    <CheckboxField
                                      key={action.code}
                                      name={`perm-${action.code}`}
                                      label={action.label}
                                      checked={selectedSet.has(action.code)}
                                      onChange={(e) => toggleOne(action.code, e.target.checked)}
                                    />
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="mt-3 grid gap-2 border-t border-line/70 pt-3 sm:grid-cols-2">
                          {(menu.actions ?? []).map((action) => (
                            <CheckboxField
                              key={action.code}
                              name={`perm-${action.code}`}
                              label={action.label}
                              checked={selectedSet.has(action.code)}
                              onChange={(e) => toggleOne(action.code, e.target.checked)}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-danger-600">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
