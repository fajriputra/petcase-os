import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import type { SelectOption } from './select.types';

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

/**
 * Mengonversi children `<option>` JSX menjadi array `SelectOption` terstruktur
 * untuk digunakan oleh komponen shadcn `Command` Combobox.
 */
export function extractOptionsFromChildren(children: ReactNode): SelectOption[] {
  const result: SelectOption[] = [];

  const visit = (nodes: ReactNode) => {
    Children.forEach(nodes, (child) => {
      if (!isValidElement(child)) return;

      if (child.type === Fragment) {
        const props = child.props as { children?: ReactNode };
        visit(props.children);
        return;
      }

      if (child.type === 'option') {
        const props = child.props as {
          value?: string | number;
          disabled?: boolean;
          children?: ReactNode;
        };
        const label = extractText(props.children).trim();
        const value = props.value !== undefined ? String(props.value) : label;
        result.push({
          value,
          label: label || value,
          disabled: Boolean(props.disabled),
        });
      }
    });
  };

  visit(children);
  return result;
}

/**
 * Menentukan apakah daftar pilihan memiliki data nyata (bukan kosong atau hanya placeholder "Pilih…").
 */
export function hasSelectableOptions(options: readonly SelectOption[]): boolean {
  if (options.length === 0) return false;
  if (options.length === 1) {
    const only = options[0];
    if (only && only.value === '' && only.label.trim().toLowerCase().startsWith('pilih')) {
      return false;
    }
  }
  return true;
}
