'use client';

import { CredentialsPanel } from '@/components/integrations/credentials-panel';
import { ReengagementPanel } from '@/components/integrations/reengagement-panel';
import { WebhookEndpointsPanel } from '@/components/integrations/webhook-endpoints-panel';
import { WhatsappChannelsPanel } from '@/components/integrations/whatsapp-channels-panel';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';

export type IntegrationsSectionId = 'credentials' | 'whatsapp' | 'webhooks' | 'reengagement';

export function IntegrationsPageContent({
  orgId,
  orgSlug,
  branchId,
  can,
  hasEntitlement,
  section,
}: {
  orgId: string;
  orgSlug: string;
  branchId?: string;
  can: (p: string) => boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
  section?: IntegrationsSectionId;
}) {
  const canCredentials = can('integration.credential.manage');
  const canWhatsapp =
    can('integration.whatsapp.manage') &&
    (hasEntitlement ? hasEntitlement('module.whatsapp') : true);
  const canWebhooks =
    can('integration.webhook.manage') &&
    (hasEntitlement ? hasEntitlement('module.webhooks') : true);

  const isAuthorized = (id: IntegrationsSectionId): boolean => {
    if (id === 'credentials') return canCredentials;
    if (id === 'whatsapp' || id === 'reengagement') return canWhatsapp;
    return canWebhooks;
  };

  const order: readonly IntegrationsSectionId[] = [
    'credentials',
    'whatsapp',
    'webhooks',
    'reengagement',
  ];

  const activeSection = section
    ? isAuthorized(section)
      ? section
      : null
    : (order.find((id) => isAuthorized(id)) ?? null);

  if (!activeSection) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      {activeSection === 'credentials' && <CredentialsPanel orgId={orgId} orgSlug={orgSlug} />}
      {activeSection === 'whatsapp' && <WhatsappChannelsPanel orgId={orgId} orgSlug={orgSlug} />}
      {activeSection === 'webhooks' && <WebhookEndpointsPanel orgId={orgId} orgSlug={orgSlug} />}
      {activeSection === 'reengagement' && (
        <ReengagementPanel orgId={orgId} orgSlug={orgSlug} branchId={branchId} />
      )}
    </div>
  );
}
