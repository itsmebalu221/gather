import { AppShell } from '@/components/shell';
import { requireAccess } from '@/lib/server-auth';
export const metadata = { robots: { index: false, follow: false } };
export default async function AttendeeLayout({ children }: { children: React.ReactNode }) {
  await requireAccess('attendee');
  return <AppShell mode="attendee">{children}</AppShell>;
}
