import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../lib/push.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
const payload = { title: "Пара отменена", body: "Сегодня", url: "/schedule" };
const subscription = (id) => ({ personId: id, endpoint: `https://push.example/${id}`, keys: { auth: id, p256dh: id }, updatedAt: "2026-12-01" });

function setup({ subs = [], profiles = [], send = async () => {}, cleanup = async () => {}, configured = true } = {}) {
  const calls = [], deleted = [], logs = [];
  const exports = {};
  const db = { collection: (name) => ({
    find: (query) => ({ toArray: async () => (name === "profile_settings" ? profiles : subs).filter(row => query.personId.$in.includes(row.personId)) }),
    deleteOne: async (filter) => { deleted.push(filter); await cleanup(filter); },
  }) };
  vm.runInNewContext(compiled, {
    exports,
    require: (name) => {
      if (name === "@/lib/database") return { getDatabase: async () => db };
      if (name === "web-push") return { setVapidDetails() {}, sendNotification: async (...args) => { calls.push(args); await send(...args); } };
      throw new Error(`Unexpected dependency: ${name}`);
    },
    process: { env: configured ? { NEXT_PUBLIC_VAPID_PUBLIC_KEY: "test", VAPID_PRIVATE_KEY: "test" } : {} },
    console: Object.fromEntries(["error", "warn", "info"].map(level => [level, (...args) => logs.push(args)])),
  });
  return { sendPush: exports.sendPush, calls, deleted, logs };
}

test("dispatches devices concurrently and waits for provider acceptance", async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const state = setup({ subs: [subscription("a"), subscription("b")], send: () => gate });
  let finished = false;
  const delivery = state.sendPush(["a", "b"], null, payload).then(value => { finished = true; return value; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.calls.length, 2);
  assert.equal(finished, false);
  release();
  const result = await delivery;
  assert.equal(result.sent, 2);
  for (const [, body, options] of state.calls) {
    assert.deepEqual(JSON.parse(body), payload);
    assert.equal(options.urgency, "high");
    assert.equal(options.TTL, 3600);
    assert.equal(options.timeout, 10000);
  }
});

test("honours category opt-out without suppressing other users", async () => {
  const state = setup({ subs: [subscription("a"), subscription("b")], profiles: [{ personId: "a", notificationPreferences: { seminars: false } }] });
  const result = await state.sendPush(["a", "b"], "seminars", payload);
  assert.equal(result.sent, 1);
  assert.equal(state.calls[0][0].endpoint, subscription("b").endpoint);
  assert.equal((await state.sendPush(["a"], null, payload)).sent, 1);
});

test("removes only expired subscriptions and isolates provider failures", async () => {
  const subs = [subscription("a"), subscription("b"), subscription("c"), subscription("d")];
  const state = setup({ subs, send: async ({ endpoint }) => {
    const statusCode = endpoint.endsWith("a") ? 410 : endpoint.endsWith("b") ? 404 : endpoint.endsWith("c") ? 503 : 0;
    if (statusCode) throw { statusCode, body: "sensitive provider response" };
  } });
  const result = await state.sendPush(["a", "b", "c", "d"], null, payload);
  assert.equal(result.sent, 1);
  assert.equal(result.failed, 3);
  assert.equal(state.deleted.length, 2);
  assert.equal(state.deleted[0].updatedAt, subs[0].updatedAt);
  assert.deepEqual(state.deleted[0].keys, subs[0].keys);
  const logs = JSON.stringify(state.logs);
  assert.equal(logs.includes("sensitive provider response"), false);
  assert.equal(logs.includes("https://push.example"), false);
  assert.equal(logs.includes(payload.title), false);
});

test("failed cleanup cannot reject the whole delivery", async () => {
  const state = setup({ subs: [subscription("a")], send: async () => { throw { statusCode: 410 }; }, cleanup: async () => { throw new Error("DB unavailable"); } });
  assert.equal((await state.sendPush(["a"], null, payload)).failed, 1);
});

test("missing VAPID configuration is logged without sending", async () => {
  const state = setup({ configured: false });
  assert.equal((await state.sendPush(["a"], null, payload)).sent, 0);
  assert.equal(state.calls.length, 0);
  assert.match(JSON.stringify(state.logs), /VAPID/);
});
