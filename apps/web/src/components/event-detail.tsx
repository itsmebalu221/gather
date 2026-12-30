'use client';
import { SaveButton, EventCollection } from './consumer/cards';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  MapPin,
  Clock3,
  Share2,
  ShieldCheck,
  Minus,
  Plus,
  CheckCircle2,
  Globe,
} from 'lucide-react';
import { api, post, date, money, ticketTotal, launchCheckout, type EventRecord } from '@/lib/api';
import { useSession, useToast } from './providers';
import { PublicShell } from './public';
import { EventArt, Loading, ErrorState, Badge, Modal, Field, Submit, Empty } from './ui';
export function EventDetail({ slug }: { slug: string }) {
  const params = useSearchParams(),
    invitation = params.get('invitation'),
    session = useSession(),
    toast = useToast(),
    router = useRouter(),
    client = useQueryClient();
  const [selected, setSelected] = useState(''),
    [quantity, setQuantity] = useState(1),
    [booking, setBooking] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const reviewRef = useRef<HTMLDivElement>(null);
  const [review, setReview] = useState(false),
    [reviewPeople, setReviewPeople] = useState<{ name: string; email: string }[]>([]),
    [clock, setClock] = useState(Date.now());
  useEffect(() => {
    if (review) reviewRef.current?.focus();
  }, [review]);
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const q = useQuery<EventRecord>({
    queryKey: ['public-event', slug, invitation, session.data?.user?.id],
    queryFn: () =>
      api(`/events/${slug}${invitation ? `?invitation=${encodeURIComponent(invitation)}` : ''}`),
    enabled: !session.isLoading,
  });
  const related = useQuery<EventRecord[]>({
    queryKey: ['related-events', slug, q.data?.category?.slug],
    queryFn: () =>
      api(`/events?limit=4${q.data?.category?.slug ? `&category=${q.data.category.slug}` : ''}`),
    enabled: !!q.data && q.data.visibility === 'PUBLIC',
  });
  useEffect(() => {
    const first =
      q.data?.ticketTypes.find(
        (t) =>
          (!t.salesStart || new Date(t.salesStart).getTime() <= Date.now()) &&
          (!t.salesEnd || new Date(t.salesEnd).getTime() > Date.now()),
      ) || q.data?.ticketTypes[0];
    if (first) {
      setSelected(first.id);
      setQuantity(first.minPurchase);
    }
  }, [q.data?.id]);
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  useEffect(() => {
    if (q.data?.visibility === 'PUBLIC') post(`/events/${slug}/view`).catch(() => {});
  }, [q.data?.id, slug]);
  if (q.isLoading || session.isLoading)
    return (
      <PublicShell>
        <Loading />
      </PublicShell>
    );
  if (q.error)
    return (
      <PublicShell>
        <ErrorState error={q.error} retry={() => q.refetch()} />
      </PublicShell>
    );
  if (!q.data) return null;
  const event = q.data;
  const calendar = new Intl.DateTimeFormat('en-IN', {
    timeZone: event.timezone,
    dateStyle: 'short',
  });
  const clockTime = new Intl.DateTimeFormat('en-IN', {
    timeZone: event.timezone,
    timeStyle: 'short',
  });
  const singleDay =
    calendar.format(new Date(event.startAt)) === calendar.format(new Date(event.endAt));
  const displayTime = (value: string) =>
    singleDay
      ? clockTime.format(new Date(value))
      : date(value, {
          hour: 'numeric',
          minute: '2-digit',
          timeZone: event.timezone,
        });
  const ticket = event.ticketTypes.find((t) => t.id === selected) || event.ticketTypes[0];
  const available = ticket ? ticket.quantity - ticket.sold - ticket.reserved : 0;
  const open =
    event.status === 'REGISTRATION_OPEN' &&
    new Date(event.endAt).getTime() > clock &&
    (!event.registrationDeadline || new Date(event.registrationDeadline).getTime() > clock);
  const ticketOnSale = (t: any) =>
    (!t.salesStart || new Date(t.salesStart).getTime() <= clock) &&
    (!t.salesEnd || new Date(t.salesEnd).getTime() > clock);
  const salesOpen = !!ticket && ticketOnSale(ticket);
  function startBooking() {
    if (!session.data?.user) {
      router.push(
        `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
      );
      return;
    }
    if (!session.data.user.emailVerified) {
      toast('Verify your email before registering.', true);
      return;
    }
    if (!open || !salesOpen) return;
    if (available < quantity) {
      post(`/events/${slug}/waitlist`, { invitationToken: invitation || undefined })
        .then(() => toast('You’re on the waitlist. We’ll email when a place opens.'))
        .catch((e) => toast(e.message, true));
      return;
    }
    setReview(false);
    setBooking(true);
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = new FormData(e.currentTarget);
    if (!review) {
      setReviewPeople(
        Array.from({ length: quantity }, (_, i) => ({
          name: String(form.get(`name_${i}`)),
          email: String(form.get(`email_${i}`)),
        })),
      );
      setReview(true);
      return;
    }
    setBusy(true);
    try {
      const attendees = Array.from({ length: quantity }, (_, i) => ({
        name: String(form.get(`name_${i}`)),
        email: String(form.get(`email_${i}`)),
        answers: Object.fromEntries(
          (event.fields || []).map((f) => [f.id, String(form.get(`answer_${i}_${f.id}`) || '')]),
        ),
      }));
      const b = await post(`/events/${slug}/bookings`, {
        ticketTypeId: ticket.id,
        idempotencyKey: requestKey,
        invitationToken: invitation || undefined,
        attendees,
      });
      setBooking(false);
      await client.invalidateQueries({ queryKey: ['public-event', slug] });
      if (b.status === 'CONFIRMED') {
        toast(
          event.requiresApproval
            ? 'Registration received. The organizer will review it.'
            : 'You’re on the list. Your tickets are ready.',
        );
        router.push(event.requiresApproval ? '/app/tickets' : '/app/tickets?confirmed=1');
      } else {
        toast('Your reservation is saved for 20 minutes.');
        try {
          await launchCheckout(await post(`/bookings/${b.id}/checkout`));
        } catch (e) {
          toast((e as Error).message, true);
          router.push('/app/bookings');
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <PublicShell calm>
      <main className="public-main event-detail-main" id="main-content">
        <div className="detail-hero">
          <EventArt event={event} priority />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 25 }}>
          <Link className="text-link" href="/events">
            All experiences
          </Link>
          <div className="detail-actions">
            <SaveButton event={event} />
            {event.visibility !== 'PRIVATE' && (
              <button
                className="text-link"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      `${window.location.origin}/events/${event.slug}`,
                    );
                    toast('Event link copied.');
                  } catch {
                    toast('Copy the page address to share this event.');
                  }
                }}
              >
                <Share2 size={14} />
                Share experience
              </button>
            )}
          </div>
        </div>
        <div className="detail-grid event-detail-grid">
          <article className="public-details" style={{ paddingTop: 0 }}>
            <span className="eyebrow">
              {[event.category?.name, event.venue?.mode === 'ONLINE' ? 'Online' : event.venue?.city]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <h1>{event.title}</h1>
            <p>{event.summary}</p>
            <div style={{ display: 'flex', gap: 10, margin: '22px 0' }}>
              <Badge status={event.status} />
              {event.visibility !== 'PUBLIC' && <Badge status={event.visibility} />}
            </div>
            <div className="detail-meta">
              <CalendarDays size={19} />
              <div>
                <strong>
                  {date(event.startAt, {
                    weekday: 'long',
                    year: 'numeric',
                    timeZone: event.timezone,
                  })}
                </strong>
                <p>
                  {displayTime(event.startAt)} – {displayTime(event.endAt)} ·{' '}
                  {event.timezone === 'Asia/Kolkata' ? 'IST' : event.timezone}
                </p>
              </div>
            </div>
            <div className="detail-meta">
              <MapPin size={19} />
              <div>
                <strong>{event.venue?.name || 'Online experience'}</strong>
                <p>
                  {event.venue?.address || event.venue?.city} ·{' '}
                  {event.venue?.mode === 'ONLINE'
                    ? 'Join details are shared after registration'
                    : 'In person'}
                </p>
              </div>
            </div>
            <div className="detail-meta">
              <Clock3 size={19} />
              <div>
                <strong>
                  {new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(
                    (new Date(event.endAt).getTime() - new Date(event.startAt).getTime()) / 3600000,
                  )}{' '}
                  hours
                </strong>
                <p>
                  {event.venue?.mode === 'HYBRID'
                    ? 'In person + online'
                    : event.venue?.mode === 'ONLINE'
                      ? 'Join from anywhere'
                      : 'An in-person experience'}
                </p>
              </div>
            </div>
            <hr />
            <h2 style={{ marginBottom: 20 }}>A little about the experience</h2>
            <p
              style={{
                whiteSpace: 'pre-line',
                fontSize: 14,
                lineHeight: 1.95,
                color: 'var(--text-secondary)',
              }}
            >
              {event.description}
            </p>
            {!!event.schedules?.length && (
              <>
                <hr />
                <h2>The shape of the day</h2>
                {event.schedules.map((s) => (
                  <div className="schedule-item" key={s.id}>
                    <time dateTime={s.startAt}>{displayTime(s.startAt)}</time>
                    <div>
                      <h3>{s.title}</h3>
                      {s.speaker && <p>{s.speaker}</p>}
                    </div>
                  </div>
                ))}
              </>
            )}
            <hr />
            <h2 style={{ marginBottom: 15 }}>Made possible by</h2>
            <Link className="event-cell" href={`/organizations/${event.organization?.slug}`}>
              <span className="workspace-symbol">f</span>
              <div>
                <strong style={{ fontSize: 15 }}>{event.organization?.name}</strong>
                <p style={{ fontSize: 12, marginTop: 5 }}>{event.organization?.description}</p>
              </div>
            </Link>
            <hr />
            <h2 style={{ marginBottom: 15 }}>The small print</h2>
            <p style={{ fontSize: 12, lineHeight: 1.8 }}>{event.policy}</p>
            <section className="event-faq">
              <h2>A couple of good questions.</h2>
              <details>
                <summary>How do I get my ticket?</summary>
                <p>
                  {event.requiresApproval
                    ? 'After booking, the organizer reviews your registration. Your ticket appears in your account once approved.'
                    : 'After a confirmed free booking or a verified payment, your ticket appears in your Gather account. You can download it or show the QR code at the entrance.'}
                </p>
              </details>
              <details>
                <summary>How do I contact the organizer?</summary>
                <p>
                  {event.contactEmail ? (
                    <a href={`mailto:${event.contactEmail}`}>{event.contactEmail}</a>
                  ) : (
                    <Link href={`/organizations/${event.organization?.slug}`}>
                      Visit the organizer’s page for contact details.
                    </Link>
                  )}
                </p>
              </details>
            </section>
            {invitation && session.data?.user && (
              <div className="notice" style={{ marginTop: 20 }}>
                <span>Your invitation is waiting.</span>
                <button
                  className="text-link"
                  onClick={() =>
                    post('/invitations/respond', { token: invitation, response: 'ACCEPTED' })
                      .then(() => toast('RSVP accepted. Select a ticket to complete registration.'))
                      .catch((e) => toast(e.message, true))
                  }
                >
                  Accept
                </button>
                <button
                  className="text-link"
                  onClick={() =>
                    post('/invitations/respond', { token: invitation, response: 'DECLINED' })
                      .then(() => toast('RSVP declined.'))
                      .catch((e) => toast(e.message, true))
                  }
                >
                  Decline
                </button>
              </div>
            )}
          </article>
          <aside>
            <div className="panel sticky-ticket">
              <div className="panel-header">
                <h2>Make it a date.</h2>
                <TicketIcon />
              </div>
              <div className="panel-content">
                {event.ticketTypes.map((t) => (
                  <label
                    className={`ticket-option ${ticket?.id === t.id ? 'selected' : ''}`}
                    key={t.id}
                  >
                    <input
                      type="radio"
                      name="ticket"
                      checked={ticket?.id === t.id}
                      disabled={!ticketOnSale(t)}
                      onChange={() => {
                        setSelected(t.id);
                        setQuantity(t.minPurchase);
                        setRequestKey(crypto.randomUUID());
                      }}
                    />
                    <div>
                      <strong>{t.name}</strong>
                      <p>
                        {t.description ||
                          (!ticketOnSale(t)
                            ? t.salesStart && new Date(t.salesStart).getTime() > clock
                              ? 'Sales open ' + date(t.salesStart)
                              : 'Sales closed'
                            : `${Math.max(0, t.quantity - t.sold - t.reserved)} available`)}
                      </p>
                    </div>
                    <span style={{ fontSize: 14, fontWeight: 550 }}>
                      {Number(t.price) ? money(t.price) : 'Free'}
                    </span>
                  </label>
                ))}
                {!ticket ? (
                  <Empty
                    title="Tickets coming soon"
                    description="The organizer is getting things ready."
                  />
                ) : (
                  <>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        margin: '24px 0',
                      }}
                    >
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Guests</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 15 }}>
                        <button
                          aria-label="Fewer tickets"
                          className="icon-button"
                          onClick={() => {
                            setQuantity((n) => Math.max(ticket.minPurchase, n - 1));
                            setRequestKey(crypto.randomUUID());
                          }}
                          disabled={quantity <= ticket.minPurchase}
                        >
                          <Minus size={14} />
                        </button>
                        <span>{quantity}</span>
                        <button
                          aria-label="More tickets"
                          className="icon-button"
                          onClick={() => {
                            setQuantity((n) => Math.min(ticket.maxPurchase, available, n + 1));
                            setRequestKey(crypto.randomUUID());
                          }}
                          disabled={quantity >= Math.min(ticket.maxPurchase, available)}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        marginBottom: 22,
                        fontSize: 14,
                      }}
                    >
                      <strong>Total</strong>
                      <strong>
                        {Number(ticket.price) ? money(ticketTotal(ticket.price, quantity)) : 'Free'}
                      </strong>
                    </div>
                    <button
                      className="button primary"
                      style={{ width: '100%' }}
                      disabled={!open || !salesOpen}
                      onClick={startBooking}
                    >
                      {!open
                        ? 'Registration is closed'
                        : !salesOpen
                          ? 'Sales are closed'
                          : available < quantity
                            ? 'Join the waitlist'
                            : Number(ticket.price)
                              ? 'Get tickets'
                              : 'Register for free'}
                    </button>
                    <div
                      className="metric-info"
                      style={{
                        textAlign: 'center',
                        fontSize: 10,
                        display: 'flex',
                        gap: 6,
                        justifyContent: 'center',
                        marginTop: 15,
                      }}
                    >
                      <ShieldCheck size={12} />
                      Secure registration · Powered by Gather
                    </div>
                  </>
                )}
              </div>
            </div>
          </aside>
        </div>
        {event.visibility === 'PUBLIC' && related.data && (
          <EventCollection
            title="Keep your good-plan streak going."
            events={related.data.filter((e) => e.id !== event.id)}
            href={`/events?category=${event.category?.slug || ''}`}
          />
        )}
      </main>
      {ticket && (
        <div className="mobile-booking-bar">
          <div>
            <strong>
              {Number(ticket.price) ? money(ticketTotal(ticket.price, quantity)) : 'Free'}
            </strong>
            <small>
              {!open
                ? 'Registration closed'
                : !salesOpen
                  ? 'Ticket sales closed'
                  : available < quantity
                    ? 'Sold out · Waitlist available'
                    : `${quantity} ${quantity === 1 ? 'guest' : 'guests'} · ${ticket.name}`}
            </small>
          </div>
          <button className="button primary" disabled={!open || !salesOpen} onClick={startBooking}>
            {!open
              ? 'Registration closed'
              : !salesOpen
                ? 'Sales closed'
                : available < quantity
                  ? 'Join waitlist'
                  : Number(ticket.price)
                    ? 'Get tickets'
                    : 'Register for free'}
          </button>
        </div>
      )}
      {booking && (
        <Modal
          title={review ? 'One last look.' : 'Who’s coming?'}
          description={`${event.title} · ${quantity} ${quantity === 1 ? 'guest' : 'guests'}`}
          onClose={() => setBooking(false)}
        >
          <form onSubmit={submit}>
            <div className="booking-progress" aria-label="Booking steps">
              <span className={!review ? 'active' : ''}>
                <b>1</b>Guest details
              </span>
              <span aria-hidden="true">—</span>
              <span className={review ? 'active' : ''}>
                <b>2</b>Review & confirm
              </span>
            </div>
            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}
            <div className="booking-details" hidden={review}>
              {Array.from({ length: quantity }, (_, i) => (
                <div key={i}>
                  {quantity > 1 && <h3 style={{ marginBottom: 12 }}>Guest {i + 1}</h3>}
                  <Field label="Full name">
                    <input
                      name={`name_${i}`}
                      required
                      minLength={2}
                      defaultValue={i === 0 ? session.data?.user?.name : ''}
                    />
                  </Field>
                  <Field label="Email address">
                    <input
                      name={`email_${i}`}
                      type="email"
                      required
                      defaultValue={i === 0 ? session.data?.user?.email : ''}
                    />
                  </Field>
                  {event.fields?.map((f) => (
                    <Field key={f.id} label={`${f.label}${f.required ? ' *' : ''}`}>
                      {f.type === 'select' ? (
                        <select name={`answer_${i}_${f.id}`} required={f.required}>
                          <option value="">Choose an option</option>
                          {f.options.map((o: string) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      ) : f.type === 'checkbox' ? (
                        <input
                          name={`answer_${i}_${f.id}`}
                          type="checkbox"
                          value="Yes"
                          required={f.required}
                        />
                      ) : (
                        <input name={`answer_${i}_${f.id}`} required={f.required} />
                      )}
                    </Field>
                  ))}
                  {quantity > 1 && <hr />}
                </div>
              ))}
            </div>
            {review && (
              <div
                className="booking-review"
                ref={reviewRef}
                tabIndex={-1}
                role="region"
                aria-label="Review your booking"
              >
                <div className="review-event">
                  <EventArt event={event} small />
                  <div>
                    <h3>{event.title}</h3>
                    <p>
                      {date(event.startAt, {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        timeZone: event.timezone,
                      })}{' '}
                      · {event.venue?.name}
                    </p>
                    <p>
                      {ticket.name} · {quantity} {quantity === 1 ? 'guest' : 'guests'}
                    </p>
                  </div>
                </div>
                <div className="review-people">
                  <h3>Who’s coming</h3>
                  {reviewPeople.map((person, i) => (
                    <p key={i}>
                      <strong>{person.name}</strong> · {person.email}
                    </p>
                  ))}
                </div>
                <div className="review-costs">
                  <div>
                    <span>
                      {ticket.name} × {quantity}
                    </span>
                    <span>
                      {Number(ticket.price) ? money(ticketTotal(ticket.price, quantity)) : 'Free'}
                    </span>
                  </div>
                  <div className="review-total">
                    <span>Total payable</span>
                    <strong>
                      {Number(ticket.price) ? money(ticketTotal(ticket.price, quantity)) : 'Free'}
                    </strong>
                  </div>
                  <p className="page-note">
                    Listed ticket prices include applicable taxes. Review your final amount before
                    confirming.
                  </p>
                </div>
                <div className="review-policy">
                  <strong>Cancellation & refund policy</strong>
                  {event.policy}
                </div>
              </div>
            )}
            <p className="page-note">
              {event.requiresApproval
                ? 'The organizer will review your registration before issuing a ticket.'
                : 'Your digital ticket will be available in your account after confirmation.'}
            </p>
            <div className="form-actions">
              <button type="button" className="button secondary" onClick={() => setBooking(false)}>
                Cancel
              </button>
              {review && (
                <button type="button" className="button secondary" onClick={() => setReview(false)}>
                  Edit details
                </button>
              )}
              <Submit pending={busy}>
                {!review
                  ? 'Review booking'
                  : Number(ticket.price)
                    ? 'Continue to payment'
                    : 'Confirm registration'}
              </Submit>
            </div>
          </form>
        </Modal>
      )}
    </PublicShell>
  );
}
function TicketIcon() {
  return (
    <span className="stat-icon">
      <CheckCircle2 size={16} />
    </span>
  );
}
