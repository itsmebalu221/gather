'use client';
import { useState, type CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, CalendarDays, Eye, Trash2 } from 'lucide-react';
import { api, date } from '@/lib/api';
import { canvasThemes, campaignVibes } from '@/lib/canvas-themes';
import { themePresets, type Campaign, type CampaignTheme } from '@/lib/campaigns';
import { toUtc, zonedInput } from '@/lib/time';
import { useToast } from '../providers';
import { Modal, Field, Submit, ErrorState, Badge } from '../ui';
export function CampaignManager() {
  const toast = useToast(),
    query = useQuery<{ campaigns: Campaign[] }>({
      queryKey: ['admin', 'campaigns'],
      queryFn: () => api('/admin/campaigns'),
    });
  const [editing, setEditing] = useState<Campaign | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const campaigns = query.data?.campaigns || [];
  async function save(next: Campaign[]) {
    return api('/admin/campaigns', { method: 'PUT', body: JSON.stringify({ campaigns: next }) });
  }
  function create() {
    const start = new Date();
    setError('');
    setEditing({
      id: crypto.randomUUID(),
      name: 'A new reason to get together',
      theme: 'evergreen',
      title: 'Make plans worth remembering.',
      description: 'Discover an experience that turns an ordinary day into a good story.',
      ctaLabel: 'Explore events',
      ctaHref: '/events',
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 7 * 86400000).toISOString(),
      enabled: true,
      animation: false,
      priority: 0,
    });
  }
  if (query.error) return <ErrorState error={query.error} retry={() => query.refetch()} />;
  const preset = editing ? canvasThemes[campaignVibes[editing.theme]] : null;
  return (
    <section className="form-section campaign-manager">
      <div className="panel-header">
        <div>
          <h2>Discovery campaigns</h2>
          <p>
            Schedule a seasonal look for the public homepage. Booking and status colors stay
            consistent.
          </p>
        </div>
        <button className="button secondary" onClick={create}>
          <Plus size={15} />
          New campaign
        </button>
      </div>
      <p>
        Times are displayed in Asia/Kolkata. The highest-priority enabled campaign wins when dates
        overlap. When it expires, Gather returns to the default look.
      </p>
      {query.isLoading ? (
        <p role="status">Loading campaign schedules…</p>
      ) : campaigns.length ? (
        campaigns.map((c) => (
          <div className="campaign-schedule-row" key={c.id}>
            <div>
              <strong>{c.name}</strong>
              <p>
                {themePresets[c.theme].name} ·{' '}
                {date(c.startsAt, { year: 'numeric', hour: 'numeric', minute: '2-digit' })} –{' '}
                {date(c.endsAt, { year: 'numeric', hour: 'numeric', minute: '2-digit' })}
              </p>
              <Badge
                status={
                  !c.enabled
                    ? 'DRAFT'
                    : new Date(c.endsAt) < new Date()
                      ? 'EXPIRED'
                      : new Date(c.startsAt) > new Date()
                        ? 'PENDING'
                        : 'ACTIVE'
                }
              />
            </div>
            <div>
              <button
                className="button secondary small"
                onClick={() => {
                  setEditing(c);
                  setError('');
                }}
              >
                <Eye size={14} />
                Edit & preview
              </button>
              <button
                className="button secondary small"
                onClick={async () => {
                  try {
                    await save(
                      campaigns.map((v) => (v.id === c.id ? { ...v, enabled: !v.enabled } : v)),
                    );
                    query.refetch();
                    toast(c.enabled ? 'Campaign disabled.' : 'Campaign enabled for its schedule.');
                  } catch (e) {
                    toast((e as Error).message, true);
                  }
                }}
              >
                {c.enabled ? 'Disable' : 'Enable'}
              </button>
            </div>
          </div>
        ))
      ) : (
        <p>No campaigns scheduled. The default Gather theme is active.</p>
      )}
      {editing && preset && (
        <Modal
          title="Give the season a little character."
          description="Preview, schedule and save a discovery campaign. All changes are audited."
          wide
          onClose={() => setEditing(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError('');
              try {
                await save([...campaigns.filter((c) => c.id !== editing.id), editing]);
                await query.refetch();
                setEditing(null);
                toast('Campaign schedule saved. Discovery refreshes within one minute.');
              } catch (e) {
                setError((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <div
              className="campaign-preview"
              style={
                {
                  '--campaign-background': preset.canvas,
                  '--campaign-text': preset.ink,
                } as CSSProperties
              }
            >
              <span className="mini-eyebrow" style={{ color: 'inherit' }}>
                {editing.name}
              </span>
              <img
                className="campaign-preview-art"
                src={preset.hero}
                alt=""
                aria-hidden="true"
                width={300}
                height={200}
              />
              <h3>{editing.title}</h3>
              <p>{editing.description}</p>
            </div>
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <div className="form-grid">
              <Field label="Campaign name">
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  required
                  maxLength={100}
                />
              </Field>
              <Field label="Seasonal look">
                <select
                  value={editing.theme}
                  onChange={(e) =>
                    setEditing({ ...editing, theme: e.target.value as CampaignTheme })
                  }
                >
                  {Object.entries(themePresets).map(([id, p]) => (
                    <option key={id} value={id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="Headline">
              <input
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                required
                maxLength={90}
              />
            </Field>
            <Field label="Supporting copy">
              <textarea
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                required
                maxLength={180}
              />
            </Field>
            <div className="form-grid">
              <Field label="Button label">
                <input
                  value={editing.ctaLabel}
                  onChange={(e) => setEditing({ ...editing, ctaLabel: e.target.value })}
                  required
                  maxLength={35}
                />
              </Field>
              <Field
                label="Destination"
                hint="Use /events, an event/filter URL, /pricing or an organizer page."
              >
                <input
                  value={editing.ctaHref}
                  onChange={(e) => setEditing({ ...editing, ctaHref: e.target.value })}
                  required
                  maxLength={250}
                />
              </Field>
              <Field label="Starts (Asia/Kolkata)">
                <input
                  type="datetime-local"
                  value={zonedInput(editing.startsAt, 'Asia/Kolkata')}
                  onChange={(e) => {
                    if (e.target.value)
                      setEditing({ ...editing, startsAt: toUtc(e.target.value, 'Asia/Kolkata') });
                  }}
                  required
                />
              </Field>
              <Field label="Ends (Asia/Kolkata)">
                <input
                  type="datetime-local"
                  value={zonedInput(editing.endsAt, 'Asia/Kolkata')}
                  onChange={(e) => {
                    if (e.target.value)
                      setEditing({ ...editing, endsAt: toUtc(e.target.value, 'Asia/Kolkata') });
                  }}
                  required
                />
              </Field>
              <Field label="Priority (0–100)">
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editing.priority}
                  onChange={(e) => setEditing({ ...editing, priority: Number(e.target.value) })}
                  required
                />
              </Field>
            </div>
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={editing.enabled}
                onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })}
              />
              Enable during scheduled dates
            </label>
            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={editing.animation}
                onChange={(e) => setEditing({ ...editing, animation: e.target.checked })}
              />
              Subtle decorative animation (respects reduced motion)
            </label>
            <div className="form-actions">
              <button type="button" className="button secondary" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <Submit pending={busy}>Save campaign</Submit>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
