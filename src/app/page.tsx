'use client';

import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard, Users, Stethoscope, IndianRupee, Plus, ArrowRightLeft,
  Clock, CheckCircle2, PauseCircle, Phone, Calendar, FileText, TrendingUp,
  Search, UserCheck, Settings, Printer, MessageCircle, Download, Activity,
  X, Menu, Receipt, UserPlus, Building2, ShieldCheck, Sun, Moon, Bell
} from 'lucide-react';
import { isSupabaseConfigured } from '../lib/supabase';

interface Doctor {
  id: string;
  name: string;
  specialty: string;
  regNo: string;
  fee: number;
  color: string;
  active: boolean;
}

interface RxItem {
  medicine: string;
  dosage: string;
  days: string;
}

interface Visit {
  id: string;
  token: number;
  name: string;
  phone: string;
  age: string;
  gender: 'M' | 'F' | 'O';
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
  notes: string;
  rx: RxItem[];
  labs: string[];
  followUp: string;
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
};

const LAB_OPTIONS = ['CBC', 'Blood Sugar', 'X-Ray', 'Urine R/M', 'Lipid Profile', 'ECG'];

const DEFAULT_DOCTORS: Doctor[] = [
  { id: 'doc1', name: 'Dr. Sharma', specialty: 'General OPD', regNo: 'MCI-44210', fee: 300, color: 'bg-blue-600', active: true },
  { id: 'doc2', name: 'Dr. Verma', specialty: 'Orthopedics', regNo: 'MCI-51892', fee: 500, color: 'bg-emerald-600', active: true },
  { id: 'doc3', name: 'Dr. Khan', specialty: 'Pediatrics', regNo: 'MCI-60341', fee: 400, color: 'bg-violet-600', active: true },
];

const INITIAL_VISITS: Visit[] = [
  {
    id: 'v1', token: 1, name: 'Ramesh Kumar', phone: '9876543210', age: '42', gender: 'M',
    doctorId: 'doc1', slot: '10:00 AM', status: 'completed', fee: 300, paymentMode: 'UPI', paid: true,
    bp: '130/85', temp: '100.2°F', weight: '72 kg', spo2: '98%',
    notes: 'Viral fever, advised plenty of fluids & rest.',
    rx: [
      { medicine: 'Tab. Paracetamol 650mg', dosage: '1-0-1 (SOS)', days: '3 days' },
      { medicine: 'Tab. Pantoprazole 40mg', dosage: '1-0-0 (BF)', days: '5 days' }
    ],
    labs: ['CBC'],
    followUp: '3 days', date: 'Today',
    history: [{ date: '12 Nov 2026', doctor: 'Dr. Sharma', note: 'BP checkup - advised low salt.' }]
  },
  {
    id: 'v2', token: 2, name: 'Sunita Devi', phone: '9811223344', age: '55', gender: 'F',
    doctorId: 'doc2', slot: '10:30 AM', status: 'in_consultation', fee: 500, paymentMode: 'Cash', paid: true,
    bp: '124/80', temp: '98.6°F', weight: '64 kg', spo2: '99%',
    notes: 'Knee osteoarthritis. Advised physiotherapy.',
    rx: [{ medicine: 'Tab. Calcium + Vit D3', dosage: '0-1-0', days: '15 days' }],
    labs: ['X-Ray'],
    followUp: '1 week', date: 'Today',
    history: [{ date: '02 Oct 2026', doctor: 'Dr. Verma', note: 'Vitamin D3 + Calcium started.' }]
  },
  {
    id: 'v3', token: 3, name: 'Aarav Gupta', phone: '9988776655', age: '6', gender: 'M',
    doctorId: 'doc3', slot: 'Walk-in', status: 'waiting', fee: 400, paymentMode: 'Pending', paid: false,
    bp: '-', temp: '99.4°F', weight: '21 kg', spo2: '98%',
    notes: 'Dry cough and mild fever since yesterday.',
    rx: [],
    labs: [],
    followUp: '', date: 'Today',
    history: []
  },
  {
    id: 'v4', token: 4, name: 'Mohd. Bilal', phone: '9765432109', age: '29', gender: 'M',
    doctorId: 'doc1', slot: '11:00 AM', status: 'waiting', fee: 300, paymentMode: 'UPI', paid: true,
    bp: '118/76', temp: '98.4°F', weight: '68 kg', spo2: '99%',
    notes: 'Acidity and gastric discomfort.',
    rx: [],
    labs: [],
    followUp: '', date: 'Today',
    history: []
  }
];

type NavTab = 'dashboard' | 'queue' | 'followups' | 'patients' | 'billing' | 'doctors' | 'settings';

export default function ClinicOSPro() {
  const [clinic, setClinic] = useState(DEFAULT_CLINIC);
  const [doctors, setDoctors] = useState<Doctor[]>(DEFAULT_DOCTORS);
  const [visits, setVisits] = useState<Visit[]>(INITIAL_VISITS);
  const [expenses, setExpenses] = useState<Expense[]>([
    { id: 'e1', title: 'Receptionist & Nurse Salary (Daily Avg)', amount: 800, category: 'Staff' },
    { id: 'e2', title: 'Electricity & Generator', amount: 250, category: 'Utility' },
  ]);

  const [role, setRole] = useState<string>('owner');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [darkMode, setDarkMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [billingFilter, setBillingFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [selectedVisit, setSelectedVisit] = useState<Visit | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [newVisit, setNewVisit] = useState({
    name: '', phone: '', age: '', gender: 'M' as 'M' | 'F' | 'O',
    doctorId: 'doc1', slot: 'Walk-in', paymentMode: 'Cash' as 'Cash' | 'UPI', paid: true,
    bp: '', temp: '', weight: '', spo2: '', notes: ''
  });
  const [rxInput, setRxInput] = useState({ medicine: '', dosage: '1-0-1', days: '5 days' });
  const [newExpense, setNewExpense] = useState({ title: '', amount: '', category: 'Clinic' });
  const [newDoc, setNewDoc] = useState({ name: '', specialty: '', regNo: '', fee: '300' });

  useEffect(() => {
    const sv = localStorage.getItem('clinicos_pro_visits');
    const sc = localStorage.getItem('clinicos_pro_clinic');
    const sd = localStorage.getItem('clinicos_pro_docs');
    if (sv) {
      const parsed = JSON.parse(sv).map((v: Partial<Visit>) => ({
        ...v,
        rx: v.rx || [],
        labs: v.labs || [],
        slot: v.slot || 'Walk-in',
        history: v.history || [],
      }));
      setVisits(parsed);
    }
    if (sc) setClinic(JSON.parse(sc));
    if (sd) setDoctors(JSON.parse(sd));
  }, []);

  useEffect(() => { localStorage.setItem('clinicos_pro_visits', JSON.stringify(visits)); }, [visits]);
  useEffect(() => { localStorage.setItem('clinicos_pro_clinic', JSON.stringify(clinic)); }, [clinic]);
  useEffect(() => { localStorage.setItem('clinicos_pro_docs', JSON.stringify(doctors)); }, [doctors]);

  // Switch tab automatically if doctor or receptionist logs in
  useEffect(() => {
    if (role !== 'owner' && (activeTab === 'dashboard' || activeTab === 'billing' || activeTab === 'doctors' || activeTab === 'settings')) {
      setActiveTab('queue');
    }
  }, [role, activeTab]);

  const handleAddVisit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVisit.name || !newVisit.phone) return;
    const doc = doctors.find(d => d.id === newVisit.doctorId);
    const nextToken = visits.length > 0 ? Math.max(...visits.map(v => v.token)) + 1 : 1;
    const entry: Visit = {
      id: 'v' + Date.now(),
      token: nextToken,
      name: newVisit.name,
      phone: newVisit.phone,
      age: newVisit.age || '-',
      gender: newVisit.gender,
      doctorId: newVisit.doctorId,
      slot: newVisit.slot,
      status: 'waiting',
      fee: doc ? doc.fee : 300,
      paymentMode: newVisit.paid ? newVisit.paymentMode : 'Pending',
      paid: newVisit.paid,
      bp: newVisit.bp,
      temp: newVisit.temp,
      weight: newVisit.weight,
      spo2: newVisit.spo2,
      notes: newVisit.notes,
      rx: [],
      labs: [],
      followUp: '',
      date: 'Today',
      history: []
    };
    setVisits([...visits, entry]);
    setNewVisit({
      name: '', phone: '', age: '', gender: 'M',
      doctorId: role === 'owner' ? doctors[0]?.id || 'doc1' : role,
      slot: 'Walk-in',
      paymentMode: 'Cash', paid: true, bp: '', temp: '', weight: '', spo2: '', notes: ''
    });
    setShowAddModal(false);
  };

  const updateVisit = (id: string, updates: Partial<Visit>) => {
    setVisits(prev => prev.map(v => v.id === id ? { ...v, ...updates } : v));
    if (selectedVisit && selectedVisit.id === id) {
      setSelectedVisit(prev => prev ? { ...prev, ...updates } : null);
    }
  };

  const callNextForDoctor = (docId: string) => {
    const current = visits.find(v => v.doctorId === docId && v.status === 'in_consultation');
    const next = visits.find(v => v.doctorId === docId && v.status === 'waiting');
    setVisits(prev => prev.map(v => {
      if (current && v.id === current.id) return { ...v, status: 'completed' };
      if (next && v.id === next.id) return { ...v, status: 'in_consultation' };
      return v;
    }));
  };

  const transferDoctor = (visitId: string, targetDocId: string) => {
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

  const sendWhatsApp = (v: Visit) => {
    const doc = doctors.find(d => d.id === v.doctorId);
    const rxText = v.rx.length > 0 ? `\n*Medicines:*\n${v.rx.map((r, i) => `${i + 1}. ${r.medicine} (${r.dosage}) - ${r.days}`).join('\n')}` : '';
    const labText = v.labs.length > 0 ? `\n*Tests Advised:* ${v.labs.join(', ')}` : '';
    const reviewText = clinic.reviewUrl ? `\n\nRate your visit: ${clinic.reviewUrl}` : '';
    const msg = `*${clinic.name}*\nHello ${v.name}, Token #${v.token} (${doc?.name || 'Doctor'}).${rxText}${labText}${v.notes ? `\n*Notes:* ${v.notes}` : ''}${v.followUp ? `\n*Follow-up:* After ${v.followUp}` : ''}${reviewText}`;
    window.open(`https://wa.me/91${v.phone.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const totalCollected = visits.filter(v => v.paid).reduce((s, v) => s + v.fee, 0);
  const cashTotal = visits.filter(v => v.paid && v.paymentMode === 'Cash').reduce((s, v) => s + v.fee, 0);
  const upiTotal = visits.filter(v => v.paid && v.paymentMode === 'UPI').reduce((s, v) => s + v.fee, 0);
  const pendingTotal = visits.filter(v => !v.paid).reduce((s, v) => s + v.fee, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);

  const filteredVisits = visits.filter(v => {
    const matchesRole = role === 'owner' || role === 'reception' ? true : v.doctorId === role;
    const matchesSearch = v.name.toLowerCase().includes(search.toLowerCase()) || v.phone.includes(search);
    return matchesRole && matchesSearch;
  });

  const activeDoc = doctors.find(d => d.id === role);

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; ownerOnly?: boolean }[] = [
    { id: 'dashboard', label: 'Owner Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, ownerOnly: true },
    { id: 'queue', label: 'OPD Queue', icon: <Stethoscope className="w-4 h-4" /> },
    { id: 'followups', label: 'Follow-ups', icon: <Bell className="w-4 h-4" /> },
    { id: 'patients', label: 'Patients', icon: <Users className="w-4 h-4" /> },
    { id: 'billing', label: 'Billing & Hisaab', icon: <Receipt className="w-4 h-4" />, ownerOnly: true },
    { id: 'doctors', label: 'Doctors & Staff', icon: <UserPlus className="w-4 h-4" />, ownerOnly: true },
    { id: 'settings', label: 'Clinic Settings', icon: <Settings className="w-4 h-4" />, ownerOnly: true },
  ];

  return (
    <div className={`min-h-screen flex transition-colors duration-200 glass-bg pb-20 lg:pb-0 ${darkMode ? 'dark-theme text-slate-100' : 'text-slate-900'}`}>
      {/* PRINTABLE A4 PRESCRIPTION */}
      {selectedVisit && (
        <div className="hidden print:block p-8 bg-white text-black w-full">
          <div className="border-b-2 border-slate-800 pb-4 mb-6 flex justify-between items-start">
            <div>
              <h1 className="text-2xl font-bold">{clinic.name}</h1>
              <p className="text-sm text-slate-600">{clinic.address} · {clinic.phone}</p>
            </div>
            <div className="text-right">
              <p className="font-bold">{doctors.find(d => d.id === selectedVisit.doctorId)?.name}</p>
              <p className="text-xs text-slate-600">
                {doctors.find(d => d.id === selectedVisit.doctorId)?.specialty} · Reg: {doctors.find(d => d.id === selectedVisit.doctorId)?.regNo}
              </p>
            </div>
          </div>
          <div className="flex justify-between text-sm mb-6 bg-slate-100 p-3 rounded">
            <span><strong>Patient:</strong> {selectedVisit.name} ({selectedVisit.age}y/{selectedVisit.gender})</span>
            <span><strong>Phone:</strong> {selectedVisit.phone}</span>
            <span><strong>Token:</strong> #{selectedVisit.token}</span>
            <span><strong>Date:</strong> {new Date().toLocaleDateString('en-IN')}</span>
          </div>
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
                        <td className="p-2">{i + 1}</td>
                        <td className="p-2 font-semibold">{r.medicine}</td>
                        <td className="p-2">{r.dosage}</td>
                        <td className="p-2">{r.days}</td>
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
            .filter(item => !item.ownerOnly || role === 'owner')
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

        {/* Role Switcher in Sidebar Footer */}
        <div className="p-4 border-t border-slate-800">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 block mb-2">
            Switch Active Role
          </label>
          <select
            value={role}
            onChange={(e) => { setRole(e.target.value); setSelectedVisit(null); }}
            className="w-full bg-slate-800 text-white text-xs font-semibold px-3 py-2 rounded-xl border border-slate-700 focus:outline-none"
          >
            <option value="owner">Owner / Admin</option>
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
                 activeTab === 'queue' ? (role === 'owner' ? 'Live OPD Queue' : role === 'reception' ? 'Reception Front Desk' : `${activeDoc?.name}'s Desk`) :
                 activeTab === 'followups' ? 'Follow-up Reminders' :
                 activeTab === 'patients' ? 'Patient Directory' :
                 activeTab === 'billing' ? 'Billing & Hisaab' :
                 activeTab === 'doctors' ? 'Doctors & Staff' : 'Clinic Settings'}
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
              onClick={() => setDarkMode(!darkMode)}
              title="Toggle Dark/Light Mode"
              className={`p-2 rounded-xl border transition ${
                darkMode ? 'border-slate-700 bg-slate-800 text-amber-400 hover:bg-slate-700' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              onClick={() => {
                setNewVisit(prev => ({ ...prev, doctorId: role === 'owner' ? doctors[0]?.id || 'doc1' : role }));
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
          {/* TAB 1: OWNER DASHBOARD */}
          {activeTab === 'dashboard' && role === 'owner' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>GROSS COLLECTION</span>
                    <span className="p-1.5 bg-emerald-50 text-emerald-600 rounded-lg"><IndianRupee className="w-4 h-4" /></span>
                  </div>
                  <div className="text-3xl font-bold mt-2 text-slate-900">₹{totalCollected}</div>
                  <div className="text-xs text-slate-500 mt-1.5">Cash ₹{cashTotal} · UPI ₹{upiTotal}</div>
                </div>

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

                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
                    <span>PATIENT FLOW</span>
                    <span className="p-1.5 bg-blue-50 text-blue-600 rounded-lg"><Users className="w-4 h-4" /></span>
                  </div>
                  <div className="flex items-baseline gap-2 mt-2">
                    <span className="text-3xl font-bold">{visits.length}</span>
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
                      const summary = `*${clinic.name} - Daily Closing Report*\nDate: ${new Date().toLocaleDateString('en-IN')}\nTotal Patients: ${visits.length}\nGross Collection: ₹${totalCollected} (Cash: ₹${cashTotal} | UPI: ₹${upiTotal})\nExpenses: ₹${totalExpenses}\n*Net Profit: ₹${totalCollected - totalExpenses}*\nPending Fees: ₹${pendingTotal}`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(summary)}`, '_blank');
                    }}
                    className="mt-1.5 w-full py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Closing
                  </button>
                </div>
              </div>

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
                              <span className="font-bold text-sm">{doc.name}</span>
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
                    <h3 className="font-bold text-slate-900 mb-3 text-sm">Daily Expenses (Kharcha)</h3>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {expenses.map(exp => (
                        <div key={exp.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 text-xs">
                          <span className="font-semibold text-slate-800">{exp.title}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-rose-600">-₹{exp.amount}</span>
                            <button onClick={() => setExpenses(expenses.filter(e => e.id !== exp.id))} className="text-slate-400 hover:text-rose-600">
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
                        onClick={() => {
                          if (!newExpense.title || !newExpense.amount) return;
                          setExpenses([...expenses, { id: 'e' + Date.now(), title: newExpense.title, amount: Number(newExpense.amount), category: 'Clinic' }]);
                          setNewExpense({ title: '', amount: '', category: 'Clinic' });
                        }}
                        className="px-3 py-1.5 bg-slate-900 text-white rounded-xl text-xs font-semibold"
                      >
                        + Add
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: OPD QUEUE */}
          {activeTab === 'queue' && (
            <div className="space-y-6">
              {role !== 'owner' && activeDoc && (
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

              <div className="grid lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                  <div className="divide-y divide-slate-100">
                    {filteredVisits.map(v => {
                      const doc = doctors.find(d => d.id === v.doctorId);
                      return (
                        <div
                          key={v.id}
                          onClick={() => setSelectedVisit(v)}
                          className={`p-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 transition ${
                            selectedVisit?.id === v.id ? 'bg-blue-50/60' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 font-bold text-slate-700 flex items-center justify-center text-sm">
                              #{v.token}
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900">{v.name} <span className="text-xs font-normal text-slate-400">({v.age}y/{v.gender})</span></div>
                              <div className="text-xs text-slate-500">{v.phone} · {doc?.name}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                              v.status === 'in_consultation' ? 'bg-blue-100 text-blue-700' :
                              v.status === 'waiting' ? 'bg-amber-100 text-amber-700' :
                              v.status === 'hold' ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-700'
                            }`}>
                              {v.status === 'in_consultation' ? 'Inside' : v.status === 'waiting' ? 'Waiting' : v.status === 'hold' ? 'Hold' : 'Done'}
                            </span>
                            <span className={`px-2 py-1 rounded-lg text-xs font-semibold ${v.paid ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                              {v.paid ? `₹${v.fee}` : 'Unpaid'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 h-fit">
                  {!selectedVisit ? (
                    <div className="text-center py-12 text-slate-400 text-sm">
                      <FileText className="w-8 h-8 mx-auto mb-2 opacity-40" />
                      Select a patient to view vitals, Rx notes, print, or transfer.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="text-xs font-bold text-blue-600">TOKEN #{selectedVisit.token}</span>
                          <h3 className="text-lg font-bold">{selectedVisit.name}</h3>
                          <p className="text-xs text-slate-500">{selectedVisit.phone} · {selectedVisit.age}y/{selectedVisit.gender}</p>
                        </div>
                        <button
                          onClick={() => updateVisit(selectedVisit.id, { paid: !selectedVisit.paid, paymentMode: !selectedVisit.paid ? 'Cash' : 'Pending' })}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${selectedVisit.paid ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}
                        >
                          {selectedVisit.paid ? `Paid ₹${selectedVisit.fee}` : 'Mark Paid'}
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2">
                        <button onClick={() => updateVisit(selectedVisit.id, { status: 'in_consultation' })} className="py-2 rounded-xl bg-blue-50 text-blue-700 text-xs font-semibold">Call Inside</button>
                        <button onClick={() => updateVisit(selectedVisit.id, { status: 'hold' })} className="py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-center gap-1"><PauseCircle className="w-3.5 h-3.5" /> Hold</button>
                        <button onClick={() => updateVisit(selectedVisit.id, { status: 'completed' })} className="py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold flex items-center justify-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Done</button>
                      </div>

                      <div>
                        <label className="text-xs font-semibold text-slate-600 flex items-center gap-1 mb-1"><Activity className="w-3.5 h-3.5 text-rose-500" /> Vitals</label>
                        <div className="grid grid-cols-4 gap-2">
                          <input placeholder="BP" value={selectedVisit.bp} onChange={e => updateVisit(selectedVisit.id, { bp: e.target.value })} className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg" />
                          <input placeholder="Temp" value={selectedVisit.temp} onChange={e => updateVisit(selectedVisit.id, { temp: e.target.value })} className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg" />
                          <input placeholder="Wt" value={selectedVisit.weight} onChange={e => updateVisit(selectedVisit.id, { weight: e.target.value })} className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg" />
                          <input placeholder="SpO2" value={selectedVisit.spo2} onChange={e => updateVisit(selectedVisit.id, { spo2: e.target.value })} className="px-2 py-1.5 text-xs border border-slate-200 rounded-lg" />
                        </div>
                      </div>

                      {/* Structured Rx Builder */}
                      <div className="pt-2 border-t border-slate-200">
                        <label className="text-xs font-semibold text-slate-600 block mb-1.5">Rx (Medicines)</label>
                        {selectedVisit.rx.length > 0 && (
                          <div className="space-y-1.5 mb-2">
                            {selectedVisit.rx.map((item, idx) => (
                              <div key={idx} className="flex items-center justify-between bg-slate-50 px-2.5 py-1.5 rounded-lg text-xs border border-slate-200">
                                <span><strong>{item.medicine}</strong> · {item.dosage} · {item.days}</span>
                                <button
                                  onClick={() => updateVisit(selectedVisit.id, { rx: selectedVisit.rx.filter((_, i) => i !== idx) })}
                                  className="text-slate-400 hover:text-rose-600"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="grid grid-cols-12 gap-1.5">
                          <input
                            placeholder="Medicine name"
                            value={rxInput.medicine}
                            onChange={e => setRxInput({ ...rxInput, medicine: e.target.value })}
                            className="col-span-5 px-2 py-1.5 text-xs border border-slate-200 rounded-lg"
                          />
                          <select
                            value={rxInput.dosage}
                            onChange={e => setRxInput({ ...rxInput, dosage: e.target.value })}
                            className="col-span-3 px-1.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="1-0-1">1-0-1</option>
                            <option value="1-0-0">1-0-0</option>
                            <option value="0-0-1">0-0-1</option>
                            <option value="1-1-1">1-1-1</option>
                            <option value="SOS">SOS</option>
                          </select>
                          <input
                            placeholder="5 days"
                            value={rxInput.days}
                            onChange={e => setRxInput({ ...rxInput, days: e.target.value })}
                            className="col-span-2 px-2 py-1.5 text-xs border border-slate-200 rounded-lg"
                          />
                          <button
                            onClick={() => {
                              if (!rxInput.medicine) return;
                              updateVisit(selectedVisit.id, { rx: [...selectedVisit.rx, rxInput] });
                              setRxInput({ medicine: '', dosage: '1-0-1', days: '5 days' });
                            }}
                            className="col-span-2 bg-slate-900 text-white rounded-lg text-xs font-semibold"
                          >
                            + Add
                          </button>
                        </div>
                      </div>

                      {/* Lab / Investigation Orders */}
                      <div>
                        <label className="text-xs font-semibold text-slate-600 block mb-1.5">Lab / Tests Advised</label>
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
                      </div>

                      <textarea
                        rows={2} value={selectedVisit.notes}
                        onChange={(e) => updateVisit(selectedVisit.id, { notes: e.target.value })}
                        placeholder="Clinical Notes / Advice..."
                        className="w-full text-sm border border-slate-200 rounded-xl p-2.5"
                      />

                      <div className="grid grid-cols-2 gap-2">
                        <button onClick={() => window.print()} className="py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1.5"><Printer className="w-3.5 h-3.5" /> Print Rx</button>
                        <button onClick={() => sendWhatsApp(selectedVisit)} className="py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center gap-1.5"><MessageCircle className="w-3.5 h-3.5" /> WhatsApp</button>
                      </div>

                      <div className="pt-2 border-t border-slate-200">
                        <label className="text-xs font-semibold text-slate-600 flex items-center gap-1 mb-2"><ArrowRightLeft className="w-3.5 h-3.5" /> Transfer Doctor</label>
                        <div className="flex flex-wrap gap-2">
                          {doctors.filter(d => d.id !== selectedVisit.doctorId).map(d => (
                            <button key={d.id} onClick={() => transferDoctor(selectedVisit.id, d.id)} className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-100">
                              → {d.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2B: FOLLOW-UPS & REPEAT VISIT AUTOMATION */}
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
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                const msg = `*${clinic.name}*\nNamaste ${v.name} ji, aapka ${doc?.name || 'Doctor'} ke saath follow-up (${v.followUp}) due hai. Kripya clinic visit karein ya reply karke apna token book karwayein.`;
                                window.open(`https://wa.me/91${v.phone.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`, '_blank');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                            >
                              <MessageCircle className="w-3.5 h-3.5" /> Remind
                            </button>
                            <button
                              onClick={() => {
                                const nextToken = visits.length > 0 ? Math.max(...visits.map(x => x.token)) + 1 : 1;
                                const rebooked: Visit = {
                                  ...v,
                                  id: 'v' + Date.now(),
                                  token: nextToken,
                                  status: 'waiting',
                                  paid: false,
                                  paymentMode: 'Pending',
                                  followUp: '',
                                  history: [{ date: 'Previous Visit', doctor: doc?.name || 'Doctor', note: v.notes || 'Follow-up' }, ...v.history]
                                };
                                setVisits([...visits, rebooked]);
                                setActiveTab('queue');
                              }}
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
            </div>
          )}

          {/* TAB 3: PATIENTS DIRECTORY */}
          {activeTab === 'patients' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="p-4">Patient</th>
                    <th className="p-4">Phone</th>
                    <th className="p-4">Doctor</th>
                    <th className="p-4">Last Notes</th>
                    <th className="p-4">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredVisits.map(v => (
                    <tr key={v.id} className="hover:bg-slate-50">
                      <td className="p-4 font-semibold">{v.name} <span className="text-xs text-slate-400">({v.age}y/{v.gender})</span></td>
                      <td className="p-4 text-slate-600">{v.phone}</td>
                      <td className="p-4">{doctors.find(d => d.id === v.doctorId)?.name}</td>
                      <td className="p-4 text-xs text-slate-500 max-w-xs truncate">{v.notes || '-'}</td>
                      <td className="p-4">
                        <button onClick={() => sendWhatsApp(v)} className="text-emerald-600 hover:underline text-xs font-semibold">WhatsApp</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 4: BILLING & HISAAB */}
          {activeTab === 'billing' && role === 'owner' && (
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
                        <td className="p-4 font-bold">#{v.token}</td>
                        <td className="p-4">{v.name}</td>
                        <td className="p-4">{doctors.find(d => d.id === v.doctorId)?.name}</td>
                        <td className="p-4 font-semibold">₹{v.fee}</td>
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
            </div>
          )}

          {/* TAB 5: DOCTORS & STAFF */}
          {activeTab === 'doctors' && role === 'owner' && (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <h3 className="font-bold text-slate-900">Active Clinic Doctors</h3>
                {doctors.map(d => (
                  <div key={d.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex justify-between items-center">
                    <div>
                      <div className="font-bold text-sm">{d.name}</div>
                      <div className="text-xs text-slate-500">{d.specialty} · Reg: {d.regNo}</div>
                    </div>
                    <span className="font-bold text-emerald-700 text-sm">₹{d.fee}</span>
                  </div>
                ))}
              </div>
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3 h-fit">
                <h3 className="font-bold text-slate-900">Add New Doctor</h3>
                <input placeholder="Doctor Name" value={newDoc.name} onChange={e => setNewDoc({ ...newDoc, name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input placeholder="Specialty (e.g. ENT)" value={newDoc.specialty} onChange={e => setNewDoc({ ...newDoc, specialty: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="Reg No." value={newDoc.regNo} onChange={e => setNewDoc({ ...newDoc, regNo: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                  <input type="number" placeholder="OPD Fee (₹)" value={newDoc.fee} onChange={e => setNewDoc({ ...newDoc, fee: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                </div>
                <button
                  onClick={() => {
                    if (!newDoc.name) return;
                    setDoctors([...doctors, { id: 'doc' + Date.now(), name: newDoc.name, specialty: newDoc.specialty || 'OPD', regNo: newDoc.regNo || 'MCI-000', fee: Number(newDoc.fee) || 300, color: 'bg-indigo-600', active: true }]);
                    setNewDoc({ name: '', specialty: '', regNo: '', fee: '300' });
                  }}
                  className="w-full py-2.5 bg-slate-900 text-white rounded-xl text-sm font-semibold"
                >
                  + Add Doctor
                </button>
              </div>
            </div>
          )}

          {/* TAB 6: CLINIC SETTINGS */}
          {activeTab === 'settings' && role === 'owner' && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm max-w-xl space-y-4">
              <div className="flex items-center gap-2 font-bold text-slate-900"><Building2 className="w-5 h-5 text-blue-600" /> White-Label Clinic Profile</div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Clinic Name</label>
                <input value={clinic.name} onChange={e => setClinic({ ...clinic, name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Address</label>
                <input value={clinic.address} onChange={e => setClinic({ ...clinic, address: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Phone</label>
                <input value={clinic.phone} onChange={e => setClinic({ ...clinic, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Google Review Link (Included in WhatsApp)</label>
                <input value={clinic.reviewUrl} onChange={e => setClinic({ ...clinic, reviewUrl: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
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
              <input type="text" required placeholder="Patient Name *" value={newVisit.name} onChange={e => setNewVisit({ ...newVisit, name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              <div className="grid grid-cols-3 gap-2">
                <input type="tel" required placeholder="Phone *" value={newVisit.phone} onChange={e => setNewVisit({ ...newVisit, phone: e.target.value })} className="col-span-2 px-3 py-2 border border-slate-200 rounded-xl text-sm" />
                <input type="number" placeholder="Age" value={newVisit.age} onChange={e => setNewVisit({ ...newVisit, age: e.target.value })} className="px-3 py-2 border border-slate-200 rounded-xl text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select value={newVisit.doctorId} onChange={e => setNewVisit({ ...newVisit, doctorId: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white">
                  {doctors.map(d => <option key={d.id} value={d.id}>{d.name} (₹{d.fee})</option>)}
                </select>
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
              <div className="flex justify-end gap-2 pt-3">
                <button type="button" onClick={() => setShowAddModal(false)} className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700">Add Token</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav className={`lg:hidden fixed bottom-0 inset-x-0 z-30 border-t px-2 py-2 flex justify-around items-center print:hidden backdrop-blur-xl ${
        darkMode ? 'bg-slate-900/85 border-slate-800 text-slate-400' : 'bg-white/85 border-slate-200 text-slate-500'
      }`}>
        {navItems
          .filter(item => !item.ownerOnly || role === 'owner')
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
