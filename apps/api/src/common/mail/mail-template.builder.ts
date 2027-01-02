import type {
  ActionEmailTemplateInput,
  BuiltEmailTemplate,
  MailBadge,
  MailBadgeTone,
  MailDetailRow,
  MailHighlightBox,
  MailItemsTable,
  MailNoticeBox,
  MailNoticeTone,
} from './mail-template.types';

const ALLOWED_EMAIL_URL_PROTOCOLS = new Set(['https:', 'http:', 'mailto:', 'tel:']);

const FONT_SANS =
  "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
const FONT_MONO =
  "'SFMono-Regular',Consolas,'Liberation Mono',Menlo,Monaco,'Courier New',monospace";

const BADGE_STYLES: Record<
  MailBadgeTone,
  { bg: string; border: string; text: string; stripe: string }
> = {
  forest: { bg: '#E6F4EF', border: '#B7DFD1', text: '#0F5C4B', stripe: '#D97706' },
  info: { bg: '#E8F3FC', border: '#B9DBF7', text: '#0C5A9E', stripe: '#0284C7' },
  warning: { bg: '#FEF4E2', border: '#F5D394', text: '#9A5504', stripe: '#D97706' },
  danger: { bg: '#FDECEC', border: '#F5B8B8', text: '#B42318', stripe: '#DC2626' },
  neutral: { bg: '#F2EFE8', border: '#DCD6C8', text: '#49534D', stripe: '#D97706' },
};

const NOTICE_STYLES: Record<
  MailNoticeTone,
  { bg: string; border: string; title: string; text: string }
> = {
  forest: { bg: '#F1F8F5', border: '#0F5C4B', title: '#0F5C4B', text: '#26463C' },
  info: { bg: '#F0F7FD', border: '#0284C7', title: '#0C5A9E', text: '#234661' },
  warning: { bg: '#FFF8EB', border: '#D97706', title: '#9A5504', text: '#5B4016' },
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Memvalidasi URL tautan email secara ketat: hanya mengizinkan `https:`, `http:`, `mailto:`, `tel:`.
 * Menolak skema berbahaya (`javascript:`, `data:`, `vbscript:`, dll.) dan karakter kontrol.
 */
export function sanitizeEmailUrl(rawUrl: string | undefined | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  // Tolak karakter kontrol ASCII (termasuk newline/CR/tab) agar mencegah header/HTML injection
  if (hasControlCharacter(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (!ALLOWED_EMAIL_URL_PROTOCOLS.has(protocol)) {
      return null;
    }
    if ((protocol === 'http:' || protocol === 'https:') && !parsed.hostname) {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

export function formatEmailIdr(amount: number | string): string {
  const num = typeof amount === 'number' ? amount : Number(amount);
  const safeNum = Number.isFinite(num) ? Math.round(num) : 0;
  const sign = safeNum < 0 ? '-' : '';
  return `${sign}Rp ${Math.abs(safeNum).toLocaleString('id-ID')}`;
}

export function formatEmailDateTime(date: Date | string, timeZone?: string | null): string {
  const parsed = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(parsed.getTime())) {
    return typeof date === 'string' ? date : '-';
  }
  const tz = resolveSafeTimeZone(timeZone);
  const datePart = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: tz,
  }).format(parsed);
  const timeParts = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    timeZone: tz,
  }).formatToParts(parsed);
  const hour = timeParts.find((p) => p.type === 'hour')?.value ?? '12';
  const minute = timeParts.find((p) => p.type === 'minute')?.value ?? '00';
  const dayPeriod = (timeParts.find((p) => p.type === 'dayPeriod')?.value ?? 'AM').toUpperCase();
  return `${datePart}, ${hour}:${minute} ${dayPeriod} ${resolveTimeZoneShortLabel(tz)}`;
}

function resolveSafeTimeZone(raw?: string | null): string {
  const trimmed = raw?.trim();
  if (!trimmed) return 'Asia/Jakarta';
  try {
    new Intl.DateTimeFormat('id-ID', { timeZone: trimmed }).format(new Date(0));
    return trimmed;
  } catch {
    return 'Asia/Jakarta';
  }
}

function resolveTimeZoneShortLabel(tz: string): string {
  if (tz === 'Asia/Jakarta' || tz === 'Asia/Pontianak') return 'WIB';
  if (tz === 'Asia/Makassar') return 'WITA';
  if (tz === 'Asia/Jayapura') return 'WIT';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'short',
    }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? tz;
  } catch {
    return 'WIB';
  }
}

function renderBodyParagraphsHtml(body: string): string {
  const paragraphs = body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  if (paragraphs.length === 0) return '';
  return paragraphs
    .map((paragraph, idx) => {
      const marginBottom = idx === paragraphs.length - 1 ? '0' : '12px';
      const escapedLines = paragraph
        .split('\n')
        .map((line) => escapeHtml(line))
        .join('<br />');
      return `<p style="margin:0 0 ${marginBottom} 0;font-family:${FONT_SANS};font-size:15px;line-height:1.65;color:#33413B;">${escapedLines}</p>`;
    })
    .join('');
}

function renderBadgeHtml(badge: MailBadge | undefined): string {
  if (!badge || !badge.text.trim()) return '';
  const tone: MailBadgeTone = badge.tone ?? 'forest';
  const palette = BADGE_STYLES[tone];
  return `<tr>
  <td style="padding:0 0 14px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">
      <tr>
        <td style="background-color:${palette.bg};border:1px solid ${palette.border};border-radius:999px;padding:5px 12px;font-family:${FONT_SANS};font-size:11px;line-height:1.2;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${palette.text};">
          ${escapeHtml(badge.text.trim())}
        </td>
      </tr>
    </table>
  </td>
</tr>`;
}

function renderHighlightBoxHtml(box: MailHighlightBox | undefined): string {
  if (!box || !box.value.trim()) return '';
  const trimmedValue = box.value.trim();
  const isCompactOtp = trimmedValue.length <= 8;
  const valueFontSize = isCompactOtp ? '30px' : trimmedValue.length <= 18 ? '22px' : '18px';
  const valueLetterSpacing = isCompactOtp ? '0.22em' : '0.06em';
  const hintHtml =
    box.hint && box.hint.trim()
      ? `<p style="margin:10px 0 0 0;font-family:${FONT_SANS};font-size:12px;line-height:1.5;color:#5D6B64;">${escapeHtml(box.hint.trim())}</p>`
      : '';

  return `<tr>
  <td style="padding:0 0 22px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:separate;background-color:#F8F6F0;border:1px dashed #B5C7BF;border-radius:12px;">
      <tr>
        <td align="center" style="padding:20px 24px;text-align:center;">
          <p style="margin:0 0 8px 0;font-family:${FONT_SANS};font-size:11px;line-height:1.3;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#5B6A63;">${escapeHtml(box.label.trim())}</p>
          <p style="margin:0;font-family:${FONT_MONO};font-size:${valueFontSize};line-height:1.25;font-weight:800;letter-spacing:${valueLetterSpacing};color:#0F5C4B;word-break:break-word;">${escapeHtml(trimmedValue)}</p>
          ${hintHtml}
        </td>
      </tr>
    </table>
  </td>
</tr>`;
}

function renderDetailsTableHtml(details: MailDetailRow[] | undefined): string {
  const validRows = (details ?? []).filter((row) => row.label.trim() && row.value.trim());
  if (validRows.length === 0) return '';

  const rowsHtml = validRows
    .map((row, idx) => {
      const bg = idx % 2 === 0 ? '#FFFFFF' : '#FAF8F3';
      const borderBottom = idx === validRows.length - 1 ? 'none' : '1px solid #ECE7DC';
      const valueStyle = row.emphasize
        ? `font-family:${FONT_SANS};font-size:14px;line-height:1.45;font-weight:700;color:#0F5C4B;`
        : `font-family:${FONT_SANS};font-size:13px;line-height:1.45;font-weight:600;color:#14211C;`;

      return `<tr>
  <td width="40%" valign="top" style="width:40%;background-color:${bg};border-bottom:${borderBottom};padding:11px 14px;font-family:${FONT_SANS};font-size:13px;line-height:1.45;font-weight:500;color:#5C6A63;text-align:left;">
    ${escapeHtml(row.label.trim())}
  </td>
  <td width="60%" valign="top" style="width:60%;background-color:${bg};border-bottom:${borderBottom};padding:11px 14px;${valueStyle}text-align:right;word-break:break-word;">
    ${escapeHtml(row.value.trim())}
  </td>
</tr>`;
    })
    .join('');

  return `<tr>
  <td style="padding:0 0 22px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:separate;border-spacing:0;border:1px solid #E5E0D3;border-radius:10px;overflow:hidden;">
      ${rowsHtml}
    </table>
  </td>
</tr>`;
}

function renderItemsTableHtml(itemsTable: MailItemsTable | undefined): string {
  if (!itemsTable || itemsTable.rows.length === 0) return '';
  const titleHtml =
    itemsTable.title && itemsTable.title.trim()
      ? `<p style="margin:0 0 8px 0;font-family:${FONT_SANS};font-size:12px;line-height:1.4;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#58665F;">${escapeHtml(itemsTable.title.trim())}</p>`
      : '';

  const [col1, col2, col3] = itemsTable.columns;
  const bodyRowsHtml = itemsTable.rows
    .map((cells, idx) => {
      const bg = idx % 2 === 0 ? '#FFFFFF' : '#FCFBF8';
      const isLast = idx === itemsTable.rows.length - 1 && !itemsTable.footerLabel;
      const borderBottom = isLast ? 'none' : '1px solid #EFECE3';
      return `<tr>
  <td valign="top" style="background-color:${bg};border-bottom:${borderBottom};padding:10px 12px;font-family:${FONT_SANS};font-size:13px;line-height:1.45;color:#1A2721;text-align:left;word-break:break-word;">
    ${escapeHtml(cells[0])}
  </td>
  <td valign="top" align="center" style="background-color:${bg};border-bottom:${borderBottom};padding:10px 10px;font-family:${FONT_SANS};font-size:13px;line-height:1.45;color:#55635C;text-align:center;white-space:nowrap;">
    ${escapeHtml(cells[1])}
  </td>
  <td valign="top" align="right" style="background-color:${bg};border-bottom:${borderBottom};padding:10px 12px;font-family:${FONT_SANS};font-size:13px;line-height:1.45;font-weight:600;color:#14211C;text-align:right;white-space:nowrap;">
    ${escapeHtml(cells[2])}
  </td>
</tr>`;
    })
    .join('');

  const footerHtml =
    itemsTable.footerLabel && itemsTable.footerValue
      ? `<tr>
  <td colspan="2" style="background-color:#F2F8F5;border-top:2px solid #C6DFD5;padding:12px;font-family:${FONT_SANS};font-size:13px;line-height:1.4;font-weight:700;color:#14211C;text-align:left;">
    ${escapeHtml(itemsTable.footerLabel)}
  </td>
  <td align="right" style="background-color:#F2F8F5;border-top:2px solid #C6DFD5;padding:12px;font-family:${FONT_SANS};font-size:15px;line-height:1.4;font-weight:800;color:#0F5C4B;text-align:right;white-space:nowrap;">
    ${escapeHtml(itemsTable.footerValue)}
  </td>
</tr>`
      : '';

  return `<tr>
  <td style="padding:0 0 22px 0;">
    ${titleHtml}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:separate;border-spacing:0;border:1px solid #E5E0D3;border-radius:10px;overflow:hidden;">
      <tr>
        <th width="54%" align="left" style="width:54%;background-color:#F4F1E8;border-bottom:1px solid #E2DDD0;padding:10px 12px;font-family:${FONT_SANS};font-size:11px;line-height:1.3;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#4B5952;text-align:left;">
          ${escapeHtml(col1)}
        </th>
        <th width="18%" align="center" style="width:18%;background-color:#F4F1E8;border-bottom:1px solid #E2DDD0;padding:10px 10px;font-family:${FONT_SANS};font-size:11px;line-height:1.3;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#4B5952;text-align:center;">
          ${escapeHtml(col2)}
        </th>
        <th width="28%" align="right" style="width:28%;background-color:#F4F1E8;border-bottom:1px solid #E2DDD0;padding:10px 12px;font-family:${FONT_SANS};font-size:11px;line-height:1.3;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#4B5952;text-align:right;">
          ${escapeHtml(col3)}
        </th>
      </tr>
      ${bodyRowsHtml}
      ${footerHtml}
    </table>
  </td>
</tr>`;
}

function renderNoticeBoxHtml(noticeBox: MailNoticeBox | undefined): string {
  if (!noticeBox || !noticeBox.text.trim()) return '';
  const tone: MailNoticeTone = noticeBox.tone ?? 'info';
  const style = NOTICE_STYLES[tone];
  const titleHtml =
    noticeBox.title && noticeBox.title.trim()
      ? `<p style="margin:0 0 4px 0;font-family:${FONT_SANS};font-size:13px;line-height:1.4;font-weight:700;color:${style.title};">${escapeHtml(noticeBox.title.trim())}</p>`
      : '';

  return `<tr>
  <td style="padding:0 0 22px 0;">
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:separate;background-color:${style.bg};border-left:4px solid ${style.border};border-radius:8px;">
      <tr>
        <td style="padding:14px 16px;">
          ${titleHtml}
          <p style="margin:0;font-family:${FONT_SANS};font-size:13px;line-height:1.55;color:${style.text};">${escapeHtml(noticeBox.text.trim())}</p>
        </td>
      </tr>
    </table>
  </td>
</tr>`;
}

function renderActionsHtml(params: {
  primaryLabel?: string;
  primaryUrl: string | null;
  secondaryLabel?: string;
  secondaryUrl: string | null;
}): string {
  const hasPrimary = Boolean(params.primaryLabel?.trim() && params.primaryUrl);
  const hasSecondary = Boolean(params.secondaryLabel?.trim() && params.secondaryUrl);
  if (!hasPrimary && !hasSecondary) return '';

  const primaryBtn =
    hasPrimary && params.primaryUrl && params.primaryLabel
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;vertical-align:top;margin:0 10px 10px 0;">
  <tr>
    <td align="center" bgcolor="#0F5C4B" style="background-color:#0F5C4B;border-radius:8px;">
      <a href="${escapeHtml(params.primaryUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 22px;font-family:${FONT_SANS};font-size:14px;line-height:1.2;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:8px;">
        ${escapeHtml(params.primaryLabel.trim())}
      </a>
    </td>
  </tr>
</table>`
      : '';

  const secondaryBtn =
    hasSecondary && params.secondaryUrl && params.secondaryLabel
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="display:inline-table;vertical-align:top;margin:0 0 10px 0;">
  <tr>
    <td align="center" bgcolor="#FFFFFF" style="background-color:#FFFFFF;border:1px solid #0F5C4B;border-radius:8px;">
      <a href="${escapeHtml(params.secondaryUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 20px;font-family:${FONT_SANS};font-size:14px;line-height:1.2;font-weight:600;color:#0F5C4B;text-decoration:none;border-radius:8px;">
        ${escapeHtml(params.secondaryLabel.trim())}
      </a>
    </td>
  </tr>
</table>`
      : '';

  const fallbackUrlHtml =
    hasPrimary && params.primaryUrl
      ? `<tr>
  <td style="padding:10px 0 0 0;">
    <p style="margin:0;font-family:${FONT_SANS};font-size:12px;line-height:1.55;color:#6A7770;">
      Jika tombol tidak berfungsi, salin dan tempel tautan ini ke peramban Anda:<br />
      <span style="color:#0F5C4B;word-break:break-all;">${escapeHtml(params.primaryUrl)}</span>
    </p>
  </td>
</tr>`
      : '';

  return `<tr>
  <td style="padding:2px 0 12px 0;">
    ${primaryBtn}${secondaryBtn}
  </td>
</tr>
${fallbackUrlHtml}`;
}

function buildPlainTextFallback(params: {
  brandName: string;
  brandSubtitle: string;
  badge?: MailBadge;
  heading: string;
  body: string;
  highlightBox?: MailHighlightBox;
  details?: MailDetailRow[];
  itemsTable?: MailItemsTable;
  noticeBox?: MailNoticeBox;
  primaryLabel?: string;
  primaryUrl: string | null;
  secondaryLabel?: string;
  secondaryUrl: string | null;
  footnote: string;
}): string {
  const sections: string[] = [];

  const headerParts = [params.brandName.toUpperCase()];
  if (params.badge?.text.trim()) {
    headerParts.push(`[${params.badge.text.trim().toUpperCase()}]`);
  }
  sections.push(`${headerParts.join(' ')}\n${params.brandSubtitle}`);

  sections.push(`${params.heading.trim()}\n\n${params.body.trim()}`);

  if (params.highlightBox && params.highlightBox.value.trim()) {
    const lines = [
      '----------------------------------------',
      `${params.highlightBox.label.trim().toUpperCase()}: ${params.highlightBox.value.trim()}`,
    ];
    if (params.highlightBox.hint?.trim()) {
      lines.push(params.highlightBox.hint.trim());
    }
    lines.push('----------------------------------------');
    sections.push(lines.join('\n'));
  }

  const validDetails = (params.details ?? []).filter((r) => r.label.trim() && r.value.trim());
  if (validDetails.length > 0) {
    const detailLines = validDetails.map((row) => `- ${row.label.trim()}: ${row.value.trim()}`);
    sections.push(detailLines.join('\n'));
  }

  if (params.itemsTable && params.itemsTable.rows.length > 0) {
    const itemLines: string[] = [];
    if (params.itemsTable.title?.trim()) {
      itemLines.push(`${params.itemsTable.title.trim()}:`);
    }
    itemLines.push(
      `${params.itemsTable.columns[0]} | ${params.itemsTable.columns[1]} | ${params.itemsTable.columns[2]}`,
    );
    for (const row of params.itemsTable.rows) {
      itemLines.push(`- ${row[0]} | ${row[1]} | ${row[2]}`);
    }
    if (params.itemsTable.footerLabel && params.itemsTable.footerValue) {
      itemLines.push(`${params.itemsTable.footerLabel}: ${params.itemsTable.footerValue}`);
    }
    sections.push(itemLines.join('\n'));
  }

  if (params.noticeBox && params.noticeBox.text.trim()) {
    const prefix = params.noticeBox.title?.trim() ? `[${params.noticeBox.title.trim()}] ` : '';
    sections.push(`${prefix}${params.noticeBox.text.trim()}`);
  }

  const actionLines: string[] = [];
  if (params.primaryLabel?.trim() && params.primaryUrl) {
    actionLines.push(`${params.primaryLabel.trim()}: ${params.primaryUrl}`);
  }
  if (params.secondaryLabel?.trim() && params.secondaryUrl) {
    actionLines.push(`${params.secondaryLabel.trim()}: ${params.secondaryUrl}`);
  }
  if (actionLines.length > 0) {
    sections.push(actionLines.join('\n'));
  }

  if (params.footnote.trim()) {
    sections.push(params.footnote.trim());
  }

  return sections.join('\n\n');
}

/**
 * Membangun HTML transaksional 100% berbasis tabel dengan inline CSS (aman di Gmail, Apple Mail, Outlook, Yahoo)
 * serta fallback plain-text yang rapi dan seluruh nilai dinamis ter-escape ketat terhadap XSS.
 */
export function buildActionEmailTemplate(params: ActionEmailTemplateInput): BuiltEmailTemplate {
  const resolvedBrand = params.brandName?.trim() || 'Pawsnora';
  const isPlatformBrand = resolvedBrand.toLowerCase() === 'pawsnora';
  const resolvedSubtitle =
    params.brandSubtitle?.trim() ||
    (isPlatformBrand
      ? 'Sistem Operasional Klinik & Perawatan Hewan'
      : 'Layanan Klinik & Perawatan Hewan · Pawsnora');

  const safePrimaryUrl = sanitizeEmailUrl(params.actionUrl);
  const safeSecondaryUrl = sanitizeEmailUrl(params.secondaryActionUrl);

  const badgeTone: MailBadgeTone = params.badge?.tone ?? 'forest';
  const accentStripeColor = BADGE_STYLES[badgeTone].stripe;
  const brandInitial = resolvedBrand.charAt(0).toUpperCase() || 'P';
  const docTitle = params.subject?.trim() || params.heading;
  const preheaderText = `${params.heading} — ${params.body}`.replace(/\s+/g, ' ').slice(0, 140);
  const year = new Date().getUTCFullYear();
  const attributionText = isPlatformBrand
    ? `© ${year} Pawsnora · Sistem Operasional Klinik & Perawatan Hewan`
    : `© ${year} ${resolvedBrand} · Didukung oleh Pawsnora`;

  const html = `<!DOCTYPE html>
<html lang="id" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${escapeHtml(docTitle)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F1E8;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;font-family:${FONT_SANS};color:#14211C;">
  <span style="display:none!important;visibility:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#F4F1E8;max-height:0;max-width:0;opacity:0;overflow:hidden;">${escapeHtml(preheaderText)}</span>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="#F4F1E8" style="width:100%;background-color:#F4F1E8;margin:0;padding:0;border-collapse:collapse;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" bgcolor="#FFFFFF" style="width:100%;max-width:600px;background-color:#FFFFFF;border:1px solid #E2DDD0;border-radius:16px;overflow:hidden;border-collapse:separate;">
          <tr>
            <td height="4" bgcolor="${accentStripeColor}" style="height:4px;line-height:4px;font-size:4px;background-color:${accentStripeColor};">&nbsp;</td>
          </tr>
          <tr>
            <td bgcolor="#0F5C4B" style="background-color:#0F5C4B;padding:22px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;">
                <tr>
                  <td width="44" valign="middle" style="width:44px;padding-right:14px;">
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;">
                      <tr>
                        <td width="38" height="38" align="center" valign="middle" bgcolor="#167560" style="width:38px;height:38px;background-color:#167560;border:1px solid #2D927B;border-radius:10px;font-family:${FONT_SANS};font-size:17px;font-weight:800;color:#FDE6B1;text-align:center;">
                          ${escapeHtml(brandInitial)}
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td valign="middle" style="text-align:left;">
                    <p style="margin:0;font-family:${FONT_SANS};font-size:18px;line-height:1.25;font-weight:700;letter-spacing:0.01em;color:#FFFFFF;">${escapeHtml(resolvedBrand)}</p>
                    <p style="margin:3px 0 0 0;font-family:${FONT_SANS};font-size:12px;line-height:1.35;color:#C7E3D9;">${escapeHtml(resolvedSubtitle)}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 32px 26px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;border-collapse:collapse;">
                ${renderBadgeHtml(params.badge)}
                <tr>
                  <td style="padding:0 0 12px 0;">
                    <h1 style="margin:0;font-family:${FONT_SANS};font-size:22px;line-height:1.32;font-weight:700;color:#14211C;">${escapeHtml(params.heading)}</h1>
                  </td>
                </tr>
                <tr>
                  <td style="padding:0 0 22px 0;">
                    ${renderBodyParagraphsHtml(params.body)}
                  </td>
                </tr>
                ${renderHighlightBoxHtml(params.highlightBox)}
                ${renderDetailsTableHtml(params.details)}
                ${renderItemsTableHtml(params.itemsTable)}
                ${renderNoticeBoxHtml(params.noticeBox)}
                ${renderActionsHtml({
                  primaryLabel: params.actionLabel,
                  primaryUrl: safePrimaryUrl,
                  secondaryLabel: params.secondaryActionLabel,
                  secondaryUrl: safeSecondaryUrl,
                })}
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="#FAF8F3" style="background-color:#FAF8F3;border-top:1px solid #ECE7DC;padding:20px 32px;">
              <p style="margin:0 0 8px 0;font-family:${FONT_SANS};font-size:12px;line-height:1.6;color:#5D6B64;">${escapeHtml(params.footnote)}</p>
              <p style="margin:0;font-family:${FONT_SANS};font-size:11px;line-height:1.5;color:#85928B;">${escapeHtml(attributionText)}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = buildPlainTextFallback({
    brandName: resolvedBrand,
    brandSubtitle: resolvedSubtitle,
    badge: params.badge,
    heading: params.heading,
    body: params.body,
    highlightBox: params.highlightBox,
    details: params.details,
    itemsTable: params.itemsTable,
    noticeBox: params.noticeBox,
    primaryLabel: params.actionLabel,
    primaryUrl: safePrimaryUrl,
    secondaryLabel: params.secondaryActionLabel,
    secondaryUrl: safeSecondaryUrl,
    footnote: params.footnote,
  });

  return { html, text };
}
