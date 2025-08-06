export async function POST(request) {
  try {
    const { libCode = '111377' } = await request.json();

    // 서초구립도서관 추천 검색어 API 호출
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
      console.error(`API request failed: ${response.status} ${response.statusText}`);
      return Response.json(
        {
          message: '추천 검색어를 가져오는 중 오류가 발생했습니다.',
          error: `HTTP ${response.status}`,
        },
        { status: response.status }
      );
    }

    const data = await response.json();
    console.log('서초구립도서관 API 원본 응답:', data);

    // API 응답 구조 확인 및 에러 처리
    if (data.error || data.errorCode || (data.result && data.result.code !== 'Y')) {
      console.error('API error:', data.error || data.errorCode || data.result?.message);
      return Response.json(
        {
          message: '추천 검색어 API에서 오류가 발생했습니다.',
          error: data.error || data.errorCode || data.result?.message,
        },
        { status: 400 }
      );
    }

    // contents.list에서 추천 검색어 추출
    const keywords = data.contents?.list || [];
    console.log('추출된 추천 검색어:', keywords);

    return Response.json({
      success: true,
      data: keywords,
      message: '추천 검색어를 성공적으로 가져왔습니다.',
    });
  } catch (error) {
    console.error('Recommend keywords API Error:', error);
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
    const response = await fetch('https://www.seocholib.or.kr/api/bookq/sentences/recommend/list', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        libCode: '111377',
      }),
    });

    if (!response.ok) {
      console.error(`API request failed: ${response.status} ${response.statusText}`);
      return Response.json(
        {
          message: '추천 검색어를 가져오는 중 오류가 발생했습니다.',
          error: `HTTP ${response.status}`,
        },
        { status: response.status }
      );
    }

    const data = await response.json();
    console.log('서초구립도서관 API 원본 응답 (GET):', data);

    if (data.error || data.errorCode || (data.result && data.result.code !== 'Y')) {
      console.error('API error:', data.error || data.errorCode || data.result?.message);
      return Response.json(
        {
          message: '추천 검색어 API에서 오류가 발생했습니다.',
          error: data.error || data.errorCode || data.result?.message,
        },
        { status: 400 }
      );
    }

    // contents.list에서 추천 검색어 추출
    const keywords = data.contents?.list || [];
    console.log('추출된 추천 검색어 (GET):', keywords);

    return Response.json({
      success: true,
      data: keywords,
      message: '추천 검색어를 성공적으로 가져왔습니다.',
    });
  } catch (error) {
    console.error('Recommend keywords API Error:', error);
    return Response.json(
      {
        message: '추천 검색어를 가져오는 중 오류가 발생했습니다.',
        error: error.message,
      },
      { status: 500 }
    );
  }
}
