/**
 * 부제를 제거하고 메인 제목만 추출하는 함수
 * @param {string} fullTitle - 전체 제목
 * @returns {string} 정리된 메인 제목
 */
export function extractMainTitle(fullTitle) {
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

  // 『』 특수문자 제거
  mainTitle = mainTitle.replace(/[『』]/g, '').trim();

  // 추가 특수문자 제거
  // 따옴표 제거 (한글/영문 따옴표 모두)
  mainTitle = mainTitle.replace(/[""'""'']/g, '').trim();

  // 별표 제거
  mainTitle = mainTitle.replace(/\*+/g, '').trim();

  // 언더스코어 제거
  mainTitle = mainTitle.replace(/_+/g, '').trim();

  // 백틱 제거
  mainTitle = mainTitle.replace(/`+/g, '').trim();

  // 파이프 제거
  mainTitle = mainTitle.replace(/\|+/g, '').trim();

  // 등호 제거
  mainTitle = mainTitle.replace(/=+/g, '').trim();

  // 플러스 제거
  mainTitle = mainTitle.replace(/\+/g, '').trim();

  // 앰퍼샌드 제거
  mainTitle = mainTitle.replace(/&/g, '').trim();

  // 퍼센트 제거
  mainTitle = mainTitle.replace(/%/g, '').trim();

  // 달러 기호 제거
  mainTitle = mainTitle.replace(/\$/g, '').trim();

  // 골뱅이 제거
  mainTitle = mainTitle.replace(/@/g, '').trim();

  // 캐럿 제거
  mainTitle = mainTitle.replace(/\^/g, '').trim();

  // 물결표 제거
  mainTitle = mainTitle.replace(/~/g, '').trim();

  // 세미콜론 제거
  mainTitle = mainTitle.replace(/;/g, '').trim();

  // 쉼표 제거
  mainTitle = mainTitle.replace(/,/g, '').trim();

  // 점 제거 (마침표는 유지)
  mainTitle = mainTitle.replace(/\.{2,}/g, '').trim();

  // 연속된 공백을 하나로 정리
  mainTitle = mainTitle.replace(/\s+/g, ' ').trim();

  return mainTitle;
}

/**
 * 복잡한 제목에서 핵심 키워드 추출
 * @param {string} fullTitle - 전체 제목
 * @returns {string} 추출된 키워드
 */
export function extractKeywords(fullTitle) {
  if (!fullTitle) return '';

  // 세트 도서 패턴 제거
  let keywords = fullTitle
    .replace(/세트\s*\(전\d+권\)/gi, '')
    .replace(/세트\s*\(전\d+권\)/gi, '')
    .replace(/\(전\d+권\)/gi, '')
    .replace(/전\d+권/gi, '')
    .replace(/전\d+권/gi, '')
    .trim();

  // 슬래시로 구분된 여러 책 중 첫 번째 책만 사용
  if (keywords.includes('/')) {
    keywords = keywords.split('/')[0].trim();
  }

  // 괄호 안의 설명 제거
  keywords = keywords.replace(/\([^)]*\)/g, '').trim();

  return keywords;
}

/**
 * AI 추천 텍스트에서 책 정보를 파싱하는 함수
 * @param {string} recommendations - AI 추천 텍스트
 * @returns {Array} 파싱된 책 정보 배열
 */
export function parseBookRecommendations(recommendations) {
  const bookInfos = [];
  const lines = recommendations
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  let currentBook = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 책 제목 패턴 매칭 (다양한 형식 지원)
    if (line.includes('책 제목:') || line.includes('제목:') || line.includes('***') || line.includes('**책 제목:**')) {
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

      // **** 제거 및 공백 정리, --- 구분선 제거
      currentBook.reason = reason.replace(/\*+/g, '').replace(/---+/g, '').trim();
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

  return bookInfos;
}
