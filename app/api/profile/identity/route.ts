import sharp from "sharp";
import { NextRequest, NextResponse } from "next/server";
import { getRoleSessionPerson } from "@/lib/role-session";
import { getAvatar, getProfileIdentity, removeAvatar, saveAvatar, saveUsername } from "@/lib/profile-identity-database";
import { normalizeUsername, profileAvatarLimit, validUsername } from "@/lib/profile-identity";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const formats = new Set(["jpeg", "png", "webp", "heif", "avif", "gif"]);
const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status, headers });

async function withOwner(request: NextRequest, action: (id: string) => Promise<Response>) {
  try {
    const person = await getRoleSessionPerson(request, ["user", "headman", "admin"]);
    return person ? await action(person.id) : fail("Требуется вход", 401);
  } catch (error) {
    console.error("Profile identity request failed", error);
    return fail("Не удалось обновить профиль", 500);
  }
}

const readIdentity = async (id: string) => NextResponse.json(await getProfileIdentity(id), { headers });

export async function GET(request: NextRequest) {
  return withOwner(request, async owner => {
    const id = request.nextUrl.searchParams.get("avatar");
    if (id === null) return readIdentity(owner);
    const version = request.nextUrl.searchParams.get("v");
    if (!id || id.length > 127 || !version || !/^[a-f0-9-]{36}$/.test(version)) return fail("Фото не найдено", 404);
    const avatar = await getAvatar(id, version);
    if (!avatar) return fail("Фото не найдено", 404);
    return new Response(new Uint8Array(avatar), { headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    } });
  });
}

export async function PATCH(request: NextRequest) {
  return withOwner(request, async id => {
    const input = await request.json().catch(() => null);
    if (typeof input?.username !== "string" || input.username.length > 64) return fail("Некорректное имя пользователя", 400);
    const username = normalizeUsername(input.username);
    if (input.username.trim() && !validUsername(username)) return fail("Используйте 3–24 латинские буквы, цифры или знак _", 400);
    if (!await saveUsername(id, username)) return fail("Это имя пользователя уже занято", 409);
    return readIdentity(id);
  });
}

export async function PUT(request: NextRequest) {
  return withOwner(request, async id => {
    if (Number(request.headers.get("content-length")) > profileAvatarLimit) return fail("Фото должно быть до 3 МБ", 413);
    const reader = request.body?.getReader();
    if (!reader) return fail("Выберите изображение", 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > profileAvatarLimit) {
        await reader.cancel();
        return fail("Фото должно быть до 3 МБ", 413);
      }
      chunks.push(value);
    }
    let pixels: Buffer;
    try {
      const image = sharp(Buffer.concat(chunks, size), { limitInputPixels: 40_000_000 });
      const { format, width, height } = await image.metadata();
      if (!format || !formats.has(format) || !width || !height) return fail("Выберите файл изображения", 415);
      pixels = await image.autoOrient().resize(256, 256, { fit: "cover" }).webp({ quality: 82 }).toBuffer();
    } catch {
      return fail("Не удалось прочитать изображение. Попробуйте JPG, PNG или WebP", 415);
    }
    await saveAvatar(id, pixels);
    return readIdentity(id);
  });
}

export async function DELETE(request: NextRequest) {
  return withOwner(request, async id => {
    await removeAvatar(id);
    return readIdentity(id);
  });
}
