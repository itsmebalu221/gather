'use client';
import { EventConfiguration } from './event-configuration';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Plus,
  CalendarDays,
  MapPin,
  ExternalLink,
  Copy,
  Edit3,
  MoreHorizontal,
  Users,
  Ticket,
  Settings,
  Check,
  Clock3,
} from 'lucide-react';
import { api, post, patch, date, money, type EventRecord } from '@/lib/api';
import { zonedInput, toUtc } from '@/lib/time';
import { useWorkspace } from './shell';
import { useToast } from './providers';
import {
  PageHeading,
  Loading,
  ErrorState,
  EventArt,
  SearchInput,
  Badge,
  Empty,
  Field,
  Submit,
  Modal,
} from './ui';
export function EventsList() {
  const org = useWorkspace(),
    base = `/org/${org.slug}`,
    [search, setSearch] = useState(''),
    [status, setStatus] = useState(''),
    [page, setPage] = useState(1);
  const q = useQuery<EventRecord[]>({
    queryKey: ['events', org.slug, search, status, page],
    queryFn: () =>
      api(
        `/workspaces/${org.slug}/events?q=${encodeURIComponent(search)}&status=${status}&page=${page}`,
      ),
  });
  return (
    <>
      <PageHeading
        title="Events"
        description="Create events, manage ticket sales and track capacity."
        action={
          org.permissions.includes('event.create') && (
            <Link href={`${base}/events/create`} className="button primary">
              <Plus size={15} />
              Create event
            </Link>
          )
        }
      />
      <div className="tabs">
        {[
          ['All events', ''],
          ['Registration open', 'REGISTRATION_OPEN'],
          ['Drafts', 'DRAFT'],
          ['Completed', 'COMPLETED'],
          ['Archived', 'ARCHIVED'],
        ].map(([name, value]) => (
          <button
            key={value}
            onClick={() => {
              setStatus(value);
              setPage(1);
            }}
            className={status === value ? 'active' : ''}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="toolbar">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Find an event…"
        />
        <span className="page-note" style={{ margin: 0 }}>
          A home for every kind of gathering.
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
                  <th>Experience</th>
                  <th>Date & location</th>
                  <th>Guests</th>
                  <th>Visibility</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {q.data.map((e) => (
                  <tr key={e.id}>
                    <td>
                      <Link className="event-cell" href={`${base}/events/${e.id}`}>
                        <EventArt event={e} small />
                        <span>
                          <strong>{e.title}</strong>
                          <small>{e.category?.name || 'Experience'}</small>
                        </span>
                      </Link>
                    </td>
                    <td>
                      {date(e.startAt, { year: 'numeric' })}
                      <small>{e.venue?.city || 'Online'}</small>
                    </td>
                    <td>
                      {e._count?.registrations || 0}{' '}
                      <span style={{ color: 'var(--text-secondary)' }}>/ {e.capacity}</span>
                    </td>
                    <td>{e.visibility.toLowerCase()}</td>
                    <td>
                      <Badge status={e.status} />
                    </td>
                    <td>
                      <Link
                        href={`${base}/events/${e.id}`}
                        className="icon-button"
                        aria-label={`Manage ${e.title}`}
                      >
                        <MoreHorizontal size={17} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="data-footer">
            <span>
              Page {page} · {q.data.length} events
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
          title="Make room for your next idea"
          description="An idea becomes an event with one small first step."
          action={
            <Link className="button primary" href={`${base}/events/create`}>
              Create an event
            </Link>
          }
        />
      )}
    </>
  );
}
const eventFormSchema = z.object({
  title: z.string().min(3, 'Give your event a name.'),
  summary: z.string().max(280),
  description: z.string().min(20, 'Tell attendees a little more (at least 20 characters).'),
  categoryId: z.string(),
  visibility: z.enum(['PUBLIC', 'PRIVATE', 'UNLISTED']),
  startAt: z.string().min(1),
  endAt: z.string().min(1),
  registrationDeadline: z.string(),
  timezone: z.string(),
  capacity: z.coerce.number<number>().int().min(1),
  mode: z.enum(['PHYSICAL', 'ONLINE', 'HYBRID']),
  venueName: z.string().min(2),
  city: z.string(),
  address: z.string(),
  meetingUrl: z.string(),
  requiresApproval: z.boolean(),
  theme: z.string(),
  ticketName: z.string(),
  price: z.string().regex(/^\d+(\.\d{1,2})?$/),
  quantity: z.coerce.number<number>().int().min(1),
  maxPurchase: z.coerce.number<number>().int().min(1).max(100),
  tags: z.string(),
  contactEmail: z.string(),
  policy: z.string().min(10),
});
type EventFormValues = z.infer<typeof eventFormSchema>;
export function EventForm({ initial, onSaved }: { initial?: EventRecord; onSaved?: () => void }) {
  const org = useWorkspace(),
    router = useRouter(),
    toast = useToast(),
    client = useQueryClient();
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [fields, setFields] = useState<
      { label: string; type: string; required: boolean; options: string[] }[]
    >([]);
  const cats = useQuery<any[]>({ queryKey: ['categories'], queryFn: () => api('/categories') });
  const zone = initial?.timezone || org.timezone;
  const tomorrow = new Date(Date.now() + 7 * 86400000);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues: {
      title: initial?.title || '',
      summary: initial?.summary || '',
      description: initial?.description || '',
      categoryId: initial?.categoryId || '',
      visibility: (initial?.visibility as any) || 'PUBLIC',
      startAt: zonedInput(initial?.startAt || tomorrow.toISOString(), zone),
      endAt: zonedInput(
        initial?.endAt || new Date(tomorrow.getTime() + 4 * 3600000).toISOString(),
        zone,
      ),
      registrationDeadline: initial?.registrationDeadline
        ? zonedInput(initial.registrationDeadline, zone)
        : '',
      timezone: zone,
      capacity: initial?.capacity || 100,
      mode: (initial?.venue?.mode as any) || 'PHYSICAL',
      venueName: initial?.venue?.name || '',
      city: initial?.venue?.city || '',
      address: initial?.venue?.address || '',
      meetingUrl: initial?.venue?.meetingUrl || '',
      requiresApproval: initial?.requiresApproval || false,
      theme: initial?.theme || 'sage',
      ticketName: initial?.ticketTypes[0]?.name || 'General admission',
      price: initial?.ticketTypes[0]?.price || '0',
      quantity: initial?.ticketTypes[0]?.quantity || 100,
      maxPurchase: initial?.ticketTypes[0]?.maxPurchase || 5,
      tags: initial?.tags?.join(', ') || '',
      contactEmail: initial?.contactEmail || '',
      policy: initial?.policy || 'Contact the organizer for cancellation and refund requests.',
    },
  });
  async function save(v: EventFormValues) {
    setBusy(true);
    setError('');
    try {
      const startAt = toUtc(v.startAt, v.timezone),
        endAt = toUtc(v.endAt, v.timezone);
      if (new Date(endAt) <= new Date(startAt))
        throw new Error('The event must end after it starts.');
      const body = {
        title: v.title,
        contactEmail: v.contactEmail || undefined,
        policy: v.policy,
        summary: v.summary,
        description: v.description,
        categoryId: v.categoryId || undefined,
        tags: v.tags
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        visibility: v.visibility,
        startAt,
        endAt,
        registrationDeadline: v.registrationDeadline
          ? toUtc(v.registrationDeadline, v.timezone)
          : undefined,
        timezone: v.timezone,
        capacity: v.capacity,
        requiresApproval: v.requiresApproval,
        theme: v.theme,
        venue: {
          mode: v.mode,
          name: v.venueName,
          city: v.city,
          address: v.address,
          meetingUrl: v.meetingUrl || undefined,
        },
        ...(!initial
          ? {
              ticket: {
                name: v.ticketName,
                price: v.price,
                quantity: v.quantity,
                maxPurchase: v.maxPurchase,
              },
              fields,
            }
          : {}),
      };
      const event = initial
        ? await patch(`/workspaces/${org.slug}/events/${initial.id}`, body)
        : await post(`/workspaces/${org.slug}/events`, body);
      await client.invalidateQueries({ queryKey: ['events', org.slug] });
      await client.invalidateQueries({ queryKey: ['event', org.slug, initial?.id] });
      await client.invalidateQueries({ queryKey: ['dashboard', org.slug] });
      toast(initial ? 'Event details updated.' : 'Your new event is ready to take shape.');
      if (onSaved) onSaved();
      else router.push(`/org/${org.slug}/events/${event.id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="form-page">
      <PageHeading
        title={initial ? 'A little fine-tuning.' : 'It starts with an idea.'}
        description={
          initial
            ? 'Keep the details as thoughtful as the experience.'
            : 'Give your experience a name, a place, and a moment.'
        }
      />
      <form onSubmit={handleSubmit(save)}>
        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}
        <section className="form-section">
          <h2>The essentials</h2>
          <p>Set the scene for your attendees.</p>
          <Field label="Event name" error={errors.title?.message}>
            <input {...register('title')} placeholder="Something worth coming together for" />
          </Field>
          <Field label="A short introduction" error={errors.summary?.message}>
            <input
              {...register('summary')}
              placeholder="The one-line invitation to your experience"
              maxLength={280}
            />
          </Field>
          <Field label="About the experience" error={errors.description?.message}>
            <textarea
              {...register('description')}
              placeholder="What will people discover, learn, or take away?"
              rows={6}
            />
          </Field>
          <div className="form-grid">
            <Field label="Category">
              <select {...register('categoryId')}>
                <option value="">Choose a category</option>
                {cats.data?.map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Who’s invited?">
              <select {...register('visibility')}>
                <option value="PUBLIC">Public · open to discovery</option>
                <option value="UNLISTED">Unlisted · anyone with the link</option>
                <option value="PRIVATE">Private · invitation only</option>
              </select>
            </Field>
          </div>
          <Field label="Interests & tags" hint="Separate tags with commas.">
            <input {...register('tags')} placeholder="Design, Technology, Community" />
          </Field>
          <Field label="Cover style">
            <select {...register('theme')}>
              <option value="sage">Sage green</option>
              <option value="violet">Soft violet</option>
              <option value="peach">Warm peach</option>
              <option value="blue">Sky blue</option>
              <option value="ink">Deep forest</option>
            </select>
          </Field>
          <EventArt
            event={{ title: watch('title') || 'Your next great idea', theme: watch('theme') }}
          />
        </section>
        <section className="form-section">
          <h2>A time & a place</h2>
          <p>Something to put in the calendar.</p>
          <Field label="Event timezone" hint="All dates below are interpreted in this timezone.">
            <select {...register('timezone')}>
              {Array.from(
                new Set([
                  zone,
                  'Asia/Kolkata',
                  'Asia/Dubai',
                  'Europe/London',
                  'America/New_York',
                  'America/Los_Angeles',
                  'Australia/Sydney',
                ]),
              ).map((z) => (
                <option key={z}>{z}</option>
              ))}
            </select>
          </Field>
          <div className="form-grid">
            <Field label="Starts" error={errors.startAt?.message}>
              <input type="datetime-local" {...register('startAt')} />
            </Field>
            <Field label="Ends" error={errors.endAt?.message}>
              <input type="datetime-local" {...register('endAt')} />
            </Field>
          </div>
          <div className="form-grid">
            <Field label="Registration deadline (optional)">
              <input type="datetime-local" {...register('registrationDeadline')} />
            </Field>
            <Field label="Format">
              <select {...register('mode')}>
                <option value="PHYSICAL">In person</option>
                <option value="ONLINE">Online</option>
                <option value="HYBRID">Hybrid</option>
              </select>
            </Field>
          </div>
          <div className="form-grid">
            <Field
              label={watch('mode') === 'ONLINE' ? 'Platform name' : 'Venue name'}
              error={errors.venueName?.message}
            >
              <input {...register('venueName')} placeholder="The space where it happens" />
            </Field>
            <Field label="City">
              <input {...register('city')} placeholder="Bengaluru" />
            </Field>
          </div>
          <Field label="Address">
            <input
              {...register('address')}
              placeholder="Street, neighborhood, and a helpful landmark"
            />
          </Field>
          {watch('mode') !== 'PHYSICAL' && (
            <Field label="Meeting URL" hint="Shared only with confirmed attendees.">
              <input {...register('meetingUrl')} type="url" placeholder="https://" />
            </Field>
          )}
          <Field label="Event capacity" error={errors.capacity?.message}>
            <input type="number" min={1} {...register('capacity')} />
          </Field>
        </section>
        {!initial && (
          <>
            <section className="form-section">
              <h2>A place on the guest list</h2>
              <p>Add your first ticket type. You can add more later.</p>
              <Field label="Ticket name">
                <input {...register('ticketName')} required />
              </Field>
              <div className="form-grid">
                <Field
                  label="Price (INR)"
                  hint="Set to 0 for a free experience."
                  error={errors.price?.message}
                >
                  <input {...register('price')} inputMode="decimal" />
                </Field>
                <Field label="Quantity" error={errors.quantity?.message}>
                  <input type="number" min={1} {...register('quantity')} />
                </Field>
              </div>
              <Field label="Maximum tickets per booking">
                <input type="number" min={1} max={100} {...register('maxPurchase')} />
              </Field>
            </section>
            <section className="form-section">
              <h2>A little more about your guests</h2>
              <p>Name and email are always collected. Add questions that matter to your event.</p>
              {fields.map((f, i) => (
                <div
                  key={i}
                  style={{
                    borderBottom: '1px solid var(--line)',
                    paddingBottom: 15,
                    marginBottom: 18,
                  }}
                >
                  <Field label={`Question ${i + 1}`}>
                    <input
                      required
                      value={f.label}
                      onChange={(e) =>
                        setFields((fs) =>
                          fs.map((x, n) => (n === i ? { ...x, label: e.target.value } : x)),
                        )
                      }
                    />
                  </Field>
                  <label className="checkbox-field">
                    <input
                      type="checkbox"
                      checked={f.required}
                      onChange={(e) =>
                        setFields((fs) =>
                          fs.map((x, n) => (n === i ? { ...x, required: e.target.checked } : x)),
                        )
                      }
                    />
                    Required answer
                  </label>
                  <button
                    className="text-link"
                    type="button"
                    onClick={() => setFields((fs) => fs.filter((_, n) => n !== i))}
                  >
                    Remove question
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="button secondary small"
                onClick={() =>
                  setFields((fs) => [
                    ...fs,
                    { label: '', type: 'text', required: false, options: [] },
                  ])
                }
              >
                <Plus size={14} />
                Add a question
              </button>
            </section>
          </>
        )}
        <section className="form-section">
          <h2>A thoughtful welcome</h2>
          <Field label="Event contact email">
            <input type="email" {...register('contactEmail')} />
          </Field>
          <Field label="Cancellation & refund policy">
            <textarea {...register('policy')} required minLength={10} />
          </Field>
          <p>Choose how registrations are confirmed.</p>
          <label className="checkbox-field">
            <input type="checkbox" {...register('requiresApproval')} />
            Review registrations before issuing tickets
          </label>
        </section>
        <div className="form-actions">
          <Link className="button secondary" href={`/org/${org.slug}/events`}>
            Cancel
          </Link>
          <Submit pending={busy}>{initial ? 'Save changes' : 'Create draft event'}</Submit>
        </div>
      </form>
    </div>
  );
}
export function EventManage({ id }: { id: string }) {
  const org = useWorkspace(),
    toast = useToast(),
    router = useRouter(),
    client = useQueryClient(),
    [editing, setEditing] = useState(false),
    [action, setAction] = useState<string | null>(null),
    [ticketModal, setTicketModal] = useState<any>(null),
    [busy, setBusy] = useState(false);
  const q = useQuery<EventRecord>({
    queryKey: ['event', org.slug, id],
    queryFn: () => api(`/workspaces/${org.slug}/events/${id}`),
  });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const event = q.data!;
  if (editing)
    return (
      <EventForm
        initial={event}
        onSaved={() => {
          setEditing(false);
          q.refetch();
        }}
      />
    );
  const next: Record<string, [string, string][]> = {
    DRAFT: [
      ['REGISTRATION_OPEN', 'Publish & open registration'],
      ['PUBLISHED', 'Publish event'],
      ['ARCHIVED', 'Archive draft'],
    ],
    PUBLISHED: [
      ['REGISTRATION_OPEN', 'Open registration'],
      ['DRAFT', 'Unpublish'],
      ['CANCELLED', 'Cancel event'],
    ],
    REGISTRATION_OPEN: [
      ['REGISTRATION_CLOSED', 'Close registration'],
      ['ONGOING', 'Start event'],
      ['CANCELLED', 'Cancel event'],
    ],
    REGISTRATION_CLOSED: [
      ['REGISTRATION_OPEN', 'Reopen registration'],
      ['ONGOING', 'Start event'],
      ['CANCELLED', 'Cancel event'],
    ],
    ONGOING: [
      ['COMPLETED', 'Mark completed'],
      ['CANCELLED', 'Cancel event'],
    ],
    COMPLETED: [['ARCHIVED', 'Archive event']],
    CANCELLED: [['ARCHIVED', 'Archive event']],
    ARCHIVED: [],
  };
  async function transition() {
    if (!action) return;
    setBusy(true);
    try {
      await post(`/workspaces/${org.slug}/events/${id}/transition`, { status: action });
      await q.refetch();
      await client.invalidateQueries({ queryKey: ['dashboard', org.slug] });
      toast('Event status updated.');
      setAction(null);
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  async function addTicket(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      const ticketBody = {
        name: f.get('name'),
        price: f.get('price'),
        quantity: Number(f.get('quantity')),
        description: String(f.get('description') || ''),
        salesStart: f.get('salesStart') ? toUtc(String(f.get('salesStart')), event.timezone) : null,
        salesEnd: f.get('salesEnd') ? toUtc(String(f.get('salesEnd')), event.timezone) : null,
        perAttendeeLimit: Number(f.get('perAttendeeLimit')),
        perAccountLimit: Number(f.get('perAccountLimit')),
        minPurchase: Number(f.get('minPurchase')),
        maxPurchase: Number(f.get('maxPurchase')),
        visible: f.get('visible') === 'on',
      };
      if (ticketModal.id)
        await patch(
          `/workspaces/${org.slug}/events/${id}/ticket-types/${ticketModal.id}`,
          ticketBody,
        );
      else await post(`/workspaces/${org.slug}/events/${id}/ticket-types`, ticketBody);
      await q.refetch();
      setTicketModal(null);
      toast('Ticket type added.');
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div style={{ marginBottom: 20 }}>
        <Link className="text-link" href={`/org/${org.slug}/events`}>
          All your events
        </Link>
      </div>
      <PageHeading
        title={event.title}
        description={`${date(event.startAt, { year: 'numeric', timeZone: event.timezone })} · ${event.venue?.name}`}
        action={
          <>
            {org.permissions.includes('event.update') && (
              <button className="button secondary" onClick={() => setEditing(true)}>
                <Edit3 size={14} />
                Edit details
              </button>
            )}
            {org.permissions.includes('event.publish') && (next[event.status] || []).length > 0 && (
              <button
                className="button primary"
                onClick={() => setAction(next[event.status][0][0])}
              >
                {next[event.status][0][1]}
              </button>
            )}
          </>
        }
      />
      <div className="detail-grid">
        <div>
          <EventArt
            event={{
              ...event,
              coverImage: event.coverImage?.startsWith('/api/v1/media/')
                ? `/api/v1/workspaces/${org.slug}/files/${event.coverImage.split('/').pop()}`
                : event.coverImage,
            }}
          />
          {org.permissions.includes('event.update') && (
            <label className="button secondary small" style={{ marginTop: 12, cursor: 'pointer' }}>
              Upload cover image
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    await api(`/workspaces/${org.slug}/files?eventId=${id}`, {
                      method: 'POST',
                      headers: { 'content-type': file.type, 'x-file-name': file.name },
                      body: file,
                    });
                    await q.refetch();
                    toast('Cover image updated.');
                  } catch (e) {
                    toast((e as Error).message, true);
                  }
                }}
              />
            </label>
          )}
          <div className="panel" style={{ marginTop: 22 }}>
            <div className="panel-header">
              <h2>About this experience</h2>
              <Badge status={event.status} />
            </div>
            <div className="detail-block" style={{ paddingTop: 0 }}>
              <p>{event.description}</p>
              <div className="detail-meta">
                <MapPin size={17} />
                <div>
                  <strong>{event.venue?.name}</strong>
                  <p>
                    {event.venue?.city} · {event.venue?.mode.toLowerCase()}
                  </p>
                </div>
              </div>
              <div className="detail-meta">
                <CalendarDays size={17} />
                <div>
                  <strong>
                    {date(event.startAt, {
                      weekday: 'long',
                      year: 'numeric',
                      timeZone: event.timezone,
                    })}
                  </strong>
                  <p>
                    {event.timezone} · {event.visibility.toLowerCase()}
                  </p>
                </div>
              </div>
            </div>
          </div>
          <div className="panel" style={{ marginTop: 22 }}>
            <div className="panel-header">
              <h2>Tickets for the experience</h2>
              {org.permissions.includes('event.update') && (
                <button className="button secondary small" onClick={() => setTicketModal({})}>
                  <Plus size={13} />
                  Add type
                </button>
              )}
            </div>
            <div className="table-wrap" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Price</th>
                    <th>Sold</th>
                    <th>Reserved</th>
                    <th>Available</th>
                  </tr>
                </thead>
                <tbody>
                  {event.ticketTypes.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <strong>{t.name}</strong>
                      </td>
                      <td>{Number(t.price) ? money(t.price) : 'Free'}</td>
                      <td>{t.sold}</td>
                      <td>{t.reserved}</td>
                      <td>
                        {t.quantity - t.sold - t.reserved} / {t.quantity}
                        {org.permissions.includes('event.update') && (
                          <button
                            className="icon-button"
                            aria-label={`Edit ${t.name}`}
                            onClick={() => setTicketModal(t)}
                          >
                            <Edit3 size={13} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        <aside>
          <section className="panel">
            <div className="panel-header">
              <h2>Make it happen</h2>
              <Settings size={15} color="#95a28b" />
            </div>
            <div className="panel-content">
              <p style={{ fontSize: 12, marginBottom: 20 }}>Your next steps, all in one place.</p>
              {event.status !== 'DRAFT' && event.visibility !== 'PRIVATE' && (
                <Link
                  className="button secondary"
                  style={{ width: '100%', marginBottom: 10 }}
                  href={`/events/${event.slug}`}
                  target="_blank"
                >
                  <ExternalLink size={14} />
                  View event page
                </Link>
              )}
              <Link
                className="button secondary"
                style={{ width: '100%', marginBottom: 10 }}
                href={`/org/${org.slug}/registrations?eventId=${id}`}
              >
                <Users size={14} />
                View registrations
              </Link>
              {org.permissions.includes('event.create') && (
                <button
                  className="button secondary"
                  style={{ width: '100%', marginBottom: 10 }}
                  onClick={async () => {
                    try {
                      const e = await post(`/workspaces/${org.slug}/events/${id}/duplicate`);
                      toast('A fresh copy is ready.');
                      router.push(`/org/${org.slug}/events/${e.id}`);
                    } catch (e) {
                      toast((e as Error).message, true);
                    }
                  }}
                >
                  <Copy size={14} />
                  Duplicate event
                </button>
              )}
              <hr />
              {(next[event.status] || [])
                .filter(([s]) =>
                  s === 'CANCELLED'
                    ? org.permissions.includes('event.cancel')
                    : org.permissions.includes('event.publish'),
                )
                .slice(1)
                .map(([s, label]) => (
                  <button
                    key={s}
                    className={`button ${s === 'CANCELLED' ? 'danger' : 'secondary'}`}
                    style={{ width: '100%', marginBottom: 10 }}
                    onClick={() => setAction(s)}
                  >
                    {label}
                  </button>
                ))}
              <p className="page-note">
                Event changes are recorded in your workspace activity log.
              </p>
            </div>
          </section>
        </aside>
      </div>
      <EventConfiguration event={event} onSaved={() => q.refetch()} />
      {action && (
        <Modal
          title={action === 'CANCELLED' ? 'Cancel this experience?' : 'Ready for the next step?'}
          description={
            action === 'CANCELLED'
              ? 'Registration and check-in will close. Existing paid bookings need an explicit refund review.'
              : `Change event status to ${action.toLowerCase().replaceAll('_', ' ')}.`
          }
          onClose={() => setAction(null)}
        >
          <div className="form-actions">
            <button className="button secondary" onClick={() => setAction(null)}>
              Go back
            </button>
            <button
              className={`button ${action === 'CANCELLED' ? 'danger' : 'primary'}`}
              disabled={busy}
              onClick={transition}
            >
              Confirm change
            </button>
          </div>
        </Modal>
      )}
      {ticketModal && (
        <Modal
          title="Another way to be there."
          description="Add a ticket category for this experience."
          onClose={() => setTicketModal(null)}
        >
          <form onSubmit={addTicket}>
            <Field label="Ticket name">
              <input name="name" required minLength={2} defaultValue={ticketModal.name || ''} />
            </Field>
            <div className="form-grid">
              <Field label="Price (INR)">
                <input
                  name="price"
                  inputMode="decimal"
                  defaultValue={ticketModal.price || '0'}
                  required
                  pattern="[0-9]+(\.[0-9]{1,2})?"
                />
              </Field>
              <Field label="Quantity">
                <input
                  name="quantity"
                  type="number"
                  min={1}
                  required
                  defaultValue={ticketModal.quantity}
                />
              </Field>
            </div>
            <Field label="Ticket description">
              <textarea name="description" defaultValue={ticketModal.description || ''} />
            </Field>
            <div className="form-grid">
              <Field label="Minimum per booking">
                <input
                  name="minPurchase"
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={ticketModal.minPurchase || 1}
                  required
                />
              </Field>
              <Field label="Maximum per booking">
                <input
                  name="maxPurchase"
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={ticketModal.maxPurchase || 10}
                  required
                />
              </Field>
              <Field label="Limit per attendee">
                <input
                  name="perAttendeeLimit"
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={ticketModal.perAttendeeLimit || 1}
                  required
                />
              </Field>
              <Field label="Limit per account">
                <input
                  name="perAccountLimit"
                  type="number"
                  min={1}
                  max={1000}
                  defaultValue={ticketModal.perAccountLimit || 20}
                  required
                />
              </Field>
              <Field label="Sales open">
                <input
                  name="salesStart"
                  type="datetime-local"
                  defaultValue={
                    ticketModal.salesStart ? zonedInput(ticketModal.salesStart, event.timezone) : ''
                  }
                />
              </Field>
              <Field label="Sales close">
                <input
                  name="salesEnd"
                  type="datetime-local"
                  defaultValue={
                    ticketModal.salesEnd ? zonedInput(ticketModal.salesEnd, event.timezone) : ''
                  }
                />
              </Field>
            </div>
            <label className="checkbox-field">
              <input name="visible" type="checkbox" defaultChecked={ticketModal.visible ?? true} />
              Visible to attendees
            </label>
            <p className="page-note">
              Available allocation:{' '}
              {event.capacity - event.ticketTypes.reduce((s, t) => s + t.quantity, 0)} of{' '}
              {event.capacity} places.
            </p>
            <div className="form-actions">
              <Submit pending={busy}>Add ticket type</Submit>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
