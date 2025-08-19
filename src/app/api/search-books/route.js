import { error, log } from '../../../lib/logger';
import { searchBooks } from '../../../services/bookService';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('q');

  if (!query) {
    return Response.json({ message: '검색어가 필요합니다.' }, { status: 400 });
  }

  try {
    const books = await searchBooks(query, 5);
    return Response.json({ books });
  } catch (error) {
    error('Book search API Error:', error);
    return Response.json(
      {
        message: '책 검색 중 오류가 발생했습니다.',
        error: error.message,
      },
      { status: 500 }
    );
  }
}
