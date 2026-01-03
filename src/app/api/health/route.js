//.

export async function GET() {
  return Response.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
    hasGeminiKey: !!process.env.GOOGLE_GEMINI_API_KEY,
    hasAladinKey: !!process.env.ALADIN_API_KEY,
  });
}
