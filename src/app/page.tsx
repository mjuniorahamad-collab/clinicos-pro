'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard, Users, Stethoscope, IndianRupee, Plus, ArrowRightLeft,
  CheckCircle2, PauseCircle, FileText, TrendingUp,
  Search, UserCheck, Settings, Printer, MessageCircle, Download,
  X, Menu, Receipt, UserPlus, Building2, ShieldCheck, Sun, Moon, Bell,
  LogOut, Wifi, WifiOff, Loader2, AlertTriangle, CalendarDays, Clock, BarChart3
} from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';
import { useClinicData } from '../lib/useClinicData';
import { historyFromRow, labsFromRow, medicinesFromRow, rxFromRow, type DoctorRow, type AppointmentRow, type ExpenseRow, type MessageLogRow, type PatientRow, type VisitRow } from '../lib/clinic-store';
import AuthGate from '../components/AuthGate';
import Onboarding from '../components/Onboarding';
import MessageComposer from '@/components/MessageComposer';
import { COUNCILS, regNoPlaceholder } from '@/lib/councils';
import {
  LANG_LABEL,
  MESSAGE_TEMPLATES,
  suggestTemplates,
  type MessageContext,
  type MessageLang,
  type MessageTemplateId,
} from '@/lib/messages';
import PasswordRecovery from '../components/PasswordRecovery';
import LinkProblem from '../components/LinkProblem';
import SetPassword from '../components/SetPassword';
import SetPasswordGate from '../components/SetPasswordGate';

/**
 * State Medical Councils. A prescription must name the council that issued the
 * registration (IMC 2002, clause 7.13), so this is a picklist rather than free
 * text — free text is how typos end up printed on a legal document.
 */
/**
 * Postgres columns typed `uuid` reject anything else outright. Validating here
 * turns a raw `invalid input syntax for type uuid` into a sentence a receptionist
 * can act on.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Doctor {
  id: string;
  name: string;
  specialty: string;
  /** Degrees after the name, e.g. "MBBS, MD". */
  qualification: string;
  regNo: string;
  /** State Medical Council the registration belongs to. */
  council: string;
  email: string;
  phone: string;
  /** Set once the doctor has accepted a login invite. */
  memberUserId: string | null;
  fee: number;
  color: string;
  active: boolean;
}

interface RxItem {
  medicine: string;
  dosage: string;
  days: string;
}

/**
 * A medicine supplied over the counter on this visit. `qty` and `unitPrice` are
 * what the bill needs; `batch` is what a drug inspector asks for.
 */
interface MedicineItem {
  name: string;
  qty: number;
  unitPrice: number;
  batch: string;
}

const GENDER_LABEL: Record<string, string> = { M: 'Male', F: 'Female', O: 'Other' };
/** Long form for the chart/slip: shows an em dash instead of a made-up value. */
const genderLabel = (g: string) => GENDER_LABEL[g] ?? 'Not recorded';
/** Short form inside "32y/M" style chips. */
const genderShort = (g: string) => (GENDER_LABEL[g] ? g : '—');

/**
 * A patient under 18 cannot consent for themselves in India (Indian Majority
 * Act, 1875). IMC Professional Conduct Regulations 2002 clause 7.16 wants the
 * parent's or guardian's written consent before a procedure on a minor, and the
 * NMC Telemedicine Guidelines (2020) require the accompanying adult to be
 * identified *and documented*. So the guardian is recorded on the token.
 *
 * Under 12 the child cannot consent to anything; 12–17 may consent to an
 * examination but not a procedure. Both are treated as "minor" for the desk,
 * because in both cases an adult has to be named. Age is typed as text, so a
 * value that is not a number returns null and no guardian prompt is invented.
 */
const minorBand = (age: string): 'under12' | 'teen' | null => {
  const n = Number.parseInt(String(age).trim(), 10);
  if (!Number.isFinite(n) || n < 0) return null;
  if (n < 12) return 'under12';
  if (n < 18) return 'teen';
  return null;
};

const GUARDIAN_RELATIONS = [
  'Mother',
  'Father',
  'Legal guardian',
  'Adult sibling',
  'Grandparent',
  'Relative',
  'Other adult',
];

interface Visit {
  id: string;
  token: number;
  name: string;
  phone: string;
  age: string;
  /** '' means not recorded — we never invent a gender the clerk did not pick. */
  gender: 'M' | 'F' | 'O' | '';
  doctorId: string;
  slot: string;
  status: 'waiting' | 'in_consultation' | 'hold' | 'completed';
  fee: number;
  paymentMode: 'Cash' | 'UPI' | 'Pending';
  paid: boolean;
  bp: string;
  temp: string;
  weight: string;
  spo2: string;
  /** Optional at token stage; needed on a medico-legal record. */
  address: string;
  /** ABHA (Ayushman Bharat Health Account) number, optional. */
  abhaId: string;
  /** Permanent patient identity once the visit is linked to a patient row. */
  patientId: string;
  /** Household member number on a shared phone: 1 = owner, 2 = spouse, 3 = child. */
  patientNo: number | null;
  /** Clinic-issued permanent number, e.g. GH-0001. Empty until linked. */
  uhid: string;
  /** Parent / adult companion of a patient under 18. */
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  /** True when the desk verified the guardian's identity. */
  guardianIdSeen: boolean;
  notes: string;
  /** Subjective: why they came in. */
  complaint: string;
  /** Assessment: working diagnosis. */
  diagnosis: string;
  /** Known drug allergies, or NKDA. Empty means "not asked yet". */
  allergies: string;
  rx: RxItem[];
  /**
   * Medicines actually handed over in the clinic, with batch and price.
   * A prescribed drug is a line on the paper slip; a dispensed drug is a line
   * on the bill, and Schedule K wants the batch recorded against the patient.
   */
  medicines: MedicineItem[];
  /** Sum of the medicine lines. Patients pay fee + medicineTotal. */
  medicineTotal: number;
  labs: string[];
  followUp: string;
  followUpDate: string;
  date: string;
  history: { date: string; doctor: string; note: string }[];
}

interface Expense {
  id: string;
  title: string;
  amount: number;
  category: string;
}

const DEFAULT_CLINIC = {
  name: 'City Care Multi-Specialty Clinic',
  address: 'Station Road, Civil Lines',
  phone: '+91 98765 43210',
  reviewUrl: 'https://g.page/r/citycare-clinic/review',
  messageLang: 'en' as MessageLang,
};

const LAB_OPTIONS = ['CBC', 'Blood Sugar', 'X-Ray', 'Urine R/M', 'Lipid Profile', 'ECG'];

type NavTab = 'dashboard' | 'queue' | 'appointments' | 'followups' | 'patients' | 'reports' | 'billing' | 'doctors' | 'settings';

export default function ClinicOSPro() {
  const data = useClinicData();
  const store = data.store;
  const [clinic, setClinic] = useState(DEFAULT_CLINIC);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  // Expenses are real rows (public.expenses), never placeholder numbers.
  const [expenses, setExpenses] = useState<Expense[]>([]);

  // Free-text fields are held locally and written once, on blur. Writing on
  // every keystroke fired a DB request per character and raced other devices.
  const [vitalsDraft, setVitalsDraft] = useState({ bp: '', temp: '', weight: '', spo2: '', notes: '' });
  const [clinicDraft, setClinicDraft] = useState({
    name: '', address: '', phone: '', reviewUrl: '',
    messageLang: 'en' as 'en' | 'hi',
  });
  const [banner, setBanner] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null);
  // A reset link creates a temporary session; until the password is replaced
  // the user must not reach the dashboard.
  const [recovering, setRecovering] = useState(false);
  // True while the owner has unsaved edits in Clinic Settings.
  const clinicDirtyRef = React.useRef(false);

  /** Manual desk choice. Null means "figure it out", see `role` below. */
  const [roleOverride, setRoleOverride] = useState<string | null>(null);
  /** True when the URL says an email link was rejected or already spent. */
  // Read once at mount: a rejected email link lands as a redirect carrying
  // #error_code=otp_expired, not as a failed promise.
  /** Dismissed the first-run password prompt; do not ask again this session. */
  const [passwordPromptDismissed, setPasswordPromptDismissed] = useState(false);
  // #error_code=otp_expired, not as a failed promise.
  const [linkProblem, setLinkProblem] = useState(() => {
    if (typeof window === 'undefined') return false;
    const raw = window.location.hash.slice(1) || window.location.search.slice(1);
    if (!raw) return false;
    const params = new URLSearchParams(raw);
    return Boolean(params.get('error') || params.get('error_code'));
  });
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  /**
   * Dark is the default skin; the choice is remembered per device. Read inside a
   * lazy initialiser so the first paint is already correct, and guard
   * localStorage because it throws in private mode / disabled storage.
   */
  // Server and first client paint must agree, so the state always starts at the
  // default (dark). A saved preference is applied in the effect below — reading
  // localStorage during render would make the server's markup and the client's
  // first paint disagree and React would drop the tree back to light.
  const [darkMode, setDarkMode] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState('');
  /**
   * Patient rows for this clinic. Used for UHID display, the repeat-patient
   * search in the token form, and the patient history panel.
   */
  const [patients, setPatients] = useState<PatientRow[]>([]);
  /** Recent sends, so the desk can answer "did we already remind them?". */
  const [messageLog, setMessageLog] = useState<MessageLogRow[]>([]);
  /** Index of the follow-up currently queued in the bulk send run. */
  const [bulkIndex, setBulkIndex] = useState<number | null>(null);
  /** Diary for the day being viewed (ISO date, IST). */
  /* ------------------------------------------------- monthly report */
  /**
   * Month is stored as `YYYY-MM`. Kept as a plain string so the picker, the query
   * bounds and the heading all derive from one value with no timezone drift.
   */
  const [reportMonth, setReportMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });
  const [reportVisits, setReportVisits] = useState<VisitRow[]>([]);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportExpenses, setReportExpenses] = useState<{ total: number; items: number }>({ total: 0, items: 0 });

  const reportRange = useMemo(() => {
    const [y, m] = reportMonth.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
      from: `${y}-${pad(m)}-01`,
      to: `${y}-${pad(m)}-${pad(last)}`,
      days: last,
      label: new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      shortMonth: new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' }),
    };
  }, [reportMonth]);

  /** Move one month back or forward; clamped so a report can never be in the future. */
  const shiftReportMonth = (delta: number) => {
    const [y, m] = reportMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    const now = new Date();
    if (d > new Date(now.getFullYear(), now.getMonth(), 1)) return;
    setReportMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };

  useEffect(() => {
    if (!store || !data.clinicId || activeTab !== 'reports' || !isOwner) return;
    let cancelled = false;
    // Loading flag is set inside the async body so the effect stays side-effect
    // free on mount (React flags a synchronous setState here).
    const clinicId = data.clinicId;
    void Promise.resolve().then(() => {
      if (!cancelled) setReportLoading(true);
    });
    void Promise.all([
      store.loadVisitsBetween(clinicId, reportRange.from, reportRange.to),
      store.loadExpensesBetween(clinicId, reportRange.from, reportRange.to),
    ]).then(([rows, spend]) => {
      if (cancelled) return;
      setReportVisits(rows);
      setReportExpenses({
        total: spend.reduce((sum, e) => sum + Number(e.amount || 0), 0),
        items: spend.length,
      });
      setReportLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // isOwner is read through the tab gate, not tracked: `reports` is owner-only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, data.clinicId, activeTab, reportRange.from, reportRange.to]);

  /**
   * Everything the report shows, derived once. A patient counts as "new" when
   * that visit is the earliest we have for them anywhere in the range — an
   * approximation, but honest: UHIDs issued before this month's window still
   * exist, so a returning patient never shows as new.
   */
  const report = useMemo(() => {
    const seenPatient = new Set<string>();
    let newPatients = 0;
    let returningPatients = 0;
    let collected = 0;
    let cash = 0;
    let upi = 0;
    let pending = 0;
    let completed = 0;
    /** Pharmacy is not consultation income — an accountant must see it apart. */
    let medicinesTotal = 0;
    const byDoctor = new Map<string, { visits: number; collected: number }>();
    const byDay = new Map<string, number>();

    for (const v of reportVisits) {
      const key = v.patient_id ?? `name:${v.patient_name.toLowerCase()}|${v.phone}`;
      if (seenPatient.has(key)) returningPatients += 1;
      else {
        seenPatient.add(key);
        newPatients += 1;
      }
      // Fee + medicines: what the patient actually owes, matching the bill.
      const rowTotal = v.fee + (v.medicine_total ?? 0);
      medicinesTotal += v.medicine_total ?? 0;
      if (v.paid) {
        collected += rowTotal;
        // Stored lowercase in the DB; compared case-insensitively so a manual
        // row typed 'UPI' is not silently counted as cash.
        if ((v.payment_mode ?? '').toLowerCase() === 'upi') upi += rowTotal;
        else cash += rowTotal;
      } else {
        pending += rowTotal;
      }
      if (v.status === 'completed') completed += 1;
      const docName = doctors.find(d => d.id === v.doctor_id)?.name ?? 'Unassigned';
      const agg = byDoctor.get(docName) ?? { visits: 0, collected: 0 };
      agg.visits += 1;
      if (v.paid) agg.collected += rowTotal;
      byDoctor.set(docName, agg);
      const day = v.visit_date ?? '';
      byDay.set(day, (byDay.get(day) ?? 0) + 1);
    }

    const busiest = [...byDay.entries()].sort((a, b) => b[1] - a[1])[0];
    const activeDays = byDay.size;
    return {
      visits: reportVisits.length,
      newPatients,
      returningPatients,
      collected,
      cash,
      upi,
      pending,
      completed,
      medicinesTotal,
      consultationOnly: collected - medicinesTotal,
      byDoctor: [...byDoctor.entries()]
        .map(([name, v]) => ({ name, ...v }))
        .sort((a, b) => b.visits - a.visits),
      byDay: [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])),
      busiest,
      activeDays,
      avgPerDay: activeDays ? Math.round(reportVisits.length / activeDays) : 0,
    };
  }, [reportVisits, doctors]);

  const [apptDate, setApptDate] = useState(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  });
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [newAppt, setNewAppt] = useState({
    patientName: '', phone: '', time: '10:00', note: '', doctorId: '', appointmentPatientId: '' as string,
  });
  /** Repeat-patient lookup inside the token modal. */
  const [patientQuery, setPatientQuery] = useState('');
  const [patientMatches, setPatientMatches] = useState<PatientRow[]>([]);
  /** Patient being resolved on a token: null = brand new person. */
  const [linkedPatient, setLinkedPatient] = useState<PatientRow | null>(null);
  /** Force a new household member on a phone number already in use. */
  const [newHouseholdMember, setNewHouseholdMember] = useState(false);
  /** Full visit history for the patient open in the directory. */
  const [historyPatient, setHistoryPatient] = useState<PatientRow | null>(null);
  const [historyVisits, setHistoryVisits] = useState<Visit[]>([]);
  const [billingFilter, setBillingFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [newVisit, setNewVisit] = useState({
    // gender starts empty on purpose: a default of 'M' silently files every
    // female patient as male when the receptionist does not look at the field.
    name: '', phone: '', age: '', gender: '' as '' | 'M' | 'F' | 'O',
    doctorId: '', slot: 'Walk-in', paymentMode: 'Cash' as 'Cash' | 'UPI', paid: true,
    bp: '', temp: '', weight: '', spo2: '', address: '', abhaId: '',
    guardianName: '', guardianRelation: 'Mother', guardianPhone: '', guardianIdSeen: false,
    notes: ''
  });
  const [rxInput, setRxInput] = useState({ medicine: '', dosage: '1-0-1', days: '5 days' });
  /**
   * The medicine counter's line: drug, quantity, rate, batch. The doctor fills
   * it while prescribing (they are the one who knows the course), the desk can
   * adjust the rate. Only ever appended to a visit — never invented.
   */
  const [medInput, setMedInput] = useState({ name: '', qty: '1', unitPrice: '', batch: '' });
  const [newExpense, setNewExpense] = useState({ title: '', amount: '', category: 'Clinic' });
  const [newDoc, setNewDoc] = useState({
    name: '', specialty: '', qualification: '', regNo: '', council: '',
    email: '', phone: '', fee: '300',
  });
  // Inline editor for an existing doctor. Printing a prescription with a wrong
  // registration number is a compliance problem, so this must be correctable.
  const [editingDoc, setEditingDoc] = useState<Doctor | null>(null);
  /** Doctor row whose invite email is being sent, for the inline spinner. */
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [invite, setInvite] = useState({ email: '', role: 'reception' });
  const [inviteMsg, setInviteMsg] = useState<{ ok: boolean; text: string } | null>(null);

  /* ---------------------------------------------------------------- sync */
  // Row <-> UI mapping. Every write goes to Supabase; realtime brings it back.
  const mapDoctor = (d: DoctorRow): Doctor => ({
    id: d.id,
    name: d.name,
    specialty: d.specialty,
    qualification: d.qualification ?? '',
    regNo: d.reg_no ?? '',
    council: d.council ?? '',
    email: d.email ?? '',
    phone: d.phone ?? '',
    memberUserId: d.member_user_id ?? null,
    fee: d.fee,
    color: d.color ?? 'bg-blue-600',
    active: d.active !== false,
  });

  /**
   * The UHID lives on the patient row, not on the visit. It is looked up from
   * the loaded patient list so the queue can print "GH-0001" without a join on
   * every row; an unlinked legacy visit simply has none.
   */
  const uhidFor = (patientId: string | null) =>
    (patientId && patients.find(p => p.id === patientId)?.uhid) || '';

  const mapVisit = (v: VisitRow): Visit => ({
    id: v.id,
    token: v.token,
    name: v.patient_name,
    phone: v.phone,
    age: v.age ?? '-',
    gender: ((v.gender as Visit['gender']) || ''),
    doctorId: v.doctor_id ?? '',
    slot: v.slot ?? 'Walk-in',
    status: (v.status as Visit['status']) || 'waiting',
    fee: v.fee,
    paymentMode: ((v.payment_mode as Visit['paymentMode']) || 'Pending'),
    paid: Boolean(v.paid),
    bp: v.bp ?? '',
    temp: v.temp ?? '',
    weight: v.weight ?? '',
    spo2: v.spo2 ?? '',
    address: v.address ?? '',
    abhaId: v.abha_id ?? '',
    patientId: v.patient_id ?? '',
    patientNo: v.patient_no ?? null,
    // Resolved from the loaded patient list so the row can show GH-0001.
    uhid: uhidFor(v.patient_id),
    guardianName: v.guardian_name ?? '',
    guardianRelation: v.guardian_relation ?? '',
    guardianPhone: v.guardian_phone ?? '',
    guardianIdSeen: Boolean(v.guardian_id_seen),
    notes: v.notes ?? '',
    complaint: v.chief_complaint ?? '',
    diagnosis: v.diagnosis ?? '',
    allergies: v.allergies ?? '',
    rx: rxFromRow(v.rx),
    medicines: medicinesFromRow(v.medicines).map(m => ({
      name: m.name, qty: m.qty, unitPrice: m.unit_price, batch: m.batch ?? '',
    })),
    medicineTotal: v.medicine_total ?? 0,
    labs: labsFromRow(v.labs),
    followUp: v.follow_up ?? '',
    followUpDate: v.follow_up_date ?? '',
    date: v.visit_date ?? 'Today',
    history: historyFromRow(v.history),
  });

  const mapExpense = (e: ExpenseRow): Expense => ({
    id: e.id,
    title: e.title,
    amount: e.amount,
    category: e.category,
  });

  const hydrate = useCallback(() => {
    if (data.clinic) {
      const profile = {
        name: data.clinic.name,
        address: data.clinic.address,
        phone: data.clinic.phone,
        reviewUrl: data.clinic.reviewUrl,
        messageLang: data.clinic.messageLang,
      };
      setClinic(profile);
      // Only seeds the form when the user switches clinic (or after a save).
      // The 15s background poll must not wipe text being typed.
      if (!clinicDirtyRef.current) setClinicDraft(profile);
    }
    setDoctors(data.doctors.map(mapDoctor));
    // The patient list is loaded alongside the visit feed (for UHID display and
    // repeat-patient search); a failure leaves it empty rather than blocking.
    if (store && data.clinicId) {
      void store.listPatients(data.clinicId).then(setPatients);
      void store.loadMessageLog(data.clinicId).then(setMessageLog);
    }
    setVisits(data.visits.map(mapVisit));
    setExpenses(data.expenses.map(mapExpense));
    // uhidFor reads `patients`, and mapVisit calls it, so the patient list is
    // part of what this hydrate depends on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.clinic, data.doctors, data.visits, data.expenses, patients.length]);

  // The diary is per day: reload whenever the day or the clinic changes.
  useEffect(() => {
    if (!store || !data.clinicId) return;
    let alive = true;
    const id = setTimeout(() => {
      void store.loadAppointments(data.clinicId!, apptDate).then(rows => {
        if (alive) setAppointments(rows);
      });
    }, 0);
    return () => {
      alive = false;
      clearTimeout(id);
    };
  }, [store, data.clinicId, apptDate]);

  // Hydrate UI state from the live feed (deferred: syncing inside the effect
  // body would cascade renders).
  useEffect(() => {
    const id = setTimeout(hydrate, 0);
    return () => clearTimeout(id);
  }, [hydrate]);

  // Keep the open drawer in sync when a colleague edits the same visit
  useEffect(() => {
    const id = setTimeout(() => {
      if (!selectedVisit) return;
      const fresh = data.visits.find(v => v.id === selectedVisit.id);
      if (!fresh) {
        setSelectedVisit(null);
        return;
      }
      const mapped = mapVisit(fresh);
      if (JSON.stringify(mapped) !== JSON.stringify(selectedVisit)) setSelectedVisit(mapped);
    }, 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.visits]);

  // Rooms / ownership. Owner sees every doctor's queue.
  const ownerEmail = data.session?.email?.toLowerCase();
  const isOwner = Boolean(
    ownerEmail && (data.clinic?.ownerEmail ?? '').toLowerCase() === ownerEmail
  );
  // A signed-in doctor lands on their own desk (their email is on the record).
  const myDoctorDesk = doctors.find(d => d.email && d.email.toLowerCase() === ownerEmail);

  /**
   * An owner who is also the only doctor runs a one-person clinic: no
   * receptionist, no second doctor. They must not have to add themselves as a
   * doctor, raise a token on the owner screen, then switch the role dropdown to
   * a doctor desk to consult. The owner's screens already carry the full
   * consult flow (history, vitals, diagnosis, prescription, print), so the
   * owner desk is simply "front desk + doctor" — nothing to set up.
   *
   * With two or more doctors there is no way to guess which desk an owner wants
   * a new patient at, so the switcher stays front desk until they choose.
   */
  const soleDoctor = doctors.length === 1 ? doctors[0] : undefined;
  // An owner keeps the owner desk by default; the dashboard card below hands
  // them the consult screen for their own patients when they click one.
  const myDesk = isOwner ? undefined : (myDoctorDesk ?? soleDoctor);

  const role = roleOverride ?? myDesk?.id ?? 'owner';
  const actingRole = role === 'owner' && !isOwner ? 'reception' : role;
  /**
   * An owner who has switched to a doctor desk still owns the clinic: billing,
   * staff and settings must not vanish just because they are consulting. The
   * database already permits it, so only the menu was hiding it.
   */
  const ownerView = actingRole === 'owner' || isOwner;
  /**
   * Who may see money.
   *
   *  - the owner, always;
   *  - the reception desk, because taking cash is literally the job;
   *  - a doctor's desk, never. A doctor saw the clinic's collection, expenses
   *    and every colleague's revenue from their own screen.
   */
  const canSeeMoney = isOwner || actingRole === 'reception';
  /**
   * The doctor this owner is. Used to stamp their own doctor record when they
   * are the only one, so a prescription carries a real signature.
   */
  const selfDoctor = isOwner ? (myDoctorDesk ?? soleDoctor) : undefined;

  /**
   * Keep the feed's financial scope in step with the desk being viewed. Switching
   * from the owner desk to a doctor desk must drop the expense rows already in
   * memory, not just hide them in the markup.
   */
  useEffect(() => {
    const id = setTimeout(() => void data.refresh({ includeFinancials: canSeeMoney }), 0);
    return () => clearTimeout(id);
    // data.refresh is stable per clinic; canSeeMoney is the only thing that changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSeeMoney, data.clinicId]);

  /**
   * Apply the remembered theme once, after hydration. Deferred by a microtask so
   * the effect does not setState on its synchronous path.
   */
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = window.localStorage.getItem('clinicos.theme');
    } catch {
      // Storage blocked (private mode): stay on the default.
    }
    if (saved !== 'light') return;
    const id = setTimeout(() => setDarkMode(false), 0);
    return () => clearTimeout(id);
  }, []);

  /** Surface failures in-place; window.alert was blocking and easy to miss. */
  const notify = (error?: string) => {
    if (!error) return;
    console.error('[clinicos]', error);
    setBanner({ tone: 'error', text: error });
  };

  // Load errors from the feed become a dismissible banner, not a blank list.
  useEffect(() => {
    if (!store) return;
    return store.onPasswordRecovery(() => setRecovering(true));
  }, [store]);

  useEffect(() => {
    if (!data.error) return;
    const id = setTimeout(() => setBanner({ tone: 'error', text: data.error! }), 0);
    return () => clearTimeout(id);
  }, [data.error]);

  // The hook clears its own error on the next successful refresh, so dismiss
  // only has to hide the banner.

  // Keep the vitals draft in step with whatever visit is open.
  useEffect(() => {
    const id = setTimeout(() => {
      setVitalsDraft({
        bp: selectedVisit?.bp ?? '',
        temp: selectedVisit?.temp ?? '',
        weight: selectedVisit?.weight ?? '',
        spo2: selectedVisit?.spo2 ?? '',
        notes: selectedVisit?.notes ?? '',
      });
    }, 0);
    return () => clearTimeout(id);
  }, [selectedVisit?.id, selectedVisit?.bp, selectedVisit?.temp, selectedVisit?.weight, selectedVisit?.spo2, selectedVisit?.notes]);

  const handleAddVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!store || !data.clinicId) return;
    if (!newVisit.name.trim() || !newVisit.phone.trim()) return;
    // doctor_id is a uuid column. 'reception' and '' are not uuids, and passing
    // either straight through produced `invalid input syntax for type uuid`.
    if (!newVisit.doctorId || !UUID_RE.test(newVisit.doctorId)) {
      notify('Pick the doctor this patient is being booked with.');
      return;
    }
    const phoneDigits = newVisit.phone.replace(/\D/g, '');
    if (phoneDigits.length < 10) {
      notify('The patient\'s phone number must be 10 digits.');
      return;
    }
    // Same patient + same doctor + still waiting = an accidental double tap.
    if (
      data.visits.some(
        v =>
          v.phone.replace(/\D/g, '') === phoneDigits &&
          v.doctor_id === newVisit.doctorId &&
          v.status !== 'completed'
      )
    ) {
      notify('This patient already has a pending token with this doctor — check the queue.');
      return;
    }
    const doc = doctors.find(d => d.id === newVisit.doctorId);

    // Resolve the person before the visit: this is what makes a returning
    // patient one record with a UHID instead of a fresh row every time.
    let patientId: string | undefined = linkedPatient?.id;
    let patientNo: number | undefined = linkedPatient?.patient_no;
    const { patient, error: patientError } = await store.ensurePatient(data.clinicId, {
      name: newVisit.name,
      phone: newVisit.phone,
      age: newVisit.age,
      gender: newVisit.gender,
      address: newVisit.address,
      abhaId: newVisit.abhaId,
      guardianName: newVisit.guardianName,
      guardianRelation: newVisit.guardianRelation,
      guardianPhone: newVisit.guardianPhone,
      newPatient: newHouseholdMember,
    });
    if (patientError) {
      // The token is what the patient in front of us needs. A failed identity
      // write is reported but must not cost them their place in the queue.
      notify(`Token saved without a patient record: ${patientError}`);
    } else if (patient) {
      patientId = patient.id;
      patientNo = patient.patient_no;
    }

    const { error } = await store.createVisit(data.clinicId, {
      doctorId: newVisit.doctorId,
      patientName: newVisit.name,
      phone: newVisit.phone,
      age: newVisit.age || '-',
      gender: newVisit.gender,
      slot: newVisit.slot,
      fee: doc ? doc.fee : 300,
      paid: newVisit.paid,
      paymentMode: newVisit.paymentMode,
      bp: newVisit.bp,
      temp: newVisit.temp,
      weight: newVisit.weight,
      spo2: newVisit.spo2,
      address: newVisit.address,
      abhaId: newVisit.abhaId,
      guardianName: newVisit.guardianName,
      guardianRelation: newVisit.guardianRelation,
      guardianPhone: newVisit.guardianPhone,
      guardianIdSeen: newVisit.guardianIdSeen,
      patientId,
      patientNo,
      notes: newVisit.notes,
    });
    if (error) {
      notify(error);
      return;
    }
    await data.refresh();
    setNewVisit({
      name: '', phone: '', age: '', gender: '',
      doctorId: bookingDoctorId() ?? '',
      slot: 'Walk-in',
      paymentMode: 'Cash', paid: true, bp: '', temp: '', weight: '', spo2: '',
      address: '', abhaId: '',
      guardianName: '', guardianRelation: 'Mother', guardianPhone: '', guardianIdSeen: false,
      notes: ''
    });
    setShowAddModal(false);
    setLinkedPatient(null);
    setNewHouseholdMember(false);
    setPatientQuery('');
    setPatientMatches([]);
  };

  // Optimistic UI update + write-through to Supabase.
  const updateVisit = (id: string, updates: Partial<Visit>) => {
    setVisits(prev => prev.map(v => v.id === id ? { ...v, ...updates } : v));
    if (selectedVisit && selectedVisit.id === id) {
      setSelectedVisit(prev => prev ? { ...prev, ...updates } : null);
    }
    if (!store) return;

    const patch: Record<string, unknown> = {};
    if (updates.name !== undefined) patch.patient_name = updates.name;
    if (updates.phone !== undefined) patch.phone = updates.phone;
    if (updates.age !== undefined) patch.age = updates.age;
    if (updates.gender !== undefined) patch.gender = updates.gender;
    if (updates.doctorId !== undefined) patch.doctor_id = updates.doctorId || null;
    if (updates.slot !== undefined) patch.slot = updates.slot;
    if (updates.status !== undefined) patch.status = updates.status;
    if (updates.fee !== undefined) patch.fee = updates.fee;
    if (updates.paymentMode !== undefined) patch.payment_mode = updates.paymentMode;
    if (updates.paid !== undefined) patch.paid = updates.paid;
    if (updates.bp !== undefined) patch.bp = updates.bp;
    if (updates.temp !== undefined) patch.temp = updates.temp;
    if (updates.weight !== undefined) patch.weight = updates.weight;
    if (updates.spo2 !== undefined) patch.spo2 = updates.spo2;
    if (updates.address !== undefined) patch.address = updates.address;
    if (updates.abhaId !== undefined) patch.abha_id = updates.abhaId;
    if (updates.guardianName !== undefined) patch.guardian_name = updates.guardianName;
    if (updates.guardianRelation !== undefined) patch.guardian_relation = updates.guardianRelation;
    if (updates.guardianPhone !== undefined) patch.guardian_phone = updates.guardianPhone;
    if (updates.guardianIdSeen !== undefined) patch.guardian_id_seen = updates.guardianIdSeen;
    if (updates.notes !== undefined) patch.notes = updates.notes;
    if (updates.complaint !== undefined) patch.chief_complaint = updates.complaint;
    if (updates.diagnosis !== undefined) patch.diagnosis = updates.diagnosis;
    if (updates.allergies !== undefined) patch.allergies = updates.allergies;
    if (updates.rx !== undefined) patch.rx = updates.rx;
    if (updates.medicines !== undefined) {
      patch.medicines = updates.medicines;
      patch.medicine_total = updates.medicines.reduce(
        (sum, m) => sum + Math.round(m.qty * m.unitPrice),
        0
      );
    }
    if (updates.labs !== undefined) patch.labs = updates.labs;
    if (updates.followUp !== undefined) patch.follow_up = updates.followUp;
    if (updates.followUpDate !== undefined) patch.follow_up_date = updates.followUpDate || null;
    if (updates.history !== undefined) patch.history = updates.history;
    if (Object.keys(patch).length) void store.updateVisit(id, patch).then(r => notify(r.error));
  };

  /** Commit the vitals/notes draft for the open visit once, on blur. */
  const commitVitals = () => {
    if (!selectedVisit) return;
    const patch: Partial<Visit> = {};
    (['bp', 'temp', 'weight', 'spo2', 'notes'] as const).forEach(key => {
      if (vitalsDraft[key] !== selectedVisit[key]) patch[key] = vitalsDraft[key];
    });
    if (Object.keys(patch).length) updateVisit(selectedVisit.id, patch);
  };

  /* ------------------------------------------------------------- expenses */
  const addExpenseRow = async () => {
    if (!store || !data.clinicId) return;
    if (!newExpense.title.trim() || !newExpense.amount) return;
    const amount = Number(newExpense.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      notify('The expense amount must be greater than 0.');
      return;
    }
    const { error } = await store.addExpense(data.clinicId, {
      title: newExpense.title.trim(),
      amount: Math.round(amount),
      category: newExpense.category || 'Clinic',
    });
    if (error) {
      notify(error);
      return;
    }
    setNewExpense({ title: '', amount: '', category: 'Clinic' });
    await data.refresh();
  };

  const removeExpenseRow = async (id: string) => {
    if (!store) return;
    const { error } = await store.deleteExpense(id);
    if (error) {
      notify(error);
      return;
    }
    await data.refresh();
  };

  const callNextForDoctor = (docId: string) => {
    const current = visits.find(v => v.doctorId === docId && v.status === 'in_consultation');
    const next = visits.find(v => v.doctorId === docId && v.status === 'waiting');
    if (current) updateVisit(current.id, { status: 'completed' });
    if (next) updateVisit(next.id, { status: 'in_consultation' });
  };

  const transferDoctor = (visitId: string, targetDocId: string) => {
    if (!UUID_RE.test(targetDocId)) {
      notify('Pick a doctor to transfer this patient to.');
      return;
    }
    const currentVisit = visits.find(v => v.id === visitId);
    if (!currentVisit) return;
    const oldDoc = doctors.find(d => d.id === currentVisit.doctorId);
    const updatedHistory = [
      { date: 'Today (Transfer)', doctor: oldDoc?.name || 'Doctor', note: currentVisit.notes || 'Referred' },
      ...currentVisit.history
    ];
    updateVisit(visitId, { doctorId: targetDocId, status: 'waiting', history: updatedHistory });
    setSelectedVisit(null);
  };

  const rebookVisit = async (v: Visit) => {
    if (!store || !data.clinicId) return;
    const doc = doctors.find(d => d.id === v.doctorId);
    const { error } = await store.createVisit(data.clinicId, {
      doctorId: v.doctorId,
      patientName: v.name,
      phone: v.phone,
      age: v.age,
      gender: v.gender,
      slot: 'Walk-in',
      fee: doc ? doc.fee : v.fee,
      paid: false,
      paymentMode: 'Pending',
      bp: '', temp: '', weight: '', spo2: '', notes: '',
    });
    if (error) {
      notify(error);
      return;
    }
    const rows = await store.loadVisits(data.clinicId);
    const fresh = rows.slice().sort((a, b) => b.token - a.token)[0];
    if (fresh && v.notes) {
      // carry the previous note into the new visit's history
      void store.updateVisit(fresh.id, {
        history: [
          { date: 'Previous Visit', doctor: doc?.name || 'Doctor', note: v.notes || 'Follow-up' },
          ...v.history,
        ],
      });
    }
    await data.refresh();
    setActiveTab('queue');
  };

  /** Mirror the saved profile locally so the header/WhatsApp text update. */
  const saveClinicField = (patch: Partial<typeof DEFAULT_CLINIC>) => {
    setClinic(prev => ({ ...prev, ...patch }));
  };

  const exportCSV = () => {
    const headers = ['Token,Patient,Phone,Age,Doctor,Status,Fee,PaymentMode,Paid'];
    const rows = visits.map(v => {
      const docName = doctors.find(d => d.id === v.doctorId)?.name || '';
      return `${v.token},"${v.name}",${v.phone},${v.age},"${docName}",${v.status},${v.fee},${v.paymentMode},${v.paid}`;
    });
    const blob = new Blob([headers.concat(rows).join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ClinicOS_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  /**
   * Everything a message needs to know about one visit. Built in one place so
   * every button on every screen writes the same facts the same way.
   */
  const messageContext = (v: Visit): MessageContext => {
    const doc = doctors.find(d => d.id === v.doctorId);
    return {
      clinicName: clinic.name,
      clinicPhone: clinic.phone,
      clinicAddress: clinic.address,
      reviewUrl: clinic.reviewUrl,
      patientName: v.name,
      uhid: v.uhid,
      token: v.token,
      doctorName: doc?.name,
      doctorSpecialty: doc?.specialty,
      doctorRegNo: doc?.regNo,
      doctorCouncil: doc?.council,
      fee: v.fee,
      paid: v.paid,
      paymentMode: v.paymentMode,
      pendingAmount: v.paid ? 0 : v.fee,
      rx: v.rx,
      labs: v.labs,
      notes: v.notes,
      followUp: v.followUp,
      followUpDate: v.followUpDate,
      slot: v.slot,
      guardianName: v.guardianName,
      guardianRelation: v.guardianRelation,
      allergies: v.allergies,
    };
  };

  /**
   * Remember what was handed to WhatsApp. Logging never blocks or fails the
   * send — the message is already open in the patient's chat by then.
   */
  const logSent = (args: {
    text: string;
    lang: MessageLang;
    kind: MessageTemplateId;
    phone: string;
    visit?: Visit | null;
    patient?: PatientRow | null;
  }) => {
    if (!store || !data.clinicId) return;
    void store.logMessage({
      clinicId: data.clinicId,
      patientId: args.visit?.patientId || args.patient?.id || null,
      visitId: args.visit?.id ?? null,
      template: args.kind,
      lang: args.lang,
      phone: args.phone,
      body: args.text,
    });
    // Optimistic: the new row appears in the log without a refetch.
    setMessageLog(prev => [
      {
        id: `local-${Date.now()}`,
        clinic_id: data.clinicId!,
        patient_id: args.visit?.patientId || args.patient?.id || null,
        visit_id: args.visit?.id ?? null,
        template: args.kind,
        lang: args.lang,
        phone: args.phone,
        body: args.text,
        sent_by: null,
        created_at: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  /** The message menu for one visit. Opened by the WhatsApp button. */
  const [messageFor, setMessageFor] = useState<Visit | null>(null);
  /** Which ready-made message is previewed inside that menu. */
  const [messageKind, setMessageKind] = useState<MessageTemplateId>('token-issued');
  /** Messaging straight from a patient record with no visit open. */
  const [patientMessage, setPatientMessage] = useState<PatientRow | null>(null);

  /**
   * Open the message menu on the template that fits the moment, so the usual
   * case really is one click: "Remind" on a follow-up opens with the follow-up
   * message already composed.
   */
  const openMessageMenu = (v: Visit, kind?: MessageTemplateId) => {
    const suggested = kind ?? suggestTemplates(messageContext(v))[0]?.id ?? 'token-issued';
    setMessageKind(suggested);
    setMessageFor(v);
  };

  /** Context for a patient record with no today's-visit attached. */
  const patientMessageContext = (p: PatientRow): MessageContext => {
    const lastVisit = visits.find(v => v.patientId === p.id);
    return {
      clinicName: clinic.name,
      clinicPhone: clinic.phone,
      clinicAddress: clinic.address,
      reviewUrl: clinic.reviewUrl,
      patientName: p.name,
      uhid: p.uhid,
      doctorName: lastVisit ? doctors.find(d => d.id === lastVisit.doctorId)?.name : undefined,
      guardianName: p.guardian_name,
      guardianRelation: p.guardian_relation,
      followUpDate: lastVisit?.followUpDate,
      followUp: lastVisit?.followUp,
      notes: lastVisit?.notes,
    };
  };


  /**
   * What the patient owes on a visit: the consultation fee plus whatever the
   * clinic handed them in medicines. A clinic that dispenses nothing has
   * medicineTotal = 0 on every row, so these figures are unchanged for it.
   * Declared first — the totals below run during render and would hit the
   * temporal dead zone if this came later.
   */
  const visitTotal = (v: Visit) => v.fee + v.medicineTotal;
  const totalCollected = visits.filter(v => v.paid).reduce((s, v) => s + visitTotal(v), 0);
  /**
   * Patients registered since the 1st — the "is the clinic growing?" number an
   * owner asks without opening the monthly report.
   */
  const newThisMonth = useMemo(() => {
    const now = new Date();
    const first = new Date(now.getFullYear(), now.getMonth(), 1);
    return patients.filter(p => p.created_at && new Date(p.created_at) >= first).length;
  }, [patients]);

  const cashTotal = visits.filter(v => v.paid && v.paymentMode === 'Cash').reduce((s, v) => s + visitTotal(v), 0);
  const upiTotal = visits.filter(v => v.paid && v.paymentMode === 'UPI').reduce((s, v) => s + visitTotal(v), 0);
  const pendingTotal = visits.filter(v => !v.paid).reduce((s, v) => s + visitTotal(v), 0);
  /** Medicines dispensed today, split out of the collection on purpose. */
  const medicineToday = visits.reduce((s, v) => s + v.medicineTotal, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);

  const filteredVisits = visits.filter(v => {
    const matchesRole = actingRole === 'owner' || actingRole === 'reception' ? true : v.doctorId === actingRole;
    const matchesSearch = v.name.toLowerCase().includes(search.toLowerCase()) || v.phone.includes(search);
    return matchesRole && matchesSearch;
  });

  const activeDoc = doctors.find(d => d.id === role);

  /**
   * Which patients this account is actually answerable for. An owner sees the
   * whole clinic, so their own OPD list must be narrowed to the doctors whose
   * desk they run — otherwise "my patients" means "everybody".
   */
  const myOwnVisitIds = actingRole === 'owner'
    ? undefined
    : new Set(visits.filter(v => v.doctorId === actingRole).map(v => v.id));
  /**
   * "Already reminded today?" — a patient counts as reminded when a
   * follow-up-due message was logged for their visit (or their number) today.
   * The bulk send uses this so one click cannot nag the same person twice.
   */
  const remindedToday = (v: Visit) => {
    const today = new Date().toISOString().slice(0, 10);
    const digits = v.phone.replace(/\D/g, '');
    return messageLog.some(
      m =>
        m.created_at.slice(0, 10) === today &&
        (m.template === 'follow-up-due' || m.template === 'follow-up-tomorrow') &&
        (m.visit_id === v.id || (digits && m.phone.replace(/\D/g, '') === digits))
    );
  };

  /** Follow-ups still to be sent today, scoped to the desk in use. */
  const pendingReminders = filteredVisits.filter(v => v.followUp && !remindedToday(v));

  /**
   * Bulk send. WhatsApp links must be opened one at a time or the browser blocks
   * them, so this walks the list with the composer and remembers where it is.
   */
  const startBulkReminders = () => {
    if (pendingReminders.length === 0) {
      setBanner({ tone: 'ok', text: 'Every follow-up has already been reminded today.' });
      return;
    }
    setBulkIndex(0);
    openMessageMenu(pendingReminders[0], 'follow-up-due');
  };

  const advanceBulk = () => {
    if (bulkIndex === null) return;
    const next = bulkIndex + 1;
    const remaining = pendingReminders[next];
    if (!remaining) {
      setBulkIndex(null);
      setMessageFor(null);
      setBanner({ tone: 'ok', text: 'Follow-up reminders sent. The list below is updated.' });
      return;
    }
    setBulkIndex(next);
    openMessageMenu(remaining, 'follow-up-due');
  };

  /** Minors still waiting without a recorded guardian — a consent risk, not an error. */
  const minorsWithoutGuardian = visits.filter(
    v =>
      (!myOwnVisitIds || myOwnVisitIds.has(v.id)) &&
      minorBand(v.age) !== null &&
      !v.guardianName.trim() &&
      v.status !== 'completed'
  );

  /**
   * The doctor a new token should be booked under.
   *
   * `actingRole` can be 'reception' — a front-desk mode, not a doctor. Sending it
   * as doctor_id fails with `invalid input syntax for type uuid: "reception"`,
   * which is what the owner saw when raising a token as a receptionist.
   *
   * A receptionist books into the doctor currently on duty; if nobody is
   * selected that is the first active doctor. Null is a valid answer when the
   * clinic has no doctors at all, and the caller must not insert in that case.
   */
  const bookingDoctorId = (): string | null => {
    const direct = doctors.find(d => d.id === role);
    if (direct) return direct.id;
    return doctors[0]?.id ?? null;
  };

  /** Reload the diary for the day being viewed. */
  const refreshAppointments = async () => {
    if (!store || !data.clinicId) return;
    setAppointments(await store.loadAppointments(data.clinicId, apptDate));
  };

  /**
   * Book a slot. Nothing is reserved as a token yet — the token is issued when
   * the patient actually arrives, which is how an OPD runs.
   */
  const bookAppointment = async () => {
    if (!store || !data.clinicId) return;
    const doctorId = newAppt.doctorId || bookingDoctorId();
    if (!doctorId || !UUID_RE.test(doctorId)) {
      notify('Pick the doctor this appointment is with.');
      return;
    }
    if (!newAppt.patientName.trim() || newAppt.phone.replace(/\D/g, '').length < 10) {
      notify('A name and a 10-digit phone number are needed to book.');
      return;
    }
    if (!newAppt.time) {
      notify('Pick a time for the appointment.');
      return;
    }
    const { error } = await store.addAppointment(data.clinicId, {
      doctorId,
      patientId: newAppt.appointmentPatientId || null,
      date: apptDate,
      time: newAppt.time,
      patientName: newAppt.patientName.trim(),
      phone: newAppt.phone.trim(),
      note: newAppt.note,
    });
    if (error) {
      notify(error);
      return;
    }
    setNewAppt({ patientName: '', phone: '', time: '10:00', note: '', doctorId: '', appointmentPatientId: '' });
    await refreshAppointments();
    setBanner({ tone: 'ok', text: 'Appointment booked. Send the confirmation from its row.' });
  };

  /**
   * The patient arrived: raise the token through the normal path and link the
   * appointment to it, so the diary shows who actually turned up.
   */
  const checkInAppointment = async (appt: AppointmentRow) => {
    if (!store || !data.clinicId) return;
    const doctorId = appt.doctor_id && UUID_RE.test(appt.doctor_id) ? appt.doctor_id : bookingDoctorId();
    if (!doctorId) {
      notify('Add a doctor before checking patients in.');
      return;
    }
    const doc = doctors.find(d => d.id === doctorId);
    const { patient } = await store.ensurePatient(data.clinicId, {
      name: appt.patient_name,
      phone: appt.phone,
    });
    const { error, visit } = await store.createVisit(data.clinicId, {
      doctorId,
      patientName: appt.patient_name,
      phone: appt.phone,
      age: '-',
      gender: '',
      slot: appt.scheduled_time || 'Walk-in',
      fee: doc ? doc.fee : 300,
      paid: false,
      paymentMode: 'Pending',
      bp: '', temp: '', weight: '', spo2: '', notes: appt.note,
      patientId: patient?.id,
      patientNo: patient?.patient_no,
    });
    if (error) {
      notify(error);
      return;
    }
    if (visit) await store.updateAppointment(appt.id, { status: 'arrived', visitId: visit.id });
    await data.refresh();
    await refreshAppointments();
    setBanner({ tone: 'ok', text: `${appt.patient_name} checked in — token raised.` });
  };

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; ownerOnly?: boolean }[] = [
    { id: 'dashboard', label: 'Owner Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, ownerOnly: true },
    { id: 'queue', label: 'OPD Queue', icon: <Stethoscope className="w-4 h-4" /> },
    { id: 'appointments', label: 'Appointments', icon: <CalendarDays className="w-4 h-4" /> },
    { id: 'followups', label: 'Follow-ups', icon: <Bell className="w-4 h-4" /> },
    { id: 'patients', label: 'Patients', icon: <Users className="w-4 h-4" /> },
    { id: 'reports', label: 'Monthly Report', icon: <BarChart3 className="w-4 h-4" />, ownerOnly: true },
    { id: 'billing', label: 'Billing & Accounts', icon: <Receipt className="w-4 h-4" />, ownerOnly: true },
    { id: 'doctors', label: 'Doctors & Staff', icon: <UserPlus className="w-4 h-4" />, ownerOnly: true },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  /* ------------------------------------------------------------ gating */
  if (!isSupabaseConfigured || !store) {
    return (
      <div className="glass-bg grid min-h-dvh w-full place-items-center p-6 text-center">
        <div className="max-w-md text-slate-200">
          <ShieldCheck className="w-8 h-8 mx-auto mb-3 text-amber-300" />
          <h1 className="font-bold text-lg text-white">Configure Supabase</h1>
          <p className="mt-1 text-sm">
            <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> must be set,
            then reload the app.
          </p>
        </div>
      </div>
    );
  }

  if (data.loading) {
    return (
      <div className="glass-bg grid min-h-dvh w-full place-items-center text-slate-300">
        <Loader2 className="w-5 h-5 mr-2 animate-spin" /> Loading ClinicOS…
      </div>
    );
  }

  if (recovering && store) {
    return (
      <PasswordRecovery
        store={store}
        onDone={async () => {
          setRecovering(false);
          await data.signOut();
        }}
      />
    );
  }

  // A rejected email link comes back as a redirect, not an error. Show that
  // before anything else so the user is never left staring at a login form that
  // ignores them.
  if (linkProblem) {
    return <LinkProblem store={store} onDismiss={() => setLinkProblem(false)} />;
  }

  if (!data.session) return <AuthGate store={store} />;

  // No password on the account yet: they got in through an emailed link or code.
  // Ask now, while they are already here, rather than leaving them to discover
  // the Settings card — which most people never do.
  if (data.session.needsPassword && !passwordPromptDismissed) {
    return (
      <SetPasswordGate
        store={store}
        email={data.session.email}
        onDone={() => setPasswordPromptDismissed(true)}
        onSkip={() => setPasswordPromptDismissed(true)}
      />
    );
  }

  // Signed in but no clinic visible. Either it is a brand-new account, or the
  // owner revoked access. Onboarding covers "create" and, when the user is
  // already a member but RLS hides the row, offers a way out instead of a
  // silent blank screen.
  if (!data.clinic) {
    return (
      <Onboarding
        store={store}
        email={data.session.email}
        onDone={async () => {
          await data.reloadClinics();
        }}
        onSignOut={() => void data.signOut()}
      />
    );
  }

  return (
    <div className={`min-h-screen flex transition-colors duration-200 glass-bg pb-20 lg:pb-0 ${darkMode ? 'dark-theme text-slate-100' : 'text-slate-900'}`}>
      {/* PRINTABLE A4 PRESCRIPTION — the only thing on paper */}
      {selectedVisit && (
        <div className="hidden print:block p-8 bg-white text-black w-full">
          <div className="border-b-2 border-slate-800 pb-4 mb-6 flex justify-between items-start">
            <div>
              <h1 className="text-2xl font-bold">{clinic.name}</h1>
              <p className="text-sm text-slate-600">{clinic.address} · {clinic.phone}</p>
            </div>
            <div className="text-right">
              <p className="font-bold">
                {doctors.find(d => d.id === selectedVisit.doctorId)?.name}
                {doctors.find(d => d.id === selectedVisit.doctorId)?.qualification
                  ? `, ${doctors.find(d => d.id === selectedVisit.doctorId)?.qualification}`
                  : ''}
              </p>
              <p className="text-xs text-slate-600">
                {doctors.find(d => d.id === selectedVisit.doctorId)?.specialty}
              </p>
              <p className="text-xs text-slate-600">
                Reg. No. {doctors.find(d => d.id === selectedVisit.doctorId)?.regNo || '—'}
                {doctors.find(d => d.id === selectedVisit.doctorId)?.council
                  ? ` · ${doctors.find(d => d.id === selectedVisit.doctorId)?.council}`
                  : ''}
              </p>
            </div>
          </div>
          <div className="flex justify-between text-sm mb-6 bg-slate-100 p-3 rounded">
            <span>
              <strong>Patient:</strong> {selectedVisit.name} ({selectedVisit.age}y/{genderShort(selectedVisit.gender)})
              {selectedVisit.uhid ? <span className="font-mono text-xs"> · {selectedVisit.uhid}</span> : null}
            </span>
            <span><strong>Phone:</strong> {selectedVisit.phone}</span>
            <span><strong>Token:</strong> #{selectedVisit.token}</span>
            <span><strong>Date:</strong> {new Date().toLocaleDateString('en-IN')}</span>
          </div>
          {minorBand(selectedVisit.age) && (
            <div className="text-sm mb-4 bg-slate-100 p-3 rounded">
              <strong>Guardian:</strong>{' '}
              {selectedVisit.guardianName
                ? `${selectedVisit.guardianName} (${selectedVisit.guardianRelation || 'relationship not recorded'})${selectedVisit.guardianPhone ? ` · ${selectedVisit.guardianPhone}` : ''}`
                : 'not recorded — a minor needs a parent or guardian to consent'}
              {selectedVisit.guardianIdSeen ? ' · ID checked' : ''}
            </div>
          )}
          {(selectedVisit.complaint || selectedVisit.diagnosis || selectedVisit.allergies) && (
            <div className="text-sm mb-4 space-y-1 border-b pb-3">
              {selectedVisit.complaint && (
                <p><strong>Complaint:</strong> {selectedVisit.complaint}</p>
              )}
              {selectedVisit.diagnosis && (
                <p><strong>Diagnosis:</strong> {selectedVisit.diagnosis}</p>
              )}
              {selectedVisit.allergies && (
                <p><strong>Allergies:</strong> {selectedVisit.allergies}</p>
              )}
            </div>
          )}

          {(selectedVisit.bp || selectedVisit.temp || selectedVisit.weight || selectedVisit.spo2) && (
            <div className="text-xs mb-6 flex gap-6 border-b pb-3">
              {selectedVisit.bp && <span><strong>BP:</strong> {selectedVisit.bp}</span>}
              {selectedVisit.temp && <span><strong>Temp:</strong> {selectedVisit.temp}</span>}
              {selectedVisit.weight && <span><strong>Weight:</strong> {selectedVisit.weight}</span>}
              {selectedVisit.spo2 && <span><strong>SpO2:</strong> {selectedVisit.spo2}</span>}
            </div>
          )}
          <div className="min-h-[300px] space-y-5">
            <div>
              <h2 className="font-bold text-lg mb-2">Rx (Medicines):</h2>
              {selectedVisit.rx.length > 0 ? (
                <table className="w-full text-sm border border-slate-300">
                  <thead className="bg-slate-100">
                    <tr>
                      <th className="p-2 text-left border-b border-slate-300">#</th>
                      <th className="p-2 text-left border-b border-slate-300">Medicine</th>
                      <th className="p-2 text-left border-b border-slate-300">Dosage</th>
                      <th className="p-2 text-left border-b border-slate-300">Duration</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedVisit.rx.map((r, i) => (
                      <tr key={i} className="border-b border-slate-200">
                        <td className="p-2 text-black">{i + 1}</td>
                        <td className="p-2 font-semibold text-black">{r.medicine}</td>
                        <td className="p-2 text-black">{r.dosage}</td>
                        <td className="p-2 text-black">{r.days}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-sm text-slate-500">No medicines prescribed.</p>
              )}
            </div>
            {selectedVisit.labs.length > 0 && (
              <div>
                <h3 className="font-bold text-sm mb-1">Tests / Investigations Advised:</h3>
                <p className="text-sm">{selectedVisit.labs.join(', ')}</p>
              </div>
            )}
            {selectedVisit.notes && (
              <div>
                <h3 className="font-bold text-sm mb-1">Clinical Notes / Advice:</h3>
                <p className="whitespace-pre-line text-sm leading-relaxed">{selectedVisit.notes}</p>
              </div>
            )}
          </div>
          {selectedVisit.followUp && (
            <p className="mt-8 text-sm font-semibold">Follow-up: Please visit again after {selectedVisit.followUp}.</p>
          )}
        </div>
      )}

      {/* SIDEBAR NAVIGATION */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-300 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 print:hidden ${
        sidebarOpen ? 'translate-x-0' : '-translate-x-full'
      }`}>
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shadow">
              C+
            </div>
            <div>
              <div className="font-bold text-white text-sm leading-tight truncate max-w-[140px]">{clinic.name}</div>
              <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                <ShieldCheck className="w-3 h-3 text-emerald-400" />
                {isSupabaseConfigured ? 'Cloud Synced' : 'Demo Mode'}
              </div>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems
            .filter(item => !item.ownerOnly || ownerView)
            .map(item => (
              <button
                key={item.id}
                onClick={() => { setActiveTab(item.id); setSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  activeTab === item.id
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            ))}
        </nav>

        {/* Signed-in staff + live sync state */}
        <div className="p-4 border-t border-slate-800 space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-blue-600/20 border border-blue-500/40 grid place-items-center text-xs font-bold text-blue-300 uppercase">
              {(data.session?.email || '?').slice(0, 2)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold text-white truncate">{data.session?.email}</p>
              <p className="text-[10px] text-slate-400">
                {isOwner
                  ? `Clinic owner${actingRole !== 'owner' ? ` · viewing as ${activeDoc?.name ?? 'reception'}` : ''}`
                  : myDoctorDesk
                    ? 'Doctor'
                    : 'Reception'}
              </p>
            </div>
            <button
              onClick={() => void data.signOut()}
              title="Sign out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 text-[10px] font-semibold">
            {data.conn === 'live' ? (
              <><Wifi className="w-3.5 h-3.5 text-emerald-400" /><span className="text-emerald-400">Live sync on</span></>
            ) : data.conn === 'connecting' ? (
              <><Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" /><span className="text-amber-400">Connecting…</span></>
            ) : (
              <><WifiOff className="w-3.5 h-3.5 text-slate-400" /><span className="text-slate-400">Offline — retrying</span></>
            )}
          </div>

          <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block mb-1">
            Switch Active Role
          </label>
          <select
            value={role}
            onChange={(e) => { setRoleOverride(e.target.value); setSelectedVisit(null); }}
            className="w-full bg-slate-800 text-white text-xs font-semibold px-3 py-2 rounded-xl border border-slate-700 focus:outline-none"
          >
            <option value="owner" disabled={!isOwner}>
              {isOwner ? 'Owner / Admin (full access)' : 'Owner / Admin — no access for this account'}
            </option>
            <option value="reception">Receptionist (Front Desk)</option>
            {doctors.map(d => (
              <option key={d.id} value={d.id}>{d.name} ({d.specialty})</option>
            ))}
          </select>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 flex flex-col min-w-0 print:hidden">
        {/* Top Header */}
        <header className={`border-b sticky top-0 z-20 px-4 lg:px-8 py-3 flex items-center justify-between gap-4 transition-colors ${
          darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="lg:hidden p-2 rounded-xl hover:bg-slate-100">
              <Menu className="w-5 h-5 text-slate-700" />
            </button>
            <div>
              <h2 className="font-bold text-slate-900 text-lg capitalize">
                {activeTab === 'dashboard' ? 'Owner Command Center' :
                 activeTab === 'queue' ? (actingRole === 'owner' ? 'Live OPD Queue' : actingRole === 'reception' ? 'Reception Front Desk' : `${activeDoc?.name}'s Desk`) :
                 activeTab === 'appointments' ? 'Appointments' :
                 activeTab === 'followups' ? 'Follow-up Reminders' :
                 activeTab === 'patients' ? 'Patient Directory' :
                 activeTab === 'reports' ? 'Monthly Report' :
                 activeTab === 'billing' ? 'Billing & Accounts' :
                 activeTab === 'doctors' ? 'Doctors & Staff' : 'Settings'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative hidden sm:block">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search patient or phone..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-3 py-1.5 text-sm border border-slate-200 rounded-xl w-56 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              onClick={() => {
                const next = !darkMode;
                setDarkMode(next);
                try {
                  window.localStorage.setItem('clinicos.theme', next ? 'dark' : 'light');
                } catch {
                  // Not fatal: the toggle still works for this session.
                }
              }}
              title="Toggle Dark/Light Mode"
              className={`p-2 rounded-xl border transition ${
                darkMode ? 'border-slate-700 bg-slate-800 text-amber-400 hover:bg-slate-700' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                setNewVisit(prev => ({ ...prev, doctorId: bookingDoctorId() ?? '' }));
                setShowAddModal(true);
              }}
              className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-sm font-semibold shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              New Token
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {banner && (
            <div
              className={`flex items-start justify-between gap-3 rounded-2xl border p-4 text-sm ${
                banner.tone === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <span className="leading-relaxed text-slate-900">{banner.text}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => { setBanner(null); data.clearError(); }}
                  className="text-xs font-semibold underline"
                >
                  Dismiss
                </button>
                <button
                  onClick={() => { setBanner(null); data.clearError(); void data.refresh(); }}
                  className="text-xs font-semibold underline"
                >
                  Retry
                </button>
              </div>
            </div>
          )}

          {actingRole !== 'owner' && (
            <p className="text-xs text-slate-500">
              You are at the <strong>{actingRole === 'reception' ? 'Reception' : activeDoc?.name || 'Doctor'}</strong>
              desk — this dropdown only changes your view; access is enforced by the database.
              {isOwner && (
                <> Your billing, staff and settings stay available.</>
              )}
            </p>
          )}

          {/* TAB 1: OWNER DASHBOARD */}
          {activeTab === 'dashboard' && ownerView && (
            <div className="space-y-6">
              {/*
                Money is the owner's business, not the doctor's. A doctor sitting
                at their own desk saw the clinic's gross collection, expenses,
                net profit and every colleague's revenue. The doctor gets what a
                doctor needs — their own queue — and no clinic takings.
              */}
              {!canSeeMoney && (
                <p className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-500">
                  Clinic takings, expenses and other doctors&apos; revenue are visible to the owner
                  and the reception desk only. Your own OPD list is below.
                </p>
              )}

              {canSeeMoney && (<>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>GROSS COLLECTION</span>
                    <span className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg"><IndianRupee className="w-4 h-4" /></span>
                  </div>
                  <div className="text-3xl font-bold mt-2 text-slate-900">₹{totalCollected}</div>
                  <div className="text-xs text-slate-500 mt-1.5">
                    Cash ₹{cashTotal} · UPI ₹{upiTotal}
                    {medicineToday > 0 && (
                      <span className="block text-emerald-600 font-medium">
                        includes ₹{medicineToday} for medicines
                      </span>
                    )}
                  </div>
                </div>

                {isOwner && (<>
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>CLINIC EXPENSES</span>
                    <span className="p-1.5 bg-rose-50 text-rose-600 rounded-lg"><TrendingUp className="w-4 h-4" /></span>
                  </div>
                  <div className="text-3xl font-bold mt-2 text-rose-600">₹{totalExpenses}</div>
                  <div className="text-xs text-slate-500 mt-1.5">{expenses.length} items today</div>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>NET PROFIT (TODAY)</span>
                    <span className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg"><IndianRupee className="w-4 h-4" /></span>
                  </div>
                  <div className="text-3xl font-bold mt-2 text-emerald-600">₹{totalCollected - totalExpenses}</div>
                  <div className="text-xs text-slate-500 mt-1.5">Pending: ₹{pendingTotal}</div>
                </div>
                </>)}

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>PATIENT FLOW</span>
                    <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg"><Users className="w-4 h-4" /></span>
                  </div>
                  <div className="flex items-baseline gap-2 mt-2">
                    <span className="text-3xl font-bold text-slate-900">{visits.length}</span>
                    <span className="text-xs text-emerald-600 font-semibold">
                      {visits.filter(v => v.status === 'completed').length} Done
                    </span>
                  </div>
                  <button
                    onClick={exportCSV}
                    className="mt-3 w-full py-1.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                  <button
                    onClick={() => {
                      const medLine = medicineToday > 0
                        ? `\nOf which medicines: ₹${medicineToday}`
                        : '';
                      const summary = `*${clinic.name} - Daily Closing Report*\nDate: ${new Date().toLocaleDateString('en-IN')}\nTotal Patients: ${visits.length}\nGross Collection: ₹${totalCollected} (Cash: ₹${cashTotal} | UPI: ₹${upiTotal})${medLine}\nExpenses: ₹${totalExpenses}\n*Net Profit: ₹${totalCollected - totalExpenses}*\nPending Fees: ₹${pendingTotal}`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(summary)}`, '_blank');
                    }}
                    className="mt-1.5 w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Closing
                  </button>
                </div>
              </div>

              {isOwner && (
              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                  <h3 className="font-bold text-slate-900 mb-4 flex items-center gap-2">
                    <Stethoscope className="w-4 h-4 text-blue-600" /> Doctor-wise Revenue & Queue
                  </h3>
                  <div className="space-y-4">
                    {doctors.map(doc => {
                      const docVisits = visits.filter(v => v.doctorId === doc.id);
                      const docCollected = docVisits.filter(v => v.paid).reduce((s, v) => s + v.fee, 0);
                      const pct = totalCollected > 0 ? Math.round((docCollected / totalCollected) * 100) : 0;
                      return (
                        <div key={doc.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center gap-2.5">
                              <span className={`w-3 h-3 rounded-full ${doc.color}`}></span>
                              <span className="font-bold text-sm text-slate-900">{doc.name}</span>
                              <span className="text-xs text-slate-500">{doc.specialty}</span>
                            </div>
                            <span className="font-bold text-emerald-700 text-sm">₹{docCollected} ({pct}%)</span>
                          </div>
                          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div className={`h-full ${doc.color} rounded-full`} style={{ width: `${pct}%` }}></div>
                          </div>
                          <div className="flex justify-between text-xs text-slate-500 mt-2">
                            <span>{docVisits.length} Patients</span>
                            <span>{docVisits.filter(v => v.status === 'waiting').length} waiting</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900 mb-3 text-sm">Daily Expenses</h3>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {expenses.length === 0 && (
                        <p className="text-xs text-slate-400 py-2">No expenses recorded today.</p>
                      )}
                      {expenses.map(exp => (
                        <div key={exp.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 text-xs">
                          <span className="font-semibold text-slate-800">{exp.title}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-rose-600">-₹{exp.amount}</span>
                            <button onClick={() => void removeExpenseRow(exp.id)} title="Remove" className="text-slate-400 hover:text-rose-600">
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-200 space-y-2">
                    <input
                      placeholder="Expense title..."
                      value={newExpense.title}
                      onChange={e => setNewExpense({ ...newExpense, title: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl"
                    />
                    <div className="flex gap-2">
                      <input
                        type="number" placeholder="₹ Amount"
                        value={newExpense.amount}
                        onChange={e => setNewExpense({ ...newExpense, amount: e.target.value })}
                        className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-xl"
                      />
                      <button
                        onClick={() => void addExpenseRow()}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-semibold"
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              )}
              </>)}
            </div>
          )}

          {/* SOLO OWNER: the whole day, on one screen.
              A clinic with one doctor and no receptionist must not need the
              owner to add themselves as a doctor, then switch desks. This card
              raises the token and hands the same patient straight to the
              consult screen below. */}
          {activeTab === 'dashboard' && ownerView && selfDoctor && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                    <Stethoscope className="w-4 h-4 text-blue-600" /> My OPD today
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Every patient for {selfDoctor.name}. Add a token here and consult them straight
                    away — no need to switch to a doctor desk.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setNewVisit(prev => ({ ...prev, doctorId: selfDoctor.id }));
                    setShowAddModal(true);
                  }}
                  className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" /> New token
                </button>
              </div>

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                {visits.filter(v => v.doctorId === selfDoctor.id).slice(0, 5).map(v => (
                  <button
                    key={v.id}
                    onClick={() => {
                      setRoleOverride(selfDoctor.id);
                      setActiveTab('queue');
                      setSelectedVisit(v);
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2 hover:bg-slate-50 text-left"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="w-7 h-7 shrink-0 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold grid place-items-center">
                        #{v.token}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-slate-900 truncate">{v.name}</span>
                        <span className="block text-[11px] text-slate-500 truncate">
                          {v.age}y · {genderLabel(v.gender)} · {v.paid ? `Paid ₹${v.fee}` : `Unpaid ₹${v.fee}`}
                        </span>
                      </span>
                    </span>
                    <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      v.status === 'in_consultation' ? 'bg-blue-100 text-blue-700' :
                      v.status === 'waiting' ? 'bg-amber-100 text-amber-700' :
                      v.status === 'hold' ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {v.status === 'in_consultation' ? 'Inside' : v.status === 'waiting' ? 'Waiting' : v.status === 'hold' ? 'Hold' : 'Done'}
                    </span>
                  </button>
                ))}
                {visits.filter(v => v.doctorId === selfDoctor.id).length === 0 && (
                  <p className="px-3 py-6 text-center text-xs text-slate-400">
                    No patients yet today. Use “New token”.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Safeguarding, stated without blocking anyone: a waiting minor with no
              named adult is a consent risk the whole team should see. */}
          {minorsWithoutGuardian.length > 0 && activeTab !== 'queue' && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-amber-900 flex items-start gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {minorsWithoutGuardian.length} patient{minorsWithoutGuardian.length > 1 ? 's' : ''} under 18
                  waiting without a recorded guardian.
                </span>
              </p>
              <button
                onClick={() => setActiveTab('queue')}
                className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-semibold"
              >
                Review in queue
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && ownerView && !selfDoctor && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold text-slate-900 text-sm">Running this clinic alone?</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add yourself once under Doctors &amp; Staff and your own OPD list appears here —
                  token and consultation on one screen, no desk switching.
                </p>
              </div>
              <button
                onClick={() => setActiveTab('doctors')}
                className="bg-slate-900 text-white px-4 py-2 rounded-xl text-xs font-semibold shrink-0"
              >
                Add me as the doctor
              </button>
            </div>
          )}

          {/* TAB 2: OPD QUEUE */}
          {activeTab === 'queue' && (
            <div className="space-y-6">
              {actingRole !== 'owner' && activeDoc && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold text-white ${activeDoc.color}`}>
                      {activeDoc.specialty}
                    </span>
                    <p className="text-sm text-slate-500 mt-1">
                      Waiting: {filteredVisits.filter(v => v.status === 'waiting').length} · Completed: {filteredVisits.filter(v => v.status === 'completed').length}
                    </p>
                  </div>
                  <button
                    onClick={() => callNextForDoctor(activeDoc.id)}
                    className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl font-semibold text-sm flex items-center gap-2"
                  >
                    <UserCheck className="w-4 h-4" /> Call Next Patient
                  </button>
                </div>
              )}

              {/* The queue list and the consultation share the width only when a
                  patient is open. A doctor working through a consultation needs
                  the room far more than a list they have already read. */}
              <div className={`grid gap-6 ${selectedVisit ? 'lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]' : ''}`}>
                <div
                  className={`bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden ${
                    selectedVisit ? 'h-fit' : ''
                  }`}
                >
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 text-sm">Today&apos;s queue</h3>
                    <span className="text-xs text-slate-400">{filteredVisits.length}</span>
                  </div>
                  <div className={`divide-y divide-slate-100 ${selectedVisit ? 'max-h-[60vh] overflow-y-auto' : ''}`}>
                    {filteredVisits.map(v => {
                      const doc = doctors.find(d => d.id === v.doctorId);
                      return (
                        <div
                          key={v.id}
                          onClick={() => setSelectedVisit(v)}
                          className={`p-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 transition ${
                            selectedVisit?.id === v.id ? 'bg-blue-50/60' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-8 h-8 shrink-0 rounded-lg bg-slate-100 font-bold text-slate-700 flex items-center justify-center text-xs">
                              #{v.token}
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 text-sm truncate">
                                {v.name}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                {v.age}y/{genderShort(v.gender)}
                                {actingRole === 'owner' && doc ? ` · ${doc.name}` : ''}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={(e) => { e.stopPropagation(); openMessageMenu(v); }}
                              title="Ready-made WhatsApp message"
                              className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </button>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              v.status === 'in_consultation' ? 'bg-blue-100 text-blue-700' :
                              v.status === 'waiting' ? 'bg-amber-100 text-amber-700' :
                              v.status === 'hold' ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-700'
                            }`}>
                              {v.status === 'in_consultation' ? 'Inside' : v.status === 'waiting' ? 'Waiting' : v.status === 'hold' ? 'Hold' : 'Done'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                    {filteredVisits.length === 0 && (
                      <p className="px-4 py-8 text-center text-xs text-slate-400">
                        No patients in the queue yet.
                      </p>
                    )}
                  </div>
                </div>

                {!selectedVisit && (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm grid place-items-center py-20 text-slate-400 text-sm">
                    <div className="text-center">
                      <FileText className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      Select a patient from the queue to start the consultation.
                    </div>
                  </div>
                )}

                {selectedVisit && (() => {
                  const visitDoc = doctors.find(d => d.id === selectedVisit.doctorId);
                  const allergyKnown = selectedVisit.allergies.trim().length > 0;
                  const nkda = /^nkda|no known/i.test(selectedVisit.allergies.trim());
                  return (
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                      {/* ---- Patient banner: always visible, never squeezed ---- */}
                      <div className="border-b border-slate-200 bg-slate-50 px-5 py-4">
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="flex items-center gap-4 min-w-0">
                            <div className="w-16 h-16 shrink-0 rounded-2xl bg-slate-900 text-white flex flex-col items-center justify-center leading-none">
                              <span className="text-[9px] font-semibold tracking-wider text-slate-400">TOKEN</span>
                              <span className="text-2xl font-bold mt-0.5 text-white">{selectedVisit.token}</span>
                            </div>
                            <div className="min-w-0">
                              <h2 className="text-xl font-bold text-slate-900 truncate">
                                {selectedVisit.name}
                                {selectedVisit.uhid && (
                                  <span className="ml-2 align-middle font-mono text-[11px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                    {selectedVisit.uhid}
                                  </span>
                                )}
                              </h2>
                              <p className="text-sm text-slate-500 mt-0.5">
                                {selectedVisit.age}y · {genderLabel(selectedVisit.gender)}
                                {selectedVisit.phone ? ` · ${selectedVisit.phone}` : ''}
                              </p>
                              {(selectedVisit.address || selectedVisit.abhaId) && (
                                <p className="text-xs text-slate-500 mt-1 truncate">
                                  {selectedVisit.abhaId ? `ABHA ${selectedVisit.abhaId}` : ''}
                                  {selectedVisit.abhaId && selectedVisit.address ? ' · ' : ''}
                                  {selectedVisit.address}
                                </p>
                              )}
                              {visitDoc && (
                                <p className="text-xs text-slate-400 mt-1">
                                  {visitDoc.name}{visitDoc.qualification ? `, ${visitDoc.qualification}` : ''}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={() => updateVisit(selectedVisit.id, { paid: !selectedVisit.paid, paymentMode: !selectedVisit.paid ? 'Cash' : 'Pending' })}
                              className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${selectedVisit.paid ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}
                            >
                              {selectedVisit.paid ? `Paid ₹${selectedVisit.fee}` : `Unpaid · ₹${selectedVisit.fee}`}
                            </button>
                            <button
                              onClick={() => setSelectedVisit(null)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200"
                              aria-label="Close consultation"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Allergy state is a safety signal, so it is stated in words,
                            not implied by an empty box. */}
                        <div className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                          !allergyKnown
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : nkda
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}>
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {!allergyKnown
                            ? 'Allergies not recorded yet — ask the patient before prescribing.'
                            : nkda
                              ? `Allergies: ${selectedVisit.allergies}`
                              : `Allergy: ${selectedVisit.allergies} — check before prescribing.`}
                        </div>

                        {/* A minor cannot consent. The doctor must be able to see at a
                            glance who is answerable for this patient, and whether the
                            desk actually recorded that person. */}
                        {minorBand(selectedVisit.age) && (
                          <div className={`mt-2 rounded-xl px-3 py-2 text-xs font-semibold border ${
                            selectedVisit.guardianName
                              ? 'bg-slate-50 text-slate-700 border-slate-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}>
                            {selectedVisit.guardianName ? (
                              <span>
                                Minor · guardian {selectedVisit.guardianName}
                                {selectedVisit.guardianRelation ? ` (${selectedVisit.guardianRelation})` : ''}
                                {selectedVisit.guardianPhone ? ` · ${selectedVisit.guardianPhone}` : ''}
                                {selectedVisit.guardianIdSeen ? ' · ID checked' : ' · ID not checked'}
                              </span>
                            ) : (
                              <span>
                                Patient is {selectedVisit.age} — guardian not recorded. Obtain consent from a
                                parent or legal guardian before prescribing or doing any procedure.
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="p-5 space-y-5">
                        {/* ---- Status actions ---- */}
                        <div className="grid grid-cols-3 gap-2">
                          <button onClick={() => updateVisit(selectedVisit.id, { status: 'in_consultation' })} className="py-2.5 rounded-xl bg-blue-50 text-blue-700 text-sm font-semibold flex items-center justify-center gap-1.5">
                            <UserCheck className="w-4 h-4" /> Call In
                          </button>
                          <button onClick={() => updateVisit(selectedVisit.id, { status: 'hold' })} className="py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold flex items-center justify-center gap-1.5">
                            <PauseCircle className="w-4 h-4" /> Hold
                          </button>
                          <button onClick={() => updateVisit(selectedVisit.id, { status: 'completed' })} className="py-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-sm font-semibold flex items-center justify-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" /> Done
                          </button>
                        </div>

                        {/* ---- 1. Subjective ---- */}
                        <section>
                          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">1 · Complaint</h3>
                          <textarea
                            rows={2}
                            value={selectedVisit.complaint}
                            onChange={e => updateVisit(selectedVisit.id, { complaint: e.target.value })}
                            placeholder="Why the patient came in, in their own words"
                            className="w-full text-sm border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-blue-200"
                          />
                        </section>

                        {/* ---- 2. Objective ---- */}
                        <section>
                          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">2 · Vitals</h3>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {([
                              ['bp', 'BP', '120/80'],
                              ['temp', 'Temp °F', '98.6'],
                              ['weight', 'Weight kg', '70'],
                              ['spo2', 'SpO2 %', '98'],
                            ] as const).map(([key, label, hint]) => (
                              <label key={key} className="block">
                                <span className="block text-[11px] font-medium text-slate-500 mb-1">{label}</span>
                                <input
                                  value={vitalsDraft[key]}
                                  onChange={e => setVitalsDraft({ ...vitalsDraft, [key]: e.target.value })}
                                  onBlur={commitVitals}
                                  placeholder={hint}
                                  className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200"
                                />
                              </label>
                            ))}
                          </div>

                          <label className="block mt-3">
                            <span className="block text-[11px] font-medium text-slate-500 mb-1">Allergies</span>
                            <div className="flex gap-2">
                              <input
                                value={selectedVisit.allergies}
                                onChange={e => updateVisit(selectedVisit.id, { allergies: e.target.value })}
                                placeholder="e.g. Penicillin — rash"
                                className="flex-1 px-2.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200"
                              />
                              <button
                                onClick={() => updateVisit(selectedVisit.id, { allergies: 'NKDA' })}
                                className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 shrink-0"
                              >
                                No allergies
                              </button>
                            </div>
                          </label>
                        </section>

                        {/* ---- 3. Assessment ---- */}
                        <section>
                          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">3 · Diagnosis</h3>
                          <input
                            value={selectedVisit.diagnosis}
                            onChange={e => updateVisit(selectedVisit.id, { diagnosis: e.target.value })}
                            placeholder="Working diagnosis, e.g. Acute tonsillitis"
                            className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-200"
                          />
                        </section>

                        {/* ---- 4. Plan ---- */}
                        <section>
                          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">4 · Prescription</h3>

                          {selectedVisit.rx.length > 0 && (
                            <div className="space-y-1.5 mb-2">
                              {selectedVisit.rx.map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between bg-slate-50 px-3 py-2 rounded-lg text-sm border border-slate-200">
                                  <span className="min-w-0 truncate">
                                    <strong>{item.medicine}</strong>
                                    <span className="text-slate-500"> · {item.dosage} · {item.days}</span>
                                  </span>
                                  <button
                                    onClick={() => updateVisit(selectedVisit.id, { rx: selectedVisit.rx.filter((_, i) => i !== idx) })}
                                    className="text-slate-400 hover:text-rose-600 shrink-0 ml-2"
                                    aria-label={`Remove ${item.medicine}`}
                                  >
                                    <X className="w-4 h-4" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Medicine name gets its own row: at 5 of 12 columns it
                              truncated every real drug name. */}
                          <input
                            placeholder="Medicine name"
                            value={rxInput.medicine}
                            onChange={e => setRxInput({ ...rxInput, medicine: e.target.value })}
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg mb-1.5 focus:outline-none focus:ring-2 focus:ring-blue-200"
                          />
                          <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5">
                            <label className="block">
                              <span className="block text-[11px] font-medium text-slate-500 mb-1">Dosage</span>
                              <select
                                value={rxInput.dosage}
                                onChange={e => setRxInput({ ...rxInput, dosage: e.target.value })}
                                className="w-full px-2 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-200"
                              >
                                <option value="1-0-1">1-0-1 (morning, night)</option>
                                <option value="1-0-0">1-0-0 (morning)</option>
                                <option value="0-0-1">0-0-1 (night)</option>
                                <option value="1-1-1">1-1-1 (three times)</option>
                                <option value="SOS">SOS (if needed)</option>
                              </select>
                            </label>
                            <label className="block">
                              <span className="block text-[11px] font-medium text-slate-500 mb-1">Duration</span>
                              <input
                                placeholder="5 days"
                                value={rxInput.days}
                                onChange={e => setRxInput({ ...rxInput, days: e.target.value })}
                                className="w-full px-2 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200"
                              />
                            </label>
                            <button
                              onClick={() => {
                                if (!rxInput.medicine.trim()) return;
                                updateVisit(selectedVisit.id, { rx: [...selectedVisit.rx, rxInput] });
                                setRxInput({ medicine: '', dosage: '1-0-1', days: '5 days' });
                              }}
                              className="self-end px-4 py-2 bg-slate-900 text-white rounded-lg text-sm font-semibold"
                            >
                              Add
                            </button>
                          </div>
                        </section>

                        {/* ---- Medicines dispensed here ----
                            The paper slip says what was prescribed. This section
                            says what the clinic actually handed over and what it
                            costs — the second half of the bill, and the record
                            Schedule K asks a dispensing doctor to keep. Empty
                            for a clinic with no pharmacy, so nothing changes
                            for those. */}
                        <section>
                          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                            4b · Medicines given today
                            {selectedVisit.medicineTotal > 0 && (
                              <span className="ml-2 normal-case tracking-normal text-emerald-600 font-semibold">
                                ₹{selectedVisit.medicineTotal}
                              </span>
                            )}
                          </h3>

                          {selectedVisit.medicines.length > 0 && (
                            <div className="space-y-1.5 mb-2">
                              {selectedVisit.medicines.map((m, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-lg text-sm border border-slate-200">
                                  <span className="min-w-0 truncate">
                                    <strong>{m.name}</strong>
                                    <span className="text-slate-500">
                                      {' '}· {m.qty} × ₹{m.unitPrice}
                                      {m.batch ? ` · batch ${m.batch}` : ''}
                                    </span>
                                  </span>
                                  <span className="flex items-center gap-2 shrink-0">
                                    <span className="font-semibold text-slate-900">
                                      ₹{Math.round(m.qty * m.unitPrice)}
                                    </span>
                                    <button
                                      onClick={() => {
                                        if (!selectedVisit) return;
                                        updateVisit(selectedVisit.id, {
                                          medicines: selectedVisit.medicines.filter((_, i) => i !== idx),
                                        });
                                      }}
                                      className="text-slate-400 hover:text-rose-600"
                                      aria-label={`Remove ${m.name}`}
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}

                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              placeholder="Medicine"
                              value={medInput.name}
                              onChange={e => setMedInput({ ...medInput, name: e.target.value })}
                              className="col-span-2 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200"
                            />
                            <label className="block">
                              <span className="block text-[11px] font-medium text-slate-500 mb-1">Quantity</span>
                              <input
                                type="number"
                                min={1}
                                value={medInput.qty}
                                onChange={e => setMedInput({ ...medInput, qty: e.target.value })}
                                className="w-full px-2 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200"
                              />
                            </label>
                            <label className="block">
                              <span className="block text-[11px] font-medium text-slate-500 mb-1">Rate per unit (₹)</span>
                              <input
                                type="number"
                                min={0}
                                placeholder="0"
                                value={medInput.unitPrice}
                                onChange={e => setMedInput({ ...medInput, unitPrice: e.target.value })}
                                className="w-full px-2 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200"
                              />
                            </label>
                            <label className="block col-span-2">
                              <span className="block text-[11px] font-medium text-slate-500 mb-1">
                                Batch (needed for the dispensing register)
                              </span>
                              <input
                                placeholder="Optional"
                                value={medInput.batch}
                                onChange={e => setMedInput({ ...medInput, batch: e.target.value })}
                                className="w-full px-2 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200"
                              />
                            </label>
                            <button
                              onClick={() => {
                                if (!selectedVisit) return;
                                const qty = Number(medInput.qty);
                                const rate = Number(medInput.unitPrice);
                                if (!medInput.name.trim() || !Number.isFinite(qty) || qty <= 0) {
                                  notify('A medicine name and a quantity above 0 are needed.');
                                  return;
                                }
                                if (!Number.isFinite(rate) || rate < 0) {
                                  notify('The rate must be 0 or more. Enter 0 if it is given free.');
                                  return;
                                }
                                updateVisit(selectedVisit.id, {
                                  medicines: [
                                    ...selectedVisit.medicines,
                                    {
                                      name: medInput.name.trim(),
                                      qty,
                                      unitPrice: Math.round(rate),
                                      batch: medInput.batch.trim(),
                                    },
                                  ],
                                });
                                setMedInput({ name: '', qty: '1', unitPrice: '', batch: '' });
                              }}
                              className="col-span-2 py-2 bg-slate-900 text-white rounded-lg text-sm font-semibold"
                            >
                              Add medicine to bill
                            </button>
                          </div>
                          <p className="text-[11px] text-slate-400 mt-1.5">
                            Leave this empty if the patient buys medicines outside. Nothing is added to the bill.
                          </p>
                        </section>

                        {/* ---- Investigations ---- */}
                        <section>
                          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">Investigations</h3>
                          <div className="flex flex-wrap gap-1.5">
                            {LAB_OPTIONS.map(lab => {
                              const active = selectedVisit.labs.includes(lab);
                              return (
                                <button
                                  key={lab}
                                  onClick={() => {
                                    const nextLabs = active
                                      ? selectedVisit.labs.filter(l => l !== lab)
                                      : [...selectedVisit.labs, lab];
                                    updateVisit(selectedVisit.id, { labs: nextLabs });
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition ${
                                    active ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                  }`}
                                >
                                  {lab}
                                </button>
                              );
                            })}
                          </div>
                        </section>

                        {/* ---- Notes + follow-up ---- */}
                        <section>
                          <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">Notes &amp; follow-up</h3>
                          <textarea
                            rows={3}
                            value={vitalsDraft.notes}
                            onChange={e => setVitalsDraft({ ...vitalsDraft, notes: e.target.value })}
                            onBlur={commitVitals}
                            placeholder="Advice, diet, what to watch for"
                            className="w-full text-sm border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-blue-200"
                          />
                          <div className="grid sm:grid-cols-2 gap-2 mt-2">
                            <label className="block">
                              <span className="block text-[11px] font-medium text-slate-500 mb-1">Follow-up date</span>
                              <input
                                type="date"
                                value={selectedVisit.followUpDate}
                                onChange={e => updateVisit(selectedVisit.id, { followUpDate: e.target.value })}
                                className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200"
                              />
                            </label>
                            <label className="block">
                              <span className="block text-[11px] font-medium text-slate-500 mb-1">Follow-up note</span>
                              <input
                                value={selectedVisit.followUp}
                                onChange={e => updateVisit(selectedVisit.id, { followUp: e.target.value })}
                                placeholder="e.g. Review in 1 week"
                                className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200"
                              />
                            </label>
                          </div>
                        </section>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button onClick={() => window.print()} className="py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold flex items-center justify-center gap-1.5">
                            <Printer className="w-4 h-4" /> Print Rx
                          </button>
                          <button onClick={() => openMessageMenu(selectedVisit)} className="py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center justify-center gap-1.5">
                            <MessageCircle className="w-4 h-4" /> WhatsApp
                          </button>
                        </div>

                        <div className="pt-3 border-t border-slate-200">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1">
                            <ArrowRightLeft className="w-3.5 h-3.5" /> Transfer to another doctor
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {doctors.filter(d => d.id !== selectedVisit.doctorId).map(d => (
                              <button key={d.id} onClick={() => transferDoctor(selectedVisit.id, d.id)} className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-100">
                                → {d.name}
                              </button>
                            ))}
                            {doctors.length <= 1 && (
                              <p className="text-xs text-slate-400">This clinic has only one doctor.</p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* TAB 2B: FOLLOW-UPS & REPEAT VISIT AUTOMATION */}
          {activeTab === 'appointments' && (
            <div className="space-y-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-900 flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-blue-600" /> Diary
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Book a slot now, raise the token when the patient actually arrives.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const d = new Date(`${apptDate}T00:00:00`);
                      d.setDate(d.getDate() - 1);
                      setApptDate(d.toISOString().slice(0, 10));
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
                  >
                    ←
                  </button>
                  <input
                    type="date"
                    value={apptDate}
                    onChange={e => setApptDate(e.target.value)}
                    className="px-3 py-1.5 border border-slate-200 rounded-xl text-sm"
                  />
                  <button
                    onClick={() => {
                      const d = new Date(`${apptDate}T00:00:00`);
                      d.setDate(d.getDate() + 1);
                      setApptDate(d.toISOString().slice(0, 10));
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
                  >
                    →
                  </button>
                </div>
              </div>

              <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] gap-4 items-start">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                    <h3 className="font-bold text-slate-900 text-sm">
                      {new Date(`${apptDate}T00:00:00`).toLocaleDateString('en-IN', {
                        weekday: 'long',
                        day: 'numeric',
                        month: 'short',
                      })}
                    </h3>
                    <span className="text-xs text-slate-400">{appointments.length} booked</span>
                  </div>
                  {appointments.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-400">
                      Nothing booked for this day.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {appointments.map(a => {
                        const doc = doctors.find(d => d.id === a.doctor_id);
                        return (
                          <div key={a.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-14 shrink-0 text-center rounded-lg bg-slate-100 py-1">
                                <Clock className="w-3 h-3 mx-auto text-slate-400" />
                                <span className="block text-[11px] font-bold text-slate-700">
                                  {a.scheduled_time || '—'}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 truncate">
                                  {a.patient_name}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {a.phone}{doc ? ` · ${doc.name}` : ''}
                                  {a.note ? ` · ${a.note}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              {a.status === 'booked' ? (
                                <>
                                  <button
                                    onClick={() => void checkInAppointment(a)}
                                    className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold"
                                  >
                                    Check in
                                  </button>
                                  <button
                                    onClick={() =>
                                      openMessageMenu(
                                        {
                                          id: a.id,
                                          token: 0,
                                          name: a.patient_name,
                                          phone: a.phone,
                                          age: '',
                                          gender: '',
                                          doctorId: a.doctor_id ?? '',
                                          slot: a.scheduled_time,
                                          status: 'waiting',
                                          fee: doc?.fee ?? 0,
                                          paymentMode: 'Pending',
                                          paid: false,
                                          bp: '', temp: '', weight: '', spo2: '',
                                          address: '', abhaId: '',
                                          patientId: a.patient_id ?? '',
                                          patientNo: null,
                                          uhid: patients.find(p => p.id === a.patient_id)?.uhid ?? '',
                                          guardianName: '', guardianRelation: '', guardianPhone: '',
                                          guardianIdSeen: false,
                                          notes: a.note,
                                          complaint: '', diagnosis: '', allergies: '',
                                          rx: [], medicines: [], medicineTotal: 0,
                                          labs: [], followUp: '', followUpDate: '',
                                          date: a.scheduled_date, history: [],
                                        },
                                        'appointment-confirmed'
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                                  >
                                    Send confirmation
                                  </button>
                                  <button
                                    onClick={async () => {
                                      if (!store) return;
                                      await store.updateAppointment(a.id, { status: 'cancelled' });
                                      await refreshAppointments();
                                    }}
                                    className="px-2 py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                                  >
                                    Cancel
                                  </button>
                                </>
                              ) : (
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                  a.status === 'arrived' ? 'bg-emerald-100 text-emerald-700' :
                                  a.status === 'no_show' ? 'bg-amber-100 text-amber-700' :
                                  'bg-slate-200 text-slate-600'
                                }`}>
                                  {a.status === 'arrived' ? 'Checked in' : a.status === 'no_show' ? 'No show' : 'Cancelled'}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* BOOK A SLOT */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-2.5">
                  <h3 className="font-bold text-slate-900 text-sm">Book a slot</h3>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      value={newAppt.patientName}
                      onChange={async e => {
                        const term = e.target.value;
                        setNewAppt(prev => ({ ...prev, patientName: term, appointmentPatientId: '' }));
                        if (!store || !data.clinicId || term.trim().length < 2) {
                          setPatientMatches([]);
                          return;
                        }
                        setPatientMatches(await store.searchPatients(data.clinicId, term));
                      }}
                      placeholder="Patient name (or search a returning one)"
                      className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                    {patientMatches.length > 0 && !newAppt.appointmentPatientId && (
                      <div className="absolute z-10 mt-1 w-full rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 shadow-lg max-h-48 overflow-y-auto">
                        {patientMatches.map(p => (
                          <button
                            key={p.id}
                            onClick={() => {
                              setNewAppt(prev => ({
                                ...prev,
                                patientName: p.name,
                                phone: p.phone,
                                appointmentPatientId: p.id,
                              }));
                              setPatientMatches([]);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-slate-50"
                          >
                            <span className="block text-xs font-semibold text-slate-900">
                              {p.name} <span className="font-normal text-slate-400">· {p.uhid}</span>
                            </span>
                            <span className="block text-[11px] text-slate-500">{p.phone}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <input
                    type="tel"
                    value={newAppt.phone}
                    onChange={e => setNewAppt({ ...newAppt, phone: e.target.value })}
                    placeholder="Phone (10 digits)"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="time"
                      value={newAppt.time}
                      onChange={e => setNewAppt({ ...newAppt, time: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                    {doctors.length === 1 ? (
                      <div className="px-3 py-2 border border-slate-200 rounded-xl text-sm bg-slate-50 text-slate-700 truncate">
                        {doctors[0].name}
                      </div>
                    ) : (
                      <select
                        value={newAppt.doctorId || bookingDoctorId() || ''}
                        onChange={e => setNewAppt({ ...newAppt, doctorId: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                      >
                        {doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                    )}
                  </div>

                  <input
                    value={newAppt.note}
                    onChange={e => setNewAppt({ ...newAppt, note: e.target.value })}
                    placeholder="Reason (optional)"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />

                  <button
                    onClick={() => void bookAppointment()}
                    className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold"
                  >
                    Book appointment
                  </button>
                  <p className="text-[11px] text-slate-400 leading-snug">
                    One doctor cannot be booked twice at the same time. The token is issued at
                    check-in, so the queue stays a record of who actually came.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'followups' && (
            <div className="space-y-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-bold text-slate-900 flex items-center gap-2">
                    <Bell className="w-4 h-4 text-amber-500" />
                    Scheduled Follow-ups ({filteredVisits.filter(v => v.followUp).length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Send 1-click WhatsApp reminders or re-book returning patients into today&apos;s queue.
                  </p>
                </div>
                <button
                  onClick={startBulkReminders}
                  disabled={pendingReminders.length === 0}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  {pendingReminders.length === 0
                    ? 'All reminded today'
                    : `Remind all (${pendingReminders.length})`}
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                {filteredVisits.filter(v => v.followUp).length === 0 ? (
                  <div className="p-10 text-center text-slate-400 text-sm">
                    No follow-up reminders scheduled yet. Set a follow-up from the OPD Queue!
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredVisits.filter(v => v.followUp).map(v => {
                      const doc = doctors.find(d => d.id === v.doctorId);
                      return (
                        <div key={v.id} className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50 transition">
                          <div>
                            <div className="font-bold text-slate-900 flex items-center gap-2">
                              {v.name}
                              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-700">
                                Due: {v.followUp}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5">
                              {v.phone} · {doc?.name} ({doc?.specialty})
                            </div>
                            {v.notes && <div className="text-xs text-slate-400 mt-1 truncate max-w-md">{v.notes}</div>}
                            {remindedToday(v) && (
                              <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                                <CheckCircle2 className="w-3 h-3" /> Reminded today
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => openMessageMenu(v, 'follow-up-due')}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                            >
                              <MessageCircle className="w-3.5 h-3.5" /> Remind
                            </button>
                            <button
                              onClick={() => void rebookVisit(v)}
                              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5" /> Re-Book Token
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* WHAT WAS ACTUALLY SENT — the answer to "did we remind them?". */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 text-sm">Recent messages</h3>
                  <span className="text-xs text-slate-400">{messageLog.length}</span>
                </div>
                {messageLog.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">
                    Nothing sent yet. Every WhatsApp message the desk sends is recorded here.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {messageLog.slice(0, 25).map(m => {
                      const visit = visits.find(v => v.id === m.visit_id);
                      const patient = patients.find(p => p.id === m.patient_id);
                      return (
                        <div key={m.id} className="px-4 py-2.5 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900">
                              {visit?.name || patient?.name || m.phone}
                              <span className="ml-2 font-normal text-slate-400">
                                {MESSAGE_TEMPLATES.find(t => t.id === m.template)?.label || m.template}
                                {m.lang === 'hi' ? ' · हिंदी' : ' · English'}
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-500 truncate max-w-md">{m.body.split('\n')[0]}</p>
                          </div>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {new Date(m.created_at).toLocaleTimeString('en-IN', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: PATIENTS DIRECTORY */}
          {activeTab === 'patients' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-bold text-slate-900 text-sm">Registered patients</h3>
                  <span className="text-xs text-slate-400">
                    {patients.length}
                    {newThisMonth > 0 && (
                      <span className="ml-2 text-emerald-600 font-semibold">+{newThisMonth} this month</span>
                    )}
                  </span>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="p-4">UHID</th>
                      <th className="p-4">Patient</th>
                      <th className="p-4">Phone</th>
                      <th className="p-4">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {patients
                      .filter(p =>
                        !search ||
                        p.name.toLowerCase().includes(search.toLowerCase()) ||
                        p.phone_digits.includes(search.replace(/\D/g, '')) ||
                        p.uhid.toLowerCase().includes(search.toLowerCase())
                      )
                      .map(p => (
                        <tr key={p.id} className="hover:bg-slate-50">
                          <td className="p-4 font-mono text-xs font-semibold text-slate-700">{p.uhid}</td>
                          <td className="p-4 text-slate-900">
                            {p.name}
                            <span className="block text-xs font-normal text-slate-500">
                              {p.age ? `${p.age}y` : 'age not recorded'} · {genderLabel(p.gender)}
                              {p.patient_no > 1 ? ` · member ${p.patient_no}` : ''}
                            </span>
                          </td>
                          <td className="p-4 text-slate-600">
                            {p.phone}
                            {p.guardian_name && (
                              <span className="block text-[11px] text-slate-400">
                                Guardian: {p.guardian_name} ({p.guardian_relation})
                              </span>
                            )}
                          </td>
                          <td className="p-4">
                            <button
                              onClick={async () => {
                                setHistoryPatient(p);
                                setHistoryVisits([]);
                                if (!store) return;
                                const rows = await store.loadPatientVisits(p.id);
                                setHistoryVisits(rows.map(mapVisit));
                              }}
                              className="text-xs font-semibold text-blue-700 hover:underline"
                            >
                              History
                            </button>
                            <button
                              onClick={() => {
                                const latest = visits.find(v => v.patientId === p.id);
                                if (latest) {
                                  openMessageMenu(latest);
                                  return;
                                }
                                // No visit today: message them from the patient
                                // record itself, with a minimal context.
                                setPatientMessage(p);
                              }}
                              className="ml-3 text-xs font-semibold text-emerald-700 hover:underline"
                            >
                              Message
                            </button>
                          </td>
                        </tr>
                      ))}
                    {patients.length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-6 text-center text-xs text-slate-400">
                          No patients registered yet. Each token creates or links a patient record.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PATIENT HISTORY DRAWER */}
          {historyPatient && (
            <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
              <div className="bg-white w-full sm:max-w-2xl max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl shadow-xl">
                <div className="sticky top-0 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-900 text-sm truncate">
                      {historyPatient.name} <span className="font-mono text-xs text-slate-500">{historyPatient.uhid}</span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {historyPatient.phone}
                      {historyPatient.age ? ` · ${historyPatient.age}y` : ''} · {genderLabel(historyPatient.gender)}
                    </p>
                  </div>
                  <button onClick={() => setHistoryPatient(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                    <X className="w-4 h-4 text-slate-500" />
                  </button>
                </div>

                <div className="p-4 space-y-3">
                  {historyVisits.length === 0 && (
                    <p className="text-xs text-slate-400 text-center py-8">Loading or no visits yet.</p>
                  )}
                  {historyVisits.map(v => (
                    <div key={v.id} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                          {v.date} · token #{v.token}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          v.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                        }`}>
                          {v.status === 'completed' ? 'Done' : v.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {doctors.find(d => d.id === v.doctorId)?.name || 'Doctor not recorded'}
                      </p>
                      {(v.complaint || v.diagnosis) && (
                        <p className="text-xs text-slate-700 mt-1.5">
                          {v.complaint && <><strong>Complaint:</strong> {v.complaint}</>}
                          {v.complaint && v.diagnosis ? ' · ' : ''}
                          {v.diagnosis && <><strong>Diagnosis:</strong> {v.diagnosis}</>}
                        </p>
                      )}
                      {v.rx.length > 0 && (
                        <p className="text-xs text-slate-600 mt-1">
                          <strong>Rx:</strong> {v.rx.map(r => `${r.medicine} (${r.dosage}, ${r.days})`).join('; ')}
                        </p>
                      )}
                      {v.allergies && (
                        <p className="text-xs text-rose-700 mt-1"><strong>Allergies:</strong> {v.allergies}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: MONTHLY REPORT — owner only; it is the clinic's money page. */}
          {activeTab === 'reports' && isOwner && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center gap-2">
                  <button onClick={() => shiftReportMonth(-1)} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold" aria-label="Previous month">←</button>
                  <input
                    type="month"
                    value={reportMonth}
                    max={`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`}
                    onChange={e => { if (e.target.value) setReportMonth(e.target.value); }}
                    className="px-3 py-1.5 text-sm border border-slate-200 rounded-xl"
                  />
                  <button onClick={() => shiftReportMonth(1)} className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold" aria-label="Next month">→</button>
                </div>
                <div className="flex items-center gap-2">
                  {reportLoading && <Loader2 className="w-4 h-4 animate-spin text-slate-400" />}
                  <button
                    onClick={() => {
                      // Summary + per-day + per-doctor in one file: what an accountant asks for.
                      const lines: string[] = [];
                      lines.push(`Monthly report,${reportRange.label}`);
                      lines.push(`Visits,${report.visits}`);
                      lines.push(`New patients,${report.newPatients}`);
                      lines.push(`Returning patients,${report.returningPatients}`);
                      lines.push(`Consultations completed,${report.completed}`);
                      lines.push(`Collected,${report.collected}`);
                      lines.push(`Cash,${report.cash}`);
                      lines.push(`UPI,${report.upi}`);
                      lines.push(`Pending,${report.pending}`);
                      if (report.medicinesTotal > 0) {
                        lines.push(`  of which consultation fees,${report.consultationOnly}`);
                        lines.push(`  of which medicines,${report.medicinesTotal}`);
                      }
                      lines.push(`Clinic expenses,${reportExpenses.total}`);
                      lines.push(`Net profit,${report.collected - reportExpenses.total}`);
                      lines.push('');
                      lines.push('Doctor,Visits,Collected');
                      report.byDoctor.forEach(d => lines.push(`"${d.name}",${d.visits},${d.collected}`));
                      lines.push('');
                      lines.push('Date,Patients');
                      report.byDay.forEach(([d, n]) => lines.push(`${d},${n}`));
                      const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `ClinicOS_Monthly_${reportMonth}.csv`;
                      a.click();
                    }}
                    className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Export CSV
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>COLLECTED</span>
                    <span className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg"><IndianRupee className="w-4 h-4" /></span>
                  </div>
                  <div className="text-3xl font-bold mt-2 text-slate-900">₹{report.collected}</div>
                  <div className="text-xs text-slate-500 mt-1.5">
                    Cash ₹{report.cash} · UPI ₹{report.upi}
                    {report.medicinesTotal > 0 && (
                      <span className="block text-emerald-600 font-medium">
                        fees ₹{report.consultationOnly} · medicines ₹{report.medicinesTotal}
                      </span>
                    )}
                  </div>
                </div>
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>NET PROFIT</span>
                    <span className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg"><TrendingUp className="w-4 h-4" /></span>
                  </div>
                  <div className="text-3xl font-bold mt-2 text-emerald-600">₹{report.collected - reportExpenses.total}</div>
                  <div className="text-xs text-slate-500 mt-1.5">Expenses ₹{reportExpenses.total}</div>
                </div>
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>PATIENTS</span>
                    <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg"><Users className="w-4 h-4" /></span>
                  </div>
                  <div className="text-3xl font-bold mt-2 text-slate-900">{report.visits}</div>
                  <div className="text-xs text-slate-500 mt-1.5">{report.newPatients} new · {report.returningPatients} repeat</div>
                </div>
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>UNPAID</span>
                    <span className="p-1.5 bg-amber-50 text-amber-600 rounded-lg"><AlertTriangle className="w-4 h-4" /></span>
                  </div>
                  <div className="text-3xl font-bold mt-2 text-amber-700">₹{report.pending}</div>
                  <div className="text-xs text-slate-500 mt-1.5">Owed for this month</div>
                </div>
              </div>

              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                  <h3 className="font-bold text-slate-900 mb-4 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-blue-600" /> Patients per day
                  </h3>
                  {report.byDay.length === 0 ? (
                    <p className="text-sm text-slate-400 py-6 text-center">No visits recorded in {reportRange.label}.</p>
                  ) : (
                    <div className="flex items-end gap-1 h-32">
                      {(() => {
                        const peak = Math.max(...report.byDay.map(([, n]) => n), 1);
                        return report.byDay.map(([day, n]) => (
                          <div key={day} className="flex-1 flex flex-col items-center justify-end h-full group" title={`${day}: ${n} patients`}>
                            <span className="text-[9px] text-slate-400 mb-1 opacity-0 group-hover:opacity-100">{n}</span>
                            <div className="w-full bg-blue-500 rounded-t" style={{ height: `${Math.max((n / peak) * 100, 4)}%` }}></div>
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                  <div className="flex justify-between text-xs text-slate-500 mt-3 pt-3 border-t border-slate-200">
                    <span>{report.activeDays} clinic days · {report.avgPerDay} patients/day</span>
                    {report.busiest && <span>Busiest: {report.busiest[0]} ({report.busiest[1]})</span>}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                  <h3 className="font-bold text-slate-900 mb-3 flex items-center gap-2 text-sm">
                    <Stethoscope className="w-4 h-4 text-blue-600" /> Doctor-wise
                  </h3>
                  {report.byDoctor.length === 0 && <p className="text-xs text-slate-400 py-2">No data.</p>}
                  <div className="space-y-3">
                    {report.byDoctor.map(d => {
                      const pct = report.visits ? Math.round((d.visits / report.visits) * 100) : 0;
                      return (
                        <div key={d.name}>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="font-semibold text-slate-800">{d.name}</span>
                            <span className="text-slate-500">{d.visits} · ₹{d.collected}</span>
                          </div>
                          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                            <div className="h-full bg-slate-800 rounded-full" style={{ width: `${pct}%` }}></div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: BILLING & HISAAB */}
          {activeTab === 'billing' && canSeeMoney && (
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <div className="flex gap-2">
                  {(['all', 'paid', 'pending'] as const).map(f => (
                    <button key={f} onClick={() => setBillingFilter(f)} className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize ${billingFilter === f ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>
                      {f}
                    </button>
                  ))}
                </div>
                <button onClick={exportCSV} className="px-4 py-2 bg-slate-900 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="p-4">Token</th>
                      <th className="p-4">Patient</th>
                      <th className="p-4">Doctor</th>
                      <th className="p-4">Fee</th>
                      <th className="p-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visits.filter(v => billingFilter === 'all' ? true : billingFilter === 'paid' ? v.paid : !v.paid).map(v => (
                      <tr key={v.id}>
                        <td className="p-4 font-bold text-slate-900">#{v.token}</td>
                        <td className="p-4 text-slate-900">
                          {v.name}
                          <span className="block text-xs font-normal text-slate-500">
                            {v.age}y · {genderLabel(v.gender)}
                            {v.abhaId ? ` · ABHA ${v.abhaId}` : ''}
                          </span>
                        </td>
                        <td className="p-4 text-slate-700">{doctors.find(d => d.id === v.doctorId)?.name || '—'}</td>
                        <td className="p-4 font-semibold text-slate-900">
                          ₹{visitTotal(v)}
                          {v.medicineTotal > 0 && (
                            <span className="block text-[11px] font-normal text-slate-500">
                              fee ₹{v.fee} + medicines ₹{v.medicineTotal}
                            </span>
                          )}
                        </td>
                        <td className="p-4">
                          <button
                            onClick={() => updateVisit(v.id, { paid: !v.paid, paymentMode: !v.paid ? 'Cash' : 'Pending' })}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${v.paid ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}
                          >
                            {v.paid ? `Paid (${v.paymentMode})` : 'Pending (Mark Paid)'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Expenses live in their own table, so billing and the dashboard
                  read the same persisted numbers. Hidden from the reception
                  desk: it records what patients paid, not what the clinic spent. */}
              {isOwner && (<>
              <div className="grid md:grid-cols-3 gap-4">
                <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
                  <h3 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-rose-600" /> Today&apos;s Expenses ({expenses.length})
                  </h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {expenses.length === 0 && (
                      <p className="text-xs text-slate-400">No expenses recorded today.</p>
                    )}
                    {expenses.map(exp => (
                      <div key={exp.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 text-sm">
                        <span className="font-medium text-slate-800">{exp.title}</span>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-rose-600">-₹{exp.amount}</span>
                          <button onClick={() => void removeExpenseRow(exp.id)} className="text-slate-400 hover:text-rose-600">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 pt-3 border-t border-slate-200 flex flex-wrap gap-2">
                    <input
                      placeholder="Expense title (e.g. Tea, Salary)"
                      value={newExpense.title}
                      onChange={e => setNewExpense({ ...newExpense, title: e.target.value })}
                      className="flex-1 min-w-[10rem] px-3 py-1.5 text-sm border border-slate-200 rounded-xl"
                    />
                    <input
                      type="number"
                      placeholder="₹ Amount"
                      value={newExpense.amount}
                      onChange={e => setNewExpense({ ...newExpense, amount: e.target.value })}
                      className="w-32 px-3 py-1.5 text-sm border border-slate-200 rounded-xl"
                    />
                    <button
                      onClick={() => void addExpenseRow()}
                      className="px-4 py-1.5 bg-slate-900 text-white rounded-xl text-sm font-semibold"
                    >
                      + Add
                    </button>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-2 text-sm">
                  <h3 className="font-bold text-slate-900 mb-1">Hisaab</h3>
                  <div className="flex justify-between"><span className="text-slate-500">Collection</span><span className="font-semibold text-emerald-700">₹{totalCollected}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Expenses</span><span className="font-semibold text-rose-600">₹{totalExpenses}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Pending</span><span className="font-semibold text-amber-700">₹{pendingTotal}</span></div>
                  <div className="flex justify-between pt-2 border-t border-slate-200">
                    <span className="font-bold">Net Profit</span>
                    <span className="font-bold text-slate-900">₹{totalCollected - totalExpenses}</span>
                  </div>
                </div>
              </div>
              </>)}

              {/* Reception still needs its own end-of-day figure: what came in. */}
              {!isOwner && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-2 text-sm max-w-sm">
                  <h3 className="font-bold text-slate-900 mb-1">Cash summary</h3>
                  <div className="flex justify-between"><span className="text-slate-500">Collection</span><span className="font-semibold text-emerald-700">₹{totalCollected}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Cash</span><span className="font-semibold text-slate-900">₹{cashTotal}</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">UPI</span><span className="font-semibold text-slate-900">₹{upiTotal}</span></div>
                  <div className="flex justify-between pt-2 border-t border-slate-200"><span className="text-slate-500">Pending</span><span className="font-semibold text-amber-700">₹{pendingTotal}</span></div>
                  <p className="text-[11px] text-slate-400 pt-1">
                    Expenses and profit are visible to the owner only.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: DOCTORS & STAFF */}
          {activeTab === 'doctors' && ownerView && (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <h3 className="font-bold text-slate-900">Active Clinic Doctors</h3>
                {doctors.map(d => (
                  <div key={d.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="flex justify-between items-start gap-3">
                      <div className="min-w-0">
                        <div className="font-bold text-sm">
                          {d.name}
                          {d.qualification && (
                            <span className="font-normal text-slate-500"> , {d.qualification}</span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{d.specialty}</div>
                        <div className="text-xs text-slate-500 mt-1">
                          {d.regNo ? (
                            <>
                              Reg. No. {d.regNo}
                              {d.council && <span className="text-slate-400"> — {d.council}</span>}
                            </>
                          ) : (
                            <span className="text-rose-500">
                              Registration number missing — prescriptions cannot be legally dispensed
                            </span>
                          )}
                        </div>
                        {d.email && (
                          <div className="text-xs text-slate-400 mt-0.5 truncate">{d.email}</div>
                        )}
                        <div className="mt-1.5">
                          {d.memberUserId ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                              <CheckCircle2 className="w-3 h-3" /> Can sign in
                            </span>
                          ) : (
                            <button
                              onClick={async () => {
                                if (!store) return;
                                if (!d.email) {
                                  notify('Add an email address for this doctor first (Edit).');
                                  return;
                                }
                                setInvitingId(d.id);
                                const { error } = await store.inviteDoctor(d.email);
                                setInvitingId(null);
                                if (error) {
                                  notify(error);
                                  return;
                                }
                                setBanner({
                                  tone: 'ok',
                                  text: `Sign-in link sent to ${d.email}. It expires in an hour.`,
                                });
                              }}
                              disabled={invitingId === d.id}
                              className="text-[11px] font-medium text-slate-500 hover:text-slate-900 underline disabled:opacity-50"
                            >
                              {invitingId === d.id ? 'Sending…' : 'Give login access'}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-bold text-emerald-700 text-sm">₹{d.fee}</span>
                        <button
                          onClick={() => setEditingDoc(d)}
                          className="text-xs text-slate-600 hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          onClick={async () => {
                            if (!store) return;
                            if (!window.confirm(`Remove ${d.name}?`)) return;
                            const { error } = await store.removeDoctor(d.id);
                            if (error) {
                              notify(
                                'This doctor has past patients, so they cannot be removed. Transfer those patients first.'
                              );
                              return;
                            }
                            // The switcher may still be pointing at the desk that
                            // was just deleted, which would hide every tab behind an
                            // empty queue. Fall back to the owner desk.
                            if (roleOverride === d.id) setRoleOverride(null);
                            await data.refresh();
                          }}
                          className="text-xs text-rose-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
                {doctors.length === 0 && (
                  <p className="text-xs text-slate-400">No doctors yet — add one from the right.</p>
                )}
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3 h-fit">
                <h3 className="font-bold text-slate-900">Add New Doctor</h3>
                <p className="text-xs text-slate-500 -mt-1">
                  A prescription is only valid when it carries the doctor&apos;s full name, recognised
                  degrees, and the registration number with the council that issued it.
                </p>

                <label className="block text-xs font-medium text-slate-600">Full name</label>
                <input
                  placeholder="Dr. Mubeen Ahmad"
                  value={newDoc.name}
                  onChange={e => setNewDoc({ ...newDoc, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                />

                <label className="block text-xs font-medium text-slate-600">
                  Qualifications <span className="text-slate-400">(as printed after the name)</span>
                </label>
                <input
                  placeholder="MBBS, MD (General Medicine)"
                  value={newDoc.qualification}
                  onChange={e => setNewDoc({ ...newDoc, qualification: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                />

                <label className="block text-xs font-medium text-slate-600">Specialty</label>
                <input
                  placeholder="General Medicine"
                  value={newDoc.specialty}
                  onChange={e => setNewDoc({ ...newDoc, specialty: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                />

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Registration no. <span className="text-slate-400">(optional)</span></label>
                    <input
                      placeholder={regNoPlaceholder(newDoc.council)}
                      value={newDoc.regNo}
                      onChange={e => setNewDoc({ ...newDoc, regNo: e.target.value })}
                      className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600">OPD fee (₹)</label>
                    <input
                      type="number"
                      placeholder="300"
                      value={newDoc.fee}
                      onChange={e => setNewDoc({ ...newDoc, fee: e.target.value })}
                      className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600">
                      Email <span className="text-slate-400">(sends them a sign-in link)</span>
                    </label>
                    <input
                      type="email"
                      placeholder="doctor@example.com"
                      value={newDoc.email}
                      onChange={e => setNewDoc({ ...newDoc, email: e.target.value })}
                      className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Phone</label>
                    <input
                      type="tel"
                      placeholder="98765 43210"
                      value={newDoc.phone}
                      onChange={e => setNewDoc({ ...newDoc, phone: e.target.value })}
                      className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <label className="block text-xs font-medium text-slate-600">Medical Council</label>
                <select
                  value={newDoc.council}
                  onChange={e => setNewDoc({ ...newDoc, council: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                >
                  <option value="">Select the council that issued the registration</option>
                  {COUNCILS.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                <button
                  onClick={async () => {
                    if (!store || !data.clinicId) return;
                    if (!newDoc.name.trim()) {
                      notify('Enter the doctor\u2019s name.');
                      return;
                    }
                    const fee = Number(newDoc.fee);
                    if (!Number.isFinite(fee) || fee < 0) {
                      notify('The OPD fee must be a valid number.');
                      return;
                    }
                    const { error } = await store.addDoctor(data.clinicId, {
                      name: newDoc.name.trim(),
                      specialty: newDoc.specialty.trim() || 'General OPD',
                      qualification: newDoc.qualification.trim(),
                      regNo: newDoc.regNo.trim(),
                      council: newDoc.council,
                      email: newDoc.email.trim(),
                      phone: newDoc.phone.trim(),
                      fee: Math.round(fee),
                      color: 'bg-indigo-600',
                    });
                    if (error) {
                      notify(error);
                      return;
                    }
                    // An address on a doctor record IS the invitation, so send it
                    // straight away instead of making the owner remember a second
                    // click. A failure here is reported but does not undo the
                    // doctor: the row exists and "Give login access" retries it.
                    const invitedEmail = newDoc.email.trim();
                    let inviteFailed = '';
                    if (invitedEmail) {
                      const invite = await store.inviteDoctor(invitedEmail);
                      if (invite.error) inviteFailed = invite.error;
                    }
                    setNewDoc({
                      name: '', specialty: '', qualification: '', regNo: '', council: '',
                      email: '', phone: '', fee: '300',
                    });
                    await data.refresh();
                    if (inviteFailed) {
                      setBanner({
                        tone: 'error',
                        text: `Doctor added, but the invitation to ${invitedEmail} failed: ${inviteFailed}. Use "Give login access" to retry.`,
                      });
                    } else if (invitedEmail) {
                      setBanner({
                        tone: 'ok',
                        text: `Doctor added. A sign-in invitation is on its way to ${invitedEmail}.`,
                      });
                    }
                  }}
                  className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold"
                >
                  + Add Doctor
                </button>
                <p className="text-[11px] text-slate-400 leading-snug">
                  Leave the email blank if you only want to add them to the roster. They can be
                  given a login later from the doctor&apos;s card.
                </p>
              </div>
            </div>
          )}

          {/* EDIT DOCTOR MODAL */}
          {editingDoc && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm grid place-items-center p-4">
              <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-slate-900">Edit doctor</h3>
                  <button onClick={() => setEditingDoc(null)} className="text-slate-400 hover:text-slate-700">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <label className="block text-xs font-medium text-slate-600">Full name</label>
                <input
                  value={editingDoc.name}
                  onChange={e => setEditingDoc({ ...editingDoc, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                />

                <label className="block text-xs font-medium text-slate-600">Qualifications</label>
                <input
                  placeholder="MBBS, MD (General Medicine)"
                  value={editingDoc.qualification}
                  onChange={e => setEditingDoc({ ...editingDoc, qualification: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                />

                <label className="block text-xs font-medium text-slate-600">Specialty</label>
                <input
                  value={editingDoc.specialty}
                  onChange={e => setEditingDoc({ ...editingDoc, specialty: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                />

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Registration no. <span className="text-slate-400">(optional)</span></label>
                    <input
                      placeholder={regNoPlaceholder(editingDoc.council)}
                      value={editingDoc.regNo}
                      onChange={e => setEditingDoc({ ...editingDoc, regNo: e.target.value })}
                      className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600">OPD fee (₹)</label>
                    <input
                      type="number"
                      value={editingDoc.fee}
                      onChange={e => setEditingDoc({ ...editingDoc, fee: Number(e.target.value) })}
                      className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Email</label>
                    <input
                      type="email"
                      placeholder="doctor@example.com"
                      value={editingDoc.email}
                      onChange={e => setEditingDoc({ ...editingDoc, email: e.target.value })}
                      className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Phone</label>
                    <input
                      type="tel"
                      placeholder="98765 43210"
                      value={editingDoc.phone}
                      onChange={e => setEditingDoc({ ...editingDoc, phone: e.target.value })}
                      className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                </div>

                <label className="block text-xs font-medium text-slate-600">Medical Council</label>
                <select
                  value={editingDoc.council}
                  onChange={e => setEditingDoc({ ...editingDoc, council: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm"
                >
                  <option value="">Not set</option>
                  {COUNCILS.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => setEditingDoc(null)}
                    className="flex-1 py-2.5 rounded-xl text-sm font-semibold border border-slate-200 text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={async () => {
                      if (!store) return;
                      if (!editingDoc.name.trim()) {
                        notify('Enter the doctor\u2019s name.');
                        return;
                      }
                      const { error } = await store.updateDoctor(editingDoc.id, {
                        name: editingDoc.name.trim(),
                        specialty: editingDoc.specialty.trim() || 'General OPD',
                        qualification: editingDoc.qualification.trim(),
                        reg_no: editingDoc.regNo.trim(),
                        council: editingDoc.council,
                        email: editingDoc.email.trim(),
                        phone: editingDoc.phone.trim(),
                        fee: Math.round(editingDoc.fee),
                      });
                      if (error) {
                        notify(error);
                        return;
                      }
                      setEditingDoc(null);
                      await data.refresh();
                      setBanner({ tone: 'ok', text: 'Doctor details saved.' });
                    }}
                    className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-slate-900 text-white"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: CLINIC SETTINGS */}
          {activeTab === 'settings' && ownerView && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm max-w-xl space-y-4">
              <div className="flex items-center gap-2 font-bold text-slate-900"><Building2 className="w-5 h-5 text-blue-600" /> White-Label Clinic Profile</div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Clinic Name</label>
                <input value={clinicDraft.name} onChange={e => { clinicDirtyRef.current = true; setClinicDraft({ ...clinicDraft, name: e.target.value }); }} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Address</label>
                <input value={clinicDraft.address} onChange={e => { clinicDirtyRef.current = true; setClinicDraft({ ...clinicDraft, address: e.target.value }); }} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Phone</label>
                <input value={clinicDraft.phone} onChange={e => { clinicDirtyRef.current = true; setClinicDraft({ ...clinicDraft, phone: e.target.value }); }} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Google Review Link (Included in WhatsApp)</label>
                <input value={clinicDraft.reviewUrl} onChange={e => { clinicDirtyRef.current = true; setClinicDraft({ ...clinicDraft, reviewUrl: e.target.value }); }} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <button
                onClick={async () => {
                  if (!clinicDraft.name.trim()) {
                    notify('The clinic name cannot be empty.');
                    return;
                  }
                  if (!store || !data.clinicId) return;
                  saveClinicField(clinicDraft);
                  const { error } = await store.updateClinic(data.clinicId, clinicDraft);
                  if (error) {
                    notify(error);
                    return;
                  }
                  clinicDirtyRef.current = false;
                  setBanner({ tone: 'ok', text: 'Clinic profile saved.' });
                }}
                className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold"
              >
                Save Clinic Profile
              </button>
            </div>
          )}

          {/* MESSAGE LANGUAGE (owner only) — the default the desk starts from. */}
          {activeTab === 'settings' && ownerView && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm max-w-xl space-y-3">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <MessageCircle className="w-5 h-5 text-emerald-600" /> Patient message language
              </div>
              <p className="text-xs text-slate-500">
                What patients read in WhatsApp messages. The app itself stays in English. The
                receptionist can still send any single message in the other language.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(['en', 'hi'] as const).map(lang => (
                  <button
                    key={lang}
                    onClick={async () => {
                      if (!store || !data.clinicId) return;
                      setClinicDraft(prev => ({ ...prev, messageLang: lang }));
                      saveClinicField({ messageLang: lang });
                      const { error } = await store.updateClinic(data.clinicId, { messageLang: lang });
                      if (error) {
                        notify(error);
                        return;
                      }
                      setBanner({
                        tone: 'ok',
                        text: `New messages will start in ${lang === 'hi' ? 'Hindi' : 'English'}.`,
                      });
                    }}
                    className={`px-3 py-2.5 rounded-xl text-sm font-semibold border transition ${
                      (clinicDraft.messageLang ?? clinic.messageLang) === lang
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {LANG_LABEL[lang]}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-400">
                Medicine names, dates and the doctor&apos;s own notes are never translated.
              </p>
            </div>
          )}

          {/* STAFF ACCESS (owner only) */}
          {/* Password lives outside the owner-only card: the person who signed in
              by email code is usually the doctor, not the owner. */}
          {activeTab === 'settings' && (
            <div className="max-w-xl mb-6">
              <SetPassword
                store={store}
                email={data.session?.email ?? null}
                onDone={message => setBanner({ tone: 'ok', text: message })}
              />
            </div>
          )}

          {activeTab === 'settings' && actingRole !== 'owner' && (
            <p className="max-w-xl mb-4 text-xs text-slate-500">
              Clinic profile and staff access are managed by the clinic owner. You can manage your
              own sign-in password above.
            </p>
          )}

          {activeTab === 'settings' && ownerView && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm max-w-xl space-y-4">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <ShieldCheck className="w-5 h-5 text-emerald-600" /> Staff Access
              </div>
              <p className="text-xs text-slate-500">
                Staff should sign up with this email first, then grant access here. They will
                immediately see this clinic&apos;s queue.
              </p>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {data.members.length === 0 && (
                  <p className="px-3 py-2 text-xs text-slate-500">You are the only member.</p>
                )}
                {data.members.map(m => (
                  <div key={m.member_user_id} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <span className="min-w-0 flex-1 truncate">{m.member_email}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[11px] font-medium text-slate-600">{m.member_role}</span>
                    {m.member_user_id === data.session?.userId ? (
                      <span className="text-[11px] text-slate-400">you</span>
                    ) : (
                      <button
                        onClick={async () => {
                          if (!store || !data.clinicId) return;
                          if (!window.confirm(`${m.member_email} ka access hata dein?`)) return;
                          const { error } = await store.removeMember(data.clinicId, m.member_user_id);
                          if (error) { notify(error); return; }
                          await data.refresh();
                        }}
                        className="text-xs text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <input
                  type="email"
                  placeholder="doctor@clinic.com"
                  value={invite.email}
                  onChange={e => setInvite({ ...invite, email: e.target.value })}
                  className="flex-1 min-w-[12rem] px-3 py-2 border border-slate-200 rounded-xl text-sm"
                />
                <select
                  value={invite.role}
                  onChange={e => setInvite({ ...invite, role: e.target.value })}
                  className="px-2 py-2 border border-slate-200 rounded-xl text-sm"
                >
                  {['reception', 'doctor', 'staff', 'owner'].map(r => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
                <button
                  onClick={async () => {
                    if (!store || !data.clinicId || !invite.email) return;
                    setInviteMsg(null);
                    const { error } = await store.addMember(data.clinicId, invite.email.trim(), invite.role);
                    if (error) { setInviteMsg({ ok: false, text: error }); return; }
                    setInviteMsg({ ok: true, text: `Access granted to ${invite.email.trim()}.` });
                    setInvite({ email: '', role: invite.role });
                    await data.refresh();
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold"
                >
                  Grant access
                </button>
              </div>
              {inviteMsg && (
                <p className={`text-sm ${inviteMsg.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{inviteMsg.text}</p>
              )}
            </div>
          )}
        </main>
      </div>

      {/* ADD PATIENT MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center p-4 z-50 print:hidden">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-slate-900">New Patient Token</h3>
              <button onClick={() => setShowAddModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <form onSubmit={handleAddVisit} className="space-y-3">
              {/* Repeat patient: find them by name, phone or UHID and the rest of
                  the form fills itself. Everything stays editable. */}
              {linkedPatient ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-emerald-800">
                      Existing patient · {linkedPatient.uhid}
                      {linkedPatient.patient_no > 1 ? ` · member ${linkedPatient.patient_no}` : ''}
                    </p>
                    <p className="text-[11px] text-emerald-700 truncate">
                      {linkedPatient.name} · {linkedPatient.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLinkedPatient(null)}
                    className="text-[11px] font-semibold text-emerald-800 underline shrink-0"
                  >
                    Clear
                  </button>
                </div>
              ) : (
                <div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      value={patientQuery}
                      onChange={async e => {
                        const term = e.target.value;
                        setPatientQuery(term);
                        if (!store || !data.clinicId || term.trim().length < 2) {
                          setPatientMatches([]);
                          return;
                        }
                        setPatientMatches(await store.searchPatients(data.clinicId, term));
                      }}
                      placeholder="Returning patient? Search name, phone or UHID"
                      className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  {patientMatches.length > 0 && (
                    <div className="mt-1 rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
                      {patientMatches.map(p => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setLinkedPatient(p);
                            setNewHouseholdMember(false);
                            setPatientQuery('');
                            setPatientMatches([]);
                            setNewVisit(v => ({
                              ...v,
                              name: p.name,
                              phone: p.phone,
                              age: p.age,
                              gender: (p.gender as typeof v.gender) || '',
                              address: p.address,
                              abhaId: p.abha_id,
                              guardianName: p.guardian_name,
                              guardianRelation: p.guardian_relation || 'Mother',
                              guardianPhone: p.guardian_phone,
                            }));
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50"
                        >
                          <span className="block text-xs font-semibold text-slate-900">
                            {p.name} <span className="font-normal text-slate-400">· {p.uhid}</span>
                          </span>
                          <span className="block text-[11px] text-slate-500">
                            {p.phone}{p.age ? ` · ${p.age}y` : ''}
                            {p.patient_no > 1 ? ` · member ${p.patient_no} on this phone` : ''}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  {patientQuery.trim().length >= 2 && patientMatches.length === 0 && (
                    <label className="mt-1 flex items-center gap-2 text-[11px] font-medium text-slate-600">
                      <input
                        type="checkbox"
                        checked={newHouseholdMember}
                        onChange={e => setNewHouseholdMember(e.target.checked)}
                      />
                      Same phone, different person (spouse / child) — create a new patient record
                    </label>
                  )}
                </div>
              )}
              <input type="text" required placeholder="Patient Name *" value={newVisit.name} onChange={e => setNewVisit({ ...newVisit, name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              <div className="grid grid-cols-3 gap-2">
                <input type="tel" required placeholder="Phone *" value={newVisit.phone} onChange={e => setNewVisit({ ...newVisit, phone: e.target.value })} className="col-span-2 px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input type="number" placeholder="Age" value={newVisit.age} onChange={e => setNewVisit({ ...newVisit, age: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">Gender</p>
                <div className="grid grid-cols-3 gap-2">
                  {([['M', 'Male'], ['F', 'Female'], ['O', 'Other']] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={newVisit.gender === value}
                      onClick={() => setNewVisit({ ...newVisit, gender: newVisit.gender === value ? '' : value })}
                      className={`px-3 py-2 rounded-xl text-sm font-semibold border transition ${
                        newVisit.gender === value
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {/* Under 18 the child cannot consent: name the adult who is
                  responsible and record whether their ID was checked. */}
              {(() => {
                const band = minorBand(newVisit.age);
                if (!band) return null;
                const missing = !newVisit.guardianName.trim();
                return (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
                    <p className="text-[11px] font-semibold text-amber-900 flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        {band === 'under12'
                          ? 'Under 12 — the child cannot consent. A parent or legal guardian must consent.'
                          : '12 to 17 — they may consent to an examination, but not to a procedure.'}
                        {' '}Record the accompanying adult (NMC telemedicine §1.6).
                      </span>
                    </p>
                    <input
                      type="text"
                      placeholder="Guardian name"
                      value={newVisit.guardianName}
                      onChange={e => setNewVisit({ ...newVisit, guardianName: e.target.value })}
                      className={`w-full px-3 py-2 border rounded-xl text-sm bg-white ${
                        missing ? 'border-amber-400' : 'border-slate-200'
                      }`}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={newVisit.guardianRelation}
                        onChange={e => setNewVisit({ ...newVisit, guardianRelation: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                      >
                        {GUARDIAN_RELATIONS.map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                      <input
                        type="tel"
                        placeholder="Guardian phone"
                        value={newVisit.guardianPhone}
                        onChange={e => setNewVisit({ ...newVisit, guardianPhone: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium text-amber-900">
                      <input
                        type="checkbox"
                        checked={newVisit.guardianIdSeen}
                        onChange={e => setNewVisit({ ...newVisit, guardianIdSeen: e.target.checked })}
                      />
                      Guardian&apos;s ID checked at the desk
                    </label>
                  </div>
                );
              })()}
              <input type="text" placeholder="Address (optional)" value={newVisit.address} onChange={e => setNewVisit({ ...newVisit, address: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              <input type="text" inputMode="numeric" placeholder="ABHA number (optional)" value={newVisit.abhaId} onChange={e => setNewVisit({ ...newVisit, abhaId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              <div className="grid grid-cols-2 gap-2">
                {/* One doctor means no choice to make; a dropdown with a single
                    option is just a chance to pick wrong. */}
                {doctors.length === 1 ? (
                  <div className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-slate-50 text-slate-700 truncate">
                    {doctors[0].name} (₹{doctors[0].fee})
                  </div>
                ) : (
                  <select
                    value={doctors.some(d => d.id === newVisit.doctorId) ? newVisit.doctorId : bookingDoctorId() ?? ''}
                    onChange={e => setNewVisit({ ...newVisit, doctorId: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                  >
                    {doctors.map(d => <option key={d.id} value={d.id}>{d.name} (₹{d.fee})</option>)}
                  </select>
                )}
                <select value={newVisit.slot} onChange={e => setNewVisit({ ...newVisit, slot: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  <option value="Walk-in">Walk-in</option>
                  <option value="10:00 AM">10:00 AM</option>
                  <option value="10:30 AM">10:30 AM</option>
                  <option value="11:00 AM">11:00 AM</option>
                  <option value="11:30 AM">11:30 AM</option>
                  <option value="12:00 PM">12:00 PM</option>
                </select>
              </div>
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" checked={newVisit.paid} onChange={e => setNewVisit({ ...newVisit, paid: e.target.checked })} /> Fee Paid
                </label>
                {newVisit.paid && (
                  <select value={newVisit.paymentMode} onChange={e => setNewVisit({ ...newVisit, paymentMode: e.target.value as 'Cash' | 'UPI' })} className="px-3 py-1.5 border border-slate-200 rounded-xl text-sm bg-white">
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                  </select>
                )}
              </div>
              {(() => {
                const band = minorBand(newVisit.age);
                if (!band || newVisit.guardianName.trim()) return null;
                return (
                  <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    This patient is a minor and no guardian is named. The token can still be saved — but
                    consent has to come from a parent or legal guardian.
                  </p>
                );
              })()}
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700">Add Token</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* READY-MADE WHATSAPP MESSAGES */}
      {messageFor && (
        <MessageComposer
          phone={messageFor.guardianPhone && minorBand(messageFor.age) ? messageFor.guardianPhone : messageFor.phone}
          title={messageFor.name}
          context={messageContext(messageFor)}
          initialKind={messageKind}
          defaultLang={clinic.messageLang}
          onSent={(text, lang, kind) =>
            logSent({
              text,
              lang,
              kind,
              phone:
                messageFor.guardianPhone && minorBand(messageFor.age)
                  ? messageFor.guardianPhone
                  : messageFor.phone,
              visit: messageFor,
            })
          }
          nextLabel={
            bulkIndex !== null && pendingReminders[bulkIndex + 1]
              ? `Next: ${pendingReminders[bulkIndex + 1].name}`
              : bulkIndex !== null
                ? 'Done'
                : undefined
          }
          onNext={bulkIndex !== null ? advanceBulk : undefined}
          onClose={() => {
            setMessageFor(null);
            setBulkIndex(null);
          }}
        />
      )}
      {patientMessage && (
        <MessageComposer
          phone={patientMessage.phone}
          title={patientMessage.name}
          context={patientMessageContext(patientMessage)}
          defaultLang={clinic.messageLang}
          onSent={(text, lang, kind) =>
            logSent({ text, lang, kind, phone: patientMessage.phone, patient: patientMessage })
          }
          onClose={() => setPatientMessage(null)}
        />
      )}

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav className={`lg:hidden fixed bottom-0 inset-x-0 z-30 border-t px-2 py-2 flex justify-around items-center print:hidden backdrop-blur-xl ${
        darkMode ? 'bg-slate-900/85 border-slate-800 text-slate-400' : 'bg-white/85 border-slate-200 text-slate-500'
      }`}>
        {navItems
          .filter(item => !item.ownerOnly || ownerView)
          .slice(0, 5)
          .map(item => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[10px] font-semibold transition ${
                activeTab === item.id ? 'text-blue-600' : ''
              }`}
            >
              {item.icon}
              <span>{item.label.split(' ')[0]}</span>
            </button>
          ))}
      </nav>
    </div>
  );
}
