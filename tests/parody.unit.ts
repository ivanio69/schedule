import assert from "node:assert/strict";
import { createParodyDraw, personalDrawState, adminDrawState } from "../lib/parody-draw";
import { parodyWorkbook } from "../lib/parody-xlsx";
  for (const size of [2, 3, 4, 25, 200]) {
    for (let trial = 0; trial < 30; trial++) {
      const people = Array.from({ length: size }, (_, i) => ({ id: String(i), name: `Участник ${i}` }));
      const draw = createParodyDraw(people);
      assert.equal(new Set(draw.participants.map(p => p.targetId)).size, size);
      assert.ok(draw.participants.every(p => p.id !== p.targetId && p.drawnAt === null));
      assert.deepEqual(personalDrawState(draw, "0"), { state: "ready" });
      assert.deepEqual(adminDrawState(draw), { started: true, total: size, drawn: 0 });
    }
  }
  assert.throws(() => createParodyDraw([{ id: "a", name: "A" }]));
  assert.throws(() => createParodyDraw([{ id: "a", name: "A" }, { id: "a", name: "B" }]));
  assert.deepEqual(personalDrawState(null, "x"), { state: "waiting" });
  const workbook = parodyWorkbook([["Кто", "Кого"], ["=1+1", "Аня & <Ваня>\u0001"]]);
  assert.equal(workbook.readUInt32LE(0), 0x04034b50);
  assert.ok(workbook.includes(Buffer.from('t="inlineStr"')));
  assert.ok(workbook.includes(Buffer.from("Аня &amp; &lt;Ваня&gt;")));
  assert.ok(!workbook.includes(Buffer.from("<f>")));


console.log("Parody unit checks passed: 150 derangements, private DTOs and XLSX encoding");
