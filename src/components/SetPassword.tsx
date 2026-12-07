'use client';

import React, { useState } from 'react';
import { KeyRound, CheckCircle2 } from 'lucide-react';
import type { ClinicStore } from '@/lib/clinic-store';

/**
 * Everyone who signs in with an email code arrives without a password.
 *
 * A doctor invited by the owner proves they own the mailbox, gets a session, and
 * can use the app — but nothing ever sets a password, so the next device has to
 * repeat the whole email round trip. Worse, if mail to that address breaks they
 * are locked out of their own clinic with no way back in.
 *
 * This card closes that hole. It is deliberately available to every member, not
 * just the owner, because the person who needs it is the doctor.
 */
export default function SetPassword({
  store,
  email,
  onDone,
}: {
  store: ClinicStore;
  email: string | null;
  onDone: (message: string) => void;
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
    setPassword('');
    setConfirm('');
    setSaved(true);
  }

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
      <div className="flex items-center gap-2">
        <KeyRound className="w-4 h-4 text-slate-500" />
        <h3 className="font-bold text-slate-900">Sign-in password</h3>
      </div>

      <p className="text-xs text-slate-500 leading-relaxed">
        You are signed in{email ? <> as <strong>{email}</strong></> : null}. Setting a password
        lets you sign in on any device without waiting for an email code each time.
      </p>

      {saved ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>
            Password set. Use your email and this password to sign in on any device from now on.
          </span>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600">New password</label>
            <div className="relative mt-1">
              <input
                type={show ? 'text' : 'password'}
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="new-password"
                minLength={6}
                placeholder="at least 6 characters"
                className="w-full px-3 py-2 pr-14 border border-slate-200 rounded-xl text-sm"
              />
              <button
                type="button"
                onClick={() => setShow(v => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-slate-500 hover:text-slate-900"
              >
                {show ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600">Confirm password</label>
            <input
              type={show ? 'text' : 'password'}
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              autoComplete="new-password"
              minLength={6}
              placeholder="type it again"
              className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
            />
          </div>

          {error && <p className="text-xs text-rose-600">{error}</p>}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold disabled:opacity-60"
          >
            {busy ? 'Saving…' : 'Set password'}
          </button>
        </form>
      )}

      <button
        onClick={() => {
          setSaved(false);
          onDone('Password updated. Sign in with it on your next device.');
        }}
        className="w-full text-center text-[11px] font-medium text-slate-400 hover:text-slate-700"
      >
        Done
      </button>
    </div>
  );
}
