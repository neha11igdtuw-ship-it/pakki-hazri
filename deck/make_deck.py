"""CodeBuild 2.0 Round 1 deck. Run: python3 deck/make_deck.py"""
from kit import *

# 1
s = page("", dark=True)
text(s, 0.9, 1.7, 11, 1.2, "Pakki Hazri · पक्की हाज़री", 54, WHITE, True)
text(s, 0.9, 3.1, 11, 1.2, "A construction worker's own proof of days worked and wages paid", 26, ACCENT)
text(s, 0.9, 5.3, 11, 1.2, "CodeBuild 2.0 · Theme: Open Innovation\nTeam: [team name] · [member names]", 18, WHITE)

# 2
s = page("Work without a record", source="Sources: Code on Social Security 2020, s.106 (earlier BOCW Act 1996) · Business Standard (April 2023), citing a reply in Parliament, data as of November 2022")
box(s, 0.7, 1.8, 3.8, 3.7, "90 days", "Welfare board registration needs 90 days of construction work in the past 12 months. Daily-wage workers often have nothing on paper to show it.")
box(s, 4.8, 1.8, 3.8, 3.7, "₹38,209 crore", "Welfare cess collected for construction workers that was still unspent (44% of the fund).")
box(s, 8.9, 1.8, 3.8, 3.7, "Memory vs notebook", "Days, advances and dues live in the contractor's book. In a dispute the worker has no copy.")
text(s, 0.7, 5.8, 12, 0.8, "Unregistered work means missed benefits and unprovable dues.", 22, INK, True)

# 3
s = page("Meet Ramesh (an illustrative persona)")
text(s, 0.7, 1.8, 12, 4.5,
     "Mason's helper in Delhi. Paid ₹700 a day, partly in advances, partly in cash, partly late.\n"
     "He changes sites every few months and each contractor keeps a separate register.\n"
     "To register with the welfare board he needs proof of 90 days. To claim unpaid wages he needs proof of what is due.\n"
     "He reads Hindi slowly, shares a basic Android phone and often has weak signal.\n\n"
     "Design goals: two taps to confirm · Hindi with read-aloud · works offline · proof belongs to him", 22)

# 4
s = page("The solution: two sides, one record")
box(s, 0.7, 1.8, 3.8, 3.7, "1. Log", "Contractor marks the crew's hazri in one go, or the worker adds the day. Payments too.")
box(s, 4.8, 1.8, 3.8, 3.7, "2. Confirm", "It counts only when the OTHER side says it is correct. Wrong entries are disputed, not erased.")
box(s, 8.9, 1.8, 3.8, 3.7, "3. Prove", "90-day meter, wage statement, and a QR certificate anyone can check without an account.", ACCENT)
text(s, 0.7, 5.8, 12, 0.8, "Why would a contractor use it? A free attendance register and proof of what they already paid.", 20, INK, True)

# 5
s = page("Working prototype: one tap crosses 90 days")
text(s, 0.7, 1.8, 4.6, 4.5, "Built and running:\nHindi and English worker app\nContractor crew attendance\nBoth-side confirmation\nOffline queue with safe retry\nRead-aloud balance\nPrintable wage statement\n\nCode: github.com/neha11igdtuw-ship-it/pakki-hazri\n(Demo data)", 20)
shot(s, "before.jpg", 5.9, 1.55, 4.9, "Before: 89 / 90")
shot(s, "after.jpg", 9.3, 1.55, 4.9, "After one confirm: 90 / 90")

# 6
s = page("Trust: edit the database and the proof fails")
text(s, 0.7, 1.8, 4.6, 4.5, "Every entry is hashed with the one before it and signed on the phone and the server.\n\nRecords are only appended.\n\nLive demo: we change one wage directly in the database. The same QR code now says NOT VALID and names the record.\n\nNo blockchain needed.", 20)
shot(s, "valid.jpg", 5.9, 1.55, 4.9, "Untouched")
shot(s, "invalid.jpg", 9.3, 1.55, 4.9, "After a hidden edit")

# 7
s = page("Architecture")
for i, (title, body) in enumerate([
    ("Phone (PWA)", "React + TypeScript\nService worker\nOffline outbox\nHindi speech"),
    ("API", "Node + Express\nzod validation\nRole checks\nIdempotent writes"),
    ("Integrity", "Event-sourced ledger\nPhone-held signing keys\nHash chain per worker"),
    ("YugabyteDB", "PostgreSQL protocol\nEvents keyed by (worker, sequence)\nLocks one worker, never the whole table"),
]):
    box(s, 0.7 + i * 3.05, 1.9, 2.85, 3.6, title, body)
text(s, 0.7, 5.8, 12, 0.9, "All API tests pass on YugabyteDB and PostgreSQL, including 48 simultaneous entries for one crew. Planned hosting: AWS Mumbai.", 18)

# 8
s = page("What is different")
rows = [("", "Paper register", "Attendance / payroll apps", "Pakki Hazri"),
        ("Who owns the record", "Contractor", "Employer", "Worker"),
        ("Both sides must agree", "No", "Not their focus", "Yes"),
        ("Follows worker across contractors", "No", "Not their focus", "Yes"),
        ("Third party can check it", "No", "Not their focus", "QR, no login"),
        ("Later edits show up", "Hard to tell", "Not advertised", "Yes, signed chain")]
table = s.shapes.add_table(len(rows), 4, Inches(0.7), Inches(1.9), Inches(11.9), Inches(3.8)).table
for r, row in enumerate(rows):
    for c, value in enumerate(row):
        cell = table.cell(r, c)
        cell.text = value
        cell.fill.solid()
        cell.fill.fore_color.rgb = INK if r == 0 else (ACCENT if c == 3 else WHITE)
        cell.text_frame.paragraphs[0].font.size = Pt(17)
        cell.text_frame.paragraphs[0].font.color.rgb = WHITE if r == 0 else INK
text(s, 0.7, 6.0, 12, 0.6, "Apps such as Labor Khata, HajariBook and WorkPe already digitise registers. We build the worker's side of the proof.", 16, MUTED)

# 9
s = page("Impact and rollout")
box(s, 0.7, 1.8, 3.8, 4.2, "Impact", "Evidence for welfare registration\nFewer wage disputes\nA work history that can later support credit or skilling")
box(s, 4.8, 1.8, 3.8, 4.2, "Pilot", "1 labour union or NGO, 3 sites, 100 workers, 8 weeks\n\nMeasure: share of days confirmed, disputes resolved, certificates used in applications")
box(s, 8.9, 1.8, 3.8, 4.2, "Sustain", "Free for workers\nPaid compliance exports for builders\nGrants and CSR partnerships")

# 10
s = page("Honest limits and the 24-hour plan", dark=True)
text(s, 0.7, 1.8, 5.8, 4.8, "Limits\nSupporting evidence, not a government certificate\nTwo people can collude: 7-day back-dating limit and named contractor reduce it\nPhone numbers are not verified yet: SMS codes come first\nPersonal data needs DPDP Act compliance", 20, WHITE)
text(s, 7, 1.8, 5.6, 4.8, "At the finale\nDeploy on a multi-node YugabyteDB cluster\nConfirm by WhatsApp link or missed call for basic phones\nSite location check\nUnion attestation\nMore languages", 20, ACCENT)

assert len(prs.slides) <= 10  # CodeBuild limit
prs.save(HERE / "Pakki-Hazri-Round1.pptx")
print(len(prs.slides), "slides")
