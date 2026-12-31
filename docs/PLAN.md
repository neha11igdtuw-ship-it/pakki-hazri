# Pakki Hazri — plan

**One line:** a construction worker's own, two-sided, tamper-evident record of days worked and wages paid.
(Theme: Open Innovation. "Pakki hazri" = confirmed attendance.)

## Problem
- Welfare-board registration needs 90 days of construction work in the previous 12 months (Code on Social Security 2020, s.106; earlier the BOCW Act 1996). Daily-wage workers often struggle to prove it. Some states accept self-declaration, so check each board's rule.
- Wage and advance disputes come down to memory against a contractor's notebook.
- Money meant for these workers goes unspent: Rs 38,209 crore (44%) as of Nov 2022 (Business Standard, quoting a reply in Parliament).

## Solution
1. Either side logs a day or a payment; it counts only when the **other side confirms**.
2. Records are append-only, hash-chained and signed, so a later edit is detectable.
3. The worker gets a 90-day progress meter, a dues statement, and a QR certificate anyone can verify.

## What is different
Hajri apps (Labor Khata, HajariBook, WorkPe) are the employer's register. Here the record belongs to the worker, needs both sides, travels across contractors, and can be checked by a third party.

## Users
Worker (primary, Hindi first), contractor, verifier (welfare board officer, union, legal aid).

## Stack
| Layer | Choice | Why |
|---|---|---|
| Web | React, TypeScript, Vite, PWA | works on a cheap Android phone, offline outbox |
| API | Node, Express, zod | small and quick to change during a 24h finale |
| DB | YugabyteDB (PostgreSQL wire) | event sponsor; `(worker_id, seq)` key shards by worker; one short lock per worker, so ledgers never block each other |
| Integrity | phone-held ECDSA keys, SHA-256 chain, Ed25519 server signature | verifiable without a blockchain |
| Hosting (later) | AWS ap-south-1 | data stays in India |

Local development uses PostgreSQL; `DATABASE_URL` switches to YugabyteDB, and CI runs the API tests on both.

## Model
Event sourced. `events(worker_id, seq, type, payload, actor, at, prev_hash, hash, sig, intent, key_id, device_sig)`.
State is a pure fold over one worker's events (`shared/ledger.ts`).

Rules: only the counterparty confirms; no future dates; at most 7 days back-dating; one live entry per date and site; a disputed item can be logged again; only confirmed items count.

## Limits (say these to judges)
- A certificate is supporting evidence, not a government document. Acceptance is up to each state board.
- Two colluding people can confirm false days. Mitigations: short back-dating window, contractor identity on the certificate; later, site geofence and union attestation.
- Entries are signed by keys held on each phone, so the operator cannot forge an existing one. Enrolling a new phone still trusts the server. Details: [THREAT_MODEL.md](THREAT_MODEL.md).
- Personal data falls under the DPDP Act 2023: consent, minimal disclosure on the public page, deletion policy still to be designed.

## Roadmap
IVR / missed-call confirmation for basic phones, WhatsApp confirm links, union attestation, state board export, UPI reference on payments.

## 24h finale split (2–4 people)
Ledger and API; worker app; contractor and verifier screens; YugabyteDB, deploy, pitch.
