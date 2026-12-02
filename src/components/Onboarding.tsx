'use client';

import React, { useState } from 'react';
import { Building2, LogOut, RefreshCw } from 'lucide-react';
import type { ClinicStore } from '@/lib/clinic-store';

export default function Onboarding({
  store,
  email,
  onDone,
  onSignOut,
}: {
  store: ClinicStore;
  email: string;
  onDone: () => Promise<void> | void;
  onSignOut: () => void;
}) {
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [reviewUrl, setReviewUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setCreated(null);

    const { error, clinicId } = await store.createClinic({ name, address, phone, reviewUrl });
    setBusy(false);

    if (error) {
      setError(error);
      return;
    }

    setCreated(clinicId ?? 'ok');
    await onDone();

    // The clinic was created, but if the app still cannot see it the read path
    // is broken (RLS/policy) — say so instead of leaving a silent blank screen.
    const rows = await store.listClinics();
    if (rows.length === 0) {
      setError(
        'Clinic ban gayi, par load nahi ho rahi. "Reload" dabayein — phir bhi na aaye to RLS policy check karni hogi.'
      );
    }
  }

  /** Re-read the clinic list (covers a slow/partial first load). */
  async function retry() {
    setChecking(true);
    setError(null);
    await onDone();
    setChecking(false);
    const rows = await store.listClinics();
    if (rows.length === 0) {
      setError(
        'Abhi bhi koi clinic nahi mili. Agar aap owner ho to "Create clinic" se nayi banayein; agar staff ho to owner se access maangein.'
      );
    }
  }

  return (
    <div className="glass-bg grid min-h-dvh w-full place-items-center p-4">
      <div className="w-full max-w-lg">
        <div className="mb-4 flex items-center justify-between text-xs text-slate-300">
          <span className="truncate">{email}</span>
          <button onClick={onSignOut} className="flex items-center gap-1 hover:text-white">
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>

        <form
          onSubmit={create}
          className="space-y-4 rounded-2xl border border-white/15 bg-white/10 p-5 shadow-2xl backdrop-blur-xl"
        >
          <div className="flex items-center gap-2 text-white">
            <Building2 className="w-5 h-5 text-emerald-300" />
            <div>
              <h1 className="font-bold">Apni clinic set up karein</h1>
              <p className="text-xs text-slate-300">
                Aap owner banenge. Baad me reception aur doctors ko access de sakte hain.
              </p>
            </div>
          </div>

          <Field label="Clinic name">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="City Care Multi-Specialty Clinic"
              className={inputCls}
            />
          </Field>
          <Field label="Address">
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Station Road, Civil Lines"
              className={inputCls}
            />
          </Field>
          <Field label="Phone">
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className={inputCls}
            />
          </Field>
          <Field label="Google review link (WhatsApp me jayega)">
            <input
              value={reviewUrl}
              onChange={(e) => setReviewUrl(e.target.value)}
              placeholder="https://g.page/r/..."
              className={inputCls}
            />
          </Field>

          {error && (
            <p className="rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-2 text-sm text-rose-100">
              {error}
            </p>
          )}
          {created && !error && (
            <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2 text-sm text-emerald-100">
              Clinic ban gayi! Queue khul rahi hai…
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-blue-600 py-2.5 font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
          >
            {busy ? 'Creating…' : 'Create clinic'}
          </button>
        </form>

        <div className="mt-3 flex items-center justify-center gap-4 text-[11px] text-slate-300">
          <button
            onClick={() => void retry()}
            className="flex items-center gap-1 hover:text-white"
            disabled={checking}
          >
            <RefreshCw className={`h-3 w-3 ${checking ? 'animate-spin' : ''}`} />
            Clinic already exists? Reload
          </button>
        </div>
      </div>
    </div>
  );
}

const inputCls =
  'w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm text-white placeholder:text-slate-400 outline-none focus:border-emerald-300';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm text-slate-200">
      <span className="mb-1 block font-medium">{label}</span>
      {children}
    </label>
  );
}
