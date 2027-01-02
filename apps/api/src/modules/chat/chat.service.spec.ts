import type { AuthContext } from '../../common/auth/auth.types';
import type { AppConfigService } from '../../config/app-config.service';
import type { PrismaService } from '../../database/prisma.service';
import type { StorageService } from '../../storage/storage.service';
import type { AuditService } from '../audit/audit.service';
import type { AutoNotificationService } from '../notifications/auto-notification.service';
import type { ExpoPushService } from '../notifications/expo-push.service';
import type { RealtimeService } from '../realtime/realtime.service';
import { ChatService } from './chat.service';

describe('ChatService — 2-way chat uses Push Notification + SSE + In-App (0 email)', () => {
  const ORG_ID = '11111111-1111-4111-8111-111111111111';
  const BRANCH_ID = '22222222-2222-4222-8222-222222222222';
  const THREAD_ID = '33333333-3333-4333-8333-333333333333';
  const PORTAL_USER_ID = '44444444-4444-4444-8444-444444444444';
  const STAFF_USER_ID = '55555555-5555-4555-8555-555555555555';
  const ADMIN_USER_ID = '66666666-6666-4666-8666-666666666666';
  const CUSTOMER_ID = '77777777-7777-4777-8777-777777777777';

  function buildHarness() {
    const queryGlobal = jest.fn();
    const withPortalUserTransaction = jest.fn();
    const withTenantTransaction = jest.fn();
    const prisma = {
      queryGlobal,
      withPortalUserTransaction,
      withTenantTransaction,
    } as unknown as PrismaService;

    const audit = {
      recordInTx: jest.fn().mockResolvedValue(undefined),
    } as unknown as AuditService;

    const realtime = {
      publishBranchEvent: jest.fn(),
      publishPortalEvent: jest.fn(),
    } as unknown as RealtimeService;

    const storage = {} as unknown as StorageService;
    const config = {} as unknown as AppConfigService;

    const autoNotify = {
      findBranchNotifyTargetInTx: jest.fn().mockResolvedValue({
        organization_name: 'RSH Prana Satwa',
        organization_slug: 'rs-prana-satwa',
        branch_name: 'Kemang',
        branch_phone: '+628123456789',
        admin_user_id: ADMIN_USER_ID,
        admin_email: 'admin@pranasatwa.id',
        admin_phone: '+628123456789',
      }),
      findCustomerContactInTx: jest.fn().mockResolvedValue({
        customer_name: 'Ayu Pramesti',
        customer_phone: '+6281387654321',
        customer_email: 'ayu@gmail.com',
        branch_name: 'Kemang',
      }),
      enqueueInAppInTx: jest.fn().mockResolvedValue(true),
      enqueueWhatsappInTx: jest.fn().mockResolvedValue(true),
      sendBusinessEmailBestEffort: jest.fn(),
      sendCustomerEmailBestEffort: jest.fn(),
    } as unknown as AutoNotificationService;

    const expoPush = {
      sendToUsers: jest.fn().mockResolvedValue({ attempted: 1, sent: 1, deactivated: 0 }),
    } as unknown as ExpoPushService;

    const service = new ChatService(
      prisma,
      audit,
      realtime,
      storage,
      config,
      autoNotify,
      expoPush,
    );

    return { service, prisma, realtime, autoNotify, expoPush, queryGlobal, withPortalUserTransaction, withTenantTransaction };
  }

  it('sendPortalMessage (Customer -> Branch) sends In-App + SSE + Expo Push + WA and sends ZERO email', async () => {
    const h = buildHarness();
    h.queryGlobal.mockResolvedValue({
      rows: [
        {
          id: PORTAL_USER_ID,
          full_name: 'Ayu Pramesti',
          email: 'ayu@gmail.com',
          phone: '+6281387654321',
          email_verified_at: new Date().toISOString(),
          phone_verified_at: new Date().toISOString(),
        },
      ],
    });

    const portalClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: THREAD_ID,
              organization_id: ORG_ID,
              branch_id: BRANCH_ID,
              status: 'OPEN',
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              id: '88888888-8888-4888-8888-888888888888',
              thread_id: THREAD_ID,
              sender_user_id: PORTAL_USER_ID,
              sender_role: 'CUSTOMER',
              sender_name: 'Ayu Pramesti',
              body: 'Halo dok, apakah jadwal vaksin tersedia sore ini?',
              attachment_url: null,
              is_read_by_staff: false,
              is_read_by_customer: true,
              created_at: new Date(),
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }),
    };

    h.withPortalUserTransaction.mockImplementation((_ctx, cb) => cb(portalClient));
    h.withTenantTransaction.mockImplementation((_orgId, cb) => cb({ query: jest.fn() }));

    const auth = { userId: PORTAL_USER_ID, fullName: 'Ayu Pramesti' } as AuthContext;
    const msg = await h.service.sendPortalMessage(auth, THREAD_ID, {
      body: 'Halo dok, apakah jadwal vaksin tersedia sore ini?',
    });

    expect(msg.body).toContain('jadwal vaksin');
    expect(h.autoNotify.enqueueInAppInTx).toHaveBeenCalledTimes(1);
    expect(h.autoNotify.enqueueWhatsappInTx).toHaveBeenCalledTimes(1);
    expect(h.expoPush.sendToUsers).toHaveBeenCalledWith(
      expect.objectContaining({
        userIds: [ADMIN_USER_ID],
        category: 'transactional',
        data: expect.objectContaining({ event_type: 'chat.message.received', thread_id: THREAD_ID }),
      }),
    );
    expect(h.realtime.publishBranchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        branchId: BRANCH_ID,
        eventType: 'chat.message.received',
      }),
    );
    expect(h.autoNotify.sendBusinessEmailBestEffort).not.toHaveBeenCalled();
    expect(h.autoNotify.sendCustomerEmailBestEffort).not.toHaveBeenCalled();
  });

  it('sendStaffMessage (Branch -> Customer) triggers Portal SSE + Expo Push + In-App + WA and sends ZERO email', async () => {
    const h = buildHarness();
    const staffClient = {
      query: jest
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: THREAD_ID,
              organization_id: ORG_ID,
              branch_id: BRANCH_ID,
              customer_id: CUSTOMER_ID,
              portal_user_id: PORTAL_USER_ID,
              status: 'OPEN',
              organization_name: 'RSH Prana Satwa',
              branch_name: 'Kemang',
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [
            {
              id: '99999999-9999-4999-8999-999999999999',
              thread_id: THREAD_ID,
              sender_user_id: STAFF_USER_ID,
              sender_role: 'VETERINARIAN',
              sender_name: 'drh. Nadia Larasati',
              body: 'Halo Kak Ayu, slot jam 4 sore tersedia.',
              attachment_url: null,
              is_read_by_staff: true,
              is_read_by_customer: false,
              created_at: new Date(),
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] }),
    };

    h.withTenantTransaction.mockImplementation((_orgId, cb) => cb(staffClient));

    const auth = {
      userId: STAFF_USER_ID,
      fullName: 'drh. Nadia Larasati',
      organizationId: ORG_ID,
      activeBranchId: BRANCH_ID,
      effectivePermissions: ['clinical.encounter.draft'],
    } as unknown as AuthContext;

    const reply = await h.service.sendStaffMessage(
      auth,
      THREAD_ID,
      { body: 'Halo Kak Ayu, slot jam 4 sore tersedia.' },
      'corr-chat-test-1',
    );

    expect(reply.sender_role).toBe('VETERINARIAN');
    expect(h.autoNotify.enqueueWhatsappInTx).toHaveBeenCalledTimes(1);
    expect(h.autoNotify.enqueueInAppInTx).toHaveBeenCalledTimes(1);
    expect(h.realtime.publishPortalEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: PORTAL_USER_ID,
        eventType: 'chat.reply.received',
        title: 'Balasan Baru dari Cabang',
        message: 'drh. Nadia Larasati: Halo Kak Ayu, slot jam 4 sore tersedia.',
      }),
    );
    expect(h.realtime.publishBranchEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: ORG_ID,
        branchId: BRANCH_ID,
        eventType: 'chat.message.received',
      }),
    );
    expect(h.autoNotify.sendCustomerEmailBestEffort).not.toHaveBeenCalled();
    expect(h.autoNotify.sendBusinessEmailBestEffort).not.toHaveBeenCalled();
  });
});
