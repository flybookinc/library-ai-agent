'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import Image from 'next/image';
import TypingAnimation from '../components/TypingAnimation';
import RecommendKeywords from '../components/RecommendKeywords';
import Logo from '../components/Logo';
import { log, error } from '../lib/logger';

export default function Home() {
  const [prompt, setPrompt] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [books, setBooks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [streamingBooks, setStreamingBooks] = useState([]);
  const [history, setHistory] = useState([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [expandedDescriptions, setExpandedDescriptions] = useState({});
  const [recommendMent, setRecommendMent] = useState('');
  const [mentLoading, setMentLoading] = useState(false);
  const [mentKey, setMentKey] = useState(0);
  const [windowWidth, setWindowWidth] = useState(0);
  const [showProgressAfterMent, setShowProgressAfterMent] = useState(false);
  const resultsRef = useRef(null);
  const booksCompletedRef = useRef(false); // 책 추천 완료 상태 추적
  const currentMentRef = useRef(''); // 현재 추천맨트 값 추적

  // 로컬 스토리지에서 히스토리 불러오기
  useEffect(() => {
    const savedHistory = localStorage.getItem('bookRecommendationHistory');
    if (savedHistory) {
      try {
        setHistory(JSON.parse(savedHistory));
      } catch (error) {
        error('히스토리 로드 오류:', error);
      }
    }
    setHistoryLoading(false);
  }, []);

  // 히스토리가 변경될 때마다 로컬 스토리지에 저장
  useEffect(() => {
    localStorage.setItem('bookRecommendationHistory', JSON.stringify(history));
  }, [history]);

  // 해상도 변경 감지
  useEffect(() => {
    const handleResize = () => {
      const bodyWidth = document.body.offsetWidth;
      log('page.js window resize event', bodyWidth);
      setWindowWidth(bodyWidth);
    };

    // 초기 width 설정
    setWindowWidth(document.body.offsetWidth);

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // 히스토리에 추가하는 함수
  const addToHistory = (booksData = null) => {
    const booksToUse = booksData || books;
    log('addToHistory', prompt.trim(), booksToUse.length);
    log('recommendMent', currentMentRef.current);

    if (!prompt.trim() || booksToUse.length === 0) return;

    const historyItem = {
      id: Date.now(),
      prompt: prompt,
      books: booksToUse,
      ment: currentMentRef.current,
      timestamp: new Date().toLocaleString('ko-KR'),
    };
    setHistory((prev) => [historyItem, ...prev.slice(0, 9)]); // 최대 10개만 유지
  };

  const handleKeywordClick = (keyword) => {
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', 'recommendation_keyword_click', {
        event_category: 'engagement',
        event_label: '추천 키워드 클릭',
        value: 1,
        custom_parameter: keyword,
      });
    }
    setPrompt(keyword);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;

    // GA 이벤트 트리거
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', 'book_recommendation_request', {
        event_category: 'engagement',
        event_label: '도서 추천받기',
        value: 1,
        custom_parameter: prompt.trim(),
      });
    }

    // 동시에 API 호출 시작
    setLoading(true);
    setMentLoading(true);
    setBooks([]);
    setStreamingBooks([]);
    setStatus('');
    setRecommendations('');
    setRecommendMent('');
    setShowProgressAfterMent(false);
    booksCompletedRef.current = false; // 책 추천 완료 플래그 초기화
    currentMentRef.current = ''; // 추천맨트 ref 초기화

    // 부드러운 스크롤로 결과 영역으로 이동
    setTimeout(() => {
      if (resultsRef.current) {
        resultsRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }
    }, 200);

    try {
      // 추천맨트와 책 추천 API를 병렬로 호출
      const [mentResponse, bookResponse] = await Promise.all([
        fetch('/api/recommend-ment', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ prompt }),
        }),
        fetch('/api/recommend', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ prompt }),
        }),
      ]);

      // 추천맨트 스트림 처리
      if (mentResponse.ok) {
        const mentReader = mentResponse.body.getReader();
        const mentDecoder = new TextDecoder();

        const processMentStream = async () => {
          while (true) {
            const { done, value } = await mentReader.read();
            if (done) break;

            const chunk = mentDecoder.decode(value);
            const lines = chunk.split('\n');

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                try {
                  const data = JSON.parse(line.slice(6));

                  switch (data.type) {
                    case 'ment':
                      setRecommendMent(data.data);
                      currentMentRef.current = data.data; // 현재 추천맨트 값 저장
                      setMentKey((prev) => prev + 1);
                      break;
                    case 'complete':
                      setMentLoading(false);
                      // 추천맨트가 완료되어도 비디오는 계속 재생 (책 추천이 완료될 때까지)
                      break;
                    case 'error':
                      setStatus(data.data);
                      setMentLoading(false);

                      // GA 이벤트 트리거 - 추천맨트 오류
                      if (typeof window !== 'undefined' && window.gtag) {
                        window.gtag('event', 'recommend_ment_error', {
                          event_category: 'error',
                          event_label: '추천맨트 오류',
                          value: 1,
                          custom_parameter: prompt.trim(),
                          error_message: data.data,
                        });
                      }
                      break;
                  }
                } catch (error) {
                  error('JSON 파싱 오류:', error);
                }
              }
            }
          }
        };

        // 백그라운드에서 추천맨트 스트림 처리
        processMentStream();
      }

      // 책 추천 스트림 처리
      if (!bookResponse.ok) {
        throw new Error('API 요청에 실패했습니다.');
      }

      const reader = bookResponse.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));

              switch (data.type) {
                case 'status':
                  setStatus(data.data);
                  break;
                case 'recommendations':
                  setRecommendations(data.data);
                  break;
                case 'book':
                  log('Received book data:', data.data);
                  log('detailLink:', data.data.detailLink);
                  setStreamingBooks((prev) => [...prev, data.data]);
                  break;
                case 'complete':
                  log('Complete books data:', data.data.books);
                  data.data.books.forEach((book, index) => {
                    log(`Book ${index + 1} detailLink:`, book.detailLink);
                  });
                  setBooks(data.data.books);
                  setLoading(false);
                  booksCompletedRef.current = true; // 책 추천 완료 표시

                  // GA 이벤트 트리거 - 추천 완료
                  if (typeof window !== 'undefined' && window.gtag) {
                    window.gtag('event', 'book_recommendation_complete', {
                      event_category: 'engagement',
                      event_label: '도서 추천 완료',
                      value: data.data.books.length,
                      custom_parameter: prompt.trim(),
                    });
                  }

                  // 추천도서 결과가 complete된 시점에 히스토리에 저장
                  addToHistory(data.data.books);
                  break;
                case 'error':
                  setStatus(data.data);
                  setLoading(false);

                  // GA 이벤트 트리거 - 오류 발생
                  if (typeof window !== 'undefined' && window.gtag) {
                    window.gtag('event', 'book_recommendation_error', {
                      event_category: 'error',
                      event_label: '도서 추천 오류',
                      value: 1,
                      custom_parameter: prompt.trim(),
                      error_message: data.data,
                    });
                  }
                  break;
              }
            } catch (error) {
              error('JSON 파싱 오류:', error);
            }
          }
        }
      }
    } catch (error) {
      error('Error:', error);
      setStatus('추천을 가져오는 중 오류가 발생했습니다.');
      setLoading(false);
      setMentLoading(false);

      // GA 이벤트 트리거 - 네트워크 오류 등
      if (typeof window !== 'undefined' && window.gtag) {
        window.gtag('event', 'book_recommendation_network_error', {
          event_category: 'error',
          event_label: '도서 추천 네트워크 오류',
          value: 1,
          custom_parameter: prompt.trim(),
          error_message: error.message,
        });
      }
    }
  };

  // 히스토리 아이템 클릭 핸들러
  const handleHistoryClick = (historyItem) => {
    // GA 이벤트 트리거 - 히스토리 클릭
    if (typeof window !== 'undefined' && window.gtag) {
      window.gtag('event', 'history_item_click', {
        event_category: 'engagement',
        event_label: '히스토리 아이템 클릭',
        value: 1,
        custom_parameter: historyItem.prompt,
      });
    }

    setPrompt(historyItem.prompt);
    setBooks(historyItem.books);
    setStreamingBooks([]);
    setRecommendations('');
    setStatus('');
    setLoading(false);
    setRecommendMent(historyItem.ment || '');
    setMentLoading(false);
    setMentKey((prev) => prev + 1); // 타이핑 애니메이션 재시작
    setShowProgressAfterMent(false);
    setShowHistoryModal(false); // 모바일에서 모달 닫기
  };

  // 히스토리 아이템 삭제 핸들러
  const handleDeleteHistory = (e, historyId) => {
    e.stopPropagation(); // 클릭 이벤트 전파 방지

    // GA 이벤트 트리거 - 히스토리 삭제
    if (typeof window !== 'undefined' && window.gtag) {
      const historyItem = history.find((item) => item.id === historyId);
      if (historyItem) {
        window.gtag('event', 'history_item_delete', {
          event_category: 'engagement',
          event_label: '히스토리 아이템 삭제',
          value: 1,
          custom_parameter: historyItem.prompt,
        });
      }
    }

    setHistory((prev) => prev.filter((item) => item.id !== historyId));
  };

  // 전체 히스토리 삭제 핸들러
  const handleClearAllHistory = () => {
    if (window.confirm('모든 추천 히스토리를 삭제하시겠습니까?')) {
      // GA 이벤트 트리거 - 전체 히스토리 삭제
      if (typeof window !== 'undefined' && window.gtag) {
        window.gtag('event', 'history_clear_all', {
          event_category: 'engagement',
          event_label: '전체 히스토리 삭제',
          value: history.length,
        });
      }
      setHistory([]);
    }
  };

  // 설명 더보기/접기 토글 함수
  const toggleDescription = (bookIndex) => {
    setExpandedDescriptions((prev) => ({
      ...prev,
      [bookIndex]: !prev[bookIndex],
    }));
  };

  // 현재 표시할 책 목록 (스트리밍 중이면 streamingBooks, 완료되면 books)
  const displayBooks = loading ? streamingBooks : books;

  // TypingAnimation 완료 콜백 메모이제이션.
  const handleTypingComplete = useCallback(() => {
    setShowProgressAfterMent(true);
  }, []);

  return (
    <div className="h-screen bg-gradient-to-br from-[#07031e] via-[#07031e] to-[#59ffc3]/40 overflow-y-auto">
      {/* Header */}
      <header className="shadow-sm">
        <div className="container mx-auto px-4 py-6">
          <div className="flex justify-center items-center">
            <Logo fill="#FFFFFF" />
          </div>
          <p className="text-center text-lg text-white mt-2">당신에게 딱 맞는 📚을 추천해드립니다</p>
        </div>
      </header>

      {/* Main Content */}
      <div className="container mx-auto px-4 py-8">
        {/* 모바일 히스토리 버튼 */}
        <div className="lg:hidden mb-6 flex justify-end">
          <button
            onClick={() => setShowHistoryModal(true)}
            className="border border-gray-300 text-gray-700 bg-white py-2 px-4 rounded-lg hover:bg-gray-100 transition-colors flex items-center justify-center space-x-2 font-medium"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <span>추천 히스토리 보기</span>
          </button>
        </div>

        <div className="flex gap-8">
          {/* 히스토리 사이드바 - 데스크톱에서만 표시 */}
          <div className="hidden lg:block w-80 flex-shrink-0">
            <div className="bg-white rounded-lg shadow-lg p-6 sticky top-8">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-gray-800">추천 히스토리</h3>
                {!historyLoading && history.length > 0 && (
                  <button
                    onClick={handleClearAllHistory}
                    className="text-xs text-red-600 hover:text-red-800 transition-colors font-medium"
                  >
                    전체 삭제
                  </button>
                )}
              </div>
              {historyLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                  <span className="ml-2 text-sm text-gray-500">히스토리 불러오는 중...</span>
                </div>
              ) : history.length === 0 ? (
                <p className="text-gray-500 text-sm">아직 추천 히스토리가 없습니다.</p>
              ) : (
                <div className="space-y-3">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleHistoryClick(item)}
                      className="p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors border border-gray-200 relative group"
                    >
                      <button
                        onClick={(e) => handleDeleteHistory(e, item.id)}
                        className="absolute top-2 right-2 p-1 text-gray-400 hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                        title="삭제"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                      <p className="text-sm font-medium text-gray-900 line-clamp-2 mb-1 pr-6">{item.prompt}</p>
                      {item.ment && <p className="text-xs text-blue-600 mb-1 pr-6 line-clamp-1">{item.ment}</p>}
                      <p className="text-xs text-gray-500 mb-2">
                        {item.books.length}권의 책 • {item.timestamp}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {item.books.slice(0, 3).map((book, index) => (
                          <span
                            key={index}
                            className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded truncate max-w-20"
                          >
                            {book.title}
                          </span>
                        ))}
                        {item.books.length > 3 && (
                          <span className="text-xs text-gray-500">+{item.books.length - 3}권 더</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 메인 콘텐츠 */}
          <div className="flex-1 max-w-4xl">
            <div className="bg-white rounded-lg shadow-lg p-4 md:p-8 mb-8 border border-[#59ffc3]">
              <h2 className="text-2xl font-bold text-gray-800 mb-6 text-center">어떤 책을 찾고 계신가요?</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault(); // form 기본 제출 동작 방지
                  if (prompt.trim()) {
                    handleSubmit(e);
                  }
                }}
                className="space-y-6"
              >
                <div>
                  <input
                    type="text"
                    id="prompt"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault(); // 기본 엔터키 동작 방지
                        if (prompt.trim()) {
                          handleSubmit(e);
                        }
                      }
                    }}
                    placeholder="예: 사랑에 빠진 사람이 읽으면 좋은 책 추천해 주세요."
                    className="w-full p-6 border-2 border-gray-200 rounded-xl focus:ring-4 focus:ring-blue-100 focus:border-[#59ffc3] focus:outline-none text-lg leading-relaxed font-medium placeholder-gray-400 text-gray-900 shadow-sm transition-all duration-200 hover:border-gray-300"
                    disabled={loading}
                  />
                </div>

                {/* 추천 검색어 섹션 */}
                <div className="mt-6" style={{ width: windowWidth > 768 ? '100%' : `${windowWidth - 64}px` }}>
                  <RecommendKeywords onKeywordClick={handleKeywordClick} />
                </div>

                <button
                  type="submit"
                  disabled={loading || !prompt.trim()}
                  className="w-full bg-[#07031e] text-[#59ffc3] py-3 px-6 rounded-lg disabled:bg-gray-400 disabled:text-white disabled:cursor-not-allowed font-bold transition-colors"
                >
                  {loading ? (
                    <div className="flex items-center justify-center">
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2"></div>
                    </div>
                  ) : (
                    '도서 추천받기'
                  )}
                </button>
              </form>
            </div>

            {/* 추천맨트 표시 */}
            {recommendMent && (
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-lg p-6 mb-8">
                <div className="flex items-start space-x-3">
                  <div className="flex-shrink-0">
                    <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                      />
                    </svg>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-blue-800 mb-2">FLYBOOK AI</h3>
                    <TypingAnimation
                      key={mentKey}
                      text={recommendMent}
                      speed={40}
                      className="text-gray-700 leading-relaxed"
                      onComplete={handleTypingComplete}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 진행 상황 표시 */}
            {loading && status && !status.includes('오류') && !status.includes('문제') && showProgressAfterMent && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-8">
                <div className="flex items-center space-x-3 justify-center">
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
                  <p className="text-blue-800 font-medium text-center">{status}</p>
                </div>
              </div>
            )}

            {/* 오류 메시지 표시 */}
            {status &&
              (status.includes('오류') ||
                status.includes('문제') ||
                status.includes('과부하') ||
                status.includes('실패')) && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-8">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      <div className="flex-shrink-0">
                        <svg className="h-5 w-5 text-red-400" fill="currentColor" viewBox="0 0 20 20">
                          <path
                            fillRule="evenodd"
                            d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                            clipRule="evenodd"
                          />
                        </svg>
                      </div>
                      <p className="text-red-800 font-medium">{status}</p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.preventDefault();
                        handleSubmit(e);
                      }}
                      className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 transition-colors text-sm font-medium"
                    >
                      다시 시도
                    </button>
                  </div>
                </div>
              )}

            {/* 추천 도서 목록 */}
            <div ref={resultsRef}>
              {displayBooks.length > 0 && (
                <div className="bg-white rounded-lg shadow-lg p-8">
                  <h2 className="text-2xl font-bold text-gray-800 mb-6">
                    추천 도서 {loading && <span className="text-sm text-gray-500">(검색 중...)</span>}
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {displayBooks.map((book, index) => (
                      <div key={index} className="bg-gray-50 rounded-lg p-4 hover:shadow-md transition-shadow">
                        <div className="flex items-start space-x-4">
                          {book.cover ? (
                            <div className="flex-shrink-0">
                              <Image
                                src={book.cover}
                                alt={book.title}
                                width={80}
                                height={120}
                                className="rounded-md shadow-sm"
                              />
                            </div>
                          ) : (
                            <div className="flex-shrink-0 w-20 h-30 bg-gray-200 rounded-md flex items-center justify-center">
                              <span className="text-gray-400 text-xs">이미지 없음</span>
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <h3 className="text-lg font-semibold text-gray-900 line-clamp-2">{book.title}</h3>
                              {book.detailLink && (
                                <a
                                  href={book.detailLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex-shrink-0 p-1 hover:bg-gray-100 rounded transition-colors"
                                  title="책 상세 보기"
                                >
                                  <svg
                                    className="w-4 h-4 text-blue-600"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2}
                                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                                    />
                                  </svg>
                                </a>
                              )}
                            </div>
                            <p className="text-sm text-gray-600 mb-2">{book.author}</p>
                            <p className="text-xs text-gray-500 mb-1">{book.publisher}</p>
                            <p className="text-xs text-gray-500 mb-1">{book.pubDate}</p>
                            {book.page && <p className="text-xs text-gray-500 mb-1">{book.page}쪽</p>}

                            {book.isbn13 && <p className="text-xs text-gray-500 mb-1">{book.isbn13}</p>}
                            {book.price && (
                              <p className="text-sm font-medium text-blue-600">{book.price.toLocaleString()}원</p>
                            )}
                          </div>
                        </div>
                        {book.description && (
                          <div className="mt-3">
                            <p className={`text-sm text-gray-700 ${expandedDescriptions[index] ? '' : 'line-clamp-3'}`}>
                              {book.description}
                            </p>
                            {book.description.length > 100 && (
                              <button
                                onClick={() => toggleDescription(index)}
                                className="mt-2 text-sm text-blue-600 hover:text-blue-800 font-medium transition-colors"
                              >
                                {expandedDescriptions[index] ? '접기' : '더보기'}
                              </button>
                            )}
                          </div>
                        )}
                        {book.recommendationReason && (
                          <div className="mt-3 pt-3 border-t border-gray-200">
                            <h4 className="text-sm font-semibold text-blue-600 mb-1">추천 이유</h4>
                            <p className="text-sm text-gray-700 leading-relaxed">{book.recommendationReason}</p>
                          </div>
                        )}

                        {book.summaryLink && (
                          <div className="mt-3 pt-3 border-t border-gray-200">
                            <a
                              href={book.summaryLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center text-sm font-medium text-green-600 hover:text-green-700 transition-colors"
                            >
                              <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                                />
                              </svg>
                              책 요약 보기
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 텍스트 형태의 추천 결과 */}
              {!loading && recommendations && displayBooks.length === 0 && (
                <div className="bg-white rounded-lg shadow-lg p-8">
                  <h2 className="text-2xl font-bold text-gray-800 mb-6">추천 도서</h2>
                  <div className="prose max-w-none">
                    <div className="text-center py-8">
                      <p className="text-gray-600 text-lg">죄송합니다. 현재 추천할 책이 없습니다.</p>
                      <p className="text-gray-500 mt-2">다른 검색어로 다시 시도해보세요.</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 히스토리 모달 - 모바일에서만 표시 */}
      {showHistoryModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md max-h-[80vh] overflow-hidden">
            <div className="flex items-center justify-between p-6 border-b">
              <h3 className="text-lg font-bold text-gray-800">추천 히스토리</h3>
              <div className="flex items-center space-x-3">
                {!historyLoading && history.length > 0 && (
                  <button
                    onClick={handleClearAllHistory}
                    className="text-sm text-red-600 hover:text-red-800 transition-colors font-medium"
                  >
                    전체 삭제
                  </button>
                )}
                <button
                  onClick={() => setShowHistoryModal(false)}
                  className="text-gray-400 hover:text-gray-600 transition-colors"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
            <div className="p-6 overflow-y-auto max-h-[calc(80vh-120px)]">
              {historyLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-600"></div>
                  <span className="ml-2 text-sm text-gray-500">히스토리 불러오는 중...</span>
                </div>
              ) : history.length === 0 ? (
                <p className="text-gray-500 text-sm">아직 추천 히스토리가 없습니다.</p>
              ) : (
                <div className="space-y-3">
                  {history.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => handleHistoryClick(item)}
                      className="p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors border border-gray-200 relative group"
                    >
                      <button
                        onClick={(e) => handleDeleteHistory(e, item.id)}
                        className="absolute top-2 right-2 p-1 text-gray-400 hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                        title="삭제"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                      <p className="text-sm font-medium text-gray-900 line-clamp-2 mb-1 pr-6">{item.prompt}</p>
                      {item.ment && <p className="text-xs text-blue-600 mb-1 pr-6 line-clamp-1">{item.ment}</p>}
                      <p className="text-xs text-gray-500 mb-2">
                        {item.books.length}권의 책 • {item.timestamp}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {item.books.slice(0, 3).map((book, index) => (
                          <span
                            key={index}
                            className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded truncate max-w-20"
                          >
                            {book.title}
                          </span>
                        ))}
                        {item.books.length > 3 && (
                          <span className="text-xs text-gray-500">+{item.books.length - 3}권 더</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
