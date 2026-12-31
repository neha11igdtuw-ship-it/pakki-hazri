import { useState } from "react";
import { answer, answeredOffline, api, send } from "./api.ts";
import { rupees, speak, strings, type Lang } from "./i18n.ts";
import { addDays, BACKDATE_LIMIT_DAYS, REQUIRED_DAYS, todayIST, type Payment, type Summary, type Work } from "../../shared/ledger.ts";

export type WorkerData = {
  user: { id: string; name: string; role: "worker" };
  intents: Record<string, string>;
  sites: { id: string; name: string; contractorId: string; contractorName: string }[];
  summary: Summary; work: Work[]; payments: Payment[]; intact: boolean;
};
type Run = (action: () => Promise<unknown>, done?: string) => Promise<void>;

const newest = <T extends { date: string }>(items: T[]) => [...items].sort((a, b) => b.date.localeCompare(a.date));

export function Worker({ data, lang, run }: { data: WorkerData; lang: Lang; run: Run }) {
  const t = strings[lang];
  const { summary: s, sites } = data;
  const [cert, setCert] = useState<{ url: string; qr: string } | null>(null);
  const items = newest([...data.work.map((w) => ({ ...w, kind: "work" as const })), ...data.payments.map((p) => ({ ...p, kind: "payment" as const }))]);
  const answered = answeredOffline();
  const toConfirm = items.filter((i) => !answered.has(i.id) && i.status === "pending" && i.loggedBy === "contractor");
  const describe = (i: (typeof items)[number]) =>
    i.kind === "work" ? `${t.work} · ${i.siteName} · ${i.dayFraction === 1 ? t.full : t.half} · ${rupees(i.wagePaise)}` : `${t.payment} · ${i.contractorName} · ${rupees(i.amountPaise)}`;
  const submit = (entry: (f: FormData) => Parameters<typeof send>[0]) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    run(async () => {
      const result = await send(entry(new FormData(form)));
      return result === "queued" ? t.queued : t.saved;
    });
  };
  const dateProps = { type: "date", name: "date", required: true, defaultValue: todayIST(), min: addDays(todayIST(), -BACKDATE_LIMIT_DAYS), max: todayIST() };

  return (
    <>
      {!data.intact && <p className="alert">{t.broken}</p>}
      <section className="card hero">
        <div className="meter" style={{ "--p": Math.min(100, (s.daysWorked / REQUIRED_DAYS) * 100) } as React.CSSProperties}>
          <div><strong>{s.daysWorked}</strong><span>/ {REQUIRED_DAYS}</span></div>
        </div>
        <p>{t.days}</p>
        <p className={s.eligible ? "good" : "warn"}>{s.eligible ? "✓ " + t.eligible : `${s.daysRemaining} ${t.toGo}`}</p>
      </section>

      <section className="card">
        <h2>{s.duePaise < 0 ? t.advance : t.due}</h2>
        <p className="money">{rupees(Math.abs(s.duePaise))}</p>
        <p className="muted">{t.earned} {rupees(s.earnedPaise)} · {t.paid} {rupees(s.paidPaise)}</p>
        <div className="row">
          <button className="ghost" onClick={() => speak(lang, s.daysWorked, s.duePaise)}>🔊 {t.listen}</button>
          <a className="button ghost" href="/statement">{t.statement}</a>
        </div>
      </section>

      <section className="card">
        <h2>{t.confirmThese}</h2>
        {!toConfirm.length && <p className="muted">{t.nothing}</p>}
        {toConfirm.map((i) => (
          <div className="item" key={i.id}>
            <p><b>{i.date}</b><br />{describe(i)}</p>
            <div className="row">
              <button onClick={() => run(async () => void (await answer(data.user.id, i, data.intents[i.id], "confirm")))}>✓ {t.yes}</button>
              <button className="danger" onClick={() => confirm(t.sureWrong) && run(async () => void (await answer(data.user.id, i, data.intents[i.id], "dispute")))}>✗ {t.no}</button>
            </div>
          </div>
        ))}
      </section>

      {sites.length > 0 && (
        <>
          <details className="card">
            <summary>＋ {t.logDay}</summary>
            <form onSubmit={submit((f) => { const site = sites.find((x) => x.id === f.get("siteId"))!; return { kind: "work", workerId: data.user.id, contractorId: site.contractorId, siteId: site.id, date: String(f.get("date")), wagePaise: Math.round(Number(f.get("wage")) * 100), dayFraction: f.get("fraction") === "0.5" ? 0.5 : 1 }; })}>
              <label>{t.site}<select name="siteId">{sites.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.contractorName})</option>)}</select></label>
              <label>{t.date}<input key={todayIST()} {...dateProps} /></label>
              <label>{t.wage}<input name="wage" type="number" min="1" inputMode="numeric" required /></label>
              <label>{t.work}<select name="fraction"><option value="1">{t.full}</option><option value="0.5">{t.half}</option></select></label>
              <button>{t.save}</button>
            </form>
          </details>
          <details className="card">
            <summary>＋ {t.logPay}</summary>
            <form onSubmit={submit((f) => ({ kind: "payment", workerId: data.user.id, contractorId: String(f.get("contractorId")), date: String(f.get("date")), amountPaise: Math.round(Number(f.get("amount")) * 100), method: f.get("method") as "cash" | "upi" | "bank" }))}>
              <label>{t.site}<select name="contractorId">{[...new Map(sites.map((x) => [x.contractorId, x.contractorName]))].map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
              <label>{t.date}<input key={todayIST()} {...dateProps} /></label>
              <label>{t.amount}<input name="amount" type="number" min="1" inputMode="numeric" required /></label>
              <label>{t.payment}<select name="method"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank</option></select></label>
              <button>{t.save}</button>
            </form>
          </details>
        </>
      )}

      <details className="card" open={!sites.length}>
        <summary>＋ {t.join}</summary>
        <form onSubmit={(e) => { e.preventDefault(); const code = new FormData(e.currentTarget).get("code"); run(() => api("/sites/join", { code })); }}>
          <label>{t.code}<input name="code" required autoCapitalize="characters" /></label>
          <button>{t.save}</button>
        </form>
      </details>

      <section className="card">
        <button className="wide" onClick={() => run(async () => setCert(await api("/certificates", {})))}>{t.cert}</button>
        <p className="muted">{t.certHelp}</p>
        <button className="link" onClick={() => run(async () => {
          const url = URL.createObjectURL(new Blob([JSON.stringify(await api("/export"))], { type: "application/json" }));
          Object.assign(document.createElement("a"), { href: url, download: "pakki-hazri-ledger.json" }).click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        })}>{t.export}</button>
        {cert && (
          <div className="center">
            <img src={cert.qr} alt="Certificate QR code" width={200} height={200} />
            <p><a href={cert.url}>{cert.url}</a></p>
          </div>
        )}
      </section>

      <details className="card">
        <summary>{t.history} ({items.length})</summary>
        {items.map((i) => (
          <div className="item" key={i.id}>
            <p><b>{i.date}</b> <span className={"tag " + i.status}>{t[i.status]}</span><br />{describe(i)}</p>
          </div>
        ))}
      </details>
    </>
  );
}
