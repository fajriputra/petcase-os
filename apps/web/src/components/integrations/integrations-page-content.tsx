'use client';

import { CredentialsPanel } from '@/components/integrations/credentials-panel';
import { INTEGRATIONS_TABS } from '@/components/integrations/integrations.constants';
import { WebhookEndpointsPanel } from '@/components/integrations/webhook-endpoints-panel';
import { WhatsappChannelsPanel } from '@/components/integrations/whatsapp-channels-panel';
import { TabAccessDenied } from '@/components/layout/tab-access-denied';
import { TabBar } from '@/components/ui/tab-bar';
import { useAuthorizedTabs } from '@/components/ui/tab-bar.utils';

export function IntegrationsPageContent({
  orgId,
  orgSlug,
  can,
  hasEntitlement,
}: {
  orgId: string;
  orgSlug: string;
  can: (p: string) => boolean;
  hasEntitlement?: (featureCode: string | undefined) => boolean;
}) {
  const { visibleTabs, activeTab, setActiveTab } = useAuthorizedTabs(
    INTEGRATIONS_TABS,
    can,
    hasEntitlement,
  );

  if (!activeTab) return <TabAccessDenied />;

  return (
    <div className="space-y-6">
      <TabBar tabs={visibleTabs} activeTab={activeTab} onChange={setActiveTab} />
      {activeTab === 'credentials' && <CredentialsPanel orgId={orgId} orgSlug={orgSlug} />}
      {activeTab === 'whatsapp' && <WhatsappChannelsPanel orgId={orgId} orgSlug={orgSlug} />}
      {activeTab === 'webhooks' && <WebhookEndpointsPanel orgId={orgId} orgSlug={orgSlug} />}
    </div>
  );
}
