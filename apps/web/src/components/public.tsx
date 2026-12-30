'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { api, money } from '@/lib/api';
import { Loading } from './ui';
import { PublicShell } from './consumer/shell';
export { PublicShell } from './consumer/shell';
export { Landing, Discovery } from './consumer/discovery';
export function Pricing({ embedded = false }: { embedded?: boolean }) {
  const [yearly, setYearly] = useState(false);
  const q = useQuery<any[]>({ queryKey: ['plans'], queryFn: () => api('/plans') });
  const content = (
    <>
      <div className="public-title" style={{ textAlign: 'center' }}>
        <span className="eyebrow">A LITTLE ROOM TO GROW</span>
        <h1>Great events start here.</h1>
        <p>Simple plans for your next idea and everything after it. Start with 7 days on us.</p>
        <div className="chart-tabs" style={{ display: 'inline-flex', marginTop: 25 }}>
          <button className={!yearly ? 'active' : ''} onClick={() => setYearly(false)}>
            Monthly
          </button>
          <button className={yearly ? 'active' : ''} onClick={() => setYearly(true)}>
            Yearly · 2 months included
          </button>
        </div>
      </div>
      {q.isLoading ? (
        <Loading />
      ) : (
        <div className="plan-grid">
          {q.data?.map((p, i) => (
            <article className={`plan-card ${i === 1 ? 'recommended' : ''}`} key={p.id}>
              {i === 1 && <span className="plan-banner">A little more of everything</span>}
              <h2>{p.name}</h2>
              <p style={{ marginTop: 8 }}>
                {i === 0
                  ? 'For your next great idea.'
                  : i === 1
                    ? 'For growing teams and bigger possibilities.'
                    : 'For organizations bringing everyone together.'}
              </p>
              <div className="plan-price">
                {money(yearly ? p.yearlyPrice : p.monthlyPrice)}
                <small> / {yearly ? 'year' : 'month'}</small>
              </div>
              <p>Billed {yearly ? 'annually' : 'monthly'} per organization</p>
              <Link
                href={`/register?plan=${p.id}`}
                className={`button ${i === 1 ? 'primary' : 'secondary'}`}
              >
                Start free trial
              </Link>
              <ul>
                <li>
                  <Check />
                  {p.entitlements.events.toLocaleString()} active events
                </li>
                <li>
                  <Check />
                  {p.entitlements.teamMembers} team members
                </li>
                <li>
                  <Check />
                  {p.entitlements.registrations.toLocaleString()} registrations
                </li>
                <li>
                  <Check />
                  Secure ticket payments
                </li>
                <li>
                  <Check />
                  {p.entitlements.invitations.toLocaleString()} invitations
                </li>
                {p.entitlements.analytics && (
                  <li>
                    <Check />
                    Advanced analytics
                  </li>
                )}
                {p.entitlements.customRoles && (
                  <li>
                    <Check />
                    Custom roles & branding
                  </li>
                )}
              </ul>
            </article>
          ))}
        </div>
      )}
      <p className="page-note" style={{ textAlign: 'center', marginTop: 28 }}>
        No automatic charge during your trial. Secure manual renewal through Cashfree.
      </p>
    </>
  );
  return embedded ? (
    content
  ) : (
    <PublicShell>
      <main className="public-main" style={{ paddingTop: 5, paddingBottom: 70 }}>
        {content}
      </main>
    </PublicShell>
  );
}
