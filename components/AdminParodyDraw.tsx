"use client";
import { useEffect, useState } from "react";
import AdminPageFrame from "./AdminPageFrame";
import styles from "./ParodyDraw.module.css";

type Setup = { started: boolean; total?: number; drawn?: number; people?: { id: string; name: string }[] };
export default function AdminParodyDraw() {
  const [data, setData] = useState<Setup | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/admin/parody", { cache: "no-store", signal: controller.signal }).then(async r => {
      const body = await r.json(); if (!r.ok) throw new Error(body.error); return body as Setup;
    }).then(body => { if (!controller.signal.aborted) { setError(""); setData(body); setSelected(body.people?.map(p => p.id) ?? []); } }).catch(e => { if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Не удалось загрузить жеребьёвку"); });
    return () => controller.abort();
  }, [revision]);
  async function start() {
    if (busy || !confirmed || selected.length < 2) return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/admin/parody", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ participantIds: selected }) });
      const body = await r.json(); if (!r.ok) throw new Error(body.error); setData(body);
    } catch (e) { setError(e instanceof Error ? e.message : "Не удалось запустить жеребьёвку"); }
    finally { setBusy(false); }
  }
  async function download() {
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/admin/parody?export=xlsx", { cache: "no-store" });
      if (!r.ok) { const body = await r.json(); throw new Error(body.error); }
      const url = URL.createObjectURL(await r.blob());
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = "parody-draw.xlsx"; document.body.append(anchor); anchor.click(); anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(e instanceof Error ? e.message : "Не удалось скачать таблицу"); }
    finally { setBusy(false); }
  }
  return <AdminPageFrame eyebrow="Актёрское мастерство" title="Жеребьёвка пародий" description="Каждый участник открывает только свой листок.">
    <div className={`${styles.admin} ${styles.panel}`}>
      {error && <p role="alert">{error}</p>}
      {!data ? <><p>Загружаем жеребьёвку…</p>{error && <button className={styles.secondary} onClick={() => setRevision(n => n + 1)}>Повторить</button>}</> : data.started ? <>
        <div className={styles.stats}>{data.drawn} / {data.total}<small>листочков вытянуто</small></div>
        <p>Жеребьёвка запущена. Состав и выбор закреплены. Пары не отображаются в приложении, включая админку.</p>
        <p>В Excel попадут результаты тех, кто уже вытянул листок. Для остальных будет отметка «Ещё не вытянул».</p>
        <button className={styles.primary} disabled={busy} onClick={() => void download()}>{busy ? "Готовим файл…" : "Скачать Excel"}</button>
        <button className={styles.secondary} disabled={busy} onClick={() => setRevision(n => n + 1)}>Обновить счётчик</button>
      </> : <>
        <p>Проверь участников перед запуском. Каждый получит другого человека, без повторов. После запуска изменить состав или начать заново нельзя.</p>
        <fieldset className={styles.roster} disabled={busy}><legend>Участники · {selected.length}</legend>{data.people?.map(p => <label key={p.id}><input type="checkbox" checked={selected.includes(p.id)} onChange={e => { setSelected(ids => e.target.checked ? [...ids, p.id] : ids.filter(id => id !== p.id)); setConfirmed(false); }}/><span>{p.name}</span></label>)}</fieldset>
        <label className={styles.confirmation}><input type="checkbox" disabled={busy} checked={confirmed} onChange={e => setConfirmed(e.target.checked)}/><span>Состав проверен. Понимаю, что после запуска его нельзя изменить.</span></label>
        <button className={styles.primary} disabled={busy || !confirmed || selected.length < 2} onClick={() => void start()}>{busy ? "Запускаем…" : "Запустить жеребьёвку"}</button>
      </>}
    </div>
  </AdminPageFrame>;
}
