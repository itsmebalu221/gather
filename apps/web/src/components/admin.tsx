'use client';
import { CampaignManager } from './consumer/campaign-manager';
import { BillingProfile } from './production-tools';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  Users,
  CreditCard,
  Wallet,
  ShieldCheck,
  Settings,
  Edit3,
  Check,
  Activity,
} from 'lucide-react';
import { api, patch, money, date } from '@/lib/api';
import { useToast } from './providers';
import { PageHeading, Loading, ErrorState, Badge, Empty, Modal, Field, Submit } from './ui';
import { Stat } from './dashboard';
export function AdminOverview() {
  const q = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => api('/admin/dashboard') });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} />;
  const d = q.data;
  return (
    <>
      <PageHeading
        eyebrow="GATHER PLATFORM"
        title="Platform overview"
        description="Organization health, platform activity, and subscription revenue."
      />
      <div className="stats-grid">
        <Stat
          label="Organizations"
          value={d.stats.organizations}
          foot={`${d.stats.activeOrganizations} active workspaces`}
          icon={Building2}
        />
        <Stat
          label="Trial organizations"
          value={d.stats.trialOrganizations}
          foot="Within their seven-day trial"
          icon={CreditCard}
        />
        <Stat
          label="Platform users"
          value={d.stats.users}
          foot="Independent identities across workspaces"
          icon={Users}
        />
        <Stat
          label="Subscription revenue"
          value={money(d.stats.revenue)}
          foot="Successful platform subscription invoices"
          icon={Wallet}
        />
      </div>
      <div className="notice">
        <ShieldCheck size={16} />
        Platform administration is independent of organization membership. Sensitive changes are
        audited.
      </div>
      <div className="panel">
        <div className="panel-header">
          <h2>Recently created workspaces</h2>
          <Link className="text-link" href="/admin/organizations">
            All organizations
          </Link>
        </div>
        <div className="table-wrap" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>Organization</th>
                <th>Plan</th>
                <th>Subscription</th>
                <th>Members</th>
                <th>Events</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {d.recent.map((o: any) => (
                <tr key={o.id}>
                  <td>
                    <strong>{o.name}</strong>
                    <small>/org/{o.slug}</small>
                  </td>
                  <td>{o.subscription?.plan.name || '—'}</td>
                  <td>
                    <Badge status={o.subscription?.status || 'EXPIRED'} />
                  </td>
                  <td>{o._count.memberships}</td>
                  <td>{o._count.events}</td>
                  <td>{date(o.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
export function AdminSection({ section }: { section: string }) {
  const toast = useToast(),
    [modal, setModal] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [page, setPage] = useState(1);
  const q = useQuery<any>({
    queryKey: ['admin', section, page],
    queryFn: () => api(`/admin/${section}?page=${page}`),
  });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const titles: Record<string, [string, string]> = {
    organizations: ['Organizations', 'Manage organization access and monitor workspace health.'],
    users: ['User accounts', 'Manage account status independently of organization roles.'],
    subscriptions: ['Subscriptions', 'Trial periods, paid subscriptions, and renewal dates.'],
    plans: ['Plans and pricing', 'Configure plan prices and centrally enforced entitlements.'],
    revenue: [
      'Platform revenue',
      'Subscription invoices only. Attendee ticket payments remain a separate ledger.',
    ],
    transactions: ['Transactions', 'Monitor event payment references and their verified status.'],
    'audit-logs': ['Audit log', 'Sensitive actions across the platform, recorded with context.'],
    settings: ['Platform settings', 'Manage platform defaults, invoicing and discovery campaigns.'],
  };
  const [title, description] = titles[section] || ['Platform', ''];
  const data = q.data;
  const rows = section === 'revenue' ? data.invoices : data;
  async function status(kind: string, id: string, value: string) {
    setBusy(true);
    try {
      await patch(`/admin/${kind}/${id}`, { status: value });
      toast('Account status updated and audited.');
      setModal(null);
      q.refetch();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  async function savePlan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const entitlements = { ...modal.entitlements };
      for (const key of ['events', 'teamMembers', 'registrations', 'invitations'])
        entitlements[key] = Number(f.get(key));
      for (const key of ['analytics', 'exports', 'customRoles', 'branding', 'ticketing'])
        entitlements[key] = f.get(key) === 'on';
      await patch(`/admin/plans/${modal.id}`, {
        monthlyPrice: f.get('monthlyPrice'),
        yearlyPrice: f.get('yearlyPrice'),
        active: f.get('active') === 'on',
        entitlements,
      });
      setModal(null);
      q.refetch();
      toast('Plan configuration saved.');
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading title={title} description={description} />
      {section === 'revenue' && (
        <div className="stats-grid">
          <Stat
            label="Subscription revenue"
            value={money(data.total)}
            foot={data.scope}
            icon={Wallet}
          />
        </div>
      )}
      {section === 'settings' ? (
        <form
          className="form-section"
          style={{ maxWidth: 660 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setBusy(true);
            try {
              await patch('/admin/settings', {
                supportEmail: f.get('supportEmail'),
                maintenanceMode: f.get('maintenanceMode') === 'on',
              });
              toast('System settings saved and audited.');
              q.refetch();
            } catch (e) {
              toast((e as Error).message, true);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2>System settings</h2>
          <p>Changes apply to the entire platform.</p>
          <Field label="Support email">
            <input
              name="supportEmail"
              type="email"
              required
              defaultValue={
                data.find((s: any) => s.key === 'supportEmail')?.value || 'support@example.com'
              }
            />
          </Field>
          <label className="checkbox-field">
            <input
              name="maintenanceMode"
              type="checkbox"
              defaultChecked={data.find((s: any) => s.key === 'maintenanceMode')?.value === true}
            />
            Pause new public registrations for maintenance
          </label>
          <div className="form-actions">
            <Submit pending={busy} />
          </div>
        </form>
      ) : section === 'plans' ? (
        <div className="plan-grid">
          {rows.map((p: any) => (
            <section className="plan-card" key={p.id}>
              <h2>{p.name}</h2>
              <div className="plan-price">
                {money(p.monthlyPrice)}
                <small> / mo</small>
              </div>
              <p>{money(p.yearlyPrice)} per year</p>
              <Badge status={p.active ? 'ACTIVE' : 'SUSPENDED'} />
              <ul>
                {Object.entries(p.entitlements).map(([key, value]) => (
                  <li key={key}>
                    {key}:{' '}
                    <strong>
                      {typeof value === 'boolean'
                        ? value
                          ? 'Included'
                          : 'Excluded'
                        : String(value)}
                    </strong>
                  </li>
                ))}
              </ul>
              <button className="button secondary" onClick={() => setModal(p)}>
                <Edit3 size={14} />
                Edit configuration
              </button>
            </section>
          ))}
        </div>
      ) : rows?.length ? (
        <div className="panel">
          <div className="table-wrap" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {section === 'organizations' ? (
                    <>
                      <th>Organization</th>
                      <th>Plan</th>
                      <th>Status</th>
                      <th>Events</th>
                      <th>Members</th>
                      <th />
                    </>
                  ) : section === 'users' ? (
                    <>
                      <th>User</th>
                      <th>Workspaces</th>
                      <th>Verified</th>
                      <th>Status</th>
                      <th />
                    </>
                  ) : section === 'subscriptions' ? (
                    <>
                      <th>Organization</th>
                      <th>Plan</th>
                      <th>Status</th>
                      <th>Billing</th>
                      <th>Period ends</th>
                    </>
                  ) : section === 'audit-logs' ? (
                    <>
                      <th>Action</th>
                      <th>Entity</th>
                      <th>Organization</th>
                      <th>Actor</th>
                      <th>When</th>
                    </>
                  ) : section === 'revenue' ? (
                    <>
                      <th>Invoice</th>
                      <th>Organization</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Issued</th>
                    </>
                  ) : (
                    <>
                      <th>Transaction</th>
                      <th>Booking</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>Date</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((r: any) => (
                  <tr key={r.id}>
                    {section === 'organizations' ? (
                      <>
                        <td>
                          <strong>{r.name}</strong>
                          <small>/org/{r.slug}</small>
                        </td>
                        <td>{r.subscription?.plan?.name || '—'}</td>
                        <td>
                          <Badge status={r.status} />
                        </td>
                        <td>{r._count.events}</td>
                        <td>{r._count.memberships}</td>
                        <td>
                          <button
                            className="button secondary small"
                            onClick={() =>
                              setModal({
                                kind: 'organizations',
                                id: r.id,
                                name: r.name,
                                status: r.status,
                              })
                            }
                          >
                            {r.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                          </button>
                        </td>
                      </>
                    ) : section === 'users' ? (
                      <>
                        <td>
                          <strong>{r.name}</strong>
                          <small>
                            {r.email}
                            {r.isSuperAdmin ? ' · Super Admin' : ''}
                          </small>
                        </td>
                        <td>{r._count.memberships}</td>
                        <td>{r.emailVerifiedAt ? 'Verified' : 'Pending'}</td>
                        <td>
                          <Badge status={r.status} />
                        </td>
                        <td>
                          {!r.isSuperAdmin && (
                            <button
                              className="button secondary small"
                              onClick={() =>
                                setModal({
                                  kind: 'users',
                                  id: r.id,
                                  name: r.name,
                                  status: r.status,
                                })
                              }
                            >
                              {r.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                            </button>
                          )}
                        </td>
                      </>
                    ) : section === 'subscriptions' ? (
                      <>
                        <td>
                          <strong>{r.organization.name}</strong>
                        </td>
                        <td>{r.plan.name}</td>
                        <td>
                          <Badge status={r.status} />
                        </td>
                        <td>{r.interval.toLowerCase()}</td>
                        <td>{date(r.currentPeriodEnd, { year: 'numeric' })}</td>
                      </>
                    ) : section === 'audit-logs' ? (
                      <>
                        <td>
                          <strong>{r.action}</strong>
                        </td>
                        <td>
                          {r.entity}
                          <small>{r.entityId}</small>
                        </td>
                        <td>{r.organization?.name || 'Platform'}</td>
                        <td>{r.actorId || 'System'}</td>
                        <td>
                          {date(r.createdAt, {
                            year: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </td>
                      </>
                    ) : section === 'revenue' ? (
                      <>
                        <td>{r.gatewayOrderId}</td>
                        <td>{r.subscription.organization.name}</td>
                        <td>
                          <strong>{money(r.amount)}</strong>
                        </td>
                        <td>
                          <Badge status={r.status} />
                        </td>
                        <td>{date(r.createdAt)}</td>
                      </>
                    ) : (
                      <>
                        <td>
                          <strong>{r.gatewayOrderId}</strong>
                          <small>{r.id}</small>
                        </td>
                        <td>
                          {r.booking.reference}
                          <small>{r.booking.event.title}</small>
                        </td>
                        <td>
                          <strong>{money(r.amount, r.currency)}</strong>
                        </td>
                        <td>
                          <Badge status={r.status} />
                        </td>
                        <td>{date(r.createdAt)}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {['organizations', 'users', 'audit-logs'].includes(section) && (
            <div className="data-footer">
              <span>Page {page}</span>
              <span>
                <button disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
                  Previous
                </button>
                <button disabled={rows.length < 25} onClick={() => setPage((p) => p + 1)}>
                  Next
                </button>
              </span>
            </div>
          )}
        </div>
      ) : (
        <Empty
          title="A clear view, from the start."
          description="Verified platform records will appear here as activity grows."
          icon={<Activity size={25} />}
        />
      )}{' '}
      {section === 'settings' && (
        <>
          <BillingProfile path="/admin/billing-profile" />
          <CampaignManager />
        </>
      )}
      {modal && (
        <Modal
          title={
            section === 'plans'
              ? `Configure ${modal.name}`
              : `${modal.status === 'ACTIVE' ? 'Suspend' : 'Activate'} ${modal.name}?`
          }
          description={
            section === 'plans'
              ? 'Prices and entitlements are applied centrally by the API.'
              : 'This changes access immediately. The action is recorded in the audit log.'
          }
          wide={section === 'plans'}
          onClose={() => setModal(null)}
        >
          {section === 'plans' ? (
            <form onSubmit={savePlan}>
              <div className="form-grid">
                <Field label="Monthly price (INR)">
                  <input name="monthlyPrice" defaultValue={modal.monthlyPrice} required />
                </Field>
                <Field label="Yearly price (INR)">
                  <input name="yearlyPrice" defaultValue={modal.yearlyPrice} required />
                </Field>
                {['events', 'teamMembers', 'registrations', 'invitations'].map((key) => (
                  <Field key={key} label={key}>
                    <input
                      name={key}
                      type="number"
                      min={key === 'invitations' ? 0 : 1}
                      defaultValue={modal.entitlements[key]}
                      required
                    />
                  </Field>
                ))}
              </div>
              {['analytics', 'exports', 'customRoles', 'branding', 'ticketing'].map((key) => (
                <label className="checkbox-field" key={key}>
                  <input name={key} type="checkbox" defaultChecked={modal.entitlements[key]} />
                  {key}
                </label>
              ))}
              <label className="checkbox-field">
                <input name="active" type="checkbox" defaultChecked={modal.active} />
                Available for new organizations
              </label>
              <div className="form-actions">
                <Submit pending={busy}>Save configuration</Submit>
              </div>
            </form>
          ) : (
            <div className="form-actions">
              <button className="button secondary" onClick={() => setModal(null)}>
                Go back
              </button>
              <button
                className="button danger"
                disabled={busy}
                onClick={() =>
                  status(modal.kind, modal.id, modal.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE')
                }
              >
                Confirm change
              </button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
