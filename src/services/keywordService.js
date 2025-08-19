import { log, error } from '../lib/logger';

/**
 * 서초구립도서관 추천 검색어 API 호출
 * @param {string} libCode - 도서관 코드 (기본값: '111377')
 * @returns {Array} 추천 검색어 배열
 */
export async function getRecommendKeywords(libCode = '111377') {
  try {
    const response = await fetch('https://www.seocholib.or.kr/api/bookq/sentences/recommend/list', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        libCode: libCode,
      }),
    });

    if (!response.ok) {
      error(`API request failed: ${response.status} ${response.statusText}`);
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    log('서초구립도서관 API 원본 응답:', data);

    // API 응답 구조 확인 및 에러 처리
    if (data.error || data.errorCode || (data.result && data.result.code !== 'Y')) {
      error('API error:', data.error || data.errorCode || data.result?.message);
      throw new Error(data.error || data.errorCode || data.result?.message);
    }

    // contents.list에서 추천 검색어 추출
    const keywords = data.contents?.list || [];
    log('추출된 추천 검색어:', keywords);

    return keywords;
  } catch (error) {
    error('Recommend keywords service error:', error);
    throw error;
  }
}
