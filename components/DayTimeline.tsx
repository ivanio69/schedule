"use client";

import { motion, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { formatDuration, getDayOccupancy, timeMinutes } from "@/lib/dashboard-timeline";
import styles from "./DayTimeline.module.css";

export type DayTimelineEvent = {
  key: string;
  kind: "group" | "individual" | "slot" | "rehearsal" | "personal" | "exam" | "credit";
  start: string;
  end: string;
  title: string;
  subtitle: string;
  detail: string;
  note?: string;
  status?: "cancelled" | "moved";
  reason?: string;
  attendance?: "late" | "absence";
  href?: string;
};

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

function scrollToTimelineRow(row: HTMLElement, behavior: ScrollBehavior) {
  const header = document.querySelector<HTMLElement>("[data-dashboard-header]");
  const headerHeight = header?.getBoundingClientRect().height ?? 0;
  const headerTop = header ? Number.parseFloat(getComputedStyle(header).top) || 0 : 0;
  const inset = window.matchMedia("(min-width: 1024px)").matches ? 24 : headerHeight + headerTop + 68;
  window.scrollTo({ top: Math.max(0, window.scrollY + row.getBoundingClientRect().top - inset), behavior });
}

export default function DayTimeline({ events, date, week, currentMinute, notes, onOpen, openingScroll = "focus" }: {
  events: DayTimelineEvent[];
  date: string;
  week: number;
  currentMinute: number;
  notes: Record<string, string>;
  onOpen: (event: DayTimelineEvent) => void;
  openingScroll?: "pending" | "top" | "focus";
}) {
  const reducedMotion = useReducedMotion();
  const occupancy = getDayOccupancy(events);
  const active = events.filter(event => event.status !== "cancelled").sort((a,b)=>a.start.localeCompare(b.start));
  const openFromTop = Boolean(active[0] && currentMinute < timeMinutes(active[0].end));
  const current = active.find(event => timeMinutes(event.start) <= currentMinute && currentMinute < timeMinutes(event.end));
  const next = active.find(event => timeMinutes(event.start) > currentMinute);
  const lastEnd = occupancy.ranges.at(-1)?.end;
  const gaps = occupancy.gaps.map(gap => ({ ...gap, key: `gap-${gap.start}`, kind: "gap" as const }));
  const rows = [
    ...events.map(event => ({ key: event.key, kind: "event" as const, start: timeMinutes(event.start), event })),
    ...gaps,
  ].sort((a, b) => a.start - b.start || a.key.localeCompare(b.key));
  const between = !active.some(event => timeMinutes(event.start) <= currentMinute && timeMinutes(event.end) > currentMinute);
  const nowBefore = between ? rows.findIndex(row => row.start > currentMinute) : -1;
  const nowLabel = <span className={styles.now}><i aria-hidden="true"/>Сейчас · {clock(currentMinute)}</span>;
  const currentGap = gaps.find(gap => gap.start <= currentMinute && currentMinute < gap.end);
  const focusKey = current?.key ?? currentGap?.key ?? next?.key ?? active.at(-1)?.key;
  const jumpKey = current?.key ?? next?.key;
  const timeline = useRef<HTMLElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const positionedDate = useRef<string | null>(null);

  function jumpToEvent() {
    const row = list.current?.querySelector<HTMLElement>("[data-timeline-jump]");
    if (!row) return;
    row.querySelector<HTMLElement>("[data-timeline-open]")?.focus({ preventScroll: true });
    scrollToTimelineRow(row, reducedMotion ? "instant" : "smooth");
  }

  useLayoutEffect(() => {
    const section = timeline.current;
    const header = document.querySelector<HTMLElement>("[data-dashboard-header]");
    if (!section || !header) return;
    const wideLayout = window.matchMedia("(min-width: 1024px)");
    let frame = 0;
    let previousEdge = -1;
    let previousOpacity = -1;
    const measure = () => {
      frame = 0;
      if (wideLayout.matches) return;
      const rect = section.getBoundingClientRect();
      const headerBottom = header.getBoundingClientRect().bottom;
      const edge = Math.round(Math.max(0, Math.min(rect.height + 112, headerBottom + 52 - rect.top)));
      if (edge !== previousEdge) {
        previousEdge = edge;
        section.style.setProperty("--timeline-fade-edge", `${edge}px`);
      }
      // Fade out the whole timeline as its bottom reaches the pinned header,
      // so its last cards cannot appear underneath the header at seminars.
      const overlap = headerBottom + 52 - rect.bottom;
      const opacity = Math.max(0, Math.min(1, 1 - (overlap + 120) / 120));
      const roundedOpacity = Math.round(opacity * 1000) / 1000;
      if (roundedOpacity !== previousOpacity) {
        previousOpacity = roundedOpacity;
        section.style.setProperty("--timeline-exit-opacity", `${roundedOpacity}`);
      }
    };
    const schedule = () => { if (!wideLayout.matches && !frame) frame = requestAnimationFrame(measure); };
    const observer = new ResizeObserver(schedule);
    observer.observe(header);
    observer.observe(section);
    window.addEventListener("scroll", schedule, {passive:true});
    window.addEventListener("resize", schedule);
    measure();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  useLayoutEffect(() => {
    if (openingScroll === "pending") return;
    const positionKey = `${date}:${openingScroll}`;
    if ((!focusKey && openingScroll !== "top") || positionedDate.current === positionKey) return;
    // Let the browser/route finish restoring its scroll position first.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        if (openingScroll === "top" || openFromTop) {
          positionedDate.current = positionKey;
          window.scrollTo({top:0,behavior:"instant"});
          return;
        }
        const target = list.current?.querySelector<HTMLElement>("[data-timeline-focus]");
        if (!target) return;
        // Only once per opening: clock ticks and data refreshes must not pull
        // someone away from the history they are reading.
        positionedDate.current = positionKey;
        scrollToTimelineRow(target, "instant");
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [date, focusKey, openFromTop, openingScroll]);

  return <section ref={timeline} className={styles.timeline} aria-label="Единая временная шкала дня">
    <div className={styles.dayOverview} aria-label="Сводка дня">
      <div className={styles.dayOverviewMeta}>
        <span className={styles.overviewEyebrow}>Твой день</span>
        <div className={styles.overviewFacts}>
          <span><strong>{week}</strong> неделя</span>
          <span className={styles.overviewDot} aria-hidden="true"/>
          <span><strong>{active.length}</strong> {active.length % 10 === 1 && active.length % 100 !== 11 ? "событие" : active.length % 10 >= 2 && active.length % 10 <= 4 && (active.length % 100 < 12 || active.length % 100 > 14) ? "события" : "событий"}</span>
        </div>
        {jumpKey && <button type="button" className={styles.jump} onClick={jumpToEvent}>
          {current ? "К текущему событию" : "К следующему событию"}
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10m-4-4 4 4 4-4"/></svg>
        </button>}
      </div>
      <div className={styles.dayOverviewFinish}>
        <span>{lastEnd === undefined ? "Сегодня" : "Освободишься в"}</span>
        <strong>{lastEnd === undefined ? "Свободен" : clock(lastEnd)}</strong>
      </div>
    </div>
    {active.length > 0 && <ol ref={list} className={styles.rows}>
      {rows.map((row, index) => {
        if (row.kind === "gap") return <li data-timeline-focus={row.key === focusKey ? "" : undefined} className={`${styles.gap}${row.end - row.start < 30 ? ` ${styles.shortGap}` : ""}`} key={row.key}>
          <span className={styles.gapTime} aria-label={`${clock(row.start)} — ${clock(row.end)}`}><time>{clock(row.start)}</time><time>{clock(row.end)}</time></span>
          <span className={styles.gapContent}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8ZM17 9h2a3 3 0 0 1 0 6h-2M3 23h16M7 2v2m4-2v2m4-2v2"/></svg><span>Свободно <strong>{formatDuration(row.end - row.start)}</strong></span></span>
          {currentMinute >= row.start && currentMinute < row.end && nowLabel}
        </li>;
        const event = row.event;
        const start = timeMinutes(event.start), end = timeMinutes(event.end);
        const current = event.status !== "cancelled" && start <= currentMinute && currentMinute < end;
        const upcoming = event.key === next?.key;
        const progress = Math.max(0, Math.min(100, (currentMinute - start) / (end - start) * 100));
        const label = event.status === "cancelled" ? "Отменено" : event.status === "moved" ? "Перенесено" : event.attendance === "absence" ? "Меня не будет" : event.attendance === "late" ? "Опоздаю" : event.kind === "exam" ? "Экзамен" : event.kind === "credit" ? "Зачёт" : event.kind === "group" ? "" : event.kind === "rehearsal" ? "Репетиция" : event.kind === "personal" ? "Событие" : "Индивидуальное";
        const content = <><span className={styles.main}><span className={styles.titleRow}>{label && <span className={styles.kind}>{label}</span>}{current && <span className={styles.currentLabel}>Сейчас идёт</span>}{upcoming && <span className={styles.nextLabel}>Следующее · через {formatDuration(start - currentMinute)}</span>}</span><strong className={styles.title}>{event.title}</strong><span className={styles.metadata}>{[event.subtitle, event.detail].filter(Boolean).join(" · ")}</span>{event.status && <span className={styles.metadata}>{event.reason || (event.status === "cancelled" ? "Не учитывается в занятости" : "Занятие в новое время")}</span>}{(event.note || notes[event.key]) && <span className={styles.metadata}>● {event.note || notes[event.key]}</span>}</span><span className={styles.duration}>{formatDuration(end - start)}</span></>;
        return <li key={row.key} data-timeline-focus={row.key === focusKey ? "" : undefined} data-timeline-jump={row.key === jumpKey ? "" : undefined} className={`${styles.row} ${styles[event.kind]}`}>
          {index === nowBefore && !occupancy.gaps.some(gap => currentMinute >= gap.start && currentMinute < gap.end) && <div className={styles.beforeNow}>{nowLabel}</div>}
          <div className={styles.time} aria-label={`Время: ${event.start} — ${event.end}`}><time>{event.start}</time><time>{event.end}</time></div>
          <motion.div className={`${styles.card}${current ? ` ${styles.current}` : ""}${upcoming ? ` ${styles.next}` : ""}${event.status === "cancelled" ? ` ${styles.exception}` : ""}${event.status !== "cancelled" && end <= currentMinute ? ` ${styles.past}` : ""}`} initial={false} animate={{paddingBottom: current ? 20 : 16}} transition={{duration: reducedMotion ? 0 : .24}}>
            {event.href ? <Link href={event.href} className={styles.open} data-timeline-open>{content}</Link> : <button type="button" className={styles.open} data-timeline-open onClick={()=>onOpen(event)} aria-label={`Открыть ${event.title}`}>{content}</button>}
            {current && <div className={styles.progressBlock}>
              <div className={styles.progressLabels}><span>До конца · {formatDuration(end - currentMinute)}</span><span>{Math.floor(progress)}%</span></div>
              <div className={styles.progress} role="progressbar" aria-label={`Прогресс: ${event.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(progress)}><span style={{transform:`scaleX(${progress / 100})`}}/></div>
            </div>}
          </motion.div>
        </li>;
      })}
      {between && nowBefore < 0 && rows.length > 0 && <li className={styles.afterNow}>{nowLabel}</li>}
    </ol>}
  </section>;
}
