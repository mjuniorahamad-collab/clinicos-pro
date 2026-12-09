/**
 * Ready-made WhatsApp messages.
 *
 * The desk should never have to compose a sentence. Every situation the clinic
 * actually meets has one button with a finished message behind it, written the
 * way an Indian clinic writes to a patient: short, polite, and carrying the one
 * fact the patient needs (token number, medicine, date, amount).
 *
 * Language:
 *  - The product UI stays English. Only what the *patient* reads is translated,
 *    which is why this file carries two versions of every message.
 *  - The clinic sets a default language (Settings → Message language); the desk
 *    can still send any single message in the other language without touching
 *    the setting. Recipe names, dates and clinical text are never translated —
 *    a translated medicine name is a safety problem, and a translated note would
 *    rewrite the doctor's own words.
 *
 * Rules followed here:
 *  - Nothing invented. A missing field drops its paragraph instead of printing
 *    "undefined" or an empty label.
 *  - A prescription message must carry the prescriber's name and registration
 *    number: an Rx sent on WhatsApp is still a prescription (NMC Professional
 *    Conduct Regulations 2002, clauses 1.4.1 and 3.7.2).
 */

export type MessageLang = 'en' | 'hi';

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
  /** Booked appointment: ISO date and "HH:MM" time. */
  appointmentDate?: string;
  appointmentTime?: string;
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
  | 'lab-results'
  | 'appointment-confirmed';

export type MessageTemplate = {
  id: MessageTemplateId;
  /** Button label — the situation, in the desk's own words. Always English. */
  label: string;
  /** One line under the button so nobody has to guess when to use it. */
  hint: string;
  /** Whether the button makes sense for this patient right now. */
  applies?: (ctx: MessageContext) => boolean;
  build: (ctx: MessageContext, lang: MessageLang) => string;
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

/** "2026-12-08" -> "8 December 2026" / "8 दिसंबर 2026". Falls back to raw text. */
export const prettyDate = (iso?: string, lang: MessageLang = 'en') => {
  const value = clean(iso);
  if (!value) return '';
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

/**
 * Hindi greetings are written in Devanagari, not romanised, because that is what
 * a patient reads comfortably. The desk can still retype in Hinglish if it
 * prefers — the box is editable.
 */
const greeting = (ctx: MessageContext, lang: MessageLang) => {
  const name = clean(ctx.patientName);
  if (lang === 'hi') return name ? `नमस्ते ${name},` : 'नमस्ते,';
  return name ? `Dear ${name},` : 'Dear patient,';
};

/** Clinic signature line, used by every message that ends with one. */
const signature = (ctx: MessageContext) => {
  const parts = [`*${clean(ctx.clinicName) || 'Clinic'}*`];
  const contact = [clean(ctx.clinicAddress), clean(ctx.clinicPhone)].filter(Boolean).join(' · ');
  if (contact) parts.push(contact);
  return parts.join('\n');
};

/**
 * Doctor block for anything that carries clinical advice. Never translated: a
 * degree and a council name are proper nouns on a legal document.
 */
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

const reviewUrl = (ctx: MessageContext) => clean(ctx.reviewUrl);

const uhidLine = (ctx: MessageContext, lang: MessageLang) =>
  clean(ctx.uhid)
    ? lang === 'hi'
      ? `\nमरीज़ आईडी: ${clean(ctx.uhid)}`
      : `\nPatient ID: ${clean(ctx.uhid)}`
    : '';

/** Small helper: pick the sentence for the current language. */
const t = (lang: MessageLang, en: string, hi: string) => (lang === 'hi' ? hi : en);

/* -------------------------------------------------------------- templates */

export const MESSAGE_TEMPLATES: MessageTemplate[] = [
  {
    id: 'token-issued',
    label: 'Token confirmed',
    hint: 'Right after you raise a token — the patient has their number.',
    // A child's token is confirmed to the guardian, not to the child.
    applies: (ctx) => !clean(ctx.guardianName),
    build: (ctx, lang) => {
      const token = typeof ctx.token === 'number'
        ? t(lang, `Token #${ctx.token}`, `टोकन नंबर ${ctx.token}`)
        : t(lang, 'Your token', 'आपका टोकन');
      const lines = [greeting(ctx, lang)];
      lines.push(
        t(
          lang,
          `${token} is confirmed at ${clean(ctx.clinicName) || 'our clinic'}${
            clean(ctx.doctorName) ? ` with ${clean(ctx.doctorName)}` : ''
          }.`,
          `${token} ${clean(ctx.clinicName) || 'क्लिनिक'} में कन्फर्म हो गया है${
            clean(ctx.doctorName) ? ` — ${clean(ctx.doctorName)} के साथ` : ''
          }।`
        )
      );
      if (ctx.fee) {
        lines.push(
          ctx.paid
            ? t(
                lang,
                `Fee ${inr(ctx.fee)} received${clean(ctx.paymentMode) ? ` (${clean(ctx.paymentMode)})` : ''}.`,
                `फीस ${inr(ctx.fee)} मिल गई${clean(ctx.paymentMode) ? ` (${clean(ctx.paymentMode)})` : ''}। धन्यवाद।`
              )
            : t(
                lang,
                `Fee ${inr(ctx.fee)} is payable at the desk.`,
                `फीस ${inr(ctx.fee)} काउंटर पर जमा करनी है।`
              )
        );
      }
      lines.push(
        t(
          lang,
          'Please keep this message ready when your number is called.',
          'जब आपका नंबर बुलाया जाए, तब यह मैसेज दिखा दें।'
        ) + uhidLine(ctx, lang)
      );
      lines.push(signature(ctx));
      return lines.join('\n\n');
    },
  },
  {
    id: 'token-minor',
    label: 'Token confirmed (child)',
    hint: 'Minor patient — names the guardian the token was booked under.',
    applies: (ctx) => Boolean(clean(ctx.guardianName)),
    build: (ctx, lang) => {
      const token =
        typeof ctx.token === 'number'
          ? t(lang, `Token #${ctx.token}`, `टोकन नंबर ${ctx.token}`)
          : t(lang, 'Token', 'टोकन');
      const lines = [
        lang === 'hi'
          ? `नमस्ते ${clean(ctx.guardianName) || 'अभिभावक'},`
          : `Dear ${clean(ctx.guardianName) || 'Guardian'},`,
        t(
          lang,
          `${token} for ${clean(ctx.patientName) || 'your child'} is confirmed at ${
            clean(ctx.clinicName) || 'our clinic'
          }${clean(ctx.doctorName) ? ` with ${clean(ctx.doctorName)}` : ''}.`,
          `${clean(ctx.patientName) || 'आपके बच्चे'} का ${token} ${clean(ctx.clinicName) || 'क्लिनिक'} में कन्फर्म है${
            clean(ctx.doctorName) ? ` — ${clean(ctx.doctorName)} के साथ` : ''
          }।`
        ),
        t(
          lang,
          'Please stay with the child through the consultation. A parent or legal guardian has to be present to give consent for any procedure.',
          'कृपया परामर्श के दौरान बच्चे के साथ रहें। किसी भी प्रक्रिया के लिए माता-पिता या अभिभावक की सहमति ज़रूरी है।'
        ),
      ];
      if (ctx.fee) {
        lines.push(
          ctx.paid
            ? t(
                lang,
                `Fee ${inr(ctx.fee)} received${clean(ctx.paymentMode) ? ` (${clean(ctx.paymentMode)})` : ''}.`,
                `फीस ${inr(ctx.fee)} मिल गई${clean(ctx.paymentMode) ? ` (${clean(ctx.paymentMode)})` : ''}। धन्यवाद।`
              )
            : t(
                lang,
                `Fee ${inr(ctx.fee)} is payable at the desk.`,
                `फीस ${inr(ctx.fee)} काउंटर पर जमा करनी है।`
              )
        );
      }
      const id = uhidLine(ctx, lang).trim();
      if (id) lines.push(id);
      lines.push(signature(ctx));
      return lines.filter(Boolean).join('\n\n');
    },
  },
  {
    id: 'call-in',
    label: 'You are next',
    hint: 'Called from the queue — the patient is about to go in.',
    applies: (ctx) => typeof ctx.token === 'number',
    build: (ctx, lang) =>
      [
        greeting(ctx, lang),
        t(
          lang,
          `Token #${ctx.token} — please come in now${clean(ctx.doctorName) ? ` to ${clean(ctx.doctorName)}'s room` : ''}.`,
          `टोकन नंबर ${ctx.token} — कृपया अंदर आ जाइए${clean(ctx.doctorName) ? ` (${clean(ctx.doctorName)} के केबिन में)` : ''}।`
        ),
        clean(ctx.clinicName) ? `— ${clean(ctx.clinicName)}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
  },
  {
    id: 'prescription',
    label: 'Prescription',
    hint: 'After the consultation — medicines, tests, advice and follow-up.',
    applies: (ctx) =>
      Boolean(ctx.rx?.length || ctx.labs?.length || clean(ctx.notes) || clean(ctx.followUp)),
    build: (ctx, lang) => {
      const sections: string[] = [
        t(
          lang,
          `${greeting(ctx, lang)} Here is the advice from today's visit.`,
          `${greeting(ctx, lang)} आज की जाँच के बाद सलाह —`
        ),
      ];

      if (ctx.rx?.length) {
        // Medicine names, doses and durations stay exactly as the doctor wrote
        // them; only the heading is translated.
        sections.push(
          `${t(lang, '*Medicines*', '*दवाइयाँ*')}\n${ctx.rx
            .map((r, i) => `${i + 1}. ${r.medicine} — ${r.dosage}${clean(r.days) ? ` · ${r.days}` : ''}`)
            .join('\n')}`
        );
      }
      if (ctx.labs?.length) {
        sections.push(`${t(lang, '*Tests advised*', '*जाँच (टेस्ट)*')}\n${ctx.labs.join(', ')}`);
      }
      if (clean(ctx.notes)) {
        sections.push(`${t(lang, '*Advice*', '*सलाह*')}\n${clean(ctx.notes)}`);
      }
      const followUpDate = prettyDate(ctx.followUpDate, lang);
      if (followUpDate) {
        sections.push(
          t(
            lang,
            `*Follow-up*\nPlease come back on ${followUpDate}.`,
            `*दोबारा दिखाना*\nकृपया ${followUpDate} को दोबारा आइए।`
          )
        );
      } else if (clean(ctx.followUp)) {
        sections.push(`${t(lang, '*Follow-up*', '*दोबारा दिखाना*')}\n${clean(ctx.followUp)}`);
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
    build: (ctx, lang) => {
      const date = prettyDate(ctx.followUpDate, lang);
      const when = date || clean(ctx.followUp);
      return [
        greeting(ctx, lang),
        t(
          lang,
          `Your follow-up${clean(ctx.doctorName) ? ` with ${clean(ctx.doctorName)}` : ''}${
            when ? ` is due${date ? ` on ${when}` : ` ${when}`}` : ' is due'
          }.`,
          `आपको${clean(ctx.doctorName) ? ` ${clean(ctx.doctorName)} से` : ''} दोबारा दिखाना है${
            when ? ` — ${when}` : ''
          }।`
        ),
        t(
          lang,
          'Please visit the clinic at your convenience, or reply to this message and we will book your token.',
          'कृपया सुविधा के अनुसार क्लिनिक आइए, या इस मैसेज का जवाब दें — हम आपका टोकन बुक कर देंगे।'
        ),
        signature(ctx),
      ].join('\n\n');
    },
  },
  {
    id: 'follow-up-tomorrow',
    label: 'Follow-up tomorrow',
    hint: 'Day-before reminder — better turnout than a same-day message.',
    applies: (ctx) => Boolean(clean(ctx.followUpDate)),
    build: (ctx, lang) =>
      [
        greeting(ctx, lang),
        t(
          lang,
          `A reminder: your follow-up${clean(ctx.doctorName) ? ` with ${clean(ctx.doctorName)}` : ''} is due tomorrow, ${prettyDate(
            ctx.followUpDate,
            lang
          )}.`,
          `याद दिला रहे हैं — आपको कल, ${prettyDate(ctx.followUpDate, lang)} को${
            clean(ctx.doctorName) ? ` ${clean(ctx.doctorName)} से` : ''
          } दोबारा दिखाना है।`
        ),
        clean(ctx.slot) && clean(ctx.slot) !== 'Walk-in'
          ? t(lang, `Preferred time: ${clean(ctx.slot)}.`, `समय: ${clean(ctx.slot)}।`)
          : t(
              lang,
              'Come any time during OPD hours and we will see you.',
              'ओपीडी के समय में कभी भी आइए, हम आपको देख लेंगे।'
            ),
        t(lang, 'Reply if you need a different day.', 'अगर आपको किसी और दिन आना है तो जवाब दें।'),
        signature(ctx),
      ]
        .filter(Boolean)
        .join('\n\n'),
  },
  {
    id: 'no-show',
    label: 'Missed appointment',
    hint: 'Patient did not turn up — invite them back, no scolding.',
    build: (ctx, lang) =>
      [
        greeting(ctx, lang),
        t(
          lang,
          `You were expected at ${clean(ctx.clinicName) || 'the clinic'}${
            prettyDate(ctx.followUpDate, lang) ? ` on ${prettyDate(ctx.followUpDate, lang)}` : ''
          } but we could not see you.`,
          `${clean(ctx.clinicName) || 'क्लिनिक'} में आपका${prettyDate(ctx.followUpDate, lang) ? ` ${prettyDate(ctx.followUpDate, lang)} को` : ''} आना था, पर आप नहीं आ पाए।`
        ),
        t(
          lang,
          'No problem at all — reply to this message and we will book a fresh token for you.',
          'कोई बात नहीं — इस मैसेज का जवाब दें, हम आपके लिए नया टोकन बुक कर देंगे।'
        ),
        signature(ctx),
      ].join('\n\n'),
  },
  {
    id: 'payment-pending',
    label: 'Payment pending',
    hint: 'Fee still outstanding — states the amount once, politely.',
    applies: (ctx) => (ctx.pendingAmount ?? 0) > 0 || (!ctx.paid && Boolean(ctx.fee)),
    build: (ctx, lang) => {
      const amount = inr(ctx.pendingAmount ?? ctx.fee);
      return [
        greeting(ctx, lang),
        t(
          lang,
          `A small reminder that ${amount || 'the consultation fee'} is still pending${
            typeof ctx.token === 'number' ? ` for token #${ctx.token}` : ''
          }.`,
          `छोटी सी याद दिलाना चाहते हैं — ${amount || 'परामर्श फीस'} अभी बाकी है${
            typeof ctx.token === 'number' ? ` (टोकन नंबर ${ctx.token})` : ''
          }।`
        ),
        t(
          lang,
          `You can pay by cash or UPI at the desk${clean(ctx.clinicPhone) ? `, or call ${clean(ctx.clinicPhone)}` : ''}.`,
          `आप काउंटर पर नकद या UPI से भुगतान कर सकते हैं${clean(ctx.clinicPhone) ? `, या ${clean(ctx.clinicPhone)} पर फोन करें` : ''}।`
        ),
        t(lang, 'Ignore this message if you have already paid.', 'अगर आप पैसे दे चुके हैं तो इस मैसेज को नज़रअंदाज़ करें।'),
        signature(ctx),
      ].join('\n\n');
    },
  },
  {
    id: 'payment-receipt',
    label: 'Payment receipt',
    hint: 'Fee received — a written confirmation patients often ask for.',
    applies: (ctx) => Boolean(ctx.paid),
    build: (ctx, lang) =>
      [
        greeting(ctx, lang),
        t(
          lang,
          `We have received ${inr(ctx.fee) || 'your payment'}${
            clean(ctx.paymentMode) ? ` by ${clean(ctx.paymentMode)}` : ''
          }${typeof ctx.token === 'number' ? ` for token #${ctx.token}` : ''}.`,
          `हमें ${inr(ctx.fee) || 'आपका भुगतान'} मिल गया${
            clean(ctx.paymentMode) ? ` (${clean(ctx.paymentMode)})` : ''
          }${typeof ctx.token === 'number' ? ` — टोकन नंबर ${ctx.token}` : ''}।`
        ),
        t(lang, 'Thank you. This message is your receipt.', 'धन्यवाद। यह मैसेज आपकी रसीद है।'),
        signature(ctx),
      ].join('\n\n'),
  },
  {
    id: 'review',
    label: 'Ask for a review',
    hint: 'One-click Google review request, sent after a good visit.',
    applies: (ctx) => Boolean(reviewUrl(ctx)),
    build: (ctx, lang) =>
      [
        greeting(ctx, lang),
        t(
          lang,
          'Thank you for visiting us today. We hope you are feeling better.',
          'आज हमारे यहाँ आने के लिए धन्यवाद। हमें उम्मीद है आप बेहतर महसूस कर रहे हैं।'
        ),
        t(
          lang,
          `If your experience was good, a two-line review helps other patients find us:\n${reviewUrl(ctx)}`,
          `अगर आपको हमारी सेवा अच्छी लगी, तो दो लाइन की समीक्षा (review) दूसरे मरीज़ों की मदद करती है:\n${reviewUrl(ctx)}`
        ),
        signature(ctx),
      ].join('\n\n'),
  },
  {
    id: 'appointment-confirmed',
    label: 'Appointment booked',
    hint: 'A slot was booked — gives the day, the time and what to bring.',
    applies: (ctx) => Boolean(clean(ctx.appointmentDate)),
    build: (ctx, lang) => {
      const when = prettyDate(ctx.appointmentDate, lang);
      const time = clean(ctx.appointmentTime);
      const slot = [when, time].filter(Boolean).join(', ');
      const lines = [
        greeting(ctx, lang),
        t(
          lang,
          `Your appointment${clean(ctx.doctorName) ? ` with ${clean(ctx.doctorName)}` : ''} is booked for ${slot}.`,
          `${clean(ctx.doctorName) ? `${clean(ctx.doctorName)} के साथ ` : ''}आपका अपॉइंटमेंट ${slot} पर बुक हो गया है।`
        ),
      ];
      if (ctx.fee) {
        lines.push(
          t(
            lang,
            `Consultation fee: ${inr(ctx.fee)}. Please arrive 10 minutes early.`,
            `परामर्श फीस: ${inr(ctx.fee)}। कृपया 10 मिनट पहले पहुँच जाएँ।`
          )
        );
      } else {
        lines.push(
          t(lang, 'Please arrive 10 minutes early.', 'कृपया 10 मिनट पहले पहुँच जाएँ।')
        );
      }
      lines.push(
        t(
          lang,
          'Bring any previous prescriptions and reports. If you cannot come, reply so the slot can be given to someone else.',
          'अपने पुराने पर्चे और रिपोर्ट साथ लाइए। अगर आप नहीं आ सकते, तो जवाब दें — वह समय किसी और मरीज़ को दिया जा सके।'
        )
      );
      const id = uhidLine(ctx, lang).trim();
      if (id) lines.push(id);
      lines.push(signature(ctx));
      return lines.filter(Boolean).join('\n\n');
    },
  },
  {
    id: 'lab-results',
    label: 'Reports ready',
    hint: 'Only the fact that reports are ready — never the findings themselves.',
    build: (ctx, lang) =>
      [
        greeting(ctx, lang),
        t(lang, 'Your reports are ready at the clinic.', 'आपकी रिपोर्ट क्लिनिक पर तैयार है।'),
        clean(ctx.doctorName)
          ? t(
              lang,
              `Please visit to discuss them with ${clean(ctx.doctorName)}.`,
              `कृपया ${clean(ctx.doctorName)} से बात करने के लिए क्लिनिक आइए।`
            )
          : t(lang, 'Please visit the clinic to discuss them with your doctor.', 'कृपया डॉक्टर से बात करने के लिए क्लिनिक आइए।'),
        t(
          lang,
          'Results are not shared on WhatsApp, so please collect them in person.',
          'रिपोर्ट WhatsApp पर नहीं भेजी जाती, कृपया खुद आकर ले जाएं।'
        ),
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
export const buildMessage = (
  id: MessageTemplateId,
  ctx: MessageContext,
  lang: MessageLang = 'en'
) => {
  const template = MESSAGE_TEMPLATES.find((tpl) => tpl.id === id);
  if (!template) return '';
  if (template.applies && !template.applies(ctx)) return '';
  return template.build(ctx, lang).trim();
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
    rank: ((template.applies?.(ctx) ?? true) ? 0 : 1000) + index,
  }))
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.template);

/* ----------------------------------------------------------------- labels */

export const LANG_LABEL: Record<MessageLang, string> = {
  en: 'English',
  hi: 'हिंदी',
};

/**
 * One line describing what the switch does, shown next to it so nobody has to
 * guess whether changing it affects the rest of the app.
 */
export const LANG_HINT =
  'Changes this message only. The clinic default is in Settings.';
