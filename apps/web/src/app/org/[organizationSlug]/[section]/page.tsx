import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { Directory, TicketDesk, Invitations, Finance, Analytics } from '@/components/operations';
import { Team, Roles, Subscription, OrganizationSettings } from '@/components/management';
import { Loading } from '@/components/ui';
export default async function WorkspaceSection({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const map: Record<string, React.ReactNode> = {
    registrations: <Directory type="registrations" />,
    attendees: <Directory type="attendees" />,
    tickets: <TicketDesk />,
    invitations: <Invitations />,
    finance: <Finance />,
    analytics: <Analytics />,
    team: <Team />,
    roles: <Roles />,
    subscription: <Subscription />,
    settings: <OrganizationSettings />,
  };
  if (!map[section]) notFound();
  return <Suspense fallback={<Loading />}>{map[section]}</Suspense>;
}
