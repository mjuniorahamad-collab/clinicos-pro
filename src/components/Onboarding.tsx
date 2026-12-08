'use client';

import React, { useState } from 'react';
import { Building2, LogOut, RefreshCw, Stethoscope } from 'lucide-react';
import type { ClinicStore } from '@/lib/clinic-store';
import { COUNCILS, regNoPlaceholder } from '@/lib/councils';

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
  // Most clinics that sign up are one doctor working alone. Asking for the
  // prescriber details here means they never have to go to "Doctors & Staff"
  // and add themselves before their first token.
  const [isDoctor, setIsDoctor] = useState(true);
  const [doctorName, setDoctorName] = useState('');
  const [qualification, setQualification] = useState('');
  const [council, setCouncil] = useState(COUNCILS[0]);
  const [regNo, setRegNo] = useState('');
  const [specialty, setSpecialty] = useState('General OPD');
  const [fee, setFee] = useState('300');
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

    if (error) {
      setBusy(false);
      setError(error);
      return;
    }

    // The clinic must exist before a doctor row can point at it. A failure here
    // is reported but does not undo the clinic: the dashboard has a card that
    // adds the same record later.
    if (clinicId && isDoctor) {
      const parsedFee = Number(fee);
      const { error: docError } = await store.addDoctor(clinicId, {
        name: doctorName.trim() || 'Doctor',
        specialty: specialty.trim() || 'General OPD',
        qualification: qualification.trim(),
        regNo: regNo.trim(),
        council,
        // The login email is the doctor's email, so signing in later opens their
        // own desk instead of the front desk.
        email,
        phone,
        fee: Number.isFinite(parsedFee) ? Math.max(0, Math.round(parsedFee)) : 300,
      });
      if (docError) {
        setBusy(false);
        setError(
          `Clinic created, but the doctor record could not be saved (${docError}). Add yourself under Doctors & Staff.`
        );
        await onDone();
        return;
      }
    }

    setBusy(false);

    setCreated(clinicId ?? 'ok');
    await onDone();

    // The clinic was created, but if the app still cannot see it the read path
    // is broken (RLS/policy) — say so instead of leaving a silent blank screen.
    const rows = await store.listClinics();
    if (rows.length === 0) {
      setError(
        'Clinic created, but it is not loading. Tap "Reload" — if it still does not appear, the RLS policy needs checking.'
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
        'No clinic found yet. If you are the owner, create one with "Create clinic"; if you are staff, ask the owner for access.'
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
              <h1 className="font-bold">Set up your clinic</h1>
              <p className="text-xs text-slate-300">
                You will be the owner. Reception and other doctors can be added later.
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
              placeholder="12 Station Road, Civil Lines"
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

          <div className="rounded-xl border border-white/15 bg-white/5 p-3 space-y-3">
            <label className="flex items-start gap-2 text-sm text-white">
              <input
                type="checkbox"
                checked={isDoctor}
                onChange={(e) => setIsDoctor(e.target.checked)}
                className="mt-0.5"
              />
              <span className="flex items-center gap-1.5">
                <Stethoscope className="h-4 w-4 text-emerald-300" />
                <span>
                  I am the doctor here
                  <span className="block text-[11px] font-normal text-slate-300">
                    One-person clinic? This makes you the prescriber, so tokens and consultations
                    both work from your own dashboard. Uncheck if another doctor will join.
                  </span>
                </span>
              </span>
            </label>

            {isDoctor && (
              <div className="space-y-2">
                <Field label="Your name (as printed on the prescription)">
                  <input
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    placeholder="Dr. Mubeen Ahmad"
                    className={inputCls}
                  />
                </Field>
                <Field label="Qualifications">
                  <input
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                    placeholder="MBBS, MD (General Medicine)"
                    className={inputCls}
                  />
                </Field>
                <Field label="State Medical Council">
                  <select
                    value={council}
                    onChange={(e) => setCouncil(e.target.value)}
                    className={inputCls}
                  >
                    {COUNCILS.map((c) => (
                      <option key={c} value={c} className="text-slate-900">
                        {c}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Registration number">
                    <input
                      value={regNo}
                      onChange={(e) => setRegNo(e.target.value)}
                      placeholder={regNoPlaceholder(council)}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="OPD fee (₹)">
                    <input
                      type="number"
                      value={fee}
                      onChange={(e) => setFee(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                </div>
                <Field label="Specialty">
                  <input
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    placeholder="General Physician"
                    className={inputCls}
                  />
                </Field>
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-2 text-sm text-rose-100">
              {error}
            </p>
          )}
          {created && !error && (
            <p className="rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-2 text-sm text-emerald-100">
              Clinic created! Opening your queue…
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
