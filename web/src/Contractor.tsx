import { answer, answeredOffline, api, send } from "./api.ts";
import { rupees, strings, type Lang } from "./i18n.ts";
import { addDays, BACKDATE_LIMIT_DAYS, todayIST, type Payment, type Work } from "../../shared/ledger.ts";

export type ContractorData = {
  user: { id: string; name: string; role: "contractor" };
  sites: { id: string; name: string; code: string }[];
  workers: { id: string; name: string; siteIds: string[]; work: Work[]; payments: Payment[]; intents: Record<string, string>; duePaise: number }[];
};
type Run = (action: () => Promise<unknown>, done?: string) => Promise<void>;

export function Contractor({ data, lang, run }: { data: ContractorData; lang: Lang; run: Run }) {
  const t = strings[lang];
  const answered = answeredOffline();
  const inbox = data.workers.flatMap((w) =>
    [...w.work, ...w.payments].filter((i) => !answered.has(i.id) && i.status === "pending" && i.loggedBy === "worker").map((i) => ({ worker: w, i })),
  );
  const dateProps = { type: "date", name: "date", required: true, defaultValue: todayIST(), min: addDays(todayIST(), -BACKDATE_LIMIT_DAYS), max: todayIST() };

  // One tap for the whole crew. Report per worker, so one duplicate does not hide the rest.
  const markCrew = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const siteId = String(f.get("siteId"));
    const chosen = data.workers.filter((w) => f.getAll("worker").includes(w.id) && w.siteIds.includes(siteId));
    run(async () => {
      if (!chosen.length) throw new Error(t.pickOne);
      const failed: string[] = [];
      let queued = 0;
      for (const w of chosen) {
        try {
          const result = await send({ kind: "work", workerId: w.id, contractorId: data.user.id, siteId, date: String(f.get("date")), wagePaise: Math.round(Number(f.get("wage")) * 100), dayFraction: f.get("fraction") === "0.5" ? 0.5 : 1 });
          if (result === "queued") queued++;
        } catch (err) {
          failed.push(`${w.name}: ${(err as Error).message}`);
        }
      }
      if (failed.length) throw new Error(failed.join(". "));
      if (queued) return `${queued} × ${t.queued}`;
      return `${chosen.length} ${t.marked}`;
    });
  };

  return (
    <>
      <section className="card">
        <h2>{t.yourSites}</h2>
        {data.sites.map((s) => <p key={s.id}>{s.name} · {t.joinCode} <code>{s.code}</code></p>)}
        <form className="row" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; run(async () => { await api("/sites", { name: new FormData(form).get("name") }); form.reset(); }); }}>
          <input name="name" placeholder={t.newSite} required minLength={2} />
          <button>{t.addSite}</button>
        </form>
      </section>

      <section className="card">
        <h2>{t.confirmThese}</h2>
        {!inbox.length && <p className="muted">{t.nothing}</p>}
        {inbox.map(({ worker, i }) => (
          <div className="item" key={i.id}>
            <p><b>{worker.name}</b> · {i.date}<br />{"wagePaise" in i ? `${i.siteName} · ${i.dayFraction === 1 ? t.full : t.half} · ${rupees(i.wagePaise)}` : `${t.payment} ${rupees(i.amountPaise)}`}</p>
            <div className="row">
              <button onClick={() => run(async () => void (await answer(worker.id, i, worker.intents[i.id], "confirm")))}>✓ {t.yes}</button>
              <button className="danger" onClick={() => confirm(t.sureWrong) && run(async () => void (await answer(worker.id, i, worker.intents[i.id], "dispute")))}>✗ {t.no}</button>
            </div>
          </div>
        ))}
      </section>

      {data.sites.length > 0 && data.workers.length > 0 && (
        <section className="card">
          <h2>{t.markDay}</h2>
          <form onSubmit={markCrew}>
            <label>{t.site}<select name="siteId">{data.sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            <label>{t.date}<input key={todayIST()} {...dateProps} /></label>
            <label>{t.wage}<input name="wage" type="number" min="1" inputMode="numeric" required /></label>
            <label>{t.work}<select name="fraction"><option value="1">{t.full}</option><option value="0.5">{t.half}</option></select></label>
            <fieldset>
              <legend>{t.present}</legend>
              {data.workers.map((w) => <label className="check" key={w.id}><input type="checkbox" name="worker" value={w.id} />{w.name}</label>)}
            </fieldset>
            <button>{t.markDay}</button>
          </form>
        </section>
      )}

      <section className="card">
        <h2>{t.workers}</h2>
        {!data.workers.length && <p className="muted">{t.shareCode}</p>}
        {data.workers.map((w) => (
          <details className="item" key={w.id}>
            <summary>{w.name}: {w.duePaise < 0 ? t.advance : t.dueShort} {rupees(Math.abs(w.duePaise))}</summary>
            <form className="row" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const amount = Number(f.get("amount")); run(async () => void (await send({ kind: "payment", workerId: w.id, contractorId: data.user.id, date: todayIST(), amountPaise: Math.round(amount * 100), method: f.get("method") as "cash" | "upi" | "bank" })), t.saved); }}>
              <input name="amount" type="number" min="1" placeholder={t.cashToday} required />
              <select name="method" aria-label={t.payment}><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank</option></select>
              <button>{t.recordPay}</button>
            </form>
          </details>
        ))}
      </section>
    </>
  );
}
