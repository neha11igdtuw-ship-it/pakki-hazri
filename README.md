# Pakki Hazri · पक्की हाज़री

A construction worker's own, two-sided, tamper-evident record of days worked and wages paid.
Made for CodeBuild 2.0 (Open Innovation) and UNIVION: Chronos De Novo (Cybersecurity).
Design: [docs/PLAN.md](docs/PLAN.md). Security: [docs/THREAT_MODEL.md](docs/THREAT_MODEL.md).

## Run
Needs Node 20+ and PostgreSQL (or YugabyteDB).

```bash
npm install
createdb pakki_hazri
npm run seed
npm run build
npm start
```

Open http://localhost:8787. Demo numbers are printed by `npm run seed`; the demo PIN is in `server/seed.ts`.
For live reload use `npm run dev` (http://localhost:5173).

Other database: set `DATABASE_URL` (defaults to the local socket `postgres:///pakki_hazri?host=/tmp`).
For production see Deploy below. The demo scripts refuse to touch a non-local database.

## Test
```bash
createdb pakki_hazri_test
npm test
npm run typecheck
npm run e2e        # two browser journeys; uses installed Chrome
```

GitHub Actions runs all of these on every push, repeats the API tests on YugabyteDB, and builds and starts the production container.

## Deploy
`docker build -t pakki-hazri .` then run it behind HTTPS with:

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL or YugabyteDB |
| `SIGNING_KEY` | Ed25519 private key: `openssl genpkey -algorithm ed25519`. Keep it: a new key invalidates old records |
| `PUBLIC_URL` | Address used in certificate QR codes |
| `TRUST_PROXY` | Number of proxies in front, usually `1`, so rate limits see real client addresses |

`GET /healthz` reports whether the app can reach its database.

## 3-minute demo
1. Log in as Ramesh (worker): 89 of 90 days.
2. Tap ✓ on today's entry: 90. Press 🔊 to hear the balance.
3. Make the certificate. Open its link: RECORDS UNCHANGED.
4. Run `npm run tamper`. Reload the link: NOT VALID.
5. `npm run seed` to reset. Log in again and make a new certificate.
6. Run `npm run forge`: an insider with the server's own key rewrites the whole chain. The server layer passes, the phone signature fails.

Check a downloaded ledger without the server: `npm run verify-export -- pakki-hazri-ledger.json`.

Signing needs HTTPS or `localhost`, so using the app on a real phone needs an HTTPS address. Set `PUBLIC_URL` to it so the QR code points there.

## Decks
- CodeBuild 2.0: `deck/Pakki-Hazri-Round1.pptx` (`python3 deck/make_deck.py`)
- UNIVION: `deck/Pakki-Hazri-UNIVION.pptx` (`python3 deck/make_univion_deck.py`)

Rebuilding overwrites edits made in PowerPoint or Keynote.

## Third-party components
Express, pg, zod, qrcode, React, Vite, tsx, TypeScript, Playwright, concurrently, python-pptx (decks). Cryptography is the platform's WebCrypto and Node crypto. No external APIs or datasets. Demo data is made up. Developed with AI assistance (Claude Code).

## Not done yet
Cloud hosting, recovery of a forgotten PIN (needs an SMS provider), data deletion and consent screens, contractor identity checks. Rate limits are kept in memory, so they are per server process.
