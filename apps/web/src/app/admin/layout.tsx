import { AppShell } from '@/components/shell';
import { requireAccess } from '@/lib/server-auth';
export const metadata = { robots: { index: false, follow: false } };
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAccess('admin');
  return <AppShell mode="admin">{children}</AppShell>;
}
