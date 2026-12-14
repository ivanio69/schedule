import { NextResponse } from "next/server";
import { listProfileIdentities } from "@/lib/profile-identity-database";
import { getPeople } from "@/lib/database";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const active = await getPeople(true);
    const identities = await listProfileIdentities(active.map(person => person.id));
    const people = active.map(person => ({
      id: person.id,
      name: person.name,
      active: person.active,
      role: person.role,
      createdAt: person.createdAt,
      ...identities.get(person.id),
    }));
    return NextResponse.json({ people }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Failed to load people", error);
    return NextResponse.json({ error: "Не удалось загрузить список группы" }, { status: 500 });
  }
}
