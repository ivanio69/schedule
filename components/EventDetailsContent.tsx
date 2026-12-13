"use client";

import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { lessonKey, type Lesson, type Rehearsal } from "@/lib/schedule";
import type { TaskEvent } from "@/lib/tasks";
import AddLinkedTask from "./AddLinkedTask";
import PersonAvatar from "./PersonAvatar";
import { fetchSharedRead } from "@/lib/shared-read";
import type { DirectoryPerson } from "@/lib/profile-identity";
import type { ScheduleIndividualLesson } from "@/components/IndividualLessonCard";
import EventTiming from "@/components/EventTiming";
import LessonAttendanceQuickActions from "@/components/LessonAttendanceQuickActions";
import PersonalEventNote from "@/components/PersonalEventNote";
import RehearsalTimeline from "@/components/RehearsalTimeline";
import { getRehearsalAudienceNames, isRehearsalParticipant } from "@/lib/rehearsals";

export type EventDetails =
  | { type: "lesson"; item: Lesson }
  | { type: "individual"; item: ScheduleIndividualLesson }
  | { type: "rehearsal"; item: Rehearsal };

type Props = {
  details: EventDetails;
  lessonDate: string;
  creatorId: string;
  personName: string;
  onEditRehearsal?: (rehearsal: Rehearsal) => void;
  onDeleteRehearsal?: (rehearsal: Rehearsal) => void;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" })
    .format(new Date(value + "T12:00:00"));
}

function noteKey(details: EventDetails) {
  if (details.type === "individual") return "individual:" + details.item.id;
  if (details.type === "rehearsal") return "rehearsal:" + details.item.id;
  const lesson = details.item;
  return lesson.occurrence?.date && lesson.occurrence?.key
    ? "occurrence:" + lesson.occurrence.date + ":" + lesson.occurrence.key
    : [lesson.class, lesson.timeStart, lesson.timeEnd, lesson.auditorium, lesson.group.join(",")].join("|");
}

function linkedTaskEvent(details: EventDetails, date: string, personId: string): TaskEvent | null {
  const { item } = details;
  const time = { start: item.timeStart, end: item.timeEnd };
  if (details.type === "lesson") {
    const lesson = details.item;
    if (lesson.occurrence?.status === "cancelled") return null;
    return {
      ...time, kind: "lesson", id: lesson.occurrence?.key ?? lessonKey(lesson),
      date: lesson.occurrence?.date ?? date, title: lesson.class,
    };
  }
  if (details.type === "individual" && details.item.personId !== personId) return null;
  return { ...time, kind: details.type, id: details.item.id, date, title: details.item.subject };
}

export default function EventDetailsContent({ details, lessonDate, creatorId, personName, onEditRehearsal, onDeleteRehearsal }: Props) {
  const [notice, setNotice] = useState("");
  const tabsId = useId();
  type RehearsalTab = "blocks" | "people" | "description";
  const [selectedTab, setSelectedTab] = useState<{ id: string; tab: RehearsalTab } | null>(null);
  const rehearsal = details.type === "rehearsal" ? details.item : null;
  const [directory, setDirectory] = useState<DirectoryPerson[]>([]);
  useEffect(() => {
    if (!rehearsal) return;
    let active = true;
    void fetchSharedRead("/api/people")
      .then(async response => response.ok ? (await response.json()).people ?? [] : [])
      .then(people => { if (active) setDirectory(people); })
      .catch(() => {});
    return () => { active = false; };
  }, [rehearsal]);
  const audience = rehearsal ? getRehearsalAudienceNames(rehearsal) : [];
  const participants = audience.map(name => ({
    name, profile: directory.find(person => person.name === name),
  }));
  const tab = rehearsal && selectedTab?.id === rehearsal.id ? selectedTab.tab : rehearsal?.blocks?.length ? "blocks" : "description";
  const selectTab = (next: RehearsalTab) => { if (rehearsal) setSelectedTab({ id: rehearsal.id, tab: next }); };
  const navigateTabs = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
    buttons[next]?.click();
  };
  const spectator = details.type === "rehearsal" && !isRehearsalParticipant(details.item, creatorId, personName);
  const date = details.type === "lesson" ? lessonDate : details.item.date;
  const taskEvent = creatorId ? linkedTaskEvent(details, date, creatorId) : null;
  const today = (() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`; })();
  const showRehearsalTimer = details.type !== "rehearsal" || date === today;

  const downloadCalendar = () => {
    const start = new Date(date + "T" + details.item.timeStart + ":00");
    const end = new Date(date + "T" + details.item.timeEnd + ":00");
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return;
    const utc = (value: Date) => value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
    const escapeIcs = (value: string) => value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
    const name = details.type === "lesson" ? details.item.class : details.item.subject;
    const location = details.type === "lesson" || details.type === "individual" ? details.item.auditorium : "";
    const data = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Schedule//Events//RU", "BEGIN:VEVENT",
      "UID:" + crypto.randomUUID() + "@schedule", "DTSTAMP:" + utc(new Date()), "DTSTART:" + utc(start),
      "DTEND:" + utc(end), "SUMMARY:" + escapeIcs(name), "LOCATION:" + escapeIcs(location),
      "END:VEVENT", "END:VCALENDAR",
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([data], { type: "text/calendar;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "schedule-event.ics";
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const copyLink = async () => {
    const url = new URL("/schedule", window.location.origin);
    url.searchParams.set("date", date);
    if (details.type === "rehearsal") url.searchParams.set("rehearsal", details.item.id);
    if (details.type === "individual") url.searchParams.set("individual", details.item.id);
    if (details.type === "lesson") url.searchParams.set("lesson", details.item.occurrence?.key ?? details.item.id ?? details.item.class);
    try {
      await navigator.clipboard.writeText(url.toString());
      setNotice("Ссылка скопирована");
    } catch {
      const input = document.createElement("textarea");
      input.value = url.toString();
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      const copied = document.execCommand("copy");
      input.remove();
      setNotice(copied ? "Ссылка скопирована" : "Не удалось скопировать ссылку");
    }
    window.setTimeout(() => setNotice(""), 1800);
  };

  const canEdit = rehearsal?.creatorId === creatorId && Boolean(creatorId);
  const editAction = rehearsal && canEdit && (rehearsal.blocks?.length
    ? <a className="details-modal__edit-button" aria-label="Редактировать репетицию" href={"/schedule/rehearsals/new?edit=" + encodeURIComponent(rehearsal.id)}>Редактировать</a>
    : onEditRehearsal
      ? <button type="button" className="details-modal__edit-button" aria-label="Редактировать репетицию" onClick={() => onEditRehearsal(rehearsal)}>Редактировать</button>
      : <a className="details-modal__edit-button" aria-label="Редактировать репетицию в расписании" href={"/schedule?date=" + encodeURIComponent(rehearsal.date) + "&rehearsal=" + encodeURIComponent(rehearsal.id) + "&edit=1"}>Редактировать</a>);

  return <>
    {details.type === "rehearsal" && !showRehearsalTimer ? <p className="event-timing__static-time" aria-label="Время репетиции">{details.item.timeStart}–{details.item.timeEnd}</p> : spectator ? <p className="event-timing__static-time" aria-label="Время репетиции">{details.item.timeStart}–{details.item.timeEnd}</p> : <EventTiming
      lesson={details.type === "lesson"}
      date={date}
      start={details.item.timeStart}
      end={details.item.timeEnd}
      blocks={details.type === "rehearsal" ? details.item.blocks : undefined}
      cancelled={details.type === "lesson" && details.item.occurrence?.status === "cancelled"}
    />}
    {rehearsal && <>
      <div className="event-participation">
        {participants.length > 0 && <button type="button" className="event-people-preview" aria-label={`Показать участников: ${participants.length}`} onClick={() => {
          selectTab("people");
          document.getElementById(`${tabsId}-people-tab`)?.focus();
        }}>
          {participants.slice(0, 4).map(({ name, profile }) => <PersonAvatar key={name} id={profile?.id} name={name} version={profile?.avatarVersion}/>)}
          {participants.length > 4 && <span className="person-avatar" aria-hidden="true">+{participants.length - 4}</span>}
        </button>}
        <span className={spectator ? "" : "is-participating"}>{spectator ? "Вы не участвуете" : "Вы участвуете"}</span>
      </div>
      <div className="event-detail-tabs" role="tablist" aria-label="Разделы репетиции" onKeyDown={navigateTabs}>
        {([["blocks", "Блоки"], ["people", "Участники"], ["description", "Описание"]] as const).map(([value, label]) => <button key={value} type="button" role="tab" id={`${tabsId}-${value}-tab`} aria-controls={`${tabsId}-${value}`} aria-selected={tab === value} tabIndex={tab === value ? 0 : -1} onClick={() => selectTab(value)}>{label}</button>)}
      </div>
      <section role="tabpanel" id={`${tabsId}-blocks`} aria-labelledby={`${tabsId}-blocks-tab`} tabIndex={0} hidden={tab !== "blocks"}>
        {rehearsal.blocks?.length ? <RehearsalTimeline rehearsal={rehearsal} personName={personName}/> : <p className="event-detail-empty">В этой репетиции пока нет отдельных блоков.</p>}
      </section>
      <section role="tabpanel" id={`${tabsId}-people`} aria-labelledby={`${tabsId}-people-tab`} tabIndex={0} hidden={tab !== "people"}>
        {participants.length ? <ul className="event-detail-people">{participants.map(({ name, profile }) => <li key={name}>
          <PersonAvatar id={profile?.id} name={name} version={profile?.avatarVersion}/>
          <span className="person-caption"><strong>{name}</strong>{profile?.username && <small>@{profile.username}</small>}</span>
          {name === rehearsal.creatorName && <small className="person-status">Автор</small>}
        </li>)}</ul> : <p className="event-detail-empty">Участники не указаны.</p>}
      </section>
    </>}
    <div role={rehearsal ? "tabpanel" : undefined} id={rehearsal ? `${tabsId}-description` : undefined} aria-labelledby={rehearsal ? `${tabsId}-description-tab` : undefined} tabIndex={rehearsal ? 0 : undefined} hidden={!!rehearsal && tab !== "description"}>
    <dl className="details-modal__list">
      <div><dt>Дата</dt><dd>{formatDate(date)}</dd></div>
      {details.type === "lesson" ? <>
        <div><dt>Преподаватель</dt><dd>{details.item.professor}</dd></div>
        <div><dt>Аудитория</dt><dd>{details.item.auditorium}</dd></div>
        <div><dt>Подгруппа</dt><dd>{details.item.group.filter(group => typeof group === "number").length === 2 ? "Обе группы" : details.item.group[0] + " подгруппа"}</dd></div>
        {details.item.occurrence?.status && <div><dt>Статус</dt><dd>{details.item.occurrence.status === "cancelled" ? "Пара отменена" : "Пара перенесена"}</dd></div>}
        {details.item.occurrence?.reason && <div><dt>Причина</dt><dd>{details.item.occurrence.reason}</dd></div>}
        {details.item.occurrence?.status === "moved" && details.item.occurrence.originalDate && <div><dt>Изначально</dt><dd>{formatDate(details.item.occurrence.originalDate)}</dd></div>}
      </> : details.type === "individual" ? <>
        <div><dt>Студент</dt><dd>{details.item.personName}</dd></div>
        <div><dt>Преподаватель</dt><dd>{details.item.professor}</dd></div>
        <div><dt>Аудитория</dt><dd>{details.item.auditorium}</dd></div>
        {details.item.note && <div><dt>Примечание</dt><dd>{details.item.note}</dd></div>}
      </> : <>
        <div><dt>Моё участие</dt><dd>{isRehearsalParticipant(details.item, creatorId, personName) ? "Вы участвуете" : "Вы не участвуете"}</dd></div>
        <div><dt>Автор</dt><dd>{details.item.creatorName ?? "Автор не указан"}</dd></div>
        <div><dt>Ответственный</dt><dd>{details.item.responsible}</dd></div>
        <div><dt>Заметки</dt><dd>{details.item.notes?.trim() || "Нет заметок"}</dd></div>
      </>}
    </dl>
    </div>
    {details.type === "lesson" && <LessonAttendanceQuickActions
      date={date}
      lessonKey={details.item.occurrence?.key}
      start={details.item.timeStart}
      end={details.item.timeEnd}
      cancelled={details.item.occurrence?.status === "cancelled"}
    />}
    <div className="details-modal__personal-note"><PersonalEventNote noteKey={noteKey(details)}/></div>
    <div className="details-modal__share">
      {taskEvent && !rehearsal && <AddLinkedTask key={`${taskEvent.kind}:${taskEvent.id}:${date}`} event={taskEvent} date={date}/>}
      <button type="button" onClick={() => void copyLink()}>↗ Скопировать ссылку</button>
      <button type="button" onClick={downloadCalendar}>＋ В календарь</button>
      {notice && <span role="status">{notice}</span>}
    </div>
    {rehearsal && (taskEvent || editAction) && <div className="rehearsal-detail-actions">
      {taskEvent && <AddLinkedTask key={`${taskEvent.kind}:${taskEvent.id}:${date}`} event={taskEvent} date={date}/>}
      {editAction}
    </div>}
    {rehearsal && canEdit && onDeleteRehearsal && <button type="button" className="details-modal__delete" onClick={() => onDeleteRehearsal(rehearsal)}>Удалить репетицию</button>}
  </>;
}
