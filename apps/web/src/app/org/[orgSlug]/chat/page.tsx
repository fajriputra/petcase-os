import { BranchChatView } from '@/components/chat/branch-chat-view';

export default async function BranchChatPage({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  return <BranchChatView orgSlug={orgSlug} />;
}
