import { error } from '../../../lib/logger';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q');

  if (!query) {
    return Response.json({ message: '검색어가 필요합니다.' }, { status: 400 });
  }

  try {
    // 알라딘 API 엔드포인트
    const aladinUrl = `http://www.aladin.co.kr/ttb/api/ItemSearch.aspx?ttbkey=${
      process.env.ALADIN_API_KEY
    }&Query=${encodeURIComponent(
      query
    )}&QueryType=Title&MaxResults=5&start=1&SearchTarget=Book&output=js&Version=20131101`;

    const response = await fetch(aladinUrl);
    const data = await response.json();

    if (data.errorCode) {
      throw new Error(`알라딘 API 오류: ${data.errorMessage}`);
    }

    // 책 정보 정리
    const books = data.item.map((book) => ({
      title: book.title,
      author: book.author,
      cover: book.cover,
      description: book.description,
      isbn: book.isbn,
      publisher: book.publisher,
      pubDate: book.pubDate,
      price: book.priceStandard,
    }));

    return Response.json({ books });
  } catch (error) {
    error('Aladin API Error:', error);
    return Response.json(
      {
        message: '책 검색 중 오류가 발생했습니다.',
        error: error.message,
      },
      { status: 500 }
    );
  }
}
