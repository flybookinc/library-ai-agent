/** Bookers dev SSO — shared constants and helpers */

export const BOOKERS_LOGIN_SSO_URL =
  "https://devwww.bookers.life/front/home/loginSso.do";

export const BOOKERS_SSO_COOKIE = "bookers_sso";

/** 테스트: loginSso.do requestBookCode 고정값 (운영 시 책별로 교체) */
export const BOOKERS_TEST_REQUEST_BOOK_CODE = "UCM0000164845";

/** @param {string} value */
export function escapeHtmlAttr(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * @param {string} raw cookie value
 * @returns {{ requestCode: string, requestId: string, requestName: string } | null}
 */
export function parseSsoCookiePayload(raw) {
  if (!raw) return null;
  try {
    const o = JSON.parse(decodeURIComponent(raw));
    if (
      typeof o?.requestCode === "string" &&
      o.requestCode.trim() &&
      typeof o?.requestId === "string" &&
      o.requestId.trim()
    ) {
      return {
        requestCode: o.requestCode.trim(),
        requestId: o.requestId.trim(),
        requestName: typeof o.requestName === "string" ? o.requestName : "",
      };
    }
  } catch {
    return null;
  }
  return null;
}
