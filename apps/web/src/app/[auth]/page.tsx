import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { AuthForm } from '@/components/auth';
import { Loading } from '@/components/ui';
export default async function AuthPage({ params }: { params: Promise<{ auth: string }> }) {
  const { auth } = await params;
  if (!['login', 'register', 'forgot-password', 'reset-password', 'verify-email'].includes(auth))
    notFound();
  return (
    <Suspense fallback={<Loading />}>
      <AuthForm mode={auth} />
    </Suspense>
  );
}
