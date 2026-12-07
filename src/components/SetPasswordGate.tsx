'use client';

import React, { useState } from 'react';
import { Activity, KeyRound, CheckCircle2 } from 'lucide-react';
import type { ClinicStore } from '@/lib/clinic-store';

/**
 * Shown once, the first time an account with no password gets in.
 *
 * Doctors arrive through an emailed sign-in link or code. That proves they own
 * the mailbox, but it leaves them unable to sign in on a second device without
 * another email — and locked out entirely if mail to that address stops. The
 * Settings card fixes that only if they happen to find it, so this asks up
 * front, while they are already here and it costs one step.
 *
 * Guests and existing accounts with a password never see it.
 */
export default function SetPasswordGate({
  store,
  email,
  onDone,
  onSkip,
}: {
  store: ClinicStore;
  email: string;
  onDone: () => void;
  onSkip: () => void;
}) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }

    setBusy(true);
    const { error: saveError } = await store.updatePassword(password);
    setBusy(false);
    if (saveError) {
      setError(saveError);
      return;
    }
    setSaved(true);
    // Let the confirmation breathe before handing over to the dashboard.
    setTimeout(onDone, 1200);
  }

  return (
    <div className="glass-bg grid min-h-dvh w-full place-items-center p-4">
      <div className="w-full max-w-[26rem]">
        <div className="mb-5 flex items-center justify-center gap-3 text-center">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-600 shadow-lg shadow-blue-600/30">
            <Activity className="h-6 w-6 text-white" />
          </div>
          <div className="text-left">
            <h1 className="text-lg font-bold leading-tight text-white">ClinicOS Pro</h1>
            <p className="text-[11px] text-slate-300">One last step</p>
          </div>
        </div>

        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-white/15 bg-white/10 p-5 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-center gap-2 text-white">
            <KeyRound className="h-4 w-4 text-emerald-300" />
            <h2 className="font-semibold">Set your password</h2>
          </div>

          <p className="text-[13px] leading-relaxed text-slate-200">
            You are signed in as <strong className="text-white">{email}</strong>. Set a password
            now so you can sign in on any other device — laptop, tablet, a second phone — without
            waiting for an email each time.
          </p>

          {saved ? (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2 text-sm text-emerald-100">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Password saved. Taking you to your dashboard…</span>
            </div>
          ) : (
            <>
              <label className="block text-sm text-slate-200">
                <span className="mb-1 block font-medium">New password</span>
                <div className="relative">
                  <input
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    autoComplete="new-password"
                    minLength={6}
                    placeholder="at least 6 characters"
                    className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 pr-16 text-white placeholder:text-slate-400 outline-none focus:border-emerald-300"
                  />
                  <button
                    type="button"
                    onClick={() => setShow(v => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
                  >
                    {show ? 'Hide' : 'Show'}
                  </button>
                </div>
              </label>

              <label className="block text-sm text-slate-200">
                <span className="mb-1 block font-medium">Confirm password</span>
                <input
                  type={show ? 'text' : 'password'}
                  value={confirm}
                  onChange={e => setConfirm(e.target.value)}
                  autoComplete="new-password"
                  minLength={6}
                  placeholder="type it again"
                  className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-white placeholder:text-slate-400 outline-none focus:border-emerald-300"
                />
              </label>

              {error && (
                <p className="rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-2 text-sm text-rose-100">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-blue-600 py-2.5 font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
              >
                {busy ? 'Saving…' : 'Save password and continue'}
              </button>

              <button
                type="button"
                onClick={onSkip}
                className="w-full text-center text-[11px] font-semibold text-slate-300 underline-offset-2 hover:text-white hover:underline"
              >
                Skip for now — I will stay signed in on this device
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
