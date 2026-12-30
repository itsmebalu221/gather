'use client';
import { useEffect, useMemo, useState, useRef } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  LockKeyhole,
  QrCode,
  Share2,
  Ticket,
  X,
} from 'lucide-react';
import { StoryPicker } from '@/components/consumer/share-pass';
import { Logo } from '@/components/ui';
import { events, categories, designs, paint, sampleDetails, type View } from './art';
import s from './studio.module.css';

const storageKey = 'gather:ticket-design-choice';
const views = [
  ['ticket', 'My ticket', Ticket],
  ['entry', 'Entry QR', QrCode],
  ['share', 'Story', Share2],
] as const;
const cache = new Map<string, Promise<HTMLImageElement>>();
function loadPhoto(id: string) {
  if (!cache.has(id)) {
    const img = new Image();
    img.src = '/assets/demo-events/' + id + '.webp';
    cache.set(
      id,
      Promise.all([
        img.decode(),
        ...[
          '500 14px Metropolis',
          '600 14px Metropolis',
          '700 14px Metropolis',
          '800 18px Metropolis',
          '400 26px "DM Serif Display"',
          'italic 400 30px "DM Serif Display"',
        ].map((font) => document.fonts.load(font)),
      ]).then(() => img),
    );
  }
  return cache.get(id)!;
}
function Face({ choice, event, view }: { choice: number; event: number; view: View }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState(false);
  const data = events[event] ?? categories[choice];
  useEffect(() => {
    let current = true;
    loadPhoto(data.id)
      .then((image) => {
        if (!current || !ref.current) return;
        paint(ref.current, image, data, choice, view);
        ref.current.dataset.ready = 'true';
      })
      .catch(() => {
        if (current) setError(true);
      });
    return () => {
      current = false;
    };
  }, [data, choice, view]);
  return error ? (
    <span>Preview unavailable. Reload to retry.</span>
  ) : (
    <span
      className={s.face}
      data-story={view === 'share'}
      data-finish={choice === 3 && view !== 'entry' ? 'foil' : ''}
    >
      <canvas
        ref={ref}
        width={1080}
        height={view === 'share' ? 1920 : 1350}
        role="img"
        aria-label={
          designs[choice].title +
          ' ' +
          view +
          ' preview. ' +
          data.name +
          ', ' +
          data.day +
          ' December 2026, ' +
          data.time +
          ' IST. ' +
          data.place +
          ', ' +
          data.city +
          '. ' +
          (view === 'share'
            ? 'Public details only.'
            : 'Sample ticket for Alex Morgan. Not valid for entry.')
        }
      />
    </span>
  );
}
export default function Studio() {
  const [event, setEvent] = useState(-1);
  const [selected, setSelected] = useState(-1);
  const [active, setActive] = useState(-1);
  const [view, setView] = useState<View>('share');
  const [gallery, setGallery] = useState<'ticket' | 'share'>('share');
  const dialog = useRef<HTMLDialogElement>(null);
  const lastControl = useRef<HTMLElement | null>(null);
  const current = designs[active];
  const sample = events[event] ?? categories[active] ?? categories[0];
  const details = useMemo(() => sampleDetails(sample, Math.max(0, active)), [active, sample]);
  useEffect(() => {
    try {
      const picked = localStorage.getItem(storageKey);
      setSelected(designs.findIndex((d) => d.id === picked));
    } catch {}
    const sync = () => {
      const [key, example] = location.hash.slice(1).split('/');
      const i = designs.findIndex((d) => d.id === key);
      const j = events.findIndex((d) => d.id === example);
      setEvent(j);
      setActive(i);
      setView('share');
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  useEffect(() => {
    const el = dialog.current!;
    if (active < 0) {
      if (el.open) {
        el.close();
        lastControl.current?.focus({ preventScroll: true });
      }
      return;
    }
    if (!el.open) el.showModal();
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = original;
    };
  }, [active]);
  function show(i: number) {
    if (active < 0) lastControl.current = document.activeElement as HTMLElement;
    setActive(i);
    if (active < 0) setView(gallery);
    history.replaceState(
      history.state,
      '',
      location.pathname +
        (i < 0 ? '' : '#' + designs[i].id + '/' + (event < 0 ? 'categories' : sample.id)),
    );
  }
  function change(v: View) {
    setView(v);
  }
  function choose(i: number) {
    const next = selected === i ? -1 : i;
    try {
      if (next === -1) localStorage.removeItem(storageKey);
      else localStorage.setItem(storageKey, designs[i].id);
    } catch {}
    setSelected(next);
  }
  const choiceButton = (i: number) => (
    <button
      type="button"
      className={s.pick}
      aria-pressed={selected === i}
      onClick={() => choose(i)}
      aria-label={(selected === i ? 'Deselect ' : 'Choose ') + designs[i].title}
    >
      {selected === i ? <Check size={17} /> : <Heart size={16} />}{' '}
      {selected === i ? 'Selected' : 'Choose'}
    </button>
  );
  return (
    <div className={s.studio}>
      <header className={s.header}>
        <div>
          <a href="/" aria-label="Gather home">
            <Logo />
          </a>
          <span className={s.separator} />
          Ticket studio
          <button
            className={s.picked}
            onClick={() => setGallery(gallery === 'ticket' ? 'share' : 'ticket')}
          >
            {gallery === 'ticket' ? (
              <>
                <Share2 size={15} />
                Stories
              </>
            ) : (
              <>
                <Ticket size={15} />
                Tickets
              </>
            )}
          </button>
        </div>
      </header>
      <main className={s.main}>
        <div className={s.intro}>
          <div>
            <h1>
              {gallery === 'share'
                ? 'Event stories'
                : event < 0
                  ? 'Tickets by category'
                  : 'Pick your pass'}
              <span>.</span>
            </h1>
            <p>
              {gallery === 'ticket'
                ? 'Open a sample ticket to try entry and sharing.'
                : 'Open a story to try four designs for Instagram Stories or WhatsApp Status.'}
            </p>
          </div>
          <div className={s.filters} role="group" aria-label="Sample event">
            <button aria-pressed={event === -1} onClick={() => setEvent(-1)}>
              By category
            </button>
            {events.map((e, i) => (
              <button
                type="button"
                key={e.id}
                aria-pressed={i === event}
                onClick={() => setEvent(i)}
              >
                <img
                  src={'/assets/demo-events/' + e.id + '-small.webp'}
                  width="30"
                  height="30"
                  alt=""
                />
                {['Music', 'Pottery', 'Comedy'][i]}
              </button>
            ))}
          </div>
        </div>
        <div role="status">
          {event >= 0 && selected >= 0 && (
            <div className={s.confirm}>
              <Check size={17} />
              You picked {selected + 1} · {designs[selected].title}. Send that number in chat when
              you’re ready.
            </div>
          )}
        </div>
        <div className={s.grid}>
          {designs.map((d, i) => (
            <article key={d.id} className={s.item} data-picked={selected === i}>
              <button
                type="button"
                className={s.preview}
                aria-label={'Preview ' + d.title}
                onClick={() => show(i)}
              >
                <Face key={event + gallery} choice={i} event={event} view={gallery} />
              </button>
              <div className={s.caption}>
                <button onClick={() => show(i)}>
                  <span>0{i + 1}</span>
                  {d.title}
                  <ArrowUpRight size={15} />
                </button>
                {event < 0 ? (
                  <strong className={s.category}>{categories[i].genre}</strong>
                ) : (
                  choiceButton(i)
                )}
              </div>
            </article>
          ))}
        </div>
        <footer>
          <LockKeyhole size={15} /> Sample data only. These passes cannot be used for admission.
        </footer>
      </main>
      <dialog
        className={s.viewer}
        data-picker={view === 'share'}
        ref={dialog}
        aria-labelledby="design-name"
        onCancel={(e) => {
          e.preventDefault();
          show(-1);
        }}
        onClick={(e) => {
          if (e.currentTarget === e.target) show(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            show((active + (e.key === 'ArrowRight' ? 1 : -1) + designs.length) % designs.length);
          }
        }}
      >
        {current && (
          <div className={s.sheet}>
            <div className={s.nav}>
              <button
                onClick={() => show((active + designs.length - 1) % designs.length)}
                aria-label="Previous design"
              >
                <ChevronLeft />
              </button>
              <h2 id="design-name">
                {view === 'share' && event < 0 ? sample.genre : current.title}
              </h2>
              <button onClick={() => show((active + 1) % designs.length)} aria-label="Next design">
                <ChevronRight />
              </button>
              <button onClick={() => show(-1)} aria-label="Close preview">
                <X />
              </button>
            </div>
            <div className={s.modes} role="group" aria-label="Ticket view">
              {views.map(([key, label, Icon]) => (
                <button key={key} aria-pressed={view === key} onClick={() => change(key)}>
                  <Icon size={16} />
                  {label}
                </button>
              ))}
            </div>
            {view === 'share' ? (
              <StoryPicker
                key={sample.id + active}
                details={details}
                image={'/assets/demo-events/' + sample.id + '.webp'}
              />
            ) : (
              <>
                <div className={s.large}>
                  <Face key={active + view} choice={active} event={event} view={view} />
                </div>
                <p className={s.detail} role="status">
                  {view === 'entry'
                    ? 'Demo QR only. This sample cannot be used for entry.'
                    : current.description}
                </p>
                <div className={s.actions}>
                  {event >= 0 && choiceButton(active)}
                  <button className={s.primary} onClick={() => change('share')}>
                    <Share2 size={17} /> Preview story
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}
