import { randomInt } from "node:crypto";
import type { Collection } from "mongodb";

export const PARODY_DRAW_ID = "acting-parody-2026";
export type DrawParticipant = { id: string; name: string; targetId: string; targetName: string; drawnAt: string | null };
export type ParodyDraw = { _id: string; createdAt: string; participants: DrawParticipant[] };

// Rejection sampling gives each derangement equal probability, including several disjoint cycles.
export function createParodyDraw(people: { id: string; name: string }[]): ParodyDraw {
  if (people.length < 2 || people.length > 200 || new Set(people.map(p => p.id)).size !== people.length) throw new Error("Проверьте состав участников (от 2 до 200 человек)");
  let targets: typeof people;
  do {
    targets = [...people];
    for (let i = targets.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [targets[i], targets[j]] = [targets[j], targets[i]];
    }
  } while (targets.some((p, i) => p.id === people[i].id));
  return { _id: PARODY_DRAW_ID, createdAt: new Date().toISOString(), participants: people.map((p, i) => ({ ...p, targetId: targets[i].id, targetName: targets[i].name, drawnAt: null })) };
}

export function personalDrawState(draw: ParodyDraw | null, personId: string) {
  if (!draw) return { state: "waiting" as const };
  const own = draw.participants.find(p => p.id === personId);
  if (!own) return { state: "excluded" as const };
  return own.drawnAt ? { state: "drawn" as const, name: own.targetName } : { state: "ready" as const };
}

export function adminDrawState(draw: ParodyDraw | null) {
  return draw ? { started: true, total: draw.participants.length, drawn: draw.participants.filter(p => p.drawnAt).length } : { started: false };
}

export async function revealParodyDraw(collection: Collection<ParodyDraw>, personId: string) {
  // One atomic update: concurrent clicks, retries and different devices reveal the same immutable name.
  await collection.updateOne({ _id: PARODY_DRAW_ID, participants: { $elemMatch: { id: personId, drawnAt: null } } }, { $set: { "participants.$.drawnAt": new Date().toISOString() } });
  return personalDrawState(await collection.findOne({ _id: PARODY_DRAW_ID }), personId);
}
