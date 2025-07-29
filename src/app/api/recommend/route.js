import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_GEMINI_API_KEY);

// ISBN으로 책 번호 찾기 (API 사용)
async function findBookIdByIsbn(isbn) {
  try {
    if (!isbn) return null;

    // ISBN 정규화 (하이픈 제거)
    const normalizedIsbn = isbn.replace(/-/g, '');

    // 외부 API 호출
    const response = await fetch(`https://mapi.flybook.kr/book/isbn/${normalizedIsbn}`);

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

    // API 응답에서 book ID와 summary 정보 반환
    return {
      id: data.id || null,
      hasSummary: data.hasBookSummary || false,
    };
  } catch (error) {
    console.error('API search error:', error);
    return null;
  }
}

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

    // ISBN으로 책 번호 찾기 (API 사용)
    const bookInfo = await findBookIdByIsbn(book.isbn13);
    const bookId = bookInfo?.id;

    // bookDetailLink는 항상 설정 (bookId가 있는 경우)
    const bookDetailLink = bookId ? `https://www.flybook.kr/book/${bookId}` : null;

    console.log('bookDetailLink', bookDetailLink);

    // summaryLink는 BookSummary가 있는 경우에만 설정
    let summaryLink = null;
    if (bookId && bookInfo?.hasSummary) {
      summaryLink = `https://m.flybook.kr/book/${bookId}/summary`;
    }

    if (bookId) {
      console.log(`Found book: ${book.title} (ID: ${bookId})`);
      if (summaryLink) {
        console.log(`Book has summary: ${book.title}`);
      }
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
      bookDetailLink: bookDetailLink,
      summaryLink: summaryLink,
    };

    console.log(`Book data for "${book.title}":`, {
      bookDetailLink: bookData.bookDetailLink,
      summaryLink: bookData.summaryLink,
      bookId: bookId,
    });

    return bookData;
  } catch (error) {
    console.error('Aladin search error:', error);
    return null;
  }
}

// 스트리밍 응답을 위한 헬퍼 함수
function sendStreamData(data) {
  return `data: ${JSON.stringify(data)}\n\n`;
}

export async function POST(request) {
  try {
    const { prompt } = await request.json();

    if (!prompt) {
      return Response.json({ message: 'Prompt is required' }, { status: 400 });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          // 상태 업데이트
          controller.enqueue(
            encoder.encode(sendStreamData({ type: 'status', data: 'AI가 책을 추천하고 있습니다...' }))
          );

          const model = genAI.getGenerativeModel({ model: 'gemini-2.5-pro' });

          // 이미 추천된 책들을 추적하기 위한 Set
          const recommendedBooks = new Set();

          const enhancedPrompt = `
            다음 요청에 대해 10권의 도서를 추천해주세요. 각 책에 대해 다음 형식 중 하나로 제공해주세요:
            
            형식 1:
            책 제목: [책 제목]
            추천 이유: [2-3줄로 간단히 설명]
            
            형식 2:
            [책 제목]
            추천 이유: [2-3줄로 간단히 설명]
            
            형식 3:
            **책 제목:** [책 제목]
            **추천 이유:** [2-3줄로 간단히 설명]
            
            요청: ${prompt}
            
            응답은 한국어로 하고, 각 책을 구분선이나 줄바꿈으로 구분해주세요.
            추천 이유는 반드시 포함해주세요.
          `;

          // 추천 텍스트 전송
          controller.enqueue(
            encoder.encode(sendStreamData({ type: 'status', data: '도서 정보를 검색하고 있습니다...' }))
          );

          let result;
          try {
            result = await model.generateContent(enhancedPrompt);
            const recommendations = result.response.text();
          } catch (error) {
            console.error('Gemini API Error:', error);

            // 503 오류 (서비스 과부하) 처리
            if (error.message.includes('503') || error.message.includes('overloaded')) {
              controller.enqueue(
                encoder.encode(
                  sendStreamData({
                    type: 'error',
                    data: 'AI 서비스가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.',
                  })
                )
              );
            } else {
              controller.enqueue(
                encoder.encode(
                  sendStreamData({
                    type: 'error',
                    data: 'AI 추천 서비스에 일시적인 문제가 발생했습니다. 잠시 후 다시 시도해주세요.',
                  })
                )
              );
            }
            controller.close();
            return;
          }

          const recommendations = result.response.text();

          // 추천 텍스트 전송
          controller.enqueue(encoder.encode(sendStreamData({ type: 'recommendations', data: recommendations })));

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
              let title = line;
              if (line.includes('책 제목:')) {
                title = line.replace('책 제목:', '').trim();
              } else if (line.includes('제목:')) {
                title = line.replace('제목:', '').trim();
              } else if (line.includes('**책 제목:**')) {
                title = line.replace('**책 제목:**', '').trim();
              } else if (line.includes('***')) {
                // *** 다음에 오는 라인이 제목일 가능성이 높음
                if (i + 1 < lines.length && !lines[i + 1].includes('ISBN:') && !lines[i + 1].includes('추천 이유:')) {
                  title = lines[i + 1];
                  i++; // 다음 라인 건너뛰기
                }
              }

              if (title && title !== '***') {
                // **** 제거 및 공백 정리
                currentBook.title = title.replace(/\*+/g, '').trim();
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
              line.length > 0
            ) {
              // **** 제거 및 공백 정리
              currentBook.title = line.replace(/\*+/g, '').trim();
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

          // 최대 10개만 사용
          const limitedBookInfos = bookInfos.slice(0, 10);

          // 각 책에 대해 알라딘 API로 상세 정보 검색
          const booksWithDetails = [];
          let validBookCount = 0;
          const maxValidBooks = 6; // 최종적으로 표시할 유효한 책의 수
          let retryCount = 0;
          const maxRetries = 3; // 최대 재시도 횟수

          for (let i = 0; i < limitedBookInfos.length && validBookCount < maxValidBooks; i++) {
            const bookInfo = limitedBookInfos[i];
            const title = bookInfo.title;

            // 제목이 없는 경우 건너뛰기
            if (!title || title.trim() === '') {
              console.log(`Skipping book - no title`);
              continue;
            }

            // 이미 추천된 책인지 확인
            if (recommendedBooks.has(title.toLowerCase())) {
              console.log(`Skipping duplicate book: ${title}`);

              // 중복된 책이 너무 많으면 새로운 추천 요청
              retryCount++;
              if (retryCount >= maxRetries) {
                console.log('Too many duplicate books, requesting new recommendations...');

                // 새로운 추천 요청
                const retryPrompt = `
                  다음 요청에 대해 10권의 도서를 추천해주세요. 각 책에 대해 다음 형식 중 하나로 제공해주세요:
                  
                  형식 1:
                  책 제목: [책 제목]
                  추천 이유: [2-3줄로 간단히 설명]
                  
                  형식 2:
                  [책 제목]
                  추천 이유: [2-3줄로 간단히 설명]
                  
                  형식 3:
                  **책 제목:** [책 제목]
                  **추천 이유:** [2-3줄로 간단히 설명]
                  
                  요청: ${prompt}
                  
                  다음 책들은 이미 추천되었으므로 제외해주세요:
                  ${Array.from(recommendedBooks)
                    .map((book) => `- ${book}`)
                    .join('\n')}
                  
                  응답은 한국어로 하고, 각 책을 구분선이나 줄바꿈으로 구분해주세요.
                  추천 이유는 반드시 포함해주세요.
                  이미 추천된 책은 절대 포함하지 마세요.
                `;

                try {
                  const retryResult = await model.generateContent(retryPrompt);
                  const newRecommendations = retryResult.response.text();

                  // 새로운 추천 결과 파싱 및 처리
                  const newBookInfos = [];
                  const newLines = newRecommendations
                    .split('\n')
                    .map((line) => line.trim())
                    .filter((line) => line.length > 0);

                  let newCurrentBook = null;

                  for (let j = 0; j < newLines.length; j++) {
                    const line = newLines[j];

                    if (
                      line.includes('책 제목:') ||
                      line.includes('제목:') ||
                      line.includes('***') ||
                      line.includes('**책 제목:**')
                    ) {
                      if (newCurrentBook && newCurrentBook.title) {
                        newBookInfos.push(newCurrentBook);
                      }
                      newCurrentBook = { title: null, reason: null };

                      let title = line;
                      if (line.includes('책 제목:')) {
                        title = line.replace('책 제목:', '').trim();
                      } else if (line.includes('제목:')) {
                        title = line.replace('제목:', '').trim();
                      } else if (line.includes('**책 제목:**')) {
                        title = line.replace('**책 제목:**', '').trim();
                      } else if (line.includes('***')) {
                        if (
                          j + 1 < newLines.length &&
                          !newLines[j + 1].includes('ISBN:') &&
                          !newLines[j + 1].includes('추천 이유:')
                        ) {
                          title = newLines[j + 1];
                          j++;
                        }
                      }

                      if (title && title !== '***') {
                        newCurrentBook.title = title.replace(/\*+/g, '').trim();
                      }
                    } else if (
                      (line.includes('추천 이유:') ||
                        line.includes('추천이유:') ||
                        line.includes('이유:') ||
                        line.includes('**추천 이유:**')) &&
                      newCurrentBook
                    ) {
                      let reason = line
                        .replace('추천 이유:', '')
                        .replace('추천이유:', '')
                        .replace('이유:', '')
                        .replace('**추천 이유:**', '')
                        .trim();

                      let k = j + 1;
                      while (
                        k < newLines.length &&
                        !newLines[k].includes('책 제목:') &&
                        !newLines[k].includes('제목:') &&
                        !newLines[k].includes('**책 제목:**') &&
                        !newLines[k].includes('***') &&
                        !newLines[k].includes('추천 이유:') &&
                        !newLines[k].includes('추천이유:') &&
                        !newLines[k].includes('이유:') &&
                        !newLines[k].includes('**추천 이유:**')
                      ) {
                        reason += ' ' + newLines[k];
                        k++;
                      }
                      j = k - 1;

                      newCurrentBook.reason = reason.replace(/\*+/g, '').trim();
                    } else if (
                      newCurrentBook &&
                      !newCurrentBook.title &&
                      !line.includes('추천 이유:') &&
                      !line.includes('추천이유:') &&
                      !line.includes('이유:') &&
                      !line.includes('**추천 이유:**') &&
                      line.length > 0
                    ) {
                      newCurrentBook.title = line.replace(/\*+/g, '').trim();
                    }
                  }

                  if (newCurrentBook && newCurrentBook.title) {
                    newBookInfos.push(newCurrentBook);
                  }

                  // 새로운 책 정보를 기존 배열에 추가
                  limitedBookInfos.push(...newBookInfos.slice(0, 5)); // 최대 5개만 추가
                  retryCount = 0; // 재시도 카운트 리셋
                } catch (error) {
                  console.error('Retry recommendation error:', error);
                  continue;
                }
              }
              continue;
            }

            // 추천 이유가 없는 경우 기본 메시지 설정
            if (!bookInfo.reason || bookInfo.reason.trim() === '') {
              bookInfo.reason = 'AI가 추천한 도서입니다.';
            }

            // 진행 상황 업데이트
            controller.enqueue(
              encoder.encode(
                sendStreamData({
                  type: 'status',
                  data: `${validBookCount + 1}번째 유효한 도서 정보를 검색하고 있습니다...`,
                })
              )
            );

            let bookDetails;
            try {
              bookDetails = await searchBooksOnAladin(title);
            } catch (error) {
              console.error(`Aladin API Error for "${title}":`, error);
              // 알라딘 API 오류 시에도 계속 진행 (다른 책들은 검색)
              continue;
            }

            if (bookDetails) {
              // 추천 이유와 ISBN 추가
              bookDetails.recommendationReason = bookInfo.reason;

              // AI가 제공한 ISBN으로도 책 번호 찾기 시도 (API 사용)
              if (bookDetails.isbn13) {
                const aiBookInfo = await findBookIdByIsbn(bookDetails.isbn13);
                const aiBookId = aiBookInfo?.id;
                if (aiBookId) {
                  // bookDetailLink 설정
                  bookDetails.bookDetailLink = `https://www.flybook.kr/book/${aiBookId}`;

                  // BookSummary 존재 여부 확인하여 summaryLink 설정
                  if (aiBookInfo?.hasSummary) {
                    bookDetails.summaryLink = `https://m.flybook.kr/book/${aiBookId}/summary`;
                    console.log(`Found book with AI ISBN summary: ${bookDetails.title} (ID: ${aiBookId})`);
                  } else {
                    console.log(`Found book with AI ISBN (no summary): ${bookDetails.title} (ID: ${aiBookId})`);
                  }
                }
              }

              // 추천된 책 목록에 추가
              recommendedBooks.add(bookDetails.title.toLowerCase());

              booksWithDetails.push(bookDetails);
              validBookCount++;

              // 개별 책 정보 스트리밍
              controller.enqueue(
                encoder.encode(
                  sendStreamData({
                    type: 'book',
                    data: bookDetails,
                  })
                )
              );
            }
          }

          // 완료 신호 전송
          controller.enqueue(
            encoder.encode(
              sendStreamData({
                type: 'complete',
                data: { books: booksWithDetails },
              })
            )
          );

          console.log(`검색 완료: ${booksWithDetails.length}권의 유효한 도서를 찾았습니다.`);

          controller.close();
        } catch (error) {
          console.error('Stream error:', error);

          let errorMessage = '알 수 없는 오류가 발생했습니다.';

          // 오류 유형에 따른 메시지 설정
          if (error.message.includes('API key')) {
            errorMessage = 'API 키 설정에 문제가 있습니다. 관리자에게 문의해주세요.';
          } else if (error.message.includes('network') || error.message.includes('fetch')) {
            errorMessage = '네트워크 연결에 문제가 있습니다. 인터넷 연결을 확인해주세요.';
          } else if (error.message.includes('timeout')) {
            errorMessage = '요청 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.';
          } else if (error.message.includes('rate limit')) {
            errorMessage = '요청 한도를 초과했습니다. 잠시 후 다시 시도해주세요.';
          }

          controller.enqueue(
            encoder.encode(
              sendStreamData({
                type: 'error',
                data: errorMessage,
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
