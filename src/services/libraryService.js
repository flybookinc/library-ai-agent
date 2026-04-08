import { log, error } from '../lib/logger';

function parseBool(value) {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'true' || v === 'y' || v === 'yes' || v === '1') return true;
    if (v === 'false' || v === 'n' || v === 'no' || v === '0' || v === '') return false;
  }
  return Boolean(value);
}

/**
 * bookExist 소장 여부 응답 파싱
 * @see docs/정보나루_소장도서조회.json — response.result.hasBook / loanAvailable ("Y" | "N")
 */
function extractBookExistPayload(data) {
  if (!data || typeof data !== 'object') return null;

  const r = data.response?.result;
  if (r && typeof r === 'object' && 'hasBook' in r) return r;

  if (data.result && typeof data.result === 'object' && 'hasBook' in data.result) {
    return data.result;
  }

  if ('hasBook' in data) return data;

  return null;
}

/**
 * 정보나루 bookExist API로 도서관 소장 여부 확인
 * @param {string} isbn13 - ISBN13 코드
 * @param {string} regionCode - 도서관 코드 (기본값: 동대문구정보화도서관 111065)
 * @returns {Object|null} { available, loanAvailable?, library, bookDetails }
 */
export async function checkLibraryAvailability(isbn13, regionCode = '111065') {
  try {
    if (!isbn13) {
      error('ISBN13 is required for library availability check');
      return null;
    }

    if (!process.env.DATA4LIBRARY_AUTH_KEY) {
      error('DATA4LIBRARY_AUTH_KEY is not set');
      return null;
    }

    const normalizedIsbn = isbn13.replace(/-/g, '');

    const params = new URLSearchParams({
      authKey: process.env.DATA4LIBRARY_AUTH_KEY,
      libCode: String(regionCode),
      isbn13: normalizedIsbn,
    });
    const apiUrl = `https://api2.flybook.kr/proxy/api/bookExist?${params.toString()}`;

    log(`bookExist: ISBN ${normalizedIsbn}, libCode ${regionCode}`);

    const response = await fetch(apiUrl, {
      cache: 'no-store',
    });

    if (!response.ok) {
      error(`Library API error: ${response.status} ${response.statusText}`);
      return null;
    }

    let data;
    try {
      data = JSON.parse(await response.text());
    } catch (parseError) {
      error('JSON parse error:', parseError);
      return null;
    }

    const payload = extractBookExistPayload(data);
    if (!payload || !('hasBook' in payload)) {
      error('Invalid bookExist response: missing hasBook', data);
      return null;
    }

    const hasBook = parseBool(payload.hasBook);
    const loanAvailable =
      payload.loanAvailable !== undefined && payload.loanAvailable !== null
        ? parseBool(payload.loanAvailable)
        : undefined;

    log(`bookExist: hasBook=${hasBook}, loanAvailable=${loanAvailable}`);

    const libName = payload.libNm ?? data?.response?.libNm ?? data?.libNm ?? null;

    const base = {
      available: hasBook,
      loanAvailable,
      library: {
        libCode: regionCode,
        libName: libName || `Library ${regionCode}`,
      },
      bookDetails: [],
    };

    return base;
  } catch (err) {
    error('Library availability check error:', err);
    return null;
  }
}

/**
 * 여러 ISBN에 대해 도서관 소장 여부 일괄 확인
 * @param {Array<string>} isbn13s - ISBN13 코드 배열
 * @param {string} regionCode - 도서관 지역 코드
 * @returns {Map<string, Object>} ISBN별 소장 정보 맵
 */
export async function checkBulkLibraryAvailability(isbn13s, regionCode = '111065') {
  const results = new Map();

  // 병렬 처리 (최대 5개 동시 요청)
  const batchSize = 5;
  for (let i = 0; i < isbn13s.length; i += batchSize) {
    const batch = isbn13s.slice(i, i + batchSize);
    const promises = batch.map(async (isbn) => {
      const result = await checkLibraryAvailability(isbn, regionCode);
      return { isbn, result };
    });

    const batchResults = await Promise.all(promises);
    batchResults.forEach(({ isbn, result }) => {
      results.set(isbn, result);
    });

    // API 요청 간 딜레이 (과부하 방지)
    if (i + batchSize < isbn13s.length) {
      await new Promise(resolve => setTimeout(resolve, 200));
    }
  }

  return results;
}

/**
 * 도서관 소장 여부에 따라 책 필터링
 * @param {Array<Object>} books - 책 정보 배열 (isbn13 필드 필요)
 * @param {string} regionCode - 도서관 지역 코드
 * @returns {Promise<Array<Object>>} 소장된 책 배열
 */
export async function filterAvailableBooks(books, regionCode = '111065') {
  const isbn13s = books
    .map(book => book.isbn13 || book.isbn)
    .filter(isbn => isbn && isbn.length >= 13);

  if (isbn13s.length === 0) {
    log('No valid ISBN13s found for library availability check');
    return books;
  }

  log(`Checking library availability for ${isbn13s.length} books`);

  const availabilityMap = await checkBulkLibraryAvailability(isbn13s, regionCode);

  const availableBooks = books.filter(book => {
    const isbn = book.isbn13 || book.isbn;
    const availability = availabilityMap.get(isbn);

    if (availability && availability.available) {
      log(`Book "${book.title}" is available at library`);
      return true;
    }

    log(`Book "${book.title}" is NOT available at library`);
    return false;
  });

  log(`Filtered to ${availableBooks.length} available books out of ${books.length}`);
  return availableBooks;
}
