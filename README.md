# ai-book-recommender

Google Gemini AI를 활용한 맞춤형 도서추천 애플리케이션입니다.

## 기능

- 사용자 입력에 따른 맞춤형 도서 추천
- Google Gemini AI를 활용한 지능형 추천 시스템
- Aladin API를 통한 상세 도서 정보 검색
- ISBN 기반 플라이북 데이터베이스 연동
- 책 요약 링크 제공 (m.flybook.kr/book/{id}/summary)
- 서초구립도서관 추천 검색어 API 연동
- 추천 검색어를 통한 빠른 검색
- 반응형 웹 디자인
- 실시간 추천 결과 표시

## 시작하기

### 1. 환경변수 설정

프로젝트 루트에 `.env.local` 파일을 생성하고 필요한 API 키들을 설정하세요:

```bash
# Google Gemini API Key
GOOGLE_GEMINI_API_KEY=your_gemini_api_key_here

# Aladin API Key (책 정보 검색용)
ALADIN_API_KEY=your_aladin_api_key_here

# Database URL (MySQL)
DATABASE_URL="mysql://username:password@localhost:3306/flybook"

# Google Analytics 4 Measurement ID
NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX
```

### 2. API 키 발급

#### Google Gemini API 키

1. [Google AI Studio](https://makersuite.google.com/app/apikey)에 접속
2. API 키 생성
3. 생성된 키를 `.env.local` 파일에 설정

#### Aladin API 키

1. [Aladin API](http://www.aladin.co.kr/ttb/api/)에 접속
2. API 키 신청 및 발급
3. 생성된 키를 `.env.local` 파일에 설정

#### Google Analytics 4 설정

1. [Google Analytics](https://analytics.google.com/)에 접속
2. 새 속성 생성 또는 기존 속성 선택
3. 관리 > 데이터 스트림 > 웹 스트림 생성
4. 측정 ID(G-XXXXXXXXXX 형식)를 복사
5. `.env.local` 파일의 `NEXT_PUBLIC_GA_MEASUREMENT_ID`에 설정

### 3. 개발 서버 실행

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

브라우저에서 [http://localhost:3000](http://localhost:3000)을 열어 결과를 확인하세요.

## 기술 스택

- **Framework**: Next.js 15 (App Router)
- **AI**: Google Gemini AI
- **Database**: MySQL (Prisma ORM)
- **External APIs**: Aladin API
- **Analytics**: Google Analytics 4
- **Styling**: Tailwind CSS
- **Language**: JavaScript (React)

## 프로젝트 구조

```
src/
├── app/
│   ├── api/
│   │   ├── recommend/
│   │   │   └── route.js      # 도서 추천 API
│   │   └── recommend-keywords/
│   │       └── route.js      # 추천 검색어 API
│   ├── globals.css           # 전역 스타일
│   ├── layout.js             # 루트 레이아웃
│   └── page.js               # 메인 페이지
├── components/
│   ├── GoogleAnalytics.js    # Google Analytics 컴포넌트
│   ├── RecommendKeywords.js  # 추천 검색어 컴포넌트
│   └── TypingAnimation.js    # 타이핑 애니메이션 컴포넌트
└── lib/
    └── recommendKeywords.js  # 추천 검색어 서비스
```

## 사용 방법

1. 메인 페이지에서 원하는 도서 유형이나 주제를 입력
2. 추천 검색어를 클릭하여 빠르게 검색하거나 직접 입력
3. "도서 추천받기" 버튼 클릭
4. AI가 추천하는 도서 목록 확인

## API 엔드포인트

### 추천 검색어 API

- **POST** `/api/recommend-keywords`

  - 요청 본문: `{ "libCode": "111377" }`
  - 서초구립도서관 추천 검색어 목록을 가져옵니다

- **GET** `/api/recommend-keywords`
  - 기본 도서관 코드(111377)로 추천 검색어를 가져옵니다

### 테스트 페이지

- `/test-recommend-keywords` - 추천 검색어 API 테스트 페이지

## 배포

이 Next.js 앱은 [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme)에서 쉽게 배포할 수 있습니다.

자세한 내용은 [Next.js 배포 문서](https://nextjs.org/docs/app/building-your-application/deploying)를 참조하세요.
