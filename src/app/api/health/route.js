export async function GET() {
  return Response.json({
    status: "ok",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
    hasGeminiKey: !!process.env.GOOGLE_GEMINI_API_KEY,
    hasAladinKey: !!process.env.ALADIN_API_KEY,
    hasLibraryApiKey: !!process.env.DATA4LIBRARY_AUTH_KEY,
    libraryRegionCode: process.env.LIBRARY_REGION_CODE || "111065", // 기본값: 동대문구정보화도서관
  });
}
