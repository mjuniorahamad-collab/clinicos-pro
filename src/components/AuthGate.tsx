'use client';

import React, { useState } from 'react';
import { Activity, ShieldCheck, Stethoscope, Users } from 'lucide-react';
import type { ClinicStore } from '@/lib/clinic-store';

export default function AuthGate({ store }: { store: ClinicStore }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    if (mode === 'signup') {
      const { error, needsConfirm } = await store.signUp(email, password);
      if (error) setError(error);
      else if (needsConfirm) {
        setNotice('Account created. Email confirm karein, phir sign in karein.');
        setMode('signin');
      }
    } else {
      const { error } = await store.signIn(email, password);
      if (error) setError(error);
    }
    setBusy(false);
  }

  return (
    <div className="glass-bg min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-4xl grid md:grid-cols-2 gap-6 items-center">
        {/* pitch */}
        <div className="hidden md:block pr-4">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-11 h-11 rounded-2xl bg-blue-600 grid place-items-center shadow-lg shadow-blue-600/30">
              <Activity className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">ClinicOS Pro</h1>
              <p className="text-xs text-slate-300">Multi-doctor OPD, live on every device</p>
            </div>
          </div>
          <ul className="space-y-3 text-sm text-slate-200">
            <li className="flex items-start gap-2">
              <Stethoscope className="w-4 h-4 mt-0.5 text-emerald-300" />
              Reception me token, doctor ke room me wahi queue — turant sync.
            </li>
            <li className="flex items-start gap-2">
              <Users className="w-4 h-4 mt-0.5 text-emerald-300" />
              Owner, reception aur doctors ke liye alag access.
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 mt-0.5 text-emerald-300" />
              Patient data sirf clinic ke signed-in staff ko dikhta hai.
            </li>
          </ul>
        </div>

        {/* form */}
        <form
          onSubmit={submit}
          className="bg-white/10 border border-white/15 backdrop-blur-xl rounded-2xl p-5 space-y-4 shadow-2xl"
        >
          <div className="flex rounded-xl bg-black/25 p-1 text-sm">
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
                  mode === m ? 'bg-white/90 text-slate-900' : 'text-slate-300'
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

          <label className="block text-sm text-slate-200">
            <span className="mb-1 block font-medium">Password</span>
            <input
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-white placeholder:text-slate-400 outline-none focus:border-emerald-300"
            />
          </label>

          {error && (
            <p className="rounded-xl bg-rose-500/20 border border-rose-400/40 px-3 py-2 text-sm text-rose-100">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-2 text-sm text-emerald-100">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-blue-600 hover:bg-blue-500 py-2.5 font-semibold text-white transition disabled:opacity-60"
          >
            {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </button>

          <p className="text-center text-[11px] text-slate-400">
            Staff only. Clinic owner aapke email ko access de sakta hai.
          </p>
        </form>
      </div>
    </div>
  );
}
