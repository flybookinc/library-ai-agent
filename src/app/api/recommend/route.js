import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY);

// ISBN으로 책 번호 찾기 (API 사용)
async function findBookIdByIsbn(isbn) {
  try {
    if (!isbn) return null;

    // ISBN 정규화 (하이픈 제거)
    const normalizedIsbn = isbn.replace(/-/g, '');

    // 외부 API 호출 (타임아웃 3초)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    try {
      const response = await fetch(`https://mapi.flybook.kr/book/isbn/${normalizedIsbn}`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!response.ok) {
        console.error(`API request failed: ${response.status} ${response.statusText}`);
        return null;
      }

      const result = await response.json();

      // API 응답 구조 확인
      if (result.error !== 0) {
        console.error(`API error: ${result.message}`);
        return null;
      }

      const data = result.data;

      // console.log('data@@', data);

      // API 응답에서 book ID와 summary 정보 반환
      return {
        id: data.id || null,
        page: data.page || null,
        hasSummary: data.hasBookSummary || false,
        detailLink: data.detailLink,
        summaryLink: data.summaryLink
          ? data.summaryLink + '?token=2cbe853f99198ce2c46640e3043ed2d1f2d52967a856e7d98e63485eee455f30a83c1567a5dbca48'
          : null,
      };
    } catch (error) {
      clearTimeout(timeoutId);
      console.error('API search error:', error);
      return null;
    }
  } catch (error) {
    console.error('findBookIdByIsbn error:', error);
    return null;
  }
}

// 부제를 제거하고 메인 제목만 추출하는 함수
function extractMainTitle(fullTitle) {
  if (!fullTitle) return '';

  // "책 제목:" 패턴 제거
  let mainTitle = fullTitle.replace(/^책\s*제목\s*[:：]\s*/, '').trim();

  // 괄호로 구분된 부제 제거 (한글/영문 괄호 모두 처리)
  mainTitle = mainTitle.replace(/[\(（].*?[\)）]/g, '').trim();

  // 대시(-) 또는 하이픈으로 구분된 부제 제거
  mainTitle = mainTitle.replace(/[\s]*[-－][\s]*.*$/, '').trim();

  // 콜론(:)으로 구분된 부제 제거
  mainTitle = mainTitle.replace(/[\s]*[:：][\s]*.*$/, '').trim();

  // 슬래시(/)로 구분된 부제 제거
  mainTitle = mainTitle.replace(/[\s]*\/[\s]*.*$/, '').trim();

  // 물음표, 느낌표 등 특수문자 제거
  mainTitle = mainTitle.replace(/[?!？！]/g, '').trim();

  // 대괄호, 중괄호, 소괄호 등 특수문자 제거 (이미 처리된 괄호 제외)
  mainTitle = mainTitle.replace(/[\[\]{}<>"'`~@#$%^&*+=|\\;]/g, '').trim();

  // 연속된 공백을 하나로 정리
  mainTitle = mainTitle.replace(/\s+/g, ' ').trim();

  return mainTitle;
}

// 알라딘 API로 책 검색
async function searchBooksOnAladin(bookTitle) {
  try {
    // 부제를 제거하고 메인 제목만 추출
    const mainTitle = extractMainTitle(bookTitle);
    console.log(`Original title: "${bookTitle}" -> Main title: "${mainTitle}"`);

    const aladinUrl = `http://www.aladin.co.kr/ttb/api/ItemSearch.aspx?ttbkey=${
      process.env.ALADIN_API_KEY
    }&Query=${encodeURIComponent(
      mainTitle
    )}&QueryType=Title&MaxResults=10&start=1&SearchTarget=Book&output=js&Version=20131101`;
    // console.log('aladinUrl', aladinUrl);

    // 알라딘 API 호출 (타임아웃 3초)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    try {
      const response = await fetch(aladinUrl, {
        signal: controller.signal,
      });
      const data = await response.json();

      if (data.errorCode || !data.item || data.item.length === 0) {
        console.log('search error', mainTitle);
        console.log(aladinUrl);
        return null;
      }

      const book = data.item[0];

      // console.log('book', book);

      // ISBN으로 책 번호 찾기 (API 사용)
      const bookInfo = await findBookIdByIsbn(book.isbn13);
      const bookId = bookInfo?.id;

      // console.log('bookInfo', bookInfo);

      if (bookId) {
        console.log(`Found book: ${book.title} (ID: ${bookId})`);
      } else {
        console.log(`No book found in database: ${book.title}`);
      }

      const bookData = {
        title: book.title,
        author: book.author,
        cover: book.cover,
        description: book.description,
        isbn: book.isbn,
        isbn13: book.isbn13,
        publisher: book.publisher,
        pubDate: book.pubDate,
        price: book.priceStandard,
        page: bookInfo?.page,
        detailLink: bookInfo?.detailLink,
        summaryLink: bookInfo?.summaryLink,
      };

      console.log(`Book data for "${book.title}":`, {
        detailLink: bookData.detailLink,
        summaryLink: bookData.summaryLink,
        bookId: bookId,
      });

      return bookData;
    } catch (error) {
      clearTimeout(timeoutId);
      console.error('Aladin search error:', error);
      return null;
    }
  } catch (error) {
    console.error('searchBooksOnAladin error:', error);
    return null;
  }
}

// 스트리밍 응답을 위한 헬퍼 함수
function sendStreamData(data) {
  return `data: ${JSON.stringify(data)}\n\n`;
}

export async function POST(request) {
  try {
    const { prompt, model = 'gemini-2.5-pro', excludedBooks = [] } = await request.json();

    if (!prompt) {
      return Response.json({ message: 'Prompt is required' }, { status: 400 });
    }

    // 지원하는 모델 목록
    const supportedModels = ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-1.5-flash'];

    if (!supportedModels.includes(model)) {
      return Response.json({ message: 'Unsupported model' }, { status: 400 });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          const startTime = Date.now();

          // 상태 업데이트
          controller.enqueue(
            encoder.encode(sendStreamData({ type: 'status', data: 'AI가 책을 추천하고 있습니다...' }))
          );

          const geminiModel = genAI.getGenerativeModel({
            model: model,
          });

          // 이미 추천된 책들을 추적하기 위한 Set (히스토리 + 현재 세션)
          const recommendedBooks = new Set();

          // 히스토리에서 제외할 책들 추가
          excludedBooks.forEach((bookTitle) => {
            recommendedBooks.add(bookTitle.toLowerCase());
          });

          console.log(`제외할 책들 (${excludedBooks.length}권):`, excludedBooks);

          const enhancedPrompt = `
            다음 요청에 대해 10권의 도서를 추천해주세요. 간단하고 명확하게 작성해주세요.
            
            형식:
            책 제목: [책 제목]
            추천 이유: [1-2줄로 간단히 설명]
            
            요청: ${prompt}
            
            ${
              recommendedBooks.size > 0
                ? `
            제외할 책들 (이미 추천된 책들):
            ${Array.from(recommendedBooks)
              .map((book) => `- ${book}`)
              .join('\n')}
            `
                : ''
            }
            
            한국어로 응답하고, 각 책을 줄바꿈으로 구분해주세요.
            ${recommendedBooks.size > 0 ? '위에 나열된 책들은 이미 추천된 책들이므로 절대 포함하지 마세요.' : ''}
          `;

          // 추천 텍스트 전송
          controller.enqueue(
            encoder.encode(sendStreamData({ type: 'status', data: '도서 정보를 검색하고 있습니다...' }))
          );

          let recommendations = '';
          try {
            // 일반적인 방식으로 Gemini API 호출
            const result = await geminiModel.generateContent(enhancedPrompt);
            recommendations = result.response.text();

            // 응답 시간 측정 및 전송
            const responseTime = Date.now() - startTime;
            controller.enqueue(
              encoder.encode(
                sendStreamData({
                  type: 'response_time',
                  data: responseTime,
                })
              )
            );

            // 전체 추천 텍스트를 한 번에 전송
            // controller.enqueue(
            //   encoder.encode(
            //     sendStreamData({
            //       type: 'recommendations_stream',
            //       data: recommendations,
            //     })
            //   )
            // );
          } catch (error) {
            // 상세한 에러 로깅
            console.error('=== Gemini API Error Details ===');
            console.error('Error message:', error.message);
            console.error('Error name:', error.name);
            console.error('Error stack:', error.stack);
            console.error('Error code:', error.code);
            console.error('Error status:', error.status);
            console.error('Error statusText:', error.statusText);
            console.error('Full error object:', JSON.stringify(error, Object.getOwnPropertyNames(error), 2));
            console.error('=== End Error Details ===');

            let errorMessage = 'AI 추천 서비스에 일시적인 문제가 발생했습니다. 잠시 후 다시 시도해주세요.';
            let errorType = 'general';

            // 구체적인 에러 유형별 처리
            if (error.message.includes('503') || error.message.includes('overloaded')) {
              errorMessage = 'AI 서비스가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.';
              errorType = 'overload';
            } else if (error.message.includes('500') || error.message.includes('Internal Server Error')) {
              errorMessage = 'AI 서버 내부 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
              errorType = 'server_error';
            } else if (error.message.includes('429') || error.message.includes('rate limit')) {
              errorMessage = '요청 한도를 초과했습니다. 잠시 후 다시 시도해주세요.';
              errorType = 'rate_limit';
            } else if (error.message.includes('401') || error.message.includes('unauthorized')) {
              errorMessage = 'API 인증에 문제가 있습니다. 관리자에게 문의해주세요.';
              errorType = 'auth_error';
            } else if (error.message.includes('timeout') || error.message.includes('ETIMEDOUT')) {
              errorMessage = '요청 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.';
              errorType = 'timeout';
            } else if (error.message.includes('network') || error.message.includes('fetch')) {
              errorMessage = '네트워크 연결에 문제가 있습니다. 인터넷 연결을 확인해주세요.';
              errorType = 'network_error';
            }

            controller.enqueue(
              encoder.encode(
                sendStreamData({
                  type: 'error',
                  data: errorMessage,
                  errorType: errorType,
                  errorDetails: {
                    message: error.message,
                    code: error.code,
                    status: error.status,
                  },
                })
              )
            );
            controller.close();
            return;
          }

          // 책 정보들을 추출 (더 유연한 파싱)
          const bookInfos = [];
          const lines = recommendations
            .split('\n')
            .map((line) => line.trim())
            .filter((line) => line.length > 0);

          let currentBook = null;

          for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            // 책 제목 패턴 매칭 (다양한 형식 지원)
            if (
              line.includes('책 제목:') ||
              line.includes('제목:') ||
              line.includes('***') ||
              line.includes('**책 제목:**')
            ) {
              // 새로운 책 시작
              if (currentBook && currentBook.title) {
                bookInfos.push(currentBook);
              }
              currentBook = { title: null, reason: null };

              // 제목 추출
              let title = '';
              if (line.includes('책 제목:')) {
                title = line.replace(/^책\s*제목\s*[:：]\s*/, '').trim();
              } else if (line.includes('제목:')) {
                title = line.replace(/^제목\s*[:：]\s*/, '').trim();
              } else if (line.includes('**책 제목:**')) {
                title = line.replace(/\*\*책\s*제목\s*[:：]\*\*/, '').trim();
              } else if (line.includes('***')) {
                // *** 다음에 오는 라인이 제목일 가능성이 높음
                if (i + 1 < lines.length && !lines[i + 1].includes('ISBN:') && !lines[i + 1].includes('추천 이유:')) {
                  title = lines[i + 1];
                  i++; // 다음 라인 건너뛰기
                }
              }

              // 제목이 비어있지 않고 ***가 아닌 경우에만 설정
              if (title && title !== '***' && title.length > 0) {
                // 특수문자 제거 및 공백 정리
                currentBook.title = title
                  .replace(/[\[\](){}<>"'`~!@#$%^&*+=|\\:;?.,]/g, '') // 대부분의 특수문자 제거
                  .replace(/\*+/g, '') // 별표 제거
                  .replace(/^책\s*제목\s*/, '') // "책 제목" 제거
                  .trim();
              }
            }
            // 추천 이유 패턴 매칭
            else if (
              (line.includes('추천 이유:') ||
                line.includes('추천이유:') ||
                line.includes('이유:') ||
                line.includes('**추천 이유:**')) &&
              currentBook
            ) {
              let reason = line
                .replace('추천 이유:', '')
                .replace('추천이유:', '')
                .replace('이유:', '')
                .replace('**추천 이유:**', '')
                .trim();

              // 여러 줄에 걸친 추천 이유 처리
              let j = i + 1;
              while (
                j < lines.length &&
                !lines[j].includes('책 제목:') &&
                !lines[j].includes('제목:') &&
                !lines[j].includes('**책 제목:**') &&
                !lines[j].includes('***') &&
                !lines[j].includes('추천 이유:') &&
                !lines[j].includes('추천이유:') &&
                !lines[j].includes('이유:') &&
                !lines[j].includes('**추천 이유:**')
              ) {
                reason += ' ' + lines[j];
                j++;
              }
              i = j - 1; // 처리한 라인만큼 인덱스 조정

              // **** 제거 및 공백 정리
              currentBook.reason = reason.replace(/\*+/g, '').trim();
            }
            // 제목이 아직 없는 경우 현재 라인을 제목으로 처리
            else if (
              currentBook &&
              !currentBook.title &&
              !line.includes('추천 이유:') &&
              !line.includes('추천이유:') &&
              !line.includes('이유:') &&
              !line.includes('**추천 이유:**') &&
              !line.includes('책 제목:') &&
              !line.includes('제목:') &&
              !line.includes('**책 제목:**') &&
              line.length > 0
            ) {
              // 특수문자 제거 및 공백 정리
              currentBook.title = line
                .replace(/[\[\](){}<>"'`~!@#$%^&*+=|\\:;?.,]/g, '') // 대부분의 특수문자 제거
                .replace(/\*+/g, '') // 별표 제거
                .replace(/^책\s*제목\s*/, '') // "책 제목" 제거
                .trim();
            }
          }

          // 마지막 책 추가
          if (currentBook && currentBook.title) {
            bookInfos.push(currentBook);
          }

          console.log(
            '파싱된 책 정보:',
            bookInfos.map((book) => ({
              title: book.title,
              reason: book.reason,
            }))
          );

          // 최대 6개만 사용
          const limitedBookInfos = bookInfos.slice(0, 6);

          // 병렬 처리를 위한 검색 함수
          const searchBookDetails = async (bookInfo, index) => {
            const title = bookInfo.title;

            if (!title || title.trim() === '') {
              return null;
            }

            // 이미 추천된 책인지 확인 (정확한 매칭 + 부분 매칭)
            const titleLower = title.toLowerCase();
            const isAlreadyRecommended = Array.from(recommendedBooks).some((excludedBook) => {
              const excludedLower = excludedBook.toLowerCase();
              return (
                titleLower === excludedLower || titleLower.includes(excludedLower) || excludedLower.includes(titleLower)
              );
            });

            if (isAlreadyRecommended) {
              console.log(`이미 추천된 책 제외: "${title}"`);
              return null;
            }

            // 추천 이유가 없는 경우 기본 메시지 설정
            if (!bookInfo.reason || bookInfo.reason.trim() === '') {
              bookInfo.reason = 'AI가 추천한 도서입니다.';
            }

            // 제목에서 특수문자 제거 및 정리
            const cleanedTitle = extractMainTitle(title);

            try {
              const bookDetails = await searchBooksOnAladin(cleanedTitle);
              if (bookDetails) {
                bookDetails.recommendationReason = bookInfo.reason;
                return bookDetails;
              }
            } catch (error) {
              console.error(`Aladin API Error for "${cleanedTitle}":`, error);
            }

            return null;
          };

          // 병렬로 책 검색 실행
          const searchPromises = limitedBookInfos.map((bookInfo, index) => searchBookDetails(bookInfo, index));

          // 진행 상황 업데이트
          controller.enqueue(
            encoder.encode(
              sendStreamData({
                type: 'status',
                data: '도서 정보를 병렬로 검색하고 있습니다...',
              })
            )
          );

          // 병렬 검색 결과 처리
          const searchResults = await Promise.allSettled(searchPromises);
          const booksWithDetails = [];

          for (let i = 0; i < searchResults.length; i++) {
            const result = searchResults[i];
            if (result.status === 'fulfilled' && result.value) {
              const bookDetails = result.value;

              // 추천된 책 목록에 추가
              recommendedBooks.add(bookDetails.title.toLowerCase());

              booksWithDetails.push(bookDetails);

              // 개별 책 정보 스트리밍
              controller.enqueue(
                encoder.encode(
                  sendStreamData({
                    type: 'book',
                    data: bookDetails,
                  })
                )
              );

              // 충분한 책을 찾으면 중단
              if (booksWithDetails.length >= 6) {
                break;
              }
            }
          }

          // 완료 신호 전송 (responseTime 포함)
          const finalResponseTime = Date.now() - startTime;
          controller.enqueue(
            encoder.encode(
              sendStreamData({
                type: 'complete',
                data: {
                  books: booksWithDetails,
                  responseTime: finalResponseTime,
                },
              })
            )
          );

          console.log(`검색 완료: ${booksWithDetails.length}권의 유효한 도서를 찾았습니다.`);

          controller.close();
        } catch (error) {
          // 상세한 스트림 에러 로깅
          console.error('=== Stream Error Details ===');
          console.error('Error message:', error.message);
          console.error('Error name:', error.name);
          console.error('Error stack:', error.stack);
          console.error('Error code:', error.code);
          console.error('Error status:', error.status);
          console.error('Error statusText:', error.statusText);
          console.error('Full error object:', JSON.stringify(error, Object.getOwnPropertyNames(error), 2));
          console.error('=== End Stream Error Details ===');

          let errorMessage = '알 수 없는 오류가 발생했습니다.';
          let errorType = 'unknown';

          // 오류 유형에 따른 메시지 설정
          if (error.message.includes('API key')) {
            errorMessage = 'API 키 설정에 문제가 있습니다. 관리자에게 문의해주세요.';
            errorType = 'api_key_error';
          } else if (error.message.includes('network') || error.message.includes('fetch')) {
            errorMessage = '네트워크 연결에 문제가 있습니다. 인터넷 연결을 확인해주세요.';
            errorType = 'network_error';
          } else if (error.message.includes('timeout')) {
            errorMessage = '요청 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.';
            errorType = 'timeout_error';
          } else if (error.message.includes('rate limit')) {
            errorMessage = '요청 한도를 초과했습니다. 잠시 후 다시 시도해주세요.';
            errorType = 'rate_limit_error';
          } else if (error.message.includes('500') || error.message.includes('Internal Server Error')) {
            errorMessage = '서버 내부 오류가 발생했습니다. 잠시 후 다시 시도해주세요.';
            errorType = 'server_error';
          }

          controller.enqueue(
            encoder.encode(
              sendStreamData({
                type: 'error',
                data: errorMessage,
                errorType: errorType,
                errorDetails: {
                  message: error.message,
                  code: error.code,
                  status: error.status,
                  stack: error.stack,
                },
              })
            )
          );
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    // 상세한 최상위 에러 로깅
    console.error('=== Top Level Error Details ===');
    console.error('Error message:', error.message);
    console.error('Error name:', error.name);
    console.error('Error stack:', error.stack);
    console.error('Error code:', error.code);
    console.error('Error status:', error.status);
    console.error('Error statusText:', error.statusText);
    console.error('Full error object:', JSON.stringify(error, Object.getOwnPropertyNames(error), 2));
    console.error('=== End Top Level Error Details ===');

    return Response.json(
      {
        message: 'AI 추천을 가져오는 중 오류가 발생했습니다.',
        error: error.message,
        errorType: 'top_level_error',
        errorDetails: {
          message: error.message,
          code: error.code,
          status: error.status,
          stack: error.stack,
        },
      },
      { status: 500 }
    );
  }
}
