'use client';
import { useQuery } from '@tanstack/react-query';
import { api, post, date } from '@/lib/api';
import { useToast } from './providers';
import { PageHeading, Loading, ErrorState, Badge, Empty } from './ui';
export function AdminOperations() {
  const toast = useToast();
  const q = useQuery({
    queryKey: ['admin', 'operations'],
    queryFn: () => api('/admin/operations'),
    refetchInterval: 30000,
  });
  if (q.isLoading) return <Loading />;
  if (q.error) return <ErrorState error={q.error} />;
  const d = q.data;
  return (
    <>
      <PageHeading
        title="Platform operations"
        description="Background delivery, recovery, and worker health."
      />
      <div className="notice">
        Worker last completed a maintenance cycle:{' '}
        {d.heartbeat?.at
          ? date(d.heartbeat.at, { year: 'numeric', hour: 'numeric', minute: '2-digit' })
          : 'No heartbeat recorded'}
        . {d.pending} pending · {d.failed} need attention · {d.sent} sent.
      </div>
      <section className="panel">
        <div className="panel-header">
          <h2>Notification delivery</h2>
        </div>
        {d.messages.length ? (
          <div className="table-wrap" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Recipient & subject</th>
                  <th>Attempts</th>
                  <th>Status</th>
                  <th>Next attempt</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {d.messages.map((m: any) => (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.recipient}</strong>
                      <small>{m.subject}</small>
                      <small>{m.lastError}</small>
                    </td>
                    <td>{m.attempts}</td>
                    <td>
                      <Badge status={m.failedAt ? 'FAILED' : 'PENDING'} />
                    </td>
                    <td>{date(m.nextAttemptAt, { hour: 'numeric', minute: '2-digit' })}</td>
                    <td>
                      {m.failedAt && (
                        <button
                          className="button secondary small"
                          onClick={() =>
                            post(`/admin/operations/messages/${m.id}/retry`)
                              .then(() => {
                                q.refetch();
                                toast('Notification queued for a fresh delivery attempt.');
                              })
                              .catch((e) => toast(e.message, true))
                          }
                        >
                          Retry delivery
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty
            title="The queue is clear."
            description="Pending notifications and delivery failures will appear here."
          />
        )}
      </section>
    </>
  );
}
