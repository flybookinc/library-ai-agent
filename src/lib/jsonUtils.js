/**
 * BigInt를 포함한 객체를 JSON으로 안전하게 직렬화할 수 있도록 변환하는 유틸리티
 */

/**
 * BigInt 값을 문자열로 변환하는 함수
 * @param {any} obj - 변환할 객체
 * @returns {any} BigInt가 문자열로 변환된 객체
 */
export function convertBigIntToString(obj) {
  if (obj === null || obj === undefined) {
    return obj;
  }
  
  if (typeof obj === 'bigint') {
    return obj.toString();
  }
  
  if (Array.isArray(obj)) {
    return obj.map(convertBigIntToString);
  }
  
  if (typeof obj === 'object') {
    const converted = {};
    for (const [key, value] of Object.entries(obj)) {
      converted[key] = convertBigIntToString(value);
    }
    return converted;
  }
  
  return obj;
}

/**
 * BigInt를 포함한 객체를 안전하게 JSON으로 직렬화
 * @param {any} obj - 직렬화할 객체
 * @returns {string} JSON 문자열
 */
export function safeStringify(obj) {
  const converted = convertBigIntToString(obj);
  return JSON.stringify(converted);
}

/**
 * BigInt를 포함한 객체를 안전하게 JSON으로 직렬화 (들여쓰기 포함)
 * @param {any} obj - 직렬화할 객체
 * @param {number} space - 들여쓰기 공백 수
 * @returns {string} JSON 문자열
 */
export function safeStringifyPretty(obj, space = 2) {
  const converted = convertBigIntToString(obj);
  return JSON.stringify(converted, null, space);
}
