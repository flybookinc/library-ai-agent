import { NextResponse } from "next/server";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const bookId = searchParams.get("bookId");

  if (!bookId) {
    return NextResponse.json(
      { ok: false, error: "Missing bookId" },
      { status: 400 }
    );
  }

  const upstreamUrl = `https://mapi.flybook.kr/book/${encodeURIComponent(
    bookId
  )}/summary`;

  try {
    const upstream = await fetch(upstreamUrl, { cache: "no-store" });

    if (!upstream.ok) {
      const text = await upstream.text();
      return NextResponse.json(
        { ok: false, error: `Upstream error: ${upstream.status}`, detail: text },
        { status: 502 }
      );
    }

    const json = await upstream.json();
    const summary = json?.data?.summary ?? null;

    return NextResponse.json({ ok: true, summary });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e?.message ?? "Unknown error" },
      { status: 500 }
    );
  }
}

