'use client';

import React, { useState } from 'react';
import { Activity, ShieldCheck, Stethoscope, Users } from 'lucide-react';
import type { ClinicStore } from '@/lib/clinic-store';

type Mode = 'signin' | 'signup' | 'forgot' | 'code';

export default function AuthGate({ store }: { store: ClinicStore }) {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Six-digit code from an auth email, and what kind of email sent it. */
  const [code, setCode] = useState('');
  const [codeType] = useState<'email' | 'recovery'>('email');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    if (mode === 'code') {
      if (!email.trim() || !code.trim()) {
        setError('Enter your email and the six-digit code from the email.');
        setBusy(false);
        return;
      }
      const { error: codeError } = await store.verifyEmailCode(email, code, codeType);
      setBusy(false);
      if (codeError) {
        setError(friendly(codeError));
        return;
      }
      // On success the auth listener takes over and swaps in the app.
      return;
    }

    if (mode === 'forgot') {
      if (!email.trim()) {
        setError('Enter your email first, then tap "Send reset link".');
        setBusy(false);
        return;
      }
      const { error: resetError, sent } = await store.resetPassword(email);
      setBusy(false);
      if (resetError) {
        setError(friendly(resetError));
        return;
      }
      if (sent) {
        setNotice('Reset link sent. Check your inbox (and the spam folder).');
        setMode('signin');
      }
      return;
    }

    if (mode === 'signup') {
      const { error, needsConfirm } = await store.signUp(email, password);
      if (error) {
        setError(friendly(error));
      } else if (needsConfirm) {
        setNotice('Account created. Confirm your email, then sign in.');
        setMode('signin');
      }
      setBusy(false);
      return;
    }

    const { error } = await store.signIn(email, password);
    if (error) {
      // Most common trap: no account exists yet for this email.
      setError(friendly(error));
      setMode('signup');
      setNotice(
        'No account found for this email — the "Create account" tab is now open. Use the same email and password to sign up; confirmation is automatic, so you can sign in right away.'
      );
    }
    setBusy(false);
  }

  return (
    // min-h-dvh + place-items-center + explicit grid: the card is always centred,
    // even though the legacy /styles.css sets !important heights and backgrounds.
    <div className="glass-bg grid min-h-dvh w-full place-items-center p-4">
      <div className="w-full max-w-[26rem]">
        {/* brand — always visible, also on mobile */}
        <div className="mb-5 flex items-center justify-center gap-3 text-center">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-600 shadow-lg shadow-blue-600/30">
            <Activity className="h-6 w-6 text-white" />
          </div>
          <div className="text-left">
            <h1 className="text-lg font-bold leading-tight text-white">ClinicOS Pro</h1>
            <p className="text-[11px] text-slate-300">Multi-doctor OPD, live on every device</p>
          </div>
        </div>

        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-white/15 bg-white/10 p-5 shadow-2xl backdrop-blur-xl"
        >
          <div className={`flex rounded-xl bg-black/25 p-1 text-sm ${mode === 'forgot' || mode === 'code' ? 'hidden' : ''}`}>
            {(['signin', 'signup'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setError(null);
                  setNotice(null);
                }}
                className={`flex-1 rounded-lg py-1.5 font-semibold transition ${
                  mode === m ? 'bg-white/90 text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                {m === 'signin' ? 'Sign in' : 'Create account'}
              </button>
            ))}
          </div>

          <label className="block text-sm text-slate-200">
            <span className="mb-1 block font-medium">Email</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="reception@clinic.com"
              className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-white placeholder:text-slate-400 outline-none focus:border-emerald-300"
            />
          </label>

          <label className={`block text-sm text-slate-200 ${mode === 'forgot' || mode === 'code' ? 'hidden' : ''}`}>
            <span className="mb-1 block font-medium">Password</span>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required={mode !== 'forgot'}
                minLength={6}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="at least 6 characters"
                className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 pr-16 text-white placeholder:text-slate-400 outline-none focus:border-emerald-300"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </label>

          {mode === 'code' && (
            <>
              <label className="block text-sm text-slate-200">
                <span className="mb-1 block font-medium">Six-digit code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={10}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 tracking-[0.3em] text-white placeholder:tracking-normal placeholder:text-slate-400 outline-none focus:border-emerald-300"
                />
              </label>
              <p className="text-[11px] leading-relaxed text-slate-400">
                The code is in the same email as the link. Typing it works even when the link
                says it has expired, because your email provider may open links before you do.
              </p>
            </>
          )}

          {error && (
            <p className="rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-2 text-sm text-rose-100">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2 text-sm text-emerald-100">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-blue-600 py-2.5 font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
          >
            {busy
              ? 'Please wait…'
              : mode === 'signin'
                ? 'Sign in'
                : mode === 'signup'
                  ? 'Create account'
                  : mode === 'code'
                    ? 'Continue'
                    : 'Send reset link'}
          </button>

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'forgot' || mode === 'code' ? 'signin' : 'forgot');
                setError(null);
                setNotice(null);
              }}
              className="text-[11px] font-semibold text-slate-300 underline-offset-2 hover:text-white hover:underline"
            >
              {mode === 'forgot' || mode === 'code' ? 'Back to sign in' : 'Forgot password?'}
            </button>
            {mode !== 'code' && (
              <button
                type="button"
                onClick={() => {
                  setMode('code');
                  setError(null);
                  setNotice(null);
                }}
                className="text-[11px] font-semibold text-slate-300 underline-offset-2 hover:text-white hover:underline"
              >
                Have a code from an email?
              </button>
            )}
          </div>

          <div className="space-y-1 text-center text-[11px] leading-relaxed text-slate-400">
            <p>First time here? Create an account from the &quot;Create account&quot; tab.</p>
            <p className="flex items-center justify-center gap-1">
              <ShieldCheck className="h-3 w-3" /> Data is visible only to this clinic&apos;s signed-in staff
            </p>
          </div>
        </form>

        <div className="mt-4 grid grid-cols-2 gap-2 text-[11px] text-slate-300">
          <div className="flex items-start gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2">
            <Stethoscope className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
            One reception token = the same queue in the doctor&apos;s room
          </div>
          <div className="flex items-start gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-2">
            <Users className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
            Owner, reception and doctors each get their own access
          </div>
        </div>
      </div>
    </div>
  );
}

/** Turn Supabase's raw messages into something a clinic receptionist can act on. */
function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) {
    return 'Incorrect email or password. If you have not signed up yet, use the "Create account" tab.';
  }
  if (m.includes('email not confirmed')) {
    return 'Email not confirmed. Open the confirmation link, or ask the administrator to enable auto-confirm.';
  }
  if (m.includes('already registered') || m.includes('already been registered')) {
    return 'This email is already registered — use the "Sign in" tab.';
  }
  if (m.includes('password should be at least')) {
    return 'Password must be at least 6 characters.';
  }
  if (m.includes('rate limit') || m.includes('too many')) {
    return 'Too many attempts. Try again in a minute or two.';
  }
  return message;
}
