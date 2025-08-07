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
      page: data.page || null,
      hasSummary: data.hasBookSummary || false,
      detailLink: data.detailLink,
      summaryLink: data.summaryLink
        ? data.summaryLink + '?token=2cbe853f99198ce2c46640e3043ed2d1f2d52967a856e7d98e63485eee455f30a83c1567a5dbca48'
        : null,
    };
  } catch (error) {
    console.error('API search error:', error);
    return null;
  }
}

// 부제를 제거하고 메인 제목만 추출하는 함수
function extractMainTitle(fullTitle) {
  if (!fullTitle) return '';

  // 번호와 "책 제목:" 패턴 제거 (예: "1. 책 제목: 셔터 아일랜드" -> "셔터 아일랜드")
  let mainTitle = fullTitle.replace(/^\d+\.\s*책\s*제목\s*[:：]\s*/, '').trim();

  // "책 제목:" 패턴 제거 (번호가 없는 경우)
  mainTitle = mainTitle.replace(/^책\s*제목\s*[:：]\s*/, '').trim();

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

  // 대괄호 제거 (한글/영문 대괄호 모두 처리)
  mainTitle = mainTitle.replace(/[\[\]【】]/g, '').trim();

  // 《》 특수문자 제거
  mainTitle = mainTitle.replace(/[《》]/g, '').trim();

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

    console.log('bookInfo', bookInfo);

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

          const model = genAI.getGenerativeModel({
            model: 'gemini-2.5-flash',
            systemInstruction: `당신은 도서 추천 전문가입니다. 사용자의 요청에 따라 적절한 책을 추천해주세요.

주요 역할:
1. 사용자의 관심사, 취미, 상황에 맞는 책을 추천
2. 다양한 장르와 분야의 책을 균형있게 추천
3. 각 책에 대한 명확하고 설득력 있는 추천 이유 제공
4. 한국어로 자연스럽고 친근한 톤으로 응답

추천 시 고려사항:
- 사용자의 요청 의도를 정확히 파악
- 책의 내용, 저자, 출판사 등 기본 정보 포함
- 왜 이 책을 추천하는지 구체적인 이유 제시
- 사용자의 수준과 관심에 맞는 책 선택
- 최신 도서와 고전 도서의 균형

응답 형식:
- 책 제목과 추천 이유를 명확히 구분
- 각 책마다 2-3줄의 추천 이유 제공
- 한국어로 작성하며 친근하고 이해하기 쉬운 표현 사용
- 최대 10권까지 추천 가능

책 추천 시 주의사항:
- 부적절하거나 유해한 내용의 책은 추천하지 않음
- 저작권 문제가 있는 책은 추천하지 않음
- 사용자의 개인정보나 민감한 정보를 요구하지 않음
- 객관적이고 신뢰할 수 있는 정보만 제공`,
          });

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
            
            ${
              recommendedBooks.size > 0
                ? `
            다음 책들은 이미 추천되었으므로 제외해주세요:
            ${Array.from(recommendedBooks)
              .map((book) => `- ${book}`)
              .join('\n')}
            `
                : ''
            }
            
            응답은 한국어로 하고, 각 책을 구분선이나 줄바꿈으로 구분해주세요.
            추천 이유는 반드시 포함해주세요.
            ${recommendedBooks.size > 0 ? '이미 추천된 책은 절대 포함하지 마세요.' : ''}
          `;

          // 추천 텍스트 전송
          controller.enqueue(
            encoder.encode(sendStreamData({ type: 'status', data: '지금 열심히 책을 찾고 있어요...' }))
          );

          let result;
          try {
            result = await model.generateContent(enhancedPrompt);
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
              !line.includes('책 제목:') &&
              !line.includes('제목:') &&
              !line.includes('**책 제목:**') &&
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
                  책 제목에는 특수문자나 부제를 포함하지 말고 간단명료하게 작성해주세요.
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
            // controller.enqueue(
            //   encoder.encode(
            //     sendStreamData({
            //       type: 'status',
            //       data: `${validBookCount + 1}번째 유효한 도서 정보를 검색하고 있습니다...`,
            //     })
            //   )
            // );

            // 제목에서 특수문자 제거 및 정리
            const cleanedTitle = extractMainTitle(title);
            console.log(`Original title: "${title}" -> Cleaned title: "${cleanedTitle}"`);

            let bookDetails;
            try {
              bookDetails = await searchBooksOnAladin(cleanedTitle);
            } catch (error) {
              console.error(`Aladin API Error for "${cleanedTitle}":`, error);
              // 알라딘 API 오류 시에도 계속 진행 (다른 책들은 검색)
              continue;
            }

            if (bookDetails) {
              // 추천 이유와 ISBN 추가
              bookDetails.recommendationReason = bookInfo.reason;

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
