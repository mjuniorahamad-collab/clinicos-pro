'use client';

import React, { useState } from 'react';
import { Building2, LogOut } from 'lucide-react';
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

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await store.createClinic({ name, address, phone, reviewUrl });
    setBusy(false);
    if (error) {
      setError(error);
      return;
    }
    await onDone();
  }

  return (
    <div className="glass-bg min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        <div className="mb-4 flex items-center justify-between text-xs text-slate-300">
          <span className="truncate">{email}</span>
          <button onClick={onSignOut} className="flex items-center gap-1 hover:text-white">
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>

        <form
          onSubmit={create}
          className="bg-white/10 border border-white/15 backdrop-blur-xl rounded-2xl p-5 space-y-4 shadow-2xl"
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
            <p className="rounded-xl bg-rose-500/20 border border-rose-400/40 px-3 py-2 text-sm text-rose-100">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 py-2.5 font-semibold text-white transition disabled:opacity-60"
          >
            {busy ? 'Creating…' : 'Create clinic'}
          </button>
        </form>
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
