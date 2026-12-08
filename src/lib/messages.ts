/**
 * Ready-made WhatsApp messages.
 *
 * The desk should never have to compose a sentence. Every situation the clinic
 * actually meets has one button with a finished message behind it, written the
 * way an Indian clinic writes to a patient: short, polite, and carrying the one
 * fact the patient needs (token number, medicine, date, amount).
 *
 * Rules followed here:
 *  - English only, matching the rest of the product.
 *  - Nothing invented. A missing field drops its paragraph instead of printing
 *    "undefined" or an empty label.
 *  - A prescription message must carry the prescriber's name and registration
 *    number: an Rx sent on WhatsApp is still a prescription (NMC Professional
 *    Conduct Regulations 2002, clauses 1.4.1 and 3.7.2).
 */

export type MessageContext = {
  clinicName: string;
  clinicPhone?: string;
  clinicAddress?: string;
  reviewUrl?: string;
  patientName: string;
  uhid?: string;
  token?: number;
  doctorName?: string;
  doctorSpecialty?: string;
  doctorRegNo?: string;
  doctorCouncil?: string;
  fee?: number;
  paid?: boolean;
  paymentMode?: string;
  rx?: { medicine: string; dosage: string; days: string }[];
  labs?: string[];
  notes?: string;
  followUp?: string;
  followUpDate?: string;
  slot?: string;
  guardianName?: string;
  guardianRelation?: string;
  allergies?: string;
  /** Remaining amount the patient owes the clinic. */
  pendingAmount?: number;
};

export type MessageTemplateId =
  | 'token-issued'
  | 'token-minor'
  | 'call-in'
  | 'prescription'
  | 'follow-up-due'
  | 'follow-up-tomorrow'
  | 'no-show'
  | 'payment-pending'
  | 'payment-receipt'
  | 'review'
  | 'lab-results';

export type MessageTemplate = {
  id: MessageTemplateId;
  /** Button label — the situation, in the desk's own words. */
  label: string;
  /** One line under the button so nobody has to guess when to use it. */
  hint: string;
  /** Whether the button makes sense for this patient right now. */
  applies?: (ctx: MessageContext) => boolean;
  build: (ctx: MessageContext) => string;
};

/* ------------------------------------------------------------------ utils */

const clean = (s?: string) => (s ?? '').trim();

/** Indian numbers are quoted as 10 digits; wa.me wants 91XXXXXXXXXX. */
export const waNumber = (phone: string) => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length === 10) return `91${digits}`;
  return digits;
};

export const waLink = (phone: string, text: string) =>
  `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`;

const inr = (n?: number) =>
  typeof n === 'number' && Number.isFinite(n) ? `₹${n}` : '';

/** "2026-12-08" -> "8 December 2026". Falls back to the raw text. */
export const prettyDate = (iso?: string) => {
  const value = clean(iso);
  if (!value) return '';
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
};

const greeting = (ctx: MessageContext) =>
  clean(ctx.patientName) ? `Dear ${clean(ctx.patientName)},` : 'Dear patient,';

/** Clinic signature line, used by every message that ends with one. */
const signature = (ctx: MessageContext) => {
  const parts = [`*${clean(ctx.clinicName) || 'Clinic' }*`];
  const contact = [clean(ctx.clinicAddress), clean(ctx.clinicPhone)].filter(Boolean).join(' · ');
  if (contact) parts.push(contact);
  return parts.join('\n');
};

/** Doctor block for anything that carries clinical advice. */
const doctorLine = (ctx: MessageContext) => {
  const name = clean(ctx.doctorName);
  if (!name) return '';
  const bits = [name];
  if (clean(ctx.doctorSpecialty)) bits.push(clean(ctx.doctorSpecialty));
  let line = bits.join(', ');
  const reg = [clean(ctx.doctorRegNo), clean(ctx.doctorCouncil)].filter(Boolean).join(' · ');
  if (reg) line += `\nReg. No. ${reg}`;
  return line;
};

/**
 * The review link alone. The sentence around it belongs to the message, not to
 * this helper — composing both produced the same line twice.
 */
const reviewUrl = (ctx: MessageContext) => clean(ctx.reviewUrl);

const uhidLine = (ctx: MessageContext) =>
  clean(ctx.uhid) ? `\nPatient ID: ${clean(ctx.uhid)}` : '';

/* -------------------------------------------------------------- templates */

export const MESSAGE_TEMPLATES: MessageTemplate[] = [
  {
    id: 'token-issued',
    label: 'Token confirmed',
    hint: 'Right after you raise a token — the patient has their number.',
    // A child's token is confirmed to the guardian, not to the child.
    applies: (ctx) => !clean(ctx.guardianName),
    build: (ctx) => {
      const lines = [greeting(ctx)];
      const token = typeof ctx.token === 'number' ? `Token #${ctx.token}` : 'Your token';
      lines.push(
        `${token} is confirmed at ${clean(ctx.clinicName) || 'our clinic'}${
          clean(ctx.doctorName) ? ` with ${clean(ctx.doctorName)}` : ''
        }.`
      );
      if (ctx.fee) {
        lines.push(
          ctx.paid
            ? `Fee ${inr(ctx.fee)} received${clean(ctx.paymentMode) ? ` (${clean(ctx.paymentMode)})` : ''}.`
            : `Fee ${inr(ctx.fee)} is payable at the desk.`
        );
      }
      lines.push('Please keep this message ready when your number is called.' + uhidLine(ctx));
      lines.push(signature(ctx));
      return lines.join('\n\n');
    },
  },
  {
    id: 'token-minor',
    label: 'Token confirmed (child)',
    hint: 'Minor patient — names the guardian the token was booked under.',
    applies: (ctx) => Boolean(clean(ctx.guardianName)),
    build: (ctx) => {
      const token = typeof ctx.token === 'number' ? `Token #${ctx.token}` : 'Token';
      const lines = [
        `Dear ${clean(ctx.guardianName) || 'Guardian'},`,
        `${token} for ${clean(ctx.patientName) || 'your child'} is confirmed at ${clean(ctx.clinicName) || 'our clinic'}${
          clean(ctx.doctorName) ? ` with ${clean(ctx.doctorName)}` : ''
        }.`,
        'Please stay with the child through the consultation. A parent or legal guardian has to be present to give consent for any procedure.',
      ];
      if (ctx.fee) {
        lines.push(
          ctx.paid
            ? `Fee ${inr(ctx.fee)} received${clean(ctx.paymentMode) ? ` (${clean(ctx.paymentMode)})` : ''}.`
            : `Fee ${inr(ctx.fee)} is payable at the desk.`
        );
      }
      lines.push(uhidLine(ctx).trim());
      lines.push(signature(ctx));
      return lines.filter(Boolean).join('\n\n');
    },
  },
  {
    id: 'call-in',
    label: 'You are next',
    hint: 'Called from the queue — the patient is about to go in.',
    applies: (ctx) => typeof ctx.token === 'number',
    build: (ctx) =>
      [
        `${greeting(ctx)}`,
        `Token #${ctx.token} — please come in now${clean(ctx.doctorName) ? ` to ${clean(ctx.doctorName)}'s room` : ''}.`,
        clean(ctx.clinicName) ? `— ${clean(ctx.clinicName)}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
  },
  {
    id: 'prescription',
    label: 'Prescription',
    hint: 'After the consultation — medicines, tests, advice and follow-up.',
    applies: (ctx) => Boolean(ctx.rx?.length || ctx.labs?.length || clean(ctx.notes) || clean(ctx.followUp)),
    build: (ctx) => {
      const sections: string[] = [`${greeting(ctx)} Here is the advice from today's visit.`];

      if (ctx.rx?.length) {
        sections.push(
          `*Medicines*\n${ctx.rx
            .map((r, i) => `${i + 1}. ${r.medicine} — ${r.dosage}${clean(r.days) ? ` · ${r.days}` : ''}`)
            .join('\n')}`
        );
      }
      if (ctx.labs?.length) {
        sections.push(`*Tests advised*\n${ctx.labs.join(', ')}`);
      }
      if (clean(ctx.notes)) {
        sections.push(`*Advice*\n${clean(ctx.notes)}`);
      }
      const followUpDate = prettyDate(ctx.followUpDate);
      if (followUpDate) {
        sections.push(`*Follow-up*\nPlease come back on ${followUpDate}.`);
      } else if (clean(ctx.followUp)) {
        sections.push(`*Follow-up*\n${clean(ctx.followUp)}`);
      }
      const doc = doctorLine(ctx);
      if (doc) sections.push(`— ${doc}`);
      sections.push(signature(ctx));
      return sections.join('\n\n');
    },
  },
  {
    id: 'follow-up-due',
    label: 'Follow-up due',
    hint: 'Reminder for a patient whose follow-up date has arrived.',
    applies: (ctx) => Boolean(clean(ctx.followUp) || clean(ctx.followUpDate)),
    build: (ctx) => {
      const when = prettyDate(ctx.followUpDate) || clean(ctx.followUp);
      return [
        greeting(ctx),
        `Your follow-up${clean(ctx.doctorName) ? ` with ${clean(ctx.doctorName)}` : ''}${
          when ? ` is due${prettyDate(ctx.followUpDate) ? ` on ${when}` : ` ${when}`}` : ' is due'
        }.`,
        'Please visit the clinic at your convenience, or reply to this message and we will book your token.',
        signature(ctx),
      ].join('\n\n');
    },
  },
  {
    id: 'follow-up-tomorrow',
    label: 'Follow-up tomorrow',
    hint: 'Day-before reminder — better turnout than a same-day message.',
    applies: (ctx) => Boolean(clean(ctx.followUpDate)),
    build: (ctx) =>
      [
        greeting(ctx),
        `A reminder: your follow-up${clean(ctx.doctorName) ? ` with ${clean(ctx.doctorName)}` : ''} is due tomorrow, ${prettyDate(ctx.followUpDate)}.`,
        clean(ctx.slot) && clean(ctx.slot) !== 'Walk-in'
          ? `Preferred time: ${clean(ctx.slot)}.`
          : 'Come any time during OPD hours and we will see you.',
        'Reply if you need a different day.',
        signature(ctx),
      ]
        .filter(Boolean)
        .join('\n\n'),
  },
  {
    id: 'no-show',
    label: 'Missed appointment',
    hint: 'Patient did not turn up — invite them back, no scolding.',
    build: (ctx) =>
      [
        greeting(ctx),
        `You were expected at ${clean(ctx.clinicName) || 'the clinic'}${
          prettyDate(ctx.followUpDate) ? ` on ${prettyDate(ctx.followUpDate)}` : ''
        } but we could not see you.`,
        'No problem at all — reply to this message and we will book a fresh token for you.',
        signature(ctx),
      ].join('\n\n'),
  },
  {
    id: 'payment-pending',
    label: 'Payment pending',
    hint: 'Fee still outstanding — states the amount once, politely.',
    applies: (ctx) => (ctx.pendingAmount ?? 0) > 0 || (!ctx.paid && Boolean(ctx.fee)),
    build: (ctx) => {
      const amount = inr(ctx.pendingAmount ?? ctx.fee);
      return [
        greeting(ctx),
        `A small reminder that ${amount || 'the consultation fee'} is still pending${
          typeof ctx.token === 'number' ? ` for token #${ctx.token}` : ''
        }.`,
        `You can pay by cash or UPI at the desk${clean(ctx.clinicPhone) ? `, or call ${clean(ctx.clinicPhone)}` : ''}.`,
        'Ignore this message if you have already paid.',
        signature(ctx),
      ].join('\n\n');
    },
  },
  {
    id: 'payment-receipt',
    label: 'Payment receipt',
    hint: 'Fee received — a written confirmation patients often ask for.',
    applies: (ctx) => Boolean(ctx.paid),
    build: (ctx) =>
      [
        greeting(ctx),
        `We have received ${inr(ctx.fee) || 'your payment'}${clean(ctx.paymentMode) ? ` by ${clean(ctx.paymentMode)}` : ''}${
          typeof ctx.token === 'number' ? ` for token #${ctx.token}` : ''
        }.`,
        'Thank you. This message is your receipt.',
        signature(ctx),
      ].join('\n\n'),
  },
  {
    id: 'review',
    label: 'Ask for a review',
    hint: 'One-click Google review request, sent after a good visit.',
    applies: (ctx) => Boolean(clean(ctx.reviewUrl)),
    build: (ctx) =>
      [
        greeting(ctx),
        'Thank you for visiting us today. We hope you are feeling better.',
        `If your experience was good, a two-line review helps other patients find us:\n${reviewUrl(ctx)}`,
        signature(ctx),
      ]
        .filter(Boolean)
        .join('\n\n')
        .replace(/\n\n\n+/g, '\n\n'),
  },
  {
    id: 'lab-results',
    label: 'Reports ready',
    hint: 'Only the fact that reports are ready — never the findings themselves.',
    build: (ctx) =>
      [
        greeting(ctx),
        'Your reports are ready at the clinic.',
        clean(ctx.doctorName)
          ? `Please visit to discuss them with ${clean(ctx.doctorName)}.`
          : 'Please visit the clinic to discuss them with your doctor.',
        'Results are not shared on WhatsApp, so please collect them in person.',
        signature(ctx),
      ].join('\n\n'),
  },
];

/**
 * Build one template by id.
 *
 * Returns '' when the template does not apply to this patient — a prescription
 * message for a visit with nothing recorded, or a review request for a clinic
 * with no review link. An empty string is the UI's signal to disable Send
 * rather than send a half sentence with a dangling colon.
 */
export const buildMessage = (id: MessageTemplateId, ctx: MessageContext) => {
  const template = MESSAGE_TEMPLATES.find((t) => t.id === id);
  if (!template) return '';
  if (template.applies && !template.applies(ctx)) return '';
  return template.build(ctx).trim();
};

/**
 * Templates the desk is most likely to need for this patient, in order.
 * Everything is still offered — this only sorts the likely ones to the front.
 */
export const suggestTemplates = (ctx: MessageContext) =>
  MESSAGE_TEMPLATES.map((template, index) => ({
    template,
    // A template that applies now is ranked by its own order; one that does
    // not apply sinks to the end but is never hidden.
    rank: (template.applies?.(ctx) ?? true ? 0 : 1000) + index,
  }))
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.template);
