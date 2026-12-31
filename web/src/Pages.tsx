import { useEffect, useState } from "react";
import { api, ApiError, setToken } from "./api.ts";
import { explain, rupees, savedLang, strings, type Lang } from "./i18n.ts";
import type { WorkerData } from "./Worker.tsx";

export function Login({ onDone }: { onDone: () => void }) {
  const [isNew, setNew] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      setToken((await api(isNew ? "/register" : "/login", body)).token);
      onDone();
    } catch (err) {
      setError(explain((err as Error).message));
    }
  };
  return (
    <main>
      <section className="card">
        <h1>पक्की हाज़री · Pakki Hazri</h1>
        <p className="muted">Your days. Your wages. Proof that stays with you.</p>
        <form onSubmit={submit}>
          {isNew && <label>Name / नाम<input name="name" required minLength={2} /></label>}
          {isNew && <label>I am a<select name="role"><option value="worker">Worker / मज़दूर</option><option value="contractor">Contractor / ठेकेदार</option></select></label>}
          <label>Mobile number<input name="phone" inputMode="numeric" pattern="\d{10}" required /></label>
          <label>4 digit PIN<input name="pin" type="password" inputMode="numeric" pattern="\d{4}" required /></label>
          {error && <p className="alert">{error}</p>}
          <button>{isNew ? "Create account" : "Log in"}</button>
        </form>
        <button className="link" onClick={() => setNew(!isNew)}>{isNew ? "I already have an account" : "New here? Create an account"}</button>
      </section>
    </main>
  );
}

/** Lost phone: change the PIN and block every other phone. */
export function Secure({ lang, keyId, run }: { lang: Lang; keyId: string; run: (action: () => Promise<unknown>, done?: string) => Promise<void> }) {
  const t = strings[lang];
  return (
    <details className="card">
      <summary>🔒 {t.lost}</summary>
      <p className="muted">{t.lostHelp}</p>
      <form onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        run(async () => {
          setToken((await api("/secure", { pin: f.get("pin"), newPin: f.get("newPin"), keepKeyId: keyId })).token);
          form.reset();
        }, t.secured);
      }}>
        <label>{t.oldPin}<input name="pin" type="password" inputMode="numeric" pattern="\d{4}" required /></label>
        <label>{t.newPin}<input name="newPin" type="password" inputMode="numeric" pattern="\d{4}" required /></label>
        <button>{t.secure}</button>
      </form>
    </details>
  );
}

export function Verify({ id }: { id: string }) {
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  useEffect(() => { api(`/verify/${encodeURIComponent(id)}`).then(setResult, (e) => setError(e.message)); }, [id]);
  const c = result?.certificate;
  return (
    <main>
      <section className="card center">
        <h1>Pakki Hazri · certificate check</h1>
        {error && <p className="alert">{error}</p>}
        {!error && !result && <p>Checking every record…</p>}
        {result && !result.valid && <><p className="stamp bad">✗ NOT VALID</p><p>{result.problem}</p></>}
        {c && (
          <>
            <p className="stamp ok">✓ RECORDS UNCHANGED</p>
            <h2>{c.workerName}</h2>
            <p className="money">{c.daysWorked} days</p>
            <p>confirmed by both sides between {c.from} and {c.to}</p>
            <p>Contractors: {c.contractors.join(", ")}</p>
            <p className={c.eligible ? "good" : "warn"}>{c.eligible ? "Meets the 90 day mark" : "Below the 90 day mark"}</p>
            <p className="muted">Issued {c.issuedAt.slice(0, 10)} · fingerprint {c.headHash.slice(0, 16)}<br />Supporting evidence only. Not a government certificate.</p>
          </>
        )}
      </section>
    </main>
  );
}

export function Statement() {
  const t = strings[savedLang()];
  const [d, setD] = useState<WorkerData | null>(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    api<WorkerData>("/me").then(setD, (e) => {
      const saved = localStorage.getItem("hazri.me"); // the copy the home screen keeps
      if (!(e instanceof ApiError) && saved) { setD(JSON.parse(saved)); setOffline(true); } else setError(explain(e.message));
    });
  }, []);
  if (!d) return <main><p className={error ? "alert" : ""}>{error || "…"}</p></main>;
  if (!d.summary) return <main><p className="alert">Workers only</p></main>;
  const rows = [
    ...d.work.map((w) => ({ date: w.date, what: `${t.workAt} · ${w.siteName} (${w.dayFraction === 1 ? t.full : t.half})`, who: w.contractorName, amount: rupees(w.wagePaise * w.dayFraction), status: t[w.status] })),
    ...d.payments.map((p) => ({ date: p.date, what: `${t.receivedBy} (${p.method})`, who: p.contractorName, amount: "- " + rupees(p.amountPaise), status: t[p.status] })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <main className="wide-page">
      <section className="card">
        <h1>{t.statementFor}: {d.user.name}</h1>
        {offline && <p className="alert">{t.offline}</p>}
        {!d.intact && <p className="alert">{t.broken}</p>}
        <p>{t.earned} {rupees(d.summary.earnedPaise)} · {t.paid} {rupees(d.summary.paidPaise)} · <b>{d.summary.duePaise < 0 ? t.advance : t.due} {rupees(Math.abs(d.summary.duePaise))}</b></p>
        <p className="muted">{t.totalsNote}</p>
        <div className="scroll"><table>
          <thead><tr><th>{t.date}</th><th>{t.work}</th><th>{t.contractor}</th><th>₹</th><th>{t.status}</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><td>{r.date}</td><td>{r.what}</td><td>{r.who}</td><td>{r.amount}</td><td>{r.status}</td></tr>)}</tbody>
        </table></div>
        <div className="row noprint"><button onClick={() => print()}>{t.print}</button><a className="button ghost" href="/">{t.back}</a></div>
      </section>
    </main>
  );
}
