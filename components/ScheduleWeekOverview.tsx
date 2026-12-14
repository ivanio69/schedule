"use client";

import { useEffect, useState } from "react";
import type { Assessment } from "@/lib/assessments";
import type { IndividualSlot } from "@/lib/individual-slots";
import type { PersonalEvent } from "@/lib/personal-events";
import { DAY_NAMES, getLessonsForWeek, getScheduleDate, type GroupPreference, type Lesson, type Rehearsal, type ScheduleData } from "@/lib/schedule";
import type { ScheduleIndividualLesson } from "./IndividualLessonCard";

type EntryKind = "lesson" | "rehearsal" | "individual" | "assessment" | "personal";
export type WeekEvent =
  | { type: "lesson"; item: Lesson }
  | { type: "rehearsal"; item: Rehearsal }
  | { type: "individual"; item: ScheduleIndividualLesson }
  | { type: "assessment"; item: Assessment }
  | { type: "personal"; item: PersonalEvent }
  | { type: "slot"; item: IndividualSlot };
type Entry = { id: string; date: string; start: string; end: string; title: string; kind: EntryKind; action: WeekEvent; status?: string };
type Result = { key: string; entries: Entry[] } | { key: string; error: true };
const dateLabel = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" });

async function loadWeek(from: string, to: string, personId: string, signal: AbortSignal): Promise<Entry[]> {
  const query = new URLSearchParams({ date: from, through: to, personId });
  const [agenda, bookings] = await Promise.all([
    fetch(`/api/schedule?${query}`, { signal, cache: "no-store" }),
    personId ? fetch(`/api/individual-slots?from=${from}&to=${to}`, { signal, cache: "no-store" }) : null,
  ]);
  if (!agenda.ok || (bookings && !bookings.ok)) throw new Error("Не удалось загрузить неделю");
  const [{ rehearsals, individualLessons }, { slots }]: [
    { rehearsals: Rehearsal[]; individualLessons: ScheduleIndividualLesson[] },
    { slots: IndividualSlot[] },
  ] = await Promise.all([agenda.json(), bookings ? bookings.json() : { slots: [] }]);
  return [
    ...rehearsals.map(item => ({ id: item.id, date: item.date, start: item.timeStart, end: item.timeEnd, title: item.subject, kind: "rehearsal" as const, action: { type: "rehearsal", item } as const })),
    ...individualLessons.map(item => ({ id: item.id, date: item.date, start: item.timeStart, end: item.timeEnd, title: item.subject, kind: "individual" as const, action: { type: "individual", item } as const })),
    ...slots.filter(item => item.studentId === personId || item.studentIds?.includes(personId)).map(item => ({ id: `slot-${item.id}`, date: item.date, start: item.timeStart, end: item.timeEnd, title: item.subject, kind: "individual" as const, action: { type: "slot", item } as const })),
  ];
}

export default function ScheduleWeekOverview({ schedule, week, preferences, chinaMode, personId, assessments, personalEvents, filter, today, onOpenDay, onOpenEvent, revision }: {
  schedule: ScheduleData;
  week: number;
  preferences: Record<string, GroupPreference>;
  chinaMode: boolean;
  personId: string;
  assessments: Assessment[];
  personalEvents: PersonalEvent[];
  filter: "all" | EntryKind;
  today: string;
  onOpenDay: (day: number) => void;
  onOpenEvent: (event: WeekEvent, date: string) => void;
  revision: number;
}) {
  const from = getScheduleDate(schedule, week, 0);
  const to = getScheduleDate(schedule, week, DAY_NAMES.length - 1);
  const [retry, setRetry] = useState(0);
  const key = `${from}:${personId}:${retry}:${revision}`;
  const [result, setResult] = useState<Result>();
  const current = result?.key === key ? result : undefined;

  useEffect(() => {
    const request = new AbortController();
    void loadWeek(from, to, personId, request.signal).then(
      entries => { if (!request.signal.aborted) setResult({ key, entries }); },
      () => { if (!request.signal.aborted) setResult({ key, error: true }); },
    );
    return () => request.abort();
  }, [from, to, personId, key]);

  const pending = !current;
  const failed = current && "error" in current;
  const extras: Entry[] = [
    ...(current && "entries" in current ? current.entries : []),
    ...assessments.map(item => ({ id: item.id, date: item.date, start: item.timeStart, end: item.timeEnd, title: item.subject, kind: "assessment" as const, action: { type: "assessment", item } as const })),
    ...personalEvents.map(item => ({ id: item.id, date: item.date, start: item.timeStart, end: item.timeEnd, title: item.title, kind: "personal" as const, action: { type: "personal", item } as const })),
  ];
  return <section className="schedule-week" aria-label="Обзор недели" aria-busy={pending}>
    {pending && <p className="schedule-week-status" role="status">Загружаем репетиции и индивидуальные…</p>}
    {failed && <div className="schedule-week-status" role="alert">Не удалось загрузить репетиции и индивидуальные. <button type="button" className="admin-secondary" onClick={() => setRetry(value => value + 1)}>Повторить</button></div>}
    <div className="schedule-week-grid">
      {DAY_NAMES.map((_, index) => {
        const date = getScheduleDate(schedule, week, index);
        const lessons: Entry[] = getLessonsForWeek(schedule, index, week, preferences, chinaMode).map(item => ({
          id: item.occurrence?.key ?? item.id ?? item.class,
          date, start: item.timeStart, end: item.timeEnd, title: item.class, kind: "lesson", action: { type: "lesson", item },
          status: item.occurrence?.status === "cancelled" ? "Отменена" : item.occurrence?.status === "moved" ? "Перенесена" : undefined,
        }));
        const entries = [...lessons, ...extras.filter(item => item.date === date)]
          .filter(item => filter === "all" || item.kind === filter)
          .sort((a, b) => a.start.localeCompare(b.start));
        return <article key={date} className="schedule-week-day">
          <h3><button type="button" aria-current={date === today ? "date" : undefined} onClick={() => onOpenDay(index)}>
            <span>{dateLabel.format(new Date(date + "T12:00:00"))}</span><span aria-hidden="true">›</span>
          </button></h3>
          {entries.length ? <ul>{entries.map(item => <li key={`${item.kind}-${item.id}-${item.start}`} data-kind={item.kind} data-cancelled={item.status === "Отменена" || undefined}>
            <button type="button" className="schedule-week-event" onClick={() => onOpenEvent(item.action, item.date)}>
              <span className="schedule-week-time"><time>{item.start}</time><time>{item.end}</time></span>
              <span className="schedule-week-title">{item.title}{item.status && <small>{item.status}</small>}</span>
              <span className="schedule-week-arrow" aria-hidden="true">›</span>
            </button>
          </li>)}</ul> : <p>{pending || failed ? "Пока нет загруженных событий" : "Нет событий"}</p>}
        </article>;
      })}
    </div>
  </section>;
}
