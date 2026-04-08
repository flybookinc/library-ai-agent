/**
 * 책 상세 URL에 company_id 쿼리를 붙입니다.
 *
 * 환경 변수:
 * - NEXT_PUBLIC_BOOK_DETAIL_COMPANY_ID: 모든 도메인에 동일하게 적용 (빌드 시 고정)
 * - NEXT_PUBLIC_BOOK_DETAIL_COMPANY_MAP: JSON. 호스트명 → company_id (클라이언트에서만 적용)
 *   예: {"localhost":"12","library-ai.example.com":"34"} — 키 "*" 는 기본값 폴백
 *
 * flybook.kr 이 아닌 상세 URL에는 파라미터를 붙이지 않습니다.
 */

function resolveBookDetailCompanyId(opts = { allowHostMap: true }) {
  const fromEnv = process.env.NEXT_PUBLIC_BOOK_DETAIL_COMPANY_ID;
  if (fromEnv != null && String(fromEnv).trim() !== "") {
    return String(fromEnv).trim();
  }

  if (
    opts.allowHostMap &&
    typeof window !== "undefined" &&
    process.env.NEXT_PUBLIC_BOOK_DETAIL_COMPANY_MAP
  ) {
    try {
      const map = JSON.parse(process.env.NEXT_PUBLIC_BOOK_DETAIL_COMPANY_MAP);
      const host = window.location.hostname;
      const id = map[host] ?? map["*"];
      if (id != null && String(id).trim() !== "") return String(id).trim();
    } catch {
      return null;
    }
  }

  return null;
}

/**
 * @param {string} href
 * @param {{ allowHostMap?: boolean }} [opts]
 * @returns {string}
 */
export function appendCompanyIdToDetailUrl(href, opts = { allowHostMap: true }) {
  if (!href || href === "/sso/go") return href;

  const companyId = resolveBookDetailCompanyId(opts);
  if (!companyId) return href;

  try {
    const base =
      href.startsWith("http://") || href.startsWith("https://")
        ? href
        : `https://www.flybook.kr${href.startsWith("/") ? "" : "/"}${href}`;
    const u = new URL(base);
    if (!u.hostname.endsWith("flybook.kr")) return href;
    if (u.searchParams.has("company_id")) return href;
    u.searchParams.set("company_id", companyId);
    return u.toString();
  } catch {
    return href;
  }
}
