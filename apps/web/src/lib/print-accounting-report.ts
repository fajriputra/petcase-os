import { formatEnumLabel, formatMoney } from './format';

function escapeHtml(raw: string | number | null | undefined): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateLabel(isoDate: string | null | undefined): string {
  if (!isoDate) return 'Semua Periode';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function formatPeriodRangeLabel(fromDate: string | null | undefined, toDate: string | null | undefined): string {
  if (!fromDate && !toDate) return 'Semua Periode (Akumulatif)';
  if (fromDate && toDate) return `${formatDateLabel(fromDate)} s/d ${formatDateLabel(toDate)}`;
  if (fromDate) return `Mulai ${formatDateLabel(fromDate)}`;
  return `Sampai ${formatDateLabel(toDate)}`;
}

function buildReportShellHtml(params: {
  title: string;
  orgName: string;
  reportName: string;
  periodLabel: string;
  currencyCode?: string;
  preparedByName?: string | null;
  approvedByName?: string | null;
  statusBadge?: { label: string; ok: boolean };
  bodyHtml: string;
}): string {
  const currency = params.currencyCode?.trim().toUpperCase() || 'IDR';
  const currencyLabel = currency === 'IDR' ? 'IDR (Rupiah)' : currency;
  const printedAt = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 14mm;
      @top-left { content: none; }
      @top-center { content: none; }
      @top-right { content: none; }
      @bottom-left { content: none; }
      @bottom-center { content: none; }
      @bottom-right { content: none; }
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #14241B;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      font-size: 11.5px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .report-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      border-bottom: 2px solid #1b4332;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .org-kicker {
      margin: 0 0 2px;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #2d6a4f;
    }
    .report-title {
      margin: 0;
      font-size: 18px;
      font-weight: 700;
      color: #14241B;
      line-height: 1.25;
    }
    .report-meta {
      margin: 3px 0 0;
      font-size: 11px;
      color: #475569;
    }
    .badge {
      display: inline-block;
      border-radius: 999px;
      padding: 3px 10px;
      font-size: 10px;
      font-weight: 700;
    }
    .badge-ok {
      border: 1px solid #15803d;
      background: #ecfdf5;
      color: #15803d;
    }
    .badge-danger {
      border: 1px solid #b91c1c;
      background: #fef2f2;
      color: #b91c1c;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin-bottom: 14px;
      break-inside: avoid;
    }
    .kpi-grid-4 {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 14px;
      break-inside: avoid;
    }
    .kpi-card {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 9px 11px;
      background: #f8fafc;
    }
    .kpi-card-accent {
      border: 1.5px solid #1b4332;
      background: #f0fdf4;
    }
    .kpi-label {
      margin: 0 0 3px;
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #64748b;
    }
    .kpi-value {
      margin: 0;
      font-size: 14px;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: #14241B;
    }
    .kpi-sub {
      margin: 2px 0 0;
      font-size: 10px;
      color: #475569;
    }
    .section {
      margin-bottom: 14px;
    }
    .section-title {
      margin: 0 0 6px;
      padding-bottom: 4px;
      border-bottom: 1px solid #d8f3dc;
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #1b4332;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    th, td {
      border-bottom: 1px solid #e2e8f0;
      padding: 5.5px 7px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #f8fafc;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #475569;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1.5px solid #cbd5e1;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }
    .right {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .subtotal-row td {
      background: #f8fafc;
      font-weight: 700;
      border-top: 1.5px solid #cbd5e1;
      border-bottom: 1.5px solid #cbd5e1;
    }
    .grand-row td {
      background: #ecfdf5;
      color: #1b4332;
      font-weight: 700;
      font-size: 12px;
      border-top: 2px solid #1b4332;
      border-bottom: 2px solid #1b4332;
    }
    .empty-row {
      text-align: center;
      color: #64748b;
      font-style: italic;
      padding: 10px;
    }
    .sign-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      margin-top: 24px;
      text-align: center;
      break-inside: avoid;
    }
    .sign-line {
      border-top: 1px solid #334155;
      margin-top: 46px;
      padding-top: 5px;
      font-size: 10.5px;
      color: #334155;
    }
    .report-footer {
      margin-top: 18px;
      border-top: 1px solid #e2e8f0;
      padding-top: 7px;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <div class="report-header">
    <div>
      <p class="org-kicker">${escapeHtml(params.orgName)}</p>
      <h1 class="report-title">${escapeHtml(params.reportName)}</h1>
      <p class="report-meta">Periode: <strong>${escapeHtml(params.periodLabel)}</strong></p>
    </div>
    <div style="text-align:right;">
      ${
        params.statusBadge
          ? `<span class="badge ${params.statusBadge.ok ? 'badge-ok' : 'badge-danger'}">${escapeHtml(params.statusBadge.label)}</span>`
          : ''
      }
      <p class="report-meta" style="margin-top:6px;">Dicetak: ${escapeHtml(printedAt)}</p>
      <p class="report-meta">Mata Uang: ${escapeHtml(currencyLabel)}</p>
    </div>
  </div>
  ${params.bodyHtml}
  <div class="sign-grid">
    <div><div class="sign-line">${
      params.preparedByName?.trim()
        ? `<strong>${escapeHtml(params.preparedByName.trim())}</strong><br />Disusun Oleh (Akuntan / Keuangan)`
        : 'Disusun Oleh (Akuntan / Keuangan)'
    }</div></div>
    <div><div class="sign-line">${
      params.approvedByName?.trim()
        ? `<strong>${escapeHtml(params.approvedByName.trim())}</strong><br />Disetujui Oleh (Pimpinan / Pemilik)`
        : 'Disetujui Oleh (Pimpinan / Pemilik)'
    }</div></div>
  </div>
  <div class="report-footer">
    <span>${escapeHtml(params.orgName)} — Laporan Akuntansi Resmi</span>
    <span>Berbasis jurnal buku besar berstatus Diposting (PSAK)</span>
  </div>
</body>
</html>`;
}

function triggerHiddenIframePrint(html: string): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 500);
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    win.addEventListener('afterprint', cleanup, { once: true });
    win.focus();
    win.print();
    window.setTimeout(cleanup, 60_000);
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}

export function printProfitLossReportA4(params: {
  orgName: string;
  fromDate?: string | null;
  toDate?: string | null;
  currencyCode?: string;
  preparedByName?: string | null;
  approvedByName?: string | null;
  revenues: ReadonlyArray<{ account_code: string; account_name: string; amount: string }>;
  expenses: ReadonlyArray<{ account_code: string; account_name: string; amount: string }>;
  totalRevenue: string;
  totalExpense: string;
  netIncome: string;
}): void {
  const currency = params.currencyCode?.trim().toUpperCase() || 'IDR';
  const money = (amount: string | number) => formatMoney(String(amount), currency);
  const revNum = Number(params.totalRevenue) || 0;
  const netNum = Number(params.netIncome) || 0;
  const marginPct = revNum > 0 ? ((netNum / revNum) * 100).toFixed(1) : '0.0';

  const renderRows = (
    rows: ReadonlyArray<{ account_code: string; account_name: string; amount: string }>,
    emptyLabel: string,
  ) =>
    rows.length === 0
      ? `<tr><td colspan="3" class="empty-row">${escapeHtml(emptyLabel)}</td></tr>`
      : rows
          .map(
            (r) => `<tr>
              <td class="mono" style="width:90px;">${escapeHtml(r.account_code)}</td>
              <td>${escapeHtml(r.account_name)}</td>
              <td class="right mono">${escapeHtml(money(r.amount))}</td>
            </tr>`,
          )
          .join('');

  const html = buildReportShellHtml({
    title: `Laporan Laba Rugi — ${params.orgName}`,
    orgName: params.orgName,
    reportName: 'LAPORAN LABA RUGI (PROFIT & LOSS)',
    periodLabel: formatPeriodRangeLabel(params.fromDate, params.toDate),
    currencyCode: currency,
    preparedByName: params.preparedByName,
    approvedByName: params.approvedByName,
    bodyHtml: `
      <div class="kpi-grid">
        <div class="kpi-card">
          <p class="kpi-label">Total Pendapatan</p>
          <p class="kpi-value">${escapeHtml(money(params.totalRevenue))}</p>
        </div>
        <div class="kpi-card">
          <p class="kpi-label">Total Beban</p>
          <p class="kpi-value">${escapeHtml(money(params.totalExpense))}</p>
        </div>
        <div class="kpi-card kpi-card-accent">
          <p class="kpi-label">Laba / Rugi Bersih</p>
          <p class="kpi-value">${escapeHtml(money(params.netIncome))}</p>
          <p class="kpi-sub">Margin Bersih: ${escapeHtml(marginPct)}%</p>
        </div>
      </div>

      <div class="section">
        <h2 class="section-title">Pendapatan (Revenue)</h2>
        <table>
          <thead>
            <tr>
              <th style="width:90px;">Kode</th>
              <th>Nama Akun</th>
              <th class="right">Jumlah (${escapeHtml(currency)})</th>
            </tr>
          </thead>
          <tbody>
            ${renderRows(params.revenues, 'Belum ada akun pendapatan.')}
            <tr class="subtotal-row">
              <td colspan="2">Total Pendapatan</td>
              <td class="right mono">${escapeHtml(money(params.totalRevenue))}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="section">
        <h2 class="section-title">Beban (Expense)</h2>
        <table>
          <thead>
            <tr>
              <th style="width:90px;">Kode</th>
              <th>Nama Akun</th>
              <th class="right">Jumlah (${escapeHtml(currency)})</th>
            </tr>
          </thead>
          <tbody>
            ${renderRows(params.expenses, 'Belum ada akun beban.')}
            <tr class="subtotal-row">
              <td colspan="2">Total Beban</td>
              <td class="right mono">${escapeHtml(money(params.totalExpense))}</td>
            </tr>
            <tr class="grand-row">
              <td colspan="2">Laba / Rugi Bersih (Net Income)</td>
              <td class="right mono">${escapeHtml(money(params.netIncome))}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `,
  });

  triggerHiddenIframePrint(html);
}

export function printBalanceSheetReportA4(params: {
  orgName: string;
  asOfDate?: string | null;
  currencyCode?: string;
  preparedByName?: string | null;
  approvedByName?: string | null;
  assets: ReadonlyArray<{ account_code: string; account_name: string; balance: string }>;
  liabilities: ReadonlyArray<{ account_code: string; account_name: string; balance: string }>;
  equities: ReadonlyArray<{ account_code: string; account_name: string; balance: string }>;
  retainedEarnings: string;
  totalAssets: string;
  totalLiabilities: string;
  totalEquity: string;
  liabilitiesPlusEquity: string;
  isBalanced: boolean;
}): void {
  const currency = params.currencyCode?.trim().toUpperCase() || 'IDR';
  const money = (amount: string | number) => formatMoney(String(amount), currency);
  const renderRows = (
    rows: ReadonlyArray<{ account_code: string; account_name: string; balance: string }>,
    emptyLabel: string,
  ) =>
    rows.length === 0
      ? `<tr><td colspan="3" class="empty-row">${escapeHtml(emptyLabel)}</td></tr>`
      : rows
          .map(
            (r) => `<tr>
              <td class="mono" style="width:90px;">${escapeHtml(r.account_code)}</td>
              <td>${escapeHtml(r.account_name)}</td>
              <td class="right mono">${escapeHtml(money(r.balance))}</td>
            </tr>`,
          )
          .join('');

  const html = buildReportShellHtml({
    title: `Laporan Neraca — ${params.orgName}`,
    orgName: params.orgName,
    reportName: 'LAPORAN POSISI KEUANGAN (NERACA)',
    periodLabel: params.asOfDate ? `Per Tanggal ${formatDateLabel(params.asOfDate)}` : 'Per Hari Ini (Akumulatif)',
    currencyCode: currency,
    preparedByName: params.preparedByName,
    approvedByName: params.approvedByName,
    statusBadge: {
      label: params.isBalanced ? 'NERACA SEIMBANG' : 'TIDAK SEIMBANG',
      ok: params.isBalanced,
    },
    bodyHtml: `
      <div class="kpi-grid-4">
        <div class="kpi-card">
          <p class="kpi-label">Total Aset</p>
          <p class="kpi-value">${escapeHtml(money(params.totalAssets))}</p>
        </div>
        <div class="kpi-card">
          <p class="kpi-label">Total Liabilitas</p>
          <p class="kpi-value">${escapeHtml(money(params.totalLiabilities))}</p>
        </div>
        <div class="kpi-card">
          <p class="kpi-label">Total Ekuitas</p>
          <p class="kpi-value">${escapeHtml(money(params.totalEquity))}</p>
        </div>
        <div class="kpi-card kpi-card-accent">
          <p class="kpi-label">Laba Ditahan</p>
          <p class="kpi-value">${escapeHtml(money(params.retainedEarnings))}</p>
        </div>
      </div>

      <div class="section">
        <h2 class="section-title">Aset (Assets)</h2>
        <table>
          <thead>
            <tr>
              <th style="width:90px;">Kode</th>
              <th>Nama Akun</th>
              <th class="right">Saldo (${escapeHtml(currency)})</th>
            </tr>
          </thead>
          <tbody>
            ${renderRows(params.assets, 'Belum ada akun aset.')}
            <tr class="grand-row">
              <td colspan="2">Total Aset</td>
              <td class="right mono">${escapeHtml(money(params.totalAssets))}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="section">
        <h2 class="section-title">Liabilitas (Liabilities)</h2>
        <table>
          <thead>
            <tr>
              <th style="width:90px;">Kode</th>
              <th>Nama Akun</th>
              <th class="right">Saldo (${escapeHtml(currency)})</th>
            </tr>
          </thead>
          <tbody>
            ${renderRows(params.liabilities, 'Belum ada akun liabilitas.')}
            <tr class="subtotal-row">
              <td colspan="2">Total Liabilitas</td>
              <td class="right mono">${escapeHtml(money(params.totalLiabilities))}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="section">
        <h2 class="section-title">Ekuitas (Equity)</h2>
        <table>
          <thead>
            <tr>
              <th style="width:90px;">Kode</th>
              <th>Nama Akun</th>
              <th class="right">Saldo (${escapeHtml(currency)})</th>
            </tr>
          </thead>
          <tbody>
            ${renderRows(params.equities, 'Belum ada akun ekuitas.')}
            <tr>
              <td class="mono">—</td>
              <td><strong>Laba Ditahan (Periode Berjalan)</strong></td>
              <td class="right mono">${escapeHtml(money(params.retainedEarnings))}</td>
            </tr>
            <tr class="subtotal-row">
              <td colspan="2">Total Ekuitas</td>
              <td class="right mono">${escapeHtml(money(params.totalEquity))}</td>
            </tr>
            <tr class="grand-row">
              <td colspan="2">Total Liabilitas + Ekuitas</td>
              <td class="right mono">${escapeHtml(money(params.liabilitiesPlusEquity))}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `,
  });

  triggerHiddenIframePrint(html);
}

export function printTrialBalanceReportA4(params: {
  orgName: string;
  fromDate?: string | null;
  toDate?: string | null;
  currencyCode?: string;
  preparedByName?: string | null;
  approvedByName?: string | null;
  totalDebit: string;
  totalCredit: string;
  isBalanced: boolean;
  rows: ReadonlyArray<{
    account_code: string;
    account_name: string;
    account_type: string;
    total_debit: string;
    total_credit: string;
    ending_balance: string;
  }>;
}): void {
  const currency = params.currencyCode?.trim().toUpperCase() || 'IDR';
  const money = (amount: string | number) => formatMoney(String(amount), currency);
  const rowsHtml =
    params.rows.length === 0
      ? `<tr><td colspan="6" class="empty-row">Tidak ada akun buku besar pada filter ini.</td></tr>`
      : params.rows
          .map(
            (r) => `<tr>
              <td class="mono" style="width:76px;">${escapeHtml(r.account_code)}</td>
              <td>${escapeHtml(r.account_name)}</td>
              <td style="width:92px;">${escapeHtml(formatEnumLabel(r.account_type))}</td>
              <td class="right mono">${escapeHtml(money(r.total_debit))}</td>
              <td class="right mono">${escapeHtml(money(r.total_credit))}</td>
              <td class="right mono" style="font-weight:600;">${escapeHtml(money(r.ending_balance))}</td>
            </tr>`,
          )
          .join('');

  const html = buildReportShellHtml({
    title: `Neraca Saldo — ${params.orgName}`,
    orgName: params.orgName,
    reportName: 'NERACA SALDO (TRIAL BALANCE)',
    periodLabel: formatPeriodRangeLabel(params.fromDate, params.toDate),
    currencyCode: currency,
    preparedByName: params.preparedByName,
    approvedByName: params.approvedByName,
    statusBadge: {
      label: params.isBalanced ? 'SEIMBANG' : 'TIDAK SEIMBANG',
      ok: params.isBalanced,
    },
    bodyHtml: `
      <div class="section">
        <table>
          <thead>
            <tr>
              <th style="width:76px;">Kode</th>
              <th>Nama Akun</th>
              <th style="width:92px;">Tipe</th>
              <th class="right">Total Debit</th>
              <th class="right">Total Kredit</th>
              <th class="right">Saldo Akhir</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr class="grand-row">
              <td colspan="3">TOTAL BUKU BESAR (${params.isBalanced ? 'SEIMBANG' : 'TIDAK SEIMBANG'})</td>
              <td class="right mono">${escapeHtml(money(params.totalDebit))}</td>
              <td class="right mono">${escapeHtml(money(params.totalCredit))}</td>
              <td class="right mono">—</td>
            </tr>
          </tbody>
        </table>
      </div>
    `,
  });

  triggerHiddenIframePrint(html);
}
