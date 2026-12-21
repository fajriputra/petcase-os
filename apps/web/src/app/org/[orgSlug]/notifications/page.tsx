import { NotificationsView } from '@/components/notifications/notifications-view';

export default async function NotificationsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  return <NotificationsView orgSlug={orgSlug} />;
}
