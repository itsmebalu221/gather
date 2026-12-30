'use client';
import { useState } from 'react';
import { Plus, Trash2, ChevronUp, ChevronDown } from 'lucide-react';
import { api, type EventRecord, date } from '@/lib/api';
import { toUtc, zonedInput } from '@/lib/time';
import { useWorkspace } from './shell';
import { useToast } from './providers';
import { Modal, Field, Submit, Empty } from './ui';
export function EventConfiguration({
  event,
  onSaved,
}: {
  event: EventRecord;
  onSaved: () => void;
}) {
  const org = useWorkspace(),
    toast = useToast();
  const [mode, setMode] = useState<'questions' | 'schedule' | null>(null),
    [rows, setRows] = useState<any[]>([]),
    [busy, setBusy] = useState(false);
  function open(value: 'questions' | 'schedule') {
    setMode(value);
    setRows(
      value === 'questions'
        ? (event.fields || []).filter((f) => f.active !== false).map((f) => ({ ...f }))
        : (event.schedules || []).map((s) => ({
            ...s,
            startAt: zonedInput(s.startAt, event.timezone),
            endAt: zonedInput(s.endAt, event.timezone),
          })),
    );
  }
  function update(i: number, key: string, value: unknown) {
    setRows((r) => r.map((v, n) => (n === i ? { ...v, [key]: value } : v)));
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const data =
        mode === 'questions'
          ? {
              questions: rows.map((r) => ({
                id: r.id,
                label: r.label,
                type: r.type,
                required: r.required,
                options: r.type === 'select' ? r.options : [],
              })),
            }
          : {
              sessions: rows.map((r) => ({
                title: r.title,
                speaker: r.speaker || undefined,
                startAt: toUtc(r.startAt, event.timezone),
                endAt: toUtc(r.endAt, event.timezone),
              })),
            };
      await api(
        `/workspaces/${org.slug}/events/${event.id}/${mode === 'questions' ? 'questions' : 'schedule'}`,
        { method: 'PUT', body: JSON.stringify(data) },
      );
      toast(
        mode === 'questions'
          ? 'Registration form saved. Historical answers are preserved.'
          : 'Event schedule saved.',
      );
      setMode(null);
      onSaved();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section className="panel" style={{ marginTop: 22 }}>
        <div className="panel-header">
          <h2>Registration form</h2>
          {org.permissions.includes('event.update') && (
            <button className="button secondary small" onClick={() => open('questions')}>
              Edit questions
            </button>
          )}
        </div>
        <div className="panel-content">
          <p className="page-note">Full name and email are always collected.</p>
          {(event.fields || [])
            .filter((f) => f.active !== false)
            .map((f) => (
              <div className="notification-item" key={f.id}>
                <strong>{f.label}</strong>
                <span className="badge neutral">
                  {f.type} · {f.required ? 'Required' : 'Optional'}
                </span>
              </div>
            ))}
        </div>
      </section>
      <section className="panel" style={{ marginTop: 22 }}>
        <div className="panel-header">
          <h2>Sessions & schedule</h2>
          {org.permissions.includes('event.update') && (
            <button className="button secondary small" onClick={() => open('schedule')}>
              Edit schedule
            </button>
          )}
        </div>
        <div className="panel-content">
          {event.schedules?.length ? (
            event.schedules.map((s) => (
              <div className="schedule-item" key={s.id}>
                <time>
                  {date(s.startAt, {
                    hour: 'numeric',
                    minute: '2-digit',
                    timeZone: event.timezone,
                  })}
                </time>
                <div>
                  <strong>{s.title}</strong>
                  <p>{s.speaker}</p>
                </div>
              </div>
            ))
          ) : (
            <p className="page-note">
              Add sessions, speakers and times to help guests plan their day.
            </p>
          )}
        </div>
      </section>
      {mode && (
        <Modal
          title={
            mode === 'questions' ? 'Make registration yours.' : 'Give the day a little structure.'
          }
          description={
            mode === 'questions'
              ? 'Edit questions for future registrations. Existing answers are retained.'
              : `All times are in ${event.timezone} and must fit inside the event.`
          }
          wide
          onClose={() => setMode(null)}
        >
          <form onSubmit={save}>
            {rows.map((row, i) => (
              <section className="form-section" key={row.id || i}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 15 }}>
                  <strong>
                    {mode === 'questions' ? 'Question' : 'Session'} {i + 1}
                  </strong>
                  <span>
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Move item ${i + 1} up`}
                      disabled={i === 0}
                      onClick={() =>
                        setRows((r) => {
                          const n = [...r];
                          [n[i - 1], n[i]] = [n[i], n[i - 1]];
                          return n;
                        })
                      }
                    >
                      <ChevronUp size={14} />
                    </button>
                    <button
                      className="icon-button"
                      type="button"
                      aria-label={`Remove item ${i + 1}`}
                      onClick={() => setRows((r) => r.filter((_, n) => n !== i))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </span>
                </div>
                {mode === 'questions' ? (
                  <>
                    <Field label="Question label">
                      <input
                        value={row.label}
                        required
                        maxLength={150}
                        onChange={(e) => update(i, 'label', e.target.value)}
                      />
                    </Field>
                    <Field label="Answer type">
                      <select value={row.type} onChange={(e) => update(i, 'type', e.target.value)}>
                        <option value="text">Short text</option>
                        <option value="select">Select from choices</option>
                        <option value="checkbox">Yes / no checkbox</option>
                      </select>
                    </Field>
                    {row.type === 'select' && (
                      <Field label="Choices" hint="One choice per line.">
                        <textarea
                          required
                          value={row.options.join('\n')}
                          onChange={(e) => update(i, 'options', e.target.value.split('\n'))}
                        />
                      </Field>
                    )}
                    <label className="checkbox-field">
                      <input
                        type="checkbox"
                        checked={row.required}
                        onChange={(e) => update(i, 'required', e.target.checked)}
                      />
                      Required question
                    </label>
                  </>
                ) : (
                  <>
                    <Field label="Session title">
                      <input
                        value={row.title}
                        required
                        onChange={(e) => update(i, 'title', e.target.value)}
                      />
                    </Field>
                    <Field label="Speaker (optional)">
                      <input
                        value={row.speaker || ''}
                        onChange={(e) => update(i, 'speaker', e.target.value)}
                      />
                    </Field>
                    <div className="form-grid">
                      <Field label="Session starts">
                        <input
                          type="datetime-local"
                          required
                          value={row.startAt}
                          onChange={(e) => update(i, 'startAt', e.target.value)}
                        />
                      </Field>
                      <Field label="Session ends">
                        <input
                          type="datetime-local"
                          required
                          value={row.endAt}
                          onChange={(e) => update(i, 'endAt', e.target.value)}
                        />
                      </Field>
                    </div>
                  </>
                )}
              </section>
            ))}
            <button
              type="button"
              className="button secondary"
              onClick={() =>
                setRows((r) => [
                  ...r,
                  mode === 'questions'
                    ? { label: '', type: 'text', required: false, options: [] }
                    : {
                        title: '',
                        speaker: '',
                        startAt: zonedInput(event.startAt, event.timezone),
                        endAt: zonedInput(event.endAt, event.timezone),
                      },
                ])
              }
            >
              <Plus size={14} />
              Add {mode === 'questions' ? 'question' : 'session'}
            </button>
            <div className="form-actions">
              <Submit pending={busy}>Save {mode === 'questions' ? 'form' : 'schedule'}</Submit>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
