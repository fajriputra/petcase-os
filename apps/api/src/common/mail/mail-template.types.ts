export interface MailIcalEvent {
  method: 'REQUEST' | 'CANCEL' | 'PUBLISH';
  content: string;
  filename?: string;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  icalEvent?: MailIcalEvent;
}

export type MailBadgeTone = 'forest' | 'info' | 'warning' | 'danger' | 'neutral';

export interface MailBadge {
  text: string;
  tone?: MailBadgeTone;
}

export interface MailHighlightBox {
  label: string;
  value: string;
  hint?: string;
}

export interface MailDetailRow {
  label: string;
  value: string;
  emphasize?: boolean;
}

export interface MailItemsTable {
  title?: string;
  columns: [string, string, string];
  rows: Array<[string, string, string]>;
  footerLabel?: string;
  footerValue?: string;
}

export type MailNoticeTone = 'info' | 'warning' | 'forest';

export interface MailNoticeBox {
  tone?: MailNoticeTone;
  title?: string;
  text: string;
}

export interface ActionEmailParams {
  to: string;
  subject: string;
  heading: string;
  body: string;
  brandName?: string;
  brandSubtitle?: string;
  badge?: MailBadge;
  highlightBox?: MailHighlightBox;
  details?: MailDetailRow[];
  itemsTable?: MailItemsTable;
  noticeBox?: MailNoticeBox;
  actionLabel?: string;
  actionUrl?: string;
  secondaryActionLabel?: string;
  secondaryActionUrl?: string;
  footnote: string;
  icalEvent?: MailIcalEvent;
}

export type ActionEmailTemplateInput = Omit<ActionEmailParams, 'to' | 'icalEvent' | 'subject'> & {
  subject?: string;
};

export interface BuiltEmailTemplate {
  html: string;
  text: string;
}
