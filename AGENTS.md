<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Secrets discipline (learned the hard way)

`get_auth_config` and similar dashboard APIs return **already-decrypted secrets**
(`smtp_pass`, `sms_twilio_auth_token`, provider client secrets). Their output
lands in the agent transcript, which is stored outside this repo and cannot be
deleted from here. That turned one routine "is SMTP configured?" check into a
forced credential rotation.

Rules:

- Never call a config/secret-reading tool just to confirm a setting is present.
  Ask the owner, or check a field that is not a secret (host, port, sender).
- Never echo a secret value, even when a tool volunteers it. Refer to it as
  "set" / "not set".
- If a secret does reach a transcript, say so plainly and recommend rotation.
  Do not claim it is safe, and do not claim an ability to delete it.

## Email links and the "invalid or expired" trap

Supabase auth links are **single-use credentials**. Corporate mail gateways
(Outlook Safe Links, Mimecast, Proofpoint, Barracuda) fetch every URL in an
inbound message to scan it, which *redeems* the token. The human click seconds
later then fails with `otp_expired` — "Email link is invalid or has expired".

Symptoms that confirm it:

- `otp_expired` in Auth logs, or 403 on `/verify`, seconds after send
- failure tracks the recipient's employer, not time
- hovering the link shows `*.safelinks.protection.outlook.com`

The app cannot fix this alone. The email template must also carry the code:
**Authentication → Email Templates → Magic Link**, add `{{ .Token }}` (a
six-digit code) and verify with `verifyOtp({ email, token, type: 'email' })`.
A scanner can open a URL; it cannot type a code.

Also turn **click tracking off** at the SMTP provider (Brevo). It rewrites every
link in the template and the rewritten links do not work.

`LinkProblem.tsx` exists so a spent link is never a dead end — it explains the
situation and offers a resend.
