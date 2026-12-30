import 'server-only';
import { cookies } from 'next/headers';
import { redirect, notFound } from 'next/navigation';
export async function requireAccess(mode: 'organization' | 'attendee' | 'admin', slug?: string) {
  const jar = await cookies();
  const cookie = jar.toString();
  const origin = process.env.API_INTERNAL_URL || 'http://localhost:4000';
  const res = await fetch(`${origin}/api/v1/auth/session`, {
    headers: { cookie },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Unable to verify your session. Please try again.');
  const session = (await res.json()).data;
  if (!session.user)
    redirect(
      `/login?next=${encodeURIComponent(mode === 'organization' ? `/org/${slug}` : mode === 'admin' ? '/admin' : '/app')}`,
    );
  if (mode === 'admin' && !session.user.isSuperAdmin) notFound();
  if (mode === 'organization') {
    const workspace = await fetch(`${origin}/api/v1/workspaces/${encodeURIComponent(slug!)}`, {
      headers: { cookie },
      cache: 'no-store',
    });
    if ([403, 404].includes(workspace.status)) notFound();
    if (!workspace.ok) throw new Error('Unable to load your workspace.');
  }
  return session;
}
