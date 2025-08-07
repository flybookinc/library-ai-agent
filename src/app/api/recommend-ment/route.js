import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY);

// 간단한 메모리 캐시 (실제 프로덕션에서는 Redis 등을 사용)
const mentCache = new Map();

export async function POST(request) {
  try {
    const { prompt } = await request.json();

    if (!prompt) {
      return Response.json({ message: 'Prompt is required' }, { status: 400 });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // 상태 업데이트
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({ type: 'status', data: 'AI가 추천맨트를 생성하고 있습니다...' })}\n\n`
            )
          );

          const model = genAI.getGenerativeModel({
            model: 'gemini-1.5-flash',
            generationConfig: { maxOutputTokens: 150 },
            systemInstruction: `당신은 따뜻하고 친근한 독서 추천 전문가입니다. 사용자에게 독서의 즐거움을 전달하는 추천맨트를 작성해주세요.

주요 역할:
1. 사용자의 독서 취향과 관심사에 공감하는 메시지 작성
2. 독서의 가치와 즐거움을 강조하는 따뜻한 톤 유지
3. 사용자가 책을 읽고 싶은 마음을 갖도록 격려
4. 친근하고 자연스러운 한국어로 소통
5. 너에게 필요한 책을 추천해준다는 느낌으로 작성

작성 스타일:
- 존댓말 사용, 친근하고 따뜻한 톤
- 사용자의 관심사에 공감하는 표현
- 독서의 즐거움과 가치를 강조
- 간결하고 명확한 문장 구성
- 2-3문장으로 구성

주의사항:
- 이모지나 특수문자 사용 금지
- 구체적인 책 제목이나 추천 내용 포함 금지
- 부적절하거나 유해한 내용 금지
- 사용자의 개인정보 요구 금지
- 객관적이고 긍정적인 메시지 작성

응답 형식:
- 한국어로 작성
- 최대 150자 이내
- 친근하고 격려하는 톤
- 너에게 필요한 책을 추천해준다는 느낌으로 작성
- 독서 동기 부여에 집중`,
          });

          const mentPrompt = `
            다음 요청에 대해 친근하고 따뜻한 추천맨트를 작성해주세요.
            
            요청: ${prompt}
            
            작성 스타일:
            - "요즘 [주제]에 관심이 많으신 것 같네요! 최근에 많은 사람들에게 사랑받고 있는 작품들을 몇 권 추천해드릴게요. [특징]을 담고 있어 즐겁게 읽으실 수 있을 거예요." 형식으로 작성
            - 사용자의 관심사나 취향에 공감하는 표현으로 시작
            - "최근에 많은 사람들에게 사랑받고 있는 작품들을 몇 권 추천해드릴게요" 문구 포함
            - 책의 특징이나 장점을 언급하여 독서 동기 부여
            - 존댓말 사용, 친근하고 따뜻한 톤 유지
            
            규칙:
            - 사용자의 취향에 공감하는 톤으로 작성
            - 존댓말 사용, 친근하게 작성
            - 독서의 즐거움을 강조
            - 이모지나 특수문자 사용하지 않음
            - 구체적인 책 제목은 포함하지 않음
            - 2-3문장으로 구성
            
            한국어로 자연스럽게 작성해주세요.
          `;

          let result;
          try {
            result = await model.generateContent(mentPrompt);
          } catch (error) {
            console.error('Gemini API Error:', error);

            // 503 오류 (서비스 과부하) 처리
            if (error.message.includes('503') || error.message.includes('overloaded')) {
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    type: 'error',
                    data: 'AI 서비스가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.',
                  })}\n\n`
                )
              );
            } else {
              controller.enqueue(
                encoder.encode(
                  `data: ${JSON.stringify({
                    type: 'error',
                    data: 'AI 추천맨트 생성에 일시적인 문제가 발생했습니다. 잠시 후 다시 시도해주세요.',
                  })}\n\n`
                )
              );
            }
            controller.close();
            return;
          }

          const ment = result.response.text().trim();

          // 추천맨트 전송
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: 'ment', data: ment })}\n\n`));

          // 완료 신호 전송
          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: 'complete',
                data: { ment },
              })}\n\n`
            )
          );

          controller.close();
        } catch (error) {
          console.error('Stream error:', error);

          let errorMessage = '알 수 없는 오류가 발생했습니다.';

          // 오류 유형에 따른 메시지 설정
          if (error.message.includes('API key')) {
            errorMessage = 'API 키 설정에 문제가 있습니다. 관리자에게 문의해주세요.';
          } else if (error.message.includes('network') || error.message.includes('fetch')) {
            errorMessage = '네트워크 연결에 문제가 있습니다. 인터넷 연결을 확인해주세요.';
          } else if (error.message.includes('timeout')) {
            errorMessage = '요청 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.';
          } else if (error.message.includes('rate limit')) {
            errorMessage = '요청 한도를 초과했습니다. 잠시 후 다시 시도해주세요.';
          }

          controller.enqueue(
            encoder.encode(
              `data: ${JSON.stringify({
                type: 'error',
                data: errorMessage,
              })}\n\n`
            )
          );
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    console.error('Gemini API Error:', error);
    return Response.json(
      {
        message: 'AI 추천맨트를 가져오는 중 오류가 발생했습니다.',
        error: error.message,
      },
      { status: 500 }
    );
  }
}
