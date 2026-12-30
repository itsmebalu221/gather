'use client';
import { FinanceTools, AnalyticsReport } from './production-tools';
import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  Download,
  Plus,
  Check,
  Ticket,
  ScanLine,
  Mail,
  Upload,
  Send,
  Wallet,
  RotateCcw,
  ChartNoAxesCombined,
  CalendarDays,
  Camera,
  X,
  StickyNote,
} from 'lucide-react';
import { api, post, patch, money, date, type EventRecord } from '@/lib/api';
import { useWorkspace } from './shell';
import { useToast } from './providers';
import {
  PageHeading,
  SearchInput,
  Loading,
  ErrorState,
  Empty,
  Badge,
  Modal,
  Field,
  Submit,
} from './ui';
import { Stat, TrendChart } from './dashboard';
export function Directory({ type }: { type: 'registrations' | 'attendees' }) {
  const org = useWorkspace(),
    toast = useToast(),
    params = useSearchParams();
  const [search, setSearch] = useState(''),
    [page, setPage] = useState(1),
    [note, setNote] = useState<any>(null);
  const eventId = params.get('eventId') || '';
  const q = useQuery<any[]>({
    queryKey: [type, org.slug, search, page, eventId],
    queryFn: () =>
      api(
        `/workspaces/${org.slug}/${type}?q=${encodeURIComponent(search)}&page=${page}${type === 'registrations' && eventId ? `&eventId=${eventId}` : ''}`,
      ),
  });
  return (
    <>
      <PageHeading
        title={type === 'registrations' ? 'Registrations' : 'Attendees'}
        description={
          type === 'registrations'
            ? 'Review registrations and track booking status.'
            : 'Find attendees and manage guest information.'
        }
        action={
          org.permissions.includes('attendee.export') && (
            <a
              className="button secondary"
              href={`/api/v1/workspaces/${org.slug}/reports/${type}.csv`}
            >
              <Download size={14} />
              Export CSV
            </a>
          )
        }
      />
      <div className="toolbar">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search by name or email…"
        />
        <span className="page-note" style={{ margin: 0 }}>
          Your attendees’ information stays within your workspace.
        </span>
      </div>
      {q.isLoading ? (
        <Loading />
      ) : q.error ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : q.data?.length ? (
        <div className="panel">
          <div className="table-wrap" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Name & email</th>
                  {type === 'registrations' ? (
                    <>
                      <th>Experience</th>
                      <th>Booking</th>
                      <th>Status</th>
                      <th>Registered</th>
                      <th />
                    </>
                  ) : (
                    <>
                      <th>Phone</th>
                      <th>Registrations</th>
                      <th>First connected</th>
                      <th />
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {q.data.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="event-cell">
                        <span className="avatar">
                          {(r.attendee?.name || r.name).slice(0, 2).toUpperCase()}
                        </span>
                        <span>
                          <strong>{r.attendee?.name || r.name}</strong>
                          <small>{r.attendee?.email || r.email}</small>
                        </span>
                      </div>
                    </td>
                    {type === 'registrations' ? (
                      <>
                        <td>
                          <strong>{r.event.title}</strong>
                        </td>
                        <td>{r.booking.reference}</td>
                        <td>
                          <Badge status={r.status} />
                        </td>
                        <td>{date(r.createdAt)}</td>
                        <td>
                          {r.status === 'PENDING_APPROVAL' &&
                            org.permissions.includes('registration.approve') && (
                              <button
                                className="button secondary small"
                                onClick={() =>
                                  post(`/workspaces/${org.slug}/registrations/${r.id}/approve`)
                                    .then(() => {
                                      q.refetch();
                                      toast('Registration approved. A ticket is ready.');
                                    })
                                    .catch((e) => toast(e.message, true))
                                }
                              >
                                <Check size={13} />
                                Approve
                              </button>
                            )}
                        </td>
                      </>
                    ) : (
                      <>
                        <td>{r.phone || '—'}</td>
                        <td>{r._count.registrations}</td>
                        <td>{date(r.createdAt)}</td>
                        <td>
                          {org.permissions.includes('registration.approve') && (
                            <button
                              className="icon-button"
                              aria-label={`Edit notes for ${r.name}`}
                              onClick={() => setNote(r)}
                            >
                              <StickyNote size={15} />
                            </button>
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="data-footer">
            <span>
              Page {page} · {q.data.length} records
            </span>
            <span>
              <button disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </button>
              <button disabled={q.data.length < 25} onClick={() => setPage((p) => p + 1)}>
                Next
              </button>
            </span>
          </div>
        </div>
      ) : (
        <Empty
          title={search ? 'No matching attendees' : 'No records yet'}
          description={
            search
              ? 'Try another name or email address.'
              : 'Share an event to welcome your first attendees.'
          }
          icon={<Users size={24} />}
          action={
            <Link className="button primary" href={`/org/${org.slug}/events`}>
              Explore your events
            </Link>
          }
        />
      )}{' '}
      {note && (
        <Modal
          title={`Notes on ${note.name}`}
          description="Internal notes are visible only to authorized workspace members."
          onClose={() => setNote(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              try {
                await patch(`/workspaces/${org.slug}/attendees/${note.id}/notes`, {
                  notes: form.get('notes'),
                });
                toast('Notes saved.');
                setNote(null);
                q.refetch();
              } catch (e) {
                toast((e as Error).message, true);
              }
            }}
          >
            <Field label="Internal notes">
              <textarea name="notes" defaultValue={note.notes} maxLength={5000} rows={5} />
            </Field>
            <div className="form-actions">
              <Submit />
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
function Scanner({ onScan, onClose }: { onScan: (value: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null),
    [error, setError] = useState('');
  useEffect(() => {
    let controls: any,
      alive = true;
    import('@zxing/browser')
      .then(async ({ BrowserQRCodeReader }) => {
        const reader = new BrowserQRCodeReader();
        controls = await reader.decodeFromVideoDevice(undefined, video.current!, (result) => {
          if (result && alive) {
            alive = false;
            onScan(result.getText());
            controls?.stop();
          }
        });
        if (!alive) controls.stop();
      })
      .catch((e) => setError(e.message || 'Camera unavailable. Use the reference field instead.'));
    return () => {
      alive = false;
      controls?.stop();
    };
  }, [onScan]);
  return (
    <Modal
      title="A warm welcome starts here."
      description="Point the camera at a guest’s Gather QR code."
      onClose={onClose}
    >
      {error ? (
        <div className="auth-error">{error}</div>
      ) : (
        <video
          ref={video}
          style={{ width: '100%', borderRadius: 8, background: '#263e31' }}
          muted
          playsInline
        />
      )}
      <p className="page-note">Camera access is used only to read ticket codes.</p>
    </Modal>
  );
}
export function TicketDesk() {
  const org = useWorkspace(),
    toast = useToast();
  const [reference, setReference] = useState(''),
    [busy, setBusy] = useState(false),
    [scan, setScan] = useState(false);
  const q = useQuery<any[]>({
    queryKey: ['tickets', org.slug],
    queryFn: () => api(`/workspaces/${org.slug}/tickets`),
  });
  async function checkin(value = reference) {
    setBusy(true);
    try {
      const result = await post(`/workspaces/${org.slug}/checkins`, { reference: value.trim() });
      toast(`Welcome, ${result.attendee}. Check-in confirmed.`);
      setReference('');
      q.refetch();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        title="Tickets and check-in"
        description="Validate tickets and check your guests in with confidence."
        action={
          <button className="button primary" onClick={() => setScan(true)}>
            <Camera size={15} />
            Scan a ticket
          </button>
        }
      />
      <section className="form-section">
        <h2>Check in a guest</h2>
        <p>Scan a QR code or paste the secure ticket reference.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            checkin();
          }}
          style={{ display: 'flex', gap: 12 }}
        >
          <input
            aria-label="Secure ticket reference"
            placeholder="Paste the ticket reference"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            required
            minLength={30}
          />
          <Submit pending={busy}>Check in</Submit>
        </form>
      </section>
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
                  <th>Guest</th>
                  <th>Experience</th>
                  <th>Ticket</th>
                  <th>Status</th>
                  <th>Checked in</th>
                </tr>
              </thead>
              <tbody>
                {q.data.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <strong>{t.registration.attendee.name}</strong>
                      <small>{t.registration.attendee.email}</small>
                    </td>
                    <td>{t.registration.event.title}</td>
                    <td>{t.registration.booking.ticketType.name}</td>
                    <td>
                      <Badge status={t.status} />
                    </td>
                    <td>
                      {t.checkIn
                        ? date(t.checkIn.createdAt, { hour: 'numeric', minute: '2-digit' })
                        : 'Not yet'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="data-footer">Most recent 100 tickets</div>
        </div>
      ) : (
        <Empty
          title="Your welcome desk is ready."
          description="Tickets appear here after a registration is confirmed."
          icon={<Ticket size={25} />}
        />
      )}{' '}
      {scan && (
        <Scanner
          onScan={(v) => {
            setScan(false);
            checkin(v);
          }}
          onClose={() => setScan(false)}
        />
      )}
    </>
  );
}
function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === ',' && !quoted) {
      row.push(cell.trim());
      cell = '';
    } else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  if (quoted) throw new Error('The CSV contains an unfinished quoted field.');
  if (rows[0]?.some((c) => c.toLowerCase() === 'email')) {
    const header = rows.shift()!;
    const emailIndex = header.findIndex((c) => c.toLowerCase() === 'email'),
      nameIndex = header.findIndex((c) => c.toLowerCase() === 'name');
    return rows.map((r) => ({
      email: r[emailIndex],
      name: r[nameIndex] || r[emailIndex]?.split('@')[0],
    }));
  }
  return rows.map((r) => ({ name: r[0], email: r[1] }));
}
export function Invitations() {
  const org = useWorkspace(),
    toast = useToast();
  const [modal, setModal] = useState(false),
    [busy, setBusy] = useState(false),
    [bulk, setBulk] = useState(''),
    [error, setError] = useState('');
  const q = useQuery<any[]>({
    queryKey: ['invitations', org.slug],
    queryFn: () => api(`/workspaces/${org.slug}/invitations`),
  });
  const events = useQuery<EventRecord[]>({
    queryKey: ['events', org.slug, 'invitations'],
    queryFn: () => api(`/workspaces/${org.slug}/events?limit=100`),
    enabled: modal,
  });
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const f = new FormData(e.currentTarget);
    try {
      const recipients = bulk.trim()
        ? parseCsv(bulk)
        : [{ name: f.get('name'), email: f.get('email') }];
      const r = await post(`/workspaces/${org.slug}/invitations/bulk`, {
        eventId: f.get('eventId'),
        recipients,
        draft: f.get('draft') === 'on',
      });
      toast(
        `${r.drafted || r.sent} invitations ${r.drafted ? 'saved as drafts' : 'queued'}${r.skipped ? `, ${r.skipped} already invited` : ''}.`,
      );
      setModal(false);
      setBulk('');
      q.refetch();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        title="Invitations"
        description="Invite guests by email or upload a CSV file."
        action={
          org.permissions.includes('invitation.create') && (
            <button className="button primary" onClick={() => setModal(true)}>
              <Plus size={15} />
              Invite guests
            </button>
          )
        }
      />
      <div className="stats-grid">
        <Stat
          label="Invitations"
          value={q.data?.length || 0}
          foot="Most recent 100 invitations"
          icon={Mail}
        />
        <Stat
          label="Accepted"
          value={q.data?.filter((r) => r.status === 'ACCEPTED').length || 0}
          foot="Guests looking forward to it"
          icon={Check}
        />
        <Stat
          label="Awaiting reply"
          value={q.data?.filter((r) => ['SENT', 'DELIVERED'].includes(r.status)).length || 0}
          foot="There’s still a little time"
          icon={Users}
        />
        <Stat
          label="Declined"
          value={q.data?.filter((r) => r.status === 'DECLINED').length || 0}
          foot="Maybe another time"
          icon={CalendarDays}
        />
      </div>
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
                  <th>Guest</th>
                  <th>Experience</th>
                  <th>RSVP</th>
                  <th>Expires</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {q.data.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <strong>{i.name}</strong>
                      <small>{i.email}</small>
                    </td>
                    <td>{i.event.title}</td>
                    <td>
                      <Badge status={i.status} />
                    </td>
                    <td>{date(i.expiresAt)}</td>
                    <td>
                      {i.status === 'DRAFT' && org.permissions.includes('invitation.create') && (
                        <button
                          className="button primary small"
                          onClick={() =>
                            post(`/workspaces/${org.slug}/invitations/${i.id}/send`)
                              .then(() => {
                                q.refetch();
                                toast('Invitation queued.');
                              })
                              .catch((e) => toast(e.message, true))
                          }
                        >
                          Send invitation
                        </button>
                      )}
                      {['SENT', 'DELIVERED'].includes(i.status) &&
                        org.permissions.includes('invitation.create') && (
                          <button
                            className="button secondary small"
                            onClick={() =>
                              post(`/workspaces/${org.slug}/invitations/${i.id}/remind`)
                                .then(() => toast('Reminder queued.'))
                                .catch((e) => toast(e.message, true))
                            }
                          >
                            <Send size={12} />
                            Remind
                          </button>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <Empty
          title="It starts with an invitation."
          description="Send a personal invite or bring your whole guest list with a CSV."
          icon={<Mail size={25} />}
        />
      )}{' '}
      {modal && (
        <Modal
          title="You’re on the list."
          description="Send a personal invitation, or upload a guest list."
          wide
          onClose={() => setModal(false)}
        >
          <form onSubmit={submit}>
            {error && <div className="auth-error">{error}</div>}
            <Field label="The experience">
              <select name="eventId" required>
                <option value="">Choose an event</option>
                {events.data?.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            </Field>
            {!bulk && (
              <div className="form-grid">
                <Field label="Guest name">
                  <input name="name" required={!bulk} minLength={2} />
                </Field>
                <Field label="Email address">
                  <input name="email" type="email" required={!bulk} />
                </Field>
              </div>
            )}
            <Field
              label="Or paste a guest list"
              hint="CSV columns: name,email (a header row is supported). Maximum 500 guests."
            >
              <textarea
                value={bulk}
                onChange={(e) => setBulk(e.target.value)}
                placeholder={'name,email\nAlex Morgan,alex@example.com'}
              />
            </Field>
            <label className="button secondary small" style={{ cursor: 'pointer' }}>
              <Upload size={14} />
              Upload CSV
              <input
                type="file"
                accept=".csv,text/csv"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  if (file.size > 1024 * 1024) {
                    setError('Choose a CSV smaller than 1 MB.');
                    return;
                  }
                  setBulk(await file.text());
                }}
              />
            </label>
            <label className="checkbox-label" style={{ marginTop: 18 }}>
              <input type="checkbox" name="draft" /> Save as draft for review
            </label>
            <div className="form-actions">
              <button type="button" className="button secondary" onClick={() => setModal(false)}>
                Cancel
              </button>
              <Submit pending={busy}>Send invitations</Submit>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Finance() {
  const org = useWorkspace(),
    toast = useToast();
  const [refund, setRefund] = useState<any>(null),
    [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ['finance', org.slug],
    queryFn: () => api(`/workspaces/${org.slug}/finance`),
  });
  const requests = useQuery<any[]>({
    queryKey: ['refund-requests', org.slug],
    queryFn: () => api(`/workspaces/${org.slug}/refund-requests`),
  });
  const [review, setReview] = useState<any>(null);
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const d = q.data;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      await post(`/workspaces/${org.slug}/payments/${refund.id}/refunds`, {
        amount: f.get('amount'),
        reason: f.get('reason'),
        idempotencyKey: refund.requestKey,
      });
      toast('Refund request sent to Cashfree.');
      setRefund(null);
      q.refetch();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        title="Finance"
        description="A clear view of your event revenue, payments, and refunds."
        action={
          <a
            className="button secondary"
            href={`/api/v1/workspaces/${org.slug}/reports/finance.pdf`}
          >
            <Download size={14} />
            Download report
          </a>
        }
      />
      <div className="stats-grid">
        <Stat
          label="Gross revenue"
          value={money(d.gross)}
          foot="Successful ticket payments"
          icon={Wallet}
        />
        <Stat
          label="Net revenue"
          value={money(d.net)}
          foot="After recorded fees and refunds"
          icon={ChartNoAxesCombined}
        />
        <Stat
          label="Pending payments"
          value={money(d.pending)}
          foot="Awaiting payment confirmation"
          icon={Ticket}
        />
        <Stat
          label="Refunds"
          value={money(d.refunds)}
          foot="Successfully returned to attendees"
          icon={RotateCcw}
        />
      </div>
      <div className="notice">
        <Wallet size={15} />
        Gateway fees: {money(d.fees)} · Recorded settlements: {money(d.settled)}. Reconcile fee and
        settlement records against your Cashfree statement.
      </div>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>Ticket payment ledger</h2>
            <p>{d.scope} · Subscription invoices are kept separately</p>
          </div>
        </div>
        {d.payments.length ? (
          <div className="table-wrap" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Transaction</th>
                  <th>Attendee & event</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Date</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {d.payments.map((p: any) => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.booking.reference}</strong>
                      <small>{p.gatewayOrderId}</small>
                    </td>
                    <td>
                      {p.booking.user.name}
                      <small>{p.booking.event.title}</small>
                    </td>
                    <td>
                      <strong>{money(p.amount, p.currency)}</strong>
                    </td>
                    <td>
                      <Badge status={p.status} />
                    </td>
                    <td>{date(p.createdAt)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 7 }}>
                        <a
                          href={`/api/v1/workspaces/${org.slug}/payments/${p.id}/invoice`}
                          className="icon-button"
                          aria-label="Download invoice"
                        >
                          <Download size={14} />
                        </a>
                        {p.status === 'SUCCESS' && org.permissions.includes('finance.refund') && (
                          <button
                            className="button secondary small"
                            onClick={() => setRefund({ ...p, requestKey: crypto.randomUUID() })}
                          >
                            Refund
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="A clear ledger. A fresh start."
            description="Verified event payments will appear here. Free registrations do not create payment transactions."
            icon={<Wallet size={25} />}
          />
        )}
      </section>
      <section className="panel" style={{ marginTop: 24 }}>
        <div className="panel-header">
          <h2>Refund requests</h2>
        </div>
        {requests.data?.length ? (
          <div className="table-wrap" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Attendee</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {requests.data.map((r: any) => (
                  <tr key={r.id}>
                    <td>
                      {r.booking.reference}
                      <small>{r.booking.event.title}</small>
                    </td>
                    <td>{r.booking.user.name}</td>
                    <td style={{ maxWidth: 300, whiteSpace: 'normal' }}>{r.reason}</td>
                    <td>
                      <Badge status={r.status} />
                    </td>
                    <td>
                      {r.status === 'REQUESTED' && org.permissions.includes('finance.refund') && (
                        <button className="button secondary small" onClick={() => setReview(r)}>
                          Review
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="No requests to review."
            description="Attendee refund requests appear here for your team to review."
          />
        )}
      </section>
      {review && (
        <Modal
          title="Review a refund request"
          description={`${review.booking.reference} · ${review.booking.user.name}`}
          onClose={() => setReview(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await post(`/workspaces/${org.slug}/refund-requests/${review.id}/resolve`, {
                  approve: f.get('decision') === 'approve',
                  resolution: f.get('resolution'),
                });
                toast('Refund request reviewed.');
                setReview(null);
                requests.refetch();
                q.refetch();
              } catch (e) {
                toast((e as Error).message, true);
              }
            }}
          >
            <p className="page-note">{review.reason}</p>
            <Field label="Decision">
              <select name="decision">
                <option value="approve">Approve full refund</option>
                <option value="decline">Decline request</option>
              </select>
            </Field>
            <Field label="Response to the attendee">
              <textarea name="resolution" required minLength={5} maxLength={200} />
            </Field>
            <div className="form-actions">
              <Submit>Submit review</Submit>
            </div>
          </form>
        </Modal>
      )}
      <FinanceTools onSaved={() => q.refetch()} />
      {refund && (
        <Modal
          title="Make things right."
          description={`Refund a payment for ${refund.booking.reference}.`}
          onClose={() => setRefund(null)}
        >
          <form onSubmit={submit}>
            <Field label="Refund amount (INR)">
              <input name="amount" inputMode="decimal" required defaultValue={refund.amount} />
            </Field>
            <Field label="Reason for refund">
              <textarea name="reason" required minLength={5} maxLength={200} />
            </Field>
            <p className="page-note">
              Cashfree confirms the final refund status. This action is recorded in your audit log.
            </p>
            <div className="form-actions">
              <button type="button" className="button secondary" onClick={() => setRefund(null)}>
                Go back
              </button>
              <Submit pending={busy}>Request refund</Submit>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Analytics() {
  const org = useWorkspace();
  const [mode, setMode] = useState('registrations');
  const q = useQuery({
    queryKey: ['analytics', org.slug],
    queryFn: () => api(`/workspaces/${org.slug}/analytics`),
  });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const d = q.data;
  return (
    <>
      <PageHeading
        title="Analytics"
        description="Compare registrations, attendance and revenue by event."
        action={
          <a
            className="button secondary"
            href={`/api/v1/workspaces/${org.slug}/reports/analytics.pdf`}
          >
            <Download size={14} />
            Export report
          </a>
        }
      />
      <div className="stats-grid">
        <Stat
          label="Registrations"
          value={d.stats.registrations ?? '—'}
          foot="Confirmed guests across events"
          icon={Users}
        />
        <Stat
          label="Check-ins"
          value={d.stats.checkins}
          foot="Guests who made it through the doors"
          icon={Ticket}
        />
        <Stat
          label="Capacity used"
          value={
            d.stats.capacity
              ? `${(((d.stats.registrations || 0) / d.stats.capacity) * 100).toFixed(1)}%`
              : '0%'
          }
          foot="Confirmed registrations / allocated capacity"
          icon={ChartNoAxesCombined}
        />
        <Stat
          label="Upcoming events"
          value={d.stats.upcomingEvents}
          foot="More possibilities on the horizon"
          icon={CalendarDays}
        />
      </div>
      <div className="panel chart-panel" style={{ marginBottom: 22 }}>
        <div className="panel-header">
          <div>
            <h2>The bigger picture</h2>
            <p>Six-month activity · based on confirmed records</p>
          </div>
          <div className="chart-tabs">
            <button
              className={mode === 'registrations' ? 'active' : ''}
              onClick={() => setMode('registrations')}
            >
              Registrations
            </button>
            <button
              className={mode === 'revenue' ? 'active' : ''}
              onClick={() => setMode('revenue')}
            >
              Revenue
            </button>
          </div>
        </div>
        <TrendChart data={d.trends} mode={mode} />
      </div>
      <section className="panel">
        <div className="panel-header">
          <h2>Experience by experience</h2>
        </div>
        <div className="table-wrap" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>Event</th>
                <th>Confirmed registrations</th>
                <th>Capacity</th>
                <th>Utilization</th>
              </tr>
            </thead>
            <tbody>
              {d.performance.map((e: any) => (
                <tr key={e.id}>
                  <td>
                    <Link href={`/org/${org.slug}/events/${e.id}`}>
                      <strong>{e.title}</strong>
                    </Link>
                  </td>
                  <td>{e.registrations}</td>
                  <td>{e.capacity}</td>
                  <td>
                    <div
                      className="progress-track"
                      style={{ width: 120, display: 'inline-block', marginRight: 15 }}
                    >
                      <i style={{ width: `${(e.registrations / e.capacity) * 100}%` }} />
                    </div>
                    {((e.registrations / e.capacity) * 100).toFixed(0)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <AnalyticsReport />
    </>
  );
}
