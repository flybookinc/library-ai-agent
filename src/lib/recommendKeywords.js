import { error } from './logger';

/**
 * 추천 검색어 API 서비스
 */

/**
 * 추천 검색어 목록을 가져옵니다.
 * @param {string} libCode - 도서관 코드 (기본값: '111377')
 * @returns {Promise<Object>} 추천 검색어 데이터
 */
export async function getRecommendKeywords(libCode = '111377') {
  try {
    const response = await fetch('/api/recommend-keywords', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        libCode: libCode,
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const result = await response.json();

    if (!result.success) {
      throw new Error(result.message || '추천 검색어를 가져오는데 실패했습니다.');
    }

    return result.data;
  } catch (error) {
    error('추천 검색어 API 호출 오류:', error);
    throw error;
  }
}

/**
 * 로컬 JSON 파일에서 추천 검색어 목록을 가져옵니다.
 * @returns {Promise<Array>} 추천 검색어 배열
 */
export async function getRecommendKeywordsDefault() {
  try {
    // 로컬 JSON 파일에서 데이터 가져오기
    const response = await fetch('/data/recommend-keyword.json');

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();

    // API 응답 구조 확인 및 에러 처리
    if (data.error || data.errorCode || (data.result && data.result.code !== 'Y')) {
      throw new Error(data.error || data.errorCode || data.result?.message || '추천 검색어를 가져오는데 실패했습니다.');
    }

    // contents.list에서 추천 검색어 추출
    const keywords = data.contents?.list || [];

    if (!keywords || keywords.length === 0) {
      throw new Error('추천 검색어 데이터가 없습니다.');
    }

    return keywords;
  } catch (error) {
    error('추천 검색어 로드 오류:', error);
    throw error;
  }
}
