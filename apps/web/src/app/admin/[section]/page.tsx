import { AdminOperations } from '@/components/admin-operations';
import { notFound } from 'next/navigation';
import { AdminSection } from '@/components/admin';
export default async function AdminPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (
    ![
      'organizations',
      'users',
      'subscriptions',
      'plans',
      'revenue',
      'transactions',
      'audit-logs',
      'operations',
      'settings',
    ].includes(section)
  )
    notFound();
  if (section === 'operations') return <AdminOperations />;
  return <AdminSection section={section} />;
}
