const API_BASE_URL = 'https://mapi.flybook.kr';

/**
 * 도서 추천에 대한 좋아요 API 호출
 * @param {string} bookRecommendationId - 도서 추천 ID
 * @returns {Promise<Object>} API 응답 결과
 */
export const likeBookRecommendation = async (bookRecommendationId, bookRecommendationBookId) => {
  try {
    const response = await fetch(
      `${API_BASE_URL}/book-recommendation/${bookRecommendationId}/book/${bookRecommendationBookId}/like`,
      {
        method: 'POST',
      }
    );

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    return { success: true, data };
  } catch (error) {
    console.error('좋아요 API 호출 실패:', error);
    return { success: false, error: error.message };
  }
};

/**
 * 도서 추천에 대한 싫어요 API 호출
 * @param {string} bookRecommendationId - 도서 추천 ID
 * @returns {Promise<Object>} API 응답 결과
 */
export const dislikeBookRecommendation = async (bookRecommendationId, bookRecommendationBookId) => {
  try {
    const response = await fetch(
      `${API_BASE_URL}/book-recommendation/${bookRecommendationId}/book/${bookRecommendationBookId}/dislike`,
      {
        method: 'POST',
      }
    );

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    return { success: true, data };
  } catch (error) {
    console.error('싫어요 API 호출 실패:', error);
    return { success: false, error: error.message };
  }
};

/**
 * 도서 추천에 대한 좋아요/싫어요 취소 API 호출
 * @param {string} bookRecommendationId - 도서 추천 ID
 * @param {string} bookRecommendationBookId - 도서 추천 책 ID
 * @returns {Promise<Object>} API 응답 결과
 */
export const cancelBookReaction = async (bookRecommendationId, bookRecommendationBookId) => {
  try {
    const response = await fetch(
      `${API_BASE_URL}/book-recommendation/${bookRecommendationId}/book/${bookRecommendationBookId}/cancel`,
      {
        method: 'DELETE',
      }
    );

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const data = await response.json();
    return { success: true, data };
  } catch (error) {
    console.error('좋아요/싫어요 취소 API 호출 실패:', error);
    return { success: false, error: error.message };
  }
};
