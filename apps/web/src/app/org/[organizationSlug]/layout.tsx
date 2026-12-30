import { AppShell } from '@/components/shell';
import { requireAccess } from '@/lib/server-auth';
export const metadata = { robots: { index: false, follow: false } };
export default async function OrgLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ organizationSlug: string }>;
}) {
  const { organizationSlug } = await params;
  await requireAccess('organization', organizationSlug);
  return <AppShell slug={organizationSlug}>{children}</AppShell>;
}
