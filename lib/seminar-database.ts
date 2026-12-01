import { randomUUID } from "node:crypto";
import { GridFSBucket, ObjectId } from "mongodb";
import { getDatabase, getPeople } from "@/lib/database";
import type { SeminarEditInput, SeminarInput, SeminarList } from "@/lib/seminars";
import { sendPush } from "@/lib/push";

export async function getSeminars() {
  const db = await getDatabase();
  const [lists, people] = await Promise.all([
    db.collection<SeminarList>("seminars").find({}, { projection: { _id: 0 } }).sort({ subject: 1, createdAt: -1 }).toArray(),
    getPeople(),
  ]);
  const names = new Map(people.map(p => [p.id, p.name]));
  return lists.map(list => ({ ...list, topics: list.topics.map(topic => ({ ...topic,
    studentNames: topic.studentIds.map(id => names.get(id) ?? "Удалённый пользователь"),
  })) }));
}
export async function createSeminar(input: SeminarInput) {
  const list: SeminarList = { subject: input.subject, title: input.title, capacity: input.capacity,
    dateMode: input.dateMode, ...(input.date ? { date: input.date } : {}),
    id: randomUUID(), revision: 0, createdAt: new Date().toISOString(),
    topics: input.topics.map((title, index) => ({ id: randomUUID(), title, studentIds: [],
      ...(input.dateMode === "topics" && input.topicDates[index] ? { date: input.topicDates[index] } : {}) })) };
  await (await getDatabase()).collection<SeminarList>("seminars").insertOne(list);
  return list;
}

export async function deleteSeminar(id: string) {
  const db = await getDatabase();
  const collection = db.collection<SeminarList>("seminars");
  const list = await collection.findOne({ id });
  if (!list) return false;
  const result = await collection.deleteOne({ id });
  if (result.deletedCount !== 1) return false;
  if (list.files?.length) {
    const bucket = new GridFSBucket(db, { bucketName: "seminar_attachments" });
    const cleanup = await Promise.allSettled(list.files.map(file => bucket.delete(new ObjectId(file.id))));
    cleanup.forEach(item => { if (item.status === "rejected") console.error("Failed to clean seminar file", item.reason); });
  }
  return true;
}

// Compare-and-swap protects both capacity and administrator overrides from concurrent writes.
export async function changeSeminar(input: {
  listId: string; topicId: string; action: "claim" | "release" | "assign";
  studentId?: string; studentIds?: string[]; revision?: number;
}) {
  const collection = (await getDatabase()).collection<SeminarList>("seminars");
  for (let attempt = 0; attempt < 5; attempt++) {
    const list = await collection.findOne({ id: input.listId });
    const topic = list?.topics.find(t => t.id === input.topicId);
    if (!list || !topic) return { error: "Список или тема не найдены", status: 404 };
    if (input.action === "assign" && input.revision !== list.revision)
      return { error: "Записи изменились. Проверь участников и повтори сохранение", status: 409 };
    let ids = topic.studentIds;
    if (input.action === "assign") {
      ids = input.studentIds!;
      if (ids.length > list.capacity) return { error: "Превышен лимит участников темы", status: 400 };
    } else if (input.action === "claim") {
      if (ids.includes(input.studentId!)) return { ok: true };
      if (ids.length >= list.capacity) return { error: "Тема уже занята", status: 409 };
      ids = [...ids, input.studentId!];
    } else {
      ids = ids.filter(id => id !== input.studentId);
    }
    if (input.action !== "release") {
      const active = new Set((await getPeople(true)).map(p => p.id));
      if (ids.some(id => !active.has(id))) return { error: "Выбери действующего пользователя", status: 400 };
    }
    const result = await collection.updateOne({ id: list.id, revision: list.revision }, {
      $set: { topics: list.topics.map(t => t.id === topic.id ? { ...t, studentIds: ids } : t) },
      $inc: { revision: 1 },
    });
    if(result.modifiedCount){if(input.action==="claim"&&topic.studentIds.length){const p=(await getPeople()).find(x=>x.id===input.studentId);await sendPush(topic.studentIds,"seminarParticipants",{title:"Новый участник семинара",body:`${p?.name??"Кто-то"} присоединился к теме «${topic.title}»`,url:"/seminars"})}return{ok:true};}
  }
  return { error: "Записи изменились. Попробуй ещё раз", status: 409 };
}

// Preserve bookings by stable topic ID; reject stale edits instead of overwriting claims.
export async function editSeminar(input: SeminarEditInput) {
  const collection = (await getDatabase()).collection<SeminarList>("seminars");
  const list = await collection.findOne({ id: input.listId });
  if (!list) return { error: "Семинар не найден", status: 404 };
  const conflict = { error: "Семинар или записи изменились. Открой редактирование заново", status: 409 };
  if (list.revision !== input.revision) return conflict;
  const existing = new Map(list.topics.map(topic => [topic.id, topic]));
  if (input.topics.some(topic => topic.id !== undefined && !existing.has(topic.id)))
    return { error: "Тема не принадлежит этому семинару", status: 400 };
  const retained = new Set(input.topics.map(topic => topic.id));
  if (list.topics.some(topic => !retained.has(topic.id) && topic.studentIds.length))
    return { error: "Сначала освободи места в теме, которую хочешь удалить", status: 400 };
  if (list.topics.some(topic => topic.studentIds.length > input.capacity))
    return { error: "Лимит меньше числа записавшихся участников", status: 400 };
  const topics = input.topics.map(topic => ({
    id: topic.id ?? randomUUID(), title: topic.title,
    ...(input.dateMode === "topics" && topic.date ? { date: topic.date } : {}),
    studentIds: topic.id ? existing.get(topic.id)!.studentIds : [],
  }));
  const result = await collection.updateOne({ id: list.id, revision: input.revision }, {
    $set: { subject: input.subject, title: input.title, capacity: input.capacity, dateMode: input.dateMode, date: input.date ?? "", topics },
    $inc: { revision: 1 },
  });
  return result.modifiedCount ? { ok: true } : conflict;
}
