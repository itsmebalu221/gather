'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { PublicShell } from './public';
import { Loading, ErrorState, EventCard, Empty } from './ui';
export function Organizer({ slug }: { slug: string }) {
  const q = useQuery({
    queryKey: ['organizer', slug],
    queryFn: () => api(`/organizations/${slug}`),
  });
  if (q.isLoading)
    return (
      <PublicShell>
        <Loading />
      </PublicShell>
    );
  if (q.error)
    return (
      <PublicShell>
        <ErrorState error={q.error} />
      </PublicShell>
    );
  const o = q.data;
  return (
    <PublicShell>
      <main className="public-main">
        <div className="public-title">
          <span className="eyebrow">MEET YOUR ORGANIZER</span>
          <h1>{o.name}</h1>
          <p style={{ maxWidth: 650, lineHeight: 1.9 }}>{o.description}</p>
          {o.website && (
            <a
              href={o.website}
              target="_blank"
              rel="noopener noreferrer"
              className="text-link"
              style={{ marginTop: 20 }}
            >
              Visit their website
            </a>
          )}
          <p style={{ fontSize: 12, marginTop: 15 }}>
            Questions about your booking?{' '}
            <a className="text-link" href={`mailto:${o.contactEmail}`}>
              {o.contactEmail}
            </a>
          </p>
        </div>
        <div className="section-heading">
          <h2>What they’re bringing to life.</h2>
        </div>
        {o.events.length ? (
          <div className="events-grid">
            {o.events.map((e: any) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        ) : (
          <Empty
            title="More good things are on their way."
            description="Check back for upcoming experiences from this organizer."
          />
        )}
      </main>
    </PublicShell>
  );
}
