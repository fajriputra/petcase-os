'use client';

import {
  AlertCircle,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  EyeOff,
  Layers,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '@/components/ui/feedback';
import { CheckboxField } from '@/components/ui/field';
import { Badge } from '@/components/ui/panel';
import { cn } from '@/lib/cn';
import { ROLE_PERMISSION_SECTION_ORDER } from './role-permissions-matrix.constants';
import {
  collectMenuCodes,
  collectTabCodes,
  countEffectiveRolePermissions,
  filterRolePermissionMatrix,
} from './role-permissions-matrix.utils';
import type { RolePermissionMatrixPickerProps } from './settings.types';

type PermissionTagMeta = {
  label: 'Lihat' | 'Kelola' | 'Sensitif';
  className: string;
};

const SENSITIVE_PERMISSION_PATTERNS = [
  '.void',
  '.delete',
  '.refund.',
  '.credit_note.',
  '.pseudonymize',
  '.controlled.',
  '.recall.',
  '.finalize',
  '.amend',
  '.operate',
  '.credential.',
  '.webhook.',
  '.billing.manage',
  '.role.manage',
  '.membership.manage',
  '.approval.configure',
  '.approve',
  '.authorize',
];

function classifyPermissionTag(code: string): PermissionTagMeta {
  if (SENSITIVE_PERMISSION_PATTERNS.some((p) => code.includes(p))) {
    return {
      label: 'Sensitif',
      className: 'bg-danger-50 text-danger-600 ring-1 ring-inset ring-danger-600/20',
    };
  }
  if (code.endsWith('.read')) {
    return {
      label: 'Lihat',
      className: 'bg-paper-deep text-ink-soft ring-1 ring-inset ring-line',
    };
  }
  return {
    label: 'Kelola',
    className: 'bg-forest-50 text-forest-800 ring-1 ring-inset ring-forest-700/20',
  };
}

export function RolePermissionMatrixPicker({
  allPermissions,
  selectedCodes,
  onChange,
  can,
  hasEntitlement,
  error,
}: RolePermissionMatrixPickerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);
  const permStats = useMemo(
    () => countEffectiveRolePermissions(selectedCodes, hasEntitlement),
    [selectedCodes, hasEntitlement],
  );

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

  const activeModuleCount = useMemo(() => {
    let count = 0;
    for (const menu of visibleMenus) {
      const codes = collectMenuCodes(menu);
      if (codes.some((c) => selectedSet.has(c))) {
        count += 1;
      }
    }
    return count;
  }, [visibleMenus, selectedSet]);

  const menusBySection = useMemo(() => {
    return ROLE_PERMISSION_SECTION_ORDER.map((section) => {
      const menus = visibleMenus.filter((m) => m.section === section);
      const sectionCodes = [...new Set(menus.flatMap((m) => collectMenuCodes(m)))];
      const sectionActiveCount = sectionCodes.filter((c) => selectedSet.has(c)).length;
      return {
        section,
        menus,
        sectionCodes,
        sectionActiveCount,
      };
    }).filter((g) => g.menus.length > 0);
  }, [visibleMenus, selectedSet]);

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

  function toggleSectionCollapse(section: string) {
    setCollapsedSections((prev) => ({ ...prev, [section]: !prev[section] }));
  }

  return (
    <div className="space-y-4">
      {/* Sticky summary & search bar */}
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-paper/95 px-4 py-3 shadow-xs backdrop-blur-xs">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-ink">Matriks Hak Akses Menu &amp; Tab</p>
            <Badge tone="forest">
              {permStats.activeCount} izin aktif · {activeModuleCount} modul
            </Badge>
            {permStats.hiddenByPlanCount > 0 && (
              <Badge tone="neutral">+{permStats.hiddenByPlanCount} di luar paket</Badge>
            )}
          </div>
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

      {/* Legend tag warna */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-mute">
        <span>Tingkat izin:</span>
        <span className="inline-flex items-center rounded-full bg-paper-deep px-2 py-0.5 font-medium text-ink-soft ring-1 ring-inset ring-line">
          Lihat
        </span>
        <span className="inline-flex items-center rounded-full bg-forest-50 px-2 py-0.5 font-medium text-forest-800 ring-1 ring-inset ring-forest-700/20">
          Kelola
        </span>
        <span className="inline-flex items-center rounded-full bg-danger-50 px-2 py-0.5 font-medium text-danger-600 ring-1 ring-inset ring-danger-600/20">
          Sensitif
        </span>
      </div>

      {menusBySection.length === 0 ? (
        <EmptyState
          compact
          icon={<Search className="h-5 w-5" aria-hidden="true" />}
          title="Menu atau hak akses tidak ditemukan"
          description="Tidak ditemukan menu atau hak akses yang cocok dengan pencarian Anda."
        />
      ) : (
        <div className="space-y-4">
          {menusBySection.map(({ section, menus, sectionCodes, sectionActiveCount }) => {
            const isCollapsed = Boolean(collapsedSections[section]) && !searchQuery.trim();
            const allSectionChecked =
              sectionCodes.length > 0 && sectionActiveCount === sectionCodes.length;

            return (
              <div
                key={section}
                className="overflow-hidden rounded-xl border border-line bg-paper/25"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/80 bg-paper/70 px-4 py-2.5">
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleSectionCollapse(section)}
                    className="flex items-center gap-2 text-left text-xs font-semibold uppercase tracking-[0.08em] text-forest-800 hover:text-forest-900"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{section}</span>
                    <span className="font-mono text-[11px] font-medium normal-case tracking-normal text-ink-mute">
                      ({sectionActiveCount}/{sectionCodes.length})
                    </span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={allSectionChecked}
                      onClick={() => toggleGroup(sectionCodes, true)}
                      className="rounded-md px-2 py-1 text-xs font-medium text-forest-700 transition-colors hover:bg-forest-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      disabled={sectionActiveCount === 0}
                      onClick={() => toggleGroup(sectionCodes, false)}
                      className="rounded-md px-2 py-1 text-xs font-medium text-ink-soft transition-colors hover:bg-paper-deep hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Bersihkan
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="space-y-3 p-3.5">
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
                              <p className="mt-1 pl-7 text-xs text-ink-soft">{menu.description}</p>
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
                                      {tab.actions.map((action) => {
                                        const tag = classifyPermissionTag(action.code);
                                        return (
                                          <div
                                            key={`${menu.id}-${tab.id}-${action.code}`}
                                            className="flex items-start justify-between gap-2"
                                          >
                                            <CheckboxField
                                              name={`perm-${menu.id}-${tab.id}-${action.code}`}
                                              label={action.label}
                                              checked={selectedSet.has(action.code)}
                                              onChange={(e) =>
                                                toggleOne(action.code, e.target.checked)
                                              }
                                            />
                                            <span
                                              className={cn(
                                                'mt-0.5 shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                                                tag.className,
                                              )}
                                            >
                                              {tag.label}
                                            </span>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="mt-3 grid gap-2.5 border-t border-line/70 pt-3 sm:grid-cols-2">
                              {(menu.actions ?? []).map((action) => {
                                const tag = classifyPermissionTag(action.code);
                                return (
                                  <div
                                    key={`${menu.id}-${action.code}`}
                                    className="flex items-start justify-between gap-2 rounded-md px-1 py-0.5"
                                  >
                                    <CheckboxField
                                      name={`perm-${menu.id}-${action.code}`}
                                      label={action.label}
                                      checked={selectedSet.has(action.code)}
                                      onChange={(e) => toggleOne(action.code, e.target.checked)}
                                    />
                                    <span
                                      className={cn(
                                        'mt-0.5 shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                                        tag.className,
                                      )}
                                    >
                                      {tag.label}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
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
