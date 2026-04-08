import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { BOOKERS_SSO_COOKIE } from "@/lib/bookersSso";

/** HttpOnly SSO 쿠키 삭제 — 클라이언트 JS로는 지울 수 없음 */
async function clearSsoCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(BOOKERS_SSO_COOKIE);
  return NextResponse.json({ ok: true });
}

/** 링크/주소창에서도 로그아웃 가능하도록 GET 지원 */
export async function GET() {
  return clearSsoCookie();
}

/** 기존 클라이언트 호환을 위해 POST도 유지 */
export async function POST() {
  return clearSsoCookie();
}
