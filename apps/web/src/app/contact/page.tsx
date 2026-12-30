import { PublicShell } from '@/components/public';
import Link from 'next/link';
export const metadata = { title: 'Get in touch' };
export default async function Contact() {
  let email: string | null = null;
  try {
    const res = await fetch(
      `${process.env.API_INTERNAL_URL || 'http://localhost:4000'}/api/v1/support`,
      { cache: 'no-store' },
    );
    if (res.ok) email = (await res.json()).data.email;
  } catch {}
  return (
    <PublicShell>
      <main className="prose-page">
        <span className="eyebrow">LET’S START A CONVERSATION</span>
        <h1>
          A little help
          <br />
          goes a long way.
        </h1>
        <p>
          For questions about an event, a booking, or a refund, start with the organizer listed on
          the event page. They know the experience best.
        </p>
        <h2>Looking for your booking?</h2>
        <p>
          Your bookings, tickets, and payment status are always available in your attendee account.
        </p>
        <Link className="button primary" href="/app/bookings">
          Open my bookings
        </Link>
        <h2>Bringing an event to life?</h2>
        <p>
          Create a workspace to explore the platform, or compare our plans to find the right fit for
          your team.
        </p>
        <Link className="button secondary" href="/pricing">
          Explore organizer plans
        </Link>
        {email ? (
          <p>
            Platform support:{' '}
            <a className="text-link" href={`mailto:${email}`}>
              {email}
            </a>
          </p>
        ) : (
          <p className="page-note">
            A platform support email can be configured by the administrator before launch.
          </p>
        )}
      </main>
    </PublicShell>
  );
}
