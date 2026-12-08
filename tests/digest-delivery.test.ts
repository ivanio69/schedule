import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import ts from "typescript";
import * as body from "../lib/digest-body";
import * as settings from "../lib/digest-settings";

function load<T>(file: string, modules: Record<string, unknown>) {
  const source = readFileSync(new URL(`../lib/${file}.ts`, import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: (name: string) => {
      if (!(name in modules)) throw new Error(`Unexpected dependency: ${name}`);
      return modules[name];
    },
    console,
  });
  return exports as T;
}

test("delivery reads the correct dates once and only sends to opted-in recipients", async () => {
  const assessmentReads: string[] = [];
  const deliveries: Array<{ person: string; title: string; body: string }> = [];
  const people = [{ id: "a" }, { id: "b" }, { id: "off" }];
  const profiles = people.slice(0, 2).map(person => ({
    personId: person.id,
    digestSettings: { timeZone: "UTC", morningEnabled: true, morningTime: "08:00", eveningEnabled: true, eveningTime: "11:00" },
  }));
  const db = { collection: (name: string) => ({
    find: ({ date }: { date?: string }) => ({ toArray: async () => {
      if (name === "profile_settings") return profiles;
      assert.equal(name, "assessments");
      assert.ok(date);
      assessmentReads.push(date);
      return date === "2026-12-08"
        ? [{ kind: "exam", subject: "История", timeStart: "09:00", timeEnd: "11:00" }]
        : [{ kind: "credit", subject: "Философия", timeStart: "13:00", timeEnd: "15:00" }];
    }}),
    updateOne: async () => ({ upsertedCount: 1 }),
  }) };
  const database = {
    getDatabase: async () => db,
    getPeople: async () => people,
    getSchedule: async () => ({}),
    getIndividualLessons: async () => [],
    getRehearsals: async () => [],
  };
  const { runDigestDelivery } = load<typeof import("../lib/digest")>("digest", {
    "@/lib/database": database,
    "@/lib/assessment-database": load("assessment-database", { "./database": database }),
    "@/lib/schedule": { getOccurrences: () => [] },
    "@/lib/rehearsals": {},
    "@/lib/digest-body": body,
    "@/lib/digest-settings": settings,
    "@/lib/push": { sendPush: async ([person]: string[], _: null, message: { title: string; body: string }) => {
      deliveries.push({ person, ...message });
      return { sent: 1, failed: 0, subscriptions: 1 };
    }},
  });

  const result = await runDigestDelivery(new Date("2026-12-08T11:00:00Z"));
  assert.equal(result.sent, 4);
  assert.deepEqual(assessmentReads, ["2026-12-08", "2026-12-09"]);
  assert.deepEqual(deliveries.map(item => item.person), ["a", "a", "b", "b"]);
  for (const [index, item] of deliveries.entries()) {
    if (index % 2 === 0) {
      assert.equal(item.title, "Доброе утро");
      assert.equal(item.body, "Сегодня экзамен «История» в 09:00. Освободишься в 11:00.");
    } else {
      assert.equal(item.title, "Добрый вечер");
      assert.equal(item.body, "Завтра зачёт «Философия» в 13:00. Освободишься в 15:00.");
    }
  }
});
