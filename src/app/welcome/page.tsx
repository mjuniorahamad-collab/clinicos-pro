import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight, Activity, Users, IndianRupee, Printer, Wifi, ShieldCheck,
  Stethoscope, ClipboardList, MessageCircle, Clock,
} from 'lucide-react';
import './landing.css';

export const metadata: Metadata = {
  title: 'ClinicOS Pro — Your whole clinic on one screen',
  description:
    'Multi-doctor clinic OS for Indian OPD: token queue, vitals, prescriptions, billing, follow-ups and expenses, with live sync across every device.',
  openGraph: {
    title: 'ClinicOS Pro — Your whole clinic on one screen',
    description:
      'Token queue, vitals, prescriptions, billing and follow-ups. Live sync on phone, tablet and reception computer.',
    type: 'website',
  },
};

const features = [
  {
    icon: Activity,
    title: 'Token queue, in real time',
    body:
      'The front desk issues a token and it appears on the doctor\'s screen instantly. Even if two receptionists issue tokens at the same moment, a number is never repeated.',
  },
  {
    icon: Stethoscope,
    title: 'Per-doctor OPD',
    body:
      'Every doctor gets their own token series, fee and colour. Five doctors in one clinic, five separate queues.',
  },
  {
    icon: ClipboardList,
    title: 'Vitals and prescriptions',
    body:
      'BP, temperature, weight and SpO2 live on the patient card. Write the prescription and lab tests, and the full history travels with the patient.',
  },
  {
    icon: Printer,
    title: 'Print and WhatsApp',
    body:
      'Print the prescription, receipt and visit slip in one click. Send the details to the patient on WhatsApp, straight to their phone.',
  },
  {
    icon: IndianRupee,
    title: 'Billing and expenses',
    body:
      'Today\'s collection, earnings per doctor, pending payments and clinic expenses — all on one dashboard.',
  },
  {
    icon: Users,
    title: 'Team roles',
    body:
      'Owner, doctor and receptionist — each role sees only what it is allowed to. The owner adds staff by email.',
  },
];

const steps = [
  { n: '01', t: 'Create an account', d: 'Email and password. Takes 30 seconds.' },
  { n: '02', t: 'Set up the clinic', d: 'Name, address and phone — one screen.' },
  { n: '03', t: 'Add your doctors', d: 'Name, specialty and OPD fee.' },
  { n: '04', t: 'Start issuing tokens', d: 'Queue, vitals and printing — all ready.' },
];

const faqs = [
  {
    q: 'Where is our data stored?',
    a: 'In a Postgres database in the Mumbai (ap-south-1) region, on a dedicated Supabase project that belongs to this clinic only. It is never shared with another app.',
  },
  {
    q: 'How many doctors can one account run?',
    a: 'As many as you need. Each doctor gets their own token series, fee and colour, all inside the same clinic.',
  },
  {
    q: 'Does it work for both the front desk and the doctor?',
    a: 'Yes. One login on multiple devices — the reception computer, the doctor\'s laptop, your phone. Issue a token once and it appears everywhere instantly.',
  },
  {
    q: 'What if the internet drops?',
    a: 'The app needs a connection because data syncs live. When the connection returns, the app refreshes on its own — nothing to do manually.',
  },
  {
    q: 'What if I forget my password?',
    a: 'Use "Forgot password?" on the sign-in screen — a reset link arrives by email.',
  },
];

export default function WelcomePage() {
  return (
    <div className="lp-root">
      {/* ------------------------------------------------------------- nav */}
      <header className="lp-nav">
        <div className="lp-wrap lp-nav-inner">
          <Link href="/welcome" className="lp-brand">
            <span className="lp-brand-mark">C</span>
            ClinicOS Pro
          </Link>

          <nav className="lp-nav-links">
            <a href="#features">Features</a>
            <a href="#how">How it works</a>
            <a href="#security">Data</a>
            <a href="#faq">FAQ</a>
            <Link href="/" className="lp-btn lp-btn-primary lp-nav-cta">
              Open the app <ArrowRight size={15} />
            </Link>
          </nav>
        </div>
      </header>

      {/* ------------------------------------------------------------ hero */}
      <section className="lp-wrap lp-hero">
        <div>
          <span className="lp-badge">
            <Wifi size={13} /> Live sync · on every device
          </span>

          <h1 className="lp-h1">
            Your whole clinic{' '}
            <span className="lp-h1-accent">on one screen.</span>
          </h1>

          <p className="lp-lede">
            Token queue, vitals, prescriptions, billing and accounts — all in one
            place. The front desk issues a token, it reaches the doctor&apos;s screen
            instantly, and the day&apos;s accounts add themselves up.
          </p>

          <div className="lp-cta-row">
            <Link href="/" className="lp-btn lp-btn-primary">
              Open the app — free <ArrowRight size={15} />
            </Link>
            <a href="#how" className="lp-btn lp-btn-ghost">
              How it works
            </a>
          </div>

          <div className="lp-trust">
            <span><ShieldCheck size={13} /> Row-level security</span>
            <span><Clock size={13} /> Setup 2 minute</span>
            <span><Wifi size={13} /> Multi-doctor</span>
          </div>
        </div>

        {/* app mockup — mirrors the real queue screen */}
        <div className="lp-mock" aria-hidden="true">
          <div className="lp-mock-bar">
            <span className="lp-dot" style={{ background: '#ef4444' }} />
            <span className="lp-dot" style={{ background: '#f59e0b' }} />
            <span className="lp-dot" style={{ background: '#10b981' }} />
            <span className="lp-mock-url">clinicos-pro-ivory.vercel.app</span>
          </div>

          <div className="lp-mock-body">
            <div className="lp-mock-head">
              <div>
                <div className="lp-mock-title">Green Hospital · OPD Queue</div>
                <div className="lp-mock-sub">Dr. Sharma · General OPD · ₹300</div>
              </div>
              <span className="lp-live">
                <span className="lp-live-dot" /> LIVE
              </span>
            </div>

            <div className="lp-row">
              <span className="lp-token">12</span>
              <div>
                <div className="lp-row-name">Ramesh Verma</div>
                <div className="lp-row-meta">42 · M · Walk-in</div>
              </div>
              <span className="lp-chip lp-chip-in">In room</span>
            </div>

            <div className="lp-row">
              <span className="lp-token">13</span>
              <div>
                <div className="lp-row-name">Sunita Devi</div>
                <div className="lp-row-meta">35 · F · 11:20 AM</div>
              </div>
              <span className="lp-chip lp-chip-wait">Waiting</span>
            </div>

            <div className="lp-row">
              <span className="lp-token">14</span>
              <div>
                <div className="lp-row-name">Aarav Gupta</div>
                <div className="lp-row-meta">8 · M · Follow-up</div>
              </div>
              <span className="lp-chip lp-chip-wait">Waiting</span>
            </div>

            <div className="lp-row" style={{ opacity: 0.72 }}>
              <span className="lp-token" style={{ background: 'rgba(148,163,184,0.14)', borderColor: 'rgba(148,163,184,0.25)', color: '#94a3b8' }}>
                11
              </span>
              <div>
                <div className="lp-row-name">Meena Kumari</div>
                <div className="lp-row-meta">Paid · UPI · ₹300</div>
              </div>
              <span className="lp-chip lp-chip-done">Done</span>
            </div>

            <div className="lp-mock-foot">
              <div className="lp-stat">
                <div className="lp-stat-label">Today&apos;s patients</div>
                <div className="lp-stat-value">14</div>
              </div>
              <div className="lp-stat">
                <div className="lp-stat-label">Collection</div>
                <div className="lp-stat-value">₹4,200</div>
              </div>
              <div className="lp-stat">
                <div className="lp-stat-label">Waiting</div>
                <div className="lp-stat-value">2</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- features */}
      <section className="lp-section" id="features">
        <div className="lp-wrap">
          <span className="lp-eyebrow">Features</span>
          <h2 className="lp-h2">Everything a clinic needs every day — and nothing else.</h2>
          <p className="lp-section-lede">
            No extra buttons, no training. The front desk is fluent in ten minutes,
            and the doctor only has to watch the queue.
          </p>

          <div className="lp-grid">
            {features.map(({ icon: Icon, title, body }) => (
              <div className="lp-card" key={title}>
                <span className="lp-card-icon">
                  <Icon size={19} />
                </span>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- steps */}
      <section className="lp-section" id="how" style={{ paddingTop: 0 }}>
        <div className="lp-wrap">
          <span className="lp-eyebrow">Setup</span>
          <h2 className="lp-h2">Four steps and the clinic is live.</h2>

          <div className="lp-steps">
            {steps.map((s) => (
              <div className="lp-step" key={s.n}>
                <div className="lp-step-num">{s.n}</div>
                <h3>{s.t}</h3>
                <p>{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* -------------------------------------------------------- security */}
      <section className="lp-section" id="security" style={{ paddingTop: 0 }}>
        <div className="lp-wrap lp-split">
          <div>
            <span className="lp-eyebrow">Data and safety</span>
            <h2 className="lp-h2">Your data — only yours.</h2>
            <p className="lp-section-lede">
              Every clinic&apos;s data stays separate, enforced inside the database
              itself. No one from another clinic can read yours, even if they open
              the link directly.
            </p>

            <ul className="lp-list">
              <li>
                <span className="lp-tick">✓</span>
                <span>
                  <strong>Row-level security</strong> — every query is checked by the database
                  itself, so only this clinic&apos;s members can read a row.
                </span>
              </li>
              <li>
                <span className="lp-tick">✓</span>
                <span>
                  <strong>Dedicated database</strong> — this clinic&apos;s data lives on
                  its own project, never shared with another app.
                </span>
              </li>
              <li>
                <span className="lp-tick">✓</span>
                <span>
                  <strong>Role-based access</strong> — a receptionist cannot touch
                  the accounts, and a doctor cannot add staff.
                </span>
              </li>
              <li>
                <span className="lp-tick">✓</span>
                <span>
                  <strong>Hosted in India</strong> — Mumbai region, over an encrypted
                  connection (HTTPS).
                </span>
              </li>
            </ul>
          </div>

          <div className="lp-panel">
            <div className="lp-panel-row">
              <span>Database</span>
              <span>Postgres · Mumbai</span>
            </div>
            <div className="lp-panel-row">
              <span>Isolation</span>
              <span>Per-clinic RLS</span>
            </div>
            <div className="lp-panel-row">
              <span>Transport</span>
              <span>TLS 1.3</span>
            </div>
            <div className="lp-panel-row">
              <span>Auth</span>
              <span>Supabase Auth</span>
            </div>
            <div className="lp-panel-row">
              <span>Sync</span>
              <span>Realtime websockets</span>
            </div>
            <div className="lp-panel-row">
              <span>Backend region</span>
              <span>ap-south-1</span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- faq */}
      <section className="lp-section" id="faq" style={{ paddingTop: 0 }}>
        <div className="lp-wrap">
          <span className="lp-eyebrow">FAQ</span>
          <h2 className="lp-h2">What we get asked most.</h2>

          <div className="lp-faq">
            {faqs.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* --------------------------------------------------------- final cta */}
      <div className="lp-wrap">
        <div className="lp-final">
          <h2>Get your clinic running today.</h2>
          <p>
            Create an account, enter the clinic&apos;s name, and you are ready to issue
            the first token. No credit card, no setup call.
          </p>
          <div className="lp-final-ctas">
            <Link href="/" className="lp-btn lp-btn-primary">
              Open the app <ArrowRight size={15} />
            </Link>
            <a
              href="https://wa.me/?text=ClinicOS%20Pro%20is%20built%20for%20clinics%20in%20India.%20Tell%20us%20about%20your%20clinic%20and%20we%20will%20get%20back%20to%20you."
              className="lp-btn lp-btn-ghost"
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={15} /> Ask on WhatsApp
            </a>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------- footer */}
      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-inner">
          <span>© {new Date().getFullYear()} ClinicOS Pro — built for clinic management.</span>
          <div className="lp-footer-links">
            <Link href="/">App</Link>
            <a href="#features">Features</a>
            <a href="#faq">FAQ</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
