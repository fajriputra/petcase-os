import QRCode from 'qrcode';
import { formatEnumLabel, formatMoney } from './format';
import { resolveApiMediaUrl } from './media-url';
import { getSiteUrl } from './seo';

export type PrintFormatPreset = 'thermal-58' | 'thermal-80' | 'label-drug' | 'a4' | 'a5';

interface PrintClinicBranding {
  org_name?: string | null;
  org_logo_url?: string | null;
  branch_name?: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
}

const PAGE_MARGIN_BOX_RESET =
  '@top-left { content: none; } @top-center { content: none; } @top-right { content: none; } @bottom-left { content: none; } @bottom-center { content: none; } @bottom-right { content: none; }';

function escapeHtml(raw: string | number | null | undefined): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatPrintMoney(
  amount: string | number | null | undefined,
  currencyCode?: string | null,
): string {
  const currency = currencyCode?.trim().toUpperCase() || 'IDR';
  const numeric = Number(amount ?? 0);
  if (!Number.isFinite(numeric)) {
    return formatMoney(String(amount ?? 0), currency);
  }
  const normalized = currency === 'IDR' ? String(Math.round(numeric)) : String(numeric);
  return formatMoney(normalized, currency);
}

function sanitizePrintImageUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const resolved = resolveApiMediaUrl(raw);
  if (!resolved) return null;
  try {
    const parsed = new URL(resolved);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function resolveClinicDisplayName(brand: PrintClinicBranding, fallback: string): string {
  return brand.org_name?.trim() || brand.branch_name?.trim() || fallback;
}

function renderMedicalHeaderLeft(
  brand: PrintClinicBranding,
  fallbackName: string,
  titleHtml: string,
  subHtml: string,
): string {
  const orgTitle = resolveClinicDisplayName(brand, fallbackName);
  const safeLogoUrl = sanitizePrintImageUrl(brand.org_logo_url);
  const logoHtml = safeLogoUrl
    ? `<img src="${escapeHtml(safeLogoUrl)}" alt="Logo ${escapeHtml(orgTitle)}" style="max-height:48px;max-width:116px;object-fit:contain;flex-shrink:0;" />`
    : '';
  const branchPart =
    brand.branch_name?.trim() && brand.branch_name.trim() !== orgTitle
      ? brand.branch_name.trim()
      : '';
  const contactParts = [
    branchPart,
    brand.branch_address?.trim() || '',
    brand.branch_phone?.trim() ? `Telp: ${brand.branch_phone.trim()}` : '',
  ].filter(Boolean);
  const contactHtml =
    contactParts.length > 0
      ? `<p class="med-sub" style="margin:2px 0 4px;">${escapeHtml(contactParts.join(' · '))}</p>`
      : '';

  return `
    <div style="display:flex;align-items:flex-start;gap:12px;">
      ${logoHtml}
      <div>
        <p class="med-brand">${escapeHtml(orgTitle)}</p>
        ${contactHtml}
        <h1 class="med-title">${titleHtml}</h1>
        ${subHtml}
      </div>
    </div>
  `;
}

function pageCssForPreset(preset: PrintFormatPreset): string {
  switch (preset) {
    case 'thermal-58':
      return `@page { size: 58mm auto; margin: 0; ${PAGE_MARGIN_BOX_RESET} } body { width: 58mm; padding: 2.5mm; font-family: ui-monospace, Menlo, monospace; font-size: 10px; line-height: 1.35; color: #111; }`;
    case 'thermal-80':
      return `@page { size: 80mm auto; margin: 0; ${PAGE_MARGIN_BOX_RESET} } body { width: 80mm; padding: 3.5mm; font-family: ui-monospace, Menlo, monospace; font-size: 11px; line-height: 1.4; color: #111; }`;
    case 'label-drug':
      return `@page { size: 60mm 40mm; margin: 0; ${PAGE_MARGIN_BOX_RESET} } body { width: 60mm; padding: 2.5mm; font-family: system-ui, -apple-system, sans-serif; font-size: 9.5px; line-height: 1.3; color: #111; }`;
    case 'a5':
      return `@page { size: A5 portrait; margin: 10mm; ${PAGE_MARGIN_BOX_RESET} } body { padding: 0; font-family: system-ui, -apple-system, sans-serif; font-size: 11.5px; line-height: 1.45; color: #14241B; }`;
    default:
      return `@page { size: A4 portrait; margin: 14mm; ${PAGE_MARGIN_BOX_RESET} } body { padding: 0; font-family: system-ui, -apple-system, sans-serif; font-size: 12.5px; line-height: 1.5; color: #14241B; }`;
  }
}

export function openPrintDocument(params: {
  title: string;
  preset: PrintFormatPreset;
  bodyHtml: string;
}): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0 auto; padding: 6px; background: #fff; }
    .hdr { text-align: center; border-bottom: 1px dashed #666; padding-bottom: 6px; margin-bottom: 8px; }
    .hdr h1 { margin: 0; font-size: 1.15em; }
    .hdr p { margin: 2px 0 0; font-size: 0.9em; color: #444; }
    .box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; margin-bottom: 10px; }
    .row { display: flex; justify-content: space-between; gap: 8px; margin: 2px 0; }
    .divider { border-top: 1px dashed #666; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; margin: 8px 0; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 5px 6px; text-align: left; }
    th { background: #f8fafc; font-weight: 600; }
    .right { text-align: right; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .muted { color: #555; font-size: 0.88em; }
    .badge { display: inline-block; border: 1px solid #1f5e43; color: #1f5e43; padding: 1px 6px; border-radius: 4px; font-size: 0.85em; font-weight: 600; }
    .sign-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 28px; text-align: center; }
    .sign-line { border-top: 1px solid #333; margin-top: 48px; padding-top: 4px; font-size: 0.9em; }
    ${pageCssForPreset(params.preset)}
  </style>
</head>
<body>
  ${params.bodyHtml}
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    window.setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 500);
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    const doc = iframe.contentDocument;
    if (!win) {
      cleanup();
      return;
    }

    let printed = false;
    const doPrint = () => {
      if (printed) return;
      printed = true;
      win.addEventListener('afterprint', cleanup, { once: true });
      win.focus();
      win.print();
      window.setTimeout(cleanup, 60_000);
    };

    const imgs = doc ? Array.from(doc.images) : [];
    const pending = imgs.filter((img) => !img.complete);
    if (pending.length === 0) {
      doPrint();
      return;
    }

    let remaining = pending.length;
    const safetyTimer = window.setTimeout(doPrint, 1200);
    const onImageSettled = () => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearTimeout(safetyTimer);
        doPrint();
      }
    };

    for (const img of pending) {
      img.addEventListener('load', onImageSettled, { once: true });
      img.addEventListener('error', onImageSettled, { once: true });
    }
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}

export function printThermalPosReceipt(receipt: {
  sale_number: string;
  completed_at?: string | null;
  org_name?: string | null;
  org_logo_url?: string | null;
  branch_name?: string | null;
  branch_code?: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  cashier_name?: string | null;
  customer_name?: string | null;
  payment_method?: string | null;
  voucher_code?: string | null;
  subtotal: string;
  discount_total: string;
  tax_total?: string | null;
  grand_total: string;
  cash_received?: string | null;
  change_amount?: string | null;
  currency_code?: string | null;
  lines: Array<{
    description: string;
    quantity: string;
    unit_price?: string;
    line_total: string;
  }>;
  width?: '58' | '80';
}) {
  const money = (val: string | number | null | undefined) =>
    formatPrintMoney(val, receipt.currency_code);
  const storeTitle = receipt.org_name?.trim() || receipt.branch_name?.trim() || 'Struk Penjualan';
  const safeLogoUrl = sanitizePrintImageUrl(receipt.org_logo_url);
  const logoHtml = safeLogoUrl
    ? `<img src="${escapeHtml(safeLogoUrl)}" alt="Logo ${escapeHtml(storeTitle)}" style="display:block;margin:0 auto 5px;max-height:42px;max-width:132px;object-fit:contain;" />`
    : '';
  const branchLine =
    receipt.branch_name && receipt.branch_name.trim() !== storeTitle
      ? `${receipt.branch_name}${receipt.branch_code ? ` (${receipt.branch_code})` : ''}`
      : receipt.branch_code
        ? `Cabang ${receipt.branch_code}`
        : '';

  const rows = receipt.lines
    .map((l) => {
      const qtyNum = Number(l.quantity);
      const unitDetail =
        l.unit_price !== undefined
          ? `<div class="muted" style="font-size:0.85em;">${qtyNum} × ${escapeHtml(money(l.unit_price))}</div>`
          : '';
      return `
        <div style="margin:3px 0;">
          <div class="row">
            <span>${escapeHtml(l.description)}${l.unit_price === undefined ? ` ×${qtyNum}` : ''}</span>
            <span class="right">${escapeHtml(money(l.line_total))}</span>
          </div>
          ${unitDetail}
        </div>
      `;
    })
    .join('');

  const discountLabel = receipt.voucher_code
    ? `Diskon (${escapeHtml(receipt.voucher_code)})`
    : 'Diskon';
  const taxNum = Number(receipt.tax_total ?? 0);
  const hasCashReceived =
    receipt.cash_received !== null &&
    receipt.cash_received !== undefined &&
    receipt.cash_received !== '' &&
    Number(receipt.cash_received) > 0;
  const hasChange =
    hasCashReceived &&
    receipt.change_amount !== null &&
    receipt.change_amount !== undefined &&
    receipt.change_amount !== '';

  openPrintDocument({
    title: `Struk POS ${receipt.sale_number}`,
    preset: receipt.width === '58' ? 'thermal-58' : 'thermal-80',
    bodyHtml: `
      <div class="hdr">
        ${logoHtml}
        <h1>${escapeHtml(storeTitle)}</h1>
        ${branchLine ? `<p class="bold">${escapeHtml(branchLine)}</p>` : ''}
        ${receipt.branch_address ? `<p>${escapeHtml(receipt.branch_address)}</p>` : ''}
        ${receipt.branch_phone ? `<p>Telp: ${escapeHtml(receipt.branch_phone)}</p>` : ''}
        <p style="margin-top:4px;">${escapeHtml(receipt.sale_number)}</p>
        ${receipt.completed_at ? `<p>${escapeHtml(new Date(receipt.completed_at).toLocaleString('id-ID'))}</p>` : ''}
      </div>
      <div style="margin-bottom:6px;">
        ${receipt.cashier_name ? `<div class="row"><span class="muted">Kasir</span><span>${escapeHtml(receipt.cashier_name)}</span></div>` : ''}
        <div class="row"><span class="muted">Pelanggan</span><span>${escapeHtml(receipt.customer_name || 'Pelanggan Walk-In')}</span></div>
        ${receipt.payment_method ? `<div class="row"><span class="muted">Metode</span><span>${escapeHtml(formatEnumLabel(receipt.payment_method))}</span></div>` : ''}
      </div>
      <div class="divider"></div>
      ${rows}
      <div class="divider"></div>
      <div class="row"><span>Subtotal</span><span class="right">${escapeHtml(money(receipt.subtotal))}</span></div>
      ${Number(receipt.discount_total) > 0 ? `<div class="row"><span>${discountLabel}</span><span class="right">-${escapeHtml(money(receipt.discount_total))}</span></div>` : ''}
      ${taxNum > 0 ? `<div class="row"><span>PPN / Pajak</span><span class="right">${escapeHtml(money(taxNum))}</span></div>` : ''}
      <div class="row bold" style="font-size:1.08em;margin-top:3px;"><span>TOTAL</span><span class="right">${escapeHtml(money(receipt.grand_total))}</span></div>
      ${hasCashReceived ? `<div class="row" style="margin-top:3px;"><span>Tunai Diterima</span><span class="right">${escapeHtml(money(receipt.cash_received))}</span></div>` : ''}
      ${hasChange ? `<div class="row bold"><span>Kembalian</span><span class="right">${escapeHtml(money(receipt.change_amount))}</span></div>` : ''}
      <div class="divider"></div>
      <p class="muted" style="text-align:center;">Terima kasih atas kunjungan Anda!</p>
    `,
  });
}

export function printInvoiceDocument(inv: {
  invoice_number: string;
  org_name?: string | null;
  org_logo_url?: string | null;
  branch_name?: string | null;
  branch_code?: string | null;
  branch_address?: string | null;
  branch_phone?: string | null;
  customer_name?: string | null;
  cashier_name?: string | null;
  payment_method?: string | null;
  voucher_code?: string | null;
  status: string;
  subtotal?: string;
  discount_total?: string;
  tax_total?: string;
  grand_total: string;
  amount_paid: string;
  currency_code?: string;
  created_at: string;
  lines?: Array<{
    description: string;
    quantity: string;
    unit_price: string;
    discount_amount?: string;
    tax_amount?: string;
    line_total: string;
  }>;
  preset?: 'a4' | 'a5';
}) {
  const money = (val: string | number | null | undefined) =>
    formatPrintMoney(val, inv.currency_code);
  const remaining = Math.max(0, Number(inv.grand_total) - Number(inv.amount_paid));
  const subtotalNum = Number(inv.subtotal ?? inv.grand_total);
  const discountNum = Number(inv.discount_total ?? 0);
  const taxNum = Number(inv.tax_total ?? 0);
  const grandNum = Number(inv.grand_total);
  const paidNum = Number(inv.amount_paid);
  const orgTitle = inv.org_name?.trim() || inv.branch_name?.trim() || 'Faktur Tagihan';
  const safeLogoUrl = sanitizePrintImageUrl(inv.org_logo_url);
  const logoHtml = safeLogoUrl
    ? `<img src="${escapeHtml(safeLogoUrl)}" alt="Logo ${escapeHtml(orgTitle)}" style="max-height:54px;max-width:140px;object-fit:contain;flex-shrink:0;" />`
    : '';
  const branchSubtitle = inv.branch_name
    ? `${inv.branch_name}${inv.branch_code ? ` (${inv.branch_code})` : ''}`
    : inv.branch_code
      ? `Cabang ${inv.branch_code}`
      : '';
  const customerDisplay = inv.customer_name?.trim() || 'Pelanggan Walk-In';
  const cashierDisplay = inv.cashier_name?.trim() || 'Kasir / Administrasi';
  const lines = inv.lines ?? [];

  const lineRowsHtml =
    lines.length > 0
      ? lines
          .map(
            (l, idx) => `
          <tr>
            <td class="muted">${idx + 1}</td>
            <td><strong>${escapeHtml(l.description)}</strong></td>
            <td class="right">${Number(l.quantity).toLocaleString('id-ID')}</td>
            <td class="right">${escapeHtml(money(l.unit_price))}</td>
            <td class="right bold">${escapeHtml(money(l.line_total))}</td>
          </tr>`,
          )
          .join('')
      : `<tr><td colspan="5" class="muted" style="text-align:center;padding:12px;">Rincian item faktur tidak tersedia.</td></tr>`;

  openPrintDocument({
    title: `Faktur ${inv.invoice_number}`,
    preset: inv.preset ?? 'a4',
    bodyHtml: `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:2px solid #1f5e43;padding-bottom:12px;margin-bottom:14px;">
        <div style="display:flex;align-items:flex-start;gap:12px;">
          ${logoHtml}
          <div>
            <h1 style="margin:0;font-size:19px;color:#14241B;">${escapeHtml(orgTitle)}</h1>
            ${branchSubtitle ? `<p class="bold" style="margin:3px 0 0;font-size:12px;color:#1f5e43;">${escapeHtml(branchSubtitle)}</p>` : ''}
            ${inv.branch_address ? `<p class="muted" style="margin:2px 0 0;">${escapeHtml(inv.branch_address)}</p>` : ''}
            ${inv.branch_phone ? `<p class="muted" style="margin:2px 0 0;">Telp / WA: ${escapeHtml(inv.branch_phone)}</p>` : ''}
          </div>
        </div>
        <div style="text-align:right;">
          <p class="bold" style="margin:0;font-size:16px;letter-spacing:0.04em;color:#1f5e43;">FAKTUR TAGIHAN</p>
          <p style="margin:3px 0 6px;font-family:ui-monospace,Menlo,monospace;font-size:12px;font-weight:700;">${escapeHtml(inv.invoice_number)}</p>
          <span class="badge">${escapeHtml(formatEnumLabel(inv.status))}</span>
        </div>
      </div>

      <div class="box" style="display:grid;grid-template-columns:1fr 1fr;gap:10px 20px;">
        <div>
          <div class="row"><span class="muted">No. Faktur</span><span class="bold" style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(inv.invoice_number)}</span></div>
          <div class="row"><span class="muted">Tanggal</span><span class="bold">${escapeHtml(new Date(inv.created_at).toLocaleString('id-ID'))}</span></div>
          <div class="row"><span class="muted">Status</span><span class="bold">${escapeHtml(formatEnumLabel(inv.status))}</span></div>
        </div>
        <div>
          <div class="row"><span class="muted">Pelanggan</span><span class="bold">${escapeHtml(customerDisplay)}</span></div>
          <div class="row"><span class="muted">Kasir / Petugas</span><span class="bold">${escapeHtml(cashierDisplay)}</span></div>
          <div class="row"><span class="muted">Metode Bayar</span><span class="bold">${escapeHtml(inv.payment_method ? formatEnumLabel(inv.payment_method) : '—')}</span></div>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th style="width:36px;">No</th>
            <th>Deskripsi</th>
            <th class="right" style="width:72px;">Qty</th>
            <th class="right" style="width:130px;">Harga Satuan</th>
            <th class="right" style="width:140px;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${lineRowsHtml}
        </tbody>
      </table>

      <div style="margin-left:auto;max-width:320px;margin-top:12px;border:1px solid #cbd5e1;border-radius:6px;padding:10px 12px;background:#f8fafc;">
        <div class="row"><span class="muted">Subtotal</span><span class="right">${escapeHtml(money(subtotalNum))}</span></div>
        ${
          discountNum > 0
            ? `<div class="row" style="color:#1f5e43;"><span>Diskon${inv.voucher_code ? ` (${escapeHtml(inv.voucher_code)})` : ''}</span><span class="right">-${escapeHtml(money(discountNum))}</span></div>`
            : ''
        }
        ${
          taxNum > 0
            ? `<div class="row"><span class="muted">PPN / Pajak</span><span class="right">${escapeHtml(money(taxNum))}</span></div>`
            : ''
        }
        <div class="divider"></div>
        <div class="row bold" style="font-size:14px;"><span>Total Tagihan</span><span class="right">${escapeHtml(money(grandNum))}</span></div>
        <div class="row"><span class="muted">Sudah Dibayar</span><span class="right">${escapeHtml(money(paidNum))}</span></div>
        <div class="row bold" style="margin-top:2px;color:${remaining > 0 ? '#b91c1c' : '#1f5e43'};"><span>Sisa Tagihan</span><span class="right">${escapeHtml(money(remaining))}</span></div>
      </div>

      <div class="sign-grid">
        <div>
          <p class="muted" style="margin:0;">Diterima Oleh,</p>
          <div class="sign-line">
            <div class="bold">${escapeHtml(customerDisplay)}</div>
            <div class="muted">Pelanggan</div>
          </div>
        </div>
        <div>
          <p class="muted" style="margin:0;">Diterbitkan Oleh,</p>
          <div class="sign-line">
            <div class="bold">${escapeHtml(cashierDisplay)}</div>
            <div class="muted">Kasir / Administrasi</div>
          </div>
        </div>
      </div>
    `,
  });
}

export function printDrugLabel(
  label: PrintClinicBranding & {
    pet_name: string;
    product_name: string;
    instructions: string;
    dosage_notes?: string | null;
    quantity: string;
    date_label?: string;
  },
) {
  const clinicTitle = label.org_name?.trim() || label.branch_name?.trim() || '';
  openPrintDocument({
    title: `Etiket Obat — ${label.pet_name}`,
    preset: 'label-drug',
    bodyHtml: `
      <div class="hdr">
        ${clinicTitle ? `<p class="bold" style="margin:0 0 2px;font-size:0.92em;">${escapeHtml(clinicTitle)}</p>` : ''}
        <h1>ETIKET OBAT VETERINER</h1>
        ${label.branch_phone?.trim() ? `<p>Telp: ${escapeHtml(label.branch_phone.trim())}</p>` : ''}
        <p>${escapeHtml(label.date_label ?? new Date().toLocaleDateString('id-ID'))}</p>
      </div>
      <div class="row"><span>Pasien:</span><span class="bold">${escapeHtml(label.pet_name)}</span></div>
      <div class="row"><span>Obat:</span><span class="bold">${escapeHtml(label.product_name)}</span></div>
      <div class="row"><span>Jumlah:</span><span>${Number(label.quantity)}</span></div>
      <div class="divider"></div>
      <p class="bold" style="margin:2px 0;">Aturan Pakai:</p>
      <p style="margin:0;">${escapeHtml(label.instructions)}</p>
      ${label.dosage_notes ? `<p class="muted" style="margin:2px 0 0;">Catatan: ${escapeHtml(label.dosage_notes)}</p>` : ''}
      <p class="muted" style="margin-top:4px;text-align:center;">KHUSUS HEWAN · JAUHKAN DARI ANAK-ANAK</p>
    `,
  });
}

export function printClinicalDocumentA4(
  doc: PrintClinicBranding & {
    heading: string;
    subtitle: string;
    rows: Array<{ label: string; value: string }>;
    bodyTitle?: string;
    bodyText?: string;
    signerLeft?: string;
    signerRight?: string;
  },
) {
  const clinicName = doc.org_name?.trim() || doc.branch_name?.trim() || '';
  const safeLogoUrl = sanitizePrintImageUrl(doc.org_logo_url);
  const logoHtml = safeLogoUrl
    ? `<img src="${escapeHtml(safeLogoUrl)}" alt="Logo ${escapeHtml(clinicName || doc.heading)}" style="max-height:46px;max-width:112px;object-fit:contain;flex-shrink:0;" />`
    : '';
  const contactLine = [
    doc.branch_name?.trim() && doc.branch_name.trim() !== clinicName ? doc.branch_name.trim() : '',
    doc.branch_address?.trim() || '',
    doc.branch_phone?.trim() ? `Telp: ${doc.branch_phone.trim()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const metaRows = doc.rows
    .map(
      (r) =>
        `<div class="row"><span class="muted">${escapeHtml(r.label)}</span><span class="bold">${escapeHtml(r.value)}</span></div>`,
    )
    .join('');
  openPrintDocument({
    title: doc.heading,
    preset: 'a4',
    bodyHtml: `
      <div class="hdr" style="text-align:left;border-bottom:2px solid #1f5e43;display:flex;align-items:flex-start;gap:12px;">
        ${logoHtml}
        <div>
          ${clinicName ? `<p class="bold" style="margin:0 0 2px;color:#1f5e43;font-size:0.9em;text-transform:uppercase;letter-spacing:0.06em;">${escapeHtml(clinicName)}</p>` : ''}
          ${contactLine ? `<p class="muted" style="margin:0 0 4px;">${escapeHtml(contactLine)}</p>` : ''}
          <h1>${escapeHtml(doc.heading)}</h1>
          <p>${escapeHtml(doc.subtitle)}</p>
        </div>
      </div>
      <div class="box">${metaRows}</div>
      ${
        doc.bodyText
          ? `<div class="box"><p class="bold" style="margin:0 0 6px;">${escapeHtml(doc.bodyTitle ?? 'Catatan Klinis')}</p><p style="margin:0;white-space:pre-wrap;">${escapeHtml(doc.bodyText)}</p></div>`
          : ''
      }
      <div class="sign-grid">
        <div><div class="sign-line">${escapeHtml(doc.signerLeft ?? 'Pemilik Hewan')}</div></div>
        <div><div class="sign-line">${escapeHtml(doc.signerRight ?? 'Dokter Hewan Pemeriksa')}</div></div>
      </div>
    `,
  });
}

export async function printBranchQrPoster(params: {
  branchName: string;
  orgName: string;
  targetUrl: string;
  mode: 'STORE' | 'REVIEW';
  address?: string | null;
  phone?: string | null;
  preset?: 'a4' | 'a5';
}): Promise<void> {
  const qrDataUrl = await QRCode.toDataURL(params.targetUrl, {
    width: 520,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: '#14241B', light: '#FFFFFF' },
  });
  const isReview = params.mode === 'REVIEW';
  const headline = isReview
    ? 'Puas dengan layanan kami? Beri Bintang 5 ★'
    : 'Scan QR untuk Booking 24/7, Belanja & Cek Promo';
  const subline = isReview
    ? 'Arahkan kamera HP Anda ke kode QR di bawah untuk menulis ulasan terverifikasi di Pawsnora.'
    : 'Pesan jadwal grooming, konsultasi dokter hewan, atau belanja pakan tanpa antre lewat HP.';
  const cleanUrl = params.targetUrl.replace(/^https?:\/\//, '');

  openPrintDocument({
    title: `Poster QR ${params.branchName} (${(params.preset ?? 'a5').toUpperCase()})`,
    preset: params.preset ?? 'a5',
    bodyHtml: `
      <style>
        body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .poster {
          border: 2px solid #1b4332;
          border-radius: 18px;
          overflow: hidden;
          background: #ffffff;
          text-align: center;
        }
        .poster-top {
          background: linear-gradient(135deg, #102a20, #1b4332);
          color: #f7f5f0;
          padding: 20px 18px 18px;
        }
        .poster-brand {
          display: inline-block;
          border: 1px solid rgba(216,243,220,0.45);
          background: rgba(216,243,220,0.14);
          color: #d8f3dc;
          border-radius: 999px;
          padding: 3px 12px;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
        }
        .poster-top h1 { margin: 10px 0 4px; font-size: 22px; line-height: 1.2; }
        .poster-top p { margin: 0; font-size: 12px; color: #d8f3dc; }
        .poster-body { padding: 18px 20px 20px; }
        .poster-cta { font-size: 16px; font-weight: 800; color: #14241B; margin: 0 0 6px; }
        .poster-sub { font-size: 11.5px; color: #475569; margin: 0 auto 14px; max-width: 340px; }
        .qr-wrap {
          display: inline-block;
          padding: 12px;
          border: 2px dashed #2d6a4f;
          border-radius: 16px;
          background: #ffffff;
        }
        .qr-wrap img { display: block; width: 210px; height: 210px; }
        .steps {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 8px;
          margin: 14px 0 12px;
          text-align: center;
          font-size: 10.5px;
          color: #334155;
        }
        .step-card {
          background: #f7f5f0;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          padding: 7px 6px;
        }
        .step-num { font-weight: 800; color: #1b4332; display: block; margin-bottom: 2px; }
        .poster-foot {
          border-top: 1px solid #e2e8f0;
          padding: 10px 16px;
          background: #f8fafc;
          font-size: 10.5px;
          color: #475569;
        }
        .poster-url { font-family: ui-monospace, Menlo, monospace; font-weight: 700; color: #1b4332; }
      </style>
      <div class="poster">
        <div class="poster-top">
          <span class="poster-brand">Mitra Resmi Pawsnora</span>
          <h1>${escapeHtml(params.branchName)}</h1>
          <p>${escapeHtml(params.orgName)}</p>
        </div>
        <div class="poster-body">
          <p class="poster-cta">${escapeHtml(headline)}</p>
          <p class="poster-sub">${escapeHtml(subline)}</p>
          <div class="qr-wrap">
            <img src="${qrDataUrl}" alt="Kode QR ${escapeHtml(params.branchName)}" />
          </div>
          <div class="steps">
            <div class="step-card"><span class="step-num">1. Buka Kamera</span>Arahkan kamera HP / Google Lens</div>
            <div class="step-card"><span class="step-num">2. Pindai QR</span>Ketuk tautan Pawsnora yang muncul</div>
            <div class="step-card"><span class="step-num">3. ${isReview ? 'Tulis Ulasan' : 'Booking / Belanja'}</span>${isReview ? 'Beri bintang & cerita singkat' : 'Langsung selesai tanpa antre'}</div>
          </div>
        </div>
        <div class="poster-foot">
          ${params.address ? `<div>${escapeHtml(params.address)}</div>` : ''}
          ${params.phone ? `<div>Telepon / WA: ${escapeHtml(params.phone)}</div>` : ''}
          <div class="poster-url" style="margin-top:4px;">${escapeHtml(cleanUrl)}</div>
        </div>
      </div>
    `,
  });
}

export function printSubscriptionReceiptDocument(inv: {
  invoice_number: string;
  order_id: string;
  payment_reference: string;
  provider?: string | null;
  plan_name: string;
  billing_interval: 'MONTHLY' | 'YEARLY';
  payment_method: string;
  currency_code?: string | null;
  base_amount: string;
  proration_credit: string;
  amount: string;
  status: string;
  issued_at: string;
  settled_at: string | null;
  organization_name: string;
  tax_registration_no: string | null;
  brandName?: string | null;
  tagline?: string | null;
  supportEmail?: string | null;
  siteUrl?: string | null;
}) {
  const isPaid = inv.status === 'SETTLEMENT';
  const docTitle = isPaid ? 'Kuitansi Resmi Langganan SaaS' : 'Invoice Tagihan Langganan SaaS';
  const statusMap: Record<string, string> = {
    SETTLEMENT: 'LUNAS (SETTLEMENT)',
    PENDING: 'MENUNGGU PEMBAYARAN',
    EXPIRED: 'KEDALUWARSA',
    CANCELLED: 'DIBATALKAN',
    DENY: 'DITOLAK',
  };
  const statusLabel = statusMap[inv.status] ?? formatEnumLabel(inv.status);
  const providerLabel = inv.provider ? formatEnumLabel(inv.provider) : 'CoolPay';
  const methodLabel = formatEnumLabel(inv.payment_method);
  const money = (val: string | number | null | undefined) =>
    formatPrintMoney(val, inv.currency_code);
  const baseNum = Number(inv.base_amount || inv.amount || 0);
  const prorationNum = Number(inv.proration_credit || 0);
  const netNum = Number(inv.amount || 0);
  const cycleLabel = inv.billing_interval === 'YEARLY' ? 'Tahunan (12 Bulan)' : 'Bulanan (30 Hari)';
  const brandName = inv.brandName?.trim() || 'Pawsnora';
  const tagline = inv.tagline?.trim() || 'Platform Manajemen Klinik Hewan, Petshop & Grooming';
  const resolvedSiteUrl = (inv.siteUrl?.trim() || getSiteUrl()).replace(/\/+$/, '');
  const supportEmail = inv.supportEmail?.trim() || '';
  const contactLine = [resolvedSiteUrl, supportEmail].filter(Boolean).join(' · ');

  openPrintDocument({
    title: `${docTitle} — ${inv.invoice_number}`,
    preset: 'a4',
    bodyHtml: `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1b4332;padding-bottom:14px;margin-bottom:16px;">
        <div>
          <h1 style="margin:0;font-size:20px;color:#1b4332;">${escapeHtml(brandName.toUpperCase())}</h1>
          <p class="muted" style="margin:2px 0 0;">${escapeHtml(tagline)}</p>
          ${contactLine ? `<p class="muted" style="margin:2px 0 0;">${escapeHtml(contactLine)}</p>` : ''}
        </div>
        <div style="text-align:right;">
          <div class="badge" style="font-size:11px;padding:3px 10px;">${escapeHtml(statusLabel)}</div>
          <p class="bold" style="margin:8px 0 2px;font-size:13px;">${escapeHtml(docTitle)}</p>
          <p class="muted" style="margin:0;font-family:ui-monospace,Menlo,monospace;">${escapeHtml(inv.invoice_number)}</p>
        </div>
      </div>

      <div class="box" style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
        <div>
          <p class="muted" style="margin:0 0 3px;text-transform:uppercase;font-size:10px;letter-spacing:0.06em;">Ditagihkan Kepada</p>
          <p class="bold" style="margin:0;font-size:13px;">${escapeHtml(inv.organization_name)}</p>
          ${inv.tax_registration_no ? `<p class="muted" style="margin:3px 0 0;">NPWP: ${escapeHtml(inv.tax_registration_no)}</p>` : ''}
        </div>
        <div style="text-align:right;">
          <p class="muted" style="margin:0 0 3px;">Tanggal Terbit: <strong style="color:#14241B;">${escapeHtml(new Date(inv.issued_at).toLocaleString('id-ID'))}</strong></p>
          ${inv.settled_at ? `<p class="muted" style="margin:2px 0;">Tanggal Lunas: <strong style="color:#14241B;">${escapeHtml(new Date(inv.settled_at).toLocaleString('id-ID'))}</strong></p>` : ''}
          <p class="muted" style="margin:2px 0;">Metode: <strong style="color:#14241B;">${escapeHtml(providerLabel)} · ${escapeHtml(methodLabel)}</strong></p>
          <p class="muted" style="margin:2px 0;font-family:ui-monospace,Menlo,monospace;">Ref: ${escapeHtml(inv.payment_reference)}</p>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Deskripsi Layanan</th>
            <th>Siklus</th>
            <th class="right">Jumlah</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Langganan ${escapeHtml(brandName)} — Paket ${escapeHtml(inv.plan_name)}</strong></td>
            <td>${escapeHtml(cycleLabel)}</td>
            <td class="right">${escapeHtml(money(baseNum))}</td>
          </tr>
          ${
            prorationNum > 0
              ? `<tr>
            <td style="color:#1b4332;">Kredit Prorata Sisa Masa Aktif Paket Sebelumnya</td>
            <td class="muted">Penyesuaian Upgrade</td>
            <td class="right" style="color:#1b4332;font-weight:600;">-${escapeHtml(money(prorationNum))}</td>
          </tr>`
              : ''
          }
        </tbody>
      </table>

      <div style="margin-left:auto;max-width:300px;margin-top:12px;">
        <div class="row"><span>Harga Paket</span><span class="right">${escapeHtml(money(baseNum))}</span></div>
        ${
          prorationNum > 0
            ? `<div class="row" style="color:#1b4332;"><span>Potongan Kredit Prorata</span><span class="right">-${escapeHtml(money(prorationNum))}</span></div>`
            : ''
        }
        <div class="divider"></div>
        <div class="row bold" style="font-size:15px;"><span>${isPaid ? 'TOTAL DIBAYAR' : 'TOTAL TAGIHAN'}</span><span class="right">${escapeHtml(money(netNum))}</span></div>
      </div>

      <p class="muted" style="margin-top:28px;border-top:1px solid #e2e8f0;padding-top:10px;text-align:center;">
        Dokumen ini diterbitkan secara elektronik oleh sistem penagihan ${escapeHtml(brandName)} dan sah tanpa tanda tangan basah.
      </p>
    `,
  });
}

function formatPrintDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return withTime
    ? d.toLocaleString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
}

const MEDICAL_A4_EXTRA_CSS = `
  <style>
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .med-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2.5px solid #1b4332;
      padding-bottom: 12px;
      margin-bottom: 14px;
    }
    .med-brand { font-size: 10px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #2d6a4f; margin: 0 0 2px; }
    .med-title { margin: 0; font-size: 18px; color: #14241B; line-height: 1.25; }
    .med-sub { margin: 3px 0 0; font-size: 11px; color: #475569; }
    .med-meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px 20px;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      background: #f8fafc;
      padding: 10px 14px;
      margin-bottom: 14px;
      break-inside: avoid;
    }
    .med-meta-item { display: flex; flex-direction: column; gap: 1px; }
    .med-meta-label { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; }
    .med-meta-val { font-size: 12px; font-weight: 600; color: #14241B; }
    .med-section { margin-bottom: 13px; break-inside: avoid; }
    .med-section-title {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #1b4332;
      border-bottom: 1px solid #d8f3dc;
      padding-bottom: 4px;
      margin: 0 0 8px;
    }
    .soap-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px; }
    .soap-card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 9px 11px;
      background: #fff;
      break-inside: avoid;
    }
    .soap-card h3 {
      margin: 0 0 5px;
      font-size: 11px;
      font-weight: 700;
      color: #1b4332;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .soap-card p { margin: 0; white-space: pre-wrap; font-size: 11.5px; color: #1e293b; min-height: 28px; }
    .med-box {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 13px;
      background: #fff;
      margin-bottom: 12px;
      break-inside: avoid;
    }
    .med-box-highlight {
      border: 1.5px solid #2d6a4f;
      border-radius: 8px;
      padding: 11px 14px;
      background: #f0fdf4;
      margin-bottom: 12px;
      break-inside: avoid;
    }
    .pill {
      display: inline-block;
      border: 1px solid #1b4332;
      background: #ecfdf5;
      color: #1b4332;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
    }
    .pill-muted {
      display: inline-block;
      border: 1px solid #cbd5e1;
      background: #f1f5f9;
      color: #334155;
      padding: 1px 6px;
      border-radius: 999px;
      font-size: 9.5px;
      font-weight: 600;
    }
    .med-foot {
      margin-top: 22px;
      border-top: 1px solid #e2e8f0;
      padding-top: 8px;
      font-size: 9.5px;
      color: #64748b;
      display: flex;
      justify-content: space-between;
    }
  </style>
`;

export function printEncounterSummaryA4(
  doc: PrintClinicBranding & {
    encounter_id: string;
    pet_name: string;
    species_name: string;
    owner_name?: string | null;
    author_name?: string | null;
    status_label: string;
    occurred_at: string;
    finalized_at?: string | null;
    finalization_note?: string | null;
    chief_complaint?: string | null;
    subjective?: string | null;
    objective?: string | null;
    assessment?: string | null;
    plan?: string | null;
    observations: Array<{
      code: string;
      display_name: string;
      value?: string | null;
      value_text?: string | null;
      unit?: string | null;
      observed_at: string;
    }>;
    diagnoses: Array<{
      code: string;
      display_name: string;
      certainty_label: string;
      is_primary: boolean;
      notes?: string | null;
    }>;
    procedures: Array<{
      code?: string | null;
      name: string;
      notes?: string | null;
      performed_at?: string | null;
    }>;
    treatment_plans?: Array<{
      title: string;
      status: string;
      estimated_total: string;
      currency_code: string;
      items: Array<{ description: string; quantity: string; estimated_price: string }>;
    }>;
    amendments?: Array<{
      amendment_type: string;
      target_section?: string | null;
      amended_content: string;
      reason: string;
      author_name?: string | null;
      created_at: string;
    }>;
  },
) {
  const obsHtml =
    doc.observations.length > 0
      ? `<table>
          <thead>
            <tr>
              <th>Parameter</th>
              <th>Kode</th>
              <th>Nilai</th>
              <th class="right">Waktu Observasi</th>
            </tr>
          </thead>
          <tbody>
            ${doc.observations
              .map(
                (o) => `<tr>
                  <td><strong>${escapeHtml(o.display_name)}</strong></td>
                  <td class="muted" style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(o.code)}</td>
                  <td><strong>${escapeHtml(o.value ?? o.value_text ?? '—')} ${escapeHtml(o.unit ?? '')}</strong></td>
                  <td class="right muted">${escapeHtml(formatPrintDate(o.observed_at, true))}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>`
      : `<p class="muted" style="margin:0;">Tidak ada catatan tanda vital / observasi.</p>`;

  const diagHtml =
    doc.diagnoses.length > 0
      ? `<table>
          <thead>
            <tr>
              <th>Kode</th>
              <th>Diagnosis</th>
              <th>Kepastian</th>
              <th>Keterangan</th>
            </tr>
          </thead>
          <tbody>
            ${doc.diagnoses
              .map(
                (d) => `<tr>
                  <td style="font-family:ui-monospace,Menlo,monospace;font-weight:600;">${escapeHtml(d.code)}</td>
                  <td>
                    <strong>${escapeHtml(d.display_name)}</strong>
                    ${d.is_primary ? ' <span class="pill">Utama</span>' : ''}
                  </td>
                  <td><span class="pill-muted">${escapeHtml(d.certainty_label)}</span></td>
                  <td class="muted">${escapeHtml(d.notes ?? '—')}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>`
      : `<p class="muted" style="margin:0;">Tidak ada diagnosis terstruktur tercatat.</p>`;

  const procHtml =
    doc.procedures.length > 0
      ? `<table>
          <thead>
            <tr>
              <th>Prosedur / Tindakan</th>
              <th>Catatan</th>
              <th class="right">Waktu</th>
            </tr>
          </thead>
          <tbody>
            ${doc.procedures
              .map(
                (p) => `<tr>
                  <td>
                    <strong>${escapeHtml(p.name)}</strong>
                    ${p.code ? `<span class="muted" style="margin-left:6px;font-family:ui-monospace,Menlo,monospace;">(${escapeHtml(p.code)})</span>` : ''}
                  </td>
                  <td class="muted">${escapeHtml(p.notes ?? '—')}</td>
                  <td class="right muted">${escapeHtml(formatPrintDate(p.performed_at, true))}</td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>`
      : `<p class="muted" style="margin:0;">Tidak ada prosedur / tindakan terlaksana.</p>`;

  const plans = doc.treatment_plans ?? [];
  const plansHtml =
    plans.length > 0
      ? `<div class="med-section">
          <h2 class="med-section-title">Rencana Terapi &amp; Estimasi</h2>
          ${plans
            .map(
              (tp) => `<div class="med-box">
                <div class="row">
                  <strong>${escapeHtml(tp.title)}</strong>
                  <span class="pill-muted">${escapeHtml(formatEnumLabel(tp.status))} · Est. ${escapeHtml(formatPrintMoney(tp.estimated_total || 0, tp.currency_code))}</span>
                </div>
                ${
                  tp.items.length > 0
                    ? `<ul style="margin:6px 0 0;padding-left:18px;font-size:11.5px;">
                        ${tp.items
                          .map(
                            (it) =>
                              `<li>${escapeHtml(it.description)} (×${Number(it.quantity)} · ${escapeHtml(formatPrintMoney(it.estimated_price || 0, tp.currency_code))})</li>`,
                          )
                          .join('')}
                      </ul>`
                    : ''
                }
              </div>`,
            )
            .join('')}
        </div>`
      : '';

  const amendments = doc.amendments ?? [];
  const amendmentsHtml =
    amendments.length > 0
      ? `<div class="med-section">
          <h2 class="med-section-title">Catatan Amandemen Medis (${amendments.length})</h2>
          ${amendments
            .map(
              (am) => `<div class="med-box">
                <div class="row">
                  <div>
                    <span class="pill-muted">${escapeHtml(formatEnumLabel(am.amendment_type))}</span>
                    ${am.target_section ? `<span class="pill-muted" style="margin-left:4px;">${escapeHtml(formatEnumLabel(am.target_section))}</span>` : ''}
                    <span class="muted" style="margin-left:6px;">oleh ${escapeHtml(am.author_name ?? 'Klinisi')}</span>
                  </div>
                  <span class="muted">${escapeHtml(formatPrintDate(am.created_at, true))}</span>
                </div>
                <p style="margin:6px 0 4px;white-space:pre-wrap;">${escapeHtml(am.amended_content)}</p>
                <p class="muted" style="margin:0;">Alasan: ${escapeHtml(am.reason)}</p>
              </div>`,
            )
            .join('')}
        </div>`
      : '';

  const clinicName = resolveClinicDisplayName(doc, 'Klinik Hewan');

  openPrintDocument({
    title: `Ringkasan Rekam Medis SOAP — ${doc.pet_name}`,
    preset: 'a4',
    bodyHtml: `
      ${MEDICAL_A4_EXTRA_CSS}
      <div class="med-header">
        ${renderMedicalHeaderLeft(
          doc,
          'Klinik Hewan',
          'RINGKASAN REKAM MEDIS (SOAP)',
          `<p class="med-sub">No. Kunjungan: <span style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(doc.encounter_id.slice(0, 8).toUpperCase())}</span></p>`,
        )}
        <div style="text-align:right;">
          <span class="pill">${escapeHtml(doc.status_label)}</span>
          <p class="med-sub" style="margin-top:6px;">Tanggal Kunjungan: <strong>${escapeHtml(formatPrintDate(doc.occurred_at, true))}</strong></p>
          ${doc.finalized_at ? `<p class="med-sub">Difinalisasi: ${escapeHtml(formatPrintDate(doc.finalized_at, true))}</p>` : ''}
        </div>
      </div>

      <div class="med-meta-grid">
        <div class="med-meta-item">
          <span class="med-meta-label">Pasien Hewan</span>
          <span class="med-meta-val">${escapeHtml(doc.pet_name)} (${escapeHtml(doc.species_name)})</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Pemilik Utama</span>
          <span class="med-meta-val">${escapeHtml(doc.owner_name ?? '—')}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Dokter Hewan Pemeriksa</span>
          <span class="med-meta-val">${escapeHtml(doc.author_name ?? '—')}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Cabang Layanan</span>
          <span class="med-meta-val">${escapeHtml(doc.branch_name ?? '—')}</span>
        </div>
        ${
          doc.chief_complaint
            ? `<div class="med-meta-item" style="grid-column:span 2;">
                <span class="med-meta-label">Keluhan Utama (Chief Complaint)</span>
                <span class="med-meta-val">${escapeHtml(doc.chief_complaint)}</span>
              </div>`
            : ''
        }
        ${
          doc.finalization_note
            ? `<div class="med-meta-item" style="grid-column:span 2;">
                <span class="med-meta-label">Catatan Finalisasi</span>
                <span class="med-meta-val">${escapeHtml(doc.finalization_note)}</span>
              </div>`
            : ''
        }
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Catatan Pemeriksaan SOAP</h2>
        <div class="soap-grid">
          <div class="soap-card">
            <h3>S — Subjective (Anamnesis)</h3>
            <p>${escapeHtml(doc.subjective?.trim() || '—')}</p>
          </div>
          <div class="soap-card">
            <h3>O — Objective (Pemeriksaan Fisik)</h3>
            <p>${escapeHtml(doc.objective?.trim() || '—')}</p>
          </div>
          <div class="soap-card">
            <h3>A — Assessment (Analisis &amp; Diagnosis)</h3>
            <p>${escapeHtml(doc.assessment?.trim() || '—')}</p>
          </div>
          <div class="soap-card">
            <h3>P — Plan (Rencana Terapi &amp; Edukasi)</h3>
            <p>${escapeHtml(doc.plan?.trim() || '—')}</p>
          </div>
        </div>
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Observasi &amp; Tanda Vital (${doc.observations.length})</h2>
        ${obsHtml}
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Diagnosis (${doc.diagnoses.length})</h2>
        ${diagHtml}
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Prosedur &amp; Tindakan Terlaksana (${doc.procedures.length})</h2>
        ${procHtml}
      </div>

      ${plansHtml}
      ${amendmentsHtml}

      <div class="sign-grid">
        <div>
          <p class="muted" style="margin:0;">Mengetahui,</p>
          <div class="sign-line">${escapeHtml(doc.owner_name || 'Pemilik Hewan / Wali')}</div>
        </div>
        <div>
          <p class="muted" style="margin:0;">Dokter Hewan Pemeriksa,</p>
          <div class="sign-line">${escapeHtml(doc.author_name || 'Dokter Hewan')}</div>
        </div>
      </div>

      <div class="med-foot">
        <span>${escapeHtml(clinicName)} — Rekam Medis Veteriner</span>
        <span>Dicetak pada ${escapeHtml(formatPrintDate(new Date().toISOString(), true))}</span>
      </div>
    `,
  });
}

export function printVaccinationCardA4(
  rec: PrintClinicBranding & {
    id: string;
    pet_name?: string | null;
    species_name?: string | null;
    owner_name?: string | null;
    vaccine_name: string;
    manufacturer?: string | null;
    batch_number?: string | null;
    dose_description?: string | null;
    administered_at: string;
    next_due_date?: string | null;
    administered_by_name?: string | null;
    notes?: string | null;
  },
) {
  const petName = rec.pet_name || 'Pasien Hewan';
  openPrintDocument({
    title: `Kartu Vaksinasi — ${petName} (${rec.vaccine_name})`,
    preset: 'a4',
    bodyHtml: `
      ${MEDICAL_A4_EXTRA_CSS}
      <div class="med-header">
        ${renderMedicalHeaderLeft(
          rec,
          'Klinik Hewan',
          'SERTIFIKAT &amp; KARTU VAKSINASI HEWAN',
          `<p class="med-sub">Buku Vaksin Digital Resmi · No. Reg: <span style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(rec.id.slice(0, 8).toUpperCase())}</span></p>`,
        )}
        <div style="text-align:right;">
          <span class="pill">TERCATAT RESMI</span>
          <p class="med-sub" style="margin-top:6px;">Tanggal Vaksin: <strong>${escapeHtml(formatPrintDate(rec.administered_at))}</strong></p>
        </div>
      </div>

      <div class="med-meta-grid">
        <div class="med-meta-item">
          <span class="med-meta-label">Nama Pasien Hewan</span>
          <span class="med-meta-val">${escapeHtml(petName)}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Spesies</span>
          <span class="med-meta-val">${escapeHtml(rec.species_name ?? '—')}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Pemilik Utama</span>
          <span class="med-meta-val">${escapeHtml(rec.owner_name ?? '—')}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Cabang Pelaksana</span>
          <span class="med-meta-val">${escapeHtml(rec.branch_name ?? '—')}</span>
        </div>
      </div>

      <div class="med-box-highlight">
        <div class="row" style="align-items:center;">
          <div>
            <span class="med-meta-label">Vaksin Diberikan</span>
            <p style="margin:2px 0 0;font-size:17px;font-weight:800;color:#14241B;">${escapeHtml(rec.vaccine_name)}</p>
          </div>
          <div style="text-align:right;">
            <span class="med-meta-label">Jadwal Booster Berikutnya</span>
            <p style="margin:2px 0 0;font-size:14px;font-weight:700;color:#1b4332;">${escapeHtml(rec.next_due_date ? formatPrintDate(rec.next_due_date) : 'Sesuai anjuran dokter')}</p>
          </div>
        </div>
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Detail Vaksinasi</h2>
        <table>
          <tbody>
            <tr>
              <td class="muted" style="width:36%;">Produsen / Merek</td>
              <td class="bold">${escapeHtml(rec.manufacturer || '—')}</td>
            </tr>
            <tr>
              <td class="muted">Nomor Batch / Lot</td>
              <td class="bold" style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(rec.batch_number || '—')}</td>
            </tr>
            <tr>
              <td class="muted">Dosis &amp; Rute Pemberian</td>
              <td class="bold">${escapeHtml(rec.dose_description || '—')}</td>
            </tr>
            <tr>
              <td class="muted">Tanggal &amp; Waktu Pemberian</td>
              <td class="bold">${escapeHtml(formatPrintDate(rec.administered_at, true))}</td>
            </tr>
            <tr>
              <td class="muted">Dokter / Vaksinator</td>
              <td class="bold">${escapeHtml(rec.administered_by_name || '—')}</td>
            </tr>
          </tbody>
        </table>
      </div>

      ${
        rec.notes
          ? `<div class="med-box">
              <p class="med-section-title" style="margin-bottom:6px;">Catatan Klinis Pasca-Vaksin</p>
              <p style="margin:0;white-space:pre-wrap;">${escapeHtml(rec.notes)}</p>
            </div>`
          : ''
      }

      <div class="sign-grid">
        <div>
          <p class="muted" style="margin:0;">Pemilik Hewan,</p>
          <div class="sign-line">${escapeHtml(rec.owner_name || 'Pemilik Hewan')}</div>
        </div>
        <div>
          <p class="muted" style="margin:0;">Dokter Hewan Vaksinator,</p>
          <div class="sign-line">${escapeHtml(rec.administered_by_name || 'Dokter Hewan')}</div>
        </div>
      </div>

      <div class="med-foot">
        <span>Simpan kartu vaksin ini dan bawa saat kunjungan booster berikutnya.</span>
        <span>Dicetak pada ${escapeHtml(formatPrintDate(new Date().toISOString(), true))}</span>
      </div>
    `,
  });
}

export function printReferralLetterA4(
  rec: PrintClinicBranding & {
    id: string;
    pet_name?: string | null;
    species_name?: string | null;
    owner_name?: string | null;
    referred_to_name: string;
    referred_to_clinic?: string | null;
    reason: string;
    clinical_summary: string;
    author_name?: string | null;
    created_at: string;
  },
) {
  const petName = rec.pet_name || 'Pasien Hewan';
  const clinicName = resolveClinicDisplayName(rec, 'Klinik Hewan');
  openPrintDocument({
    title: `Surat Rujukan Klinis — ${petName}`,
    preset: 'a4',
    bodyHtml: `
      ${MEDICAL_A4_EXTRA_CSS}
      <div class="med-header">
        ${renderMedicalHeaderLeft(
          rec,
          'Klinik Hewan',
          'SURAT RUJUKAN KLINIS VETERINER',
          `<p class="med-sub">No. Rujukan: <span style="font-family:ui-monospace,Menlo,monospace;">REF-${escapeHtml(rec.id.slice(0, 8).toUpperCase())}</span></p>`,
        )}
        <div style="text-align:right;">
          <span class="pill">RUJUKAN RESMI</span>
          <p class="med-sub" style="margin-top:6px;">Tanggal Terbit: <strong>${escapeHtml(formatPrintDate(rec.created_at))}</strong></p>
        </div>
      </div>

      <div class="med-box-highlight">
        <span class="med-meta-label">Kepada Yth. Dokter / Fasilitas Rujukan</span>
        <p style="margin:3px 0 0;font-size:15px;font-weight:700;color:#14241B;">${escapeHtml(rec.referred_to_name)}</p>
        ${rec.referred_to_clinic ? `<p style="margin:2px 0 0;font-size:12px;color:#1b4332;font-weight:600;">${escapeHtml(rec.referred_to_clinic)}</p>` : ''}
      </div>

      <div class="med-meta-grid">
        <div class="med-meta-item">
          <span class="med-meta-label">Pasien Hewan</span>
          <span class="med-meta-val">${escapeHtml(petName)}${rec.species_name ? ` (${escapeHtml(rec.species_name)})` : ''}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Pemilik Utama</span>
          <span class="med-meta-val">${escapeHtml(rec.owner_name ?? '—')}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Dokter Perujuk</span>
          <span class="med-meta-val">${escapeHtml(rec.author_name ?? '—')}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Cabang Asal</span>
          <span class="med-meta-val">${escapeHtml(rec.branch_name ?? '—')}</span>
        </div>
      </div>

      <div class="med-box">
        <p class="med-section-title" style="margin-bottom:6px;">Alasan Rujukan</p>
        <p style="margin:0;white-space:pre-wrap;font-weight:600;color:#14241B;">${escapeHtml(rec.reason)}</p>
      </div>

      <div class="med-box">
        <p class="med-section-title" style="margin-bottom:6px;">Ringkasan Klinis, Temuan &amp; Terapi Sebelumnya</p>
        <p style="margin:0;white-space:pre-wrap;">${escapeHtml(rec.clinical_summary)}</p>
      </div>

      <p class="muted" style="margin:10px 0 0;">
        Atas perhatian dan kerja sama sejawat dalam penanganan lanjutan pasien tersebut, kami ucapkan terima kasih.
      </p>

      <div class="sign-grid">
        <div>
          <p class="muted" style="margin:0;">Dokter Hewan Perujuk,</p>
          <div class="sign-line">${escapeHtml(rec.author_name || 'Dokter Hewan Perujuk')}</div>
        </div>
        <div>
          <p class="muted" style="margin:0;">Diterima oleh,</p>
          <div class="sign-line">${escapeHtml(rec.referred_to_name || 'Dokter Penerima Rujukan')}</div>
        </div>
      </div>

      <div class="med-foot">
        <span>${escapeHtml(clinicName)} — Dokumen rujukan medis (bersifat rahasia medis)</span>
        <span>Dicetak pada ${escapeHtml(formatPrintDate(new Date().toISOString(), true))}</span>
      </div>
    `,
  });
}

export function printDischargeSummaryA4(
  rec: PrintClinicBranding & {
    id: string;
    pet_name?: string | null;
    species_name?: string | null;
    owner_name?: string | null;
    diagnosis_summary: string;
    home_care_instructions: string;
    medication_summary?: string | null;
    follow_up_date?: string | null;
    author_name?: string | null;
    created_at: string;
  },
) {
  const petName = rec.pet_name || 'Pasien Hewan';
  openPrintDocument({
    title: `Ringkasan Pulang Pasien — ${petName}`,
    preset: 'a4',
    bodyHtml: `
      ${MEDICAL_A4_EXTRA_CSS}
      <div class="med-header">
        ${renderMedicalHeaderLeft(
          rec,
          'Klinik Hewan',
          'RINGKASAN PULANG PASIEN',
          `<p class="med-sub">Discharge Summary &amp; Panduan Perawatan di Rumah · No: <span style="font-family:ui-monospace,Menlo,monospace;">DSC-${escapeHtml(rec.id.slice(0, 8).toUpperCase())}</span></p>`,
        )}
        <div style="text-align:right;">
          <span class="pill">PANDUAN PULANG</span>
          <p class="med-sub" style="margin-top:6px;">Tanggal Terbit: <strong>${escapeHtml(formatPrintDate(rec.created_at))}</strong></p>
        </div>
      </div>

      <div class="med-meta-grid">
        <div class="med-meta-item">
          <span class="med-meta-label">Pasien Hewan</span>
          <span class="med-meta-val">${escapeHtml(petName)}${rec.species_name ? ` (${escapeHtml(rec.species_name)})` : ''}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Pemilik Utama</span>
          <span class="med-meta-val">${escapeHtml(rec.owner_name ?? '—')}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Dokter Penanggung Jawab</span>
          <span class="med-meta-val">${escapeHtml(rec.author_name ?? '—')}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Cabang Layanan</span>
          <span class="med-meta-val">${escapeHtml(rec.branch_name ?? '—')}</span>
        </div>
      </div>

      <div class="med-box-highlight">
        <div class="row" style="align-items:center;">
          <span class="med-meta-label" style="margin:0;">Jadwal Kontrol Ulang</span>
          <span style="font-size:14px;font-weight:800;color:#1b4332;">${escapeHtml(rec.follow_up_date ? formatPrintDate(rec.follow_up_date) : 'Sesuai kebutuhan / bila muncul gejala')}</span>
        </div>
      </div>

      <div class="med-box">
        <p class="med-section-title" style="margin-bottom:6px;">Ringkasan Diagnosis &amp; Kondisi Saat Pulang</p>
        <p style="margin:0;white-space:pre-wrap;">${escapeHtml(rec.diagnosis_summary)}</p>
      </div>

      ${
        rec.medication_summary
          ? `<div class="med-box">
              <p class="med-section-title" style="margin-bottom:6px;">Ringkasan Obat &amp; Jadwal Pemberian</p>
              <p style="margin:0;white-space:pre-wrap;">${escapeHtml(rec.medication_summary)}</p>
            </div>`
          : ''
      }

      <div class="med-box">
        <p class="med-section-title" style="margin-bottom:6px;">Instruksi Perawatan di Rumah &amp; Tanda Bahaya</p>
        <p style="margin:0;white-space:pre-wrap;">${escapeHtml(rec.home_care_instructions)}</p>
      </div>

      <div class="sign-grid">
        <div>
          <p class="muted" style="margin:0;">Penerima Instruksi / Pemilik,</p>
          <div class="sign-line">${escapeHtml(rec.owner_name || 'Pemilik Hewan')}</div>
        </div>
        <div>
          <p class="muted" style="margin:0;">Dokter Hewan Pemeriksa,</p>
          <div class="sign-line">${escapeHtml(rec.author_name || 'Dokter Hewan')}</div>
        </div>
      </div>

      <div class="med-foot">
        <span>Segera hubungi klinik bila hewan tampak lemas berat, muntah berulang, atau sesak napas.</span>
        <span>Dicetak pada ${escapeHtml(formatPrintDate(new Date().toISOString(), true))}</span>
      </div>
    `,
  });
}

export function printLabResultA4(
  order: PrintClinicBranding & {
    order_number: string;
    panel_name: string;
    pet_name: string;
    status_label: string;
    priority_label: string;
    created_at: string;
    verified_at?: string | null;
    verified_by_name?: string | null;
    ordered_by_name?: string | null;
    clinical_notes?: string | null;
    samples: Array<{ sample_type: string; barcode?: string | null; status: string }>;
    results: Array<{
      parameter_code: string;
      parameter_name: string;
      result_value: string;
      unit?: string | null;
      reference_range?: string | null;
      flag: string;
    }>;
  },
) {
  const flagBadge = (flag: string) => {
    if (flag === 'CRITICAL') {
      return `<span style="display:inline-block;padding:1px 7px;border-radius:999px;background:#fef2f2;border:1px solid #dc2626;color:#b91c1c;font-size:10px;font-weight:700;">KRITIS</span>`;
    }
    if (flag === 'HIGH' || flag === 'LOW') {
      return `<span style="display:inline-block;padding:1px 7px;border-radius:999px;background:#fffbeb;border:1px solid #d97706;color:#b45309;font-size:10px;font-weight:700;">${escapeHtml(flag === 'HIGH' ? 'TINGGI' : 'RENDAH')}</span>`;
    }
    return `<span class="pill-muted">Normal</span>`;
  };

  openPrintDocument({
    title: `Hasil Laboratorium ${order.order_number} — ${order.pet_name}`,
    preset: 'a4',
    bodyHtml: `
      ${MEDICAL_A4_EXTRA_CSS}
      <div class="med-header">
        ${renderMedicalHeaderLeft(
          order,
          'Laboratorium Veteriner',
          'HASIL PEMERIKSAAN LABORATORIUM',
          `<p class="med-sub">No. Order: <span style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(order.order_number)}</span> · Panel: <strong>${escapeHtml(order.panel_name)}</strong></p>`,
        )}
        <div style="text-align:right;">
          <span class="pill">${escapeHtml(order.status_label)}</span>
          <p class="med-sub" style="margin-top:6px;">Prioritas: <strong>${escapeHtml(order.priority_label)}</strong></p>
          ${order.verified_at ? `<p class="med-sub">Diverifikasi: ${escapeHtml(formatPrintDate(order.verified_at, true))}</p>` : ''}
        </div>
      </div>

      <div class="med-meta-grid">
        <div class="med-meta-item">
          <span class="med-meta-label">Pasien Hewan</span>
          <span class="med-meta-val">${escapeHtml(order.pet_name)}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Tanggal Permintaan</span>
          <span class="med-meta-val">${escapeHtml(formatPrintDate(order.created_at, true))}</span>
        </div>
        <div class="med-meta-item" style="grid-column:span 2;">
          <span class="med-meta-label">Sampel Terdaftar (${order.samples.length})</span>
          <span class="med-meta-val">${
            order.samples.length > 0
              ? order.samples
                  .map(
                    (s) =>
                      `${escapeHtml(s.sample_type)}${s.barcode ? ` (${escapeHtml(s.barcode)})` : ''}`,
                  )
                  .join(' · ')
              : '—'
          }</span>
        </div>
        ${
          order.clinical_notes
            ? `<div class="med-meta-item" style="grid-column:span 2;">
                <span class="med-meta-label">Catatan Klinis</span>
                <span class="med-meta-val">${escapeHtml(order.clinical_notes)}</span>
              </div>`
            : ''
        }
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Parameter Hasil Pemeriksaan (${order.results.length})</h2>
        ${
          order.results.length === 0
            ? `<p class="muted">Belum ada parameter hasil yang tercatat.</p>`
            : `<table>
                <thead>
                  <tr>
                    <th>Parameter</th>
                    <th>Kode</th>
                    <th>Hasil</th>
                    <th>Nilai Rujukan</th>
                    <th class="right">Interpretasi</th>
                  </tr>
                </thead>
                <tbody>
                  ${order.results
                    .map(
                      (r) => `<tr>
                        <td><strong>${escapeHtml(r.parameter_name)}</strong></td>
                        <td class="muted" style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(r.parameter_code)}</td>
                        <td><strong>${escapeHtml(r.result_value)}</strong> ${escapeHtml(r.unit ?? '')}</td>
                        <td class="muted">${escapeHtml(r.reference_range ?? '—')}</td>
                        <td class="right">${flagBadge(r.flag)}</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>`
        }
      </div>

      <div class="sign-grid">
        <div>
          <p class="muted" style="margin:0;">Analis Laboratorium,</p>
          <div class="sign-line">${escapeHtml(order.verified_by_name?.trim() || 'Petugas Laboratorium')}</div>
        </div>
        <div>
          <p class="muted" style="margin:0;">Dokter Hewan Penanggung Jawab,</p>
          <div class="sign-line">${escapeHtml(order.ordered_by_name?.trim() || 'Dokter Hewan Pemeriksa')}</div>
        </div>
      </div>

      <div class="med-foot">
        <span>Dokumen Hasil Laboratorium Veteriner Resmi</span>
        <span>Dicetak pada ${escapeHtml(formatPrintDate(new Date().toISOString(), true))}</span>
      </div>
    `,
  });
}

export function printPrescriptionSheetA4(
  rx: PrintClinicBranding & {
    prescription_number: string;
    pet_name: string;
    owner_name?: string | null;
    prescriber_name: string;
    pharmacist_name?: string | null;
    status_label: string;
    created_at: string;
    notes?: string | null;
    items: Array<{
      product_name: string;
      variant_name?: string | null;
      quantity: string;
      instructions: string;
      dosage_notes?: string | null;
    }>;
  },
) {
  openPrintDocument({
    title: `Resep Obat ${rx.prescription_number} — ${rx.pet_name}`,
    preset: 'a4',
    bodyHtml: `
      ${MEDICAL_A4_EXTRA_CSS}
      <div class="med-header">
        ${renderMedicalHeaderLeft(
          rx,
          'Farmasi Veteriner',
          'RESEP OBAT VETERINER (R/)',
          `<p class="med-sub">No. Resep: <span style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(rx.prescription_number)}</span></p>`,
        )}
        <div style="text-align:right;">
          <span class="pill">${escapeHtml(rx.status_label)}</span>
          <p class="med-sub" style="margin-top:6px;">Tanggal: <strong>${escapeHtml(formatPrintDate(rx.created_at, true))}</strong></p>
        </div>
      </div>

      <div class="med-meta-grid">
        <div class="med-meta-item">
          <span class="med-meta-label">Pasien Hewan</span>
          <span class="med-meta-val">${escapeHtml(rx.pet_name)}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Pemilik Hewan</span>
          <span class="med-meta-val">${escapeHtml(rx.owner_name ?? '—')}</span>
        </div>
        <div class="med-meta-item" style="grid-column:span 2;">
          <span class="med-meta-label">Dokter Hewan Penulis Resep</span>
          <span class="med-meta-val">${escapeHtml(rx.prescriber_name)}</span>
        </div>
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Daftar Obat Diresepkan (${rx.items.length})</h2>
        <table>
          <thead>
            <tr>
              <th>No.</th>
              <th>Nama Obat / Sediaan</th>
              <th class="right">Jumlah</th>
              <th>Aturan Pakai (Signa)</th>
            </tr>
          </thead>
          <tbody>
            ${rx.items
              .map(
                (it, idx) => `<tr>
                  <td>${idx + 1}</td>
                  <td>
                    <strong>R/ ${escapeHtml(it.product_name)}</strong>
                    ${it.variant_name && it.variant_name !== it.product_name ? `<div class="muted">${escapeHtml(it.variant_name)}</div>` : ''}
                  </td>
                  <td class="right"><strong>${Number(it.quantity)}</strong></td>
                  <td>
                    <div>${escapeHtml(it.instructions)}</div>
                    ${it.dosage_notes ? `<div class="muted">Catatan: ${escapeHtml(it.dosage_notes)}</div>` : ''}
                  </td>
                </tr>`,
              )
              .join('')}
          </tbody>
        </table>
      </div>

      ${
        rx.notes
          ? `<div class="med-box">
              <p class="med-section-title" style="margin-bottom:6px;">Catatan Tambahan Dokter</p>
              <p style="margin:0;white-space:pre-wrap;">${escapeHtml(rx.notes)}</p>
            </div>`
          : ''
      }

      <div class="sign-grid">
        <div>
          <p class="muted" style="margin:0;">Petugas Farmasi / Apoteker,</p>
          <div class="sign-line">${escapeHtml(rx.pharmacist_name?.trim() || 'Instalasi Farmasi')}</div>
        </div>
        <div>
          <p class="muted" style="margin:0;">Dokter Hewan Penulis Resep,</p>
          <div class="sign-line">${escapeHtml(rx.prescriber_name)}</div>
        </div>
      </div>

      <div class="med-foot">
        <span>OBAT KHUSUS HEWAN · Jauhkan dari jangkauan anak-anak</span>
        <span>Dicetak pada ${escapeHtml(formatPrintDate(new Date().toISOString(), true))}</span>
      </div>
    `,
  });
}

export function printCompoundingLabel(
  rec: PrintClinicBranding & {
    batch_code: string;
    formula_name: string;
    prepared_quantity: string;
    unit_label: string;
    beyond_use_date: string;
    notes?: string | null;
  },
) {
  const clinicTitle = rec.org_name?.trim() || rec.branch_name?.trim() || '';
  openPrintDocument({
    title: `Etiket Racikan ${rec.batch_code}`,
    preset: 'label-drug',
    bodyHtml: `
      <div class="hdr">
        ${clinicTitle ? `<p class="bold" style="margin:0 0 2px;font-size:0.92em;">${escapeHtml(clinicTitle)}</p>` : ''}
        <h1>ETIKET OBAT RACIKAN</h1>
        ${rec.branch_phone?.trim() ? `<p>Telp: ${escapeHtml(rec.branch_phone.trim())}</p>` : ''}
        <p style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(rec.batch_code)}</p>
      </div>
      <div class="row"><span>Racikan:</span><span class="bold">${escapeHtml(rec.formula_name)}</span></div>
      <div class="row"><span>Jumlah:</span><span>${escapeHtml(rec.prepared_quantity)} ${escapeHtml(rec.unit_label)}</span></div>
      <div class="row"><span>Batas Pakai (BUD):</span><span class="bold">${escapeHtml(rec.beyond_use_date)}</span></div>
      ${rec.notes ? `<div class="divider"></div><p class="muted" style="margin:0;">${escapeHtml(rec.notes)}</p>` : ''}
      <div class="divider"></div>
      <p class="muted" style="margin:0;text-align:center;">KHUSUS HEWAN · JANGAN GUNAKAN LEWAT BUD</p>
    `,
  });
}

export function printSurgeryReportA4(
  doc: PrintClinicBranding & {
    id: string;
    procedure_name: string;
    pet_name: string;
    status_label: string;
    scheduled_start_at: string;
    started_at?: string | null;
    completed_at?: string | null;
    surgeon_name?: string | null;
    anesthetist_name?: string | null;
    checklists: Array<{ phase: string; completed_at?: string | null }>;
    anesthesia_records: Array<{ protocol_summary: string; locked_at?: string | null }>;
    surgical_notes: Array<{ findings: string; steps: string }>;
    recovery_records: Array<{ summary: string }>;
  },
) {
  openPrintDocument({
    title: `Laporan Bedah — ${doc.procedure_name} (${doc.pet_name})`,
    preset: 'a4',
    bodyHtml: `
      ${MEDICAL_A4_EXTRA_CSS}
      <div class="med-header">
        ${renderMedicalHeaderLeft(
          doc,
          'Kamar Operasi Veteriner',
          'LAPORAN TINDAKAN BEDAH &amp; ANESTESI',
          `<p class="med-sub">No. Operasi: <span style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(doc.id.slice(0, 8).toUpperCase())}</span></p>`,
        )}
        <div style="text-align:right;">
          <span class="pill">${escapeHtml(doc.status_label)}</span>
          <p class="med-sub" style="margin-top:6px;">Jadwal: <strong>${escapeHtml(formatPrintDate(doc.scheduled_start_at, true))}</strong></p>
        </div>
      </div>

      <div class="med-meta-grid">
        <div class="med-meta-item">
          <span class="med-meta-label">Pasien Hewan</span>
          <span class="med-meta-val">${escapeHtml(doc.pet_name)}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Nama Tindakan / Prosedur</span>
          <span class="med-meta-val">${escapeHtml(doc.procedure_name)}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Waktu Mulai Operasi</span>
          <span class="med-meta-val">${escapeHtml(formatPrintDate(doc.started_at, true))}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Waktu Selesai &amp; Terkunci</span>
          <span class="med-meta-val">${escapeHtml(formatPrintDate(doc.completed_at, true))}</span>
        </div>
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Catatan Anestesi (${doc.anesthesia_records.length})</h2>
        ${
          doc.anesthesia_records.length === 0
            ? `<p class="muted">Tidak ada catatan anestesi.</p>`
            : doc.anesthesia_records
                .map(
                  (a) =>
                    `<div class="med-box"><p style="margin:0;white-space:pre-wrap;">${escapeHtml(a.protocol_summary)}</p></div>`,
                )
                .join('')
        }
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Temuan &amp; Langkah Operasi (${doc.surgical_notes.length})</h2>
        ${
          doc.surgical_notes.length === 0
            ? `<p class="muted">Tidak ada catatan langkah operasi.</p>`
            : doc.surgical_notes
                .map(
                  (n) => `<div class="med-box">
                    <p class="bold" style="margin:0 0 4px;">Temuan: ${escapeHtml(n.findings)}</p>
                    <p style="margin:0;white-space:pre-wrap;">Langkah: ${escapeHtml(n.steps)}</p>
                  </div>`,
                )
                .join('')
        }
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Catatan Pemulihan Pasca-Operasi (${doc.recovery_records.length})</h2>
        ${
          doc.recovery_records.length === 0
            ? `<p class="muted">Tidak ada catatan pemulihan.</p>`
            : doc.recovery_records
                .map(
                  (r) =>
                    `<div class="med-box"><p style="margin:0;white-space:pre-wrap;">${escapeHtml(r.summary)}</p></div>`,
                )
                .join('')
        }
      </div>

      <div class="sign-grid">
        <div>
          <p class="muted" style="margin:0;">Dokter Anestesi / Perawat Bedah,</p>
          <div class="sign-line">${escapeHtml(doc.anesthetist_name?.trim() || 'Tim Anestesi')}</div>
        </div>
        <div>
          <p class="muted" style="margin:0;">Dokter Bedah Utama,</p>
          <div class="sign-line">${escapeHtml(doc.surgeon_name?.trim() || 'Dokter Hewan Bedah')}</div>
        </div>
      </div>

      <div class="med-foot">
        <span>Laporan Tindakan Bedah Veteriner · Rekam Medis Permanen</span>
        <span>Dicetak pada ${escapeHtml(formatPrintDate(new Date().toISOString(), true))}</span>
      </div>
    `,
  });
}

export function printAdmissionSummaryA4(
  doc: PrintClinicBranding & {
    id: string;
    pet_name: string;
    status_label: string;
    acuity_label: string;
    admitted_at: string;
    reason: string;
    attending_doctor_name?: string | null;
    nurse_name?: string | null;
    monitorings: Array<{
      recorded_at: string;
      temperature_c?: string | null;
      heart_rate_bpm?: number | null;
      respiratory_rate_rpm?: number | null;
      pain_score?: number | null;
      notes?: string | null;
    }>;
    bed_assignments: Array<{
      bed_label: string;
      assigned_at: string;
      released_at?: string | null;
    }>;
  },
) {
  openPrintDocument({
    title: `Ringkasan Rawat Inap — ${doc.pet_name}`,
    preset: 'a4',
    bodyHtml: `
      ${MEDICAL_A4_EXTRA_CSS}
      <div class="med-header">
        ${renderMedicalHeaderLeft(
          doc,
          'Instalasi Rawat Inap',
          'RINGKASAN PERAWATAN RAWAT INAP',
          `<p class="med-sub">No. Rawat: <span style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(doc.id.slice(0, 8).toUpperCase())}</span></p>`,
        )}
        <div style="text-align:right;">
          <span class="pill">${escapeHtml(doc.status_label)}</span>
          <p class="med-sub" style="margin-top:6px;">Kondisi: <strong>${escapeHtml(doc.acuity_label)}</strong></p>
        </div>
      </div>

      <div class="med-meta-grid">
        <div class="med-meta-item">
          <span class="med-meta-label">Pasien Hewan</span>
          <span class="med-meta-val">${escapeHtml(doc.pet_name)}</span>
        </div>
        <div class="med-meta-item">
          <span class="med-meta-label">Tanggal Masuk</span>
          <span class="med-meta-val">${escapeHtml(formatPrintDate(doc.admitted_at, true))}</span>
        </div>
        <div class="med-meta-item" style="grid-column:span 2;">
          <span class="med-meta-label">Indikasi / Alasan Rawat Inap</span>
          <span class="med-meta-val">${escapeHtml(doc.reason)}</span>
        </div>
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Riwayat Pemantauan Tanda Vital (${doc.monitorings.length})</h2>
        ${
          doc.monitorings.length === 0
            ? `<p class="muted">Belum ada catatan pemantauan tanda vital.</p>`
            : `<table>
                <thead>
                  <tr>
                    <th>Waktu</th>
                    <th>Suhu (°C)</th>
                    <th>Nadi (bpm)</th>
                    <th>Napas (rpm)</th>
                    <th>Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  ${doc.monitorings
                    .map(
                      (m) => `<tr>
                        <td class="muted">${escapeHtml(formatPrintDate(m.recorded_at, true))}</td>
                        <td>${escapeHtml(m.temperature_c ?? '—')}</td>
                        <td>${escapeHtml(m.heart_rate_bpm ?? '—')}</td>
                        <td>${escapeHtml(m.respiratory_rate_rpm ?? '—')}</td>
                        <td>${escapeHtml(m.notes ?? '—')}</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>`
        }
      </div>

      <div class="med-section">
        <h2 class="med-section-title">Riwayat Penempatan Tempat Tidur (${doc.bed_assignments.length})</h2>
        ${
          doc.bed_assignments.length === 0
            ? `<p class="muted">Belum ada penempatan tempat tidur.</p>`
            : `<table>
                <thead>
                  <tr>
                    <th>Tempat Tidur / Kandang</th>
                    <th>Mulai</th>
                    <th>Selesai</th>
                  </tr>
                </thead>
                <tbody>
                  ${doc.bed_assignments
                    .map(
                      (b) => `<tr>
                        <td><strong>${escapeHtml(b.bed_label)}</strong></td>
                        <td class="muted">${escapeHtml(formatPrintDate(b.assigned_at, true))}</td>
                        <td class="muted">${b.released_at ? escapeHtml(formatPrintDate(b.released_at, true)) : 'Aktif'}</td>
                      </tr>`,
                    )
                    .join('')}
                </tbody>
              </table>`
        }
      </div>

      <div class="sign-grid">
        <div>
          <p class="muted" style="margin:0;">Perawat Rawat Inap,</p>
          <div class="sign-line">${escapeHtml(doc.nurse_name?.trim() || 'Perawat Veteriner')}</div>
        </div>
        <div>
          <p class="muted" style="margin:0;">Dokter Hewan Penanggung Jawab,</p>
          <div class="sign-line">${escapeHtml(doc.attending_doctor_name?.trim() || 'Dokter Hewan')}</div>
        </div>
      </div>

      <div class="med-foot">
        <span>Ringkasan Rawat Inap Veteriner</span>
        <span>Dicetak pada ${escapeHtml(formatPrintDate(new Date().toISOString(), true))}</span>
      </div>
    `,
  });
}

export function printControlledLogReportA4(
  doc: PrintClinicBranding & {
    pharmacist_name?: string | null;
    attending_doctor_name?: string | null;
    items: Array<{
      variant_name: string;
      action_type: string;
      batch_number?: string | null;
      quantity_delta: string;
      balance_after: string;
      occurred_at: string;
    }>;
  },
) {
  openPrintDocument({
    title: 'Laporan Buku Besar Mutasi Obat Terkontrol',
    preset: 'a4',
    bodyHtml: `
      ${MEDICAL_A4_EXTRA_CSS}
      <div class="med-header">
        ${renderMedicalHeaderLeft(
          doc,
          'Farmasi Veteriner',
          'BUKU BESAR MUTASI OBAT TERKONTROL',
          `<p class="med-sub">Laporan Pengeluaran Obat Narkotika / Psikotropika / OOT</p>`,
        )}
        <div style="text-align:right;">
          <span class="pill">${doc.items.length} MUTASI</span>
          <p class="med-sub" style="margin-top:6px;">Tanggal Cetak: <strong>${escapeHtml(formatPrintDate(new Date().toISOString()))}</strong></p>
        </div>
      </div>

      <table>
        <thead>
          <tr>
            <th>Waktu</th>
            <th>Obat / Varian</th>
            <th>Jenis Aksi</th>
            <th>No. Batch</th>
            <th class="right">Mutasi</th>
            <th class="right">Saldo Akhir</th>
          </tr>
        </thead>
        <tbody>
          ${doc.items
            .map(
              (c) => `<tr>
                <td class="muted">${escapeHtml(formatPrintDate(c.occurred_at, true))}</td>
                <td><strong>${escapeHtml(c.variant_name)}</strong></td>
                <td>${escapeHtml(formatEnumLabel(c.action_type))}</td>
                <td class="muted" style="font-family:ui-monospace,Menlo,monospace;">${escapeHtml(c.batch_number ?? '—')}</td>
                <td class="right" style="font-family:ui-monospace,Menlo,monospace;color:#b91c1c;font-weight:700;">${escapeHtml(c.quantity_delta)}</td>
                <td class="right" style="font-family:ui-monospace,Menlo,monospace;font-weight:700;">${Number(c.balance_after)}</td>
              </tr>`,
            )
            .join('')}
        </tbody>
      </table>

      <div class="sign-grid">
        <div>
          <p class="muted" style="margin:0;">Penanggung Jawab Farmasi,</p>
          <div class="sign-line">${escapeHtml(doc.pharmacist_name?.trim() || 'Apoteker / Farmasis')}</div>
        </div>
        <div>
          <p class="muted" style="margin:0;">Mengetahui Kepala Klinik,</p>
          <div class="sign-line">${escapeHtml(doc.attending_doctor_name?.trim() || 'Dokter Hewan Penanggung Jawab')}</div>
        </div>
      </div>

      <div class="med-foot">
        <span>Dokumen Audit Obat Terkontrol Veteriner</span>
        <span>Dicetak pada ${escapeHtml(formatPrintDate(new Date().toISOString(), true))}</span>
      </div>
    `,
  });
}
