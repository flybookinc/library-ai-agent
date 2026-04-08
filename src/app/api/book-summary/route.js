import { NextResponse } from "next/server";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const bookId = searchParams.get("bookId");

  if (!bookId) {
    return NextResponse.json({ ok: false, error: "Missing bookId" }, { status: 400 });
  }

  const upstreamUrl = `https://www.flybook.kr/book/${encodeURIComponent(bookId)}/summary`;

  const upstream = await fetch(upstreamUrl, {
    // Keep it simple; cookies/auth not expected for summary pages
    headers: {
      "User-Agent": "flybook-ai-book-recommender/summary-proxy",
    },
    cache: "no-store",
  });

  const html = await upstream.text();

  if (!upstream.ok) {
    return new NextResponse(html, {
      status: upstream.status,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  }

  // Ensure relative assets/links resolve to flybook.kr
  const baseTag = `<base href="https://www.flybook.kr/" />`;
  const patched = html.includes("<head>")
    ? html.replace("<head>", `<head>${baseTag}`)
    : `<!doctype html><html><head>${baseTag}</head><body>${html}</body></html>`;

  return new NextResponse(patched, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

