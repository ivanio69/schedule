"use client";
import dynamic from "next/dynamic";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
const TaskEditor = dynamic(() => import("./TaskEditor"));
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { sortTasks, taskDayChangedEvent, taskWhen, type ResolvedTask, type TaskDay } from "@/lib/tasks";
import styles from "./Tasks.module.css";

function TasksBlock({ date, newTaskOpen = false, onNewTaskClose, revealReady = true }: {
  date: string; newTaskOpen?: boolean; onNewTaskClose?: () => void; revealReady?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const [data, setData] = useState<(TaskDay & { date: string }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<{date:string;message:string} | null>(null);
  const error = failure?.date === date ? failure.message : "";
  const [editor, setEditor] = useState<ResolvedTask | "new" | null>(null);
  const [busyIds, setBusyIds] = useState<string[]>([]);
  const pending = useRef(new Set<string>());
  const requestId = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    controller.current?.abort();
    const abort = new AbortController(); controller.current = abort;
    const id = ++requestId.current;
    try {
      const response = await fetch(`/api/tasks?date=${encodeURIComponent(date)}`, { cache: "no-store", signal: abort.signal });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Не удалось загрузить задачи");
      if (id !== requestId.current || abort.signal.aborted) return;
      setData({ ...body, date }); setFailure(null);
    } catch (failure) { if (!abort.signal.aborted && id === requestId.current) setFailure({date,message:failure instanceof Error ? failure.message : "Не удалось загрузить задачи"}); }
    finally { if (!abort.signal.aborted && id === requestId.current) setLoading(false); }
  }, [date]);
  const latestRefresh = useRef(refresh);
  useEffect(() => {
    latestRefresh.current = refresh;
    const initial = window.setTimeout(() => void refresh(), 0);
    const onFocus = () => { if (!document.hidden && !pending.current.size) void refresh(); };
    const onDayChanged = (event: Event) => {
      if ((event as CustomEvent<string>).detail === date) void refresh();
    };
    window.addEventListener("focus", onFocus);
    window.addEventListener(taskDayChangedEvent, onDayChanged);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.clearTimeout(initial);
      controller.current?.abort();
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(taskDayChangedEvent, onDayChanged);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [date, refresh]);
  async function complete(task: ResolvedTask) {
    if (pending.current.has(task.id)) return;
    pending.current.add(task.id); setBusyIds([...pending.current]); setFailure(null);
    setData(current => current ? { ...current, tasks: current.tasks.map(item => item.id === task.id ? { ...item, completed: !task.completed } : item) } : current);
    try {
      const response = await fetch("/api/tasks", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: task.id, revision: task.revision, completed: !task.completed }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Не удалось изменить задачу");
      setData(current => current ? { ...current, tasks: current.tasks.map(item => item.id === task.id && item.revision === task.revision ? { ...item, completed: !task.completed, revision: task.revision + 1 } : item) } : current);
      if (pending.current.size === 1) await latestRefresh.current();
    } catch (failure) {
      setData(current => current ? { ...current, tasks: current.tasks.map(item => item.id === task.id && item.revision === task.revision ? { ...item, completed: task.completed } : item) } : current);
      setFailure({date,message:failure instanceof Error ? failure.message : "Не удалось изменить задачу"});
    }
    finally { pending.current.delete(task.id); setBusyIds([...pending.current]); }
  }
  const canReveal = revealReady;
  const reveal = {
    hidden: { opacity: 0, y: 7 },
    visible: (order = 0) => ({ opacity: 1, y: 0, transition: {
      duration: reducedMotion ? 0 : .28,
      delay: reducedMotion ? 0 : Math.min(order, 5) * .05,
      ease: [.22, 1, .36, 1] as const,
    } }),
  };
  const tasks = useMemo(() => sortTasks(data?.date === date ? data.tasks : []), [data, date]);
  const active = tasks.filter(task => !task.completed);
  const row = (task: ResolvedTask, index: number) => <motion.li layoutDependency={tasks} layout={reducedMotion ? false : "position"} key={task.id} className={task.completed ? styles.done : undefined} initial={reducedMotion ? false : "hidden"} custom={index + 2} variants={reveal} animate={canReveal ? "visible" : "hidden"} exit={{opacity:0,scale:reducedMotion?1:.98}} transition={{layout:{type:"spring",stiffness:380,damping:34}}} aria-busy={busyIds.includes(task.id)}>
    <label className={styles.checkTarget}>
      <input type="checkbox" checked={task.completed} disabled={busyIds.includes(task.id)} aria-label={`${task.completed ? "Вернуть в задачи" : "Выполнить"}: ${task.title}`} onChange={() => void complete(task)} />
      <motion.svg viewBox="0 0 24 24" aria-hidden="true" initial={false} animate={{opacity:task.completed?1:0,scale:task.completed?1:.7}} transition={{duration:reducedMotion?0:.2}}><motion.path d="m6 12 4 4 8-8" initial={false} animate={{pathLength:task.completed?1:0}} transition={{duration:reducedMotion?0:.28,ease:"easeOut"}}/></motion.svg>
    </label>
    <button type="button" className={styles.task} disabled={busyIds.includes(task.id)} onClick={() => setEditor(task)}>
      <strong>{task.title}</strong>
      <span className={styles.meta}>
        <span className={styles.deadline} data-timed={task.timing !== "anytime"}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/></svg>{taskWhen(task)}</span>
        {task.linkedEvent && <span className={styles.linked} data-kind={task.linkedEvent.kind}><i aria-hidden="true"/>{task.linkedEvent.title}{task.linkedEvent.cancelled ? " · отменено" : ` · ${task.linkedEvent.start}`}</span>}
        {task.linkMissing && <span className={styles.unavailable}>Событие недоступно</span>}
      </span>
      {task.notes && <p>{task.notes}</p>}
    </button><svg className={styles.chevron} viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
  </motion.li>;
  return <motion.section key={date} data-tasks-block className={styles.block} aria-label="Задачи" aria-hidden={!canReveal || undefined} inert={!canReveal}
    initial="hidden" animate={canReveal ? "visible" : "hidden"}
    variants={{ hidden: {opacity: 0}, visible: {opacity: 1, transition: {duration: reducedMotion ? 0 : .12, when: "beforeChildren"}} }}>

    <motion.header className={styles.heading} variants={reveal} animate={canReveal ? "visible" : "hidden"}><h2>Задачи {active.length > 0 && <span>{active.length}</span>}</h2><motion.button type="button" className="icon-button" whileTap={reducedMotion?undefined:{scale:.93}} onClick={() => setEditor("new")} aria-label="Добавить задачу" title="Добавить задачу"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></motion.button></motion.header>
    {error && <motion.p variants={reveal} custom={2} className={styles.error} role="alert">{error} <button type="button" onClick={() => void refresh()}>Повторить</button></motion.p>}
    {(loading || data?.date !== date) && !error ? <motion.p variants={reveal} custom={2} className={styles.empty} role="status">Загружаем задачи…</motion.p> : <>
      {tasks.length > 0 ? <motion.ul layoutDependency={tasks} layout={reducedMotion ? false : "size"} className={styles.list}><AnimatePresence>{tasks.map(row)}</AnimatePresence></motion.ul> : !error && <motion.p variants={reveal} custom={2} className={styles.empty}>На этот день задач пока нет</motion.p>}
    </>}
    {(newTaskOpen || editor) && <TaskEditor date={date} task={editor && editor !== "new" && !newTaskOpen ? editor : undefined} onClose={() => { setEditor(null); onNewTaskClose?.(); }} onSaved={() => void refresh()} />}
  </motion.section>;
}

export default memo(TasksBlock);
