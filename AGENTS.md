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
