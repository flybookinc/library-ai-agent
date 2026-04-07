import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  BOOKERS_LOGIN_SSO_URL,
  BOOKERS_SSO_COOKIE,
  BOOKERS_TEST_REQUEST_BOOK_CODE,
  escapeHtmlAttr,
  parseSsoCookiePayload,
} from "@/lib/bookersSso";

/** Bookers loginSso.do 로 전송하는 필드만 (POST body) */
const BOOKERS_SSO_POST_FIELDS = ["requestCode", "requestId", "requestBookCode"];

export async function GET() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(BOOKERS_SSO_COOKIE)?.value;
  const session = parseSsoCookiePayload(raw);

  if (!session) {
    return NextResponse.json(
      {
        error:
          "Bookers SSO session not found. POST / with requestCode & requestId first.",
      },
      { status: 400 },
    );
  }

  const fieldValues = {
    requestCode: session.requestCode,
    requestId: session.requestId,
    requestBookCode: BOOKERS_TEST_REQUEST_BOOK_CODE,
  };

  const inputs = BOOKERS_SSO_POST_FIELDS.map(
    (name) =>
      `<input type="hidden" name="${name}" value="${escapeHtmlAttr(fieldValues[name])}" />`,
  ).join("\n");

  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Redirecting…</title>
</head>
<body>
<form id="sso" method="post" action="${escapeHtmlAttr(BOOKERS_LOGIN_SSO_URL)}">
${inputs}
</form>
<script>
document.getElementById("sso").submit();
</script>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
