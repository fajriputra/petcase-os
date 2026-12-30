import net from 'node:net';
import { HttpStatus } from '@nestjs/common';
import sanitizeHtml from 'sanitize-html';
import { DomainException } from '../../common/exceptions/domain.exception';

export const ARTICLE_AUTHOR_TYPES = ['PLATFORM', 'BUSINESS', 'PET_PARENT'] as const;
export type ArticleAuthorType = (typeof ARTICLE_AUTHOR_TYPES)[number];

export const ARTICLE_MODERATION_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'REJECTED',
] as const;
export type ArticleModerationStatus = (typeof ARTICLE_MODERATION_STATUSES)[number];

export const ARTICLE_SPECIES_TAGS = ['ALL', 'CAT', 'DOG', 'BIRD', 'RABBIT', 'EXOTIC'] as const;
export type ArticleSpeciesTag = (typeof ARTICLE_SPECIES_TAGS)[number];

export const ALL_ARTICLE_CATEGORIES = [
  'Kesehatan & Vaksin',
  'Darurat IGD',
  'Penyakit & Medis',
  'Nutrisi',
  'Grooming',
  'Pet Hotel',
  'Tips Harian',
  'Cerita & Pengalaman',
  'Review & Rekomendasi',
] as const;

export const PET_PARENT_ALLOWED_CATEGORIES = [
  'Cerita & Pengalaman',
  'Tips Harian',
  'Review & Rekomendasi',
  'Grooming',
  'Pet Hotel',
  'Nutrisi',
] as const;

const PET_PARENT_CATEGORY_SET = new Set<string>(
  PET_PARENT_ALLOWED_CATEGORIES.map((c) => c.toLowerCase()),
);

const MAX_TIPTAP_JSON_BYTES = 250_000;
const MAX_TIPTAP_DEPTH = 14;
const MAX_HTML_CHARS = 300_000;

const SAFE_RELATIVE_URL_RE = /^\/(?![/\\])[^\s\\]*$/;
const SAFE_HTTPS_URL_RE = /^https:\/\/[^\s\\]+$/i;
const SAFE_HTTP_OR_HTTPS_LINK_RE = /^https?:\/\/[^\s\\]+$/i;

const ALLOWED_TIPTAP_NODE_TYPES = new Set([
  'doc',
  'paragraph',
  'heading',
  'text',
  'bulletList',
  'orderedList',
  'listItem',
  'taskList',
  'taskItem',
  'blockquote',
  'horizontalRule',
  'hardBreak',
  'image',
  'table',
  'tableRow',
  'tableHeader',
  'tableCell',
  'codeBlock',
]);

const ALLOWED_TIPTAP_MARK_TYPES = new Set([
  'bold',
  'italic',
  'underline',
  'strike',
  'code',
  'link',
]);

export interface TiptapMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  marks?: TiptapMark[];
  text?: string;
  content?: TiptapNode[];
}

function fail422(message: string): never {
  throw new DomainException({
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'VALIDATION_ERROR',
    message,
  });
}

function isPrivateOrLoopbackIpv4(ip: string): boolean {
  if (!net.isIPv4(ip)) return false;
  const parts = ip.split('.').map(Number);
  const a = parts[0]!;
  const b = parts[1]!;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isDisallowedMediaHost(rawHostname: string): boolean {
  const host = rawHostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host) return true;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIPv4(host)) {
    return isPrivateOrLoopbackIpv4(host);
  }
  if (net.isIPv6(host)) {
    if (host === '::1' || host === '::' || /^0+:0+:0+:0+:0+:0+:0+:[01]$/.test(host)) {
      return true;
    }
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(host) || /^fe[89ab][0-9a-f]:/i.test(host)) {
      return true;
    }
    // IPv4-mapped IPv6: ::ffff:127.0.0.1 atau bentuk ternormalisasi ::ffff:7f00:1
    const dottedMapped = host.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (dottedMapped) {
      return isPrivateOrLoopbackIpv4(dottedMapped[1]!);
    }
    const hexMapped = host.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (hexMapped) {
      const hi = Number.parseInt(hexMapped[1]!, 16);
      const lo = Number.parseInt(hexMapped[2]!, 16);
      const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      return isPrivateOrLoopbackIpv4(ipv4);
    }
  }
  return false;
}

export function isSafeMediaOrRelativeUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\')
  ) {
    return false;
  }
  if (SAFE_RELATIVE_URL_RE.test(trimmed)) {
    return true;
  }
  if (!SAFE_HTTPS_URL_RE.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return false;
    }
    if (isDisallowedMediaHost(parsed.hostname)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isSafeLinkHref(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    trimmed.startsWith('//') ||
    trimmed.includes('\\')
  ) {
    return false;
  }
  return (
    SAFE_RELATIVE_URL_RE.test(trimmed) ||
    SAFE_HTTP_OR_HTTPS_LINK_RE.test(trimmed) ||
    trimmed.startsWith('#')
  );
}

export function assertPetParentCategoryAllowed(category: string): void {
  if (!PET_PARENT_CATEGORY_SET.has(category.trim().toLowerCase())) {
    fail422(
      `Kategori "${category}" khusus untuk dokter hewan & mitra bisnis. Pemilik anabul dapat memilih: ${PET_PARENT_ALLOWED_CATEGORIES.join(', ')}.`,
    );
  }
}

export function normalizeSpeciesTag(raw: string | undefined | null): ArticleSpeciesTag {
  const upper = (raw ?? 'ALL').trim().toUpperCase();
  if ((ARTICLE_SPECIES_TAGS as readonly string[]).includes(upper)) {
    return upper as ArticleSpeciesTag;
  }
  fail422(
    `Tag spesies "${raw}" tidak valid. Gunakan salah satu dari: ${ARTICLE_SPECIES_TAGS.join(', ')}.`,
  );
}

export function sanitizeArticleHtml(rawHtml: string): string {
  if (rawHtml.length > MAX_HTML_CHARS) {
    fail422('Konten HTML artikel melebihi batas maksimum 300 KB.');
  }

  return sanitizeHtml(rawHtml, {
    allowedTags: [
      'p',
      'br',
      'h2',
      'h3',
      'h4',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'del',
      'code',
      'pre',
      'ul',
      'ol',
      'li',
      'blockquote',
      'hr',
      'a',
      'img',
      'figure',
      'figcaption',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'label',
      'input',
      'div',
      'span',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      ol: ['start'],
      ul: ['data-type'],
      li: ['data-type', 'data-checked'],
      input: ['type', 'checked', 'disabled'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
      h2: ['id'],
      h3: ['id'],
      h4: ['id'],
    },
    allowedSchemes: ['http', 'https'],
    allowProtocolRelative: false,
    transformTags: {
      a: (_tagName, attribs) => {
        const href = (attribs.href ?? '').trim();
        if (!href || !isSafeLinkHref(href)) {
          return { tagName: 'span', attribs: {} };
        }
        const isExternal = /^https?:\/\//i.test(href);
        return {
          tagName: 'a',
          attribs: {
            href,
            ...(isExternal ? { target: '_blank', rel: 'noopener noreferrer nofollow' } : {}),
          },
        };
      },
      img: (_tagName, attribs) => {
        const src = (attribs.src ?? '').trim();
        if (!src || !isSafeMediaOrRelativeUrl(src)) {
          return { tagName: 'span', attribs: {} };
        }
        return {
          tagName: 'img',
          attribs: {
            src,
            alt: (attribs.alt ?? '').slice(0, 240),
            ...(attribs.title ? { title: attribs.title.slice(0, 240) } : {}),
          },
        };
      },
      ol: (_tagName, attribs) => {
        const out: sanitizeHtml.Attributes = {};
        if (attribs.start !== undefined) {
          const parsed = Number.parseInt(attribs.start, 10);
          if (Number.isInteger(parsed) && parsed >= 1) {
            out.start = String(Math.min(9999, parsed));
          }
        }
        return { tagName: 'ol', attribs: out };
      },
      td: (tagName, attribs) => {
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
        return { tagName, attribs: out };
      },
      th: (tagName, attribs) => {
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
        return { tagName, attribs: out };
      },
      input: (_tagName, attribs) => {
        if (attribs.type !== 'checkbox') {
          return { tagName: 'span', attribs: {} };
        }
        return {
          tagName: 'input',
          attribs: {
            type: 'checkbox',
            disabled: 'disabled',
            ...(attribs.checked !== undefined ? { checked: 'checked' } : {}),
          },
        };
      },
    },
    disallowedTagsMode: 'discard',
  }).trim();
}

function sanitizeNodeRecursive(raw: unknown, depth: number): TiptapNode | null {
  if (depth > MAX_TIPTAP_DEPTH) {
    fail422('Struktur konten artikel terlalu bersarang.');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const type = typeof obj.type === 'string' ? obj.type : '';
  if (!ALLOWED_TIPTAP_NODE_TYPES.has(type)) {
    return null;
  }

  const node: TiptapNode = { type };

  if (type === 'text') {
    if (typeof obj.text !== 'string') return null;
    node.text = obj.text;
    if (Array.isArray(obj.marks)) {
      const cleanMarks: TiptapMark[] = [];
      for (const m of obj.marks) {
        if (!m || typeof m !== 'object') continue;
        const mObj = m as Record<string, unknown>;
        const mType = typeof mObj.type === 'string' ? mObj.type : '';
        if (!ALLOWED_TIPTAP_MARK_TYPES.has(mType)) continue;
        if (mType === 'link') {
          const href =
            mObj.attrs && typeof mObj.attrs === 'object'
              ? String((mObj.attrs as Record<string, unknown>).href ?? '').trim()
              : '';
          if (!isSafeLinkHref(href)) continue;
          cleanMarks.push({ type: 'link', attrs: { href } });
        } else {
          cleanMarks.push({ type: mType });
        }
      }
      if (cleanMarks.length > 0) node.marks = cleanMarks;
    }
    return node;
  }

  if (obj.attrs && typeof obj.attrs === 'object' && !Array.isArray(obj.attrs)) {
    const rawAttrs = obj.attrs as Record<string, unknown>;
    if (type === 'heading') {
      const lvl = Number(rawAttrs.level);
      node.attrs = { level: lvl === 3 ? 3 : lvl === 4 ? 4 : 2 };
    } else if (type === 'image') {
      const src = typeof rawAttrs.src === 'string' ? rawAttrs.src.trim() : '';
      if (!isSafeMediaOrRelativeUrl(src)) {
        return null;
      }
      node.attrs = {
        src,
        alt: typeof rawAttrs.alt === 'string' ? rawAttrs.alt.slice(0, 240) : '',
        ...(typeof rawAttrs.title === 'string' && rawAttrs.title.trim()
          ? { title: rawAttrs.title.trim().slice(0, 240) }
          : {}),
      };
    } else if (type === 'taskItem') {
      node.attrs = { checked: Boolean(rawAttrs.checked) };
    } else if (type === 'orderedList') {
      const start = Number(rawAttrs.start);
      if (Number.isInteger(start) && start >= 1) {
        node.attrs = { start: Math.min(9999, start) };
      }
    } else if (type === 'tableHeader' || type === 'tableCell') {
      const colspan = Number(rawAttrs.colspan);
      const rowspan = Number(rawAttrs.rowspan);
      const attrs: Record<string, unknown> = {};
      if (Number.isInteger(colspan) && colspan > 1 && colspan <= 12) attrs.colspan = colspan;
      if (Number.isInteger(rowspan) && rowspan > 1 && rowspan <= 20) attrs.rowspan = rowspan;
      if (Object.keys(attrs).length > 0) node.attrs = attrs;
    }
  } else if (type === 'image') {
    return null;
  }

  if (Array.isArray(obj.content)) {
    const children: TiptapNode[] = [];
    for (const child of obj.content) {
      const cleanChild = sanitizeNodeRecursive(child, depth + 1);
      if (cleanChild) children.push(cleanChild);
    }
    if (children.length > 0) {
      node.content = children;
    }
  }

  return node;
}

export function sanitizeTiptapJson(raw: unknown): TiptapNode {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    fail422('Konten rich text (content_json) harus berupa objek dokumen Tiptap yang valid.');
  }
  const serialized = JSON.stringify(raw);
  if (serialized.length > MAX_TIPTAP_JSON_BYTES) {
    fail422('Ukuran konten artikel melebihi batas maksimum 250 KB.');
  }
  const clean = sanitizeNodeRecursive(raw, 0);
  if (!clean || clean.type !== 'doc') {
    fail422('Dokumen rich text artikel wajib memiliki root type "doc".');
  }
  return clean;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderNodeToHtml(node: TiptapNode): string {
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
        case 'code':
          out = `<code>${out}</code>`;
          break;
        case 'link': {
          const href = String(mark.attrs?.href ?? '');
          if (isSafeLinkHref(href)) {
            const ext = /^https?:\/\//i.test(href)
              ? ' target="_blank" rel="noopener noreferrer nofollow"'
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

  const inner = (node.content ?? []).map(renderNodeToHtml).join('');

  switch (node.type) {
    case 'doc':
      return inner;
    case 'paragraph':
      return inner ? `<p>${inner}</p>` : '<p><br></p>';
    case 'heading': {
      const level = Number(node.attrs?.level);
      const tag = level === 3 ? 'h3' : level === 4 ? 'h4' : 'h2';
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
    case 'taskList':
      return `<ul data-type="taskList">${inner}</ul>`;
    case 'taskItem': {
      const checked = Boolean(node.attrs?.checked);
      return `<li data-type="taskItem" data-checked="${checked ? 'true' : 'false'}"><label><input type="checkbox" disabled="disabled"${checked ? ' checked="checked"' : ''}></label><div>${inner}</div></li>`;
    }
    case 'blockquote':
      return `<blockquote>${inner}</blockquote>`;
    case 'codeBlock':
      return `<pre><code>${inner}</code></pre>`;
    case 'horizontalRule':
      return '<hr>';
    case 'hardBreak':
      return '<br>';
    case 'image': {
      const src = String(node.attrs?.src ?? '');
      if (!isSafeMediaOrRelativeUrl(src)) return '';
      const alt = escapeHtml(String(node.attrs?.alt ?? ''));
      const title = node.attrs?.title ? ` title="${escapeHtml(String(node.attrs.title))}"` : '';
      return `<figure><img src="${escapeHtml(src)}" alt="${alt}"${title}></figure>`;
    }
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

export function renderTiptapJsonToSafeHtml(doc: TiptapNode): string {
  return sanitizeArticleHtml(renderNodeToHtml(doc));
}

function collectPlainTextFromTiptap(node: TiptapNode, out: string[]): void {
  if (node.text) out.push(node.text);
  for (const child of node.content ?? []) {
    collectPlainTextFromTiptap(child, out);
  }
}

export function estimateReadingMinutes(params: {
  contentJson?: TiptapNode | null;
  contentHtml?: string | null;
  sections?: Array<{ heading: string; paragraphs: string[]; checklist?: string[] }>;
}): { wordCount: number; readingMinutes: number } {
  let plain = '';
  if (params.contentJson) {
    const parts: string[] = [];
    collectPlainTextFromTiptap(params.contentJson, parts);
    plain = parts.join(' ');
  } else if (params.contentHtml) {
    plain = params.contentHtml.replace(/<[^>]+>/g, ' ');
  } else if (params.sections && params.sections.length > 0) {
    plain = params.sections
      .flatMap((s) => [s.heading, ...s.paragraphs, ...(s.checklist ?? [])])
      .join(' ');
  }

  const words = plain
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  const wordCount = words.length;
  const readingMinutes = Math.max(1, Math.min(60, Math.ceil(wordCount / 200)));
  return { wordCount, readingMinutes };
}

export function resolveArticleContentPayload(params: {
  contentJson?: unknown;
  contentHtml?: string | null;
}): { contentJson: TiptapNode | null; contentHtml: string | null } {
  if (params.contentJson !== undefined && params.contentJson !== null) {
    const cleanJson = sanitizeTiptapJson(params.contentJson);
    const derivedHtml = renderTiptapJsonToSafeHtml(cleanJson);
    return { contentJson: cleanJson, contentHtml: derivedHtml };
  }
  if (params.contentHtml !== undefined && params.contentHtml !== null) {
    const cleanHtml = sanitizeArticleHtml(params.contentHtml);
    return { contentJson: null, contentHtml: cleanHtml || null };
  }
  return { contentJson: null, contentHtml: null };
}
