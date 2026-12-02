import assert from "node:assert/strict";
import { MongoMemoryServer } from "mongodb-memory-server";
import { NextRequest } from "next/server";
import { PARODY_DRAW_ID } from "../lib/parody-draw";

async function main() {
  const mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB = "parody_test";
  process.env.AUTH_SESSION_SECRET = "parody-test-only";
  const { getDatabase } = await import("../lib/database");
  const { default: connection } = await import("../lib/mongodb");
  const { createAuthSessionToken } = await import("../lib/auth-session");
  const user = await import("../app/api/parody/route");
  const admin = await import("../app/api/admin/parody/route");
  const db = await getDatabase();
  const people = ["admin", "a", "b", "c", "outside", "headman", "inactive"].map(id => ({ id, name: `Имя ${id}`, active: id !== "inactive", role: ["admin", "inactive"].includes(id) ? "admin" : id === "headman" ? "headman" : "user" }));
  await db.collection("people").insertMany(people);
  function req(method: "GET" | "POST", id: string | null, body?: unknown, query = "", origin = "http://localhost") {
    const role = id === "admin" || id === "inactive" ? "admin" : id === "headman" ? "headman" : "user";
    return new NextRequest("http://localhost/api/parody" + query, { method, headers: { Origin: origin, ...(id ? { Cookie: `schedule_auth=${createAuthSessionToken(id, role)}` } : {}), "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  }
  try {
    assert.equal((await user.GET(req("GET", null))).status, 401);
    assert.equal((await user.POST(req("POST", "a", {}, "", "https://evil.example"))).status, 403);
    assert.equal((await admin.GET(req("GET", "a", undefined, "?export=xlsx"))).status, 403);
    assert.equal((await admin.GET(req("GET", "headman"))).status, 403);
    assert.equal((await admin.POST(req("POST", "inactive", { participantIds: ["a", "b"] }))).status, 403);
    assert.deepEqual(await (await user.GET(req("GET", "a"))).json(), { state: "waiting" });
    assert.equal((await admin.POST(req("POST", "admin", { participantIds: ["a", "a"] }))).status, 400);
    assert.equal((await admin.POST(req("POST", "admin", { participantIds: ["a", "missing"] }))).status, 409);
    const launches = await Promise.all(Array.from({ length: 5 }, () => admin.POST(req("POST", "admin", { participantIds: ["admin", "a", "b", "c"] }))));
    assert.equal(launches.filter(r => r.status === 201).length, 1);
    assert.ok(launches.every(r => r.status === 201 || r.status === 409));
    assert.deepEqual(await (await admin.GET(req("GET", "admin"))).json(), { started: true, total: 4, drawn: 0 });
    assert.deepEqual(await (await user.GET(req("GET", "outside"))).json(), { state: "excluded" });
    assert.equal((await user.POST(req("POST", "outside"))).status, 409);
    // Supplied owner/target IDs cannot impersonate another participant or alter the draw.
    const reveals = await Promise.all(Array.from({ length: 12 }, () => user.POST(req("POST", "a", { personId: "b", targetId: "c" }))));
    const states = await Promise.all(reveals.map(r => r.json()));
    assert.ok(states.every(s => s.state === "drawn" && s.name === states[0].name));
    assert.notEqual(states[0].name, "Имя a");
    assert.deepEqual(await (await user.GET(req("GET", "b"))).json(), { state: "ready" });
    const saved = await db.collection("parody_draws").findOne({ _id: PARODY_DRAW_ID as never });
    assert.equal(saved!.participants.filter((p: { drawnAt: string | null }) => p.drawnAt).length, 1);
    assert.deepEqual(await (await admin.GET(req("GET", "admin"))).json(), { started: true, total: 4, drawn: 1 });
    const exportResponse = await admin.GET(req("GET", "admin", undefined, "?export=xlsx"));
    assert.equal(exportResponse.headers.get("content-disposition"), 'attachment; filename="parody-draw.xlsx"');
    assert.match(exportResponse.headers.get("cache-control")!, /private, no-store/);
    const bytes = Buffer.from(await exportResponse.arrayBuffer());
    assert.ok(bytes.includes(Buffer.from("Ещё не вытянул")));
    assert.ok(bytes.includes(Buffer.from(states[0].name)));
    const timestamp = saved!.participants.find((p: { id: string }) => p.id === "a").drawnAt;
    await user.POST(req("POST", "a"));
    const after = await db.collection("parody_draws").findOne({ _id: PARODY_DRAW_ID as never });
    assert.deepEqual(after, saved);
    assert.ok(timestamp);
    await Promise.all(["admin", "b", "c"].map(id => user.POST(req("POST", id))));
    assert.deepEqual(await (await admin.GET(req("GET", "admin"))).json(), { started: true, total: 4, drawn: 4 });
    await db.collection("people").updateOne({ id: "a" }, { $set: { role: "admin" } });
    assert.equal((await admin.GET(req("GET", "a"))).status, 200);
    await db.collection("people").updateOne({ id: "a" }, { $set: { active: false } });
    assert.equal((await user.GET(req("GET", "a"))).status, 401);
    console.log("Parody: randomness, concurrent launch/reveal, immutable results, role checks, privacy and XLSX passed");
  } finally { await (await connection).close(); await mongo.stop(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
