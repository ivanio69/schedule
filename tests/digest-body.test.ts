import assert from "node:assert/strict";
import { test } from "node:test";
import { digestBody, digestTargetDate, type DigestEvent } from "../lib/digest-body";

const lesson: DigestEvent = { kind: "lesson", title: "Режиссура", start: "09:00", end: "10:30" };
const exam: DigestEvent = { kind: "exam", title: "История", start: "11:00", end: "12:30" };
const credit: DigestEvent = { kind: "credit", title: "Философия", start: "15:00", end: "16:00" };
const rehearsal: DigestEvent = { kind: "rehearsal", title: "Показ", start: "16:30", end: "18:00" };

test("morning and evening digests select the existing today/tomorrow dates", () => {
  assert.equal(digestTargetDate("morning", "2026-12-31"), "2026-12-31");
  assert.equal(digestTargetDate("evening", "2026-12-31"), "2027-01-01");
});

test("an exam-only morning digest leads with the exam, not a no-classes notice", () => {
  assert.equal(digestBody("morning", [exam]), "Сегодня экзамен «История» в 11:00. Освободишься в 12:30.");
});

test("an evening digest puts both assessments before classes and uses the latest end", () => {
  const body = digestBody("evening", [lesson, exam, credit]);
  assert.match(body, /^Завтра экзамен «История» в 11:00\. Зачёт «Философия» в 15:00\./);
  assert.match(body, /Завтра 1 пара, начало в 09:00/);
  assert.match(body, /Освободишься в 16:00\.$/);
  assert.match(digestBody("evening", [credit, rehearsal]), /Освободишься в 18:00\.$/);
});

test("regular and empty days preserve their summaries", () => {
  assert.equal(digestBody("morning", []), "Сегодня пар нет.");
  assert.equal(digestBody("morning", [lesson, rehearsal]), "Сегодня 1 пара, начало в 09:00. репетиция «Показ» в 16:30. освободишься в 18:00.");
});

test("an assessment still counts when a later class is cancelled", () => {
  const cancelled: DigestEvent = { ...lesson, title: "Отменена: Режиссура", start: "18:00", end: "19:30", cancelled: true };
  const body = digestBody("morning", [exam, cancelled]);
  assert.match(body, /Одна пара отменена — Режиссура/);
  assert.match(body, /Освободишься в 12:30\.$/);
});

test("busy days retain the first assessment and the finish time within 320 characters", () => {
  const busy = Array.from({ length: 10 }, () => ({ ...rehearsal, title: "Длинное название репетиции ".repeat(6) }));
  const body = digestBody("morning", [exam, ...busy]);
  assert.ok(body.length <= 320);
  assert.match(body, /^Сегодня экзамен «История» в 11:00\./);
  assert.match(body, /… Освободишься в 18:00\.$/);
});
