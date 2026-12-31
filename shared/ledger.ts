// Pure domain logic: the whole state of a worker is a fold over their events.
export type Role = "worker" | "contractor";
export type Status = "pending" | "confirmed" | "disputed";

export type EventBody =
  | { type: "WORK_LOGGED"; payload: { id: string; date: string; siteId: string; siteName: string; contractorId: string; contractorName: string; wagePaise: number; dayFraction: 0.5 | 1 } }
  | { type: "PAYMENT_LOGGED"; payload: { id: string; date: string; contractorId: string; contractorName: string; amountPaise: number; method: "cash" | "upi" | "bank" } }
  | { type: "CONFIRMED"; payload: { refId: string } }
  | { type: "DISPUTED"; payload: { refId: string; reason: string } };

export type LedgerEvent = EventBody & { seq: number; actorId: string; actorRole: Role; at: string };

type Resolution = { status: Status; loggedBy: Role; reason?: string };
export type Work = Extract<EventBody, { type: "WORK_LOGGED" }>["payload"] & Resolution;
export type Payment = Extract<EventBody, { type: "PAYMENT_LOGGED" }>["payload"] & Resolution;

export const REQUIRED_DAYS = 90;
export const BACKDATE_LIMIT_DAYS = 7;

/** Calendar date in India, whatever the server's time zone. */
export const todayIST = (now = new Date()) => new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function fold(events: LedgerEvent[]) {
  const work = new Map<string, Work>();
  const payments = new Map<string, Payment>();
  for (const e of events) {
    if (e.type === "WORK_LOGGED") work.set(e.payload.id, { ...e.payload, status: "pending", loggedBy: e.actorRole });
    else if (e.type === "PAYMENT_LOGGED") payments.set(e.payload.id, { ...e.payload, status: "pending", loggedBy: e.actorRole });
    else {
      const item = work.get(e.payload.refId) ?? payments.get(e.payload.refId);
      // Only the other side can resolve, and only once.
      if (!item || item.status !== "pending" || item.loggedBy === e.actorRole) continue;
      item.status = e.type === "CONFIRMED" ? "confirmed" : "disputed";
      if (e.type === "DISPUTED") item.reason = e.payload.reason;
    }
  }
  return { work: [...work.values()], payments: [...payments.values()] };
}

export function summarize(events: LedgerEvent[], today = todayIST()) {
  const { work, payments } = fold(events);
  const windowStart = addDays(today, -364);
  const confirmed = work.filter((w) => w.status === "confirmed");
  const inWindow = confirmed.filter((w) => w.date >= windowStart && w.date <= today);

  // A date counts once toward the 90, even with two half days on it.
  const perDate = new Map<string, number>();
  for (const w of inWindow) perDate.set(w.date, Math.min(1, (perDate.get(w.date) ?? 0) + w.dayFraction));

  const earnedPaise = confirmed.reduce((s, w) => s + Math.round(w.wagePaise * w.dayFraction), 0);
  const paidPaise = payments.filter((p) => p.status === "confirmed").reduce((s, p) => s + p.amountPaise, 0);

  return {
    windowStart,
    windowEnd: today,
    daysWorked: perDate.size,
    daysRemaining: Math.max(0, REQUIRED_DAYS - perDate.size),
    eligible: perDate.size >= REQUIRED_DAYS,
    pendingDays: work.filter((w) => w.status === "pending").length,
    disputedDays: work.filter((w) => w.status === "disputed").length,
    contractors: [...new Set(inWindow.map((w) => w.contractorName))],
    earnedPaise,
    paidPaise,
    duePaise: earnedPaise - paidPaise,
  };
}
export type Summary = ReturnType<typeof summarize>;
