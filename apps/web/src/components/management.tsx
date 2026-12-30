'use client';
import { BillingProfile } from './production-tools';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Users,
  Mail,
  ShieldCheck,
  MoreHorizontal,
  Trash2,
  Check,
  Sparkles,
  CreditCard,
  Download,
  Settings,
  CalendarDays,
  Wallet,
} from 'lucide-react';
import { api, post, patch, money, date, launchCheckout } from '@/lib/api';
import { useWorkspace } from './shell';
import { useToast } from './providers';
import { PageHeading, Loading, ErrorState, Empty, Badge, Modal, Field, Submit } from './ui';
export function Team() {
  const org = useWorkspace(),
    toast = useToast(),
    [invite, setInvite] = useState(false),
    [busy, setBusy] = useState(false),
    [remove, setRemove] = useState<any>(null);
  const q = useQuery({
    queryKey: ['team', org.slug],
    queryFn: () => api(`/workspaces/${org.slug}/team`),
  });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const d = q.data;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      await post(`/workspaces/${org.slug}/team/invitations`, {
        email: f.get('email'),
        roleId: f.get('roleId'),
      });
      toast('A place on the team is waiting. Invitation queued.');
      setInvite(false);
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
        title="Team members"
        description="Invite teammates and manage their roles."
        action={
          org.permissions.includes('team.invite') && (
            <button className="button primary" onClick={() => setInvite(true)}>
              <Plus size={15} />
              Invite a teammate
            </button>
          )
        }
      />
      <div className="panel">
        <div className="panel-header">
          <h2>
            Your team{' '}
            <span
              style={{
                color: 'var(--text-secondary)',
                fontSize: 13,
                fontWeight: 400,
                marginLeft: 8,
              }}
            >
              {d.members.length} {d.members.length === 1 ? 'member' : 'members'}
            </span>
          </h2>
          <Users size={17} color="#98a58e" />
        </div>
        <div className="table-wrap" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>Name & email</th>
                <th>Role</th>
                <th>Joined</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {d.members.map((m: any) => (
                <tr key={m.id}>
                  <td>
                    <div className="event-cell">
                      <span className="avatar">
                        {m.user.name
                          .split(' ')
                          .map((n: string) => n[0])
                          .slice(0, 2)
                          .join('')}
                      </span>
                      <span>
                        <strong>{m.user.name}</strong>
                        <small>{m.user.email}</small>
                      </span>
                    </div>
                  </td>
                  <td>
                    {m.role.name !== 'Owner' && org.permissions.includes('team.manage') ? (
                      <select
                        style={{ fontSize: 11, padding: '6px 30px 6px 9px', minWidth: 170 }}
                        aria-label={`Role for ${m.user.name}`}
                        value={m.roleId}
                        onChange={(e) =>
                          patch(`/workspaces/${org.slug}/team/${m.id}`, { roleId: e.target.value })
                            .then(() => {
                              q.refetch();
                              toast('Team role updated.');
                            })
                            .catch((e) => toast(e.message, true))
                        }
                      >
                        {d.roles
                          .filter((r: any) => r.name !== 'Owner')
                          .map((r: any) => (
                            <option value={r.id} key={r.id}>
                              {r.name}
                            </option>
                          ))}
                      </select>
                    ) : (
                      <Badge>{m.role.name}</Badge>
                    )}
                  </td>
                  <td>{date(m.createdAt)}</td>
                  <td>
                    <Badge status="ACTIVE" />
                  </td>
                  <td>
                    {m.role.name !== 'Owner' && org.permissions.includes('team.manage') && (
                      <button
                        className="icon-button"
                        aria-label={`Remove ${m.user.name}`}
                        onClick={() => setRemove(m)}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="panel" style={{ marginTop: 25 }}>
        <div className="panel-header">
          <div>
            <h2>A few seats waiting to be filled</h2>
            <p>Pending team invitations</p>
          </div>
          <Mail size={16} color="#9da991" />
        </div>
        {d.invitations.length ? (
          <div className="table-wrap" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Invited as</th>
                  <th>Expires</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {d.invitations.map((i: any) => (
                  <tr key={i.id}>
                    <td>
                      <strong>{i.email}</strong>
                    </td>
                    <td>{i.role.name}</td>
                    <td>{date(i.expiresAt)}</td>
                    <td>
                      <Badge status={new Date(i.expiresAt) > new Date() ? 'PENDING' : 'EXPIRED'} />
                    </td>
                    <td>
                      {org.permissions.includes('team.manage') && (
                        <button
                          className="button secondary small"
                          onClick={() =>
                            api(`/workspaces/${org.slug}/team/invitations/${i.id}`, {
                              method: 'DELETE',
                            })
                              .then(() => {
                                q.refetch();
                                toast('Invitation revoked.');
                              })
                              .catch((e) => toast(e.message, true))
                          }
                        >
                          Revoke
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
            title="Everyone’s here."
            description="New team invitations will appear here until they’re accepted."
          />
        )}
      </div>
      {invite && (
        <Modal
          title="A little more teamwork."
          description="Invite someone to help bring your events to life."
          onClose={() => setInvite(false)}
        >
          <form onSubmit={submit}>
            <Field label="Email address">
              <input name="email" type="email" placeholder="teammate@company.com" required />
            </Field>
            <Field label="Their role">
              <select name="roleId" required>
                {d.roles
                  .filter((r: any) => r.name !== 'Owner')
                  .map((r: any) => (
                    <option value={r.id} key={r.id}>
                      {r.name}
                    </option>
                  ))}
              </select>
            </Field>
            <p className="page-note">Their role sets what they can see and do in this workspace.</p>
            <div className="form-actions">
              <Submit pending={busy}>Send invitation</Submit>
            </div>
          </form>
        </Modal>
      )}
      {remove && (
        <Modal
          title="Remove this teammate?"
          description={`${remove.user.name} will lose access to this workspace.`}
          onClose={() => setRemove(null)}
        >
          <div className="form-actions">
            <button className="button secondary" onClick={() => setRemove(null)}>
              Keep them
            </button>
            <button
              className="button danger"
              onClick={() =>
                api(`/workspaces/${org.slug}/team/${remove.id}`, { method: 'DELETE' })
                  .then(() => {
                    setRemove(null);
                    q.refetch();
                    toast('Team access removed.');
                  })
                  .catch((e) => toast(e.message, true))
              }
            >
              Remove access
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
export function Roles() {
  const org = useWorkspace(),
    toast = useToast();
  const [modal, setModal] = useState<any>(null),
    [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ['roles', org.slug],
    queryFn: () => api(`/workspaces/${org.slug}/roles`),
  });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} />;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    try {
      const body = { name: f.get('name'), permissions: f.getAll('permission') };
      if (modal.id) await patch(`/workspaces/${org.slug}/roles/${modal.id}`, body);
      else await post(`/workspaces/${org.slug}/roles`, body);
      toast('Role permissions saved.');
      setModal(null);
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
        title="Roles and permissions"
        description="Clear permissions for every person in your workspace."
        action={
          <button className="button primary" onClick={() => setModal({ permissions: [] })}>
            <Plus size={15} />
            Create custom role
          </button>
        }
      />
      <div className="settings-grid">
        {q.data.roles.map((r: any) => (
          <section className="panel" key={r.id}>
            <div className="panel-header">
              <h2>{r.name}</h2>
              {r.isSystem ? (
                <Badge>Built-in</Badge>
              ) : (
                <button className="button secondary small" onClick={() => setModal(r)}>
                  Edit role
                </button>
              )}
            </div>
            <div className="panel-content">
              <p style={{ fontSize: 11, marginBottom: 15 }}>
                {r._count.memberships} members · {r.permissions.length} permissions
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {r.permissions.map((p: any) => (
                  <span className="badge neutral" key={p.permissionKey}>
                    {p.permissionKey}
                  </span>
                ))}
              </div>
            </div>
          </section>
        ))}
      </div>
      {modal && (
        <Modal
          title={modal.id ? 'Refine this role.' : 'A role of their own.'}
          description="Choose exactly what this role can see and do."
          wide
          onClose={() => setModal(null)}
        >
          <form onSubmit={submit}>
            <Field label="Role name">
              <input name="name" defaultValue={modal.name} required minLength={2} />
            </Field>
            <div className="permissions-grid">
              {q.data.permissions.map((p: string) => (
                <label key={p}>
                  <input
                    type="checkbox"
                    name="permission"
                    value={p}
                    defaultChecked={modal.permissions.some((x: any) => x.permissionKey === p)}
                  />
                  {p}
                </label>
              ))}
            </div>
            <div className="form-actions">
              <Submit pending={busy}>Save role</Submit>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Subscription() {
  const org = useWorkspace(),
    toast = useToast();
  const [busy, setBusy] = useState(false),
    [cancel, setCancel] = useState(false),
    [yearly, setYearly] = useState(false);
  const q = useQuery({
    queryKey: ['subscription', org.slug],
    queryFn: () => api(`/workspaces/${org.slug}/subscription`),
  });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  const d = q.data,
    s = d.subscription;
  async function select(planId: string) {
    setBusy(true);
    try {
      await patch(`/workspaces/${org.slug}/subscription`, {
        planId,
        interval: yearly ? 'YEARLY' : 'MONTHLY',
      });
      await q.refetch();
      toast('Plan selected. It takes effect after verified payment.');
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        title="Subscription"
        description="Manage your plan, renewal and billing history."
      />
      <section className="form-section">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 20,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <span className="eyebrow">YOUR CURRENT PLAN</span>
            <h2 style={{ fontSize: 25, display: 'flex', gap: 12, alignItems: 'center' }}>
              {s.plan.name}
              <Badge status={s.status} />
            </h2>
            <p style={{ fontSize: 12, marginTop: 10 }}>
              {s.status === 'TRIALING' ? 'Your trial ends' : 'Current period ends'}{' '}
              {date(s.status === 'TRIALING' ? s.trialEndsAt : s.currentPeriodEnd, {
                year: 'numeric',
              })}
              .{s.cancelAtPeriodEnd ? ' Cancellation is scheduled.' : ''}
            </p>
            {s.pendingPlanId && (
              <p style={{ fontSize: 12, marginTop: 7 }}>
                Selected next plan: {d.plans.find((p: any) => p.id === s.pendingPlanId)?.name} ·{' '}
                {(s.pendingInterval || s.interval).toLowerCase()}
              </p>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              className="button secondary"
              onClick={() => setCancel(true)}
              disabled={s.cancelAtPeriodEnd}
            >
              Cancel renewal
            </button>
            <button
              className="button primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await launchCheckout(await post(`/workspaces/${org.slug}/subscription/renew`));
                } catch (e) {
                  toast((e as Error).message, true);
                } finally {
                  setBusy(false);
                }
              }}
            >
              <CreditCard size={15} />
              Renew securely
            </button>
          </div>
        </div>
      </section>
      <div className="notice">
        <ShieldCheck size={16} />
        Billing mode: manual renewal through Cashfree. Recurring collection requires merchant
        eligibility and a separate mandate.{' '}
        {d.gatewayConfigured
          ? 'Sandbox/live mode follows server configuration.'
          : 'Payment credentials have not been configured yet.'}
      </div>
      <div className="section-heading">
        <div>
          <h2 style={{ fontSize: 23 }}>Room for every next step.</h2>
        </div>
        <div className="chart-tabs">
          <button className={!yearly ? 'active' : ''} onClick={() => setYearly(false)}>
            Monthly
          </button>
          <button className={yearly ? 'active' : ''} onClick={() => setYearly(true)}>
            Yearly
          </button>
        </div>
      </div>
      <div className="plan-grid">
        {d.plans.map((p: any) => (
          <section className={`plan-card ${p.id === s.planId ? 'recommended' : ''}`} key={p.id}>
            {p.id === s.planId && <span className="plan-banner">Current plan</span>}
            <h2>{p.name}</h2>
            <div className="plan-price">
              {money(yearly ? p.yearlyPrice : p.monthlyPrice)}
              <small> / {yearly ? 'year' : 'month'}</small>
            </div>
            <p>
              {p.entitlements.events} events · {p.entitlements.teamMembers} team members
            </p>
            <button className="button secondary" disabled={busy} onClick={() => select(p.id)}>
              {p.id === s.pendingPlanId ? 'Selected for renewal' : 'Select for renewal'}
            </button>
            <ul>
              {[
                ['Registrations', p.entitlements.registrations.toLocaleString()],
                ['Invitations', p.entitlements.invitations.toLocaleString()],
                ['Analytics', p.entitlements.analytics ? 'Included' : 'Not included'],
                ['Custom roles', p.entitlements.customRoles ? 'Included' : 'Not included'],
              ].map(([label, value]) => (
                <li key={label}>
                  <Check size={14} />
                  {value} {label.toLowerCase()}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <button
        className="button secondary"
        style={{ marginTop: 22 }}
        onClick={() =>
          post(`/workspaces/${org.slug}/subscription/reconcile`)
            .then(() => {
              q.refetch();
              toast('Subscription payment status checked.');
            })
            .catch((e) => toast(e.message, true))
        }
      >
        Check pending subscription payments
      </button>
      <section className="panel" style={{ marginTop: 27 }}>
        <div className="panel-header">
          <h2>Subscription billing history</h2>
        </div>
        {s.invoices.length ? (
          <div className="table-wrap" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Amount</th>
                  <th>Interval</th>
                  <th>Status</th>
                  <th>Issued</th>
                </tr>
              </thead>
              <tbody>
                {s.invoices.map((i: any) => (
                  <tr key={i.id}>
                    <td>
                      {i.gatewayOrderId}
                      {i.status === 'SUCCESS' && (
                        <a
                          className="text-link"
                          style={{ display: 'block' }}
                          href={`/api/v1/workspaces/${org.slug}/subscription/invoices/${i.id}/pdf`}
                        >
                          Download invoice
                        </a>
                      )}
                    </td>
                    <td>
                      <strong>{money(i.amount)}</strong>
                    </td>
                    <td>{i.interval.toLowerCase()}</td>
                    <td>
                      <Badge status={i.status} />
                    </td>
                    <td>{date(i.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="Your first chapter is on us."
            description="Subscription invoices will appear here when you renew. Attendee ticket payments live in Finance."
            icon={<CreditCard size={24} />}
          />
        )}
      </section>
      {cancel && (
        <Modal
          title="Room to change your mind."
          description="Your workspace remains available through the current trial or paid period. Automatic renewal is already disabled in manual billing mode."
          onClose={() => setCancel(false)}
        >
          <div className="form-actions">
            <button className="button secondary" onClick={() => setCancel(false)}>
              Keep my plan
            </button>
            <button
              className="button danger"
              onClick={() =>
                post(`/workspaces/${org.slug}/subscription/cancel`)
                  .then(() => {
                    setCancel(false);
                    q.refetch();
                    toast('Cancellation is scheduled for the end of your current period.');
                  })
                  .catch((e) => toast(e.message, true))
              }
            >
              Schedule cancellation
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
export function OrganizationSettings() {
  const org = useWorkspace(),
    toast = useToast(),
    client = useQueryClient(),
    [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ['settings', org.slug],
    queryFn: () => api(`/workspaces/${org.slug}/settings`),
  });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} />;
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    const body = Object.fromEntries(f.entries());
    try {
      await patch(`/workspaces/${org.slug}/settings`, body);
      await client.invalidateQueries({ queryKey: ['workspace', org.slug] });
      toast('Your workspace details are up to date.');
      q.refetch();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  const d = q.data;
  return (
    <div className="form-page">
      <PageHeading
        title="Organization settings"
        description="Edit public details, contact information and invoicing."
      />
      <form onSubmit={submit}>
        <section className="form-section">
          <h2>Your organization</h2>
          <p>These details help attendees identify and contact your team.</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 15, marginBottom: 24 }}>
            {d.logo && (
              <img
                src={d.logo}
                alt="Organization logo"
                style={{ width: 50, height: 50, objectFit: 'cover', borderRadius: 7 }}
              />
            )}
            <label className="button secondary small" style={{ cursor: 'pointer' }}>
              Upload organization logo
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  try {
                    await api(`/workspaces/${org.slug}/files`, {
                      method: 'POST',
                      headers: { 'content-type': file.type, 'x-file-name': file.name },
                      body: file,
                    });
                    await q.refetch();
                    await client.invalidateQueries({ queryKey: ['workspace', org.slug] });
                    toast('Organization logo updated.');
                  } catch (e) {
                    toast((e as Error).message, true);
                  }
                }}
              />
            </label>
          </div>
          <Field label="Organization name">
            <input name="name" defaultValue={d.name} required minLength={2} />
          </Field>
          <Field
            label="Workspace address"
            hint="Workspace slugs are permanent to preserve event and invitation links."
          >
            <input value={`/org/${d.slug}`} disabled />
          </Field>
          <Field label="Description">
            <textarea name="description" defaultValue={d.description} maxLength={2000} rows={4} />
          </Field>
          <Field label="Industry">
            <input name="industry" defaultValue={d.industry} />
          </Field>
          <div className="form-grid">
            <Field label="Contact email">
              <input type="email" name="contactEmail" defaultValue={d.contactEmail} required />
            </Field>
            <Field label="Contact phone">
              <input name="phone" defaultValue={d.phone || ''} />
            </Field>
          </div>
          <Field label="Website">
            <input name="website" type="url" defaultValue={d.website || ''} />
          </Field>
          <Field label="Address">
            <input name="address" defaultValue={d.address || ''} />
          </Field>
          <div className="form-grid">
            <Field label="Country code">
              <input name="country" minLength={2} maxLength={2} defaultValue={d.country} required />
            </Field>
            <Field label="Workspace timezone">
              <select name="timezone" defaultValue={d.timezone}>
                {Array.from(
                  new Set([
                    d.timezone,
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
          </div>
        </section>
        <div className="form-actions">
          <Submit pending={busy} />
        </div>
      </form>
      <BillingProfile path={`/workspaces/${org.slug}/billing-profile`} />
    </div>
  );
}
