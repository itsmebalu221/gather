'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Download,
  MapPin,
  QrCode,
  Share2,
  Ticket,
  Video,
} from 'lucide-react';
import type { EventRecord } from '@/lib/api';
import { downloadCalendar } from '@/lib/calendar';
import { Modal } from '../ui';
import { artworkAssets } from './painted-art';
import { categoryArt } from './illustrations';
import { SharePass } from './share-pass';
import { designFor, drawPass, loadPassPhoto, type PassDetails } from './pass-designs';
import s from './digital-ticket.module.css';

type PassEvent = Pick<
  EventRecord,
  | 'id'
  | 'slug'
  | 'title'
  | 'status'
  | 'visibility'
  | 'startAt'
  | 'endAt'
  | 'timezone'
  | 'category'
  | 'venue'
> & { coverImage?: string | null };
export type BookedTicket = {
  id: string;
  status: string;
  qrCode: string;
  registration: {
    status: string;
    event: PassEvent;
    attendee: { name: string };
    booking: { reference: string; status: string; ticketType: { name: string } };
  };
};

function passDetails(event: PassEvent) {
  const { venue, timezone: timeZone } = event;
  const online = venue?.mode === 'ONLINE';
  const city = online ? 'Online' : venue?.city || '';
  const place = online
    ? 'Online event'
    : [venue?.name, city].filter(Boolean).join(', ') || 'Venue to be announced';
  const start = new Date(event.startAt);
  const date = start.toLocaleDateString('en-IN', {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const time = start.toLocaleTimeString('en-IN', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  const codes: Record<string, string> = {
    Bengaluru: 'BLR',
    Chennai: 'MAA',
    Hyderabad: 'HYD',
    Mumbai: 'BOM',
    Delhi: 'DEL',
    Pune: 'PNQ',
    Kolkata: 'CCU',
    Online: 'WEB',
  };
  const code = codes[city] || city.toUpperCase().slice(0, 3) || 'LIVE';
  return {
    title: event.title,
    design: designFor(event.category?.slug),
    place: online ? 'Live online' : venue?.name || place,
    code,
    time,
    day: start.toLocaleDateString('en-IN', { timeZone, day: '2-digit' }),
    month: start.toLocaleDateString('en-IN', { timeZone, month: 'short' }),
    weekday: start.toLocaleDateString('en-IN', { timeZone, weekday: 'short' }),
    year: start.toLocaleDateString('en-IN', { timeZone, year: 'numeric' }),
    edition: code + '  /  ' + start.toLocaleDateString('en-IN', { timeZone, year: 'numeric' }),
    genre: event.category?.name || 'Event pass',
    when: date + '  ·  ' + time,
    where: place,
    city: city || 'Gather',
  };
}

type Slot = { left: string; top: string; width: string };
function PassFace({
  details,
  image,
  type,
  name,
  status,
  qrCode,
  enlarge,
}: {
  details: PassDetails;
  image: string;
  type: string;
  name: string;
  status: string;
  qrCode?: string;
  enlarge: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [slot, setSlot] = useState<Slot>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    const canvas = ref.current!;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        loadPassPhoto(image)
          .then((photo) => {
            if (!live) return;
            canvas.width = 720;
            canvas.height = 900;
            drawPass(canvas, photo, details, {
              type,
              name,
              status,
              qr: (x, y, side) =>
                setSlot({
                  left: (x / 360) * 100 + '%',
                  top: (y / 450) * 100 + '%',
                  width: (side / 360) * 100 + '%',
                }),
            });
            canvas.dataset.ready = 'true';
          })
          .catch(() => {
            if (live) setError(true);
          });
      },
      { rootMargin: '550px' },
    );
    observer.observe(canvas);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [details, image, type, name, status]);
  return (
    <div className={s.pass} data-design={details.design}>
      <canvas aria-hidden="true" ref={ref} hidden={error} />
      {error && <p>Event pass · {details.genre}</p>}
      {qrCode ? (
        <button
          type="button"
          className={s.code}
          style={error ? undefined : slot}
          onClick={enlarge}
          aria-label={'Enlarge QR code for ' + name}
        >
          <img src={qrCode} width="100" height="100" alt={'Secure QR ticket for ' + name} />
        </button>
      ) : (
        <div style={slot} className={s.inactive} aria-hidden="true">
          <Ticket />
        </div>
      )}
    </div>
  );
}
export function DigitalTicket({ ticket }: { ticket: BookedTicket }) {
  const { registration: r } = ticket;
  const { event, attendee, booking } = r;
  const [modal, setModal] = useState<'entry' | 'share' | null>(null);

  const cancelled =
    ['CANCELLED', 'ARCHIVED'].includes(event.status) ||
    booking.status !== 'CONFIRMED' ||
    r.status === 'CANCELLED' ||
    ['CANCELLED', 'VOID', 'REVOKED'].includes(ticket.status);
  const used = ['CHECKED_IN', 'USED'].includes(ticket.status) || r.status === 'CHECKED_IN';
  const ended = event.status === 'COMPLETED' || Date.parse(event.endAt) <= Date.now();
  const valid =
    !cancelled && !used && !ended && ticket.status === 'VALID' && r.status === 'CONFIRMED';
  const canShare =
    (valid || used) &&
    !cancelled &&
    !ended &&
    event.visibility === 'PUBLIC' &&
    event.status !== 'DRAFT';
  const details = useMemo(() => passDetails(event), [event]);
  const image =
    (event.visibility === 'PUBLIC' && event.coverImage) ||
    artworkAssets[categoryArt(event.category?.slug)];
  const status = cancelled
    ? 'Cancelled'
    : used
      ? 'Checked in'
      : ended
        ? 'Event ended'
        : valid
          ? 'Confirmed'
          : 'Inactive';
  const join = (valid || used) && !cancelled && !ended && event.venue?.meetingUrl;
  const entryUrl = '/api/v1/me/tickets/' + ticket.id + '/pdf';
  const explanation = cancelled
    ? 'This ticket has been cancelled.'
    : used
      ? 'You’ve already checked in with this pass.'
      : ended
        ? 'This event has ended.'
        : valid
          ? 'Show your QR code at the entrance. Each code admits one guest.'
          : 'This ticket is no longer valid for entry.';
  useEffect(() => {
    if ((modal === 'entry' && !valid) || (modal === 'share' && !canShare)) setModal(null);
  }, [valid, canShare, modal]);
  return (
    <article className={s.row} aria-label={event.title + ' · ' + attendee.name}>
      <PassFace
        details={details}
        image={image}
        type={booking.ticketType.name}
        name={attendee.name}
        status={status}
        qrCode={valid ? ticket.qrCode : undefined}
        enlarge={() => setModal('entry')}
      />
      <div className={s.controls}>
        <div className={s.status} data-valid={!cancelled && (valid || used)}>
          {valid || used ? <CheckCircle2 size={15} /> : <Ticket size={15} />}
          {status}
        </div>
        <div className={s.summary}>
          <h2>{event.title}</h2>
          <time dateTime={event.startAt}>{details.when}</time>
          <p>{details.where}</p>
          <p>
            {attendee.name} · {booking.ticketType.name}
          </p>
        </div>
        <div className={s.booking}>
          Booking reference <strong>{booking.reference}</strong>
        </div>
        {event.venue?.address && event.venue.mode !== 'ONLINE' && (
          <div className={s.address}>
            <MapPin size={16} />
            {event.venue.address}
          </div>
        )}
        <div className={s.actions}>
          {join && (
            <a className={s.primary} href={join} target="_blank" rel="noopener noreferrer">
              <Video />
              Join online
            </a>
          )}
          {valid && (
            <button
              type="button"
              className={join ? s.secondary : s.primary}
              onClick={() => setModal('entry')}
            >
              <QrCode />
              Show entry QR
            </button>
          )}
          {canShare && (
            <button type="button" className={s.secondary} onClick={() => setModal('share')}>
              <Share2 />
              Share story
            </button>
          )}
        </div>
        {!valid && <p>{explanation}</p>}
        <div className={s.links}>
          <a href={entryUrl}>
            <Download />
            Download ticket
            <ChevronRight />
          </a>
          {valid && (
            <button type="button" onClick={() => downloadCalendar(event)}>
              <CalendarDays />
              Add to calendar
              <ChevronRight />
            </button>
          )}
          <Link href={'/events/' + event.slug}>
            <Ticket />
            Event details
            <ArrowUpRight />
          </Link>
        </div>
      </div>
      {modal === 'entry' && valid && (
        <Modal title="Entry QR" description={explanation} onClose={() => setModal(null)}>
          <div className={s.entry}>
            <strong>{event.title}</strong>
            <span>{details.when}</span>
            <img
              src={ticket.qrCode}
              width="300"
              height="300"
              alt={'Entry code for ' + attendee.name}
            />
            <strong>{attendee.name}</strong>
            <span>
              {booking.ticketType.name} · {booking.reference}
            </span>
          </div>
        </Modal>
      )}
      {modal === 'share' && canShare && (
        <SharePass details={details} image={image} onClose={() => setModal(null)} />
      )}
    </article>
  );
}
