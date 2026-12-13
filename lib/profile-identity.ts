import type { PersonRole } from "@/lib/people";

export type ProfileIdentity = { username?: string; avatarVersion?: string };
export type DirectoryPerson = ProfileIdentity & { id: string; name: string; active?: boolean; role?: PersonRole };
export const profileAvatarLimit = 3 * 1024 * 1024;

export function normalizeUsername(value: string) {
  return value.trim().replace(/^@/, "").toLowerCase();
}

export function validUsername(value: string) {
  return /^[a-z0-9_]{3,24}$/.test(value);
}

export function matchesPerson(person: DirectoryPerson, query: string) {
  const search = query.trim().toLocaleLowerCase("ru");
  if (search.startsWith("@")) return Boolean(person.username?.includes(search.slice(1)));
  return person.name.toLocaleLowerCase("ru").includes(search) || Boolean(person.username?.includes(search));
}

export function avatarUrl(id: string, version: string) {
  return "/api/profile/identity?" + new URLSearchParams({ avatar: id, v: version });
}
