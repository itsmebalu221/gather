'use client';
import Link from 'next/link';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  CalendarDays,
  Users,
  Wallet,
  Ticket,
  Plus,
  ChevronDown,
  MoreHorizontal,
  Calendar,
  Activity,
  CheckCircle2,
  Download,
  ArrowUpRight,
} from 'lucide-react';
import { api, date, money, type EventRecord } from '@/lib/api';
import { useSession } from './providers';
import { useWorkspace } from './shell';
import { PageHeading, Loading, ErrorState, Badge, EventArt, Empty, CheckItem } from './ui';
export function Stat({
  label,
  value,
  foot,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  foot: string;
  icon: typeof Users;
}) {
  return (
    <div className="stat-card">
      <div className="stat-label">
        {label}
        <span className="stat-icon">
          <Icon size={14} />
        </span>
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-foot">{foot}</div>
    </div>
  );
}
export function TrendChart({ data, mode = 'revenue' }: { data: any[]; mode?: string }) {
  return (
    <div className="chart-area">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data.map((d) => ({ ...d, revenue: Number(d.revenue) }))}
          margin={{ top: 12, right: 12, left: -20, bottom: 0 }}
        >
          <defs>
            <linearGradient id="revenue-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#86a58e" stopOpacity={0.18} />
              <stop offset="100%" stopColor="#86a58e" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#eef1ed" strokeDasharray="3 4" vertical={false} />
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={false}
            tick={{ fill: '#a4ada4', fontSize: 9 }}
            dy={9}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: '#a4ada4', fontSize: 9 }}
            tickFormatter={(v) =>
              mode === 'revenue' ? `₹${v >= 1000 ? `${v / 1000}k` : v}` : String(v)
            }
            domain={[0, (max: number) => max || 4]}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={{ border: '1px solid #e6ebe2', borderRadius: 7, fontSize: 11 }}
            formatter={(v: any) => (mode === 'revenue' ? money(v) : v)}
          />
          <Area
            type="monotone"
            dataKey={mode === 'revenue' ? 'revenue' : 'registrations'}
            stroke={mode === 'revenue' ? '#85a18d' : '#b2a0c7'}
            strokeWidth={2}
            fill="url(#revenue-fill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Dashboard() {
  const org = useWorkspace(),
    session = useSession(),
    [chart, setChart] = useState(
      org.permissions.includes('finance.view') ? 'revenue' : 'registrations',
    );
  const q = useQuery({
    queryKey: ['dashboard', org.slug],
    queryFn: () => api(`/workspaces/${org.slug}/dashboard`),
  });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const d = q.data,
    base = `/org/${org.slug}`,
    firstName = session.data?.user?.name.split(' ')[0] || 'there';
  const isEmpty = d.stats.registrations === 0;
  const complete = [
    d.stats.totalEvents > 0,
    d.upcoming.some((e: EventRecord) => e.status === 'REGISTRATION_OPEN'),
    d.stats.registrations > 0,
    d.stats.teamMembers > 1,
  ].filter(Boolean).length;
  return (
    <>
      <PageHeading
        title={`Good to see you, ${firstName}.`}
        description="Here’s what’s happening with your events today."
        action={
          <>
            <span className="date-pill">
              <Calendar size={13} />
              {new Date().toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                timeZone: org.timezone,
              })}
              <ChevronDown size={11} />
            </span>
            {org.permissions.includes('event.create') && (
              <Link className="button primary" href={`${base}/events/create`}>
                <Plus size={15} />
                Create event
              </Link>
            )}
          </>
        }
      />
      {org.isDemo && (
        <div className="welcome-tag" style={{ margin: '-14px 0 22px' }}>
          <span className="sample-label">Demo workspace</span>Sample events · all metrics reflect
          stored records
        </div>
      )}
      <div className="stats-grid">
        <Stat
          label="Total events"
          value={d.stats.totalEvents}
          foot={`${d.stats.upcomingEvents} upcoming experiences`}
          icon={CalendarDays}
        />
        <Stat
          label="Registrations"
          value={d.stats.registrations ?? '—'}
          foot={
            d.stats.registrations === null
              ? 'Available to registration managers'
              : 'Across all your events'
          }
          icon={Users}
        />
        <Stat
          label="Ticket revenue"
          value={d.stats.revenue !== null ? money(d.stats.revenue) : '—'}
          foot={
            d.stats.revenue !== null
              ? 'Gross successful ticket payments'
              : 'Available to finance managers'
          }
          icon={Wallet}
        />
        <Stat
          label="Checked in"
          value={d.stats.checkins ?? '—'}
          foot="People welcomed at your events"
          icon={Ticket}
        />
      </div>
      <div className="dashboard-grid">
        <section className="panel chart-panel">
          <div className="panel-header">
            <div>
              <h2>Your events, in perspective</h2>
              <p>Activity over the last six months</p>
            </div>
            <div className="chart-tabs">
              <button
                className={chart === 'revenue' ? 'active' : ''}
                onClick={() => setChart('revenue')}
                disabled={!org.permissions.includes('finance.view')}
              >
                Revenue
              </button>
              <button
                className={chart === 'registrations' ? 'active' : ''}
                onClick={() => setChart('registrations')}
                disabled={!org.permissions.includes('registration.view')}
              >
                Registrations
              </button>
            </div>
          </div>
          <TrendChart data={d.trends} mode={chart} />
          {isEmpty && (
            <p className="chart-no-data">
              Your story is just getting started. Activity will appear as people register.
            </p>
          )}
        </section>
        <section className="panel onboarding-panel">
          <span className="eyebrow">A GREAT PLACE TO START</span>
          <h2>
            A few small steps.
            <br />
            Something remarkable.
          </h2>
          <p>Make yourself at home. Let’s get your workspace ready for its first gathering.</p>
          <div className="onboarding-progress">
            <span>Workspace setup</span>
            <span>{complete} of 4 complete</span>
          </div>
          <div className="progress-track">
            <i style={{ width: `${complete * 25}%` }} />
          </div>
          <Link href={`${base}/events`}>
            <CheckItem done={d.stats.totalEvents > 0}>Create your first event</CheckItem>
          </Link>
          <Link href={`${base}/events`}>
            <CheckItem done={d.upcoming.some((e: EventRecord) => e.status === 'REGISTRATION_OPEN')}>
              Open your doors to registrations
            </CheckItem>
          </Link>
          <Link href={`${base}/registrations`}>
            <CheckItem done={d.stats.registrations > 0}>Welcome your first attendee</CheckItem>
          </Link>
          <Link href={`${base}/team`}>
            <CheckItem done={d.stats.teamMembers > 1}>Bring your team along</CheckItem>
          </Link>
        </section>
      </div>
      <div className="dashboard-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>On the horizon</h2>
              <p>Your upcoming events, at a glance</p>
            </div>
            <Link className="text-link" style={{ fontSize: 10 }} href={`${base}/events`}>
              View all events
              <ChevronDown size={12} style={{ transform: 'rotate(-90deg)' }} />
            </Link>
          </div>
          {d.upcoming.length ? (
            <div className="table-wrap" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Registrations</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {d.upcoming.map((e: EventRecord) => (
                    <tr key={e.id}>
                      <td>
                        <Link className="event-cell" href={`${base}/events/${e.id}`}>
                          <EventArt event={e} small />
                          <span>
                            <strong>{e.title}</strong>
                            <small>
                              {date(e.startAt)} · {e.venue?.city}
                            </small>
                          </span>
                        </Link>
                      </td>
                      <td>
                        <div className="capacity-cell">
                          <span>
                            {e._count?.registrations || 0}{' '}
                            <span style={{ color: 'var(--text-secondary)' }}>/ {e.capacity}</span>
                          </span>
                          <div className="progress-track">
                            <i
                              style={{
                                width: `${((e._count?.registrations || 0) / e.capacity) * 100}%`,
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td>
                        <Badge status={e.status}>
                          {e.status === 'REGISTRATION_OPEN' ? 'Registration open' : undefined}
                        </Badge>
                      </td>
                      <td>
                        <Link
                          aria-label={`Manage ${e.title}`}
                          href={`${base}/events/${e.id}`}
                          className="icon-button"
                        >
                          <MoreHorizontal size={15} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title="The calendar is yours"
              description="Start with an idea. We’ll help you turn it into an experience."
              action={
                <Link className="button primary" href={`${base}/events/create`}>
                  Create an event
                </Link>
              }
            />
          )}
        </section>
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>The latest in your workspace</h2>
              <p>A little pulse on what’s happening</p>
            </div>
            <Activity size={15} color="#a7afa4" />
          </div>
          {d.activity.length ? (
            <div className="activity-list">
              {d.activity.slice(0, 4).map((a: any) => (
                <div className="activity-item" key={a.id}>
                  <span className="activity-icon">
                    <CheckCircle2 size={13} />
                  </span>
                  <div>
                    <strong>{a.action.replaceAll('.', ' ').replaceAll('_', ' ')}</strong>
                    <p>
                      {a.entity} · {a.entityId.slice(-7)}
                    </p>
                  </div>
                  <time>{date(a.createdAt)}</time>
                </div>
              ))}
            </div>
          ) : (
            <Empty
              title="A fresh beginning"
              description="Event updates, registrations, and team activity will find a home here."
              icon={<Activity size={23} />}
            />
          )}
        </section>
      </div>
      {org.permissions.includes('registration.view') && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>New faces, new connections</h2>
              <p>The latest people joining your experiences</p>
            </div>
            <Link className="text-link" style={{ fontSize: 10 }} href={`${base}/registrations`}>
              All registrations
            </Link>
          </div>
          {d.latestRegistrations.length ? (
            <div className="table-wrap" tabIndex={0}>
              <table>
                <thead>
                  <tr>
                    <th>Attendee</th>
                    <th>Event</th>
                    <th>Booking</th>
                    <th>Status</th>
                    <th>Registered</th>
                  </tr>
                </thead>
                <tbody>
                  {d.latestRegistrations.map((r: any) => (
                    <tr key={r.id}>
                      <td>
                        <strong>{r.attendee.name}</strong>
                        <small>{r.attendee.email}</small>
                      </td>
                      <td>{r.event.title}</td>
                      <td>{r.booking.reference}</td>
                      <td>
                        <Badge status={r.status} />
                      </td>
                      <td>{date(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div
              style={{
                padding: '25px',
                display: 'flex',
                alignItems: 'center',
                gap: 15,
                borderTop: '1px solid var(--line)',
              }}
            >
              <span className="empty-icon" style={{ margin: 0, width: 38, height: 38 }}>
                <Users size={17} />
              </span>
              <div>
                <h3 style={{ fontSize: 11 }}>Good company is on its way.</h3>
                <p style={{ fontSize: 10, marginTop: 3 }}>
                  Share your event page to welcome your first registrations.
                </p>
              </div>
            </div>
          )}
        </section>
      )}
    </>
  );
}
