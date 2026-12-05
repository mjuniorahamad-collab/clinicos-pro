import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight, Activity, Users, IndianRupee, Printer, Wifi, ShieldCheck,
  Stethoscope, ClipboardList, MessageCircle, Clock,
} from 'lucide-react';
import './landing.css';

export const metadata: Metadata = {
  title: 'ClinicOS Pro — Apne clinic ka poora system, ek screen par',
  description:
    'Multi-doctor clinic OS for Indian OPD: token queue, vitals, prescriptions, billing, follow-ups and expenses — with live sync across every device.',
  openGraph: {
    title: 'ClinicOS Pro — Apne clinic ka poora system, ek screen par',
    description:
      'Token queue, vitals, prescription, hisaab and follow-ups. Live sync on phone, tablet and reception computer.',
    type: 'website',
  },
};

const features = [
  {
    icon: Activity,
    title: 'Token queue, live',
    body:
      'Reception token deta hai, doctor ke screen par turant dikh jata hai. Do receptionist ek saath token dein to bhi number kabhi repeat nahi hota.',
  },
  {
    icon: Stethoscope,
    title: 'Doctor-wise OPD',
    body:
      'Har doctor ka apna token series, apna fee aur apna colour. Ek clinic me 5 doctors, sab alag-alag queue.',
  },
  {
    icon: ClipboardList,
    title: 'Vitals aur prescription',
    body:
      'BP, temp, weight, SpO2 — sab patient card me. Rx aur lab tests likhiye, patient ki poori history saath chalti hai.',
  },
  {
    icon: Printer,
    title: 'Print aur WhatsApp',
    body:
      'Prescription, receipt aur visit slip ek click me print. Patient ko details WhatsApp par bhejein — seedha unke phone par.',
  },
  {
    icon: IndianRupee,
    title: 'Hisaab aur kharch',
    body:
      'Aaj ki collection, doctor-wise kamai, pending payment aur clinic ka kharcha — dashboard par ek nazar me.',
  },
  {
    icon: Users,
    title: 'Team ke roles',
    body:
      'Owner, doctor aur receptionist — har role ko sirf wahi dikhta hai jiska access hai. Owner staff ko email se add karta hai.',
  },
];

const steps = [
  { n: '01', t: 'Account banaiye', d: 'Email aur password. Bas 30 second.' },
  { n: '02', t: 'Clinic setup', d: 'Naam, address, phone — ek hi screen.' },
  { n: '03', t: 'Doctors add kariye', d: 'Naam, specialty, OPD fee.' },
  { n: '04', t: 'Token dena shuru', d: 'Queue, vitals, print — sab ready.' },
];

const faqs = [
  {
    q: 'Data kahan store hota hai?',
    a: 'Postgres database par, Mumbai (ap-south-1) region me — aapke data ke liye alag dedicated Supabase project, kisi doosre app ke saath share nahi hota.',
  },
  {
    q: 'Ek account kitne doctors chala sakta hai?',
    a: 'Jitne chahein. Har doctor ka apna token series, fee aur colour hota hai, aur sab ek hi clinic ke andar.',
  },
  {
    q: 'Reception aur doctor, dono par kaam karega?',
    a: 'Haan. Ek hi login multiple devices par — reception ka computer, doctor ka laptop, aapka phone. Ek jagah token do, sab jagah turant dikhega.',
  },
  {
    q: 'Internet band ho jaye to?',
    a: 'App ko internet chahiye, kyunki data live sync hota hai. Connection wapas aane par app khud refresh kar leta hai — kuch manually karne ki zarurat nahi.',
  },
  {
    q: 'Password bhool gaya to?',
    a: 'Login screen par "Password bhool gaye?" — reset link email par aa jayega.',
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
            <a href="#how">Kaise chalta hai</a>
            <a href="#security">Data</a>
            <a href="#faq">Sawaal</a>
            <Link href="/" className="lp-btn lp-btn-primary lp-nav-cta">
              App kholiye <ArrowRight size={15} />
            </Link>
          </nav>
        </div>
      </header>

      {/* ------------------------------------------------------------ hero */}
      <section className="lp-wrap lp-hero">
        <div>
          <span className="lp-badge">
            <Wifi size={13} /> Live sync · har device par
          </span>

          <h1 className="lp-h1">
            Apne clinic ka poora system,{' '}
            <span className="lp-h1-accent">ek screen par.</span>
          </h1>

          <p className="lp-lede">
            Token queue, vitals, prescription, billing aur hisaab — sab ek jagah.
            Reception token deta hai, doctor ke screen par turant pahunchta hai,
            aur din ka hisaab khud ban jata hai.
          </p>

          <div className="lp-cta-row">
            <Link href="/" className="lp-btn lp-btn-primary">
              App kholiye — free <ArrowRight size={15} />
            </Link>
            <a href="#how" className="lp-btn lp-btn-ghost">
              Kaise chalta hai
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
                <div className="lp-stat-label">Aaj ke patients</div>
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
          <h2 className="lp-h2">Jo clinic rozana chalane ke liye chahiye — bas wahi.</h2>
          <p className="lp-section-lede">
            Koi extra button nahi, koi training nahi. Reception 10 minute me seekh
            jata hai, doctor ko sirf queue dekhni hoti hai.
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
          <h2 className="lp-h2">Chaar step, aur clinic chalu.</h2>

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
            <span className="lp-eyebrow">Data aur safety</span>
            <h2 className="lp-h2">Aapka data — sirf aapka.</h2>
            <p className="lp-section-lede">
              Har clinic ka data alag rehta hai, database ke andar hi. Kisi doosre
              clinic ka staff aapka kuch nahi dekh sakta, chahe wo link hi kyun na
              khol le.
            </p>

            <ul className="lp-list">
              <li>
                <span className="lp-tick">✓</span>
                <span>
                  <strong>Row-level security</strong> — har query par database khud
                  check karta hai ki aap us clinic ke member hain ya nahi.
                </span>
              </li>
              <li>
                <span className="lp-tick">✓</span>
                <span>
                  <strong>Alag database</strong> — clinic ka data apne dedicated
                  project me, kisi doosre app ke saath share nahi.
                </span>
              </li>
              <li>
                <span className="lp-tick">✓</span>
                <span>
                  <strong>Role-based access</strong> — receptionist hisaab nahi chhed
                  sakta, doctor staff add nahi kar sakta.
                </span>
              </li>
              <li>
                <span className="lp-tick">✓</span>
                <span>
                  <strong>India me hosted</strong> — Mumbai region, encrypted
                  connection (HTTPS) par.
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
          <span className="lp-eyebrow">Sawaal</span>
          <h2 className="lp-h2">Jo sabse zyada poocha jata hai.</h2>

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
          <h2>Aaj hi apna clinic chalu kariye.</h2>
          <p>
            Account banaiye, clinic ka naam daaliye, aur pehla token dene ke liye
            taiyar. Koi credit card nahi, koi setup call nahi.
          </p>
          <div className="lp-final-ctas">
            <Link href="/" className="lp-btn lp-btn-primary">
              App kholiye <ArrowRight size={15} />
            </Link>
            <a
              href="https://wa.me/?text=ClinicOS%20Pro%20ke%20baare%20me%20jaanna%20hai"
              className="lp-btn lp-btn-ghost"
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={15} /> WhatsApp par poochhiye
            </a>
          </div>
        </div>
      </div>

      {/* ---------------------------------------------------------- footer */}
      <footer className="lp-footer">
        <div className="lp-wrap lp-footer-inner">
          <span>© {new Date().getFullYear()} ClinicOS Pro — clinic management ke liye banaya gaya.</span>
          <div className="lp-footer-links">
            <Link href="/">App</Link>
            <a href="#features">Features</a>
            <a href="#faq">Sawaal</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
