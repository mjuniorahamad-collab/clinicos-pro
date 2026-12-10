'use client';

import type { SupabaseClient, User } from '@supabase/supabase-js';
import { supabaseBrowser } from '@/lib/supabase';

/* ------------------------------------------------------------------ types */

export type ClinicProfile = {
  id: string;
  name: string;
  address: string;
  phone: string;
  reviewUrl: string;
  /** Default language for patient WhatsApp messages (en or hi). */
  messageLang: 'en' | 'hi';
  ownerEmail?: string | null;
};

export type DoctorRow = {
  id: string;
  clinic_id: string | null;
  name: string;
  specialty: string;
  /** Degrees shown after the name. Required on printed prescriptions. */
  qualification: string;
  reg_no: string | null;
  /** State Medical Council the registration belongs to. */
  council: string;
  /** Contact email; also where a login invite is sent. */
  email: string;
  phone: string;
  /** The auth account for this doctor, once an invite has been accepted. */
  member_user_id: string | null;
  fee: number;
  color: string | null;
  active: boolean | null;
  created_at: string | null;
  updated_at: string | null;
};

/**
 * One medicine dispensed. `batch` is not decoration: a Schedule K register is
 * batch-specific, and without it a recall cannot be traced back to a patient.
 */
export type MedicineRow = {
  name: string;
  qty: number;
  unit_price: number;
  batch?: string;
};

export type VisitRow = {
  id: string;
  clinic_id: string | null;
  token: number;
  patient_name: string;
  phone: string;
  age: string | null;
  gender: string | null;
  doctor_id: string | null;
  slot: string | null;
  status: string;
  fee: number;
  payment_mode: string | null;
  paid: boolean | null;
  bp: string | null;
  temp: string | null;
  weight: string | null;
  spo2: string | null;
  /** Optional at token stage; needed on a medico-legal record. */
  address: string | null;
  /**
   * Medicines handed over in the clinic on this visit, recorded as supplied
   * (Schedule K, Drugs and Cosmetics Rules 1945 — batch and date per patient).
   * Empty for clinics that only prescribe.
   */
  medicines: MedicineRow[] | null;
  /** Fee for those medicines. Patients pay `fee + medicine_total`. */
  medicine_total: number | null;
  /** ABHA (Ayushman Bharat Health Account) number, optional. */
  abha_id: string | null;
  /** Parent / adult companion of a patient under 18. */
  guardian_name: string | null;
  guardian_relation: string | null;
  guardian_phone: string | null;
  /** True when the desk verified the guardian's identity. */
  guardian_id_seen: boolean | null;
  patient_id: string | null;
  patient_no: number | null;
  notes: string | null;
  /** Subjective: why they came in. */
  chief_complaint: string | null;
  /** Assessment: the working diagnosis. */
  diagnosis: string | null;
  /** Known drug allergies, or NKDA. Blank means "not asked yet". */
  allergies: string | null;
  rx: unknown;
  labs: unknown;
  history: unknown;
  follow_up: string | null;
  follow_up_date: string | null;
  visit_date: string | null;
  created_at: string | null;
  updated_at: string | null;
};

export type PatientRow = {
  id: string;
  clinic_id: string;
  /** Permanent clinic-issued number, e.g. GH-0001. */
  uhid: string;
  phone_digits: string;
  /** 1 = the phone owner, 2 = spouse, 3 = child … */
  patient_no: number;
  name: string;
  age: string;
  gender: string;
  phone: string;
  address: string;
  abha_id: string;
  guardian_name: string;
  guardian_relation: string;
  guardian_phone: string;
  created_at: string;
  updated_at: string;
};

export type AppointmentRow = {
  id: string;
  clinic_id: string;
  patient_id: string | null;
  doctor_id: string | null;
  scheduled_date: string;
  /** "09:30" in clinic local time. */
  scheduled_time: string;
  patient_name: string;
  phone: string;
  note: string;
  status: 'booked' | 'arrived' | 'cancelled' | 'no_show';
  visit_id: string | null;
  created_at: string;
};

export type MessageLogRow = {
  id: string;
  clinic_id: string;
  patient_id: string | null;
  visit_id: string | null;
  template: string;
  lang: string;
  phone: string;
  body: string;
  sent_by: string | null;
  created_at: string;
};

export type Session = {
  userId: string;
  email: string;
  /** null until the user has created or joined a clinic */
  clinicId: string | null;
  /**
   * True when the account has no password of its own.
   *
   * Someone who arrived through an emailed link or code never chose a password,
   * so every new device would demand another email. The app uses this to ask for
   * one up front instead of hoping they find the Settings card.
   */
  needsPassword: boolean;
};

export type ClinicMemberRow = {
  member_user_id: string;
  member_email: string;
  member_role: string;
};

export type ExpenseRow = {
  id: string;
  clinic_id: string;
  title: string;
  amount: number;
  category: string;
  expense_date: string;
  created_at: string | null;
};

export type SyncState = 'connecting' | 'live' | 'offline';

/* --------------------------------------------------------------- helpers */

export function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const VISIT_COLUMNS =
  'id,clinic_id,token,patient_name,phone,age,gender,doctor_id,slot,status,fee,payment_mode,paid,bp,temp,weight,spo2,address,abha_id,guardian_name,guardian_relation,guardian_phone,guardian_id_seen,patient_id,patient_no,notes,chief_complaint,diagnosis,allergies,rx,labs,history,follow_up,follow_up_date,visit_date,created_at,updated_at,medicines,medicine_total';

const PATIENT_COLUMNS =
  'id,clinic_id,uhid,phone_digits,patient_no,name,age,gender,phone,address,abha_id,guardian_name,guardian_relation,guardian_phone,created_at,updated_at';

const DOCTOR_COLUMNS =
  'id,clinic_id,name,specialty,qualification,council,reg_no,email,phone,member_user_id,fee,color,active,created_at,updated_at';

/**
 * PostgREST's schema cache can briefly go stale (PGRST002). It is transient and
 * not actionable by the user, so surface something calm plus a retry hint.
 */
export function isSchemaCacheError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes('schema cache') ||
    m.includes('pgrst002') ||
    m.includes('could not query the database for the schema cache')
  );
}

/**
 * Where Supabase should send the user after they click an emailed link.
 *
 * Without this Supabase falls back to its Site URL, which is how invite links
 * end up pointing at localhost. Origin is only readable in the browser; on the
 * server it is empty and we let Supabase use its configured Site URL.
 */
function authRedirectUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.location.origin;
}

export function friendlyDbError(message: string): string {
  if (isSchemaCacheError(message)) {
    return 'The database is briefly unavailable (schema cache). Wait 10-15 seconds and try again.';
  }
  return message;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/* ----------------------------------------------------------------- store */

export type ClinicStore = {
  signIn(email: string, password: string): Promise<{ error?: string }>;
  signUp(
    email: string,
    password: string
  ): Promise<{ error?: string; needsConfirm?: boolean; signedIn?: boolean }>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<{ error?: string; sent?: boolean }>;
  /** Redeem the six-digit code from an auth email. */
  verifyEmailCode(
    email: string,
    token: string,
    type: 'email' | 'recovery' | 'signup'
  ): Promise<{ error?: string }>;
  /** Email the address a sign-in link so the invitee can set their own password. */
  inviteDoctor(email: string): Promise<{ error?: string }>;
  updatePassword(password: string): Promise<{ error?: string }>;
  onPasswordRecovery(cb: () => void): () => void;
  onAuthChange(cb: (session: Session | null) => void): () => void;
  getSession(): Promise<Session | null>;

  createClinic(input: {
    name: string;
    address: string;
    phone: string;
    reviewUrl: string;
  }): Promise<{ error?: string; clinicId?: string }>;
  listClinics(): Promise<ClinicProfile[]>;
  updateClinic(id: string, patch: Partial<ClinicProfile>): Promise<{ error?: string }>;

  loadDoctors(clinicId: string): Promise<DoctorRow[]>;
  addDoctor(
    clinicId: string,
    input: {
      name: string;
      specialty: string;
      qualification: string;
      regNo: string;
      council: string;
      email: string;
      phone: string;
      fee: number;
      color?: string;
    }
  ): Promise<{ error?: string }>;
  updateDoctor(id: string, patch: Partial<DoctorRow>): Promise<{ error?: string }>;
  removeDoctor(id: string): Promise<{ error?: string }>;

  loadVisits(clinicId: string, date?: string): Promise<VisitRow[]>;
  /**
   * Every visit in a date range, oldest first — the raw material for the monthly
   * report. Newest-last so a running "first visit" check stays correct.
   */
  loadVisitsBetween(clinicId: string, from: string, to: string): Promise<VisitRow[]>;
  /** All expenses in a date range — the month's outgoings for the report. */
  loadExpensesBetween(clinicId: string, from: string, to: string): Promise<ExpenseRow[]>;
  /** All visits ever recorded for one patient, newest first. */
  loadPatientVisits(patientId: string): Promise<VisitRow[]>;
  /**
   * Resolve the person behind a phone number, creating them on first sight.
   * `newPatient` forces a new household number on a shared phone (spouse, child).
   */
  ensurePatient(
    clinicId: string,
    input: {
      name: string;
      phone: string;
      age?: string;
      gender?: string;
      address?: string;
      abhaId?: string;
      guardianName?: string;
      guardianRelation?: string;
      guardianPhone?: string;
      newPatient?: boolean;
    }
  ): Promise<{ patient?: PatientRow; error?: string }>;
  /** Name, phone or UHID search inside one clinic. */
  searchPatients(clinicId: string, term: string): Promise<PatientRow[]>;
  /** Every patient of the clinic, most recently seen first (capped). */
  listPatients(clinicId: string): Promise<PatientRow[]>;

  /**
   * Record that a message was handed to WhatsApp. Fire-and-forget: a logging
   * failure must never stop the message the patient is waiting for.
   */
  logMessage(input: {
    clinicId: string;
    patientId?: string | null;
    visitId?: string | null;
    template: string;
    lang: string;
    phone: string;
    body: string;
  }): Promise<void>;
  /** Most recent messages first, for the "was this patient reminded?" list. */
  loadMessageLog(clinicId: string, limit?: number): Promise<MessageLogRow[]>;

  /** Appointments for one day (defaults to today in IST). */
  loadAppointments(clinicId: string, date?: string): Promise<AppointmentRow[]>;
  addAppointment(
    clinicId: string,
    input: {
      doctorId: string;
      patientId?: string | null;
      date: string;
      time: string;
      patientName: string;
      phone: string;
      note?: string;
    }
  ): Promise<{ error?: string; appointment?: AppointmentRow }>;
  updateAppointment(
    id: string,
    patch: { status?: AppointmentRow['status']; visitId?: string | null; date?: string; time?: string }
  ): Promise<{ error?: string }>;
  createVisit(
    clinicId: string,
    input: {
      doctorId: string;
      patientName: string;
      phone: string;
      age: string;
      gender: string;
      slot: string;
      fee: number;
      paid: boolean;
      paymentMode: string;
      bp: string;
      temp: string;
      weight: string;
      spo2: string;
      notes: string;
      address?: string;
      abhaId?: string;
      guardianName?: string;
      guardianRelation?: string;
      guardianPhone?: string;
      guardianIdSeen?: boolean;
      patientId?: string;
      patientNo?: number;
    }
  ): Promise<{ error?: string; visit?: VisitRow }>;
  updateVisit(id: string, patch: Record<string, unknown>): Promise<{ error?: string }>;
  deleteVisit(id: string): Promise<{ error?: string }>;

  loadExpenses(
    clinicId: string,
    date?: string,
    options?: { includeFinancials?: boolean }
  ): Promise<{ rows: ExpenseRow[]; error?: string }>;
  addExpense(
    clinicId: string,
    input: { title: string; amount: number; category: string }
  ): Promise<{ error?: string }>;
  deleteExpense(id: string): Promise<{ error?: string }>;

  listMembers(
    clinicId: string
  ): Promise<{ rows: ClinicMemberRow[]; error?: string }>;
  addMember(clinicId: string, email: string, role: string): Promise<{ error?: string }>;
  /** Owner-only: resolve an email to an existing account, or null if none. */
  lookupUserId(email: string): Promise<{ userId?: string | null; error?: string }>;
  /**
   * If a doctor record carries the signed-in account's email, take membership of
   * that clinic. Without this a doctor signing up lands on "create your clinic"
   * and accidentally starts a second, empty clinic.
   */
  claimDoctorMembership(): Promise<{ claimed: boolean }>;
  leaveClinic(clinicId: string, userId: string): Promise<{ error?: string }>;
  removeMember(clinicId: string, userId: string): Promise<{ error?: string }>;

  subscribe(
    clinicId: string,
    onChange: () => void,
    onState: (state: SyncState) => void
  ): () => void;
};

export function createClinicStore(): ClinicStore | null {
  const client = supabaseBrowser();
  if (!client) return null;
  const db: SupabaseClient = client;

  // A session is a signed-in user — NOT a user with a clinic. Brand-new users
  // have no clinic yet and must still be treated as signed in, otherwise the
  // app bounces them back to the login screen (the sign-in "does nothing" bug).
  /**
   * A password-backed account lists an `email` identity. One created by an
   * emailed link or code does not, so this is how we tell "has a password" from
   * "has only ever proved they own the mailbox".
   */
  function hasPassword(user: User): boolean {
    const methods = user.app_metadata?.providers as string[] | undefined;
    if (Array.isArray(methods) && methods.length > 0) return methods.includes('email');
    // Older tokens carry only a single provider string.
    return (user.app_metadata?.provider as string | undefined) === 'email';
  }

  async function resolveSession(): Promise<Session | null> {
    const { data } = await db.auth.getSession();
    const user = data.session?.user;
    if (!user) return null;
    const clinicId = await firstClinicId();
    return {
      userId: user.id,
      email: user.email ?? '',
      clinicId,
      needsPassword: !hasPassword(user),
    };
  }

  async function firstClinicId(): Promise<string | null> {
    const { data, error } = await db
      .from('clinics')
      .select('id')
      .order('created_at', { ascending: true })
      .limit(1);
    if (error || !data?.length) return null;
    return data[0].id as string;
  }

  return {
    /* ------------------------------------------------------------ auth */
    async signIn(email, password) {
      const { error } = await db.auth.signInWithPassword({ email: email.trim(), password });
      return error ? { error: error.message } : {};
    },

    async signUp(email, password) {
      const { data, error } = await db.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: authRedirectUrl() },
      });
      if (error) return { error: error.message };

      // Supabase obfuscates existing emails: it returns a user object with an
      // empty identities array instead of an error.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return { error: 'This email is already registered. Please sign in instead.' };
      }
      return { needsConfirm: !data.session, signedIn: Boolean(data.session) };
    },

    async signOut() {
      await db.auth.signOut();
    },

    async updatePassword(password) {
      const { error } = await db.auth.updateUser({ password });
      return error ? { error: error.message } : {};
    },

    /**
     * Supabase fires PASSWORD_RECOVERY when the reset link lands with a recovery
     * token. The app must show "set a new password" — signing them straight in
     * would leave them with the password they forgot.
     */
    onPasswordRecovery(cb) {
      const { data } = db.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY') cb();
      });
      return () => data.subscription.unsubscribe();
    },

    /** Ask the owner for a sign-in link.

     * The owner adds a doctor's address here and the doctor receives a link that
     * signs them in and lets them set a password. No password is ever chosen on
     * the doctor's behalf — that would let the owner (or us) know it.
     */
    async inviteDoctor(email) {
      const { error } = await db.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: true, emailRedirectTo: authRedirectUrl() },
      });
      return error ? { error: friendlyDbError(error.message) } : {};
    },

    /**
     * Sign in with the six-digit code from an auth email.
     *
     * The code exists because a link can be spent before the user sees it: mail
     * gateways such as Outlook Safe Links fetch every URL in an inbound message,
     * and fetching a Supabase link redeems it. A scanner can open a URL; it
     * cannot type a code.
     *
     * `type` must match the template that sent it — recovery for a password
     * reset, email for a sign-in link or signup confirmation.
     */
    async verifyEmailCode(email, token, type) {
      const attempt = (t: 'email' | 'recovery' | 'signup') =>
        db.auth.verifyOtp({ email: email.trim(), token: token.trim(), type: t });

      const first = await attempt(type);
      if (!first.error) return {};

      // A password-reset code is a 'recovery' token and an invite is 'email'.
      // The user does not know which email they are holding, so try the other
      // type before reporting failure.
      const fallback: 'email' | 'recovery' = type === 'recovery' ? 'email' : 'recovery';
      const second = await attempt(fallback);
      if (!second.error) return {};

      return { error: friendlyDbError(first.error.message) };
    },

    async resetPassword(email) {
      const origin = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;

      // A redirect that is missing from Authentication > URL Configuration fails
      // the whole request: no email, no token, nothing in recovery_sent_at. That
      // looks identical to "the email never arrived", so retry once without a
      // redirect rather than leaving the owner with silence.
      const first = await db.auth.resetPasswordForEmail(email.trim(), { redirectTo: origin });
      if (!first.error) return { sent: true };

      if (origin && /redirect|url/i.test(first.error.message)) {
        const retry = await db.auth.resetPasswordForEmail(email.trim());
        if (!retry.error) return { sent: true };
        return { error: friendlyDbError(retry.error.message) };
      }
      return { error: friendlyDbError(first.error.message) };
    },

    onAuthChange(cb) {
      const { data } = db.auth.onAuthStateChange(async (_event, session) => {
        const user = session?.user;
        if (!user) {
          cb(null);
          return;
        }
        const clinicId = await firstClinicId();
        cb({
          userId: user.id,
          email: user.email ?? '',
          clinicId,
          needsPassword: !hasPassword(user),
        });
      });
      return () => data.subscription.unsubscribe();
    },

    getSession: resolveSession,

    /* --------------------------------------------------------- clinics */
    async createClinic(input) {
      const attempt = () =>
        db.rpc('create_clinic_for_current_user', {
          p_name: input.name,
          p_address: input.address,
          p_phone: input.phone,
        });

      let { data, error } = await attempt();

      // A stale PostgREST schema cache (PGRST002) usually clears within seconds;
      // retry once before bothering the user.
      if (error && isSchemaCacheError(error.message)) {
        await new Promise((r) => setTimeout(r, 2500));
        ({ data, error } = await attempt());
      }
      if (error) return { error: friendlyDbError(error.message) };

      const clinicId = data as string;

      const { data: userData } = await db.auth.getUser();
      const patch: Record<string, unknown> = {};
      if (input.reviewUrl) patch.review_url = input.reviewUrl;
      if (userData.user?.email) patch.owner_email = userData.user.email;
      if (Object.keys(patch).length) {
        await db.from('clinics').update(patch).eq('id', clinicId);
      }
      return { clinicId };
    },

    async listClinics() {
      const { data, error } = await db
        .from('clinics')
        .select('id,name,address,phone,review_url,owner_email,message_lang')
        .order('created_at', { ascending: true });
      if (error) {
        console.error('[clinicos] listClinics', error.message);
        return [];
      }
      return (data ?? []).map((row) => ({
        id: row.id as string,
        name: (row.name as string) ?? 'Clinic',
        address: (row.address as string) ?? '',
        phone: (row.phone as string) ?? '',
        reviewUrl: (row.review_url as string) ?? '',
        messageLang: ((row.message_lang as string) === 'hi' ? 'hi' : 'en'),
        ownerEmail: (row.owner_email as string) ?? null,
      }));
    },

    async updateClinic(id, patch) {
      const payload: Record<string, unknown> = {};
      if (patch.name !== undefined) payload.name = patch.name;
      if (patch.address !== undefined) payload.address = patch.address;
      if (patch.phone !== undefined) payload.phone = patch.phone;
      if (patch.reviewUrl !== undefined) payload.review_url = patch.reviewUrl;
      if (patch.messageLang !== undefined) payload.message_lang = patch.messageLang;
      const { error } = await db.from('clinics').update(payload).eq('id', id);
      return error ? { error: friendlyDbError(error.message) } : {};
    },

    /* --------------------------------------------------------- doctors */
    async loadDoctors(clinicId) {
      const { data, error } = await db
        .from('doctors')
        .select(DOCTOR_COLUMNS)
        .eq('clinic_id', clinicId)
        .order('created_at', { ascending: true });
      if (error) {
        console.error('[clinicos] loadDoctors', error.message);
        return [];
      }
      return (data ?? []) as DoctorRow[];
    },

    async addDoctor(clinicId, input) {
      const { error } = await db.from('doctors').insert({
        clinic_id: clinicId,
        name: input.name,
        specialty: input.specialty || 'General OPD',
        qualification: input.qualification ?? '',
        reg_no: input.regNo,
        council: input.council ?? '',
        email: input.email ?? '',
        phone: input.phone ?? '',
        fee: input.fee,
        color: input.color ?? 'bg-indigo-600',
        active: true,
      });
      return error ? { error: friendlyDbError(error.message) } : {};
    },

    async updateDoctor(id, patch) {
      const { error } = await db.from('doctors').update(patch).eq('id', id);
      return error ? { error: error.message } : {};
    },

    async removeDoctor(id) {
      const { error } = await db.from('doctors').delete().eq('id', id);
      return error ? { error: error.message } : {};
    },

    /* ---------------------------------------------------------- visits */
    async loadVisits(clinicId, date) {
      const { data, error } = await db
        .from('visits')
        .select(VISIT_COLUMNS)
        .eq('clinic_id', clinicId)
        .eq('visit_date', date ?? todayISO())
        .order('token', { ascending: true });
      if (error) {
        console.error('[clinicos] loadVisits', error.message);
        return [];
      }
      return (data ?? []) as VisitRow[];
    },

    async loadVisitsBetween(clinicId, from, to) {
      const { data, error } = await db
        .from('visits')
        .select(VISIT_COLUMNS)
        .eq('clinic_id', clinicId)
        .gte('visit_date', from)
        .lte('visit_date', to)
        .order('visit_date', { ascending: true })
        .order('created_at', { ascending: true });
      if (error) {
        console.error('[clinicos] loadVisitsBetween', error.message);
        return [];
      }
      return (data ?? []) as VisitRow[];
    },

    async loadPatientVisits(patientId) {
      const { data, error } = await db
        .from('visits')
        .select(VISIT_COLUMNS)
        .eq('patient_id', patientId)
        .order('visit_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) {
        console.error('[clinicos] loadPatientVisits', error.message);
        return [];
      }
      return (data ?? []) as VisitRow[];
    },

    async ensurePatient(clinicId, input) {
      const { data, error } = await db.rpc('ensure_patient', {
        p_clinic: clinicId,
        p_name: input.name,
        p_phone: input.phone,
        p_age: input.age ?? '',
        p_gender: input.gender ?? '',
        p_address: input.address ?? '',
        p_abha: input.abhaId ?? '',
        p_guardian_name: input.guardianName ?? '',
        p_guardian_relation: input.guardianRelation ?? '',
        p_guardian_phone: input.guardianPhone ?? '',
        p_new_patient: input.newPatient ?? false,
      });
      if (error) return { error: friendlyDbError(error.message) };
      // The RPC returns null when there is no phone number to match on.
      return data ? { patient: data as PatientRow } : {};
    },

    async searchPatients(clinicId, term) {
      if (!term.trim()) return [];
      const { data, error } = await db.rpc('search_patients', {
        p_clinic: clinicId,
        p_term: term,
        p_limit: 8,
      });
      if (error) {
        console.error('[clinicos] searchPatients', error.message);
        return [];
      }
      return (data ?? []) as PatientRow[];
    },

    async listPatients(clinicId) {
      const { data, error } = await db
        .from('patients')
        .select(PATIENT_COLUMNS)
        .eq('clinic_id', clinicId)
        .order('updated_at', { ascending: false })
        .limit(500);
      if (error) {
        console.error('[clinicos] listPatients', error.message);
        return [];
      }
      return (data ?? []) as PatientRow[];
    },

    async logMessage(input) {
      const { data: userData } = await db.auth.getUser();
      const { error } = await db.from('message_log').insert({
        clinic_id: input.clinicId,
        patient_id: input.patientId ?? null,
        visit_id: input.visitId ?? null,
        template: input.template,
        lang: input.lang,
        phone: input.phone,
        body: input.body,
        sent_by: userData.user?.id ?? null,
      });
      // Never surface this to the desk: the message is already on its way.
      if (error) console.error('[clinicos] logMessage', error.message);
    },

    async loadMessageLog(clinicId, limit = 100) {
      const { data, error } = await db
        .from('message_log')
        .select('id,clinic_id,patient_id,visit_id,template,lang,phone,body,sent_by,created_at')
        .eq('clinic_id', clinicId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (error) {
        console.error('[clinicos] loadMessageLog', error.message);
        return [];
      }
      return (data ?? []) as MessageLogRow[];
    },

    async loadAppointments(clinicId, date) {
      const { data, error } = await db
        .from('appointments')
        .select(
          'id,clinic_id,patient_id,doctor_id,scheduled_date,scheduled_time,patient_name,phone,note,status,visit_id,created_at'
        )
        .eq('clinic_id', clinicId)
        .eq('scheduled_date', date ?? todayISO())
        .order('scheduled_time', { ascending: true });
      if (error) {
        console.error('[clinicos] loadAppointments', error.message);
        return [];
      }
      return (data ?? []) as AppointmentRow[];
    },

    async addAppointment(clinicId, input) {
      const { data: userData } = await db.auth.getUser();
      const { data, error } = await db
        .from('appointments')
        .insert({
          clinic_id: clinicId,
          doctor_id: input.doctorId,
          patient_id: input.patientId ?? null,
          scheduled_date: input.date,
          scheduled_time: input.time,
          patient_name: input.patientName,
          phone: input.phone,
          note: input.note ?? '',
          status: 'booked',
          created_by: userData.user?.id ?? null,
        })
        .select()
        .single();
      if (error) {
        // The unique index is the only realistic failure: the slot is taken.
        if (error.code === '23505') {
          return { error: 'That time is already booked for this doctor. Please pick another.' };
        }
        return { error: friendlyDbError(error.message) };
      }
      return { appointment: data as AppointmentRow };
    },

    async updateAppointment(id, patch) {
      const payload: Record<string, unknown> = {};
      if (patch.status !== undefined) payload.status = patch.status;
      if (patch.visitId !== undefined) payload.visit_id = patch.visitId;
      if (patch.date !== undefined) payload.scheduled_date = patch.date;
      if (patch.time !== undefined) payload.scheduled_time = patch.time;
      const { error } = await db.from('appointments').update(payload).eq('id', id);
      return error ? { error: friendlyDbError(error.message) } : {};
    },

    async createVisit(clinicId, input) {
      // Token numbers are allocated server-side to stay unique across devices.
      const { data, error } = await db.rpc('register_visit', {
        p_clinic: clinicId,
        p_doctor: input.doctorId,
        p_patient: input.patientName,
        p_phone: input.phone,
        p_age: input.age,
        p_gender: input.gender,
        p_slot: input.slot,
        p_address: input.address ?? '',
        p_abha: input.abhaId ?? '',
        p_guardian_name: input.guardianName ?? '',
        p_guardian_relation: input.guardianRelation ?? '',
        p_guardian_phone: input.guardianPhone ?? '',
        p_guardian_id_seen: input.guardianIdSeen ?? false,
        p_patient_id: input.patientId ?? null,
        p_patient_no: input.patientNo ?? null,
      });
      if (error) return { error: friendlyDbError(error.message) };

      const visit = data as VisitRow;
      const patch: Record<string, unknown> = {
        fee: input.fee,
        paid: input.paid,
        payment_mode: input.paid ? input.paymentMode : 'Pending',
      };
      for (const key of ['bp', 'temp', 'weight', 'spo2', 'address', 'notes'] as const) {
        if (input[key]) patch[key] = input[key];
      }
      if (input.abhaId) patch.abha_id = input.abhaId;
      if (input.guardianName) patch.guardian_name = input.guardianName;
      if (input.guardianRelation) patch.guardian_relation = input.guardianRelation;
      if (input.guardianPhone) patch.guardian_phone = input.guardianPhone;
      if (input.guardianIdSeen) patch.guardian_id_seen = input.guardianIdSeen;
      if (Object.keys(patch).length) await db.from('visits').update(patch).eq('id', visit.id);

      return { visit: { ...visit, ...patch } as VisitRow };
    },

    async updateVisit(id, patch) {
      const { error } = await db.from('visits').update(patch).eq('id', id);
      return error ? { error: friendlyDbError(error.message) } : {};
    },

    async deleteVisit(id) {
      const { error } = await db.from('visits').delete().eq('id', id);
      return error ? { error: error.message } : {};
    },

    /* ------------------------------------------------------------ team */
    async listMembers(clinicId) {
      const { data, error } = await db.rpc('list_clinic_members', { p_clinic: clinicId });
      if (error) {
        console.error('[clinicos] listMembers', error.message);
        return { rows: [], error: friendlyDbError(error.message) };
      }
      return { rows: (data ?? []) as ClinicMemberRow[] };
    },

    async addMember(clinicId, email, role) {
      const { error } = await db.rpc('add_clinic_member_by_email', {
        p_clinic: clinicId,
        p_email: email,
        p_role: role,
      });
      return error ? { error: friendlyDbError(error.message) } : {};
    },

    async claimDoctorMembership() {
      const { data, error } = await db.rpc('claim_doctor_membership');
      if (error) return { claimed: false };
      const rows = asArray<{ claimed_clinic_id: string | null }>(data);
      return { claimed: rows.some(r => Boolean(r.claimed_clinic_id)) };
    },

    async lookupUserId(email) {
      const { data, error } = await db.rpc('lookup_user_id_by_email', { p_email: email });
      if (error) {
        // Not a failure: it just means the address has no account yet.
        return { userId: null };
      }
      return { userId: (data as string | null) ?? null };
    },

    async leaveClinic(clinicId, userId) {
      const { error } = await db
        .from('clinic_members')
        .delete()
        .eq('clinic_id', clinicId)
        .eq('user_id', userId);
      return error ? { error: error.message } : {};
    },

    async removeMember(clinicId, userId) {
      const { error } = await db
        .from('clinic_members')
        .delete()
        .eq('clinic_id', clinicId)
        .eq('user_id', userId);
      return error ? { error: error.message } : {};
    },

    /* --------------------------------------------------------- expenses */
    /**
     * Expenses, or nothing when the caller has no business seeing them.
     *
     * The cash register is a front-desk job, so the receptionist sees what the
     * clinic paid out. A doctor's desk is not, so `includeFinancials: false`
     * skips the query entirely — the rows never reach their screen, so no
     * conditional render can leak them by accident.
     */
    async loadExpenses(clinicId, date, options) {
      if (options?.includeFinancials === false) return { rows: [] };
      const { data, error } = await db
        .from('expenses')
        .select('id,clinic_id,title,amount,category,expense_date,created_at')
        .eq('clinic_id', clinicId)
        .eq('expense_date', date ?? todayISO())
        .order('created_at', { ascending: true });
      if (error) {
        console.error('[clinicos] loadExpenses', error.message);
        return { rows: [], error: friendlyDbError(error.message) };
      }
      return { rows: (data ?? []) as ExpenseRow[] };
    },

    async loadExpensesBetween(clinicId, from, to) {
      const { data, error } = await db
        .from('expenses')
        .select('id,clinic_id,title,amount,category,expense_date,created_at')
        .eq('clinic_id', clinicId)
        .gte('expense_date', from)
        .lte('expense_date', to)
        .order('expense_date', { ascending: true });
      if (error) {
        console.error('[clinicos] loadExpensesBetween', error.message);
        return [];
      }
      return (data ?? []) as ExpenseRow[];
    },

    async addExpense(clinicId, input) {
      const { error } = await db.from('expenses').insert({
        clinic_id: clinicId,
        title: input.title,
        amount: input.amount,
        category: input.category || 'Clinic',
      });
      return error ? { error: friendlyDbError(error.message) } : {};
    },

    async deleteExpense(id) {
      const { error } = await db.from('expenses').delete().eq('id', id);
      return error ? { error: friendlyDbError(error.message) } : {};
    },

    /* --------------------------------------------------------- realtime */
    subscribe(clinicId, onChange, onState) {
      onState('connecting');

      const channel = db
        .channel(`clinic-${clinicId}-${Math.random().toString(36).slice(2, 8)}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'visits', filter: `clinic_id=eq.${clinicId}` },
          () => onChange()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'doctors', filter: `clinic_id=eq.${clinicId}` },
          () => onChange()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'clinics', filter: `id=eq.${clinicId}` },
          () => onChange()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'expenses', filter: `clinic_id=eq.${clinicId}` },
          () => onChange()
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'clinic_members', filter: `clinic_id=eq.${clinicId}` },
          () => onChange()
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') onState('live');
          else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED')
            onState('offline');
        });

      // Safety net: if the socket drops, poll + refresh when the tab wakes up.
      const poll = setInterval(() => onChange(), 15000);
      const wake = () => onChange();
      if (typeof window !== 'undefined') {
        window.addEventListener('focus', wake);
        window.addEventListener('online', wake);
        document.addEventListener('visibilitychange', wake);
      }

      return () => {
        clearInterval(poll);
        if (typeof window !== 'undefined') {
          window.removeEventListener('focus', wake);
          window.removeEventListener('online', wake);
          document.removeEventListener('visibilitychange', wake);
        }
        void db.removeChannel(channel);
      };
    },
  };
}

export function rxFromRow(value: unknown) {
  return asArray<{ medicine: string; dosage: string; days: string }>(value);
}

/**
 * Medicine lines as stored. Anything malformed is dropped rather than rendered
 * as `undefined x NaN` on a bill, and numbers are coerced because JSONB comes
 * back untyped.
 */
export function medicinesFromRow(value: unknown): MedicineRow[] {
  return asArray<Record<string, unknown>>(value)
    .map((m) => ({
      name: String(m.name ?? '').trim(),
      qty: Number(m.qty) || 0,
      unit_price: Number(m.unit_price) || 0,
      batch: String(m.batch ?? '').trim(),
    }))
    .filter((m) => m.name && m.qty > 0);
}

export function labsFromRow(value: unknown) {
  return asArray<string>(value);
}

export function historyFromRow(value: unknown) {
  return asArray<{ date: string; doctor: string; note: string }>(value);
}
