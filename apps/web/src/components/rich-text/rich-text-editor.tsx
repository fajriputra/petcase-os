'use client';

import Image from '@tiptap/extension-image';
import Placeholder from '@tiptap/extension-placeholder';
import { TableKit } from '@tiptap/extension-table';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  CheckSquare,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiRequest, describeApiError } from '@/lib/api-client';
import { cn } from '@/lib/cn';
import { resolveApiMediaUrl } from '@/lib/media-url';
import { toast } from '@/stores/toast.store';
import type { RichTextEditorProps } from './rich-text.types';
import { countWordsFromHtml, readFileAsDataUrl } from './rich-text.utils';

function normalizeEmptyEditorHtml(html: string | null | undefined): string {
  const trimmed = (html ?? '').trim();
  return trimmed === '<p></p>' ? '' : trimmed;
}

/**
 * Kustomisasi TipTap Image agar DOM kanvas editor merender URL media absolut melalui
 * `resolveApiMediaUrl(...)` (anti-404 lintas-origin), sementara `node.attrs.src`,
 * `editor.getHTML()`, dan `editor.getJSON()` tetap menyimpan path kanonis `/api/v1/public/media/...`.
 */
const ApiMediaImage = Image.extend({
  addNodeView() {
    if (typeof document === 'undefined') return null;
    const baseAttrs = this.options.HTMLAttributes;
    return ({ node }) => {
      const img = document.createElement('img');

      const syncAttrs = (attrs: Record<string, unknown>) => {
        for (const [key, value] of Object.entries(baseAttrs)) {
          if (key === 'src') continue;
          if (value != null && value !== false) {
            img.setAttribute(key, String(value));
          }
        }
        for (const key of ['alt', 'title', 'width', 'height'] as const) {
          const val = attrs[key];
          if (val != null && val !== '') {
            img.setAttribute(key, String(val));
          } else {
            img.removeAttribute(key);
          }
        }
        const rawSrc = typeof attrs.src === 'string' ? attrs.src : '';
        const resolved = resolveApiMediaUrl(rawSrc);
        if (resolved) {
          if (img.getAttribute('src') !== resolved) {
            img.setAttribute('src', resolved);
          }
        } else {
          img.removeAttribute('src');
        }
      };

      syncAttrs(node.attrs);

      return {
        dom: img,
        update(updatedNode) {
          if (updatedNode.type !== node.type) return false;
          syncAttrs(updatedNode.attrs);
          return true;
        },
      };
    };
  },
});

function ToolbarButton({
  active,
  disabled,
  title,
  onClick,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs transition-colors',
        active
          ? 'border-forest-700 bg-forest-700 text-white'
          : 'border-transparent text-ink-soft hover:border-line hover:bg-white hover:text-ink',
        disabled && 'cursor-not-allowed opacity-40',
      )}
    >
      {children}
    </button>
  );
}

const DEFAULT_VARIANT_PLACEHOLDERS = {
  full: 'Tulis panduan lengkap di sini… Gunakan judul, checklist, tabel, atau sisipkan foto agar mudah dibaca.',
  mini: 'Tulis penjelasan rapi di sini… Gunakan cetak tebal, daftar poin, atau tautan bila diperlukan.',
  inline: 'Tulis teks singkat di sini…',
} as const;

const DEFAULT_VARIANT_MIN_HEIGHTS = {
  full: 'min-h-[280px]',
  mini: 'min-h-[120px]',
  inline: 'min-h-[84px]',
} as const;

export function RichTextEditor({
  valueJson,
  valueHtml,
  placeholder,
  minHeightClassName,
  variant = 'full',
  hideStats,
  hideImageUpload = false,
  disabled = false,
  uploadEndpoint = '/guides/media/upload',
  onChange,
}: RichTextEditorProps) {
  const isFull = variant === 'full';
  const isInline = variant === 'inline';
  const showStrike = !isInline;
  const showLists = !isInline;
  const resolvedPlaceholder = placeholder ?? DEFAULT_VARIANT_PLACEHOLDERS[variant];
  const resolvedMinHeight = minHeightClassName ?? DEFAULT_VARIANT_MIN_HEIGHTS[variant];
  const showStats = hideStats !== undefined ? !hideStats : isFull;
  const showImageUpload = isFull && !hideImageUpload;

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastEmittedHtmlRef = useRef<string | null>(null);
  const lastEmittedJsonRef = useRef<Record<string, unknown> | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [linkInputOpen, setLinkInputOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [stats, setStats] = useState(() => countWordsFromHtml(valueHtml ?? ''));

  const editor = useEditor({
    immediatelyRender: false,
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: isFull ? { levels: [2, 3] } : false,
        blockquote: isFull ? {} : false,
        horizontalRule: isFull ? {} : false,
        bulletList: isInline ? false : {},
        orderedList: isInline ? false : {},
        strike: isInline ? false : {},
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: {
            rel: 'noopener noreferrer nofollow',
            class: 'text-forest-700 underline underline-offset-2',
          },
        },
      }),
      ...(isFull
        ? [
            ApiMediaImage.configure({
              allowBase64: false,
              HTMLAttributes: {
                class: 'my-4 max-h-96 rounded-xl border border-line object-cover',
              },
            }),
            TaskList,
            TaskItem.configure({ nested: true }),
            TableKit.configure({
              table: { resizable: false },
            }),
          ]
        : []),
      Placeholder.configure({ placeholder: resolvedPlaceholder }),
    ],
    content: valueJson ?? valueHtml ?? '',
    editorProps: {
      attributes: {
        class: cn(
          'pawsnora-prose focus:outline-none text-sm leading-relaxed text-ink',
          isFull
            ? 'px-4 py-3'
            : 'px-3.5 py-2.5 [&>*+*]:!mt-1.5 [&_p]:!my-1 [&_p:first-child]:!mt-0 [&_ul]:!my-1 [&_ol]:!my-1',
          resolvedMinHeight,
        ),
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      const json = ed.getJSON() as Record<string, unknown>;
      lastEmittedHtmlRef.current = html;
      lastEmittedJsonRef.current = json;
      if (showStats) {
        setStats(countWordsFromHtml(html));
      }
      onChange({ json, html });
    },
  });

  // Sinkronisasi ketika konten eksternal berubah (mis. membuka artikel berbeda untuk diedit)
  useEffect(() => {
    if (!editor) return;
    const targetHtml = valueHtml ?? '';
    const normalizedTarget = normalizeEmptyEditorHtml(targetHtml);
    const normalizedLastEmitted =
      lastEmittedHtmlRef.current !== null
        ? normalizeEmptyEditorHtml(lastEmittedHtmlRef.current)
        : null;
    if (
      normalizedLastEmitted !== null &&
      normalizedLastEmitted === normalizedTarget &&
      (valueJson ?? null) === lastEmittedJsonRef.current
    ) {
      return;
    }
    const nextContent = valueJson ?? targetHtml;
    const currentHtml = editor.getHTML();
    const normalizedCurrent = normalizeEmptyEditorHtml(currentHtml);
    if (
      (valueJson && valueJson !== lastEmittedJsonRef.current) ||
      normalizedCurrent !== normalizedTarget
    ) {
      editor.commands.setContent(nextContent || '', { emitUpdate: false });
      const resolvedHtml = editor.getHTML();
      lastEmittedHtmlRef.current = resolvedHtml;
      lastEmittedJsonRef.current = valueJson ?? null;
      setStats(countWordsFromHtml(resolvedHtml));
    } else {
      lastEmittedHtmlRef.current = currentHtml;
      lastEmittedJsonRef.current = valueJson ?? null;
    }
  }, [editor, valueJson, valueHtml]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!disabled);
  }, [editor, disabled]);

  const handleImageSelected = async (file: File | undefined) => {
    if (!file || !editor) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Format gambar harus JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Ukuran gambar maksimal 5 MB.');
      return;
    }
    setUploadingImage(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await apiRequest<{ url: string }>(uploadEndpoint, {
        method: 'POST',
        body: { data_url: dataUrl, purpose: 'INLINE' },
      });
      editor
        .chain()
        .focus()
        .setImage({ src: res.data.url, alt: file.name.replace(/\.[^.]+$/, '') })
        .run();
      toast.success('Gambar berhasil disisipkan ke artikel.');
    } catch (err) {
      toast.error(describeApiError(err, 'Gagal mengunggah gambar artikel.'));
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const applyLink = () => {
    if (!editor) return;
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      setLinkInputOpen(false);
      return;
    }
    if (!/^(https?:\/\/|\/(?!\/))/i.test(trimmed)) {
      toast.error('Tautan harus diawali https://, http://, atau path lokal /…');
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: trimmed }).run();
    setLinkUrl('');
    setLinkInputOpen(false);
  };

  return (
    <div className="overflow-hidden rounded-xl border border-line-strong bg-white focus-within:border-forest-700 focus-within:ring-2 focus-within:ring-forest-700/15">
      {/* Toolbar */}
      <div
        className={cn(
          'flex flex-wrap items-center gap-1 border-b border-line bg-paper/75',
          isFull ? 'px-2.5 py-2' : 'px-2 py-1.5',
        )}
      >
        {isFull && (
          <>
            <ToolbarButton
              title="Judul Bagian (H2)"
              active={editor?.isActive('heading', { level: 2 })}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
            >
              <Heading2 className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              title="Subjudul (H3)"
              active={editor?.isActive('heading', { level: 3 })}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
            >
              <Heading3 className="h-4 w-4" />
            </ToolbarButton>

            <span className="mx-0.5 h-5 w-px bg-line" aria-hidden="true" />
          </>
        )}

        <ToolbarButton
          title="Tebal (Bold)"
          active={editor?.isActive('bold')}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleBold().run()}
        >
          <Bold className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          title="Miring (Italic)"
          active={editor?.isActive('italic')}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          title="Garis Bawah"
          active={editor?.isActive('underline')}
          disabled={disabled || !editor}
          onClick={() => editor?.chain().focus().toggleUnderline().run()}
        >
          <UnderlineIcon className="h-4 w-4" />
        </ToolbarButton>
        {showStrike && (
          <ToolbarButton
            title="Coret"
            active={editor?.isActive('strike')}
            disabled={disabled || !editor}
            onClick={() => editor?.chain().focus().toggleStrike().run()}
          >
            <Strikethrough className="h-4 w-4" />
          </ToolbarButton>
        )}

        {showLists && (
          <>
            <span className="mx-0.5 h-5 w-px bg-line" aria-hidden="true" />

            <ToolbarButton
              title="Daftar Poin"
              active={editor?.isActive('bulletList')}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
            >
              <List className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              title="Daftar Bernomor"
              active={editor?.isActive('orderedList')}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
            >
              <ListOrdered className="h-4 w-4" />
            </ToolbarButton>
          </>
        )}

        {isFull && (
          <>
            <ToolbarButton
              title="Checklist Perawatan"
              active={editor?.isActive('taskList')}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleTaskList().run()}
            >
              <CheckSquare className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              title="Kutipan / Tips Penting"
              active={editor?.isActive('blockquote')}
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
            >
              <Quote className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              title="Sisipkan Tabel (3×3)"
              active={editor?.isActive('table')}
              disabled={disabled || !editor}
              onClick={() =>
                editor
                  ?.chain()
                  .focus()
                  .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
                  .run()
              }
            >
              <TableIcon className="h-4 w-4" />
            </ToolbarButton>
            <ToolbarButton
              title="Garis Pemisah"
              disabled={disabled || !editor}
              onClick={() => editor?.chain().focus().setHorizontalRule().run()}
            >
              <Minus className="h-4 w-4" />
            </ToolbarButton>
          </>
        )}

        <span className="mx-0.5 h-5 w-px bg-line" aria-hidden="true" />

        <ToolbarButton
          title="Sisipkan Tautan"
          active={editor?.isActive('link') || linkInputOpen}
          disabled={disabled || !editor}
          onClick={() => {
            const existing = editor?.getAttributes('link').href as string | undefined;
            setLinkUrl(existing ?? '');
            setLinkInputOpen((prev) => !prev);
          }}
        >
          <Link2 className="h-4 w-4" />
        </ToolbarButton>
        {editor?.isActive('link') && (
          <ToolbarButton
            title="Hapus Tautan"
            disabled={disabled}
            onClick={() => editor.chain().focus().unsetLink().run()}
          >
            <Unlink className="h-4 w-4" />
          </ToolbarButton>
        )}
        {showImageUpload && (
          <>
            <ToolbarButton
              title="Unggah & Sisipkan Gambar (JPG/PNG/WebP maks 5 MB)"
              disabled={disabled || !editor || uploadingImage}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploadingImage ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImagePlus className="h-4 w-4" />
              )}
            </ToolbarButton>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleImageSelected(e.target.files?.[0])}
            />
          </>
        )}

        <span className="mx-0.5 h-5 w-px bg-line" aria-hidden="true" />

        <ToolbarButton
          title="Urungkan (Undo)"
          disabled={disabled || !editor?.can().undo()}
          onClick={() => editor?.chain().focus().undo().run()}
        >
          <Undo2 className="h-4 w-4" />
        </ToolbarButton>
        <ToolbarButton
          title="Ulangi (Redo)"
          disabled={disabled || !editor?.can().redo()}
          onClick={() => editor?.chain().focus().redo().run()}
        >
          <Redo2 className="h-4 w-4" />
        </ToolbarButton>
      </div>

      {linkInputOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-forest-50/40 px-3 py-2">
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
            }}
            placeholder="https://pawsnora.com/discover atau /discover"
            className="h-8 min-w-[200px] flex-1 rounded-md border border-line-strong bg-white px-2.5 text-xs text-ink focus:border-forest-700 focus:outline-none"
          />
          <button
            type="button"
            onClick={applyLink}
            className="h-8 rounded-md bg-forest-700 px-3 text-xs font-medium text-white hover:bg-forest-800"
          >
            Pasang Tautan
          </button>
          <button
            type="button"
            onClick={() => setLinkInputOpen(false)}
            className="h-8 rounded-md border border-line-strong bg-white px-2.5 text-xs text-ink-soft hover:text-ink"
          >
            Tutup
          </button>
        </div>
      )}

      <EditorContent editor={editor} />

      {showStats && (
        <div className="flex items-center justify-between border-t border-line bg-paper/45 px-3.5 py-1.5 text-[11px] text-ink-mute">
          <span>
            {stats.wordCount} kata · Estimasi baca ±{stats.readingMinutes} menit
          </span>
          <span>Konten disanitasi otomatis saat disimpan</span>
        </div>
      )}
    </div>
  );
}
