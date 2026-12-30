'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowUpRight,
  SlidersHorizontal,
  X,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  Flame,
  CalendarDays,
  Ticket,
} from 'lucide-react';
import { api, apiPage, type EventRecord } from '@/lib/api';
import { useSession } from '../providers';
import { Modal, ErrorState } from '../ui';
import { PublicShell } from './shell';
import { InteractiveHero } from './living-hero';
import { PaintedArtwork } from './painted-art';
import { useCity, useCampaign, useDebounced } from './state';
import { Illustration } from './illustrations';
import { CategoryTile, MarketplaceEventCard, ConsumerEmpty, EventSkeletons } from './cards';
const cityLandmarks: Record<string, { path: string; name: string }> = {
  Bengaluru: { path: 'bengaluru', name: 'Vidhana Soudha' },
  Chennai: { path: 'chennai', name: 'Chennai Central' },
  Hyderabad: { path: 'hyderabad', name: 'Charminar' },
  Mumbai: { path: 'mumbai', name: 'Gateway of India' },
  Pune: { path: 'pune', name: 'Shaniwar Wada' },
};

const collections = [
  { key: 'upcoming', label: 'All' },
  { key: 'trending', label: 'Trending', icon: Flame },
  { key: 'weekend', label: 'This weekend', icon: CalendarDays },
  { key: 'free', label: 'Free', icon: Ticket },
  { key: 'community', label: 'Community' },
  { key: 'corporate', label: 'Business' },
  { key: 'tech', label: 'Tech' },
] as const;
type CollectionKey = (typeof collections)[number]['key'];

function UpcomingEvents({
  feed,
  city,
  href,
}: {
  feed: Record<CollectionKey, EventRecord[]>;
  city: string;
  href: string;
}) {
  const [selected, setSelected] = useState<CollectionKey>('upcoming');
  const visible = collections.filter(({ key }) => feed[key].length > 0);
  const active = feed[selected].length ? selected : 'upcoming';
  const events = feed[active];
  const rail = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  useEffect(() => {
    const row = rail.current!;
    const update = () => {
      const start = row.scrollLeft < 1;
      const end = row.scrollLeft + row.clientWidth >= row.scrollWidth - 1;
      setEdges((old) => (old.start === start && old.end === end ? old : { start, end }));
    };
    const observer = new ResizeObserver(update);
    observer.observe(row);
    row.addEventListener('scroll', update);
    update();
    return () => {
      observer.disconnect();
      row.removeEventListener('scroll', update);
    };
  }, [active, events.length]);

  function advance(direction: number) {
    const row = rail.current!;
    const step =
      row.children[1].getBoundingClientRect().left - row.children[0].getBoundingClientRect().left;
    row.scrollBy({ left: step * direction });
  }

  return (
    <section className="upcoming-program" aria-labelledby="upcoming-title">
      <div className="market-section-heading">
        <h2 id="upcoming-title">
          {city ? (city === 'Online' ? 'Online events' : `Events in ${city}`) : 'Upcoming events'}
        </h2>
        {visible.length > 1 && feed.upcoming.length > 1 && (
          <div className="program-filters" role="group" aria-label="Event collections">
            {visible.map((collection) => {
              const Icon = 'icon' in collection && collection.icon;
              return (
                <button
                  key={collection.key}
                  type="button"
                  aria-pressed={active === collection.key}
                  onClick={() => setSelected(collection.key)}
                >
                  {Icon && <Icon size={15} aria-hidden="true" />}
                  {collection.label}
                </button>
              );
            })}
          </div>
        )}
        <Link href={href}>
          View all events <ArrowRight size={17} aria-hidden="true" />
        </Link>
        {events.length > 1 && !(edges.start && edges.end) && (
          <div className="program-controls">
            <button
              type="button"
              disabled={edges.start}
              aria-label="Previous events"
              onClick={() => advance(-1)}
            >
              <ChevronLeft size={19} />
            </button>
            <button
              type="button"
              disabled={edges.end}
              aria-label="Next events"
              onClick={() => advance(1)}
            >
              <ChevronRight size={19} />
            </button>
          </div>
        )}
      </div>
      <p role="status" className="sr-only">
        {visible.find((c) => c.key === active)?.label} · {events.length}{' '}
        {events.length === 1 ? 'event' : 'events'}
      </p>
      <div key={active} ref={rail} className="event-rail" data-count={events.length}>
        {events.map((event) => (
          <MarketplaceEventCard key={event.id} event={event} variant="ticket" />
        ))}
      </div>
    </section>
  );
}

export function Landing() {
  const main = useRef<HTMLElement>(null);
  const { city, setCity } = useCity();
  const { preset } = useCampaign();
  const feed = useQuery({
    queryKey: ['discovery-feed', city],
    queryFn: () => api(`/discovery-feed${city ? `?location=${encodeURIComponent(city)}` : ''}`),
  });
  const categories = useQuery<any[]>({
    queryKey: ['categories'],
    queryFn: () => api('/categories'),
  });
  const data = feed.data;
  const locationQuery =
    city && city !== 'Online'
      ? `&location=${encodeURIComponent(city)}`
      : city === 'Online'
        ? '&mode=ONLINE'
        : '';
  return (
    <PublicShell intro={<InteractiveHero />}>
      <main className="discovery-paper" id="main-content" tabIndex={-1} ref={main}>
        <div className="market-main canvas-discovery-content">
          {!!(categories.data?.length || categories.isLoading) && (
            <section className="interest-section">
              <h2>Explore categories</h2>
              <div className="illustrated-categories">
                {(categories.data || []).map((c) => (
                  <CategoryTile key={c.slug} label={c.name} slug={c.slug} />
                ))}
                {categories.isLoading &&
                  Array.from({ length: 6 }, (_, i) => (
                    <div className="category-skeleton" key={i} />
                  ))}
              </div>
            </section>
          )}
          {feed.isLoading ? (
            <EventSkeletons />
          ) : feed.error ? (
            <ErrorState error={feed.error} retry={() => feed.refetch()} />
          ) : data && !data.upcoming.length ? (
            <ConsumerEmpty
              title="Nothing on the calendar here yet."
              description={`We haven’t found any upcoming events ${city ? `in ${city}` : 'just yet'}. Try another city or explore everywhere.`}
              action={
                <button className="button primary" onClick={() => setCity('')}>
                  Explore all cities
                  <ArrowRight size={16} />
                </button>
              }
            />
          ) : (
            data && (
              <>
                <UpcomingEvents
                  key={city}
                  feed={data}
                  city={city}
                  href={`/events?${locationQuery.slice(1)}`}
                />
                {!!preset.promotionalBanners.length && (
                  <section className="seasonal-promos" aria-label="Seasonal inspiration">
                    {preset.promotionalBanners.map((banner) => (
                      <Link className="discovery-promo" href={banner.href} key={banner.title}>
                        <div>
                          <h2>{banner.title}</h2>
                          <p>{banner.description}</p>
                          <span>
                            Explore experiences
                            <ArrowRight size={17} />
                          </span>
                        </div>
                        <Illustration kind={banner.art as any} />
                      </Link>
                    ))}
                  </section>
                )}
                {!!(data.free.length || data.corporate.length) && (
                  <div className="discovery-promos">
                    {data.free.length > 0 && (
                      <Link
                        className="discovery-promo promo-free"
                        href={`/events?price=free${locationQuery}`}
                      >
                        <div>
                          <h2>Free events</h2>
                          <p>Live performances, meetups and more with free entry.</p>
                          <span>
                            Browse free events
                            <ArrowRight size={17} />
                          </span>
                        </div>
                        <PaintedArtwork kind="free-promotion" />
                      </Link>
                    )}
                    {data.corporate.length > 0 && (
                      <Link
                        className="discovery-promo promo-minds"
                        href={`/events?category=conferences${locationQuery}`}
                      >
                        <div>
                          <h2>Conferences</h2>
                          <p>Find talks and meet people in your field.</p>
                          <span>
                            Browse conferences
                            <ArrowRight size={17} />
                          </span>
                        </div>
                        <PaintedArtwork kind="business-promotion" />
                      </Link>
                    )}
                  </div>
                )}
                {data.organizers.length > 0 && (
                  <section className="market-collection organizer-strip">
                    <h2>
                      {data.organizers.length === 1 ? 'Meet the organizer' : 'Meet the organizers'}
                    </h2>
                    <div className="organizer-rail">
                      {data.organizers.map((o: any) => (
                        <Link
                          href={`/organizations/${o.slug}`}
                          className="organizer-highlight"
                          key={o.slug}
                        >
                          <span className="organizer-monogram">
                            {o.logo ? (
                              <img alt="" src={o.logo} loading="lazy" width={60} height={60} />
                            ) : (
                              o.name
                                .split(' ')
                                .map((s: string) => s[0])
                                .slice(0, 2)
                                .join('')
                            )}
                          </span>
                          <span>
                            <strong>{o.name}</strong>
                            <small>{o.industry || 'Event organizer'}</small>
                          </span>
                          <ArrowUpRight size={20} />
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
                {data.locations.length > 0 && (
                  <section className="city-discovery">
                    <h2>Explore by city</h2>
                    <div>
                      {data.locations.map((l: { city: string; events: number }) => {
                        const landmark = cityLandmarks[l.city];
                        return (
                          <button
                            key={l.city}
                            onClick={() => {
                              setCity(l.city);
                              main.current?.focus({ preventScroll: true });
                              main.current?.scrollIntoView();
                            }}
                            type="button"
                          >
                            <img
                              src={
                                landmark
                                  ? `/assets/artwork/soft/homepage/${landmark.path}.webp`
                                  : '/assets/artwork/sunlit/places/local-street.webp'
                              }
                              alt={landmark?.name ?? ''}
                              width={480}
                              height={320}
                              loading="lazy"
                              decoding="async"
                            />
                            <span>
                              <strong>{l.city}</strong>
                              <small>
                                {l.events} upcoming {l.events === 1 ? 'event' : 'events'}
                              </small>
                            </span>
                            <ArrowUpRight size={16} aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
              </>
            )
          )}
          <section className="host-invitation">
            <div>
              <h2>Host an event</h2>
              <p>List your event, sell tickets and welcome your guests with Gather.</p>
            </div>
            <Link href="/pricing" className="button primary">
              Host an experience
              <ArrowUpRight size={17} />
            </Link>
          </section>
        </div>
      </main>
    </PublicShell>
  );
}
const filterKeys = [
  'category',
  'location',
  'price',
  'mode',
  'date',
  'until',
  'maxPrice',
  'sort',
] as const;
export function Discovery() {
  const params = useSearchParams(),
    router = useRouter(),
    { city } = useCity();
  const [search, setSearch] = useState(params.get('q') || ''),
    [filtersOpen, setFiltersOpen] = useState(false);
  const debounced = useDebounced(search);
  const categories = useQuery<any[]>({
    queryKey: ['categories'],
    queryFn: () => api('/categories'),
  });
  const page = Math.max(1, Number(params.get('page')) || 1);
  const query = new URLSearchParams(params.toString());
  if (!params.has('location') && city && city !== 'Online' && params.get('mode') !== 'ONLINE')
    query.set('location', city);
  if (!params.has('mode') && city === 'Online') query.set('mode', 'ONLINE');
  query.set('limit', '12');
  query.set('page', String(page));
  query.set('q', debounced);
  const events = useQuery({
    queryKey: ['discovery', query.toString()],
    queryFn: () => apiPage<EventRecord>(`/events?${query}`),
    placeholderData: keepPreviousData,
  });
  const categoriesData = categories.data || [];
  const selectedCategory = categoriesData.find((c) => c.slug === params.get('category'))?.name;
  const activeFilters = filterKeys.filter((k) => params.get(k) && params.get(k) !== 'upcoming');
  useEffect(() => {
    setSearch(params.get('q') || '');
  }, [params.get('q')]);
  useEffect(() => {
    if (debounced !== (params.get('q') || '')) {
      const next = new URLSearchParams(params.toString());
      debounced ? next.set('q', debounced) : next.delete('q');
      next.delete('page');
      router.replace(`/events?${next}`, { scroll: false });
    }
  }, [debounced]);
  function update(values: Record<string, string>) {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(values))
      v || k === 'location' || k === 'mode' ? next.set(k, v) : next.delete(k);
    if (!values.page) next.delete('page');
    router.replace(`/events?${next}`, { scroll: false });
  }
  function clear() {
    setSearch('');
    router.replace('/events?location=&mode=', { scroll: false });
  }
  const filterFields = (
    <>
      <label className="field">
        <span>Location</span>
        <input
          aria-label="Filter by location"
          placeholder="Any city"
          value={query.get('location') ?? ''}
          onChange={(e) => update({ location: e.target.value })}
        />
      </label>
      <label className="field">
        <span>Budget</span>
        <select
          aria-label="Filter by price"
          value={params.get('price') || ''}
          onChange={(e) => update({ price: e.target.value })}
        >
          <option value="">All prices</option>
          <option value="free">Free experiences</option>
          <option value="paid">Paid experiences</option>
        </select>
      </label>
      <label className="field">
        <span>Maximum ticket price</span>
        <input
          type="number"
          min="0"
          max="999999999"
          step="1"
          placeholder="Any budget"
          aria-label="Maximum ticket price"
          key={params.get('maxPrice') || 'any-budget'}
          defaultValue={params.get('maxPrice') || ''}
          onBlur={(e) => update({ maxPrice: e.target.value })}
        />
      </label>
      <label className="field">
        <span>Format</span>
        <select
          aria-label="Filter by format"
          value={params.get('mode') || ''}
          onChange={(e) => update({ mode: e.target.value })}
        >
          <option value="">All formats</option>
          <option value="PHYSICAL">In person</option>
          <option value="ONLINE">Online</option>
          <option value="HYBRID">Hybrid</option>
        </select>
      </label>
      <label className="field">
        <span>From</span>
        <input
          aria-label="Events starting on or after"
          type="date"
          value={params.get('date')?.slice(0, 10) || ''}
          onChange={(e) => update({ date: e.target.value })}
        />
      </label>
    </>
  );
  return (
    <PublicShell>
      <main className="market-main discovery-main" id="main-content">
        <div className="discovery-intro">
          <div>
            <h1>{selectedCategory || 'Discover what’s happening.'}</h1>
            <p>
              {query.get('location')
                ? `Good experiences in ${query.get('location')}.`
                : 'Search by event, venue or interest, then narrow your results.'}
            </p>
          </div>
          <button className="button secondary filter-trigger" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal size={17} />
            Filters{activeFilters.length > 0 && <span>{activeFilters.length}</span>}
          </button>
        </div>
        <div className="discovery-category-tabs" aria-label="Event categories">
          <button aria-pressed={!params.get('category')} onClick={() => update({ category: '' })}>
            All experiences
          </button>
          {categoriesData.map((c) => (
            <button
              key={c.id}
              aria-pressed={params.get('category') === c.slug}
              onClick={() => update({ category: c.slug })}
            >
              {c.name}
            </button>
          ))}
        </div>
        <div className="discovery-layout">
          <aside className="discovery-filter-sidebar">
            <div>
              <h2>Filters</h2>
              <button onClick={clear}>Reset</button>
            </div>
            {filterFields}
          </aside>
          <section className="discovery-results" aria-label="Event results">
            <div className="discovery-result-toolbar">
              <label className="results-search">
                <SearchIcon />
                <input
                  aria-label="Search events"
                  placeholder="Search these experiences"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button aria-label="Clear event search" onClick={() => setSearch('')}>
                    <X size={16} />
                  </button>
                )}
              </label>
              <select
                aria-label="Sort events"
                value={params.get('sort') || 'upcoming'}
                onChange={(e) => update({ sort: e.target.value })}
              >
                <option value="upcoming">Soonest first</option>
                <option value="newest">Just added</option>
              </select>
            </div>
            {activeFilters.length > 0 && (
              <div className="active-filter-chips">
                {activeFilters.map((key) => (
                  <button key={key} onClick={() => update({ [key]: '' })}>
                    {key === 'category'
                      ? selectedCategory || params.get(key)
                      : key === 'maxPrice'
                        ? `Up to ₹${params.get(key)}`
                        : params.get(key)}
                    <X size={12} />
                    <span className="sr-only">Remove {key} filter</span>
                  </button>
                ))}
              </div>
            )}
            {events.isPending ? (
              <EventSkeletons count={6} />
            ) : events.error ? (
              <ErrorState error={events.error} retry={() => events.refetch()} />
            ) : events.data?.data.length ? (
              <>
                <p className="results-count" aria-live="polite">
                  {events.data.meta.total}{' '}
                  {events.data.meta.total === 1 ? 'experience' : 'experiences'} to look forward to
                  {events.isFetching ? ' · Updating…' : ''}
                </p>
                <div
                  className="market-event-grid discovery-event-grid"
                  aria-busy={events.isFetching}
                >
                  {events.data.data.map((event) => (
                    <MarketplaceEventCard key={event.id} event={event} />
                  ))}
                </div>
                {events.data.meta.total > 12 && (
                  <nav className="consumer-pagination" aria-label="Event result pages">
                    <button
                      disabled={page === 1 || events.isFetching}
                      onClick={() => update({ page: String(page - 1) })}
                    >
                      <ChevronLeft size={17} />
                      Previous
                    </button>
                    <span>
                      Page {page} of {Math.ceil(events.data.meta.total / 12)}
                    </span>
                    <button
                      disabled={page * 12 >= events.data.meta.total || events.isFetching}
                      onClick={() => update({ page: String(page + 1) })}
                    >
                      Next
                      <ChevronRight size={17} />
                    </button>
                  </nav>
                )}
              </>
            ) : (
              <ConsumerEmpty
                kind="search"
                title="We couldn’t find that one."
                description="Try another interest, change your dates, or make room for a different city."
                action={
                  <button className="button primary" onClick={clear}>
                    Clear filters
                    <ArrowRight size={16} />
                  </button>
                }
              />
            )}
          </section>
        </div>
        {filtersOpen && (
          <Modal title="Find a plan that fits." onClose={() => setFiltersOpen(false)}>
            <div className="mobile-event-filters">{filterFields}</div>
            <div className="form-actions">
              <button className="button secondary" onClick={clear}>
                Reset
              </button>
              <button className="button primary" onClick={() => setFiltersOpen(false)}>
                Show experiences
                <Check size={16} />
              </button>
            </div>
          </Modal>
        )}
      </main>
    </PublicShell>
  );
}
function SearchIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 5 5" />
    </svg>
  );
}
export function SavedEvents() {
  const session = useSession(),
    params = useSearchParams(),
    router = useRouter();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const query = useQuery({
    queryKey: ['saved-events', session.data?.user?.id, page],
    queryFn: () => apiPage<EventRecord>(`/me/saved-events?limit=12&page=${page}`),
    enabled: !!session.data?.user,
  });
  return (
    <PublicShell>
      <main className="market-main saved-main" id="main-content">
        <div className="discovery-intro">
          <div>
            <h1>Saved events</h1>
            <p>Events you’ve saved across your devices.</p>
          </div>
          <Heart size={31} />
        </div>
        {session.isLoading || (query.isPending && !!session.data?.user) ? (
          <EventSkeletons />
        ) : query.error ? (
          <ErrorState error={query.error} retry={() => query.refetch()} />
        ) : !session.data?.user ? (
          <ConsumerEmpty
            kind="saved"
            title="Keep a good plan for later."
            description="Sign in to save events and find them on any device."
            action={
              <Link href="/login?next=%2Fsaved" className="button primary">
                Sign in to save events
                <ArrowRight size={16} />
              </Link>
            }
          />
        ) : query.data?.data.length ? (
          <>
            <div className="market-event-grid">
              {query.data.data.map((event) => (
                <MarketplaceEventCard event={event} key={event.id} />
              ))}
            </div>
            {query.data.meta.total > 12 && (
              <nav className="consumer-pagination" aria-label="Saved event pages">
                <button
                  disabled={page === 1}
                  onClick={() => router.push(`/saved?page=${page - 1}`)}
                >
                  Previous
                </button>
                <span>Page {page}</span>
                <button
                  disabled={page * 12 >= query.data.meta.total}
                  onClick={() => router.push(`/saved?page=${page + 1}`)}
                >
                  Next
                </button>
              </nav>
            )}
          </>
        ) : (
          <ConsumerEmpty
            kind="saved"
            title="Good plans start here."
            description="Tap the heart on an event to keep it here for your next day out."
          />
        )}
      </main>
    </PublicShell>
  );
}
