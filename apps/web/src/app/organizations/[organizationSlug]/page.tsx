import { Organizer } from '@/components/organizer';
export default async function OrganizerPage({
  params,
}: {
  params: Promise<{ organizationSlug: string }>;
}) {
  const { organizationSlug } = await params;
  return <Organizer slug={organizationSlug} />;
}
