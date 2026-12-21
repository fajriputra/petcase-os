import { describe, expect, it } from 'vitest';
import {
  createIncidentSchema,
  createProtocolSchema,
} from '@/components/governance/governance.schemas';
import {
  createCredentialSchema,
  createWebhookSchema,
  createWhatsappSchema,
} from '@/components/integrations/integrations.schemas';

describe('Validasi Skema Zod Milestone M7 (Tata Kelola & Integrasi)', () => {
  it('menolak URL webhook non-HTTPS di sisi klien', () => {
    const res = createWebhookSchema.safeParse({
      url: 'http://example.com/webhook',
      events_csv: 'invoice.issued',
    });
    expect(res.success).toBe(false);
  });

  it('menerima kredensial, kanal WA, protokol klinis, insiden, dan webhook HTTPS valid', () => {
    expect(
      createCredentialSchema.safeParse({
        provider: 'MIDTRANS',
        label: 'Midtrans Live',
        api_key: 'SB-Mid-server-1234',
      }).success,
    ).toBe(true);
    expect(
      createWhatsappSchema.safeParse({
        adapter_type: 'WHATSAPP_CLOUD_OFFICIAL',
        phone_number_display: '+628123456789',
        sender_identifier: '1234567890',
        accept_opt_in_policy: true,
      }).success,
    ).toBe(true);
    expect(
      createWebhookSchema.safeParse({
        url: 'https://hooks.partner.id/petcare',
        events_csv: 'invoice.issued,payment.succeeded',
      }).success,
    ).toBe(true);
    expect(
      createProtocolSchema.safeParse({
        code: 'SOP-01',
        title: 'SOP Triase IGD',
        category: 'TRIAGE',
      }).success,
    ).toBe(true);
    expect(
      createIncidentSchema.safeParse({
        incident_type: 'SAFETY',
        severity: 'MODERATE',
        description: 'Pintu ruang isolasi perlu perbaikan engsel',
      }).success,
    ).toBe(true);
  });
});
