'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, post, date, money } from '@/lib/api';
import { csvRecords } from '@/lib/csv';
import { useWorkspace } from './shell';
import { useToast } from './providers';
import { Modal, Field, Submit, Empty, Badge } from './ui';
export function BillingProfile({ path }: { path: string }) {
  const toast = useToast(),
    [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['billing-profile', path], queryFn: () => api(path) });
  if (!q.data) return null;
  const p = q.data;
  return (
    <section className="form-section" style={{ marginTop: 24 }}>
      <h2>Invoice details</h2>
      <p>
        These details are captured on new invoices. Issued invoices keep their original details.
        Ticket prices include the configured tax.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await api(path, {
              method: 'PUT',
              body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget).entries())),
            });
            toast('Invoice details saved.');
            q.refetch();
          } catch (e) {
            toast((e as Error).message, true);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          <Field label="Legal business name">
            <input name="legalName" defaultValue={p.legalName} maxLength={180} />
          </Field>
          <Field label="Tax registration number">
            <input name="taxId" defaultValue={p.taxId} maxLength={40} />
          </Field>
          <Field label="Tax label">
            <input name="taxLabel" defaultValue={p.taxLabel} maxLength={40} />
          </Field>
          <Field label="Tax rate included (%)">
            <input name="taxRate" defaultValue={p.taxRate} required inputMode="decimal" />
          </Field>
          <Field label="Invoice prefix">
            <input
              name="invoicePrefix"
              defaultValue={p.invoicePrefix}
              required
              pattern="[A-Z0-9-]{1,12}"
            />
          </Field>
        </div>
        <Field label="Registered address">
          <textarea name="address" defaultValue={p.address} maxLength={1000} />
        </Field>
        <div className="form-actions">
          <Submit pending={busy}>Save invoice details</Submit>
        </div>
      </form>
    </section>
  );
}
export function FinanceTools({ onSaved }: { onSaved: () => void }) {
  const org = useWorkspace(),
    toast = useToast(),
    [mode, setMode] = useState<'sync' | 'import' | null>(null),
    [busy, setBusy] = useState(false),
    [content, setContent] = useState('');
  const q = useQuery<any[]>({
    queryKey: ['settlements', org.slug],
    queryFn: () => api(`/workspaces/${org.slug}/settlements`),
  });
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const f = new FormData(e.currentTarget);
    try {
      let result;
      if (mode === 'import')
        result = await post(`/workspaces/${org.slug}/settlements/import`, {
          rows: csvRecords(content),
        });
      else
        result = await post(`/workspaces/${org.slug}/settlements/sync`, {
          from: new Date(`${f.get('from')}T00:00:00Z`).toISOString(),
          to: new Date(`${f.get('to')}T23:59:59Z`).toISOString(),
        });
      toast(`${result.imported} settlements recorded; ${result.skipped} already reconciled.`);
      setMode(null);
      q.refetch();
      onSaved();
    } catch (e) {
      toast((e as Error).message, true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel" style={{ marginTop: 24 }}>
      <div className="panel-header">
        <div>
          <h2>Settlements & reconciliation</h2>
          <p>Match gateway records to verified payments in this workspace.</p>
        </div>
        {org.permissions.includes('finance.refund') && (
          <div className="toolbar-controls">
            <button className="button secondary small" onClick={() => setMode('import')}>
              Import statement
            </button>
            <button className="button secondary small" onClick={() => setMode('sync')}>
              Sync Cashfree
            </button>
          </div>
        )}
      </div>
      {q.data?.length ? (
        <div className="table-wrap" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>Settlement</th>
                <th>Gross</th>
                <th>Fees & tax</th>
                <th>Net</th>
                <th>Settled</th>
              </tr>
            </thead>
            <tbody>
              {q.data.map((s) => (
                <tr key={s.id}>
                  <td>
                    <strong>{s.gatewaySettlementId}</strong>
                    <small>{s.utr || s.gatewayPaymentId}</small>
                  </td>
                  <td>{money(s.amount)}</td>
                  <td>
                    {money(s.fee)} + {money(s.tax)}
                  </td>
                  <td>{money(s.net)}</td>
                  <td>{date(s.settledAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          title="Ready to reconcile."
          description="Import an authoritative settlement statement or sync Cashfree to record actual fees and settlement references."
        />
      )}
      {mode && (
        <Modal
          title={
            mode === 'import' ? 'Reconcile a settlement statement' : 'Sync Cashfree settlements'
          }
          description={
            mode === 'import'
              ? 'CSV headers must match the template. Amounts use decimal rupees; dates use ISO timestamps with timezone.'
              : 'Choose up to 31 days. Only matching payments in this workspace are imported.'
          }
          wide
          onClose={() => setMode(null)}
        >
          <form onSubmit={submit}>
            {mode === 'import' ? (
              <>
                <p className="page-note" style={{ overflowWrap: 'anywhere' }}>
                  gatewayOrderId,gatewayPaymentId,gatewaySettlementId,amount,fee,tax,net,settledAt,utr
                </p>
                <Field label="Statement CSV">
                  <textarea
                    value={content}
                    required
                    onChange={(e) => setContent(e.target.value)}
                    rows={7}
                  />
                </Field>
                <Field label="Or upload CSV">
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        if (f.size > 1024 * 1024) {
                          toast('Choose a statement smaller than 1 MB.', true);
                          return;
                        }
                        setContent(await f.text());
                      }
                    }}
                  />
                </Field>
              </>
            ) : (
              <div className="form-grid">
                <Field label="From (UTC)">
                  <input name="from" type="date" required />
                </Field>
                <Field label="To (UTC)">
                  <input name="to" type="date" required />
                </Field>
              </div>
            )}
            <div className="form-actions">
              <Submit pending={busy}>
                {mode === 'import' ? 'Import & reconcile' : 'Sync gateway'}
              </Submit>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
export function AnalyticsReport() {
  const org = useWorkspace(),
    now = new Date();
  const [from, setFrom] = useState(
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10),
    ),
    [to, setTo] = useState(now.toISOString().slice(0, 10));
  const params = new URLSearchParams({ from: `${from}T00:00:00Z`, to: `${to}T23:59:59Z` });
  const q = useQuery({
    queryKey: ['analytics-report', org.slug, from, to],
    queryFn: () => api(`/workspaces/${org.slug}/analytics/report?${params}`),
    enabled: !!from && !!to,
  });
  const d = q.data;
  return (
    <section className="panel" style={{ marginTop: 24 }}>
      <div className="panel-header">
        <div>
          <h2>Reporting period</h2>
          <p>Daily unique public event views and recorded booking activity.</p>
        </div>
      </div>
      <div className="panel-content">
        <div className="toolbar">
          <div className="toolbar-controls">
            <button
              className="button secondary small"
              onClick={() =>
                setFrom(
                  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
                    .toISOString()
                    .slice(0, 10),
                )
              }
            >
              This month
            </button>
            <button
              className="button secondary small"
              onClick={() => setFrom(`${now.getUTCFullYear()}-01-01`)}
            >
              This year
            </button>
          </div>
          <div className="toolbar-controls">
            <input
              aria-label="Report from date"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <input
              aria-label="Report to date"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>
        </div>
        {q.error ? (
          <div className="auth-error">{q.error.message}</div>
        ) : (
          d && (
            <>
              <div className="settings-grid">
                <div>
                  <h3>{d.views} daily unique views</h3>
                  <p className="page-note">
                    {d.conversion === null
                      ? 'Conversion is unavailable until views and authorized booking data exist.'
                      : `${(d.conversion * 100).toFixed(1)}% observed booking-to-view ratio`}
                  </p>
                  <p className="page-note">{d.conversionDefinition}</p>
                </div>
                <div>
                  <h3>Registration outcomes</h3>
                  <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginTop: 12 }}>
                    {d.registrations?.map((r: any) => (
                      <Badge status={r.status} key={r.status}>
                        {r.count} {r.status.toLowerCase().replaceAll('_', ' ')}
                      </Badge>
                    )) || (
                      <p className="page-note">Your role does not include registration details.</p>
                    )}
                  </div>
                </div>
              </div>
              {d.ticketPerformance.length > 0 && (
                <div className="table-wrap" tabIndex={0}>
                  <table>
                    <thead>
                      <tr>
                        <th>Event</th>
                        <th>Ticket</th>
                        <th>Sold</th>
                        <th>Revenue</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.ticketPerformance.map((t: any, i: number) => (
                        <tr key={i}>
                          <td>{t.event}</td>
                          <td>{t.ticket}</td>
                          <td>{t.quantity}</td>
                          <td>{t.revenue !== null ? money(t.revenue) : 'Restricted'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="account-links">
                <a href={`/api/v1/workspaces/${org.slug}/reports/attendance.csv`}>Attendance CSV</a>
                <a href={`/api/v1/workspaces/${org.slug}/reports/cancellations.csv`}>
                  Cancellations CSV
                </a>
                <a href={`/api/v1/workspaces/${org.slug}/reports/finance.csv`}>Finance CSV</a>
              </div>
            </>
          )
        )}
      </div>
    </section>
  );
}
