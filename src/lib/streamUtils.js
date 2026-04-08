import { safeStringify } from './jsonUtils';

/**
 * 스트리밍 응답을 위한 데이터 포맷팅 함수
 * @param {Object} data - 전송할 데이터
 * @returns {string} 포맷된 스트리밍 데이터
 */
export function sendStreamData(data) {
  return `data: ${safeStringify(data)}\n\n`;
}

/**
 * 오류 메시지를 사용자 친화적으로 변환하는 함수
 * @param {Error} error - 오류 객체
 * @returns {string} 사용자 친화적인 오류 메시지
 */
export function getErrorMessage(error) {
  let errorMessage = "알 수 없는 오류가 발생했습니다.";

  console.log("===============================");
  console.log(error.message);
  console.log("===============================");

  // 오류 유형에 따른 메시지 설정
  if (error.message.includes("API key")) {
    errorMessage = "API 키 설정에 문제가 있습니다. 관리자에게 문의해주세요.";
  } else if (
    error.message.includes("network") ||
    error.message.includes("fetch")
  ) {
    errorMessage =
      "네트워크 연결에 문제가 있습니다. 인터넷 연결을 확인해주세요.";
  } else if (error.message.includes("timeout")) {
    errorMessage = "요청 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.";
  } else if (error.message.includes("rate limit")) {
    errorMessage = "요청 한도를 초과했습니다. 잠시 후 다시 시도해주세요.";
  } else if (
    error.message.includes("503") ||
    error.message.includes("overloaded")
  ) {
    errorMessage =
      "AI 서비스가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.";
  }

  return errorMessage;
}

/**
 * 추천맨트 스트림 생성
 * @param {string} prompt - 사용자 요청
 * @param {Function} generateMent - 추천맨트 생성 함수
 * @param {Function} getErrorMessage - 오류 메시지 생성 함수
 * @returns {ReadableStream} 스트림 객체
 */
export function createMentStream(prompt, generateMent, getErrorMessage) {
  const encoder = new TextEncoder();

  return new ReadableStream({
    async start(controller) {
      try {
        // 상태 업데이트
        controller.enqueue(
          encoder.encode(
            sendStreamData({
              type: "status",
              data: "AI가 추천맨트를 생성하고 있습니다...",
            })
          )
        );

        const ment = await generateMent(prompt);

        // 추천맨트 전송
        controller.enqueue(
          encoder.encode(sendStreamData({ type: "ment", data: ment }))
        );

        // 완료 신호 전송
        controller.enqueue(
          encoder.encode(
            sendStreamData({
              type: "complete",
              data: { ment },
            })
          )
        );

        controller.close();
      } catch (error) {
        const errorMessage = getErrorMessage(error);

        controller.enqueue(
          encoder.encode(sendStreamData({ type: "error", data: errorMessage }))
        );
        controller.close();
      }
    },
  });
}
