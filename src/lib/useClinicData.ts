'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createClinicStore,
  type ClinicMemberRow,
  type ClinicProfile,
  type ClinicStore,
  type DoctorRow,
  type ExpenseRow,
  type Session,
  type SyncState,
  type VisitRow,
} from '@/lib/clinic-store';

export type ClinicData = {
  store: ClinicStore | null;
  loading: boolean;
  session: Session | null;
  clinics: ClinicProfile[];
  clinicId: string | null;
  setClinicId: (id: string) => void;
  clinic: ClinicProfile | null;
  doctors: DoctorRow[];
  visits: VisitRow[];
  expenses: ExpenseRow[];
  members: ClinicMemberRow[];
  /** Last non-fatal load failure, surfaced in the UI instead of an empty list. */
  error: string | null;
  clearError: () => void;
  conn: SyncState;
  /**
   * Reload the feed. `includeFinancials: false` skips the clinic's expense book
   * for desks that must not see it (a doctor's).
   */
  refresh: (options?: { includeFinancials?: boolean }) => Promise<void>;
  /** Financial rows are only present when the last refresh asked for them. */
  financialsLoaded: boolean;
  reloadClinics: () => Promise<void>;
  signOut: () => Promise<void>;
};

/**
 * One hook that owns auth gating, clinic selection and the live data feed.
 * Realtime events are coalesced so a burst of writes triggers a single refetch.
 */
export function useClinicData(): ClinicData {
  // The store is created once on the client (createClinicStore reads env vars).
  const store = useMemo<ClinicStore | null>(() => createClinicStore(), []);

  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [clinics, setClinics] = useState<ClinicProfile[]>([]);
  const [clinicId, setClinicId] = useState<string | null>(null);
  const [doctors, setDoctors] = useState<DoctorRow[]>([]);
  const [visits, setVisits] = useState<VisitRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [members, setMembers] = useState<ClinicMemberRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [conn, setConn] = useState<SyncState>('connecting');
  const [financialsLoaded, setFinancialsLoaded] = useState(true);
  /**
   * Whether the caller may see clinic expenses. Kept in a ref so the realtime
   * refresh path (which has no arguments) uses the last decision instead of
   * silently loading money again.
   */
  const includeFinancialsRef = useRef(true);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ------------------------------------------------------------- clinics */
  const loadClinics = useCallback(async () => {
    if (!store) return [];
    let rows = await store.listClinics();
    // A doctor who has just accepted an invite has no membership yet. The
    // doctor record that carries their email is the invitation, so claim it
    // before deciding that they have no clinic.
    if (rows.length === 0) {
      const { claimed } = await store.claimDoctorMembership();
      if (claimed) rows = await store.listClinics();
    }
    setClinics(rows);
    setClinicId((current) => {
      if (current && rows.some((r) => r.id === current)) return current;
      return rows[0]?.id ?? null;
    });
    return rows;
  }, [store]);

  // The selected clinic must also be one the user can actually read; otherwise
  // a stale id from a previous session leaves the app on an empty queue.
  const activeClinicId =
    clinicId && clinics.some((c) => c.id === clinicId)
      ? clinicId
      : clinics[0]?.id ?? null;

  /* --------------------------------------------------------------- data */
  const refresh = useCallback(async (options?: { includeFinancials?: boolean }) => {
    if (!store || !activeClinicId) return;
    if (options?.includeFinancials !== undefined) {
      includeFinancialsRef.current = options.includeFinancials;
    }
    const includeFinancials = includeFinancialsRef.current;
    const [nextDoctors, nextVisits, nextExpenses, nextMembers] = await Promise.all([
      store.loadDoctors(activeClinicId),
      store.loadVisits(activeClinicId),
      store.loadExpenses(activeClinicId, undefined, { includeFinancials }),
      store.listMembers(activeClinicId),
    ]);
    setFinancialsLoaded(includeFinancials);
    setDoctors(nextDoctors);
    setVisits(nextVisits);
    setExpenses(nextExpenses.rows);
    setMembers(nextMembers.rows);

    // Never let a failed read look like "the clinic has no patients today".
    const failure = nextExpenses.error ?? nextMembers.error;
    setError(failure ?? null);
  }, [store, activeClinicId]);

  const refreshSoon = useCallback(() => {
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      void refresh();
    }, 200);
  }, [refresh]);

  /* --------------------------------------------------------------- boot */
  useEffect(() => {
    if (!store) {
      // Configuration is missing: nothing to load. Deferred to avoid a
      // cascading render inside the effect body.
      const done = setTimeout(() => setLoading(false), 0);
      return () => clearTimeout(done);
    }

    let alive = true;
    (async () => {
      const current = await store.getSession();
      if (!alive) return;
      setSession(current);
      await loadClinics();
      if (alive) setLoading(false);
    })();

    const unsubscribe = store.onAuthChange(async (next) => {
      if (!alive) return;
      setSession(next);
      await loadClinics();
    });

    return () => {
      alive = false;
      unsubscribe();
    };
  }, [store, loadClinics]);

  /* ------------------------------------------------------- data + live */
  useEffect(() => {
    if (!store || !session || !activeClinicId) return;

    // Deferred so the initial fetch never blocks the commit phase.
    const first = setTimeout(() => void refresh(), 0);
    const unsubscribe = store.subscribe(activeClinicId, refreshSoon, setConn);

    return () => {
      clearTimeout(first);
      unsubscribe();
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, [store, session, activeClinicId, refresh, refreshSoon]);

  // A new/refreshed session may bring new clinic access — reload the list.
  useEffect(() => {
    if (!session) return;
    const id = setTimeout(() => void loadClinics(), 0);
    return () => clearTimeout(id);
  }, [session, loadClinics]);

  const signOut = useCallback(async () => {
    if (!store) return;
    await store.signOut();
    setClinics([]);
    setClinicId(null);
    setDoctors([]);
    setVisits([]);
    setExpenses([]);
    setMembers([]);
    setError(null);
  }, [store]);

  const clearError = useCallback(() => setError(null), []);

  return {
    store,
    loading,
    session,
    clinics,
    clinicId: activeClinicId,
    setClinicId,
    clinic: clinics.find((c) => c.id === clinicId) ?? clinics[0] ?? null,
    doctors,
    visits,
    expenses,
    members,
    error,
    clearError,
    conn,
    financialsLoaded,
    refresh,
    reloadClinics: async () => {
      await loadClinics();
    },
    signOut,
  };
}
