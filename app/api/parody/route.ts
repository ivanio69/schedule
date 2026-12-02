import { NextRequest, NextResponse } from "next/server";
import { getDatabase } from "@/lib/database";
import { getRoleSessionPerson } from "@/lib/role-session";
import { PARODY_DRAW_ID, personalDrawState, revealParodyDraw, type ParodyDraw } from "@/lib/parody-draw";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", "Vary": "Cookie" } });
async function handle(request: NextRequest) {
  try {
    const person = await getRoleSessionPerson(request, ["user", "headman", "admin"]);
    if (!person) return json({ error: "Войдите в свой аккаунт" }, 401);
    if (request.method === "POST" && request.headers.get("origin") !== request.nextUrl.origin) return json({ error: "Обновите страницу и повторите попытку" }, 403);
    const collection = (await getDatabase()).collection<ParodyDraw>("parody_draws");
    const state = request.method === "POST" ? await revealParodyDraw(collection, person.id) : personalDrawState(await collection.findOne({ _id: PARODY_DRAW_ID }), person.id);
    return json(state, request.method === "POST" && state.state !== "drawn" ? 409 : 200);
  } catch { return json({ error: "Не удалось открыть листок. Попробуйте ещё раз — выбор сохранён, если вытягивание уже произошло." }, 500); }
}
export { handle as GET, handle as POST };
