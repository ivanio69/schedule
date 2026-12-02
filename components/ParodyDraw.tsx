"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import styles from "./ParodyDraw.module.css";

type State = { state: "waiting" | "excluded" | "ready" | "drawn"; name?: string };
export default function ParodyDraw() {
  const reduced = useReducedMotion();
  const [data, setData] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState<"closed" | "opening" | "open">("closed");
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);
  const locked = useRef(false);
  function refresh() { setData(null); setError(""); setPhase("closed"); locked.current = false; setBusy(false); setRevision(n => n + 1); }
  useEffect(() => {
    const controller = new AbortController();
    const current = ++generation.current;
    const hide = () => { if (document.visibilityState === "hidden") setPhase("closed"); };
    const auth = () => { generation.current++; refresh(); };
    void fetch("/api/parody", { cache: "no-store", signal: controller.signal }).then(async r => {
      const body = await r.json(); if (!r.ok) throw new Error(body.error); return body as State;
    }).then(body => { if (current === generation.current) setData(body); }).catch(e => { if (!controller.signal.aborted && current === generation.current) setError(e instanceof Error ? e.message : "Не удалось загрузить жеребьёвку"); });
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("schedule-auth-change", auth);
    return () => { controller.abort(); generation.current = current + 1; document.removeEventListener("visibilitychange", hide); window.removeEventListener("schedule-auth-change", auth); };
  }, [revision]);

  async function draw() {
    if (locked.current || !data || !["ready", "drawn"].includes(data.state)) return;
    locked.current = true; setBusy(true); setError("");
    const current = generation.current;
    try {
      let next = data;
      if (data.state !== "drawn") {
        const r = await fetch("/api/parody", { method: "POST", cache: "no-store" });
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? "Жеребьёвка пока недоступна");
        next = body;
      }
      if (current !== generation.current) return;
      setData(next); setPhase(document.visibilityState === "hidden" ? "closed" : reduced ? "open" : "opening");
    } catch (e) { if (current === generation.current) setError(e instanceof Error ? e.message : "Не удалось открыть листок. Попробуйте снова."); }
    finally { if (current === generation.current) { setBusy(false); locked.current = false; } }
  }
  const available = data?.state === "ready" || data?.state === "drawn";
  return <main className={styles.page}>
    <Link href="/" className={styles.back}>← На главную</Link>
    <motion.div className={styles.intro} initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <span className={styles.eyebrow}>Актёрское мастерство</span>
      <h1>Чья роль тебе<br/>достанется?</h1>
      <p>Один листок. Один человек.<br/>Твоя будущая пародия.</p>
    </motion.div>
    <div className={styles.scene} aria-hidden="true">
      <div className={styles.halo}/>
      <div className={styles.shadow}/>
      <div className={styles.spareOne}/><div className={styles.spareTwo}/>
      <motion.div className={styles.slip} initial={false}
        animate={phase === "opening" ? { y: [0, -104, -104], rotate: [-7, 5, 0], scale: [1, 1, 1.15] } : phase === "open" ? { y: -104, rotate: 0, scale: 1.15 } : { y: 0, rotate: -7, scale: 1 }}
        transition={{ duration: reduced ? 0 : phase === "opening" ? 1.15 : .3, times: [0, .65, 1], ease: "easeInOut" }}
        onAnimationComplete={() => { if (phase === "opening") setPhase("open"); }}>
        <span className={styles.paperMark}>214Р</span><span className={styles.paperLine}/><span className={styles.paperLine}/>
      </motion.div>
      <div className={styles.envelope}><span>Секретная роль</span><i>Вытяни свой листок</i></div>
    </div>
    <div className={styles.result} aria-live="polite" aria-atomic="true">
      {phase === "open" && data?.name ? <motion.div className={styles.openPaper} initial={reduced ? false : { opacity: 0, y: 12, rotateX: -12 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: .45 }}>
        <span>Тебе достаётся</span><strong>{data.name}</strong><small>Поймай характер. Подмечай детали.</small>
      </motion.div> : <p className={styles.hint}>{!data && !error ? "Готовим листочки…" : data?.state === "waiting" ? "Жеребьёвка скоро начнётся" : data?.state === "excluded" ? "Тебя нет в составе этой жеребьёвки. Обратись к администратору." : data?.state === "drawn" ? "Твой листок сохранён. Открой, когда будешь готов." : "Имя появится только у тебя."}</p>}
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.actions}>
      {phase === "open" ? <button className={styles.secondary} onClick={() => setPhase("closed")}>Скрыть имя</button> : available ? <button className={styles.primary} onClick={() => void draw()} disabled={busy || phase === "opening"}>{busy ? "Достаём листок…" : phase === "opening" ? "Разворачиваем…" : data?.state === "drawn" ? "Открыть свой листок" : "Вытянуть листок"}<span aria-hidden="true">↗</span></button> : <button className={styles.secondary} onClick={refresh}>Обновить</button>}
    </div>
    <p className={styles.footnote}>Выбор один и навсегда. Повторно вытянуть нельзя.<br/>Другие участники не узнают, кого ты вытянул. Администратор может скачать результаты в Excel.</p>
  </main>;
}
