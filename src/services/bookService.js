import { log, error } from "../lib/logger";
import { extractMainTitle, extractKeywords } from "../lib/bookUtils";
import { safeStringify } from "../lib/jsonUtils";
import { filterAvailableBooks } from "./libraryService";

/**
 * ISBN으로 책 번호 찾기 (API 사용)
 * @param {string} isbn - ISBN 번호
 * @returns {Object|null} 책 정보 또는 null
 */
export async function findBookIdByIsbn(isbn) {
  try {
    if (!isbn) return null;

    // ISBN 정규화 (하이픈 제거)
    const normalizedIsbn = isbn.replace(/-/g, "");

    // 외부 API 호출
    const response = await fetch(
      `https://mapi.flybook.kr/book/isbn/${normalizedIsbn}?includeSummary=true`
    );

    if (!response.ok) {
      error(`API request failed: ${response.status} ${response.statusText}`);
      return null;
    }

    const result = await response.json();

    // API 응답 구조 확인
    if (result.status !== "success") {
      error(`API error: ${result.message}`);
      return null;
    }

    const data = result.data;
    let summaryMarkdown =
      data?.bookSummary?.summary ??
      (typeof data?.bookSummary === "string" ? data.bookSummary : null) ??
      data?.summary ??
      data?.summaryMarkdown ??
      data?.aiSummary ??
      null;

    // ISBN 응답에는 요약 본문이 비어 있는 경우가 많고, 실제 마크다운은 /book/{id}/summary 에 있다.
    if (!summaryMarkdown && data?.id && data?.hasBookSummary) {
      try {
        const sumRes = await fetch(
          `https://mapi.flybook.kr/book/${data.id}/summary`
        );
        if (sumRes.ok) {
          const sumJson = await sumRes.json();
          const payload = sumJson?.data;
          summaryMarkdown =
            payload?.summary ??
            (typeof payload === "string" ? payload : null) ??
            null;
        }
      } catch (e) {
        log("book summary fetch failed:", e?.message ?? e);
      }
    }

    // API 응답에서 book ID와 summary 정보 반환
    return {
      id: data.id || null,
      page: data.page || null,
      bookImg: data.bookImg || null,
      avgRating: data.avgRating || null,
      bookreadCount: data.bookreadCount || null,
      hasSummary: data.hasBookSummary || false,
      summaryMarkdown,
      detailLink: data.detailLink,
      summaryLink: data.summaryLink
        ? data.summaryLink +
          "?token=2cbe853f99198ce2c46640e3043ed2d1f2d52967a856e7d98e63485eee455f30a83c1567a5dbca48"
        : null,
    };
  } catch (error) {
    error("API search error:", error);
    return null;
  }
}

/**
 * 알라딘 API로 책 검색
 * @param {string} bookTitle - 책 제목
 * @returns {Object|null} 책 정보 또는 null
 */
export async function searchBooksOnAladin(bookTitle) {
  try {
    // 부제를 제거하고 메인 제목만 추출
    const mainTitle = extractMainTitle(bookTitle);
    log(`Original title: "${bookTitle}" -> Main title: "${mainTitle}"`);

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

    log("bookInfo", bookInfo);

    if (bookId) {
      log(`Found book: ${book.title} (ID: ${bookId})`);
    } else {
      log(`No book found in database: ${book.title}`);
    }

    const bookData = {
      id: bookId,
      title: book.title,
      author: book.author,
      description: book.description,
      isbn: book.isbn,
      isbn13: book.isbn13,
      publisher: book.publisher,
      pubDate: book.pubDate,
      price: book.priceSales,
      page: bookInfo?.page,
      cover: bookInfo?.bookImg
        ? bookInfo?.bookImg
        : book.cover?.replace("coversum", "cover500"),
      avgRating: bookInfo.avgRating || null,
      bookreadCount: bookInfo.bookreadCount || null,
      detailLink: bookInfo?.detailLink,
      summaryLink: bookInfo?.summaryLink,
      summaryMarkdown: bookInfo?.summaryMarkdown ?? null,
    };

    log(`Book data for "${book.title}":`, {
      detailLink: bookData.detailLink,
      summaryLink: bookData.summaryLink,
      bookId: bookId,
    });

    return bookData;
  } catch (error) {
    error("Aladin search error:", error);
    return null;
  }
}

/**
 * 여러 책에 대해 상세 정보를 검색하는 함수
 * @param {Array} bookInfos - 책 정보 배열
 * @param {Set} recommendedBooks - 이미 추천된 책 목록
 * @param {number} maxValidBooks - 최대 유효한 책 수
 * @param {Object} options - 추가 옵션
 * @param {string} options.libraryRegionCode - 도서관 지역 코드 (기본값: '111065' 동대문구정보화도서관)
 * @param {boolean} options.filterByLibrary - 도서관 소장 여부로 필터링 여부 (기본값: true)
 * @returns {Array} 상세 정보가 포함된 책 배열
 */
export async function searchBooksWithDetails(
  bookInfos,
  recommendedBooks,
  maxValidBooks = 6,
  options = {}
) {
  const booksWithDetails = [];
  let validBookCount = 0;
  let retryCount = 0;
  const maxRetries = 3;

  for (let i = 0; i < bookInfos.length && validBookCount < maxValidBooks; i++) {
    const bookInfo = bookInfos[i];
    const title = bookInfo.title;

    // 제목이 없는 경우 건너뛰기
    if (!title || title.trim() === "") {
      log(`Skipping book - no title`);
      continue;
    }

    // 이미 추천된 책인지 확인
    if (recommendedBooks.has(title.toLowerCase())) {
      log(`Skipping duplicate book: ${title}`);
      retryCount++;
      continue;
    }

    // 추천 이유가 없는 경우 기본 메시지 설정
    if (!bookInfo.reason || bookInfo.reason.trim() === "") {
      bookInfo.reason = "AI가 추천한 도서입니다.";
    }

    // 제목에서 특수문자 제거 및 정리
    const cleanedTitle = extractMainTitle(title);
    log(`Original title: "${title}" -> Cleaned title: "${cleanedTitle}"`);

    let bookDetails;
    try {
      bookDetails = await searchBooksOnAladin(cleanedTitle);

      // 검색 실패 시 키워드로 재시도
      if (!bookDetails) {
        const keywords = extractKeywords(title);
        if (keywords && keywords !== cleanedTitle) {
          log(`Retrying with keywords: "${keywords}"`);
          bookDetails = await searchBooksOnAladin(keywords);
        }
      }
    } catch (err) {
      error(`Aladin API Error for "${cleanedTitle}":`, err);
      continue;
    }

    if (bookDetails) {
      // 추천 이유와 ISBN 추가
      bookDetails.recommendationReason = bookInfo.reason;

      // 추천된 책 목록에 추가
      recommendedBooks.add(bookDetails.title.toLowerCase());

      booksWithDetails.push(bookDetails);
      validBookCount++;
    }
  }

  // 도서관 소장 필터링 적용
  const {
    libraryRegionCode = process.env.LIBRARY_REGION_CODE || '111065', // 기본값: 동대문구정보화도서관
    filterByLibrary = false, // 기본적으로 필터링 비활성화 (도서관 API 오류 대응)
  } = options;

  let filteredBooks = booksWithDetails;

  if (filterByLibrary && booksWithDetails.length > 0) {
    log('Applying library availability filter...');
    filteredBooks = await filterAvailableBooks(booksWithDetails, libraryRegionCode);

    if (filteredBooks.length < booksWithDetails.length) {
      log(`Library filter removed ${booksWithDetails.length - filteredBooks.length} books not available at library`);
    }

    // 필터링 후 결과가 너무 적으면 원본 반환 (최소 3권 이상 유지)
    if (filteredBooks.length < 3 && booksWithDetails.length >= 3) {
      log(`Library filter left only ${filteredBooks.length} books, returning unfiltered results`);
      return booksWithDetails.slice(0, maxValidBooks);
    }
  }

  return filteredBooks;
}

/**
 * 알라딘 API로 책 검색 (간단한 검색)
 * @param {string} query - 검색어
 * @param {number} maxResults - 최대 결과 수 (기본값: 5)
 * @returns {Array} 책 정보 배열
 */
export async function searchBooks(query, maxResults = 5) {
  try {
    if (!query) {
      throw new Error("검색어가 필요합니다.");
    }

    // 알라딘 API 엔드포인트
    const aladinUrl = `http://www.aladin.co.kr/ttb/api/ItemSearch.aspx?ttbkey=${
      process.env.ALADIN_API_KEY
    }&Query=${encodeURIComponent(
      query
    )}&QueryType=Title&MaxResults=${maxResults}&start=1&SearchTarget=Book&output=js&Version=20131101`;

    const response = await fetch(aladinUrl);
    const data = await response.json();

    if (data.errorCode) {
      throw new Error(`알라딘 API 오류: ${data.errorMessage}`);
    }

    // 책 정보 정리
    const books = data.item.map((book) => ({
      title: book.title,
      author: book.author,
      cover: book.cover?.replace("coversum", "cover500"),
      description: book.description,
      isbn: book.isbn,
      publisher: book.publisher,
      pubDate: book.pubDate,
      price: book.priceStandard,
    }));

    return books;
  } catch (error) {
    error("Book search error:", error);
    throw error;
  }
}

/**
 * 추천결과를 백엔드 서버에 저장
 * @param {Object} recommendationData - 저장할 추천 데이터
 * @param {string} recommendationData.userQuery - 사용자 검색어
 * @param {Array} recommendationData.books - 추천된 책 목록
 * @param {string} recommendationData.recommendationType - 추천 타입 (예: 'keyword', 'ment')
 * @param {Object} recommendationData.metadata - 추가 메타데이터
 * @returns {Object} 저장 결과
 */
export async function saveRecommendationResult(recommendationData) {
  try {
    if (
      !recommendationData ||
      !recommendationData.userQuery ||
      !recommendationData.books
    ) {
      throw new Error("필수 추천 데이터가 누락되었습니다.");
    }

    const payload = {
      userQuery: recommendationData.userQuery,
      books: recommendationData.books,
      originalRecommendations: recommendationData.originalRecommendations,
      ment: recommendationData.ment,
      timestamp: new Date().toISOString(),
    };

    log("payload", payload);

    const response = await fetch(
      "https://mapi.flybook.kr/book-recommendation/save-result",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: safeStringify(payload),
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      error(
        `백엔드 API 저장 실패: ${response.status} ${response.statusText}`,
        errorText
      );
      throw new Error(
        `백엔드 API 저장 실패: ${response.status} ${response.statusText}`
      );
    }

    const result = await response.json();
    log("추천결과 저장 성공:", result);
    log("추천결과 저장 성공:", result.data.books);

    return {
      success: true,
      data: result.data,
      message: "추천결과가 성공적으로 저장되었습니다.",
    };
  } catch (error) {
    error("추천결과 저장 오류:", error);
    return {
      success: false,
      error: error.message,
      message: "추천결과 저장에 실패했습니다.",
    };
  }
}
