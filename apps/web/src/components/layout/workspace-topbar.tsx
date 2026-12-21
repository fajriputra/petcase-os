'use client';

import { Building2, Menu } from 'lucide-react';
import { Combobox } from '../ui/combobox';
import type { MyOrganizationSummary } from '../workspace-shell.types';

export function WorkspaceTopbar({
  orgName,
  branches,
  activeBranchCode,
  activeBranchName,
  onOpenMenu,
  onChangeBranch,
}: {
  orgName: string;
  branches: MyOrganizationSummary['branches'];
  activeBranchCode: string;
  activeBranchName: string;
  onOpenMenu: () => void;
  onChangeBranch: (code: string) => void;
}) {
  const branchOptions = branches.map((b) => ({
    value: b.code,
    label: b.name,
  }));

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-line/80 bg-paper/85 px-4 backdrop-blur-md sm:px-8">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Buka menu"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-ink-soft shadow-xs hover:bg-paper-deep lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="truncate text-sm font-semibold text-ink lg:hidden">{orgName}</span>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <span className="hidden items-center gap-1.5 text-xs font-medium text-ink-mute sm:inline-flex">
          <Building2 className="h-3.5 w-3.5 text-forest-700" aria-hidden="true" />
          Cabang aktif
        </span>
        {branches.length > 1 ? (
          <Combobox
            size="sm"
            align="end"
            value={activeBranchCode}
            options={branchOptions}
            aria-label="Pilih cabang aktif"
            searchPlaceholder="Cari cabang…"
            emptyText="Cabang tidak ditemukan."
            className="w-48 font-medium shadow-xs sm:w-56"
            onValueChange={onChangeBranch}

            placeholder="Pilih cabang aktif…"
          />
        ) : (
          <span className="inline-flex h-9 items-center whitespace-nowrap rounded-lg border border-line bg-white px-3 text-sm font-medium text-ink shadow-xs">
            {activeBranchName}
          </span>
        )}
      </div>
    </header>
  );
}
