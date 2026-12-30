'use client';
import Link from 'next/link';
import { PaintedArtwork } from './consumer/painted-art';
import { EventPoster, MarketplaceEventCard } from './consumer/cards';
import {
  useEffect,
  useRef,
  useId,
  Children,
  isValidElement,
  cloneElement,
  type ReactNode,
} from 'react';
import { CalendarDays, Search, X, AlertCircle, Inbox, Loader2, Check } from 'lucide-react';
import { statusLabel, type EventRecord, date, money } from '@/lib/api';
export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={`logo ${light ? 'light' : ''}`}>
      <span className="logo-mark">
        <i />
        <i />
        <i />
        <i />
      </span>
      gather<span className="logo-period">.</span>
    </span>
  );
}
export function Badge({ status, children }: { status?: string; children?: ReactNode }) {
  const tone = [
    'REGISTRATION_OPEN',
    'CONFIRMED',
    'SUCCESS',
    'ACTIVE',
    'VALID',
    'ACCEPTED',
    'CHECKED_IN',
  ].includes(status || '')
    ? 'green'
    : ['DRAFT', 'PENDING', 'PENDING_APPROVAL', 'TRIALING', 'SENT'].includes(status || '')
      ? 'amber'
      : ['CANCELLED', 'FAILED', 'SUSPENDED', 'EXPIRED', 'REFUNDED'].includes(status || '')
        ? 'red'
        : 'neutral';
  return <span className={`badge ${tone}`}>{children || statusLabel(status || '')}</span>;
}
export function PageHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="heading-actions">{action}</div>}
    </div>
  );
}
export function Empty({
  title = 'Nothing here yet',
  description = 'Your records will appear here as your workspace grows.',
  action,
  icon,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">{icon || <PaintedArtwork kind="calendar" />}</span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading-state" aria-label="Loading" role="status">
      <div className="skeleton skeleton-title" />
      <div className="skeleton-row">
        {[1, 2, 3, 4].map((x) => (
          <div className="skeleton skeleton-card" key={x} />
        ))}
      </div>
      <div className="skeleton skeleton-panel" />
    </div>
  );
}
export function ErrorState({ error, retry }: { error: Error | null; retry?: () => void }) {
  return (
    <div className="error-state" role="alert">
      <AlertCircle size={24} />
      <h2>We couldn’t load this page</h2>
      <p>{error?.message || 'Please try again in a moment.'}</p>
      {retry && (
        <button className="button secondary" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
export function Modal({
  title,
  description,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const dialogId = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${dialogId}-title`}
      aria-describedby={description ? `${dialogId}-description` : undefined}
      className={`modal ${wide ? 'wide' : ''}`}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-header">
        <div>
          <h2 id={`${dialogId}-title`}>{title}</h2>
          {description && <p id={`${dialogId}-description`}>{description}</p>}
        </div>
        <button className="icon-button" aria-label="Close dialog" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function SearchInput({
  value,
  onChange,
  placeholder = 'Search…',
}: {
  value: string;
  onChange: (s: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="search-input">
      <Search size={17} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button aria-label="Clear search" onClick={() => onChange('')}>
          <X size={15} />
        </button>
      )}
    </div>
  );
}
export function Submit({
  pending,
  children = 'Save changes',
}: {
  pending?: boolean;
  children?: ReactNode;
}) {
  return (
    <button className="button primary" disabled={pending} aria-busy={pending} type="submit">
      {pending ? <Loader2 className="spin" size={17} /> : null}
      {children}
    </button>
  );
}
export function Field({
  label,
  error,
  children,
  hint,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <label className="field">
      <span>{label}</span>
      {Children.map(children, (child) =>
        isValidElement<Record<string, unknown>>(child) &&
        typeof child.type === 'string' &&
        ['input', 'textarea', 'select'].includes(child.type)
          ? cloneElement(child, {
              'aria-label': child.props['aria-label'] || label,
              'aria-describedby':
                [
                  child.props['aria-describedby'],
                  hint ? `${id}-hint` : null,
                  error ? `${id}-error` : null,
                ]
                  .filter(Boolean)
                  .join(' ') || undefined,
              'aria-invalid': error ? true : undefined,
            })
          : child,
      )}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
      {error && (
        <small id={`${id}-error`} className="field-error">
          {error}
        </small>
      )}
    </label>
  );
}
export function EventArt({
  event,
  small = false,
  priority = false,
}: {
  event: Pick<EventRecord, 'title' | 'theme' | 'category'> & { coverImage?: string };
  small?: boolean;
  priority?: boolean;
}) {
  return <EventPoster event={event} small={small} priority={priority} />;
}
export function EventCard({ event }: { event: EventRecord }) {
  return <MarketplaceEventCard event={event} />;
}
export function CheckItem({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <div className={`check-item ${done ? 'done' : ''}`}>
      <span>{done && <Check size={12} />}</span>
      {children}
    </div>
  );
}
