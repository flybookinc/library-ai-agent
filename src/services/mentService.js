import { GoogleGenerativeAI } from '@google/generative-ai';
import { error } from '../lib/logger';
import { getErrorMessage } from '../lib/streamUtils';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY);

/**
 * 추천맨트용 Gemini 모델 초기화
 * @returns {Object} Gemini 모델 인스턴스
 */
function getMentModel() {
  return genAI.getGenerativeModel({
    model: 'gemini-1.5-flash',
    generationConfig: { maxOutputTokens: 1000 },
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

주의사항:
- 이모지나 특수문자 사용 금지
- 구체적인 책 제목이나 추천 내용 포함 금지
- 부적절하거나 유해한 내용 금지
- 사용자의 개인정보 요구 금지
- 객관적이고 긍정적인 메시지 작성

응답 형식:
- 한국어로 작성
- 최대 300자 이내
- 친근하고 격려하는 톤
- 너에게 필요한 책을 추천해준다는 느낌으로 작성
- 독서 동기 부여에 집중`,
  });
}

/**
 * 추천맨트 프롬프트 생성
 * @param {string} prompt - 사용자 요청
 * @returns {string} 생성된 프롬프트
 */
function createMentPrompt(prompt) {
  return `
    다음 요청에 대해 친근하고 따뜻한 추천맨트를 작성해주세요.
    
    요청: ${prompt}
    
    작성 스타일:
    - "요즘 [주제]에 관심이 많으신 것 같네요! 최근에 많은 사람들에게 사랑받고 있는 작품들을 몇 권 추천해드릴게요. [특징]을 담고 있어 즐겁게 읽으실 수 있을 거예요." 형식으로 작성
    - 사용자의 관심사나 취향에 공감하는 표현으로 시작
    - 책의 특징이나 장점을 언급하여 독서 동기 부여
    - 존댓말 사용, 친근하고 따뜻한 톤 유지
    
    규칙:
    - 사용자의 취향에 공감하는 톤으로 작성
    - 존댓말 사용, 친근하게 작성
    - 독서의 즐거움을 강조
    - 이모지나 특수문자 사용하지 않음
    - 구체적인 책 제목은 포함하지 않음
    
    한국어로 자연스럽게 작성해주세요.
  `;
}

/**
 * AI로 추천맨트 생성
 * @param {string} prompt - 사용자 요청
 * @returns {string} 생성된 추천맨트
 */
export async function generateMent(prompt) {
  try {
    const model = getMentModel();
    const mentPrompt = createMentPrompt(prompt);

    const result = await model.generateContent(mentPrompt);
    return result.response.text().trim();
  } catch (error) {
    error('Ment generation error:', error);
    throw error;
  }
}
