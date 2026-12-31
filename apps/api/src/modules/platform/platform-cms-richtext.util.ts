import { HttpStatus } from '@nestjs/common';
import sanitizeHtml from 'sanitize-html';
import { DomainException } from '../../common/exceptions/domain.exception';
import type { TiptapMark, TiptapNode } from './article-richtext.util';
import type { CmsRichTextBlock } from './platform-cms.types';

export type CmsRichTextMode = 'full' | 'mini' | 'inline';

export interface SanitizedCmsRichTextResult extends CmsRichTextBlock {
  plainText: string;
}

const MAX_CMS_TIPTAP_DEPTH = 14;
const SAFE_RELATIVE_PATH_RE = /^\/(?![/\\])[^\s\\]*$/;
const SAFE_MAILTO_RE = /^mailto:[^\s@\\<>]+@[^\s@\\<>]+\.[^\s@\\<>]{2,}(\?[^\s\\<>]*)?$/i;

interface ModePolicy {
  readonly maxHtmlChars: number;
  readonly maxJsonBytes: number;
  readonly allowedTags: string[];
  readonly allowedAttributes: Record<string, string[]>;
  readonly allowedNodes: ReadonlySet<string>;
  readonly allowedMarks: ReadonlySet<string>;
  readonly allowTable: boolean;
  readonly allowOrderedList: boolean;
}

const MODE_POLICIES: Readonly<Record<CmsRichTextMode, ModePolicy>> = {
  full: {
    maxHtmlChars: 150_000,
    maxJsonBytes: 200_000,
    allowedTags: [
      'h2',
      'h3',
      'p',
      'strong',
      'em',
      'u',
      's',
      'ul',
      'ol',
      'li',
      'blockquote',
      'a',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'hr',
      'br',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      ol: ['start'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
    },
    allowedNodes: new Set([
      'doc',
      'paragraph',
      'heading',
      'text',
      'bulletList',
      'orderedList',
      'listItem',
      'blockquote',
      'horizontalRule',
      'hardBreak',
      'table',
      'tableRow',
      'tableHeader',
      'tableCell',
    ]),
    allowedMarks: new Set(['bold', 'italic', 'underline', 'strike', 'link']),
    allowTable: true,
    allowOrderedList: true,
  },
  mini: {
    maxHtmlChars: 60_000,
    maxJsonBytes: 100_000,
    allowedTags: ['p', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'a', 'br'],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      ol: ['start'],
    },
    allowedNodes: new Set([
      'doc',
      'paragraph',
      'text',
      'bulletList',
      'orderedList',
      'listItem',
      'hardBreak',
    ]),
    allowedMarks: new Set(['bold', 'italic', 'underline', 'strike', 'link']),
    allowTable: false,
    allowOrderedList: true,
  },
  inline: {
    maxHtmlChars: 20_000,
    maxJsonBytes: 40_000,
    allowedTags: ['p', 'strong', 'em', 'u', 'a', 'br'],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
    },
    allowedNodes: new Set(['doc', 'paragraph', 'text', 'hardBreak']),
    allowedMarks: new Set(['bold', 'italic', 'underline', 'link']),
    allowTable: false,
    allowOrderedList: false,
  },
};

function fail422(message: string): never {
  throw new DomainException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'VALIDATION_ERROR',
    message,
  });
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeCmsLinkHref(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  if (/\s/.test(trimmed) || trimmed.includes('\\')) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('/\\')
  ) {
    return false;
  }
  if (SAFE_RELATIVE_PATH_RE.test(trimmed)) {
    return true;
  }
  if (SAFE_MAILTO_RE.test(trimmed)) {
    return true;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
      if (parsed.username || parsed.password || !parsed.hostname) return false;
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function extractPlainTextFromHtml(html: string): string {
  const spaced = html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(
      /<\/?(?:p|div|h[1-6]|li|ul|ol|blockquote|tr|td|th|hr|table|thead|tbody)[^>]*>/gi,
      ' ',
    )
    .replace(/<[^>]+>/g, '');

  return spaced
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function plainTextToRichBlock(text: string): CmsRichTextBlock {
  const clean = text.trim();
  const paragraphs = clean
    ? clean
        .split(/\r?\n\s*\r?\n+/)
        .map((p) => p.replace(/\s+/g, ' ').trim())
        .filter((p) => p.length > 0)
    : [];

  if (paragraphs.length === 0) {
    return {
      html: '<p></p>',
      json: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [] }],
      },
    };
  }

  return {
    html: paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join(''),
    json: {
      type: 'doc',
      content: paragraphs.map((p) => ({
        type: 'paragraph',
        content: [{ type: 'text', text: p }],
      })),
    },
  };
}

function clampCellSpanAttrs(attribs: sanitizeHtml.Attributes): sanitizeHtml.Attributes {
  const out: sanitizeHtml.Attributes = {};
  if (attribs.colspan !== undefined) {
    const parsed = Number.parseInt(attribs.colspan, 10);
    if (Number.isInteger(parsed) && parsed >= 1) {
      out.colspan = String(Math.min(12, parsed));
    }
  }
  if (attribs.rowspan !== undefined) {
    const parsed = Number.parseInt(attribs.rowspan, 10);
    if (Number.isInteger(parsed) && parsed >= 1) {
      out.rowspan = String(Math.min(20, parsed));
    }
  }
  return out;
}

export function sanitizeCmsHtml(rawHtml: string, fieldLabel: string, mode: CmsRichTextMode): string {
  const policy = MODE_POLICIES[mode];
  if (rawHtml.length > policy.maxHtmlChars) {
    fail422(
      `Konten HTML ${fieldLabel} melebihi batas maksimum ${Math.round(policy.maxHtmlChars / 1000)} KB.`,
    );
  }

  const transformTags: Record<string, sanitizeHtml.Transformer> = {
    b: () => ({ tagName: 'strong', attribs: {} }),
    i: () => ({ tagName: 'em', attribs: {} }),
    a: (_tagName, attribs) => {
      const href = (attribs.href ?? '').trim();
      if (!href || !isSafeCmsLinkHref(href)) {
        return { tagName: 'span', attribs: {} };
      }
      const isExternal = /^https?:\/\//i.test(href);
      return {
        tagName: 'a',
        attribs: {
          href,
          ...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
        },
      };
    },
  };

  if (policy.allowedTags.includes('s')) {
    transformTags.del = () => ({ tagName: 's', attribs: {} });
  }

  if (policy.allowOrderedList) {
    transformTags.ol = (_tagName, attribs) => {
      const out: sanitizeHtml.Attributes = {};
      if (attribs.start !== undefined) {
        const parsed = Number.parseInt(attribs.start, 10);
        if (Number.isInteger(parsed) && parsed >= 1) {
          out.start = String(Math.min(9999, parsed));
        }
      }
      return { tagName: 'ol', attribs: out };
    };
  }

  if (policy.allowTable) {
    transformTags.th = (tagName, attribs) => ({ tagName, attribs: clampCellSpanAttrs(attribs) });
    transformTags.td = (tagName, attribs) => ({ tagName, attribs: clampCellSpanAttrs(attribs) });
  }

  // Sertakan 'span' sementara pada pass pertama agar transformasi <a> tidak aman -> <span>
  // selalu menutup tag dengan bersih tanpa memicu kebocoran transformMap di sanitize-html,
  // lalu bersihkan <span> pada pass kedua jika ada.
  const firstPass = sanitizeHtml(rawHtml, {
    allowedTags: [...policy.allowedTags, 'span'],
    allowedAttributes: policy.allowedAttributes,
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    nonTextTags: ['style', 'script', 'textarea', 'option', 'noscript', 'iframe'],
    transformTags,
    disallowedTagsMode: 'discard',
  }).trim();

  if (!firstPass.includes('<span>')) {
    return firstPass;
  }

  return sanitizeHtml(firstPass, {
    allowedTags: policy.allowedTags,
    allowedAttributes: policy.allowedAttributes,
    allowedSchemes: ['http', 'https', 'mailto'],
    allowProtocolRelative: false,
    nonTextTags: ['style', 'script', 'textarea', 'option', 'noscript', 'iframe'],
    disallowedTagsMode: 'discard',
  }).trim();
}

function sanitizeCmsNodeRecursive(
  raw: unknown,
  depth: number,
  policy: ModePolicy,
  fieldLabel: string,
): TiptapNode | null {
  if (depth > MAX_CMS_TIPTAP_DEPTH) {
    fail422(`Struktur konten ${fieldLabel} terlalu bersarang.`);
  }
  if (!isPlainObject(raw)) {
    return null;
  }
  const type = typeof raw.type === 'string' ? raw.type : '';
  if (!policy.allowedNodes.has(type)) {
    return null;
  }

  const node: TiptapNode = { type };

  if (type === 'text') {
    if (typeof raw.text !== 'string') return null;
    node.text = raw.text;
    if (Array.isArray(raw.marks)) {
      const cleanMarks: TiptapMark[] = [];
      for (const m of raw.marks) {
        if (!isPlainObject(m)) continue;
        const mType = typeof m.type === 'string' ? m.type : '';
        if (!policy.allowedMarks.has(mType)) continue;
        if (mType === 'link') {
          const href = isPlainObject(m.attrs) ? String(m.attrs.href ?? '').trim() : '';
          if (!isSafeCmsLinkHref(href)) continue;
          cleanMarks.push({ type: 'link', attrs: { href } });
        } else {
          cleanMarks.push({ type: mType });
        }
      }
      if (cleanMarks.length > 0) node.marks = cleanMarks;
    }
    return node;
  }

  if (isPlainObject(raw.attrs)) {
    if (type === 'heading') {
      const lvl = Number(raw.attrs.level);
      node.attrs = { level: lvl === 3 ? 3 : 2 };
    } else if (type === 'orderedList') {
      const start = Number(raw.attrs.start);
      if (Number.isInteger(start) && start >= 1) {
        node.attrs = { start: Math.min(9999, start) };
      }
    } else if (type === 'tableHeader' || type === 'tableCell') {
      const colspan = Number(raw.attrs.colspan);
      const rowspan = Number(raw.attrs.rowspan);
      const attrs: Record<string, unknown> = {};
      if (Number.isInteger(colspan) && colspan > 1 && colspan <= 12) attrs.colspan = colspan;
      if (Number.isInteger(rowspan) && rowspan > 1 && rowspan <= 20) attrs.rowspan = rowspan;
      if (Object.keys(attrs).length > 0) node.attrs = attrs;
    }
  } else if (type === 'heading') {
    node.attrs = { level: 2 };
  }

  if (Array.isArray(raw.content)) {
    const children: TiptapNode[] = [];
    for (const child of raw.content) {
      const cleanChild = sanitizeCmsNodeRecursive(child, depth + 1, policy, fieldLabel);
      if (cleanChild) children.push(cleanChild);
    }
    if (children.length > 0) {
      node.content = children;
    }
  }

  return node;
}

function renderCmsNodeToHtml(node: TiptapNode): string {
  if (node.type === 'text') {
    let out = escapeHtml(node.text ?? '');
    for (const mark of node.marks ?? []) {
      switch (mark.type) {
        case 'bold':
          out = `<strong>${out}</strong>`;
          break;
        case 'italic':
          out = `<em>${out}</em>`;
          break;
        case 'underline':
          out = `<u>${out}</u>`;
          break;
        case 'strike':
          out = `<s>${out}</s>`;
          break;
        case 'link': {
          const href = String(mark.attrs?.href ?? '');
          if (isSafeCmsLinkHref(href)) {
            const ext = /^https?:\/\//i.test(href)
              ? ' target="_blank" rel="noopener noreferrer"'
              : '';
            out = `<a href="${escapeHtml(href)}"${ext}>${out}</a>`;
          }
          break;
        }
        default:
          break;
      }
    }
    return out;
  }

  const inner = (node.content ?? []).map(renderCmsNodeToHtml).join('');

  switch (node.type) {
    case 'doc':
      return inner;
    case 'paragraph':
      return inner ? `<p>${inner}</p>` : '';
    case 'heading': {
      const tag = Number(node.attrs?.level) === 3 ? 'h3' : 'h2';
      return `<${tag}>${inner}</${tag}>`;
    }
    case 'bulletList':
      return `<ul>${inner}</ul>`;
    case 'orderedList': {
      const rawStart = Number(node.attrs?.start);
      const startAttr =
        Number.isInteger(rawStart) && rawStart >= 1
          ? ` start="${Math.min(9999, rawStart)}"`
          : '';
      return `<ol${startAttr}>${inner}</ol>`;
    }
    case 'listItem':
      return `<li>${inner}</li>`;
    case 'blockquote':
      return `<blockquote>${inner}</blockquote>`;
    case 'horizontalRule':
      return '<hr>';
    case 'hardBreak':
      return '<br>';
    case 'table':
      return `<table><tbody>${inner}</tbody></table>`;
    case 'tableRow':
      return `<tr>${inner}</tr>`;
    case 'tableHeader': {
      const cs = node.attrs?.colspan ? ` colspan="${Number(node.attrs.colspan)}"` : '';
      const rs = node.attrs?.rowspan ? ` rowspan="${Number(node.attrs.rowspan)}"` : '';
      return `<th${cs}${rs}>${inner}</th>`;
    }
    case 'tableCell': {
      const cs = node.attrs?.colspan ? ` colspan="${Number(node.attrs.colspan)}"` : '';
      const rs = node.attrs?.rowspan ? ` rowspan="${Number(node.attrs.rowspan)}"` : '';
      return `<td${cs}${rs}>${inner}</td>`;
    }
    default:
      return inner;
  }
}

export function sanitizeCmsTiptapJson(
  raw: unknown,
  fieldLabel: string,
  mode: CmsRichTextMode,
): TiptapNode {
  const policy = MODE_POLICIES[mode];
  if (!isPlainObject(raw)) {
    fail422(`Struktur Tiptap JSON ${fieldLabel} tidak valid.`);
  }
  const serialized = JSON.stringify(raw);
  if (serialized.length > policy.maxJsonBytes) {
    fail422(
      `Ukuran konten JSON ${fieldLabel} melebihi batas maksimum ${Math.round(policy.maxJsonBytes / 1000)} KB.`,
    );
  }
  const clean = sanitizeCmsNodeRecursive(raw, 0, policy, fieldLabel);
  if (!clean || clean.type !== 'doc') {
    fail422(`Dokumen rich text ${fieldLabel} wajib memiliki root type "doc".`);
  }
  return clean;
}

export function sanitizeCmsRichTextBlock(
  raw: unknown,
  fieldLabel: string,
  mode: CmsRichTextMode,
  opts?: { required?: boolean; maxPlainChars?: number },
): SanitizedCmsRichTextResult | undefined {
  if (raw === undefined || raw === null) {
    if (opts?.required) {
      fail422(`${fieldLabel} wajib diisi.`);
    }
    return undefined;
  }
  if (!isPlainObject(raw)) {
    fail422(`${fieldLabel} harus berupa objek blok rich text ({ html, json }).`);
  }

  const rawHtml = raw.html;
  const rawJson = raw.json;

  if (rawHtml !== undefined && rawHtml !== null && typeof rawHtml !== 'string') {
    fail422(`Konten HTML pada ${fieldLabel} wajib berupa teks.`);
  }

  let cleanJson: Record<string, unknown> | null = null;
  let cleanHtml = '';

  if (rawJson !== undefined && rawJson !== null) {
    const sanitizedNode = sanitizeCmsTiptapJson(rawJson, fieldLabel, mode);
    cleanJson = sanitizedNode as unknown as Record<string, unknown>;
    if (typeof rawHtml === 'string' && rawHtml.trim().length > 0) {
      cleanHtml = sanitizeCmsHtml(rawHtml, fieldLabel, mode);
    }
    if (!cleanHtml) {
      cleanHtml = sanitizeCmsHtml(renderCmsNodeToHtml(sanitizedNode), fieldLabel, mode);
    }
  } else if (typeof rawHtml === 'string') {
    cleanHtml = sanitizeCmsHtml(rawHtml, fieldLabel, mode);
    cleanJson = null;
  }

  const plainText = extractPlainTextFromHtml(cleanHtml);
  if (opts?.required && !plainText) {
    fail422(`${fieldLabel} wajib memiliki isi teks yang tidak kosong.`);
  }
  if (opts?.maxPlainChars !== undefined && plainText.length > opts.maxPlainChars) {
    fail422(`${fieldLabel} maksimal ${opts.maxPlainChars} karakter.`);
  }

  return {
    html: cleanHtml,
    json: cleanJson,
    plainText,
  };
}
