import { randomUUID } from "node:crypto";
import { Binary, MongoServerError } from "mongodb";
import { getDatabase } from "@/lib/database";
import type { ProfileIdentity } from "@/lib/profile-identity";

type IdentityDocument = ProfileIdentity & { _id: string; avatar?: Binary };
const projection = { username: 1, avatarVersion: 1 };
const identities = async () => (await getDatabase()).collection<IdentityDocument>("profile_identities");
let usernameIndex: Promise<string> | undefined;

export async function listProfileIdentities(ids: string[]) {
  if (!ids.length) return new Map<string, ProfileIdentity>();
  const entries = await (await identities()).find({ _id: { $in: ids } }, { projection }).toArray();
  return new Map(entries.map(({ _id, username, avatarVersion }) => [_id, { username, avatarVersion }]));
}

export async function getProfileIdentity(id: string): Promise<ProfileIdentity> {
  const profile = await (await identities()).findOne({ _id: id }, { projection });
  return { username: profile?.username, avatarVersion: profile?.avatarVersion };
}

export async function saveUsername(id: string, username: string) {
  const collection = await identities();
  if (!username) {
    await collection.updateOne({ _id: id }, { $unset: { username: "" } });
    return true;
  }
  usernameIndex ??= collection.createIndex({ username: 1 }, { unique: true, sparse: true }).catch(error => {
    usernameIndex = undefined;
    throw error;
  });
  await usernameIndex;
  try {
    await collection.updateOne({ _id: id }, { $set: { username } }, { upsert: true });
    return true;
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000 && error.keyPattern?.username) return false;
    throw error;
  }
}

export async function saveAvatar(id: string, image: Uint8Array) {
  await (await identities()).updateOne({ _id: id }, {
    $set: { avatar: new Binary(image), avatarVersion: randomUUID() },
  }, { upsert: true });
}

export async function removeAvatar(id: string) {
  await (await identities()).updateOne({ _id: id }, { $unset: { avatar: "", avatarVersion: "" } });
}

export async function getAvatar(id: string, version: string) {
  const db = await getDatabase();
  if (!await db.collection("people").findOne({ id, active: true }, { projection: { _id: 1 } })) return null;
  const profile = await (await identities()).findOne({ _id: id, avatarVersion: version }, { projection: { avatar: 1 } });
  return profile?.avatar?.value() ?? null;
}
