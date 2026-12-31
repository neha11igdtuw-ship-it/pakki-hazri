import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, fold, summarize, todayIST, type LedgerEvent } from "../shared/ledger.ts";

const today = "2027-01-10";
let seq = 0;
const work = (id: string, date: string, dayFraction: 0.5 | 1 = 1): LedgerEvent => ({ seq: ++seq, actorId: "c", actorRole: "contractor", at: date, type: "WORK_LOGGED", payload: { id, date, siteId: "s", siteName: "S", contractorId: "c", contractorName: "C", wagePaise: 70_000, dayFraction } });
const confirm = (refId: string, actorRole: "worker" | "contractor" = "worker"): LedgerEvent => ({ seq: ++seq, actorId: actorRole, actorRole, at: today, type: "CONFIRMED", payload: { refId } });

test("an entry counts only after the other side confirms", () => {
  assert.equal(summarize([work("a", today)], today).daysWorked, 0);
  assert.equal(summarize([work("a", today), confirm("a", "contractor")], today).daysWorked, 0);
  assert.equal(summarize([work("a", today), confirm("a")], today).daysWorked, 1);
});

test("a resolved entry cannot be resolved again", () => {
  const events: LedgerEvent[] = [work("a", today), { seq: 99, actorId: "w", actorRole: "worker", at: today, type: "DISPUTED", payload: { refId: "a", reason: "absent" } }, confirm("a")];
  assert.equal(fold(events).work[0].status, "disputed");
});

test("two half days on one date are one day, paid as two halves", () => {
  const s = summarize([work("a", today, 0.5), confirm("a"), work("b", today, 0.5), confirm("b")], today);
  assert.equal(s.daysWorked, 1);
  assert.equal(s.earnedPaise, 70_000);
});

test("the 90 day window is the last 365 days", () => {
  const s = summarize([work("in", addDays(today, -364)), confirm("in"), work("out", addDays(today, -365)), confirm("out")], today);
  assert.equal(s.daysWorked, 1);
  assert.equal(s.earnedPaise, 140_000, "older wages are still owed");
});

test("dates follow India time", () => {
  assert.equal(todayIST(new Date("2027-01-10T20:00:00Z")), "2027-01-11");
});
