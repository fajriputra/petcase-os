export type PrintFormatPreset = 'thermal-58' | 'thermal-80' | 'label-drug' | 'a4' | 'a5';

function escapeHtml(raw: string | number | null | undefined): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pageCssForPreset(preset: PrintFormatPreset): string {
  switch (preset) {
    case 'thermal-58':
      return `@page { size: 58mm auto; margin: 2mm; } body { width: 54mm; font-family: ui-monospace, Menlo, monospace; font-size: 10px; line-height: 1.35; color: #111; }`;
    case 'thermal-80':
      return `@page { size: 80mm auto; margin: 3mm; } body { width: 74mm; font-family: ui-monospace, Menlo, monospace; font-size: 11px; line-height: 1.4; color: #111; }`;
    case 'label-drug':
      return `@page { size: 60mm 40mm; margin: 2mm; } body { width: 56mm; font-family: system-ui, -apple-system, sans-serif; font-size: 9.5px; line-height: 1.3; color: #111; }`;
    case 'a5':
      return `@page { size: A5 portrait; margin: 10mm; } body { font-family: system-ui, -apple-system, sans-serif; font-size: 11.5px; line-height: 1.45; color: #14241B; }`;
    default:
      return `@page { size: A4 portrait; margin: 14mm; } body { font-family: system-ui, -apple-system, sans-serif; font-size: 12.5px; line-height: 1.5; color: #14241B; }`;
  }
}

export function openPrintDocument(params: {
  title: string;
  preset: PrintFormatPreset;
  bodyHtml: string;
}): void {
  if (typeof window === 'undefined') return;
  const win = window.open('', '_blank', 'width=840,height=680');
  if (!win) {
    window.print();
    return;
  }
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
  <script>window.onload = function(){ window.focus(); window.print(); };</script>
</body>
</html>`;
  win.document.open();
  win.document.write(html);
  win.document.close();
}

export function printThermalPosReceipt(receipt: {
  sale_number: string;
  completed_at?: string | null;
  subtotal: string;
  discount_total: string;
  grand_total: string;
  lines: Array<{ description: string; quantity: string; line_total: string }>;
  width?: '58' | '80';
}) {
  const rows = receipt.lines
    .map(
      (l) =>
        `<div class="row"><span>${escapeHtml(l.description)} ×${Number(l.quantity)}</span><span class="right">Rp ${Number(l.line_total).toLocaleString('id-ID')}</span></div>`,
    )
    .join('');
  openPrintDocument({
    title: `Struk POS ${receipt.sale_number}`,
    preset: receipt.width === '58' ? 'thermal-58' : 'thermal-80',
    bodyHtml: `
      <div class="hdr">
        <h1>PetCare OS</h1>
        <p>Struk Penjualan Kasir</p>
        <p>${escapeHtml(receipt.sale_number)}</p>
        ${receipt.completed_at ? `<p>${escapeHtml(new Date(receipt.completed_at).toLocaleString('id-ID'))}</p>` : ''}
      </div>
      ${rows}
      <div class="divider"></div>
      <div class="row"><span>Subtotal</span><span class="right">Rp ${Number(receipt.subtotal).toLocaleString('id-ID')}</span></div>
      ${Number(receipt.discount_total) > 0 ? `<div class="row"><span>Diskon</span><span class="right">-Rp ${Number(receipt.discount_total).toLocaleString('id-ID')}</span></div>` : ''}
      <div class="row bold"><span>TOTAL</span><span class="right">Rp ${Number(receipt.grand_total).toLocaleString('id-ID')}</span></div>
      <div class="divider"></div>
      <p class="muted" style="text-align:center;">Terima kasih atas kunjungan Anda!</p>
    `,
  });
}

export function printInvoiceDocument(inv: {
  invoice_number: string;
  customer_name?: string | null;
  status: string;
  grand_total: string;
  amount_paid: string;
  currency_code?: string;
  created_at: string;
  preset?: 'a4' | 'a5';
}) {
  const remaining = Math.max(0, Number(inv.grand_total) - Number(inv.amount_paid));
  openPrintDocument({
    title: `Faktur ${inv.invoice_number}`,
    preset: inv.preset ?? 'a4',
    bodyHtml: `
      <div class="hdr" style="text-align:left;border-bottom:2px solid #1f5e43;">
        <div class="row">
          <div>
            <h1>FAKTUR TAGIHAN</h1>
            <p>No. ${escapeHtml(inv.invoice_number)}</p>
          </div>
          <div class="right">
            <span class="badge">${escapeHtml(inv.status)}</span>
            <p class="muted">${escapeHtml(new Date(inv.created_at).toLocaleString('id-ID'))}</p>
          </div>
        </div>
      </div>
      <div class="box">
        <div class="row"><span>Pelanggan</span><span class="bold">${escapeHtml(inv.customer_name ?? 'Pelanggan Walk-In')}</span></div>
        <div class="row"><span>Total Tagihan</span><span class="bold right">Rp ${Number(inv.grand_total).toLocaleString('id-ID')}</span></div>
        <div class="row"><span>Sudah Dibayar</span><span class="right">Rp ${Number(inv.amount_paid).toLocaleString('id-ID')}</span></div>
        <div class="row bold"><span>Sisa Tagihan</span><span class="right">Rp ${remaining.toLocaleString('id-ID')}</span></div>
      </div>
      <div class="sign-grid">
        <div><div class="sign-line">Pelanggan</div></div>
        <div><div class="sign-line">Kasir / Administrasi</div></div>
      </div>
    `,
  });
}

export function printDrugLabel(label: {
  pet_name: string;
  product_name: string;
  instructions: string;
  dosage_notes?: string | null;
  quantity: string;
  date_label?: string;
}) {
  openPrintDocument({
    title: `Etiket Obat — ${label.pet_name}`,
    preset: 'label-drug',
    bodyHtml: `
      <div class="hdr">
        <h1>ETIKET OBAT VETERINER</h1>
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

export function printClinicalDocumentA4(doc: {
  heading: string;
  subtitle: string;
  rows: Array<{ label: string; value: string }>;
  bodyTitle?: string;
  bodyText?: string;
  signerLeft?: string;
  signerRight?: string;
}) {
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
      <div class="hdr" style="text-align:left;border-bottom:2px solid #1f5e43;">
        <h1>${escapeHtml(doc.heading)}</h1>
        <p>${escapeHtml(doc.subtitle)}</p>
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
