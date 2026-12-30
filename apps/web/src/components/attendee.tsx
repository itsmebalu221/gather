'use client';
import { ConsumerEmpty, MarketplaceEventCard } from './consumer/cards';
import { DigitalTicket, type BookedTicket } from './consumer/digital-ticket';
import { Illustration } from './consumer/illustrations';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  Ticket,
  Wallet,
  Users,
  Download,
  MapPin,
  Clock3,
  ShieldCheck,
  LogOut,
  Monitor,
  Smartphone,
  KeyRound,
  ArrowUpRight,
  Building2,
  ChevronDown,
  UserRound,
  Plus,
  ExternalLink,
} from 'lucide-react';
import { api, post, patch, setCsrf, money, date, launchCheckout, type Session } from '@/lib/api';
import { useSession, useToast } from './providers';
import {
  PageHeading,
  Loading,
  ErrorState,
  Empty,
  Badge,
  EventArt,
  Field,
  Submit,
  Modal,
} from './ui';
import { Stat } from './dashboard';
export function AttendeeOverview() {
  const session = useSession();
  const q = useQuery<any[]>({ queryKey: ['my-bookings'], queryFn: () => api('/me/bookings') });
  const upcoming =
    q.data?.filter(
      (b) =>
        b.status === 'CONFIRMED' &&
        new Date(b.event.endAt) > new Date() &&
        !['CANCELLED', 'ARCHIVED'].includes(b.event.status),
    ) || [];
  const explore = useQuery<any[]>({
    queryKey: ['account-recommendations'],
    queryFn: () => api('/events?limit=3'),
  });
  return (
    <>
      <PageHeading
        title={`Good plans ahead, ${session.data?.user?.name.split(' ')[0] || 'you'}.`}
        description="Manage your bookings and access your tickets."
        action={
          <Link className="button primary" href="/events">
            Find an experience
            <Plus size={16} />
          </Link>
        }
      />
      <div className="account-quick-links">
        <Link href="/app/bookings">
          <CalendarDays size={22} />
          <span>
            <strong>
              {q.data?.length || 0} {q.data?.length === 1 ? 'booking' : 'bookings'}
            </strong>
            <small>Every plan, in one place</small>
          </span>
        </Link>
        <Link href="/app/tickets">
          <Ticket size={22} />
          <span>
            <strong>Your event passes</strong>
            <small>Ready when you are</small>
          </span>
        </Link>
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : upcoming.length ? (
        <section className="account-upcoming">
          <div className="market-section-heading">
            <h2>Upcoming bookings</h2>
            <Link href="/app/bookings">All bookings</Link>
          </div>
          {upcoming.slice(0, 3).map((b) => (
            <div key={b.id} className="account-booking-preview">
              <EventArt event={b.event} small />
              <div>
                <Badge status={b.status} />
                <h3>{b.event.title}</h3>
                <p>
                  {date(b.event.startAt, {
                    weekday: 'short',
                    month: 'short',
                    day: 'numeric',
                    timeZone: b.event.timezone,
                  })}{' '}
                  · {b.event.venue?.city || 'Online'} · {b.quantity}{' '}
                  {b.quantity === 1 ? 'guest' : 'guests'}
                </p>
              </div>
              <Link className="button secondary" href="/app/tickets">
                View passes
              </Link>
            </div>
          ))}
        </section>
      ) : (
        <ConsumerEmpty
          title="No upcoming bookings"
          description="Explore events near you to find your next booking."
        />
      )}
      {!!explore.data?.length && (
        <section className="market-collection">
          <div className="market-section-heading">
            <h2>Explore more events</h2>
            <Link href="/events">Explore all</Link>
          </div>
          <div className="account-event-grid">
            {explore.data.map((event) => (
              <MarketplaceEventCard event={event} key={event.id} />
            ))}
          </div>
        </section>
      )}
      {!session.data?.memberships.length && (
        <section className="host-invitation">
          <div>
            <h2>Have a plan of your own?</h2>
            <p>Bring your people together with an organizer workspace.</p>
          </div>
          <Link className="button secondary" href="/onboarding">
            Start hosting
          </Link>
        </section>
      )}
    </>
  );
}
export function MyBookings() {
  const toast = useToast(),
    params = useSearchParams();
  const [cancel, setCancel] = useState<any>(null),
    [busy, setBusy] = useState<string | null>(null);
  const q = useQuery<any[]>({ queryKey: ['my-bookings'], queryFn: () => api('/me/bookings') });
  useEffect(() => {
    if (params.get('payment') === 'return' && q.data) {
      const pending = q.data.filter((b) => b.status === 'PENDING' && b.payments.length);
      Promise.all(pending.map((b) => post(`/bookings/${b.id}/reconcile`).catch(() => null))).then(
        () => q.refetch(),
      );
    }
  }, [params.get('payment'), !!q.data]);
  async function pay(id: string) {
    setBusy(id);
    try {
      await launchCheckout(await post(`/bookings/${id}/checkout`));
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(null);
    }
  }
  return (
    <>
      <PageHeading
        title="My bookings"
        description="Review booking details, payment status and cancellations."
        action={
          <Link className="button primary" href="/events">
            Discover more
          </Link>
        }
      />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} />
      ) : q.data?.length ? (
        <div className="panel">
          <div className="table-wrap" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Experience</th>
                  <th>Booking reference</th>
                  <th>Guests</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {q.data.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <div className="event-cell">
                        <EventArt event={b.event} small />
                        <span>
                          <strong>{b.event.title}</strong>
                          <small>
                            {date(b.event.startAt)} · {b.event.venue?.city}
                          </small>
                        </span>
                      </div>
                    </td>
                    <td>
                      {b.reference}
                      <small>{date(b.createdAt)}</small>
                    </td>
                    <td>{b.quantity}</td>
                    <td>
                      <strong>{Number(b.total) ? money(b.total) : 'Free'}</strong>
                    </td>
                    <td>
                      <Badge status={b.status} />
                      {b.registrations.some((r: any) => r.status === 'PENDING_APPROVAL') && (
                        <small>Awaiting organizer approval</small>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 7 }}>
                        {b.status === 'PENDING' && (
                          <>
                            <button
                              className="button primary small"
                              disabled={busy === b.id}
                              onClick={() => pay(b.id)}
                            >
                              Pay securely
                            </button>
                            <button
                              className="button secondary small"
                              onClick={() =>
                                post(`/bookings/${b.id}/reconcile`)
                                  .then(() => {
                                    q.refetch();
                                    toast('Payment status checked with Cashfree.');
                                  })
                                  .catch((e) => toast(e.message, true))
                              }
                            >
                              Check status
                            </button>
                          </>
                        )}
                        {b.status === 'CONFIRMED' && (
                          <Link className="button secondary small" href="/app/tickets">
                            Tickets
                          </Link>
                        )}
                        {['PENDING', 'CONFIRMED'].includes(b.status) && (
                          <button className="button ghost small" onClick={() => setCancel(b)}>
                            {Number(b.total) ? 'Cancellation help' : 'Cancel'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="data-footer">
            Most recent 100 bookings · pending reservations are held for 20 minutes
          </div>
        </div>
      ) : (
        <Empty
          title="No bookings yet"
          description="Your bookings will appear here after you register."
          action={
            <Link href="/events" className="button primary">
              Find an experience
            </Link>
          }
        />
      )}{' '}
      {cancel && (
        <Modal
          title={Number(cancel.total) ? 'A change of plans?' : 'Cancel this booking?'}
          description={
            Number(cancel.total)
              ? 'For a paid booking or a checkout already in progress, contact the organizer. Refunds are reviewed and verified through Cashfree.'
              : 'Your places will be released and your tickets will no longer be valid.'
          }
          onClose={() => setCancel(null)}
        >
          <p className="page-note">
            Booking {cancel.reference} · {cancel.event.title}
          </p>
          {Number(cancel.total) > 0 && cancel.status === 'CONFIRMED' && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                try {
                  await post(`/me/bookings/${cancel.id}/refund-request`, {
                    reason: f.get('reason'),
                  });
                  toast('Your refund request has been sent to the organizer.');
                  setCancel(null);
                } catch (e) {
                  toast((e as Error).message, true);
                }
              }}
            >
              <Field label="Reason for your refund request">
                <textarea name="reason" required minLength={10} maxLength={2000} />
              </Field>
              <Submit>Request a refund</Submit>
            </form>
          )}
          <div className="form-actions">
            <button className="button secondary" onClick={() => setCancel(null)}>
              Keep booking
            </button>
            {(!Number(cancel.total) || !cancel.payments.length) && (
              <button
                className="button danger"
                onClick={() =>
                  post(`/me/bookings/${cancel.id}/cancel`)
                    .then(() => {
                      q.refetch();
                      setCancel(null);
                      toast('Booking cancelled.');
                    })
                    .catch((e) => toast(e.message, true))
                }
              >
                Cancel booking
              </button>
            )}
            {Number(cancel.total) > 0 && (
              <Link
                className="button primary"
                href={`/organizations/${cancel.event.organization?.slug || ''}`}
                onClick={() => setCancel(null)}
              >
                Organizer information
              </Link>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
export function MyTickets() {
  const params = useSearchParams();
  const session = useSession();
  const q = useQuery<BookedTicket[]>({
    queryKey: ['my-tickets', session.data?.user?.id],
    queryFn: () => api('/me/tickets'),
    enabled: !!session.data?.user,
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
  });
  return (
    <>
      <PageHeading title="My tickets" />
      {params.get('confirmed') === '1' && (
        <div className="booking-celebration" role="status">
          <Illustration kind="celebration" />
          <div>
            <h2>You’re going!</h2>
            <p>Your booking is confirmed. Keep your pass handy for the big day.</p>
          </div>
        </div>
      )}
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : q.data?.length ? (
        q.data.map((ticket) => <DigitalTicket key={ticket.id} ticket={ticket} />)
      ) : (
        <div className="consumer-empty">
          <Illustration kind="celebration" />
          <h2>No upcoming bookings</h2>
          <p>Your passes appear here once your booking is confirmed and approved.</p>
          <Link className="button primary" href="/events">
            Find a good plan
          </Link>
        </div>
      )}
    </>
  );
}
export function MyPayments() {
  const q = useQuery<any[]>({ queryKey: ['my-payments'], queryFn: () => api('/me/payments') });
  return (
    <>
      <PageHeading
        title="Payments"
        description="View payments and refunds, or download an invoice."
      />
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} />
      ) : q.data?.length ? (
        <div className="panel">
          <div className="table-wrap" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Experience</th>
                  <th>Booking</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {q.data.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.booking.event.title}</strong>
                    </td>
                    <td>{p.booking.reference}</td>
                    <td>{money(p.amount, p.currency)}</td>
                    <td>
                      <Badge status={p.status} />
                      {p.refunds.map((r: any, i: number) => (
                        <small key={i}>
                          Refund {money(r.amount)} · {r.status.toLowerCase()}
                        </small>
                      ))}
                    </td>
                    <td>{date(p.createdAt)}</td>
                    <td>
                      <a
                        className="icon-button"
                        aria-label="Download invoice"
                        href={`/api/v1/me/payments/${p.id}/invoice`}
                      >
                        <Download size={15} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <Empty
          title="No payments yet"
          description="Payments will appear here when you book a paid experience."
          icon={<Wallet size={25} />}
        />
      )}
    </>
  );
}
export function Profile() {
  const s = useSession(),
    toast = useToast(),
    client = useQueryClient(),
    [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      await patch('/me', { name: f.get('name'), phone: f.get('phone') || null });
      await client.invalidateQueries({ queryKey: ['session'] });
      toast('Profile saved.');
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="profile-section">
      <PageHeading
        title="Your profile"
        description="Manage the contact information used for bookings and receipts."
      />
      <form onSubmit={submit}>
        <section className="form-section">
          <h2>
            <UserRound size={19} /> Contact details
          </h2>
          <Field label="Full name">
            <input
              name="name"
              autoComplete="name"
              maxLength={100}
              defaultValue={s.data?.user?.name}
              required
              minLength={2}
            />
          </Field>
          <Field
            label="Email address"
            hint="This is your sign-in address. To manage verification, go to Settings."
          >
            <input value={s.data?.user?.email || ''} readOnly />
          </Field>
          <Field
            label="Phone number"
            hint="Use 10–15 digits, including the country code. Required for paid bookings."
          >
            <input
              name="phone"
              autoComplete="tel"
              type="tel"
              defaultValue={s.data?.user?.phone || ''}
              pattern="\+?[0-9]{10,15}"
              placeholder="+919999999999"
              title="Enter 10–15 digits with an optional leading plus sign."
            />
          </Field>
          <div className="form-actions">
            <Submit pending={busy} />
          </div>
        </section>
      </form>
    </div>
  );
}
type DeviceSession = {
  id: string;
  userAgent: string | null;
  current: boolean;
  createdAt: string;
  expiresAt: string;
};
function deviceDetails(agent: string | null) {
  const ua = agent || '';
  const browser = /Edg/i.test(ua)
    ? 'Edge'
    : /OPR/.test(ua)
      ? 'Opera'
      : /Firefox|FxiOS/.test(ua)
        ? 'Firefox'
        : /Chrome|CriOS/.test(ua)
          ? 'Chrome'
          : /Safari/.test(ua)
            ? 'Safari'
            : 'Browser';
  const system = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android/.test(ua)
        ? 'Android'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Macintosh/.test(ua)
            ? 'macOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : '';
  return {
    name: system ? browser + ' on ' + system : browser === 'Browser' ? 'Unknown device' : browser,
    Icon: /iPhone|iPad|Android/.test(ua) ? Smartphone : Monitor,
  };
}
function sessionDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  );
}
export function AccountSettings() {
  const s = useSession(),
    toast = useToast(),
    params = useSearchParams(),
    router = useRouter(),
    client = useQueryClient();
  const token = params.get('teamInvitation');
  const q = useQuery<DeviceSession[]>({
    queryKey: ['sessions', s.data?.user?.id],
    queryFn: () => api('/me/sessions'),
  });
  const [selected, setSelected] = useState<DeviceSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(3);
  const sessions = [...(q.data ?? [])].sort(
    (a, b) =>
      Number(b.current) - Number(a.current) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
  async function revoke() {
    if (!selected || busy) return;
    setBusy(true);
    try {
      await api('/me/sessions/' + selected.id, { method: 'DELETE' });
      if (selected.current) {
        setCsrf(null);
        client.clear();
        router.replace('/login');
        return;
      }
      await q.refetch();
      toast('Device signed out.');
      setSelected(null);
    } catch (error) {
      setSelected(null);
      toast((error as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        title="Account settings"
        description="Manage your sign-in details, devices and workspaces."
      />
      {token && (
        <div className="notice">
          <MailIcon />
          <span>You have a workspace invitation.</span>
          <button
            className="text-link"
            onClick={() =>
              post('/me/team-invitations/accept', { token })
                .then(async (r) => {
                  await client.invalidateQueries({ queryKey: ['session'] });
                  toast('Welcome to the team.');
                  router.push(`/org/${r.slug}`);
                })
                .catch((e) => toast(e.message, true))
            }
          >
            Accept invitation
          </button>
        </div>
      )}

      <div className="account-sections">
        <section className="account-panel">
          <h2>
            <ShieldCheck size={20} /> Sign-in &amp; security
          </h2>
          <div className="account-row">
            <div>
              <strong>Email address</strong>
              <p>{s.data?.user?.email}</p>
            </div>
            {s.data?.user?.emailVerified ? (
              <Badge status="ACTIVE">Verified</Badge>
            ) : (
              <Link className="button secondary" href="/verify-email">
                Verify email
              </Link>
            )}
          </div>
          <div className="account-row">
            <div>
              <strong>Password</strong>
              <p>Resetting your password signs you out on every device.</p>
            </div>
            <Link className="button secondary" href="/forgot-password">
              <KeyRound size={16} /> Reset password
            </Link>
          </div>
        </section>
        <section className="account-panel">
          <h2>
            <Monitor size={20} /> Active sessions{' '}
            {q.data && <span className="session-count">{sessions.length}</span>}
          </h2>
          {q.isLoading ? (
            <p role="status">Loading sessions…</p>
          ) : q.error ? (
            <ErrorState error={q.error} retry={() => q.refetch()} />
          ) : !sessions.length ? (
            <p>No active sessions found.</p>
          ) : (
            <>
              <ul className="session-list">
                {sessions.slice(0, limit).map((r) => {
                  const { name, Icon } = deviceDetails(r.userAgent);
                  return (
                    <li className="account-row" key={r.id}>
                      <div className="device-summary">
                        <Icon size={19} />
                        <div>
                          <strong>{name}</strong>{' '}
                          {r.current && <Badge status="ACTIVE">This session</Badge>}
                          <p>
                            Signed in <time dateTime={r.createdAt}>{sessionDate(r.createdAt)}</time>{' '}
                            · Expires <time dateTime={r.expiresAt}>{sessionDate(r.expiresAt)}</time>
                          </p>
                        </div>
                      </div>
                      <button
                        className="text-link"
                        aria-label={
                          'Sign out ' +
                          (r.current
                            ? 'this session'
                            : name + ' signed in ' + sessionDate(r.createdAt))
                        }
                        onClick={() => setSelected(r)}
                      >
                        Sign out
                      </button>
                    </li>
                  );
                })}
              </ul>
              {sessions.length > 3 && (
                <button
                  className="text-link more-sessions"
                  onClick={() => setLimit(limit >= sessions.length ? 3 : limit + 5)}
                >
                  {limit >= sessions.length
                    ? 'Show fewer sessions'
                    : 'Show more sessions (' + (sessions.length - limit) + ')'}{' '}
                  <ChevronDown
                    size={16}
                    style={{ transform: limit >= sessions.length ? 'rotate(180deg)' : undefined }}
                  />
                </button>
              )}
            </>
          )}
        </section>
        <section className="account-panel">
          <h2>
            <Building2 size={20} /> Your workspaces
          </h2>
          {s.data?.memberships.map((m) => (
            <Link
              key={m.id}
              className="account-row account-workspace"
              href={'/org/' + m.organization.slug}
            >
              <span className="workspace-symbol">{m.organization.name[0]}</span>
              <div>
                <strong>{m.organization.name}</strong>
                <p>{m.role}</p>
              </div>
              <ArrowUpRight size={18} />
            </Link>
          ))}
          {!s.data?.memberships.length && <p>You haven’t joined a workspace yet.</p>}
          <Link href="/onboarding" className="text-link">
            <Plus size={16} /> Create a workspace
          </Link>
        </section>
      </div>
      {selected && (
        <Modal
          title={
            selected.current
              ? 'Sign out of this device?'
              : 'Sign out of ' + deviceDetails(selected.userAgent).name + '?'
          }
          description={
            'This ends the session started on ' +
            sessionDate(selected.createdAt) +
            '. Other sessions will stay signed in.'
          }
          onClose={() => {
            if (!busy) setSelected(null);
          }}
        >
          <div className="form-actions">
            <button className="button secondary" disabled={busy} onClick={() => setSelected(null)}>
              Cancel
            </button>
            <button className="button danger" disabled={busy} onClick={revoke}>
              {busy ? 'Signing out…' : 'Sign out'}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function MailIcon() {
  return <Users size={17} />;
}
