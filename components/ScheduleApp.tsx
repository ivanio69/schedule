"use client";
import { fetchSharedRead } from "@/lib/shared-read";
import dynamic from "next/dynamic";
import { useVisibleClock } from "@/lib/visible-clock";
import BookedIndividualSlotsInSchedule from "@/components/BookedIndividualSlotsInSchedule";
import ScheduleScholarshipBadge from "@/components/ScheduleScholarshipBadge";
import { useEntranceComplete } from "@/lib/use-entrance-complete";

import { useDialogMotion } from "@/lib/dialog-motion";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { createPortal } from "react-dom";
import { useSwipeable } from "react-swipeable";
import { DAY_NAMES, datePosition, getScheduleDate, getLessonsForWeek, getSubgroupSubjects, type GroupPreference, type Lesson, type Rehearsal, type ScheduleData } from "@/lib/schedule";
import { isRehearsalParticipant } from "@/lib/rehearsals";
import { RehearsalCard } from "@/components/RehearsalCard";
import { ScheduleCard } from "@/components/ScheduleCard";
import { IndividualLessonCard, type ScheduleIndividualLesson } from "@/components/IndividualLessonCard";
const EventDetailsContent = dynamic(() => import("@/components/EventDetailsContent"));
const ScheduleWeekOverview = dynamic(() => import("@/components/ScheduleWeekOverview"));
import type { WeekEvent } from "@/components/ScheduleWeekOverview";
import type { IndividualSlot } from "@/lib/individual-slots";
import EventDialog from "@/components/EventDialog";
import PersonalEventNote from "@/components/PersonalEventNote";
import AddLinkedTask from "@/components/AddLinkedTask";
import LoadingState from "@/components/LoadingState";
import { buildConflictMap, type ConflictRecord, type ConflictInterval } from "@/lib/conflicts";
import type { RehearsalDraft } from "@/lib/rehearsal-drafts";

import TasksBlock from "@/components/TasksBlock";
const AddEventDialog = dynamic(() => import("@/components/AddEventDialog"));
const PersonalEventEditor = dynamic(() => import("@/components/PersonalEventEditor"));
import PeoplePicker from "@/components/PeoplePicker";
import type { DirectoryPerson } from "@/lib/profile-identity";
import PersonalEventCard from "@/components/PersonalEventCard";
import type { PersonalEvent } from "@/lib/personal-events";

import { assessmentNavigationStartWeek, assessmentNavigationWeeks, validAssessmentDate, type Assessment } from "@/lib/assessments";
import AssessmentCard from "@/components/AssessmentCard";
const AssessmentDetails = dynamic(() => import("@/components/AssessmentDetails"));
const EVENT_FILTERS = [
  ["all", "Все"],
  ["lesson", "Пары"],
  ["rehearsal", "Репетиции"],
  ["individual", "Индивидуальные"],
  ["assessment", "Зачёты и экзамены"],
  ["personal", "События"],
] as const;
const agendaDate = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" });
const weekDate = new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" });

type View = "schedule" | "settings";
type Preferences = Record<string, GroupPreference>;
type Details = ({ type: "lesson"; item: Lesson } | { type: "individual"; item: ScheduleIndividualLesson } | { type: "rehearsal"; item: Rehearsal }) & { date?: string };
const SETTINGS_STORAGE_KEY = "schedule-subgroup-preferences";
const PERSON_KEY = "schedule_person_id";

function readPreferences(subjects: { name: string }[]): Preferences {
  const defaults = Object.fromEntries(subjects.map(({ name }) => [name, "both" as GroupPreference])) as Preferences;
  try {
    const saved = JSON.parse(window.localStorage.getItem(SETTINGS_STORAGE_KEY) ?? "null");
    if (!saved || typeof saved !== "object") return defaults;
    return Object.fromEntries(subjects.map(({ name }) => [name, saved[name] === "1" || saved[name] === "2" || saved[name] === "both" ? saved[name] : "both"])) as Preferences;
  } catch { return defaults; }
}

function getCreatorId() { return window.localStorage.getItem(PERSON_KEY) ?? ""; }

function defaultAgendaSelection(schedule: ScheduleData, today: string, minWeek: number, maxWeek: number) {
  const { week, day } = datePosition(schedule, today);
  if (week < minWeek) return { week: minWeek, day: 0 };
  if (week > maxWeek) return { week: maxWeek, day: DAY_NAMES.length - 1 };
  if (day < DAY_NAMES.length) return { week, day };
  return week < maxWeek ? { week: week + 1, day: 0 } : { week, day: DAY_NAMES.length - 1 };
}

function getSelectionForDate(schedule: ScheduleData, value: string, assessments: Assessment[]) {
  if (!validAssessmentDate(value)) return null;
  const {week, day} = datePosition(schedule, value);
  if (week < assessmentNavigationStartWeek(schedule, assessments) || week > assessmentNavigationWeeks(schedule, assessments)) return null;
  return {week, day};
}


function lessonDeepLinkId(lesson: Lesson) {
  return lesson.occurrence?.key ?? lesson.id ?? `${lesson.class}|${lesson.timeStart}|${lesson.auditorium}`;
}

function lessonPersonalNoteKey(lesson: Lesson) {
  const occurrence = lesson.occurrence;
  return occurrence?.date && occurrence?.key
    ? `occurrence:${occurrence.date}:${occurrence.key}`
    : `${lesson.class}|${lesson.timeStart}|${lesson.timeEnd}|${lesson.auditorium}|${lesson.group.join(",")}`;
}

export default function ScheduleApp() {
  const modalMotion = useDialogMotion();
  const clock = useVisibleClock();
  const [initialClock] = useState(() => Date.now());
  const clockDate = new Date(clock ?? initialClock);
  const today = `${clockDate.getFullYear()}-${String(clockDate.getMonth() + 1).padStart(2, "0")}-${String(clockDate.getDate()).padStart(2, "0")}`;
  const currentTime = `${String(clockDate.getHours()).padStart(2, "0")}:${String(clockDate.getMinutes()).padStart(2, "0")}`;
  const [profileReady, setProfileReady] = useState(false);
  const loadedRequest = useRef("");
  const [taskEditorOpen, setTaskEditorOpen] = useState(false);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [personalEvents, setPersonalEvents] = useState<PersonalEvent[]>([]);
  const [personalEditor, setPersonalEditor] = useState<PersonalEvent | "new" | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [personalError, setPersonalError] = useState("");
  const [personalRevision, setPersonalRevision] = useState(0);
  const [schedule, setSchedule] = useState<ScheduleData | null>(null);
  const [rehearsals, setRehearsals] = useState<Rehearsal[]>([]);
  const [individualLessons, setIndividualLessons] = useState<ScheduleIndividualLesson[]>([]);
  const [people, setPeople] = useState<DirectoryPerson[]>([]);
  const [creatorId, setCreatorId] = useState("");
  const [view, setView] = useState<View>("schedule");
  const [eventFilter, setEventFilter] = useState<typeof EVENT_FILTERS[number][0]>("all");
  const [agendaView, setAgendaView] = useState<"day" | "week">("day");
  const [preferences, setPreferences] = useState<Preferences>({});
  const [chinaMode, setChinaMode] = useState(false);
  const [day, setDay] = useState(0);
  const [week, setWeek] = useState(1);
  const [loading, setLoading] = useState(true);
  const [rehearsalOpen, setRehearsalOpen] = useState(false);
  const [weekRevision, setWeekRevision] = useState(0);
  const [bookedSlot, setBookedSlot] = useState<IndividualSlot | null>(null);
  const [details, setDetails] = useState<Details | null>(null);
  const [detailsExiting, setDetailsExiting] = useState(false);
  const [modalPortalReady, setModalPortalReady] = useState(false);
  const [rehearsalSubject, setRehearsalSubject] = useState("");
  const [rehearsalResponsible, setRehearsalResponsible] = useState("");
  const [rehearsalParticipants, setRehearsalParticipants] = useState<string[]>([]);
  const [rehearsalNotes, setRehearsalNotes] = useState("");
  const [rehearsalStart, setRehearsalStart] = useState("18:00");
  const [rehearsalEnd, setRehearsalEnd] = useState("20:00");
  const [rehearsalSaving, setRehearsalSaving] = useState(false);
  const [rehearsalError, setRehearsalError] = useState("");
  const [rehearsalConflicts, setRehearsalConflicts] = useState<ConflictRecord[]>([]);
  const [rehearsalIgnoredConflictKeys, setRehearsalIgnoredConflictKeys] = useState<string[]>([]);
  const [rehearsalConflictsLoading, setRehearsalConflictsLoading] = useState(false);
  const [rehearsalEditing, setRehearsalEditing] = useState(false);
  const [rehearsalDate, setRehearsalDate] = useState("");
  const [rehearsalDrafts, setRehearsalDrafts] = useState<RehearsalDraft[]>([]);
  const [activeDraftId, setActiveDraftId] = useState("");
  const [draftSaving, setDraftSaving] = useState(false);
  const [draftNotice, setDraftNotice] = useState("");
  const didInitializeSelection = useRef(false);
  const didOpenDeepLink = useRef(false);

  const minWeek = useMemo(() => schedule ? assessmentNavigationStartWeek(schedule, assessments) : 1, [schedule, assessments]);
  const totalWeeks = useMemo(() => schedule ? assessmentNavigationWeeks(schedule, assessments) : 1, [schedule, assessments]);
  const todaySelection = useMemo(() => schedule ? defaultAgendaSelection(schedule, today, minWeek, totalWeeks) : { week: 1, day: 0 }, [schedule, minWeek, totalWeeks, today]);
  const currentWeek = todaySelection.week;
  const subgroupSubjects = useMemo(() => schedule ? getSubgroupSubjects(schedule) : [], [schedule]);
  const lessons = useMemo(() => schedule ? getLessonsForWeek(schedule, day, week, preferences, chinaMode) : [], [schedule, day, week, preferences, chinaMode]);
  const selectedDate = useMemo(() => schedule ? getScheduleDate(schedule, week, day) : "", [schedule, week, day]);
  const entranceRoot = useRef<HTMLElement>(null);
  const tasksRevealReady = useEntranceComplete(entranceRoot, selectedDate, !loading && Boolean(schedule) && view === "schedule");
  const creatorName = useMemo(() => people.find(person => person.id === creatorId)?.name ?? "", [people, creatorId]);
  const beginRehearsalEdit = useCallback((item: Rehearsal) => {
    setRehearsalSubject(item.subject);
    setRehearsalResponsible(item.responsible);
    setRehearsalParticipants(creatorName ? [...new Set([creatorName, ...item.participants])] : item.participants);
    setRehearsalNotes(item.notes ?? "");
    setRehearsalStart(item.timeStart);
    setRehearsalEnd(item.timeEnd);
    setRehearsalDate(item.date);
    setRehearsalIgnoredConflictKeys(item.ignoredConflictKeys ?? []);
    setRehearsalError("");
    setRehearsalEditing(true);
  }, [creatorName]);

  const isAdmin = people.some(person => person.id === creatorId && person.role === "admin");
  const dayRehearsals = useMemo(() => rehearsals.filter(item => item.date === selectedDate), [rehearsals, selectedDate]);
  const dayIndividualLessons = useMemo(() => individualLessons.filter(item => item.date === selectedDate), [individualLessons, selectedDate]);
  const visibleRehearsalConflicts = useMemo(() => rehearsalConflicts.filter(conflict => !rehearsalIgnoredConflictKeys.includes(conflict.key)), [rehearsalConflicts, rehearsalIgnoredConflictKeys]);
  const ignoredRehearsalConflicts = useMemo(() => rehearsalConflicts.filter(conflict => rehearsalIgnoredConflictKeys.includes(conflict.key)), [rehearsalConflicts, rehearsalIgnoredConflictKeys]);
  const ignoreRehearsalConflict = (key: string) => setRehearsalIgnoredConflictKeys(current => current.includes(key) ? current : [...current, key]);
  const restoreRehearsalConflict = (key: string) => setRehearsalIgnoredConflictKeys(current => current.filter(item => item !== key));

  useEffect(() => {
    if (!profileReady) return;
    const controller = new AbortController();
    void fetch("/api/personal-events", { cache: "no-store", signal: controller.signal })
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error); return data; })
      .then(data => { if (!controller.signal.aborted) { setPersonalEvents(data.events ?? []); setPersonalError(""); } })
      .catch(() => { if (!controller.signal.aborted) setPersonalError("Не удалось загрузить события"); });
    return () => controller.abort();
  }, [creatorId, personalRevision, profileReady]);
  useEffect(() => { setModalPortalReady(true); }, []);
  useEffect(() => { const id=getCreatorId(); setCreatorId(id); setProfileReady(true); void fetch("/api/people",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(data=>setPeople(data?.people??[])).catch(()=>{}); if(id) void fetchSharedRead(`/api/profile/settings?personId=${encodeURIComponent(id)}`).then(r=>r.ok?r.json():null).then(data=>setChinaMode(data?.chinaMode===true)).catch(()=>{}); }, []);
  useEffect(() => {
    if (!profileReady) return;
    const requestDate = selectedDate || new URLSearchParams(window.location.search).get("date") || today;
    const requestKey = `${requestDate}|${creatorId}`;
    if (loadedRequest.current === requestKey) return;
    const controller = new AbortController();
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/schedule?date=${requestDate}&personId=${encodeURIComponent(creatorId)}`, { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json() as { schedule: ScheduleData; rehearsals: Rehearsal[]; individualLessons?: ScheduleIndividualLesson[]; assessments?: Assessment[] };
        // Ignore a response from a previous date/profile after it has been replaced.
        if (cancelled) return;
        loadedRequest.current = requestKey;
        setSchedule(data.schedule);
        setAssessments(data.assessments ?? []);
        setIndividualLessons(data.individualLessons ?? []);
        setRehearsals(data.rehearsals ?? []);
        if (!didInitializeSelection.current) {
          didInitializeSelection.current = true;
          const params = new URLSearchParams(window.location.search);
          const requestedDate = params.get("date");
          const requestedSelection = requestedDate ? getSelectionForDate(data.schedule, requestedDate, data.assessments ?? []) : null;
          if (requestedSelection) {
            setWeek(requestedSelection.week);
            setDay(requestedSelection.day);
          } else {
            const initial = defaultAgendaSelection(data.schedule, today,
              assessmentNavigationStartWeek(data.schedule, data.assessments ?? []),
              assessmentNavigationWeeks(data.schedule, data.assessments ?? []));
            setWeek(initial.week);
            setDay(initial.day);
          }
        }
        setPreferences(readPreferences(getSubgroupSubjects(data.schedule)));
      } catch { if (!cancelled) setRehearsals([]); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; controller.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, creatorId, profileReady]);

  useEffect(() => {
    if (loading || didOpenDeepLink.current || !selectedDate) return;
    const params = new URLSearchParams(window.location.search);
    const requestedDate = params.get("date");
    if (requestedDate && requestedDate !== selectedDate) return;
    const rehearsalId = params.get("rehearsal");
    const individualId = params.get("individual");
    const lessonId = params.get("lesson");
    if (!rehearsalId && !individualId && !lessonId) {
      didOpenDeepLink.current = true;
      return;
    }
    if (rehearsalId) {
      const item = dayRehearsals.find(value => value.id === rehearsalId);
      if (item) {
        const edit = params.get("edit") === "1";
        if (edit && !profileReady) return;
        if (edit && creatorId && item.creatorId === creatorId) beginRehearsalEdit(item);
        setDetails({ type: "rehearsal", item });
        didOpenDeepLink.current = true;
      }
      return;
    }
    if (individualId) {
      const item = dayIndividualLessons.find(value => value.id === individualId);
      if (item) {
        setDetails({ type: "individual", item });
        didOpenDeepLink.current = true;
      }
      return;
    }
    if (lessonId) {
      const item = lessons.find(value => lessonDeepLinkId(value) === lessonId);
      if (item) {
        setDetails({ type: "lesson", item });
        didOpenDeepLink.current = true;
      }
    }
  }, [loading, selectedDate, dayRehearsals, dayIndividualLessons, lessons, profileReady, creatorId, beginRehearsalEdit]);

  useEffect(() => {
    if ((!rehearsalOpen && !rehearsalEditing) || !creatorName) return;
    setRehearsalParticipants(current => current.includes(creatorName) ? current : [creatorName, ...current]);
  }, [rehearsalOpen, rehearsalEditing, creatorName]);

  useEffect(() => {
    if (!rehearsalOpen && !rehearsalEditing) {
      setRehearsalConflicts([]);
      setRehearsalConflictsLoading(false);
      return;
    }
    const conflictDate = rehearsalEditing ? rehearsalDate : selectedDate;
    if (!conflictDate || !rehearsalParticipants.length || rehearsalStart >= rehearsalEnd) {
      setRehearsalConflicts([]);
      setRehearsalConflictsLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setRehearsalConflictsLoading(true);
      void fetch("/api/conflicts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          date: conflictDate,
          timeStart: rehearsalStart,
          timeEnd: rehearsalEnd,
          participantMode: "rehearsal",
          participants: rehearsalParticipants,
          blocks: [],
          excludeRehearsalId: rehearsalEditing && details?.type === "rehearsal" ? details.item.id : undefined,
        }),
      }).then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json() as { conflicts?: ConflictRecord[] };
        setRehearsalConflicts(data.conflicts ?? []);
      }).catch(() => {
        if (!controller.signal.aborted) setRehearsalConflicts([]);
      }).finally(() => {
        if (!controller.signal.aborted) setRehearsalConflictsLoading(false);
      });
    }, 260);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [rehearsalOpen, rehearsalEditing, rehearsalDate, selectedDate, rehearsalStart, rehearsalEnd, rehearsalParticipants, details]);

  useEffect(() => { if (Object.keys(preferences).length) window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(preferences)); }, [preferences]);
  useLayoutEffect(() => {
    if (loading) return;
    const toolbar = document.querySelector<HTMLElement>(".week-toolbar");
    if (!toolbar) return;
    // iOS Safari can defer painting this layer until the first scroll.
    // Reading layout before the first frame and then settling the layer forces
    // the week selector to be visible immediately without moving the page.
    void toolbar.getBoundingClientRect();
    toolbar.dataset.iosPaint = "ready";
    const frame = requestAnimationFrame(() => {
      toolbar.dataset.iosPaint = "settled";
    });
    return () => cancelAnimationFrame(frame);
  }, [loading]);

  const closeDetails = () => {
    if (!details) return;
    setDetailsExiting(true);
    setDetails(null);
  };

  const detailsModalActive = Boolean(details) || detailsExiting;
  useEffect(() => {
    if (!detailsModalActive) { setRehearsalEditing(false); return; }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDetailsExiting(true);
        setDetails(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previous;
    };
  }, [detailsModalActive]);

  const refreshRehearsals = async () => {
    const response = await fetch(`/api/rehearsals?date=${selectedDate}&personId=${encodeURIComponent(creatorId)}`, { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json() as { rehearsals: Rehearsal[] };
    setRehearsals(data.rehearsals ?? []);
  };
  const refreshDrafts = async () => {
    if (!creatorId) { setRehearsalDrafts([]); return; }
    try {
      const response = await fetch(`/api/rehearsal-drafts?personId=${encodeURIComponent(creatorId)}`, { cache: "no-store" });
      const data = response.ok ? await response.json() as { drafts?: RehearsalDraft[] } : null;
      setRehearsalDrafts((data?.drafts ?? []).filter(draft => draft.kind === "simple" && draft.date === selectedDate));
    } catch { setRehearsalDrafts([]); }
  };
  const loadSimpleDraft = (draft: RehearsalDraft) => {
    setActiveDraftId(draft.id);
    setRehearsalSubject(draft.subject);
    setRehearsalResponsible(draft.responsible);
    setRehearsalParticipants(creatorName ? [...new Set([creatorName, ...draft.participants])] : draft.participants);
    setRehearsalNotes(draft.notes);
    setRehearsalIgnoredConflictKeys(draft.ignoredConflictKeys ?? []);
    setRehearsalStart(draft.timeStart);
    setRehearsalEnd(draft.timeEnd);
    setDraftNotice("Черновик открыт");
  };
  const saveSimpleDraft = async () => {
    if (!creatorId || draftSaving) return;
    setDraftSaving(true); setDraftNotice("");
    try {
      const response = await fetch("/api/rehearsal-drafts", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        id: activeDraftId || undefined, ownerId: creatorId, kind: "simple", subject: rehearsalSubject, responsible: rehearsalResponsible,
        date: selectedDate, notes: rehearsalNotes, ignoredConflictKeys: rehearsalIgnoredConflictKeys, timeStart: rehearsalStart, timeEnd: rehearsalEnd, participantMode: "rehearsal",
        participants: rehearsalParticipants, blocks: [],
      }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не удалось сохранить черновик");
      setActiveDraftId(data.draft.id);
      setDraftNotice("Черновик сохранён");
      await refreshDrafts();
    } catch (error) { setDraftNotice(error instanceof Error ? error.message : "Не удалось сохранить черновик"); }
    finally { setDraftSaving(false); }
  };
  const deleteActiveDraft = async () => {
    if (!creatorId || !activeDraftId) return;
    await fetch(`/api/rehearsal-drafts?personId=${encodeURIComponent(creatorId)}&id=${encodeURIComponent(activeDraftId)}`, { method: "DELETE" }).catch(() => {});
    setActiveDraftId("");
    await refreshDrafts();
  };

  const moveDay = (direction: 1 | -1) => {
    if (direction === 1) {
      if (day < DAY_NAMES.length - 1) setDay(v => v + 1);
      else if (week < totalWeeks) { setDay(0); setWeek(week + 1); }
    } else if (day > 0) setDay(v => v - 1);
    else if (week > minWeek) { setDay(DAY_NAMES.length - 1); setWeek(week - 1); }
  };
  const handlers = useSwipeable({ onSwipedLeft: () => moveDay(1), onSwipedRight: () => moveDay(-1), preventScrollOnSwipe: false, trackMouse: false });
  const setPreference = (subject: string, preference: GroupPreference) => setPreferences(current => ({ ...current, [subject]: preference }));
  const toggleRehearsalParticipant = (name: string) => { if (name === creatorName) return; setRehearsalParticipants(current => current.includes(name) ? current.filter(item => item !== name) : [...current, name]); };

  const createRehearsal = async () => {
    setRehearsalError("");
    const participants = rehearsalParticipants;
    if (!creatorId) { setRehearsalError("Сначала выберите свой профиль на дашборде"); return; }
    if (!rehearsalSubject.trim() || !rehearsalResponsible.trim()) { setRehearsalError("Укажите предмет и ответственного"); return; }
    setRehearsalSaving(true);
    try {
      const response = await fetch("/api/rehearsals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ creatorId, subject: rehearsalSubject, date: selectedDate, timeStart: rehearsalStart, timeEnd: rehearsalEnd, responsible: rehearsalResponsible, participants, participantMode: "rehearsal", blocks: [], notes: rehearsalNotes, ignoredConflictKeys: rehearsalIgnoredConflictKeys }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не удалось создать репетицию");
      if (activeDraftId) await deleteActiveDraft();
      setRehearsalSubject(""); setRehearsalResponsible(""); setRehearsalParticipants([]); setRehearsalNotes(""); setRehearsalOpen(false); await refreshRehearsals();
    } catch (error) { setRehearsalError(error instanceof Error ? error.message : "Не удалось создать репетицию"); }
    finally { setRehearsalSaving(false); }
  };

  const openCreateRehearsal = () => {
    setRehearsalSubject("");
    setRehearsalResponsible("");
    setRehearsalParticipants(creatorName ? [creatorName] : []);
    setRehearsalNotes("");
    setRehearsalStart("18:00");
    setRehearsalEnd("20:00");
    setRehearsalDate(selectedDate);
    setRehearsalIgnoredConflictKeys([]);
    setRehearsalError("");
    setActiveDraftId("");
    setDraftNotice("");
    setRehearsalOpen(true);
    void refreshDrafts();
  };

  const saveRehearsalEdit = async (item: Rehearsal) => {
    const participants = rehearsalParticipants;
    if (!creatorId || !rehearsalSubject.trim() || !rehearsalResponsible.trim() || !rehearsalDate) {
      setRehearsalError("Заполните данные репетиции");
      return;
    }
    setRehearsalSaving(true);
    setRehearsalError("");
    try {
      const response = await fetch("/api/rehearsals", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: item.id,
          creatorId,
          subject: rehearsalSubject,
          date: rehearsalDate,
          timeStart: rehearsalStart,
          timeEnd: rehearsalEnd,
          responsible: rehearsalResponsible,
          participants,
          participantMode: "rehearsal",
          blocks: [],
          notes: rehearsalNotes,
          ignoredConflictKeys: rehearsalIgnoredConflictKeys,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Не удалось изменить репетицию");
      setRehearsalEditing(false);
      setDetailsExiting(true);
      setDetails(null);
      setWeekRevision(value => value + 1);
      await refreshRehearsals();
    } catch (error) {
      setRehearsalError(error instanceof Error ? error.message : "Не удалось изменить репетицию");
    } finally {
      setRehearsalSaving(false);
    }
  };

  const removeRehearsal = async (id: string) => {
    if (!creatorId) return;
    const response = await fetch(`/api/rehearsals?id=${encodeURIComponent(id)}&creatorId=${encodeURIComponent(creatorId)}`, { method: "DELETE" });
    if (response.ok) { setRehearsals(items => items.filter(item => item.id !== id)); setWeekRevision(value => value + 1); setDetailsExiting(true); setDetails(null); }
  };

  if (loading || !schedule) return <LoadingState screen label="Загружаем расписание" detail="Получаем недели, пары и репетиции."/>;

  const entries = [
    ...assessments.filter(item => item.date === selectedDate).map(item => ({ key: `assessment-${item.id}`, type: "assessment" as const, time: item.timeStart, item })),
    ...personalEvents.filter(item => item.date === selectedDate).map(item => ({ key: `personal-${item.id}`, type: "personal" as const, time: item.timeStart, item })),
    ...lessons.map(item => ({ key: `lesson-${item.occurrence?.date ?? selectedDate}-${item.occurrence?.key ?? item.id ?? item.class}-${item.timeStart}`, type: "lesson" as const, time: item.timeStart, item })),
    ...dayIndividualLessons.map(item => ({ key: `individual-${item.id}`, type: "individual" as const, time: item.timeStart, item })),
    ...dayRehearsals.map(item => ({ key: `rehearsal-${item.id}`, type: "rehearsal" as const, time: item.timeStart, item })),
  ].sort((a, b) => a.time.localeCompare(b.time));

  const visibleEntries = eventFilter === "all" ? entries : entries.filter(entry => entry.type === eventFilter);
  const showBookedSlots = eventFilter === "all" || eventFilter === "individual";
  const openAgendaDay = (index: number) => {
    setDay(index);
    setAgendaView("day");
  };
  const openWeekEvent = (event: WeekEvent, date: string) => {
    switch (event.type) {
      case "assessment": setAssessment(event.item); break;
      case "personal": setPersonalEditor(event.item); break;
      case "slot": setBookedSlot(event.item); break;
      default: setDetails({ ...event, date });
    }
  };
  const changeWeek = (nextWeek: number, nextDay = Math.min(day, DAY_NAMES.length - 1)) => {
    setWeek(nextWeek);
    setDay(nextDay);
  };
  const emptyAgenda = (
    <div className="empty-state">
      <h2>{eventFilter === "all" ? "Свободный день" : "Нет событий этого типа"}</h2>
      <p>{eventFilter === "all" ? "На эту дату ничего не запланировано." : "Выбери другой день или сбрось фильтр."}</p>
      {eventFilter !== "all" && <button type="button" className="admin-secondary" onClick={() => setEventFilter("all")}>Показать всё</button>}
    </div>
  );

  // Conflict badges on event cards are for administrators only.
  const personalIntervals: ConflictInterval[] = isAdmin ? entries.flatMap(entry => {
    if (entry.type === "assessment") return [{ key: entry.key, label: `Сессия: ${entry.item.subject}`, timeStart: entry.item.timeStart, timeEnd: entry.item.timeEnd }];
    if (entry.type === "personal") return [{ key: entry.key, label: `Событие: ${entry.item.title}`, timeStart: entry.item.timeStart, timeEnd: entry.item.timeEnd }];
    if (entry.type === "lesson") {
      if (entry.item.occurrence?.status === "cancelled") return [];
      return [{ key: entry.key, label: `Пара: ${entry.item.class}`, timeStart: entry.item.timeStart, timeEnd: entry.item.timeEnd }];
    }
    if (entry.type === "individual") {
      if (!creatorId || entry.item.personId !== creatorId) return [];
      return [{ key: entry.key, label: `Индивидуальное: ${entry.item.subject}`, timeStart: entry.item.timeStart, timeEnd: entry.item.timeEnd }];
    }
    if (!isRehearsalParticipant(entry.item, creatorId, creatorName)) return [];
    if (entry.item.participantMode === "blocks" && entry.item.blocks?.length && !entry.item.isGlobal) {
      return entry.item.blocks
        .filter(block => Boolean(creatorName) && block.participants.includes(creatorName))
        .map(block => ({ key: entry.key, label: `Репетиция: ${entry.item.subject} · ${block.title}`, timeStart: block.timeStart, timeEnd: block.timeEnd }));
    }
    return [{ key: entry.key, label: `Репетиция: ${entry.item.subject}`, timeStart: entry.item.timeStart, timeEnd: entry.item.timeEnd }];
  }) : [];
  const conflictMap = isAdmin ? buildConflictMap(personalIntervals) : new Map<string, string[]>();

  return <MotionConfig reducedMotion="user"><main ref={entranceRoot} className="schedule-shell">
    <header className="schedule-header">
      <div>
        <h1>{view === "schedule" ? "Расписание" : "Настройки"}</h1>
        {view === "schedule" && <p className="week-caption">{weekDate.formatRange(new Date(getScheduleDate(schedule, week, 0) + "T12:00:00"), new Date(getScheduleDate(schedule, week, DAY_NAMES.length - 1) + "T12:00:00"))}</p>}
      </div>
      {view === "schedule" && personalEditor !== "new" && !rehearsalOpen && (
        <button type="button" className="add-rehearsal-button schedule-add" aria-label="Добавить событие" aria-expanded={addMenuOpen} aria-haspopup="dialog" onClick={() => { setAgendaView("day"); setAddMenuOpen(value => !value); }}>
          <span aria-hidden="true">+</span> Добавить
        </button>
      )}
    </header>
    {view === "schedule" ? <>
      <div className="schedule-agenda-view" role="group" aria-label="Вид расписания">
        <button type="button" aria-pressed={agendaView === "day"} onClick={() => setAgendaView("day")}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4m8-4v4M4 10h16m-11 4h3m-3 3h6"/></svg>День
        </button>
        <button type="button" aria-pressed={agendaView === "week"} onClick={() => setAgendaView("week")} disabled={rehearsalOpen || personalEditor === "new"}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4m8-4v4M4 10h16m-12 3v4m4-4v4m4-4v4"/></svg>Неделя
        </button>
      </div>
      <div className="week-toolbar"><button type="button" className="icon-button" onClick={()=>changeWeek(week - 1)} disabled={week<=minWeek} aria-label="Предыдущая неделя">←</button><button type="button" className="week-number" onClick={()=>changeWeek(currentWeek, todaySelection.day)} aria-label="Перейти к текущей неделе"><span>Неделя</span><strong>{week}</strong>{week===currentWeek&&<em>сейчас</em>}</button><button type="button" className="icon-button" onClick={()=>changeWeek(week + 1)} disabled={week===totalWeeks} aria-label="Следующая неделя">→</button></div>
      <nav className="day-tabs" aria-label="Дни недели">
        {DAY_NAMES.map((name, index) => {
          const date = getScheduleDate(schedule, week, index);
          const selected = agendaView === "day" && day === index;
          return <button type="button" key={name} className={selected ? "is-active" : ""} aria-label={agendaDate.format(new Date(date + "T12:00:00"))} aria-current={date === today ? "date" : undefined} aria-pressed={selected} onClick={() => openAgendaDay(index)}>
            <span>{name}</span><small>{Number(date.slice(-2))}</small>
          </button>;
        })}
      </nav>
      <div className="schedule-agenda-heading">
        <h2>{agendaView === "day" ? agendaDate.format(new Date(selectedDate + "T12:00:00")) : "Обзор недели"}</h2>
        <div className="schedule-filters" role="group" aria-label="Тип событий">
          {EVENT_FILTERS.map(([value, label]) => <button type="button" key={value} data-kind={value} aria-pressed={eventFilter === value} onClick={() => setEventFilter(value)}>
            {value !== "all" && <span aria-hidden="true"/>}{label}
          </button>)}
        </div>
      </div>
      {personalError&&<p className="admin-error" role="alert">{personalError}<button type="button" className="admin-secondary" onClick={()=>setPersonalRevision(value=>value+1)}>Повторить</button></p>}
      {agendaView === "week" ? (
        <ScheduleWeekOverview key={`${week}:${creatorId}`} schedule={schedule} week={week} preferences={preferences} chinaMode={chinaMode} personId={creatorId} assessments={assessments} personalEvents={personalEvents} filter={eventFilter} today={today} onOpenDay={openAgendaDay} onOpenEvent={openWeekEvent} revision={weekRevision}/>
      ) : <>
      <section className={`schedule-panel${selectedDate < today ? " is-past-day" : ""}`} {...handlers} aria-live="polite">
        {personalEditor==="new" ? <PersonalEventEditor personId={creatorId} date={selectedDate} onClose={()=>setPersonalEditor(null)} onSaved={()=>setPersonalRevision(value=>value+1)}/> : rehearsalOpen ? <section className="rehearsal-form"><div className="rehearsal-form__head"><div><p className="rehearsal-label">Новая репетиция</p><h2>{selectedDate}</h2></div><a className="rehearsal-schedule-link" href={`/schedule/rehearsals/new?date=${encodeURIComponent(selectedDate)}`}>Создать с графиком →</a></div>{rehearsalDrafts.length>0&&<div className="rehearsal-drafts-strip"><span>Черновики</span>{rehearsalDrafts.map(draft=><button type="button" key={draft.id} className={activeDraftId===draft.id?"is-active":""} onClick={()=>loadSimpleDraft(draft)}>{draft.subject||"Без названия"} · {new Intl.DateTimeFormat("ru-RU",{hour:"2-digit",minute:"2-digit"}).format(new Date(draft.updatedAt))}</button>)}</div>}<div className="rehearsal-grid"><label>Предмет<input className="admin-input" value={rehearsalSubject} onChange={e=>setRehearsalSubject(e.target.value)} placeholder="Например, сценическое движение" autoFocus /></label><label>Ответственный<input className="admin-input" value={rehearsalResponsible} onChange={e=>setRehearsalResponsible(e.target.value)} placeholder="ФИО" /></label><label>Начало<input className="admin-input" type="time" value={rehearsalStart} onChange={e=>setRehearsalStart(e.target.value)} /></label><label>Конец<input className="admin-input" type="time" value={rehearsalEnd} onChange={e=>setRehearsalEnd(e.target.value)} /></label><div className="rehearsal-participants"><span>Участники</span><PeoplePicker people={people} selected={person=>rehearsalParticipants.includes(person.name)} locked={person=>person.name===creatorName} onToggle={person=>toggleRehearsalParticipant(person.name)} label="Участники репетиции"/></div><label className="rehearsal-notes-field">Заметки<textarea className="admin-input" value={rehearsalNotes} onChange={e=>setRehearsalNotes(e.target.value)} placeholder="Что взять, подготовить или не забыть…" /></label></div>{rehearsalConflictsLoading&&<p className="rehearsal-conflict-status">Проверяем пересечения…</p>}{visibleRehearsalConflicts.length>0&&<div className="rehearsal-conflict-notice"><div className="rehearsal-conflict-notice-head"><strong>Есть конфликты · {visibleRehearsalConflicts.length}</strong><button type="button" onClick={()=>setRehearsalIgnoredConflictKeys(current=>[...new Set([...current,...visibleRehearsalConflicts.map(conflict=>conflict.key)])])}>Игнорировать все</button></div>{visibleRehearsalConflicts.slice(0,6).map(conflict=><span className="rehearsal-conflict-row" key={conflict.key}><span><b>{conflict.personName}</b> · {conflict.existing.timeStart}–{conflict.existing.timeEnd} · {conflict.existing.title}</span><button type="button" onClick={()=>ignoreRehearsalConflict(conflict.key)}>Игнорировать</button></span>)}{visibleRehearsalConflicts.length>6&&<small>И ещё {visibleRehearsalConflicts.length-6}</small>}</div>}{ignoredRehearsalConflicts.length>0&&<div className="rehearsal-conflict-ignored"><div><strong>Игнорируется · {ignoredRehearsalConflicts.length}</strong><button type="button" onClick={()=>setRehearsalIgnoredConflictKeys(current=>current.filter(key=>!ignoredRehearsalConflicts.some(conflict=>conflict.key===key)))}>Вернуть все</button></div>{ignoredRehearsalConflicts.slice(0,6).map(conflict=><span key={conflict.key}><span><b>{conflict.personName}</b> · {conflict.existing.title}</span><button type="button" onClick={()=>restoreRehearsalConflict(conflict.key)}>Вернуть</button></span>)}</div>}{rehearsalError&&<p className="admin-error">{rehearsalError}</p>}{draftNotice&&<p className="rehearsal-draft-notice" role="status">{draftNotice}</p>}<div className="rehearsal-form__actions"><button type="button" className="admin-secondary" disabled={draftSaving} onClick={()=>void saveSimpleDraft()}>{draftSaving?"Сохраняю…":activeDraftId?"Обновить черновик":"Сохранить черновик"}</button><button type="button" className="admin-secondary" onClick={()=>setRehearsalOpen(false)}>Отмена</button><button type="button" className="admin-primary" disabled={rehearsalSaving} onClick={()=>void createRehearsal()}>{rehearsalSaving?"Создаю…":"Создать репетицию"}</button></div></section> : <><div className="schedule-scholarship-slot"><ScheduleScholarshipBadge date={selectedDate}/></div></>}
        <AnimatePresence mode="wait" initial={false}><motion.div key={`${week}-${day}-${chinaMode}-${JSON.stringify(preferences)}`} className="lesson-list" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-8}} transition={{duration:.18}}>{visibleEntries.map(entry=>entry.type==="assessment"?<AssessmentCard assessment={entry.item} past={selectedDate < today || (selectedDate === today && entry.item.timeEnd <= currentTime)} key={entry.key} onClick={()=>setAssessment(entry.item)}/>:entry.type==="personal"?<PersonalEventCard past={selectedDate < today || (selectedDate === today && entry.item.timeEnd <= currentTime)} key={entry.key} event={entry.item} onClick={()=>setPersonalEditor(entry.item)}/>:entry.type==="lesson"?<ScheduleCard past={selectedDate < today || (selectedDate === today && entry.item.timeEnd <= currentTime)} key={entry.key} lesson={entry.item} conflictWith={conflictMap.get(entry.key)} onClick={()=>setDetails({type:"lesson",item:entry.item})}/>:entry.type==="individual"?<IndividualLessonCard past={selectedDate < today || (selectedDate === today && entry.item.timeEnd <= currentTime)} key={entry.key} lesson={entry.item} conflictWith={conflictMap.get(entry.key)} onClick={()=>setDetails({type:"individual",item:entry.item})}/>:<RehearsalCard past={selectedDate < today || (selectedDate === today && entry.item.timeEnd <= currentTime)} key={entry.key} rehearsal={entry.item} personId={creatorId} personName={creatorName} conflictWith={conflictMap.get(entry.key)} own={entry.item.creatorId===creatorId} onDelete={entry.item.creatorId===creatorId?()=>void removeRehearsal(entry.item.id):undefined} onClick={()=>setDetails({type:"rehearsal",item:entry.item})}/>) }{showBookedSlots ? <BookedIndividualSlotsInSchedule key={selectedDate} date={selectedDate} personId={creatorId} emptyState={visibleEntries.length === 0 ? emptyAgenda : undefined}/> : visibleEntries.length === 0 ? emptyAgenda : null}</motion.div></AnimatePresence>
      </section>
      <TasksBlock key={creatorId} revealReady={tasksRevealReady} date={selectedDate} newTaskOpen={taskEditorOpen} onNewTaskClose={()=>setTaskEditorOpen(false)}/>
      </>}
    </> : <section className="settings-panel" aria-label="Настройки расписания"><div className="settings-section"><div><p className="settings-section__eyebrow">Подгруппы</p><h2>Настройки предметов</h2><p>Для каждого предмета с подгруппами выберите, какую группу показывать.</p></div><div className="settings-list">{subgroupSubjects.map(({name,groups})=>{const value=preferences[name]??"both";return <div className="setting-row setting-row--subject" key={name}><span><strong>{name}</strong><small>Подгруппы: {groups.join(" и ")}</small></span><div className="preference-switch" role="group" aria-label={`Подгруппа для предмета ${name}`}>{(["1","2","both"] as GroupPreference[]).map(option=><button type="button" key={option} className={value===option?"is-active":""} aria-pressed={value===option} onClick={()=>setPreference(name,option)}>{option==="both"?"Обе":option}</button>)}</div></div>})}</div></div></section>}
    <nav className="bottom-nav" aria-label="Разделы"><button type="button" className={view==="schedule"?"is-active":""} onClick={()=>setView("schedule")}>Расписание</button><button type="button" className={view==="settings"?"is-active":""} onClick={()=>setView("settings")}>Настройки</button></nav>
    {addMenuOpen&&<AddEventDialog onTask={()=>{setAddMenuOpen(false);setTaskEditorOpen(true)}} onClose={()=>setAddMenuOpen(false)} onRehearsal={()=>{setAddMenuOpen(false);openCreateRehearsal()}} onPersonal={()=>{setAddMenuOpen(false);setRehearsalOpen(false);setPersonalEditor("new")}}/>}
    {assessment&&<AssessmentDetails key={assessment.id} assessment={assessment} onClose={()=>setAssessment(null)} onChange={item=>setAssessments(current=>current.map(value=>value.id===item.id?item:value))}/>}
    {personalEditor&&personalEditor!=="new"&&<PersonalEventEditor personId={creatorId} date={personalEditor.date} event={personalEditor} onClose={()=>setPersonalEditor(null)} onSaved={()=>setPersonalRevision(value=>value+1)}/>}
    {bookedSlot && <EventDialog title={bookedSlot.subject} eyebrow="Индивидуальное занятие" onClose={() => setBookedSlot(null)}>
      <p className="event-timing__static-time">{bookedSlot.timeStart}–{bookedSlot.timeEnd}</p>
      <dl className="details-modal__list">
        <div><dt>Дата</dt><dd>{agendaDate.format(new Date(bookedSlot.date + "T12:00:00"))}</dd></div>
        <div><dt>Преподаватель</dt><dd>{bookedSlot.professor}</dd></div>
        {bookedSlot.auditorium && <div><dt>Аудитория</dt><dd>{bookedSlot.auditorium}</dd></div>}
        {bookedSlot.note && <div><dt>Примечание</dt><dd>{bookedSlot.note}</dd></div>}
      </dl>
      <PersonalEventNote noteKey={`individual-slot:${bookedSlot.id}`}/>
      <div className="event-linked-task-row"><AddLinkedTask event={{
        kind: "slot", id: bookedSlot.id, date: bookedSlot.date, title: bookedSlot.subject, start: bookedSlot.timeStart, end: bookedSlot.timeEnd,
      }}/></div>
    </EventDialog>}
    {modalPortalReady && createPortal(<AnimatePresence initial={false} onExitComplete={() => setDetailsExiting(false)}>{details&&<motion.div className="details-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)closeDetails()}} {...modalMotion.shade}><motion.section className={`details-modal${details.type==="rehearsal"?" details-modal--rehearsal":""}`} role="dialog" aria-modal="true" aria-labelledby="details-title" {...modalMotion.panel}><div className="details-modal__header"><div><span className="details-modal__eyebrow">{details.type==="lesson"?"Занятие":details.type==="individual"?"Индивидуальное занятие":rehearsalEditing?"Редактирование репетиции":"Репетиция"}</span><h2 id="details-title">{details.type==="lesson"?details.item.class:details.type==="rehearsal"&&rehearsalEditing?rehearsalSubject:details.item.subject}</h2></div><button type="button" className="details-modal__close" onClick={closeDetails} aria-label="Закрыть">×</button></div>{details.type==="rehearsal"&&rehearsalEditing?<div className="details-modal__edit-form"><div className="details-modal__edit-grid"><label>Название<input className="admin-input" value={rehearsalSubject} onChange={e=>setRehearsalSubject(e.target.value)} autoFocus /></label><label>Дата<input className="admin-input" type="date" value={rehearsalDate} onChange={e=>setRehearsalDate(e.target.value)} /></label><label>Ответственный<input className="admin-input" value={rehearsalResponsible} onChange={e=>setRehearsalResponsible(e.target.value)} /></label><label>Начало<input className="admin-input" type="time" value={rehearsalStart} onChange={e=>setRehearsalStart(e.target.value)} /></label><label>Конец<input className="admin-input" type="time" value={rehearsalEnd} onChange={e=>setRehearsalEnd(e.target.value)} /></label><label className="details-modal__edit-notes">Заметки<textarea className="admin-input" value={rehearsalNotes} onChange={e=>setRehearsalNotes(e.target.value)} placeholder="Заметки к репетиции" /></label><div className="details-modal__edit-participants"><span>Участники</span><PeoplePicker people={people} selected={person=>rehearsalParticipants.includes(person.name)} locked={person=>person.name===creatorName} onToggle={person=>toggleRehearsalParticipant(person.name)} label="Участники репетиции"/></div></div>{rehearsalConflictsLoading&&<p className="rehearsal-conflict-status">Проверяем пересечения…</p>}{visibleRehearsalConflicts.length>0&&<div className="rehearsal-conflict-notice"><div className="rehearsal-conflict-notice-head"><strong>Есть конфликты · {visibleRehearsalConflicts.length}</strong><button type="button" onClick={()=>setRehearsalIgnoredConflictKeys(current=>[...new Set([...current,...visibleRehearsalConflicts.map(conflict=>conflict.key)])])}>Игнорировать все</button></div>{visibleRehearsalConflicts.slice(0,6).map(conflict=><span className="rehearsal-conflict-row" key={conflict.key}><span><b>{conflict.personName}</b> · {conflict.existing.timeStart}–{conflict.existing.timeEnd} · {conflict.existing.title}</span><button type="button" onClick={()=>ignoreRehearsalConflict(conflict.key)}>Игнорировать</button></span>)}</div>}{ignoredRehearsalConflicts.length>0&&<div className="rehearsal-conflict-ignored"><div><strong>Игнорируется · {ignoredRehearsalConflicts.length}</strong><button type="button" onClick={()=>setRehearsalIgnoredConflictKeys(current=>current.filter(key=>!ignoredRehearsalConflicts.some(conflict=>conflict.key===key)))}>Вернуть все</button></div>{ignoredRehearsalConflicts.slice(0,6).map(conflict=><span key={conflict.key}><span><b>{conflict.personName}</b> · {conflict.existing.title}</span><button type="button" onClick={()=>restoreRehearsalConflict(conflict.key)}>Вернуть</button></span>)}</div>}{rehearsalError&&<p className="admin-error">{rehearsalError}</p>}<div className="details-modal__actions"><button type="button" className="admin-secondary" disabled={rehearsalSaving} onClick={()=>{setRehearsalEditing(false);setRehearsalError("")}}>Отмена</button><button type="button" className="details-modal__save" disabled={rehearsalSaving} onClick={()=>void saveRehearsalEdit(details.item)}>{rehearsalSaving?"Сохраняю…":"Сохранить изменения"}</button></div></div>:<EventDetailsContent details={details} lessonDate={details.date ?? selectedDate} creatorId={creatorId} personName={creatorName} onEditRehearsal={beginRehearsalEdit} onDeleteRehearsal={item=>void removeRehearsal(item.id)}/>}</motion.section></motion.div>}</AnimatePresence>, document.body)}
  </main></MotionConfig>;
}
