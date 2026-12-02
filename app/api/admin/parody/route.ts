import { NextRequest, NextResponse } from "next/server";
import { getDatabase, getPeople } from "@/lib/database";
import { getRoleSessionPerson } from "@/lib/role-session";
import { adminDrawState, createParodyDraw, PARODY_DRAW_ID, type ParodyDraw } from "@/lib/parody-draw";
import { parodyWorkbook } from "@/lib/parody-xlsx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", "Vary": "Cookie" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
async function handle(request: NextRequest) {
  try {
    if (!await getRoleSessionPerson(request, ["admin"])) return json({ error: "Нет доступа" }, 403);
    if (request.method === "POST" && request.headers.get("origin") !== request.nextUrl.origin) return json({ error: "Обновите страницу и повторите попытку" }, 403);
    const collection = (await getDatabase()).collection<ParodyDraw>("parody_draws");
    const draw = await collection.findOne({ _id: PARODY_DRAW_ID });
    if (request.method === "GET") {
      if (request.nextUrl.searchParams.get("export") === "xlsx") {
        if (!draw) return json({ error: "Жеребьёвка ещё не запущена" }, 409);
        const rows = [["Кто вытянул", "Кого пародирует", "Статус"], ...draw.participants.map(p => [p.name, p.drawnAt ? p.targetName : "", p.drawnAt ? "Листок вытянут" : "Ещё не вытянул"])];
        return new NextResponse(new Uint8Array(parodyWorkbook(rows)), { headers: { ...headers, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="parody-draw.xlsx"', "X-Content-Type-Options": "nosniff" } });
      }
      // No assignments, IDs of targets, or individual participation status in this response.
      return json(draw ? adminDrawState(draw) : { started: false, people: (await getPeople(true)).map(p => ({ id: p.id, name: p.name })) });
    }
    if (draw) return json({ error: "Жеребьёвка уже запущена. Изменить её нельзя." }, 409);
    const body = await request.json().catch(() => null);
    if (!Array.isArray(body?.participantIds) || body.participantIds.length < 2 || body.participantIds.length > 200 || body.participantIds.some((id: unknown) => typeof id !== "string") || new Set(body.participantIds).size !== body.participantIds.length) return json({ error: "Выберите от 2 до 200 участников без повторов" }, 400);
    const people = await getPeople(true);
    const selected = people.filter(p => body.participantIds.includes(p.id));
    if (selected.length !== body.participantIds.length) return json({ error: "Состав пользователей изменился. Обновите страницу." }, 409);
    const created = createParodyDraw(selected.map(p => ({ id: p.id, name: p.name })));
    try { await collection.insertOne(created); }
    catch (error) { if ((error as { code?: number }).code === 11000) return json({ error: "Жеребьёвка уже запущена. Обновите страницу." }, 409); throw error; }
    return json(adminDrawState(created), 201);
  } catch { return json({ error: "Не удалось загрузить жеребьёвку. Попробуйте снова." }, 500); }
}
export { handle as GET, handle as POST };
