# 도서관 정보나루 Open API

국립중앙도서관 **도서관 정보나루**(빅데이터 플랫폼)에서 제공하는 공공 API로, 전국 참여 도서관의 장서·대출 관련 정보를 조회할 수 있습니다. 공식 베이스 URL은 `http://data4library.kr/api/` 입니다.

- 활용 안내: [도서관 정보나루 — Open API 활용방법](https://www.data4library.kr/apiUtilization)
- 상세 명세: [도서관정보나루 Open API 매뉴얼(PDF)](https://oak.go.kr/nl-ir/bitstream/2020.oak/621/1/%EB%8F%84%EC%84%9C%EA%B4%80%EC%A0%95%EB%B3%B4%EB%82%98%EB%A3%A8_API_Manual.pdf) (OAK 저장소)

인증키는 [도서관 정보나루](https://www.data4library.kr) 회원가입 후 발급받습니다.

---

## 이 프로젝트에서의 호출 방식

클라이언트에 인증키를 노출하지 않기 위해, 서버 환경 변수 `DATA4LIBRARY_AUTH_KEY`를 사용해 **Flybook 프록시**를 통해 호출합니다.

| 항목 | 값 |
|------|-----|
| 소장 여부 확인 URL (코드 기준) | `https://api2.flybook.kr/proxy/api/bookExist` |
| 쿼리 파라미터 | `authKey`, `libCode`, `isbn13` |
| 관련 코드 | [`src/services/libraryService.js`](../src/services/libraryService.js) |
| 도서관 코드 기본값 (필터) | 환경 변수 `LIBRARY_REGION_CODE` 또는 `111065` (동대문구정보화도서관) |

`checkLibraryAvailability` / `filterAvailableBooks`는 **`bookExist`** 응답의 `hasBook`으로 소장 여부를 판단하고, `loanAvailable`이 있으면 함께 반환합니다.

### 도서 소장 여부 — `bookExist` (프록시)

- **GET** `https://api2.flybook.kr/proxy/api/bookExist?authKey=…&libCode=…&isbn13=…`
- 응답 본문은 `response.result`에 소장·대출 플래그가 옵니다. `hasBook` / `loanAvailable` 값은 **`"Y"` / `"N"`** 문자열입니다.

샘플: [`docs/정보나루_소장도서조회.json`](./정보나루_소장도서조회.json)

```json
{
  "response": {
    "request": { "isbn13": "…", "libCode": "…", "format": "json" },
    "result": {
      "hasBook": "Y",
      "loanAvailable": "Y"
    }
  }
}
```

---

## 도서관별 장서 검색 — `itemSrch` (참고)

특정 **도서관(`libCode`)**의 장서 중 조건에 맞는 도서를 조회합니다. ISBN으로 한 권이 해당 관에 있는지 확인할 때 사용합니다.

### HTTP

- **Method:** `GET`
- **공식 URL:** `http://data4library.kr/api/itemSrch`

### 요청 파라미터

| 파라미터 | 필수 | 설명 |
|----------|------|------|
| `authKey` | 예 | 발급받은 인증키 |
| `libCode` | 예 | 도서관 코드(숫자 문자열). 메뉴얼의 「데이터 공개 도서관 코드」표 참고 |
| `isbn13` | 아니오 | 13자리 ISBN(하이픈 유무는 API에 따라 무시되는 경우 있음). 이 프로젝트에서는 하이픈 제거 후 전달 |
| `type` | 아니오 | 검색 조건. `ALL` 등(메뉴얼 참고). 이 프로젝트에서는 `all` 사용 |
| `startDt` / `endDt` | 조건부 | 도서 등록일 범위(`yyyy-MM-dd`). `type`이 날짜 검색인 경우 등 메뉴얼 조건 적용 |
| `pageNo` | 아니오 | 페이지 번호(미입력 시 1페이지 등, 메뉴얼 기준) |
| `pageSize` | 아니오 | 페이지당 건수(미입력 시 기본값, 메뉴얼에 예: 100) |
| `format` | 아니오 | `json` 또는 `xml` |

### 응답 구조 (JSON)

최상위에 `response` 객체가 오며, 그 안에 요청 정보·도서관명·검색 건수·결과 문서 배열이 포함됩니다.

| 경로 | 설명 |
|------|------|
| `response.request` | 에코된 요청 파라미터 (`libCode`, `type`, `isbn13`, `format` 등) |
| `response.libNm` | 도서관명 |
| `response.pageNo` | 페이지 번호 |
| `response.pageSize` | 페이지 크기 |
| `response.numFound` | 검색된 총 건수 |
| `response.resultNum` | 현재 페이지 등에서 반환된 결과 건수(소장 없으면 0) |
| `response.docs` | 결과 배열. 소장이 없으면 생략되거나 빈 배열일 수 있음 |

각 요소는 `{ "doc": { ... } }` 형태이며, `doc`에 서지·소장 위치 정보가 들어 있습니다.

#### `doc` 주요 필드 (예시 기준)

| 필드 | 설명 |
|------|------|
| `bookname` | 서명 |
| `authors` | 저자(문자열) |
| `publisher` | 출판사 |
| `publication_year` | 출판연도 |
| `isbn13` | ISBN-13 |
| `set_isbn13` | 세트 ISBN 등 |
| `bookImageURL` | 표지 이미지 URL |
| `class_no` / `class_nm` | 분류 기호·분류명 |
| `callNumbers` | 청구기호·책 위치 배열. 항목마다 `callNumber` 객체 |
| `callNumber.shelf_loc_name` | 소장 위치(층/실 등) |
| `callNumber.book_code` | 청구기호 |
| `callNumber.shelf_loc_code` | 위치 코드 |
| `reg_date` | 등록일 |

### 샘플 JSON (저장소)

| 파일 | 내용 |
|------|------|
| [`docs/정보나루_책검색_성공.json`](./정보나루_책검색_성공.json) | `numFound` / `resultNum` ≥ 1, `docs`에 `doc` 포함 |
| [`docs/정보나루_책검색_실패.json`](./정보나루_책검색_실패.json) | 소장 없음: `numFound`·`resultNum` 0, `docs` 없음 |

### 응용 로직

- 장서 목록이 필요할 때 참고용으로 쓸 수 있습니다. **이 프로젝트의 “해당 도서관 소장 여부” 필터는 `bookExist`를 사용합니다.**
- 여러 ISBN에 대해서는 `checkBulkLibraryAvailability`로 배치 호출(동시 5건, 배치 간 짧은 지연)을 사용합니다.

---

## 환경 변수

| 변수 | 용도 |
|------|------|
| `DATA4LIBRARY_AUTH_KEY` | 정보나루 인증키(프록시 `authKey`로 전달). 미설정 시 도서관 소장 조회는 수행하지 않습니다. |
| `LIBRARY_REGION_CODE` | 소장 필터에 쓸 기본 `libCode`. 미설정 시 `111065` 등 코드베이스 기본값 사용. |

---

## 관련 API (참고)

정보나루에는 `libSrch`(도서관 목록·정보), `loanItemSrch`, `readQt` 등 다른 엔드포인트가 있습니다. 전체 목록과 파라미터는 **공식 API 매뉴얼(PDF)**을 기준으로 하세요.

이 저장소의 **추천 검색어**(서초구립 API 등)는 정보나루와 별도의 URL을 쓰는 경우가 있으므로, 본 문서의 범위에 포함하지 않습니다.
