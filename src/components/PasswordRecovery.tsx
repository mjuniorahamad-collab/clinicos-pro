'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { ClinicStore } from '@/lib/clinic-store';

/**
 * Shown when the user arrives from a password-reset email.
 *
 * The reset link lands with a temporary recovery session, so the app would
 * otherwise treat the user as signed in and drop them into the dashboard —
 * leaving them with the password they had forgotten. This takes priority over
 * every other screen until a new password is set (or they cancel).
 */
export default function PasswordRecovery({
  store,
  onDone,
}: {
  store: ClinicStore;
  onDone: () => void;
}) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // Give the user a moment to read the success message before leaving.
  useEffect(() => {
    if (!saved) return;
    const id = setTimeout(onDone, 1400);
    return () => clearTimeout(id);
  }, [saved, onDone]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError('Password kam se kam 6 characters ka hona chahiye.');
      return;
    }
    if (password !== confirm) {
      setError('Dono password match nahi kar rahe.');
      return;
    }

    setBusy(true);
    const { error: updateError } = await store.updatePassword(password);
    if (updateError) {
      setBusy(false);
      setError(updateError);
      return;
    }

    // Drop the recovery session so the new password is actually exercised.
    await store.signOut();
    setBusy(false);
    setSaved(true);
  }

  return (
    <div className="glass-bg grid min-h-dvh w-full place-items-center p-4">
      <div className="w-full max-w-[26rem]">
        <div className="mb-5 flex items-center justify-center gap-3 text-center">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-600 shadow-lg shadow-emerald-600/30">
            <ShieldCheck className="h-6 w-6 text-white" />
          </div>
          <div className="text-left">
            <h1 className="text-lg font-bold leading-tight text-white">Naya password set karein</h1>
            <p className="text-[11px] text-slate-300">Reset link verify ho gaya</p>
          </div>
        </div>

        <form
          onSubmit={submit}
          className="space-y-4 rounded-2xl border border-white/15 bg-white/10 p-5 shadow-2xl backdrop-blur-xl"
        >
          {saved ? (
            <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2 text-sm text-emerald-100">
              Password set ho gaya. Ab naye password se sign in karein…
            </p>
          ) : (
            <>
              <label className="block text-sm text-slate-200">
                <span className="mb-1 block font-medium">New password</span>
                <input
                  type={show ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="kam se kam 6 characters"
                  className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-white placeholder:text-slate-400 outline-none focus:border-emerald-300"
                />
              </label>

              <label className="block text-sm text-slate-200">
                <span className="mb-1 block font-medium">Confirm new password</span>
                <input
                  type={show ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="dobara likhein"
                  className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-white placeholder:text-slate-400 outline-none focus:border-emerald-300"
                />
              </label>

              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
                Password dikhayein
              </label>

              {error && (
                <p className="rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-2 text-sm text-rose-100">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-emerald-600 py-2.5 font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
              >
                {busy ? 'Saving…' : 'Password save karein'}
              </button>

              <button
                type="button"
                onClick={async () => {
                  await store.signOut();
                  onDone();
                }}
                className="w-full text-center text-[11px] font-semibold text-slate-300 underline-offset-2 hover:text-white hover:underline"
              >
                Cancel karein aur sign in karein
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
