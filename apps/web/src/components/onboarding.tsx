'use client';
import { PaintedArtwork } from './consumer/painted-art';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, post, money } from '@/lib/api';
import { useSession } from './providers';
import { PublicShell } from './public';
import { Field, Submit, Loading, Badge } from './ui';
export function Onboarding() {
  const s = useSession(),
    router = useRouter(),
    client = useQueryClient();
  const [step, setStep] = useState(1),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [data, setData] = useState({
      name: '',
      slug: '',
      description: '',
      industry: '',
      contactEmail: '',
      phone: '',
      address: '',
      website: '',
      country: 'IN',
      timezone: 'Asia/Kolkata',
      planId: '',
    });
  const plans = useQuery<any[]>({ queryKey: ['plans'], queryFn: () => api('/plans') });
  function field(key: keyof typeof data, value: string) {
    setData((d) => ({ ...d, [key]: value }));
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (step === 1) {
      setStep(2);
      return;
    }
    setBusy(true);
    try {
      const org = await post('/organizations', {
        ...data,
        contactEmail: data.contactEmail || s.data?.user?.email,
        planId: data.planId || plans.data?.[1]?.id || plans.data?.[0]?.id,
      });
      await client.invalidateQueries({ queryKey: ['session'] });
      router.push(`/org/${org.slug}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (s.isLoading) return <Loading />;
  if (!s.data?.user)
    return (
      <PublicShell>
        <div className="narrow-page">
          <h1>Your next chapter starts here.</h1>
          <p style={{ margin: '20px 0' }}>Create an account to set up your organization.</p>
          <Link className="button primary" href="/register">
            Create an account
          </Link>
        </div>
      </PublicShell>
    );
  if (!s.data.user.emailVerified)
    return (
      <PublicShell>
        <div className="narrow-page">
          <h1>One small step first.</h1>
          <p style={{ margin: '20px 0' }}>Verify your email before creating a workspace.</p>
          <Link className="button primary" href="/verify-email">
            Verify email
          </Link>
        </div>
      </PublicShell>
    );
  return (
    <PublicShell>
      <main className="narrow-page">
        <PaintedArtwork kind="onboarding" className="onboarding-artwork" />
        <span className="eyebrow">MAKE YOURSELF AT HOME</span>
        <h1>A space for your organization.</h1>
        <p style={{ marginTop: 13, fontSize: 14 }}>
          A few details now. A world of possibilities next.
        </p>
        <div className="onboarding-steps">
          <button className={step === 1 ? 'active' : ''} onClick={() => setStep(1)}>
            01 · Your organization
          </button>
          <i />
          <span className={step === 2 ? 'active' : ''}>02 · Your plan</span>
        </div>
        <form onSubmit={submit}>
          {error && <div className="auth-error">{error}</div>}
          {step === 1 ? (
            <>
              <Field label="Organization name">
                <input
                  required
                  minLength={2}
                  value={data.name}
                  onChange={(e) => {
                    field('name', e.target.value);
                    field(
                      'slug',
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-|-$/g, ''),
                    );
                  }}
                  placeholder="Forma Collective"
                />
              </Field>
              <Field
                label="Workspace address"
                hint="Your organization lives at /org/your-workspace"
              >
                <input
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  required
                  minLength={3}
                  maxLength={60}
                  value={data.slug}
                  onChange={(e) => field('slug', e.target.value)}
                />
              </Field>
              <div className="form-grid">
                <Field label="Contact email">
                  <input
                    type="email"
                    required
                    value={data.contactEmail || s.data.user.email}
                    onChange={(e) => field('contactEmail', e.target.value)}
                  />
                </Field>
                <Field label="Contact phone">
                  <input value={data.phone} onChange={(e) => field('phone', e.target.value)} />
                </Field>
              </div>
              <Field label="Industry">
                <select value={data.industry} onChange={(e) => field('industry', e.target.value)}>
                  <option value="">Choose your industry</option>
                  {[
                    'Technology',
                    'Education',
                    'Creative & professional events',
                    'Community',
                    'Corporate',
                    'Other',
                  ].map((i) => (
                    <option key={i}>{i}</option>
                  ))}
                </select>
              </Field>
              <Field label="A little about your organization">
                <textarea
                  value={data.description}
                  onChange={(e) => field('description', e.target.value)}
                  placeholder="What brings your people together?"
                />
              </Field>
              <div className="form-grid">
                <Field label="Website (optional)">
                  <input
                    type="url"
                    value={data.website}
                    onChange={(e) => field('website', e.target.value)}
                    placeholder="https://"
                  />
                </Field>
                <Field label="Timezone">
                  <select value={data.timezone} onChange={(e) => field('timezone', e.target.value)}>
                    {[
                      'Asia/Kolkata',
                      'Asia/Dubai',
                      'Europe/London',
                      'America/New_York',
                      'America/Los_Angeles',
                      'Australia/Sydney',
                    ].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="form-grid">
                <Field label="Country code">
                  <input
                    value={data.country}
                    required
                    minLength={2}
                    maxLength={2}
                    onChange={(e) => field('country', e.target.value.toUpperCase())}
                  />
                </Field>
                <Field label="Address">
                  <input value={data.address} onChange={(e) => field('address', e.target.value)} />
                </Field>
              </div>
            </>
          ) : (
            <>
              <div className="notice">
                Your 7-day free trial starts when your workspace is created. No automatic charge.
              </div>
              {plans.data?.map((p, i) => (
                <label
                  key={p.id}
                  className={`ticket-option ${(data.planId || plans.data?.[1]?.id) === p.id ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name="plan"
                    value={p.id}
                    checked={(data.planId || plans.data?.[1]?.id) === p.id}
                    onChange={() => field('planId', p.id)}
                  />
                  <div>
                    <strong>{p.name}</strong>
                    <p>
                      {p.entitlements.events} events · {p.entitlements.teamMembers} team members
                    </p>
                  </div>
                  <span>
                    {money(p.monthlyPrice)} <small>/ mo</small>
                  </span>
                </label>
              ))}
              <p className="page-note">
                After the trial, renew securely through Cashfree. Recurring billing requires
                merchant enablement and a separate payment mandate.
              </p>
            </>
          )}
          <div className="form-actions">
            {step === 2 && (
              <button type="button" className="button secondary" onClick={() => setStep(1)}>
                Back
              </button>
            )}
            <Submit pending={busy}>
              {step === 1 ? 'Choose your plan' : 'Create workspace & start trial'}
            </Submit>
          </div>
        </form>
      </main>
    </PublicShell>
  );
}
