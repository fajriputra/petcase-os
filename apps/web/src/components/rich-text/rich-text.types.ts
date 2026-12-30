export interface RichTextHeadingItem {
  id: string;
  level: 2 | 3;
  text: string;
}

export interface LegacyGuideSectionLike {
  readonly heading: string;
  readonly paragraphs: readonly string[];
  readonly checklist?: readonly string[];
}

export interface RichTextValue {
  json: Record<string, unknown> | null;
  html: string;
}

export interface RichTextEditorProps {
  valueJson?: Record<string, unknown> | null;
  valueHtml?: string | null;
  placeholder?: string;
  minHeightClassName?: string;
  disabled?: boolean;
  uploadEndpoint?: string;
  onChange: (next: RichTextValue) => void;
}

export interface RichTextRendererProps {
  html?: string | null;
  legacySections?: readonly LegacyGuideSectionLike[];
  className?: string;
  onHeadingsResolved?: (headings: RichTextHeadingItem[]) => void;
}
