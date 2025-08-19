import { GoogleGenerativeAI } from '@google/generative-ai';
import { log, error } from '../lib/logger';
import { parseBookRecommendations } from '../lib/bookUtils';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY);

/**
 * AI 모델 초기화
 * @returns {Object} Gemini 모델 인스턴스
 */
function getGeminiModel() {
  return genAI.getGenerativeModel({
    model: 'gemini-2.5-flash',
    systemInstruction: `당신은 도서 추천 전문가입니다. 사용자의 요청에 따라 적절한 책을 추천해주세요.

주요 역할:
1. 사용자의 관심사, 취미, 상황에 맞는 책을 추천
2. 다양한 장르와 분야의 책을 균형있게 추천
3. 각 책에 대한 명확하고 설득력 있는 추천 이유 제공
4. 한국어로 자연스럽고 친근한 톤으로 응답

추천 시 고려사항:
- 사용자의 요청 의도를 정확히 파악
- 책의 내용, 저자, 출판사 등 기본 정보 포함
- 왜 이 책을 추천하는지 구체적인 이유 제시
- 사용자의 수준과 관심에 맞는 책 선택
- 최신 도서와 고전 도서의 균형

응답 형식:
- 책 제목과 추천 이유를 명확히 구분
- 각 책마다 2-3줄의 추천 이유 제공
- 한국어로 작성하며 친근하고 이해하기 쉬운 표현 사용
- 최대 10권까지 추천 가능

책 추천 시 주의사항:
- 부적절하거나 유해한 내용의 책은 추천하지 않음
- 저작권 문제가 있는 책은 추천하지 않음
- 사용자의 개인정보나 민감한 정보를 요구하지 않음
- 객관적이고 신뢰할 수 있는 정보만 제공`,
  });
}

/**
 * AI 추천 프롬프트 생성
 * @param {string} prompt - 사용자 요청
 * @param {Set} recommendedBooks - 이미 추천된 책 목록
 * @returns {string} 생성된 프롬프트
 */
function createRecommendationPrompt(prompt, recommendedBooks = new Set()) {
  return `
    다음 요청에 대해 10권의 도서를 추천해주세요. 각 책에 대해 다음 형식 중 하나로 제공해주세요:
    
    형식 1:
    책 제목: [책 제목]
    추천 이유: [2-3줄로 간단히 설명]
    
    형식 2:
    [책 제목]
    추천 이유: [2-3줄로 간단히 설명]
    
    형식 3:
    **책 제목:** [책 제목]
    **추천 이유:** [2-3줄로 간단히 설명]
    
    요청: ${prompt}
    
    ${
      recommendedBooks.size > 0
        ? `
    다음 책들은 이미 추천되었으므로 제외해주세요:
    ${Array.from(recommendedBooks)
      .map((book) => `- ${book}`)
      .join('\n')}
    `
        : ''
    }
    
    응답은 한국어로 하고, 각 책을 구분선이나 줄바꿈으로 구분해주세요.
    추천 이유는 반드시 포함해주세요.
    ${recommendedBooks.size > 0 ? '이미 추천된 책은 절대 포함하지 마세요.' : ''}
  `;
}

/**
 * AI로 책 추천 요청
 * @param {string} prompt - 사용자 요청
 * @param {Set} recommendedBooks - 이미 추천된 책 목록
 * @returns {Object} AI 응답 결과
 */
export async function getBookRecommendations(prompt, recommendedBooks = new Set()) {
  try {
    const model = getGeminiModel();
    const enhancedPrompt = createRecommendationPrompt(prompt, recommendedBooks);

    const result = await model.generateContent(enhancedPrompt);
    const recommendations = result.response.text();

    // 추천 텍스트에서 책 정보 파싱
    const bookInfos = parseBookRecommendations(recommendations);

    log(
      '파싱된 책 정보:',
      bookInfos.map((book) => ({
        title: book.title,
        reason: book.reason,
      }))
    );

    return {
      recommendations,
      bookInfos: bookInfos.slice(0, 10), // 최대 10개만 사용
    };
  } catch (error) {
    error('Gemini API Error:', error);
    throw error;
  }
}

/**
 * 중복 책이 많을 때 새로운 추천 요청
 * @param {string} prompt - 사용자 요청
 * @param {Set} recommendedBooks - 이미 추천된 책 목록
 * @returns {Object} 새로운 AI 응답 결과
 */
export async function getRetryRecommendations(prompt, recommendedBooks) {
  try {
    const model = getGeminiModel();
    const retryPrompt = `
      다음 요청에 대해 10권의 도서를 추천해주세요. 각 책에 대해 다음 형식 중 하나로 제공해주세요:
      
      형식 1:
      책 제목: [책 제목]
      추천 이유: [2-3줄로 간단히 설명]
      
      형식 2:
      [책 제목]
      추천 이유: [2-3줄로 간단히 설명]
      
      형식 3:
      **책 제목:** [책 제목]
      **추천 이유:** [2-3줄로 간단히 설명]
      
      요청: ${prompt}
      
      다음 책들은 이미 추천되었으므로 제외해주세요:
      ${Array.from(recommendedBooks)
        .map((book) => `- ${book}`)
        .join('\n')}
      
      응답은 한국어로 하고, 각 책을 구분선이나 줄바꿈으로 구분해주세요.
      추천 이유는 반드시 포함해주세요.
      이미 추천된 책은 절대 포함하지 마세요.
      책 제목에는 특수문자나 부제를 포함하지 말고 간단명료하게 작성해주세요.
    `;

    const retryResult = await model.generateContent(retryPrompt);
    const newRecommendations = retryResult.response.text();

    // 새로운 추천 결과 파싱
    const newBookInfos = parseBookRecommendations(newRecommendations);

    return {
      recommendations: newRecommendations,
      bookInfos: newBookInfos.slice(0, 5), // 최대 5개만 추가
    };
  } catch (error) {
    error('Retry recommendation error:', error);
    throw error;
  }
}
