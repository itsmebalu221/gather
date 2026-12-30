'use client';
import { useState, createContext, useContext, useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { PublicShell } from './consumer/shell';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Heart,
  CalendarDays,
  Users,
  Ticket,
  Mail,
  Wallet,
  ChartNoAxesCombined,
  Settings,
  UserRoundCog,
  ShieldCheck,
  CreditCard,
  ChevronDown,
  ChevronRight,
  Bell,
  Search,
  HelpCircle,
  Menu,
  X,
  LogOut,
  Plus,
  Globe,
  Building2,
  Activity,
  Layers,
  Sparkles,
} from 'lucide-react';
import { api, post, setCsrf } from '@/lib/api';
import { useSession, useToast } from './providers';
import { Logo, Loading, ErrorState, Modal, SearchInput } from './ui';
type Workspace = {
  id: string;
  name: string;
  slug: string;
  description: string;
  isDemo: boolean;
  timezone: string;
  role: string;
  permissions: string[];
};
const WorkspaceContext = createContext<Workspace | null>(null);
export const useWorkspace = () => useContext(WorkspaceContext)!;
const workspaceNav = [
  ['Overview', '', LayoutDashboard, 'event.view'],
  ['Events', 'events', CalendarDays, 'event.view'],
  ['Registrations', 'registrations', Users, 'registration.view'],
  ['Attendees', 'attendees', Users, 'attendee.view'],
  ['Tickets & check-in', 'tickets', Ticket, 'ticket.checkin'],
  ['Invitations', 'invitations', Mail, 'invitation.view'],
  ['Finance', 'finance', Wallet, 'finance.view'],
  ['Analytics', 'analytics', ChartNoAxesCombined, 'analytics.view'],
] as const;
const organizationNav = [
  ['Team members', 'team', UserRoundCog, 'team.view'],
  ['Roles & permissions', 'roles', ShieldCheck, 'roles.manage'],
  ['Subscription', 'subscription', CreditCard, 'subscription.manage'],
  ['Settings', 'settings', Settings, 'settings.manage'],
] as const;
const attendeeNav = [
  ['Overview', '', LayoutDashboard],
  ['My bookings', 'bookings', CalendarDays],
  ['My tickets', 'tickets', Ticket],
  ['Payments', 'payments', Wallet],
  ['Profile', 'profile', Users],
  ['Settings', 'settings', Settings],
] as const;
const adminNav = [
  ['Overview', '', LayoutDashboard],
  ['Organizations', 'organizations', Building2],
  ['Users', 'users', Users],
  ['Subscriptions', 'subscriptions', CreditCard],
  ['Plans', 'plans', Layers],
  ['Revenue', 'revenue', ChartNoAxesCombined],
  ['Transactions', 'transactions', Wallet],
  ['Audit logs', 'audit-logs', Activity],
  ['Operations', 'operations', Activity],
  ['Settings', 'settings', Settings],
] as const;
export function AppShell({
  children,
  mode = 'organization',
  slug,
}: {
  children: ReactNode;
  mode?: 'organization' | 'attendee' | 'admin';
  slug?: string;
}) {
  const path = usePathname(),
    router = useRouter(),
    client = useQueryClient(),
    toast = useToast();
  const session = useSession();
  const [open, setOpen] = useState(false),
    [switcher, setSwitcher] = useState(false),
    [profile, setProfile] = useState(false),
    [notifications, setNotifications] = useState(false),
    [search, setSearch] = useState(false),
    [query, setQuery] = useState('');
  const workspace = useQuery<Workspace>({
    queryKey: ['workspace', slug],
    queryFn: () => api(`/workspaces/${slug}`),
    enabled: mode === 'organization' && !!session.data?.user,
  });
  const alerts = useQuery<any[]>({
    queryKey: ['notifications'],
    queryFn: () => api('/me/notifications'),
    enabled: notifications && !!session.data?.user,
  });
  useEffect(() => {
    if (session.data && !session.data.user)
      router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [session.data, router, path]);
  useEffect(() => {
    setOpen(false);
  }, [path]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearch(true);
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  if (session.error) return <ErrorState error={session.error} retry={() => session.refetch()} />;
  if (session.isLoading || !session.data?.user || (mode === 'organization' && workspace.isLoading))
    return <Loading />;
  if (mode === 'organization' && workspace.error)
    return <ErrorState error={workspace.error} retry={() => workspace.refetch()} />;
  if (mode === 'admin' && !session.data.user.isSuperAdmin)
    return <ErrorState error={new Error('Platform administrator access is required.')} />;
  const org = workspace.data,
    user = session.data.user,
    base = mode === 'organization' ? `/org/${slug}` : mode === 'admin' ? '/admin' : '/app';
  const nav =
    mode === 'organization'
      ? workspaceNav.filter((n) => org?.permissions.includes(n[3]))
      : mode === 'admin'
        ? adminNav
        : attendeeNav;
  const orgNav =
    mode === 'organization' ? organizationNav.filter((n) => org?.permissions.includes(n[3])) : [];
  const current =
    [...nav, ...orgNav].find((n) => path === `${base}${n[1] ? `/${n[1]}` : ''}`)?.[0] ||
    (path.includes('/events') ? 'Events' : 'Workspace');
  const initials = user.name
    .split(' ')
    .map((s) => s[0])
    .slice(0, 2)
    .join('');
  async function logout() {
    await post('/auth/logout');
    setCsrf(null);
    client.clear();
    router.push('/login');
  }
  if (mode === 'attendee')
    return (
      <PublicShell calm>
        <main className="consumer-account-layout" id="main-content">
          <aside className="consumer-account-sidebar">
            <div className="account-identity">
              <span aria-hidden="true">{initials}</span>
              <div>
                <strong>{user.name}</strong>
                <small>Personal account</small>
              </div>
            </div>
            <label className="account-select">
              <span className="sr-only">Account section</span>
              <select value={path} onChange={(e) => router.push(e.target.value)}>
                {attendeeNav.map(([label, section]) => (
                  <option key={section} value={section ? '/app/' + section : '/app'}>
                    {label}
                  </option>
                ))}
                <option value="/saved">Saved plans</option>
              </select>
            </label>
            <nav aria-label="Your account">
              {attendeeNav.map(([label, section, Icon]) => (
                <Link
                  href={`/app${section ? `/${section}` : ''}`}
                  key={section}
                  aria-current={path === `/app${section ? `/${section}` : ''}` ? 'page' : undefined}
                >
                  <Icon size={17} />
                  {label}
                </Link>
              ))}
              <Link href="/saved">
                <Heart size={17} />
                Saved plans
              </Link>
            </nav>
          </aside>
          <div className="consumer-account-content">{children}</div>
        </main>
      </PublicShell>
    );
  return (
    <WorkspaceContext.Provider value={org || null}>
      <div className={`workspace-shell ${mode === 'admin' ? 'admin-shell' : ''}`}>
        <aside className={`sidebar ${open ? 'open' : ''}`}>
          <div className="sidebar-brand">
            <Link href="/">
              <Logo />
            </Link>
            <button
              className="mobile-close icon-button"
              aria-label="Close navigation"
              onClick={() => setOpen(false)}
            >
              <X size={20} />
            </button>
          </div>
          <button className="workspace-switcher" onClick={() => setSwitcher(true)}>
            <span className="workspace-symbol">
              {mode === 'organization' ? (
                org?.name[0]
              ) : mode === 'admin' ? (
                <ShieldCheck size={18} />
              ) : (
                <Ticket size={18} />
              )}
            </span>
            <span>
              <strong>
                {org?.name ||
                  (mode === 'admin' ? 'Platform administration' : 'Your personal space')}
              </strong>
              <small>
                {mode === 'organization'
                  ? 'Organization workspace'
                  : mode === 'admin'
                    ? 'Super Admin'
                    : 'Attendee portal'}
              </small>
            </span>
            <ChevronDown size={12} />
          </button>
          <div className="sidebar-scroll">
            <div className="nav-group-label">
              {mode === 'organization'
                ? 'WORKSPACE'
                : mode === 'admin'
                  ? 'PLATFORM'
                  : 'YOUR EXPERIENCES'}
            </div>
            <nav className="nav-group">
              {nav.map(([label, segment, Icon]) => (
                <Link
                  key={segment}
                  className={`nav-item ${(segment ? path.startsWith(`${base}/${segment}`) : path === base) ? 'active' : ''}`}
                  href={`${base}${segment ? `/${segment}` : ''}`}
                >
                  <Icon />
                  {label}
                </Link>
              ))}
            </nav>
            {orgNav.length > 0 && (
              <>
                <div className="nav-group-label">ORGANIZATION</div>
                <nav className="nav-group">
                  {orgNav.map(([label, segment, Icon]) => (
                    <Link
                      key={segment}
                      className={`nav-item ${path === `${base}/${segment}` ? 'active' : ''}`}
                      href={`${base}/${segment}`}
                    >
                      <Icon />
                      {label}
                    </Link>
                  ))}
                </nav>
              </>
            )}
          </div>
          <div className="sidebar-footer">
            {mode === 'organization' && org?.permissions.includes('subscription.manage') && (
              <div className="trial-card">
                <h4>
                  <Sparkles size={13} />A little more possibility
                </h4>
                <p>Find the right plan for your next chapter of events.</p>
                <Link className="button secondary" href={`${base}/subscription`}>
                  Manage your plan
                </Link>
              </div>
            )}
            <button className="profile-button" onClick={() => setProfile(true)}>
              <span className="avatar">{initials}</span>
              <span>
                <strong>{user.name}</strong>
                <small>
                  {org?.role || (mode === 'admin' ? 'Platform administrator' : 'Personal account')}
                </small>
              </span>
              <ChevronDown size={12} />
            </button>
          </div>
        </aside>
        <div className="workspace-content">
          <header className="workspace-topbar">
            <button
              className="mobile-menu icon-button"
              aria-label="Open navigation"
              onClick={() => setOpen(true)}
            >
              <Menu size={20} />
            </button>
            <div className="breadcrumbs">
              <span>{org?.name || (mode === 'admin' ? 'Gather platform' : 'My account')}</span>
              <ChevronRight size={11} />
              <strong>{current}</strong>
            </div>
            <div className="topbar-actions">
              <button className="topbar-search" onClick={() => setSearch(true)}>
                <Search size={15} />
                Search your workspace<kbd>⌘ K</kbd>
              </button>
              <span className="topbar-divider" />
              <Link href="/contact" className="icon-button" aria-label="Help and support">
                <HelpCircle size={17} />
              </Link>
              <button
                className="icon-button"
                aria-label="Notifications"
                onClick={() => setNotifications(true)}
              >
                <Bell size={17} />
              </button>
              <button
                className="avatar"
                aria-label={`${initials} — Open account menu`}
                onClick={() => setProfile(true)}
              >
                {initials}
              </button>
            </div>
          </header>
          <main className="workspace-main">
            {!user.emailVerified && (
              <div className="notice">
                Verify your email to create a workspace and book tickets.
                <Link className="text-link" href="/verify-email">
                  Verify email
                </Link>
              </div>
            )}
            {children}
            <footer className="dashboard-bottom">
              <span>
                <span
                  className="logo-mark"
                  style={{
                    width: 11,
                    height: 11,
                    transform: 'scale(.4)',
                    transformOrigin: 'left center',
                  }}
                >
                  <i />
                  <i />
                  <i />
                  <i />
                </span>
                Made for moments that bring people together.
              </span>
              <span>Gather · A little more connected</span>
            </footer>
          </main>
        </div>
      </div>
      {switcher && (
        <Modal title="Your spaces" onClose={() => setSwitcher(false)}>
          <div className="workspace-select-menu">
            {session.data.memberships.map((m) => (
              <Link
                onClick={() => setSwitcher(false)}
                key={m.id}
                href={`/org/${m.organization.slug}`}
              >
                <strong>{m.organization.name}</strong>
                <small>{m.role} · Organization workspace</small>
              </Link>
            ))}
            <Link href="/app" onClick={() => setSwitcher(false)}>
              <strong>My attendee account</strong>
              <small>Your bookings, tickets, and experiences</small>
            </Link>
            {user.isSuperAdmin && (
              <Link href="/admin" onClick={() => setSwitcher(false)}>
                <strong>Platform administration</strong>
              </Link>
            )}
            <Link href="/onboarding">
              <span className="text-link">
                <Plus size={15} />
                Create a workspace
              </span>
            </Link>
            <Link href="/events">
              <span className="text-link">
                <Globe size={15} />
                Discover events
              </span>
            </Link>
          </div>
        </Modal>
      )}
      {profile && (
        <Modal title={user.name} description={user.email} onClose={() => setProfile(false)}>
          <div className="workspace-select-menu">
            <Link href="/app/profile" onClick={() => setProfile(false)}>
              Manage your profile
            </Link>
            <Link href="/app/settings" onClick={() => setProfile(false)}>
              Account settings
            </Link>
            <Link href="/app/tickets" onClick={() => setProfile(false)}>
              My tickets
            </Link>
            <Link href="/events">Discover events</Link>
            <button
              className="button danger"
              onClick={() => logout().catch((e) => toast(e.message, true))}
            >
              <LogOut size={15} />
              Sign out
            </button>
          </div>
        </Modal>
      )}
      {notifications && (
        <Modal title="Your notifications" onClose={() => setNotifications(false)}>
          {alerts.data?.length ? (
            alerts.data.map((n) => (
              <button
                key={n.id}
                className="notification-item"
                style={{ textAlign: 'left', width: '100%' }}
                onClick={async () => {
                  await post(`/me/notifications/${n.id}/read`);
                  await alerts.refetch();
                }}
              >
                <Bell size={17} />
                <div>
                  <strong>{n.title}</strong>
                  <p>{n.body}</p>
                </div>
                {!n.readAt && <span className="badge green">New</span>}
              </button>
            ))
          ) : (
            <p className="page-note">You’re all caught up. Updates will appear here.</p>
          )}
        </Modal>
      )}
      {search && (
        <Modal title="Find your way" onClose={() => setSearch(false)}>
          <SearchInput value={query} onChange={setQuery} placeholder="Search pages…" />
          <div className="workspace-select-menu" style={{ marginTop: 15 }}>
            {[...nav, ...orgNav]
              .filter((n) => n[0].toLowerCase().includes(query.toLowerCase()))
              .map(([label, segment, Icon]) => (
                <Link
                  key={segment}
                  href={`${base}${segment ? `/${segment}` : ''}`}
                  onClick={() => setSearch(false)}
                  style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 13 }}
                >
                  <Icon size={16} />
                  {label}
                </Link>
              ))}
          </div>
        </Modal>
      )}
    </WorkspaceContext.Provider>
  );
}
