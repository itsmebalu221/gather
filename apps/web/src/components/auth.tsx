'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { api, post, setCsrf, type Session } from '@/lib/api';
import { Logo, Field, Submit } from './ui';
import { PaintedArtwork } from './consumer/painted-art';
import { useSession, useToast } from './providers';
const schema = z.object({
  name: z.string().optional(),
  email: z.string().optional(),
  password: z.string().optional(),
});
export function AuthForm({ mode }: { mode: string }) {
  const [error, setError] = useState(''),
    [success, setSuccess] = useState(''),
    [busy, setBusy] = useState(false);
  const router = useRouter(),
    params = useSearchParams(),
    client = useQueryClient(),
    s = useSession(),
    toast = useToast();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema) });
  const titles: Record<string, [string, string]> = {
    login: ['Welcome back.', 'Good to have you here. Let’s pick up where you left off.'],
    register: [
      'Make room for possibility.',
      'Your next great experience starts with a simple hello.',
    ],
    'forgot-password': [
      'Let’s get you back in.',
      'Enter your email and we’ll send a link to reset your password.',
    ],
    'reset-password': ['A fresh start.', 'Choose a new password for your Gather account.'],
    'verify-email': [
      'One small step.',
      'Verify your email to book experiences and create your workspace.',
    ],
  };
  const [title, description] = titles[mode] || titles.login;
  async function submit(data: z.infer<typeof schema>) {
    setError('');
    setBusy(true);
    try {
      if (mode === 'login' || mode === 'register') {
        if (mode === 'register' && (!data.password || data.password.length < 12))
          throw new Error('Use a password with at least 12 characters.');
        if (mode === 'register' && (!data.name || data.name.trim().length < 2))
          throw new Error('Enter your full name.');
        const response = await post(`/auth/${mode}`, data);
        setCsrf(response.csrfToken);
        await client.invalidateQueries({ queryKey: ['session'] });
        if (mode === 'register') {
          router.push('/verify-email');
          return;
        }
        const session = await api<Session>('/auth/session');
        client.setQueryData(['session'], session);
        const next = params.get('next');
        router.push(
          next && next.startsWith('/') && !next.startsWith('//')
            ? next
            : session.user?.isSuperAdmin
              ? '/admin'
              : session.memberships[0]
                ? `/org/${session.memberships[0].organization.slug}`
                : '/app',
        );
      } else if (mode === 'forgot-password') {
        const r = await post('/auth/forgot-password', { email: data.email });
        setSuccess(r.message);
      } else if (mode === 'reset-password') {
        if (!data.password || data.password.length < 12)
          throw new Error('Use a password with at least 12 characters.');
        await post('/auth/reset-password', { token: params.get('token'), password: data.password });
        setSuccess('Password updated. You can sign in now.');
      } else {
        const token = params.get('token');
        if (token) {
          await post('/auth/verify-email', { token });
          await client.invalidateQueries({ queryKey: ['session'] });
          setSuccess('Your email is verified. You’re ready for what’s next.');
        } else {
          await post('/auth/resend-verification');
          setSuccess('A fresh verification link is on its way. Check your inbox.');
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-shell">
      <aside className="auth-visual">
        <Link href="/">
          <Logo />
        </Link>
        <h2>
          Good things
          <br />
          happen
          <br />
          <em>together.</em>
        </h2>
        <p>One place for your ideas, your people, and your next great experience.</p>
        <PaintedArtwork kind="onboarding" className="auth-painted-art" />
        <span className="auth-visual-footer">THOUGHTFULLY MADE. FOR MEANINGFUL MOMENTS.</span>
      </aside>
      <main className="auth-form-side">
        <div className="auth-form">
          <span className="eyebrow">YOUR SPACE AT GATHER</span>
          <h1>{title}</h1>
          <p>{description}</p>
          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}
          {success ? (
            <>
              <div className="notice">{success}</div>
              <Link
                className="button primary"
                href={
                  mode === 'verify-email' && s.data?.user?.emailVerified ? '/onboarding' : '/login'
                }
              >
                {mode === 'verify-email' && s.data?.user?.emailVerified
                  ? 'Create your workspace'
                  : 'Continue to sign in'}
              </Link>
            </>
          ) : (
            <form onSubmit={handleSubmit(submit)}>
              {mode === 'register' && (
                <Field label="Full name">
                  <input
                    {...register('name')}
                    placeholder="Alex Morgan"
                    autoComplete="name"
                    required
                    minLength={2}
                  />
                </Field>
              )}
              {['register', 'login', 'forgot-password'].includes(mode) && (
                <Field label="Email address">
                  <input
                    {...register('email')}
                    type="email"
                    placeholder="you@company.com"
                    autoComplete="email"
                    required
                  />
                </Field>
              )}
              {['register', 'login', 'reset-password'].includes(mode) && (
                <Field
                  label={mode === 'reset-password' ? 'New password' : 'Password'}
                  hint={
                    mode !== 'login' ? 'At least 12 characters. Make it uniquely yours.' : undefined
                  }
                >
                  <input
                    {...register('password')}
                    type="password"
                    placeholder={mode === 'login' ? 'Your password' : 'Choose a strong password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                    minLength={mode === 'login' ? 1 : 12}
                  />
                </Field>
              )}
              {mode === 'login' && (
                <div className="auth-form-top-link">
                  <Link href="/forgot-password">Forgot password?</Link>
                </div>
              )}
              <Submit pending={busy}>
                {mode === 'login'
                  ? 'Sign in'
                  : mode === 'register'
                    ? 'Create your account'
                    : mode === 'forgot-password'
                      ? 'Send reset link'
                      : mode === 'reset-password'
                        ? 'Set new password'
                        : params.get('token')
                          ? 'Verify my email'
                          : 'Resend verification email'}
              </Submit>
            </form>
          )}
          {['register', 'login'].includes(mode) && (
            <div className="auth-subtext">
              {mode === 'login' ? 'New around here?' : 'Already have a space here?'}{' '}
              <Link href={mode === 'login' ? '/register' : '/login'}>
                {mode === 'login' ? 'Create an account' : 'Sign in'}
              </Link>
            </div>
          )}
          {mode === 'login' && process.env.NODE_ENV === 'development' && (
            <div className="demo-hint">
              Local demo: owner@gather.local
              <br />
              Password: GatherDemo!2026
            </div>
          )}
          {mode === 'verify-email' && (
            <p className="page-note">
              Use the link in your email. In local development, the worker saves emails to the
              private .local/mail directory.
            </p>
          )}
          <div className="auth-subtext" style={{ marginTop: 35 }}>
            <Link href="/events">Discover experiences</Link>
          </div>
        </div>
      </main>
    </div>
  );
}
