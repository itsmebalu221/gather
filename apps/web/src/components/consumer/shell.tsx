'use client';
import { useEffect, useId, useRef, useState, type ReactNode, type CSSProperties } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  MapPin,
  ChevronDown,
  Search,
  X,
  Heart,
  Ticket,
  UserRound,
  House,
  Compass,
  ArrowUpRight,
  Clock3,
  ArrowRight,
  LogOut,
  Building2,
  Settings,
} from 'lucide-react';
import { api, post, type EventRecord } from '@/lib/api';
import { useSession, useToast } from '../providers';
import { Logo, Modal } from '../ui';
import { useCampaign, useCity, useDebounced, useSaved } from './state';
import { Illustration, categoryArt } from './illustrations';
import { CategoryTile } from './cards';
import { LivingCanvasProvider, useLivingCanvas } from './living-context';
import { AnimatedSearchPlaceholder } from './living-hero';
import { PaintedArtwork } from './painted-art';
function readRecent(): string[] {
  try {
    const value = JSON.parse(localStorage.getItem('gather:searches') || '[]');
    return Array.isArray(value) ? value.filter((v) => typeof v === 'string').slice(0, 5) : [];
  } catch {
    return [];
  }
}
export function GlobalSearch() {
  const canvas = useLivingCanvas();
  const router = useRouter(),
    { city } = useCity(),
    id = useId(),
    ref = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(''),
    [open, setOpen] = useState(false),
    [active, setActive] = useState(-1),
    [recent, setRecent] = useState<string[]>([]);
  const query = useDebounced(value.trim());
  const scope =
    city === 'Online' ? '&mode=ONLINE' : city ? `&location=${encodeURIComponent(city)}` : '';
  const searchHref = (text: string) => `/events?q=${encodeURIComponent(text)}${scope}`;
  const results = useQuery<EventRecord[]>({
    queryKey: ['search-suggestions', query, city],
    queryFn: () => api(`${searchHref(query)}&limit=4`),
    enabled: open && query.length > 1,
  });
  const feed = useQuery({
    queryKey: ['discovery-feed', city],
    queryFn: () => api(`/discovery-feed${city ? `?location=${encodeURIComponent(city)}` : ''}`),
    enabled: open && !query,
  });
  const categories = useQuery<any[]>({
    queryKey: ['categories'],
    queryFn: () => api('/categories'),
  });
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.key === '/' &&
        !/INPUT|TEXTAREA|SELECT/.test((event.target as HTMLElement)?.tagName) &&
        !(event.target as HTMLElement)?.isContentEditable
      ) {
        event.preventDefault();
        ref.current?.querySelector('input')?.focus();
      }
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', shortcut);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', shortcut);
    };
  }, []);
  useEffect(() => setActive(-1), [query]);
  const options: {
    title: string;
    subtitle: string;
    href: string;
    type: 'event' | 'category' | 'recent';
  }[] = query
    ? [
        ...(results.data || []).map((e) => ({
          title: e.title,
          subtitle: e.venue?.city || 'Online experience',
          href: `/events/${e.slug}`,
          type: 'event' as const,
        })),
        ...(categories.data || [])
          .filter((c) => c.name.toLowerCase().includes(query.toLowerCase()))
          .slice(0, 2)
          .map((c) => ({
            title: c.name,
            subtitle: 'Explore this category',
            href: `/events?category=${c.slug}`,
            type: 'category' as const,
          })),
      ]
    : recent.length
      ? recent.map((q) => ({
          title: q,
          subtitle: 'Recent search',
          href: searchHref(q),
          type: 'recent' as const,
        }))
      : (feed.data?.trending.length ? feed.data.trending : feed.data?.upcoming || [])
          .slice(0, 3)
          .map((e: EventRecord) => ({
            title: e.title,
            subtitle: e.venue?.city || 'Online experience',
            href: `/events/${e.slug}`,
            type: 'event' as const,
          }));
  function remember(text: string) {
    if (!text.trim()) return;
    const next = [text.trim(), ...readRecent().filter((v) => v !== text.trim())].slice(0, 5);
    setRecent(next);
    try {
      localStorage.setItem('gather:searches', JSON.stringify(next));
    } catch {}
  }
  function navigate(href?: string) {
    remember(value);
    setOpen(false);
    setValue('');
    router.push(href || searchHref(value));
  }
  return (
    <div className="global-search-wrap" ref={ref}>
      <form
        className={`global-search ${open ? 'search-focused' : ''}`}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          navigate(active >= 0 ? options[active]?.href : undefined);
        }}
      >
        <Search size={20} />
        {canvas.enabled && <AnimatedSearchPlaceholder paused={open || !!value} />}
        <input
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${id}-results`}
          aria-activedescendant={active >= 0 ? `${id}-option-${active}` : undefined}
          aria-label="Search events, interests or venues"
          placeholder={canvas.enabled ? '' : 'Search events, interests or venues'}
          value={value}
          onFocus={() => {
            setRecent(readRecent());
            setOpen(true);
          }}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setOpen(false);
              setActive(-1);
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              setActive((v) => Math.min(v + 1, options.length - 1));
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((v) => Math.max(v - 1, 0));
            }
          }}
        />
        {value ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setValue('');
              setActive(-1);
            }}
          >
            <X size={17} />
          </button>
        ) : (
          <kbd>/</kbd>
        )}
      </form>
      {open && (
        <div className="search-suggestions">
          <div className="suggestion-heading">
            <span>
              {query
                ? 'Find your next plan'
                : recent.length
                  ? 'Recent searches'
                  : feed.data?.trending.length
                    ? 'Trending this week'
                    : 'A few good places to start'}
            </span>
            {recent.length > 0 && !query && (
              <button
                onClick={() => {
                  try {
                    localStorage.removeItem('gather:searches');
                  } catch {}
                  setRecent([]);
                }}
              >
                Clear history
              </button>
            )}
          </div>
          <div id={`${id}-results`} role="listbox" aria-label="Search suggestions">
            {query && results.isFetching ? (
              <div className="suggestions-loading" role="status">
                Finding a good match
                <span />
                <span />
                <span />
              </div>
            ) : results.error && query ? (
              <div className="search-feedback" role="alert">
                Search couldn’t load. <button onClick={() => results.refetch()}>Try again</button>
              </div>
            ) : options.length ? (
              options.map((option, i) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={active === i}
                  id={`${id}-option-${i}`}
                  key={`${option.type}-${option.href}`}
                  className={active === i ? 'active' : ''}
                  onClick={() => navigate(option.href)}
                >
                  {option.type === 'recent' ? (
                    <Clock3 size={18} />
                  ) : option.type === 'category' ? (
                    <Compass size={18} />
                  ) : (
                    <Ticket size={18} />
                  )}
                  <span>
                    <strong>{option.title}</strong>
                    <small>{option.subtitle}</small>
                  </span>
                  <ArrowUpRight size={16} />
                </button>
              ))
            ) : (
              <div className="search-feedback">
                <PaintedArtwork kind="search" />
                We couldn’t find that one. Try an event, interest or venue.
              </div>
            )}
          </div>
          {query && (
            <button className="all-search-results" onClick={() => navigate()}>
              See all results for “{query}”<ArrowRight size={16} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
export function LocationSelector() {
  const { city, setCity } = useCity(),
    router = useRouter(),
    path = usePathname(),
    params = useSearchParams();
  const [open, setOpen] = useState(false),
    [search, setSearch] = useState('');
  const feed = useQuery({
    queryKey: ['discovery-feed', ''],
    queryFn: () => api('/discovery-feed'),
    enabled: open,
  });
  const cities = [
    ...new Set<string>([
      ...(feed.data?.locations || []).map((v: any) => v.city),
      'Bengaluru',
      'Mumbai',
      'Chennai',
      'Hyderabad',
      'Pune',
      'Delhi',
      'Kolkata',
    ]),
  ].filter((v) => v.toLowerCase().includes(search.toLowerCase()));
  function choose(value: string) {
    setCity(value);
    setOpen(false);
    if (path === '/events') {
      const next = new URLSearchParams(params.toString());
      next.delete('page');
      next.delete('mode');
      value === 'Online'
        ? (next.delete('location'), next.set('mode', 'ONLINE'))
        : value
          ? next.set('location', value)
          : next.delete('location');
      router.replace(`/events?${next}`, { scroll: false });
    }
  }
  return (
    <>
      <button className="location-picker" onClick={() => setOpen(true)}>
        <MapPin size={20} />
        <span>
          <small>Let’s make plans in</small>
          <strong>
            {city || 'All cities'}
            <ChevronDown size={14} />
          </strong>
        </span>
        <span className="sr-only">Choose location</span>
      </button>
      {open && (
        <Modal
          title="Where are we heading?"
          description="Choose a city to find plans near you. No location access needed."
          onClose={() => setOpen(false)}
        >
          <div className="location-search">
            <Search size={18} />
            <input
              autoFocus
              aria-label="Search for a city"
              placeholder="Search for your city"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="city-options">
            <button onClick={() => choose('')} aria-pressed={!city}>
              <GlobeIcon />
              All cities<span>Explore everywhere</span>
            </button>
            <button onClick={() => choose('Online')} aria-pressed={city === 'Online'}>
              <Compass size={19} />
              Online<span>Join from anywhere</span>
            </button>
            {cities.map((value) => (
              <button key={value} aria-pressed={city === value} onClick={() => choose(value)}>
                <MapPin size={18} />
                {value}
                <ArrowUpRight size={16} />
              </button>
            ))}
            {search && !cities.length && (
              <button onClick={() => choose(search.trim())}>
                <MapPin size={18} />
                Browse {search.trim()}
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
function GlobeIcon() {
  return <Compass size={19} />;
}
export function ConsumerHeader() {
  const canvas = useLivingCanvas();
  const session = useSession(),
    path = usePathname(),
    saved = useSaved(),
    toast = useToast();
  const [menu, setMenu] = useState(false);
  const accountButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenu(false);
        accountButton.current?.focus();
      }
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [menu]);
  const user = session.data?.user;
  const primaryWorkspace = session.data?.memberships[0];
  return (
    <header className="consumer-header">
      <div className="consumer-header-inner">
        <Link href="/" className="consumer-brand" aria-label="Gather home">
          <Logo />
        </Link>
        <LocationSelector />
        <GlobalSearch />
        <nav className="consumer-header-actions" aria-label="Account navigation">
          <Link
            href="/saved"
            aria-label={`Saved events${saved.ids.length ? `, ${saved.ids.length}` : ''}`}
            className={path === '/saved' ? 'active' : ''}
          >
            <Heart size={19} />
            <span>Saved</span>
          </Link>
          <Link href="/app/tickets">
            <Ticket size={19} />
            <span>My tickets</span>
          </Link>
          <button
            className="consumer-avatar"
            aria-label={
              user
                ? `${user.name
                    .split(' ')
                    .map((s) => s[0])
                    .slice(0, 2)
                    .join('')} — Your account`
                : 'Your account'
            }
            aria-expanded={menu}
            ref={accountButton}
            onClick={() => setMenu((v) => !v)}
          >
            {user ? (
              user.name
                .split(' ')
                .map((s) => s[0])
                .slice(0, 2)
                .join('')
            ) : (
              <UserRound size={20} />
            )}
          </button>
        </nav>
        {menu && (
          <>
            <button
              className="account-menu-dismiss"
              tabIndex={-1}
              aria-label="Close account menu"
              onClick={() => setMenu(false)}
            />
            <nav
              className="consumer-account-menu"
              aria-label="Your account menu"
              onClick={(e) => {
                if ((e.target as Element).closest('a')) setMenu(false);
              }}
            >
              {user ? (
                <>
                  <strong>{user.name}</strong>
                  <small>{user.email}</small>
                  <Link href="/app/profile">
                    Your profile
                    <ArrowUpRight size={15} />
                  </Link>
                  <Link href="/app/settings">
                    Account settings
                    <Settings size={16} />
                  </Link>
                  <Link href="/app/bookings">
                    Your bookings
                    <Ticket size={16} />
                  </Link>
                  {primaryWorkspace && (
                    <Link href={`/org/${primaryWorkspace.organization.slug}`}>
                      Organizer workspace
                      <Building2 size={16} />
                    </Link>
                  )}
                  {user.isSuperAdmin && (
                    <Link href="/admin">
                      Platform admin
                      <ArrowUpRight size={16} />
                    </Link>
                  )}
                  <button
                    onClick={async () => {
                      try {
                        await post('/auth/logout');
                        window.location.assign('/');
                      } catch (e) {
                        toast((e as Error).message, true);
                      }
                    }}
                  >
                    Sign out
                    <LogOut size={16} />
                  </button>
                </>
              ) : (
                <>
                  <strong>A good plan starts with you.</strong>
                  <Link href="/login" className="button primary">
                    Sign in
                  </Link>
                  <Link href="/register">
                    Create an account
                    <ArrowRight size={16} />
                  </Link>
                </>
              )}
            </nav>
          </>
        )}
      </div>
    </header>
  );
}
export function MobileNavigation() {
  const path = usePathname();
  return (
    <nav className="consumer-mobile-nav" aria-label="Mobile navigation">
      {[
        ['Home', '/', House],
        ['Explore', '/events', Compass],
        ['Saved', '/saved', Heart],
        ['Tickets', '/app/tickets', Ticket],
        ['Profile', '/app/profile', UserRound],
      ].map(([label, href, Icon]) => {
        const I = Icon as typeof House;
        const active =
          path === href ||
          (href === '/app/profile' && path.startsWith('/app') && path !== '/app/tickets') ||
          (href === '/events' && path.startsWith('/events/'));
        return (
          <Link
            key={href as string}
            href={href as string}
            aria-current={active ? 'page' : undefined}
          >
            <I size={21} />
            <span>{label as string}</span>
          </Link>
        );
      })}
    </nav>
  );
}
export function PublicShell({
  children,
  calm = false,
  intro,
}: {
  children: ReactNode;
  calm?: boolean;
  intro?: ReactNode;
}) {
  const { preset, campaign } = useCampaign(),
    path = usePathname();
  const categories = useQuery<any[]>({
    queryKey: ['categories'],
    queryFn: () => api('/categories'),
  });
  const style = {
    '--campaign-accent': preset.accent,
    '--campaign-secondary': preset.secondary,
    '--campaign-header': preset.headerBackground,
    '--campaign-background': preset.heroBackground,
    '--campaign-text': preset.textColor,
  } as CSSProperties;
  const navigation = (
    <>
      <ConsumerHeader />
      {!path.startsWith('/app') && (
        <nav className="consumer-subnav" aria-label="Explore navigation">
          <div>
            <Link href="/" aria-current={path === '/' ? 'page' : undefined}>
              <House size={16} />
              For you
            </Link>
            <Link href="/events" aria-current={path === '/events' ? 'page' : undefined}>
              All events
            </Link>
            {path === '/' ? (
              <>
                <Link href="/events?price=free">Free events</Link>
                <Link href="/events?mode=ONLINE">Online events</Link>
              </>
            ) : (
              (categories.data || []).slice(0, 6).map((c) => (
                <Link key={c.slug} href={`/events?category=${c.slug}`}>
                  {c.name === 'Conferences' ? 'Business' : c.name}
                </Link>
              ))
            )}
            <Link href="/pricing" className="organizer-link">
              List your event
              <ArrowUpRight size={15} />
            </Link>
          </div>
        </nav>
      )}
    </>
  );
  return (
    <LivingCanvasProvider campaign={campaign} enabled={path === '/' && !calm}>
      <div
        className={`consumer-shell ${calm ? 'consumer-calm' : ''}`}
        data-campaign={campaign.theme}
        data-campaign-motion={campaign.animation ? 'enabled' : 'disabled'}
        style={style}
      >
        <a className="skip-link" href="#content-start">
          Skip to content
        </a>
        {intro ? (
          <div className="consumer-masthead">
            {navigation}
            <div className="masthead-intro market-main" id="content-start" tabIndex={-1}>
              {intro}
            </div>
          </div>
        ) : (
          navigation
        )}
        <div id={intro ? undefined : 'content-start'} tabIndex={intro ? undefined : -1}>
          {children}
        </div>
        <footer className="consumer-footer">
          <div>
            <Link href="/" aria-label="Gather home">
              <Logo />
            </Link>
            <p>A little more life, offline.</p>
          </div>
          <nav aria-label="Footer">
            <Link href="/events">Discover events</Link>
            <Link href="/pricing">For organizers</Link>
            <Link href="/about">Our story</Link>
            <Link href="/contact">Get in touch</Link>
          </nav>
          <span>© {new Date().getFullYear()} Gather</span>
        </footer>
        <MobileNavigation />
      </div>
    </LivingCanvasProvider>
  );
}
