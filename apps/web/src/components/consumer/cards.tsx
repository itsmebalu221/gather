'use client';
import Link from 'next/link';
import { memo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Heart, CalendarDays, MapPin, ArrowUpRight, ArrowRight, Ticket } from 'lucide-react';
import { money, date, type EventRecord } from '@/lib/api';
import { useSaved } from './state';
import { useToast } from '../providers';
import { PaintedArtwork } from './painted-art';
import { Illustration, categoryArt, type ArtKind } from './illustrations';
export function SaveButton({ event }: { event: EventRecord }) {
  const saved = useSaved(),
    toast = useToast(),
    router = useRouter();
  const active = saved.ids.includes(event.id);
  if (event.visibility && event.visibility !== 'PUBLIC') return null;
  return (
    <button
      className={`save-event ${active ? 'is-saved' : ''}`}
      aria-label={`${active ? 'Unsave' : 'Save'} ${event.title}`}
      aria-pressed={active}
      disabled={saved.busy}
      onClick={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!saved.user) {
          router.push(`/login?next=${encodeURIComponent('/saved')}`);
          return;
        }
        try {
          await saved.toggle(event);
          toast(active ? 'Removed from your saved plans.' : 'Saved. A good plan for later.');
        } catch (error) {
          toast((error as Error).message, true);
        }
      }}
    >
      <Heart size={19} fill={active ? 'currentColor' : 'none'} />
    </button>
  );
}
// Give event previews a wider scene while keeping the portraits on category tiles.
const posterArt: Partial<Record<ArtKind, ArtKind>> = {
  business: 'poster-business',
  networking: 'poster-networking',
  workshop: 'poster-workshop',
  community: 'poster-community',
  art: 'poster-art',
  culture: 'poster-art',
};
export const EventPoster = memo(function EventPoster({
  event,
  small = false,
  priority = false,
}: {
  event: Pick<EventRecord, 'title' | 'theme' | 'category'> & {
    coverImage?: string;
    organization?: { name: string };
  };
  small?: boolean;
  priority?: boolean;
}) {
  const kind = categoryArt(event.category?.slug || event.category?.name?.toLowerCase());
  const [failedCover, setFailedCover] = useState<string>();
  const demoCover = event.coverImage?.startsWith('/assets/demo-events/');
  if (event.coverImage && failedCover !== event.coverImage)
    return (
      <div className={`event-art consumer-poster ${small ? 'art-small' : ''}`} aria-hidden="true">
        <img
          src={event.coverImage}
          srcSet={
            demoCover
              ? `${event.coverImage.replace('.webp', '-small.webp')} 640w, ${event.coverImage} 1440w`
              : undefined
          }
          sizes={
            demoCover
              ? priority
                ? 'min(100vw, 1280px)'
                : small
                  ? '160px'
                  : 'min(100vw, 420px)'
              : undefined
          }
          onError={() => setFailedCover(event.coverImage)}
          alt=""
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          width={demoCover ? 1440 : 600}
          height={demoCover ? 810 : 650}
        />
      </div>
    );
  return (
    <div
      className={`event-art consumer-poster poster-${event.theme || 'sage'} poster-${kind} ${small ? 'art-small' : ''}`}
      aria-hidden="true"
    >
      <span className="poster-topline">
        <span>{event.category?.name || 'Made for getting together'}</span>
        <span>g.</span>
      </span>
      <strong className="poster-title">{event.title}</strong>
      <PaintedArtwork
        kind={
          kind === 'business' && event.theme === 'blue'
            ? 'poster-summit'
            : (posterArt[kind] ?? kind)
        }
        priority={priority}
        sizes={small ? '160px' : priority ? 'min(100vw, 1280px)' : 'min(80vw, 360px)'}
      />
      <span className="poster-footnote">
        {event.organization?.name || 'An experience on Gather'}
        <ArrowUpRight size={18} />
      </span>
    </div>
  );
});
export function eventPrice(event: EventRecord) {
  const prices = (event.ticketTypes || [])
    .filter((t) => t.visible !== false)
    .map((t) => Number(t.price));
  if (!prices.length) return 'Tickets coming soon';
  const min = Math.min(...prices);
  return min === 0 ? 'Free' : money(String(min), event.ticketTypes[0]?.currency || 'INR');
}
export const MarketplaceEventCard = memo(function MarketplaceEventCard({
  event,
  variant = 'standard',
  rank,
}: {
  event: EventRecord;
  variant?: 'standard' | 'compact' | 'featured' | 'ticket';
  rank?: number;
}) {
  const types = event.ticketTypes || [],
    inventoryKnown = types.length > 0 && types.every((t) => typeof t.quantity === 'number'),
    available = inventoryKnown
      ? types.reduce((n, t) => n + Math.max(0, t.quantity - t.sold - t.reserved), 0)
      : null;
  const ended = event.endAt && new Date(event.endAt) < new Date();
  const closed =
    ended || ['CANCELLED', 'COMPLETED', 'ARCHIVED', 'REGISTRATION_CLOSED'].includes(event.status);
  const timeZone = event.timezone || 'Asia/Kolkata';
  const ticket = variant === 'ticket';
  const price = eventPrice(event);
  return (
    <article className={`market-event-card card-${variant}`}>
      <div className="market-poster-wrap">
        <Link href={`/events/${event.slug}`} tabIndex={-1} aria-hidden="true">
          <EventPoster event={event} />
        </Link>
        <SaveButton event={event} />
        {ticket && (
          <time className="ticket-date" dateTime={event.startAt} aria-hidden="true">
            <strong>{date(event.startAt, { timeZone, day: '2-digit', month: undefined })}</strong>
            {date(event.startAt, { timeZone, month: 'short', day: undefined })}
          </time>
        )}
        {rank && (
          <span className="event-rank">
            <span>#</span>
            {rank}
          </span>
        )}
        {(closed || available === 0) && (
          <span className="poster-status">{closed ? 'Registration closed' : 'Sold out'}</span>
        )}
      </div>
      <div className="market-card-info">
        <p className="event-date-line">
          <CalendarDays size={14} />
          <time dateTime={event.startAt}>
            {date(event.startAt, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              timeZone,
              ...(ticket && { hour: 'numeric', minute: '2-digit', hour12: true }),
            })}
          </time>
          {event.category && <span>{event.category.name}</span>}
        </p>
        <h3>
          <Link href={`/events/${event.slug}`}>{event.title}</Link>
        </h3>
        <p className="event-location">
          <MapPin size={14} />
          {event.venue?.name || 'Venue to be announced'}
          {event.venue?.city ? `, ${event.venue.city}` : ''}
        </p>
        <div className="market-price">
          <strong>{price}</strong>
          <span>
            {price === 'Free' ? 'Registration required' : types.length ? 'per person' : ''}
          </span>
          <ArrowUpRight size={18} />
        </div>
      </div>
    </article>
  );
});
export function CategoryTile({
  label,
  slug,
  art,
  active = false,
  onSelect,
}: {
  label: string;
  slug: string;
  art?: ArtKind;
  active?: boolean;
  onSelect?: (slug: string) => void;
}) {
  const content = (
    <>
      <span className={`category-tile-art category-${art || categoryArt(slug)}`}>
        <PaintedArtwork kind={art || categoryArt(slug)} eager />
      </span>
      <span>{label}</span>
    </>
  );
  return onSelect ? (
    <button
      className={`illustrated-category ${active ? 'selected' : ''}`}
      aria-pressed={active}
      onClick={() => onSelect(slug)}
    >
      {content}
    </button>
  ) : (
    <Link className="illustrated-category" href={`/events?category=${slug}`}>
      {content}
    </Link>
  );
}
export function SectionHeader({
  title,
  description,
  href = '/events',
  label = 'Explore all',
  children,
}: {
  title: string;
  description?: string;
  href?: string;
  label?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="market-section-heading">
      <div>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
      </div>
      {children || (
        <Link href={href}>
          {label}
          <ArrowRight size={17} />
        </Link>
      )}
    </div>
  );
}
export function EventSkeletons({
  count = 4,
  compact = false,
}: {
  count?: number;
  compact?: boolean;
}) {
  return (
    <div
      className={`market-event-grid ${compact ? 'compact-grid' : ''}`}
      role="status"
      aria-label="Loading experiences"
    >
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="event-skeleton" aria-hidden="true">
          <div />
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}
export function ConsumerEmpty({
  title = 'Nothing on the calendar yet.',
  description,
  action,
  kind = 'calendar',
}: {
  title?: string;
  description: string;
  action?: React.ReactNode;
  kind?: ArtKind;
}) {
  return (
    <div className="consumer-empty">
      <Illustration kind={kind} />
      <h2>{title}</h2>
      <p>{description}</p>
      {action || (
        <Link href="/events" className="button primary">
          Explore events
          <ArrowRight size={16} />
        </Link>
      )}
    </div>
  );
}
export function EventCollection({
  title,
  description,
  events,
  variant = 'rail',
  href = '/events',
}: {
  title: string;
  description?: string;
  events: EventRecord[];
  variant?: 'rail' | 'grid' | 'compact' | 'featured';
  href?: string;
}) {
  if (!events.length) return null;
  return (
    <section
      className={`market-collection collection-${variant}${events.length === 1 ? ' collection-single' : ''}`}
    >
      <SectionHeader title={title} description={description} href={href} />
      <div
        className={
          variant === 'rail'
            ? 'event-rail'
            : variant === 'compact'
              ? 'market-compact-grid'
              : variant === 'featured'
                ? 'market-featured-grid'
                : 'market-event-grid'
        }
      >
        {events.map((event) => (
          <MarketplaceEventCard
            key={event.id}
            event={event}
            variant={
              events.length === 1 || variant === 'compact'
                ? 'compact'
                : variant === 'featured'
                  ? 'featured'
                  : 'standard'
            }
          />
        ))}
      </div>
    </section>
  );
}
