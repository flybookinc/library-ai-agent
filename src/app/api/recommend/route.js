import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY);

// 알라딘 API로 책 검색
async function searchBooksOnAladin(bookTitle) {
  try {
    const aladinUrl = `http://www.aladin.co.kr/ttb/api/ItemSearch.aspx?ttbkey=${
      process.env.ALADIN_API_KEY
    }&Query=${encodeURIComponent(
      bookTitle
    )}&QueryType=Title&MaxResults=1&start=1&SearchTarget=Book&output=js&Version=20131101`;

    const response = await fetch(aladinUrl);
    const data = await response.json();

    if (data.errorCode || !data.item || data.item.length === 0) {
      return null;
    }

    const book = data.item[0];
    return {
      title: book.title,
      author: book.author,
      cover: book.cover,
      description: book.description,
      isbn: book.isbn,
      publisher: book.publisher,
      pubDate: book.pubDate,
      price: book.priceStandard,
    };
  } catch (error) {
    console.error('Aladin search error:', error);
    return null;
  }
}

export async function POST(request) {
  try {
    const { prompt } = await request.json();

    if (!prompt) {
      return Response.json({ message: 'Prompt is required' }, { status: 400 });
    }

    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-pro' });

    const enhancedPrompt = `
      다음 요청에 대해 5권의 도서를 추천해주세요. 각 책에 대해 다음 형식으로 정확히 제공해주세요:
      
      책 제목
      추천 이유: (2-3줄로 간단히 설명)
      
      요청: ${prompt}
      
      응답은 한국어로 하고, 각 책을 줄바꿈으로 구분해주세요.
    `;

    const result = await model.generateContent(enhancedPrompt);
    const recommendations = result.response.text();

    // 책 제목들을 추출
    const bookTitles = recommendations
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.includes('요청:') && !line.includes('책 제목'))
      .slice(0, 5); // 최대 5개만

    console.log('bookTitles', bookTitles);

    // 각 책에 대해 알라딘 API로 상세 정보 검색
    const booksWithDetails = [];
    for (const title of bookTitles) {
      const bookDetails = await searchBooksOnAladin(title);
      if (bookDetails) {
        booksWithDetails.push(bookDetails);
      } else {
        // 알라딘에서 찾지 못한 경우 기본 정보만
        booksWithDetails.push({
          title: title,
          author: '정보 없음',
          cover: null,
          description: '상세 정보를 찾을 수 없습니다.',
          isbn: null,
          publisher: '정보 없음',
          pubDate: null,
          price: null,
        });
      }
    }

    return Response.json({
      recommendations: recommendations,
      books: booksWithDetails,
    });
  } catch (error) {
    console.error('Gemini API Error:', error);
    return Response.json(
      {
        message: 'AI 추천을 가져오는 중 오류가 발생했습니다.',
        error: error.message,
      },
      { status: 500 }
    );
  }
}
