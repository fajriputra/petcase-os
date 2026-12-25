import QRCode from 'qrcode';
import { formatEnumLabel } from './format';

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
        <h1>Pawsnora</h1>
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
            <span class="badge">${escapeHtml(formatEnumLabel(inv.status))}</span>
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
  plan_name: string;
  billing_interval: 'MONTHLY' | 'YEARLY';
  payment_method: string;
  base_amount: string;
  proration_credit: string;
  amount: string;
  status: string;
  issued_at: string;
  settled_at: string | null;
  organization_name: string;
  tax_registration_no: string | null;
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
  const methodLabel = formatEnumLabel(inv.payment_method);
  const baseNum = Math.round(Number(inv.base_amount || inv.amount));
  const prorationNum = Math.round(Number(inv.proration_credit || 0));
  const netNum = Math.round(Number(inv.amount || 0));
  const cycleLabel = inv.billing_interval === 'YEARLY' ? 'Tahunan (12 Bulan)' : 'Bulanan (30 Hari)';

  openPrintDocument({
    title: `${docTitle} — ${inv.invoice_number}`,
    preset: 'a4',
    bodyHtml: `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1b4332;padding-bottom:14px;margin-bottom:16px;">
        <div>
          <h1 style="margin:0;font-size:20px;color:#1b4332;">PAWSNORA</h1>
          <p class="muted" style="margin:2px 0 0;">Platform Manajemen Klinik Hewan, Petshop &amp; Grooming</p>
          <p class="muted" style="margin:2px 0 0;">https://pawsnora.com · hellopawsnora@gmail.com</p>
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
          <p class="muted" style="margin:2px 0;">Metode: <strong style="color:#14241B;">Midtrans · ${escapeHtml(methodLabel)}</strong></p>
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
            <td><strong>Langganan Pawsnora — Paket ${escapeHtml(inv.plan_name)}</strong></td>
            <td>${escapeHtml(cycleLabel)}</td>
            <td class="right">Rp ${baseNum.toLocaleString('id-ID')}</td>
          </tr>
          ${
            prorationNum > 0
              ? `<tr>
            <td style="color:#1b4332;">Kredit Prorata Sisa Masa Aktif Paket Sebelumnya</td>
            <td class="muted">Penyesuaian Upgrade</td>
            <td class="right" style="color:#1b4332;font-weight:600;">-Rp ${prorationNum.toLocaleString('id-ID')}</td>
          </tr>`
              : ''
          }
        </tbody>
      </table>

      <div style="margin-left:auto;max-width:300px;margin-top:12px;">
        <div class="row"><span>Harga Paket</span><span class="right">Rp ${baseNum.toLocaleString('id-ID')}</span></div>
        ${
          prorationNum > 0
            ? `<div class="row" style="color:#1b4332;"><span>Potongan Kredit Prorata</span><span class="right">-Rp ${prorationNum.toLocaleString('id-ID')}</span></div>`
            : ''
        }
        <div class="divider"></div>
        <div class="row bold" style="font-size:15px;"><span>${isPaid ? 'TOTAL DIBAYAR' : 'TOTAL TAGIHAN'}</span><span class="right">Rp ${netNum.toLocaleString('id-ID')}</span></div>
      </div>

      <p class="muted" style="margin-top:28px;border-top:1px solid #e2e8f0;padding-top:10px;text-align:center;">
        Dokumen ini diterbitkan secara elektronik oleh sistem penagihan Pawsnora dan sah tanpa tanda tangan basah.
      </p>
    `,
  });
}
