import { Suspense } from 'react';
import { EventDetail } from '@/components/event-detail';
import { Loading } from '@/components/ui';
import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { redirect, notFound } from 'next/navigation';
async function read(slug: string, cookie = '', invitation = '') {
  const res = await fetch(
    `${process.env.API_INTERNAL_URL || 'http://localhost:4000'}/api/v1/events/${encodeURIComponent(slug)}${invitation ? `?invitation=${encodeURIComponent(invitation)}` : ''}`,
    { cache: 'no-store', headers: { cookie } },
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('The event service is temporarily unavailable.');
  return (await res.json()).data;
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ eventSlug: string }>;
}): Promise<Metadata> {
  const { eventSlug } = await params;
  const e = await read(eventSlug);
  if (!e || e.visibility !== 'PUBLIC')
    return { title: 'Private experience', robots: { index: false, follow: false } };
  return {
    title: e.title,
    description: e.summary,
    alternates: { canonical: `/events/${eventSlug}` },
    openGraph: { title: e.title, description: e.summary, type: 'website' },
  };
}
export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ eventSlug: string }>;
  searchParams: Promise<{ invitation?: string }>;
}) {
  const { eventSlug } = await params;
  const { invitation } = await searchParams;
  const cookie = (await cookies()).toString();
  if (invitation) {
    const res = await fetch(
      `${process.env.API_INTERNAL_URL || 'http://localhost:4000'}/api/v1/auth/session`,
      { headers: { cookie }, cache: 'no-store' },
    );
    if (!res.ok) throw new Error('Unable to verify your invitation.');
    const session = (await res.json()).data;
    if (!session.user)
      redirect(
        `/login?next=${encodeURIComponent(`/events/${eventSlug}?invitation=${encodeURIComponent(invitation)}`)}`,
      );
  }
  const e = await read(eventSlug, cookie, invitation);
  if (!e) notFound();
  const structured =
    e && e.visibility === 'PUBLIC'
      ? {
          '@context': 'https://schema.org',
          '@type': 'Event',
          name: e.title,
          description: e.summary,
          startDate: e.startAt,
          endDate: e.endAt,
          eventStatus: 'https://schema.org/EventScheduled',
          eventAttendanceMode:
            e.venue?.mode === 'ONLINE'
              ? 'https://schema.org/OnlineEventAttendanceMode'
              : 'https://schema.org/OfflineEventAttendanceMode',
          location: {
            '@type': 'Place',
            name: e.venue?.name,
            address: {
              '@type': 'PostalAddress',
              addressLocality: e.venue?.city,
              addressCountry: 'IN',
            },
          },
          organizer: { '@type': 'Organization', name: e.organization?.name },
          offers: e.ticketTypes.map((t: any) => ({
            '@type': 'Offer',
            price: t.price,
            priceCurrency: t.currency,
            availability:
              t.quantity - t.sold - t.reserved > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/SoldOut',
            url: `${process.env.WEB_ORIGIN || 'http://localhost:3000'}/events/${eventSlug}`,
          })),
        }
      : null;
  return (
    <>
      {structured && (
        <script
          type="application/ld+json"
          nonce={(await headers()).get('x-nonce') || undefined}
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replaceAll('<', '\u003c') }}
        />
      )}
      <Suspense fallback={<Loading />}>
        <EventDetail slug={eventSlug} />
      </Suspense>
    </>
  );
}
