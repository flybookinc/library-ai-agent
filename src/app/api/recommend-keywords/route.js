import { error, log } from '../../../lib/logger';
import { getRecommendKeywords } from '../../../services/keywordService';

export async function POST(request) {
  try {
    const { libCode = '111377' } = await request.json();

    const keywords = await getRecommendKeywords(libCode);

    return Response.json({
      success: true,
      data: keywords,
      message: '추천 검색어를 성공적으로 가져왔습니다.',
    });
  } catch (error) {
    error('Recommend keywords API Error:', error);
    return Response.json(
      {
        message: '추천 검색어를 가져오는 중 오류가 발생했습니다.',
        error: error.message,
      },
      { status: 500 }
    );
  }
}

// GET 요청도 지원 (기본 libCode 사용)
export async function GET() {
  try {
    const keywords = await getRecommendKeywords('111377');

    return Response.json({
      success: true,
      data: keywords,
      message: '추천 검색어를 성공적으로 가져왔습니다.',
    });
  } catch (error) {
    error('Recommend keywords API Error:', error);
    return Response.json(
      {
        message: '추천 검색어를 가져오는 중 오류가 발생했습니다.',
        error: error.message,
      },
      { status: 500 }
    );
  }
}
