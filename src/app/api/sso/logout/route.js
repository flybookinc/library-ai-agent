import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { BOOKERS_SSO_COOKIE } from "@/lib/bookersSso";

/** HttpOnly SSO 쿠키 삭제 — 클라이언트 JS로는 지울 수 없음 */
export async function POST() {
  const cookieStore = await cookies();
  cookieStore.delete(BOOKERS_SSO_COOKIE);
  return NextResponse.json({ ok: true });
}
