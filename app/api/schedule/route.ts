import { getAssessments } from "@/lib/assessment-database";
import { NextResponse } from "next/server";
import { getIndividualLessons, getPeople, getProfileSettings, getRehearsals, getSchedule } from "@/lib/database";
import { filterScheduleByChinaMode } from "@/lib/schedule";
import { validAssessmentDate } from "@/lib/assessments";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const date = url.searchParams.get("date");
    const through = url.searchParams.get("through");
    if (through !== null && (!validAssessmentDate(date) || !validAssessmentDate(through) || through < date || Date.parse(through) - Date.parse(date) > 6 * 86400000)) {
      return NextResponse.json({ error: "Выберите период не длиннее недели" }, { status: 400 });
    }
    const personId = url.searchParams.get("personId");
    const [schedule, profile, rehearsals, individualLessons, assessments] = await Promise.all([
      getSchedule(),
      personId ? getProfileSettings(personId) : null,
      date ? getRehearsals(date, through ?? undefined) : [],
      date ? getIndividualLessons(undefined, date, through ?? undefined) : [],
      getAssessments(),
    ]);
    const visibleSchedule = filterScheduleByChinaMode(schedule, profile?.chinaMode === true);
    const people = individualLessons.length ? await getPeople() : [];
    const names = new Map(people.map((person) => [person.id, person.name]));
    const individual = individualLessons.map((lesson) => ({
      ...lesson,
      personName: names.get(lesson.personId) ?? "Профиль не найден",
    }));
    return NextResponse.json({ schedule: visibleSchedule, rehearsals, individualLessons: individual, assessments }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to load schedule", error);
    return NextResponse.json({ error: "Не удалось загрузить расписание" }, { status: 500 });
  }
}
