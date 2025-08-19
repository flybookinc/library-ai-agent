import { log, error } from '../../../lib/logger';
import { saveRecommendationResult } from '../../../services/bookService';

export async function POST(request) {
  try {
    const recommendationData = await request.json();

    if (!recommendationData || !recommendationData.userQuery) {
      return Response.json(
        {
          success: false,
          message: '사용자 검색어(userQuery)는 필수입니다.',
        },
        { status: 400 }
      );
    }

    log('추천결과 저장 요청:', {
      userQuery: recommendationData.userQuery,
      recommendationType: recommendationData.recommendationType,
      bookCount: recommendationData.books?.length || 0,
    });

    // const result = await saveRecommendationResult(recommendationData);

    // if (result.success) {
    //   return Response.json({
    //     success: true,
    //     message: '추천결과가 성공적으로 저장되었습니다.',
    //     data: result.data,
    //   });
    // } else {
    //   return Response.json(
    //     {
    //       success: false,
    //       message: '추천결과 저장에 실패했습니다.',
    //       error: result.error,
    //     },
    //     { status: 500 }
    //   );
    // }
  } catch (error) {
    error('추천결과 저장 API 오류:', error);
    return Response.json(
      {
        success: false,
        message: '추천결과 저장 중 오류가 발생했습니다.',
        error: error.message,
      },
      { status: 500 }
    );
  }
}
