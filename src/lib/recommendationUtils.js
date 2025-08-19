/**
 * 추천결과를 백엔드 서버에 저장하는 클라이언트 유틸리티 함수
 * @param {Object} recommendationData - 저장할 추천 데이터
 * @param {string} recommendationData.userQuery - 사용자 검색어
 * @param {Array} recommendationData.books - 추천된 책 목록
 * @param {string} recommendationData.recommendationType - 추천 타입
 * @param {Object} recommendationData.metadata - 추가 메타데이터
 * @returns {Promise<Object>} 저장 결과
 */
export async function saveRecommendationToServer(recommendationData) {
  try {
    if (!recommendationData || !recommendationData.userQuery) {
      throw new Error('사용자 검색어(userQuery)는 필수입니다.');
    }

    const response = await fetch('/api/save-recommendation', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(recommendationData),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || '저장 요청에 실패했습니다.');
    }

    const result = await response.json();
    return result;
  } catch (error) {
    console.error('추천결과 저장 오류:', error);
    return {
      success: false,
      error: error.message,
      message: '추천결과 저장에 실패했습니다.',
    };
  }
}

/**
 * AI 추천 결과를 한번에 저장하는 통합 헬퍼 함수
 * @param {string} userQuery - 사용자 검색어
 * @param {Array} books - 추천된 책 목록
 * @param {string} recommendations - AI 추천 텍스트
 * @param {string} ment - 추천맨트 (선택사항)
 * @param {Array} keywords - 사용된 키워드 (선택사항)
 * @param {string} searchQuery - 검색 쿼리 (선택사항)
 * @returns {Promise<Object>} 저장 결과
 */
export async function saveAIRecommendationComplete(
  userQuery,
  books,
  recommendations = '',
  ment = null,
  keywords = [],
  searchQuery = null
) {
  return saveRecommendationToServer({
    userQuery,
    books,
    recommendationType: 'ai_recommendation_complete',
    metadata: {
      totalBooks: books.length,
      originalRecommendations: recommendations,
      ment: ment,
      keywords: keywords,
      searchQuery: searchQuery,
      hasMent: !!ment,
      hasKeywords: keywords.length > 0,
      hasSearchQuery: !!searchQuery,
      sessionType: 'complete_ai_recommendation',
    },
  });
}
