'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Send, X } from 'lucide-react';
import {
  MESSAGE_TEMPLATES,
  buildMessage,
  suggestTemplates,
  waLink,
  type MessageContext,
  type MessageTemplateId,
} from '@/lib/messages';

/**
 * One screen that turns "send a WhatsApp message" into two taps.
 *
 * The desk picks the situation (the list is already sorted with the likely
 * ones first), reads the finished text, and presses Send. Editing is possible
 * but never required — the default path is: open, send.
 */
export default function MessageComposer({
  phone,
  context,
  initialKind,
  title,
  onClose,
}: {
  phone: string;
  context: MessageContext;
  initialKind?: MessageTemplateId;
  /** Patient or guardian name, shown in the header so the desk knows who. */
  title: string;
  onClose: () => void;
}) {
  const ordered = useMemo(() => suggestTemplates(context), [context]);
  const [kind, setKind] = useState<MessageTemplateId>(
    initialKind ?? ordered[0]?.id ?? 'token-issued'
  );
  /** Set when the desk edits the text; null means "use the template as is". */
  const [draft, setDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const template = MESSAGE_TEMPLATES.find((t) => t.id === kind) ?? MESSAGE_TEMPLATES[0];
  const generated = buildMessage(kind, context);
  const text = draft ?? generated;

  const choose = (id: MessageTemplateId) => {
    setKind(id);
    // Switching situation discards an edit on purpose: the new template is the
    // thing that was asked for, and a stale edit would be sent by mistake.
    setDraft(null);
    setCopied(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Clipboard access can be denied; the text is on screen and selectable.
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-2xl sm:rounded-2xl shadow-xl">
        <div className="px-4 py-3 border-b border-slate-200 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-bold text-slate-900 text-sm truncate">WhatsApp · {title}</h3>
            <p className="text-[11px] text-slate-500">Pick the situation — the message is ready.</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100" aria-label="Close">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <div className="px-4 py-3 border-b border-slate-100">
          <div className="flex flex-wrap gap-1.5">
            {ordered.map((t) => (
              <button
                key={t.id}
                onClick={() => choose(t.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${
                  t.id === kind
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 mt-2">{template.hint}</p>
        </div>

        <div className="p-4 overflow-y-auto flex-1">
          {!text.trim() && (
            <p className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-800">
              Nothing recorded for this patient yet, so this message would be empty. Pick another
              situation or check a phone number is saved.
            </p>
          )}
          <textarea
            value={text}
            onChange={(e) => setDraft(e.target.value)}
            rows={12}
            className="w-full text-xs leading-relaxed border border-slate-200 rounded-xl p-3 font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
          <p className="text-[10px] text-slate-400 mt-1">
            Edit if you need to. The text is English so it reads the same on every phone.
          </p>
        </div>

        <div className="px-4 py-3 border-t border-slate-200 flex items-center gap-2">
          <button
            onClick={() => void copy()}
            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            disabled={!text.trim()}
            onClick={() => {
              window.open(waLink(phone, text), '_blank');
            }}
            className="flex-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Send className="w-3.5 h-3.5" /> Send on WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
}
