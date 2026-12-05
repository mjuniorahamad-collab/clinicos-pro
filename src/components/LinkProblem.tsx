'use client';

import React, { useState } from 'react';
import { AlertTriangle, Mail, RotateCcw } from 'lucide-react';
import type { ClinicStore } from '@/lib/clinic-store';

/**
 * Supabase reports a rejected email link by redirecting back to the app with the
 * reason in the URL fragment, not by returning an error to the code that sent
 * the mail. Without this screen the user sees a login form that silently ignores
 * them, which reads as "the app is broken".
 *
 * `otp_expired` is also what a link looks like once something has *already spent*
 * it. Corporate mail gateways (Outlook Safe Links, Mimecast, Proofpoint) fetch
 * every URL in an inbound message to check it, and a Supabase auth link is a
 * single-use credential — fetching it redeems it. The user then clicks a link
 * that was valid seconds earlier and gets "expired".
 *
 * The fix for that is a doc change as much as a code change: the email template
 * should carry the six-digit {{ .Token }} as well, because a scanner can open a
 * URL but cannot type a code. This screen explains the situation and offers a
 * resend so a spent link is never a dead end.
 */

type Reason = 'expired' | 'denied';

function readReason(): Reason | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.hash.slice(1) || window.location.search.slice(1);
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  const code = params.get('error_code') ?? '';
  const description = params.get('error_description') ?? '';
  if (code === 'otp_expired' || /expired|invalid/i.test(description)) return 'expired';
  if (params.get('error')) return 'denied';
  return null;
}

export default function LinkProblem({
  store,
  onDismiss,
}: {
  store: ClinicStore;
  onDismiss: () => void;
}) {
  const [reason, setReason] = useState<Reason | null>(readReason);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!reason) return null;

  function dismiss() {
    // Clear the fragment so a reload does not resurrect this screen.
    window.history.replaceState(null, '', window.location.pathname);
    setReason(null);
    onDismiss();
  }

  async function resend(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!email.trim()) {
      setError('Enter the email address the link was sent to.');
      return;
    }
    setBusy(true);
    const { error: sendError } = await store.resetPassword(email.trim());
    setBusy(false);
    if (sendError) {
      setError(sendError);
      return;
    }
    setSent(true);
  }

  return (
    <div className="glass-bg grid min-h-dvh w-full place-items-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-white/10 p-6 shadow-2xl backdrop-blur-xl">
        <div className="mb-3 flex items-center gap-2 text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <h1 className="font-bold">That link cannot be used</h1>
        </div>

        <p className="text-sm leading-relaxed text-slate-200">
          {reason === 'expired'
            ? 'The link has either expired, already been clicked once, or was opened by your email provider\u2019s security scanner before it reached you. Sign-in links work only one time.'
            : 'The link was rejected. Sign-in links work only one time and expire after an hour.'}
        </p>

        <div className="mt-4 rounded-xl border border-white/20 bg-white/5 p-3 text-sm leading-relaxed text-slate-200">
          <strong className="text-white">The email also contains a six-digit code.</strong> Type
          it on the sign-in screen instead of clicking the link — that works even after the link
          has been spent.
        </div>

        {sent ? (
          <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-3 text-sm text-emerald-100">
            A new link is on its way to <strong>{email}</strong>. Open it as soon as it arrives,
            and check the spam folder if it does not appear within a few minutes.
          </div>
        ) : (
          <form onSubmit={resend} className="mt-4 space-y-3">
            <label className="block text-xs font-medium text-slate-300">
              Send a fresh link to
            </label>
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-white/30"
            />
            {error && <p className="text-xs text-rose-300">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-2.5 text-sm font-semibold text-slate-900 disabled:opacity-60"
            >
              {busy ? <RotateCcw className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
              {busy ? 'Sending\u2026' : 'Send a new link'}
            </button>
          </form>
        )}

        <button
          onClick={dismiss}
          className="mt-4 w-full rounded-xl border border-white/20 py-2.5 text-sm font-medium text-slate-200 hover:bg-white/10"
        >
          Back to sign in
        </button>
      </div>
    </div>
  );
}
