import { NextResponse } from "next/server";
import { BOOKERS_SSO_COOKIE } from "@/lib/bookersSso";

/**
 * POST / 는 app/page.js 와 같은 세그먼트에 route.js 를 둘 수 없어
 * SSO 세션 저장(쿠키)만 미들웨어에서 처리합니다. GET / 는 그대로 통과합니다.
 *
 * 세션 쿠키: Max-Age/Expires 없음 → 브라우저를 종료하면 일반적으로 제거됨
 * (Chrome 설정에 따라 세션 복원 시 유지될 수 있음)
 */
export async function middleware(request) {
  if (request.nextUrl.pathname !== "/") {
    return NextResponse.next();
  }

  if (request.method !== "POST") {
    return NextResponse.next();
  }

  const contentType = request.headers.get("content-type") || "";
  if (!contentType.includes("application/x-www-form-urlencoded")) {
    return NextResponse.json(
      {
        error: "Content-Type must be application/x-www-form-urlencoded",
      },
      { status: 400 }
    );
  }

  let bodyText;
  try {
    bodyText = await request.text();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const params = new URLSearchParams(bodyText);
  const requestCode = params.get("requestCode")?.trim();
  const requestId = params.get("requestId")?.trim();

  if (!requestCode || !requestId) {
    return NextResponse.json(
      { error: "requestCode and requestId are required" },
      { status: 400 }
    );
  }

  const nameFromBody = (params.get("requestName") ?? "").trim();
  const requestName =
    nameFromBody || (process.env.BOOKERS_DEFAULT_REQUEST_NAME ?? "").trim();

  const payload = { requestCode, requestId, requestName };
  const cookieValue = encodeURIComponent(JSON.stringify(payload));

  const secure = process.env.NODE_ENV === "production";
  const parts = [
    `${BOOKERS_SSO_COOKIE}=${cookieValue}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (secure) parts.push("Secure");

  const url = new URL("/", request.url);
  const res = NextResponse.redirect(url, 303);
  res.headers.set("Set-Cookie", parts.join("; "));
  return res;
}

export const config = {
  matcher: ["/"],
};
