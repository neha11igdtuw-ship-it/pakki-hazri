import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, ApiError, flush, getToken, queuedCount, registerDevice, setToken, userId } from "./api.ts";
import { getDevice, shortKey } from "./device.ts";
import { explain, savedLang, strings, type Lang } from "./i18n.ts";
import { Worker, type WorkerData } from "./Worker.tsx";
import { Contractor, type ContractorData } from "./Contractor.tsx";
import { Login, Secure, Statement, Verify } from "./Pages.tsx";
import { todayIST } from "../../shared/ledger.ts";
import "./styles.css";

const CACHE = "hazri.me";

function Home() {
  const [data, setData] = useState<WorkerData | ContractorData | null>(null);
  const [signedIn, setSignedIn] = useState(!!getToken());
  const [lang, setLang] = useState<Lang>(savedLang());
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [offline, setOffline] = useState(false);
  const [keyId, setKeyId] = useState("");
  const [, setToday] = useState(todayIST());
  const version = useRef("");
  const busy = useRef(false);
  const t = strings[lang];

  const signOut = () => { setToken(null); localStorage.removeItem(CACHE); setData(null); setSignedIn(false); version.current = ""; };

  const load = useCallback(async () => {
    const token = getToken();
    if (!token || document.hidden) return;
    setToday(todayIST()); // redraw at midnight, so date fields move to the new day even without signal
    try {
      await registerDevice().finally(async () => setKeyId((await getDevice(userId())).keyId));
    } catch (err) {
      // No signal or an old session is handled below; a phone that cannot sign must be told.
      if (!(err instanceof ApiError) && !(err instanceof TypeError)) setNote({ text: (err as Error).message, bad: true });
    }
    const refused = await flush();
    if (refused.length) setNote({ text: refused.map((m) => explain(m)).join(" "), bad: true });
    try {
      const fresh = await api(`/me?v=${encodeURIComponent(version.current)}`);
      if (getToken() !== token) return; // someone logged out or switched account meanwhile
      setOffline(false);
      if (fresh.unchanged) return;
      version.current = fresh.version;
      localStorage.setItem(CACHE, JSON.stringify(fresh));
      setData(fresh);
    } catch (err) {
      if (getToken() !== token) return;
      if (err instanceof ApiError && err.status === 401) return signOut();
      const cached = localStorage.getItem(CACHE);
      if (cached) setData(JSON.parse(cached));
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    load();
    // Poll so the other side's confirmation appears without a reload.
    const timer = setInterval(load, 5000);
    addEventListener("online", load);
    document.addEventListener("visibilitychange", load);
    return () => { clearInterval(timer); removeEventListener("online", load); document.removeEventListener("visibilitychange", load); };
  }, [load, signedIn]);

  const run = async (action: () => Promise<unknown>, done?: string) => {
    if (busy.current) return; // ignore a second tap while the first is being signed
    busy.current = true;
    try {
      const result = await action();
      const text = typeof result === "string" ? result : done;
      setNote(text ? { text } : null);
    } catch (err) {
      setNote({ text: explain((err as Error).message, lang), bad: true });
    }
    await load().finally(() => (busy.current = false));
  };

  if (!signedIn) return <Login onDone={() => { setNote(null); setSignedIn(true); }} />;
  if (!data) return <main><p>{offline ? "No connection" : "Loading…"}</p></main>;
  return (
    <>
      <header>
        <b>{data.user.name}</b>
        <span>
          <button className="ghost" onClick={() => { const next = lang === "hi" ? "en" : "hi"; setLang(next); localStorage.setItem("hazri.lang", next); }}>{lang === "hi" ? "English" : "हिन्दी"}</button>
          <button className="ghost" onClick={signOut}>{t.logout}</button>
        </span>
      </header>
      <main>
        {offline && <p className="alert">{t.offline}</p>}
        {queuedCount() > 0 && <p className="note">{queuedCount()} × {t.queued}</p>}
        {note && <p className={note.bad ? "alert" : "note"} role="status" onClick={() => setNote(null)}>{note.text}</p>}
        {data.user.role === "worker" ? <Worker data={data as WorkerData} lang={lang} run={run} /> : <Contractor data={data as ContractorData} lang={lang} run={run} />}
        <Secure lang={lang} keyId={keyId} run={run} />
        {keyId && <p className="muted center">🔑 {t.phoneKey}: <code>{shortKey(keyId)}</code></p>}
      </main>
    </>
  );
}

const verify = location.pathname.match(/^\/verify\/([\w-]+)$/);
createRoot(document.getElementById("root")!).render(verify ? <Verify id={verify[1]} /> : location.pathname === "/statement" ? <Statement /> : <Home />);

if (import.meta.env.PROD) navigator.serviceWorker?.register("/sw.js");
