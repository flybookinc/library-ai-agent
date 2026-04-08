import { log, error } from "../../../lib/logger";
import { sendStreamData, getErrorMessage } from "../../../lib/streamUtils";
import {
  getBookRecommendations,
  getRetryRecommendations,
} from "../../../services/aiService";
import { searchBooksWithDetails } from "../../../services/bookService";

export async function POST(request) {
  try {
    const { prompt } = await request.json();

    if (!prompt) {
      return Response.json({ message: "Prompt is required" }, { status: 400 });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // 상태 업데이트
          controller.enqueue(
            encoder.encode(
              sendStreamData({
                type: "status",
                data: "AI가 책을 추천하고 있습니다...",
              }),
            ),
          );

          // 이미 추천된 책들을 추적하기 위한 Set
          const recommendedBooks = new Set();

          // AI 추천 요청
          controller.enqueue(
            encoder.encode(
              sendStreamData({
                type: "status",
                data: "지금 열심히 책을 찾고 있어요...",
              }),
            ),
          );

          let result;
          try {
            result = await getBookRecommendations(prompt, recommendedBooks);
          } catch (error) {
            error("Gemini API Error:", error);

            // 503 오류 (서비스 과부하) 처리
            if (
              error.message.includes("503") ||
              error.message.includes("overloaded")
            ) {
              controller.enqueue(
                encoder.encode(
                  sendStreamData({
                    type: "error",
                    data: "AI 서비스가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.",
                  }),
                ),
              );
            } else {
              controller.enqueue(
                encoder.encode(
                  sendStreamData({
                    type: "error",
                    data: "AI 추천 서비스에 일시적인 문제가 발생했습니다. 잠시 후 다시 시도해주세요.",
                  }),
                ),
              );
            }
            controller.close();
            return;
          }

          const { recommendations, bookInfos } = result;

          // 추천 텍스트 전송
          controller.enqueue(
            encoder.encode(
              sendStreamData({
                type: "recommendations",
                data: recommendations,
              }),
            ),
          );

          // 최대 20개 사용
          const limitedBookInfos = bookInfos.slice(0, 20);

          // 각 책에 대해 알라딘 API로 상세 정보 검색
          const maxValidBooks = 15; // 최종적으로 표시할 유효한 책의 수 증가
          let retryCount = 0;
          const maxRetries = 3; // 최대 재시도 횟수

          for (
            let i = 0;
            i < limitedBookInfos.length && retryCount < maxRetries;
            i++
          ) {
            const bookInfo = limitedBookInfos[i];
            const title = bookInfo.title;

            // 제목이 없는 경우 건너뛰기
            if (!title || title.trim() === "") {
              log(`Skipping book - no title`);
              continue;
            }

            // 이미 추천된 책인지 확인
            if (recommendedBooks.has(title.toLowerCase())) {
              log(`Skipping duplicate book: ${title}`);

              // 중복된 책이 너무 많으면 새로운 추천 요청
              retryCount++;
              if (retryCount >= maxRetries) {
                log(
                  "Too many duplicate books, requesting new recommendations...",
                );

                try {
                  const retryResult = await getRetryRecommendations(
                    prompt,
                    recommendedBooks,
                  );
                  const { bookInfos: newBookInfos } = retryResult;

                  // 새로운 책 정보를 기존 배열에 추가
                  limitedBookInfos.push(...newBookInfos.slice(0, 5)); // 최대 5개만 추가
                  retryCount = 0; // 재시도 카운트 리셋
                } catch (error) {
                  error("Retry recommendation error:", error);
                  continue;
                }
              }
              continue;
            }
          }

          // 책 상세 정보 검색
          const booksWithDetails = await searchBooksWithDetails(
            limitedBookInfos,
            recommendedBooks,
            maxValidBooks,
          );

          // 개별 책 정보 스트리밍
          for (const bookDetails of booksWithDetails) {
            controller.enqueue(
              encoder.encode(
                sendStreamData({
                  type: "book",
                  data: bookDetails,
                }),
              ),
            );
          }

          // 완료 신호 전송
          controller.enqueue(
            encoder.encode(
              sendStreamData({
                type: "complete",
                data: { books: booksWithDetails },
              }),
            ),
          );

          log(
            `검색 완료: ${booksWithDetails.length}권의 유효한 도서를 찾았습니다.`,
          );

          controller.close();
        } catch (err) {
          error("Stream error:", err);

          const errorMessage = getErrorMessage(err);

          controller.enqueue(
            encoder.encode(
              sendStreamData({
                type: "error",
                data: errorMessage,
              }),
            ),
          );
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    error("Gemini API Error:", err);
    return Response.json(
      {
        message: "AI 추천을 가져오는 중 오류가 발생했습니다.",
        error: err.message,
      },
      { status: 500 },
    );
  }
}
