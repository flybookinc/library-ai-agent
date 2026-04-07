import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { BOOKERS_SSO_COOKIE, parseSsoCookiePayload } from "@/lib/bookersSso";

export async function GET() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(BOOKERS_SSO_COOKIE)?.value;
  const session = parseSsoCookiePayload(raw);

  return NextResponse.json({ active: !!session });
}
