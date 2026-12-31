"""UNIVION: Chronos De Novo online-round deck, Cybersecurity track. Run: python3 deck/make_univion_deck.py"""
from kit import *


def grid(s, rows, widths, y=1.75, row_h=0.6, size=16):
    t = s.shapes.add_table(len(rows), len(rows[0]), Inches(0.7), Inches(y), Inches(sum(widths)), Inches(row_h * len(rows))).table
    for c, w in enumerate(widths):
        t.columns[c].width = Inches(w)
    for r, row in enumerate(rows):
        for c, value in enumerate(row):
            cell = t.cell(r, c)
            cell.text = value
            cell.fill.solid()
            cell.fill.fore_color.rgb = INK if r == 0 else (ACCENT if c == len(row) - 1 else WHITE)
            p = cell.text_frame.paragraphs[0]
            p.font.size, p.font.color.rgb = Pt(size), WHITE if r == 0 else INK


# 1
s = page("", dark=True)
text(s, 0.9, 1.6, 11.5, 1.2, "Pakki Hazri · पक्की हाज़री", 54, WHITE, True)
text(s, 0.9, 3.0, 11.5, 1.4, "Signed work and wage records that not even we can quietly rewrite", 30, ACCENT)
text(s, 0.9, 5.3, 11, 1.2, "UNIVION: Chronos De Novo · Track: Cybersecurity\nTeam: [team name] · [member names] · [institution]", 18, WHITE)

# 2
s = page("Problem: the record belongs to the stronger side", source="Sources: Code on Social Security 2020, s.106 (earlier BOCW Act 1996) · Business Standard (April 2023), citing a reply in Parliament, data as of November 2022")
box(s, 0.7, 1.8, 3.8, 3.7, "90 days", "Construction workers need 90 days of work in the past 12 months to register for welfare benefits. Many struggle to prove it.")
box(s, 4.8, 1.8, 3.8, 3.7, "₹38,209 crore", "Welfare cess for these workers that was still unspent: 44% of the fund.")
box(s, 8.9, 1.8, 3.8, 3.7, "One-sided data", "Attendance and dues sit in a contractor's notebook or app. Whoever runs it can change it.")
text(s, 0.7, 5.8, 12, 0.8, "This is a data integrity problem between two parties who do not trust each other.", 22, INK, True)

# 3
s = page("Solution: both sides sign, on their own phones")
box(s, 0.7, 1.8, 3.8, 3.7, "1. Sign", "Contractor or worker logs a day or a payment. The phone signs it with a key that never leaves it. Works offline.")
box(s, 4.8, 1.8, 3.8, 3.7, "2. Counter-sign", "The other phone checks the entry and signs a confirmation tied to that exact text.")
box(s, 8.9, 1.8, 3.8, 3.7, "3. Prove", "A QR certificate for officials, and a full export that anyone can verify without our server.", ACCENT)
text(s, 0.7, 5.8, 12, 0.8, "For the worker it is two taps, in Hindi, with read-aloud. The cryptography stays invisible.", 20, INK, True)

# 4
s = page("Technical approach: four layers")
for i, (title, body) in enumerate([
    ("Phone key", "ECDSA P-256 through WebCrypto\nPrivate key cannot be exported\nEvery entry signed before sending"),
    ("Pinned reply", "Confirmation holds the SHA-256 of what the other side signed\nNo swapping afterwards"),
    ("Hash chain", "Each record includes the last one's hash\nEd25519 server signature"),
    ("Outside check", "Worker downloads the ledger\nOpen verifier needs no server, no secret"),
]):
    box(s, 0.7 + i * 3.05, 1.8, 2.85, 3.8, title, body)
text(s, 0.7, 5.9, 12, 0.8, "The same verification code runs in the server, the tests and the offline tool.", 20, INK, True)

# 5
s = page("Threat model: who can cheat, and what stops them", source="Each row is covered by an automated test in the prototype.")
grid(s, [("Attacker", "Attempt", "Result"),
         ("Database admin", "Edits a wage", "Detected: hash breaks"),
         ("Insider with our server key", "Rewrites the whole chain", "Detected: phone signature fails"),
         ("Insider + one party", "Re-signs one side's entry", "Detected: confirmation no longer matches"),
         ("Thief of a login token", "Writes from another device", "Refused: unregistered key"),
         ("Network attacker", "Changes an entry in transit", "Refused: signature fails"),
         ("Another contractor", "Confirms someone else's entry", "Refused: not a party")], [3.7, 3.9, 4.3])

# 6
s = page("Live demo: we attack our own system")
text(s, 0.7, 1.75, 5.0, 4.8, "The attacker has our database and our signing key.\n\nThey raise one wage, then rebuild all 190 hashes and server signatures.\n\nHash chain: PASS. Fooled.\nPhone signature: FAIL, record #1.\n\nThe same certificate link now says NOT VALID.\n\n(Demo data)", 20)
shot(s, "valid.jpg", 6.1, 1.55, 4.9, "Before")
shot(s, "forged.jpg", 9.4, 1.55, 4.9, "After the forgery")

# 7
s = page("Working prototype")
text(s, 0.7, 1.75, 5.0, 4.8, "Hindi and English worker app\nContractor crew attendance\nOffline queue of signed entries\n90-day meter and wage statement\nQR certificate\nOffline ledger verifier\n\n25 automated and 3 browser tests passing\nCode: github.com/neha11igdtuw-ship-it/pakki-hazri\n(Demo data)", 20)
shot(s, "before.jpg", 6.1, 1.55, 4.9, "89 of 90 days")
shot(s, "after.jpg", 9.4, 1.55, 4.9, "One confirmation later")

# 8
s = page("What is new")
grid(s, [("", "Paper register", "Attendance apps", "Blockchain ledger", "Pakki Hazri"),
         ("Who can rewrite history", "Contractor", "App operator", "Hard to rewrite", "Nobody, unnoticed*"),
         ("Both parties sign", "Rarely", "Not their focus", "Depends on design", "Always"),
         ("Works offline", "Yes", "Varies", "Needs network", "Yes, signed offline"),
         ("Cost per record", "None", "Low", "Fees or nodes", "One database row"),
         ("Usable by our worker", "Yes", "Varies", "Wallets are hard", "Two taps, Hindi")], [2.7, 2.0, 2.2, 2.4, 2.6], row_h=0.65)
text(s, 0.7, 5.95, 12, 0.8, "* For confirmed entries. Known gaps are on the limits slide. Existing apps include Labor Khata, HajariBook and WorkPe.", 14, MUTED)

# 9
s = page("Feasible and scalable")
box(s, 0.7, 1.8, 3.8, 4.2, "Built on standards", "React, TypeScript, Node, PostgreSQL\nWebCrypto in the browser\nNo special hardware, no paid APIs")
box(s, 4.8, 1.8, 3.8, 4.2, "Scales by worker", "Each worker has a separate chain, so load splits cleanly across database nodes\nVerification can run on any device")
box(s, 8.9, 1.8, 3.8, 4.2, "Private by default", "The public page shows days and contractors, never phone numbers or wages\nDPDP Act compliance work is planned")

# 10
s = page("Impact and pilot")
box(s, 0.7, 1.8, 3.8, 4.2, "Worker", "Evidence for welfare registration and unpaid wages\nA history that survives a change of contractor")
box(s, 4.8, 1.8, 3.8, 4.2, "Contractor", "Free register\nProof of advances already paid")
box(s, 8.9, 1.8, 3.8, 4.2, "Pilot plan", "1 union or NGO, 3 sites, 100 workers, 8 weeks\nMeasure days confirmed, disputes resolved, certificates used", ACCENT)
text(s, 0.7, 6.2, 12, 0.7, "The same core fits farm labour, domestic work and gig work.", 20, INK, True)

# 11
s = page("Honest limits and 36-hour plan", dark=True)
text(s, 0.7, 1.75, 5.9, 5, "What we do not solve yet\nPhone numbers are not verified yet, so a false account or key is possible\nTwo people can agree on a lie: signatures prove who, not truth\nA lost phone can sign until its owner reports it\nThe certificate is evidence, not a government document", 20, WHITE)
text(s, 7, 1.75, 5.6, 5, "At the finale\nSMS code at sign-up; approve new phones from the old one\nPublic log of keys and daily chain heads\nPIN recovery by SMS\nHTTPS deployment on real phones\nInvite judges to attack it", 20, ACCENT)

# 12
s = page("Disclosure")
text(s, 0.7, 1.75, 12, 4.8, "Open-source components: Express, pg, zod, qrcode, React, Vite, tsx, TypeScript, Playwright, concurrently, python-pptx\n\nCryptography: WebCrypto and Node.js crypto. No home-made algorithms.\n\nExternal APIs and datasets: none. All names and figures inside the app are demo data.\n\nDeveloped with AI assistance (Claude Code).", 20)

prs.save(HERE / "Pakki-Hazri-UNIVION.pptx")
print(len(prs.slides), "slides")
