"use client";

import { useState, useEffect } from "react";
import { appendCompanyIdToDetailUrl } from "../lib/bookDetailUrl";

/**
 * SSO 시에는 /sso/go, 아니면 detailLink에 company_id 반영.
 * 호스트별 매핑은 마운트 후에만 반영해 SSR과 첫 페인트를 맞춥니다.
 */
export function useBookDetailHref(detailLink, ssoActive) {
  const [href, setHref] = useState(() => {
    if (ssoActive) return "/sso/go";
    if (!detailLink) return "";
    return appendCompanyIdToDetailUrl(detailLink, { allowHostMap: false });
  });

  useEffect(() => {
    if (ssoActive) {
      setHref("/sso/go");
      return;
    }
    if (detailLink) {
      setHref(appendCompanyIdToDetailUrl(detailLink, { allowHostMap: true }));
    } else {
      setHref("");
    }
  }, [detailLink, ssoActive]);

  return href;
}
